import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  findByIdAndUpdate: vi.fn(),
  aggregate: vi.fn(),
}));

vi.mock('../models/MenuItem.js', () => ({
  default: {
    find: mocks.find,
    findByIdAndUpdate: mocks.findByIdAndUpdate,
    aggregate: mocks.aggregate,
  },
}));

import {
  getCachedIndex,
  getIndexStateForTests,
  requestIndexRebuild,
  resetIndexStateForTests,
  searchEmbeddings,
} from '../services/embedding.js';
import { vectorSearch } from '../services/vectorSearch.js';

function findResult(value) {
  return { lean: vi.fn().mockImplementation(() => Promise.resolve(value)) };
}

function rejectedFind(error) {
  return { lean: vi.fn().mockRejectedValue(error) };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function deferredFind(gate) {
  return { lean: vi.fn().mockReturnValue(gate.promise) };
}

function item(id, overrides = {}) {
  return {
    _id: id,
    name: `Item ${id}`,
    description: `Description ${id}`,
    price: 100,
    discountPrice: null,
    foodType: 'veg',
    spiceLevel: 1,
    allergens: [],
    ingredients: [],
    isActive: true,
    isAvailable: true,
    stockStatus: 'in_stock',
    diabetesSuitability: 'yes',
    ...overrides,
  };
}

describe('retrieval index initialization lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetIndexStateForTests();
    mocks.findByIdAndUpdate.mockResolvedValue(undefined);
    mocks.aggregate.mockResolvedValue([]);
  });

  it('returns results on the first request after cold start', async () => {
    mocks.find.mockReturnValueOnce(findResult([item('cold-first')]));

    const results = await vectorSearch('cold first', {}, 10);

    expect(results.map((result) => result._id)).toEqual(['cold-first']);
    expect(mocks.find).toHaveBeenCalledTimes(1);
    expect(getIndexStateForTests().index.items).toHaveLength(1);
  });

  it('returns the existing safe empty result when menu data is empty', async () => {
    mocks.find.mockReturnValueOnce(findResult([]));

    await expect(vectorSearch('anything', {}, 5)).resolves.toEqual([]);
    await expect(getCachedIndex()).resolves.toMatchObject({ items: [] });
    expect(mocks.find).toHaveBeenCalledTimes(1);
  });

  it('shares one initialization promise across concurrent cold requests', async () => {
    const loadGate = deferred();
    mocks.find.mockReturnValueOnce(deferredFind(loadGate));

    const first = getCachedIndex();
    const second = getCachedIndex();

    expect(mocks.find).toHaveBeenCalledTimes(1);
    expect(getIndexStateForTests().initializing).toBe(true);
    loadGate.resolve([item('shared')]);

    const [firstIndex, secondIndex] = await Promise.all([first, second]);
    expect(firstIndex).toBe(secondIndex);
    expect(getIndexStateForTests().initializing).toBe(false);
  });

  it('surfaces initialization failure and permits a later successful retry', async () => {
    mocks.find
      .mockReturnValueOnce(rejectedFind(new Error('temporary menu read failure')))
      .mockReturnValueOnce(findResult([item('retry-success')]));

    await expect(getCachedIndex()).rejects.toThrow('temporary menu read failure');
    expect(getIndexStateForTests()).toMatchObject({ index: null, initializing: false });

    await expect(getCachedIndex()).resolves.toMatchObject({
      items: [expect.objectContaining({ _id: 'retry-success' })],
    });
    expect(mocks.find).toHaveBeenCalledTimes(2);
  });
});

describe('retrieval index rebuild lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetIndexStateForTests();
    mocks.findByIdAndUpdate.mockResolvedValue(undefined);
  });

  it('publishes refreshed availability and pricing only after a complete rebuild', async () => {
    const oldItem = item('menu-1', { price: 260, discountPrice: 180 });
    const updatedItem = item('menu-1', {
      price: 300,
      discountPrice: null,
      isAvailable: false,
    });
    const persistGate = deferred();
    mocks.find
      .mockReturnValueOnce(findResult([oldItem]))
      .mockReturnValueOnce(deferredFind(persistGate))
      .mockReturnValueOnce(findResult([updatedItem]));

    await getCachedIndex();
    const rebuilding = requestIndexRebuild();

    expect(searchEmbeddings('menu', 5, { maxPrice: 200 }).map((entry) => entry._id))
      .toEqual(['menu-1']);
    persistGate.resolve([updatedItem]);
    await rebuilding;

    expect(searchEmbeddings('menu', 5, { maxPrice: 200 })).toEqual([]);
    expect(getIndexStateForTests().index.items[0]).toMatchObject({
      price: 300,
      discountPrice: null,
      isAvailable: false,
    });
  });

  it('coalesces concurrent rebuild requests and serializes one trailing rebuild', async () => {
    const firstPersistGate = deferred();
    mocks.find
      .mockReturnValueOnce(findResult([item('old')]))
      .mockReturnValueOnce(deferredFind(firstPersistGate))
      .mockReturnValueOnce(findResult([item('generation-1')]))
      .mockReturnValueOnce(findResult([item('generation-2')]))
      .mockReturnValueOnce(findResult([item('generation-2')]));

    await getCachedIndex();
    const first = requestIndexRebuild();
    const second = requestIndexRebuild();

    expect(first).toBe(second);
    expect(getIndexStateForTests()).toMatchObject({
      rebuilding: true,
      requestedGeneration: 2,
      publishedGeneration: 0,
    });

    firstPersistGate.resolve([item('generation-1')]);
    await Promise.all([first, second]);

    expect(getIndexStateForTests()).toMatchObject({
      rebuilding: false,
      requestedGeneration: 2,
      publishedGeneration: 2,
    });
    expect(getIndexStateForTests().index.items[0]._id).toBe('generation-2');
    expect(mocks.find).toHaveBeenCalledTimes(5);
  });

  it('serves the last complete snapshot while a rebuild is in flight', async () => {
    const persistGate = deferred();
    mocks.find
      .mockReturnValueOnce(findResult([item('old-complete')]))
      .mockReturnValueOnce(deferredFind(persistGate))
      .mockReturnValueOnce(findResult([item('new-complete')]));

    const oldIndex = await getCachedIndex();
    const rebuild = requestIndexRebuild();
    const duringRebuild = await getCachedIndex();

    expect(duringRebuild).toBe(oldIndex);
    expect(duringRebuild.items[0]._id).toBe('old-complete');

    persistGate.resolve([item('new-complete')]);
    await rebuild;
    expect((await getCachedIndex()).items[0]._id).toBe('new-complete');
  });
});

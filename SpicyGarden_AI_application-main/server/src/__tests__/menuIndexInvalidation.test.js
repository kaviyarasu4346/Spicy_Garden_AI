import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findByIdAndUpdate: vi.fn(),
  requestIndexRebuild: vi.fn(),
  incrementMenuVersion: vi.fn(),
}));

vi.mock('../models/MenuItem.js', () => ({
  default: {
    create: mocks.create,
    findByIdAndUpdate: mocks.findByIdAndUpdate,
    find: vi.fn(),
    countDocuments: vi.fn(),
  },
}));
vi.mock('../middleware/auth.js', () => ({
  authenticate: (_req, _res, next) => next(),
  authorize: () => (_req, _res, next) => next(),
}));
vi.mock('../services/embedding.js', () => ({
  requestIndexRebuild: mocks.requestIndexRebuild,
  generateEmbeddingsForAll: mocks.requestIndexRebuild,
  invalidateCache: vi.fn(),
}));
vi.mock('../services/menuVersion.js', () => ({
  incrementMenuVersion: mocks.incrementMenuVersion,
}));

import adminMenuRouter from '../routes/admin/menu.js';

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/admin/menu', adminMenuRouter);
  return app;
}

describe('admin menu retrieval-index invalidation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.create.mockResolvedValue({ _id: 'menu-1', name: 'Created item' });
    mocks.findByIdAndUpdate.mockResolvedValue({ _id: 'menu-1', name: 'Updated item' });
    mocks.requestIndexRebuild.mockResolvedValue(undefined);
    mocks.incrementMenuVersion.mockResolvedValue(2);
  });

  it('schedules a refresh after menu creation without delaying the response', async () => {
    const response = await request(makeApp()).post('/admin/menu').send({ name: 'Created item' });

    expect(response.status).toBe(201);
    expect(mocks.requestIndexRebuild).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['active status', { isActive: false }],
    ['availability', { isAvailable: false }],
    ['stock', { stockStatus: 'out_of_stock' }],
    ['name', { name: 'Renamed item' }],
    ['description', { description: 'Changed retrieval text' }],
    ['category', { categoryId: 'category-desserts' }],
    ['price', { price: 240 }],
    ['discount price', { discountPrice: 180 }],
    ['spice', { spiceLevel: 1 }],
    ['allergens', { allergens: ['Nuts'] }],
    ['dietary attributes', { foodType: 'veg' }],
    ['diabetes suitability', { diabetesSuitability: 'yes' }],
  ])('schedules a refresh after a relevant %s update', async (_label, update) => {
    const response = await request(makeApp()).patch('/admin/menu/menu-1').send(update);

    expect(response.status).toBe(200);
    expect(mocks.requestIndexRebuild).toHaveBeenCalledTimes(1);
  });

  it('schedules a refresh after deactivation', async () => {
    const response = await request(makeApp()).delete('/admin/menu/menu-1');

    expect(response.status).toBe(200);
    expect(mocks.requestIndexRebuild).toHaveBeenCalledTimes(1);
  });

  it.each([
    { isAvailable: false },
    { stockStatus: 'out_of_stock' },
    { isAvailable: true, stockStatus: 'low_stock' },
  ])('schedules a refresh after availability/stock mutation %#', async (update) => {
    const response = await request(makeApp())
      .patch('/admin/menu/menu-1/availability')
      .send(update);

    expect(response.status).toBe(200);
    expect(mocks.requestIndexRebuild).toHaveBeenCalledTimes(1);
  });
});

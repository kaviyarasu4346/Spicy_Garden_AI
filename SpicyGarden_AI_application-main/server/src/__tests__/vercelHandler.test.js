import { beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => {
  const mockConnectResolve = { current: null };
  const mockConnectReject = { current: null };
  const mockApp = vi.fn((req, res) => {
    if (!res.headersSent) {
      res.status(200).json({ success: true, handled: true });
    }
  });

  return { mockConnectResolve, mockConnectReject, mockApp };
});

class MockSchema {
  static Types = { ObjectId: 'ObjectId', Mixed: Object };
  constructor(obj) { this.obj = obj; }
  pre() { return this; }
  post() { return this; }
  index() { return this; }
  path() { return {}; }
  virtual() { return this; }
  set() { return this; }
}

const mockModel = vi.fn(() => ({
  findOne: vi.fn(),
  find: vi.fn(),
  create: vi.fn(),
  exists: vi.fn(),
  findById: vi.fn(),
  findByIdAndUpdate: vi.fn(),
  deleteOne: vi.fn(),
  deleteMany: vi.fn(),
  countDocuments: vi.fn(),
  findOneAndUpdate: vi.fn(),
}));

vi.mock('mongoose', () => ({
  default: {
    connect: vi.fn(),
    connection: { readyState: 0 },
    Schema: MockSchema,
    model: mockModel,
    Types: { ObjectId: 'ObjectId' },
  },
}));

vi.mock('../app.js', () => ({
  default: hoisted.mockApp,
}));

vi.mock('../config/env.js', () => ({
  config: {
    mongodb: { uri: 'mongodb://test/test' },
  },
}));

function makeResponse() {
  return {
    statusCode: 200,
    body: null,
    headersSent: false,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      this.headersSent = true;
      return this;
    },
  };
}

let handler;

describe('Vercel handler', () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    hoisted.mockConnectResolve.current = null;
    hoisted.mockConnectReject.current = null;
    hoisted.mockApp.mockClear();
    const mod = await import('../../api/index.js');
    handler = mod.default;
  });

  it('waits for MongoDB connection before calling Express app', async () => {
    const mongooseMod = await import('mongoose');
    mongooseMod.default.connect.mockImplementation(
      () => new Promise((resolve) => {
        hoisted.mockConnectResolve.current = resolve;
      })
    );

    const req = { method: 'GET', url: '/' };
    const res = makeResponse();

    const handlerPromise = handler(req, res);

    expect(mongooseMod.default.connect).toHaveBeenCalledTimes(1);
    expect(hoisted.mockApp).not.toHaveBeenCalled();

    hoisted.mockConnectResolve.current();
    await handlerPromise;

    expect(hoisted.mockApp).toHaveBeenCalledWith(req, res);
    expect(res.body).toEqual({ success: true, handled: true });
  });

  it('returns HTTP 500 when database connection fails', async () => {
    const mongooseMod = await import('mongoose');
    mongooseMod.default.connect.mockRejectedValue(new Error('Connection refused'));

    const req = { method: 'GET', url: '/' };
    const res = makeResponse();

    await handler(req, res);

    expect(hoisted.mockApp).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({
      success: false,
      error: 'Database connection failed',
    });
  }, 15000);

  it('reuses cached connection promise for subsequent requests', async () => {
    const mongooseMod = await import('mongoose');
    mongooseMod.default.connect.mockImplementation(
      () => new Promise((resolve) => {
        hoisted.mockConnectResolve.current = resolve;
      })
    );

    const req1 = { method: 'GET', url: '/', id: 1 };
    const res1 = makeResponse();

    const p1 = handler(req1, res1);
    hoisted.mockConnectResolve.current();
    await p1;

    expect(mongooseMod.default.connect).toHaveBeenCalledTimes(1);

    const req2 = { method: 'GET', url: '/', id: 2 };
    const res2 = makeResponse();

    await handler(req2, res2);

    expect(mongooseMod.default.connect).toHaveBeenCalledTimes(1);

    expect(hoisted.mockApp).toHaveBeenCalledWith(req2, res2);
    expect(res2.body).toEqual({ success: true, handled: true });
  });
});

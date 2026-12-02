import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  orderFind: vi.fn(),
  orderCount: vi.fn(),
  orderAggregate: vi.fn(),
  menuCount: vi.fn(),
}));

vi.mock('../models/Order.js', () => ({
  default: {
    find: mocks.orderFind,
    countDocuments: mocks.orderCount,
    aggregate: mocks.orderAggregate,
  },
}));
vi.mock('../models/MenuItem.js', () => ({
  default: { countDocuments: mocks.menuCount },
}));
vi.mock('../middleware/auth.js', () => ({
  authenticate: (req, _res, next) => {
    req.user = { role: 'RESTAURANT_ADMIN' };
    next();
  },
  authorize: () => (_req, _res, next) => next(),
}));

import dashboardRouter from '../routes/admin/dashboard.js';
import ordersRouter from '../routes/admin/orders.js';

function findQuery() {
  return {
    sort() { return this; },
    skip() { return this; },
    limit: vi.fn().mockResolvedValue([]),
  };
}

function makeApp() {
  const app = express();
  app.use('/admin/dashboard', dashboardRouter);
  app.use('/admin/orders', ordersRouter);
  return app;
}

describe('admin route Kolkata date boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.orderFind.mockImplementation(findQuery);
    mocks.orderCount.mockResolvedValue(0);
    mocks.orderAggregate.mockResolvedValue([]);
    mocks.menuCount.mockResolvedValue(0);
  });

  afterEach(() => vi.useRealTimers());

  it('filters an explicit order date with half-open Kolkata boundaries', async () => {
    const res = await request(makeApp()).get('/admin/orders?date=2026-08-09');
    expect(res.status).toBe(200);

    const filter = mocks.orderFind.mock.calls[0][0].createdAt;
    expect(filter.$gte.toISOString()).toBe('2026-08-08T18:30:00.000Z');
    expect(filter.$lt.toISOString()).toBe('2026-08-09T18:30:00.000Z');
    expect(filter.$lte).toBeUndefined();
  });

  it('uses the Kolkata business day for dashboard daily totals', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-09T01:00:00.000Z'));

    const res = await request(makeApp()).get('/admin/dashboard/stats');
    expect(res.status).toBe(200);

    const dailyFilter = mocks.orderCount.mock.calls[0][0].createdAt;
    expect(dailyFilter.$gte.toISOString()).toBe('2026-08-08T18:30:00.000Z');
    expect(dailyFilter.$lt.toISOString()).toBe('2026-08-09T18:30:00.000Z');
  });

  it('uses half-open ranges and Kolkata grouping in dashboard sales', async () => {
    const res = await request(makeApp())
      .get('/admin/dashboard/sales?startDate=2026-02-28&endDate=2026-03-01');
    expect(res.status).toBe(200);

    const pipeline = mocks.orderAggregate.mock.calls[0][0];
    const createdAt = pipeline[0].$match.createdAt;
    expect(createdAt.$gte.toISOString()).toBe('2026-02-27T18:30:00.000Z');
    expect(createdAt.$lt.toISOString()).toBe('2026-03-01T18:30:00.000Z');
    expect(pipeline[1].$group._id.$dateToString.timezone).toBe('Asia/Kolkata');
  });
});

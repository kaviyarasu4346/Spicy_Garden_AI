import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ aggregate: vi.fn() }));

vi.mock('../models/Payment.js', () => ({
  default: { aggregate: mocks.aggregate },
}));
vi.mock('../middleware/auth.js', () => ({
  authenticate: (req, _res, next) => {
    req.user = { id: 'admin', role: 'RESTAURANT_ADMIN' };
    next();
  },
  authorize: () => (_req, _res, next) => next(),
}));

import paymentRouter from '../routes/admin/payments.js';

function makeApp() {
  const app = express();
  app.use('/admin/payments', paymentRouter);
  return app;
}

function facetResult(pageLabel = 'page-1') {
  return [{
    payments: [{ _id: pageLabel, amount: 250, status: 'captured' }],
    statistics: [{
      totalRevenue: 1000,
      totalTransactions: 8,
      totalFailed: 2,
      totalPending: 1,
    }],
    metadata: [{ total: 8 }],
  }];
}

function capturedPipeline() {
  return mocks.aggregate.mock.calls.at(-1)[0];
}

describe('admin payment reporting query', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.aggregate.mockResolvedValue(facetResult());
  });

  it.each([
    ['status', '/admin/payments?status=captured', (pipeline) => {
      expect(pipeline[0]).toEqual({ $match: { status: 'captured' } });
    }],
    ['cash method', '/admin/payments?method=cash', (pipeline) => {
      expect(pipeline[0].$match.$or).toEqual([
        { providerPaymentId: 'CASH' },
        { provider: 'cash' },
      ]);
    }],
    ['online method', '/admin/payments?method=online', (pipeline) => {
      expect(pipeline[0].$match).toMatchObject({
        providerPaymentId: { $ne: 'CASH' },
        provider: { $ne: 'cash' },
      });
    }],
    ['Kolkata date', '/admin/payments?date=2026-08-09', (pipeline) => {
      expect(pipeline[0].$match.createdAt.$gte.toISOString()).toBe('2026-08-08T18:30:00.000Z');
      expect(pipeline[0].$match.createdAt.$lt.toISOString()).toBe('2026-08-09T18:30:00.000Z');
      expect(pipeline[0].$match.createdAt.$lte).toBeUndefined();
    }],
  ])('applies the %s filter before pagination', async (_label, url, assertion) => {
    const res = await request(makeApp()).get(url);
    expect(res.status).toBe(200);
    const pipeline = capturedPipeline();
    assertion(pipeline);
    expect(pipeline.at(-1).$facet.payments.some((stage) => '$skip' in stage)).toBe(true);
  });

  it('escapes search text and applies it before the shared facet', async () => {
    const res = await request(makeApp()).get('/admin/payments?search=ORD.*(test)');
    expect(res.status).toBe(200);

    const pipeline = capturedPipeline();
    const searchStage = pipeline.find((stage) => stage.$match?.$or?.[0]?.['order.orderNumber']);
    const pattern = searchStage.$match.$or[0]['order.orderNumber'];
    expect(pattern).toBeInstanceOf(RegExp);
    expect(pattern.source).toBe('ORD\\.\\*\\(test\\)');
    expect(pipeline.indexOf(searchStage)).toBeLessThan(pipeline.length - 1);
  });

  it('returns filtered count/pages and full-filter statistics independent of page', async () => {
    mocks.aggregate.mockImplementation(async (pipeline) => {
      const skip = pipeline.at(-1).$facet.payments.find((stage) => '$skip' in stage).$skip;
      return facetResult(skip === 0 ? 'page-1' : 'page-2');
    });

    const [first, second] = await Promise.all([
      request(makeApp()).get('/admin/payments?page=1&limit=4&method=cash'),
      request(makeApp()).get('/admin/payments?page=2&limit=4&method=cash'),
    ]);

    expect(first.body.payments[0]._id).toBe('page-1');
    expect(second.body.payments[0]._id).toBe('page-2');
    expect(first.body.stats).toEqual(second.body.stats);
    expect(first.body.stats).toEqual({
      totalRevenue: 1000,
      totalTransactions: 8,
      totalFailed: 2,
      totalPending: 1,
    });
    expect(first.body.pagination).toEqual({ page: 1, limit: 4, total: 8, pages: 2 });
    expect(second.body.pagination).toEqual({ page: 2, limit: 4, total: 8, pages: 2 });
  });

  it('calculates revenue only from captured, non-cancelled orders', async () => {
    await request(makeApp()).get('/admin/payments');
    const group = capturedPipeline().at(-1).$facet.statistics[0].$group;
    const revenueCondition = group.totalRevenue.$sum.$cond[0].$and;

    expect(revenueCondition).toContainEqual({ $eq: ['$status', 'captured'] });
    expect(revenueCondition).toContainEqual({ $ne: ['$order.orderStatus', 'CANCELLED'] });
    expect(group.totalFailed.$sum.$cond[0]).toEqual({ $eq: ['$status', 'failed'] });
    expect(group.totalPending.$sum.$cond[0]).toEqual({ $eq: ['$status', 'created'] });
  });

  it('bounds invalid pages and unbounded limits', async () => {
    const res = await request(makeApp()).get('/admin/payments?page=-2&limit=100000');
    expect(res.status).toBe(200);
    expect(res.body.pagination).toMatchObject({ page: 1, limit: 100 });
    const pageStages = capturedPipeline().at(-1).$facet.payments;
    expect(pageStages).toContainEqual({ $skip: 0 });
    expect(pageStages).toContainEqual({ $limit: 100 });
  });
});

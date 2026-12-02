import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  users: new Map(),
  adminFindById: vi.fn(),
  orderFind: vi.fn(),
  orderCount: vi.fn(),
  orderAggregate: vi.fn(),
  orderFindById: vi.fn(),
  orderUpdateMany: vi.fn(),
  menuFind: vi.fn(),
  menuCount: vi.fn(),
  categoryFind: vi.fn(),
  paymentAggregate: vi.fn(),
}));

vi.mock('../config/env.js', () => ({
  config: { jwt: { secret: 'matrix-secret', expiresIn: '24h' }, nodeEnv: 'test' },
}));
vi.mock('../models/AdminUser.js', () => ({
  default: { findById: mocks.adminFindById },
}));
vi.mock('../models/Order.js', () => ({
  default: {
    find: mocks.orderFind,
    countDocuments: mocks.orderCount,
    aggregate: mocks.orderAggregate,
    findById: mocks.orderFindById,
    updateMany: mocks.orderUpdateMany,
  },
}));
vi.mock('../models/MenuItem.js', () => ({
  default: { find: mocks.menuFind, countDocuments: mocks.menuCount },
}));
vi.mock('../models/Category.js', () => ({
  default: { find: mocks.categoryFind },
}));
vi.mock('../models/Payment.js', () => ({
  default: { aggregate: mocks.paymentAggregate },
}));
vi.mock('../services/metrics.js', () => ({ getMetrics: vi.fn().mockResolvedValue(null) }));
vi.mock('../services/quotaGuard.js', () => ({ getTodayUsage: vi.fn().mockResolvedValue({}) }));
vi.mock('../services/circuitBreaker.js', () => ({
  getStatus: vi.fn().mockReturnValue({ state: 'CLOSED' }),
  reset: vi.fn(),
}));
vi.mock('../services/menuVersion.js', () => ({
  getMenuVersion: vi.fn().mockResolvedValue(1),
  incrementMenuVersion: vi.fn().mockResolvedValue(1),
}));
vi.mock('../services/embedding.js', () => ({ requestIndexRebuild: vi.fn() }));

import authRouter from '../routes/admin/auth.js';
import aiRouter from '../routes/admin/ai.js';
import categoryRouter from '../routes/admin/categories.js';
import dashboardRouter from '../routes/admin/dashboard.js';
import menuRouter from '../routes/admin/menu.js';
import orderRouter from '../routes/admin/orders.js';
import paymentRouter from '../routes/admin/payments.js';
import reportingRouter from '../routes/admin/reporting.js';

function selectable(value) {
  return { select: vi.fn().mockResolvedValue(value) };
}

function pagedQuery() {
  return {
    populate() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit: vi.fn().mockResolvedValue([]),
  };
}

function makeOrder(status = 'ACCEPTED') {
  return {
    _id: 'order-1',
    orderStatus: status,
    statusHistory: [],
    save: vi.fn().mockResolvedValue(undefined),
  };
}

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/admin/auth', authRouter);
  app.use('/admin/ai', aiRouter);
  app.use('/admin/categories', categoryRouter);
  app.use('/admin/dashboard', dashboardRouter);
  app.use('/admin/menu', menuRouter);
  app.use('/admin/orders', orderRouter);
  app.use('/admin/payments', paymentRouter);
  app.use('/admin/reporting', reportingRouter);
  return app;
}

function register(role, id = `user-${role}`) {
  mocks.users.set(id, {
    _id: id,
    email: `${role.toLowerCase()}@example.com`,
    role,
    isActive: true,
  });
  return id;
}

function cookieFor(role, id = `user-${role}`, tokenRole = role) {
  const token = jwt.sign({ id, email: `${id}@example.com`, role: tokenRole }, 'matrix-secret');
  return `admin_token=${token}`;
}

async function getAs(role, path) {
  register(role);
  return request(makeApp()).get(path).set('Cookie', cookieFor(role));
}

const GROUP_ENDPOINTS = [
  '/admin/auth/me',
  '/admin/dashboard/stats',
  '/admin/orders',
  '/admin/menu',
  '/admin/categories',
  '/admin/payments',
  '/admin/reporting/summary',
  '/admin/ai/metrics',
];

describe('protected admin role matrix', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.users.clear();
    mocks.adminFindById.mockImplementation((id) => selectable(mocks.users.get(id) || null));
    mocks.orderFind.mockImplementation(pagedQuery);
    mocks.orderCount.mockResolvedValue(0);
    mocks.orderAggregate.mockResolvedValue([]);
    mocks.orderFindById.mockResolvedValue(makeOrder());
    mocks.orderUpdateMany.mockResolvedValue({ modifiedCount: 2 });
    mocks.menuFind.mockImplementation(pagedQuery);
    mocks.menuCount.mockResolvedValue(0);
    mocks.categoryFind.mockReturnValue({ sort: vi.fn().mockResolvedValue([]) });
    mocks.paymentAggregate.mockResolvedValue([{ payments: [], statistics: [], metadata: [] }]);
  });

  it.each(GROUP_ENDPOINTS)('rejects anonymous access to %s', async (path) => {
    const res = await request(makeApp()).get(path);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Authentication required' });
  });

  it.each(['SUPER_ADMIN', 'RESTAURANT_ADMIN'])(
    'allows %s across every approved admin route group',
    async (role) => {
      for (const path of GROUP_ENDPOINTS) {
        const res = await getAs(role, path);
        expect(res.status, `${role} ${path}`).toBe(200);
      }
    }
  );

  it('limits KITCHEN_STAFF to current profile and kitchen-relevant order access', async () => {
    expect((await getAs('KITCHEN_STAFF', '/admin/auth/me')).status).toBe(200);
    expect((await getAs('KITCHEN_STAFF', '/admin/orders')).status).toBe(200);

    for (const path of [
      '/admin/dashboard/stats',
      '/admin/menu',
      '/admin/categories',
      '/admin/payments',
      '/admin/reporting/summary',
      '/admin/ai/metrics',
    ]) {
      expect((await getAs('KITCHEN_STAFF', path)).status, path).toBe(403);
    }
  });

  it('preserves the kitchen status and preparation-time flow but denies archive', async () => {
    register('KITCHEN_STAFF');
    const app = makeApp();
    const cookie = cookieFor('KITCHEN_STAFF');
    const order = makeOrder('ACCEPTED');
    mocks.orderFindById.mockResolvedValue(order);

    const status = await request(app)
      .patch('/admin/orders/order-1/status')
      .set('Cookie', cookie)
      .send({ status: 'PREPARING' });
    expect(status.status).toBe(200);
    expect(order.orderStatus).toBe('PREPARING');

    const prep = await request(app)
      .patch('/admin/orders/order-1/preparation-time')
      .set('Cookie', cookie)
      .send({ estimatedMinutes: 20 });
    expect(prep.status).toBe(200);
    expect(order.estimatedMinutes).toBe(20);

    const archive = await request(app)
      .patch('/admin/orders/archive-completed')
      .set('Cookie', cookie);
    expect(archive.status).toBe(403);

    const cancel = await request(app)
      .patch('/admin/orders/order-1/status')
      .set('Cookie', cookie)
      .send({ status: 'CANCELLED' });
    expect(cancel.status).toBe(403);
  });

  it('limits CASHIER to current profile, order visibility, and payment reporting', async () => {
    for (const path of [
      '/admin/auth/me',
      '/admin/orders',
      '/admin/payments',
      '/admin/reporting/summary',
    ]) {
      expect((await getAs('CASHIER', path)).status, path).toBe(200);
    }

    for (const path of [
      '/admin/dashboard/stats',
      '/admin/menu',
      '/admin/categories',
      '/admin/ai/metrics',
    ]) {
      expect((await getAs('CASHIER', path)).status, path).toBe(403);
    }
  });

  it('denies cashier order mutation and menu/category mutation before resource lookup', async () => {
    register('CASHIER');
    const cookie = cookieFor('CASHIER');
    const app = makeApp();

    expect((await request(app)
      .patch('/admin/orders/order-1/status')
      .set('Cookie', cookie)
      .send({ status: 'PREPARING' })).status).toBe(403);
    expect((await request(app)
      .post('/admin/menu')
      .set('Cookie', cookie)
      .send({ name: 'Blocked' })).status).toBe(403);
    expect((await request(app)
      .post('/admin/categories')
      .set('Cookie', cookie)
      .send({ name: 'Blocked' })).status).toBe(403);
    expect(mocks.orderFindById).not.toHaveBeenCalled();
  });

  it('allows administrators to archive completed orders', async () => {
    register('RESTAURANT_ADMIN');
    const res = await request(makeApp())
      .patch('/admin/orders/archive-completed')
      .set('Cookie', cookieFor('RESTAURANT_ADMIN'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, archivedCount: 2 });
  });
});

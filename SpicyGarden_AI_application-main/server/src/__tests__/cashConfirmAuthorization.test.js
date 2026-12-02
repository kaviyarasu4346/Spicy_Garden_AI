import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  users: new Map(),
  adminFindById: vi.fn(),
  kioskFindOne: vi.fn(),
  orderFindOne: vi.fn(),
  orderFindOneAndUpdate: vi.fn(),
  orderFindById: vi.fn(),
  paymentFindOne: vi.fn(),
  assignBillNumber: vi.fn(),
  resetCompletedKioskSession: vi.fn(),
  razorpayCreate: vi.fn(),
  loadOwnedActiveKioskSession: vi.fn(),
}));

vi.mock('../config/env.js', () => ({
  config: {
    jwt: { secret: 'cash-confirm-secret', expiresIn: '24h' },
    razorpay: { keyId: 'test-key', keySecret: 'test-secret' },
    restaurant: { taxPercentage: 5, kitchenQueueBuffer: 5 },
    trackingTokenTtlHours: 720,
  },
}));
vi.mock('mongoose', () => ({
  default: {
    connection: { client: { topology: { description: { type: 'Single' } } } },
    startSession: vi.fn(),
  },
}));
vi.mock('razorpay', () => ({
  default: class Razorpay {
    constructor() { this.orders = { create: mocks.razorpayCreate }; }
  },
}));
vi.mock('../models/AdminUser.js', () => ({
  default: { findById: mocks.adminFindById },
}));
vi.mock('../models/KioskSession.js', () => ({
  default: {
    findOne: mocks.kioskFindOne,
    updateOne: vi.fn(),
  },
}));
vi.mock('../models/Order.js', () => ({
  default: {
    findOne: mocks.orderFindOne,
    findOneAndUpdate: mocks.orderFindOneAndUpdate,
    findById: mocks.orderFindById,
    findByIdAndUpdate: vi.fn(),
    create: vi.fn(),
    deleteOne: vi.fn(),
    exists: vi.fn(),
    aggregate: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock('../models/Payment.js', () => ({
  default: {
    findOne: mocks.paymentFindOne,
    create: vi.fn(),
    deleteMany: vi.fn(),
  },
}));
vi.mock('../models/Counter.js', () => ({
  default: { findByIdAndUpdate: vi.fn(), create: vi.fn() },
}));
vi.mock('../services/billNumber.js', () => ({ assignBillNumber: mocks.assignBillNumber }));
vi.mock('../services/orderNumber.js', () => ({ generateOrderNumber: vi.fn() }));
vi.mock('../utils/sessionReset.js', () => ({
  resetCompletedKioskSession: mocks.resetCompletedKioskSession,
}));
vi.mock('../services/email.js', () => ({ sendOrderReceipt: vi.fn() }));
vi.mock('../services/chatOwnership.js', () => ({
  loadOwnedActiveKioskSession: mocks.loadOwnedActiveKioskSession,
}));

import paymentsRouter from '../routes/payments.js';

function selectable(value) {
  return { select: vi.fn().mockResolvedValue(value) };
}

function sorted(value) {
  return { sort: vi.fn().mockResolvedValue(value) };
}

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/payments', paymentsRouter);
  return app;
}

function cookieFor(id, tokenRole = 'KITCHEN_STAFF') {
  const token = jwt.sign(
    { id, email: `${id}@example.com`, role: tokenRole },
    'cash-confirm-secret'
  );
  return `admin_token=${token}`;
}

function registerUser(id, role, isActive = true) {
  mocks.users.set(id, { _id: id, role, isActive });
}

describe('POST /api/payments/cash-confirm authorization', () => {
  let session;
  let order;
  let payment;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.users.clear();
    mocks.adminFindById.mockImplementation((id) => selectable(mocks.users.get(id) || null));

    session = {
      _id: 'session-db-1',
      sessionId: 'KS-CASH-1',
      status: 'completed',
      save: vi.fn().mockResolvedValue(undefined),
    };
    order = {
      _id: 'order-cash-1',
      sessionId: 'session-db-1',
      orderNumber: 'SG-2001',
      paymentStatus: 'PAYMENT_PENDING',
      orderStatus: 'CONFIRMED',
      paymentMethod: 'PAY_AT_COUNTER',
      paidAt: null,
      grandTotal: 105,
      billNumber: null,
      businessDate: null,
      items: [{ name: 'Item', quantity: 1 }],
      statusHistory: [],
    };
    payment = {
      _id: 'payment-cash-1',
      orderId: 'order-cash-1',
      provider: 'cash',
      amount: 105,
      status: 'created',
      providerPaymentId: null,
      save: vi.fn().mockResolvedValue(undefined),
    };

    mocks.kioskFindOne.mockResolvedValue(session);
    mocks.loadOwnedActiveKioskSession.mockResolvedValue(session);
    mocks.orderFindOne.mockImplementation(() => sorted(order));
    mocks.orderFindOneAndUpdate.mockImplementation(async (_filter, update) => {
      Object.assign(order, update.$set);
      return order;
    });
    mocks.orderFindById.mockResolvedValue(order);
    mocks.paymentFindOne.mockResolvedValue(payment);
    mocks.assignBillNumber.mockResolvedValue({
      billNumber: 'SG-101',
      businessDate: '2026-07-31',
      dailySequence: 1,
      alreadyAssigned: false,
    });
    mocks.resetCompletedKioskSession.mockResolvedValue({ success: true });
  });

  it('returns 401 to an anonymous request before ownership lookup', async () => {
    const res = await request(makeApp())
      .post('/api/payments/cash-confirm')
      .send({ sessionId: 'KS-CASH-1' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Authentication required' });
    expect(mocks.kioskFindOne).not.toHaveBeenCalled();
  });

  it('returns 401 for an invalid user and a deactivated user', async () => {
    registerUser('deactivated', 'CASHIER', false);

    for (const id of ['missing-user', 'deactivated']) {
      const res = await request(makeApp())
        .post('/api/payments/cash-confirm')
        .set('Cookie', cookieFor(id, 'CASHIER'))
        .send({ sessionId: 'KS-CASH-1' });
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'Invalid or expired token' });
    }
    expect(mocks.kioskFindOne).not.toHaveBeenCalled();
  });

  it.each(['KITCHEN_STAFF', 'SUPPORT_AGENT'])(
    'returns 403 to authenticated role %s',
    async (role) => {
      registerUser(`user-${role}`, role);
      const res = await request(makeApp())
        .post('/api/payments/cash-confirm')
        .set('Cookie', cookieFor(`user-${role}`, 'SUPER_ADMIN'))
        .send({ sessionId: 'KS-CASH-1' });

      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'Insufficient permissions' });
      expect(mocks.kioskFindOne).not.toHaveBeenCalled();
    }
  );

  it.each(['CASHIER', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'])(
    'preserves the existing success response for %s',
    async (role) => {
      registerUser(`user-${role}`, role);
      const res = await request(makeApp())
        .post('/api/payments/cash-confirm')
        .set('Cookie', cookieFor(`user-${role}`, 'KITCHEN_STAFF'))
        .send({ sessionId: 'KS-CASH-1', amount: 1 });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        orderId: 'order-cash-1',
        orderNumber: 'SG-2001',
        billNumber: 'SG-101',
        businessDate: '2026-07-31',
      });
      expect(order.grandTotal).toBe(105);
      expect(payment.amount).toBe(105);
    }
  );
});

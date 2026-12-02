import crypto from 'crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  handlers: {},
  kioskFindOne: vi.fn(),
  orderFindOne: vi.fn(),
  orderCreate: vi.fn(),
  orderFindById: vi.fn(),
  orderFindOneAndUpdate: vi.fn(),
  orderCountDocuments: vi.fn(),
  paymentFindOne: vi.fn(),
  paymentCreate: vi.fn(),
  paymentFindOneAndUpdate: vi.fn(),
  kioskFindOneAndUpdate: vi.fn(),
  razorpayCreate: vi.fn(),
  generateOrderNumber: vi.fn(),
  assignBillNumber: vi.fn(),
  resetCompletedKioskSession: vi.fn(),
  loadOwnedActiveKioskSession: vi.fn(),
}));

vi.mock('express', () => ({
  Router: () => ({
    post: (path, ...handlers) => { mocks.handlers[path] = handlers[handlers.length - 1]; },
  }),
}));
vi.mock('../middleware/auth.js', () => ({
  authenticate: (_req, _res, next) => next(),
  authorize: () => (_req, _res, next) => next(),
}));
vi.mock('mongoose', () => ({
  default: {
    connection: { client: { topology: { description: { type: 'Single' } } } },
    startSession: vi.fn(),
  },
}));
vi.mock('razorpay', () => ({
  default: class Razorpay {
    constructor() { this.orders = { create: mocks.razorpayCreate, all: vi.fn() }; }
  },
}));
vi.mock('../config/env.js', () => ({
  config: {
    razorpay: { keyId: 'test-key', keySecret: 'test-secret' },
    restaurant: { taxPercentage: 5, kitchenQueueBuffer: 5 },
    trackingTokenTtlHours: 720,
  },
}));
vi.mock('../models/KioskSession.js', () => ({
  default: {
    findOne: mocks.kioskFindOne,
    findOneAndUpdate: mocks.kioskFindOneAndUpdate,
    updateOne: vi.fn(),
  },
}));
vi.mock('../models/Order.js', () => ({
  default: {
    findOne: mocks.orderFindOne,
    create: mocks.orderCreate,
    findById: mocks.orderFindById,
    findOneAndUpdate: mocks.orderFindOneAndUpdate,
    countDocuments: mocks.orderCountDocuments,
    findByIdAndUpdate: vi.fn(),
    deleteOne: vi.fn(),
    exists: vi.fn(),
    aggregate: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock('../models/Payment.js', () => ({
  default: {
    findOne: mocks.paymentFindOne,
    create: mocks.paymentCreate,
    findOneAndUpdate: mocks.paymentFindOneAndUpdate,
    deleteOne: vi.fn(),
    deleteMany: vi.fn(),
  },
}));
vi.mock('../models/Counter.js', () => ({
  default: { findByIdAndUpdate: vi.fn(), create: vi.fn() },
}));
vi.mock('../services/orderNumber.js', () => ({ generateOrderNumber: mocks.generateOrderNumber }));
vi.mock('../services/billNumber.js', () => ({ assignBillNumber: mocks.assignBillNumber }));
vi.mock('../utils/sessionReset.js', () => ({ resetCompletedKioskSession: mocks.resetCompletedKioskSession }));
vi.mock('../services/email.js', () => ({ sendOrderReceipt: vi.fn() }));
vi.mock('../services/chatOwnership.js', () => ({ loadOwnedActiveKioskSession: mocks.loadOwnedActiveKioskSession }));

await import('../routes/payments.js');

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function sorted(value) {
  return { sort: vi.fn().mockResolvedValue(value) };
}

function makeOrder(overrides = {}) {
  return {
    _id: 'order-1',
    orderNumber: 'SG-1001',
    paidAt: null,
    paymentStatus: 'PAYMENT_PENDING',
    orderStatus: 'PAYMENT_PENDING',
    paymentMethod: 'ONLINE',
    sessionId: 'kiosk-db-1',
    grandTotal: 106.05,
    estimatedMinutes: 20,
    statusHistory: [],
    save: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('payment route characterization', () => {
  let session;

  beforeEach(() => {
    vi.clearAllMocks();
    session = {
      _id: 'kiosk-db-1',
      sessionId: 'KS-PAY-1',
      status: 'active',
      orderType: 'takeaway',
      cart: [{
        itemId: 'menu-1',
        name: 'Discount Curry + addon',
        price: 101,
        quantity: 1,
        customisations: ['Extra Cheese'],
      }],
      save: vi.fn().mockResolvedValue(undefined),
    };
    mocks.kioskFindOne.mockResolvedValue(session);
    mocks.loadOwnedActiveKioskSession.mockResolvedValue(session);
    mocks.orderFindOne.mockReturnValue(sorted(null));
    mocks.generateOrderNumber.mockResolvedValue('SG-1001');
    mocks.razorpayCreate.mockResolvedValue({ id: 'rzp-order-1' });
    mocks.orderCreate.mockImplementation(async (data) => makeOrder({ ...data }));
    mocks.paymentCreate.mockResolvedValue({ _id: 'payment-1' });
    mocks.orderCountDocuments.mockResolvedValue(0);
    mocks.orderFindOneAndUpdate.mockImplementation(async (_filter, update) =>
      makeOrder({ ...update.$setOnInsert })
    );
    mocks.paymentFindOneAndUpdate.mockImplementation(async (_filter, update) => ({
      _id: 'payment-1',
      ...update.$setOnInsert,
    }));
    mocks.kioskFindOneAndUpdate.mockResolvedValue(session);
    mocks.assignBillNumber.mockResolvedValue({
      billNumber: 'SG-101',
      businessDate: '2026-07-31',
      dailySequence: 1,
    });
    mocks.resetCompletedKioskSession.mockResolvedValue({ success: true });
  });

  it('stores and returns server-calculated online totals from the cart snapshot', async () => {
    const res = response();
    await mocks.handlers['/create-order']({
      body: { sessionId: 'KS-PAY-1', mobileNumber: '9876543210', orderType: 'takeaway' },
    }, res);

    expect(res.statusCode).toBe(201);
    expect(mocks.razorpayCreate).toHaveBeenCalledWith(expect.objectContaining({ amount: 10605 }));
    expect(mocks.orderFindOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ checkoutKey: expect.any(String) }),
      { $setOnInsert: expect.objectContaining({
      subtotal: 101,
      tax: 5.05,
      grandTotal: 106.05,
      items: [expect.objectContaining({ price: 101, customisations: ['Extra Cheese'] })],
      }) },
      expect.objectContaining({ upsert: true })
    );
    expect(mocks.paymentFindOneAndUpdate).toHaveBeenCalledWith(
      expect.any(Object),
      { $setOnInsert: expect.objectContaining({ amount: 106.05 }) },
      expect.objectContaining({ upsert: true })
    );
    expect(res.body.amount).toBe(106.05);
  });

  it('rejects an invalid signature without mutating payment, order, bill, or session', async () => {
    const payment = {
      orderId: 'order-1',
      providerOrderId: 'rzp-order-1',
      status: 'created',
      save: vi.fn().mockResolvedValue(undefined),
    };
    const order = makeOrder();
    mocks.paymentFindOne.mockResolvedValue(payment);
    mocks.orderFindById.mockResolvedValue(order);
    const res = response();

    await mocks.handlers['/verify']({ body: {
      razorpay_order_id: 'rzp-order-1',
      razorpay_payment_id: 'pay-1',
      razorpay_signature: 'invalid',
      sessionId: 'KS-PAY-1',
    } }, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Payment verification failed' });
    expect(payment).toMatchObject({ status: 'created' });
    expect(order).toMatchObject({ paymentStatus: 'PAYMENT_PENDING', orderStatus: 'PAYMENT_PENDING' });
    expect(payment.save).not.toHaveBeenCalled();
    expect(order.save).not.toHaveBeenCalled();
    expect(mocks.paymentFindOne).not.toHaveBeenCalled();
    expect(mocks.assignBillNumber).not.toHaveBeenCalled();
    expect(mocks.kioskFindOneAndUpdate).not.toHaveBeenCalled();
    expect(mocks.resetCompletedKioskSession).not.toHaveBeenCalled();
  });

  it('returns repeated valid verification idempotently without changing paidAt or bill', async () => {
    const payment = {
      _id: 'payment-1',
      orderId: 'order-1',
      providerOrderId: 'rzp-order-1',
      providerPaymentId: null,
      amount: 106.05,
      status: 'created',
      save: vi.fn().mockResolvedValue(undefined),
    };
    const order = makeOrder();
    mocks.paymentFindOne.mockImplementation(async () => payment);
    mocks.orderFindById.mockImplementation(async () => order);
    mocks.orderFindOneAndUpdate.mockImplementation(async (_filter, update) => {
      Object.assign(order, update.$set);
      return order;
    });
    mocks.paymentFindOneAndUpdate.mockImplementation(async (_filter, update) => {
      Object.assign(payment, update.$set);
      return payment;
    });
    mocks.kioskFindOne.mockImplementation(async () => session);
    mocks.kioskFindOneAndUpdate.mockImplementation(async () => {
      if (session.status === 'completed') return null;
      session.status = 'completed';
      return session;
    });
    mocks.assignBillNumber.mockImplementation(async () => {
      Object.assign(order, {
        billNumber: 'SG-101',
        businessDate: '2026-07-31',
        dailySequence: 1,
      });
      return {
        billNumber: order.billNumber,
        businessDate: order.businessDate,
        dailySequence: order.dailySequence,
      };
    });
    const signature = crypto
      .createHmac('sha256', 'test-secret')
      .update('rzp-order-1|pay-1')
      .digest('hex');

    const invoke = async () => {
      const res = response();
      await mocks.handlers['/verify']({ body: {
        razorpay_order_id: 'rzp-order-1',
        razorpay_payment_id: 'pay-1',
        razorpay_signature: signature,
        sessionId: 'KS-PAY-1',
      } }, res);
      return res;
    };

    const first = await invoke();
    const originalPaidAt = order.paidAt;
    const repeated = await invoke();
    expect(first.statusCode).toBe(200);
    expect(repeated.statusCode).toBe(200);
    expect(first.body.billNumber).toBe('SG-101');
    expect(repeated.body.billNumber).toBe('SG-101');
    expect(order.paidAt).toBe(originalPaidAt);
    expect(payment.providerPaymentId).toBe('pay-1');
    expect(mocks.orderFindOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(mocks.paymentFindOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(mocks.assignBillNumber).toHaveBeenCalledTimes(1);
    expect(mocks.kioskFindOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(mocks.resetCompletedKioskSession).toHaveBeenCalledTimes(1);
  });
});

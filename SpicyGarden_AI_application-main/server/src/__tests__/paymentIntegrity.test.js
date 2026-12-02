import crypto from 'crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  handlers: {},
  topology: { type: 'Single' },
  startSession: vi.fn(),
  razorpayCreate: vi.fn(),
  razorpayAll: vi.fn(),
  kioskFindOne: vi.fn(),
  kioskFindOneAndUpdate: vi.fn(),
  orderFindOne: vi.fn(),
  orderFindById: vi.fn(),
  orderFindOneAndUpdate: vi.fn(),
  orderCountDocuments: vi.fn(),
  paymentFindOne: vi.fn(),
  paymentFindOneAndUpdate: vi.fn(),
  generateOrderNumber: vi.fn(),
  assignBillNumber: vi.fn(),
  resetCompletedKioskSession: vi.fn(),
  deliverReceiptOnce: vi.fn(),
  loadOwnedActiveKioskSession: vi.fn(),
}));

vi.mock('express', () => ({
  Router: () => ({
    post: (path, ...handlers) => { mocks.handlers[path] = handlers.at(-1); },
  }),
}));
vi.mock('../middleware/auth.js', () => ({
  authenticate: (_req, _res, next) => next(),
  authorize: () => (_req, _res, next) => next(),
}));
vi.mock('mongoose', () => ({
  default: {
    connection: { client: { topology: { description: mocks.topology } } },
    startSession: mocks.startSession,
  },
}));
vi.mock('razorpay', () => ({
  default: class Razorpay {
    constructor() {
      this.orders = { create: mocks.razorpayCreate, all: mocks.razorpayAll };
    }
  },
}));
vi.mock('../config/env.js', () => ({
  config: {
    razorpay: { keyId: 'test-key', keySecret: 'test-secret' },
    restaurant: { taxPercentage: 5, kitchenQueueBuffer: 5 },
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
    findById: mocks.orderFindById,
    findOneAndUpdate: mocks.orderFindOneAndUpdate,
    countDocuments: mocks.orderCountDocuments,
    create: vi.fn(),
    findByIdAndUpdate: vi.fn(),
    deleteOne: vi.fn(),
    exists: vi.fn(),
    aggregate: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock('../models/Payment.js', () => ({
  default: {
    findOne: mocks.paymentFindOne,
    findOneAndUpdate: mocks.paymentFindOneAndUpdate,
    create: vi.fn(),
    deleteOne: vi.fn(),
    deleteMany: vi.fn(),
  },
}));
vi.mock('../services/orderNumber.js', () => ({ generateOrderNumber: mocks.generateOrderNumber }));
vi.mock('../services/billNumber.js', () => ({ assignBillNumber: mocks.assignBillNumber }));
vi.mock('../utils/sessionReset.js', () => ({ resetCompletedKioskSession: mocks.resetCompletedKioskSession }));
vi.mock('../services/receiptDelivery.js', () => ({ deliverReceiptOnce: mocks.deliverReceiptOnce }));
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

function signature(providerOrderId = 'rzp-order-1', providerPaymentId = 'pay-1') {
  return crypto.createHmac('sha256', 'test-secret')
    .update(`${providerOrderId}|${providerPaymentId}`)
    .digest('hex');
}

function sorted(value) {
  return { sort: vi.fn().mockResolvedValue(value) };
}

let kiosk;
let order;
let payment;
let providerOrder;
let failOrderPersistence;
let failBillOnce;
let failSessionOnce;

function setupStatefulMocks() {
  kiosk = {
    _id: 'kiosk-db-1',
    sessionId: 'KS-PAY-1',
    status: 'active',
    orderType: 'takeaway',
    cart: [{ itemId: 'menu-1', name: 'Curry', price: 101, quantity: 1, customisations: [] }],
  };
  order = null;
  payment = null;
  providerOrder = null;
  failOrderPersistence = false;
  failBillOnce = false;
  failSessionOnce = false;

  mocks.kioskFindOne.mockImplementation(async (filter) =>
    filter.sessionId === kiosk.sessionId ? kiosk : null
  );
  mocks.loadOwnedActiveKioskSession.mockImplementation(async (_req, _res, sessionId) =>
    sessionId === kiosk.sessionId ? kiosk : null
  );
  mocks.kioskFindOneAndUpdate.mockImplementation(async () => {
    if (failSessionOnce) {
      failSessionOnce = false;
      throw new Error('session unavailable');
    }
    if (kiosk.status === 'completed') return null;
    kiosk.status = 'completed';
    return kiosk;
  });
  mocks.orderFindOne.mockImplementation(() => sorted(
    order?.paymentStatus === 'PAYMENT_PENDING' ? order : null
  ));
  mocks.orderFindById.mockImplementation(async (id) => id === order?._id ? order : null);
  mocks.orderCountDocuments.mockResolvedValue(0);
  mocks.orderFindOneAndUpdate.mockImplementation(async (filter, update) => {
    if (update.$setOnInsert) {
      if (failOrderPersistence) {
        failOrderPersistence = false;
        throw new Error('local order write failed');
      }
      if (!order) order = { _id: 'order-1', ...update.$setOnInsert };
      return order;
    }
    if (!order || filter._id !== order._id) return null;
    if (order.paymentStatus === 'PAYMENT_SUCCESS') return null;
    Object.assign(order, update.$set);
    return order;
  });
  mocks.paymentFindOne.mockImplementation(async (filter) => {
    if (!payment) return null;
    if (filter.providerOrderId) return filter.providerOrderId === payment.providerOrderId ? payment : null;
    if (filter.orderId) return String(filter.orderId) === String(payment.orderId) ? payment : null;
    if (filter.checkoutKey) return filter.checkoutKey === payment.checkoutKey ? payment : null;
    if (filter._id) return String(filter._id) === String(payment._id) ? payment : null;
    return null;
  });
  mocks.paymentFindOneAndUpdate.mockImplementation(async (_filter, update) => {
    if (update.$setOnInsert) {
      if (!payment) payment = { _id: 'payment-1', ...update.$setOnInsert };
      return payment;
    }
    if (!payment || payment.status === 'captured') return null;
    Object.assign(payment, update.$set);
    return payment;
  });
  mocks.razorpayCreate.mockImplementation(async (data) => {
    if (providerOrder) throw new Error('receipt already exists');
    providerOrder = { id: 'rzp-order-1', ...data };
    return providerOrder;
  });
  mocks.razorpayAll.mockImplementation(async () => ({ items: providerOrder ? [providerOrder] : [] }));
  mocks.generateOrderNumber.mockResolvedValue('SG-1001');
  mocks.assignBillNumber.mockImplementation(async () => {
    if (failBillOnce) {
      failBillOnce = false;
      throw new Error('bill counter unavailable');
    }
    if (!order.billNumber) {
      Object.assign(order, { billNumber: 'SG-101', businessDate: '2026-08-01', dailySequence: 1 });
    }
    return {
      billNumber: order.billNumber,
      businessDate: order.businessDate,
      dailySequence: order.dailySequence,
      alreadyAssigned: true,
    };
  });
}

async function createOnline(extra = {}) {
  const res = response();
  await mocks.handlers['/create-order']({ body: {
    sessionId: kiosk.sessionId,
    mobileNumber: '9876543210',
    orderType: 'takeaway',
    amount: 1,
    grandTotal: 1,
    paymentStatus: 'PAYMENT_SUCCESS',
    billNumber: 'ATTACKER',
    ...extra,
  } }, res);
  return res;
}

async function verify(extra = {}) {
  const body = {
    razorpay_order_id: 'rzp-order-1',
    razorpay_payment_id: 'pay-1',
    razorpay_signature: signature(),
    sessionId: kiosk.sessionId,
    ...extra,
  };
  const res = response();
  await mocks.handlers['/verify']({ body }, res);
  return res;
}

describe('Batch 4 payment integrity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.topology.type = 'Single';
    mocks.startSession.mockResolvedValue({
      withTransaction: vi.fn(async (callback) => callback()),
      endSession: vi.fn(),
    });
    mocks.resetCompletedKioskSession.mockResolvedValue({ success: true });
    setupStatefulMocks();
  });

  it.each(['invalid', '', 'abcd'])('rejects malformed signature %j without any durable lookup or mutation', async (bad) => {
    const res = await verify({ razorpay_signature: bad });
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Payment verification failed' });
    expect(mocks.paymentFindOne).not.toHaveBeenCalled();
    expect(mocks.orderFindOneAndUpdate).not.toHaveBeenCalled();
    expect(mocks.assignBillNumber).not.toHaveBeenCalled();
    expect(mocks.kioskFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('returns one logical server-authoritative result for concurrent creation', async () => {
    const [first, second] = await Promise.all([createOnline(), createOnline()]);
    expect(first.statusCode).toBe(201);
    expect(second.body).toEqual(first.body);
    expect(first.body.amount).toBe(106.05);
    expect(order.grandTotal).toBe(106.05);
    expect(payment.amount).toBe(106.05);
    expect(order.billNumber).not.toBe('ATTACKER');
    expect(mocks.razorpayCreate).toHaveBeenCalledTimes(1);
    expect(mocks.orderFindOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(mocks.paymentFindOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  it('recovers the provider order after provider success and uncertain local persistence', async () => {
    failOrderPersistence = true;
    const failed = await createOnline();
    expect(failed.statusCode).toBe(500);
    const retried = await createOnline();
    expect(retried.statusCode).toBe(201);
    expect(retried.body.razorpayOrderId).toBe(providerOrder.id);
    expect(mocks.razorpayCreate).toHaveBeenCalledTimes(2);
    expect(mocks.razorpayAll).toHaveBeenCalledTimes(1);
  });

  it('recovers the durable winner after a cross-process duplicate-key race', async () => {
    const checkoutKey = 'online:kiosk-db-1:0';
    order = {
      _id: 'winner-order', orderNumber: 'SG-1001', sessionId: kiosk._id,
      checkoutKey, grandTotal: 106.05, paymentStatus: 'PAYMENT_PENDING',
      orderStatus: 'PAYMENT_PENDING', paymentMethod: 'ONLINE',
    };
    payment = {
      _id: 'winner-payment', orderId: order._id, checkoutKey,
      providerOrderId: 'rzp-order-1', amount: 106.05, status: 'created',
    };
    providerOrder = {
      id: 'rzp-order-1', receipt: kiosk.sessionId, amount: 10605, currency: 'INR',
    };
    mocks.orderFindOne.mockImplementation((filter) =>
      filter.checkoutKey ? Promise.resolve(order) : sorted(null)
    );
    const duplicate = Object.assign(new Error('duplicate key'), { code: 11000 });
    mocks.orderFindOneAndUpdate.mockRejectedValue(duplicate);

    const result = await createOnline();

    expect(result.statusCode).toBe(201);
    expect(result.body.orderId).toBe('winner-order');
    expect(result.body.razorpayOrderId).toBe('rzp-order-1');
    expect(mocks.razorpayAll).toHaveBeenCalledTimes(1);
  });

  it('rejects provider, ownership, and stored-amount mismatches without mutation', async () => {
    await createOnline();
    const originalSessionId = order.sessionId;
    order.sessionId = 'another-session';
    const wrongOwner = await verify();
    expect(wrongOwner.statusCode).toBe(400);
    order.sessionId = originalSessionId;
    payment.amount = 1;
    const wrongAmount = await verify();
    expect(wrongAmount.statusCode).toBe(400);
    const wrongProvider = await verify({ razorpay_order_id: 'unknown', razorpay_signature: signature('unknown') });
    expect(wrongProvider.statusCode).toBe(400);
    expect(order.paymentStatus).toBe('PAYMENT_PENDING');
    expect(payment.status).toBe('created');
    expect(mocks.assignBillNumber).not.toHaveBeenCalled();
  });

  it('rejects incompatible orders and a different stored provider payment ID without mutation', async () => {
    await createOnline();
    order.orderStatus = 'CANCELLED';
    const cancelled = await verify();
    expect(cancelled.statusCode).toBe(400);
    expect(order.paymentStatus).toBe('PAYMENT_PENDING');
    order.orderStatus = 'PAYMENT_PENDING';
    payment.status = 'captured';
    payment.providerPaymentId = 'different-payment';
    const mismatchedPayment = await verify();
    expect(mismatchedPayment.statusCode).toBe(400);
    expect(order.paidAt).toBeUndefined();
    expect(mocks.assignBillNumber).not.toHaveBeenCalled();
  });

  it('finalizes once and returns repeated and concurrent verification idempotently', async () => {
    await createOnline();
    const [first, concurrent] = await Promise.all([verify(), verify()]);
    const paidAt = order.paidAt;
    const repeated = await verify();
    expect(first.statusCode).toBe(200);
    expect(concurrent.body).toEqual(first.body);
    expect(repeated.body).toEqual(first.body);
    expect(order.paidAt).toBe(paidAt);
    expect(mocks.assignBillNumber).toHaveBeenCalledTimes(1);
    expect(mocks.orderFindOneAndUpdate).toHaveBeenCalledTimes(2); // creation + one payment transition
    expect(mocks.kioskFindOneAndUpdate).toHaveBeenCalledTimes(2); // first transition + idempotent retry check
    expect(mocks.resetCompletedKioskSession).toHaveBeenCalledTimes(1);
    expect(mocks.deliverReceiptOnce).not.toHaveBeenCalled();
  });

  it('recovers safely after bill allocation failure', async () => {
    await createOnline();
    failBillOnce = true;
    const failed = await verify();
    const paidAt = order.paidAt;
    expect(failed.statusCode).toBe(500);
    expect(order.paymentStatus).toBe('PAYMENT_SUCCESS');
    expect(payment.status).toBe('captured');
    expect(order.billNumber).toBeUndefined();
    expect(kiosk.status).toBe('active');

    const retried = await verify();
    expect(retried.statusCode).toBe(200);
    expect(order.paidAt).toBe(paidAt);
    expect(order.billNumber).toBe('SG-101');
  });

  it('recovers session completion without another bill or paidAt transition', async () => {
    await createOnline();
    failSessionOnce = true;
    const failed = await verify();
    const paidAt = order.paidAt;
    expect(failed.statusCode).toBe(500);
    expect(order.billNumber).toBe('SG-101');
    const billCalls = mocks.assignBillNumber.mock.calls.length;

    const retried = await verify();
    expect(retried.statusCode).toBe(200);
    expect(order.paidAt).toBe(paidAt);
    expect(mocks.assignBillNumber).toHaveBeenCalledTimes(billCalls);
    expect(kiosk.status).toBe('completed');
  });

  it('uses transactions when supported and the guarded fallback otherwise', async () => {
    await createOnline();
    mocks.topology.type = 'ReplicaSetWithPrimary';
    const transactionSession = await mocks.startSession();
    mocks.startSession.mockResolvedValue(transactionSession);
    const transacted = await verify();
    expect(transacted.statusCode).toBe(200);
    expect(transactionSession.withTransaction).toHaveBeenCalledTimes(1);
    expect(mocks.assignBillNumber).toHaveBeenCalledWith(order._id, { session: transactionSession });
    expect(transactionSession.endSession).toHaveBeenCalledTimes(1);

    setupStatefulMocks();
    vi.clearAllMocks();
    mocks.topology.type = 'Single';
    mocks.generateOrderNumber.mockResolvedValue('SG-1001');
    await createOnline();
    const standalone = await verify();
    expect(standalone.statusCode).toBe(200);
    expect(mocks.startSession).not.toHaveBeenCalled();
  });
});

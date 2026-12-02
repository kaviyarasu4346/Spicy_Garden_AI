import crypto from 'crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const VALID_SIG = crypto
  .createHmac('sha256', 'test-secret')
  .update('razorpay-order-1|pay-123456')
  .digest('hex');

const mocks = vi.hoisted(() => ({
  handlers: {},
  findPayment: vi.fn(),
  findOneAndUpdatePayment: vi.fn(),
  savePayment: vi.fn(),
  findByIdOrder: vi.fn(),
  findOneAndUpdateOrder: vi.fn(),
  saveOrder: vi.fn(),
  findOneSession: vi.fn(),
  findOneAndUpdateSession: vi.fn(),
  saveSession: vi.fn(),
  resetCompletedKioskSession: vi.fn(),
  sendOrderReceipt: vi.fn(),
  deliverReceiptOnce: vi.fn(),
  assignBillNumber: vi.fn(),
  counterFindByIdAndUpdate: vi.fn(),
  orderAggregate: vi.fn(),
  loadOwnedActiveKioskSession: vi.fn(),
}));

vi.mock("express", () => ({
  Router: () => ({
    post: (path, ...handlers) => {
      mocks.handlers[path] = handlers[handlers.length - 1];
    },
  }),
}));

vi.mock("../middleware/auth.js", () => ({
  authenticate: (_req, _res, next) => next(),
  authorize: () => (_req, _res, next) => next(),
}));

vi.mock("mongoose", () => ({
  default: {
    connection: {
      client: {
        topology: { description: { type: "Single" } },
      },
    },
  },
}));

vi.mock("razorpay", () => ({
  default: class Razorpay {
    constructor() {
      this.orders = { create: vi.fn(), all: vi.fn() };
    }
  },
}));

vi.mock("../config/env.js", () => ({
  config: {
    razorpay: { keyId: "test-key", keySecret: "test-secret" },
    restaurant: { taxPercentage: 5, kitchenQueueBuffer: 5 },
    email: { from: "Spicy Garden <test@gmail.com>" },
  },
}));

vi.mock("../models/KioskSession.js", () => ({
  default: {
    findOne: mocks.findOneSession,
    findOneAndUpdate: mocks.findOneAndUpdateSession,
  },
}));

vi.mock("../models/Order.js", () => ({
  default: {
    findById: mocks.findByIdOrder,
    findOneAndUpdate: mocks.findOneAndUpdateOrder,
    countDocuments: vi.fn(),
    aggregate: mocks.orderAggregate,
  },
}));

vi.mock("../models/Payment.js", () => ({
  default: {
    findOne: mocks.findPayment,
    findOneAndUpdate: mocks.findOneAndUpdatePayment,
  },
}));

vi.mock("../models/Counter.js", () => ({
  default: {
    findByIdAndUpdate: mocks.counterFindByIdAndUpdate,
    create: vi.fn(),
  },
}));

vi.mock("../services/billNumber.js", () => ({
  assignBillNumber: mocks.assignBillNumber,
}));

vi.mock("../utils/sessionReset.js", () => ({
  resetCompletedKioskSession: mocks.resetCompletedKioskSession,
}));
vi.mock("../services/chatOwnership.js", () => ({
  loadOwnedActiveKioskSession: mocks.loadOwnedActiveKioskSession,
}));

vi.mock("../services/email.js", () => ({
  sendOrderReceipt: mocks.sendOrderReceipt,
}));
vi.mock("../services/receiptDelivery.js", () => ({
  deliverReceiptOnce: mocks.deliverReceiptOnce,
}));

await import("../routes/payments.js");

function makeResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function makeOrder(overrides = {}) {
  const order = {
    _id: "order-razor-1",
    orderNumber: "SG-2001",
    email: "customer@example.com",
    emailStatus: null,
    paymentStatus: "PAYMENT_PENDING",
    orderStatus: "PAYMENT_PENDING",
    paymentMethod: "ONLINE",
    sessionId: "session-razor-1",
    grandTotal: 210,
    customerName: "Test Customer",
    items: [{ name: "Paneer Tikka", price: 200, quantity: 1, customisations: [] }],
    statusHistory: [],
    toObject() {
      const { toObject, save, ...rest } = this;
      return { ...rest };
    },
    save: mocks.saveOrder,
    ...overrides,
  };
  return order;
}

describe("POST /verify", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findPayment.mockResolvedValue({
      _id: "payment-razor-1",
      orderId: "order-razor-1",
      providerOrderId: "razorpay-order-1",
      providerPaymentId: null,
      status: "created",
      amount: 210,
      save: mocks.savePayment,
    });

    mocks.findByIdOrder.mockImplementation((id) => {
      if (id === "order-razor-1") {
        return makeOrder({ _id: id });
      }
      return null;
    });

    mocks.findOneAndUpdateOrder.mockImplementation((filter, update, opts) => {
      const order = makeOrder({ _id: filter._id });
      order.paidAt = new Date();
      order.paymentStatus = "PAYMENT_SUCCESS";
      order.orderStatus = "CONFIRMED";
      if (update.$set?.estimatedMinutes) {
        order.estimatedMinutes = update.$set.estimatedMinutes;
        order.estimatedReadyAt = update.$set.estimatedReadyAt;
      }
      return order;
    });

    mocks.findOneAndUpdatePayment.mockImplementation(async (_filter, update) => ({
      _id: "payment-razor-1",
      orderId: "order-razor-1",
      providerOrderId: "razorpay-order-1",
      amount: 210,
      ...update.$set,
    }));

    const ownedSession = {
      _id: "session-razor-1",
      sessionId: "KS-RAZOR-1",
      status: "active",
      save: mocks.saveSession,
    };
    mocks.findOneSession.mockResolvedValue(ownedSession);
    mocks.loadOwnedActiveKioskSession.mockResolvedValue(ownedSession);
    mocks.findOneAndUpdateSession.mockResolvedValue({
      _id: "session-razor-1",
      sessionId: "KS-RAZOR-1",
      status: "completed",
    });

    mocks.assignBillNumber.mockResolvedValue({
      billNumber: "SG-101",
      businessDate: "2026-07-30",
      dailySequence: 1,
      alreadyAssigned: false,
    });

    mocks.counterFindByIdAndUpdate.mockResolvedValue({ _id: "orderNumber", seq: 1001 });
    mocks.orderAggregate.mockResolvedValue([]);
    mocks.savePayment.mockResolvedValue(true);
    mocks.saveOrder.mockResolvedValue(true);
    mocks.saveSession.mockResolvedValue(true);
    mocks.resetCompletedKioskSession.mockResolvedValue({ success: true });
    mocks.sendOrderReceipt.mockRejectedValue(new Error("SMTP connection refused"));
    mocks.deliverReceiptOnce.mockRejectedValue(new Error("SMTP connection refused"));
  });

  it("returns success with bill fields from assignBillNumber result", async () => {
    const req = {
      body: {
        razorpay_order_id: "razorpay-order-1",
        razorpay_payment_id: "pay-123456",
        razorpay_signature: VALID_SIG,
        sessionId: "KS-RAZOR-1",
      },
    };
    const res = makeResponse();

    await mocks.handlers["/verify"](req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.billNumber).toBe("SG-101");
    expect(res.body.businessDate).toBe("2026-07-30");
    expect(res.body.dailySequence).toBe(1);
    expect(res.body.estimatedMinutes).toBeDefined();
    expect(res.body).not.toHaveProperty("error");
    expect(res.body).not.toHaveProperty("emailSent");
  });

  it("does not return HTTP 500 when payment verification succeeds", async () => {
    const req = {
      body: {
        razorpay_order_id: "razorpay-order-1",
        razorpay_payment_id: "pay-123456",
        razorpay_signature: VALID_SIG,
        sessionId: "KS-RAZOR-1",
      },
    };
    const res = makeResponse();

    await mocks.handlers["/verify"](req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("does not call sendOrderReceipt during verify", async () => {
    const req = {
      body: {
        razorpay_order_id: "razorpay-order-1",
        razorpay_payment_id: "pay-123456",
        razorpay_signature: VALID_SIG,
        sessionId: "KS-RAZOR-1",
      },
    };
    const res = makeResponse();

    await mocks.handlers["/verify"](req, res);

    expect(mocks.findPayment).toHaveBeenCalledTimes(1);
    expect(mocks.findOneAndUpdateOrder).toHaveBeenCalledTimes(1);
    expect(mocks.sendOrderReceipt).toHaveBeenCalledTimes(0);
    expect(mocks.deliverReceiptOnce).toHaveBeenCalledTimes(0);
  });

  it("returns dailySequence from assignBillNumber in response", async () => {
    const req = {
      body: {
        razorpay_order_id: "razorpay-order-1",
        razorpay_payment_id: "pay-123456",
        razorpay_signature: VALID_SIG,
        sessionId: "KS-RAZOR-1",
      },
    };
    const res = makeResponse();

    await mocks.handlers["/verify"](req, res);

    expect(res.body.dailySequence).toBe(1);
    expect(res.body.billNumber).toBe("SG-101");
    expect(res.body.businessDate).toBe("2026-07-30");
  });
});

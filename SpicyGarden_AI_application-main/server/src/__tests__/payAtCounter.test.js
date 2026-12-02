import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handlers: {},
  topology: { type: "Single" },
  startSession: vi.fn(),
  kioskFindOne: vi.fn(),
  kioskUpdateOne: vi.fn(),
  kioskFindOneAndUpdate: vi.fn(),
  orderFindOne: vi.fn(),
  orderFindOneAndUpdate: vi.fn(),
  orderFindById: vi.fn(),
  orderExists: vi.fn(),
  orderCreate: vi.fn(),
  orderFindByIdAndUpdate: vi.fn(),
  orderDeleteOne: vi.fn(),
  orderCountDocuments: vi.fn(),
  paymentFindOne: vi.fn(),
  paymentCreate: vi.fn(),
  paymentDeleteMany: vi.fn(),
  paymentDeleteOne: vi.fn(),
  paymentFindOneAndUpdate: vi.fn(),
  razorpayCreate: vi.fn(),
  resetCompletedKioskSession: vi.fn(),
  sendOrderReceipt: vi.fn(),
  counterFindByIdAndUpdate: vi.fn(),
  assignBillNumber: vi.fn(),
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
        topology: {
          description: mocks.topology,
        },
      },
    },
    startSession: mocks.startSession,
  },
}));

vi.mock("razorpay", () => ({
  default: class Razorpay {
    constructor() {
      this.orders = { create: mocks.razorpayCreate, all: vi.fn() };
    }
  },
}));

vi.mock("../config/env.js", () => ({
  config: {
    razorpay: { keyId: "test-key", keySecret: "test-secret" },
    restaurant: { taxPercentage: 5, kitchenQueueBuffer: 5 },
    trackingTokenTtlHours: 720,
  },
}));

vi.mock("../models/KioskSession.js", () => ({
  default: {
    findOne: mocks.kioskFindOne,
    findOneAndUpdate: mocks.kioskFindOneAndUpdate,
    updateOne: mocks.kioskUpdateOne,
  },
}));

vi.mock("../models/Order.js", () => ({
  default: {
    findOne: mocks.orderFindOne,
    findOneAndUpdate: mocks.orderFindOneAndUpdate,
    findById: mocks.orderFindById,
    exists: mocks.orderExists,
    create: mocks.orderCreate,
    findByIdAndUpdate: mocks.orderFindByIdAndUpdate,
    deleteOne: mocks.orderDeleteOne,
    countDocuments: mocks.orderCountDocuments,
  },
}));

vi.mock("../models/Payment.js", () => ({
  default: {
    findOne: mocks.paymentFindOne,
    create: mocks.paymentCreate,
    deleteMany: mocks.paymentDeleteMany,
    deleteOne: mocks.paymentDeleteOne,
    findOneAndUpdate: mocks.paymentFindOneAndUpdate,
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

vi.mock("../services/email.js", () => ({
  sendOrderReceipt: mocks.sendOrderReceipt,
}));
vi.mock("../services/chatOwnership.js", () => ({
  loadOwnedActiveKioskSession: mocks.loadOwnedActiveKioskSession,
}));

await import("../routes/payments.js");

let kioskSession;
let persistedOrder;
let persistedPayment;

function makeKioskSession() {
  const session = {
    _id: "kiosk-session-1",
    sessionId: "KS-TEST-1",
    status: "active",
    orderType: "takeaway",
    mobileNumber: "9876543210",
    email: null,
    tableNumber: null,
    cart: [
      {
        itemId: "menu-item-1",
        name: "Paneer Tikka",
        price: 200,
        quantity: 1,
        customisations: [],
        specialInstructions: "",
        image: null,
      },
    ],
    save: vi.fn(async () => session),
  };
  return session;
}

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

function orderQueryResult(value) {
  return {
    sort: vi.fn().mockResolvedValue(value),
  };
}

function selectableResult(value) {
  return {
    select: vi.fn().mockResolvedValue(value),
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
}

function latestOrderQuery() {
  return {
    sort: () => ({
      select: () => ({
        lean: vi.fn().mockResolvedValue(null),
      }),
    }),
  };
}

async function invokePayAtCounter(overrides = {}) {
  const req = {
    body: {
      sessionId: kioskSession.sessionId,
      mobileNumber: kioskSession.mobileNumber,
      email: "",
      orderType: "takeaway",
      tableNumber: "",
      customerName: "Test Customer",
      ...overrides,
    },
  };
  const res = makeResponse();
  await mocks.handlers["/pay-at-counter"](req, res);
  return res;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.topology.type = "Single";
  kioskSession = makeKioskSession();
  persistedOrder = null;
  persistedPayment = null;

  mocks.kioskFindOne.mockResolvedValue(kioskSession);
  mocks.loadOwnedActiveKioskSession.mockResolvedValue(kioskSession);
  mocks.kioskUpdateOne.mockResolvedValue({ acknowledged: true });
  mocks.kioskFindOneAndUpdate.mockResolvedValue(null);
  mocks.orderFindOne.mockImplementation(() => orderQueryResult(null));
  mocks.orderExists.mockResolvedValue(false);
  mocks.orderCreate.mockImplementation(async (input) => {
    const data = Array.isArray(input) ? input[0] : input;
    persistedOrder = {
      _id: "order-1",
      trackingTokenHash: null,
      trackingTokenExpiresAt: null,
      ...data,
      toObject() {
        return { ...this };
      },
      save: vi.fn().mockResolvedValue(true),
    };
    return Array.isArray(input) ? [persistedOrder] : persistedOrder;
  });
  mocks.orderFindByIdAndUpdate.mockImplementation(async (_id, update) => {
    persistedOrder = {
      _id,
      ...persistedOrder,
      ...update.$set,
      toObject() {
        return { ...this };
      },
    };
    return persistedOrder;
  });
  mocks.orderDeleteOne.mockResolvedValue({ deletedCount: 1 });
  mocks.orderCountDocuments.mockResolvedValue(0);
  mocks.paymentFindOne.mockResolvedValue(null);
  mocks.paymentCreate.mockImplementation(async (input) => {
    const data = Array.isArray(input) ? input[0] : input;
    persistedPayment = { _id: "payment-1", ...data };
    return Array.isArray(input) ? [persistedPayment] : persistedPayment;
  });
  mocks.paymentFindOneAndUpdate.mockImplementation(async (_filter, update) => {
    if (!persistedPayment) {
      persistedPayment = { _id: "payment-1", ...update.$setOnInsert };
    }
    return persistedPayment;
  });
  mocks.orderFindOneAndUpdate.mockImplementation((filter, update) => {
    if (update.$setOnInsert) {
      if (!persistedOrder) {
        persistedOrder = { _id: "order-1", ...update.$setOnInsert };
      }
      return persistedOrder;
    }
    if (!persistedOrder) return null;
    if (update.$set?.receiptEmailClaimId && persistedOrder.receiptEmailClaimId) {
      return selectableResult(null);
    }
    if (filter.receiptEmailClaimId && filter.receiptEmailClaimId !== persistedOrder.receiptEmailClaimId) {
      return selectableResult(null);
    }
    Object.assign(persistedOrder, update.$set || {});
    for (const key of Object.keys(update.$unset || {})) persistedOrder[key] = null;
    return selectableResult(persistedOrder);
  });
  mocks.assignBillNumber.mockResolvedValue({
    billNumber: "SG-101",
    businessDate: "2026-07-30",
    dailySequence: 1,
    alreadyAssigned: false,
  });
  mocks.counterFindByIdAndUpdate.mockResolvedValue({ _id: "orderNumber", seq: 1001 });
  mocks.paymentDeleteMany.mockResolvedValue({ deletedCount: 1 });
  mocks.paymentDeleteOne.mockResolvedValue({ deletedCount: 1 });
  mocks.razorpayCreate.mockResolvedValue({ id: "razorpay-order-1" });
  mocks.resetCompletedKioskSession.mockResolvedValue({ success: true });
  mocks.sendOrderReceipt.mockResolvedValue({ success: true, messageId: "smtp-1" });
  mocks.startSession.mockResolvedValue({
    withTransaction: vi.fn(async (callback) => callback()),
    endSession: vi.fn().mockResolvedValue(undefined),
  });
});

describe("POST /payments/pay-at-counter", () => {
  it("returns a successful Pay-at-Counter response", async () => {
    const res = await invokePayAtCounter();

    expect(res.statusCode).toBe(201);
    expect(res.body).toMatchObject({
      success: true,
      message: "Order placed successfully. Please pay at the counter.",
      orderId: "order-1",
      orderNumber: "SG-1001",
      billNumber: "SG-101",
      businessDate: "2026-07-30",
      paymentMethod: "pay_at_counter",
      paymentStatus: "pending",
      emailSent: false,
    });
  });

  it("stores the grand total in rupees without dividing by 100", async () => {
    await invokePayAtCounter();

    expect(persistedOrder.subtotal).toBe(200);
    expect(persistedOrder.tax).toBe(10);
    expect(persistedOrder.grandTotal).toBe(210);
    expect(persistedPayment.amount).toBe(210);
  });

  it("uses the schema-valid created status for a pending counter payment", async () => {
    await invokePayAtCounter();

    expect(persistedPayment).toMatchObject({
      provider: "cash",
      status: "created",
      providerOrderId: "PAY_AT_COUNTER-SG-1001",
    });
    expect(persistedOrder).toMatchObject({
      paymentMethod: "PAY_AT_COUNTER",
      paymentStatus: "PAYMENT_PENDING",
    });
  });

  it("creates the Order and Payment in one transaction and links them", async () => {
    mocks.topology.type = "ReplicaSetWithPrimary";
    const mongoSession = await mocks.startSession();
    mocks.startSession.mockResolvedValue(mongoSession);

    await invokePayAtCounter();

    expect(mongoSession.withTransaction).toHaveBeenCalledOnce();
    expect(persistedPayment.orderId).toBe(persistedOrder._id);
    expect(kioskSession.save).toHaveBeenCalledWith({ session: mongoSession });
    expect(mongoSession.endSession).toHaveBeenCalledOnce();
  });

  it("compensates a Payment failure without leaving an incomplete Order", async () => {
    mocks.paymentCreate.mockRejectedValueOnce(new Error("payment insert failed"));

    const res = await invokePayAtCounter();

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({
      success: false,
      error: "Unable to place your order at the counter. Please try again.",
      code: "PAY_AT_COUNTER_FAILED",
    });
    expect(mocks.paymentDeleteMany).not.toHaveBeenCalled();
    expect(mocks.orderDeleteOne).toHaveBeenCalledWith({ _id: "order-1" });
    expect(mocks.kioskUpdateOne).toHaveBeenCalledWith(
      { _id: kioskSession._id },
      { $set: { status: "active" } }
    );
  });

  it("returns the existing successful order when the request is retried", async () => {
    const firstResponse = await invokePayAtCounter();
    const completedOrder = persistedOrder;
    const completedPayment = persistedPayment;
    kioskSession.status = "completed";
    mocks.orderFindOne.mockImplementation(() => orderQueryResult(completedOrder));
    mocks.paymentFindOne.mockResolvedValue(completedPayment);

    const retryResponse = await invokePayAtCounter();

    expect(firstResponse.statusCode).toBe(201);
    expect(retryResponse.statusCode).toBe(200);
    expect(retryResponse.body.orderId).toBe(completedOrder._id);
    expect(mocks.orderCreate).toHaveBeenCalledTimes(1);
    expect(mocks.paymentCreate).toHaveBeenCalledTimes(1);
  });

  it("never deletes or rewrites a pre-existing Order during standalone compensation", async () => {
    const preExistingOrder = {
      _id: "pre-existing-order",
      orderNumber: "SG-0999",
      sessionId: kioskSession._id,
      paymentMethod: "PAY_AT_COUNTER",
      paymentStatus: "PAYMENT_PENDING",
      orderStatus: "CONFIRMED",
      grandTotal: 210,
    };
    mocks.orderFindOne.mockImplementation(() => orderQueryResult(preExistingOrder));
    mocks.paymentFindOne.mockResolvedValue(null);
    mocks.paymentCreate.mockRejectedValueOnce(new Error("payment insert failed"));

    const res = await invokePayAtCounter();

    expect(res.statusCode).toBe(500);
    expect(mocks.orderFindOneAndUpdate).not.toHaveBeenCalledWith(
      { _id: preExistingOrder._id },
      expect.anything(),
      expect.anything()
    );
    expect(mocks.orderDeleteOne).not.toHaveBeenCalledWith({ _id: preExistingOrder._id });
    expect(mocks.paymentDeleteMany).not.toHaveBeenCalled();
    expect(preExistingOrder).toMatchObject({
      orderNumber: "SG-0999",
      paymentStatus: "PAYMENT_PENDING",
      orderStatus: "CONFIRMED",
    });
  });

  it("does not resend or redirect a pay-at-counter receipt on request retry", async () => {
    kioskSession.email = "customer@example.com";
    await invokePayAtCounter({ email: "customer@example.com" });
    const completedOrder = persistedOrder;
    kioskSession.status = "completed";
    mocks.orderFindOne.mockImplementation(() => orderQueryResult(completedOrder));
    mocks.paymentFindOne.mockResolvedValue(persistedPayment);

    const retry = await invokePayAtCounter({ email: "attacker@example.com" });

    expect(retry.statusCode).toBe(200);
    expect(mocks.sendOrderReceipt).toHaveBeenCalledTimes(1);
    expect(mocks.sendOrderReceipt).toHaveBeenCalledWith(
      "customer@example.com",
      expect.any(Object)
    );
    expect(persistedOrder.email).toBe("customer@example.com");
  });

  it("persists exactly one admin-visible Order across a retry", async () => {
    await invokePayAtCounter();
    const completedOrder = persistedOrder;
    mocks.orderFindOne.mockImplementation(() => orderQueryResult(completedOrder));
    mocks.paymentFindOne.mockResolvedValue(persistedPayment);

    await invokePayAtCounter();

    expect(mocks.orderCreate).toHaveBeenCalledOnce();
    expect(mocks.orderDeleteOne).not.toHaveBeenCalled();
  });

  it("leaves the Razorpay order flow and paise conversion unchanged", async () => {
    const req = {
      body: {
        sessionId: kioskSession.sessionId,
        mobileNumber: kioskSession.mobileNumber,
        orderType: "takeaway",
      },
    };
    const res = makeResponse();

    await mocks.handlers["/create-order"](req, res);

    expect(res.statusCode).toBe(201);
    expect(mocks.razorpayCreate).toHaveBeenCalledWith({
      amount: 21000,
      currency: "INR",
      receipt: kioskSession.sessionId,
      notes: { orderNumber: "SG-1001" },
    });
    expect(persistedOrder.grandTotal).toBe(210);
    expect(persistedPayment.amount).toBe(210);
  });

  it("clears the session only after Order and Payment creation succeeds", async () => {
    mocks.paymentCreate.mockRejectedValueOnce(new Error("payment insert failed"));
    await invokePayAtCounter();

    expect(kioskSession.save).not.toHaveBeenCalled();
    expect(mocks.resetCompletedKioskSession).not.toHaveBeenCalled();

    mocks.paymentCreate.mockImplementationOnce(async (data) => {
      persistedPayment = { _id: "payment-2", ...data };
      return persistedPayment;
    });
    await invokePayAtCounter();

    expect(kioskSession.save).toHaveBeenCalled();
    expect(mocks.resetCompletedKioskSession).toHaveBeenCalledWith(kioskSession.sessionId);
  });

  it("sends a receipt email when customer email is provided", async () => {
    kioskSession.email = "customer@example.com";

    await invokePayAtCounter();

    expect(mocks.sendOrderReceipt).toHaveBeenCalledWith(
      "customer@example.com",
      expect.objectContaining({
        orderNumber: "SG-1001",
      })
    );
  });

  it("persists a tracking token hash when the receipt email is sent successfully", async () => {
    kioskSession.email = "customer@example.com";

    await invokePayAtCounter();

    expect(mocks.sendOrderReceipt).toHaveBeenCalledWith(
      "customer@example.com",
      expect.objectContaining({
        trackingToken: expect.stringMatching(/^[a-f0-9]{64}$/),
      })
    );
    expect(persistedOrder.trackingTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(persistedOrder.trackingTokenExpiresAt).toBeInstanceOf(Date);
  });

  it("does not persist a tracking token when the receipt email fails", async () => {
    kioskSession.email = "customer@example.com";
    mocks.sendOrderReceipt.mockResolvedValue({ success: false, error: "SMTP rejected" });

    await invokePayAtCounter();

    expect(persistedOrder.trackingTokenHash).toBeNull();
    expect(persistedOrder.trackingTokenExpiresAt).toBeNull();
  });

  it("does not send a receipt email when customer email is missing", async () => {
    await invokePayAtCounter();

    expect(mocks.sendOrderReceipt).not.toHaveBeenCalled();
  });

  it("includes emailSent in the response", async () => {
    kioskSession.email = "customer@example.com";

    const res = await invokePayAtCounter();

    expect(res.body).toHaveProperty("emailSent");
  });

  it("order succeeds even when email sending fails", async () => {
    kioskSession.email = "customer@example.com";
    mocks.sendOrderReceipt.mockRejectedValueOnce(new Error("Email failed"));

    const res = await invokePayAtCounter();

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.emailSent).toBe(false);
  });
});

describe("POST /cash-confirm", () => {
  let cashSession;
  let cashOrder;
  let cashPayment;

  beforeEach(() => {
    vi.clearAllMocks();

    cashSession = {
      _id: "cash-session-1",
      sessionId: "KS-CASH-1",
      status: "completed",
      save: vi.fn().mockResolvedValue(true),
    };

    cashOrder = {
      _id: "order-cash-1",
      sessionId: "cash-session-1",
      orderNumber: "SG-2001",
      paymentStatus: "PAYMENT_PENDING",
      orderStatus: "CONFIRMED",
      paymentMethod: "PAY_AT_COUNTER",
      paidAt: null,
      billNumber: null,
      businessDate: null,
      grandTotal: 105,
      items: [{ name: "Item", price: 100, quantity: 1, customisations: [] }],
      statusHistory: [],
      estimatedMinutes: null,
      estimatedReadyAt: null,
      toObject() {
        const { toObject, save, ...rest } = this;
        return { ...rest };
      },
      save: vi.fn().mockResolvedValue(true),
    };

    cashPayment = {
      _id: "payment-cash",
      orderId: "order-cash-1",
      provider: "cash",
      amount: 105,
      status: "created",
      providerPaymentId: null,
      save: vi.fn().mockResolvedValue(true),
    };

    mocks.kioskFindOne.mockResolvedValue(cashSession);
    mocks.loadOwnedActiveKioskSession.mockResolvedValue(cashSession);
    mocks.orderFindOne.mockImplementation(() => orderQueryResult(cashOrder));
    mocks.orderFindOneAndUpdate.mockImplementation((filter, update) => {
      Object.assign(cashOrder, update.$set);
      return cashOrder;
    });
    mocks.orderFindById.mockResolvedValue(cashOrder);
    mocks.paymentFindOne.mockResolvedValue(cashPayment);
    mocks.assignBillNumber.mockResolvedValue({
      billNumber: "SG-101",
      businessDate: "2026-07-30",
      dailySequence: 1,
      alreadyAssigned: false,
    });
    mocks.resetCompletedKioskSession.mockResolvedValue({ success: true });
  });

  it("confirms cash payment and returns success with bill number", async () => {
    const req = { body: { sessionId: "KS-CASH-1" } };
    const res = makeResponse();
    await mocks.handlers["/cash-confirm"](req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.billNumber).toBe("SG-101");
    expect(res.body.businessDate).toBe("2026-07-30");
    expect(res.body.orderNumber).toBe("SG-2001");
  });

  it("sets paidAt and PAYMENT_SUCCESS atomically on first call", async () => {
    const req = { body: { sessionId: "KS-CASH-1" } };
    const res = makeResponse();
    await mocks.handlers["/cash-confirm"](req, res);

    expect(mocks.orderFindOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: "order-cash-1",
        sessionId: "cash-session-1",
        paymentMethod: "PAY_AT_COUNTER",
        paymentStatus: "PAYMENT_PENDING",
      }),
      expect.objectContaining({
        $set: expect.objectContaining({
          paidAt: expect.any(Date),
          paymentStatus: "PAYMENT_SUCCESS",
          orderStatus: "CONFIRMED",
        }),
      }),
      expect.any(Object)
    );
  });

  it("is idempotent on retry — does not overwrite paidAt", async () => {
    const req = { body: { sessionId: "KS-CASH-1" } };
    const first = makeResponse();
    await mocks.handlers["/cash-confirm"](req, first);
    const firstPaidAt = cashOrder.paidAt;
    const retry = makeResponse();
    await mocks.handlers["/cash-confirm"](req, retry);

    expect(first.statusCode).toBe(200);
    expect(retry.statusCode).toBe(200);
    expect(retry.body).toEqual(first.body);
    expect(cashOrder.paidAt).toBe(firstPaidAt);
    expect(mocks.orderFindOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(mocks.assignBillNumber).toHaveBeenCalledTimes(1);
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
    expect(cashPayment.save).toHaveBeenCalledTimes(1);
    expect(cashSession.save).not.toHaveBeenCalled();
    expect(mocks.resetCompletedKioskSession).not.toHaveBeenCalled();
  });

  it("completes an active kiosk session only once across retries", async () => {
    cashSession.status = "active";
    const req = { body: { sessionId: "KS-CASH-1" } };

    const first = makeResponse();
    await mocks.handlers["/cash-confirm"](req, first);
    const retry = makeResponse();
    await mocks.handlers["/cash-confirm"](req, retry);

    expect(first.statusCode).toBe(200);
    expect(retry.statusCode).toBe(200);
    expect(cashSession.save).toHaveBeenCalledTimes(1);
    expect(mocks.resetCompletedKioskSession).toHaveBeenCalledTimes(1);
    expect(mocks.resetCompletedKioskSession).toHaveBeenCalledWith("KS-CASH-1");
  });

  it("recovers a missing bill for a paid cash order once and remains idempotent", async () => {
    cashOrder.paymentStatus = "PAYMENT_SUCCESS";
    cashOrder.paidAt = new Date("2026-07-30T10:00:00.000Z");

    const req = { body: { sessionId: "KS-CASH-1" } };
    const first = makeResponse();
    await mocks.handlers["/cash-confirm"](req, first);
    const retry = makeResponse();
    await mocks.handlers["/cash-confirm"](req, retry);

    expect(first.statusCode).toBe(200);
    expect(retry.statusCode).toBe(200);
    expect(retry.body).toEqual(first.body);
    expect(mocks.assignBillNumber).toHaveBeenCalledTimes(1);
    expect(cashPayment.save).toHaveBeenCalledTimes(1);
    expect(mocks.orderFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it("returns 404 when no pending order found", async () => {
    mocks.orderFindOne.mockImplementation(() => orderQueryResult(null));

    const req = { body: { sessionId: "KS-CASH-1" } };
    const res = makeResponse();
    await mocks.handlers["/cash-confirm"](req, res);

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: "Cash payment could not be confirmed." });
  });

  it("assigns bill number exactly once before payment confirmation", async () => {
    const req = { body: { sessionId: "KS-CASH-1" } };
    const res = makeResponse();
    await mocks.handlers["/cash-confirm"](req, res);

    expect(mocks.assignBillNumber).toHaveBeenCalledWith("order-cash-1");
    expect(mocks.assignBillNumber).toHaveBeenCalledTimes(1);
    expect(mocks.assignBillNumber.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.orderFindOneAndUpdate.mock.invocationCallOrder[0]);
  });

  it("rejects an order owned by another session", async () => {
    cashOrder.sessionId = "another-session";
    const res = makeResponse();
    await mocks.handlers["/cash-confirm"]({ body: { sessionId: "KS-CASH-1" } }, res);

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: "Cash payment could not be confirmed." });
    expect(mocks.assignBillNumber).not.toHaveBeenCalled();
  });

  it("rejects a mismatched optional order ID without exposing the other order", async () => {
    mocks.orderFindOne.mockImplementation(() => orderQueryResult(null));
    const res = makeResponse();
    await mocks.handlers["/cash-confirm"]({
      body: { sessionId: "KS-CASH-1", orderId: "507f1f77bcf86cd799439011" },
    }, res);

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: "Cash payment could not be confirmed." });
  });

  it.each([
    ["online", { paymentMethod: "ONLINE" }],
    ["cancelled", { orderStatus: "CANCELLED" }],
    ["completed", { orderStatus: "COMPLETED" }],
  ])("rejects an incompatible %s order", async (_label, update) => {
    Object.assign(cashOrder, update);
    const res = makeResponse();
    await mocks.handlers["/cash-confirm"]({ body: { sessionId: "KS-CASH-1" } }, res);

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: "Cash payment could not be confirmed." });
    expect(mocks.assignBillNumber).not.toHaveBeenCalled();
  });

  it("rejects a payment record belonging to another order", async () => {
    cashPayment.orderId = "another-order";
    const res = makeResponse();
    await mocks.handlers["/cash-confirm"]({ body: { sessionId: "KS-CASH-1" } }, res);

    expect(res.statusCode).toBe(404);
    expect(mocks.orderFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it("does not trust a client-supplied amount", async () => {
    const res = makeResponse();
    await mocks.handlers["/cash-confirm"]({
      body: { sessionId: "KS-CASH-1", amount: 1 },
    }, res);

    expect(res.statusCode).toBe(200);
    expect(cashOrder.grandTotal).toBe(105);
    expect(cashPayment.amount).toBe(105);
  });

  it("leaves order, payment, and session payment state unchanged when bill allocation fails", async () => {
    mocks.assignBillNumber.mockRejectedValueOnce(new Error("counter unavailable"));
    const res = makeResponse();
    await mocks.handlers["/cash-confirm"]({ body: { sessionId: "KS-CASH-1" } }, res);

    expect(res.statusCode).toBe(500);
    expect(cashOrder.paymentStatus).toBe("PAYMENT_PENDING");
    expect(cashOrder.paidAt).toBeNull();
    expect(cashPayment.status).toBe("created");
    expect(mocks.orderFindOneAndUpdate).not.toHaveBeenCalled();
    expect(cashPayment.save).not.toHaveBeenCalled();
    expect(cashSession.save).not.toHaveBeenCalled();
  });
});

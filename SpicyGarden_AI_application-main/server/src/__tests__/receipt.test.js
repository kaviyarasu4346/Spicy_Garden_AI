import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ORDER_ID = "507f1f77bcf86cd799439011";
const SESSION_DB_ID = "507f1f77bcf86cd799439012";
const GENERIC_RECEIPT_ERROR = "Receipt information could not be verified.";

const mocks = vi.hoisted(() => ({
  orderFindOne: vi.fn(),
  orderFindById: vi.fn(),
  kioskFindOne: vi.fn(),
  deliverReceiptOnce: vi.fn(),
}));

vi.mock("../config/env.js", () => ({
  config: {
    jwt: { secret: "receipt-secret", expiresIn: "24h" },
    restaurant: { name: "Spicy Garden", taxPercentage: 5 },
    trackingTokenTtlHours: 720,
  },
}));
vi.mock("../models/AdminUser.js", () => ({
  default: { findById: vi.fn() },
}));
vi.mock("../models/KioskSession.js", () => ({
  default: { findOne: mocks.kioskFindOne },
}));
vi.mock("../models/Order.js", () => ({
  default: { findOne: mocks.orderFindOne, findById: mocks.orderFindById },
}));
vi.mock("../services/receiptDelivery.js", () => ({
  deliverReceiptOnce: mocks.deliverReceiptOnce,
  normalizeReceiptEmail: (value) => typeof value === "string" ? value.trim().toLowerCase() : "",
  isValidReceiptEmail: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || ""),
}));

import receiptRouter from "../routes/receipt.js";

function selectable(value) {
  return {
    select: vi.fn().mockResolvedValue(value),
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
}

function makeOrder(overrides = {}) {
  return {
    _id: ORDER_ID,
    sessionId: SESSION_DB_ID,
    orderNumber: "SG-1001",
    email: "customer@example.com",
    emailStatus: "PENDING",
    trackingTokenHash: null,
    trackingTokenExpiresAt: null,
    ...overrides,
  };
}

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/orders", receiptRouter);
  return app;
}

describe("POST /:orderId/email-receipt", () => {
  let order;

  beforeEach(() => {
    vi.clearAllMocks();
    order = makeOrder();
    mocks.kioskFindOne.mockImplementation(async ({ sessionId }) =>
      sessionId === "KS-OWNER"
        ? { _id: SESSION_DB_ID, status: "completed", expiresAt: new Date(Date.now() + 60_000) }
        : null
    );
    mocks.orderFindOne.mockImplementation((filter) => selectable(
      filter._id === ORDER_ID && String(filter.sessionId || "") === SESSION_DB_ID ? order : null
    ));
    mocks.deliverReceiptOnce.mockResolvedValue({ status: "sent" });
  });

  async function post(body = {}) {
    return request(makeApp())
      .post(`/orders/${ORDER_ID}/email-receipt`)
      .send(body);
  }

  it("rejects order-ID-only delivery without leaking order or recipient data", async () => {
    const res = await post({ email: "customer@example.com" });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: GENERIC_RECEIPT_ERROR });
    expect(JSON.stringify(res.body)).not.toContain("customer@example.com");
    expect(mocks.deliverReceiptOnce).not.toHaveBeenCalled();
  });

  it("allows the owning kiosk session and delegates the stored order recipient", async () => {
    const res = await post({ sessionId: "KS-OWNER" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, message: "Receipt sent successfully" });
    expect(mocks.deliverReceiptOnce).toHaveBeenCalledWith(order);
    expect(res.body).not.toHaveProperty("email");
    expect(res.body).not.toHaveProperty("orderId");
  });

  it("rejects a caller-supplied different recipient and never overwrites order.email", async () => {
    const res = await post({ sessionId: "KS-OWNER", email: "attacker@example.com" });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: GENERIC_RECEIPT_ERROR });
    expect(order.email).toBe("customer@example.com");
    expect(mocks.deliverReceiptOnce).not.toHaveBeenCalled();
  });

  it("accepts a normalized matching assertion but sends only through stored order data", async () => {
    const res = await post({
      sessionId: "KS-OWNER",
      email: "  CUSTOMER@example.com ",
    });

    expect(res.status).toBe(200);
    expect(mocks.deliverReceiptOnce).toHaveBeenCalledWith(order);
    expect(order.email).toBe("customer@example.com");
  });

  it("does not attach a caller email when the order has no valid stored recipient", async () => {
    order.email = null;
    const res = await post({ sessionId: "KS-OWNER", email: "customer@example.com" });

    expect(res.status).toBe(404);
    expect(order.email).toBeNull();
    expect(mocks.deliverReceiptOnce).not.toHaveBeenCalled();
  });

  it.each([
    ["already_sent", 200, { success: true, alreadySent: true, message: "Receipt was already sent." }],
    ["in_progress", 409, { success: false, inProgress: true, message: "Receipt send is already in progress" }],
    ["failed", 200, { success: false, message: "Failed to send receipt" }],
    ["persistence_failed", 500, { success: false, message: "Receipt delivery could not be completed" }],
  ])("maps %s to a PII-free response", async (status, expectedStatus, expectedBody) => {
    mocks.deliverReceiptOnce.mockResolvedValue({ status });
    const res = await post({ sessionId: "KS-OWNER" });

    expect(res.status).toBe(expectedStatus);
    expect(res.body).toEqual(expectedBody);
    expect(JSON.stringify(res.body)).not.toContain("customer@example.com");
    expect(res.body).not.toHaveProperty("orderId");
  });
});

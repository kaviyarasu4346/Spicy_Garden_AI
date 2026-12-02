import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ORDER_ID = "507f1f77bcf86cd799439011";
const SESSION_DB_ID = "507f1f77bcf86cd799439012";
const GENERIC_RECEIPT_ERROR = "Receipt information could not be verified.";

const mocks = vi.hoisted(() => ({
  orderFindById: vi.fn(),
  orderFindOne: vi.fn(),
  kioskFindOne: vi.fn(),
  adminFindById: vi.fn(),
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
  default: { findById: mocks.adminFindById },
}));
vi.mock("../models/KioskSession.js", () => ({
  default: { findOne: mocks.kioskFindOne },
}));
vi.mock("../models/Order.js", () => ({
  default: {
    findById: mocks.orderFindById,
    findOne: mocks.orderFindOne,
  },
}));
vi.mock("../services/receiptDelivery.js", () => ({
  deliverReceiptOnce: mocks.deliverReceiptOnce,
  normalizeReceiptEmail: (value) => typeof value === "string" ? value.trim().toLowerCase() : "",
  isValidReceiptEmail: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || ""),
}));

import receiptRouter from "../routes/receipt.js";
import { generateTrackingToken } from "../services/trackingToken.js";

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
    billNumber: "SG-101",
    businessDate: "2026-08-01",
    orderType: "takeaway",
    tableNumber: null,
    mobileNumber: "9876543210",
    email: "customer@example.com",
    items: [{ name: "Curry", quantity: 1, price: 100, customisations: [], specialInstructions: "" }],
    subtotal: 100,
    tax: 5,
    discount: 0,
    grandTotal: 105,
    paymentStatus: "PAYMENT_SUCCESS",
    paymentMethod: "ONLINE",
    orderStatus: "CONFIRMED",
    createdAt: new Date("2026-08-01T10:00:00Z"),
    ...overrides,
  };
}

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/orders", receiptRouter);
  return app;
}

function adminCookie(role) {
  return `admin_token=${jwt.sign({ id: `user-${role}`, role }, "receipt-secret")}`;
}

describe("receipt ownership and public response security", () => {
  let order;

  beforeEach(() => {
    vi.clearAllMocks();
    order = makeOrder();
    mocks.kioskFindOne.mockImplementation(async ({ sessionId }) =>
      sessionId === "KS-OWNER"
        ? {
            _id: SESSION_DB_ID,
            sessionId,
            status: "completed",
            expiresAt: new Date(Date.now() + 60_000),
          }
        : null
    );
    mocks.orderFindOne.mockImplementation((filter) => {
      const ownedBySession = String(filter.sessionId || "") === SESSION_DB_ID;
      const ownedByToken = filter.trackingTokenHash
        && filter.trackingTokenHash === order.trackingTokenHash;
      return selectable(filter._id === ORDER_ID && (ownedBySession || ownedByToken) ? order : null);
    });
    mocks.orderFindById.mockImplementation((id) => selectable(id === ORDER_ID ? order : null));
    mocks.adminFindById.mockImplementation((id) => selectable({
      _id: id,
      role: id.replace("user-", ""),
      isActive: true,
    }));
    mocks.deliverReceiptOnce.mockResolvedValue({ status: "sent" });
  });

  it("replaces public order-ID-only access with a generic rejection", async () => {
    const missingProof = await request(makeApp()).get(`/orders/${ORDER_ID}/receipt`);
    const invalidId = await request(makeApp()).get("/orders/not-an-order/receipt");

    expect(missingProof.status).toBe(404);
    expect(invalidId.status).toBe(404);
    expect(missingProof.body).toEqual({ error: GENERIC_RECEIPT_ERROR });
    expect(invalidId.body).toEqual(missingProof.body);
    expect(JSON.stringify(missingProof.body)).not.toContain("customer@example.com");
    expect(JSON.stringify(missingProof.body)).not.toContain("9876543210");
  });

  it("allows the matching kiosk session and returns a PII-safe whitelist", async () => {
    const res = await request(makeApp())
      .get(`/orders/${ORDER_ID}/receipt`)
      .set("x-kiosk-session-id", "KS-OWNER");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      orderNumber: "SG-1001",
      billNumber: "SG-101",
      grandTotal: 105,
      items: [{ name: "Curry", quantity: 1 }],
    });
    for (const field of [
      "_id", "sessionId", "mobileNumber", "email", "dailySequence",
      "trackingTokenHash", "razorpayPaymentId", "razorpayOrderId", "signature",
    ]) {
      expect(res.body).not.toHaveProperty(field);
    }
    expect(JSON.stringify(res.body)).not.toContain("customer@example.com");
    expect(JSON.stringify(res.body)).not.toContain("9876543210");
  });

  it("uses the same rejection for a foreign session and a different order", async () => {
    const foreign = await request(makeApp())
      .get(`/orders/${ORDER_ID}/receipt`)
      .set("x-kiosk-session-id", "KS-FOREIGN");
    const otherOrder = await request(makeApp())
      .get("/orders/507f1f77bcf86cd799439099/receipt")
      .set("x-kiosk-session-id", "KS-OWNER");

    expect(foreign.status).toBe(404);
    expect(otherOrder.status).toBe(404);
    expect(foreign.body).toEqual({ error: GENERIC_RECEIPT_ERROR });
    expect(otherOrder.body).toEqual(foreign.body);
  });

  it("allows only a valid, unexpired tracking token for the same order", async () => {
    const tracking = generateTrackingToken();
    order.trackingTokenHash = tracking.hash;
    order.trackingTokenExpiresAt = tracking.expiresAt;

    const valid = await request(makeApp())
      .get(`/orders/${ORDER_ID}/receipt`)
      .set("x-receipt-token", tracking.token);
    order.trackingTokenExpiresAt = new Date(Date.now() - 1000);
    const expired = await request(makeApp())
      .get(`/orders/${ORDER_ID}/receipt`)
      .set("x-receipt-token", tracking.token);
    const invalid = await request(makeApp())
      .get(`/orders/${ORDER_ID}/receipt`)
      .set("x-receipt-token", "f".repeat(64));

    expect(valid.status).toBe(200);
    expect(expired.status).toBe(404);
    expect(invalid.status).toBe(404);
    expect(expired.body).toEqual(invalid.body);
  });

  it.each(["CASHIER", "RESTAURANT_ADMIN", "SUPER_ADMIN"])(
    "allows an authenticated permitted %s",
    async (role) => {
      const res = await request(makeApp())
        .get(`/orders/${ORDER_ID}/receipt`)
        .set("Cookie", adminCookie(role));
      expect(res.status).toBe(200);
      expect(res.body.orderNumber).toBe("SG-1001");

      const send = await request(makeApp())
        .post(`/orders/${ORDER_ID}/email-receipt`)
        .set("Cookie", adminCookie(role))
        .send({});
      expect(send.status).toBe(200);
      expect(send.body).toEqual({ success: true, message: "Receipt sent successfully" });
    }
  );
});

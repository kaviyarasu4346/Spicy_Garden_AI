import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handlers: {},
  orderFindOne: vi.fn(),
  orderFind: vi.fn(),
  orderFindById: vi.fn(),
  collectionFind: vi.fn(),
  kioskFindOne: vi.fn(),
  generateOrderNumber: vi.fn(),
}));

vi.mock("express", () => ({
  Router: () => ({
    get: (path, ...handlers) => {
      mocks.handlers[path] = handlers[handlers.length - 1];
    },
    post: (path, ...handlers) => {
      mocks.handlers[path] = handlers[handlers.length - 1];
    },
  }),
}));

vi.mock("express-rate-limit", () => ({
  default: () => (req, res, next) => next(),
}));

vi.mock("../config/env.js", () => ({
  config: {
    restaurant: { taxPercentage: 5 },
    trackingTokenTtlHours: 720,
  },
}));

vi.mock("../models/KioskSession.js", () => ({
  default: { findOne: mocks.kioskFindOne },
}));

vi.mock("../services/orderNumber.js", () => ({
  generateOrderNumber: mocks.generateOrderNumber,
}));

vi.mock("../models/Order.js", () => ({
  default: {
    findOne: mocks.orderFindOne,
    find: (filter) => ({
      sort: () => ({
        limit: () => mocks.orderFind(filter),
      }),
      limit: () => mocks.orderFind(filter),
    }),
    findById: mocks.orderFindById,
    collection: {
      find: (filter, projection) => ({
        limit: () => ({
          toArray: () => mocks.collectionFind(filter, projection),
        }),
      }),
    },
  },
}));

await import("../routes/orders.js");

import { generateTrackingToken, hashTrackingToken } from "../services/trackingToken.js";

const GENERIC_TRACK_ERROR = "Order tracking information could not be verified.";

function makeOrder(overrides = {}) {
  return {
    _id: "order-1",
    orderNumber: "SG-1001",
    billNumber: "SG-101",
    businessDate: "2026-07-30",
    orderStatus: "CONFIRMED",
    paymentStatus: "PAYMENT_SUCCESS",
    estimatedMinutes: 20,
    estimatedReadyAt: new Date("2026-07-30T12:30:00Z"),
    items: [{ name: "Paneer Tikka", quantity: 1, customisations: [] }],
    orderType: "takeaway",
    tableNumber: null,
    createdAt: new Date("2026-07-30T12:00:00Z"),
    grandTotal: 210,
    email: "customer@example.com",
    mobileNumber: "9876543210",
    sessionId: "session-1",
    ...overrides,
  };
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

function makeQueryResult(resolveValue) {
  const query = {
    select: vi.fn(),
  };
  query.then = (onFulfilled, onRejected) =>
    Promise.resolve(resolveValue).then(onFulfilled, onRejected);
  query.select.mockImplementation(() => Promise.resolve(resolveValue));
  return query;
}

async function invokeGetTrackOrder(path, params) {
  const req = { params };
  const res = makeResponse();
  await mocks.handlers[path](req, res);
  return res;
}

async function invokePostTrackSecure(body) {
  const req = { body };
  const res = makeResponse();
  await mocks.handlers["/track/secure"](req, res);
  return res;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.orderFindOne.mockReturnValue(makeQueryResult(null));
  mocks.orderFind.mockResolvedValue([]);
  mocks.collectionFind.mockResolvedValue([]);
  mocks.orderFindById.mockResolvedValue(null);
});

describe("GET /track/:orderNumber", () => {
  it("returns the order for a unique billNumber match (SG-101 form)", async () => {
    const order = makeOrder();
    mocks.orderFind.mockResolvedValue([order]);

    const res = await invokeGetTrackOrder("/track/:orderNumber", { orderNumber: "SG-101" });

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      orderNumber: "SG-1001",
      billNumber: "SG-101",
      businessDate: "2026-07-30",
      orderStatus: "CONFIRMED",
      paymentStatus: "PAYMENT_SUCCESS",
      estimatedMinutes: 20,
      estimatedReadyAt: order.estimatedReadyAt,
      items: [{ name: "Paneer Tikka", quantity: 1, customisations: [] }],
      orderType: "takeaway",
      tableNumber: null,
      createdAt: order.createdAt,
      grandTotal: 210,
    });
  });

  it("returns a generic 404 for duplicate billNumber matches and never picks the latest", async () => {
    mocks.orderFind.mockResolvedValue([makeOrder(), makeOrder({ _id: "order-2", orderNumber: "SG-1002" })]);

    const res = await invokeGetTrackOrder("/track/:orderNumber", { orderNumber: "SG-101" });

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: GENERIC_TRACK_ERROR });
    expect(mocks.orderFindById).not.toHaveBeenCalled();
  });

  it("returns the order for a unique orderNumber match and does not search billNumber", async () => {
    const order = makeOrder({ orderNumber: "SG-1001" });
    mocks.orderFindOne.mockReturnValue(makeQueryResult(order));

    const res = await invokeGetTrackOrder("/track/:orderNumber", { orderNumber: "SG-1001" });

    expect(res.statusCode).toBe(200);
    expect(res.body.orderNumber).toBe("SG-1001");
    expect(mocks.orderFind).not.toHaveBeenCalled();
  });

  it("supports lowercase, digits-only, and padded inputs", async () => {
    const order = makeOrder();
    mocks.orderFind.mockResolvedValue([order]);

    const lowercaseRes = await invokeGetTrackOrder("/track/:orderNumber", { orderNumber: "sg-101" });
    expect(lowercaseRes.statusCode).toBe(200);

    const paddedRes = await invokeGetTrackOrder("/track/:orderNumber", { orderNumber: "  SG-101  " });
    expect(paddedRes.statusCode).toBe(200);

    const digitsRes = await invokeGetTrackOrder("/track/:orderNumber", { orderNumber: "101" });
    expect(digitsRes.statusCode).toBe(200);
    expect(mocks.orderFind).toHaveBeenCalledWith({ billNumber: { $in: ["SG-101", "101"] } });
  });

  it("finds an order whose billNumber is stored as a numeric BSON value via 101 and SG-101", async () => {
    const order = makeOrder();
    mocks.orderFind.mockResolvedValue([]);
    mocks.collectionFind.mockResolvedValue([{ _id: "order-num-1" }]);
    mocks.orderFindById.mockResolvedValue(order);

    const res = await invokeGetTrackOrder("/track/:orderNumber", { orderNumber: "101" });

    expect(res.statusCode).toBe(200);
    expect(res.body.orderNumber).toBe("SG-1001");
    expect(mocks.collectionFind).toHaveBeenCalledWith(
      { billNumber: { $in: ["101", 101] } },
      { projection: { _id: 1 } }
    );
    expect(mocks.orderFindById).toHaveBeenCalledWith("order-num-1");
  });

  it("returns a generic 404 for invalid input", async () => {
    const res = await invokeGetTrackOrder("/track/:orderNumber", { orderNumber: "SG-101!!" });

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: GENERIC_TRACK_ERROR });
    expect(mocks.orderFindOne).not.toHaveBeenCalled();
  });

  it("returns a generic 404 when nothing matches", async () => {
    const res = await invokeGetTrackOrder("/track/:orderNumber", { orderNumber: "SG-999" });

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: GENERIC_TRACK_ERROR });
  });

  it("never exposes PII or internal identifiers in the response", async () => {
    mocks.orderFind.mockResolvedValue([makeOrder()]);

    const res = await invokeGetTrackOrder("/track/:orderNumber", { orderNumber: "SG-101" });

    const bodyStr = JSON.stringify(res.body);
    expect(bodyStr).not.toContain("customer@example.com");
    expect(bodyStr).not.toContain("9876543210");
    expect(bodyStr).not.toContain("session-1");
    expect(bodyStr).not.toContain("order-1");
    expect(res.body).not.toHaveProperty("email");
    expect(res.body).not.toHaveProperty("mobileNumber");
    expect(res.body).not.toHaveProperty("sessionId");
    expect(res.body).not.toHaveProperty("_id");
  });
});

describe("POST /track/secure", () => {
  it("returns the order for a valid token", async () => {
    const { token, hash, expiresAt } = generateTrackingToken();
    const order = makeOrder({ trackingTokenExpiresAt: expiresAt });
    mocks.orderFindOne.mockReturnValue(makeQueryResult(order));

    const res = await invokePostTrackSecure({ token });

    expect(res.statusCode).toBe(200);
    expect(res.body.orderNumber).toBe("SG-1001");
    expect(mocks.orderFindOne).toHaveBeenCalledWith({ trackingTokenHash: hash });
  });

  it("returns a generic 404 for an expired token", async () => {
    const { token } = generateTrackingToken();
    const order = makeOrder({ trackingTokenExpiresAt: new Date(Date.now() - 60 * 1000) });
    mocks.orderFindOne.mockReturnValue(makeQueryResult(order));

    const res = await invokePostTrackSecure({ token });

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: GENERIC_TRACK_ERROR });
  });

  it("returns a generic 404 for an unmatched token hash", async () => {
    const { token } = generateTrackingToken();

    const res = await invokePostTrackSecure({ token });

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: GENERIC_TRACK_ERROR });
  });

  it("returns a generic 404 for malformed or missing tokens without querying", async () => {
    const malformed = ["abc", "SG-101", "z".repeat(64), "", "  ".repeat(10)];
    for (const token of malformed) {
      const res = await invokePostTrackSecure({ token });
      expect(res.statusCode).toBe(404);
      expect(res.body).toEqual({ error: GENERIC_TRACK_ERROR });
    }
    const missingRes = await invokePostTrackSecure({});
    expect(missingRes.statusCode).toBe(404);
    expect(mocks.orderFindOne).not.toHaveBeenCalled();
  });

  it("never exposes PII or internal identifiers in the response", async () => {
    const { token, expiresAt } = generateTrackingToken();
    mocks.orderFindOne.mockReturnValue(makeQueryResult(makeOrder({ trackingTokenExpiresAt: expiresAt })));

    const res = await invokePostTrackSecure({ token });

    const bodyStr = JSON.stringify(res.body);
    expect(bodyStr).not.toContain("customer@example.com");
    expect(bodyStr).not.toContain("9876543210");
    expect(res.body).not.toHaveProperty("email");
    expect(res.body).not.toHaveProperty("mobileNumber");
    expect(res.body).not.toHaveProperty("_id");
  });

  it("matches the hash generated from the raw token", () => {
    const { token, hash } = generateTrackingToken();
    expect(hashTrackingToken(token)).toBe(hash);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("GET /track/mobile/:mobileNumber", () => {
  it("returns serialized orders for a matching mobile number", async () => {
    const order = makeOrder();
    mocks.orderFind.mockResolvedValue([order]);

    const res = await invokeGetTrackOrder("/track/mobile/:mobileNumber", { mobileNumber: "9876543210" });

    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].orderNumber).toBe("SG-1001");
    expect(mocks.orderFind).toHaveBeenCalledWith({ mobileNumber: "9876543210" });
  });

  it("strips country codes and leading zeros before searching", async () => {
    const order = makeOrder();
    mocks.orderFind.mockResolvedValue([order]);

    await invokeGetTrackOrder("/track/mobile/:mobileNumber", { mobileNumber: "919876543210" });
    expect(mocks.orderFind).toHaveBeenCalledWith({ mobileNumber: "9876543210" });

    await invokeGetTrackOrder("/track/mobile/:mobileNumber", { mobileNumber: "09876543210" });
    expect(mocks.orderFind).toHaveBeenCalledWith({ mobileNumber: "9876543210" });
  });

  it("returns a generic 404 when no orders match", async () => {
    const res = await invokeGetTrackOrder("/track/mobile/:mobileNumber", { mobileNumber: "1111111111" });

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: GENERIC_TRACK_ERROR });
  });

  it("returns a generic 404 for invalid mobile input", async () => {
    const res = await invokeGetTrackOrder("/track/mobile/:mobileNumber", { mobileNumber: "abc!@#" });

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: GENERIC_TRACK_ERROR });
  });

  it("never exposes PII or internal identifiers in the response", async () => {
    mocks.orderFind.mockResolvedValue([makeOrder()]);

    const res = await invokeGetTrackOrder("/track/mobile/:mobileNumber", { mobileNumber: "9876543210" });

    const bodyStr = JSON.stringify(res.body);
    expect(bodyStr).not.toContain("customer@example.com");
    expect(bodyStr).not.toContain("session-1");
    expect(res.body[0]).not.toHaveProperty("email");
    expect(res.body[0]).not.toHaveProperty("mobileNumber");
    expect(res.body[0]).not.toHaveProperty("sessionId");
  });
});

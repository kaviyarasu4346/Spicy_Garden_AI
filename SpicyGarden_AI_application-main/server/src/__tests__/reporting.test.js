import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handlers: {},
  countDocuments: vi.fn(),
  aggregate: vi.fn(),
  authenticate: vi.fn(),
}));

vi.mock("express", () => ({
  Router: () => ({
    use: vi.fn(),
    get: (path, ...handlers) => {
      mocks.handlers[path] = handlers[handlers.length - 1];
    },
  }),
}));

vi.mock("../models/Order.js", () => ({
  default: {
    countDocuments: mocks.countDocuments,
    aggregate: mocks.aggregate,
  },
}));

vi.mock("../middleware/auth.js", () => ({
  authenticate: mocks.authenticate,
  authorize: () => (_req, _res, next) => next(),
}));

await import("../routes/admin/reporting.js");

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
    },
  };
}

describe("GET /admin/reporting/summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authenticate.mockImplementation((req, res, next) => next());
  });

  it("returns today and month bills and sales", async () => {
    mocks.countDocuments
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(3);

    mocks.aggregate
      .mockResolvedValueOnce([{ total: 1500, count: 5 }])
      .mockResolvedValueOnce([{ total: 45000, count: 28 }]);

    const req = {};
    const res = makeResponse();

    await mocks.handlers["/summary"](req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      today: { bills: 5, sales: 1500, salesCount: 5 },
      month: { bills: 3, sales: 45000, salesCount: 28 },
      profitAvailable: false,
    });
  });

  it("returns zeroes when no data exists", async () => {
    mocks.countDocuments.mockResolvedValue(0);
    mocks.aggregate.mockResolvedValue([]);

    const req = {};
    const res = makeResponse();

    await mocks.handlers["/summary"](req, res);

    expect(res.body).toEqual({
      today: { bills: 0, sales: 0, salesCount: 0 },
      month: { bills: 0, sales: 0, salesCount: 0 },
      profitAvailable: false,
    });
  });

  it("excludes CANCELLED orders from bills", async () => {
    mocks.countDocuments.mockImplementation(async (filter) => {
      expect(filter.orderStatus).toEqual({ $ne: "CANCELLED" });
      return 5;
    });
    mocks.aggregate.mockResolvedValue([]);

    const req = {};
    const res = makeResponse();

    await mocks.handlers["/summary"](req, res);

    expect(res.body.today.bills).toBe(5);
  });

  it("excludes CANCELLED orders from sales aggregate", async () => {
    mocks.countDocuments.mockResolvedValue(0);
    mocks.aggregate.mockImplementation(async (pipeline) => {
      const matchStage = pipeline[0].$match;
      expect(matchStage.orderStatus).toEqual({ $ne: "CANCELLED" });
      expect(matchStage.paymentStatus).toBe("PAYMENT_SUCCESS");
      if (matchStage.paidAt) {
        expect(matchStage.paidAt.$gte).toBeInstanceOf(Date);
        expect(matchStage.paidAt.$lt).toBeInstanceOf(Date);
        expect(matchStage.paidAt.$lte).toBeUndefined();
      }
      return [];
    });

    const req = {};
    const res = makeResponse();

    await mocks.handlers["/summary"](req, res);

    expect(res.statusCode).toBe(200);
  });

  it("returns profitAvailable as false", async () => {
    mocks.countDocuments.mockResolvedValue(0);
    mocks.aggregate.mockResolvedValue([]);

    const req = {};
    const res = makeResponse();

    await mocks.handlers["/summary"](req, res);

    expect(res.body.profitAvailable).toBe(false);
  });

  it("handles errors gracefully", async () => {
    mocks.countDocuments.mockRejectedValue(new Error("DB error"));

    const req = {};
    const res = makeResponse();

    await mocks.handlers["/summary"](req, res);

    expect(res.statusCode).toBe(500);
    expect(res.body.error).toBe("Internal server error");
  });
});

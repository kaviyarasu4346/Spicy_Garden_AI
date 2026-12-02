import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  orderFindById: vi.fn(),
  orderFindOneAndUpdate: vi.fn(),
  sendOrderReceipt: vi.fn(),
}));

vi.mock("../config/env.js", () => ({
  config: { trackingTokenTtlHours: 720 },
}));
vi.mock("../models/Order.js", () => ({
  default: {
    findById: mocks.orderFindById,
    findOneAndUpdate: mocks.orderFindOneAndUpdate,
  },
}));
vi.mock("../services/email.js", () => ({ sendOrderReceipt: mocks.sendOrderReceipt }));

import { deliverReceiptOnce } from "../services/receiptDelivery.js";
import { hashTrackingToken } from "../services/trackingToken.js";

function selectable(value) {
  return {
    select: vi.fn().mockResolvedValue(value),
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function makeOrder(overrides = {}) {
  return {
    _id: "507f1f77bcf86cd799439011",
    orderNumber: "SG-1001",
    email: "customer@example.com",
    emailStatus: "PENDING",
    receiptEmailProviderId: null,
    receiptEmailSentAt: null,
    receiptEmailLastError: null,
    receiptEmailClaimId: null,
    receiptEmailClaimedAt: null,
    trackingTokenHash: null,
    trackingTokenExpiresAt: null,
    customerName: "Customer",
    toObject() {
      const { toObject, ...plain } = this;
      return { ...plain };
    },
    ...overrides,
  };
}

describe("receipt delivery claim", () => {
  let order;
  let failClaimPersistence;
  let failFinalization;

  beforeEach(() => {
    vi.clearAllMocks();
    order = makeOrder();
    failClaimPersistence = false;
    failFinalization = false;
    mocks.orderFindById.mockImplementation(() => selectable(order));
    mocks.orderFindOneAndUpdate.mockImplementation((filter, update) => {
      const isClaim = update.$set?.receiptEmailClaimId;
      if (isClaim) {
        if (failClaimPersistence) throw new Error("database unavailable");
        const tokenAvailable = !order.trackingTokenHash
          || !order.trackingTokenExpiresAt
          || order.trackingTokenExpiresAt <= new Date();
        if (
          order.receiptEmailClaimId
          || !["PENDING", "FAILED", null].includes(order.emailStatus)
          || order.email !== filter.email
          || !tokenAvailable
        ) {
          return selectable(null);
        }
      } else if (
        Object.prototype.hasOwnProperty.call(filter, "receiptEmailClaimId")
        && filter.receiptEmailClaimId !== order.receiptEmailClaimId
      ) {
        return selectable(null);
      } else if (failFinalization && update.$set?.emailStatus === "SENT") {
        throw new Error("final write failed");
      }

      Object.assign(order, update.$set || {});
      for (const key of Object.keys(update.$unset || {})) order[key] = null;
      return selectable(order);
    });
    mocks.sendOrderReceipt.mockResolvedValue({ success: true, messageId: "smtp-1" });
  });

  it("allows two concurrent requests to send at most one email and one active token", async () => {
    const provider = deferred();
    const sendStarted = deferred();
    mocks.sendOrderReceipt.mockImplementation(() => {
      sendStarted.resolve();
      return provider.promise;
    });

    const firstPromise = deliverReceiptOnce(order);
    await sendStarted.promise;
    const secondPromise = deliverReceiptOnce(order);
    const second = await secondPromise;
    provider.resolve({ success: true, messageId: "smtp-1" });
    const first = await firstPromise;

    expect(first.status).toBe("sent");
    expect(second.status).toBe("in_progress");
    expect(mocks.sendOrderReceipt).toHaveBeenCalledTimes(1);
    const rawToken = mocks.sendOrderReceipt.mock.calls[0][1].trackingToken;
    expect(order.trackingTokenHash).toBe(hashTrackingToken(rawToken));
    expect(order.emailStatus).toBe("SENT");
    expect(order.receiptEmailClaimId).toBeNull();
  });

  it("uses only the stored order email and finalizes a successful send", async () => {
    const result = await deliverReceiptOnce(order);

    expect(result.status).toBe("sent");
    expect(mocks.sendOrderReceipt).toHaveBeenCalledWith(
      "customer@example.com",
      expect.objectContaining({ trackingToken: expect.stringMatching(/^[a-f0-9]{64}$/) })
    );
    expect(order.emailStatus).toBe("SENT");
    expect(order.receiptEmailProviderId).toBe("smtp-1");
    expect(order.receiptEmailSentAt).toBeInstanceOf(Date);
  });

  it("returns an existing idempotent result without sending or rotating the token", async () => {
    const originalHash = "a".repeat(64);
    const originalPaidAt = new Date("2026-08-01T10:00:00Z");
    order.emailStatus = "SENT";
    order.trackingTokenHash = originalHash;
    order.trackingTokenExpiresAt = new Date(Date.now() + 60_000);
    order.receiptEmailSentAt = originalPaidAt;

    const result = await deliverReceiptOnce(order);

    expect(result.status).toBe("already_sent");
    expect(mocks.sendOrderReceipt).not.toHaveBeenCalled();
    expect(order.trackingTokenHash).toBe(originalHash);
    expect(order.receiptEmailSentAt).toBe(originalPaidAt);
  });

  it("does not overwrite a valid existing token from an inconsistent retry state", async () => {
    const originalHash = "b".repeat(64);
    const originalExpiry = new Date(Date.now() + 60_000);
    order.emailStatus = "FAILED";
    order.trackingTokenHash = originalHash;
    order.trackingTokenExpiresAt = originalExpiry;

    const result = await deliverReceiptOnce(order);

    expect(result.status).toBe("not_claimed");
    expect(mocks.sendOrderReceipt).not.toHaveBeenCalled();
    expect(order.trackingTokenHash).toBe(originalHash);
    expect(order.trackingTokenExpiresAt).toBe(originalExpiry);
  });

  it("restores token fields and leaves the order retryable when email sending fails", async () => {
    mocks.sendOrderReceipt.mockResolvedValueOnce({ success: false, error: "SMTP rejected" });

    const failed = await deliverReceiptOnce(order);

    expect(failed.status).toBe("failed");
    expect(order.emailStatus).toBe("FAILED");
    expect(order.trackingTokenHash).toBeNull();
    expect(order.trackingTokenExpiresAt).toBeNull();
    expect(order.receiptEmailClaimId).toBeNull();

    const retry = await deliverReceiptOnce(order);
    expect(retry.status).toBe("sent");
    expect(mocks.sendOrderReceipt).toHaveBeenCalledTimes(2);
  });

  it("does not send or report tracking success when the token claim cannot persist", async () => {
    failClaimPersistence = true;

    const result = await deliverReceiptOnce(order);

    expect(result.status).toBe("persistence_failed");
    expect(mocks.sendOrderReceipt).not.toHaveBeenCalled();
    expect(order.emailStatus).toBe("FAILED");
    expect(order.receiptEmailLastError).toBe("TRACKING_TOKEN_PERSIST_FAILED");
    expect(order.trackingTokenHash).toBeNull();
  });

  it("does not report success when final delivery state cannot persist", async () => {
    failFinalization = true;

    const result = await deliverReceiptOnce(order);

    expect(result.status).toBe("persistence_failed");
    expect(mocks.sendOrderReceipt).toHaveBeenCalledTimes(1);
    expect(order.emailStatus).not.toBe("SENT");
  });
});

import crypto from "crypto";
import Order from "../models/Order.js";
import { sendOrderReceipt } from "./email.js";
import { generateTrackingToken } from "./trackingToken.js";
import { maskEmail } from "../utils/privacy.js";

const INTERNAL_RECEIPT_FIELDS =
  "+trackingTokenHash +trackingTokenExpiresAt +receiptEmailClaimId +receiptEmailClaimedAt";

export function normalizeReceiptEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidReceiptEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeReceiptEmail(value));
}

function selectInternal(query) {
  return typeof query?.select === "function" ? query.select(INTERNAL_RECEIPT_FIELDS) : query;
}

async function loadCurrentOrder(orderId) {
  return selectInternal(Order.findById(orderId));
}

async function recordPersistenceFailure(order) {
  try {
    await Order.findOneAndUpdate(
      {
        _id: order._id,
        emailStatus: { $ne: "SENT" },
        $or: [
          { receiptEmailClaimId: null },
          { receiptEmailClaimId: { $exists: false } },
        ],
      },
      {
        $set: {
          emailStatus: "FAILED",
          receiptEmailLastError: "TRACKING_TOKEN_PERSIST_FAILED",
        },
      },
      { new: true }
    );
  } catch {
    // The sanitized log below remains the fallback when persistence is unavailable.
  }
}

function receiptResult(status, extra = {}) {
  return { status, ...extra };
}

async function releaseFailedClaim({ order, claimId, previousTokenHash, previousTokenExpiresAt }) {
  const tokenRestore = previousTokenHash
    ? {
        trackingTokenHash: previousTokenHash,
        trackingTokenExpiresAt: previousTokenExpiresAt || null,
      }
    : {
        trackingTokenHash: null,
        trackingTokenExpiresAt: null,
      };

  try {
    await Order.findOneAndUpdate(
      { _id: order._id, receiptEmailClaimId: claimId },
      {
        $set: {
          emailStatus: "FAILED",
          receiptEmailLastError: "EMAIL_DELIVERY_FAILED",
          ...tokenRestore,
        },
        $unset: { receiptEmailClaimId: "", receiptEmailClaimedAt: "" },
      },
      { new: true }
    );
  } catch (err) {
    console.error("RECEIPT_CLAIM_RELEASE_FAILED", {
      orderNumber: order.orderNumber,
      code: err?.code || err?.name || "UNKNOWN",
    });
  }
}

export async function deliverReceiptOnce(order) {
  const recipient = normalizeReceiptEmail(order?.email);
  if (!order || !isValidReceiptEmail(recipient)) {
    return receiptResult("recipient_unavailable");
  }

  if (order.emailStatus === "SENT") {
    return receiptResult("already_sent");
  }

  const now = new Date();
  const claimId = crypto.randomUUID();
  const tracking = generateTrackingToken();
  const previousTokenHash = order.trackingTokenHash || null;
  const previousTokenExpiresAt = order.trackingTokenExpiresAt || null;

  let claimedOrder;
  try {
    claimedOrder = await selectInternal(
      Order.findOneAndUpdate(
        {
          _id: order._id,
          email: recipient,
          emailStatus: { $in: ["PENDING", "FAILED", null] },
          $and: [
            {
              $or: [
                { receiptEmailClaimId: null },
                { receiptEmailClaimId: { $exists: false } },
              ],
            },
            {
              $or: [
                { trackingTokenHash: null },
                { trackingTokenHash: { $exists: false } },
                { trackingTokenExpiresAt: { $lte: now } },
              ],
            },
          ],
        },
        {
          $set: {
            receiptEmailClaimId: claimId,
            receiptEmailClaimedAt: now,
            receiptEmailLastError: null,
            trackingTokenHash: tracking.hash,
            trackingTokenExpiresAt: tracking.expiresAt,
          },
        },
        { new: true }
      )
    );
  } catch (err) {
    await recordPersistenceFailure(order);
    console.error("RECEIPT_CLAIM_FAILED", {
      orderNumber: order.orderNumber,
      code: err?.code || err?.name || "UNKNOWN",
    });
    return receiptResult("persistence_failed");
  }

  if (!claimedOrder) {
    const current = await loadCurrentOrder(order._id).catch(() => null);
    if (current?.emailStatus === "SENT") return receiptResult("already_sent");
    if (current?.receiptEmailClaimId) return receiptResult("in_progress");
    return receiptResult("not_claimed");
  }

  let delivery;
  try {
    delivery = await sendOrderReceipt(recipient, {
      ...claimedOrder.toObject(),
      customerName: claimedOrder.customerName,
      trackingToken: tracking.token,
    });
  } catch (err) {
    console.error("EMAIL_RECEIPT_FAILED", {
      orderNumber: claimedOrder.orderNumber,
      email: maskEmail(recipient),
      code: err?.code || err?.name || "UNKNOWN",
    });
    delivery = { success: false };
  }

  if (!delivery?.success) {
    await releaseFailedClaim({
      order: claimedOrder,
      claimId,
      previousTokenHash,
      previousTokenExpiresAt,
    });
    return receiptResult("failed");
  }

  try {
    const finalized = await Order.findOneAndUpdate(
      { _id: claimedOrder._id, receiptEmailClaimId: claimId },
      {
        $set: {
          emailStatus: "SENT",
          receiptEmailProviderId: delivery.messageId || null,
          receiptEmailSentAt: new Date(),
          receiptEmailLastError: null,
        },
        $unset: { receiptEmailClaimId: "", receiptEmailClaimedAt: "" },
      },
      { new: true }
    );

    if (!finalized) {
      console.error("RECEIPT_FINALIZE_FAILED", {
        orderNumber: claimedOrder.orderNumber,
        code: "CLAIM_LOST",
      });
      return receiptResult("persistence_failed");
    }
  } catch (err) {
    console.error("RECEIPT_FINALIZE_FAILED", {
      orderNumber: claimedOrder.orderNumber,
      code: err?.code || err?.name || "UNKNOWN",
    });
    return receiptResult("persistence_failed");
  }

  return receiptResult("sent");
}

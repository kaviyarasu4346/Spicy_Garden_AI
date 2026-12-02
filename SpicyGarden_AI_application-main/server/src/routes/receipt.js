import { Router } from "express";
import Order from "../models/Order.js";
import KioskSession from "../models/KioskSession.js";
import { config } from "../config/env.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { hashTrackingToken } from "../services/trackingToken.js";
import { applyPrivateNoStore } from "../utils/cacheControl.js";
import {
  deliverReceiptOnce,
  isValidReceiptEmail,
  normalizeReceiptEmail,
} from "../services/receiptDelivery.js";

const router = Router();
router.use(applyPrivateNoStore);
const RECEIPT_NOT_FOUND = "Receipt information could not be verified.";
const RECEIPT_ADMIN_ROLES = ["CASHIER", "RESTAURANT_ADMIN", "SUPER_ADMIN"];
const authorizeReceiptAdmin = authorize(...RECEIPT_ADMIN_ROLES);
const INTERNAL_RECEIPT_FIELDS = "+trackingTokenHash +trackingTokenExpiresAt";

function isOrderId(value) {
  return /^[a-f0-9]{24}$/i.test(String(value || ""));
}

function selectInternal(query) {
  return typeof query?.select === "function" ? query.select(INTERNAL_RECEIPT_FIELDS) : query;
}

function receiptNotFound(res) {
  return res.status(404).json({ error: RECEIPT_NOT_FOUND });
}

function optionalReceiptAdmin(req, res, next) {
  if (!req.cookies?.admin_token) return next();
  return authenticate(req, res, () => authorizeReceiptAdmin(req, res, next));
}

function requestProof(req, name, header) {
  return req.body?.[name] || (typeof req.get === "function" ? req.get(header) : null);
}

async function findOwnedOrder(req) {
  const orderId = req.params.orderId;
  if (!isOrderId(orderId)) return null;

  if (req.user) {
    return selectInternal(Order.findById(orderId));
  }

  const token = requestProof(req, "trackingToken", "x-receipt-token");
  if (typeof token === "string" && /^[a-f0-9]{64}$/i.test(token)) {
    const tokenOrder = await selectInternal(
      Order.findOne({ _id: orderId, trackingTokenHash: hashTrackingToken(token) })
    );
    if (
      tokenOrder?.trackingTokenExpiresAt
      && tokenOrder.trackingTokenExpiresAt > new Date()
    ) {
      return tokenOrder;
    }
  }

  const sessionId = requestProof(req, "sessionId", "x-kiosk-session-id");
  if (typeof sessionId !== "string" || !sessionId.trim()) return null;

  const kioskSession = await KioskSession.findOne({ sessionId: sessionId.trim() });
  if (
    !kioskSession
    || !["active", "completed"].includes(kioskSession.status)
    || (kioskSession.expiresAt && kioskSession.expiresAt <= new Date())
  ) {
    return null;
  }

  return selectInternal(Order.findOne({ _id: orderId, sessionId: kioskSession._id }));
}

function serializeReceipt(order) {
  return {
    restaurant: { name: config.restaurant.name },
    orderNumber: order.orderNumber,
    billNumber: order.billNumber,
    businessDate: order.businessDate,
    orderType: order.orderType,
    tableNumber: order.tableNumber,
    items: order.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.price,
      totalPrice: item.price * item.quantity,
      customisations: [...(item.customisations || [])],
      specialInstructions: item.specialInstructions,
    })),
    subtotal: order.subtotal,
    taxRate: config.restaurant.taxPercentage,
    tax: order.tax,
    discount: order.discount,
    grandTotal: order.grandTotal,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod || "ONLINE",
    orderStatus: order.orderStatus,
    createdAt: order.createdAt,
  };
}

function sendResultResponse(result, res) {
  if (result.status === "sent") {
    return res.json({ success: true, message: "Receipt sent successfully" });
  }
  if (result.status === "already_sent") {
    return res.json({
      success: true,
      alreadySent: true,
      message: "Receipt was already sent.",
    });
  }
  if (result.status === "in_progress") {
    return res.status(409).json({
      success: false,
      inProgress: true,
      message: "Receipt send is already in progress",
    });
  }
  if (result.status === "recipient_unavailable") {
    return res.status(400).json({
      success: false,
      message: "Receipt email is unavailable",
    });
  }
  if (result.status === "persistence_failed") {
    return res.status(500).json({
      success: false,
      message: "Receipt delivery could not be completed",
    });
  }
  return res.json({ success: false, message: "Failed to send receipt" });
}

router.get("/:orderId/receipt", optionalReceiptAdmin, async (req, res) => {
  try {
    const order = await findOwnedOrder(req);
    if (!order) return receiptNotFound(res);
    return res.json(serializeReceipt(order));
  } catch (err) {
    return res.status(500).json({ error: "Unable to load receipt" });
  }
});

router.post("/:orderId/email-receipt", optionalReceiptAdmin, async (req, res) => {
  try {
    const order = await findOwnedOrder(req);
    if (!order) return receiptNotFound(res);

    const storedEmail = normalizeReceiptEmail(order.email);
    const assertedEmail = normalizeReceiptEmail(req.body?.email);
    if (assertedEmail && assertedEmail !== storedEmail) return receiptNotFound(res);
    if (!isValidReceiptEmail(storedEmail)) {
      return sendResultResponse({ status: "recipient_unavailable" }, res);
    }

    const result = await deliverReceiptOnce(order);
    return sendResultResponse(result, res);
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Receipt delivery could not be completed",
    });
  }
});

export default router;

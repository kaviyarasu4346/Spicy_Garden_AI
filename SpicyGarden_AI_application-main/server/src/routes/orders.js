import { Router } from "express";
import rateLimit from "express-rate-limit";
import Order from "../models/Order.js";
import KioskSession from "../models/KioskSession.js";
import { config } from "../config/env.js";
import { loadOwnedActiveKioskSession } from "../services/chatOwnership.js";
import { generateOrderNumber } from "../services/orderNumber.js";
import { hashTrackingToken } from "../services/trackingToken.js";
import { applyPrivateNoStore } from "../utils/cacheControl.js";

const router = Router();

const GENERIC_TRACK_ERROR = "Order tracking information could not be verified.";

const trackOrderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many tracking requests, please try again later.",
  },
});

const trackSecureLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many tracking requests, please try again later.",
  },
});

function serializeOrderForTracking(order) {
  return {
    orderNumber: order.orderNumber,
    billNumber: order.billNumber,
    businessDate: order.businessDate,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    estimatedMinutes: order.estimatedMinutes,
    estimatedReadyAt: order.estimatedReadyAt,
    items: order.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      customisations: item.customisations,
    })),
    orderType: order.orderType,
    tableNumber: order.tableNumber,
    createdAt: order.createdAt,
    grandTotal: order.grandTotal,
  };
}

function normalizeOrderReference(input) {
  const trimmed = String(input || "").trim();
  if (!trimmed || trimmed.length > 20 || !/^[A-Za-z0-9-]+$/.test(trimmed)) {
    return null;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  const upper = trimmed.toUpperCase();
  return { raw: upper, digits, withPrefix: upper.startsWith("SG-") };
}

router.post("/", applyPrivateNoStore, async (req, res) => {
  try {
    const { sessionId, mobileNumber, email, orderType, tableNumber, specialInstructions = "", customerName } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: "sessionId is required" });
    }

    if (!mobileNumber) {
      return res.status(400).json({ error: "mobileNumber is required" });
    }

    const session = await loadOwnedActiveKioskSession(req, res, sessionId);

    if (!session) {
      return res.status(404).json({ error: "Active session not found" });
    }

    if (!session.cart.length) {
      return res.status(400).json({ error: "Cart is empty" });
    }

    const subtotal = session.cart.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    const tax = Math.round(subtotal * (config.restaurant.taxPercentage / 100) * 100) / 100;
    const grandTotal = Math.round((subtotal + tax) * 100) / 100;

    const orderNumber = await generateOrderNumber();

    const order = await Order.create({
      orderNumber,
      sessionId: session._id,
      mobileNumber: mobileNumber || session.mobileNumber,
      email: email || session.email,
      orderType: (orderType || session.orderType || '').toLowerCase(),
      tableNumber: tableNumber || session.tableNumber,
      items: session.cart.map((item) => ({
        itemId: item.itemId,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        customisations: item.customisations,
        specialInstructions: item.specialInstructions,
        image: item.image || null,
      })),
      subtotal,
      tax,
      grandTotal,
      paymentStatus: "PAYMENT_PENDING",
      orderStatus: "PAYMENT_PENDING",
      specialInstructions,
      customerName: customerName || null,
      statusHistory: [{ status: "PAYMENT_PENDING", updatedBy: "system" }],
    });

    session.mobileNumber = mobileNumber || session.mobileNumber;
    session.email = email || session.email;
    await session.save();

    res.status(201).json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/track/secure", trackSecureLimiter, async (req, res) => {
  try {
    const { token } = req.body || {};

    if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(404).json({ error: GENERIC_TRACK_ERROR });
    }

    const hash = hashTrackingToken(token);

    const order = await Order.findOne({ trackingTokenHash: hash }).select(
      "+trackingTokenExpiresAt"
    );

    if (!order || !order.trackingTokenExpiresAt || order.trackingTokenExpiresAt <= new Date()) {
      return res.status(404).json({ error: GENERIC_TRACK_ERROR });
    }

    res.json(serializeOrderForTracking(order));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/track/:orderNumber", trackOrderLimiter, async (req, res) => {
  try {
    const ref = normalizeOrderReference(req.params.orderNumber);

    if (!ref) {
      return res.status(404).json({ error: GENERIC_TRACK_ERROR });
    }

    let order = null;

    if (ref.withPrefix) {
      order = await Order.findOne({ orderNumber: ref.raw });
    }

    if (!order) {
      const matches = await Order.find({
        billNumber: { $in: [`SG-${ref.digits}`, ref.digits] },
      }).limit(2);

      if (matches.length === 1) {
        order = matches[0];
      } else if (matches.length > 1) {
        return res.status(404).json({ error: GENERIC_TRACK_ERROR });
      } else {
        const rawMatches = await Order.collection
          .find(
            { billNumber: { $in: [ref.digits, Number(ref.digits)] } },
            { projection: { _id: 1 } }
          )
          .limit(2)
          .toArray();

        if (rawMatches.length === 1) {
          order = await Order.findById(rawMatches[0]._id);
        }
      }
    }

    if (!order) {
      return res.status(404).json({ error: GENERIC_TRACK_ERROR });
    }

    res.json(serializeOrderForTracking(order));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/track/mobile/:mobileNumber", trackOrderLimiter, async (req, res) => {
  try {
    let normalizedMobile = String(req.params.mobileNumber || "").replace(/\D/g, "");

    if (!normalizedMobile || normalizedMobile.length > 15) {
      return res.status(404).json({ error: GENERIC_TRACK_ERROR });
    }

    if (normalizedMobile.length > 10) {
      if (normalizedMobile.startsWith("91")) normalizedMobile = normalizedMobile.slice(2);
      else if (normalizedMobile.startsWith("0")) normalizedMobile = normalizedMobile.slice(1);
    }

    if (!normalizedMobile) {
      return res.status(404).json({ error: GENERIC_TRACK_ERROR });
    }

    const orders = await Order.find({ mobileNumber: normalizedMobile })
      .sort({ createdAt: -1 })
      .limit(5);

    if (!orders.length) {
      return res.status(404).json({ error: GENERIC_TRACK_ERROR });
    }

    res.json(orders.map(serializeOrderForTracking));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

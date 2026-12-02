import { Router } from "express";
import crypto from "crypto";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import { config } from "../config/env.js";
import KioskSession from "../models/KioskSession.js";
import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import { resetCompletedKioskSession } from "../utils/sessionReset.js";
import { loadOwnedActiveKioskSession } from "../services/chatOwnership.js";
import { generateOrderNumber } from "../services/orderNumber.js";
import { assignBillNumber } from "../services/billNumber.js";
import { deliverReceiptOnce } from "../services/receiptDelivery.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { setPrivateNoStore } from "../utils/cacheControl.js";

const router = Router();

const razorpay = new Razorpay({
  key_id: config.razorpay.keyId,
  key_secret: config.razorpay.keySecret,
});

const onlineCreationPromises = new Map();
const verificationPromises = new Map();

function moneyEquals(left, right) {
  return Number.isFinite(Number(left))
    && Number.isFinite(Number(right))
    && Math.abs(Number(left) - Number(right)) < 0.001;
}

function onlineCheckoutResponse(order, payment) {
  return {
    orderId: order._id,
    orderNumber: order.orderNumber,
    razorpayOrderId: payment.providerOrderId,
    amount: payment.amount,
    currency: "INR",
    keyId: config.razorpay.keyId,
  };
}

async function findProviderOrderByReceipt(receipt, amountPaise) {
  if (typeof razorpay.orders.all !== "function") return null;
  const result = await razorpay.orders.all({ receipt });
  const orders = Array.isArray(result) ? result : result?.items || [];
  return orders.find((order) =>
    order?.receipt === receipt
    && Number(order.amount) === Number(amountPaise)
    && (order.currency || "INR") === "INR"
  ) || null;
}

async function createOrRecoverProviderOrder({ amount, receipt, orderNumber }) {
  try {
    return await razorpay.orders.create({
      amount,
      currency: "INR",
      receipt,
      notes: { orderNumber },
    });
  } catch (error) {
    const recovered = await findProviderOrderByReceipt(receipt, amount).catch(() => null);
    if (recovered) return recovered;
    throw error;
  }
}

async function persistOnlineCheckout({ orderData, paymentData }) {
  const write = async (mongoSession = null) => {
    const options = {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
      ...(mongoSession ? { session: mongoSession } : {}),
    };
    const order = await Order.findOneAndUpdate(
      { checkoutKey: orderData.checkoutKey },
      { $setOnInsert: orderData },
      options
    );
    const payment = await Payment.findOneAndUpdate(
      { checkoutKey: paymentData.checkoutKey },
      { $setOnInsert: { ...paymentData, orderId: order._id } },
      options
    );
    return { order, payment };
  };

  const recoverDuplicate = async (error) => {
    if (error?.code !== 11000) throw error;
    const order = await Order.findOne({ checkoutKey: orderData.checkoutKey });
    const payment = order
      ? await Payment.findOne({ checkoutKey: paymentData.checkoutKey })
      : null;
    if (!order || !payment?.providerOrderId) throw error;
    return { order, payment };
  };

  if (!supportsTransactions()) {
    try {
      return await write();
    } catch (error) {
      return recoverDuplicate(error);
    }
  }

  const mongoSession = await mongoose.startSession();
  let result;
  try {
    await mongoSession.withTransaction(async () => {
      result = await write(mongoSession);
    });
    return result;
  } catch (error) {
    return await recoverDuplicate(error);
  } finally {
    await mongoSession.endSession();
  }
}

function supportsTransactions() {
  const topologyType = mongoose.connection?.client?.topology?.description?.type;
  return topologyType === "ReplicaSetWithPrimary" || topologyType === "Sharded";
}

function markPayAtCounterError(error, step) {
  error.payAtCounterStep = error.payAtCounterStep || step;
  return error;
}

async function writePayAtCounterRecords({
  orderData,
  paymentData,
  kioskSession,
  existingOrder,
  mongoSession = null,
}) {
  const writeOptions = mongoSession ? { session: mongoSession } : {};
  let order;
  let orderCreatedByOperation = false;

  try {
    if (existingOrder) {
      order = existingOrder;
    } else if (mongoSession) {
      [order] = await Order.create([orderData], writeOptions);
      orderCreatedByOperation = true;
    } else {
      order = await Order.create(orderData);
      orderCreatedByOperation = true;
    }
  } catch (error) {
    throw markPayAtCounterError(error, "order");
  }

  console.info("PAY_AT_COUNTER_ORDER_CREATED", {
    orderId: order._id,
    orderNumber: order.orderNumber,
  });

  let payment;
  try {
    const payload = { ...paymentData, orderId: order._id };
    if (mongoSession) {
      [payment] = await Payment.create([payload], writeOptions);
    } else {
      payment = await Payment.create(payload);
    }
  } catch (error) {
    error.payAtCounterOrderId = order._id;
    error.payAtCounterOrderCreated = orderCreatedByOperation;
    throw markPayAtCounterError(error, "payment");
  }

  console.info("PAY_AT_COUNTER_PAYMENT_CREATED", {
    orderId: order._id,
    paymentId: payment._id,
  });

  try {
    kioskSession.status = "completed";
    await kioskSession.save(writeOptions);
  } catch (error) {
    error.payAtCounterOrderId = order._id;
    error.payAtCounterOrderCreated = orderCreatedByOperation;
    error.payAtCounterPaymentId = payment._id;
    throw markPayAtCounterError(error, "session");
  }

  return { order, payment };
}

async function createPayAtCounterRecords(input) {
  if (supportsTransactions()) {
    const mongoSession = await mongoose.startSession();
    let result;

    try {
      await mongoSession.withTransaction(async () => {
        result = await writePayAtCounterRecords({ ...input, mongoSession });
      });
      return result;
    } catch (error) {
      console.error("PAY_AT_COUNTER_TRANSACTION_ABORTED", {
        step: error.payAtCounterStep || "transaction",
        message: error.message,
      });
      throw error;
    } finally {
      await mongoSession.endSession();
    }
  }

  let result;
  try {
    result = await writePayAtCounterRecords(input);
    return result;
  } catch (error) {
    const orderId = error.payAtCounterOrderId || result?.order?._id;

    if (error.payAtCounterPaymentId) {
      await Payment.deleteOne({ _id: error.payAtCounterPaymentId }).catch(() => {});
    }
    if (orderId && error.payAtCounterOrderCreated) {
      await Order.deleteOne({ _id: orderId }).catch(() => {});
    }

    await KioskSession.updateOne(
      { _id: input.kioskSession._id },
      { $set: { status: "active" } }
    ).catch(() => {});

    console.error("PAY_AT_COUNTER_TRANSACTION_ABORTED", {
      step: error.payAtCounterStep || "compensation",
      message: error.message,
    });
    throw error;
  }
}

router.post("/create-order", async (req, res) => {
  setPrivateNoStore(res);
  const requestKey = String(req.body?.sessionId || "");
  if (requestKey && onlineCreationPromises.has(requestKey)) {
    try {
      const result = await onlineCreationPromises.get(requestKey);
      return res.status(result.status).json(result.body);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  const operation = (async () => {
  try {
    const { sessionId, mobileNumber, email, orderType, tableNumber, customerName } = req.body;

    if (!sessionId) {
      return { status: 400, body: { error: "sessionId is required" } };
    }

    const session = await loadOwnedActiveKioskSession(req, res, sessionId);

    if (!session) {
      return { status: 404, body: { error: "Active session not found" } };
    }

    if (!session.cart.length) {
      return { status: 400, body: { error: "Cart is empty" } };
    }

    const existingOrder = await Order.findOne({
      sessionId: session._id,
      paymentStatus: "PAYMENT_PENDING",
      paymentMethod: "ONLINE",
    }).sort({ createdAt: -1 });

    if (existingOrder) {
      const existingPayment = await Payment.findOne({ orderId: existingOrder._id });
      if (existingPayment?.providerOrderId) {
        return { status: 201, body: onlineCheckoutResponse(existingOrder, existingPayment) };
      }
    }

    const subtotal = session.cart.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    const tax = Math.round(subtotal * (config.restaurant.taxPercentage / 100) * 100) / 100;
    const grandTotal = Math.round((subtotal + tax) * 100);

    const failedAttempts = typeof Order.countDocuments === "function"
      ? await Order.countDocuments({
        sessionId: session._id,
        paymentMethod: "ONLINE",
        $or: [
          { paymentStatus: "PAYMENT_FAILED" },
          { orderStatus: "CANCELLED" },
        ],
      })
      : 0;
    const checkoutKey = `online:${session._id}:${failedAttempts}`;
    const receipt = failedAttempts > 0 ? `${sessionId}-${failedAttempts}` : sessionId;
    const orderNumber = await generateOrderNumber();
    const razorpayOrder = await createOrRecoverProviderOrder({
      amount: grandTotal,
      receipt,
      orderNumber,
    });

    const orderData = {
      orderNumber,
      sessionId: session._id,
      checkoutKey,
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
      grandTotal: grandTotal / 100,
      paymentStatus: "PAYMENT_PENDING",
      orderStatus: "PAYMENT_PENDING",
      paymentMethod: "ONLINE",
      customerName: customerName || null,
      statusHistory: [{ status: "PAYMENT_PENDING", updatedBy: "system" }],
    };
    const paymentData = {
      checkoutKey,
      providerOrderId: razorpayOrder.id,
      amount: grandTotal / 100,
      status: "created",
    };

    const { order, payment } = await persistOnlineCheckout({ orderData, paymentData });
    return { status: 201, body: onlineCheckoutResponse(order, payment) };
  } catch (err) {
    return { status: 500, body: { error: err.message } };
  }
  })();

  if (requestKey) onlineCreationPromises.set(requestKey, operation);
  try {
    const result = await operation;
    return res.status(result.status).json(result.body);
  } finally {
    if (requestKey && onlineCreationPromises.get(requestKey) === operation) {
      onlineCreationPromises.delete(requestKey);
    }
  }
});

const VERIFY_ERROR = "Payment verification failed";

function verificationRejected() {
  const error = new Error(VERIFY_ERROR);
  error.statusCode = 400;
  return error;
}

function hasValidSignature({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
  if (
    typeof razorpay_order_id !== "string"
    || typeof razorpay_payment_id !== "string"
    || typeof razorpay_signature !== "string"
    || !razorpay_order_id
    || !razorpay_payment_id
    || !/^[a-f0-9]{64}$/i.test(razorpay_signature)
  ) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", config.razorpay.keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest();
  const received = Buffer.from(razorpay_signature, "hex");
  return received.length === expected.length && crypto.timingSafeEqual(expected, received);
}

function verifiedPaymentResponse(order, bill) {
  return {
    success: true,
    orderId: order._id,
    orderNumber: order.orderNumber,
    billNumber: bill.billNumber,
    businessDate: bill.businessDate,
    dailySequence: bill.dailySequence,
    estimatedMinutes: order.estimatedMinutes,
  };
}

async function loadVerificationContext(req, res, body) {
  const { razorpay_order_id, razorpay_payment_id, sessionId } = body;
  const payment = await Payment.findOne({ providerOrderId: razorpay_order_id });
  if (!payment) throw verificationRejected();

  const order = await Order.findById(payment.orderId);
  const kioskSession = await loadOwnedActiveKioskSession(req, res, sessionId);
  if (
    !order
    || !kioskSession
    || String(payment.orderId) !== String(order._id)
    || String(order.sessionId) !== String(kioskSession._id)
    || order.paymentMethod !== "ONLINE"
    || !moneyEquals(payment.amount, order.grandTotal)
    || !["active", "completed"].includes(kioskSession.status)
  ) {
    throw verificationRejected();
  }

  const alreadyPaid = order.paymentStatus === "PAYMENT_SUCCESS" && order.paidAt;
  if (!alreadyPaid && (
    !["created", "captured"].includes(payment.status)
    || order.paymentStatus !== "PAYMENT_PENDING"
    || order.orderStatus !== "PAYMENT_PENDING"
    || ["CANCELLED", "COMPLETED"].includes(order.orderStatus)
  )) {
    throw verificationRejected();
  }

  if (
    payment.status === "captured"
    && payment.providerPaymentId
    && payment.providerPaymentId !== razorpay_payment_id
  ) {
    throw verificationRejected();
  }
  if (!alreadyPaid && payment.status === "captured") {
    // A prior verified request may have stopped between durable stages.
    return { payment, order, kioskSession };
  }
  if (alreadyPaid && !["created", "captured"].includes(payment.status)) {
    throw verificationRejected();
  }
  return { payment, order, kioskSession };
}

async function finalizeVerifiedPayment({ payment, order, kioskSession }, body) {
  const { razorpay_payment_id, razorpay_signature, sessionId } = body;
  const paymentConfirmedAt = order.paidAt || new Date();
  const estimatedMinutes = order.estimatedMinutes || 15 + config.restaurant.kitchenQueueBuffer;
  const estimatedReadyAt = order.estimatedReadyAt
    || new Date(paymentConfirmedAt.getTime() + estimatedMinutes * 60 * 1000);
  let finalizedOrder = order;
  let billResult = order.billNumber ? {
    billNumber: order.billNumber,
    businessDate: order.businessDate,
    dailySequence: order.dailySequence,
    alreadyAssigned: true,
  } : null;
  let sessionTransitioned = false;

  const finalize = async (mongoSession = null) => {
    const writeOptions = { new: true, ...(mongoSession ? { session: mongoSession } : {}) };

    if (!(finalizedOrder.paymentStatus === "PAYMENT_SUCCESS" && finalizedOrder.paidAt)) {
      const updatedOrder = await Order.findOneAndUpdate(
        {
          _id: order._id,
          sessionId: kioskSession._id,
          paymentMethod: "ONLINE",
          paymentStatus: "PAYMENT_PENDING",
          orderStatus: "PAYMENT_PENDING",
          $or: [{ paidAt: { $exists: false } }, { paidAt: null }],
        },
        {
          $set: {
            paidAt: paymentConfirmedAt,
            paymentStatus: "PAYMENT_SUCCESS",
            orderStatus: "CONFIRMED",
            estimatedMinutes,
            estimatedReadyAt,
          },
          $push: {
            statusHistory: {
              status: "CONFIRMED",
              timestamp: paymentConfirmedAt,
              updatedBy: "system",
            },
          },
        },
        writeOptions
      );
      if (updatedOrder) finalizedOrder = updatedOrder;
      else {
        finalizedOrder = await Order.findById(order._id);
        if (!(finalizedOrder?.paymentStatus === "PAYMENT_SUCCESS" && finalizedOrder.paidAt)) {
          throw verificationRejected();
        }
      }
    }

    if (payment.status !== "captured") {
      const captured = await Payment.findOneAndUpdate(
        { _id: payment._id, status: "created" },
        {
          $set: {
            status: "captured",
            providerPaymentId: razorpay_payment_id,
            signature: razorpay_signature,
            failureReason: null,
          },
        },
        writeOptions
      );
      if (!captured) {
        const current = await Payment.findOne({ _id: payment._id });
        if (
          current?.status !== "captured"
          || (current.providerPaymentId && current.providerPaymentId !== razorpay_payment_id)
        ) {
          throw verificationRejected();
        }
      }
    }

    if (!billResult) {
      billResult = await assignBillNumber(
        finalizedOrder._id,
        mongoSession ? { session: mongoSession } : undefined
      );
    }

    const completedSession = await KioskSession.findOneAndUpdate(
      { _id: kioskSession._id, status: { $ne: "completed" } },
      { $set: { status: "completed" } },
      writeOptions
    );
    sessionTransitioned = Boolean(completedSession);
  };

  if (supportsTransactions()) {
    const mongoSession = await mongoose.startSession();
    try {
      await mongoSession.withTransaction(async () => finalize(mongoSession));
    } finally {
      await mongoSession.endSession();
    }
  } else {
    await finalize();
  }

  if (sessionTransitioned) {
    resetCompletedKioskSession(sessionId).catch((error) =>
      console.error("Session reset failed:", error.message)
    );
  }

  return verifiedPaymentResponse(finalizedOrder, billResult);
}

router.post("/verify", async (req, res) => {
  setPrivateNoStore(res);
  const body = req.body || {};
  if (!body.sessionId || !hasValidSignature(body)) {
    return res.status(400).json({ error: VERIFY_ERROR });
  }

  const operationKey = `${body.razorpay_order_id}|${body.razorpay_payment_id}`;
  if (verificationPromises.has(operationKey)) {
    try {
      return res.json(await verificationPromises.get(operationKey));
    } catch (error) {
      const status = error.statusCode || 500;
      return res.status(status).json({ error: status === 400 ? VERIFY_ERROR : error.message });
    }
  }

  const operation = (async () => {
    const context = await loadVerificationContext(req, res, body);
    return finalizeVerifiedPayment(context, body);
  })();
  verificationPromises.set(operationKey, operation);

  try {
    return res.json(await operation);
  } catch (error) {
    const status = error.statusCode || 500;
    if (status !== 400) console.error("VERIFY_FAILED", { message: error.message });
    return res.status(status).json({ error: status === 400 ? VERIFY_ERROR : error.message });
  } finally {
    if (verificationPromises.get(operationKey) === operation) {
      verificationPromises.delete(operationKey);
    }
  }
});

const CASH_CONFIRM_NOT_FOUND = "Cash payment could not be confirmed.";
const CASH_CONFIRM_ROLES = ["CASHIER", "RESTAURANT_ADMIN", "SUPER_ADMIN"];

function isSameId(left, right) {
  return left != null && right != null && String(left) === String(right);
}

function isCashPaymentForOrder(payment, order) {
  if (!payment || !isSameId(payment.orderId, order._id)) return false;
  if (payment.provider !== "cash") return false;

  const orderTotal = Number(order.grandTotal);
  const paymentTotal = Number(payment.amount);
  return Number.isFinite(orderTotal)
    && Number.isFinite(paymentTotal)
    && Math.abs(orderTotal - paymentTotal) < 0.001;
}

function cashConfirmNotFound(res) {
  return res.status(404).json({ error: CASH_CONFIRM_NOT_FOUND });
}

function cashConfirmResponse(order) {
  return {
    success: true,
    orderId: order._id,
    orderNumber: order.orderNumber,
    billNumber: order.billNumber,
    businessDate: order.businessDate,
  };
}

router.post(
  "/cash-confirm",
  authenticate,
  authorize(...CASH_CONFIRM_ROLES),
  async (req, res) => {
  setPrivateNoStore(res);
  try {
    const { sessionId, orderId } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: "sessionId is required" });
    }

    if (orderId && !/^[a-f0-9]{24}$/i.test(String(orderId))) {
      return cashConfirmNotFound(res);
    }

    const session = await loadOwnedActiveKioskSession(req, res, sessionId);
    if (!session) {
      return cashConfirmNotFound(res);
    }

    const orderFilter = {
      sessionId: session._id,
      paymentMethod: "PAY_AT_COUNTER",
    };
    if (orderId) orderFilter._id = orderId;

    let order = await Order.findOne(orderFilter).sort({ createdAt: -1 });

    if (
      !order
      || !isSameId(order.sessionId, session._id)
      || order.paymentMethod !== "PAY_AT_COUNTER"
      || ["CANCELLED", "COMPLETED"].includes(order.orderStatus)
    ) {
      return cashConfirmNotFound(res);
    }

    const payment = await Payment.findOne({ orderId: order._id });
    if (!isCashPaymentForOrder(payment, order)) {
      return cashConfirmNotFound(res);
    }

    const alreadyPaid = order.paymentStatus === "PAYMENT_SUCCESS" && order.paidAt;
    if (alreadyPaid) {
      if (!order.billNumber) {
        const recoveredBill = await assignBillNumber(order._id);
        order.billNumber = recoveredBill.billNumber;
        order.businessDate = recoveredBill.businessDate;
      }

      let recoveredState = false;
      if (payment.status === "created") {
        payment.status = "captured";
        payment.providerPaymentId = "CASH";
        await payment.save();
        recoveredState = true;
      } else if (payment.status !== "captured" || payment.providerPaymentId !== "CASH") {
        return cashConfirmNotFound(res);
      }

      if (session.status !== "completed") {
        session.status = "completed";
        await session.save();
        recoveredState = true;
      }

      if (recoveredState) {
        resetCompletedKioskSession(sessionId).catch((err) =>
          console.error("Session reset failed:", err.message)
        );
      }

      return res.json(cashConfirmResponse(order));
    }

    if (order.paymentStatus !== "PAYMENT_PENDING" || payment.status !== "created") {
      return cashConfirmNotFound(res);
    }

    const targetOrderId = order._id;
    let billResult;
    try {
      billResult = await assignBillNumber(targetOrderId);
    } catch (billErr) {
      console.error("BILL_ASSIGN_FAILED_ON_CASH_CONFIRM", {
        orderId: targetOrderId,
        message: billErr.message,
      });
      return res.status(500).json({
        error: "Cash confirmed but bill number could not be assigned. Please retry.",
      });
    }

    const cashConfirmedAt = new Date();
    const estimatedMinutes = 15 + config.restaurant.kitchenQueueBuffer;
    const estimatedReadyAt = new Date(Date.now() + estimatedMinutes * 60 * 1000);

    order = await Order.findOneAndUpdate(
      {
        _id: targetOrderId,
        sessionId: session._id,
        paymentMethod: "PAY_AT_COUNTER",
        paymentStatus: "PAYMENT_PENDING",
        orderStatus: { $nin: ["CANCELLED", "COMPLETED"] },
        $or: [{ paidAt: { $exists: false } }, { paidAt: null }],
      },
      {
        $set: {
          paidAt: cashConfirmedAt,
          paymentStatus: "PAYMENT_SUCCESS",
          orderStatus: "CONFIRMED",
          paymentMethod: "PAY_AT_COUNTER",
          estimatedMinutes,
          estimatedReadyAt,
        },
        $push: {
          statusHistory: {
            status: "CONFIRMED",
            timestamp: cashConfirmedAt,
            updatedBy: "system",
          },
        },
      },
      { new: true }
    );

    if (!order) {
      const currentOrder = await Order.findById(targetOrderId);
      const currentPayment = currentOrder
        ? await Payment.findOne({ orderId: currentOrder._id })
        : null;
      if (
        currentOrder
        && isSameId(currentOrder.sessionId, session._id)
        && currentOrder.paymentMethod === "PAY_AT_COUNTER"
        && currentOrder.paymentStatus === "PAYMENT_SUCCESS"
        && currentOrder.paidAt
        && currentOrder.billNumber
        && !["CANCELLED", "COMPLETED"].includes(currentOrder.orderStatus)
        && isCashPaymentForOrder(currentPayment, currentOrder)
        && currentPayment.status === "captured"
        && currentPayment.providerPaymentId === "CASH"
      ) {
        return res.json(cashConfirmResponse(currentOrder));
      }
      return cashConfirmNotFound(res);
    }

    order.billNumber = billResult.billNumber;
    order.businessDate = billResult.businessDate;

    payment.status = "captured";
    payment.providerPaymentId = "CASH";
    await payment.save();

    if (session.status !== "completed") {
      session.status = "completed";
      await session.save();
      resetCompletedKioskSession(sessionId).catch((err) =>
        console.error("Session reset failed:", err.message)
      );
    }

    return res.json(cashConfirmResponse(order));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
  }
);

router.post("/pay-at-counter", async (req, res) => {
  setPrivateNoStore(res);
  try {
    const { sessionId, mobileNumber, email, orderType, tableNumber, customerName } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: "sessionId is required" });
    }

    const session = await KioskSession.findOne({ sessionId });

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    const existingOrder = await Order.findOne({
      sessionId: session._id,
      paymentMethod: "PAY_AT_COUNTER",
      paymentStatus: "PAYMENT_PENDING",
    }).sort({ createdAt: -1 });

    if (existingOrder) {
      const existingPayment = await Payment.findOne({ orderId: existingOrder._id });
      if (existingPayment?.status === "created" || existingPayment?.status === "captured") {
        if (!existingOrder.billNumber) {
          try {
            const recoveredBill = await assignBillNumber(existingOrder._id);
            existingOrder.billNumber = recoveredBill.billNumber;
            existingOrder.businessDate = recoveredBill.businessDate;
          } catch (billErr) {
            console.error("BILL_ASSIGN_FAILED_ON_PAY_AT_COUNTER", {
              orderId: existingOrder._id,
              message: billErr.message,
            });
            return res.status(500).json({
              success: false,
              error: "Order created but bill number could not be assigned. Please retry.",
              code: "BILL_ASSIGN_FAILED",
            });
          }
        }
        return res.status(200).json({
          success: true,
          message: "Order placed successfully. Please pay at the counter.",
          orderId: existingOrder._id,
          orderNumber: existingOrder.orderNumber,
          billNumber: existingOrder.billNumber,
          businessDate: existingOrder.businessDate,
          paymentMethod: "pay_at_counter",
          paymentStatus: "pending",
        });
      }
    }

    if (session.status !== "active") {
      return res.status(409).json({
        success: false,
        error: "This kiosk session is no longer active.",
      });
    }

    if (!session.cart.length) {
      return res.status(400).json({ error: "Cart is empty" });
    }

    const subtotal = session.cart.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    const tax = Math.round(subtotal * (config.restaurant.taxPercentage / 100) * 100) / 100;
    const grandTotalRupees = Math.round((subtotal + tax) * 100) / 100;

    const orderNumber = existingOrder?.orderNumber || await generateOrderNumber();
    const estimatedMinutes = 15 + config.restaurant.kitchenQueueBuffer;
    const estimatedReadyAt = new Date(Date.now() + estimatedMinutes * 60 * 1000);

    const orderData = {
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
      grandTotal: grandTotalRupees,
      paymentStatus: "PAYMENT_PENDING",
      orderStatus: "CONFIRMED",
      paymentMethod: "PAY_AT_COUNTER",
      customerName: customerName || null,
      estimatedMinutes,
      estimatedReadyAt,
      statusHistory: [{ status: "CONFIRMED", updatedBy: "system" }],
    };

    const paymentData = {
      provider: "cash",
      providerOrderId: `PAY_AT_COUNTER-${orderNumber}`,
      amount: grandTotalRupees,
      status: "created",
    };

    const { order } = await createPayAtCounterRecords({
      orderData,
      paymentData,
      kioskSession: session,
      existingOrder,
    });

    try {
      const billResult = await assignBillNumber(order._id);
      if (billResult.billNumber) {
        order.billNumber = billResult.billNumber;
        order.businessDate = billResult.businessDate;
      }
    } catch (billErr) {
      console.error("BILL_ASSIGN_FAILED_ON_PAY_AT_COUNTER", {
        orderId: order._id,
        message: billErr.message,
      });
      return res.status(500).json({
        success: false,
        error: "Order created but bill number could not be assigned. Please retry.",
        code: "BILL_ASSIGN_FAILED",
      });
    }

    resetCompletedKioskSession(sessionId).catch((error) =>
      console.error("Session reset failed:", error.message)
    );

    let emailSent = false;

    if (order.email && order.emailStatus !== "SENT") {
      const receiptResult = await deliverReceiptOnce(order).catch(() => ({ status: "failed" }));
      emailSent = ["sent", "already_sent"].includes(receiptResult.status);
    }

    res.status(201).json({
      success: true,
      message: "Order placed successfully. Please pay at the counter.",
      orderId: order._id,
      orderNumber: order.orderNumber,
      billNumber: order.billNumber,
      businessDate: order.businessDate,
      paymentMethod: "pay_at_counter",
      paymentStatus: "pending",
      emailSent,
    });
  } catch (error) {
    console.error("PAY_AT_COUNTER_FAILED", {
      step: error.payAtCounterStep || "unknown",
      message: error.message,
    });
    res.status(500).json({
      success: false,
      error: "Unable to place your order at the counter. Please try again.",
      code: "PAY_AT_COUNTER_FAILED",
    });
  }
});

export default router;

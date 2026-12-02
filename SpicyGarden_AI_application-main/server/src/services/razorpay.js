import Razorpay from 'razorpay';
import crypto from 'crypto';
import { config } from '../config/env.js';

const razorpay = new Razorpay({
  key_id: config.razorpay.keyId,
  key_secret: config.razorpay.keySecret,
});

export async function createOrder(amount, receipt, notes = {}) {
  const order = await razorpay.orders.create({
    amount,
    currency: 'INR',
    receipt,
    notes,
  });
  return order;
}

export function verifyPayment(razorpayOrderId, razorpayPaymentId, razorpaySignature) {
  const body = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', config.razorpay.keySecret)
    .update(body)
    .digest('hex');
  return expectedSignature === razorpaySignature;
}

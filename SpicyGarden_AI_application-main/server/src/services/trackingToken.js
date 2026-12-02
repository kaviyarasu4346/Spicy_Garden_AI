import crypto from "crypto";
import { config } from "../config/env.js";

export const DEFAULT_TRACKING_TTL_HOURS = 720;

export function sanitizeTtlHours(input) {
  const value = Number(input);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_TRACKING_TTL_HOURS;
}

export function generateTrackingToken(ttlHours = config.trackingTokenTtlHours) {
  const ttl = sanitizeTtlHours(ttlHours);
  const token = crypto.randomBytes(32).toString("hex");
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + ttl * 60 * 60 * 1000);
  return { token, hash, expiresAt };
}

export function hashTrackingToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function persistTokenFields(order) {
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await order.save();
      return true;
    } catch (err) {
      lastError = err;
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
      }
    }
  }
  console.error("TRACKING_TOKEN_PERSIST_FAILED", {
    orderNumber: order.orderNumber,
    message: lastError?.message || "Unknown",
  });
  return false;
}

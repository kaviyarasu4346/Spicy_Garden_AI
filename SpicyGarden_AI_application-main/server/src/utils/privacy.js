export function maskEmail(email) {
  if (!email || typeof email !== "string") return email;
  const atIndex = email.indexOf("@");
  if (atIndex <= 1) return "***";
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  return `${local[0]}${local[1]}***@${domain}`;
}

export function redactSensitive(value) {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return value;
  const redacted = {};
  const sensitiveKeys = new Set([
    "token",
    "trackingToken",
    "trackingTokenHash",
    "password",
    "pass",
    "secret",
    "signature",
    "razorpay_signature",
    "razorpay_payment_id",
    "email",
    "mobileNumber",
    "mobile_number",
  ]);
  for (const [key, val] of Object.entries(value)) {
    if (sensitiveKeys.has(key)) {
      redacted[key] = "[REDACTED]";
    } else if (val && typeof val === "object" && !Array.isArray(val)) {
      redacted[key] = redactSensitive(val);
    } else {
      redacted[key] = val;
    }
  }
  return redacted;
}

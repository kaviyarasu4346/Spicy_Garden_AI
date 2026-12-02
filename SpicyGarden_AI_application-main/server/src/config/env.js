import dotenv from 'dotenv';
dotenv.config();

const DEFAULT_AI_MAX_OUTPUT_TOKENS = 350;
const DEFAULT_AI_PROVIDER_TIMEOUT_MS = 15000;

export function parseBoundedPositiveInteger(name, rawValue, defaultValue, maximum, minimum = 1) {
  if (rawValue === undefined || rawValue === null || rawValue === '') return defaultValue;
  const normalized = String(rawValue).trim();
  if (!/^\d+$/.test(normalized)) throw new Error(`Invalid ${name} configuration.`);
  const value = Number(normalized);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`Invalid ${name} configuration.`);
  }
  return value;
}

export const config = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodb: {
    uri: process.env.MONGODB_URI,
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  },
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID,
    keySecret: process.env.RAZORPAY_KEY_SECRET,
  },
  groq: {
    apiKey: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    timeoutMs: parseBoundedPositiveInteger(
      'AI_PROVIDER_TIMEOUT_MS',
      process.env.AI_PROVIDER_TIMEOUT_MS,
      DEFAULT_AI_PROVIDER_TIMEOUT_MS,
      120000,
      1000
    ),
  },
  email: {
    provider: process.env.EMAIL_PROVIDER || 'smtp',
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT || '587'),
    secure: process.env.EMAIL_SECURE === 'true',
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
    from: process.env.EMAIL_FROM || 'Spicy Garden <spicygardenapp@gmail.com>',
    fromName: process.env.EMAIL_FROM_NAME || 'Spicy Garden',
  },
  restaurant: {
    name: process.env.RESTAURANT_NAME || 'Spicy Garden',
    taxPercentage: 5,
    kitchenQueueBuffer: 5,
    upiVpa: process.env.UPI_VPA || 'spicygarden@upi',
  },
  trackingTokenTtlHours: (() => {
    const raw = Number(process.env.TRACKING_TOKEN_TTL_HOURS);
    return Number.isFinite(raw) && raw > 0 ? raw : 720;
  })(),
  ai: {
    dailyTokenSoftLimit: parseInt(process.env.AI_DAILY_TOKEN_SOFT_LIMIT || '70000', 10),
    dailyTokenHardLimit: parseInt(process.env.AI_DAILY_TOKEN_HARD_LIMIT || '90000', 10),
    maxPromptTokens: parseInt(process.env.AI_MAX_PROMPT_TOKENS || '2500', 10),
    maxOutputTokens: parseBoundedPositiveInteger(
      'AI_MAX_OUTPUT_TOKENS',
      process.env.AI_MAX_OUTPUT_TOKENS,
      DEFAULT_AI_MAX_OUTPUT_TOKENS,
      8192
    ),
    maxHistoryMessages: parseInt(process.env.AI_MAX_HISTORY_MESSAGES || '6', 10),
    maxRetrievedItems: parseInt(process.env.AI_MAX_RETRIEVED_ITEMS || '5', 10),
    fallbackModel: process.env.GROQ_FALLBACK_MODEL || '',
    cacheTtlMinutes: parseInt(process.env.AI_CACHE_TTL_MINUTES || '10', 10),
  },
};

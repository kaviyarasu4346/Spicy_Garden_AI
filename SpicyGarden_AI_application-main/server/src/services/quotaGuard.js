import { config } from '../config/env.js';
import AiMetrics from '../models/AiMetrics.js';

function todayString() {
  return new Date().toISOString().split('T')[0];
}

export async function checkQuota() {
  try {
    const metrics = await AiMetrics.findOne({ date: todayString() }).lean();
    if (!metrics) return { allowed: true, softLimited: false };

    if (metrics.promptTokens + metrics.completionTokens >= config.ai.dailyTokenHardLimit) {
      return { allowed: false, softLimited: true };
    }

    if (metrics.promptTokens + metrics.completionTokens >= config.ai.dailyTokenSoftLimit) {
      return { allowed: true, softLimited: true };
    }

    return { allowed: true, softLimited: false };
  } catch {
    return { allowed: true, softLimited: false };
  }
}

export class QuotaAccountingError extends Error {
  constructor(message = 'Provider quota accounting is unavailable.') {
    super(message);
    this.name = 'QuotaAccountingError';
  }
}

async function ensureTodayMetrics() {
  await AiMetrics.findOneAndUpdate(
    { date: todayString() },
    { $setOnInsert: { date: todayString() } },
    { upsert: true }
  );
}

export async function reserveProviderQuota(estimatedPromptTokens, maxOutputTokens) {
  const promptReservation = Math.max(1, Math.ceil(Number(estimatedPromptTokens) || 0));
  const outputReservation = Math.max(1, Math.ceil(Number(maxOutputTokens) || 0));
  const reservedTokens = promptReservation + outputReservation;

  try {
    await ensureTodayMetrics();
    const metrics = await AiMetrics.findOneAndUpdate(
      {
        date: todayString(),
        $expr: {
          $lte: [
            {
              $add: [
                { $ifNull: ['$promptTokens', 0] },
                { $ifNull: ['$completionTokens', 0] },
                { $ifNull: ['$reservedTokens', 0] },
                reservedTokens,
              ],
            },
            config.ai.dailyTokenHardLimit,
          ],
        },
      },
      { $inc: { reservedTokens } },
      { new: true }
    );

    return metrics
      ? { allowed: true, reservedTokens }
      : { allowed: false, reservedTokens: 0 };
  } catch {
    throw new QuotaAccountingError();
  }
}

export async function settleProviderCall(
  reservation,
  usage,
  { failed = false, timedOut = false, rateLimited = false, latencyMs = 0 } = {}
) {
  const reservedTokens = Math.max(0, Number(reservation?.reservedTokens) || 0);
  const promptTokens = Math.max(0, Number(usage?.promptTokens) || 0);
  const completionTokens = Math.max(0, Number(usage?.completionTokens) || 0);
  const totalTokens = promptTokens + completionTokens;
  const increments = {
    reservedTokens: -reservedTokens,
    groqCalls: 1,
    promptTokens,
    completionTokens,
    providerTotalTokens: totalTokens,
  };
  if (usage?.estimated) increments.estimatedUsageCalls = 1;
  if (failed) increments.providerFailures = 1;
  if (timedOut) increments.providerTimeouts = 1;
  if (rateLimited) increments.groq429Errors = 1;
  if (latencyMs > 0) increments.avgLatencyMs = latencyMs;

  try {
    await AiMetrics.findOneAndUpdate(
      { date: todayString() },
      {
        $inc: increments,
        $setOnInsert: { date: todayString() },
      },
      { upsert: true }
    );
  } catch {
    console.error('PROVIDER_ACCOUNTING_FAILED', { category: 'metrics_persistence_failure' });
  }
}

export async function recordUsage(promptTokens = 0, completionTokens = 0) {
  try {
    await AiMetrics.findOneAndUpdate(
      { date: todayString() },
      {
        $inc: {
          promptTokens,
          completionTokens,
        },
        $setOnInsert: { date: todayString() },
      },
      { upsert: true }
    );
  } catch (err) {
    console.error('QUOTA_RECORD_FAILED', { message: err.message });
  }
}

export async function getTodayUsage() {
  try {
    const metrics = await AiMetrics.findOne({ date: todayString() }).lean();
    return metrics || {
      date: todayString(),
      totalRequests: 0, localResponses: 0, mongodbResponses: 0,
      cacheHits: 0, cacheMisses: 0, groqCalls: 0, groq429Errors: 0,
      promptTokens: 0, completionTokens: 0, tokensSaved: 0,
      injectionBlocks: 0, outOfScopeBlocks: 0, avgLatencyMs: 0,
    };
  } catch {
    return null;
  }
}

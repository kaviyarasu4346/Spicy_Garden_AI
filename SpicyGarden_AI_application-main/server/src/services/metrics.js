import AiMetrics from '../models/AiMetrics.js';

function todayString() {
  return new Date().toISOString().split('T')[0];
}

export async function trackEvent(eventName, data = {}) {
  try {
    const update = { $inc: {}, $setOnInsert: { date: todayString() } };

    const incrementFields = {
      totalRequests: 1,
      localResponses: 1,
      mongodbResponses: 1,
      cacheHits: 1,
      cacheMisses: 1,
      groq429Errors: 1,
      injectionBlocks: 1,
      outOfScopeBlocks: 1,
    };

    if (incrementFields[eventName] !== undefined) {
      update.$inc[eventName] = 1;
    }

    if (data.promptTokens) update.$inc.promptTokens = data.promptTokens;
    if (data.completionTokens) update.$inc.completionTokens = data.completionTokens;
    if (data.tokensSaved) update.$inc.tokensSaved = data.tokensSaved;

    if (data.latencyMs) {
      update.$inc.avgLatencyMs = data.latencyMs;
    }

    await AiMetrics.findOneAndUpdate(
      { date: todayString() },
      update,
      { upsert: true }
    );
  } catch (err) {
    console.error('METRICS_TRACK_FAILED', { event: eventName, message: err.message });
  }
}

export async function getMetrics() {
  try {
    const today = await AiMetrics.findOne({ date: todayString() }).lean();
    if (!today) {
      return {
        date: todayString(),
        totalRequests: 0, localResponses: 0, mongodbResponses: 0,
        cacheHits: 0, cacheMisses: 0, groqCalls: 0, groq429Errors: 0,
        promptTokens: 0, completionTokens: 0, tokensSaved: 0,
        injectionBlocks: 0, outOfScopeBlocks: 0, avgLatencyMs: 0,
        estimatedTokensSaved: 0,
      };
    }

    const avgTokensPerCall = today.groqCalls > 0
      ? Math.round((today.promptTokens + today.completionTokens) / today.groqCalls)
      : 0;
    const estimatedTokensSaved = today.tokensSaved || (today.localResponses + today.cacheHits) * avgTokensPerCall;

    return {
      ...today,
      estimatedTokensSaved,
    };
  } catch (err) {
    console.error('METRICS_GET_FAILED', { message: err.message });
    return null;
  }
}

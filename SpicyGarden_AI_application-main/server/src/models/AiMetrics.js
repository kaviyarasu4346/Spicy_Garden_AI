import mongoose from "mongoose";

const { Schema, model } = mongoose;

const AiMetricsSchema = new Schema(
  {
    date: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    totalRequests: { type: Number, default: 0 },
    localResponses: { type: Number, default: 0 },
    mongodbResponses: { type: Number, default: 0 },
    cacheHits: { type: Number, default: 0 },
    cacheMisses: { type: Number, default: 0 },
    groqCalls: { type: Number, default: 0 },
    groq429Errors: { type: Number, default: 0 },
    promptTokens: { type: Number, default: 0 },
    completionTokens: { type: Number, default: 0 },
    providerTotalTokens: { type: Number, default: 0, select: false },
    reservedTokens: { type: Number, default: 0, select: false },
    estimatedUsageCalls: { type: Number, default: 0, select: false },
    providerFailures: { type: Number, default: 0, select: false },
    providerTimeouts: { type: Number, default: 0, select: false },
    tokensSaved: { type: Number, default: 0 },
    injectionBlocks: { type: Number, default: 0 },
    outOfScopeBlocks: { type: Number, default: 0 },
    avgLatencyMs: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default model("AiMetrics", AiMetricsSchema);

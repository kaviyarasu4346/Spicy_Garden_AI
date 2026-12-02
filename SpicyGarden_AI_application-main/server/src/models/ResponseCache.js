import mongoose from "mongoose";

const { Schema, model } = mongoose;

const ResponseCacheSchema = new Schema(
  {
    cacheKey: {
      type: String,
      required: true,
      unique: true,
    },
    intent: {
      type: String,
      default: "",
    },
    response: {
      message: { type: String, default: "" },
      recommendationItemIds: { type: [String], default: [] },
    },
    menuVersion: {
      type: Number,
      default: 1,
    },
    hitCount: {
      type: Number,
      default: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
  },
  { timestamps: true }
);

export default model("ResponseCache", ResponseCacheSchema);

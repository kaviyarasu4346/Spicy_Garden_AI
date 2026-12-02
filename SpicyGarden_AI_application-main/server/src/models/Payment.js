import mongoose from "mongoose";

const { Schema, model } = mongoose;

const PaymentSchema = new Schema(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: [true, "Order reference is required"],
    },
    checkoutKey: {
      type: String,
      trim: true,
      select: false,
      default: null,
    },
    provider: {
      type: String,
      trim: true,
      default: "razorpay",
    },
    providerOrderId: {
      type: String,
      trim: true,
      default: null,
    },
    providerPaymentId: {
      type: String,
      trim: true,
      default: null,
    },
    signature: {
      type: String,
      trim: true,
      select: false,
      default: null,
    },
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: [0, "Amount cannot be negative"],
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: "INR",
    },
    status: {
      type: String,
      enum: {
        values: ["created", "captured", "failed"],
        message: "Status must be created, captured, or failed",
      },
      default: "created",
    },
    failureReason: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

PaymentSchema.index({ orderId: 1 });
PaymentSchema.index(
  { checkoutKey: 1 },
  {
    unique: true,
    partialFilterExpression: { checkoutKey: { $type: "string" } },
  }
);
PaymentSchema.index({ providerOrderId: 1 });
PaymentSchema.index({ providerPaymentId: 1 });
PaymentSchema.index({ status: 1 });

export default model("Payment", PaymentSchema);

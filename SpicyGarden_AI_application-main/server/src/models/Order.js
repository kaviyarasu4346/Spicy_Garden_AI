import mongoose from "mongoose";

const { Schema, model } = mongoose;

const OrderItemSchema = new Schema(
  {
    itemId: {
      type: Schema.Types.ObjectId,
      ref: "MenuItem",
      required: [true, "Menu item reference is required"],
    },
    name: {
      type: String,
      required: [true, "Item name is required"],
      trim: true,
    },
    price: {
      type: Number,
      required: [true, "Item price is required"],
      min: [0, "Price cannot be negative"],
    },
    quantity: {
      type: Number,
      required: [true, "Quantity is required"],
      min: [1, "Quantity must be at least 1"],
    },
    customisations: {
      type: [String],
      default: [],
    },
    specialInstructions: {
      type: String,
      trim: true,
      maxlength: [300, "Special instructions cannot exceed 300 characters"],
      default: "",
    },
    image: {
      type: String,
      default: null,
    },
  },
  { _id: false }
);

const StatusHistorySchema = new Schema(
  {
    status: {
      type: String,
      required: [true, "Status is required"],
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    updatedBy: {
      type: String,
      trim: true,
      default: "system",
    },
  },
  { _id: false }
);

const OrderSchema = new Schema(
  {
    orderNumber: {
      type: String,
      required: [true, "Order number is required"],
      unique: true,
    },
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: "KioskSession",
      default: null,
    },
    checkoutKey: {
      type: String,
      trim: true,
      select: false,
      default: null,
    },
    mobileNumber: {
      type: String,
      trim: true,
      default: null,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },
    orderType: {
      type: String,
      enum: {
        values: ["dine_in", "takeaway"],
        message: "Order type must be dine_in or takeaway",
      },
      required: [true, "Order type is required"],
    },
    tableNumber: {
      type: String,
      trim: true,
      default: null,
    },
    items: {
      type: [OrderItemSchema],
      required: [true, "Order must contain at least one item"],
      validate: {
        validator: (v) => v.length > 0,
        message: "Order must contain at least one item",
      },
    },
    subtotal: {
      type: Number,
      required: [true, "Subtotal is required"],
      min: [0, "Subtotal cannot be negative"],
    },
    tax: {
      type: Number,
      required: [true, "Tax is required"],
      min: [0, "Tax cannot be negative"],
      default: 0,
    },
    discount: {
      type: Number,
      min: [0, "Discount cannot be negative"],
      default: 0,
    },
    discountCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },
    grandTotal: {
      type: Number,
      required: [true, "Grand total is required"],
      min: [0, "Grand total cannot be negative"],
    },
    paymentStatus: {
      type: String,
      enum: {
        values: ["PAYMENT_PENDING", "PAYMENT_SUCCESS", "PAYMENT_FAILED"],
        message: "Payment status must be PAYMENT_PENDING, PAYMENT_SUCCESS, or PAYMENT_FAILED",
      },
      default: "PAYMENT_PENDING",
    },
    orderStatus: {
      type: String,
      enum: {
        values: [
          "PAYMENT_PENDING",
          "CONFIRMED",
          "ACCEPTED",
          "PREPARING",
          "READY",
          "SERVED",
          "COMPLETED",
          "CANCELLED",
        ],
        message: "Invalid order status",
      },
      default: "PAYMENT_PENDING",
    },
    estimatedReadyAt: {
      type: Date,
      default: null,
    },
    actualReadyAt: {
      type: Date,
      default: null,
    },
    estimatedMinutes: {
      type: Number,
      min: [0, "Estimated minutes cannot be negative"],
      default: null,
    },
    specialInstructions: {
      type: String,
      trim: true,
      maxlength: [500, "Special instructions cannot exceed 500 characters"],
      default: "",
    },
    statusHistory: {
      type: [StatusHistorySchema],
      default: [],
    },
    customerName: {
      type: String,
      trim: true,
      default: null,
    },
    paymentMethod: {
      type: String,
      enum: ["ONLINE", "PAY_AT_COUNTER"],
      default: "ONLINE",
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    emailStatus: {
      type: String,
      enum: ["PENDING", "SENT", "FAILED"],
      default: "PENDING",
    },
    receiptEmailProviderId: {
      type: String,
      default: null,
    },
    receiptEmailSentAt: {
      type: Date,
      default: null,
    },
    receiptEmailLastError: {
      type: String,
      default: null,
    },
    receiptEmailClaimId: {
      type: String,
      default: null,
      select: false,
    },
    receiptEmailClaimedAt: {
      type: Date,
      default: null,
      select: false,
    },
    businessDate: {
      type: String,
      default: null,
    },
    dailySequence: {
      type: Number,
      default: null,
    },
    billNumber: {
      type: String,
      default: null,
    },
    trackingTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    trackingTokenExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

OrderSchema.index({ sessionId: 1 });
OrderSchema.index(
  { checkoutKey: 1 },
  {
    unique: true,
    partialFilterExpression: { checkoutKey: { $type: "string" } },
  }
);
OrderSchema.index({ orderStatus: 1 });
OrderSchema.index({ paymentStatus: 1 });
OrderSchema.index({ createdAt: -1 });
OrderSchema.index({ mobileNumber: 1 });
OrderSchema.index(
  { businessDate: 1, dailySequence: 1 },
  {
    unique: true,
    partialFilterExpression: {
      businessDate: { $type: "string" },
      dailySequence: { $type: "number" },
    },
  }
);
OrderSchema.index(
  { businessDate: 1, billNumber: 1 },
  {
    unique: true,
    partialFilterExpression: {
      businessDate: { $type: "string" },
      billNumber: { $type: "string" },
    },
  }
);
OrderSchema.index({ paidAt: 1 });
OrderSchema.index({ trackingTokenHash: 1 }, { sparse: true });

export default model("Order", OrderSchema);

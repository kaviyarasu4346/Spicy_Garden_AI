import mongoose from "mongoose";

const { Schema, model } = mongoose;

const CartItemSchema = new Schema(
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
      default: 1,
    },
    customisations: {
      type: [String],
      default: [],
    },
    spiceLevel: {
      type: Number,
      min: [0, "Spice level cannot be below 0"],
      max: [5, "Spice level cannot exceed 5"],
      default: 0,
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
  { _id: true }
);

const KioskSessionSchema = new Schema(
  {
    sessionId: {
      type: String,
      required: [true, "Session ID is required"],
      unique: true,
    },
    kioskId: {
      type: String,
      trim: true,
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
    chatOwnershipCapabilityHash: {
      type: String,
      default: null,
    },
    chatOwnershipExpiresAt: {
      type: Date,
      default: null,
    },
    cart: {
      type: [CartItemSchema],
      default: [],
    },
    status: {
      type: String,
      enum: {
        values: ["active", "completed", "expired"],
        message: "Status must be active, completed, or expired",
      },
      default: "active",
    },
    expiresAt: {
      type: Date,
      required: [true, "Expiry time is required"],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

KioskSessionSchema.index({ status: 1 });
KioskSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default model("KioskSession", KioskSessionSchema);

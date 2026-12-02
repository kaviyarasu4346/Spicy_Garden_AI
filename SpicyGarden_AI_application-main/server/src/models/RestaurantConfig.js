import mongoose from "mongoose";

const { Schema, model } = mongoose;

const ReceiptSettingsSchema = new Schema(
  {
    print: {
      type: Boolean,
      default: true,
    },
    email: {
      type: Boolean,
      default: false,
    },
    qr: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const PaymentSettingsSchema = new Schema(
  {
    cashAtCounter: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const RestaurantConfigSchema = new Schema(
  {
    restaurantName: {
      type: String,
      trim: true,
      maxlength: [200, "Restaurant name cannot exceed 200 characters"],
      default: "Spicy Garden",
    },
    logo: {
      type: String,
      default: null,
    },
    address: {
      type: String,
      trim: true,
      maxlength: [500, "Address cannot exceed 500 characters"],
      default: "",
    },
    phone: {
      type: String,
      trim: true,
      default: "",
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    taxPercentage: {
      type: Number,
      min: [0, "Tax percentage cannot be negative"],
      max: [100, "Tax percentage cannot exceed 100"],
      default: 5,
    },
    defaultPreparationTime: {
      type: Number,
      min: [1, "Preparation time must be at least 1 minute"],
      default: 15,
    },
    kitchenQueueBuffer: {
      type: Number,
      min: [0, "Kitchen queue buffer cannot be negative"],
      default: 5,
    },
    openingHours: {
      type: Schema.Types.Mixed,
      default: {},
    },
    receiptSettings: {
      type: ReceiptSettingsSchema,
      default: () => ({}),
    },
    paymentSettings: {
      type: PaymentSettingsSchema,
      default: () => ({ cashAtCounter: false }),
    },
    menuVersion: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
  }
);

RestaurantConfigSchema.index({ restaurantName: 1 });

export default model("RestaurantConfig", RestaurantConfigSchema);

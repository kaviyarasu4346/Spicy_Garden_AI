import mongoose from "mongoose";

const { Schema, model } = mongoose;

const MessageSchema = new Schema(
  {
    role: {
      type: String,
      enum: {
        values: ["user", "assistant", "system"],
        message: "Role must be user, assistant, or system",
      },
      required: [true, "Message role is required"],
    },
    content: {
      type: String,
      required: [true, "Message content is required"],
      trim: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const CustomerPreferencesSchema = new Schema(
  {
    foodType: {
      type: String,
      enum: {
        values: ["veg", "non-veg", "vegan", null],
        message: "Food type must be veg, non-veg, or vegan",
      },
      default: null,
    },
    spiceLevel: {
      type: Number,
      min: [0, "Spice level cannot be below 0"],
      max: [5, "Spice level cannot exceed 5"],
      default: null,
    },
    budget: {
      type: Number,
      min: [0, "Budget cannot be negative"],
      default: null,
    },
    allergies: {
      type: [String],
      default: [],
    },
    numberOfPeople: {
      type: Number,
      min: [1, "Number of people must be at least 1"],
      default: null,
    },
    diabetes: {
      type: Boolean,
      default: false,
    },
    mealType: {
      type: String,
      default: null,
    },
  },
  { _id: false }
);

const ChatSessionSchema = new Schema(
  {
    sessionId: {
      type: String,
      required: [true, "Session ID is required"],
      unique: true,
    },
    messages: {
      type: [MessageSchema],
      default: [],
    },
    customerPreferences: {
      type: CustomerPreferencesSchema,
      default: () => ({}),
    },
    cartId: {
      type: Schema.Types.ObjectId,
      ref: "KioskSession",
      default: null,
    },
    ownerKioskSessionId: {
      type: Schema.Types.ObjectId,
      ref: "KioskSession",
      default: null,
    },
    ownerKioskPublicId: {
      type: String,
      default: null,
    },
    ownershipCapabilityHash: {
      type: String,
      default: null,
    },
    ownershipExpiresAt: {
      type: Date,
      default: null,
    },
    ownershipRevokedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: {
        values: ["active", "completed", "abandoned"],
        message: "Status must be active, completed, or abandoned",
      },
      default: "active",
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: [true, "Expiry time is required"],
    },
    conversationSummary: {
      type: String,
      default: "",
    },
    conversationState: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

ChatSessionSchema.index({ lastActivityAt: 1 });
ChatSessionSchema.index({ status: 1 });
ChatSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default model("ChatSession", ChatSessionSchema);

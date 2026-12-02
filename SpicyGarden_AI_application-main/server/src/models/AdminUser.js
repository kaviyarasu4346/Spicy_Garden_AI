import mongoose from "mongoose";

const { Schema, model } = mongoose;

const AdminUserSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [100, "Name cannot exceed 100 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, "Please provide a valid email address"],
    },
    passwordHash: {
      type: String,
      required: [true, "Password hash is required"],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ["SUPER_ADMIN", "RESTAURANT_ADMIN", "KITCHEN_STAFF", "CASHIER"],
        message: "Role must be SUPER_ADMIN, RESTAURANT_ADMIN, KITCHEN_STAFF, or CASHIER",
      },
      required: [true, "Role is required"],
      default: "KITCHEN_STAFF",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLogin: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

AdminUserSchema.index({ role: 1 });
AdminUserSchema.index({ isActive: 1 });

export default model("AdminUser", AdminUserSchema);

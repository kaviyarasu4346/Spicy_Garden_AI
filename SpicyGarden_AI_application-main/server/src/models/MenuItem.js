import mongoose from "mongoose";

const { Schema, model } = mongoose;

const CustomisationOptionSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Customisation name is required"],
      trim: true,
    },
    options: {
      type: [String],
      required: [true, "At least one option is required"],
      validate: {
        validator: (v) => v.length > 0,
        message: "Customisation must have at least one option",
      },
    },
    price: {
      type: Number,
      default: 0,
      min: [0, "Price cannot be negative"],
    },
  },
  { _id: false }
);

const MenuItemSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Item name is required"],
      trim: true,
      maxlength: [200, "Name cannot exceed 200 characters"],
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: [true, "Category is required"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, "Description cannot exceed 1000 characters"],
      default: "",
    },
    price: {
      type: Number,
      required: [true, "Price is required"],
      min: [0, "Price cannot be negative"],
    },
    discountPrice: {
      type: Number,
      min: [0, "Discount price cannot be negative"],
      default: null,
      validate: {
        validator: function (val) {
          return val === null || val < this.price;
        },
        message: "Discount price must be less than the original price",
      },
    },
    image: {
      type: String,
      default: null,
    },
    foodType: {
      type: String,
      enum: {
        values: ["veg", "non-veg", "vegan"],
        message: "Food type must be veg, non-veg, or vegan",
      },
      required: [true, "Food type is required"],
    },
    spiceLevel: {
      type: Number,
      min: [0, "Spice level cannot be below 0"],
      max: [5, "Spice level cannot exceed 5"],
      default: 0,
    },
    ingredients: {
      type: [String],
      default: [],
    },
    allergens: {
      type: [String],
      default: [],
    },
    preparationTime: {
      type: Number,
      default: 15,
      min: [1, "Preparation time must be at least 1 minute"],
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    stockStatus: {
      type: String,
      enum: {
        values: ["in_stock", "low_stock", "out_of_stock"],
        message: "Stock status must be in_stock, low_stock, or out_of_stock",
      },
      default: "in_stock",
    },
    tags: {
      type: [String],
      default: [],
    },
    customisationOptions: {
      type: [CustomisationOptionSchema],
      default: [],
    },
    recommendedItemIds: {
      type: [Schema.Types.ObjectId],
      ref: "MenuItem",
      default: [],
    },
    calories: {
      type: Number,
      min: [0, "Calories cannot be negative"],
      default: null,
    },
    healthClassification: {
      type: String,
      enum: {
        values: ["healthy", "moderate", "not_healthy", "not_reviewed"],
        message: "Invalid health classification",
      },
      default: "not_reviewed",
    },
    diabetesSuitability: {
      type: String,
      enum: {
        values: ["yes", "no", "not_reviewed"],
        message: "Diabetes suitability must be yes, no, or not_reviewed",
      },
      default: "not_reviewed",
    },
    diabetesNote: {
      type: String,
      trim: true,
      maxlength: [500, "Diabetes note cannot exceed 500 characters"],
      default: "",
    },
    mealTypes: {
      type: [String],
      enum: {
        values: ["breakfast", "lunch", "dinner", "snack", "dessert", "starter", "drink"],
        message: "Invalid meal type",
      },
      default: [],
    },
    nutritionVerified: {
      type: Boolean,
      default: false,
    },
    calorieType: {
      type: String,
      enum: {
        values: ["low", "moderate", "high", "not_reviewed"],
        message: "Invalid calorie type",
      },
      default: "not_reviewed",
    },
    nutritionSource: {
      type: String,
      trim: true,
      maxlength: [200, "Nutrition source cannot exceed 200 characters"],
      default: "",
    },
    averageRating: {
      type: Number,
      min: [0, "Rating cannot be negative"],
      max: [5, "Rating cannot exceed 5"],
      default: 0,
    },
    reviewCount: {
      type: Number,
      min: [0, "Review count cannot be negative"],
      default: 0,
    },
    orderCount: {
      type: Number,
      min: [0, "Order count cannot be negative"],
      default: 0,
    },
    isBestSeller: {
      type: Boolean,
      default: false,
    },
    comboItems: [
      {
        itemId: {
          type: Schema.Types.ObjectId,
          ref: "MenuItem",
        },
        name: {
          type: String,
          trim: true,
        },
        quantity: {
          type: Number,
          default: 1,
          min: [1, "Quantity must be at least 1"],
        },
      },
    ],
    ragText: {
      type: String,
      default: "",
    },
    embedding: {
      type: [Number],
      default: [],
    },
    embeddingModel: {
      type: String,
      default: "",
    },
    embeddingUpdatedAt: {
      type: Date,
      default: null,
    },
    embeddingStatus: {
      type: String,
      enum: {
        values: ["pending", "processing", "completed", "failed"],
        message: "Invalid embedding status",
      },
      default: "pending",
    },
    embeddingError: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

MenuItemSchema.index({ categoryId: 1 });
MenuItemSchema.index({ foodType: 1 });
MenuItemSchema.index({ isAvailable: 1 });
MenuItemSchema.index({ isActive: 1 });
MenuItemSchema.index({ stockStatus: 1 });
MenuItemSchema.index({ price: 1 });
MenuItemSchema.index({ name: "text", tags: "text" });

export default model("MenuItem", MenuItemSchema);

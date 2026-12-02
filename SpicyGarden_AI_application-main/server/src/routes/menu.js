import { Router } from "express";
import MenuItem from "../models/MenuItem.js";
import Category from "../models/Category.js";

const router = Router();

router.get("/search", async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ error: "Search query 'q' is required" });
    }

    const items = await MenuItem.find({
      $text: { $search: q },
      isActive: true,
      isAvailable: true,
    }).populate("categoryId", "name");

    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/categories", async (_req, res) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({
      displayOrder: 1,
    });
    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/", async (req, res) => {
  try {
    const { category, foodType, spiceLevel, search, minPrice, maxPrice } = req.query;

    const filter = { isActive: true };

    if (category) {
      filter.categoryId = category;
    }
    if (foodType) {
      filter.foodType = foodType;
    }
    if (spiceLevel !== undefined) {
      filter.spiceLevel = parseInt(spiceLevel, 10);
    }
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = parseFloat(minPrice);
      if (maxPrice) filter.price.$lte = parseFloat(maxPrice);
    }
    if (search) {
      filter.$text = { $search: search };
    }

    const items = await MenuItem.find(filter).populate("categoryId", "name");

    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:itemId", async (req, res) => {
  try {
    const item = await MenuItem.findById(req.params.itemId)
      .populate("categoryId", "name description")
      .populate("recommendedItemIds", "name price image discountPrice foodType spiceLevel");

    if (!item) {
      return res.status(404).json({ error: "Menu item not found" });
    }

    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

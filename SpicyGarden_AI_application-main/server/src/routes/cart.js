import { Router } from "express";
import MenuItem from "../models/MenuItem.js";
import { loadOwnedActiveKioskSession } from "../services/chatOwnership.js";
import { applyPrivateNoStore } from "../utils/cacheControl.js";

const router = Router();
router.use(applyPrivateNoStore);

const UNIVERSAL_ADDONS = {
  'Extra Cheese': 30,
  'Extra Gravy': 20,
  'No Onion': 0,
  'No Garlic': 0,
};

function resolveAddonPrice(label, menuItem) {
  const match = menuItem?.customisationOptions?.find(o => o.name === label);
  if (match) return match.price || 0;
  if (label in UNIVERSAL_ADDONS) return UNIVERSAL_ADDONS[label];
  return 0;
}

async function findOwnedActiveSession(req, res, sessionId) {
  const session = await loadOwnedActiveKioskSession(req, res, sessionId);
  if (!session) return null;
  if (new Date() > session.expiresAt) {
    session.status = "expired";
    await session.save();
    return null;
  }
  return session;
}

router.get("/:sessionId", async (req, res) => {
  try {
    const session = await findOwnedActiveSession(req, res, req.params.sessionId);

    if (!session) {
      return res.status(404).json({ error: "Active session not found" });
    }

    res.json({ sessionId: session.sessionId, cart: session.cart });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:sessionId/items", async (req, res) => {
  try {
    const session = await findOwnedActiveSession(req, res, req.params.sessionId);

    if (!session) {
      return res.status(404).json({ error: "Active session not found" });
    }

    const { itemId, quantity = 1, customisations = [], spiceLevel = 0, specialInstructions = "" } = req.body;

    if (!itemId) {
      return res.status(400).json({ error: "itemId is required" });
    }

    if (quantity < 1) {
      return res.status(400).json({ error: "quantity must be at least 1" });
    }

    if (spiceLevel < 0 || spiceLevel > 5) {
      return res.status(400).json({ error: "spiceLevel must be between 0 and 5" });
    }

    const menuItem = await MenuItem.findOne({
      _id: itemId,
      isActive: true,
      isAvailable: true,
      stockStatus: { $ne: "out_of_stock" },
    });

    if (!menuItem) {
      return res.status(400).json({ error: "Menu item not found, inactive, or unavailable" });
    }

    const basePrice = menuItem.discountPrice ?? menuItem.price;
    let addonTotal = 0;
    for (const label of customisations) {
      addonTotal += resolveAddonPrice(label, menuItem);
    }

    const cartItem = {
      itemId: menuItem._id,
      name: menuItem.name,
      price: basePrice + addonTotal,
      quantity,
      customisations,
      spiceLevel,
      specialInstructions,
      image: menuItem.image || null,
    };

    session.cart.push(cartItem);
    await session.save();

    res.status(201).json({ sessionId: session.sessionId, cart: session.cart });
  } catch (err) {
    if (err.kind === "ObjectId") {
      return res.status(400).json({ error: "Invalid itemId format" });
    }
    res.status(500).json({ error: err.message });
  }
});

router.patch("/:sessionId/items/:cartItemId", async (req, res) => {
  try {
    const session = await findOwnedActiveSession(req, res, req.params.sessionId);

    if (!session) {
      return res.status(404).json({ error: "Active session not found" });
    }

    const cartItem = session.cart.id(req.params.cartItemId);

    if (!cartItem) {
      return res.status(404).json({ error: "Cart item not found" });
    }

    const { quantity, customisations, spiceLevel, specialInstructions } = req.body;

    if (quantity !== undefined) {
      if (quantity < 1) {
        return res.status(400).json({ error: "quantity must be at least 1" });
      }
      cartItem.quantity = quantity;
    }

    if (customisations !== undefined) {
      cartItem.customisations = customisations;
      const menuItem = await MenuItem.findById(cartItem.itemId);
      if (menuItem) {
        const basePrice = menuItem.discountPrice ?? menuItem.price;
        let addonTotal = 0;
        for (const label of customisations) {
          addonTotal += resolveAddonPrice(label, menuItem);
        }
        cartItem.price = basePrice + addonTotal;
      }
    }

    if (spiceLevel !== undefined) {
      if (spiceLevel < 0 || spiceLevel > 5) {
        return res.status(400).json({ error: "spiceLevel must be between 0 and 5" });
      }
      cartItem.spiceLevel = spiceLevel;
    }

    if (specialInstructions !== undefined) {
      cartItem.specialInstructions = specialInstructions;
    }

    await session.save();

    res.json({ sessionId: session.sessionId, cart: session.cart });
  } catch (err) {
    if (err.kind === "ObjectId") {
      return res.status(400).json({ error: "Invalid ID format" });
    }
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:sessionId/items/:cartItemId", async (req, res) => {
  try {
    const session = await findOwnedActiveSession(req, res, req.params.sessionId);

    if (!session) {
      return res.status(404).json({ error: "Active session not found" });
    }

    const cartItem = session.cart.id(req.params.cartItemId);

    if (!cartItem) {
      return res.status(404).json({ error: "Cart item not found" });
    }

    session.cart.pull(req.params.cartItemId);
    await session.save();

    res.json({ sessionId: session.sessionId, cart: session.cart });
  } catch (err) {
    if (err.kind === "ObjectId") {
      return res.status(400).json({ error: "Invalid ID format" });
    }
    res.status(500).json({ error: err.message });
  }
});

export default router;

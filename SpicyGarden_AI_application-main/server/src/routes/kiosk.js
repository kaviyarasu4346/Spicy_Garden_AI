import { Router } from "express";
import crypto from "crypto";
import KioskSession from "../models/KioskSession.js";
import { bindKioskChatOwnership, loadOwnedActiveKioskSession } from "../services/chatOwnership.js";
import { applyPrivateNoStore } from "../utils/cacheControl.js";
import { redactSensitive } from "../utils/privacy.js";

const router = Router();
router.use(applyPrivateNoStore);

function generateSessionId() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `KS-${date}-${rand}`;
}

function serializeKioskSession(session) {
  const plain = typeof session?.toObject === "function" ? session.toObject() : { ...session };
  delete plain.chatOwnershipCapabilityHash;
  delete plain.chatOwnershipExpiresAt;
  return plain;
}

router.post("/", async (req, res) => {
  try {
    const { orderType = "dine_in", kioskId, tableNumber } = req.body;
    console.log("[POST /kiosk] body:", JSON.stringify(redactSensitive(req.body)), "parsed orderType:", orderType);

    if (!["dine_in", "takeaway"].includes(orderType)) {
      return res.status(400).json({ error: "orderType must be dine_in or takeaway" });
    }

    const sessionId = generateSessionId();
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

    const session = await KioskSession.create({
      sessionId,
      kioskId,
      orderType,
      tableNumber,
      expiresAt,
    });

    await bindKioskChatOwnership(session, res);

    res.status(201).json(serializeKioskSession(session));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:sessionId", async (req, res) => {
  try {
    const session = await loadOwnedActiveKioskSession(req, res, req.params.sessionId);

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    if (session.status === "expired") {
      return res.status(400).json({ error: "Session has expired" });
    }

    if (new Date() > session.expiresAt) {
      session.status = "expired";
      await session.save();
      return res.status(400).json({ error: "Session has expired" });
    }

    res.json(serializeKioskSession(session));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:sessionId", async (req, res) => {
  try {
    const session = await loadOwnedActiveKioskSession(req, res, req.params.sessionId);

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    session.status = "expired";
    await session.save();

    res.json({ message: "Session cleared successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

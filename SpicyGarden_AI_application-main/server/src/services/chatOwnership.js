import crypto from 'crypto';
import KioskSession from '../models/KioskSession.js';

export const CHAT_OWNERSHIP_COOKIE = 'spicy_garden_chat_ownership';
const COOKIE_PATH = '/api';

export function hashChatCapability(capability) {
  return crypto.createHash('sha256').update(capability).digest('hex');
}

function hashesMatch(expectedHash, capability) {
  if (!expectedHash || !capability) return false;
  const actual = Buffer.from(hashChatCapability(capability), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function cookieOptions(expiresAt) {
  const maxAge = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: COOKIE_PATH,
    maxAge,
  };
}

export function setChatOwnershipCookie(res, capability, expiresAt) {
  res.cookie(CHAT_OWNERSHIP_COOKIE, capability, cookieOptions(expiresAt));
}

export function clearChatOwnershipCookie(res) {
  const isProduction = process.env.NODE_ENV === 'production';
  res.clearCookie(CHAT_OWNERSHIP_COOKIE, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: COOKIE_PATH,
  });
}

export function getChatCapability(req) {
  return req.cookies?.[CHAT_OWNERSHIP_COOKIE] || null;
}

function createChatCapability() {
  return crypto.randomBytes(32).toString('base64url');
}

function kioskIsUsable(kiosk, now = new Date()) {
  return Boolean(
    kiosk &&
    kiosk.status === 'active' &&
    kiosk.expiresAt &&
    new Date(kiosk.expiresAt) > now
  );
}

export async function claimKioskChatOwnership(req, res, kioskPublicId) {
  if (!kioskPublicId || typeof kioskPublicId !== 'string') return null;

  const now = new Date();
  const kiosk = await KioskSession.findOne({ sessionId: kioskPublicId, status: 'active' });
  if (!kioskIsUsable(kiosk, now)) return null;

  const suppliedCapability = getChatCapability(req);
  if (kiosk.chatOwnershipCapabilityHash) {
    if (
      !kiosk.chatOwnershipExpiresAt ||
      new Date(kiosk.chatOwnershipExpiresAt) <= now ||
      !hashesMatch(kiosk.chatOwnershipCapabilityHash, suppliedCapability)
    ) return null;

    setChatOwnershipCookie(res, suppliedCapability, kiosk.chatOwnershipExpiresAt);
    return { kiosk, capability: suppliedCapability, capabilityHash: kiosk.chatOwnershipCapabilityHash };
  }

  return null;
}

export async function bindKioskChatOwnership(kioskSession, res) {
  if (!kioskSession || !kioskIsUsable(kioskSession)) return null;

  const capability = createChatCapability();
  const capabilityHash = hashChatCapability(capability);

  kioskSession.chatOwnershipCapabilityHash = capabilityHash;
  kioskSession.chatOwnershipExpiresAt = kioskSession.expiresAt;
  await kioskSession.save();

  setChatOwnershipCookie(res, capability, kioskSession.chatOwnershipExpiresAt);
  return { kiosk: kioskSession, capability, capabilityHash };
}

export async function loadOwnedActiveKioskSession(req, res, kioskPublicId) {
  const ownership = await claimKioskChatOwnership(req, res, kioskPublicId);
  return ownership?.kiosk || null;
}

export function chatOwnershipIsValid(chatSession, req, kioskPublicId = null, now = new Date()) {
  if (!chatSession || !chatSession.ownershipCapabilityHash) return false;
  if (chatSession.ownershipRevokedAt) return false;
  if (!chatSession.ownershipExpiresAt || new Date(chatSession.ownershipExpiresAt) <= now) return false;
  if (chatSession.expiresAt && new Date(chatSession.expiresAt) <= now) return false;
  if (kioskPublicId && chatSession.ownerKioskPublicId !== kioskPublicId) return false;
  return hashesMatch(chatSession.ownershipCapabilityHash, getChatCapability(req));
}

export const GENERIC_CHAT_ACCESS_ERROR = Object.freeze({ error: 'Chat session unavailable.' });

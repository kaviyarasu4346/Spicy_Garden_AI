import { z } from 'zod';
import ChatSession from '../models/ChatSession.js';
import KioskSession from '../models/KioskSession.js';
import MenuItem from '../models/MenuItem.js';
import PendingChatAction from '../models/PendingChatAction.js';
import { getEffectivePrice } from './retrievalFilters.js';

const MAX_QUANTITY = 20;
const ACTION_TTL_MS = 5 * 60 * 1000;
const UNIVERSAL_ADDONS = new Map([
  ['Extra Cheese', 30],
  ['Extra Gravy', 20],
  ['No Onion', 0],
  ['No Garlic', 0],
]);

const itemReference = {
  itemId: z.string().trim().min(1).optional(),
  itemName: z.string().trim().min(1).max(200).optional(),
};

const addSchema = z.object({
  ...itemReference,
  quantity: z.number().int().min(1).max(MAX_QUANTITY).default(1),
  spiceLevel: z.number().int().min(0).max(5).default(0),
  customisations: z.array(z.string().trim().min(1).max(100)).max(10).default([]),
  specialInstructions: z.string().trim().max(300).default(''),
}).strict().refine((value) => Boolean(value.itemId || value.itemName), {
  message: 'An item identifier or exact item name is required.',
});

const removeSchema = z.object(itemReference).strict().refine(
  (value) => Boolean(value.itemId || value.itemName),
  { message: 'An item identifier or exact item name is required.' }
);

const updateSchema = z.object({
  ...itemReference,
  quantity: z.number().int().min(1).max(MAX_QUANTITY),
}).strict().refine((value) => Boolean(value.itemId || value.itemName), {
  message: 'An item identifier or exact item name is required.',
});

const checkoutSchema = z.object({
  orderType: z.enum(['dine_in', 'takeaway']),
  tableNumber: z.string().trim().min(1).max(50).optional(),
}).strict();

const TOOL_CLASSIFICATION = Object.freeze({
  searchMenu: 'read-only',
  getMenuItem: 'read-only',
  viewCart: 'read-only',
  addToCart: 'write-capable',
  removeFromCart: 'write-capable',
  updateCartQuantity: 'write-capable',
  startCheckout: 'write-capable',
});

const WRITE_SCHEMAS = Object.freeze({
  addToCart: addSchema,
  removeFromCart: removeSchema,
  updateCartQuantity: updateSchema,
  startCheckout: checkoutSchema,
});

export function classifyChatTool(toolName) {
  return TOOL_CLASSIFICATION[toolName] || 'unknown';
}

export function parsePendingResponse(message) {
  const normalized = String(message || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (/^(yes|yes add it|add it|confirm|confirm it|ok|okay)$/.test(normalized)) return 'confirm';
  if (/^(no|cancel|cancel it|do not|don't|never mind|nevermind)$/.test(normalized)) return 'cancel';
  return null;
}

export function normalizeItemName(value) {
  return String(value || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function failure(message) {
  return { success: false, message };
}

function cartItemId(item) {
  return String(item?._id || item?.itemId || '');
}

function exactCandidate(args, candidates) {
  const eligible = (candidates || []).filter((candidate) => candidate?._id);
  if (args.itemId) {
    const matches = eligible.filter((candidate) => String(candidate._id) === String(args.itemId));
    if (matches.length !== 1) return { error: 'That item is not in the validated recommendations.' };
    return { item: matches[0] };
  }

  const wanted = normalizeItemName(args.itemName);
  const matches = eligible.filter((candidate) => normalizeItemName(candidate.name) === wanted);
  if (matches.length > 1) return { error: 'That item name is ambiguous. Please select the exact item.' };
  if (matches.length === 0) return { error: 'That item is not in the validated recommendations.' };
  return { item: matches[0] };
}

function exactCartItem(args, cart) {
  if (args.itemId) {
    const matches = (cart || []).filter((item) => cartItemId(item) === String(args.itemId));
    if (matches.length !== 1) return { error: 'That exact cart item was not found.' };
    return { item: matches[0] };
  }

  const wanted = normalizeItemName(args.itemName);
  const matches = (cart || []).filter((item) => normalizeItemName(item.name) === wanted);
  if (matches.length > 1) return { error: 'That cart item name is ambiguous. Please select the exact item.' };
  if (matches.length === 0) return { error: 'That exact cart item was not found.' };
  return { item: matches[0] };
}

function allowedCustomisations(menuItem) {
  const allowed = new Map(UNIVERSAL_ADDONS);
  for (const option of menuItem.customisationOptions || []) {
    allowed.set(option.name, option.price || 0);
    for (const value of option.options || []) allowed.set(value, option.price || 0);
  }
  return allowed;
}

function validateCustomisations(labels, menuItem) {
  const allowed = allowedCustomisations(menuItem);
  let addonTotal = 0;
  for (const label of labels) {
    if (!allowed.has(label)) return { error: `Invalid customization: ${label}` };
    addonTotal += allowed.get(label);
  }
  return { addonTotal };
}

async function loadBoundSessions(chatSessionId) {
  const chatSession = await ChatSession.findOne({ sessionId: chatSessionId });
  if (!chatSession || !chatSession.ownerKioskSessionId || !chatSession.cartId) return null;
  if (String(chatSession.ownerKioskSessionId) !== String(chatSession.cartId)) return null;
  const kioskSession = await KioskSession.findById(chatSession.ownerKioskSessionId);
  if (
    !kioskSession ||
    kioskSession.status !== 'active' ||
    !kioskSession.expiresAt ||
    new Date(kioskSession.expiresAt) <= new Date()
  ) return null;
  return { chatSession, kioskSession };
}

async function canonicalizeWrite(toolName, parsed, sessions, candidates) {
  const { kioskSession } = sessions;
  if (toolName === 'addToCart') {
    const resolved = exactCandidate(parsed, candidates);
    if (resolved.error) return resolved;
    const item = await MenuItem.findById(resolved.item._id);
    if (!item || item.isActive !== true || item.isAvailable !== true || item.stockStatus === 'out_of_stock') {
      return { error: 'That item is not currently available.' };
    }
    const customization = validateCustomisations(parsed.customisations, item);
    if (customization.error) return customization;
    return {
      arguments: {
        itemId: String(item._id),
        quantity: parsed.quantity,
        spiceLevel: parsed.spiceLevel,
        customisations: [...parsed.customisations],
        specialInstructions: parsed.specialInstructions,
      },
      candidateItemIds: (candidates || []).map((candidate) => candidate._id).filter(Boolean),
    };
  }

  if (toolName === 'removeFromCart' || toolName === 'updateCartQuantity') {
    const resolved = exactCartItem(parsed, kioskSession.cart);
    if (resolved.error) return resolved;
    return {
      arguments: {
        cartItemId: cartItemId(resolved.item),
        ...(toolName === 'updateCartQuantity' ? { quantity: parsed.quantity } : {}),
      },
      candidateItemIds: [],
    };
  }

  if (toolName === 'startCheckout' && (!kioskSession.cart || kioskSession.cart.length === 0)) {
    return { error: 'Your cart is empty. Add some items before checking out.' };
  }

  return { arguments: parsed, candidateItemIds: [] };
}

export async function prepareChatToolAction(chatSessionId, toolName, rawArguments, candidates = []) {
  if (classifyChatTool(toolName) !== 'write-capable') return failure('Unknown write action.');
  const parsed = WRITE_SCHEMAS[toolName].safeParse(rawArguments);
  if (!parsed.success) return failure('The requested action contains invalid details.');

  const sessions = await loadBoundSessions(chatSessionId);
  if (!sessions) return failure('The cart session is unavailable.');

  const canonical = await canonicalizeWrite(toolName, parsed.data, sessions, candidates);
  if (canonical.error) return failure(canonical.error);

  return {
    success: true,
    requiresConfirmation: true,
    message: 'Please confirm or cancel this cart action.',
    preparedAction: {
      chatSessionPublicId: chatSessionId,
      chatSessionId: sessions.chatSession._id,
      kioskSessionId: sessions.kioskSession._id,
      actionType: toolName,
      arguments: canonical.arguments,
      candidateItemIds: canonical.candidateItemIds,
    },
  };
}

export async function persistPreparedChatToolAction(preparedAction) {
  if (!preparedAction) return failure('The requested action contains invalid details.');
  const sessions = await loadBoundSessions(preparedAction.chatSessionPublicId);
  if (
    !sessions ||
    String(sessions.chatSession._id) !== String(preparedAction.chatSessionId) ||
    String(sessions.kioskSession._id) !== String(preparedAction.kioskSessionId)
  ) return failure('The cart session is unavailable.');

  const now = new Date();
  await PendingChatAction.updateMany(
    { chatSessionId: preparedAction.chatSessionId, status: 'pending', expiresAt: { $lte: now } },
    { $set: { status: 'expired' } }
  );

  const existing = await PendingChatAction.findOne({
    chatSessionId: preparedAction.chatSessionId,
    status: 'pending',
    expiresAt: { $gt: now },
  });
  if (existing) return failure('Please confirm or cancel the pending cart action first.');

  try {
    await PendingChatAction.create({
      chatSessionId: preparedAction.chatSessionId,
      kioskSessionId: preparedAction.kioskSessionId,
      actionType: preparedAction.actionType,
      arguments: preparedAction.arguments,
      candidateItemIds: preparedAction.candidateItemIds,
      status: 'pending',
      expiresAt: new Date(now.getTime() + ACTION_TTL_MS),
    });
  } catch (error) {
    if (error?.code === 11000) return failure('Please confirm or cancel the pending cart action first.');
    throw error;
  }

  return {
    success: true,
    requiresConfirmation: true,
    message: 'Please confirm or cancel this cart action.',
  };
}

export async function proposeChatToolAction(chatSessionId, toolName, rawArguments, candidates = []) {
  const prepared = await prepareChatToolAction(chatSessionId, toolName, rawArguments, candidates);
  if (!prepared.success) return prepared;
  return persistPreparedChatToolAction(prepared.preparedAction);
}

export async function getPendingChatAction(chatSession) {
  return PendingChatAction.findOne({
    chatSessionId: chatSession._id,
    status: 'pending',
  }).sort({ createdAt: -1 });
}

export async function cancelPendingChatAction(chatSession) {
  const now = new Date();
  const cancelled = await PendingChatAction.findOneAndUpdate(
    {
      chatSessionId: chatSession._id,
      kioskSessionId: chatSession.ownerKioskSessionId,
      status: 'pending',
      expiresAt: { $gt: now },
    },
    { $set: { status: 'cancelled', cancelledAt: now } },
    { new: true }
  );
  return cancelled
    ? { success: true, message: 'The pending cart action was cancelled.' }
    : failure('There is no valid pending cart action.');
}

function findCartItem(kioskSession, id) {
  if (typeof kioskSession.cart?.id === 'function') return kioskSession.cart.id(id);
  return (kioskSession.cart || []).find((item) => cartItemId(item) === String(id));
}

async function executeClaimedAction(action, kioskSession) {
  const args = action.arguments || {};
  if (action.actionType === 'addToCart') {
    if (!(action.candidateItemIds || []).some((id) => String(id) === String(args.itemId))) {
      throw new Error('Stored candidate binding is invalid.');
    }
    const item = await MenuItem.findById(args.itemId);
    if (!item || item.isActive !== true || item.isAvailable !== true || item.stockStatus === 'out_of_stock') {
      throw new Error('That item is not currently available.');
    }
    const customization = validateCustomisations(args.customisations || [], item);
    if (customization.error) throw new Error(customization.error);
    kioskSession.cart.push({
      itemId: item._id,
      name: item.name,
      price: getEffectivePrice(item) + customization.addonTotal,
      quantity: args.quantity,
      customisations: args.customisations || [],
      spiceLevel: args.spiceLevel,
      specialInstructions: args.specialInstructions || '',
      image: item.image || null,
    });
    return {
      message: `Added ${args.quantity}x ${item.name} to your cart.`,
      cartAction: { type: 'add', itemId: String(item._id), quantity: args.quantity },
    };
  }

  if (action.actionType === 'removeFromCart') {
    const item = findCartItem(kioskSession, args.cartItemId);
    if (!item) throw new Error('That exact cart item was not found.');
    const name = item.name;
    if (typeof kioskSession.cart.pull === 'function') kioskSession.cart.pull(args.cartItemId);
    else kioskSession.cart.splice(kioskSession.cart.indexOf(item), 1);
    return { message: `Removed "${name}" from your cart.` };
  }

  if (action.actionType === 'updateCartQuantity') {
    const item = findCartItem(kioskSession, args.cartItemId);
    if (!item) throw new Error('That exact cart item was not found.');
    item.quantity = args.quantity;
    return { message: `Updated ${item.name} quantity to ${args.quantity}.` };
  }

  if (!kioskSession.cart || kioskSession.cart.length === 0) {
    throw new Error('Your cart is empty. Add some items before checking out.');
  }
  kioskSession.orderType = args.orderType;
  if (args.orderType === 'dine_in' && args.tableNumber) kioskSession.tableNumber = args.tableNumber;
  if (args.orderType === 'takeaway') kioskSession.tableNumber = null;
  return { message: 'Your checkout details were updated.' };
}

export async function confirmPendingChatAction(chatSession) {
  const now = new Date();
  const pending = await getPendingChatAction(chatSession);
  if (!pending) return failure('There is no valid pending cart action.');
  if (new Date(pending.expiresAt) <= now) {
    await PendingChatAction.updateOne(
      { _id: pending._id, status: 'pending' },
      { $set: { status: 'expired' } }
    );
    return failure('The pending cart action has expired.');
  }

  const kioskSession = await KioskSession.findById(chatSession.ownerKioskSessionId);
  if (
    !kioskSession ||
    kioskSession.status !== 'active' ||
    String(kioskSession._id) !== String(chatSession.cartId) ||
    new Date(kioskSession.expiresAt) <= now
  ) return failure('The cart session is unavailable.');

  const claimed = await PendingChatAction.findOneAndUpdate(
    {
      _id: pending._id,
      chatSessionId: chatSession._id,
      kioskSessionId: kioskSession._id,
      status: 'pending',
      expiresAt: { $gt: now },
    },
    { $set: { status: 'processing', claimedAt: now } },
    { new: true }
  );
  if (!claimed) return failure('There is no valid pending cart action.');

  try {
    const result = await executeClaimedAction(claimed, kioskSession);
    await kioskSession.save();
    await PendingChatAction.updateOne(
      { _id: claimed._id, status: 'processing' },
      { $set: { status: 'consumed', consumedAt: new Date() } }
    );
    return { success: true, ...result };
  } catch (error) {
    return failure(error.message || 'The pending cart action could not be completed.');
  }
}

export { MAX_QUANTITY };

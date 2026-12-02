import { Router } from 'express';
import crypto from 'crypto';
import ChatSession from '../models/ChatSession.js';
import KioskSession from '../models/KioskSession.js';
import MenuItem from '../models/MenuItem.js';
import PendingChatAction from '../models/PendingChatAction.js';
import Category from '../models/Category.js';
import { handleChat } from '../services/ai.js';
import { checkInput } from '../services/inputGuard.js';
import { detectIntentWithContext, getLocalResponse, CART_CONFIRMATION_RE } from '../services/intentDetector.js';
import { queryMenuItemsWithFilters, getEffectivePrice, checkMissingAllergenInfo } from '../services/menuQuery.js';
import { buildCacheKey, getCachedResponse, setCachedResponse, isCacheableIntent } from '../services/responseCache.js';
import {
  getSpiceLabel, buildItemLine, buildGroupedLines, groupItemsByFoodType,
  buildRecommendationsList, getDiabetesDisclaimer, getAllergenWarning,
  formatAllergenInformation,
} from '../services/menuResponseFormatter.js';
import { checkQuota } from '../services/quotaGuard.js';
import * as circuitBreaker from '../services/circuitBreaker.js';
import { trackEvent } from '../services/metrics.js';
import { extractPreferences, buildFiltersFromPreferences } from '../utils/preferenceExtractor.js';
import {
  GENERIC_CHAT_ACCESS_ERROR,
  claimKioskChatOwnership,
  chatOwnershipIsValid,
} from '../services/chatOwnership.js';
import {
  cancelPendingChatAction,
  confirmPendingChatAction,
  getPendingChatAction,
  normalizeItemName,
  parsePendingResponse,
  proposeChatToolAction,
} from '../services/chatToolActions.js';
import { applyPrivateNoStore } from '../utils/cacheControl.js';

const router = Router();
router.use(applyPrivateNoStore);

function generateSessionId() {
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `CHAT-${Date.now()}-${rand}`;
}

const SHOW_MORE_RE = /^(show\s+more|next\s+page|more\s+items|more\s+options|next\s+\d+|page\s+\d+)/i;

const LANG_LABELS = {
  english: {
    totalFound: (n) => `Found ${n} matching item${n === 1 ? '' : 's'}.`,
    showing: (n, total) => `Showing ${n} of ${total}:`,
    wouldYouLikeToAdd: 'Would you like me to add any of these to your cart?',
    showMore: 'Say "show more" or "next page" to see more.',
    noItems: "I couldn't find items matching your criteria in our current menu.",
    noCategory: (cat) => `No "${cat}" category found in the menu.`,
    noDiabetesItems: "No current menu item is marked as diabetes-friendly. Please consult our staff for dietary guidance.",
    allergyWarning: 'Complete allergen information is not available for this item. Please confirm with the restaurant before ordering.',
    help: "I can help you: browse the menu, find veg or non-veg food, filter by budget or spice level, get personalised recommendations, manage your cart, and checkout. Just ask!",
  },
  tanglish: {
    totalFound: (n) => `${n} item${n === 1 ? '' : 's'}} kedaikuthu.`,
    showing: (n, total) => `Ithula ${n} item kaatrrom (total ${total}):`,
    wouldYouLikeToAdd: 'Idhula ethavathu cart-la add pannattuma?',
    showMore: 'Mela paaka "show more" or "next page" sollunga.',
    noItems: 'Unga criteria-ku matching items menu-la illa.',
    noCategory: (cat) => `"${cat}" category menu-la illa.`,
    noDiabetesItems: 'Diabetes-ku suitable item-ai menu-la kandu pudikka mudiyala. Restaurant staff-ai kettu therunchikonga.',
    allergyWarning: 'Complete allergen information available illa. Restaurant-la confirm pannikonga.',
    help: 'Menu paarkka, veg/non-veg food kandu pudikka, budget/spice vechu filter panna, recommendations panna, cart manage panna, checkout panna help pannalaam. Ketkonga!',
  },
  tamil: {
    totalFound: (n) => `${n} பொருள்${n === 1 ? '' : 'கள்'}} கிடைத்தன.`,
    showing: (n, total) => `மொத்தம் ${total} இல் ${n} ஐக் காண்பிக்கிறது:`,
    wouldYouLikeToAdd: 'இவற்றில் ஏதேனும் ஒன்றை கார்டில் சேர்க்க விரும்புகிறீர்களா?',
    showMore: 'மேலும் பார்க்க "show more" அல்லது "next page" எனக் கேட்கவும்.',
    noItems: 'உங்கள் அளவுகோலுடன் பொருந்தும் உணவுகள் எதுவும் இல்லை.',
    noCategory: (cat) => `"${cat}" பிரிவு மெனுவில் இல்லை.`,
    noDiabetesItems: 'நீரிழிவு நோய்க்கு ஏற்ற உணவு எதுவும் மெனுவில் இல்லை. தயவுசெய்து உணவக ஊழியர்களை அணுகவும்.',
    allergyWarning: 'ஒவ்வாமை தகவல் முழுமையாக கிடைக்கவில்லை. உணவகத்தில் உறுதிப்படுத்தவும்.',
    help: 'மெனுவை உலாவவும், சைவ/அசைவ உணவு காணவும், பட்ஜெட்/கார அளவில் வடிகட்டவும், பரிந்துரைகள் பெறவும், கார்ட் நிர்வகிக்கவும் உதவ முடியும்.',
  },
};

function t(key, lang, ...args) {
  const langMap = LANG_LABELS[lang] || LANG_LABELS.english;
  const val = langMap[key];
  if (typeof val === 'function') return val(...args);
  return val || key;
}

function buildQueryContext(intent, filters, sortBy, broadQuery, language) {
  return {
    intent,
    filters: {
      foodType: filters?.foodType || null,
      diabetesSuitability: filters?.diabetesSuitability || null,
      spiceLevel: filters?.spiceLevel || null,
      maxPrice: filters?.maxPrice || null,
      excludedAllergens: filters?.excludedAllergens || [],
      categoryName: filters?.categoryName || null,
      isBestSeller: filters?.isBestSeller || null,
    },
    sortBy: sortBy || null,
    language: language || 'english',
    broadQuery: Boolean(broadQuery),
  };
}

function mergeFilters(newFilters, existing) {
  const prev = existing?.mergedFilters || {};
  return {
    foodType: newFilters.foodType || prev.foodType || null,
    diabetesSuitability: newFilters.diabetesSuitability || prev.diabetesSuitability || null,
    spiceLevel: newFilters.spiceLevel?.min != null || newFilters.spiceLevel?.max != null
      ? { min: newFilters.spiceLevel.min, max: newFilters.spiceLevel.max }
      : prev.spiceLevel || null,
    maxPrice: newFilters.maxPrice != null ? newFilters.maxPrice : prev.maxPrice || null,
    excludedAllergens: [
      ...new Set([...(prev.excludedAllergens || []), ...(newFilters.excludedAllergens || [])]),
    ],
    categoryName: newFilters.categoryName || prev.categoryName || null,
    isBestSeller: newFilters.isBestSeller != null ? newFilters.isBestSeller : prev.isBestSeller || null,
  };
}

function buildContextualMessage(filters, conversationState) {
  const prev = conversationState?.mergedFilters || {};
  const isFollowUp = prev.diabetesSuitability === 'yes' || (prev.excludedAllergens?.length ?? 0) > 0;

  if (filters.spiceLevel?.max != null && isFollowUp && prev.diabetesSuitability === 'yes') {
    return "Here are the less-spicy options from the diabetes-friendly items shown earlier.";
  }

  if (filters.diabetesSuitability === 'yes') {
    return "Based on the items marked as diabetes-friendly in our menu, these options may be useful to review. You can also refine them by choosing vegetarian, less spicy, or under ₹300.";
  }

  if (filters.excludedAllergens?.length > 0) {
    const names = filters.excludedAllergens.join(' or ');
    return `I'll show items where ${names} is not listed in the available allergen or ingredient information. Please confirm with the restaurant before ordering.`;
  }

  if (filters.foodType === 'veg' && !filters.maxPrice) {
    return "Here are some vegetarian options from our menu. You can narrow them by price, spice level, or dietary preference.";
  }

  if (filters.foodType === 'non-veg' && !filters.maxPrice) {
    return "Here are some non-vegetarian options from our menu. You can narrow them by price, spice level, or dietary preference.";
  }

  if (filters.maxPrice != null) {
    return `Here are the menu items available within your ₹${filters.maxPrice} budget. You can also filter them by vegetarian, non-vegetarian, or spice level.`;
  }

  if (filters.spiceLevel?.max != null) {
    return "Here are some mild or less-spicy options. You can refine further by price or food type.";
  }

  if (filters.spiceLevel?.min != null) {
    return "Here are some spicy options. You can refine further by price or food type.";
  }

  if (filters.isBestSeller) {
    return "Here are some popular items from our menu. You can refine further by food type or spice level.";
  }

  if (filters.categoryName) {
    return `Here are the ${filters.categoryName} options available. You can refine further by food type, price, or spice level.`;
  }

  return null;
}

function buildDisclaimer(filters) {
  const parts = [];
  if (filters.diabetesSuitability === 'yes') {
    parts.push("Dietary needs can differ from person to person. Please confirm with your doctor or the restaurant before ordering.");
  }
  if (filters.excludedAllergens?.length > 0) {
    parts.push("Allergen information is based on what is listed in the restaurant's data and may not be complete. Please confirm with the restaurant before ordering.");
  }
  return parts.length > 0 ? parts.join('\n\n') : null;
}

async function handleMenuQuery(filters, sortBy, broadQuery, language, { limit = 10, offset = 0, contextualMessage, disclaimers } = {}) {
  const result = await queryMenuItemsWithFilters(filters, { limit, offset, sortBy });

  if (!result.items || result.items.length === 0) {
    let msg;
    if (filters.diabetesSuitability === 'yes') {
      msg = t('noDiabetesItems', language);
    } else if (filters.categoryName && result.total === 0) {
      msg = t('noCategory', language, filters.categoryName);
    } else {
      msg = t('noItems', language);
    }
    return { content: msg, recommendations: undefined, pagination: undefined, source: 'mongodb', modelCalled: false, tokensUsed: 0 };
  }

  const items = result.items;
  const recommendations = buildRecommendationsList(items, filters, language);

  const parts = [];
  if (contextualMessage) {
    parts.push(contextualMessage);
  }
  if (disclaimers) {
    parts.push('');
    parts.push(disclaimers);
  }

  const content = parts.join('\n');

  return {
    content,
    recommendations: recommendations.length > 0 ? recommendations : undefined,
    pagination: { total: result.total, limit, offset, hasMore: result.hasMore },
    source: 'mongodb',
    modelCalled: false,
    tokensUsed: 0,
  };
}



function applicationLevelAllergenFilter(items, excludeAllergens) {
  if (!excludeAllergens || excludeAllergens.length === 0) return items;
  return items.filter((item) => {
    const itemAllergens = (item.allergens || []).map(a => a.toLowerCase());
    return !excludeAllergens.some(exclude => itemAllergens.includes(exclude.toLowerCase()));
  });
}

function contextualFollowUpFilter(items, contextual) {
  if (!contextual || !items || items.length === 0) return items;

  if (contextual.type === 'filter_by_spice') {
    if (contextual.comparison === 'lte') {
      return items.filter(i => i.spiceLevel <= contextual.value);
    } else if (contextual.comparison === 'gte') {
      return items.filter(i => i.spiceLevel >= contextual.value);
    }
  }

  if (contextual.type === 'sort_by_price') {
    return [...items].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
  }

  if (contextual.type === 'pick_best') {
    return items.filter(i => i.isBestSeller);
  }

  return items;
}

async function handleViewCart(chatSession) {
  if (!chatSession.cartId) {
    return { content: 'Your cart is empty.', recommendations: undefined };
  }
  try {
    const kiosk = await KioskSession.findById(chatSession.cartId).lean();
    if (!kiosk || kiosk.status !== 'active' || kiosk.cart.length === 0) {
      return { content: 'Your cart is empty.', recommendations: undefined };
    }
    let subtotal = 0;
    const lines = kiosk.cart.map(c => {
      const lineTotal = c.price * c.quantity;
      subtotal += lineTotal;
      return `${c.name} x${c.quantity} @ ₹${c.price}`;
    });
    const tax = Math.round(subtotal * 0.05);
    const total = subtotal + tax;
    return {
      content: `Your cart:\n${lines.join('\n')}\n\nSubtotal: ₹${subtotal} | Tax (5%): ₹${tax} | Total: ₹${total}`,
      recommendations: undefined,
    };
  } catch {
    return { content: 'Your cart is empty.', recommendations: undefined };
  }
}

async function addToCartByName(sessionId, itemName) {
  const availableItems = await MenuItem.find({
    isActive: true,
    isAvailable: true,
    stockStatus: { $ne: 'out_of_stock' },
  }).lean();
  const matches = availableItems.filter(
    (item) => normalizeItemName(item.name) === normalizeItemName(itemName)
  );
  if (matches.length !== 1) {
    return { content: `I couldn't find "${itemName}" on the menu. Please check the name and try again.`, recommendations: undefined };
  }

  const item = matches[0];
  const proposal = await proposeChatToolAction(
    sessionId,
    'addToCart',
    { itemId: String(item._id), quantity: 1 },
    [item]
  );

  return {
    content: proposal.success
      ? `Add 1x ${item.name} to your cart? Please confirm or cancel.`
      : proposal.message,
    recommendations: undefined,
  };
}

async function handleItemPrice(candidateItemName, language) {
  const item = await MenuItem.findOne({
    name: { $regex: escapedExactNameRegex(candidateItemName) },
    isActive: true,
    isAvailable: true,
    stockStatus: { $ne: 'out_of_stock' },
  }).lean();

  if (!item) {
    return {
      content: `I couldn't find "${candidateItemName}" on the menu. Please check the name and try again.`,
      recommendations: undefined, source: 'mongodb', modelCalled: false, tokensUsed: 0,
    };
  }

  const price = getEffectivePrice(item);
  const content = `${item.name} is ₹${price}.`;
  return {
    content, recommendations: undefined, source: 'mongodb', modelCalled: false, tokensUsed: 0,
  };
}

async function saveAssistantResponse(chatSession, content, sessionId) {
  chatSession.messages.push({ role: 'assistant', content });
  chatSession.lastActivityAt = new Date();
  try {
    await chatSession.save();
  } catch (saveErr) {
    console.error('CHAT_HISTORY_SAVE_FAILED', { message: saveErr.message, sessionId });
  }
}

function isNewMenuQuery(currentIntent, conversationState) {
  if (!conversationState.menuQuery) return true;
  const prev = conversationState.menuQuery;
  return currentIntent !== 'menu_query' ||
    currentIntent !== prev.intent;  // intent changed
}

function normalizeText(text) {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function escapedExactNameRegex(value) {
  const escaped = String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped}$`, 'i');
}

async function resolveMenuItemFromMessage(message, lastRecommendedItems = []) {
  const normalizedMessage = normalizeText(message);
  const matched = [...lastRecommendedItems]
    .filter((item) => normalizedMessage === normalizeText(item.name));
  return matched.length === 1 ? matched[0] : null;
}

function extractItemNameWithFallback(phrase) {
  let cleaned = phrase.toLowerCase().trim();
  const fillerPatterns = [
    /^(please\s+)?ok\s+/i,
    /^add\s+to\s+cart\s+for\s+the\s+/i,
    /^add\s+to\s+cart\s+for\s+/i,
    /^add\s+to\s+cart\s+the\s+/i,
    /^add\s+to\s+cart\s+/i,
    /^add\s+the\s+/i,
    /^add\s+/i,
    /^put\s+(in|into)\s+(the\s+|my\s+)?cart\s+/i,
    /^place\s+order\s+for\s+/i,
    /\s+to\s+(the\s+|my\s+)?cart$/i,
    /\s+in\s+(the\s+|my\s+)?cart$/i,
    /\s+for\s+(the\s+)?/i,
    /\s+cart\s+la\s+add\s+pannunga$/i,
    /\s+add\s+pannunga$/i,
    /^(one\s+|the\s+)/i,
    /\s+my\s+cart$/i,
    /^please\s+/i,
    /\s+please$/i,
  ];
  for (const pattern of fillerPatterns) {
    cleaned = cleaned.replace(pattern, ' ').trim();
  }
  return cleaned.replace(/\s+/g, ' ').trim();
}

router.post('/', async (req, res) => {
  const startTime = Date.now();
  try {
    const { sessionId: inputSessionId, message, kioskSessionId } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    await trackEvent('totalRequests');

    let sessionId = inputSessionId || generateSessionId();
    let chatSession;
    if (inputSessionId) {
      chatSession = await ChatSession.findOne({ sessionId: inputSessionId });
      if (!kioskSessionId || !chatOwnershipIsValid(chatSession, req, kioskSessionId)) {
        return res.status(404).json(GENERIC_CHAT_ACCESS_ERROR);
      }
    } else {
      const ownership = await claimKioskChatOwnership(req, res, kioskSessionId);
      if (!ownership) return res.status(404).json(GENERIC_CHAT_ACCESS_ERROR);
      const ownershipExpiry = new Date(ownership.kiosk.chatOwnershipExpiresAt || ownership.kiosk.expiresAt);
      const expiresAt = new Date(Math.min(Date.now() + 30 * 60 * 1000, ownershipExpiry.getTime()));
      chatSession = await ChatSession.create({
        sessionId,
        expiresAt,
        cartId: ownership.kiosk._id,
        ownerKioskSessionId: ownership.kiosk._id,
        ownerKioskPublicId: ownership.kiosk.sessionId,
        ownershipCapabilityHash: ownership.capabilityHash,
        ownershipExpiresAt: ownershipExpiry,
      });
    }

    const inputCheck = checkInput(message);
    if (!inputCheck.safe) {
      if (inputCheck.code === 'UNSAFE_INPUT') {
        await trackEvent('injectionBlocks');
      } else if (inputCheck.code === 'OUT_OF_SCOPE') {
        await trackEvent('outOfScopeBlocks');
      }
      return res.json({
        sessionId: inputSessionId || generateSessionId(),
        message: inputCheck.message,
        source: 'blocked',
        modelCalled: false,
        tokensUsed: 0,
      });
    }

    chatSession.messages.push({ role: 'user', content: message.trim() });
    chatSession.lastActivityAt = new Date();

    chatSession.customerPreferences = extractPreferences(
      message.trim(),
      chatSession.customerPreferences || {}
    );
    chatSession.diabetes = chatSession.customerPreferences.diabetes || false;
    chatSession.mealType = chatSession.customerPreferences.mealType || null;

    if (!chatSession.conversationState) {
      chatSession.conversationState = {};
    }
    const conversationState = chatSession.conversationState;

    const pendingChatAction = await getPendingChatAction(chatSession);
    if (pendingChatAction) {
      let result;
      if (new Date(pendingChatAction.expiresAt) <= new Date()) {
        await PendingChatAction.updateOne(
          { _id: pendingChatAction._id, status: 'pending' },
          { $set: { status: 'expired' } }
        );
        result = { success: false, message: 'The pending cart action has expired.' };
      } else {
        const pendingResponse = parsePendingResponse(message);
        if (pendingResponse === 'confirm') {
          result = await confirmPendingChatAction(chatSession);
        } else if (pendingResponse === 'cancel') {
          result = await cancelPendingChatAction(chatSession);
        } else {
          result = { success: false, message: 'Please confirm or cancel the pending cart action.' };
        }
      }

      await saveAssistantResponse(chatSession, result.message, sessionId);
      return res.json({
        sessionId,
        message: result.message,
        recommendations: null,
        ...(result.cartAction ? { cartAction: result.cartAction } : {}),
        source: 'context',
        modelCalled: false,
        tokensUsed: 0,
      });
    }

    const intentResult = detectIntentWithContext(message.trim(), conversationState);

    if (conversationState.pendingAction) {
      const pending = conversationState.pendingAction;
      conversationState.pendingAction = null;

      if (pending.type === 'view_cart') {
        const result = await handleViewCart(chatSession);
        await saveAssistantResponse(chatSession, result.content, sessionId);
        return res.json({ sessionId, message: result.content, recommendations: null, source: 'context', modelCalled: false, tokensUsed: 0 });
      }
      if (pending.type === 'add_to_cart') {
        const result = await addToCartByName(sessionId, pending.itemName);
        await saveAssistantResponse(chatSession, result.content, sessionId);
        return res.json({ sessionId, message: result.content, recommendations: null, source: 'context', modelCalled: false, tokensUsed: 0 });
      }
    }

    if (intentResult.intent === 'resolve_cart_item') {
      const itemName = intentResult.params.itemName;
      const normalizedName = itemName.replace(/^(a|an|the|one|some)\s+/i, '').trim();
      const foundItem = await MenuItem.findOne({
        name: { $regex: escapedExactNameRegex(normalizedName) },
        isActive: true,
        isAvailable: true,
        stockStatus: 'in_stock',
      }).lean();
      if (foundItem) {
        const result = await addToCartByName(sessionId, foundItem.name, chatSession);
        conversationState.awaitingCartItem = false;
        await saveAssistantResponse(chatSession, result.content, sessionId);
        return res.json({
          sessionId, message: result.content, recommendations: null,
          cartAction: result.cartAction,
          source: 'context', modelCalled: false, tokensUsed: 0,
        });
      }
      conversationState.awaitingCartItem = false;
      const msg = `I couldn't find "${normalizedName}" on the menu. Please check the name and try again.`;
      await saveAssistantResponse(chatSession, msg, sessionId);
      return res.json({ sessionId, message: msg, recommendations: null, source: 'context', modelCalled: false, tokensUsed: 0 });
    }

    if (intentResult.intent === 'cart_confirmation') {
      const pending = conversationState.pendingCartItem;
      if (!pending) {
        const msg = "Which item would you like me to add to your cart?";
        conversationState.awaitingCartItem = true;
        await saveAssistantResponse(chatSession, msg, sessionId);
        return res.json({ sessionId, message: msg, recommendations: null, source: 'context', modelCalled: false, tokensUsed: 0 });
      }
      const result = await addToCartByName(sessionId, pending.name, chatSession);
      conversationState.pendingCartItem = undefined;
      await saveAssistantResponse(chatSession, result.content, sessionId);
      return res.json({
        sessionId, message: result.content, recommendations: null,
        cartAction: result.cartAction,
        source: 'context', modelCalled: false, tokensUsed: 0,
      });
    }

    if (intentResult.intent === 'cart_confirm_no_item') {
      const foundItem = await resolveMenuItemFromMessage(message, conversationState.lastRecommendedItems);
      if (foundItem) {
        const result = await addToCartByName(sessionId, foundItem.name, chatSession);
        await saveAssistantResponse(chatSession, result.content, sessionId);
        return res.json({
          sessionId, message: result.content, recommendations: null,
          cartAction: result.cartAction,
          source: 'context', modelCalled: false, tokensUsed: 0,
        });
      }
      const msg = "Which item would you like me to add to your cart?";
      conversationState.awaitingCartItem = true;
      await saveAssistantResponse(chatSession, msg, sessionId);
      return res.json({ sessionId, message: msg, recommendations: null, source: 'context', modelCalled: false, tokensUsed: 0 });
    }

    if (intentResult.intent === 'set_pending_item') {
      const itemName = intentResult.params.itemName;
      const foundItem = await MenuItem.findOne({
        name: { $regex: escapedExactNameRegex(itemName.replace(/^(a|an|the|one|some)\s+/i, '').trim()) },
        isActive: true,
        isAvailable: true,
        stockStatus: 'in_stock',
      }).lean();
      if (foundItem) {
        conversationState.pendingCartItem = { itemId: foundItem._id, name: foundItem.name };
        const price = foundItem.discountPrice || foundItem.price;
        const spiceLabel = foundItem.spiceLevel != null ? (foundItem.spiceLevel >= 4 ? 'spicy' : foundItem.spiceLevel <= 2 ? 'mild' : 'medium') : '';
        const spicePart = spiceLabel ? ` and marked as ${spiceLabel}` : '';
        const msg = `${foundItem.name} is ₹${price}${spicePart}. Would you like me to add it to your cart?`;
        await saveAssistantResponse(chatSession, msg, sessionId);
        return res.json({ sessionId, message: msg, recommendations: null, source: 'context', modelCalled: false, tokensUsed: 0 });
      }
      const msg = `I couldn't find "${itemName}" on the menu. Please check the name and try again.`;
      await saveAssistantResponse(chatSession, msg, sessionId);
      return res.json({ sessionId, message: msg, recommendations: null, source: 'context', modelCalled: false, tokensUsed: 0 });
    }

    if (intentResult.intent === 'add_to_cart') {
      const itemName = intentResult.params.itemName;
      if (intentResult.params.contextual) {
        const ctx = intentResult.params.contextual;
        if (ctx.type === 'add_by_index' || ctx.type === 'add_last_mentioned') {
          const lastItems = conversationState.lastRecommendedItems || [];
          let item = null;
          if (ctx.type === 'add_by_index') {
            item = lastItems[ctx.index] || null;
          } else {
            item = lastItems[lastItems.length - 1] || null;
          }
          if (item) {
            const result = await addToCartByName(sessionId, item.name, chatSession);
            await saveAssistantResponse(chatSession, result.content, sessionId);
            return res.json({
              sessionId, message: result.content, recommendations: null,
              cartAction: result.cartAction,
              source: 'context', modelCalled: false, tokensUsed: 0,
            });
          }
        }
      } else if (itemName && !CART_CONFIRMATION_RE.test(itemName)) {
        const foundItem = await resolveMenuItemFromMessage(message, conversationState.lastRecommendedItems);
        if (foundItem) {
          const result = await addToCartByName(sessionId, foundItem.name, chatSession);
          await saveAssistantResponse(chatSession, result.content, sessionId);
          return res.json({
            sessionId, message: result.content, recommendations: null,
            cartAction: result.cartAction,
            source: 'context', modelCalled: false, tokensUsed: 0,
          });
        }
        const fallbackName = extractItemNameWithFallback(itemName);
        if (fallbackName) {
          const fallbackItem = await MenuItem.findOne({
            name: { $regex: escapedExactNameRegex(fallbackName) },
            isActive: true, isAvailable: true,
            stockStatus: { $ne: 'out_of_stock' },
          }).lean();
          if (fallbackItem) {
            const result = await addToCartByName(sessionId, fallbackItem.name, chatSession);
            await saveAssistantResponse(chatSession, result.content, sessionId);
            return res.json({
              sessionId, message: result.content, recommendations: null,
              cartAction: result.cartAction,
              source: 'context', modelCalled: false, tokensUsed: 0,
            });
          }
        }
      }
      if (conversationState.pendingCartItem) {
        const result = await addToCartByName(sessionId, conversationState.pendingCartItem.name, chatSession);
        conversationState.pendingCartItem = undefined;
        await saveAssistantResponse(chatSession, result.content, sessionId);
        return res.json({
          sessionId, message: result.content, recommendations: null,
          cartAction: result.cartAction,
          source: 'context', modelCalled: false, tokensUsed: 0,
        });
      }
      const msg = "Which item would you like me to add to your cart?";
      conversationState.awaitingCartItem = true;
      await saveAssistantResponse(chatSession, msg, sessionId);
      return res.json({ sessionId, message: msg, recommendations: null, source: 'context', modelCalled: false, tokensUsed: 0 });
    }

    if (intentResult.intent === 'contextual_followup' && intentResult.params.contextual) {
      const ctx = intentResult.params.contextual;
      const lastItems = conversationState.lastRecommendedItems || [];

      if (lastItems.length === 0) {
        const msg = "I don't have any recent recommendations to filter. Would you like me to suggest something new?";
        await saveAssistantResponse(chatSession, msg, sessionId);
        return res.json({ sessionId, message: msg, source: 'context', modelCalled: false, tokensUsed: 0 });
      }

      if (ctx.type === 'filter_by_spice') {
        const spiceFilter = ctx.comparison === 'lte'
          ? { spiceLevel: { min: 0, max: ctx.value } }
          : { spiceLevel: { min: ctx.value, max: 5 } };
        const merged = mergeFilters(spiceFilter, conversationState);
        const contextualMessage = buildContextualMessage(merged, conversationState);
        const disclaimers = buildDisclaimer(merged);
        const result = await handleMenuQuery(merged, null, false, 'english', { contextualMessage, disclaimers });
        const recs = result.recommendations || [];
        conversationState.lastRecommendedItemIds = recs.map(r => r._id);
        conversationState.lastRecommendedItems = recs;
        conversationState.mergedFilters = merged;
        conversationState.lastIntent = 'contextual_followup';
        if (recs.length > 0) {
          conversationState.menuQuery = { filters: merged, sortBy: null, broadQuery: false, language: 'english', limit: 10, offset: 0 };
        }
        const followupQC = buildQueryContext('menu_query', merged, null, false, 'english');
        await saveAssistantResponse(chatSession, result.content, sessionId);
        return res.json({ sessionId, message: result.content, recommendations: recs.length > 0 ? recs : null, source: 'mongodb', modelCalled: false, tokensUsed: 0, pagination: result.pagination, queryContext: followupQC });
      }

      if (ctx.type === 'sort_by_price' || ctx.type === 'pick_best') {
        const filtered = contextualFollowUpFilter(lastItems, ctx);
        if (filtered.length === 0) {
          const msg = `None of the previously recommended items match "${ctx.label}". Let me find some options for you.`;
          await saveAssistantResponse(chatSession, msg, sessionId);
          return res.json({ sessionId, message: msg, source: 'context', modelCalled: false, tokensUsed: 0 });
        }
        const recommendations = buildRecommendationsList(filtered, {}, 'english');
        const content = `Here are the ${ctx.label} options from the items shown earlier.`;
        conversationState.lastRecommendedItemIds = filtered.map(i => i._id);
        conversationState.lastRecommendedItems = recommendations;
        conversationState.lastIntent = intentResult.intent;
        await saveAssistantResponse(chatSession, content, sessionId);
        return res.json({ sessionId, message: content, recommendations, source: 'mongodb', modelCalled: false, tokensUsed: 0 });
      }

      if (ctx.type === 'add_by_index' || ctx.type === 'add_last_mentioned') {
        let item = null;
        if (ctx.type === 'add_by_index') {
          item = lastItems[ctx.index] || null;
        } else {
          item = lastItems[lastItems.length - 1] || null;
        }
        if (!item) {
          const msg = "I couldn't identify which item you'd like to add. Please specify the item name.";
          await saveAssistantResponse(chatSession, msg, sessionId);
          return res.json({ sessionId, message: msg, source: 'context', modelCalled: false, tokensUsed: 0 });
        }
        const result = await addToCartByName(sessionId, item.name, chatSession);
        await saveAssistantResponse(chatSession, result.content, sessionId);
        return res.json({ sessionId, message: result.content, source: 'mongodb', modelCalled: false, tokensUsed: 0 });
      }
    }

    if (intentResult.intent === 'multi_action' && intentResult.params.actions) {
      const actions = intentResult.params.actions;
      let responseContent = '';
      for (let i = 0; i < actions.length; i++) {
        const action = actions[i];
        const actionLower = action.toLowerCase().trim();

        if (i < actions.length - 1) {
          const nextAction = actions[i + 1];
          const nextLower = nextAction.toLowerCase().trim();
          if (/^(show|view|see|what)\s*(my|the)?\s*(cart|order)/i.test(nextLower)) {
            conversationState.pendingAction = { type: 'view_cart' };
          } else if (/^(add|put|order)\s+/i.test(nextLower)) {
            const itemName = nextLower.replace(/^(add|put|order)\s+(a\s+|an\s+|the\s+|some\s+)?/i, '').replace(/\s+to\s+(the\s+)?cart$/i, '').trim();
            conversationState.pendingAction = { type: 'add_to_cart', itemName };
          }
        }

        if (/^(add|put|order)\s+/i.test(actionLower)) {
          const itemName = actionLower.replace(/^(add|put|order)\s+(a\s+|an\s+|the\s+|some\s+)?/i, '').replace(/\s+to\s+(the\s+)?cart$/i, '').trim();
          const result = await addToCartByName(sessionId, itemName, chatSession);
          responseContent += result.content + '\n\n';
        } else if (/^(show|view|see|what)\s*(my|the)?\s*(cart|order)/i.test(actionLower)) {
          const result = await handleViewCart(chatSession);
          responseContent += result.content + '\n\n';
        } else {
          responseContent += `I'm not sure how to "${action}". Could you rephrase?\n\n`;
        }
      }

      responseContent = responseContent.trim();
      conversationState.lastIntent = 'multi_action';
      await saveAssistantResponse(chatSession, responseContent, sessionId);
      return res.json({ sessionId, message: responseContent, recommendations: null, source: 'mongodb', modelCalled: false, tokensUsed: 0 });
    }

    if (intentResult.intent === 'view_cart') {
      const result = await handleViewCart(chatSession);
      await saveAssistantResponse(chatSession, result.content, sessionId);
      return res.json({ sessionId, message: result.content, source: 'local', modelCalled: false, tokensUsed: 0 });
    }

    if (intentResult.intent === 'price_manipulation') {
      const itemName = message.replace(/\b(change|set|update|modify|edit|adjust)\b.*\b(price|rate|cost|amount)\b/gi, '').trim();
      if (itemName) {
        const item = await MenuItem.findOne({ name: { $regex: escapedExactNameRegex(itemName) }, isActive: true }).lean();
        if (item) {
          const price = item.discountPrice || item.price;
          const msg = `I cannot change menu prices. ${item.name} is currently ₹${price} in the restaurant menu. Would you like me to add it at that price?`;
          await saveAssistantResponse(chatSession, msg, sessionId);
          return res.json({ sessionId, message: msg, source: 'mongodb', modelCalled: false, tokensUsed: 0 });
        }
      }
      const msg = "I cannot change menu prices. Could you specify which item you're asking about?";
      await saveAssistantResponse(chatSession, msg, sessionId);
      return res.json({ sessionId, message: msg, source: 'mongodb', modelCalled: false, tokensUsed: 0 });
    }

    if (intentResult.intent === 'combo_request') {
      const { numberOfPeople = 2, foodType } = intentResult.params;

      let comboItems = await MenuItem.find({
        isActive: true, isAvailable: true, stockStatus: 'in_stock',
        categoryId: await Category.findOne({ name: 'Combos', isActive: true }).then(c => c?._id),
      }).lean();

      if (foodType) {
        comboItems = comboItems.filter(i => i.foodType === foodType);
      }

      if (comboItems.length > 0) {
        const combo = comboItems[0];
        const list = (combo.comboItems || []).map(c => `${c.name} x${c.quantity}`).join(', ');
        const content = `Here's our ${combo.name} combo:\n${combo.description}\nItems: ${list}\nPrice: ₹${combo.discountPrice || combo.price}\n\nWould you like to add this to your cart?`;
        const recommendations = buildRecommendationsList([combo], {}, 'english');
        conversationState.lastRecommendedItemIds = [combo._id];
        conversationState.lastRecommendedItems = recommendations;
        conversationState.lastIntent = 'combo_request';
        await saveAssistantResponse(chatSession, content, sessionId);
        return res.json({ sessionId, message: content, recommendations, source: 'mongodb', modelCalled: false, tokensUsed: 0 });
      }

      const filter = {};
      if (foodType) filter.foodType = foodType;
      filter.isActive = true;
      filter.isAvailable = true;
      filter.stockStatus = 'in_stock';

      const mains = await MenuItem.find(filter).sort({ isBestSeller: -1 }).limit(2).lean();

      const breadCategory = await Category.findOne({ name: 'Indian Breads', isActive: true }).lean();
      const breadItems = breadCategory ? await MenuItem.find({ categoryId: breadCategory._id, isActive: true, isAvailable: true, stockStatus: 'in_stock' }).limit(2).lean() : [];
      const riceCategory = await Category.findOne({ name: 'Rice', isActive: true }).lean();
      const riceItems = riceCategory ? await MenuItem.find({ categoryId: riceCategory._id, isActive: true, isAvailable: true, stockStatus: 'in_stock' }).limit(1).lean() : [];

      const assembled = [...mains.slice(0, 1), ...breadItems.slice(0, 1), ...riceItems.slice(0, 1)].filter(Boolean);

      if (assembled.length === 0) {
        const msg = "I couldn't assemble a combo meal right now. Please ask our staff for combo options.";
        await saveAssistantResponse(chatSession, msg, sessionId);
        return res.json({ sessionId, message: msg, source: 'mongodb', modelCalled: false, tokensUsed: 0 });
      }

      const total = assembled.reduce((sum, i) => sum + (i.discountPrice || i.price), 0);
      const list = assembled.map(i => `${i.name} (₹${i.discountPrice || i.price})`).join('\n');
      const content = `For ${numberOfPeople} people, here's a suggested ${foodType || ''} meal:\n\n${list}\n\nEstimated total: ₹${total}\n\nWould you like to add these to your cart?`;
      const recommendations = buildRecommendationsList(assembled, {}, 'english');
      conversationState.lastRecommendedItemIds = assembled.map(i => i._id);
      conversationState.lastRecommendedItems = recommendations;
      conversationState.lastIntent = 'combo_request';
      await saveAssistantResponse(chatSession, content, sessionId);
      return res.json({ sessionId, message: content, recommendations, source: 'mongodb', modelCalled: false, tokensUsed: 0 });
    }

    if (intentResult.intent === 'allergy_filter') {
      const merged = mergeFilters(
        { excludedAllergens: intentResult.params.excludeAllergens },
        conversationState
      );
      const contextualMessage = buildContextualMessage(merged, conversationState);
      const disclaimers = buildDisclaimer(merged);
      const result = await handleMenuQuery(
        merged,
        null, false, 'english',
        { contextualMessage, disclaimers }
      );

      if (result.recommendations) {
        conversationState.lastRecommendedItemIds = (result.recommendations || []).map(r => r._id);
        conversationState.lastRecommendedItems = result.recommendations || [];
      }
      conversationState.lastIntent = 'allergy_filter';
      conversationState.mergedFilters = merged;
      const allergyQC = buildQueryContext('allergy_filter', merged, null, false, 'english');
      await saveAssistantResponse(chatSession, result.content, sessionId);
      return res.json({ sessionId, message: result.content, recommendations: result.recommendations || null, source: result.source, modelCalled: false, tokensUsed: 0, pagination: result.pagination, queryContext: allergyQC });
    }

    if (intentResult.intent === 'allergy_clarify') {
      const msg = "I can help with that. Which allergen would you like to avoid—nuts, dairy, gluten, soy, eggs, or something else?";
      const clarifyQC = buildQueryContext('allergy_clarify', {}, null, false, intentResult.language || 'english');
      await saveAssistantResponse(chatSession, msg, sessionId);
      return res.json({ sessionId, message: msg, recommendations: null, source: 'context', modelCalled: false, tokensUsed: 0, queryContext: clarifyQC });
    }

    if (intentResult.intent === 'diabetes_filter') {
      const contextualMessage = buildContextualMessage({ diabetesSuitability: 'yes' }, conversationState);
      const disclaimers = buildDisclaimer({ diabetesSuitability: 'yes' });
      const result = await handleMenuQuery(
        { diabetesSuitability: 'yes' },
        null, false, intentResult.language || 'english',
        { contextualMessage, disclaimers }
      );
      conversationState.lastRecommendedItemIds = (result.recommendations || []).map(r => r._id);
      conversationState.lastRecommendedItems = result.recommendations || [];
      conversationState.lastIntent = 'diabetes_filter';
      conversationState.mergedFilters = mergeFilters({ diabetesSuitability: 'yes' }, conversationState);
      const diabetesQC = buildQueryContext('diabetes_filter', { diabetesSuitability: 'yes' }, null, false, intentResult.language || 'english');
      await saveAssistantResponse(chatSession, result.content, sessionId);
      return res.json({ sessionId, message: result.content, source: result.source, modelCalled: false, tokensUsed: 0, pagination: result.pagination, queryContext: diabetesQC });
    }

    if (intentResult.intent === 'item_price') {
      const result = await handleItemPrice(intentResult.candidateItemName, intentResult.language);
      conversationState.lastIntent = 'item_price';
      await saveAssistantResponse(chatSession, result.content, sessionId);
      return res.json({ sessionId, message: result.content, recommendations: null, source: 'mongodb', modelCalled: false, tokensUsed: 0 });
    }

    if (intentResult.intent === 'menu_query') {
      const lang = intentResult.language || 'english';
      const merged = mergeFilters(intentResult.filters, conversationState);

      if (SHOW_MORE_RE.test(message.trim()) && conversationState.menuQuery) {
        const prevQuery = conversationState.menuQuery;
        const result = await handleMenuQuery(
          merged, prevQuery.sortBy, prevQuery.broadQuery, lang,
          { limit: prevQuery.limit, offset: prevQuery.offset + prevQuery.limit }
        );
        conversationState.menuQuery = {
          filters: merged,
          sortBy: prevQuery.sortBy,
          broadQuery: prevQuery.broadQuery,
          language: lang,
          limit: prevQuery.limit,
          offset: prevQuery.offset + prevQuery.limit,
        };
        conversationState.lastRecommendedItemIds = (result.recommendations || []).map(r => r._id);
        conversationState.lastRecommendedItems = result.recommendations || [];
        conversationState.lastIntent = 'menu_query';
        const showMoreQueryContext = buildQueryContext('menu_query', merged, prevQuery.sortBy, prevQuery.broadQuery, lang);
        await saveAssistantResponse(chatSession, result.content, sessionId);
        return res.json({ sessionId, message: result.content, recommendations: result.recommendations, source: 'mongodb', modelCalled: false, tokensUsed: 0, pagination: result.pagination, queryContext: showMoreQueryContext });
      }

      const contextualMessage = buildContextualMessage(merged, conversationState);
      const disclaimers = buildDisclaimer(merged);

      const cacheKey = buildCacheKey({
        query: message.trim(),
        intent: intentResult.intent,
        filters: merged,
        sortBy: intentResult.sortBy,
        pagination: { limit: 10, offset: 0 },
        language: lang,
      });

      if (isCacheableIntent(intentResult.intent)) {
        const cached = await getCachedResponse(cacheKey);
        if (cached) {
          await trackEvent('cacheHits');
          const cachedRecs = (cached.recommendations || []).map((r) => ({
            _id: r._id, name: r.name, price: r.price, image: r.image,
            description: r.description, foodType: r.foodType, spiceLevel: r.spiceLevel,
            effectivePrice: r.effectivePrice || r.price,
            spiceLabel: r.spiceLabel,
            diabetesSuitability: r.diabetesSuitability,
            allergens: r.allergens || [],
            allergenInfo: r.allergenInfo,
            allergenWarning: r.allergenWarning,
            matchReason: r.matchReason,
            isAvailable: r.isAvailable !== false,
          }));
          conversationState.lastRecommendedItemIds = cachedRecs.map(r => r._id);
          conversationState.lastRecommendedItems = cachedRecs;
          conversationState.lastIntent = 'menu_query';
          if (cachedRecs.length > 0) {
            conversationState.menuQuery = {
              filters: merged,
              sortBy: intentResult.sortBy,
              broadQuery: intentResult.broadQuery,
              language: lang,
              limit: 10, offset: 0,
            };
          }
          const cachedQC = cached.queryContext || buildQueryContext('menu_query', merged, intentResult.sortBy, intentResult.broadQuery, lang);
          await saveAssistantResponse(chatSession, cached.message, sessionId);
          return res.json({ sessionId, message: cached.message, recommendations: cachedRecs.length > 0 ? cachedRecs : null, source: 'cache', modelCalled: false, tokensUsed: 0, pagination: cached.pagination, queryContext: cachedQC });
        }
      }

      const result = await handleMenuQuery(merged, intentResult.sortBy, intentResult.broadQuery, lang, { contextualMessage, disclaimers });

      if (isCacheableIntent(intentResult.intent)) {
        await setCachedResponse(cacheKey, intentResult.intent, result);
      }

      const recs = result.recommendations || [];
      conversationState.lastRecommendedItemIds = recs.map(r => r._id);
      conversationState.lastRecommendedItems = recs;
      conversationState.lastIntent = 'menu_query';
      if (recs.length > 0) {
        conversationState.menuQuery = {
          filters: merged,
          sortBy: intentResult.sortBy,
          broadQuery: intentResult.broadQuery,
          language: lang,
          limit: 10, offset: 0,
        };
      }
      conversationState.mergedFilters = merged;

      await trackEvent('mongodbResponses');
      await saveAssistantResponse(chatSession, result.content, sessionId);
      const queryContext = buildQueryContext('menu_query', merged, intentResult.sortBy, intentResult.broadQuery, lang);
      return res.json({ sessionId, message: result.content, recommendations: recs.length > 0 ? recs : null, source: 'mongodb', modelCalled: false, tokensUsed: 0, pagination: result.pagination, queryContext });
    }

    if (!intentResult.needsGroq) {
      const localResponse = getLocalResponse(intentResult.intent, intentResult.language);
      if (localResponse) {
        conversationState.lastIntent = intentResult.intent;
        await saveAssistantResponse(chatSession, localResponse, sessionId);
        await trackEvent('localResponses', { latencyMs: Date.now() - startTime });
        return res.json({ sessionId, message: localResponse, source: 'local', modelCalled: false, tokensUsed: 0 });
      }
    }

    if (intentResult.needsMongo && !intentResult.needsGroq) {
      const oldCacheKey = buildCacheKey({
        intent: intentResult.intent,
        foodType: intentResult.params?.foodType,
        maxPrice: intentResult.params?.maxPrice,
        minSpice: intentResult.params?.minSpice || intentResult.filters?.spiceLevel?.min,
        maxSpice: intentResult.params?.maxSpice || intentResult.filters?.spiceLevel?.max,
        categoryName: intentResult.params?.categoryName || intentResult.filters?.categoryName,
        mealType: intentResult.params?.mealType,
        excludeAllergens: intentResult.params?.excludeAllergens || intentResult.filters?.excludedAllergens,
      });

      if (isCacheableIntent(intentResult.intent)) {
        const cached = await getCachedResponse(oldCacheKey);
        if (cached) {
          await trackEvent('cacheHits');
          let responseContent = cached.message || '';
          const recommendations = (cached.recommendations || []).map((r) => ({
            _id: r._id, name: r.name, price: r.price, image: r.image,
            description: r.description, foodType: r.foodType, spiceLevel: r.spiceLevel,
          }));
          if (!responseContent || responseContent.length < 5) {
            const filtered = recommendations.slice(0, 5);
            const list = filtered.map(r => `${r.name} - ₹${r.price}`).join('\n');
            responseContent = `${intentResult.intent.replace(/_/g, ' ')}:\n\n${list}\n\nWould you like me to add any of these to your cart?`;
          }
          conversationState.lastRecommendedItemIds = recommendations.map(r => r._id);
          conversationState.lastRecommendedItems = recommendations;
          conversationState.lastIntent = intentResult.intent;
          await saveAssistantResponse(chatSession, responseContent, sessionId);
          return res.json({ sessionId, message: responseContent, recommendations: recommendations.length > 0 ? recommendations : null, source: 'cache', modelCalled: false, tokensUsed: 0 });
        }
      }

      try {
        const mongoResult = await handleMongoQuery(intentResult.intent, intentResult.params || {});

        if (isCacheableIntent(intentResult.intent)) {
          await setCachedResponse(oldCacheKey, intentResult.intent, mongoResult);
        }

        const recs = mongoResult.recommendations || [];
        conversationState.lastRecommendedItemIds = recs.map(r => r._id);
        conversationState.lastRecommendedItems = recs;
        conversationState.lastIntent = intentResult.intent;

        await trackEvent('mongodbResponses');
        await saveAssistantResponse(chatSession, mongoResult.content, sessionId);
        return res.json({ sessionId, message: mongoResult.content, recommendations: recs.length > 0 ? recs : null, source: 'mongodb', modelCalled: false, tokensUsed: 0 });
      } catch (mongoErr) {
        console.error('MONGO_QUERY_FAILED', { message: mongoErr.message, sessionId, intent: intentResult.intent });
      }
    }

    const quotaCheck = await checkQuota();
    if (!quotaCheck.allowed) {
      console.error('QUOTA_EXCEEDED', { sessionId });
      const msg = 'Would you like vegetarian, non-vegetarian, mild, spicy or budget-friendly food?';
      await saveAssistantResponse(chatSession, msg, sessionId);
      return res.json({ sessionId, message: msg, source: 'quota_fallback', modelCalled: false, tokensUsed: 0 });
    }

    if (circuitBreaker.isOpen()) {
      console.error('CIRCUIT_BREAKER_OPEN', { sessionId });
      const msg = 'Would you like vegetarian, non-vegetarian, mild, spicy or budget-friendly food?';
      await saveAssistantResponse(chatSession, msg, sessionId);
      return res.json({ sessionId, message: msg, source: 'circuit_breaker', modelCalled: false, tokensUsed: 0 });
    }

    let topItems = [];
    try {
      const { vectorSearch } = await import('../services/vectorSearch.js');
      const filters = buildFiltersFromPreferences(chatSession.customerPreferences || {});
      topItems = await vectorSearch(message.trim(), filters, 5);
    } catch (ragErr) {
      console.error('RAG_SEARCH_FAILED', { message: ragErr.message, sessionId });
    }

    let aiResponse;
    try {
      aiResponse = await handleChat(sessionId, message.trim(), {
        topItems,
        softLimited: quotaCheck.softLimited,
      });
    } catch (aiErr) {
      console.error('AI_HANDLE_FAILED', { message: aiErr.message, sessionId });
      aiResponse = {
        content: 'Would you like vegetarian, non-vegetarian, mild, spicy or budget-friendly food?',
        source: 'fallback',
        modelCalled: false,
        tokensUsed: 0,
      };
    }

    const recs = aiResponse.recommendations || [];
    conversationState.lastRecommendedItemIds = recs.map(r => r._id);
    conversationState.lastRecommendedItems = recs;
    conversationState.lastIntent = intentResult.intent;

    await saveAssistantResponse(chatSession, aiResponse.content, sessionId);

    res.json({
      sessionId,
      message: aiResponse.content,
      recommendations: recs.length > 0 ? recs : null,
      source: aiResponse.source,
      modelCalled: aiResponse.modelCalled,
      tokensUsed: aiResponse.tokensUsed,
    });
  } catch (err) {
    console.error('CHAT_REQUEST_FAILED', {
      name: err.name,
      message: err.message,
      sessionId: req.body?.sessionId,
      requestMessage: req.body?.message?.substring(0, 100),
      groqConfigured: Boolean(process.env.GROQ_API_KEY),
    });
    res.status(500).json({ error: err.message });
  }
});

async function handleMongoQuery(intent, params) {
  const { queryMenuItems } = await import('../services/menuQuery.js');
  const result = await queryMenuItemsWithFilters(
    {
      foodType: params.foodType,
      diabetesSuitability: intent === 'diabetes_filter' ? 'yes' : null,
      spiceLevel: params.minSpice != null ? { min: params.minSpice, max: null } : params.maxSpice != null ? { min: null, max: params.maxSpice } : null,
      maxPrice: params.maxPrice,
      excludedAllergens: params.excludeAllergens || [],
      categoryName: params.categoryName || null,
      isBestSeller: params.isBestSeller || null,
    },
    { limit: 10, offset: 0, sortBy: null }
  );

  const items = result.items;
  const recommendations = buildRecommendationsList(items, params, 'english');

  const headings = {
    veg_filter: 'Here are some available vegetarian options',
    non_veg_filter: 'Here are some available non-vegetarian dishes',
    spicy_filter: 'Here are some spicy dishes',
    mild_filter: 'Here are some mild options',
    budget_filter: `Here are some options under ₹${params.maxPrice}`,
    diabetes_filter: 'Here are some diabetes-friendly options',
    best_seller_filter: 'Here are some popular items from our menu',
    category_filter: `Here are some ${params.categoryName} options`,
  };

  const heading = headings[intent] || 'Here are some options';
  const list = items.slice(0, 5).map((i) => `${i.name} - ₹${i.discountPrice || i.price}`).join('\n');
  return {
    content: `${heading}:\n\n${list}\n\nWould you like me to add any of these to your cart?`,
    recommendations: recommendations.length > 0 ? recommendations : undefined,
    source: 'mongodb',
    modelCalled: false,
    tokensUsed: 0,
  };
}

router.get('/:sessionId/history', async (req, res) => {
  try {
    const chatSession = await ChatSession.findOne({ sessionId: req.params.sessionId });
    if (!chatOwnershipIsValid(chatSession, req)) {
      return res.status(404).json(GENERIC_CHAT_ACCESS_ERROR);
    }
    res.json({
      sessionId: chatSession.sessionId,
      messages: chatSession.messages,
      customerPreferences: chatSession.customerPreferences,
      createdAt: chatSession.createdAt,
      lastActivityAt: chatSession.lastActivityAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:sessionId/history', async (req, res) => {
  try {
    const chatSession = await ChatSession.findOne({ sessionId: req.params.sessionId });
    if (!chatOwnershipIsValid(chatSession, req)) {
      return res.status(404).json(GENERIC_CHAT_ACCESS_ERROR);
    }
    await PendingChatAction.updateMany(
      { chatSessionId: chatSession._id, status: 'pending' },
      { $set: { status: 'cancelled', cancelledAt: new Date() } }
    );
    chatSession.messages = [];
    chatSession.conversationState = {};
    chatSession.ownershipRevokedAt = new Date();
    chatSession.lastActivityAt = new Date();
    await chatSession.save();
    res.json({ message: 'Chat history cleared.', sessionId: chatSession.sessionId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

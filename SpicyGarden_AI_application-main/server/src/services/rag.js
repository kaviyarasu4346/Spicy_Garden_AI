import ChatSession from '../models/ChatSession.js';
import KioskSession from '../models/KioskSession.js';
import { vectorSearch } from './vectorSearch.js';
import { queryMenuItemsWithFilters } from './menuQuery.js';
import { buildPromptMenuContext } from './contextBuilder.js';
import { extractPreferences, buildFiltersFromPreferences } from '../utils/preferenceExtractor.js';

export async function searchMenu(query, filters = {}) {
  const result = await queryMenuItemsWithFilters(filters, {
    limit: 10,
    offset: 0,
    searchText: query,
  });
  return result.items;
}

export async function getContextForChat(sessionId, userMessage = '') {
  const context = {
    chatHistory: [],
    cart: [],
    customerPreferences: {},
    menuContext: '',
    topItems: [],
  };

  const chatSession = await ChatSession.findOne({ sessionId });
  if (chatSession) {
    context.chatHistory = chatSession.messages.slice(-20);
    context.customerPreferences = chatSession.customerPreferences || {};

    if (chatSession.cartId) {
      const kioskSession = await KioskSession.findById(chatSession.cartId);
      if (kioskSession && kioskSession.status === 'active') {
        context.cart = kioskSession.cart.map((item) => ({
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          customisations: item.customisations,
          spiceLevel: item.spiceLevel,
        }));
      }
    }
  }

  let prefs = { ...(context.customerPreferences || {}) };
  if (userMessage) {
    prefs = extractPreferences(userMessage, prefs);
  }

  if (chatSession) {
    chatSession.customerPreferences = prefs;
    await chatSession.save();
  }
  context.customerPreferences = prefs;

  const filters = buildFiltersFromPreferences(prefs);
  const query = userMessage || context.chatHistory.slice(-1).map((m) => m.content).join(' ') || '';

  let topItems = [];
  if (query) {
    topItems = await vectorSearch(query, filters, 5);
  }

  if (topItems.length === 0) {
    topItems = await vectorSearch('popular menu items best seller', filters, 5);
  }

  context.topItems = topItems;
  context.menuContext = buildPromptMenuContext(topItems);

  if (prefs.diabetes) {
    context.menuContext += '\n\nNOTE: This customer is diabetic. Only recommend items marked as diabetic-friendly. Avoid high-sugar and high-carb items.';
  }

  return context;
}

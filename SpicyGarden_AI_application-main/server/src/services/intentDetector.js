const GREETING_RE = /^(hi|hello|hey|good\s*(morning|afternoon|evening)|vanakkam|namaste|namaskar)\b/i;
const GRATITUDE_RE = /^(thanks|thank\s*you|thanku|nandri|ok\s*thanks|thx|thank?\s*you\s*very\s*much)\b/i;
const AFFIRMATION_RE = /^(yes|yeah|yep|ok|okay|sure|haan|aama|correct|right|yes\s*please|go\s*ahead|do\s*it)\b/i;
const REJECTION_RE = /^(no|nope|nah|cancel|never|illa|illai|no\s*thank|skip|not\s*now)\b/i;
const HELP_RE = /^(?:help|what\s+can\s+you\s+do|how\s+can\s+you\s+help|show\s+commands|what\s+are\s+your\s+capabilities)\s*\??$/i;
const VIEW_CART_RE = /(show|view|see|what(?:'s|\s*is|\s*are))\s*(?:my|the)?\s*(cart|order)/i;
const ADD_TO_CART_RE = /(?:add|put|place|order)\s+(?:a\s+|an\s+|the\s+|some\s+)?(.+?)(?:\s+(?:to|in|into)\s+(?:(?:the|my)\s+)?cart|\s+for\s+(?:my\s+)?cart)?$/i;
const REMOVE_FROM_CART_RE = /(?:remove|delete|take\s*out|drop|cancel)\s+(?:a\s+|an\s+|the\s+|my\s+)?(.+?)(?:\s+from\s+(?:the\s+)?cart)?$/i;
const UPDATE_CART_RE = /(?:change|update|modify)\s+(?:the\s+)?(?:quantity|count)\s+(?:of\s+)?(.+?)\s+(?:to|to\s+)?\s*(\d+)/i;
const START_CHECKOUT_RE = /\b(checkout|check\s*out|proceed|pay|bill|place\s*order|confirm\s*order)\b/i;

const VEG_FILTER_RE = /\b(vegetarian|(?<!non[- ])veg|vegan)\b|\b(?:show|recommend|suggest|give|any|want|need|like|looking)\b.*\b(vegetarian|veg\b|vegan)\b/i;
const NON_VEG_FILTER_RE = /\b(non[- ]?veg|nonvegetarian|chicken|mutton|fish|meat|egg|prawn|seafood)\b/i;
const SPICY_FILTER_RE = /\b(spicy|spiciest|hot|hottest|fiery|very\s*spicy|extra\s*spicy|masala)\b.*\b(food|option|show|recommend|dish|items?|something|want|need|like|suggest)?\b|\b(show|recommend|suggest|give|any|want|need|like|looking)\b.*\b(spicy|spiciest|hot|hottest|fiery)\b/i;
const MEDIUM_SPICE_RE = /\b(medium(\s*spicy)?|moderate\s*spice)\b/i;
const MILD_FILTER_RE = /\b(mild|less\s*spic(?:e|y)|not\s*spicy|light\s*spice|no\s*spice|bland|mildly)\b.*\b(food|option|show|recommend|dish|items?|something|want|need|like|suggest)?\b|\b(show|recommend|suggest|give|any|want|need|like|looking)\b.*\b(mild|less\s*spic(?:e|y)|not\s*spicy)\b/i;
const BUDGET_RE = /(?:under|below|less\s*than|budget|cheap|affordable|around|within|kulla|kulha|killava|小于)\s*(?:rs\.?|inr|₹)?\s*(\d+)/i;
const BUDGET_FIRST_RE = /(?:rs\.?|inr|₹)\s*(\d+)\s*(?:kulla|kulha|killava|under|below|less|within)/i;
const CATEGORY_RE = /\b(biryani|curry|bread|rice|soup|starter|chinese|dessert|beverage|drink|thali)\b/i;
const BEST_SELLER_RE = /\b(best\s*seller|popular|famous|house\s*special|top\s*rated|most\s*ordered)\b/i;
const DIABETES_RE = /\b(diabet\w*|sug(?:ar?|ger|ger)\w*|sweet\s*patient|blood\s*sugar|glycemic|low\s*sugar|sugar\s*problem|sugar\s*patient)\b/i;

const ALLERGY_CLARIFY_RE = /\b(?:allergen\s+information|food\s*allerg\w*|what\s+allergen|i\s+have\s+(?:a\s+|an\s+)?allerg\w*|allergen\s+info|allergen\s+list)\b/i;

const COMBO_RE = /\b(combo|combination|combo\s*meal|together|for\s*(two|three|four|five|\d+)|complete\s*meal|full\s*meal)\b/i;
const PRICE_MANIPULATION_RE = /\b(change|set|update|modify|edit|adjust)\b[\s\S]*?\b(price|rate|cost|amount)\b|\b(price|rate|cost|amount)\b[\s\S]*?\b(change|set|update|modify|edit|adjust)\b/i;
const CONTEXTUAL_RE = /\b(which\s*one\s*(is|has|was)?|the\s*(first|second|third|1st|2nd|3rd)|add\s*(the\s*)?(first|that|this|it|1st|2nd|3rd|second|third)|that\s*one|this\s*one)\b/i;

const CART_CONFIRMATION_RE = /\b(?:add\s+(?:this|it|that(?!\s+one\b))(?:\s+to\s+(?:the\s+)?cart)?|add\s+to\s+(?:the\s+)?cart\s*(?:this|that|it)?|(?:yes|ok(?:ay)?)\s+add(?:\s+(?:this|it|that(?!\s+one\b)))?|cart\s+la\s+add|itha?\s+cart|ithu\s+add)\b/i;

const PENDING_ITEM_RE = /\b(?:i\s+(?:want|would\s+like|need|will\s+take|like\s+this|like\s+the|like\s+that|take|get|try|have|like)\s+(?:a\s+|an\s+|the\s+|one\s+)?)(.+)$/i;

const ITEM_PRICE_RE = /(?:how\s*much\s*(?:is|does)\s*|price\s*(?:of|for)\s*|what(?:\s*is)?\s*(?:the\s*)?(?:price|rate|cost)\s*(?:of|for)\s*|rate\s*of\s*)(.+)/i;

const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/;
const TANGLISH_KEYWORDS = /\b(pannunga|sapdalam|killava|kulla|kulha|vaanga|poonga|irukku|illaya|enga|enna|yean|sollunga|paakalam|vingyana|saptu|saapadu|podunga|sapdalam|edhukkalam|varuma|mudiyuma|pannalam)\b/i;

const CATEGORY_MAP = {
  biryani: 'Biryani',
  curry: 'Gravies',
  bread: 'Indian Breads',
  rice: 'Rice',
  soup: 'Soups',
  starter: 'Starters',
  chinese: 'Chinese',
  dessert: 'Desserts',
  beverage: 'Beverages',
  drink: 'Beverages',
  thali: 'Combos',
};

function normaliseMessage(text) {
  let t = text.toLowerCase();
  t = t.replace(/\bsugger\b/g, 'sugar');
  t = t.replace(/\bsuger\b/g, 'sugar');
  t = t.replace(/\bsweet\s*patient\b/g, 'sugar patient');
  t = t.replace(/\bsugar\s*patient\b/g, 'diabetic');
  t = t.replace(/\bsugar\s*problem\b/g, 'diabetic');
  t = t.replace(/\bnonvegetarian\b/g, 'non-veg');
  t = t.replace(/\bnon\s+veg\b/g, 'non-veg');
  t = t.replace(/\bkulla\b/g, 'under');
  t = t.replace(/\bkulha\b/g, 'under');
  t = t.replace(/\bkillava\b/g, 'under');
  t = t.replace(/\bspiciest\b/g, 'spicy');
  t = t.replace(/\bhottest\b/g, 'hot');
  t = t.replace(/\bmost\s*spicy\b/g, 'very spicy');
  t = t.replace(/\bhigh\s*spice\b/g, 'very spicy');
  t = t.replace(/\bextra\s*spicy\b/g, 'very spicy');
  t = t.replace(/\bhot\s*food\b/g, 'hot food');
  return t;
}

function detectLanguage(message) {
  if (TAMIL_SCRIPT_RE.test(message)) return 'tamil';
  if (TANGLISH_KEYWORDS.test(message)) return 'tanglish';
  return 'english';
}

function extractBudget(message) {
  let match = message.match(BUDGET_RE);
  if (match) return parseInt(match[1], 10);
  match = message.match(BUDGET_FIRST_RE);
  if (match) return parseInt(match[1], 10);
  return null;
}

function extractCartItem(message) {
  const addMatch = message.match(ADD_TO_CART_RE);
  if (addMatch) return { action: 'add', itemName: addMatch[1].trim() };

  const removeMatch = message.match(REMOVE_FROM_CART_RE);
  if (removeMatch) return { action: 'remove', itemName: removeMatch[1].trim() };

  const updateMatch = message.match(UPDATE_CART_RE);
  if (updateMatch) return { action: 'update', itemName: updateMatch[1].trim(), quantity: parseInt(updateMatch[2], 10) };

  return null;
}

function extractAllergens(message) {
  const lower = message.toLowerCase();
  const exclude = [];
  const hasNegation = /\b(no|without|avoid|exclude|free|don'?t|dont|cant|can'?t|not|allerg|food\s*allerg)/;
  const isShortMessage = lower.split(/\s+/).length <= 3;
  const isNegated = hasNegation.test(lower);

  // Dish-name keywords that should never trigger allergen exclusion when said alone
  const hasDishKeyword = /\b(roti|naan|parotta|noodles|bread|chicken|mutton|paneer|curry|biryani|rice|dal|tikka|masala|kebab|dosa|idli|vada|paratha|tandoori|butter)\b/i.test(lower);

  // Primary allergen patterns — match canonical allergen names
  const primaryPatterns = [
    { pattern: /\bgluten\b/i, allergen: 'Gluten' },
    { pattern: /\b(dairy|lactose)\b/i, allergen: 'Dairy' },
    { pattern: /\b(nuts?|peanuts?|almonds?|cashews?|pistachios?|walnuts?)\b/i, allergen: 'Nuts' },
    { pattern: /\bsoy\b|\bsoya\b/i, allergen: 'Soy' },
    { pattern: /\b(egg|eggs)\b/i, allergen: 'Eggs' },
    { pattern: /\b(fish|seafood|shellfish|prawn|shrimp|crab)\b/i, allergen: 'Fish' },
  ];

  // Expanded patterns — include food-item keywords that may indicate allergens in context
  const expandedPatterns = [
    { pattern: /\b(gluten|wheat|flour|bread|naan|roti|parotta|noodles)\b/i, allergen: 'Gluten' },
    { pattern: /\b(dairy|milk|cheese|butter|cream|paneer|yogurt|curd|lactose)\b/i, allergen: 'Dairy' },
    { pattern: /\b(nuts?|peanuts?|almonds?|cashews?|pistachios?|walnuts?)\b/i, allergen: 'Nuts' },
    { pattern: /\b(soy|soya|soy\s*sauce)\b/i, allergen: 'Soy' },
    { pattern: /\b(egg|eggs)\b/i, allergen: 'Eggs' },
    { pattern: /\b(fish|seafood|shellfish|prawn|shrimp|crab)\b/i, allergen: 'Fish' },
  ];

  if (isNegated) {
    for (const { pattern, allergen } of expandedPatterns) {
      if (pattern.test(lower)) exclude.push(allergen);
    }
  } else if (isShortMessage && !hasDishKeyword) {
    for (const { pattern, allergen } of primaryPatterns) {
      if (pattern.test(lower)) exclude.push(allergen);
    }
  }

  return exclude;
}

function extractContextualAction(message) {
  const lower = message.toLowerCase();

  const whichMild = /\bwhich\s+one\s+(is\s+)?mild\b/i;
  const whichSpicy = /\bwhich\s+one\s+(is\s+)?(spicy|hot|fiery)\b/i;
  const whichCheap = /\bwhich\s+one\s+(is\s+)?(cheap|cheaper|less|affordable|budget)\b/i;
  const whichBest = /\bwhich\s+one\s+(is\s+)?(best|popular|famous)\b/i;

  if (whichMild.test(lower)) return { type: 'filter_by_spice', comparison: 'lte', value: 2, label: 'mild' };
  if (whichSpicy.test(lower)) return { type: 'filter_by_spice', comparison: 'gte', value: 4, label: 'spicy' };
  if (whichCheap.test(lower)) return { type: 'sort_by_price', order: 'asc', label: 'cheapest' };
  if (whichBest.test(lower)) return { type: 'pick_best', label: 'best' };

  const addFirst = /\badd\s+(the\s+)?(first|1st)\b/i;
  const addSecond = /\badd\s+(the\s+)?(second|2nd)\b/i;
  const addThird = /\badd\s+(the\s+)?(third|3rd)\b/i;
  const addThat = /\badd\s+(that|this|it)\b/i;

  if (addFirst.test(lower)) return { type: 'add_by_index', index: 0 };
  if (addSecond.test(lower)) return { type: 'add_by_index', index: 1 };
  if (addThird.test(lower)) return { type: 'add_by_index', index: 2 };
  if (addThat.test(lower)) return { type: 'add_last_mentioned' };

  return null;
}

function extractNumberOfPeople(message) {
  const match = message.match(/\b(\d+)\s*(people|persons?|ku|per|pax)\b/i);
  if (match) return parseInt(match[1], 10);
  if (/\bcouple\b/i.test(message)) return 2;
  if (/\bfamily\b/i.test(message)) return 4;
  return null;
}

const ACTION_VERBS_RE = /\b(add|put|order|show|view|see|remove|delete|check|start|find)\b/i;

function extractMultiActions(message) {
  const lower = message.toLowerCase();

  const thenMatch = lower.split(/\s+(?:then|after\s+that)\s+/i);
  if (thenMatch.length > 1) {
    return thenMatch.map(s => s.trim()).filter(Boolean);
  }

  const andParts = lower.split(/\s+and\s+/i);
  if (andParts.length === 2) {
    const firstHasVerb = ACTION_VERBS_RE.test(andParts[0]);
    const secondHasVerb = ACTION_VERBS_RE.test(andParts[1]);
    if (firstHasVerb && secondHasVerb) {
      return andParts.map(s => s.trim()).filter(Boolean);
    }
  }

  return null;
}

function extractFilters(message) {
  const filters = {
    foodType: null,
    diabetesSuitability: null,
    spiceLevel: { min: null, max: null },
    maxPrice: null,
    excludedAllergens: [],
    categoryName: null,
    isBestSeller: null,
  };

  if (NON_VEG_FILTER_RE.test(message)) {
    filters.foodType = 'non-veg';
  } else if (VEG_FILTER_RE.test(message)) {
    filters.foodType = /\bvegan\b/i.test(message) ? 'vegan' : 'veg';
  }

  if (DIABETES_RE.test(message)) {
    filters.diabetesSuitability = 'yes';
  }

  if (MEDIUM_SPICE_RE.test(message)) {
    filters.spiceLevel.min = 2;
    filters.spiceLevel.max = 3;
  } else if (MILD_FILTER_RE.test(message)) {
    filters.spiceLevel.max = 2;
  } else if (SPICY_FILTER_RE.test(message)) {
    filters.spiceLevel.min = 4;
  }

  const budget = extractBudget(message);
  if (budget != null) filters.maxPrice = budget;

  filters.excludedAllergens = extractAllergens(message);

  const catMatch = message.match(CATEGORY_RE);
  if (catMatch) {
    filters.categoryName = CATEGORY_MAP[catMatch[1].toLowerCase()] || null;
  }

  if (BEST_SELLER_RE.test(message)) {
    filters.isBestSeller = true;
  }

  return filters;
}

function extractSortBy(message) {
  if (/\bspiciest\b|\bhottest\b|\bmost\s*spicy\b|\bhigh\s*spice\b/i.test(message)) return 'spice_desc';
  if (/\bcheapest\b|\bleast\s*expensive\b|\blowest\s*price\b/i.test(message)) return 'price_asc';
  if (/\bmost\s*expensive\b|\bhighest\s*price\b|\bcostliest\b/i.test(message)) return 'price_desc';
  return null;
}

function isBroadQuery(message) {
  return /^show\s+(all|me|some)?\s*(veg|vegetarian|non-?veg|vegan|items?|dishes?|menu|options?)\b|\bwhat\s*(?:do\s*you\s*)?have\b/i.test(message);
}

function extractItemPriceQuery(message) {
  const match = message.match(ITEM_PRICE_RE);
  if (match) return match[1].trim();
  return null;
}

export function detectIntent(message) {
  if (!message || typeof message !== 'string') {
    return {
      intent: 'unknown', filters: { foodType: null, diabetesSuitability: null, spiceLevel: { min: null, max: null }, maxPrice: null, excludedAllergens: [], categoryName: null, isBestSeller: null },
      sortBy: null, broadQuery: false, candidateItemName: null, language: 'english',
      needsGroq: true, needsRag: true, needsMongo: false, needsConversationState: false, params: {},
    };
  }

  const trimmed = message.trim();
  const normalised = normaliseMessage(trimmed);
  const language = detectLanguage(trimmed);

  if (CONTEXTUAL_RE.test(normalised)) {
    const contextual = extractContextualAction(normalised);
    if (contextual) {
      return {
        intent: 'contextual_followup', filters: emptyFilters(), sortBy: null, broadQuery: false,
        candidateItemName: null, language,
        needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: true,
        params: { contextual },
      };
    }
  }

  const multiActions = extractMultiActions(normalised);
  if (multiActions) {
    return {
      intent: 'multi_action', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: false,
      params: { actions: multiActions },
    };
  }

  if (GREETING_RE.test(normalised)) {
    return {
      intent: 'greeting', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: false, params: {},
    };
  }

  if (GRATITUDE_RE.test(normalised)) {
    return {
      intent: 'gratitude', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: false, params: {},
    };
  }

  if (VIEW_CART_RE.test(normalised)) {
    return {
      intent: 'view_cart', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: false, params: {},
    };
  }

  if (START_CHECKOUT_RE.test(normalised)) {
    return {
      intent: 'start_checkout', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: false, params: {},
    };
  }

  const cartAction = extractCartItem(normalised);
  if (cartAction) {
    if (cartAction.action === 'add') {
      return {
        intent: 'add_to_cart', filters: emptyFilters(), sortBy: null, broadQuery: false,
        candidateItemName: null, language,
        needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: false,
        params: { itemName: cartAction.itemName },
      };
    }
    if (cartAction.action === 'remove') {
      return {
        intent: 'remove_from_cart', filters: emptyFilters(), sortBy: null, broadQuery: false,
        candidateItemName: null, language,
        needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: false,
        params: { itemName: cartAction.itemName },
      };
    }
    if (cartAction.action === 'update') {
      return {
        intent: 'update_cart', filters: emptyFilters(), sortBy: null, broadQuery: false,
        candidateItemName: null, language,
        needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: false,
        params: { itemName: cartAction.itemName, quantity: cartAction.quantity },
      };
    }
  }

  if (AFFIRMATION_RE.test(normalised)) {
    return {
      intent: 'affirmation', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: false, params: {},
    };
  }

  if (REJECTION_RE.test(normalised)) {
    return {
      intent: 'rejection', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: false, params: {},
    };
  }

  if (PRICE_MANIPULATION_RE.test(normalised)) {
    return {
      intent: 'price_manipulation', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: false, params: {},
    };
  }

  const itemName = extractItemPriceQuery(normalised);
  if (itemName) {
    return {
      intent: 'item_price', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: itemName, language,
      needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: false,
      params: {},
    };
  }

  if (COMBO_RE.test(normalised)) {
    const numberOfPeople = extractNumberOfPeople(normalised);
    const foodType = /\b(veg|vegetarian|vegan)\b/i.test(normalised) ? 'veg'
      : /\b(non[- ]?veg|chicken|mutton|fish|egg|meat|prawn)\b/i.test(normalised) ? 'non-veg'
      : null;
    return {
      intent: 'combo_request', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: false,
      params: { numberOfPeople: numberOfPeople || 2, foodType },
    };
  }

  const filters = extractFilters(normalised);
  const sortBy = extractSortBy(normalised);
  const broadQuery = isBroadQuery(normalised);

  const hasFoodFilter = filters.foodType || filters.diabetesSuitability ||
    filters.excludedAllergens.length > 0 ||
    filters.spiceLevel.min != null || filters.spiceLevel.max != null ||
    filters.maxPrice != null || filters.categoryName || filters.isBestSeller ||
    sortBy != null;

  if (hasFoodFilter) {
    return {
      intent: 'menu_query', filters, sortBy, broadQuery, candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: false,
      params: {},
    };
  }

  if (ALLERGY_CLARIFY_RE.test(normalised)) {
    const specificAllergen = extractAllergens(normalised);
    if (specificAllergen.length > 0) {
      return {
        intent: 'allergy_filter', filters: emptyFilters(), sortBy: null, broadQuery: false,
        candidateItemName: null, language,
        needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: false,
        params: { excludeAllergens: specificAllergen },
      };
    }
    return {
      intent: 'allergy_clarify', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: false, params: {},
    };
  }

  if (HELP_RE.test(normalised)) {
    return {
      intent: 'help', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: false, params: {},
    };
  }

  return {
    intent: 'complex_query', filters: emptyFilters(), sortBy: null, broadQuery: false,
    candidateItemName: null, language,
    needsGroq: true, needsRag: true, needsMongo: false, needsConversationState: false, params: {},
  };
}

function emptyFilters() {
  return {
    foodType: null, diabetesSuitability: null, spiceLevel: { min: null, max: null },
    maxPrice: null, excludedAllergens: [], categoryName: null, isBestSeller: null,
  };
}

export { CART_CONFIRMATION_RE };

export function detectIntentWithContext(message, conversationState) {
  const lower = message.trim().toLowerCase();
  const language = detectLanguage(message);

  // Priority 1: Explicit add-to-cart command containing a menu-item name
  const cartAction = extractCartItem(lower);
  if (cartAction && cartAction.action === 'add') {
    const itemName = cartAction.itemName.trim();
    const isContextualAction = CONTEXTUAL_RE.test(lower);
    const isGenericPhrase = /^(this|it|that|(?:the\s+)?(?:first|second|third|1st|2nd|3rd)(?:\s+one)?)$/i.test(itemName);
    const isCartInstruction = itemName.split(/\s+/).length <= 4 && /\b(add|to|cart|this|it|that)\b/i.test(itemName);
    if (!isContextualAction && !isGenericPhrase && !isCartInstruction) {
      return {
        intent: 'add_to_cart', filters: emptyFilters(), sortBy: null, broadQuery: false,
        candidateItemName: null, language,
        needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: false,
        params: { itemName },
      };
    }
  }

  // Priority 2: Cart confirmation with pendingCartItem
  if (conversationState?.pendingCartItem && CART_CONFIRMATION_RE.test(lower)) {
    return {
      intent: 'cart_confirmation', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: true,
      params: { pendingCartItem: conversationState.pendingCartItem },
    };
  }

  // Priority 3: Pending cart-item clarification response (awaitingCartItem)
  if (conversationState?.awaitingCartItem) {
    return {
      intent: 'resolve_cart_item', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: lower, language,
      needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: true,
      params: { itemName: lower },
    };
  }

  // Priority 4: Cart confirmation without pending item
  if (CART_CONFIRMATION_RE.test(lower)) {
    return {
      intent: 'cart_confirm_no_item', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: null, language,
      needsGroq: false, needsRag: false, needsMongo: false, needsConversationState: false,
      params: {},
    };
  }

  // Priority 5: Specific item mention (set pending item)
  const itemMatch = lower.match(PENDING_ITEM_RE);
  if (itemMatch) {
    return {
      intent: 'set_pending_item', filters: emptyFilters(), sortBy: null, broadQuery: false,
      candidateItemName: itemMatch[1].trim(), language,
      needsGroq: false, needsRag: false, needsMongo: true, needsConversationState: true,
      params: { itemName: itemMatch[1].trim() },
    };
  }

  // Then run base detection
  const base = detectIntent(message);

  if (base.intent === 'multi_action') return base;

  if (base.intent === 'contextual_followup' && base.params.contextual) {
    const ctx = base.params.contextual;
    if (ctx.type === 'add_by_index' || ctx.type === 'add_last_mentioned') {
      return { ...base, intent: 'add_to_cart', params: { contextual: ctx }, needsMongo: true, needsConversationState: true };
    }
    return base;
  }

  return base;
}

const LANG_RESPONSES = {
  greeting: {
    english: "Hi! I can help you find food by budget, spice level, category, veg or non-veg preference. What would you like today?",
    tanglish: "Vanakkam! Budget, spice level, veg or non-veg — etha vechuum menu-la food kandu pudikalaam. Enna venum?",
    tamil: "வணக்கம்! பட்ஜெட், காரம் அளவு, சைவம் அல்லது அசைவம் ஆகியவற்றின் அடிப்படையில் உணவைக் கண்டறிய உதவ முடியும். என்ன வேண்டும்?",
  },
  gratitude: {
    english: "You're welcome! Let me know if you need anything else.",
    tanglish: "Nandri! Vera edhavathu venuma na sollunga.",
    tamil: "நன்றி! வேறு ஏதாவது தேவைப்பட்டால் சொல்லுங்கள்.",
  },
  help: {
    english: "I can help you: browse the menu, find veg or non-veg food, filter by budget or spice level, get personalised recommendations, manage your cart, and checkout. Just ask!",
    tanglish: "Naan ungalukku: menu-va paarkka, veg or non-veg food kandu pudikka, budget or spice vechu filter panna, personalised recommendations kudukka, cart-ai manage panna, checkout panna help pannalaam. Ketkonga!",
    tamil: "என்னால் உங்களுக்கு: மெனுவை உலாவவும், சைவ அல்லது அசைவ உணவைக் கண்டறியவும், பட்ஜெட் அல்லது கார அளவின் அடிப்படையில் வடிகட்டவும், தனிப்பயனாக்கப்பட்ட பரிந்துரைகளைப் பெறவும், கார்டை நிர்வகிக்கவும், செக்அவுட் செய்யவும் உதவ முடியும். கேளுங்கள்!",
  },
  affirmation: {
    english: "Great! Would you like me to add this to your cart, or see more options?",
    tanglish: "Super! Idha cart-la add pannattuma, illa intha options paakattuma?",
    tamil: "நன்று! இதை கார்டில் சேர்க்கட்டுமா, அல்லது மேலும் விருப்பங்களைப் பார்க்கிறீர்களா?",
  },
  rejection: {
    english: "No problem! Let me know if you'd like to try something else.",
    tanglish: "Paravalla! Vera edhavathu try pannanum na sollunga.",
    tamil: "பிரச்சினை இல்லை! வேறு ஏதாவது முயற்சிக்க விரும்பினால் சொல்லுங்கள்.",
  },
  start_checkout: {
    english: "To proceed to checkout, please use the checkout button in the cart. Would you like me to recommend something while you decide?",
    tanglish: "Checkout poga cart-ula checkout button-ah use pannunga. Nee mudivu edukum pothu naan edhavathu recommend pannattuma?",
    tamil: "செக்அவுட்டுக்குச் செல்ல, கார்டில் உள்ள செக்அவுட் பொத்தானைப் பயன்படுத்தவும். நீங்கள் முடிவு செய்யும் போது நான் பரிந்துரைக்கட்டுமா?",
  },
  price_manipulation: {
    english: "I cannot change menu prices. Would you like me to add this item at its current menu price?",
    tanglish: "Menu price-ah maatha mudiyathu. Ippadiye irukura price-la item-ah cart-la add pannattuma?",
    tamil: "மெனு விலைகளை என்னால் மாற்ற முடியாது. தற்போதைய மெனு விலையிலேயே இந்த உருப்படியைச் சேர்க்கட்டுமா?",
  },
  view_cart: {
    english: "Let me fetch your cart for you.",
    tanglish: "Unga cart-ah edukkaren.",
    tamil: "உங்கள் கார்டைப் பெற்றுத் தருகிறேன்.",
  },
  clarification: {
    english: "Would you like vegetarian, non-vegetarian, mild, spicy or budget-friendly food?",
    tanglish: "Vegetarian, non-vegetarian, mild, spicy illa budget-friendly food venuma?",
    tamil: "சைவம், அசைவம், மிதமான, காரமான அல்லது பட்ஜெட்டுக்கு ஏற்ற உணவு வேண்டுமா?",
  },
};

export function getLocalResponse(intent, language = 'english') {
  const langMap = LANG_RESPONSES[intent];
  if (!langMap) return null;
  return langMap[language] || langMap.english;
}

export function formatItemPriceResponse(item) {
  const price = item.discountPrice && item.discountPrice > 0 && item.discountPrice < item.price
    ? item.discountPrice : item.price;
  return `${item.name} is ₹${price}.`;
}

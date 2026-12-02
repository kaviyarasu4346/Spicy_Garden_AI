const FOOD_TYPE_KEYWORDS = {
  vegan: ['vegan', 'plant based', 'plant-based', 'no dairy', 'no milk'],
  'non-veg': ['non-veg', 'non-veg', 'nonvegetarian', 'chicken', 'mutton', 'fish', 'egg', 'meat', 'prawn', 'seafood'],
  veg: ['veg', 'vegetarian', 'paneer', 'dal', 'veggies', 'plant'],
};

const SPICE_KEYWORDS = {
  mild: ['mild', 'less spice', 'less spicy', 'not spicy', 'light spice', 'no spice', 'bland', 'mildly'],
  medium: ['medium', 'normal spice', 'moderate spice', 'medium spicy'],
  hot: ['spicy', 'hot', 'very spicy', 'extra spicy', 'more spice', 'spiciest', 'fiery'],
};

const DIABETES_KEYWORDS = ['diabetic', 'diabetes', 'sugar', 'suger', 'sugger', 'blood sugar', 'glycemic', 'low sugar', 'sweet patient', 'sugar patient', 'sugar problem'];

const MEAL_TYPE_KEYWORDS = {
  breakfast: ['breakfast', 'morning', 'early meal'],
  lunch: ['lunch', 'afternoon', 'midday'],
  dinner: ['dinner', 'evening', 'night', 'late meal'],
  snack: ['snack', 'quick bite', 'small', 'light bite', 'finger food', 'appetizer', 'starter'],
  dessert: ['dessert', 'sweet', 'sugar', 'after meal', 'end of meal'],
  beverage: ['drink', 'beverage', 'juice', 'cold drink', 'hot drink'],
};

const ALLERGEN_KEYWORDS = {
  Dairy: ['dairy', 'milk', 'cheese', 'butter', 'cream', 'paneer', 'yogurt', 'curd'],
  Gluten: ['gluten', 'wheat', 'flour', 'bread', 'naan', 'roti', 'parotta', 'noodles'],
  Nuts: ['nuts', 'peanut', 'almond', 'cashew', 'pistachio', 'walnut'],
  Soy: ['soy', 'soya', 'soy sauce'],
  Eggs: ['egg', 'eggs'],
  Fish: ['fish', 'seafood'],
  Shellfish: ['prawn', 'shrimp', 'crab'],
};

function normaliseMessage(text) {
  let t = text.toLowerCase();
  t = t.replace(/\bsugger\b/g, 'sugar');
  t = t.replace(/\bsuger\b/g, 'sugar');
  t = t.replace(/\bsweet\s*patient\b/g, 'diabetic');
  t = t.replace(/\bsugar\s*patient\b/g, 'diabetic');
  t = t.replace(/\bsugar\s*problem\b/g, 'diabetic');
  t = t.replace(/\bnonvegetarian\b/g, 'non-veg');
  t = t.replace(/\bnon\s+veg\b/g, 'non-veg');
  t = t.replace(/\bkulla\b/g, 'under');
  t = t.replace(/\bkulha\b/g, 'under');
  t = t.replace(/\bkillava\b/g, 'under');
  return t;
}

export function extractPreferences(message, existing = {}) {
  const lower = normaliseMessage(message);
  const prefs = { ...existing };

  const clearFoodType = /\b(?:no|clear|remove|reset)\s+(?:my\s+)?(?:food\s*type|diet(?:ary)?|veg(?:etarian)?|non-?veg|vegan)\s*(?:preference)?\b|\bnot\s+(?:vegetarian|vegan)\b/i.test(lower);
  const clearSpice = /\b(?:no|clear|remove|reset)\s+(?:my\s+)?spice\s*(?:level|preference)?\b/i.test(lower);
  const clearBudget = /\b(?:no|clear|remove|reset)\s+(?:my\s+)?budget(?:\s+limit)?\b/i.test(lower);
  const clearDiabetes = /\bnot\s+diabetic\b|\bdo\s+not\s+have\s+diabetes\b|\b(?:clear|remove|reset)\s+(?:my\s+)?diabet(?:es|ic)\s*(?:preference)?\b/i.test(lower);
  const clearAllAllergies = /\b(?:clear|remove|reset|no)\s+(?:all\s+|my\s+)?allerg(?:y|ies)\b/i.test(lower);

  if (clearFoodType) delete prefs.foodType;
  if (clearSpice) {
    delete prefs.spiceLevel;
    delete prefs.spiceSort;
  }
  if (clearBudget) delete prefs.budget;
  if (clearDiabetes) prefs.diabetes = false;

  if (!clearFoodType) {
    for (const [type, keywords] of Object.entries(FOOD_TYPE_KEYWORDS)) {
      if (keywords.some((kw) => lower.includes(kw))) {
        prefs.foodType = type;
        break;
      }
    }
  }

  if (!clearSpice) {
    for (const [level, keywords] of Object.entries(SPICE_KEYWORDS)) {
      if (keywords.some((kw) => lower.includes(kw))) {
        if (level === 'mild') prefs.spiceLevel = 1;
        else if (level === 'medium') prefs.spiceLevel = 3;
        else prefs.spiceLevel = 5;
        break;
      }
    }
  }

  if (!clearSpice && /\bspiciest\b|\bhottest\b|\bmost\s*spicy\b|\bhigh\s*spice\b/i.test(lower)) {
    prefs.spiceLevel = 5;
    prefs.spiceSort = 'spice_desc';
  }

  let budgetMatch = null;
  if (!clearBudget) {
    budgetMatch = lower.match(/(?:under|below|less\s*than|max|budget|around|within|kulla|kulha|killava)\s*(?:rs\.?|inr|₹)?\s*(\d+)/);
    if (!budgetMatch) {
      budgetMatch = lower.match(/(?:rs\.?|inr|₹)\s*(\d+)\s*(?:kulla|kulha|killava|under|below|less|within)/);
    }
    if (budgetMatch) prefs.budget = parseInt(budgetMatch[1], 10);
  }

  const allergies = new Set(clearAllAllergies ? [] : (prefs.allergies || []));
  for (const [allergen, keywords] of Object.entries(ALLERGEN_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      const clearNamedAllergen = new RegExp(
        `\\b(?:remove|clear|reset|not\\s+allergic\\s+to)\\b[^.]*\\b${keywords[0]}\\b`,
        'i'
      ).test(lower);
      if (clearNamedAllergen) {
        allergies.delete(allergen);
      } else if (!clearAllAllergies && (lower.includes(`no ${keywords[0]}`) || lower.includes(`without ${keywords[0]}`) || lower.includes('allergic'))) {
        allergies.add(allergen);
      }
    }
  }
  prefs.allergies = [...allergies];

  if (!clearDiabetes && DIABETES_KEYWORDS.some((kw) => lower.includes(kw))) {
    prefs.diabetes = true;
  }

  for (const [mealType, keywords] of Object.entries(MEAL_TYPE_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      prefs.mealType = mealType;
      break;
    }
  }

  const peopleMatch = lower.match(/(?:for|party\s*of|group\s*of|couple|family|people|persons?|ku|per|pax)\s*(\d+)/);
  if (peopleMatch) {
    prefs.numberOfPeople = parseInt(peopleMatch[1], 10);
  }
  if (!prefs.numberOfPeople && /\bcouple\b/i.test(lower)) {
    prefs.numberOfPeople = 2;
  }
  if (!prefs.numberOfPeople && /\bfamily\b/i.test(lower)) {
    prefs.numberOfPeople = 4;
  }

  return prefs;
}

export function buildFiltersFromPreferences(prefs) {
  const filters = {};

  if (prefs.foodType) {
    filters.foodType = prefs.foodType;
  }

  if (prefs.budget) {
    filters.maxPrice = prefs.budget;
  }

  if (prefs.allergies && prefs.allergies.length > 0) {
    filters.excludeAllergens = prefs.allergies;
  }

  if (prefs.diabetes) {
    filters.diabetesSuitability = 'yes';
  }

  if (prefs.spiceLevel) {
    filters.spiceLevel = { min: null, max: prefs.spiceLevel };
  }

  return filters;
}

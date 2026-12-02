import { getEffectivePrice, checkMissingAllergenInfo } from './menuQuery.js';

const SPICE_LABELS = {
  0: 'Non-spicy',
  1: 'Very mild',
  2: 'Mild',
  3: 'Medium spicy',
  4: 'Spicy',
  5: 'Extremely spicy',
};

export function getSpiceLabel(level) {
  return SPICE_LABELS[level] || 'Non-spicy';
}

export function formatAllergenInformation(item) {
  if (item.allergens && item.allergens.length > 0) {
    return item.allergens.join(', ');
  }
  return null;
}

export function getAllergenWarning(item) {
  const hasAllergens = item.allergens && item.allergens.length > 0;
  const hasIngredients = item.ingredients && item.ingredients.length > 0;
  if (!hasAllergens && !hasIngredients) {
    return 'Allergen information not listed';
  }
  return null;
}

const DIABETES_DISCLAIMERS = {
  english: 'Dietary needs can differ from person to person. Please confirm with your doctor or the restaurant before ordering.',
  tanglish: 'Dietary needs ellarukkum ore maadhiri irukkaadhu. Unga doctor oda illa restaurant-la confirm pannikonga.',
  tamil: 'உணவுத் தேவைகள் நபருக்கு நபர் மாறுபடும். உங்கள் மருத்துவரிடம் அல்லது உணவகத்தில் உறுதிப்படுத்தவும்.',
};

export function getDiabetesDisclaimer(language) {
  return DIABETES_DISCLAIMERS[language] || DIABETES_DISCLAIMERS.english;
}

export function getMatchReason(item, filters = {}, language = 'english') {
  const reasons = [];

  if (filters.diabetesSuitability === 'yes' && item.diabetesSuitability === 'yes') {
    reasons.push('Marked as diabetes-friendly in our menu');
  }

  if (item.foodType === 'veg') reasons.push('Vegetarian');
  else if (item.foodType === 'vegan') reasons.push('Vegan');
  else if (item.foodType === 'non-veg') reasons.push('Non-vegetarian');

  if (filters.excludedAllergens && filters.excludedAllergens.length > 0) {
    const matched = filters.excludedAllergens.filter((allergen) => {
      const itemAllergens = (item.allergens || []).map((a) => a.toLowerCase());
      const itemIngredients = (item.ingredients || []).map((i) => i.toLowerCase());
      const search = allergen.toLowerCase();
      return !itemAllergens.includes(search) && !itemIngredients.includes(search);
    });
    if (matched.length > 0) {
      const names = matched.join(', ');
      reasons.push(`No ${names} listed in the available allergen or ingredient data`);
    }
  }

  if (filters.maxPrice != null) {
    const price = getEffectivePrice(item);
    if (price <= filters.maxPrice) {
      reasons.push(`Under ₹${filters.maxPrice}`);
    }
  }

  if (filters.categoryName) {
    reasons.push(`From our ${filters.categoryName} selection`);
  }

  if (filters.isBestSeller && item.isBestSeller) {
    reasons.push('Best seller');
  }

  if (filters.spiceLevel) {
    if (filters.spiceLevel.min != null && filters.spiceLevel.min >= 4) {
      reasons.push('Spicy option');
    } else if (filters.spiceLevel.max != null && filters.spiceLevel.max <= 2) {
      reasons.push('Mild option');
    }
  }

  return reasons.length > 0 ? reasons.join(' · ') : null;
}

export function buildRecommendation(item, filters = {}, language = 'english') {
  const effectivePrice = getEffectivePrice(item);
  const allergenInfo = formatAllergenInformation(item);
  const allergenWarning = getAllergenWarning(item);

  return {
    _id: item._id,
    name: item.name,
    image: item.image,
    effectivePrice,
    price: effectivePrice,
    foodType: item.foodType,
    spiceLevel: item.spiceLevel,
    spiceLabel: getSpiceLabel(item.spiceLevel),
    diabetesSuitability: item.diabetesSuitability || 'not_reviewed',
    allergens: item.allergens || [],
    allergenInfo,
    allergenWarning,
    matchReason: getMatchReason(item, filters, language),
    isAvailable: item.isAvailable !== false,
    description: item.description || null,
  };
}

export function buildRecommendationsList(items, filters = {}, language = 'english') {
  return items.slice(0, 10).map((item) => buildRecommendation(item, filters, language));
}

export function groupItemsByFoodType(items) {
  const groups = { veg: [], nonVeg: [], vegan: [] };
  for (const item of items) {
    if (item.foodType === 'veg') groups.veg.push(item);
    else if (item.foodType === 'non-veg') groups.nonVeg.push(item);
    else if (item.foodType === 'vegan') groups.vegan.push(item);
    else groups.veg.push(item);
  }
  return groups;
}

export function buildItemLine(item, filters = {}, language = 'english') {
  const price = getEffectivePrice(item);
  let line = `${item.name} - ₹${price}`;

  const spiceLabel = getSpiceLabel(item.spiceLevel);
  line += ` | Spice: ${spiceLabel}${item.spiceLevel > 0 ? ' ' + '🌶'.repeat(item.spiceLevel) : ''}`;

  if (item.foodType === 'veg') line += ' | Veg';
  else if (item.foodType === 'non-veg') line += ' | Non-Veg';
  else if (item.foodType === 'vegan') line += ' | Vegan';

  const reason = getMatchReason(item, filters, language);
  if (reason) line += ` | ${reason}`;

  const warning = getAllergenWarning(item);
  if (warning) {
    line += ` | ${warning}`;
  } else {
    const allergenInfo = formatAllergenInformation(item);
    if (allergenInfo) line += ` | Allergens: ${allergenInfo}`;
  }

  return line;
}

const GROUP_LABELS = {
  veg: '--- Vegetarian ---',
  nonVeg: '--- Non-Vegetarian ---',
  vegan: '--- Vegan ---',
};

export function buildGroupedLines(groups, filters = {}, language = 'english') {
  const lines = [];
  for (const key of ['veg', 'nonVeg', 'vegan']) {
    const items = groups[key];
    if (items && items.length > 0) {
      lines.push(GROUP_LABELS[key]);
      items.forEach((item) => lines.push(`  ${buildItemLine(item, filters, language)}`));
      lines.push('');
    }
  }
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

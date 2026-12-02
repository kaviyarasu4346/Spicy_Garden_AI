export function buildRefinementMessage(queryContext, action) {
  const { filters = {}, language, broadQuery } = queryContext || {};
  const parts = [];

  if (action.type === 'showMore') {
    return 'show more';
  }

  if (action.type === 'foodType') {
    if (action.value === 'veg') parts.push('veg options');
    else if (action.value === 'non-veg') parts.push('non-veg options');
  }

  if (action.type === 'budget') {
    parts.push(`under ${action.value}`);
  }

  if (action.type === 'spice') {
    if (action.value === 'less') parts.push('less spicy');
    else if (action.value === 'spicy') parts.push('spicy');
    else if (action.value === 'mild') parts.push('mild');
  }

  if (action.type === 'sort') {
    if (action.value === 'spiciest') parts.push('spiciest');
  }

  if (action.type === 'allergen') {
    const known = { nuts: 'Nuts', dairy: 'Dairy', gluten: 'Gluten', soy: 'Soy', eggs: 'Eggs' };
    const mapped = known[action.value] || action.value;
    parts.push(`without ${mapped}`);
  }

  if (filters.diabetesSuitability === 'yes') {
    if (!parts.some((p) => p.toLowerCase().includes('diabet'))) {
      parts.push('for diabetics');
    }
  }

  if (filters.excludedAllergens && filters.excludedAllergens.length > 0) {
    const allergenText = filters.excludedAllergens.join(' or ');
    if (!parts.some((p) => p.toLowerCase().includes(allergenText.toLowerCase()))) {
      parts.push(`without ${allergenText}`);
    }
  }

  return parts.join(' ').trim() || 'show more';
}

const CHIP_CONFIGS = {
  diabetes: [
    { label: 'Veg only', action: { type: 'foodType', value: 'veg' } },
    { label: 'Less spicy', action: { type: 'spice', value: 'less' } },
    { label: 'Under ₹300', action: { type: 'budget', value: 300 } },
  ],
  allergy: [
    { label: 'Veg only', action: { type: 'foodType', value: 'veg' } },
    { label: 'Under ₹300', action: { type: 'budget', value: 300 } },
    { label: 'Less spicy', action: { type: 'spice', value: 'less' } },
  ],
  broadVeg: [
    { label: 'Under ₹300', action: { type: 'budget', value: 300 } },
    { label: 'Spiciest', action: { type: 'sort', value: 'spiciest' } },
    { label: 'Show more', action: { type: 'showMore' } },
  ],
  broadNonVeg: [
    { label: 'Under ₹300', action: { type: 'budget', value: 300 } },
    { label: 'Spiciest', action: { type: 'sort', value: 'spiciest' } },
    { label: 'Show more', action: { type: 'showMore' } },
  ],
  budget: [
    { label: 'Veg only', action: { type: 'foodType', value: 'veg' } },
    { label: 'Non-veg', action: { type: 'foodType', value: 'non-veg' } },
    { label: 'Less spicy', action: { type: 'spice', value: 'less' } },
    { label: 'Show more', action: { type: 'showMore' } },
  ],
  spicy: [
    { label: 'Veg only', action: { type: 'foodType', value: 'veg' } },
    { label: 'Non-veg', action: { type: 'foodType', value: 'non-veg' } },
    { label: 'Under ₹300', action: { type: 'budget', value: 300 } },
  ],
  default: [
    { label: 'Veg only', action: { type: 'foodType', value: 'veg' } },
    { label: 'Non-veg', action: { type: 'foodType', value: 'non-veg' } },
    { label: 'Under ₹300', action: { type: 'budget', value: 300 } },
    { label: 'Less spicy', action: { type: 'spice', value: 'less' } },
    { label: 'Show more', action: { type: 'showMore' } },
  ],
};

const ALLERGY_CHOICES = [
  { label: 'Nuts', action: { type: 'allergen', value: 'nuts' } },
  { label: 'Dairy', action: { type: 'allergen', value: 'dairy' } },
  { label: 'Gluten', action: { type: 'allergen', value: 'gluten' } },
  { label: 'Soy', action: { type: 'allergen', value: 'soy' } },
  { label: 'Eggs', action: { type: 'allergen', value: 'eggs' } },
];

export function getChipsForContext(queryContext) {
  if (!queryContext) return [];

  const { intent, filters = {}, broadQuery, pagination } = queryContext;

  if (intent === 'allergy_clarify') {
    return ALLERGY_CHOICES;
  }

  if (filters.diabetesSuitability === 'yes') {
    return CHIP_CONFIGS.diabetes;
  }

  if (filters.excludedAllergens && filters.excludedAllergens.length > 0) {
    return CHIP_CONFIGS.allergy;
  }

  if (intent === 'menu_query') {
    if (filters.foodType === 'veg' && broadQuery) {
      return CHIP_CONFIGS.broadVeg;
    }
    if (filters.foodType === 'non-veg' && broadQuery) {
      return CHIP_CONFIGS.broadNonVeg;
    }
    if (filters.maxPrice != null) {
      return CHIP_CONFIGS.budget;
    }
    if (filters.spiceLevel && (filters.spiceLevel.min >= 4 || filters.spiceLevel.max <= 2)) {
      return CHIP_CONFIGS.spicy;
    }
  }

  return CHIP_CONFIGS.default;
}

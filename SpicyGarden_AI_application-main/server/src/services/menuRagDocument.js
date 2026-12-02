const FOOD_TYPE_LABELS = { veg: 'vegetarian', 'non-veg': 'non vegetarian', vegan: 'vegan' };
const SPICE_LABELS = ['bland', 'mild', 'mild-medium', 'medium', 'medium-hot', 'hot'];
const HEALTH_LABELS = {
  healthy: 'healthy low calorie nutritious',
  moderate: 'moderate nutrition',
  not_healthy: 'indulgent treat',
  not_reviewed: '',
};
const DIABETES_LABELS = {
  yes: 'safe for diabetic patients',
  no: 'not recommended for diabetic patients',
  not_reviewed: '',
};

export function buildRagText(menuItem) {
  const parts = [];

  parts.push(menuItem.name);

  if (menuItem.description) {
    parts.push(menuItem.description);
  }

  const foodLabel = FOOD_TYPE_LABELS[menuItem.foodType] || menuItem.foodType;
  parts.push(`${foodLabel} food`);

  if (menuItem.spiceLevel !== undefined && menuItem.spiceLevel !== null) {
    const spiceDesc = SPICE_LABELS[menuItem.spiceLevel] || `spice level ${menuItem.spiceLevel}`;
    parts.push(`spice level ${menuItem.spiceLevel} out of 5 ${spiceDesc}`);
  }

  if (menuItem.tags && menuItem.tags.length > 0) {
    parts.push(menuItem.tags.join(' '));
  }

  if (menuItem.ingredients && menuItem.ingredients.length > 0) {
    parts.push(`ingredients ${menuItem.ingredients.join(' ')}`);
  }

  if (menuItem.allergens && menuItem.allergens.length > 0) {
    parts.push(`allergens ${menuItem.allergens.join(' ')}`);
  }

  if (menuItem.mealTypes && menuItem.mealTypes.length > 0) {
    parts.push(`suitable for ${menuItem.mealTypes.join(' ')}`);
  }

  const healthLabel = HEALTH_LABELS[menuItem.healthClassification];
  if (healthLabel) {
    parts.push(healthLabel);
  }

  if (menuItem.calories !== null && menuItem.calories !== undefined) {
    parts.push(`${menuItem.calories} calories`);
    if (menuItem.calories < 300) parts.push('light meal low calorie');
    else if (menuItem.calories < 500) parts.push('moderate calorie');
    else parts.push('heavy meal high calorie');
  }

  const diabetesLabel = DIABETES_LABELS[menuItem.diabetesSuitability];
  if (diabetesLabel) {
    parts.push(diabetesLabel);
  }

  if (menuItem.diabetesNote) {
    parts.push(menuItem.diabetesNote);
  }

  if (menuItem.price !== undefined) {
    if (menuItem.price <= 100) parts.push('budget friendly cheap affordable');
    else if (menuItem.price <= 200) parts.push('mid range affordable');
    else if (menuItem.price <= 300) parts.push('moderate price');
    else parts.push('premium expensive');
  }

  return parts.join(' ').toLowerCase();
}

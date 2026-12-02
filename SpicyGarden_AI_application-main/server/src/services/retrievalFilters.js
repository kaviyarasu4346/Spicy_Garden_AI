function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normaliseString(value) {
  return typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : null;
}

function normaliseNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function normalizeRetrievalFilters(filters = {}) {
  const spice = filters.spiceLevel && typeof filters.spiceLevel === 'object'
    ? filters.spiceLevel
    : {};
  const excludedAllergens = filters.excludedAllergens || filters.excludeAllergens || [];

  return {
    foodType: normaliseString(filters.foodType),
    diabetesSuitability: filters.diabetesSuitability === 'yes' || filters.diabetes === true
      ? 'yes'
      : null,
    spiceLevel: {
      min: normaliseNumber(spice.min ?? filters.minSpiceLevel),
      max: normaliseNumber(spice.max ?? filters.maxSpiceLevel),
    },
    maxPrice: normaliseNumber(filters.maxPrice),
    excludedAllergens: [...new Set(
      (Array.isArray(excludedAllergens) ? excludedAllergens : [excludedAllergens])
        .map(normaliseString)
        .filter(Boolean)
    )],
    categoryName: normaliseString(filters.categoryName),
    categoryId: filters.categoryId ?? null,
    isBestSeller: filters.isBestSeller === true ? true : null,
  };
}

export function getEffectivePrice(item) {
  const price = Number(item?.price);
  const discountPrice = Number(item?.discountPrice);
  if (Number.isFinite(discountPrice) && discountPrice > 0 && discountPrice < price) {
    return discountPrice;
  }
  return price;
}

function itemCategoryMatches(item, filters) {
  if (filters.categoryId != null) {
    const itemCategoryId = item?.categoryId?._id ?? item?.categoryId;
    if (String(itemCategoryId) !== String(filters.categoryId)) return false;
  }
  if (filters.categoryName) {
    const itemCategoryName = item?.categoryName || item?.categoryId?.name;
    if (normaliseString(itemCategoryName) !== filters.categoryName) return false;
  }
  return true;
}

export function isRetrievalEligible(item, rawFilters = {}) {
  const filters = normalizeRetrievalFilters(rawFilters);
  if (!item || item.isActive !== true || item.isAvailable !== true) return false;
  if (item.stockStatus === 'out_of_stock') return false;
  if (filters.foodType && normaliseString(item.foodType) !== filters.foodType) return false;
  if (filters.diabetesSuitability === 'yes' && item.diabetesSuitability !== 'yes') return false;

  const spiceLevel = Number(item.spiceLevel);
  if (filters.spiceLevel.min != null && spiceLevel < filters.spiceLevel.min) return false;
  if (filters.spiceLevel.max != null && spiceLevel > filters.spiceLevel.max) return false;
  if (filters.maxPrice != null && getEffectivePrice(item) > filters.maxPrice) return false;
  if (filters.isBestSeller && item.isBestSeller !== true) return false;
  if (!itemCategoryMatches(item, filters)) return false;

  if (filters.excludedAllergens.length > 0) {
    const searchable = [...(item.allergens || []), ...(item.ingredients || [])]
      .map((value) => String(value).toLowerCase());
    if (filters.excludedAllergens.some((excluded) =>
      searchable.some((value) => value.includes(excluded)))) return false;
  }

  return true;
}

export function buildRetrievalMatch(rawFilters = {}, { categoryId } = {}) {
  const filters = normalizeRetrievalFilters({ ...rawFilters, categoryId: categoryId ?? rawFilters.categoryId });
  const match = {
    isActive: true,
    isAvailable: true,
    stockStatus: { $ne: 'out_of_stock' },
  };

  if (filters.foodType) match.foodType = filters.foodType;
  if (filters.diabetesSuitability === 'yes') match.diabetesSuitability = 'yes';
  if (filters.spiceLevel.min != null || filters.spiceLevel.max != null) {
    match.spiceLevel = {};
    if (filters.spiceLevel.min != null) match.spiceLevel.$gte = filters.spiceLevel.min;
    if (filters.spiceLevel.max != null) match.spiceLevel.$lte = filters.spiceLevel.max;
  }
  if (filters.excludedAllergens.length > 0) {
    match.$nor = filters.excludedAllergens.flatMap((allergen) => {
      const regex = escapeRegex(allergen);
      return [
        { allergens: { $regex: regex, $options: 'i' } },
        { ingredients: { $regex: regex, $options: 'i' } },
      ];
    });
  }
  if (filters.isBestSeller) match.isBestSeller = true;
  if (filters.categoryId != null) match.categoryId = filters.categoryId;

  return match;
}

export function buildEffectivePriceStage() {
  return {
    $addFields: {
      effectivePrice: {
        $cond: [
          {
            $and: [
              { $gt: ['$discountPrice', 0] },
              { $lt: ['$discountPrice', '$price'] },
            ],
          },
          '$discountPrice',
          '$price',
        ],
      },
    },
  };
}

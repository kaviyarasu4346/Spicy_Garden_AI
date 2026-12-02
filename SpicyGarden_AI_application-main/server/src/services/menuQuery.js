import MenuItem from '../models/MenuItem.js';
import Category from '../models/Category.js';
import {
  buildEffectivePriceStage,
  buildRetrievalMatch,
  getEffectivePrice as getCanonicalEffectivePrice,
  normalizeRetrievalFilters,
} from './retrievalFilters.js';

export const MENU_SELECT_FIELDS =
  'name price discountPrice image description foodType spiceLevel tags calories ' +
  'diabetesSuitability diabetesNote allergens ingredients isBestSeller stockStatus isAvailable categoryId';

const MENU_PROJECTION = {
  _id: 1, name: 1, price: 1, discountPrice: 1, image: 1,
  description: 1, foodType: 1, spiceLevel: 1, tags: 1,
  calories: 1, diabetesSuitability: 1, diabetesNote: 1,
  allergens: 1, ingredients: 1, isBestSeller: 1,
  stockStatus: 1, isAvailable: 1, categoryId: 1,
};

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSortStage(sortBy) {
  if (sortBy === 'price_asc' || sortBy === 'price_desc') {
    return { effectivePrice: sortBy === 'price_asc' ? 1 : -1, name: 1 };
  }
  if (sortBy === 'spice_desc') return { spiceLevel: -1, name: 1 };
  if (sortBy === 'spice_asc') return { spiceLevel: 1, name: 1 };
  return { name: 1 };
}

export async function resolveCategoryId(categoryName) {
  if (!categoryName) return null;
  const category = await Category.findOne({
    name: { $regex: new RegExp(`^${escapeRegex(categoryName)}$`, 'i') },
    isActive: true,
  }).lean();
  return category ? category._id : null;
}

export async function queryMenuItemsWithFilters(filters = {}, {
  limit = 10,
  offset = 0,
  sortBy = null,
  searchText = '',
} = {}) {
  const pipeline = [];
  const normalizedFilters = normalizeRetrievalFilters(filters);
  let categoryId = normalizedFilters.categoryId;

  if (normalizedFilters.categoryName) {
    categoryId = await resolveCategoryId(normalizedFilters.categoryName);
    if (!categoryId) {
      return { items: [], total: 0, hasMore: false, limit, offset, totalMatches: 0 };
    }
  }

  const baseMatch = buildRetrievalMatch(normalizedFilters, { categoryId });
  if (searchText && searchText.trim()) baseMatch.$text = { $search: searchText.trim() };
  pipeline.push({ $match: baseMatch });

  const needsEffectivePrice = normalizedFilters.maxPrice != null || sortBy === 'price_asc' || sortBy === 'price_desc';
  if (needsEffectivePrice) {
    pipeline.push(buildEffectivePriceStage());
  }

  if (normalizedFilters.maxPrice != null) {
    pipeline.push({ $match: { effectivePrice: { $lte: normalizedFilters.maxPrice } } });
  }

  if (searchText && searchText.trim() && !sortBy) {
    pipeline.push({ $addFields: { score: { $meta: 'textScore' } } });
    pipeline.push({ $sort: { score: -1, name: 1 } });
  } else {
    pipeline.push({ $sort: buildSortStage(sortBy) });
  }

  const countPipeline = [...pipeline, { $count: 'total' }];

  pipeline.push({ $skip: offset });
  pipeline.push({ $limit: limit + 1 });
  pipeline.push({ $project: MENU_PROJECTION });

  if (needsEffectivePrice) {
    pipeline[pipeline.length - 1].$project.effectivePrice = 1;
  }

  const [items, countResult] = await Promise.all([
    MenuItem.aggregate(pipeline),
    MenuItem.aggregate(countPipeline),
  ]);

  const total = countResult[0]?.total || 0;
  const hasMore = items.length > limit;
  if (hasMore) items.pop();

  return { items, total, hasMore, limit, offset, totalMatches: total };
}

export function checkMissingAllergenInfo(items) {
  if (!items || items.length === 0) return false;
  return items.some((item) => {
    const hasAllergens = item.allergens && item.allergens.length > 0;
    const hasIngredients = item.ingredients && item.ingredients.length > 0;
    return !hasAllergens && !hasIngredients;
  });
}

export function getEffectivePrice(item) {
  if (item.effectivePrice != null) return item.effectivePrice;
  return getCanonicalEffectivePrice(item);
}

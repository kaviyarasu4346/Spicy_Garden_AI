import {
  getCachedIndex,
  invalidateCache,
  searchEmbeddings,
  generateEmbeddingsForAll,
  requestIndexRebuild,
} from './embedding.js';
import { queryMenuItemsWithFilters, resolveCategoryId } from './menuQuery.js';
import { normalizeRetrievalFilters } from './retrievalFilters.js';

export async function vectorSearch(query, filters = {}, topK = 5) {
  let normalizedFilters = normalizeRetrievalFilters(filters);
  if (normalizedFilters.categoryName && normalizedFilters.categoryId == null) {
    const categoryId = await resolveCategoryId(normalizedFilters.categoryName);
    if (!categoryId) return [];
    normalizedFilters = { ...normalizedFilters, categoryId, categoryName: null };
  }
  let index;
  try {
    index = await getCachedIndex();
  } catch (err) {
    console.error('EMBEDDING_INDEX_INITIALIZATION_FAILED', { message: err.message });
    return fallbackTextSearch(query, normalizedFilters, topK);
  }

  if (index.items.length === 0) return [];

  const results = searchEmbeddings(query, topK, normalizedFilters);

  return results.map((item) => ({
    _id: item._id,
    name: item.name,
    price: item.price,
    discountPrice: item.discountPrice,
    description: item.description,
    foodType: item.foodType,
    spiceLevel: item.spiceLevel,
    allergens: item.allergens,
    ingredients: item.ingredients,
    preparationTime: item.preparationTime,
    image: item.image,
    isAvailable: item.isAvailable,
    tags: item.tags,
    customisationOptions: item.customisationOptions,
    calories: item.calories,
    healthClassification: item.healthClassification,
    diabetesSuitability: item.diabetesSuitability,
    diabetesNote: item.diabetesNote,
    mealTypes: item.mealTypes,
    score: item.score,
  }));
}

export async function fallbackTextSearch(query, filters = {}, topK = 5) {
  const result = await queryMenuItemsWithFilters(filters, {
    limit: topK,
    offset: 0,
    searchText: query,
  });
  return result.items;
}

export { invalidateCache, generateEmbeddingsForAll, requestIndexRebuild };

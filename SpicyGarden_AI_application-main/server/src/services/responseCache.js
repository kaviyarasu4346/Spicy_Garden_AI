import crypto from 'crypto';
import { config } from '../config/env.js';
import ResponseCache from '../models/ResponseCache.js';
import MenuItem from '../models/MenuItem.js';
import { getMenuVersion } from './menuVersion.js';

function hash(str) {
  return crypto.createHash('md5').update(str || '').digest('hex').slice(0, 8);
}

export function buildCacheKey({ query, intent, filters, sortBy, pagination, language, ...legacy }) {
  if (legacy.intent && !intent) {
    return buildLegacyCacheKey(legacy);
  }

  const f = filters || {};
  const p = pagination || {};
  const parts = [
    `q=${hash(query || '')}`,
    `intent=${intent || 'any'}`,
    `food=${f.foodType || 'any'}`,
    `diab=${f.diabetesSuitability || 'any'}`,
    `spMin=${f.spiceLevel?.min != null ? f.spiceLevel.min : 'any'}`,
    `spMax=${f.spiceLevel?.max != null ? f.spiceLevel.max : 'any'}`,
    `budget=${f.maxPrice != null ? f.maxPrice : 'any'}`,
    `allerg=${(f.excludedAllergens || []).sort().join(',') || 'none'}`,
    `cat=${f.categoryName || 'any'}`,
    `best=${f.isBestSeller || 'any'}`,
    `sort=${sortBy || 'default'}`,
    `limit=${p.limit || 10}`,
    `off=${p.offset || 0}`,
    `lang=${language || 'en'}`,
    `v=${_syncMenuVersion()}`,
  ];
  const raw = parts.join('|');
  return crypto.createHash('md5').update(raw).digest('hex');
}

function buildLegacyCacheKey({ intent, foodType, maxPrice, minSpice, maxSpice, categoryName, language, mealType, excludeAllergens }) {
  const parts = [
    intent || 'any',
    `food=${foodType || 'any'}`,
    `budget=${maxPrice || 'any'}`,
    `spice=${minSpice || 0}-${maxSpice || 5}`,
    `cat=${categoryName || 'any'}`,
    `meal=${mealType || 'any'}`,
    `allergens=${(excludeAllergens || []).sort().join(',') || 'none'}`,
    `lang=${language || 'en'}`,
    `v=${_syncMenuVersion()}`,
  ];
  const raw = parts.join('|');
  return crypto.createHash('md5').update(raw).digest('hex');
}

let _syncVersion = 1;

function _syncMenuVersion() {
  return _syncVersion;
}

export async function refreshCacheVersion() {
  _syncVersion = await getMenuVersion();
}

export async function getCachedResponse(cacheKey) {
  try {
    const entry = await ResponseCache.findOne({ cacheKey }).lean();
    if (!entry) return null;

    const currentVersion = await getMenuVersion();
    if (entry.menuVersion !== currentVersion) return null;

    if (!entry.response.recommendationItemIds || entry.response.recommendationItemIds.length === 0) {
      await ResponseCache.updateOne({ cacheKey }, { $inc: { hitCount: 1 } });
      return entry.response;
    }

    const freshItems = await MenuItem.find({
      _id: { $in: entry.response.recommendationItemIds },
      isActive: true,
      isAvailable: true,
      stockStatus: 'in_stock',
    }).select('name price discountPrice image description foodType spiceLevel tags _id').lean();

    if (freshItems.length === 0) return null;

    await ResponseCache.updateOne({ cacheKey }, { $inc: { hitCount: 1 } });

    return {
      ...entry.response,
      recommendations: freshItems.map((item) => ({
        _id: item._id,
        name: item.name,
        price: item.discountPrice || item.price,
        image: item.image,
        description: item.description,
        foodType: item.foodType,
        spiceLevel: item.spiceLevel,
      })),
    };
  } catch (err) {
    console.error('CACHE_READ_FAILED', { message: err.message });
    return null;
  }
}

export async function setCachedResponse(cacheKey, intent, response) {
  try {
    const menuVersion = await getMenuVersion();
    const ttlMs = (config.ai.cacheTtlMinutes || 10) * 60 * 1000;

    const recommendationItemIds = (response.recommendations || [])
      .map((r) => r._id?.toString() || r._id)
      .filter(Boolean);

    const saveData = {
      cacheKey,
      intent,
      response: {
        message: response.content || response.message || '',
        recommendationItemIds,
        pagination: response.pagination || undefined,
      },
      menuVersion,
      hitCount: 0,
      expiresAt: new Date(Date.now() + ttlMs),
    };

    await ResponseCache.findOneAndUpdate(
      { cacheKey },
      saveData,
      { upsert: true }
    );
  } catch (err) {
    console.error('CACHE_WRITE_FAILED', { message: err.message });
  }
}

export function isCacheableIntent(intent) {
  const cacheable = [
    'veg_filter', 'non_veg_filter', 'spicy_filter', 'mild_filter',
    'budget_filter', 'category_filter', 'best_seller_filter',
    'menu_query', 'complex_query',
  ];
  return cacheable.includes(intent);
}

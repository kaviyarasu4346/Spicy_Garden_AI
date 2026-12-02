import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  aggregate: vi.fn(),
  categoryFindOne: vi.fn(),
}));

vi.mock('../models/MenuItem.js', () => ({
  default: {
    find: mocks.find,
    aggregate: mocks.aggregate,
  },
}));
vi.mock('../models/Category.js', () => ({
  default: { findOne: mocks.categoryFindOne },
}));
import {
  buildEffectivePriceStage,
  buildRetrievalMatch,
  getEffectivePrice,
  isRetrievalEligible,
  normalizeRetrievalFilters,
} from '../services/retrievalFilters.js';
import { resetIndexStateForTests } from '../services/embedding.js';
import { fallbackTextSearch, vectorSearch } from '../services/vectorSearch.js';
import { queryMenuItemsWithFilters } from '../services/menuQuery.js';
import { searchMenu } from '../services/rag.js';
import {
  cloneRetrievalItems,
  retrievalCategories,
  retrievalEvaluationCases,
  sortedIds,
} from './fixtures/retrievalEvaluation.js';

function eligible(filters = {}) {
  return cloneRetrievalItems().filter((item) => isRetrievalEligible(item, filters));
}

function matchesMongoCondition(value, condition) {
  if (condition && typeof condition === 'object' && !Array.isArray(condition)) {
    if ('$ne' in condition && value === condition.$ne) return false;
    if ('$gte' in condition && value < condition.$gte) return false;
    if ('$lte' in condition && value > condition.$lte) return false;
    if ('$regex' in condition) {
      return new RegExp(condition.$regex, condition.$options || '').test(String(value));
    }
    return true;
  }
  return String(value) === String(condition);
}

function matchesMongoStage(item, match) {
  for (const [field, condition] of Object.entries(match)) {
    if (field === '$text') continue;
    if (field === 'effectivePrice') {
      if (!matchesMongoCondition(getEffectivePrice(item), condition)) return false;
      continue;
    }
    if (field === '$nor') {
      const excluded = condition.some((clause) => {
        const [candidateField, candidateCondition] = Object.entries(clause)[0];
        return (item[candidateField] || []).some((value) =>
          matchesMongoCondition(value, candidateCondition));
      });
      if (excluded) return false;
      continue;
    }
    if (!matchesMongoCondition(item[field], condition)) return false;
  }
  return true;
}

function evaluatePipeline(pipeline) {
  let items = cloneRetrievalItems();
  for (const stage of pipeline) {
    if (stage.$match) items = items.filter((item) => matchesMongoStage(item, stage.$match));
    if (stage.$sort) items.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    if (stage.$skip) items = items.slice(stage.$skip);
    if (stage.$limit) items = items.slice(0, stage.$limit);
    if (stage.$count) return items.length > 0 ? [{ [stage.$count]: items.length }] : [];
  }
  return items;
}

describe('canonical retrieval correctness dataset', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetIndexStateForTests();
    mocks.find.mockReturnValue({ lean: vi.fn().mockResolvedValue(cloneRetrievalItems()) });
    mocks.aggregate.mockImplementation(async (pipeline) => evaluatePipeline(pipeline));
    mocks.categoryFindOne.mockReturnValue({
      lean: vi.fn().mockResolvedValue(retrievalCategories.desserts),
    });
    mocks.categoryFindOne.mockImplementation(({ name }) => ({
      lean: vi.fn().mockResolvedValue(
        name?.$regex?.test(retrievalCategories.desserts.name)
          ? retrievalCategories.desserts
          : null
      ),
    }));
  });
  it('normalizes legacy filter aliases without changing the canonical shape', () => {
    expect(normalizeRetrievalFilters({
      foodType: 'VEG',
      maxSpiceLevel: 2,
      excludeAllergens: ['Dairy', 'dairy', 'NUTS'],
      diabetes: true,
      maxPrice: '180',
    })).toEqual({
      foodType: 'veg',
      diabetesSuitability: 'yes',
      spiceLevel: { min: null, max: 2 },
      maxPrice: 180,
      excludedAllergens: ['dairy', 'nuts'],
      categoryName: null,
      categoryId: null,
      isBestSeller: null,
    });
  });

  it('always excludes inactive, unavailable, and out-of-stock items while retaining low stock', () => {
    const ids = sortedIds(eligible());
    expect(ids).not.toContain('inactive');
    expect(ids).not.toContain('unavailable');
    expect(ids).not.toContain('out-of-stock');
    expect(ids).toContain('low-stock');
  });

  it.each([
    ['veg', 'veg', ['nonveg-spicy']],
    ['non-veg', 'non-veg', ['nonveg-spicy']],
  ])('applies the %s-only request', (_label, foodType, expectedForNonVeg) => {
    const items = eligible({ foodType });
    expect(items.every((item) => item.foodType === foodType)).toBe(true);
    if (foodType === 'non-veg') expect(sortedIds(items)).toEqual(expectedForNonVeg);
  });

  it('requires explicitly reviewed diabetes-safe items', () => {
    expect(sortedIds(eligible({ diabetesSuitability: 'yes' }))).toEqual([
      'veg-diabetic-medium',
      'veg-diabetic-mild-discounted',
    ]);
    expect(sortedIds(eligible({ diabetesSuitability: 'yes' }))).not.toContain('veg-not-reviewed');
  });

  it('excludes one allergen case-insensitively from allergens and ingredients', () => {
    const ids = sortedIds(eligible({ excludedAllergens: ['dAiRy'] }));
    expect(ids).not.toContain('veg-not-reviewed');
  });

  it('excludes every item matching any of multiple allergens', () => {
    const ids = sortedIds(eligible({ excludedAllergens: ['Nuts', 'Gluten'] }));
    expect(ids).not.toContain('veg-nuts-gluten');
  });

  it('uses a valid discount price for budget inclusion', () => {
    const discounted = cloneRetrievalItems().find((item) => item._id === 'veg-diabetic-mild-discounted');
    expect(getEffectivePrice(discounted)).toBe(180);
    expect(sortedIds(eligible({ maxPrice: 180 }))).toContain('veg-diabetic-mild-discounted');
  });

  it('uses original price when a discount is invalid and excludes items above budget', () => {
    const invalidDiscount = cloneRetrievalItems().find((item) => item._id === 'invalid-high-discount');
    expect(getEffectivePrice(invalidDiscount)).toBe(240);
    expect(sortedIds(eligible({ maxPrice: 200 }))).not.toContain('invalid-high-discount');
  });

  it.each([
    ['mild', { spiceLevel: { min: null, max: 2 } }, [0, 1, 2]],
    ['medium', { spiceLevel: { min: 2, max: 3 } }, [2, 3]],
    ['spicy', { spiceLevel: { min: 4, max: null } }, [4, 5]],
  ])('applies inclusive %s spice constraints', (_label, filters, levels) => {
    expect(eligible(filters).every((item) => levels.includes(item.spiceLevel))).toBe(true);
  });

  it('limits results to the requested category', () => {
    expect(sortedIds(eligible({ categoryId: retrievalCategories.desserts._id }))).toEqual(['dessert']);
  });

  it('resolves an active category name consistently across retrieval paths', async () => {
    const filters = { categoryName: 'Desserts' };
    const [vector, fallback, deterministic, toolFacing] = await Promise.all([
      vectorSearch('dessert', filters, 100),
      fallbackTextSearch('', filters, 100),
      queryMenuItemsWithFilters(filters, { limit: 100 }),
      searchMenu('', filters),
    ]);

    expect({
      vector: sortedIds(vector),
      fallback: sortedIds(fallback),
      deterministic: sortedIds(deterministic.items),
      toolFacing: sortedIds(toolFacing),
    }).toEqual({
      vector: ['dessert'],
      fallback: ['dessert'],
      deterministic: ['dessert'],
      toolFacing: ['dessert'],
    });
  });

  it('returns no items when constraints cannot match', () => {
    expect(eligible({ foodType: 'non-veg', maxPrice: 10 })).toEqual([]);
  });

  it('builds Mongo eligibility and effective-price stages equivalent to the in-memory contract', () => {
    expect(buildRetrievalMatch({
      foodType: 'VEG',
      diabetesSuitability: 'yes',
      maxSpiceLevel: 2,
      excludeAllergens: ['Nuts'],
      categoryId: retrievalCategories.mains._id,
    })).toEqual({
      isActive: true,
      isAvailable: true,
      stockStatus: { $ne: 'out_of_stock' },
      foodType: 'veg',
      diabetesSuitability: 'yes',
      spiceLevel: { $lte: 2 },
      $nor: [
        { allergens: { $regex: 'nuts', $options: 'i' } },
        { ingredients: { $regex: 'nuts', $options: 'i' } },
      ],
      categoryId: retrievalCategories.mains._id,
    });
    expect(buildEffectivePriceStage()).toEqual({
      $addFields: {
        effectivePrice: {
          $cond: [
            { $and: [{ $gt: ['$discountPrice', 0] }, { $lt: ['$discountPrice', '$price'] }] },
            '$discountPrice',
            '$price',
          ],
        },
      },
    });
  });

  it.each(retrievalEvaluationCases)(
    'provides one eligible item set to vector, fallback, deterministic, and tool-facing paths: $name',
    async ({ filters }) => {
      const expected = sortedIds(eligible(filters));
      const [vector, fallback, deterministic, toolFacing] = await Promise.all([
        vectorSearch('menu', filters, 100),
        fallbackTextSearch('', filters, 100),
        queryMenuItemsWithFilters(filters, { limit: 100 }),
        searchMenu('', filters),
      ]);
      const pathEligibleSets = {
        vector: sortedIds(vector),
        fallback: sortedIds(fallback),
        deterministic: sortedIds(deterministic.items),
        toolFacing: sortedIds(toolFacing),
      };

      expect(pathEligibleSets).toEqual({
        vector: expected,
        fallback: expected,
        deterministic: expected,
        toolFacing: expected,
      });
    }
  );

  it('keeps the eligible set stable while preserving intentional ranking differences', async () => {
    const vectorRanking = (await vectorSearch('chicken', {}, 100)).map((item) => item._id);
    const deterministicRanking = (
      await queryMenuItemsWithFilters({}, { limit: 100 })
    ).items.map((item) => item._id);

    expect(vectorRanking).not.toEqual(deterministicRanking);
    expect([...vectorRanking].sort()).toEqual([...deterministicRanking].sort());
  });
});

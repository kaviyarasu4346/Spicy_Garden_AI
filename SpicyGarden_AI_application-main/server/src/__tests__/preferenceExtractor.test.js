import { describe, it, expect } from 'vitest';
import { extractPreferences, buildFiltersFromPreferences } from '../utils/preferenceExtractor.js';

describe('extractPreferences', () => {
  it('should extract vegetarian preference', () => {
    const prefs = extractPreferences('I want something vegetarian');
    expect(prefs.foodType).toBe('veg');
  });

  it('should extract non-veg preference from chicken', () => {
    const prefs = extractPreferences('Show me chicken dishes');
    expect(prefs.foodType).toBe('non-veg');
  });

  it('should extract vegan preference', () => {
    const prefs = extractPreferences('I need vegan options');
    expect(prefs.foodType).toBe('vegan');
  });

  it('should extract mild spice level', () => {
    const prefs = extractPreferences('Something mild and not too spicy');
    expect(prefs.spiceLevel).toBe(1);
  });

  it('should extract hot spice level', () => {
    const prefs = extractPreferences('I want very spicy food');
    expect(prefs.spiceLevel).toBe(5);
  });

  it('should extract budget constraint', () => {
    const prefs = extractPreferences('Something under 200 rupees');
    expect(prefs.budget).toBe(200);
  });

  it('should extract dairy allergy', () => {
    const prefs = extractPreferences('I am allergic to dairy');
    expect(prefs.allergies).toContain('Dairy');
  });

  it('should extract diabetes flag', () => {
    const prefs = extractPreferences('I am diabetic');
    expect(prefs.diabetes).toBe(true);
  });

  it('should extract meal type as dinner', () => {
    const prefs = extractPreferences('something for dinner');
    expect(prefs.mealType).toBe('dinner');
  });

  it('should merge with existing preferences', () => {
    const existing = { foodType: 'veg', allergies: ['Nuts'] };
    const prefs = extractPreferences('I am diabetic', existing);
    expect(prefs.foodType).toBe('veg');
    expect(prefs.allergies).toContain('Nuts');
    expect(prefs.diabetes).toBe(true);
  });

  it('preserves diabetes when an unrelated follow-up only changes spice', () => {
    const prefs = extractPreferences('show less spicy food', {
      diabetes: true,
      foodType: 'veg',
    });

    expect(prefs).toMatchObject({ diabetes: true, foodType: 'veg', spiceLevel: 1 });
  });

  it('explicitly clears diabetes without clearing unrelated preferences', () => {
    const prefs = extractPreferences('I am not diabetic', {
      diabetes: true,
      foodType: 'veg',
      allergies: ['Nuts'],
      budget: 250,
    });

    expect(prefs).toMatchObject({ diabetes: false, foodType: 'veg', allergies: ['Nuts'], budget: 250 });
  });

  it.each([
    ['vegetarian', 'veg'],
    ['non-vegetarian', 'non-veg'],
  ])('updates and preserves the %s preference across unrelated follow-ups', (message, foodType) => {
    const established = extractPreferences(`I want ${message} food`, {});
    const followUp = extractPreferences('under 220 rupees', established);

    expect(followUp).toMatchObject({ foodType, budget: 220 });
  });

  it('clears only the food-type preference when explicitly reset', () => {
    const prefs = extractPreferences('no food type preference', {
      foodType: 'veg', diabetes: true, allergies: ['Nuts'], spiceLevel: 1,
    });

    expect(prefs.foodType).toBeUndefined();
    expect(prefs).toMatchObject({ diabetes: true, allergies: ['Nuts'], spiceLevel: 1 });
  });

  it('preserves allergy restrictions across unrelated follow-ups', () => {
    const prefs = extractPreferences('make it mild', {
      allergies: ['Dairy', 'Nuts'],
      diabetes: true,
    });

    expect(prefs).toMatchObject({ allergies: ['Dairy', 'Nuts'], diabetes: true, spiceLevel: 1 });
  });

  it('clears only the named allergy', () => {
    const prefs = extractPreferences('remove my dairy allergy', {
      allergies: ['Dairy', 'Nuts'],
      diabetes: true,
      foodType: 'veg',
    });

    expect(prefs).toMatchObject({ allergies: ['Nuts'], diabetes: true, foodType: 'veg' });
  });

  it.each([
    ['mild food', 1],
    ['medium spicy food', 3],
    ['very spicy food', 5],
  ])('updates spice preference from %s', (message, expected) => {
    expect(extractPreferences(message, { spiceLevel: 3, diabetes: true }))
      .toMatchObject({ spiceLevel: expected, diabetes: true });
  });

  it('clears only spice when explicitly reset', () => {
    const prefs = extractPreferences('no spice preference', {
      spiceLevel: 5, diabetes: true, budget: 300,
    });

    expect(prefs.spiceLevel).toBeUndefined();
    expect(prefs).toMatchObject({ diabetes: true, budget: 300 });
  });

  it('replaces an existing budget with a newly stated budget', () => {
    expect(extractPreferences('under 175 rupees', { budget: 300, diabetes: true }))
      .toMatchObject({ budget: 175, diabetes: true });
  });

  it('clears only budget when explicitly reset', () => {
    const prefs = extractPreferences('no budget limit', {
      budget: 300, diabetes: true, foodType: 'veg',
    });

    expect(prefs.budget).toBeUndefined();
    expect(prefs).toMatchObject({ diabetes: true, foodType: 'veg' });
  });

  it('should extract number of people', () => {
    const prefs = extractPreferences('food for 4 people');
    expect(prefs.numberOfPeople).toBe(4);
  });
});

describe('buildFiltersFromPreferences', () => {
  it('should build foodType filter', () => {
    const filters = buildFiltersFromPreferences({ foodType: 'veg' });
    expect(filters.foodType).toBe('veg');
  });

  it('should build budget filter as maxPrice', () => {
    const filters = buildFiltersFromPreferences({ budget: 150 });
    expect(filters.maxPrice).toBe(150);
  });

  it('should build allergen exclusion filter', () => {
    const filters = buildFiltersFromPreferences({ allergies: ['Dairy', 'Gluten'] });
    expect(filters.excludeAllergens).toEqual(['Dairy', 'Gluten']);
  });

  it('should build diabetes filter', () => {
    const filters = buildFiltersFromPreferences({ diabetes: true });
    expect(filters.diabetesSuitability).toBe('yes');
  });

  it('should return empty object for no preferences', () => {
    const filters = buildFiltersFromPreferences({});
    expect(filters).toEqual({});
  });
});

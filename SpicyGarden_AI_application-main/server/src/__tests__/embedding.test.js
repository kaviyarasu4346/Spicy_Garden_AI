import { describe, it, expect } from 'vitest';
import {
  buildVocabulary,
  computeEmbedding,
  cosineSimilarity,
} from '../services/embedding.js';
import { buildRagText } from '../services/menuRagDocument.js';

describe('buildVocabulary', () => {
  it('should build vocabulary from corpus', () => {
    const corpus = ['chicken curry spicy', 'paneer tikka mild', 'chicken biryani'];
    const { vocabulary, idf } = buildVocabulary(corpus);
    expect(vocabulary).toContain('chicken');
    expect(vocabulary).toContain('curry');
    expect(vocabulary).toContain('spicy');
    expect(vocabulary.length).toBeGreaterThan(0);
    expect(idf.length).toBe(vocabulary.length);
  });

  it('should assign lower IDF to common terms', () => {
    const corpus = ['chicken rice', 'chicken curry', 'chicken biryani'];
    const { vocabulary, idf } = buildVocabulary(corpus);
    const chickenIdx = vocabulary.indexOf('chicken');
    const riceIdx = vocabulary.indexOf('rice');
    expect(idf[chickenIdx]).toBeLessThan(idf[riceIdx]);
  });
});

describe('computeEmbedding', () => {
  it('should produce a vector of correct dimension', () => {
    const corpus = ['spicy chicken curry', 'mild paneer tikka'];
    const { vocabIndex, idf } = buildVocabulary(corpus);
    const vector = computeEmbedding('spicy chicken', vocabIndex, idf);
    expect(vector.length).toBe(idf.length);
  });

  it('should produce a unit vector (normalized)', () => {
    const corpus = ['spicy chicken curry', 'mild paneer tikka'];
    const { vocabIndex, idf } = buildVocabulary(corpus);
    const vector = computeEmbedding('spicy chicken curry', vocabIndex, idf);
    const norm = Math.sqrt(vector.reduce((s, v) => s + v * v, 0));
    expect(norm).toBeCloseTo(1.0, 5);
  });

  it('should return zero vector for empty text', () => {
    const corpus = ['spicy chicken curry'];
    const { vocabIndex, idf } = buildVocabulary(corpus);
    const vector = computeEmbedding('', vocabIndex, idf);
    expect(vector.every((v) => v === 0)).toBe(true);
  });
});

describe('cosineSimilarity', () => {
  it('should return 1 for identical vectors', () => {
    const a = [1, 0, 0];
    expect(cosineSimilarity(a, a)).toBeCloseTo(1.0, 5);
  });

  it('should return 0 for orthogonal vectors', () => {
    const a = [1, 0];
    const b = [0, 1];
    expect(cosineSimilarity(a, b)).toBe(0);
  });

  it('should return 0 for empty vectors', () => {
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([1], [])).toBe(0);
  });
});

describe('buildRagText', () => {
  it('should include item name', () => {
    const text = buildRagText({ name: 'Butter Chicken', description: 'Creamy curry', foodType: 'non-veg', spiceLevel: 2, tags: ['curry'], ingredients: ['chicken'], allergens: ['Dairy'], price: 340, mealTypes: ['dinner'], healthClassification: 'not_reviewed', diabetesSuitability: 'not_reviewed', diabetesNote: '', calories: null });
    expect(text).toContain('butter chicken');
  });

  it('should include food type', () => {
    const text = buildRagText({ name: 'Paneer Tikka', description: '', foodType: 'veg', spiceLevel: 2, tags: [], ingredients: [], allergens: [], price: 260, mealTypes: [], healthClassification: 'not_reviewed', diabetesSuitability: 'yes', diabetesNote: '', calories: null });
    expect(text).toContain('vegetarian');
  });

  it('should include diabetes suitability', () => {
    const text = buildRagText({ name: 'Dal', description: '', foodType: 'veg', spiceLevel: 1, tags: [], ingredients: [], allergens: [], price: 150, mealTypes: [], healthClassification: 'healthy', diabetesSuitability: 'yes', diabetesNote: 'low glycemic', calories: 250 });
    expect(text).toContain('safe for diabetic patients');
    expect(text).toContain('low glycemic');
  });
});

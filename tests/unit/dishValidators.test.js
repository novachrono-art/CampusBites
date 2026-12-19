import { describe, it, expect } from 'vitest';
import {
  createCategoryBodySchema,
  createDishBodySchema,
  discoveryHomeQuerySchema,
  listPublicDishesQuerySchema,
  pricePaiseSchema,
  quickDishStatusBodySchema,
  updateDishBodySchema,
} from '../../server/validators/dish.validator.js';

describe('dishValidators', () => {
  describe('pricePaiseSchema', () => {
    it('accepts valid integer paise within ₹1 to ₹10,000', () => {
      expect(pricePaiseSchema.parse(100)).toBe(100);
      expect(pricePaiseSchema.parse(6500)).toBe(6500);
      expect(pricePaiseSchema.parse(1_000_000)).toBe(1_000_000);
    });

    it('rejects floats, zero, negatives, and out-of-range prices', () => {
      expect(() => pricePaiseSchema.parse(60.5)).toThrow();
      expect(() => pricePaiseSchema.parse(0)).toThrow();
      expect(() => pricePaiseSchema.parse(99)).toThrow();
      expect(() => pricePaiseSchema.parse(-500)).toThrow();
      expect(() => pricePaiseSchema.parse(1_000_001)).toThrow();
    });
  });

  describe('createDishBodySchema', () => {
    const validBase = {
      name: 'Masala Dosa',
      categoryId: 'cat_1',
      pricePaise: 6000,
      dietaryType: 'veg',
    };

    it('parses valid dish payloads with defaults', () => {
      const result = createDishBodySchema.parse(validBase);
      expect(result.availability).toBe('available');
      expect(result.tags).toEqual([]);
      expect(result.description).toBe('');
    });

    it('rejects non-HTTPS image URLs', () => {
      expect(() =>
        createDishBodySchema.parse({ ...validBase, imageUrl: 'http://example.com/dosa.jpg' })
      ).toThrow();
      expect(() =>
        createDishBodySchema.parse({ ...validBase, imageUrl: 'javascript:alert(1)' })
      ).toThrow();
    });

    it('blocks mass assignment of ratings, archival status, and canteenId', () => {
      expect(() => createDishBodySchema.parse({ ...validBase, ratingCount: 999 })).toThrow();
      expect(() => createDishBodySchema.parse({ ...validBase, averageRating: 5 })).toThrow();
      expect(() => createDishBodySchema.parse({ ...validBase, isActive: false })).toThrow();
      expect(() => createDishBodySchema.parse({ ...validBase, canteenId: 'canteen_2' })).toThrow();
    });
  });

  describe('updateDishBodySchema & quickDishStatusBodySchema', () => {
    it('requires at least one updatable field', () => {
      expect(() => updateDishBodySchema.parse({})).toThrow();
      expect(() => quickDishStatusBodySchema.parse({})).toThrow();
    });

    it('blocks mass assignment on updates', () => {
      expect(() => updateDishBodySchema.parse({ weightedRating: 4.9 })).toThrow();
      expect(() => quickDishStatusBodySchema.parse({ name: 'Injected' })).toThrow();
    });
  });

  describe('createCategoryBodySchema', () => {
    it('accepts valid categories and rejects unknown fields', () => {
      const parsed = createCategoryBodySchema.parse({ name: 'Snacks', displayOrder: 2 });
      expect(parsed.displayOrder).toBe(2);
      expect(() => createCategoryBodySchema.parse({ name: 'Snacks', isActive: false })).toThrow();
    });
  });

  describe('discovery search & filter query schemas', () => {
    it('validates minRating, price range ordering, and sort options', () => {
      const ok = listPublicDishesQuerySchema.parse({
        q: 'Banyan',
        minPriceInr: '40',
        maxPriceInr: '90',
        minRating: '4',
        sort: 'newest',
      });
      expect(ok.minPriceInr).toBe(40);
      expect(ok.maxPriceInr).toBe(90);
      expect(ok.minRating).toBe(4);
      expect(ok.sort).toBe('newest');

      expect(() =>
        listPublicDishesQuerySchema.parse({ minPriceInr: '120', maxPriceInr: '60' })
      ).toThrow(/Minimum price/);
      expect(() => listPublicDishesQuerySchema.parse({ minRating: '6' })).toThrow();
      expect(() => listPublicDishesQuerySchema.parse({ sort: 'invalid' })).toThrow();
      expect(() => listPublicDishesQuerySchema.parse({ extraParam: '1' })).toThrow();
    });

    it('bounds discovery home query parameters', () => {
      expect(discoveryHomeQuerySchema.parse({})).toEqual({ limit: 4, maxBudgetInr: 80 });
      expect(() => discoveryHomeQuerySchema.parse({ limit: 50 })).toThrow();
      expect(() => discoveryHomeQuerySchema.parse({ maxBudgetInr: 0 })).toThrow();
    });
  });
});

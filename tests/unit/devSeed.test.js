import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { Category, Canteen, Dish } from '../../server/models/index.js';
import { evaluateSeedSafety } from '../../server/seeds/devSeed.js';
import { DEV_CANTEENS, DEV_CATEGORIES, DEV_DISHES } from '../../server/seeds/devSeedData.js';

describe('development seed safety & dataset integrity', () => {
  it('blocks execution in production, without confirm flag, or when MONGODB_URI is missing', () => {
    expect(
      evaluateSeedSafety({ nodeEnv: 'production', hasConfirmFlag: true, hasMongoUri: true }).allowed
    ).toBe(false);
    expect(
      evaluateSeedSafety({ nodeEnv: 'development', hasConfirmFlag: false, hasMongoUri: true })
        .allowed
    ).toBe(false);
    expect(
      evaluateSeedSafety({ nodeEnv: 'development', hasConfirmFlag: true, hasMongoUri: false })
        .allowed
    ).toBe(false);
    expect(
      evaluateSeedSafety({ nodeEnv: 'development', hasConfirmFlag: true, hasMongoUri: true })
        .allowed
    ).toBe(true);
  });

  it('passes Mongoose validation and referential consistency across all fictional seed records', async () => {
    const categorySlugs = new Set();
    for (const cat of DEV_CATEGORIES) {
      expect(categorySlugs.has(cat.slug)).toBe(false);
      categorySlugs.add(cat.slug);
      await new Category(cat).validate();
    }

    const canteenSlugs = new Set();
    for (const canteen of DEV_CANTEENS) {
      expect(canteenSlugs.has(canteen.slug)).toBe(false);
      canteenSlugs.add(canteen.slug);
      await new Canteen(canteen).validate();
    }

    const dishKeys = new Set();
    for (const item of DEV_DISHES) {
      expect(canteenSlugs.has(item.canteenSlug)).toBe(true);
      expect(categorySlugs.has(item.categorySlug)).toBe(true);
      const uniqueKey = `${item.canteenSlug}:${item.slug}`;
      expect(dishKeys.has(uniqueKey)).toBe(false);
      dishKeys.add(uniqueKey);

      const fields = { ...item };
      delete fields.canteenSlug;
      delete fields.categorySlug;
      const doc = new Dish({
        ...fields,
        canteenId: new mongoose.Types.ObjectId(),
        categoryId: new mongoose.Types.ObjectId(),
      });
      await doc.validate();
    }
  });
});

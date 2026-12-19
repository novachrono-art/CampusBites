import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Category, Canteen, Dish } from '../models/index.js';
import { DEV_CANTEENS, DEV_CATEGORIES, DEV_DISHES } from './devSeedData.js';

/**
 * Pure safety gate ensuring seed script never executes automatically or in production.
 */
export function evaluateSeedSafety({ nodeEnv, hasConfirmFlag, hasMongoUri }) {
  if (nodeEnv === 'production') {
    return {
      allowed: false,
      reason: 'Refusing to run devSeed.js when NODE_ENV is production.',
    };
  }
  if (!hasConfirmFlag) {
    return {
      allowed: false,
      reason:
        'Missing required flag --confirm-dev-seed. Usage: node server/seeds/devSeed.js --confirm-dev-seed',
    };
  }
  if (!hasMongoUri) {
    return {
      allowed: false,
      reason: 'MONGODB_URI is blank. Configure a development MongoDB URI before seeding.',
    };
  }
  return { allowed: true, reason: 'ok' };
}

async function runDevSeed() {
  const hasConfirmFlag = process.argv.includes('--confirm-dev-seed');
  const gate = evaluateSeedSafety({
    nodeEnv: env.NODE_ENV,
    hasConfirmFlag,
    hasMongoUri: env.capabilities.database,
  });

  if (!gate.allowed) {
    logger.warn('Development seed aborted by safety gate', { reason: gate.reason });
    process.exitCode = 1;
    return;
  }

  const connection = await connectDatabase();
  if (!connection.connected) {
    logger.error('Development seed aborted because database connection failed', {
      reason: connection.reason,
    });
    process.exitCode = 1;
    return;
  }

  try {
    let categoriesUpserted = 0;
    const categoryIdBySlug = new Map();

    for (const cat of DEV_CATEGORIES) {
      const result = await Category.findOneAndUpdate(
        { slug: cat.slug },
        { $setOnInsert: { ...cat, isActive: true } },
        { upsert: true, new: true, runValidators: true }
      );
      categoryIdBySlug.set(cat.slug, result._id);
      if (result.createdAt.getTime() === result.updatedAt.getTime()) {
        categoriesUpserted += 1;
      }
    }

    let canteensUpserted = 0;
    const canteenIdBySlug = new Map();

    for (const canteen of DEV_CANTEENS) {
      const result = await Canteen.findOneAndUpdate(
        { slug: canteen.slug },
        { $setOnInsert: { ...canteen, isActive: true } },
        { upsert: true, new: true, runValidators: true }
      );
      canteenIdBySlug.set(canteen.slug, result._id);
      if (result.createdAt.getTime() === result.updatedAt.getTime()) {
        canteensUpserted += 1;
      }
    }

    let dishesUpserted = 0;
    for (const item of DEV_DISHES) {
      const canteenId = canteenIdBySlug.get(item.canteenSlug);
      const categoryId = categoryIdBySlug.get(item.categorySlug);
      if (!canteenId || !categoryId) {
        throw new Error(
          `Seed referential mismatch for dish "${item.slug}" (canteen=${item.canteenSlug}, category=${item.categorySlug})`
        );
      }

      const dishFields = { ...item };
      delete dishFields.canteenSlug;
      delete dishFields.categorySlug;
      const result = await Dish.findOneAndUpdate(
        { canteenId, slug: dishFields.slug },
        { $setOnInsert: { ...dishFields, canteenId, categoryId, isActive: true } },
        { upsert: true, new: true, runValidators: true }
      );
      if (result.createdAt.getTime() === result.updatedAt.getTime()) {
        dishesUpserted += 1;
      }
    }

    // Refresh denormalized dish counts for seeded canteens.
    for (const canteenId of canteenIdBySlug.values()) {
      const count = await Dish.countDocuments({ canteenId, isActive: true });
      await Canteen.updateOne({ _id: canteenId }, { $set: { dishCount: count } });
    }

    logger.info('Development seed completed idempotently', {
      categoriesProcessed: DEV_CATEGORIES.length,
      categoriesInserted: categoriesUpserted,
      canteensProcessed: DEV_CANTEENS.length,
      canteensInserted: canteensUpserted,
      dishesProcessed: DEV_DISHES.length,
      dishesInserted: dishesUpserted,
    });
  } finally {
    await disconnectDatabase();
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runDevSeed().catch((err) => {
    logger.error('Development seed failed', {
      errorName: err?.name,
      errorCode: err?.code,
      message: err?.message,
    });
    process.exit(1);
  });
}

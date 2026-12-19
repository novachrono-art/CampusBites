import 'dotenv/config';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { createMongooseReviewRepos } from '../services/reviewRepositories.js';
import { createReviewService } from '../services/review.service.js';

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const dishArg = args.find((arg) => arg.startsWith('--dish-id='));
  const dishId = dishArg ? dishArg.slice('--dish-id='.length).trim() : null;

  if (!env.capabilities.database) {
    logger.error('MONGODB_URI is not configured; cannot reconcile rating aggregates.');
    process.exitCode = 1;
    return;
  }

  const conn = await connectDatabase();
  if (!conn.connected) {
    logger.error('Unable to connect to MongoDB Atlas for rating reconciliation.');
    process.exitCode = 1;
    return;
  }

  try {
    const repos = createMongooseReviewRepos({ logger });
    const service = createReviewService({
      ...repos,
      priorWeight: env.RATING_PRIOR_WEIGHT,
      windowDays: env.TRENDING_WINDOW_DAYS,
      halfLifeDays: env.TRENDING_HALF_LIFE_DAYS,
      logger,
    });
    const report = await service.reconcileRatings({ dishId, dryRun });
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err) => {
  logger.error('Rating reconciliation failed', { errorName: err?.name, errorCode: err?.code });
  process.exit(1);
});

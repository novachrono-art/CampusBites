import { Router } from 'express';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireDatabase as defaultRequireDatabase } from '../middleware/requireConfig.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { requireRoles } from '../middleware/authorize.js';
import { reviewWriteRateLimiter } from '../middleware/rateLimiter.js';
import { User } from '../models/User.js';
import { createMongooseReviewRepos } from '../services/reviewRepositories.js';
import { createMongooseAdminRepos } from '../services/adminRepositories.js';
import { createAuditLogger } from '../services/auditLog.service.js';
import { createReviewService } from '../services/review.service.js';
import { createReviewController } from '../controllers/review.controller.js';
import {
  adminModerationQueueQuerySchema,
  createReviewBodySchema,
  listDishReviewsQuerySchema,
  listMyReviewsQuerySchema,
  moderateReviewBodySchema,
  reconcileRatingsBodySchema,
  reviewDishParamsSchema,
  reviewIdParamsSchema,
  updateReviewBodySchema,
} from '../validators/review.validator.js';

export function createReviewRouters({
  envConfig = env,
  repos: injectedRepos,
  requireDatabase = defaultRequireDatabase,
  findUserById = (userId) => User.findById(userId).exec(),
  disableRateLimit = false,
  clock,
  auditLogger,
} = {}) {
  const repos = injectedRepos || createMongooseReviewRepos({ logger });
  const resolvedAuditLogger =
    auditLogger !== undefined
      ? auditLogger
      : injectedRepos
        ? null
        : createAuditLogger({ auditRepo: createMongooseAdminRepos().auditRepo, logger });
  const service = createReviewService({
    ...repos,
    priorWeight: envConfig.RATING_PRIOR_WEIGHT ?? 5,
    windowDays: envConfig.TRENDING_WINDOW_DAYS ?? 30,
    halfLifeDays: envConfig.TRENDING_HALF_LIFE_DAYS ?? 7,
    clock,
    logger,
    auditLogger: resolvedAuditLogger,
  });
  const controller = createReviewController(service);
  const authenticate = createAuthenticate({ envConfig, findUserById });
  const writeLimit = disableRateLimit ? (_req, _res, next) => next() : reviewWriteRateLimiter;

  // Mounted at /api/v1/dishes
  const dishReviewRouter = Router();
  dishReviewRouter.get(
    '/:dishId/reviews',
    requireDatabase,
    validate({ params: reviewDishParamsSchema, query: listDishReviewsQuerySchema }),
    asyncHandler(controller.listDishReviews)
  );
  dishReviewRouter.get(
    '/:dishId/reviews/me',
    requireDatabase,
    authenticate,
    validate({ params: reviewDishParamsSchema }),
    asyncHandler(controller.getMyReviewForDish)
  );
  dishReviewRouter.post(
    '/:dishId/reviews',
    requireDatabase,
    authenticate,
    writeLimit,
    validate({ params: reviewDishParamsSchema, body: createReviewBodySchema }),
    asyncHandler(controller.createReview)
  );

  // Mounted at /api/v1/reviews
  const reviewRouter = Router();
  reviewRouter.get(
    '/me',
    requireDatabase,
    authenticate,
    validate({ query: listMyReviewsQuerySchema }),
    asyncHandler(controller.listMyReviews)
  );
  reviewRouter.patch(
    '/:reviewId',
    requireDatabase,
    authenticate,
    writeLimit,
    validate({ params: reviewIdParamsSchema, body: updateReviewBodySchema }),
    asyncHandler(controller.updateReview)
  );
  reviewRouter.delete(
    '/:reviewId',
    requireDatabase,
    authenticate,
    writeLimit,
    validate({ params: reviewIdParamsSchema }),
    asyncHandler(controller.deleteReview)
  );

  // Mounted at /api/v1/admin
  const adminReviewRouter = Router();
  const adminGuard = [requireDatabase, authenticate, requireRoles('admin')];
  adminReviewRouter.get(
    '/reviews',
    ...adminGuard,
    validate({ query: adminModerationQueueQuerySchema }),
    asyncHandler(controller.listModerationQueue)
  );
  adminReviewRouter.patch(
    '/reviews/:reviewId/moderate',
    ...adminGuard,
    validate({ params: reviewIdParamsSchema, body: moderateReviewBodySchema }),
    asyncHandler(controller.moderateReview)
  );
  adminReviewRouter.post(
    '/ratings/reconcile',
    ...adminGuard,
    validate({ body: reconcileRatingsBodySchema }),
    asyncHandler(controller.reconcileRatings)
  );

  return {
    dishReviewRouter,
    reviewRouter,
    adminReviewRouter,
  };
}

const defaultReviewRouters = createReviewRouters();

export const dishReviewRouter = defaultReviewRouters.dishReviewRouter;
export const reviewRouter = defaultReviewRouters.reviewRouter;
export const adminReviewRouter = defaultReviewRouters.adminReviewRouter;

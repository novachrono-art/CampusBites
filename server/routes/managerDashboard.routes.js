import { Router } from 'express';
import { env } from '../config/env.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireDatabase as defaultRequireDatabase } from '../middleware/requireConfig.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { requireRoles } from '../middleware/authorize.js';
import { requireCanteenAccess } from '../middleware/canteenAccess.js';
import { User } from '../models/User.js';
import { createMongooseManagerDashboardRepos } from '../services/managerDashboardRepositories.js';
import { createManagerDashboardService } from '../services/managerDashboard.service.js';
import { createManagerDashboardController } from '../controllers/managerDashboard.controller.js';
import {
  managerAnalyticsQuerySchema,
  managerCanteenIdParamsSchema,
  managerReviewsQuerySchema,
} from '../validators/managerDashboard.validator.js';

export function createManagerDashboardRouter({
  envConfig = env,
  repos = createMongooseManagerDashboardRepos(),
  requireDatabase = defaultRequireDatabase,
  findUserById = (userId) => User.findById(userId).exec(),
  clock,
} = {}) {
  const service = createManagerDashboardService({
    ...repos,
    clock,
  });
  const controller = createManagerDashboardController(service);
  const authenticate = createAuthenticate({ envConfig, findUserById });

  const router = Router();
  const guard = [requireDatabase, authenticate, requireRoles('canteen_manager', 'admin')];

  router.get(
    '/:canteenId/analytics',
    ...guard,
    validate({ params: managerCanteenIdParamsSchema, query: managerAnalyticsQuerySchema }),
    requireCanteenAccess((req) => req.validated.params.canteenId),
    asyncHandler(controller.getAnalytics)
  );

  router.get(
    '/:canteenId/reviews',
    ...guard,
    validate({ params: managerCanteenIdParamsSchema, query: managerReviewsQuerySchema }),
    requireCanteenAccess((req) => req.validated.params.canteenId),
    asyncHandler(controller.listReviews)
  );

  return router;
}

export const managerDashboardRouter = createManagerDashboardRouter();

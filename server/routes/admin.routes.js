import { Router } from 'express';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireDatabase as defaultRequireDatabase } from '../middleware/requireConfig.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { requireRoles } from '../middleware/authorize.js';
import { User } from '../models/User.js';
import { createMongooseAdminRepos } from '../services/adminRepositories.js';
import { createAuditLogger } from '../services/auditLog.service.js';
import { createAdminService } from '../services/admin.service.js';
import { createAdminController } from '../controllers/admin.controller.js';
import {
  adminUserIdParamsSchema,
  listAdminUsersQuerySchema,
  listAuditLogsQuerySchema,
  platformAnalyticsQuerySchema,
  updateAdminUserBodySchema,
} from '../validators/admin.validator.js';

export function createAdminRouter({
  envConfig = env,
  repos = createMongooseAdminRepos(),
  auditLogger,
  requireDatabase = defaultRequireDatabase,
  findUserById = (userId) => User.findById(userId).exec(),
} = {}) {
  const resolvedAuditLogger =
    auditLogger !== undefined
      ? auditLogger
      : createAuditLogger({ auditRepo: repos.auditRepo, logger });

  const service = createAdminService({
    ...repos,
    auditLogger: resolvedAuditLogger,
    logger,
  });
  const controller = createAdminController(service);
  const authenticate = createAuthenticate({ envConfig, findUserById });

  const router = Router();
  router.use(requireDatabase, authenticate, requireRoles('admin'));

  router.get('/overview', asyncHandler(controller.overview));
  router.get(
    '/analytics',
    validate({ query: platformAnalyticsQuerySchema }),
    asyncHandler(controller.analytics)
  );
  router.get(
    '/users',
    validate({ query: listAdminUsersQuerySchema }),
    asyncHandler(controller.listUsers)
  );
  router.get(
    '/users/:userId',
    validate({ params: adminUserIdParamsSchema }),
    asyncHandler(controller.getUser)
  );
  router.patch(
    '/users/:userId',
    validate({ params: adminUserIdParamsSchema, body: updateAdminUserBodySchema }),
    asyncHandler(controller.updateUser)
  );
  router.get(
    '/audit-logs',
    validate({ query: listAuditLogsQuerySchema }),
    asyncHandler(controller.listAuditLogs)
  );

  return router;
}

export const adminRouter = createAdminRouter();
export default adminRouter;

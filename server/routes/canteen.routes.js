import { Router } from 'express';
import { env } from '../config/env.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireDatabase as defaultRequireDatabase } from '../middleware/requireConfig.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { requireRoles } from '../middleware/authorize.js';
import { requireCanteenAccess } from '../middleware/canteenAccess.js';
import { User } from '../models/User.js';
import { createMongooseCanteenRepos } from '../services/canteenRepositories.js';
import { createMongooseAdminRepos } from '../services/adminRepositories.js';
import { createAuditLogger } from '../services/auditLog.service.js';
import { createCanteenService } from '../services/canteen.service.js';
import { createCanteenController } from '../controllers/canteen.controller.js';
import {
  addManagerBodySchema,
  adminUpdateCanteenBodySchema,
  canteenIdOrSlugParamsSchema,
  canteenIdParamsSchema,
  canteenManagerParamsSchema,
  createCanteenBodySchema,
  listAdminCanteensQuerySchema,
  listCanteenDishesQuerySchema,
  listEligibleManagersQuerySchema,
  listManagerCanteensQuerySchema,
  listPublicCanteensQuerySchema,
  managerUpdateCanteenBodySchema,
  replaceManagersBodySchema,
} from '../validators/canteen.validator.js';

export function createCanteenRouters({
  envConfig = env,
  repos: injectedRepos,
  requireDatabase = defaultRequireDatabase,
  findUserById = (userId) => User.findById(userId).exec(),
  clock,
  auditLogger,
} = {}) {
  const repos = injectedRepos || createMongooseCanteenRepos();
  const resolvedAuditLogger =
    auditLogger !== undefined
      ? auditLogger
      : injectedRepos
        ? null
        : createAuditLogger({ auditRepo: createMongooseAdminRepos().auditRepo });
  const service = createCanteenService({
    ...repos,
    clock,
    auditLogger: resolvedAuditLogger,
  });
  const controller = createCanteenController(service);
  const authenticate = createAuthenticate({ envConfig, findUserById });

  const publicRouter = Router();
  publicRouter.get(
    '/',
    requireDatabase,
    validate({ query: listPublicCanteensQuerySchema }),
    asyncHandler(controller.listPublic)
  );
  publicRouter.get(
    '/:idOrSlug',
    requireDatabase,
    validate({ params: canteenIdOrSlugParamsSchema }),
    asyncHandler(controller.getPublicDetail)
  );
  publicRouter.get(
    '/:idOrSlug/dishes',
    requireDatabase,
    validate({ params: canteenIdOrSlugParamsSchema, query: listCanteenDishesQuerySchema }),
    asyncHandler(controller.listPublicDishes)
  );

  const managerAuth = [requireDatabase, authenticate, requireRoles('canteen_manager', 'admin')];
  const managerRouter = Router();
  managerRouter.get(
    '/',
    ...managerAuth,
    validate({ query: listManagerCanteensQuerySchema }),
    asyncHandler(controller.listManager)
  );
  managerRouter.patch(
    '/:canteenId',
    ...managerAuth,
    validate({ params: canteenIdParamsSchema, body: managerUpdateCanteenBodySchema }),
    requireCanteenAccess((req) => req.validated.params.canteenId),
    asyncHandler(controller.updateByManager)
  );

  const adminRouter = Router();
  adminRouter.use(requireDatabase, authenticate, requireRoles('admin'));
  adminRouter.get(
    '/',
    validate({ query: listAdminCanteensQuerySchema }),
    asyncHandler(controller.listAdmin)
  );
  adminRouter.get(
    '/managers',
    validate({ query: listEligibleManagersQuerySchema }),
    asyncHandler(controller.listEligibleManagers)
  );
  adminRouter.post(
    '/',
    validate({ body: createCanteenBodySchema }),
    asyncHandler(controller.create)
  );
  adminRouter.patch(
    '/:canteenId',
    validate({ params: canteenIdParamsSchema, body: adminUpdateCanteenBodySchema }),
    asyncHandler(controller.updateByAdmin)
  );
  adminRouter.post(
    '/:canteenId/archive',
    validate({ params: canteenIdParamsSchema }),
    asyncHandler(controller.archive)
  );
  adminRouter.post(
    '/:canteenId/restore',
    validate({ params: canteenIdParamsSchema }),
    asyncHandler(controller.restore)
  );
  adminRouter.put(
    '/:canteenId/managers',
    validate({ params: canteenIdParamsSchema, body: replaceManagersBodySchema }),
    asyncHandler(controller.replaceManagers)
  );
  adminRouter.post(
    '/:canteenId/managers',
    validate({ params: canteenIdParamsSchema, body: addManagerBodySchema }),
    asyncHandler(controller.addManager)
  );
  adminRouter.delete(
    '/:canteenId/managers/:userId',
    validate({ params: canteenManagerParamsSchema }),
    asyncHandler(controller.removeManager)
  );

  return {
    publicCanteenRouter: publicRouter,
    managerCanteenRouter: managerRouter,
    adminCanteenRouter: adminRouter,
  };
}

const defaultRouters = createCanteenRouters();

export const publicCanteenRouter = defaultRouters.publicCanteenRouter;
export const managerCanteenRouter = defaultRouters.managerCanteenRouter;
export const adminCanteenRouter = defaultRouters.adminCanteenRouter;

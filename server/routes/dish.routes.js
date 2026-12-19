import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { MAX_IMAGE_BYTES } from '../utils/imageValidation.js';
import { validate } from '../middleware/validate.js';
import { requireDatabase as defaultRequireDatabase } from '../middleware/requireConfig.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { requireRoles } from '../middleware/authorize.js';
import { requireCanteenAccess } from '../middleware/canteenAccess.js';
import { User } from '../models/User.js';
import { createMongooseDishRepos } from '../services/dishRepositories.js';
import { createMongooseAdminRepos } from '../services/adminRepositories.js';
import { createAuditLogger } from '../services/auditLog.service.js';
import { createCloudinaryProvider } from '../services/providers/cloudinaryProvider.js';
import { createDishService } from '../services/dish.service.js';
import { createDishController } from '../controllers/dish.controller.js';
import {
  canteenIdForDishesParamsSchema,
  categoryIdParamsSchema,
  createCategoryBodySchema,
  createDishBodySchema,
  deleteImageBodySchema,
  discoveryHomeQuerySchema,
  dishIdParamsSchema,
  listManagedDishesQuerySchema,
  listPublicDishesQuerySchema,
  quickDishStatusBodySchema,
  updateCategoryBodySchema,
  updateDishBodySchema,
  uploadImageBodySchema,
} from '../validators/dish.validator.js';
import { rankingListQuerySchema } from '../validators/review.validator.js';

const uploadSingleImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
}).single('image');

export function createDishRouters({
  envConfig = env,
  repos: injectedRepos,
  cloudinaryProvider = createCloudinaryProvider({ envConfig }),
  requireDatabase = defaultRequireDatabase,
  findUserById = (userId) => User.findById(userId).exec(),
  clock,
  auditLogger,
} = {}) {
  const repos = injectedRepos || createMongooseDishRepos();
  const resolvedAuditLogger =
    auditLogger !== undefined
      ? auditLogger
      : injectedRepos
        ? null
        : createAuditLogger({ auditRepo: createMongooseAdminRepos().auditRepo, logger });
  const service = createDishService({
    ...repos,
    cloudinaryProvider,
    logger,
    clock,
    auditLogger: resolvedAuditLogger,
  });
  const controller = createDishController(service);
  const authenticate = createAuthenticate({ envConfig, findUserById });

  const categoryRouter = Router();
  categoryRouter.get('/', requireDatabase, asyncHandler(controller.listPublicCategories));

  const publicDishRouter = Router();
  publicDishRouter.get(
    '/',
    requireDatabase,
    validate({ query: listPublicDishesQuerySchema }),
    asyncHandler(controller.listPublicDishes)
  );
  publicDishRouter.get(
    '/home',
    requireDatabase,
    validate({ query: discoveryHomeQuerySchema }),
    asyncHandler(controller.getDiscoveryHome)
  );
  publicDishRouter.get(
    '/top-rated',
    requireDatabase,
    validate({ query: rankingListQuerySchema }),
    asyncHandler(controller.listTopRatedDishes)
  );
  publicDishRouter.get(
    '/trending',
    requireDatabase,
    validate({ query: rankingListQuerySchema }),
    asyncHandler(controller.listTrendingDishes)
  );
  publicDishRouter.get(
    '/:dishId',
    requireDatabase,
    validate({ params: dishIdParamsSchema }),
    asyncHandler(controller.getPublicDishDetail)
  );

  const managerDishRouter = Router();
  managerDishRouter.use(requireDatabase, authenticate, requireRoles('canteen_manager', 'admin'));
  managerDishRouter.get(
    '/canteens/:canteenId/dishes',
    validate({ params: canteenIdForDishesParamsSchema, query: listManagedDishesQuerySchema }),
    requireCanteenAccess((req) => req.validated.params.canteenId),
    asyncHandler(controller.listManagedDishesByCanteen)
  );
  managerDishRouter.post(
    '/canteens/:canteenId/dishes',
    validate({ params: canteenIdForDishesParamsSchema, body: createDishBodySchema }),
    requireCanteenAccess((req) => req.validated.params.canteenId),
    asyncHandler(controller.createDish)
  );
  managerDishRouter.patch(
    '/dishes/:dishId',
    validate({ params: dishIdParamsSchema, body: updateDishBodySchema }),
    asyncHandler(controller.updateDish)
  );
  managerDishRouter.patch(
    '/dishes/:dishId/quick-status',
    validate({ params: dishIdParamsSchema, body: quickDishStatusBodySchema }),
    asyncHandler(controller.quickUpdateDishStatus)
  );
  managerDishRouter.post(
    '/dishes/:dishId/archive',
    validate({ params: dishIdParamsSchema }),
    asyncHandler(controller.archiveDish)
  );
  managerDishRouter.post(
    '/dishes/:dishId/restore',
    validate({ params: dishIdParamsSchema }),
    asyncHandler(controller.restoreDish)
  );

  const uploadRouter = Router();
  uploadRouter.use(requireDatabase, authenticate, requireRoles('canteen_manager', 'admin'));
  uploadRouter.post(
    '/image',
    uploadSingleImage,
    validate({ body: uploadImageBodySchema }),
    requireCanteenAccess((req) => req.validated.body.canteenId),
    asyncHandler(controller.uploadImage)
  );
  uploadRouter.delete(
    '/image',
    validate({ body: deleteImageBodySchema }),
    requireCanteenAccess((req) => req.validated.body.canteenId),
    asyncHandler(controller.deleteImage)
  );

  const adminCategoryRouter = Router();
  adminCategoryRouter.use(requireDatabase, authenticate, requireRoles('admin'));
  adminCategoryRouter.get('/', asyncHandler(controller.listAdminCategories));
  adminCategoryRouter.post(
    '/',
    validate({ body: createCategoryBodySchema }),
    asyncHandler(controller.createCategory)
  );
  adminCategoryRouter.patch(
    '/:categoryId',
    validate({ params: categoryIdParamsSchema, body: updateCategoryBodySchema }),
    asyncHandler(controller.updateCategory)
  );

  return {
    categoryRouter,
    publicDishRouter,
    managerDishRouter,
    uploadRouter,
    adminCategoryRouter,
  };
}

const defaultDishRouters = createDishRouters();

export const categoryRouter = defaultDishRouters.categoryRouter;
export const publicDishRouter = defaultDishRouters.publicDishRouter;
export const managerDishRouter = defaultDishRouters.managerDishRouter;
export const uploadRouter = defaultDishRouters.uploadRouter;
export const adminCategoryRouter = defaultDishRouters.adminCategoryRouter;

import { Router } from 'express';
import healthRoutes from './health.routes.js';
import defaultAuthRoutes from './auth.routes.js';
import defaultUserRoutes from './user.routes.js';
import {
  publicCanteenRouter as defaultPublicCanteenRoutes,
  managerCanteenRouter as defaultManagerCanteenRoutes,
  adminCanteenRouter as defaultAdminCanteenRoutes,
} from './canteen.routes.js';
import {
  categoryRouter as defaultCategoryRoutes,
  publicDishRouter as defaultPublicDishRoutes,
  managerDishRouter as defaultManagerDishRoutes,
  uploadRouter as defaultUploadRoutes,
  adminCategoryRouter as defaultAdminCategoryRoutes,
} from './dish.routes.js';
import {
  dishReviewRouter as defaultDishReviewRoutes,
  reviewRouter as defaultReviewRoutes,
  adminReviewRouter as defaultAdminReviewRoutes,
} from './review.routes.js';
import { managerDashboardRouter as defaultManagerDashboardRoutes } from './managerDashboard.routes.js';
import { adminRouter as defaultAdminRoutes } from './admin.routes.js';

export function createApiV1Router({
  authRouter = defaultAuthRoutes,
  userRouter = defaultUserRoutes,
  publicCanteenRouter = defaultPublicCanteenRoutes,
  managerCanteenRouter = defaultManagerCanteenRoutes,
  adminCanteenRouter = defaultAdminCanteenRoutes,
  categoryRouter = defaultCategoryRoutes,
  publicDishRouter = defaultPublicDishRoutes,
  managerDishRouter = defaultManagerDishRoutes,
  uploadRouter = defaultUploadRoutes,
  adminCategoryRouter = defaultAdminCategoryRoutes,
  dishReviewRouter = defaultDishReviewRoutes,
  reviewRouter = defaultReviewRoutes,
  adminReviewRouter = defaultAdminReviewRoutes,
  managerDashboardRouter = defaultManagerDashboardRoutes,
  adminRouter = defaultAdminRoutes,
} = {}) {
  const router = Router();

  router.use('/health', healthRoutes);
  router.use('/auth', authRouter);
  router.use('/users', userRouter);
  router.use('/categories', categoryRouter);
  router.use('/dishes', dishReviewRouter);
  router.use('/dishes', publicDishRouter);
  router.use('/reviews', reviewRouter);
  router.use('/canteens', publicCanteenRouter);
  router.use('/manager/canteens', managerDashboardRouter);
  router.use('/manager/canteens', managerCanteenRouter);
  router.use('/manager', managerDishRouter);
  router.use('/uploads', uploadRouter);
  router.use('/admin/canteens', adminCanteenRouter);
  router.use('/admin/categories', adminCategoryRouter);
  router.use('/admin', adminReviewRouter);
  router.use('/admin', adminRouter);

  return router;
}

export default createApiV1Router();

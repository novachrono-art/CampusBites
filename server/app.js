import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { requestLoggerMiddleware } from './middleware/requestLogger.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { notFoundApiHandler, errorHandler } from './middleware/errorHandler.js';
import apiV1Routes, { createApiV1Router } from './routes/index.js';

export function createApp({
  attachFrontend,
  authRouter,
  userRouter,
  publicCanteenRouter,
  managerCanteenRouter,
  adminCanteenRouter,
  categoryRouter,
  publicDishRouter,
  managerDishRouter,
  uploadRouter,
  adminCategoryRouter,
  dishReviewRouter,
  reviewRouter,
  adminReviewRouter,
  managerDashboardRouter,
  adminRouter,
} = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(requestIdMiddleware);
  app.use(requestLoggerMiddleware);

  app.use(
    helmet({
      // Allow AI Studio preview iframe & Vite dev server scripts in non-production
      contentSecurityPolicy: env.isProduction ? undefined : false,
      crossOriginEmbedderPolicy: false,
      frameguard: env.isProduction ? { action: 'sameorigin' } : false,
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        // Same-origin or server-to-server requests send no Origin header
        if (!origin) return callback(null, true);
        if (!env.isProduction) return callback(null, true);
        if (env.allowedOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Requested-With'],
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  const hasOverrides =
    authRouter ||
    userRouter ||
    publicCanteenRouter ||
    managerCanteenRouter ||
    adminCanteenRouter ||
    categoryRouter ||
    publicDishRouter ||
    managerDishRouter ||
    uploadRouter ||
    adminCategoryRouter ||
    dishReviewRouter ||
    reviewRouter ||
    adminReviewRouter ||
    managerDashboardRouter ||
    adminRouter;
  const v1Router = hasOverrides
    ? createApiV1Router({
        authRouter,
        userRouter,
        publicCanteenRouter,
        managerCanteenRouter,
        adminCanteenRouter,
        categoryRouter,
        publicDishRouter,
        managerDishRouter,
        uploadRouter,
        adminCategoryRouter,
        dishReviewRouter,
        reviewRouter,
        adminReviewRouter,
        managerDashboardRouter,
        adminRouter,
      })
    : apiV1Routes;

  app.use('/api/v1', apiRateLimiter, v1Router);
  app.use('/api/v1/*', notFoundApiHandler);

  // Explicit fallback for any unversioned /api/* calls
  app.use('/api/*', notFoundApiHandler);

  if (typeof attachFrontend === 'function') {
    attachFrontend(app);
  }

  app.use(errorHandler);

  return app;
}

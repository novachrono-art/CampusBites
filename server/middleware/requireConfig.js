import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export function createRequireConfig(
  envConfig = env,
  isDbConnected = () => mongoose.connection.readyState === 1
) {
  function requireDatabase(_req, _res, next) {
    if (!envConfig.capabilities.database) {
      return next(AppError.serviceNotConfigured('Database service', envConfig.missing.database));
    }
    if (!isDbConnected()) {
      return next(
        new AppError(
          503,
          'SERVICE_UNAVAILABLE',
          'Database is temporarily unavailable. Please try again shortly.'
        )
      );
    }
    return next();
  }

  function requireAuthConfig(_req, _res, next) {
    if (!envConfig.capabilities.auth) {
      return next(AppError.serviceNotConfigured('Authentication service', envConfig.missing.auth));
    }
    return next();
  }

  return {
    requireDatabase,
    requireAuthConfig,
  };
}

const defaultConfigGuards = createRequireConfig();

export const requireDatabase = defaultConfigGuards.requireDatabase;
export const requireAuthConfig = defaultConfigGuards.requireAuthConfig;

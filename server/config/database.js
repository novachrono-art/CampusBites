import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

let listenersRegistered = false;

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

function registerListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    logger.info('MongoDB connection established', { state: 'connected' });
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB connection disconnected', { state: 'disconnected' });
  });

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error', {
      errorName: err?.name,
      errorCode: err?.code,
      message: 'Database connection encountered an error',
    });
  });
}

export function getDatabaseStatus() {
  const readyState = mongoose.connection.readyState;
  return {
    configured: env.capabilities.database,
    connected: readyState === 1,
    state: env.capabilities.database ? READY_STATE_LABELS[readyState] || 'unknown' : 'unconfigured',
  };
}

/**
 * Connects to MongoDB Atlas via Mongoose when MONGODB_URI is configured.
 * Leaves the app running cleanly in unconfigured mode when missing in development preview.
 */
export async function connectDatabase() {
  if (!env.capabilities.database) {
    logger.warn('MongoDB URI is not configured; running without persistent database connection', {
      missingEnv: env.missing.database,
    });
    return { connected: false, reason: 'unconfigured' };
  }

  registerListeners();
  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 20,
      autoIndex: !env.isProduction,
    });
    return { connected: true, reason: 'connected' };
  } catch (err) {
    logger.error('Failed to connect to MongoDB Atlas during startup', {
      errorName: err?.name,
      errorCode: err?.code,
    });
    return { connected: false, reason: 'connection_failed' };
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState === 0) return;
  try {
    await mongoose.connection.close(false);
    logger.info('MongoDB connection closed gracefully');
  } catch (err) {
    logger.error('Error while closing MongoDB connection', { errorName: err?.name });
  }
}

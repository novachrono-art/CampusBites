import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { createApp } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

async function startServer() {
  await connectDatabase();

  let vite = null;
  if (!env.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      root: ROOT_DIR,
      server: { middlewareMode: true },
      appType: 'spa',
    });
  }

  const app = createApp({
    attachFrontend(expressApp) {
      if (vite) {
        expressApp.use((req, res, next) => {
          if (req.path.startsWith('/api/')) return next();
          return vite.middlewares(req, res, next);
        });
      } else if (fs.existsSync(DIST_DIR)) {
        expressApp.use(express.static(DIST_DIR));
        expressApp.get('*', (req, res, next) => {
          if (req.path.startsWith('/api/')) return next();
          return res.sendFile(path.join(DIST_DIR, 'index.html'));
        });
      } else {
        logger.warn('Production build directory dist/ not found; serving API routes only', {
          expectedDir: 'dist',
        });
      }
    },
  });

  const server = app.listen(env.PORT, '0.0.0.0', () => {
    logger.info('CampusBites server started', {
      port: env.PORT,
      environment: env.NODE_ENV,
      databaseConfigured: env.capabilities.database,
    });
  });

  const shutdown = async (signal) => {
    logger.info('Shutdown signal received', { signal });
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });

    setTimeout(() => {
      logger.error('Forced exit after shutdown timeout');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  logger.error('Fatal startup error', {
    errorName: err?.name,
    errorCode: err?.code,
    message: err?.message,
  });
  process.exit(1);
});

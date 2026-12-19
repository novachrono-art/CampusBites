import { logger } from '../config/logger.js';

export function requestLoggerMiddleware(req, res, next) {
  const startedAt = Date.now();

  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    const path = req.originalUrl?.split('?')[0] || req.path;

    // Skip noisy static asset logs in development
    if (
      path.startsWith('/@') ||
      path.startsWith('/node_modules/') ||
      path.startsWith('/src/') ||
      path.endsWith('.map')
    ) {
      return;
    }

    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level]('HTTP request completed', {
      requestId: req.id,
      method: req.method,
      path,
      statusCode: res.statusCode,
      durationMs,
    });
  });

  next();
}

import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function toOrigin(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function getRequestOriginHost(req) {
  const forwardedHost = req.get?.('x-forwarded-host');
  const host =
    (typeof forwardedHost === 'string' && forwardedHost.split(',')[0].trim()) || req.get?.('host');
  return host ? host.toLowerCase() : null;
}

/**
 * Origin/Referer CSRF check for cookie-authenticated state-changing endpoints.
 * Rejects cross-origin browser requests while allowing same-origin requests
 * and configured CLIENT_URL / APP_URL origins.
 */
export function createCsrfOriginCheck(envConfig = env) {
  const allowedOriginSet = new Set(
    (envConfig.allowedOrigins || []).map((entry) => toOrigin(entry)).filter(Boolean)
  );

  return (req, _res, next) => {
    if (!STATE_CHANGING_METHODS.has(req.method)) {
      return next();
    }

    const rawOrigin = req.get?.('origin');
    const rawReferer = req.get?.('referer');
    const sourceOrigin = toOrigin(rawOrigin) || toOrigin(rawReferer);

    // Requests without Origin or Referer (e.g., server-to-server, CLI tests) pass.
    if (!rawOrigin && !rawReferer) {
      return next();
    }

    // Explicit "null" origin (e.g., sandboxed iframe or file://) is rejected.
    if (rawOrigin === 'null' || !sourceOrigin) {
      return next(AppError.forbidden('Cross-origin request denied.'));
    }

    if (allowedOriginSet.has(sourceOrigin)) {
      return next();
    }

    const requestHost = getRequestOriginHost(req);
    try {
      const sourceHost = new URL(sourceOrigin).host.toLowerCase();
      if (requestHost && sourceHost === requestHost) {
        return next();
      }
    } catch {
      return next(AppError.forbidden('Cross-origin request denied.'));
    }

    return next(AppError.forbidden('Cross-origin request denied.'));
  };
}

export const csrfOriginCheck = createCsrfOriginCheck(env);

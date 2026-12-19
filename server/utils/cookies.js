import { parseDurationToMs } from './duration.js';

export const REFRESH_COOKIE_NAME = 'cb_refresh';
export const SESSION_HINT_COOKIE_NAME = 'cb_session';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

function isSecureRequest(req, isProduction) {
  if (isProduction) return true;
  if (req?.secure) return true;
  const forwardedProto = req?.get?.('x-forwarded-proto');
  return typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https';
}

export function setRefreshCookies(res, req, refreshToken, { expiry, isProduction }) {
  const maxAge = parseDurationToMs(expiry, 7 * 24 * 60 * 60 * 1000);
  const secure = isSecureRequest(req, isProduction);

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
    maxAge,
  });

  // Non-sensitive flag cookie so the SPA knows whether to attempt silent token refresh on reload.
  res.cookie(SESSION_HINT_COOKIE_NAME, '1', {
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge,
  });
}

export function clearRefreshCookies(res, req, { isProduction }) {
  const secure = isSecureRequest(req, isProduction);

  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
  });

  res.clearCookie(SESSION_HINT_COOKIE_NAME, {
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/',
  });
}

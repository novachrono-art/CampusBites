import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { sendError } from '../utils/apiResponse.js';

function createLimitHandler(message) {
  return (req, res) => sendError(res, 429, 'RATE_LIMITED', message, [], req.id);
}

function normalizedIdentifierFromBody(req) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  return email || phone || 'anon';
}

function ipAndAccountKey(req) {
  const ipKey = ipKeyGenerator(req.ip || 'unknown');
  return `${ipKey}:${normalizedIdentifierFromBody(req)}`;
}

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createLimitHandler(
    'Too many requests from this network. Please try again in a few minutes.'
  ),
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipAndAccountKey,
  handler: createLimitHandler(
    'Too many authentication attempts. Please wait a few minutes and try again.'
  ),
});

export const otpRequestRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipAndAccountKey,
  handler: createLimitHandler(
    'Too many verification code requests. Please wait before requesting another code.'
  ),
});

export const otpVerifyRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipAndAccountKey,
  handler: createLimitHandler('Too many verification attempts. Please request a new code later.'),
});

export const passwordResetRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipAndAccountKey,
  handler: createLimitHandler('Too many password reset requests. Please try again later.'),
});

export const emailResendRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipAndAccountKey,
  handler: createLimitHandler(
    'Too many verification email requests. Please wait before trying again.'
  ),
});

export const reviewWriteRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const ipKey = ipKeyGenerator(req.ip || 'unknown');
    const userKey = req.user?.id ? `u_${req.user.id}` : 'anon';
    return `${ipKey}:${userKey}`;
  },
  handler: createLimitHandler('Too many review actions. Please wait a few minutes and try again.'),
});

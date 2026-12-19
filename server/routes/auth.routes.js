import { Router } from 'express';
import { env } from '../config/env.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { createCsrfOriginCheck } from '../middleware/csrfOriginCheck.js';
import {
  authRateLimiter,
  emailResendRateLimiter,
  otpRequestRateLimiter,
  otpVerifyRateLimiter,
  passwordResetRateLimiter,
} from '../middleware/rateLimiter.js';
import { createRequireConfig } from '../middleware/requireConfig.js';
import { validate } from '../middleware/validate.js';
import {
  forgotPasswordSchema,
  loginEmailSchema,
  otpRequestSchema,
  otpVerifySchema,
  registerEmailSchema,
  resendEmailVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../validators/auth.validator.js';
import { createSmtpEmailProvider } from '../services/providers/emailProvider.js';
import { createMongooseAuthRepositories } from '../services/authRepositories.js';
import { createAuthService } from '../services/auth.service.js';
import { createAuthController } from '../controllers/auth.controller.js';

export function createAuthRouter({
  envConfig = env,
  emailProvider,
  smsProvider = null,
  enableSmsAuth = Boolean(envConfig?.ENABLE_SMS_AUTH),
  repos,
  requireDatabase,
  requireAuthConfig,
  authenticate,
  disableRateLimit = false,
  hashRounds = 12,
} = {}) {
  const router = Router();
  const resolvedRepos = repos || createMongooseAuthRepositories();
  const resolvedEmail = emailProvider || createSmtpEmailProvider(envConfig);
  // Twilio / SMS OTP provider is intentionally not initialised when SMS auth is disabled for MVP.
  const resolvedSms = enableSmsAuth ? smsProvider : null;
  const configGuards = createRequireConfig(envConfig);
  const dbGuard = requireDatabase || configGuards.requireDatabase;
  const authGuard = requireAuthConfig || configGuards.requireAuthConfig;
  const authMiddleware =
    authenticate ||
    createAuthenticate({
      envConfig,
      findUserById: (id) => resolvedRepos.userRepo.findById(id),
    });
  const csrfGuard = createCsrfOriginCheck(envConfig);

  const authService = createAuthService({
    envConfig,
    emailProvider: resolvedEmail,
    smsProvider: resolvedSms,
    repos: resolvedRepos,
    hashRounds,
  });

  const controller = createAuthController({ authService, envConfig });

  const passThrough = (_req, _res, next) => next();
  const authLimit = disableRateLimit ? passThrough : authRateLimiter;
  const otpReqLimit = disableRateLimit ? passThrough : otpRequestRateLimiter;
  const otpVerLimit = disableRateLimit ? passThrough : otpVerifyRateLimiter;
  const resetLimit = disableRateLimit ? passThrough : passwordResetRateLimiter;
  const emailResendLimit = disableRateLimit ? passThrough : emailResendRateLimiter;

  // Require auth only when verifying/linking a phone number to an existing account.
  function authenticateIfPhoneVerify(req, res, next) {
    if (req.validated?.body?.purpose === 'phone_verify') {
      return authMiddleware(req, res, next);
    }
    return next();
  }

  router.post(
    '/register/email',
    authLimit,
    dbGuard,
    authGuard,
    validate({ body: registerEmailSchema }),
    controller.registerEmail
  );

  router.post(
    '/verify-email',
    authLimit,
    dbGuard,
    authGuard,
    validate({ body: verifyEmailSchema }),
    controller.verifyEmail
  );

  router.post(
    '/resend-email-verification',
    emailResendLimit,
    dbGuard,
    authGuard,
    validate({ body: resendEmailVerificationSchema }),
    controller.resendEmailVerification
  );

  router.post(
    '/login',
    authLimit,
    dbGuard,
    authGuard,
    validate({ body: loginEmailSchema }),
    controller.loginEmail
  );

  if (enableSmsAuth && resolvedSms) {
    // SMS OTP endpoints remain mounted only when explicitly enabled in a future release.
    router.post(
      '/otp/request',
      otpReqLimit,
      dbGuard,
      authGuard,
      validate({ body: otpRequestSchema }),
      authenticateIfPhoneVerify,
      controller.otpRequest
    );

    router.post(
      '/otp/verify',
      otpVerLimit,
      dbGuard,
      authGuard,
      validate({ body: otpVerifySchema }),
      authenticateIfPhoneVerify,
      controller.otpVerify
    );
  }

  router.post('/refresh', authLimit, csrfGuard, dbGuard, authGuard, controller.refresh);
  router.post('/logout', csrfGuard, dbGuard, authGuard, controller.logout);
  router.post('/logout-all', csrfGuard, dbGuard, authGuard, authMiddleware, controller.logoutAll);

  router.post(
    '/forgot-password',
    resetLimit,
    dbGuard,
    authGuard,
    validate({ body: forgotPasswordSchema }),
    controller.forgotPassword
  );

  router.post(
    '/reset-password',
    resetLimit,
    dbGuard,
    authGuard,
    validate({ body: resetPasswordSchema }),
    controller.resetPassword
  );

  return router;
}

export default createAuthRouter();

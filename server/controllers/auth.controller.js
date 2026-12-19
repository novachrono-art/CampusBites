import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { REFRESH_COOKIE_NAME, clearRefreshCookies, setRefreshCookies } from '../utils/cookies.js';

function getFallbackOrigin(req) {
  const proto = req.get('x-forwarded-proto')?.split(',')[0].trim() || req.protocol || 'http';
  const host = req.get('x-forwarded-host')?.split(',')[0].trim() || req.get('host');
  return host ? `${proto}://${host}` : '';
}

function getSessionMeta(req) {
  return {
    userAgent: req.get('user-agent') || '',
    ip: req.ip || '',
  };
}

export function createAuthController({ authService, envConfig }) {
  const cookieOpts = {
    expiry: envConfig.JWT_REFRESH_EXPIRY || '7d',
    isProduction: envConfig.isProduction,
  };

  return {
    registerEmail: asyncHandler(async (req, res) => {
      const result = await authService.registerWithEmail(req.validated.body, {
        fallbackOrigin: getFallbackOrigin(req),
      });
      return sendSuccess(res, result, 201);
    }),

    verifyEmail: asyncHandler(async (req, res) => {
      const result = await authService.verifyEmail(req.validated.body);
      return sendSuccess(res, result, 200);
    }),

    resendEmailVerification: asyncHandler(async (req, res) => {
      const result = await authService.resendEmailVerification(req.validated.body, {
        fallbackOrigin: getFallbackOrigin(req),
      });
      return sendSuccess(res, result, 200);
    }),

    loginEmail: asyncHandler(async (req, res) => {
      const session = await authService.loginWithEmail(req.validated.body, getSessionMeta(req));
      setRefreshCookies(res, req, session.refreshToken, cookieOpts);
      return sendSuccess(
        res,
        {
          accessToken: session.accessToken,
          expiresInSeconds: session.expiresInSeconds,
          user: session.user,
        },
        200
      );
    }),

    otpRequest: asyncHandler(async (req, res) => {
      const result = await authService.requestOtp({
        ...req.validated.body,
        currentUserId: req.user?.id || null,
      });
      return sendSuccess(res, result, 200);
    }),

    otpVerify: asyncHandler(async (req, res) => {
      const result = await authService.verifyOtp(
        {
          ...req.validated.body,
          currentUserId: req.user?.id || null,
        },
        getSessionMeta(req)
      );

      if (result.refreshToken) {
        setRefreshCookies(res, req, result.refreshToken, cookieOpts);
        return sendSuccess(
          res,
          {
            accessToken: result.accessToken,
            expiresInSeconds: result.expiresInSeconds,
            user: result.user,
          },
          200
        );
      }

      return sendSuccess(res, result, 200);
    }),

    refresh: asyncHandler(async (req, res) => {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      try {
        const session = await authService.refreshSession(rawToken, getSessionMeta(req));
        setRefreshCookies(res, req, session.refreshToken, cookieOpts);
        return sendSuccess(
          res,
          {
            accessToken: session.accessToken,
            expiresInSeconds: session.expiresInSeconds,
            user: session.user,
          },
          200
        );
      } catch (err) {
        clearRefreshCookies(res, req, cookieOpts);
        throw err;
      }
    }),

    logout: asyncHandler(async (req, res) => {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      const result = await authService.logout(rawToken);
      clearRefreshCookies(res, req, cookieOpts);
      return sendSuccess(res, result, 200);
    }),

    logoutAll: asyncHandler(async (req, res) => {
      const result = await authService.logoutAll(req.user.id);
      clearRefreshCookies(res, req, cookieOpts);
      return sendSuccess(res, result, 200);
    }),

    forgotPassword: asyncHandler(async (req, res) => {
      const result = await authService.forgotPassword(req.validated.body, {
        ip: req.ip || '',
        fallbackOrigin: getFallbackOrigin(req),
      });
      return sendSuccess(res, result, 200);
    }),

    resetPassword: asyncHandler(async (req, res) => {
      const result = await authService.resetPassword(req.validated.body);
      clearRefreshCookies(res, req, cookieOpts);
      return sendSuccess(res, result, 200);
    }),
  };
}

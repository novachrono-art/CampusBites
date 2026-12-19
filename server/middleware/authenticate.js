import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

function extractBearerToken(req) {
  const header = req.get?.('authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function defaultFindUserById(userId) {
  return User.findById(userId).exec();
}

/**
 * Verifies short-lived HS256 JWT access tokens and loads the live user record
 * so suspended or deleted accounts are rejected immediately even before expiry.
 */
export function createAuthenticate({ envConfig = env, findUserById = defaultFindUserById } = {}) {
  return async (req, _res, next) => {
    try {
      if (!envConfig.capabilities.auth) {
        return next(
          AppError.serviceNotConfigured('Authentication service', envConfig.missing.auth)
        );
      }

      const token = extractBearerToken(req);
      if (!token) {
        return next(AppError.unauthorized('Authentication token is required.'));
      }

      let payload;
      try {
        payload = jwt.verify(token, envConfig.JWT_ACCESS_SECRET, {
          algorithms: ['HS256'],
        });
      } catch (err) {
        if (err?.name === 'TokenExpiredError') {
          return next(new AppError(401, 'TOKEN_EXPIRED', 'Access token has expired.'));
        }
        return next(AppError.unauthorized('Invalid authentication token.'));
      }

      if (!payload || payload.type !== 'access' || !payload.sub) {
        return next(AppError.unauthorized('Invalid authentication token.'));
      }

      const user = await findUserById(payload.sub);
      if (!user) {
        return next(AppError.unauthorized('Account could not be found.'));
      }

      if (user.accountStatus !== 'active') {
        return next(new AppError(403, 'ACCOUNT_INACTIVE', 'This account is not active.'));
      }

      req.user = {
        id: String(user._id ?? user.id),
        name: user.name,
        email: user.email ?? null,
        phone: user.phone ?? null,
        role: user.role,
        isEmailVerified: Boolean(user.isEmailVerified),
        isPhoneVerified: Boolean(user.isPhoneVerified),
        accountStatus: user.accountStatus,
        assignedCanteenIds: Array.isArray(user.assignedCanteenIds)
          ? user.assignedCanteenIds.map((id) => String(id))
          : [],
        preferredDiet: user.preferredDiet || 'all',
        avatarUrl: user.avatarUrl ?? null,
        lastLoginAt: user.lastLoginAt ?? null,
      };
      req.auth = {
        tokenType: 'access',
        userId: req.user.id,
        role: req.user.role,
      };

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export const authenticate = createAuthenticate();

import { AppError } from '../utils/AppError.js';

/**
 * Ensures the authenticated user owns the target resource or holds the admin role.
 */
export function requireOwnerOrAdmin(getOwnerId = (req) => req.params?.userId || req.params?.id) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(AppError.unauthorized('Authentication required.'));
    }

    if (req.user.role === 'admin') {
      return next();
    }

    const rawOwnerId = getOwnerId(req);
    const ownerId = rawOwnerId ? String(rawOwnerId) : '';
    if (!ownerId || ownerId !== String(req.user.id)) {
      return next(AppError.forbidden('You do not have permission to access this resource.'));
    }

    return next();
  };
}

import { AppError } from '../utils/AppError.js';

/**
 * Role-based access control guard.
 * Requires authenticate middleware to have populated req.user.
 */
export function requireRoles(...allowedRoles) {
  const allowed = new Set(allowedRoles);

  return (req, _res, next) => {
    if (!req.user) {
      return next(AppError.unauthorized('Authentication required.'));
    }
    if (!allowed.has(req.user.role)) {
      return next(AppError.forbidden('You do not have permission to perform this action.'));
    }
    return next();
  };
}

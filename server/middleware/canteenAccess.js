import { AppError } from '../utils/AppError.js';

/**
 * Resource-level canteen manager authorization guard.
 * Admins always pass. Canteen managers pass only when the target canteenId
 * is present in their assignedCanteenIds list.
 */
export function requireCanteenAccess(
  getCanteenId = (req) => req.params?.canteenId || req.params?.id
) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(AppError.unauthorized('Authentication required.'));
    }

    if (req.user.role === 'admin') {
      return next();
    }

    if (req.user.role !== 'canteen_manager') {
      return next(AppError.forbidden('You do not have permission to manage this canteen.'));
    }

    const rawId = getCanteenId(req);
    const targetCanteenId = rawId ? String(rawId) : '';
    if (!targetCanteenId) {
      return next(AppError.badRequest('Canteen identifier is required.'));
    }

    const assigned = Array.isArray(req.user.assignedCanteenIds)
      ? req.user.assignedCanteenIds.map((id) => String(id))
      : [];

    if (!assigned.includes(targetCanteenId)) {
      return next(AppError.forbidden('You are not assigned to manage this canteen.'));
    }

    return next();
  };
}

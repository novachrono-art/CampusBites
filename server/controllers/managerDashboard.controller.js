import { sendSuccess } from '../utils/apiResponse.js';

export function createManagerDashboardController(service) {
  return {
    async getAnalytics(req, res) {
      const data = await service.getAnalytics(
        req.validated.params.canteenId,
        req.validated.query,
        req.user
      );
      return sendSuccess(res, data, 200);
    },

    async listReviews(req, res) {
      const result = await service.listReviews(
        req.validated.params.canteenId,
        req.validated.query,
        req.user
      );
      return sendSuccess(res, result.items, 200, result.meta);
    },
  };
}

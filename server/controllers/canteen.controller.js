import { sendSuccess } from '../utils/apiResponse.js';

export function createCanteenController(canteenService) {
  return {
    async listPublic(req, res) {
      const result = await canteenService.listPublicCanteens(req.validated.query);
      return sendSuccess(res, result.items, 200, result.meta);
    },

    async getPublicDetail(req, res) {
      const result = await canteenService.getPublicCanteenDetail(req.validated.params.idOrSlug);
      return sendSuccess(res, result, 200, result.meta);
    },

    async listPublicDishes(req, res) {
      const result = await canteenService.listPublicCanteenDishes(
        req.validated.params.idOrSlug,
        req.validated.query
      );
      return sendSuccess(res, result.items, 200, result.meta);
    },

    async listManager(req, res) {
      const result = await canteenService.listManagerCanteens(req.user, req.validated.query);
      return sendSuccess(res, result.items, 200, result.meta);
    },

    async updateByManager(req, res) {
      const canteen = await canteenService.updateCanteenByManager(
        req.validated.params.canteenId,
        req.validated.body
      );
      return sendSuccess(res, { canteen });
    },

    async listAdmin(req, res) {
      const result = await canteenService.listAdminCanteens(req.validated.query);
      return sendSuccess(res, result.items, 200, result.meta);
    },

    async listEligibleManagers(req, res) {
      const result = await canteenService.listEligibleManagers(req.validated.query);
      return sendSuccess(res, result.items, 200, result.meta);
    },

    async create(req, res) {
      const canteen = await canteenService.createCanteen(req.validated.body, req.user);
      return sendSuccess(res, { canteen }, 201);
    },

    async updateByAdmin(req, res) {
      const canteen = await canteenService.updateCanteenByAdmin(
        req.validated.params.canteenId,
        req.validated.body,
        req.user
      );
      return sendSuccess(res, { canteen });
    },

    async archive(req, res) {
      const canteen = await canteenService.archiveCanteen(
        req.validated.params.canteenId,
        req.user
      );
      return sendSuccess(res, { canteen });
    },

    async restore(req, res) {
      const canteen = await canteenService.restoreCanteen(
        req.validated.params.canteenId,
        req.user
      );
      return sendSuccess(res, { canteen });
    },

    async replaceManagers(req, res) {
      const canteen = await canteenService.replaceCanteenManagers(
        req.validated.params.canteenId,
        req.validated.body.managerIds,
        req.user
      );
      return sendSuccess(res, { canteen });
    },

    async addManager(req, res) {
      const canteen = await canteenService.addCanteenManager(
        req.validated.params.canteenId,
        req.validated.body.userId,
        req.user
      );
      return sendSuccess(res, { canteen });
    },

    async removeManager(req, res) {
      const canteen = await canteenService.removeCanteenManager(
        req.validated.params.canteenId,
        req.validated.params.userId,
        req.user
      );
      return sendSuccess(res, { canteen });
    },
  };
}

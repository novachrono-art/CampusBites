import { sendSuccess } from '../utils/apiResponse.js';

export function createDishController(dishService) {
  return {
    async listPublicCategories(_req, res) {
      const categories = await dishService.listPublicCategories();
      return sendSuccess(res, categories);
    },

    async listPublicDishes(req, res) {
      const result = await dishService.listPublicDishes(req.validated.query);
      return sendSuccess(res, result.items, 200, result.meta);
    },

    async getDiscoveryHome(req, res) {
      const result = await dishService.getDiscoveryHome(req.validated.query);
      return sendSuccess(res, result);
    },

    async listTopRatedDishes(req, res) {
      const items = await dishService.listTopRatedDishes(req.validated.query);
      return sendSuccess(res, items);
    },

    async listTrendingDishes(req, res) {
      const items = await dishService.listTrendingDishes(req.validated.query);
      return sendSuccess(res, items);
    },

    async getPublicDishDetail(req, res) {
      const result = await dishService.getPublicDishDetail(req.validated.params.dishId);
      return sendSuccess(res, result);
    },

    async listAdminCategories(_req, res) {
      const categories = await dishService.listAllCategories();
      return sendSuccess(res, categories);
    },

    async createCategory(req, res) {
      const category = await dishService.createCategory(req.validated.body, req.user);
      return sendSuccess(res, { category }, 201);
    },

    async updateCategory(req, res) {
      const category = await dishService.updateCategory(
        req.validated.params.categoryId,
        req.validated.body,
        req.user
      );
      return sendSuccess(res, { category });
    },

    async listManagedDishesByCanteen(req, res) {
      const result = await dishService.listManagedDishesByCanteen(
        req.validated.params.canteenId,
        req.validated.query,
        req.user
      );
      return sendSuccess(res, result.items, 200, result.meta);
    },

    async createDish(req, res) {
      const dish = await dishService.createDish(
        req.validated.params.canteenId,
        req.validated.body,
        req.user
      );
      return sendSuccess(res, { dish }, 201);
    },

    async updateDish(req, res) {
      const dish = await dishService.updateDish(
        req.validated.params.dishId,
        req.validated.body,
        req.user
      );
      return sendSuccess(res, { dish });
    },

    async quickUpdateDishStatus(req, res) {
      const dish = await dishService.quickUpdateDishStatus(
        req.validated.params.dishId,
        req.validated.body,
        req.user
      );
      return sendSuccess(res, { dish });
    },

    async archiveDish(req, res) {
      const dish = await dishService.archiveDish(req.validated.params.dishId, req.user);
      return sendSuccess(res, { dish });
    },

    async restoreDish(req, res) {
      const dish = await dishService.restoreDish(req.validated.params.dishId, req.user);
      return sendSuccess(res, { dish });
    },

    async uploadImage(req, res) {
      const result = await dishService.uploadDishImage({
        canteenId: req.validated.body.canteenId,
        file: req.file,
        user: req.user,
      });
      return sendSuccess(res, result, 201);
    },

    async deleteImage(req, res) {
      const result = await dishService.deleteDishImage({
        canteenId: req.validated.body.canteenId,
        storageRef: req.validated.body.storageRef,
        user: req.user,
      });
      return sendSuccess(res, result);
    },
  };
}

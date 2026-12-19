import { sendSuccess } from '../utils/apiResponse.js';

export function createReviewController(reviewService) {
  return {
    async listDishReviews(req, res) {
      const result = await reviewService.listDishReviews(
        req.validated.params.dishId,
        req.validated.query
      );
      return sendSuccess(
        res,
        { items: result.items, summary: result.summary },
        200,
        result.meta
      );
    },

    async getMyReviewForDish(req, res) {
      const review = await reviewService.getMyReviewForDish(
        req.validated.params.dishId,
        req.user
      );
      return sendSuccess(res, { review }, 200);
    },

    async listMyReviews(req, res) {
      const result = await reviewService.listMyReviews(req.user, req.validated.query);
      return sendSuccess(res, result.items, 200, result.meta);
    },

    async createReview(req, res) {
      const result = await reviewService.createReview(
        req.validated.params.dishId,
        req.validated.body,
        req.user
      );
      return sendSuccess(res, result, 201);
    },

    async updateReview(req, res) {
      const result = await reviewService.updateReview(
        req.validated.params.reviewId,
        req.validated.body,
        req.user
      );
      return sendSuccess(res, result, 200);
    },

    async deleteReview(req, res) {
      const result = await reviewService.deleteReview(
        req.validated.params.reviewId,
        req.user
      );
      return sendSuccess(res, result, 200);
    },

    async listModerationQueue(req, res) {
      const result = await reviewService.listModerationQueue(req.validated.query, req.user);
      return sendSuccess(res, result.items, 200, result.meta);
    },

    async moderateReview(req, res) {
      const result = await reviewService.moderateReview(
        req.validated.params.reviewId,
        req.validated.body,
        req.user
      );
      return sendSuccess(res, result, 200);
    },

    async reconcileRatings(req, res) {
      const result = await reviewService.reconcileRatings(req.validated.body, req.user);
      return sendSuccess(res, result, 200);
    },
  };
}

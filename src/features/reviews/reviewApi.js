import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../lib/apiClient.js';
import { dishQueryKeys } from '../dishes/dishApi.js';

export const reviewQueryKeys = {
  all: ['reviews'],
  dishList: (dishId, params) => ['reviews', 'dish', dishId, params],
  myDishReview: (dishId, userId) => ['reviews', 'dish', dishId, 'me', userId || 'anon'],
  myReviews: (params) => ['reviews', 'me', params],
  moderationQueue: (params) => ['reviews', 'admin', params],
};

function invalidateAfterReviewMutation(queryClient, dishId) {
  queryClient.invalidateQueries({ queryKey: reviewQueryKeys.all });
  if (dishId) {
    queryClient.invalidateQueries({ queryKey: dishQueryKeys.publicDetail(dishId) });
  }
  queryClient.invalidateQueries({ queryKey: dishQueryKeys.all });
  queryClient.invalidateQueries({ queryKey: ['canteens'] });
}

export function useDishReviews(dishId, params = { sort: 'newest', page: 1, limit: 10 }) {
  return useQuery({
    queryKey: reviewQueryKeys.dishList(dishId, params),
    enabled: Boolean(dishId),
    queryFn: async () => {
      const payload = await apiClient.get(`/dishes/${encodeURIComponent(dishId)}/reviews`, {
        sort: params.sort || 'newest',
        page: params.page || 1,
        limit: params.limit || 10,
      });
      return {
        items: payload?.data?.items || [],
        summary: payload?.data?.summary || null,
        meta: payload?.meta || { page: 1, limit: 10, total: 0, totalPages: 1 },
      };
    },
    retry: (failureCount, error) => {
      if (error?.status === 503 || error?.status === 404 || error?.status === 400) return false;
      return failureCount < 1;
    },
  });
}

export function useMyDishReview(dishId, user) {
  return useQuery({
    queryKey: reviewQueryKeys.myDishReview(dishId, user?.id),
    enabled: Boolean(dishId && user?.id && user?.role === 'student'),
    queryFn: async () => {
      const payload = await apiClient.get(`/dishes/${encodeURIComponent(dishId)}/reviews/me`);
      return payload?.data?.review || null;
    },
    retry: false,
  });
}

export function useCreateReview(dishId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body) => {
      const payload = await apiClient.post(`/dishes/${encodeURIComponent(dishId)}/reviews`, body);
      return payload?.data;
    },
    onSuccess: () => invalidateAfterReviewMutation(queryClient, dishId),
  });
}

export function useUpdateReview(dishId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ reviewId, body }) => {
      const payload = await apiClient.patch(`/reviews/${encodeURIComponent(reviewId)}`, body);
      return payload?.data;
    },
    onSuccess: () => invalidateAfterReviewMutation(queryClient, dishId),
  });
}

export function useDeleteReview(dishId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (reviewId) => {
      const payload = await apiClient.delete(`/reviews/${encodeURIComponent(reviewId)}`);
      return payload?.data;
    },
    onSuccess: () => invalidateAfterReviewMutation(queryClient, dishId),
  });
}

export function useModerateReview(dishId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ reviewId, body }) => {
      const payload = await apiClient.patch(
        `/admin/reviews/${encodeURIComponent(reviewId)}/moderate`,
        body
      );
      return payload?.data;
    },
    onSuccess: () => invalidateAfterReviewMutation(queryClient, dishId),
  });
}

export function useReconcileRatings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body = {}) => {
      const payload = await apiClient.post('/admin/ratings/reconcile', body);
      return payload?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reviewQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: dishQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['canteens'] });
    },
  });
}

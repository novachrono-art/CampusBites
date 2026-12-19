import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../lib/apiClient.js';

export const managerQueryKeys = {
  all: ['manager'],
  analytics: (canteenId, params) => ['manager', 'analytics', canteenId, params],
  reviews: (canteenId, params) => ['manager', 'reviews', canteenId, params],
};

export function useManagerAnalytics(
  canteenId,
  params = { limit: 5, minReviews: 3 },
  { enabled = true } = {}
) {
  return useQuery({
    queryKey: managerQueryKeys.analytics(canteenId, params),
    enabled: Boolean(canteenId) && enabled,
    queryFn: async () => {
      const payload = await apiClient.get(
        `/manager/canteens/${encodeURIComponent(canteenId)}/analytics`,
        {
          limit: params.limit || 5,
          minReviews: params.minReviews || 3,
        }
      );
      return payload?.data || null;
    },
    retry: false,
  });
}

export function useManagerReviews(
  canteenId,
  params = { page: 1, limit: 10 },
  { enabled = true } = {}
) {
  return useQuery({
    queryKey: managerQueryKeys.reviews(canteenId, params),
    enabled: Boolean(canteenId) && enabled,
    queryFn: async () => {
      const payload = await apiClient.get(
        `/manager/canteens/${encodeURIComponent(canteenId)}/reviews`,
        {
          dishId: params.dishId || undefined,
          page: params.page || 1,
          limit: params.limit || 10,
        }
      );
      return {
        items: payload?.data || [],
        meta: payload?.meta || { page: 1, limit: 10, total: 0, totalPages: 1 },
      };
    },
    retry: false,
  });
}

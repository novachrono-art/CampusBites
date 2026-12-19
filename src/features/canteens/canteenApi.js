import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../lib/apiClient.js';

export const canteenQueryKeys = {
  all: ['canteens'],
  publicList: (params) => ['canteens', 'public', params],
  publicDetail: (idOrSlug) => ['canteens', 'detail', idOrSlug],
  publicDishes: (idOrSlug, params) => ['canteens', 'detail', idOrSlug, 'dishes', params],
  managerList: (params) => ['canteens', 'manager', params],
  adminList: (params) => ['canteens', 'admin', params],
  eligibleManagers: (params) => ['canteens', 'eligible-managers', params],
};

export function usePublicCanteens(params = {}) {
  return useQuery({
    queryKey: canteenQueryKeys.publicList(params),
    queryFn: async () => {
      const payload = await apiClient.get('/canteens', {
        q: params.q || undefined,
        campusZone:
          params.campusZone && params.campusZone !== 'all' ? params.campusZone : undefined,
        openNow: params.openNow ? 'true' : undefined,
        page: params.page || 1,
        limit: params.limit || 12,
      });
      return {
        items: payload?.data || [],
        meta: payload?.meta || { page: 1, limit: 12, total: 0, totalPages: 1, zones: [] },
      };
    },
    retry: (failureCount, error) => {
      if (error?.status === 503 || error?.status === 404 || error?.status === 400) return false;
      return failureCount < 1;
    },
  });
}

export function usePublicCanteenDetail(idOrSlug) {
  return useQuery({
    queryKey: canteenQueryKeys.publicDetail(idOrSlug),
    enabled: Boolean(idOrSlug),
    queryFn: async () => {
      const payload = await apiClient.get(`/canteens/${encodeURIComponent(idOrSlug)}`);
      return payload?.data;
    },
    retry: (failureCount, error) => {
      if (error?.status === 503 || error?.status === 404 || error?.status === 400) return false;
      return failureCount < 1;
    },
  });
}

export function usePublicCanteenDishes(idOrSlug, params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: canteenQueryKeys.publicDishes(idOrSlug, params),
    enabled: Boolean(idOrSlug) && enabled,
    queryFn: async () => {
      const payload = await apiClient.get(`/canteens/${encodeURIComponent(idOrSlug)}/dishes`, {
        q: params.q || undefined,
        category: params.category && params.category !== 'all' ? params.category : undefined,
        dietaryType:
          params.dietaryType && params.dietaryType !== 'all' ? params.dietaryType : undefined,
        availableOnly: params.availableOnly ? 'true' : undefined,
        sort: params.sort || 'featured',
        page: params.page || 1,
        limit: params.limit || 12,
      });
      return {
        items: payload?.data || [],
        meta: payload?.meta || { page: 1, limit: 12, total: 0, totalPages: 1 },
      };
    },
    retry: (failureCount, error) => {
      if (error?.status === 503 || error?.status === 404 || error?.status === 400) return false;
      return failureCount < 1;
    },
  });
}

export function useManagerCanteens(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: canteenQueryKeys.managerList(params),
    enabled,
    queryFn: async () => {
      const payload = await apiClient.get('/manager/canteens', {
        q: params.q || undefined,
        campusZone:
          params.campusZone && params.campusZone !== 'all' ? params.campusZone : undefined,
        page: params.page || 1,
        limit: params.limit || 12,
      });
      return {
        items: payload?.data || [],
        meta: payload?.meta || { page: 1, limit: 12, total: 0, totalPages: 1 },
      };
    },
    retry: false,
  });
}

export function useAdminCanteens(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: canteenQueryKeys.adminList(params),
    enabled,
    queryFn: async () => {
      const payload = await apiClient.get('/admin/canteens', {
        q: params.q || undefined,
        campusZone:
          params.campusZone && params.campusZone !== 'all' ? params.campusZone : undefined,
        status: params.status || 'all',
        page: params.page || 1,
        limit: params.limit || 12,
      });
      return {
        items: payload?.data || [],
        meta: payload?.meta || { page: 1, limit: 12, total: 0, totalPages: 1, zones: [] },
      };
    },
    retry: false,
  });
}

export function useEligibleManagers(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: canteenQueryKeys.eligibleManagers(params),
    enabled,
    queryFn: async () => {
      const payload = await apiClient.get('/admin/canteens/managers', {
        q: params.q || undefined,
        page: params.page || 1,
        limit: params.limit || 20,
      });
      return {
        items: payload?.data || [],
        meta: payload?.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
      };
    },
    retry: false,
  });
}

export function useCreateCanteen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body) => {
      const payload = await apiClient.post('/admin/canteens', body);
      return payload?.data?.canteen;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: canteenQueryKeys.all });
    },
  });
}

export function useUpdateAdminCanteen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ canteenId, body }) => {
      const payload = await apiClient.patch(
        `/admin/canteens/${encodeURIComponent(canteenId)}`,
        body
      );
      return payload?.data?.canteen;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: canteenQueryKeys.all });
    },
  });
}

export function useUpdateManagerCanteen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ canteenId, body }) => {
      const payload = await apiClient.patch(
        `/manager/canteens/${encodeURIComponent(canteenId)}`,
        body
      );
      return payload?.data?.canteen;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: canteenQueryKeys.all });
    },
  });
}

export function useArchiveCanteen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (canteenId) => {
      const payload = await apiClient.post(
        `/admin/canteens/${encodeURIComponent(canteenId)}/archive`
      );
      return payload?.data?.canteen;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: canteenQueryKeys.all });
    },
  });
}

export function useRestoreCanteen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (canteenId) => {
      const payload = await apiClient.post(
        `/admin/canteens/${encodeURIComponent(canteenId)}/restore`
      );
      return payload?.data?.canteen;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: canteenQueryKeys.all });
    },
  });
}

export function useAddCanteenManager() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ canteenId, userId }) => {
      const payload = await apiClient.post(
        `/admin/canteens/${encodeURIComponent(canteenId)}/managers`,
        { userId }
      );
      return payload?.data?.canteen;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: canteenQueryKeys.all });
    },
  });
}

export function useRemoveCanteenManager() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ canteenId, userId }) => {
      const payload = await apiClient.delete(
        `/admin/canteens/${encodeURIComponent(canteenId)}/managers/${encodeURIComponent(userId)}`
      );
      return payload?.data?.canteen;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: canteenQueryKeys.all });
    },
  });
}

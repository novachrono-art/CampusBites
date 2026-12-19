import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../lib/apiClient.js';

export const dishQueryKeys = {
  all: ['dishes'],
  home: (params) => ['dishes', 'home', params],
  publicCategories: ['categories', 'public'],
  adminCategories: ['categories', 'admin'],
  publicList: (params) => ['dishes', 'public', params],
  publicDetail: (dishId) => ['dishes', 'detail', dishId],
  managedList: (canteenId, params) => ['dishes', 'managed', canteenId, params],
};

function invalidateDishAndCanteenCaches(queryClient) {
  queryClient.invalidateQueries({ queryKey: dishQueryKeys.all });
  queryClient.invalidateQueries({ queryKey: ['canteens'] });
}

export function useDiscoveryHome(params = { limit: 4, maxBudgetInr: 80 }) {
  return useQuery({
    queryKey: dishQueryKeys.home(params),
    queryFn: async () => {
      const payload = await apiClient.get('/dishes/home', {
        limit: params.limit || 4,
        maxBudgetInr: params.maxBudgetInr || 80,
      });
      return payload?.data;
    },
    retry: (failureCount, error) => {
      if (error?.status === 503 || error?.status === 404 || error?.status === 400) return false;
      return failureCount < 1;
    },
  });
}

export function usePublicCategories() {
  return useQuery({
    queryKey: dishQueryKeys.publicCategories,
    queryFn: async () => {
      const payload = await apiClient.get('/categories');
      return payload?.data || [];
    },
    retry: (failureCount, error) => {
      if (error?.status === 503 || error?.status === 404) return false;
      return failureCount < 1;
    },
  });
}

export function usePublicDishes(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: dishQueryKeys.publicList(params),
    enabled,
    queryFn: async () => {
      const payload = await apiClient.get('/dishes', {
        q: params.q || undefined,
        canteen: params.canteen && params.canteen !== 'all' ? params.canteen : undefined,
        category: params.category && params.category !== 'all' ? params.category : undefined,
        dietaryType: params.diet && params.diet !== 'all' ? params.diet : undefined,
        availableOnly: params.onlyAvailable ? 'true' : undefined,
        minPriceInr: params.minPrice !== '' && params.minPrice !== undefined ? params.minPrice : undefined,
        maxPriceInr: params.maxPrice !== '' && params.maxPrice !== undefined ? params.maxPrice : undefined,
        minRating: params.minRating && params.minRating !== 'all' ? params.minRating : undefined,
        sort: params.sort || 'rating',
        page: params.page || 1,
        limit: params.limit || 12,
      });
      return {
        items: payload?.data || [],
        meta: payload?.meta || {
          page: 1,
          limit: 12,
          total: 0,
          totalPages: 1,
          categories: [],
          canteens: [],
        },
      };
    },
    retry: (failureCount, error) => {
      if (error?.status === 503 || error?.status === 404 || error?.status === 400) return false;
      return failureCount < 1;
    },
  });
}

export function usePublicDishDetail(dishId) {
  return useQuery({
    queryKey: dishQueryKeys.publicDetail(dishId),
    enabled: Boolean(dishId),
    queryFn: async () => {
      const payload = await apiClient.get(`/dishes/${encodeURIComponent(dishId)}`);
      return payload?.data;
    },
    retry: (failureCount, error) => {
      if (error?.status === 503 || error?.status === 404 || error?.status === 400) return false;
      return failureCount < 1;
    },
  });
}

export function useManagedDishes(canteenId, params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: dishQueryKeys.managedList(canteenId, params),
    enabled: Boolean(canteenId) && enabled,
    queryFn: async () => {
      const payload = await apiClient.get(
        `/manager/canteens/${encodeURIComponent(canteenId)}/dishes`,
        {
          q: params.q || undefined,
          category: params.category && params.category !== 'all' ? params.category : undefined,
          dietaryType:
            params.dietaryType && params.dietaryType !== 'all' ? params.dietaryType : undefined,
          availability:
            params.availability && params.availability !== 'all' ? params.availability : undefined,
          status: params.status || 'all',
          page: params.page || 1,
          limit: params.limit || 20,
        }
      );
      return {
        items: payload?.data || [],
        meta: payload?.meta || { page: 1, limit: 20, total: 0, totalPages: 1, categories: [] },
      };
    },
    retry: false,
  });
}

export function useAdminCategories({ enabled = true } = {}) {
  return useQuery({
    queryKey: dishQueryKeys.adminCategories,
    enabled,
    queryFn: async () => {
      const payload = await apiClient.get('/admin/categories');
      return payload?.data || [];
    },
    retry: false,
  });
}

export function useCreateDish() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ canteenId, body }) => {
      const payload = await apiClient.post(
        `/manager/canteens/${encodeURIComponent(canteenId)}/dishes`,
        body
      );
      return payload?.data?.dish;
    },
    onSuccess: () => invalidateDishAndCanteenCaches(queryClient),
  });
}

export function useUpdateDish() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ dishId, body }) => {
      const payload = await apiClient.patch(`/manager/dishes/${encodeURIComponent(dishId)}`, body);
      return payload?.data?.dish;
    },
    onSuccess: () => invalidateDishAndCanteenCaches(queryClient),
  });
}

export function useQuickUpdateDishStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ dishId, body }) => {
      const payload = await apiClient.patch(
        `/manager/dishes/${encodeURIComponent(dishId)}/quick-status`,
        body
      );
      return payload?.data?.dish;
    },
    onSuccess: () => invalidateDishAndCanteenCaches(queryClient),
  });
}

export function useArchiveDish() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dishId) => {
      const payload = await apiClient.post(`/manager/dishes/${encodeURIComponent(dishId)}/archive`);
      return payload?.data?.dish;
    },
    onSuccess: () => invalidateDishAndCanteenCaches(queryClient),
  });
}

export function useRestoreDish() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dishId) => {
      const payload = await apiClient.post(`/manager/dishes/${encodeURIComponent(dishId)}/restore`);
      return payload?.data?.dish;
    },
    onSuccess: () => invalidateDishAndCanteenCaches(queryClient),
  });
}

export function useUploadDishImage() {
  return useMutation({
    mutationFn: async ({ canteenId, file }) => {
      const formData = new FormData();
      formData.append('canteenId', canteenId);
      formData.append('image', file);
      const payload = await apiClient.postForm('/uploads/image', formData);
      return payload?.data;
    },
  });
}

export function useDeleteDishImage() {
  return useMutation({
    mutationFn: async ({ canteenId, storageRef }) => {
      const payload = await apiClient.delete('/uploads/image', {
        body: { canteenId, storageRef },
      });
      return payload?.data;
    },
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body) => {
      const payload = await apiClient.post('/admin/categories', body);
      return payload?.data?.category;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: dishQueryKeys.all });
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, body }) => {
      const payload = await apiClient.patch(
        `/admin/categories/${encodeURIComponent(categoryId)}`,
        body
      );
      return payload?.data?.category;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: dishQueryKeys.all });
    },
  });
}

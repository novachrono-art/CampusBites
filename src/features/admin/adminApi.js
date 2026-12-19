import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../lib/apiClient.js';

export const adminQueryKeys = {
  all: ['admin'],
  overview: ['admin', 'overview'],
  analytics: (params) => ['admin', 'analytics', params],
  users: (params) => ['admin', 'users', params],
  moderation: (params) => ['admin', 'moderation', params],
  auditLogs: (params) => ['admin', 'audit-logs', params],
};

export function useAdminOverview({ enabled = true } = {}) {
  return useQuery({
    queryKey: adminQueryKeys.overview,
    enabled,
    queryFn: async () => {
      const payload = await apiClient.get('/admin/overview');
      return payload?.data || null;
    },
    retry: false,
  });
}

export function useAdminAnalytics(params = { limit: 5 }, { enabled = true } = {}) {
  return useQuery({
    queryKey: adminQueryKeys.analytics(params),
    enabled,
    queryFn: async () => {
      const payload = await apiClient.get('/admin/analytics', {
        limit: params.limit || 5,
      });
      return payload?.data || null;
    },
    retry: false,
  });
}

export function useAdminUsers(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: adminQueryKeys.users(params),
    enabled,
    queryFn: async () => {
      const payload = await apiClient.get('/admin/users', {
        q: params.q || undefined,
        role: params.role || 'all',
        status: params.status || 'all',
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

export function useUpdateAdminUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, body }) => {
      const payload = await apiClient.patch(`/admin/users/${encodeURIComponent(userId)}`, body);
      return payload?.data?.user;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.all });
    },
  });
}

export function useAdminModerationQueue(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: adminQueryKeys.moderation(params),
    enabled,
    queryFn: async () => {
      const payload = await apiClient.get('/admin/reviews', {
        status: params.status || 'flagged',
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

export function useAdminModerateReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ reviewId, body }) => {
      const payload = await apiClient.patch(
        `/admin/reviews/${encodeURIComponent(reviewId)}/moderate`,
        body
      );
      return payload?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['reviews'] });
      queryClient.invalidateQueries({ queryKey: ['dishes'] });
      queryClient.invalidateQueries({ queryKey: ['canteens'] });
    },
  });
}

export function useAdminAuditLogs(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: adminQueryKeys.auditLogs(params),
    enabled,
    queryFn: async () => {
      const payload = await apiClient.get('/admin/audit-logs', {
        action: params.action || undefined,
        targetType: params.targetType || 'all',
        page: params.page || 1,
        limit: params.limit || 20,
      });
      return {
        items: payload?.data || [],
        meta: payload?.meta || { page: 1, limit: 20, total: 0, totalPages: 1, actions: [] },
      };
    },
    retry: false,
  });
}

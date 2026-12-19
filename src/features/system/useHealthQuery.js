import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../lib/apiClient.js';

export const HEALTH_QUERY_KEY = ['system', 'health'];

export function useHealthQuery() {
  return useQuery({
    queryKey: HEALTH_QUERY_KEY,
    queryFn: async () => {
      const response = await apiClient.get('/health');
      return response.data;
    },
    staleTime: 15 * 1000,
    retry: 1,
  });
}

import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { ToastProvider } from '../components/ui/Toast.jsx';
import { AuthProvider } from '../features/auth/AuthContext.jsx';
import { SavedProvider } from '../features/catalog/SavedContext.jsx';
import { queryClient } from './queryClient.js';
import { router } from './router.jsx';

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <SavedProvider>
            <RouterProvider router={router} />
          </SavedProvider>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

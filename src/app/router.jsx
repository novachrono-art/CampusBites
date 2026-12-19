import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell.jsx';
import { ProtectedRoute } from '../features/auth/ProtectedRoute.jsx';
import { DiscoverPage } from '../pages/DiscoverPage.jsx';
import { ExplorePage } from '../pages/ExplorePage.jsx';
import { CanteensPage } from '../pages/CanteensPage.jsx';
import { CanteenDetailPage } from '../pages/CanteenDetailPage.jsx';
import { SavedPage } from '../pages/SavedPage.jsx';
import { LoginPage } from '../pages/LoginPage.jsx';
import { RegisterPage } from '../pages/RegisterPage.jsx';
import { VerifyEmailPage } from '../pages/VerifyEmailPage.jsx';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from '../pages/ResetPasswordPage.jsx';
import { AccountPage } from '../pages/AccountPage.jsx';
import { ManageCanteensPage } from '../pages/ManageCanteensPage.jsx';
import { DishDetailPage } from '../pages/DishDetailPage.jsx';
import { ManageMenuPage } from '../pages/ManageMenuPage.jsx';
import { ManagerDashboardPage } from '../pages/ManagerDashboardPage.jsx';
import { AdminConsolePage } from '../pages/AdminConsolePage.jsx';
import { NotFoundPage } from '../pages/NotFoundPage.jsx';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <DiscoverPage /> },
      { path: 'explore', element: <ExplorePage /> },
      { path: 'dishes/:dishId', element: <DishDetailPage /> },
      { path: 'canteens', element: <CanteensPage /> },
      { path: 'canteens/:slug', element: <CanteenDetailPage /> },
      { path: 'saved', element: <SavedPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      {
        path: 'account',
        element: (
          <ProtectedRoute>
            <AccountPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'manage/canteens',
        element: (
          <ProtectedRoute allowedRoles={['canteen_manager', 'admin']}>
            <ManageCanteensPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'manage/canteens/:canteenId/dashboard',
        element: (
          <ProtectedRoute allowedRoles={['canteen_manager', 'admin']}>
            <ManagerDashboardPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'admin',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminConsolePage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'manage/canteens/:canteenId/menu',
        element: (
          <ProtectedRoute allowedRoles={['canteen_manager', 'admin']}>
            <ManageMenuPage />
          </ProtectedRoute>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

export function ProtectedRoute({ children, allowedRoles }) {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col items-center py-20 text-center">
        <div
          className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary"
          aria-hidden="true"
        />
        <p className="mt-3 text-sm text-ink-muted">Checking your session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto w-full max-w-md rounded-xl border border-border bg-surface p-8 text-center">
        <h1 className="font-display text-2xl font-semibold text-ink">Access restricted</h1>
        <p className="mt-2 text-sm text-ink-muted">You do not have permission to view this page.</p>
      </div>
    );
  }

  return children;
}

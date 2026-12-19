import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  apiClient,
  clearAccessToken,
  hasSessionHintCookie,
  refreshAccessTokenSingleFlight,
  setAccessToken,
  setAuthStateListener,
} from '../../lib/apiClient.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(() => hasSessionHintCookie());

  useEffect(() => {
    setAuthStateListener((nextUser) => {
      setUser(nextUser);
    });
    return () => setAuthStateListener(null);
  }, []);

  useEffect(() => {
    if (!hasSessionHintCookie()) {
      return undefined;
    }

    let cancelled = false;
    refreshAccessTokenSingleFlight()
      .then((data) => {
        if (!cancelled) {
          setUser(data?.user || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearAccessToken();
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const applySession = useCallback((sessionData) => {
    if (sessionData?.accessToken) {
      setAccessToken(sessionData.accessToken);
    }
    setUser(sessionData?.user || null);
  }, []);

  const loginWithEmail = useCallback(
    async ({ email, password }) => {
      const response = await apiClient.post('/auth/login', { email, password });
      applySession(response.data);
      return response.data;
    },
    [applySession]
  );

  const registerWithEmail = useCallback(async ({ name, email, password }) => {
    const response = await apiClient.post('/auth/register/email', { name, email, password });
    return response.data;
  }, []);

  const verifyEmail = useCallback(async ({ email, otp }) => {
    const response = await apiClient.post('/auth/verify-email', { email, otp });
    return response.data;
  }, []);

  const resendEmailVerification = useCallback(async ({ email }) => {
    const response = await apiClient.post('/auth/resend-email-verification', { email });
    return response.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiClient.post('/auth/logout', {});
    } finally {
      clearAccessToken();
      setUser(null);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await apiClient.post('/auth/logout-all', {});
    } finally {
      clearAccessToken();
      setUser(null);
    }
  }, []);

  const updateProfile = useCallback(async (patch) => {
    const response = await apiClient.patch('/users/me', patch);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const changePassword = useCallback(async ({ currentPassword, newPassword }) => {
    const response = await apiClient.patch('/users/me/password', {
      currentPassword,
      newPassword,
    });
    clearAccessToken();
    setUser(null);
    return response.data;
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isInitializing,
      loginWithEmail,
      registerWithEmail,
      verifyEmail,
      resendEmailVerification,
      logout,
      logoutAll,
      updateProfile,
      changePassword,
      refreshSession: refreshAccessTokenSingleFlight,
    }),
    [
      user,
      isInitializing,
      loginWithEmail,
      registerWithEmail,
      verifyEmail,
      resendEmailVerification,
      logout,
      logoutAll,
      updateProfile,
      changePassword,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

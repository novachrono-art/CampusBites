const API_BASE_PATH = '/api/v1';
const DEFAULT_TIMEOUT_MS = 10000;

let accessToken = null;
let refreshPromise = null;
let authStateListener = null;

const SKIP_REFRESH_PATHS = new Set([
  '/auth/login',
  '/auth/register/email',
  '/auth/verify-email',
  '/auth/resend-email-verification',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/logout',
]);

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function clearAccessToken() {
  accessToken = null;
}

export function setAuthStateListener(listener) {
  authStateListener = typeof listener === 'function' ? listener : null;
}

export function hasSessionHintCookie() {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some((pair) => pair.trim().startsWith('cb_session=1'));
}

export class ApiError extends Error {
  constructor(status, code, message, details = [], requestId = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

/**
 * Translates backend errors into clean, user-facing messages
 * without exposing server configuration keys or internal jargon.
 */
export function getUserFriendlyErrorMessage(
  error,
  fallback = 'Something went wrong. Please try again.'
) {
  if (!error) return fallback;
  if (error.code === 'SERVICE_NOT_CONFIGURED' || error.code === 'SERVICE_UNAVAILABLE') {
    if (
      String(error.message || '')
        .toLowerCase()
        .includes('email')
    ) {
      return 'Email delivery is temporarily unavailable. Please try again later.';
    }
    if (
      String(error.message || '')
        .toLowerCase()
        .includes('image storage')
    ) {
      return 'Image uploads are temporarily unavailable because image storage is not configured.';
    }
    return 'Account services are temporarily unavailable. Please try again later.';
  }
  return error.message || fallback;
}

function buildUrl(path, query) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_PATH}${normalizedPath}`, window.location.origin);

  if (query && typeof query === 'object') {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return `${url.pathname}${url.search}`;
}

async function rawFetch(
  path,
  { method = 'GET', body, query, headers = {}, timeoutMs = DEFAULT_TIMEOUT_MS } = {}
) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (accessToken && !requestHeaders.Authorization) {
    requestHeaders.Authorization = `Bearer ${accessToken}`;
  }

  let serializedBody;
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    serializedBody = body;
  } else if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
    serializedBody = JSON.stringify(body);
  }

  try {
    const response = await fetch(buildUrl(path, query), {
      method,
      headers: requestHeaders,
      body: serializedBody,
      credentials: 'same-origin',
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json() : null;

    if (!response.ok || (payload && payload.success === false)) {
      const errObj = payload?.error || {};
      throw new ApiError(
        response.status,
        errObj.code || 'REQUEST_FAILED',
        errObj.message || `Request failed with status ${response.status}.`,
        errObj.details || [],
        errObj.requestId || response.headers.get('x-request-id') || ''
      );
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error?.name === 'AbortError') {
      throw new ApiError(408, 'REQUEST_TIMEOUT', 'The server took too long to respond.');
    }
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Unable to reach CampusBites right now. Please check your connection and try again.'
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export async function refreshAccessTokenSingleFlight() {
  if (!refreshPromise) {
    refreshPromise = rawFetch('/auth/refresh', { method: 'POST' })
      .then((payload) => {
        const data = payload?.data;
        if (data?.accessToken) {
          setAccessToken(data.accessToken);
        }
        if (authStateListener) {
          authStateListener(data?.user || null);
        }
        return data;
      })
      .catch((err) => {
        clearAccessToken();
        if (authStateListener) {
          authStateListener(null);
        }
        throw err;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

/**
 * Same-origin REST client for CampusBites /api/v1 endpoints.
 * Keeps access tokens in JS memory and retries once after single-flight refresh on 401.
 */
export async function apiRequest(path, options = {}) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const { skipAuthRefresh = false, _isRetry = false, ...rest } = options;

  try {
    return await rawFetch(normalizedPath, rest);
  } catch (error) {
    const canRetry =
      !skipAuthRefresh &&
      !_isRetry &&
      !SKIP_REFRESH_PATHS.has(normalizedPath) &&
      error instanceof ApiError &&
      error.status === 401 &&
      Boolean(accessToken || hasSessionHintCookie());

    if (!canRetry) {
      throw error;
    }

    await refreshAccessTokenSingleFlight();
    return rawFetch(normalizedPath, rest);
  }
}

export const apiClient = {
  get(path, query, options) {
    return apiRequest(path, { ...options, method: 'GET', query });
  },
  post(path, body, options) {
    return apiRequest(path, { ...options, method: 'POST', body });
  },
  patch(path, body, options) {
    return apiRequest(path, { ...options, method: 'PATCH', body });
  },
  put(path, body, options) {
    return apiRequest(path, { ...options, method: 'PUT', body });
  },
  postForm(path, formData, options) {
    return apiRequest(path, { ...options, method: 'POST', body: formData, timeoutMs: 25000 });
  },
  delete(path, options) {
    return apiRequest(path, { ...options, method: 'DELETE' });
  },
};

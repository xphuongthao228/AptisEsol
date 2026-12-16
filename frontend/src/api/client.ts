import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../store/authStore';
import type { ApiResponse, AuthResponse } from '../types';

const localApiUrl = 'http://localhost:8080/api';
const configuredApiUrl = import.meta.env.VITE_API_URL ?? localApiUrl;
const baseURL = configuredApiUrl === localApiUrl ? '/api' : configuredApiUrl;
const REQUEST_TIMEOUT_MS = 60_000;

export const api = axios.create({ baseURL, timeout: REQUEST_TIMEOUT_MS, withCredentials: true });
export const publicApi = axios.create({ baseURL, timeout: REQUEST_TIMEOUT_MS, withCredentials: true });
const authApi = axios.create({ baseURL, timeout: REQUEST_TIMEOUT_MS, withCredentials: true });
const REFRESH_SKEW_SECONDS = 90;

type RetryableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
};

let renewPromise: Promise<AuthResponse> | null = null;

publicApi.interceptors.request.use((config) => {
  delete config.headers.Authorization;
  return config;
});

function isPublicRequest(config: InternalAxiosRequestConfig) {
  const method = (config.method ?? 'get').toLowerCase();
  const url = config.url ?? '';
  if (isPublicAuthRequest(method, url)) return true;
  if (method !== 'get') return false;

  return (
    url === '/tests' ||
    url.startsWith('/tests?') ||
    /^\/tests\/[^/?]+/.test(url) ||
    url === '/mock-tests' ||
    url.startsWith('/mock-tests?') ||
    /^\/mock-tests\/[^/?]+/.test(url) ||
    url === '/skills' ||
    url.startsWith('/skills?') ||
    url === '/lessons' ||
    url.startsWith('/lessons?') ||
    url === '/predictions' ||
    url.startsWith('/predictions?') ||
    url === '/submissions/leaderboard' ||
    url === '/submissions/leaderboard/settings' ||
    url.startsWith('/submissions/leaderboard?') ||
    url === '/notifications/public' ||
    url.startsWith('/notifications/public?') ||
    url === '/media/banners' ||
    url === '/ui-settings'
  );
}

function isPublicAuthRequest(method: string, url: string) {
  if (url === '/auth/heartbeat' || url === '/auth/me' || url === '/auth/session' || url === '/auth/change-password') {
    return false;
  }

  return url.startsWith('/auth/')
    && (
      method === 'get' ||
      url === '/auth/login' ||
      url === '/auth/register' ||
      url === '/auth/verify-registration-otp' ||
      url === '/auth/resend-verification' ||
      url === '/auth/forgot-password' ||
      url === '/auth/reset-password' ||
      url === '/auth/refresh-token' ||
      url === '/auth/logout'
    );
}

function renewSession(failedToken?: string): Promise<AuthResponse> {
  if (renewPromise) return renewPromise;
  const renew = async () => {
    // Another tab may have rotated the token while this tab was suspended.
    const previous = useAuthStore.getState();
    await useAuthStore.persist.rehydrate();
    const current = useAuthStore.getState();
    if (current.user && current.accessToken && current.refreshToken
      && current.accessToken !== (failedToken ?? previous.accessToken)
      && !shouldRefreshAccessToken(current.accessToken)) {
      return { user: current.user, accessToken: current.accessToken, refreshToken: current.refreshToken };
    }

    let data: AuthResponse;
    if (current.refreshToken) {
      try {
        data = await refreshAccessToken(current.refreshToken);
      } catch (error) {
        if (!axios.isAxiosError(error) || ![400, 401].includes(error.response?.status ?? 0)) throw error;
        data = await restoreCookieSession();
      }
    } else {
      data = await restoreCookieSession();
    }
    const latest = useAuthStore.getState();
    if (latest.accessToken === current.accessToken && latest.refreshToken === current.refreshToken) latest.setAuth(data);
    return data;
  };
  const pending = Promise.resolve(navigator.locks ? navigator.locks.request('aptis-session-renewal', renew) : renew())
    .finally(() => { renewPromise = null; });
  renewPromise = pending;
  return pending;
}

api.interceptors.request.use(async (config) => {
  const { accessToken, refreshToken } = useAuthStore.getState();
  let token = accessToken;
  const publicRequest = isPublicRequest(config);
  if ((!token || shouldRefreshAccessToken(token)) && (!publicRequest || token || refreshToken)) {
    try {
      token = (await renewSession(token ?? undefined)).accessToken;
    } catch {
      token = useAuthStore.getState().accessToken;
    }
  }
  if (token) config.headers.Authorization = `Bearer ${token}`;
  else delete config.headers.Authorization;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status;
    if (status === 401 && (error.response?.data as { code?: string } | undefined)?.code === 'SESSION_REPLACED') {
      const hadSession = Boolean(useAuthStore.getState().accessToken);
      useAuthStore.getState().clearAuth();
      if (hadSession) window.dispatchEvent(new Event('aptis:session-replaced'));
      return Promise.reject(error);
    }
    const url = originalRequest?.url ?? '';
    const canRetry =
      status === 401 &&
      Boolean(originalRequest) &&
      !originalRequest?._retry &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/register') &&
      !url.includes('/auth/logout') &&
      !url.includes('/auth/refresh-token') &&
      !url.includes('/auth/session');

    // 403 = không có quyền / hết hạn gói học. Không refresh và tuyệt đối không logout.
    // Chỉ thử refresh khi access token thực sự bị 401. Nếu refresh thất bại,
    // giữ nguyên phiên hiện tại để admin không bị đá khỏi màn đang cập nhật.
    if (!canRetry || !originalRequest) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const authorization = originalRequest.headers.Authorization;
      const failedToken = typeof authorization === 'string' ? authorization.replace(/^Bearer /, '') : undefined;
      const data = await renewSession(failedToken);
      originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
      return api(originalRequest);
    } catch {
      return Promise.reject(error);
    }
  }
);

async function refreshAccessToken(refreshToken: string) {
  const response = await authApi.post<ApiResponse<AuthResponse>>('/auth/refresh-token', { refreshToken });
  return response.data.data;
}

async function restoreCookieSession() {
  try {
    const response = await authApi.get<ApiResponse<AuthResponse>>('/auth/session', {
      params: { t: Date.now() }
    });
    return response.data.data;
  } catch (error) {
    if (!axios.isAxiosError(error) || error.response?.status !== 401) throw error;
  }

  // The access cookie can expire before the HttpOnly refresh cookie.
  // Send no body so the backend reads the refresh token from that cookie.
  const response = await authApi.post<ApiResponse<AuthResponse>>('/auth/refresh-token');
  return response.data.data;
}

function shouldRefreshAccessToken(token: string) {
  const expiresAt = getJwtExpiresAt(token);
  if (!expiresAt) return false;
  return expiresAt - Date.now() <= REFRESH_SKEW_SECONDS * 1000;
}

function getJwtExpiresAt(token: string) {
  try {
    const [, payload] = token.split('.');
    if (!payload) return 0;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const parsed = JSON.parse(atob(padded));
    return typeof parsed.exp === 'number' ? parsed.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

function readErrorMessage(value: unknown): string {
  if (typeof value === 'string') {
    const message = value.trim();
    return message === '[object Object]' ? '' : message;
  }
  if (Array.isArray(value)) {
    return value.map(readErrorMessage).filter(Boolean).join('; ');
  }
  if (typeof value !== 'object' || value === null) return '';

  const payload = value as Record<string, unknown>;
  return readErrorMessage(payload.message) || readErrorMessage(payload.detail) || readErrorMessage(payload.error);
}

export async function unwrap<T>(promise: Promise<{ data: ApiResponse<T> }>): Promise<T> {
  try {
    const response = await promise;
    return response.data.data;
  } catch (error) {
    if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
      const message = readErrorMessage(error.response?.data);

      if (message) {
        error.message = message;
      } else if (error.response?.status === 401 && isAuthEndpoint(error.config?.url ?? '')) {
        error.message = 'Email hoặc mật khẩu không đúng.';
      } else if (error.response?.status === 401) {
        error.message = 'Không xác thực được yêu cầu. Phiên hiện tại vẫn được giữ; vui lòng thử tải lại trang.';
      } else if (error.response?.status === 403) {
        error.message = 'Phiên học đã hết hạn hoặc tài khoản chưa có quyền truy cập.';
      } else if (error.code === 'ECONNABORTED') {
        error.message = 'Yêu cầu mất nhiều thời gian hơn dự kiến. Vui lòng thử lại.';
      }

      throw error;
    }

    throw error;
  }
}

function isAuthEndpoint(url: string) {
  return url.includes('/auth/login') ||
    url.includes('/auth/register') ||
    url.includes('/auth/verify-registration-otp') ||
    url.includes('/auth/resend-verification') ||
    url.includes('/auth/forgot-password') ||
    url.includes('/auth/reset-password');
}



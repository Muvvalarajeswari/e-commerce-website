import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const TOKEN_KEY = 'shopassist_access_token';
const ROLE_KEY = 'shopassist_user_role';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || null;
}

export function getStoredRole() {
  return localStorage.getItem(ROLE_KEY) || sessionStorage.getItem(ROLE_KEY) || null;
}

export function saveAuthSession(token, role, rememberMe = true) {
  clearAuthSession();
  const storage = rememberMe ? localStorage : sessionStorage;
  storage.setItem(TOKEN_KEY, token);
  if (role) {
    storage.setItem(ROLE_KEY, role);
  }
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ROLE_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(ROLE_KEY);
}

export function extractApiError(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;

  if (error.response?.data) {
    const { detail, message } = error.response.data;

    if (typeof detail === 'string' && detail.trim()) {
      return detail;
    }

    if (Array.isArray(detail) && detail.length > 0) {
      return detail
        .map((item) => {
          const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : '';
          return field && field !== 'body' ? `${field}: ${item.msg}` : item.msg;
        })
        .join(' | ');
    }

    if (detail && typeof detail === 'object') {
      if (typeof detail.message === 'string') return detail.message;
      return JSON.stringify(detail);
    }

    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }

  if (error.code === 'ECONNABORTED') {
    return 'Request timed out. Please check if the backend and Ollama services are running.';
  }

  if (error.message === 'Network Error') {
    return 'Unable to reach the API server. Ensure the FastAPI backend is running.';
  }

  return error.message || fallback;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/auth/login') || requestUrl.includes('/admin/login');

    if (status === 401 && !isAuthAttempt) {
      clearAuthSession();
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }

    return Promise.reject(error);
  }
);

export default api;

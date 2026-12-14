import axios, { type InternalAxiosRequestConfig } from 'axios';
import { reportError } from './errorReporter';
import { cacheable, markShown, readResponse, saveResponse } from './readCache';

/**
 * Extracts a human-readable message from an axios/unknown error.
 * Prefers the backend's `response.data.message`, then axios message, then a fallback.
 */
const CODE_MESSAGES: Record<string, { fr: string; en: string }> = {
  PLAN_REQUIRED: {
    fr: 'Cette fonction nécessite une offre supérieure. Changez d’offre dans Abonnement.',
    en: 'This feature requires a higher plan. Upgrade in Billing.',
  },
  AI_UNAVAILABLE: {
    fr: 'Le rapport IA est indisponible pour le moment. Réessayez plus tard.',
    en: 'The AI report is unavailable right now. Please try again later.',
  },
};

export function getApiErrorMessage(err: unknown, fallback = 'Une erreur est survenue'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; error?: string; code?: string } | undefined;
    const known = data?.code ? CODE_MESSAGES[data.code] : undefined;
    if (known) return localStorage.getItem('kabrak_lang') === 'en' ? known.en : known.fr;
    if (!err.response) {
      return localStorage.getItem('kabrak_lang') === 'en'
        ? 'No internet: you can view your data and sell at the POS, but changes need a connection. Try again online.'
        : 'Pas d’internet : vous pouvez consulter vos données et vendre à la caisse, mais les modifications demandent une connexion. Réessayez avec internet.';
    }
    return data?.message || data?.error || err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('kabrak_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const readKey = (config: InternalAxiosRequestConfig) =>
  config.method === 'get' && config.offlineCache !== false && !config.responseType && cacheable(config.url || '')
    ? api.getUri(config) : null;

api.interceptors.response.use(
  (response) => {
    const key = readKey(response.config);
    if (key) { saveResponse(key, response.data); markShown(null); }
    return response;
  },
  async (error) => {
    const status = error.response?.status;
    // No network (or hosting proxy down): show the last copy of this GET loaded online
    const key = error.config && (!error.response || (status >= 502 && status <= 504)) ? readKey(error.config) : null;
    const copy = key ? await readResponse(key) : null;
    if (copy) {
      markShown(copy.at);
      return { data: copy.data, status: 200, statusText: 'OK', headers: {}, config: error.config };
    }

    const path = window.location.pathname.toLowerCase();

    // 502/503/504 come from the hosting proxy (server down), so the backend can't log them itself
    if (status && status >= 502 && status <= 504) {
      reportError(`API ${status} (serveur indisponible)`, { url: error.config?.url, method: error.config?.method?.toUpperCase(), statusCode: status });
    }

    if (status === 401) {
      // Avoid redirect loop when already on login/register/forgot/reset pages
      const isAuthPage = path.includes('/login') || path.includes('/register') || path.includes('/forgot') || path.includes('/reset');
      if (!isAuthPage) {
        localStorage.removeItem('kabrak_token');
        window.location.href = '/login';
      }
    }

    // Subscription/trial expired — send the user to billing to renew
    const code = (error.response?.data as { code?: string } | undefined)?.code;
    const SUB_CODES = ['NO_SUBSCRIPTION', 'TRIAL_EXPIRED', 'SUBSCRIPTION_EXPIRED', 'SUBSCRIPTION_CANCELLED'];
    if (status === 403 && code && SUB_CODES.includes(code)) {
      if (!path.includes('/billing')) {
        window.location.href = '/billing';
      }
    }

    return Promise.reject(error);
  }
);

export default api;

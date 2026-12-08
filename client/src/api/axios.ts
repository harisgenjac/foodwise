import axios from 'axios';
import { translateServerData } from '../i18n/serverMessages.js';

// Backend origin. In production the one service serves the client and the API, so it is the page's
// own origin (''). The dev server calls the backend on http://localhost:3000; VITE_API_URL overrides
// both (the e2e build points it at the e2e server).
export const apiOrigin = (env: { VITE_API_URL?: string; DEV: boolean }): string =>
  env.VITE_API_URL ?? (env.DEV ? 'http://localhost:3000' : '');

export const API_ORIGIN: string = apiOrigin(import.meta.env);

const api = axios.create({
  baseURL: `${API_ORIGIN}/api`,
  withCredentials: true,
});

// Server texts (`error`, `message`, CSV `rowErrors`) arrive in English; show them in the interface language.
api.interceptors.response.use(
  (response) => {
    response.data = translateServerData(response.data);
    return response;
  },
  (error) => {
    if (axios.isAxiosError(error) && error.response) {
      error.response.data = translateServerData(error.response.data);
    }
    return Promise.reject(error);
  },
);

// The server's `error` text of a failed request (already translated by the interceptor), or null
// for any other failure (no answer, a network error).
export const apiErrorMessage = (err: unknown): string | null =>
  axios.isAxiosError(err) ? (err.response?.data?.error ?? null) : null;

// Server-relative paths such as /uploads/logos/... become absolute URLs on the backend. The demo
// seed's images (/demo/products/..., /demo/logos/...) are the client's own files (public/demo/):
// served from this origin, by Vite in development and by the one service in production.
export const assetUrl = (path: string) => (path.startsWith("/demo/") ? path : `${API_ORIGIN}${path}`);

export default api;

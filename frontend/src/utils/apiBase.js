/**
 * Shared API / Socket.io origin helper.
 *
 * VITE_API_URL should be the backend origin, for example:
 *   https://crypto-tracker-api.example.com
 * A trailing slash or `/api` suffix is stripped so callers can use `/api/...` paths.
 *
 * When VITE_API_URL is unset, requests stay same-origin. In local Vite dev the
 * proxy forwards `/api` and `/socket.io` to the Express server.
 */

function normalizeOrigin(value) {
  let origin = String(value).trim().replace(/\/+$/, '');
  if (origin.endsWith('/api')) {
    origin = origin.slice(0, -4).replace(/\/+$/, '');
  }
  return origin;
}

export function getApiOrigin() {
  const configured = import.meta.env.VITE_API_URL;
  if (typeof configured === 'string' && configured.trim() !== '') {
    return normalizeOrigin(configured);
  }
  return '';
}

export function apiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiOrigin()}${normalizedPath}`;
}

export function getSocketUrl() {
  const origin = getApiOrigin();
  return origin || undefined;
}

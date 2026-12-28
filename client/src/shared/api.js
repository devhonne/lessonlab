export class ApiError extends Error {
  constructor(status, details = {}) {
    super(details.message ?? 'We could not reach the server. Check your connection.');
    this.status = status;
    this.details = details;
  }
}

export const isDemo = import.meta.env.VITE_DEMO === 'true';

export async function api(path, options = {}) {
  // The GitHub Pages demo has no server, so the browser answers instead.
  if (import.meta.env.VITE_DEMO === 'true') {
    const { demoApi } = await import('../demo/backend.js');
    return demoApi(path, options);
  }
  return callServer(path, options);
}

async function callServer(path, { method = 'GET', body, token, raw }) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (raw) headers['Content-Type'] = 'application/octet-stream';
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`/api${path}`, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  } catch {
    throw new ApiError(0);
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error);
  return data;
}

export const joinLink = (code) => new URL(isDemo ? `learn.html?code=${code}` : `join/${code}`, document.baseURI).href;

export function goToLogin() {
  const back = location.pathname + location.search;
  location.href = `library.html?next=${encodeURIComponent(back)}`;
}

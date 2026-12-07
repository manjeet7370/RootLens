let accessToken = null;

export const toast = (message, kind = 'error') =>
  window.dispatchEvent(new CustomEvent('toast', { detail: { message, kind } }));

/** Tries to get a new access token using the HttpOnly refresh cookie. Returns the user or null. */
export async function refresh() {
  try {
    const r = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
    if (!r.ok) return null;
    const d = await r.json();
    accessToken = d.accessToken;
    return d.user;
  } catch {
    return null;
  }
}

export const setToken = (t) => { accessToken = t; };

export async function api(path, { method = 'GET', body, form } = {}) {
  const send = () =>
    fetch(`/api${path}`, {
      method,
      credentials: 'include',
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: form || (body ? JSON.stringify(body) : undefined),
    });

  let res = await send();
  if (res.status === 401 && !path.startsWith('/auth/')) {
    if (await refresh()) res = await send();
    else window.dispatchEvent(new Event('session-expired'));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const timeAgo = (iso) => {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso + (iso.endsWith('Z') ? '' : 'Z')).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

/**
 * Shared UI client for Reference Booking AUT.
 * Talks to same-origin /api/* — never hardcodes booking rows.
 */
const TOKEN_KEY = 'ref_booking_token';
const USER_KEY = 'ref_booking_user';

export function apiBase() {
  return '';
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function setSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function requireSession() {
  if (!getToken()) {
    window.location.href = '/login.html';
    return false;
  }
  return true;
}

export async function api(path, options = {}) {
  const headers = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${apiBase()}${path}`, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  if (res.status === 401 && !path.includes('/api/auth/login')) {
    clearSession();
  }

  return { ok: res.ok, status: res.status, data };
}

export function showAlert(el, message, kind = 'error') {
  if (!el) return;
  el.className = `alert ${kind}`;
  el.textContent = message;
  el.classList.remove('hidden');
}

export function hideAlert(el) {
  if (!el) return;
  el.classList.add('hidden');
  el.textContent = '';
}

export function renderTopbar(active) {
  const user = getUser();
  const el = document.querySelector('[data-testid="app-topbar"]');
  if (!el) return;
  const adminLink =
    user?.role === 'admin'
      ? `<a href="/admin.html" data-testid="nav-admin" ${active === 'admin' ? 'aria-current="page"' : ''}>Admin</a>`
      : '';
  el.innerHTML = `
    <div class="topbar">
      <p class="brand" data-testid="app-brand">Reference Booking</p>
      <nav class="nav" aria-label="Primary">
        <a href="/bookings.html" data-testid="nav-bookings" ${active === 'bookings' ? 'aria-current="page"' : ''}>Bookings</a>
        <a href="/booking-form.html" data-testid="nav-create" ${active === 'create' ? 'aria-current="page"' : ''}>Create</a>
        ${adminLink}
        <span class="muted" data-testid="session-user">${user ? `${user.fullName} (${user.role})` : ''}</span>
        <button type="button" class="secondary" data-testid="btn-logout">Log out</button>
      </nav>
    </div>`;
  el.querySelector('[data-testid="btn-logout"]')?.addEventListener('click', () => {
    clearSession();
    window.location.href = '/login.html';
  });
}

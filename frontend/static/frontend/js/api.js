// Talking to the SoftBook API: JWT tokens, refresh on 401, readable errors.

const STORAGE_KEY = 'softbook.tokens';
const SESSION_ENDED = 'Сессия завершилась. Войдите снова.';

let tokens = readTokens();
let refreshing = null;
let sessionEndHandler = () => {};

function readTokens() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null;
  } catch {
    return null;
  }
}

export const auth = {
  get loggedIn() {
    return Boolean(tokens && tokens.refresh);
  },
  get refresh() {
    return tokens ? tokens.refresh : null;
  },
  set(next) {
    tokens = next;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  },
  clear() {
    tokens = null;
    localStorage.removeItem(STORAGE_KEY);
  },
};

export function onSessionEnd(handler) {
  sessionEndHandler = handler;
}

export class ApiError extends Error {
  constructor(status, data) {
    super(describeError(status, data));
    this.status = status;
    this.data = data;
  }
}

function describeError(status, data) {
  if (status === 0) return 'Нет связи с сервером. Проверьте, что он запущен.';
  if (status >= 500) return 'Сервер не смог выполнить запрос. Попробуйте ещё раз чуть позже.';
  const text = flatten(data);
  if (text) return text;
  if (status === 403) return 'У вас нет доступа к этому действию.';
  if (status === 404) return 'Не найдено.';
  return 'Не удалось выполнить запрос.';
}

function flatten(data) {
  if (data == null) return '';
  if (typeof data === 'string') return data;
  if (Array.isArray(data)) return data.map(flatten).filter(Boolean).join(' ');
  if (typeof data === 'object') {
    if (data.error) return flatten(data.error);
    if (data.detail) return flatten(data.detail);
    return Object.values(data).map(flatten).filter(Boolean).join(' ');
  }
  return String(data);
}

async function refreshTokens() {
  if (!tokens || !tokens.refresh) throw new ApiError(401, { error: SESSION_ENDED });
  if (!refreshing) {
    const refresh = tokens.refresh;
    refreshing = fetch('/refresh/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    })
      .then(async (res) => {
        if (!res.ok) throw new ApiError(401, { error: SESSION_ENDED });
        const data = await res.json();
        auth.set({ access: data.access, refresh: data.refresh || refresh });
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

function endSession() {
  auth.clear();
  sessionEndHandler();
}

/**
 * api('/api/posts/')                          GET
 * api('/login/', { body: {...}, auth: false }) JSON POST without a token
 * api('/api/posts/', { form: formData })      multipart POST
 */
export async function api(path, options = {}) {
  const { body, form, auth: withAuth = true, retry = true } = options;
  const method = options.method || (body !== undefined || form ? 'POST' : 'GET');

  const headers = { Accept: 'application/json' };
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (withAuth && tokens && tokens.access) headers.Authorization = `Bearer ${tokens.access}`;

  let res;
  try {
    res = await fetch(path, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, null);
  }

  if (res.status === 401 && withAuth) {
    if (retry && tokens && tokens.refresh) {
      try {
        await refreshTokens();
      } catch (err) {
        endSession();
        throw err;
      }
      return api(path, { ...options, retry: false });
    }
    endSession();
    throw new ApiError(401, { error: SESSION_ENDED });
  }

  if (res.status === 204) return null;

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

// Some endpoints are paginated ({results: [...]}) and some return a plain list.
export function listOf(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.results)) return data.results;
  return [];
}

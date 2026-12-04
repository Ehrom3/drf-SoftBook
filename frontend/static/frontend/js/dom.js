// Small DOM toolkit. User text always goes in through text nodes, never innerHTML.

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'for') el.htmlFor = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key.startsWith('aria-') || key.startsWith('data-') || key === 'style' || key === 'role') {
      el.setAttribute(key, value === true ? 'true' : value);
    } else if (key in el) {
      el[key] = value;
    } else {
      el.setAttribute(key, value === true ? '' : value);
    }
  }
  appendAll(el, children);
  return el;
}

export function appendAll(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/* ---------- icons (constant markup, safe for innerHTML) ---------- */

const ICONS = {
  home: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v11h5v-6h3v6h5V9"/>',
  play: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M10 8.7v6.6l5.6-3.3z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M15.5 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M17.8 14.8c1.8.7 3.1 2.4 3.7 5.2"/>',
  chat: '<path d="M4 6a2.5 2.5 0 0 1 2.5-2.5h11A2.5 2.5 0 0 1 20 6v8a2.5 2.5 0 0 1-2.5 2.5H9.5L4 20.5z"/>',
  bell: '<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.2-6 8-6s7 2 8 6"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
  comment: '<path d="M20 11.5a8 8 0 0 1-11.6 7.1L4 20l1.4-4.2A8 8 0 1 1 20 11.5z"/>',
  repeat: '<path d="M17 2.5 20.5 6 17 9.5"/><path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6h13"/><path d="M7 21.5 3.5 18 7 14.5"/><path d="M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5h-13"/>',
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  send: '<path d="M20.5 3.5 10.5 13.5"/><path d="M20.5 3.5 14.5 20.5l-4-7-7-4z"/>',
  logout: '<path d="M14.5 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  userPlus: '<circle cx="9" cy="8" r="4"/><path d="M2 21c1-4 3.8-6 7-6s6 2 7 6"/><path d="M19 8v6M16 11h6"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9a4.5 4.5 0 0 1 0 6"/><path d="M18.5 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  edit: '<path d="M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9"/><path d="m16.5 6.5 2.5 2.5"/>',
};

export function icon(name, extraClass = '') {
  const span = document.createElement('span');
  span.className = `icon ${extraClass}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return span;
}

export function logoMark(size = 32, { light = false } = {}) {
  const span = document.createElement('span');
  span.className = 'logo-mark';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 32 32"><rect x="4" y="8" width="6.5" height="20" rx="3.25" fill="${light ? '#FFFFFF' : '#4552D9'}"/><rect x="12.5" y="4" width="6.5" height="24" rx="3.25" fill="#8E9AFB"/><rect x="21" y="9" width="6.5" height="19" rx="3.25" fill="#E2456E" transform="rotate(12 24.25 18.5)"/></svg>`;
  return span;
}

/* ---------- people ---------- */

export function displayName(user) {
  if (!user) return '';
  const full = `${user.first_name || ''} ${user.last_name || ''}`.trim();
  return full || user.username || '';
}

const AVATAR_TONES = ['#4552D9', '#E2456E', '#1F9E77', '#C27A0E', '#7A4BD1', '#2C86B8'];

export function avatar(user, size = 'md') {
  const name = displayName(user) || '?';
  if (user && user.avatar) {
    return h('img', { class: `avatar avatar-${size}`, src: user.avatar, alt: '', loading: 'lazy' });
  }
  const seed = [...(user && user.username ? user.username : name)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  return h(
    'span',
    { class: `avatar avatar-${size}`, style: `--tone:${AVATAR_TONES[seed % AVATAR_TONES.length]}`, 'aria-hidden': 'true' },
    initials,
  );
}

/* ---------- time ---------- */

const rtf = new Intl.RelativeTimeFormat('ru', { numeric: 'auto' });

export function timeAgo(value) {
  const date = new Date(value);
  const seconds = Math.round((date - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return 'только что';
  if (abs < 45 * 60) return rtf.format(Math.round(seconds / 60), 'minute');
  if (abs < 22 * 3600) return rtf.format(Math.round(seconds / 3600), 'hour');
  if (abs < 6 * 86400) return rtf.format(Math.round(seconds / 86400), 'day');
  return formatDate(date);
}

export function formatDate(value) {
  const date = new Date(value);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric' });
}

export function formatClock(value) {
  return new Date(value).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function dayLabel(value) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Сегодня';
  if (date.toDateString() === yesterday.toDateString()) return 'Вчера';
  return formatDate(date);
}

export function plural(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/* ---------- media ---------- */

export function isVideo(url) {
  return /\.(mp4|webm|mov|m4v|ogv|ogg)(\?|$)/i.test(url || '');
}

export function media(url, { cover = false, controls = true } = {}) {
  if (isVideo(url)) {
    const video = h('video', { class: 'media', src: url, controls, preload: 'metadata', playsInline: true });
    return video;
  }
  return h('img', { class: cover ? 'media media-cover' : 'media', src: url, alt: '', loading: 'lazy' });
}

/* ---------- feedback ---------- */

export function toast(message, kind = 'info') {
  const host = document.getElementById('toasts');
  const item = h('div', { class: `toast toast-${kind}`, role: kind === 'error' ? 'alert' : 'status' },
    icon(kind === 'error' ? 'x' : 'check'), h('span', {}, message));
  host.append(item);
  setTimeout(() => {
    item.classList.add('toast-out');
    setTimeout(() => item.remove(), 250);
  }, kind === 'error' ? 5200 : 3200);
}

export function emptyState({ iconName = 'image', title, text, action }) {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty-icon' }, icon(iconName)),
    h('p', { class: 'empty-title' }, title),
    text ? h('p', { class: 'empty-text' }, text) : null,
    action || null);
}

export function skeletonPosts(count = 2) {
  return h('div', { class: 'stack', 'aria-busy': 'true', 'aria-label': 'Загрузка' },
    Array.from({ length: count }, () => h('div', { class: 'card skeleton-card' },
      h('div', { class: 'sk-row' }, h('span', { class: 'sk sk-circle' }), h('span', { class: 'sk sk-line sk-short' })),
      h('span', { class: 'sk sk-block' }),
      h('span', { class: 'sk sk-line' }))));
}

export function spinner(label = 'Загрузка') {
  return h('div', { class: 'loading', role: 'status' }, h('span', { class: 'spinner' }), h('span', { class: 'sr-only' }, label));
}

/* ---------- forms ---------- */

export function field({ label, name, type = 'text', value = '', hint, ...rest }) {
  const id = `f-${name}-${Math.random().toString(36).slice(2, 7)}`;
  const control = type === 'textarea'
    ? h('textarea', { id, name, value, ...rest })
    : h('input', { id, name, type, value, ...rest });
  return h('div', { class: 'field', dataset: { field: name } },
    h('label', { for: id }, label),
    control,
    hint ? h('p', { class: 'field-hint' }, hint) : null,
    h('p', { class: 'field-error', hidden: true }));
}

export function clearErrors(form) {
  form.querySelectorAll('.field-error').forEach((el) => {
    el.hidden = true;
    el.textContent = '';
  });
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  const general = form.querySelector('.form-error');
  if (general) {
    general.hidden = true;
    general.textContent = '';
  }
}

// Spread the API's validation errors over the form fields; anything left goes to the top.
export function showErrors(form, error) {
  clearErrors(form);
  const leftovers = [];
  const data = error && error.data;
  if (data && typeof data === 'object' && !Array.isArray(data) && !data.error && !data.detail) {
    for (const [name, messages] of Object.entries(data)) {
      const text = [].concat(messages).join(' ');
      const box = form.querySelector(`[data-field="${name}"]`);
      if (box) {
        const out = box.querySelector('.field-error');
        out.textContent = text;
        out.hidden = false;
        const control = box.querySelector('input, textarea, select');
        if (control) control.setAttribute('aria-invalid', 'true');
      } else {
        leftovers.push(text);
      }
    }
  } else {
    leftovers.push(error ? error.message : 'Не удалось выполнить запрос.');
  }
  const general = form.querySelector('.form-error');
  if (leftovers.length && general) {
    general.textContent = leftovers.join(' ');
    general.hidden = false;
  } else if (leftovers.length) {
    toast(leftovers.join(' '), 'error');
  }
  const firstInvalid = form.querySelector('[aria-invalid="true"]');
  if (firstInvalid) firstInvalid.focus();
}

export async function withBusy(button, task) {
  if (button.disabled) return undefined;
  button.disabled = true;
  button.classList.add('is-busy');
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.classList.remove('is-busy');
  }
}

export function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

/* ---------- dialogs ---------- */

export function openModal({ title, content, wide = false, onClose }) {
  const previous = document.activeElement;
  const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Закрыть' }, icon('x'));
  const panel = h('div', { class: `modal ${wide ? 'modal-wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal-head' }, h('h2', { class: 'modal-title' }, title), closeBtn),
    h('div', { class: 'modal-body' }, content));
  const backdrop = h('div', { class: 'backdrop' }, panel);

  function close() {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    document.body.classList.remove('no-scroll');
    if (previous && previous.focus) previous.focus();
    if (onClose) onClose();
  }
  function onKey(event) {
    if (event.key === 'Escape') close();
    if (event.key === 'Tab') trapFocus(panel, event);
  }
  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('mousedown', (event) => {
    if (event.target === backdrop) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.append(backdrop);
  document.body.classList.add('no-scroll');
  const focusTarget = panel.querySelector('textarea, input, select, .btn') || closeBtn;
  focusTarget.focus();
  return { close, panel };
}

export function trapFocus(container, event) {
  const items = [...container.querySelectorAll('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.disabled && el.offsetParent !== null);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function confirmAction({ title, text, confirmText, danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    const yes = h('button', { class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, type: 'button' }, confirmText);
    const no = h('button', { class: 'btn btn-ghost', type: 'button' }, 'Отмена');
    const dialog = openModal({
      title,
      content: [h('p', { class: 'modal-text' }, text), h('div', { class: 'modal-actions' }, no, yes)],
      onClose: () => {
        if (!answered) resolve(false);
      },
    });
    yes.addEventListener('click', () => {
      answered = true;
      dialog.close();
      resolve(true);
    });
    no.addEventListener('click', () => dialog.close());
    yes.focus();
  });
}

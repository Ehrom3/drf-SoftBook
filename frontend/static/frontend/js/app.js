// Entry point: routing (#/path), the app frame, the side columns.

import { api, auth, listOf, onSessionEnd } from './api.js';
import { h, icon, logoMark, avatar, displayName, emptyState, toast, openModal } from './dom.js';
import { state, go, forgetUsers } from './store.js';
import { viewLogin, viewRegister, viewActivate, viewForgot } from './auth.js';
import { viewFeed, viewReels, viewPost, composer, loadContent } from './content.js';
import { viewFriends, viewMessages, viewNotifications, sideRequests } from './social.js';
import { viewMe, viewUser } from './profile.js';
import { railFriends, suggestions, popular } from './side.js';

const root = document.getElementById('root');

const ROUTES = [
  { pattern: /^\/login$/, view: viewLogin, open: true },
  { pattern: /^\/register$/, view: viewRegister, open: true },
  { pattern: /^\/activate$/, view: viewActivate, open: true },
  { pattern: /^\/forgot$/, view: viewForgot, open: true },
  { pattern: /^\/feed$/, view: viewFeed },
  { pattern: /^\/reels$/, view: viewReels },
  { pattern: /^\/friends$/, view: viewFriends },
  { pattern: /^\/messages(?:\/(\d+))?$/, view: viewMessages },
  { pattern: /^\/notifications$/, view: viewNotifications },
  { pattern: /^\/me$/, view: viewMe },
  { pattern: /^\/user\/(\d+)$/, view: viewUser },
  { pattern: /^\/post\/(\d+)$/, view: viewPost },
];

const NAV = [
  ['/feed', 'home', 'Лента'],
  ['/reels', 'play', 'Reels'],
  ['/friends', 'users', 'Друзья'],
  ['/messages', 'chat', 'Сообщения'],
  ['/notifications', 'bell', 'Уведомления'],
  ['/me', 'user', 'Профиль'],
];

let shell = null;
let cleanup = null;
let renderId = 0;
let sessionEnding = false;

/* ---------- frame ---------- */

function buildShell() {
  const badges = [];
  const navItem = ([path, iconName, label], kind) => {
    const badge = path === '/notifications' ? h('span', { class: 'badge', hidden: true }) : null;
    if (badge) badges.push(badge);
    return h('a', { class: kind, href: `#${path}`, dataset: { path }, 'aria-label': kind === 'tab-link' ? label : null },
      h('span', { class: 'nav-icon' }, icon(iconName), badge),
      h('span', { class: 'nav-label' }, label));
  };

  const meChip = h('a', { class: 'me-chip', href: '#/me' });
  const logoutButton = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Выйти', title: 'Выйти', onclick: logout }, icon('logout'));

  const createButton = h('button', { class: 'rail-create', type: 'button', onclick: openCreate }, icon('plus'), h('span', {}, 'Новая публикация'));
  const friendsHost = h('div', { class: 'rail-friends' });
  const railShelf = h('div', { class: 'rail-shelf', 'aria-hidden': 'true' },
    ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'].map((name) => h('span', { class: `rail-book ${name}` })));

  const main = h('main', { class: 'main', id: 'main', tabIndex: -1 });
  const requestsHost = h('div');
  const suggestHost = h('div');
  const popularHost = h('div');
  const searchInput = h('input', { class: 'input input-search', type: 'search', name: 'q', placeholder: 'Найти людей', 'aria-label': 'Найти людей', autocomplete: 'off' });
  const searchForm = h('form', { class: 'side-search', role: 'search' }, h('label', { class: 'search-box' }, icon('search'), searchInput));
  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const q = searchInput.value.trim();
    go(q ? `/friends?tab=search&q=${encodeURIComponent(q)}` : '/friends?tab=search');
    searchInput.value = '';
  });

  const skip = h('button', { class: 'skip-link', type: 'button', onclick: () => main.focus() }, 'Перейти к содержимому');

  const el = h('div', { class: 'app' },
    skip,
    h('header', { class: 'topbar' },
      h('a', { class: 'brand', href: '#/feed' }, logoMark(28), h('span', { class: 'brand-name' }, 'SoftBook')),
      h('a', { class: 'icon-btn', href: '#/friends?tab=search', 'aria-label': 'Найти людей' }, icon('search'))),
    h('aside', { class: 'rail' },
      h('a', { class: 'brand brand-light', href: '#/feed' }, logoMark(30, { light: true }), h('span', { class: 'brand-name' }, 'SoftBook')),
      createButton,
      h('nav', { class: 'nav', 'aria-label': 'Разделы' }, NAV.map((item) => navItem(item, 'nav-link'))),
      friendsHost,
      railShelf,
      h('div', { class: 'rail-foot' }, meChip, logoutButton)),
    main,
    h('aside', { class: 'side', 'aria-label': 'Дополнительно' }, searchForm, requestsHost, suggestHost, popularHost,
      h('p', { class: 'side-foot' }, 'SoftBook, учебный проект команды. ', h('a', { href: '/swagger/', target: '_blank', rel: 'noopener' }, 'Документация API'))),
    h('nav', { class: 'tabbar', 'aria-label': 'Разделы' }, NAV.map((item) => navItem(item, 'tab-link'))));

  const self = {
    el,
    main,
    badges,
    timer: null,
    drawMe() {
      meChip.replaceChildren(avatar(state.me, 'sm'),
        h('span', { class: 'me-text' }, h('span', { class: 'me-name' }, displayName(state.me)), h('span', { class: 'me-handle' }, `@${state.me.username}`)));
    },
    async refreshSide() {
      sideRequests(requestsHost, () => self.refreshSide());
      try {
        const [friends, incoming, ctx] = await Promise.all([
          api('/api/friends/').then(listOf),
          api('/api/friend-requests/incoming/').then(listOf),
          loadContent(),
        ]);
        if (shell !== self) return;
        railFriends(friendsHost, friends);
        suggestions(suggestHost, ctx, friends, incoming);
        popular(popularHost, ctx);
      } catch {
        // side widgets are optional; the main screen keeps working
      }
    },
    async refreshBadge() {
      try {
        const unread = listOf(await api('/api/notifications/')).filter((item) => !item.is_read).length;
        for (const badge of badges) {
          badge.hidden = !unread;
          badge.textContent = unread > 9 ? '9+' : String(unread);
        }
      } catch {
        // the badge is not essential
      }
    },
    setActive(path) {
      el.querySelectorAll('[data-path]').forEach((link) => {
        const active = path === link.dataset.path || path.startsWith(`${link.dataset.path}/`);
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    },
    setWide(on) {
      el.classList.toggle('is-wide', on);
    },
  };
  return self;
}

function openCreate() {
  const dialog = openModal({
    title: 'Новая публикация',
    content: composer({
      onCreated: (post) => {
        dialog.close();
        toast(post.type === 'reels' ? 'Reels опубликован' : 'Публикация опубликована');
        const { path } = parseHash();
        if (['/feed', '/reels', '/me'].includes(path)) render();
        else go('/feed');
        if (shell) shell.refreshSide();
      },
    }),
  });
}

async function ensureShell() {
  if (shell) return shell;
  const me = await api('/users/me/');
  state.me = me;
  shell = buildShell();
  shell.drawMe();
  shell.refreshSide();
  shell.refreshBadge();
  shell.timer = setInterval(() => shell && shell.refreshBadge(), 30000);
  shell.sideTimer = setInterval(() => shell && shell.refreshSide(), 60000);
  return shell;
}

function teardownShell() {
  if (shell) {
    clearInterval(shell.timer);
    clearInterval(shell.sideTimer);
  }
  shell = null;
  state.me = null;
  forgetUsers();
}

async function logout() {
  const refresh = auth.refresh;
  sessionEnding = true;
  try {
    if (refresh) await api('/logout/', { body: { refresh } });
  } catch {
    // the token may have already expired; we leave anyway
  }
  auth.clear();
  teardownShell();
  sessionEnding = false;
  go('/login');
}

onSessionEnd(() => {
  if (sessionEnding) return;
  sessionEnding = true;
  teardownShell();
  toast('Сессия завершилась. Войдите снова.', 'error');
  go('/login');
  setTimeout(() => { sessionEnding = false; }, 500);
});

/* ---------- routing ---------- */

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/feed';
  const [path, search = ''] = raw.split('?');
  return { path: path || '/feed', query: new URLSearchParams(search) };
}

function errorState(err, retry) {
  return emptyState({
    iconName: 'x',
    title: 'Страница не загрузилась',
    text: err.message,
    action: h('button', { class: 'btn btn-soft', type: 'button', onclick: retry }, 'Попробовать снова'),
  });
}

async function render() {
  if (cleanup) {
    try {
      cleanup();
    } catch {
      // ignore
    }
    cleanup = null;
  }
  const id = ++renderId;
  const alive = () => id === renderId;
  const { path, query } = parseHash();
  const route = ROUTES.find((r) => r.pattern.test(path));
  if (!route) {
    go(auth.loggedIn ? '/feed' : '/login');
    return;
  }
  const params = path.match(route.pattern).slice(1).filter(Boolean);

  if (route.open) {
    if (auth.loggedIn) {
      go('/feed');
      return;
    }
    teardownShell();
    document.title = 'SoftBook';
    route.view({ root, query, params, alive });
    return;
  }

  if (!auth.loggedIn) {
    go('/login');
    return;
  }

  let frame;
  try {
    frame = await ensureShell();
  } catch (err) {
    if (!alive() || !auth.loggedIn) return;
    root.replaceChildren(h('div', { class: 'boot-error' }, errorState(err, render)));
    return;
  }
  if (!alive()) return;
  if (!frame.el.isConnected) root.replaceChildren(frame.el);
  frame.setActive(path);
  frame.setWide(false);
  const label = NAV.find(([p]) => path === p || path.startsWith(`${p}/`));
  document.title = label ? `${label[2]} | SoftBook` : 'SoftBook';
  window.scrollTo(0, 0);

  try {
    const result = await route.view({
      root: frame.main,
      query,
      params,
      alive,
      setWide: frame.setWide,
      refreshSide: () => frame.refreshSide(),
      refreshBadge: () => frame.refreshBadge(),
      onMeChanged: () => frame.drawMe(),
      logout,
    });
    if (typeof result === 'function') {
      if (alive()) cleanup = result;
      else result();
    }
  } catch (err) {
    if (alive() && auth.loggedIn) frame.main.replaceChildren(errorState(err, render));
  }
}

window.addEventListener('hashchange', render);
render();

// Friends, messages and notifications.

import { api, listOf } from './api.js';
import {
  h, icon, avatar, displayName, timeAgo, formatClock, dayLabel, toast, emptyState, spinner,
  withBusy, confirmAction, debounce,
} from './dom.js';
import { state, go, getUser, userLink, rememberUser } from './store.js';
import { pageTitle } from './content.js';

// Paginated lists: collect a few pages so nothing gets lost after the first ten.
async function fetchPages(url, maxPages = 5) {
  const items = [];
  let next = url;
  for (let page = 0; next && page < maxPages; page += 1) {
    const data = await api(next);
    items.push(...listOf(data));
    next = data && !Array.isArray(data) ? data.next : null;
  }
  return items;
}

function personRow(user, { sub, actions = [] } = {}) {
  rememberUser(user);
  return h('li', { class: 'person' },
    h('a', { class: 'person-main', href: `#/user/${user.id}` },
      avatar(user, 'md'),
      h('span', { class: 'person-text' },
        h('span', { class: 'person-name' }, displayName(user)),
        h('span', { class: 'person-sub' }, sub || `@${user.username}`))),
    h('div', { class: 'person-actions' }, actions));
}

async function sendFriendRequest(button, userId) {
  await withBusy(button, async () => {
    try {
      await api('/api/friend-requests/', { body: { receiver_id: userId } });
      toast('Заявка отправлена');
      button.replaceChildren(icon('check'), 'Заявка отправлена');
    } catch (err) {
      if (err.status === 409) {
        button.replaceChildren(icon('check'), 'Заявка уже есть');
      } else {
        toast(err.message, 'error');
        return;
      }
    }
    button.classList.replace('btn-primary', 'btn-ghost');
    setTimeout(() => { button.disabled = true; });
  });
}

/* ---------- friends ---------- */

export async function viewFriends({ root, alive, query, refreshSide }) {
  root.replaceChildren(pageTitle('Друзья'), spinner());
  let [friends, incoming] = await Promise.all([
    api('/api/friends/').then(listOf),
    api('/api/friend-requests/incoming/').then(listOf),
  ]);
  if (!alive()) return;

  let tab = query.get('tab') || (query.get('q') ? 'search' : 'friends');
  const tabBar = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Разделы друзей' });
  const panel = h('div', { class: 'tab-panel', role: 'tabpanel' });
  const tabs = [
    ['friends', 'Мои друзья', () => friends.length],
    ['requests', 'Заявки', () => incoming.length],
    ['search', 'Найти людей', null],
  ];

  function switchTo(key) {
    tab = key;
    history.replaceState(null, '', `#/friends?tab=${key}`);
    drawTabs();
    drawPanel();
  }

  function drawTabs() {
    tabBar.replaceChildren(...tabs.map(([key, label, count]) => h('button', {
      class: 'tab', role: 'tab', type: 'button', 'aria-selected': String(tab === key), onclick: () => switchTo(key),
    }, label, count && count() ? h('span', { class: 'tab-count' }, count()) : null)));
  }

  function friendsPanel() {
    if (!friends.length) {
      return emptyState({
        iconName: 'users',
        title: 'Пока нет друзей',
        text: 'Найдите знакомых по имени или логину и отправьте им заявку.',
        action: h('button', { class: 'btn btn-primary', type: 'button', onclick: () => switchTo('search') }, icon('search'), 'Найти людей'),
      });
    }
    return h('ul', { class: 'people card' }, friends.map((friend) => {
      const remove = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'Удалить');
      remove.addEventListener('click', async () => {
        const ok = await confirmAction({
          title: 'Удалить из друзей?',
          text: `${displayName(friend)} пропадёт из списка друзей, а переписка станет недоступна, пока вы снова не подружитесь.`,
          confirmText: 'Удалить из друзей',
          danger: true,
        });
        if (!ok) return;
        try {
          await api(`/api/friends/${friend.id}/`, { method: 'DELETE' });
          friends = friends.filter((f) => f.id !== friend.id);
          toast(`${displayName(friend)} больше не в друзьях`);
          drawTabs();
          drawPanel();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
      return personRow(friend, {
        actions: [h('a', { class: 'btn btn-soft btn-sm', href: `#/messages/${friend.id}` }, icon('chat'), 'Написать'), remove],
      });
    }));
  }

  function requestsPanel() {
    if (!incoming.length) {
      return emptyState({ iconName: 'userPlus', title: 'Новых заявок нет', text: 'Когда кто-то захочет добавить вас в друзья, заявка появится здесь.' });
    }
    return h('ul', { class: 'people card' }, incoming.map((request) => {
      const accept = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, 'Принять');
      const reject = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'Отклонить');
      accept.addEventListener('click', () => withBusy(accept, async () => {
        try {
          await api(`/api/friend-requests/${request.id}/accept/`, { method: 'POST' });
          incoming = incoming.filter((r) => r.id !== request.id);
          friends = [...friends, request.sender];
          toast(`${displayName(request.sender)} теперь в друзьях`);
          drawTabs();
          drawPanel();
          refreshSide();
        } catch (err) {
          toast(err.message, 'error');
        }
      }));
      reject.addEventListener('click', () => withBusy(reject, async () => {
        try {
          await api(`/api/friend-requests/${request.id}/reject/`, { method: 'POST' });
          incoming = incoming.filter((r) => r.id !== request.id);
          toast('Заявка отклонена');
          drawTabs();
          drawPanel();
          refreshSide();
        } catch (err) {
          toast(err.message, 'error');
        }
      }));
      return personRow(request.sender, { sub: `Заявка ${timeAgo(request.created_at)}`, actions: [accept, reject] });
    }));
  }

  function searchPanel() {
    const input = h('input', {
      class: 'input input-search', type: 'search', name: 'q', placeholder: 'Имя, фамилия или логин',
      value: query.get('q') || '', autocomplete: 'off', 'aria-label': 'Поиск людей',
    });
    const results = h('div', { class: 'search-results' });
    let seq = 0;
    const hint = () => h('p', { class: 'muted-note' }, 'Начните вводить имя или логин, чтобы найти человека.');

    const run = async () => {
      const q = input.value.trim();
      const mine = ++seq;
      if (!q) {
        results.replaceChildren(hint());
        return;
      }
      results.replaceChildren(spinner('Ищем'));
      try {
        const found = listOf(await api(`/api/users/search/?q=${encodeURIComponent(q)}`));
        if (mine !== seq || !alive()) return;
        if (!found.length) {
          results.replaceChildren(emptyState({ iconName: 'search', title: 'Никого не нашли', text: `По запросу «${q}» людей нет. Проверьте написание логина.` }));
          return;
        }
        const friendIds = new Set(friends.map((f) => f.id));
        const pendingFrom = new Map(incoming.map((r) => [r.sender.id, r]));
        results.replaceChildren(h('ul', { class: 'people card' }, found.map((user) => {
          let actions;
          if (friendIds.has(user.id)) {
            actions = [h('span', { class: 'tag tag-mint' }, icon('check'), 'В друзьях'),
              h('a', { class: 'btn btn-soft btn-sm', href: `#/messages/${user.id}` }, 'Написать')];
          } else if (pendingFrom.has(user.id)) {
            actions = [h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => switchTo('requests') }, 'Ответить на заявку')];
          } else {
            const add = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, icon('userPlus'), 'Добавить');
            add.addEventListener('click', () => sendFriendRequest(add, user.id));
            actions = [add];
          }
          return personRow(user, { actions });
        })));
      } catch (err) {
        if (mine === seq) results.replaceChildren(emptyState({ iconName: 'x', title: 'Поиск не сработал', text: err.message }));
      }
    };
    input.addEventListener('input', debounce(run, 300));
    run();
    setTimeout(() => input.focus());
    return h('div', { class: 'search' }, h('label', { class: 'search-box' }, icon('search'), input), results);
  }

  function drawPanel() {
    if (tab === 'requests') panel.replaceChildren(requestsPanel());
    else if (tab === 'search') panel.replaceChildren(searchPanel());
    else panel.replaceChildren(friendsPanel());
  }

  drawTabs();
  drawPanel();
  root.replaceChildren(pageTitle('Друзья'), tabBar, panel);
}

// The "requests" block in the right column.
export async function sideRequests(host, onChange) {
  let incoming;
  try {
    incoming = listOf(await api('/api/friend-requests/incoming/'));
  } catch {
    return;
  }
  const title = h('h2', { class: 'side-title' },
    h('span', { class: 'side-badge badge-indigo' }, icon('users')),
    'Заявки в друзья',
    incoming.length ? h('span', { class: 'tab-count' }, incoming.length) : null);
  if (!incoming.length) {
    host.replaceChildren(h('section', { class: 'side-card' }, title, h('p', { class: 'muted-note' }, 'Новых заявок нет.')));
    return;
  }
  const rows = incoming.slice(0, 4).map((request) => {
    const accept = h('button', { class: 'icon-btn icon-btn-primary icon-btn-sm', type: 'button', 'aria-label': `Принять заявку от ${displayName(request.sender)}` }, icon('check'));
    const reject = h('button', { class: 'icon-btn icon-btn-sm', type: 'button', 'aria-label': `Отклонить заявку от ${displayName(request.sender)}` }, icon('x'));
    const act = (button, verb, message) => button.addEventListener('click', () => withBusy(button, async () => {
      try {
        await api(`/api/friend-requests/${request.id}/${verb}/`, { method: 'POST' });
        toast(message);
        onChange();
      } catch (err) {
        toast(err.message, 'error');
      }
    }));
    act(accept, 'accept', `${displayName(request.sender)} теперь в друзьях`);
    act(reject, 'reject', 'Заявка отклонена');
    rememberUser(request.sender);
    return h('li', { class: 'side-person' }, userLink(request.sender, { size: 'sm', sub: timeAgo(request.created_at) }), h('div', { class: 'side-actions' }, accept, reject));
  });
  host.replaceChildren(h('section', { class: 'side-card' }, title, h('ul', { class: 'side-list' }, rows),
    incoming.length > 4 ? h('a', { class: 'side-more', href: '#/friends?tab=requests' }, 'Все заявки') : null));
}

/* ---------- messages ---------- */

function dialogItem(user, lastMessage, active) {
  rememberUser(user);
  const preview = lastMessage
    ? `${lastMessage.sender === state.me.id ? 'Вы: ' : ''}${lastMessage.text}`
    : 'Начните разговор';
  return h('li', {},
    h('a', { class: `dialog ${active ? 'is-active' : ''}`.trim(), href: `#/messages/${user.id}`, 'aria-current': active ? 'page' : null },
      avatar(user, 'md'),
      h('span', { class: 'dialog-text' },
        h('span', { class: 'dialog-top' },
          h('span', { class: 'dialog-name' }, displayName(user)),
          lastMessage ? h('time', { class: 'dialog-time', datetime: lastMessage.created_at }, timeAgo(lastMessage.created_at)) : null),
        h('span', { class: 'dialog-preview' }, preview))));
}

function chatPane(otherId, knownUser, onSent) {
  let messages = [];
  let nextUrl = null;
  let timer = null;
  let stopped = false;
  const url = `/api/dialogs/${otherId}/messages/`;

  const head = h('header', { class: 'chat-head' },
    h('a', { class: 'icon-btn chat-back', href: '#/messages', 'aria-label': 'Назад к диалогам' }, icon('back')),
    knownUser ? userLink(knownUser, { size: 'md' }) : userLink(otherId, { size: 'md' }));
  const older = h('button', { class: 'btn btn-ghost btn-sm chat-older', type: 'button', hidden: true }, 'Показать более ранние');
  const thread = h('div', { class: 'chat-thread' }, spinner());
  const scroller = h('div', { class: 'chat-scroll' }, older, thread);
  const input = h('textarea', { class: 'chat-input', rows: 1, maxLength: 2000, placeholder: 'Сообщение', 'aria-label': 'Сообщение', disabled: true });
  const send = h('button', { class: 'icon-btn icon-btn-primary', type: 'submit', 'aria-label': 'Отправить' }, icon('send'));
  const form = h('form', { class: 'chat-form' }, input, send);
  const pane = h('section', { class: 'chat' }, head, scroller, form);

  const grow = () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
  };
  const nearBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
  const toBottom = () => { scroller.scrollTop = scroller.scrollHeight; };

  function merge(list) {
    const known = new Set(messages.map((m) => m.id));
    let added = false;
    for (const message of list) {
      if (!known.has(message.id)) {
        messages.push(message);
        added = true;
      }
    }
    messages.sort((a, b) => a.id - b.id);
    return added;
  }

  function draw() {
    if (!messages.length) {
      thread.replaceChildren(h('p', { class: 'chat-empty' }, 'Сообщений пока нет. Напишите первым.'));
      return;
    }
    const nodes = [];
    let lastDay = null;
    for (const message of messages) {
      const day = new Date(message.created_at).toDateString();
      if (day !== lastDay) {
        nodes.push(h('div', { class: 'chat-day' }, h('span', {}, dayLabel(message.created_at))));
        lastDay = day;
      }
      const mine = message.sender === state.me.id;
      nodes.push(h('div', { class: `bubble ${mine ? 'bubble-mine' : ''}`.trim() },
        h('p', { class: 'bubble-text' }, message.text),
        h('time', { class: 'bubble-time', datetime: message.created_at }, formatClock(message.created_at))));
    }
    thread.replaceChildren(...nodes);
  }

  function poll() {
    timer = setTimeout(async () => {
      if (stopped) return;
      try {
        const data = await api(url);
        if (stopped) return;
        const stick = nearBottom();
        if (merge(listOf(data))) {
          draw();
          if (stick) toBottom();
        }
      } catch {
        // the next attempt will try again
      }
      if (!stopped) poll();
    }, 4000);
  }

  async function load() {
    try {
      const data = await api(url);
      if (stopped) return;
      merge(listOf(data));
      nextUrl = data.next;
      older.hidden = !nextUrl;
      draw();
      toBottom();
      input.disabled = false;
      input.focus();
      poll();
    } catch (err) {
      if (stopped) return;
      if (err.status === 404) {
        pane.replaceChildren(head, h('div', { class: 'chat-locked' }, emptyState({
          iconName: 'lock',
          title: 'Переписка недоступна',
          text: 'Писать можно только друзьям. Добавьте человека в друзья, чтобы начать разговор.',
          action: h('a', { class: 'btn btn-primary', href: '#/friends?tab=search' }, icon('userPlus'), 'Найти и добавить'),
        })));
      } else {
        thread.replaceChildren(emptyState({ iconName: 'x', title: 'Переписка не загрузилась', text: err.message }));
      }
    }
  }

  older.addEventListener('click', () => withBusy(older, async () => {
    try {
      const data = await api(nextUrl);
      const before = scroller.scrollHeight;
      merge(listOf(data));
      nextUrl = data.next;
      older.hidden = !nextUrl;
      draw();
      scroller.scrollTop = scroller.scrollHeight - before;
    } catch (err) {
      toast(err.message, 'error');
    }
  }));

  input.addEventListener('input', grow);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    await withBusy(send, async () => {
      try {
        const message = await api(url, { body: { text } });
        merge([message]);
        draw();
        toBottom();
        input.value = '';
        grow();
        if (onSent) onSent(message);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    input.focus();
  });

  load();
  return {
    el: pane,
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}

export async function viewMessages({ root, alive, params, setWide }) {
  setWide(true);
  const otherId = params[0] ? Number(params[0]) : null;
  root.replaceChildren(spinner());
  const [dialogs, friends] = await Promise.all([fetchPages('/api/dialogs/'), api('/api/friends/').then(listOf)]);
  if (!alive()) return undefined;

  const withDialog = new Set(dialogs.map((d) => d.user.id));
  const others = friends.filter((f) => !withDialog.has(f.id));
  const list = h('div', { class: 'dialogs-scroll' });
  const drawList = () => {
    const blocks = [];
    if (dialogs.length) {
      blocks.push(h('ul', { class: 'dialog-list' }, dialogs.map((d) => dialogItem(d.user, d.last_message, d.user.id === otherId))));
    }
    if (others.length) {
      blocks.push(h('h2', { class: 'list-caption' }, dialogs.length ? 'Написать другу' : 'Начните разговор с другом'));
      blocks.push(h('ul', { class: 'dialog-list' }, others.map((f) => dialogItem(f, null, f.id === otherId))));
    }
    if (!blocks.length) {
      blocks.push(emptyState({
        iconName: 'chat',
        title: 'Переписок пока нет',
        text: 'Написать можно любому другу. Сначала добавьте кого-нибудь в друзья.',
        action: h('a', { class: 'btn btn-soft', href: '#/friends?tab=search' }, icon('userPlus'), 'Найти друзей'),
      }));
    }
    list.replaceChildren(...blocks);
  };
  drawList();

  let chat = null;
  let chatColumn;
  if (otherId && otherId !== state.me.id) {
    const known = dialogs.find((d) => d.user.id === otherId)?.user || friends.find((f) => f.id === otherId) || null;
    chat = chatPane(otherId, known, (message) => {
      const existing = dialogs.find((d) => d.user.id === otherId);
      if (existing) {
        existing.last_message = message;
        dialogs.splice(dialogs.indexOf(existing), 1);
        dialogs.unshift(existing);
      } else {
        const user = known || { id: otherId, username: '', first_name: '', last_name: '', avatar: null };
        dialogs.unshift({ user, last_message: message });
        const index = others.findIndex((f) => f.id === otherId);
        if (index >= 0) others.splice(index, 1);
      }
      drawList();
    });
    chatColumn = chat.el;
  } else {
    chatColumn = h('section', { class: 'chat chat-placeholder' }, emptyState({ iconName: 'chat', title: 'Выберите диалог', text: 'Слева ваши переписки и друзья, которым можно написать.' }));
  }

  root.replaceChildren(h('div', { class: `messenger ${otherId ? 'has-chat' : ''}`.trim() },
    h('aside', { class: 'dialogs' }, h('h1', { class: 'page-title dialogs-title' }, 'Сообщения'), list),
    chatColumn));
  return () => {
    if (chat) chat.stop();
  };
}

/* ---------- notifications ---------- */

const NOTIFICATION_ICONS = { like: 'heart', comment: 'comment', friend_request: 'userPlus', friend_accepted: 'users' };

export async function viewNotifications({ root, alive, refreshBadge }) {
  root.replaceChildren(pageTitle('Уведомления'), spinner());
  const items = listOf(await api('/api/notifications/'));
  if (!alive()) return;

  const list = h('ul', { class: 'notices card' });
  const readAll = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, icon('check'), 'Прочитать все');

  async function markRead(item) {
    if (item.is_read) return;
    await api(`/api/notifications/${item.id}/read/`, { method: 'POST' });
    item.is_read = true;
  }

  function draw() {
    readAll.hidden = !items.some((item) => !item.is_read);
    list.replaceChildren(...items.map((item) => {
      const pic = h('span', { class: 'notice-pic' }, h('span', { class: 'avatar avatar-md sk' }), h('span', { class: `notice-kind kind-${item.notification_type}` }, icon(NOTIFICATION_ICONS[item.notification_type] || 'bell')));
      getUser(item.sender).then((user) => pic.firstChild.replaceWith(avatar(user, 'md')));
      const row = h('button', { class: `notice ${item.is_read ? '' : 'is-unread'}`.trim(), type: 'button' },
        pic,
        h('span', { class: 'notice-text' }, h('span', {}, item.text), h('time', { class: 'notice-time', datetime: item.created_at }, timeAgo(item.created_at))),
        item.is_read ? null : h('span', { class: 'notice-dot', 'aria-label': 'Не прочитано' }));
      row.addEventListener('click', async () => {
        try {
          await markRead(item);
          refreshBadge();
        } catch (err) {
          toast(err.message, 'error');
        }
        if (item.post_id) go(`/post/${item.post_id}`);
        else draw();
      });
      return h('li', {}, row);
    }));
  }

  readAll.addEventListener('click', () => withBusy(readAll, async () => {
    try {
      await Promise.all(items.filter((item) => !item.is_read).map(markRead));
      toast('Все уведомления прочитаны');
    } catch (err) {
      toast(err.message, 'error');
    }
    refreshBadge();
    draw();
  }));

  if (!items.length) {
    root.replaceChildren(pageTitle('Уведомления'), emptyState({ iconName: 'bell', title: 'Уведомлений пока нет', text: 'Здесь появятся лайки и комментарии к вашим публикациям.' }));
    return;
  }
  draw();
  root.replaceChildren(pageTitle('Уведомления', readAll), list);
}

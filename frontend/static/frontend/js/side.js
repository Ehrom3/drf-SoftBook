// Side column widgets: friends in the left rail, "who to add" and "popular" on the right.

import { api } from './api.js';
import { h, icon, avatar, displayName, isVideo, plural, toast, withBusy } from './dom.js';
import { state, userLink } from './store.js';

export function railFriends(host, friends) {
  if (!friends.length) {
    host.replaceChildren(h('div', { class: 'rail-block' },
      h('p', { class: 'rail-caption' }, 'Друзья'),
      h('a', { class: 'rail-empty', href: '#/friends?tab=search' }, icon('userPlus'), 'Найти друзей')));
    return;
  }
  host.replaceChildren(h('div', { class: 'rail-block' },
    h('div', { class: 'rail-caption-row' },
      h('p', { class: 'rail-caption' }, 'Друзья'),
      h('a', { class: 'rail-count', href: '#/friends', 'aria-label': `Все друзья: ${friends.length}` }, friends.length)),
    h('ul', { class: 'rail-friend-list' }, friends.slice(0, 5).map((friend) => h('li', {},
      h('a', { class: 'rail-friend', href: `#/messages/${friend.id}`, title: `Написать: ${displayName(friend)}` },
        avatar(friend, 'sm'),
        h('span', { class: 'rail-friend-name' }, displayName(friend)),
        icon('chat', 'rail-friend-icon')))))));
}

export function suggestions(host, ctx, friends, incoming) {
  const exclude = new Set([state.me.id, ...friends.map((f) => f.id), ...incoming.map((r) => r.sender.id)]);
  const posts = new Map();
  const score = new Map();
  const bump = (id, n) => score.set(id, (score.get(id) || 0) + n);
  for (const post of ctx.posts) {
    bump(post.author, 3);
    posts.set(post.author, (posts.get(post.author) || 0) + 1);
  }
  for (const list of ctx.comments.values()) for (const c of list) bump(c.author, 2);
  for (const list of ctx.likes.values()) for (const l of list) bump(l.author, 1);

  const ids = [...score.entries()]
    .filter(([id]) => !exclude.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([id]) => id);

  const title = h('h2', { class: 'side-title' }, h('span', { class: 'side-badge badge-mint' }, icon('userPlus')), 'Кого добавить');
  if (!ids.length) {
    host.replaceChildren(h('section', { class: 'side-card' }, title,
      h('p', { class: 'muted-note' }, 'Когда в ленте появятся новые люди, мы покажем их здесь.'),
      h('a', { class: 'side-more', href: '#/friends?tab=search' }, 'Искать по имени')));
    return;
  }

  const rows = ids.map((id) => {
    const count = posts.get(id) || 0;
    const sub = count ? `${count} ${plural(count, 'публикация', 'публикации', 'публикаций')}` : 'Комментирует в ленте';
    const add = h('button', { class: 'icon-btn icon-btn-sm icon-btn-soft', type: 'button', 'aria-label': 'Добавить в друзья', title: 'Добавить в друзья' }, icon('userPlus'));
    add.addEventListener('click', () => withBusy(add, async () => {
      try {
        await api('/api/friend-requests/', { body: { receiver_id: id } });
        toast('Заявка отправлена');
      } catch (err) {
        if (err.status !== 409) {
          toast(err.message, 'error');
          return;
        }
      }
      add.replaceChildren(icon('check'));
      add.classList.add('is-done');
      add.setAttribute('aria-label', 'Заявка отправлена');
      setTimeout(() => { add.disabled = true; });
    }));
    return h('li', { class: 'side-person' }, userLink(id, { size: 'sm', sub }), add);
  });
  host.replaceChildren(h('section', { class: 'side-card' }, title, h('ul', { class: 'side-list' }, rows)));
}

export function popular(host, ctx) {
  const count = (map, id) => (map.get(id) || []).length;
  const top = ctx.posts
    .map((post) => ({ post, likes: count(ctx.likes, post.id), comments: count(ctx.comments, post.id) }))
    .map((item) => ({ ...item, score: item.likes * 3 + item.comments * 2 + item.post.views * 0.1 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const title = h('h2', { class: 'side-title' }, h('span', { class: 'side-badge badge-rose' }, icon('heart')), 'Популярное');
  if (!top.length) {
    host.replaceChildren(h('section', { class: 'side-card' }, title,
      h('p', { class: 'muted-note' }, 'Здесь соберутся публикации, которые нравятся больше всего.')));
    return;
  }
  host.replaceChildren(h('section', { class: 'side-card' }, title,
    h('ol', { class: 'popular' }, top.map(({ post, likes, comments }, index) => h('li', {},
      h('a', { class: 'popular-item', href: `#/post/${post.id}` },
        h('span', { class: 'popular-thumb' },
          isVideo(post.file)
            ? h('video', { src: post.file, muted: true, preload: 'metadata', playsInline: true })
            : h('img', { src: post.file, alt: '', loading: 'lazy' }),
          h('span', { class: 'popular-rank' }, index + 1)),
        h('span', { class: 'popular-text' },
          h('span', { class: 'popular-desc' }, post.description || 'Без подписи'),
          h('span', { class: 'popular-meta' },
            h('span', {}, icon('heart'), likes),
            h('span', {}, icon('comment'), comments)))))))));
}

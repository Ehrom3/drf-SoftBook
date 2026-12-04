// Shared state: the signed-in user, a cache of user cards, navigation.

import { api } from './api.js';
import { h, avatar, displayName } from './dom.js';

export const state = {
  me: null,
};

const users = new Map();

export function go(path) {
  const target = `#${path}`;
  if (location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = path;
  }
}

export function isMe(id) {
  return Boolean(state.me) && state.me.id === id;
}

// /users/<id>/ gives a public card. Users without a profile (e.g. a superuser) get a neutral stub.
export function getUser(id) {
  if (isMe(id)) return Promise.resolve(state.me);
  if (!users.has(id)) {
    users.set(id, api(`/users/${id}/`)
      .then((card) => ({ id, ...card }))
      .catch(() => ({ id, username: `user${id}`, first_name: '', last_name: '', avatar: null, missing: true })));
  }
  return users.get(id);
}

export function rememberUser(user) {
  if (user && user.id && !isMe(user.id)) users.set(user.id, Promise.resolve(user));
}

export function forgetUsers() {
  users.clear();
}

export function profileHref(id) {
  return isMe(id) ? '#/me' : `#/user/${id}`;
}

// A person's avatar and name as a link. When the data is not known yet, it fills in by itself.
export function userLink(idOrUser, { size = 'sm', sub = null, tone = '' } = {}) {
  const known = typeof idOrUser === 'object' ? idOrUser : null;
  const id = known ? known.id : idOrUser;
  const avatarSlot = h('span', { class: `avatar avatar-${size} sk` });
  const name = h('span', { class: 'chip-name' }, ' ');
  const el = h('a', { class: `chip ${tone}`.trim(), href: profileHref(id) },
    avatarSlot,
    h('span', { class: 'chip-text' }, name, sub ? h('span', { class: 'chip-sub' }, sub) : null));
  const fill = (user) => {
    avatarSlot.replaceWith(avatar(user, size));
    name.textContent = displayName(user);
  };
  if (known) fill(known);
  else getUser(id).then(fill);
  return el;
}

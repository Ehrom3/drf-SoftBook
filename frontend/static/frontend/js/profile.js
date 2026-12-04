// Your own profile and other people's pages.

import { api, listOf } from './api.js';
import {
  h, icon, avatar, displayName, formatDate, plural, isVideo, toast, emptyState, spinner,
  field, showErrors, clearErrors, withBusy, openModal, confirmAction,
} from './dom.js';
import { state, go, rememberUser, forgetUsers } from './store.js';
import { loadContent, postCard } from './content.js';

function shelf() {
  return h('div', { class: 'cover-shelf', 'aria-hidden': 'true' },
    ['s1', 's2', 's3', 's4', 's5', 's6'].map((name) => h('span', { class: `spine ${name}` })));
}

function profileHeader(user, { lines = [], stats = [], actions = [] }) {
  return h('section', { class: 'card profile' },
    h('div', { class: 'profile-cover' }, shelf()),
    h('div', { class: 'profile-body' },
      h('div', { class: 'profile-avatar' }, avatar(user, 'xl')),
      h('div', { class: 'profile-info' },
        h('h1', { class: 'profile-name' }, displayName(user)),
        h('p', { class: 'profile-handle' }, `@${user.username}`),
        lines.filter(Boolean).map((line) => h('p', { class: 'profile-line' }, line)),
        stats.length ? h('div', { class: 'profile-stats' }, stats) : null),
      actions.length ? h('div', { class: 'profile-actions' }, actions) : null));
}

function stat(value, label) {
  return h('span', { class: 'stat' }, h('strong', {}, value), ` ${label}`);
}

function postsGrid(posts) {
  return h('ul', { class: 'grid' }, posts.map((post) => {
    const preview = isVideo(post.file)
      ? h('video', { class: 'grid-media', src: post.file, muted: true, preload: 'metadata', playsInline: true })
      : h('img', { class: 'grid-media', src: post.file, alt: '', loading: 'lazy' });
    return h('li', {},
      h('a', { class: 'grid-item', href: `#/post/${post.id}`, 'aria-label': post.description || 'Публикация' },
        preview,
        post.type === 'reels' ? h('span', { class: 'grid-badge' }, icon('play')) : null));
  }));
}

/* ---------- forms ---------- */

function editProfileForm(me, onSaved) {
  let file = null;
  let previewUrl = null;
  const avatarBox = h('div', { class: 'avatar-edit' }, avatar(me, 'lg'));
  const fileInput = h('input', { type: 'file', accept: 'image/*', class: 'sr-only', id: 'avatar-file' });
  fileInput.addEventListener('change', () => {
    file = fileInput.files[0] || null;
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    avatarBox.replaceChildren(h('img', { class: 'avatar avatar-lg', src: previewUrl, alt: 'Новое фото профиля' }));
  });

  const today = new Date().toISOString().slice(0, 10);
  const save = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Сохранить');
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'avatar-row', dataset: { field: 'avatar' } },
      avatarBox,
      h('div', {},
        h('label', { class: 'btn btn-soft btn-sm', for: 'avatar-file' }, icon('image'), 'Выбрать фото'),
        h('p', { class: 'field-error', hidden: true })),
      fileInput),
    h('div', { class: 'grid-2' },
      field({ label: 'Имя', name: 'first_name', value: me.first_name || '', maxLength: 150, autocomplete: 'given-name' }),
      field({ label: 'Фамилия', name: 'last_name', value: me.last_name || '', maxLength: 150, autocomplete: 'family-name' })),
    field({ label: 'Дата рождения', name: 'birth_date', type: 'date', value: me.birth_date || '', max: today }),
    h('p', { class: 'form-error', hidden: true, role: 'alert' }),
    h('div', { class: 'modal-actions' }, save));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors(form);
    const data = new FormData();
    data.append('first_name', form.first_name.value.trim());
    data.append('last_name', form.last_name.value.trim());
    data.append('birth_date', form.birth_date.value);
    if (file) data.append('avatar', file);
    await withBusy(save, async () => {
      try {
        const updated = await api('/users/me/', { method: 'PATCH', form: data });
        onSaved(updated);
      } catch (err) {
        showErrors(form, err);
      }
    });
  });
  return form;
}

function passwordForm(onDone) {
  const save = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Сменить пароль');
  const form = h('form', { class: 'form', novalidate: true },
    field({ label: 'Текущий пароль', name: 'old_password', type: 'password', autocomplete: 'current-password' }),
    field({ label: 'Новый пароль', name: 'new_password', type: 'password', autocomplete: 'new-password', hint: 'Не короче 8 символов.' }),
    field({ label: 'Повторите новый пароль', name: 'new_password2', type: 'password', autocomplete: 'new-password' }),
    h('p', { class: 'form-error', hidden: true, role: 'alert' }),
    h('div', { class: 'modal-actions' }, save));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = {
      old_password: form.old_password.value,
      new_password: form.new_password.value,
      new_password2: form.new_password2.value,
    };
    if (!body.old_password || !body.new_password || !body.new_password2) {
      showErrors(form, { data: Object.fromEntries(Object.entries(body).filter(([, v]) => !v).map(([k]) => [k, 'Заполните это поле.'])) });
      return;
    }
    if (body.new_password.length < 8) {
      showErrors(form, { data: { new_password: 'Пароль должен быть не короче 8 символов.' } });
      return;
    }
    await withBusy(save, async () => {
      try {
        await api('/password/change/', { body });
        onDone();
      } catch (err) {
        showErrors(form, err);
      }
    });
  });
  return form;
}

/* ---------- screens ---------- */

export async function viewMe({ root, alive, onMeChanged, logout }) {
  root.replaceChildren(spinner());
  const [me, ctx, friends] = await Promise.all([api('/users/me/'), loadContent(), api('/api/friends/').then(listOf)]);
  if (!alive()) return;
  Object.assign(state.me, me);

  const posts = ctx.posts.filter((post) => post.author === me.id);

  const edit = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, icon('edit'), 'Изменить профиль');
  const password = h('button', { class: 'btn btn-soft btn-sm', type: 'button' }, icon('key'), 'Сменить пароль');
  const leave = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, icon('logout'), 'Выйти');

  edit.addEventListener('click', () => {
    const dialog = openModal({
      title: 'Изменить профиль',
      content: editProfileForm(state.me, (updated) => {
        Object.assign(state.me, updated);
        forgetUsers();
        dialog.close();
        toast('Профиль сохранён');
        onMeChanged();
        viewMe({ root, alive, onMeChanged, logout });
      }),
    });
  });
  password.addEventListener('click', () => {
    const dialog = openModal({
      title: 'Сменить пароль',
      content: passwordForm(() => {
        dialog.close();
        toast('Пароль изменён');
      }),
    });
  });
  leave.addEventListener('click', async () => {
    const ok = await confirmAction({ title: 'Выйти из аккаунта?', text: 'Чтобы вернуться, понадобятся логин и пароль.', confirmText: 'Выйти' });
    if (ok) logout();
  });

  const header = profileHeader(me, {
    lines: [me.email, me.birth_date ? `День рождения ${formatDate(me.birth_date)}` : null],
    stats: [
      stat(posts.length, plural(posts.length, 'публикация', 'публикации', 'публикаций')),
      h('a', { class: 'stat', href: '#/friends' }, h('strong', {}, friends.length), ` ${plural(friends.length, 'друг', 'друга', 'друзей')}`),
    ],
    actions: [edit, password, leave],
  });

  const section = posts.length
    ? [h('h2', { class: 'section-title' }, 'Мои публикации'), postsGrid(posts)]
    : [emptyState({
      iconName: 'image',
      title: 'Публикаций пока нет',
      text: 'Ваши фото и reels будут собраны здесь.',
      action: h('a', { class: 'btn btn-primary', href: '#/feed' }, icon('plus'), 'Опубликовать'),
    })];

  root.replaceChildren(header, ...section);
}

export async function viewUser({ root, alive, params }) {
  const id = Number(params[0]);
  if (id === state.me.id) {
    go('/me');
    return;
  }
  root.replaceChildren(spinner());
  let card;
  try {
    card = await api(`/users/${id}/`);
  } catch (err) {
    if (err.status !== 404) throw err;
    root.replaceChildren(emptyState({
      iconName: 'user',
      title: 'Профиль не найден',
      text: 'Возможно, аккаунт ещё не подтверждён или удалён.',
      action: h('a', { class: 'btn btn-soft', href: '#/friends?tab=search' }, icon('search'), 'Найти людей'),
    }));
    return;
  }
  const [ctx, friends] = await Promise.all([loadContent(), api('/api/friends/').then(listOf)]);
  if (!alive()) return;

  const user = { id, ...card };
  rememberUser(user);
  const isFriend = friends.some((friend) => friend.id === id);
  const posts = ctx.posts.filter((post) => post.author === id);

  let actions;
  if (isFriend) {
    const remove = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'Удалить из друзей');
    remove.addEventListener('click', async () => {
      const ok = await confirmAction({
        title: 'Удалить из друзей?',
        text: `${displayName(user)} пропадёт из списка друзей, а переписка станет недоступна.`,
        confirmText: 'Удалить из друзей',
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/api/friends/${id}/`, { method: 'DELETE' });
        toast(`${displayName(user)} больше не в друзьях`);
        viewUser({ root, alive, params });
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    actions = [h('a', { class: 'btn btn-primary btn-sm', href: `#/messages/${id}` }, icon('chat'), 'Написать'), remove];
  } else {
    const add = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, icon('userPlus'), 'Добавить в друзья');
    add.addEventListener('click', () => withBusy(add, async () => {
      try {
        await api('/api/friend-requests/', { body: { receiver_id: id } });
        toast('Заявка отправлена');
        add.replaceChildren(icon('check'), 'Заявка отправлена');
      } catch (err) {
        if (err.status !== 409) {
          toast(err.message, 'error');
          return;
        }
        add.replaceChildren(icon('check'), 'Заявка уже есть');
      }
      add.classList.replace('btn-primary', 'btn-ghost');
      setTimeout(() => { add.disabled = true; });
    }));
    actions = [add];
  }

  const header = profileHeader(user, {
    lines: [user.is_channel ? 'Канал' : null, isFriend ? 'У вас в друзьях' : null],
    stats: [stat(posts.length, plural(posts.length, 'публикация', 'публикации', 'публикаций'))],
    actions,
  });

  const list = posts.length
    ? h('div', { class: 'stack' }, posts.map((post) => postCard(post, ctx)))
    : emptyState({
      iconName: 'image',
      title: 'Публикаций не видно',
      text: isFriend ? 'Здесь пока ничего нет.' : 'Возможно, публикации открыты только для друзей.',
    });

  root.replaceChildren(header, h('h2', { class: 'section-title' }, 'Публикации'), list);
}

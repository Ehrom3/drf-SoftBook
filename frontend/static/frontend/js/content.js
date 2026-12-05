// Posts, reels, stories: the feed and everything around it.

import { api, listOf } from './api.js';
import {
  h, icon, avatar, displayName, timeAgo, media, isVideo, toast, emptyState, skeletonPosts,
  withBusy, openModal, confirmAction, trapFocus,
} from './dom.js';
import { state, go, getUser, userLink } from './store.js';

const byNewest = (a, b) => new Date(b.created_at) - new Date(a.created_at);
const byOldest = (a, b) => new Date(a.created_at) - new Date(b.created_at);

export function pageTitle(text, ...actions) {
  return h('div', { class: 'page-head' }, h('h1', { class: 'page-title' }, text), actions.length ? h('div', { class: 'page-actions' }, actions) : null);
}

/* ---------- data ---------- */

function groupByPost(items) {
  const map = new Map();
  for (const item of items) {
    if (!map.has(item.post)) map.set(item.post, []);
    map.get(item.post).push(item);
  }
  return map;
}

function bucket(map, id) {
  if (!map.has(id)) map.set(id, []);
  return map.get(id);
}

// Likes, comments and reposts come as whole lists; we group them by post on the client.
export async function loadContent() {
  const [posts, likes, comments, reposts] = await Promise.all(
    ['/api/posts/', '/api/likes/', '/api/comments/', '/api/reposts/'].map((url) => api(url).then(listOf)),
  );
  posts.sort(byNewest);
  return {
    posts,
    postById: new Map(posts.map((post) => [post.id, post])),
    likes: groupByPost(likes),
    comments: groupByPost(comments),
    reposts: groupByPost(reposts),
    repostList: reposts,
  };
}

/* ---------- actions ---------- */

function likeButton(post, ctx, className = 'act') {
  const likes = bucket(ctx.likes, post.id);
  const count = h('span', { class: 'act-count' });
  const button = h('button', { class: className, type: 'button' }, icon('heart'), count);
  let busy = false;
  const mine = () => likes.find((like) => like.author === state.me.id);
  const draw = () => {
    const on = Boolean(mine());
    button.classList.toggle('is-liked', on);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Убрать лайк' : 'Нравится');
    count.textContent = likes.length || '';
  };
  button.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    const current = mine();
    try {
      if (current) {
        likes.splice(likes.indexOf(current), 1);
        draw();
        try {
          await api(`/api/likes/${current.id}/`, { method: 'DELETE' });
        } catch (err) {
          likes.push(current);
          draw();
          throw err;
        }
      } else {
        const pending = { id: null, author: state.me.id, post: post.id };
        likes.push(pending);
        draw();
        button.classList.add('pop');
        try {
          Object.assign(pending, await api('/api/likes/', { body: { post: post.id } }));
        } catch (err) {
          likes.splice(likes.indexOf(pending), 1);
          draw();
          throw err;
        }
      }
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      busy = false;
    }
  });
  button.addEventListener('animationend', () => button.classList.remove('pop'));
  draw();
  return button;
}

function repostButton(post, ctx, className = 'act') {
  const reposts = bucket(ctx.reposts, post.id);
  const count = h('span', { class: 'act-count' }, reposts.length || '');
  const button = h('button', { class: className, type: 'button', 'aria-label': 'Поделиться reels' }, icon('repeat'), count);
  button.addEventListener('click', () => {
    const text = h('textarea', { class: 'input', name: 'text', maxLength: 280, rows: 3, placeholder: 'Пара слов от вас, если хочется' });
    const counter = h('span', { class: 'field-hint' }, '0 / 280');
    text.addEventListener('input', () => { counter.textContent = `${text.value.length} / 280`; });
    const submit = h('button', { class: 'btn btn-primary', type: 'submit' }, icon('repeat'), 'Поделиться');
    const form = h('form', { class: 'form' },
      h('div', { class: 'field' }, h('label', { class: 'sr-only', for: 'repost-text' }, 'Комментарий к репосту'), text, counter),
      h('div', { class: 'modal-actions' }, submit));
    text.id = 'repost-text';
    const dialog = openModal({ title: 'Поделиться reels', content: form });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      await withBusy(submit, async () => {
        try {
          const repost = await api('/api/reposts/', { body: { post: post.id, text: text.value.trim() } });
          reposts.push(repost);
          count.textContent = reposts.length;
          dialog.close();
          toast('Вы поделились reels');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  });
  return button;
}

export function commentsPanel(post, ctx, onCount) {
  const comments = bucket(ctx.comments, post.id);
  const list = h('ul', { class: 'comments' });

  const item = (comment) => {
    const remove = comment.author === state.me.id
      ? h('button', { class: 'icon-btn icon-btn-sm comment-remove', type: 'button', 'aria-label': 'Удалить комментарий' }, icon('trash'))
      : null;
    if (remove) {
      remove.addEventListener('click', () => withBusy(remove, async () => {
        try {
          await api(`/api/comments/${comment.id}/`, { method: 'DELETE' });
          comments.splice(comments.indexOf(comment), 1);
          draw();
        } catch (err) {
          toast(err.message, 'error');
        }
      }));
    }
    return h('li', { class: 'comment' },
      userLink(comment.author, { size: 'xs', sub: timeAgo(comment.created_at) }),
      h('p', { class: 'comment-text' }, comment.text),
      remove);
  };

  function draw() {
    const sorted = [...comments].sort(byOldest);
    list.replaceChildren(...(sorted.length
      ? sorted.map(item)
      : [h('li', { class: 'comments-empty' }, 'Комментариев пока нет. Напишите первым.')]));
    if (onCount) onCount(comments.length);
  }

  const input = h('input', { class: 'input', name: 'text', placeholder: 'Ваш комментарий', maxLength: 2000, autocomplete: 'off', 'aria-label': 'Ваш комментарий' });
  const send = h('button', { class: 'icon-btn icon-btn-primary', type: 'submit', 'aria-label': 'Отправить комментарий' }, icon('send'));
  const form = h('form', { class: 'comment-form' }, avatar(state.me, 'xs'), input, send);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    await withBusy(send, async () => {
      try {
        const created = await api('/api/comments/', { body: { post: post.id, text } });
        comments.push(created);
        input.value = '';
        draw();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    input.focus();
  });

  draw();
  return h('div', { class: 'comments-panel' }, list, form);
}

function viewRecorder(url, item, counter) {
  let sent = false;
  return () => {
    if (sent) return;
    sent = true;
    api(url, { method: 'POST' }).then(({ views }) => {
      item.views = views;
      counter.textContent = views;
    }).catch(() => { sent = false; });
  };
}

/* ---------- post card ---------- */

function metaLine(post) {
  return h('span', { class: 'post-meta' },
    h('time', { datetime: post.created_at, title: new Date(post.created_at).toLocaleString('ru-RU') }, timeAgo(post.created_at)),
    post.visibility === 'only_friends' ? h('span', { class: 'meta-tag', title: 'Видят только друзья' }, icon('lock'), 'Друзья') : null,
    post.type === 'reels' ? h('span', { class: 'meta-tag meta-reels' }, icon('play'), 'Reels') : null);
}

function repostHead(repost) {
  const name = h('strong', {}, ' ');
  getUser(repost.author).then((user) => { name.textContent = displayName(user); });
  return h('div', { class: 'repost-head' },
    h('a', { class: 'repost-who', href: repost.author === state.me.id ? '#/me' : `#/user/${repost.author}` }, icon('repeat'), name, ' делится reels'),
    repost.text ? h('p', { class: 'repost-text' }, repost.text) : null);
}

export function postCard(post, ctx, { expanded = false, repost = null, onRemoved = null } = {}) {
  const mine = post.author === state.me.id;
  const remove = mine
    ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Удалить публикацию', title: 'Удалить' }, icon('trash'))
    : null;

  const commentCount = h('span', { class: 'act-count' });
  const setCount = (n) => { commentCount.textContent = n || ''; };
  setCount(bucket(ctx.comments, post.id).length);
  const commentButton = h('button', { class: 'act act-comment', type: 'button', 'aria-expanded': 'false', 'aria-label': 'Комментарии' }, icon('comment'), commentCount);

  const viewCount = h('span', { class: 'act-count' }, post.views);
  const shown = post.file ? media(post.file) : null;
  if (post.type === 'reels' && shown && (isVideo(post.file) || expanded)) {
    shown.addEventListener(isVideo(post.file) ? 'playing' : 'load',
      viewRecorder(`/api/posts/${post.id}/view/`, post, viewCount));
  }
  const card = h('article', { class: `card post ${repost ? 'is-repost' : ''}`.trim() },
    repost ? repostHead(repost) : null,
    h('header', { class: 'post-head' }, userLink(post.author, { size: 'md', sub: metaLine(post) }), remove),
    post.description ? h('p', { class: 'post-text' }, post.description) : null,
    shown ? h('div', { class: 'post-media' }, shown) : null,
    h('div', { class: 'post-actions' },
      likeButton(post, ctx, 'act act-like'),
      commentButton,
      post.type === 'reels' ? repostButton(post, ctx, 'act act-repost') : null,
      h('span', { class: 'act act-static', title: 'Просмотры' }, icon('eye'), viewCount)));

  let panel = null;
  const openPanel = (focus) => {
    panel = commentsPanel(post, ctx, setCount);
    card.append(panel);
    commentButton.setAttribute('aria-expanded', 'true');
    if (focus) panel.querySelector('input').focus();
  };
  commentButton.addEventListener('click', () => {
    if (panel) {
      panel.remove();
      panel = null;
      commentButton.setAttribute('aria-expanded', 'false');
    } else {
      openPanel(true);
    }
  });
  if (expanded) openPanel(false);

  if (remove) {
    remove.addEventListener('click', async () => {
      const ok = await confirmAction({
        title: 'Удалить публикацию?',
        text: 'Вместе с ней удалятся лайки и комментарии. Вернуть её не получится.',
        confirmText: 'Удалить',
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/api/posts/${post.id}/`, { method: 'DELETE' });
        card.remove();
        toast('Публикация удалена');
        if (onRemoved) onRemoved(post);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }
  return card;
}

/* ---------- composer ---------- */

let composerSeq = 0;

export function composer({ type: fixedType = null, onCreated }) {
  composerSeq += 1;
  const inputId = `composer-file-${composerSeq}`;
  let file = null;
  let previewUrl = null;
  let type = fixedType || 'post';

  const text = h('textarea', {
    class: 'composer-text', name: 'description', rows: 2,
    placeholder: fixedType === 'reels' ? 'Подпись к reels' : `Что нового, ${state.me.first_name || state.me.username}?`,
    'aria-label': 'Текст публикации',
  });
  const grow = () => {
    text.style.height = 'auto';
    text.style.height = `${Math.min(text.scrollHeight, 320)}px`;
  };
  text.addEventListener('input', grow);

  const fileInput = h('input', { type: 'file', accept: 'image/*,video/*', class: 'sr-only', id: inputId });
  const preview = h('div', { class: 'composer-preview', hidden: true });
  const error = h('p', { class: 'form-error', hidden: true, role: 'alert' });

  function setFile(next) {
    file = next;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    if (!file) {
      preview.hidden = true;
      preview.replaceChildren();
      fileInput.value = '';
      return;
    }
    previewUrl = URL.createObjectURL(file);
    const clear = h('button', { class: 'icon-btn preview-clear', type: 'button', 'aria-label': 'Убрать файл' }, icon('x'));
    clear.addEventListener('click', () => setFile(null));
    const shown = file.type.startsWith('video')
      ? h('video', { class: 'media', src: previewUrl, controls: true, playsInline: true })
      : h('img', { class: 'media', src: previewUrl, alt: 'Предпросмотр' });
    preview.replaceChildren(shown, clear);
    preview.hidden = false;
    error.hidden = true;
  }
  fileInput.addEventListener('change', () => setFile(fileInput.files[0] || null));

  const typeSwitch = fixedType ? null : h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Тип публикации' });
  const drawType = () => {
    if (!typeSwitch) return;
    typeSwitch.replaceChildren(...[['post', 'Пост'], ['reels', 'Reels']].map(([value, label]) => h('button', {
      type: 'button', role: 'radio', class: 'segment', 'aria-checked': String(type === value),
      onclick: () => { type = value; drawType(); },
    }, label)));
  };
  drawType();

  const visibility = h('select', { class: 'select', name: 'visibility', 'aria-label': 'Кто увидит публикацию', title: 'Кто увидит публикацию' },
    h('option', { value: 'public' }, 'Всем'),
    h('option', { value: 'only_friends' }, 'Только друзьям'));

  const submit = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Опубликовать');

  const form = h('form', { class: 'card composer', novalidate: true },
    h('div', { class: 'composer-top' }, avatar(state.me, 'md'), text),
    preview,
    error,
    h('div', { class: 'composer-bar' },
      h('label', { class: 'btn btn-soft btn-icon', for: inputId, title: 'Добавить фото или видео', 'aria-label': 'Добавить фото или видео' }, icon('image')),
      fileInput,
      typeSwitch,
      visibility,
      h('span', { class: 'spacer' }),
      submit));

  form.addEventListener('dragover', (event) => {
    event.preventDefault();
    form.classList.add('is-drop');
  });
  form.addEventListener('dragleave', () => form.classList.remove('is-drop'));
  form.addEventListener('drop', (event) => {
    event.preventDefault();
    form.classList.remove('is-drop');
    const dropped = event.dataTransfer.files[0];
    if (dropped && /^(image|video)\//.test(dropped.type)) setFile(dropped);
  });

  const fail = (message) => {
    error.textContent = message;
    error.hidden = false;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!file) return fail('Добавьте фото или видео: публикация без файла не сохранится.');
    if (!text.value.trim()) {
      text.focus();
      return fail('Добавьте подпись к публикации.');
    }
    error.hidden = true;
    const data = new FormData();
    data.append('description', text.value.trim());
    data.append('file', file);
    data.append('visibility', visibility.value);
    data.append('type', type);
    await withBusy(submit, async () => {
      try {
        const post = await api('/api/posts/', { form: data });
        text.value = '';
        grow();
        setFile(null);
        if (onCreated) onCreated(post);
      } catch (err) {
        fail(err.message);
      }
    });
  });
  return form;
}

/* ---------- stories ---------- */

export function storiesStrip(stories, { onChange }) {
  const groups = new Map();
  for (const story of [...stories].sort(byOldest)) {
    if (!groups.has(story.author)) groups.set(story.author, []);
    groups.get(story.author).push(story);
  }
  const ordered = [...groups.entries()]
    .map(([author, items]) => ({ author, items }))
    .sort((a, b) => {
      if (a.author === state.me.id) return -1;
      if (b.author === state.me.id) return 1;
      return new Date(b.items[b.items.length - 1].created_at) - new Date(a.items[a.items.length - 1].created_at);
    });

  const fileInput = h('input', { type: 'file', accept: 'image/*,video/*', class: 'sr-only', id: 'story-file' });
  const addLabel = h('span', { class: 'story-name' }, 'Добавить');
  const add = h('label', { class: 'story story-add', for: 'story-file', title: 'Добавить историю на 24 часа' },
    h('span', { class: 'story-ring story-ring-add' }, avatar(state.me, 'lg'), h('span', { class: 'story-plus' }, icon('plus'))),
    addLabel);
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const data = new FormData();
    data.append('file', file);
    data.append('visibility', 'public');
    data.append('expires_at', new Date(Date.now() + 24 * 3600 * 1000).toISOString());
    add.classList.add('is-busy');
    addLabel.textContent = 'Загружаем…';
    try {
      await api('/api/stories/', { form: data });
      toast('История опубликована на 24 часа');
      onChange();
    } catch (err) {
      toast(err.message, 'error');
      add.classList.remove('is-busy');
      addLabel.textContent = 'Добавить';
    }
  });

  const bubbles = ordered.map((group, index) => {
    const ring = h('span', { class: 'story-ring' }, h('span', { class: 'avatar avatar-lg sk' }));
    const name = h('span', { class: 'story-name' }, ' ');
    getUser(group.author).then((user) => {
      ring.replaceChildren(avatar(user, 'lg'));
      name.textContent = group.author === state.me.id ? 'Вы' : (user.first_name || user.username);
    });
    return h('button', { class: 'story', type: 'button', onclick: () => openStoryViewer(ordered, index, onChange) }, ring, name);
  });

  return h('section', { class: 'stories', 'aria-label': 'Истории' }, add, fileInput, bubbles);
}

function openStoryViewer(groups, startGroup, onChange) {
  let g = startGroup;
  let i = 0;
  let timer = null;
  let changed = false;
  const previous = document.activeElement;

  const bars = h('div', { class: 'story-bars' });
  const who = h('div', { class: 'story-who' });
  const stage = h('div', { class: 'story-stage' });
  const footer = h('div', { class: 'story-foot' });
  const closeBtn = h('button', { class: 'icon-btn icon-btn-light', type: 'button', 'aria-label': 'Закрыть' }, icon('x'));
  const prevZone = h('button', { class: 'story-zone story-zone-prev', type: 'button', 'aria-label': 'Предыдущая история' });
  const nextZone = h('button', { class: 'story-zone story-zone-next', type: 'button', 'aria-label': 'Следующая история' });
  const frame = h('div', { class: 'story-frame' }, bars, h('div', { class: 'story-top' }, who, closeBtn), stage, prevZone, nextZone, footer);
  const overlay = h('div', { class: 'story-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Просмотр историй' }, frame);

  function close() {
    clearTimeout(timer);
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    document.body.classList.remove('no-scroll');
    if (previous && previous.focus) previous.focus();
    if (changed) onChange();
  }

  function advance(step) {
    const items = groups[g].items;
    i += step;
    if (i >= items.length) {
      g += 1;
      i = 0;
    } else if (i < 0) {
      g -= 1;
      i = g >= 0 ? groups[g].items.length - 1 : 0;
    }
    if (g < 0) {
      g = 0;
      i = 0;
    }
    if (g >= groups.length) return close();
    return show();
  }

  function startBar(seconds) {
    const current = bars.children[i];
    if (!current) return;
    const fill = current.firstChild;
    fill.style.transition = 'none';
    fill.style.width = '0%';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      fill.style.transition = `width ${seconds}s linear`;
      fill.style.width = '100%';
    }));
  }

  function show() {
    clearTimeout(timer);
    const group = groups[g];
    const story = group.items[i];
    bars.replaceChildren(...group.items.map((_, index) => h('span', { class: 'story-bar' },
      h('span', { class: 'story-bar-fill', style: `width:${index < i ? 100 : 0}%` }))));
    who.replaceChildren(userLink(group.author, { size: 'sm', sub: timeAgo(story.created_at), tone: 'chip-light' }));

    const views = h('span', { class: 'story-views' }, icon('eye'), h('span', {}, story.views));
    footer.replaceChildren();
    if (story.author === state.me.id) {
      const remove = h('button', { class: 'btn btn-glass btn-sm', type: 'button' }, icon('trash'), 'Удалить');
      remove.addEventListener('click', () => withBusy(remove, async () => {
        try {
          await api(`/api/stories/${story.id}/`, { method: 'DELETE' });
          changed = true;
          group.items.splice(i, 1);
          toast('История удалена');
          if (!group.items.length) {
            groups.splice(g, 1);
            i = 0;
            if (g >= groups.length) return close();
            return show();
          }
          i = Math.min(i, group.items.length - 1);
          return show();
        } catch (err) {
          toast(err.message, 'error');
          return undefined;
        }
      }));
      footer.append(views, remove);
    }

    const record = viewRecorder(`/api/stories/${story.id}/view/`, story, views.lastChild);
    if (isVideo(story.file)) {
      const video = h('video', { class: 'story-media', src: story.file, autoplay: true, playsInline: true });
      video.addEventListener('playing', record);
      video.addEventListener('loadedmetadata', () => startBar(Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 8));
      video.addEventListener('ended', () => advance(1));
      video.addEventListener('error', () => { timer = setTimeout(() => advance(1), 3000); });
      stage.replaceChildren(video);
    } else {
      const status = h('p', { role: 'status', style: 'color: #fff; text-align: center' }, 'Загрузка фото…');
      const image = h('img', { class: 'story-media', src: story.file, alt: '' });
      stage.replaceChildren(status);
      image.decode().then(() => {
        if (!status.isConnected) return;
        status.replaceWith(image);
        record();
        startBar(5);
        timer = setTimeout(() => advance(1), 5000);
      }, () => {
        if (!status.isConnected) return;
        status.textContent = 'Не удалось загрузить фото';
        timer = setTimeout(() => advance(1), 3000);
      });
    }
  }

  function onKey(event) {
    if (event.key === 'Escape') close();
    else if (event.key === 'ArrowRight') advance(1);
    else if (event.key === 'ArrowLeft') advance(-1);
    else if (event.key === 'Tab') trapFocus(frame, event);
  }

  closeBtn.addEventListener('click', close);
  prevZone.addEventListener('click', () => advance(-1));
  nextZone.addEventListener('click', () => advance(1));
  overlay.addEventListener('mousedown', (event) => {
    if (event.target === overlay) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  document.body.classList.add('no-scroll');
  show();
  closeBtn.focus();
}

/* ---------- screens ---------- */

function greeting() {
  const hour = new Date().getHours();
  let part = 'Добрый вечер';
  if (hour < 5) part = 'Доброй ночи';
  else if (hour < 12) part = 'Доброе утро';
  else if (hour < 18) part = 'Добрый день';
  const today = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  return h('div', { class: 'hello' },
    h('h1', { class: 'hello-title' }, `${part}, ${state.me.first_name || state.me.username}`),
    h('p', { class: 'hello-date' }, `Сегодня ${today}. Вот что нового у ваших друзей.`));
}

export async function viewFeed({ root, alive }) {
  root.replaceChildren(greeting(), skeletonPosts(2));
  const [ctx, stories] = await Promise.all([loadContent(), api('/api/stories/').then(listOf)]);
  if (!alive()) return;

  const storiesHost = h('div', { class: 'stories-host' });
  const drawStories = (list) => storiesHost.replaceChildren(storiesStrip(list, { onChange: reloadStories }));
  async function reloadStories() {
    try {
      const fresh = listOf(await api('/api/stories/'));
      if (alive()) drawStories(fresh);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  drawStories(stories);

  const list = h('div', { class: 'stack' });
  const emptyFeed = () => emptyState({
    iconName: 'image',
    title: 'В ленте пока пусто',
    text: 'Опубликуйте первое фото или reels, а потом найдите друзей, чтобы видеть их публикации.',
    action: h('a', { class: 'btn btn-soft', href: '#/friends?tab=search' }, icon('userPlus'), 'Найти друзей'),
  });

  const items = [
    ...ctx.posts.map((post) => ({ at: post.created_at, post })),
    ...ctx.repostList
      .filter((repost) => ctx.postById.has(repost.post))
      .map((repost) => ({ at: repost.created_at, post: ctx.postById.get(repost.post), repost })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));

  const onRemoved = () => {
    if (!list.querySelector('.post')) list.replaceChildren(emptyFeed());
  };
  if (items.length) {
    list.append(...items.map((item) => postCard(item.post, ctx, { repost: item.repost, onRemoved })));
  } else {
    list.append(emptyFeed());
  }

  const create = composer({
    onCreated: (post) => {
      ctx.posts.unshift(post);
      ctx.postById.set(post.id, post);
      const empty = list.querySelector('.empty');
      if (empty) empty.remove();
      list.prepend(postCard(post, ctx, { onRemoved }));
      toast(post.type === 'reels' ? 'Reels опубликован' : 'Публикация опубликована');
    },
  });

  root.replaceChildren(greeting(), storiesHost, create, list);
}

function reelCard(post, ctx, imageVisibility) {
  const video = isVideo(post.file);
  const shown = video
    ? h('video', { class: 'reel-media', src: post.file, loop: true, muted: true, playsInline: true, preload: 'metadata' })
    : h('img', { class: 'reel-media', src: post.file, alt: '' });
  const viewCount = h('span', { class: 'act-count' }, post.views);
  const record = viewRecorder(`/api/posts/${post.id}/view/`, post, viewCount);
  if (video) {
    shown.setAttribute('muted', '');
    shown.addEventListener('playing', record);
  }

  let sound = null;
  if (video) {
    sound = h('button', { class: 'icon-btn icon-btn-light reel-sound', type: 'button', 'aria-label': 'Включить звук' }, icon('mute'));
    sound.addEventListener('click', () => {
      shown.muted = !shown.muted;
      sound.replaceChildren(icon(shown.muted ? 'mute' : 'sound'));
      sound.setAttribute('aria-label', shown.muted ? 'Включить звук' : 'Выключить звук');
    });
    shown.addEventListener('click', () => {
      if (shown.paused) shown.play().catch(() => {});
      else shown.pause();
    });
  }

  const commentCount = h('span', { class: 'act-count' }, bucket(ctx.comments, post.id).length || '');
  const comments = h('button', { class: 'reel-act', type: 'button', 'aria-label': 'Комментарии' }, icon('comment'), commentCount);
  comments.addEventListener('click', () => {
    openModal({
      title: 'Комментарии',
      content: commentsPanel(post, ctx, (n) => { commentCount.textContent = n || ''; }),
    });
  });

  const card = h('article', { class: 'reel', dataset: { id: post.id } },
    h('div', { class: 'reel-stage' },
      shown,
      sound,
      h('div', { class: 'reel-info' },
        userLink(post.author, { size: 'sm', sub: timeAgo(post.created_at), tone: 'chip-light' }),
        post.description ? h('p', { class: 'reel-text' }, post.description) : null)),
    h('div', { class: 'reel-actions' },
      likeButton(post, ctx, 'reel-act'),
      comments,
      repostButton(post, ctx, 'reel-act'),
      h('span', { class: 'reel-act act-static', title: 'Просмотры' }, icon('eye'), viewCount)));
  if (!video) {
    let visible = false;
    const recordIfShown = () => {
      if (visible && shown.naturalWidth) record();
    };
    shown.addEventListener('load', recordIfShown);
    imageVisibility.set(card, (isVisible) => {
      visible = isVisible;
      recordIfShown();
    });
  }
  return card;
}

export async function viewReels({ root, alive }) {
  root.replaceChildren(pageTitle('Reels'), skeletonPosts(1));
  const ctx = await loadContent();
  if (!alive()) return undefined;

  const imageVisibility = new WeakMap();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const video = entry.target.querySelector('video');
      const visible = entry.isIntersecting && entry.intersectionRatio >= 0.6;
      if (!video) imageVisibility.get(entry.target)?.(visible);
      else if (visible) video.play().catch(() => {});
      else video.pause();
    }
  }, { threshold: 0.6 });

  const list = h('div', { class: 'reels' });
  const draw = () => {
    observer.disconnect();
    const reels = ctx.posts.filter((post) => post.type === 'reels');
    if (!reels.length) {
      list.replaceChildren(emptyState({
        iconName: 'play',
        title: 'Reels пока нет',
        text: 'Короткие вертикальные видео появятся здесь. Опубликуйте первое.',
        action: newButton(),
      }));
      return;
    }
    list.replaceChildren(...reels.map((post) => {
      const card = reelCard(post, ctx, imageVisibility);
      observer.observe(card);
      return card;
    }));
  };

  function newButton() {
    const button = h('button', { class: 'btn btn-primary', type: 'button' }, icon('plus'), 'Новый reels');
    button.addEventListener('click', () => {
      const dialog = openModal({
        title: 'Новый reels',
        content: composer({
          type: 'reels',
          onCreated: (post) => {
            dialog.close();
            ctx.posts.unshift(post);
            ctx.postById.set(post.id, post);
            toast('Reels опубликован');
            draw();
            list.scrollIntoView({ behavior: 'smooth', block: 'start' });
          },
        }),
      });
    });
    return button;
  }

  draw();
  root.replaceChildren(pageTitle('Reels', newButton()), list);
  return () => {
    observer.disconnect();
    list.querySelectorAll('video').forEach((video) => video.pause());
  };
}

export async function viewPost({ root, alive, params }) {
  const id = Number(params[0]);
  root.replaceChildren(skeletonPosts(1));
  let post;
  try {
    post = await api(`/api/posts/${id}/`);
  } catch (err) {
    if (err.status !== 404) throw err;
    root.replaceChildren(emptyState({
      iconName: 'lock',
      title: 'Публикация недоступна',
      text: 'Её удалили или автор открыл её только для друзей.',
      action: h('a', { class: 'btn btn-soft', href: '#/feed' }, 'Вернуться в ленту'),
    }));
    return;
  }
  const ctx = await loadContent();
  if (!alive()) return;
  const back = h('button', { class: 'back-link', type: 'button', onclick: () => (history.length > 1 ? history.back() : go('/feed')) }, icon('back'), 'Назад');
  root.replaceChildren(back, postCard(post, ctx, { expanded: true, onRemoved: () => go('/feed') }));
}

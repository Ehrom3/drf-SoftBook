// Sign in, registration, email confirmation, password recovery.

import { api, auth } from './api.js';
import { h, logoMark, field, showErrors, clearErrors, withBusy, toast } from './dom.js';
import { go } from './store.js';

const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);

function devHint() {
  return isLocal
    ? h('p', { class: 'dev-hint' }, 'Сервер запущен локально, поэтому письмо с кодом не уходит на почту, а печатается в консоли, где работает runserver.')
    : null;
}

function layout(...content) {
  return h('div', { class: 'auth' },
    h('section', { class: 'auth-art' },
      h('a', { class: 'brand brand-light', href: '#/login' }, logoMark(34, { light: true }), h('span', { class: 'brand-name' }, 'SoftBook')),
      h('div', { class: 'auth-copy' },
        h('h1', { class: 'auth-headline' }, 'Друзья, истории и разговоры в одной ленте'),
        h('p', { class: 'auth-lead' }, 'Публикуйте фото и reels, делитесь историями на сутки и переписывайтесь с теми, кто вам дорог.')),
      h('div', { class: 'shelf', 'aria-hidden': 'true' },
        ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7'].map((name) => h('span', { class: `book ${name}` })))),
    h('section', { class: 'auth-side' }, h('div', { class: 'auth-card' }, content)));
}

// Empty required fields are caught before the request, with a message under each one.
function requireFilled(form, names) {
  const missing = names.filter((name) => !form[name].value.trim());
  if (missing.length) {
    showErrors(form, { data: Object.fromEntries(missing.map((name) => [name, 'Заполните это поле.'])) });
    return false;
  }
  clearErrors(form);
  return true;
}

function submitButton(label) {
  return h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, label);
}

export function viewLogin({ root, query }) {
  const submit = submitButton('Войти');
  const form = h('form', { class: 'form', novalidate: true },
    h('h2', { class: 'auth-title' }, 'Вход'),
    h('p', { class: 'auth-sub' }, 'Рады видеть вас снова.'),
    field({ label: 'Логин или email', name: 'identifier', value: query.get('u') || '', autocomplete: 'username', autocapitalize: 'none' }),
    field({ label: 'Пароль', name: 'password', type: 'password', autocomplete: 'current-password' }),
    h('p', { class: 'form-error', hidden: true, role: 'alert' }),
    submit,
    h('div', { class: 'auth-links' },
      h('a', { href: '#/forgot' }, 'Забыли пароль?'),
      h('a', { href: '#/activate' }, 'Подтвердить email')),
    h('p', { class: 'auth-switch' }, 'Нет аккаунта? ', h('a', { href: '#/register' }, 'Зарегистрироваться')));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!requireFilled(form, ['identifier', 'password'])) return;
    await withBusy(submit, async () => {
      try {
        const tokens = await api('/login/', {
          body: { identifier: form.identifier.value.trim(), password: form.password.value },
          auth: false,
        });
        auth.set(tokens);
        go('/feed');
      } catch (err) {
        showErrors(form, err);
      }
    });
  });

  root.replaceChildren(layout(form));
  (form.identifier.value ? form.password : form.identifier).focus();
}

export function viewRegister({ root }) {
  const submit = submitButton('Создать аккаунт');
  const form = h('form', { class: 'form', novalidate: true },
    h('h2', { class: 'auth-title' }, 'Регистрация'),
    h('p', { class: 'auth-sub' }, 'После регистрации пришлём на почту код подтверждения.'),
    h('div', { class: 'grid-2' },
      field({ label: 'Имя', name: 'first_name', autocomplete: 'given-name', maxLength: 150 }),
      field({ label: 'Фамилия', name: 'last_name', autocomplete: 'family-name', maxLength: 150 })),
    field({ label: 'Логин', name: 'username', autocomplete: 'username', autocapitalize: 'none', maxLength: 150, hint: 'Без пробелов и символа @. Его увидят другие.' }),
    field({ label: 'Email', name: 'email', type: 'email', autocomplete: 'email' }),
    field({ label: 'Пароль', name: 'password', type: 'password', autocomplete: 'new-password', hint: 'Не короче 8 символов.' }),
    field({ label: 'Повторите пароль', name: 'password2', type: 'password', autocomplete: 'new-password' }),
    h('p', { class: 'form-error', hidden: true, role: 'alert' }),
    submit,
    h('p', { class: 'auth-switch' }, 'Уже есть аккаунт? ', h('a', { href: '#/login' }, 'Войти')));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!requireFilled(form, ['username', 'email', 'password', 'password2'])) return;
    if (form.password.value.length < 8) {
      showErrors(form, { data: { password: 'Пароль должен быть не короче 8 символов.' } });
      return;
    }
    if (form.password.value !== form.password2.value) {
      showErrors(form, { data: { password2: 'Пароли не совпадают.' } });
      return;
    }
    const email = form.email.value.trim();
    await withBusy(submit, async () => {
      try {
        await api('/reg', {
          auth: false,
          body: {
            username: form.username.value.trim(),
            email,
            first_name: form.first_name.value.trim(),
            last_name: form.last_name.value.trim(),
            password: form.password.value,
            password2: form.password2.value,
          },
        });
        toast('Аккаунт создан. Введите код из письма.');
        go(`/activate?email=${encodeURIComponent(email)}`);
      } catch (err) {
        showErrors(form, err);
      }
    });
  });

  root.replaceChildren(layout(form));
  form.first_name.focus();
}

function cooldown(button, label, seconds = 60) {
  let left = seconds;
  button.disabled = true;
  const tick = () => {
    if (!button.isConnected) return;
    if (left <= 0) {
      button.disabled = false;
      button.textContent = label;
      return;
    }
    button.textContent = `${label} через ${left} с`;
    left -= 1;
    setTimeout(tick, 1000);
  };
  tick();
}

export function viewActivate({ root, query }) {
  const submit = submitButton('Подтвердить');
  const resend = h('button', { class: 'btn btn-ghost btn-block', type: 'button' }, 'Отправить код ещё раз');
  const form = h('form', { class: 'form', novalidate: true },
    h('h2', { class: 'auth-title' }, 'Подтверждение email'),
    h('p', { class: 'auth-sub' }, 'Введите 6 цифр из письма. Код действует 3 минуты.'),
    field({ label: 'Email', name: 'email', type: 'email', value: query.get('email') || '', autocomplete: 'email' }),
    field({ label: 'Код из письма', name: 'otp_code', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 6, pattern: '[0-9]{6}', class: 'code-input' }),
    devHint(),
    h('p', { class: 'form-error', hidden: true, role: 'alert' }),
    submit,
    resend,
    h('p', { class: 'auth-switch' }, h('a', { href: '#/login' }, 'Вернуться ко входу')));

  form.otp_code.addEventListener('input', () => {
    form.otp_code.value = form.otp_code.value.replace(/\D/g, '').slice(0, 6);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!requireFilled(form, ['email', 'otp_code'])) return;
    if (form.otp_code.value.length !== 6) {
      showErrors(form, { data: { otp_code: 'Код состоит из 6 цифр.' } });
      return;
    }
    const email = form.email.value.trim();
    await withBusy(submit, async () => {
      try {
        await api('/activate/', { auth: false, body: { email, otp_code: form.otp_code.value } });
        toast('Email подтверждён. Теперь можно войти.');
        go(`/login?u=${encodeURIComponent(email)}`);
      } catch (err) {
        showErrors(form, err);
      }
    });
  });

  resend.addEventListener('click', async () => {
    if (!requireFilled(form, ['email'])) return;
    resend.disabled = true;
    try {
      await api('/activation/resend/', { auth: false, body: { email: form.email.value.trim() } });
      toast('Если аккаунт ждёт подтверждения, новый код уже в пути.');
      cooldown(resend, 'Отправить код ещё раз');
    } catch (err) {
      resend.disabled = false;
      showErrors(form, err);
    }
  });

  root.replaceChildren(layout(form));
  (form.email.value ? form.otp_code : form.email).focus();
}

export function viewForgot({ root, query }) {
  const card = h('div');

  function stepEmail(prefill = '') {
    const submit = submitButton('Получить код');
    const form = h('form', { class: 'form', novalidate: true },
      h('h2', { class: 'auth-title' }, 'Восстановление пароля'),
      h('p', { class: 'auth-sub' }, 'Укажите email аккаунта, и мы пришлём код для смены пароля.'),
      field({ label: 'Email', name: 'email', type: 'email', value: prefill, autocomplete: 'email' }),
      h('p', { class: 'form-error', hidden: true, role: 'alert' }),
      submit,
      h('p', { class: 'auth-switch' }, h('a', { href: '#/login' }, 'Вернуться ко входу')));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!requireFilled(form, ['email'])) return;
      const email = form.email.value.trim();
      await withBusy(submit, async () => {
        try {
          await api('/password/reset/', { auth: false, body: { email } });
          stepCode(email);
        } catch (err) {
          showErrors(form, err);
        }
      });
    });
    card.replaceChildren(form);
    form.email.focus();
  }

  function stepCode(email) {
    const submit = submitButton('Сохранить новый пароль');
    const again = h('button', { class: 'btn btn-ghost btn-block', type: 'button' }, 'Указать другой email');
    const form = h('form', { class: 'form', novalidate: true },
      h('h2', { class: 'auth-title' }, 'Новый пароль'),
      h('p', { class: 'auth-sub' }, `Если аккаунт с адресом ${email} существует, код уже отправлен. Он действует 3 минуты.`),
      field({ label: 'Код из письма', name: 'otp_code', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 6, class: 'code-input' }),
      field({ label: 'Новый пароль', name: 'new_password', type: 'password', autocomplete: 'new-password', hint: 'Не короче 8 символов.' }),
      field({ label: 'Повторите пароль', name: 'new_password2', type: 'password', autocomplete: 'new-password' }),
      devHint(),
      h('p', { class: 'form-error', hidden: true, role: 'alert' }),
      submit,
      again);
    form.otp_code.addEventListener('input', () => {
      form.otp_code.value = form.otp_code.value.replace(/\D/g, '').slice(0, 6);
    });
    again.addEventListener('click', () => stepEmail(email));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!requireFilled(form, ['otp_code', 'new_password', 'new_password2'])) return;
      if (form.otp_code.value.length !== 6) {
        showErrors(form, { data: { otp_code: 'Код состоит из 6 цифр.' } });
        return;
      }
      if (form.new_password.value.length < 8) {
        showErrors(form, { data: { new_password: 'Пароль должен быть не короче 8 символов.' } });
        return;
      }
      await withBusy(submit, async () => {
        try {
          await api('/password/reset/confirm/', {
            auth: false,
            body: {
              email,
              otp_code: form.otp_code.value,
              new_password: form.new_password.value,
              new_password2: form.new_password2.value,
            },
          });
          toast('Пароль обновлён. Войдите с новым паролем.');
          go(`/login?u=${encodeURIComponent(email)}`);
        } catch (err) {
          showErrors(form, err);
        }
      });
    });
    card.replaceChildren(form);
    form.otp_code.focus();
  }

  root.replaceChildren(layout(card));
  stepEmail(query.get('email') || '');
}

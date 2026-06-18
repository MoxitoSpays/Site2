let currentUser = null;
let selectedVersion = '1.21.4';
let selectedKeyType = 'default';

function saveToken(userId) {
  localStorage.setItem('hv_token', userId);
}

function clearToken() {
  localStorage.removeItem('hv_token');
}

// ===== UTILS =====
function showToast(msg, duration = 3000) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), duration);
}

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById(`page-${pageId}`)?.classList.add('active');
  document.querySelector(`.nav-item[data-page="${pageId}"]`)?.classList.add('active');
  if (pageId === 'admin') {
    loadAllKeys();
    loadAllUsers();
  }
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getSubLabel(sub) {
  if (!sub?.active) return 'Нет подписки';
  const type = sub.type === 'deluxe' ? 'Deluxe' : 'Default';
  if (sub.daysLeft >= 36500) return `${type} • Навсегда`;
  return `${type} • ${sub.daysLeft} дн.`;
}

function hasActiveSubscription() {
  return !!currentUser?.subscription?.active;
}

// ===== AUTH =====
document.querySelectorAll('.auth-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`${tab.dataset.tab}-form`).classList.add('active');
  });
});

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');

  const result = await window.api.auth.login({ username, password });
  
  if (!result.success) {
    errEl.textContent = result.error || 'Ошибка входа';
    return;
  }
  errEl.textContent = '';
  currentUser = result.user;
  saveToken(result.user.id);
  enterLauncher();
});

document.getElementById('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;
  const password2 = document.getElementById('reg-password2').value;
  const errEl = document.getElementById('register-error');

  if (password !== password2) {
    errEl.textContent = 'Пароли не совпадают';
    return;
  }

  const result = await window.api.auth.register({ username, password });
  if (!result.success) {
    errEl.textContent = result.error;
    return;
  }
  errEl.textContent = '';
  currentUser = result.user;
  saveToken(result.user.id);
  enterLauncher();
});

// Обновление UI при изменении пользователя
async function refreshCurrentUser() {
  const user = await window.api.auth.getCurrentUser();
  if (user) currentUser = user;
}

// ===== LAUNCHER =====
async function enterLauncher() {
  showScreen('launcher-screen');
  await refreshCurrentUser();
  updateUserUI();
  await loadConfig();
  updateVersionUI();
  startHeartbeat();
}

let heartbeatTimer = null;

function startHeartbeat() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  window.api.auth.heartbeat();
  heartbeatTimer = setInterval(() => window.api.auth.heartbeat(), 30000);
}

function stopHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

async function refreshCurrentUser() {
  const user = await window.api.auth.getCurrentUser();
  if (user) currentUser = user;
}

function updateUserUI() {
  if (!currentUser) return;

  document.getElementById('user-avatar').textContent = 'HV';
  document.getElementById('sidebar-username').textContent = currentUser.username;

  const subEl = document.getElementById('sidebar-sub');
  if (currentUser.subscription?.active) {
    const type = currentUser.subscription.type === 'deluxe' ? 'Deluxe' : 'Default';
    const days = currentUser.subscription.daysLeft;
    if (days >= 36500) {
      subEl.innerHTML = `<span class="crown">♛</span> ${type} • Навсегда`;
    } else {
      subEl.innerHTML = `<span class="crown">♛</span> ${type} • ${days} дн.`;
    }
  } else {
    subEl.innerHTML = 'Нет подписки';
  }

  // Account page
  document.getElementById('acc-username').textContent = currentUser.username;
  const sub = currentUser.subscription;
  if (sub?.active) {
    document.getElementById('acc-subscription').textContent = sub.type === 'deluxe' ? 'Deluxe' : 'Default';
    document.getElementById('acc-days').textContent = sub.daysLeft >= 36500 ? 'Навсегда' : `${sub.daysLeft} дней`;
  } else {
    document.getElementById('acc-subscription').textContent = 'Нет';
    document.getElementById('acc-days').textContent = '—';
  }
  document.getElementById('acc-created').textContent = formatDate(currentUser.createdAt);

  // Admin visibility
  document.querySelectorAll('.admin-only').forEach(el => {
    el.classList.toggle('hidden', !currentUser.isAdmin);
  });
}

async function loadConfig() {
  const config = await window.api.config.get();
  selectedVersion = config.selectedVersion || '1.21.4';
  if (config.sourcesPath) {
    document.getElementById('sources-path').value = config.sourcesPath;
  }
}

function canAccessVersion(version) {
  const sub = currentUser?.subscription;
  if (!sub?.active) return false;
  if (version === '1.21.4') return sub.type === 'default' || sub.type === 'deluxe';
  if (version === '1.21.8') return sub.type === 'deluxe';
  return false;
}

function updateVersionUI() {
  document.querySelectorAll('.version-btn').forEach(btn => {
    const v = btn.dataset.version;
    btn.classList.toggle('active', v === selectedVersion);
    const hasAccess = canAccessVersion(v);
    btn.classList.toggle('locked', !hasAccess);
  });

  const statusText = document.getElementById('status-text');
  const statusDot = document.querySelector('#launch-status .dot');
  const launchBtn = document.getElementById('btn-launch');
  const hasAccess = canAccessVersion(selectedVersion);
  const subActive = hasActiveSubscription();

  if (!subActive) {
    statusText.textContent = 'Подписка истекла — запуск недоступен';
    statusDot?.classList.remove('green');
    launchBtn?.classList.add('disabled');
    return;
  }

  launchBtn?.classList.remove('disabled');

  if (hasAccess) {
    statusText.textContent = 'Игра готова к запуску';
    statusDot?.classList.add('green');
  } else {
    const needed = selectedVersion === '1.21.8' ? 'Deluxe' : 'Default';
    statusText.textContent = `Нужна подписка ${needed}`;
    statusDot?.classList.remove('green');
  }
}

// Navigation
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', () => showPage(item.dataset.page));
});

document.getElementById('btn-goto-account').addEventListener('click', () => showPage('account'));

// Version selection
document.querySelectorAll('.version-btn').forEach(btn => {
  btn.addEventListener('click', async () => {
    const v = btn.dataset.version;
    if (!canAccessVersion(v)) {
      const needed = v === '1.21.8' ? 'Deluxe' : 'Default';
      showToast(`Для версии ${v} нужна подписка ${needed}`);
      return;
    }
    selectedVersion = v;
    await window.api.config.setVersion(v);
    updateVersionUI();
  });
});

// Launch
document.getElementById('btn-launch').addEventListener('click', async () => {
  await refreshCurrentUser();
  updateUserUI();
  updateVersionUI();

  if (!hasActiveSubscription()) {
    showToast('Подписка истекла. Активируйте ключ в разделе Аккаунт.');
    return;
  }

  if (!canAccessVersion(selectedVersion)) {
    const needed = selectedVersion === '1.21.8' ? 'Deluxe' : 'Default';
    showToast(`Для версии ${selectedVersion} нужна подписка ${needed}`);
    return;
  }

  const result = await window.api.launch.game();
  if (!result.success) {
    showToast(result.error);
    return;
  }
  showToast(`Запуск v${result.version}...`);
});

// Settings
document.getElementById('btn-browse-sources').addEventListener('click', async () => {
  const result = await window.api.config.setSourcesPath();
  if (result.success) {
    document.getElementById('sources-path').value = result.path;
    showToast('Папка с сурсами обновлена');
  }
});

document.getElementById('btn-logout').addEventListener('click', async () => {
  stopHeartbeat();
  await window.api.auth.logout();
  currentUser = null;
  clearToken();
  showScreen('auth-screen');
  document.getElementById('login-username').value = '';
  document.getElementById('login-password').value = '';
});

document.getElementById('btn-save-credentials').addEventListener('click', async () => {
  const currentPassword = document.getElementById('cred-current-password').value;
  const newUsername = document.getElementById('cred-new-username').value.trim();
  const newPassword = document.getElementById('cred-new-password').value;
  const errEl = document.getElementById('cred-error');

  if (!currentPassword) {
    errEl.textContent = 'Введите текущий пароль';
    return;
  }
  if (!newUsername && !newPassword) {
    errEl.textContent = 'Укажите новый логин или пароль';
    return;
  }

  const result = await window.api.auth.updateCredentials({
    currentPassword,
    newUsername: newUsername || undefined,
    newPassword: newPassword || undefined
  });

  if (!result.success) {
    errEl.textContent = result.error;
    return;
  }

  errEl.textContent = '';
  currentUser = result.user;
  updateUserUI();
  document.getElementById('cred-current-password').value = '';
  document.getElementById('cred-new-username').value = '';
  document.getElementById('cred-new-password').value = '';
  showToast('Данные аккаунта обновлены');
});

document.querySelectorAll('.key-type-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.key-type-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedKeyType = btn.dataset.type;
    const prefix = selectedKeyType === 'deluxe' ? 'Helteriks-Deluxe-' : 'Helteriks-Default-';
    document.getElementById('key-input').placeholder = prefix + 'xxxxxxxxxx';
  });
});

document.getElementById('btn-activate-key').addEventListener('click', async () => {
  const key = document.getElementById('key-input').value.trim();
  const errEl = document.getElementById('key-error');
  if (!key) {
    errEl.textContent = 'Введите ключ';
    return;
  }

  const result = await window.api.keys.activate({ key });
  if (!result.success) {
    errEl.textContent = result.error;
    return;
  }
  errEl.textContent = '';
  currentUser = result.user;
  updateUserUI();
  updateVersionUI();
  document.getElementById('key-input').value = '';
  showToast('Ключ активирован!');
});

// Admin
let lastCreatedKeys = [];

async function loadAllUsers() {
  const result = await window.api.admin.listUsers();
  if (!result.success) {
    showToast(result.error);
    return;
  }

  const table = document.getElementById('all-users-table');
  const rows = result.users.map(u => {
    const subText = u.subscription?.active
      ? (u.subscription.type === 'deluxe' ? 'Deluxe' : 'Default') +
        (u.subscription.daysLeft >= 36500 ? ' • Навсегда' : ` • ${u.subscription.daysLeft} дн.`)
      : 'Нет';

    const statusClass = u.status === 'playing' ? 'playing' : u.status === 'online' ? 'online' : 'offline';
    const statusLabel = u.status === 'playing' ? 'В игре' : u.status === 'online' ? 'Онлайн' : 'Оффлайн';
    const resetBtn = u.isAdmin
      ? '<span class="user-admin-badge">Админ</span>'
      : `<button class="btn-reset-sub" data-user-id="${u.id}" data-username="${u.username}">Обнулить</button>`;

    return `
      <div class="user-table-row">
        <span>${u.username}${u.isAdmin ? ' <small>(admin)</small>' : ''}</span>
        <span>${subText}</span>
        <span><span class="status-dot ${statusClass}"></span>${statusLabel}</span>
        <span>${u.activity}</span>
        <span>${formatDate(u.createdAt)}</span>
        <span>${resetBtn}</span>
      </div>
    `;
  }).join('');

  table.innerHTML = `
    <div class="user-table-row header">
      <span>Логин</span><span>Подписка</span><span>Статус</span><span>Активность</span><span>Регистрация</span><span>Действие</span>
    </div>
    ${rows || '<p style="color:#555;padding:12px 0">Пользователей нет</p>'}
  `;

  table.querySelectorAll('.btn-reset-sub').forEach(btn => {
    btn.addEventListener('click', async () => {
      const userId = btn.dataset.userId;
      const username = btn.dataset.username;
      if (!confirm(`Обнулить подписку у «${username}»?`)) return;

      const res = await window.api.admin.resetSubscription(userId);
      if (!res.success) {
        showToast(res.error);
        return;
      }
      showToast(`Подписка «${username}» обнулена`);
      await refreshCurrentUser();
      updateUserUI();
      updateVersionUI();
      loadAllUsers();
    });
  });
}

async function loadAllKeys() {
  const result = await window.api.keys.list();
  if (!result.success) {
    showToast(result.error);
    return;
  }

  const table = document.getElementById('all-keys-table');
  const rows = result.keys.reverse().map(k => `
    <div class="key-table-row">
      <span style="font-family:Consolas,monospace;font-size:11px">${k.key}</span>
      <span>${k.type === 'deluxe' ? 'Deluxe' : 'Default'}</span>
      <span>${k.durationDays >= 36500 ? 'Навсегда' : k.durationDays + ' дн.'}</span>
      <span>${k.usedBy ? k.usedByName : 'Свободен'}</span>
    </div>
  `).join('');

  table.innerHTML = `
    <div class="key-table-row header">
      <span>Ключ</span><span>Тип</span><span>Срок</span><span>Статус</span>
    </div>
    ${rows || '<p style="color:#555;padding:12px 0">Ключей нет</p>'}
  `;
}

document.getElementById('btn-create-keys').addEventListener('click', async () => {
  const type = document.getElementById('admin-key-type').value;
  const durationDays = document.getElementById('admin-key-duration').value;
  const count = parseInt(document.getElementById('admin-key-count').value) || 1;

  const result = await window.api.keys.create({ type, durationDays, count });
  if (!result.success) {
    showToast(result.error);
    return;
  }

  lastCreatedKeys = result.keys;
  const block = document.getElementById('created-keys-block');
  const list = document.getElementById('created-keys-list');
  block.style.display = 'block';
  list.innerHTML = result.keys.map(k =>
    `<div class="key-item" onclick="navigator.clipboard.writeText('${k.key}'); showToast('Скопировано!')">${k.key}</div>`
  ).join('');

  showToast(`Создано ${result.keys.length} ключ(ей)`);
  loadAllKeys();
});

document.getElementById('btn-copy-keys').addEventListener('click', () => {
  if (!lastCreatedKeys.length) return;
  const text = lastCreatedKeys.map(k => k.key).join('\n');
  navigator.clipboard.writeText(text);
  showToast('Все ключи скопированы');
});

document.getElementById('btn-refresh-keys').addEventListener('click', loadAllKeys);
document.getElementById('btn-refresh-users').addEventListener('click', loadAllUsers);

// Window controls
document.getElementById('btn-minimize').addEventListener('click', () => window.api.window.minimize());
document.getElementById('btn-maximize').addEventListener('click', () => window.api.window.maximize());
document.getElementById('btn-close').addEventListener('click', () => window.api.window.close());

// Init
(async () => {
  const token = localStorage.getItem('hv_token');
  if (token) {
    const user = await window.api.auth.restoreSession(token);
    if (user) {
      currentUser = user;
      enterLauncher();
      return;
    }
  }
  const user = await window.api.auth.getCurrentUser();
  if (user) {
    currentUser = user;
    enterLauncher();
  }
})();

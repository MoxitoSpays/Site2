const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { generateKey, createKeyRecord, isForever } = require('./keygen');

const DATA_DIR = path.join(app.getPath('userData'), 'heltervisuals-data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const KEYS_FILE = path.join(DATA_DIR, 'keys.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

const ONLINE_TIMEOUT_MS = 90 * 1000;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, JSON.stringify([], null, 2));
  if (!fs.existsSync(KEYS_FILE)) fs.writeFileSync(KEYS_FILE, JSON.stringify([], null, 2));
  if (!fs.existsSync(SESSIONS_FILE)) fs.writeFileSync(SESSIONS_FILE, JSON.stringify({}, null, 2));
  if (!fs.existsSync(CONFIG_FILE)) {
    const sourcesPath = path.join(__dirname, 'sources');
    if (!fs.existsSync(sourcesPath)) fs.mkdirSync(sourcesPath, { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify({ sourcesPath, selectedVersion: '1.21.4' }, null, 2));
  }
  seedAdmins();
}

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function seedAdmins() {
  const users = readJSON(USERS_FILE) || [];
  const moxito = users.find(u => u.username === 'Moxito');
  if (!moxito) {
    users.push({ id: crypto.randomUUID(), username: 'Moxito', passwordHash: hashPassword('123123'), isAdmin: true, subscription: null, createdAt: new Date().toISOString() });
    writeJSON(USERS_FILE, users);
  }
}

ensureDataDir();

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function getSubscriptionStatus(sub) {
  if (!sub) return { active: false, type: null, expiresAt: null, daysLeft: 0 };
  if (isForever(sub.durationDays)) {
    return { active: true, type: sub.type, expiresAt: sub.expiresAt, daysLeft: 36500 };
  }
  const expires = new Date(sub.expiresAt);
  const now = new Date();
  if (expires <= now) return { active: false, type: sub.type, expiresAt: sub.expiresAt, daysLeft: 0 };
  const daysLeft = Math.ceil((expires - now) / (1000 * 60 * 60 * 24));
  return { active: true, type: sub.type, expiresAt: sub.expiresAt, daysLeft };
}

function canAccessVersion(subStatus, version) {
  if (!subStatus.active) return false;
  if (version === '1.21.4') return subStatus.type === 'default' || subStatus.type === 'deluxe';
  if (version === '1.21.8') return subStatus.type === 'deluxe';
  return false;
}

function sanitizeUser(user) {
  const sub = getSubscriptionStatus(user.subscription);
  return {
    id: user.id,
    username: user.username,
    isAdmin: user.isAdmin,
    subscription: sub,
    createdAt: user.createdAt
  };
}

let mainWindow;
let currentUser = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 700,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    transparent: false,
    backgroundColor: '#000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    icon: path.join(__dirname, 'assets', 'icon.png')
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  ensureDataDir();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (currentUser) clearSession(currentUser.id);
});

// Window controls
ipcMain.handle('window:minimize', () => mainWindow.minimize());
ipcMain.handle('window:maximize', () => {
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.handle('window:close', () => mainWindow.close());

// Auth
ipcMain.handle('auth:register', (_, { username, password }) => {
  if (!username || !password) return { success: false, error: 'Заполните все поля' };
  if (username.length < 3) return { success: false, error: 'Логин минимум 3 символа' };
  if (password.length < 4) return { success: false, error: 'Пароль минимум 4 символа' };

  const users = readJSON(USERS_FILE) || [];
  if (users.find(u => u.username === username)) return { success: false, error: 'Пользователь уже существует' };

  const id = crypto.randomUUID();
  const user = { id, username, passwordHash: hashPassword(password), isAdmin: false, subscription: null, createdAt: new Date().toISOString() };
  users.push(user);
  writeJSON(USERS_FILE, users);

  const sessions = readJSON(SESSIONS_FILE) || {};
  sessions[id] = { userId: id, username, status: 'online', lastHeartbeat: new Date().toISOString() };
  writeJSON(SESSIONS_FILE, sessions);

  currentUser = { ...user, passwordHash: undefined };
  mainWindow.webContents.executeJavaScript(`localStorage.setItem('hv_token', '${id}')`);
  return { success: true, user: sanitizeUser(user) };
});

ipcMain.handle('auth:login', (_, { username, password }) => {
  const users = readJSON(USERS_FILE) || [];
  const user = users.find(u => u.username === username);
  if (!user || user.passwordHash !== hashPassword(password)) {
    return { success: false, error: 'Неверный логин или пароль' };
  }

  const sessions = readJSON(SESSIONS_FILE) || {};
  sessions[user.id] = { userId: user.id, username: user.username, status: 'online', lastHeartbeat: new Date().toISOString() };
  writeJSON(SESSIONS_FILE, sessions);

  currentUser = { ...user, passwordHash: undefined };
  mainWindow.webContents.executeJavaScript(`localStorage.setItem('hv_token', '${user.id}')`);
  return { success: true, user: sanitizeUser(user) };
});

ipcMain.handle('auth:logout', () => {
  if (currentUser) {
    const sessions = readJSON(SESSIONS_FILE) || {};
    if (sessions[currentUser.id]) {
      sessions[currentUser.id].status = 'offline';
      writeJSON(SESSIONS_FILE, sessions);
    }
  }
  currentUser = null;
  mainWindow.webContents.executeJavaScript(`localStorage.removeItem('hv_token')`);
  return { success: true };
});

ipcMain.handle('auth:heartbeat', () => {
  if (!currentUser) return { success: false };
  const sessions = readJSON(SESSIONS_FILE) || {};
  if (sessions[currentUser.id]) {
    sessions[currentUser.id].lastHeartbeat = new Date().toISOString();
    sessions[currentUser.id].status = 'online';
    writeJSON(SESSIONS_FILE, sessions);
  }
  return { success: true };
});

ipcMain.handle('auth:getCurrentUser', () => {
  if (!currentUser) return null;
  const users = readJSON(USERS_FILE) || [];
  const user = users.find(u => u.id === currentUser.id);
  if (!user) { currentUser = null; return null; }
  currentUser = { ...user, passwordHash: undefined };
  return sanitizeUser(user);
});

ipcMain.handle('auth:restoreSession', (_, token) => {
  if (!token) return null;
  const users = readJSON(USERS_FILE) || [];
  const user = users.find(u => u.id === token);
  if (!user) return null;
  currentUser = { ...user, passwordHash: undefined };
  const sessions = readJSON(SESSIONS_FILE) || {};
  sessions[user.id] = { userId: user.id, username: user.username, status: 'online', lastHeartbeat: new Date().toISOString() };
  writeJSON(SESSIONS_FILE, sessions);
  return sanitizeUser(user);
});

ipcMain.handle('auth:updateCredentials', (_, { currentPassword, newUsername, newPassword }) => {
  if (!currentUser) return { success: false, error: 'Не авторизован' };
  const users = readJSON(USERS_FILE) || [];
  const userIndex = users.findIndex(u => u.id === currentUser.id);
  if (userIndex === -1) return { success: false, error: 'Пользователь не найден' };
  if (users[userIndex].passwordHash !== hashPassword(currentPassword)) {
    return { success: false, error: 'Неверный текущий пароль' };
  }

  const nextUsername = (newUsername || users[userIndex].username).trim();
  const nextPassword = newPassword || currentPassword;

  if (nextUsername.length < 3) return { success: false, error: 'Логин минимум 3 символа' };
  if (nextPassword.length < 4) return { success: false, error: 'Пароль минимум 4 символа' };

  const taken = users.find((u, i) => i !== userIndex && u.username === nextUsername);
  if (taken) return { success: false, error: 'Этот логин уже занят' };

  users[userIndex].username = nextUsername;
  users[userIndex].passwordHash = hashPassword(nextPassword);
  writeJSON(USERS_FILE, users);

  currentUser = { ...users[userIndex], passwordHash: undefined };
  return { success: true, user: sanitizeUser(users[userIndex]) };
});

// Keys
ipcMain.handle('keys:activate', (_, { key }) => {
  if (!currentUser) return { success: false, error: 'Не авторизован' };

  const keys = readJSON(KEYS_FILE) || [];
  const keyData = keys.find(k => k.key === key.trim());
  if (!keyData) return { success: false, error: 'Ключ не найден' };
  if (keyData.usedBy) return { success: false, error: 'Ключ уже использован' };

  const users = readJSON(USERS_FILE) || [];
  const userIndex = users.findIndex(u => u.id === currentUser.id);
  if (userIndex === -1) return { success: false, error: 'Пользователь не найден' };

  const now = new Date();
  const durationDays = keyData.durationDays === 'forever' ? 36500 : parseInt(keyData.durationDays, 10);
  const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();

  users[userIndex].subscription = { type: keyData.type, activatedAt: now.toISOString(), expiresAt, durationDays, keyUsed: keyData.key };
  keyData.usedBy = currentUser.id;
  keyData.usedAt = now.toISOString();

  writeJSON(USERS_FILE, users);
  writeJSON(KEYS_FILE, keys);

  currentUser = { ...users[userIndex], passwordHash: undefined };
  return { success: true, user: sanitizeUser(users[userIndex]) };
});

ipcMain.handle('keys:create', (_, { type, durationDays, count }) => {
  if (!currentUser) return { success: false, error: 'Не авторизован' };
  const users = readJSON(USERS_FILE) || [];
  const user = users.find(u => u.id === currentUser.id);
  if (!user?.isAdmin) return { success: false, error: 'Нет доступа' };

  const keys = readJSON(KEYS_FILE) || [];
  const created = [];
  const total = count || 1;
  for (let i = 0; i < total; i++) {
    const keyData = createKeyRecord(type, durationDays);
    keyData.createdBy = currentUser.id;
    keys.push(keyData);
    created.push(keyData);
  }
  writeJSON(KEYS_FILE, keys);
  return { success: true, keys: created };
});

ipcMain.handle('keys:list', () => {
  if (!currentUser) return { success: false, error: 'Не авторизован' };
  const users = readJSON(USERS_FILE) || [];
  const user = users.find(u => u.id === currentUser.id);
  if (!user?.isAdmin) return { success: false, error: 'Нет доступа' };

  const keys = readJSON(KEYS_FILE) || [];
  return {
    success: true,
    keys: keys.map(k => ({
      ...k,
      usedByName: k.usedBy ? (users.find(u => u.id === k.usedBy)?.username || '—') : null
    }))
  };
});

ipcMain.handle('admin:users:list', () => {
  if (!currentUser) return { success: false, error: 'Не авторизован' };
  const users = readJSON(USERS_FILE) || [];
  const me = users.find(u => u.id === currentUser.id);
  if (!me?.isAdmin) return { success: false, error: 'Нет доступа' };

  const sessions = readJSON(SESSIONS_FILE) || {};
  const result = users.map(u => {
    const sub = getSubscriptionStatus(u.subscription);
    const session = sessions[u.id];
    const now = Date.now();
    const lastHb = session?.lastHeartbeat ? new Date(session.lastHeartbeat).getTime() : 0;
    const online = lastHb && (now - lastHb) < 90000;
    let status = 'offline', activity = '—';
    if (online) {
      status = session.status === 'playing' ? 'playing' : 'online';
      activity = session.status === 'playing' ? `Minecraft${session.playingVersion ? ' ' + session.playingVersion : ''}` : 'В лаунчере';
    }

    return {
      id: u.id,
      username: u.username,
      isAdmin: !!u.isAdmin,
      subscription: sub,
      createdAt: u.createdAt,
      online,
      status,
      activity,
      lastSeen: session?.lastHeartbeat || null
    };
  });

  return { success: true, users: result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)) };
});

ipcMain.handle('admin:users:resetSubscription', (_, { userId }) => {
  if (!currentUser) return { success: false, error: 'Не авторизован' };
  const users = readJSON(USERS_FILE) || [];
  const me = users.find(u => u.id === currentUser.id);
  if (!me?.isAdmin) return { success: false, error: 'Нет доступа' };

  const userIndex = users.findIndex(u => u.id === userId);
  if (userIndex === -1) return { success: false, error: 'Пользователь не найден' };
  if (users[userIndex].isAdmin && users[userIndex].id !== currentUser.id) {
    return { success: false, error: 'Нельзя сбросить подписку другому админу' };
  }

  users[userIndex].subscription = null;
  writeJSON(USERS_FILE, users);

  if (currentUser.id === userId) {
    currentUser = { ...users[userIndex], passwordHash: undefined };
  }

  return { success: true, username: users[userIndex].username };
});

// Config & Launch
ipcMain.handle('config:get', () => {
  return readJSON(CONFIG_FILE);
});

ipcMain.handle('config:setSourcesPath', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Выберите папку с сурсами'
  });
  if (result.canceled || !result.filePaths.length) return { success: false };
  const config = readJSON(CONFIG_FILE);
  config.sourcesPath = result.filePaths[0];
  writeJSON(CONFIG_FILE, config);
  return { success: true, path: config.sourcesPath };
});

ipcMain.handle('config:setVersion', (_, version) => {
  const config = readJSON(CONFIG_FILE);
  config.selectedVersion = version;
  writeJSON(CONFIG_FILE, config);
  return { success: true };
});

ipcMain.handle('launch:game', () => {
  if (!currentUser) return { success: false, error: 'Не авторизован' };

  const users = readJSON(USERS_FILE) || [];
  const user = users.find(u => u.id === currentUser.id);
  if (!user) return { success: false, error: 'Пользователь не найден' };

  const sub = getSubscriptionStatus(user.subscription);
  const config = readJSON(CONFIG_FILE);
  const version = config.selectedVersion || '1.21.4';

  if (!sub.active) {
    return { success: false, error: 'Подписка истекла или не активирована. Активируйте ключ в разделе Аккаунт.' };
  }

  if (!canAccessVersion(sub, version)) {
    const needed = version === '1.21.8' ? 'Deluxe' : 'Default';
    return { success: false, error: `Для версии ${version} нужна подписка ${needed}` };
  }

  const sourcesPath = config.sourcesPath;
  if (!sourcesPath || !fs.existsSync(sourcesPath)) {
    return { success: false, error: 'Папка с сурсами не найдена. Укажите путь в Настройках.' };
  }

  const launchFile = findLaunchFile(sourcesPath, version);
  if (!launchFile) {
    return {
      success: false,
      error: `В папке нет файла запуска. Положите launch.bat, start.bat, run.bat или .jar в папку sources (или подпапку ${version})`
    };
  }

  try {
    const ext = path.extname(launchFile).toLowerCase();
    const dir = path.dirname(launchFile);

    if (ext === '.bat' || ext === '.cmd') {
      spawn('cmd.exe', ['/c', launchFile], { cwd: dir, detached: true, stdio: 'ignore' }).unref();
    } else if (ext === '.jar') {
      spawn('java', ['-jar', launchFile], { cwd: dir, detached: true, stdio: 'ignore' }).unref();
    } else if (ext === '.exe') {
      spawn(launchFile, [], { cwd: dir, detached: true, stdio: 'ignore' }).unref();
    } else {
      shell.openPath(launchFile);
    }
    return { success: true, launched: launchFile, version };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

function findLaunchFile(sourcesPath, version) {
  const names = ['launch.bat', 'start.bat', 'run.bat', 'launch.cmd', 'start.cmd'];
  const searchDirs = [
    path.join(sourcesPath, version),
    sourcesPath
  ];

  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue;
    for (const name of names) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) return full;
    }
    const files = fs.readdirSync(dir);
    const jar = files.find(f => f.endsWith('.jar'));
    if (jar) return path.join(dir, jar);
    const exe = files.find(f => f.endsWith('.exe') && !f.toLowerCase().includes('unins'));
    if (exe) return path.join(dir, exe);
  }
  return null;
}

ipcMain.handle('dialog:openFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Выберите папку'
  });
  if (result.canceled) return null;
  return result.filePaths[0];
});

ipcMain.handle('storage:getToken', () => {
  return localStorage.getItem('hv_token') || null;
});

ipcMain.handle('storage:setToken', (_, token) => {
  localStorage.setItem('hv_token', token);
  return true;
});

ipcMain.handle('storage:removeToken', () => {
  localStorage.removeItem('hv_token');
  return true;
});

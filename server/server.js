const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

const DB_PATH = path.join(__dirname, 'heltervisuals.db');
const db = new Database(DB_PATH);

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      passwordHash TEXT NOT NULL,
      isAdmin INTEGER DEFAULT 0,
      subscription TEXT DEFAULT NULL,
      createdAt TEXT DEFAULT (datetime('now'))
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS keys (
      id TEXT PRIMARY KEY,
      key TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      durationDays TEXT NOT NULL,
      usedBy TEXT DEFAULT NULL,
      usedAt TEXT DEFAULT NULL,
      createdBy TEXT DEFAULT NULL,
      createdAt TEXT DEFAULT (datetime('now'))
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      userId TEXT PRIMARY KEY,
      username TEXT,
      status TEXT DEFAULT 'offline',
      playingVersion TEXT DEFAULT NULL,
      lastHeartbeat TEXT DEFAULT (datetime('now'))
    )
  `);

  const adminExists = db.prepare('SELECT id FROM users WHERE username = ?').get('Moxito');
  if (!adminExists) {
    const adminId = crypto.randomUUID();
    db.prepare('INSERT INTO users (id, username, passwordHash, isAdmin) VALUES (?, ?, ?, 1)').run(
      adminId,
      'Moxito',
      hashPassword('123123')
    );
    console.log('Admin account created: Moxito / 123123');
  }

  const defaultAdminExists = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!defaultAdminExists) {
    const adminId = crypto.randomUUID();
    db.prepare('INSERT INTO users (id, username, passwordHash, isAdmin) VALUES (?, ?, ?, 1)').run(
      adminId,
      'admin',
      hashPassword('admin123')
    );
  }
}

initDb();

const PORT = process.env.PORT || 3000;
const SERVER_URL = process.env.SERVER_URL || `http://0.0.0.0:${PORT}`;

// Для Railway/Render - используем переменную окружения
const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;

// Auth
app.post('/api/auth/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.json({ success: false, error: 'Заполните все поля' });
  }
  if (username.length < 3) return res.json({ success: false, error: 'Логин минимум 3 символа' });
  if (password.length < 4) return res.json({ success: false, error: 'Пароль минимум 4 символа' });

  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) return res.json({ success: false, error: 'Пользователь уже существует' });

  const id = crypto.randomUUID();
  db.prepare('INSERT INTO users (id, username, passwordHash) VALUES (?, ?, ?)').run(
    id, username, hashPassword(password)
  );

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  db.prepare('INSERT OR REPLACE INTO sessions (userId, username, status) VALUES (?, ?, ?)').run(id, username, 'online');

  res.json({
    success: true,
    user: {
      id: user.id,
      username: user.username,
      isAdmin: !!user.isAdmin,
      subscription: user.subscription ? JSON.parse(user.subscription) : null,
      createdAt: user.createdAt
    }
  });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || user.passwordHash !== hashPassword(password)) {
    return res.json({ success: false, error: 'Неверный логин или пароль' });
  }

  db.prepare('INSERT OR REPLACE INTO sessions (userId, username, status) VALUES (?, ?, ?)').run(
    user.id, user.username, 'online'
  );

  res.json({
    success: true,
    user: {
      id: user.id,
      username: user.username,
      isAdmin: !!user.isAdmin,
      subscription: user.subscription ? JSON.parse(user.subscription) : null,
      createdAt: user.createdAt
    }
  });
});

app.post('/api/auth/logout', (req, res) => {
  const { userId } = req.body;
  if (userId) {
    db.prepare('UPDATE sessions SET status = ? WHERE userId = ?').run('offline', userId);
  }
  res.json({ success: true });
});

app.post('/api/auth/heartbeat', (req, res) => {
  const { userId, status, playingVersion } = req.body;
  if (!userId) return res.json({ success: false });
  db.prepare('UPDATE sessions SET lastHeartbeat = datetime("now"), status = ?, playingVersion = ? WHERE userId = ?').run(
    status || 'online', playingVersion || null, userId
  );
  res.json({ success: true });
});

app.get('/api/auth/me', (req, res) => {
  const userId = req.headers['x-user-id'];
  if (!userId) return res.json(null);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return res.json(null);
  res.json({
    id: user.id,
    username: user.username,
    isAdmin: !!user.isAdmin,
    subscription: user.subscription ? JSON.parse(user.subscription) : null,
    createdAt: user.createdAt
  });
});

app.post('/api/auth/update-credentials', (req, res) => {
  const { userId, currentPassword, newUsername, newPassword } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return res.json({ success: false, error: 'Пользователь не найден' });
  if (user.passwordHash !== hashPassword(currentPassword)) {
    return res.json({ success: false, error: 'Неверный текущий пароль' });
  }

  const nextUsername = (newUsername || user.username).trim();
  const nextPassword = newPassword || currentPassword;

  if (nextUsername.length < 3) return res.json({ success: false, error: 'Логин минимум 3 символа' });
  if (nextPassword.length < 4) return res.json({ success: false, error: 'Пароль минимум 4 символа' });

  const taken = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(nextUsername, userId);
  if (taken) return res.json({ success: false, error: 'Этот логин уже занят' });

  db.prepare('UPDATE users SET username = ?, passwordHash = ? WHERE id = ?').run(
    nextUsername, hashPassword(nextPassword), userId
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  res.json({
    success: true,
    user: {
      id: updated.id,
      username: updated.username,
      isAdmin: !!updated.isAdmin,
      subscription: updated.subscription ? JSON.parse(updated.subscription) : null,
      createdAt: updated.createdAt
    }
  });
});

// Keys
app.post('/api/keys/activate', (req, res) => {
  const { userId, key } = req.body;
  if (!userId) return res.json({ success: false, error: 'Не авторизован' });

  const keyData = db.prepare('SELECT * FROM keys WHERE key = ?').get(key.trim());
  if (!keyData) return res.json({ success: false, error: 'Ключ не найден' });
  if (keyData.usedBy) return res.json({ success: false, error: 'Ключ уже использован' });

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return res.json({ success: false, error: 'Пользователь не найден' });

  const now = new Date();
  const durationDays = keyData.durationDays === 'forever' ? 36500 : parseInt(keyData.durationDays, 10);
  const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();

  const subscription = JSON.stringify({
    type: keyData.type,
    activatedAt: now.toISOString(),
    expiresAt,
    durationDays,
    keyUsed: keyData.key
  });

  db.prepare('UPDATE users SET subscription = ? WHERE id = ?').run(subscription, userId);
  db.prepare('UPDATE keys SET usedBy = ?, usedAt = ? WHERE id = ?').run(userId, now.toISOString(), keyData.id);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  res.json({
    success: true,
    user: {
      id: updated.id,
      username: updated.username,
      isAdmin: !!updated.isAdmin,
      subscription: JSON.parse(updated.subscription),
      createdAt: updated.createdAt
    }
  });
});

app.post('/api/keys/create', (req, res) => {
  const { userId, type, durationDays, count } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user?.isAdmin) return res.json({ success: false, error: 'Нет доступа' });

  const created = [];
  const total = count || 1;
  const insert = db.prepare('INSERT INTO keys (id, key, type, durationDays, createdBy) VALUES (?, ?, ?, ?, ?)');

  for (let i = 0; i < total; i++) {
    const keyRecord = require('./keygen');
    const keyData = keyRecord.createKeyRecord(type, durationDays);
    insert.run(keyData.id, keyData.key, keyData.type, String(keyData.durationDays), userId);
    created.push(keyData);
  }

  res.json({ success: true, keys: created });
});

app.get('/api/keys/list', (req, res) => {
  const userId = req.headers['x-user-id'];
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user?.isAdmin) return res.json({ success: false, error: 'Нет доступа' });

  const keys = db.prepare('SELECT * FROM keys ORDER BY createdAt DESC').all();
  const users = db.prepare('SELECT id, username FROM users').all();
  const userMap = Object.fromEntries(users.map(u => [u.id, u.username]));

  res.json({
    success: true,
    keys: keys.map(k => ({
      ...k,
      usedByName: k.usedBy ? (userMap[k.usedBy] || '—') : null
    }))
  });
});

// Admin
app.get('/api/admin/users', (req, res) => {
  const userId = req.headers['x-user-id'];
  const me = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!me?.isAdmin) return res.json({ success: false, error: 'Нет доступа' });

  const users = db.prepare('SELECT * FROM users ORDER BY createdAt DESC').all();
  const sessions = db.prepare('SELECT * FROM sessions').all();
  const sessionMap = Object.fromEntries(sessions.map(s => [s.userId, s]));

  const result = users.map(u => {
    const sub = u.subscription ? JSON.parse(u.subscription) : null;
    const session = sessionMap[u.id];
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
      subscription: sub ? {
        active: sub.durationDays === 'forever' || new Date(sub.expiresAt) > new Date(),
        type: sub.type,
        expiresAt: sub.expiresAt,
        daysLeft: sub.durationDays === 'forever' ? 36500 : Math.ceil((new Date(sub.expiresAt) - new Date()) / (1000 * 60 * 60 * 24))
      } : null,
      createdAt: u.createdAt,
      online,
      status,
      activity,
      lastSeen: session?.lastHeartbeat || null
    };
  });

  res.json({ success: true, users: result });
});

app.post('/api/admin/reset-subscription', (req, res) => {
  const { userId, targetUserId } = req.body;
  const me = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!me?.isAdmin) return res.json({ success: false, error: 'Нет доступа' });

  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId);
  if (!target) return res.json({ success: false, error: 'Пользователь не найден' });
  if (target.isAdmin && target.id !== userId) {
    return res.json({ success: false, error: 'Нельзя сбросить подписку другому админу' });
  }

  db.prepare('UPDATE users SET subscription = NULL WHERE id = ?').run(targetUserId);
  res.json({ success: true, username: target.username });
});

// Config
app.get('/api/config', (req, res) => {
  res.json({ sourcesPath: '', selectedVersion: '1.21.4' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`HelterVisuals Server running on http://0.0.0.0:${PORT}`);
  console.log(`Public URL: ${PUBLIC_URL}`);
});

module.exports = { app, SERVER_URL };
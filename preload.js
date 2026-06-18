const { contextBridge, ipcRenderer } = require('electron');

// ============================================
// ВСТАВЬ СЮДА URL СВОЕГО RAILWAY СЕРВЕРА
// Пример: https://heltervisuals-production.up.railway.app
// ============================================
const SERVER_URL = 'http://26.178.228.249:3000';

async function apiFetch(path, options = {}) {
  const token = await ipcRenderer.invoke('storage:getToken');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'x-user-id': token } : {}),
    ...options.headers
  };

  try {
    const res = await fetch(`${SERVER_URL}${path}`, {
      ...options,
      headers
    });
    const data = await res.json();
    return data;
  } catch (e) {
    console.error('API Error:', e);
    return { success: false, error: 'Ошибка соединения с сервером' };
  }
}

contextBridge.exposeInMainWorld('electronAPI', {
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close')
  },
  config: {
    get: () => ipcRenderer.invoke('config:get'),
    setSourcesPath: () => ipcRenderer.invoke('config:setSourcesPath'),
    setVersion: (v) => ipcRenderer.invoke('config:setVersion', v)
  },
  launch: {
    game: () => ipcRenderer.invoke('launch:game')
  },
  dialog: {
    openFolder: () => ipcRenderer.invoke('dialog:openFolder')
  },
  storage: {
    getToken: () => ipcRenderer.invoke('storage:getToken'),
    setToken: (token) => ipcRenderer.invoke('storage:setToken', token),
    removeToken: () => ipcRenderer.invoke('storage:removeToken')
  }
});

contextBridge.exposeInMainWorld('api', {
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close')
  },
  auth: {
    register: (data) => apiFetch('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }),
    login: (data) => apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify(data) }),
    logout: (data) => apiFetch('/api/auth/logout', { method: 'POST', body: JSON.stringify(data || {}) }),
    getCurrentUser: () => apiFetch('/api/auth/me'),
    restoreSession: (token) => apiFetch('/api/auth/me', { headers: { 'x-user-id': token } }),
    updateCredentials: (data) => apiFetch('/api/auth/update-credentials', { method: 'POST', body: JSON.stringify(data) }),
    heartbeat: (data) => apiFetch('/api/auth/heartbeat', { method: 'POST', body: JSON.stringify(data || {}) })
  },
  keys: {
    activate: (data) => apiFetch('/api/keys/activate', { method: 'POST', body: JSON.stringify(data) }),
    create: (data) => apiFetch('/api/keys/create', { method: 'POST', body: JSON.stringify(data) }),
    list: () => apiFetch('/api/keys/list')
  },
  admin: {
    listUsers: () => apiFetch('/api/admin/users'),
    resetSubscription: (userId) => apiFetch('/api/admin/reset-subscription', { method: 'POST', body: JSON.stringify({ userId }) })
  },
  config: {
    get: () => ipcRenderer.invoke('config:get'),
    setSourcesPath: () => ipcRenderer.invoke('config:setSourcesPath'),
    setVersion: (v) => ipcRenderer.invoke('config:setVersion', v)
  },
  launch: {
    game: () => ipcRenderer.invoke('launch:game')
  },
  dialog: {
    openFolder: () => ipcRenderer.invoke('dialog:openFolder')
  }
});

const crypto = require('crypto');

const DURATION_PRESETS = {
  '7': 7,
  '30': 30,
  '90': 90,
  '365': 365,
  forever: 36500
};

function generateKey(type) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let random = '';
  for (let i = 0; i < 20; i++) random += chars[Math.floor(Math.random() * chars.length)];
  const typeName = type === 'deluxe' ? 'Deluxe' : 'Default';
  return `Helteriks-${typeName}-${random}`;
}

function createKeyRecord(type, durationDays) {
  const days = DURATION_PRESETS[durationDays] ?? parseInt(durationDays, 10);
  return {
    key: generateKey(type),
    type,
    durationDays: days,
    createdAt: new Date().toISOString(),
    createdBy: null,
    usedBy: null,
    usedAt: null
  };
}

function formatDurationLabel(durationDays) {
  if (durationDays >= 36500) return 'Навсегда';
  return `${durationDays} дн.`;
}

module.exports = {
  DURATION_PRESETS,
  generateKey,
  createKeyRecord,
  formatDurationLabel,
  isForever: (days) => days >= 36500
};
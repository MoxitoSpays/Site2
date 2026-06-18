#!/usr/bin/env node
/**
 * Генератор ключей подписки (отдельный файл).
 *
 * Примеры:
 *   node tools/generate-key.js default 7
 *   node tools/generate-key.js deluxe 30
 *   node tools/generate-key.js default forever
 *   node tools/generate-key.js deluxe forever
 */

const path = require('path');
const fs = require('fs');
const { createKeyRecord, formatDurationLabel } = require('../keygen');

const KEYS_FILE = path.join(
  process.env.APPDATA || process.env.HOME || '.',
  'heltervisuals-data',
  'keys.json'
);

const type = (process.argv[2] || 'default').toLowerCase();
const duration = process.argv[3] || '7';

if (!['default', 'deluxe'].includes(type)) {
  console.error('Тип: default или deluxe');
  process.exit(1);
}

if (!['7', '30', '90', 'forever'].includes(duration)) {
  console.error('Срок: 7, 30, 90 или forever');
  process.exit(1);
}

const keyRecord = createKeyRecord(type, duration);

const dir = path.dirname(KEYS_FILE);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

let keys = [];
if (fs.existsSync(KEYS_FILE)) {
  keys = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8'));
}
keys.push(keyRecord);
fs.writeFileSync(KEYS_FILE, JSON.stringify(keys, null, 2));

console.log('');
console.log('=== Ключ подписки ===');
console.log(keyRecord.key);
console.log('');
console.log(`Тип: ${type === 'deluxe' ? 'Deluxe' : 'Default'}`);
console.log(`Срок: ${formatDurationLabel(keyRecord.durationDays)}`);
console.log('');
console.log('Скопируй ключ и вставь в лаунчере: Аккаунт → Активировать ключ');
console.log('');

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');

const DEFAULT_GUILD_SETTINGS = {
  volume: 80,
  autoplay: false,
  greetingEnabled: process.env.DEFAULT_GREETING_VOICE !== 'false'
};

let cache = null;

function loadAll() {
  if (cache) return cache;
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        cache = parsed;
        return cache;
      }
    }
  } catch (err) {
    console.warn('[settings] 讀取設定檔失敗，將使用預設值:', err.message);
  }
  cache = {};
  return cache;
}

function saveAll() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(cache || {}, null, 2), 'utf8');
  } catch (err) {
    console.warn('[settings] 儲存設定檔失敗:', err.message);
  }
}

export function getGuildSettings(guildId) {
  const all = loadAll();
  return {
    ...DEFAULT_GUILD_SETTINGS,
    ...(all[guildId] || {})
  };
}

export function updateGuildSettings(guildId, patch) {
  const all = loadAll();
  all[guildId] = {
    ...DEFAULT_GUILD_SETTINGS,
    ...(all[guildId] || {}),
    ...patch
  };
  saveAll();
  return all[guildId];
}

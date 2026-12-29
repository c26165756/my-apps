'use strict';

const DB_NAME = 'nature-atelier-local-v1';
const DB_VERSION = 3;
const SETTINGS_KEY = 'nature-atelier-cloud-settings-v1';
const MODELS_CACHE_KEY = 'nature-atelier-gemini-models-v1';

const DEFAULT_CLIENT_ID = '802156515776-qvvcq2rcqfot6i6s3gd0e82us64je0pf.apps.googleusercontent.com';

export const DEFAULT_GROUPS = {
  角色: ['內恰', '杏目', '潘朵拉', '多人'],
  服裝: ['禮服', '婚紗', '泳裝', '旗袍', '便服', '居家服', '運動服', '制服', '決勝服', '女僕裝', '巫女服'],
  姿勢: ['站著', '坐著', '躺著', '蹲著', '跪坐', '擁抱', '牽手', '自拍'],
  場景: ['沙發', '床上', '室內', '戶外', '賽場', '街道', '海邊', '城市', '公園', '宴會廳', '宇宙'],
  構圖: ['全身', '上半身', '臉部特寫', '低角度', '俯瞰', '巨大化', '桌布']
};

export function cloneDefaultGroups() {
  const out = {};
  for (const [k, v] of Object.entries(DEFAULT_GROUPS)) {
    out[k] = [...v];
  }
  return out;
}

export function normalizeGroups(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return cloneDefaultGroups();
  }
  const out = {};
  for (const [key, list] of Object.entries(raw)) {
    const cleanKey = String(key || '').trim().slice(0, 20);
    if (!cleanKey || !Array.isArray(list)) continue;
    const cleanTags = [
      ...new Set(
        list
          .filter((x) => typeof x === 'string')
          .map((x) => x.trim().slice(0, 30))
          .filter(Boolean)
      )
    ].slice(0, 60);
    if (cleanTags.length) out[cleanKey] = cleanTags;
  }
  return Object.keys(out).length ? out : cloneDefaultGroups();
}

const DEFAULT_SETTINGS = {
  mode: 'firebase',
  googleClientId: DEFAULT_CLIENT_ID,
  driveFolderInput: '內恰的收藏室', // used for optional Drive migration
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  aiDelayMs: 4500, // safe for Free Tier RPM; reduced automatically in turbo mode
  aiConcurrency: 1, // 1 for free tier, 5 for Tier 1 / billing credits
  aiAutoDescription: true,
  aiMonthlyBudgetTwd: 330,
  aiUsdToTwd: 32.5,
  aiAutoStopAtBudget: true,
  autoSaveDetail: false,
  galleryDensity: 'masonry', // 'masonry' | 'pure' | 'normal'
  customGroups: null
};

const AI_USAGE_KEY = 'nature-atelier-ai-usage-v1';

export function getCurrentMonthKey(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function sanitizeModelKey(model) {
  return String(model || 'unknown').trim().replace(/[^A-Za-z0-9_-]/g, '_') || 'unknown';
}

export function emptyMonthlyUsage(monthKey = getCurrentMonthKey()) {
  return {
    monthKey,
    requests: 0,
    promptTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    thoughtsTokens: 0,
    costUsd: 0,
    adjustmentTwd: 0,
    models: {},
    updatedAt: 0
  };
}

export function normalizeMonthlyUsage(raw, monthKey = getCurrentMonthKey()) {
  const base = emptyMonthlyUsage(monthKey);
  if (!raw || typeof raw !== 'object') return base;
  const models = {};
  if (raw.models && typeof raw.models === 'object') {
    for (const [k, v] of Object.entries(raw.models)) {
      if (!v || typeof v !== 'object') continue;
      models[k] = {
        modelId: String(v.modelId || k.replace(/_/g, '.')),
        requests: Math.max(0, Number(v.requests) || 0),
        promptTokens: Math.max(0, Number(v.promptTokens) || 0),
        cachedTokens: Math.max(0, Number(v.cachedTokens) || 0),
        outputTokens: Math.max(0, Number(v.outputTokens) || 0),
        costUsd: Math.max(0, Number(v.costUsd) || 0)
      };
    }
  }
  return {
    monthKey: String(raw.monthKey || monthKey),
    requests: Math.max(0, Number(raw.requests) || 0),
    promptTokens: Math.max(0, Number(raw.promptTokens) || 0),
    cachedTokens: Math.max(0, Number(raw.cachedTokens) || 0),
    outputTokens: Math.max(0, Number(raw.outputTokens) || 0),
    thoughtsTokens: Math.max(0, Number(raw.thoughtsTokens) || 0),
    costUsd: Math.max(0, Number(raw.costUsd) || 0),
    adjustmentTwd: Math.max(0, Number(raw.adjustmentTwd) || 0),
    models,
    updatedAt: Number(raw.updatedAt) || 0
  };
}

export function applyUsageDelta(usage, delta) {
  const next = normalizeMonthlyUsage(usage, usage?.monthKey || getCurrentMonthKey());
  if (!delta) return next;
  const req = Math.max(0, Number(delta.requests ?? 1) || 0);
  const promptTokens = Math.max(0, Number(delta.promptTokens) || 0);
  const cachedTokens = Math.max(0, Number(delta.cachedTokens) || 0);
  const outputTokens = Math.max(0, Number(delta.outputTokens) || 0);
  const thoughtsTokens = Math.max(0, Number(delta.thoughtsTokens) || 0);
  const costUsd = Math.max(0, Number(delta.costUsd) || 0);

  next.requests += req;
  next.promptTokens += promptTokens;
  next.cachedTokens += cachedTokens;
  next.outputTokens += outputTokens;
  next.thoughtsTokens += thoughtsTokens;
  next.costUsd += costUsd;
  next.updatedAt = Date.now();

  if (delta.model) {
    const mk = sanitizeModelKey(delta.model);
    const cur = next.models[mk] || {
      modelId: String(delta.model),
      requests: 0,
      promptTokens: 0,
      cachedTokens: 0,
      outputTokens: 0,
      costUsd: 0
    };
    cur.modelId = String(delta.model);
    cur.requests += req;
    cur.promptTokens += promptTokens;
    cur.cachedTokens += cachedTokens;
    cur.outputTokens += outputTokens;
    cur.costUsd += costUsd;
    next.models[mk] = cur;
  }
  return next;
}

export function loadLocalAiUsage(monthKey = getCurrentMonthKey()) {
  try {
    const raw = localStorage.getItem(AI_USAGE_KEY);
    if (!raw) return emptyMonthlyUsage(monthKey);
    const all = JSON.parse(raw);
    return normalizeMonthlyUsage(all?.[monthKey], monthKey);
  } catch {
    return emptyMonthlyUsage(monthKey);
  }
}

export function saveLocalAiUsage(monthKey, usage) {
  const clean = normalizeMonthlyUsage(usage, monthKey);
  try {
    const raw = localStorage.getItem(AI_USAGE_KEY);
    const all = raw ? JSON.parse(raw) : {};
    all[monthKey] = clean;
    localStorage.setItem(AI_USAGE_KEY, JSON.stringify(all));
  } catch {}
  return clean;
}

export function normalizeGeminiModel(model) {
  const m = String(model || '').trim();
  return m || 'gemini-3.5-flash-lite';
}

export function loadCachedGeminiModels() {
  try {
    const raw = localStorage.getItem(MODELS_CACHE_KEY);
    if (!raw) return { models: [], updatedAt: 0 };
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.models)
      ? parsed.models.filter((x) => x && typeof x.id === 'string' && x.id.trim())
      : [];
    return { models: list, updatedAt: Number(parsed?.updatedAt) || 0 };
  } catch {
    return { models: [], updatedAt: 0 };
  }
}

export function saveCachedGeminiModels(models) {
  try {
    localStorage.setItem(
      MODELS_CACHE_KEY,
      JSON.stringify({
        models: Array.isArray(models) ? models : [],
        updatedAt: Date.now()
      })
    );
  } catch {}
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    if (!merged.googleClientId) {
      merged.googleClientId = DEFAULT_CLIENT_ID;
    }
    merged.geminiModel = normalizeGeminiModel(merged.geminiModel);
    merged.aiMonthlyBudgetTwd = Math.max(0, Number(merged.aiMonthlyBudgetTwd) || 0);
    merged.aiUsdToTwd = Math.max(1, Number(merged.aiUsdToTwd) || 32.5);
    merged.aiAutoStopAtBudget = merged.aiAutoStopAtBudget !== false;
    if (merged.customGroups) {
      merged.customGroups = normalizeGroups(merged.customGroups);
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(next) {
  const merged = { ...DEFAULT_SETTINGS, ...next };
  merged.geminiModel = normalizeGeminiModel(merged.geminiModel);
  merged.aiMonthlyBudgetTwd = Math.max(0, Number(merged.aiMonthlyBudgetTwd) || 0);
  merged.aiUsdToTwd = Math.max(1, Number(merged.aiUsdToTwd) || 32.5);
  merged.aiAutoStopAtBudget = merged.aiAutoStopAtBudget !== false;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
  return merged;
}

export function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('photos')) {
        db.createObjectStore('photos', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('blobs')) {
        db.createObjectStore('blobs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('thumbCache')) {
        db.createObjectStore('thumbCache', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('cloudMetaCache')) {
        db.createObjectStore('cloudMetaCache', { keyPath: 'uid' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('請關閉其他圖庫視窗後再開啟。'));
  });
}

export function getCachedCloudPhotos(db, uid) {
  return new Promise((resolve) => {
    try {
      if (!uid || !db.objectStoreNames.contains('cloudMetaCache')) return resolve(null);
      const r = db.transaction('cloudMetaCache').objectStore('cloudMetaCache').get(uid);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function putCachedCloudPhotos(db, uid, list) {
  return new Promise((resolve) => {
    try {
      if (!uid || !db.objectStoreNames.contains('cloudMetaCache')) return resolve();
      const tx = db.transaction('cloudMetaCache', 'readwrite');
      tx.objectStore('cloudMetaCache').put({ uid, photos: Array.isArray(list) ? list : [], savedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getAllLocalPhotos(db) {
  return new Promise((resolve, reject) => {
    const r = db.transaction('photos').objectStore('photos').getAll();
    r.onsuccess = () => resolve(r.result || []);
    r.onerror = () => reject(r.error);
  });
}

export function getLocalBlob(db, id) {
  return new Promise((resolve, reject) => {
    const r = db.transaction('blobs').objectStore('blobs').get(id);
    r.onsuccess = () => resolve(r.result || null);
    r.onerror = () => reject(r.error);
  });
}

export function saveLocalRecord(db, photo, blobs = null) {
  return new Promise((resolve, reject) => {
    const stores = blobs ? ['photos', 'blobs'] : ['photos'];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore('photos').put(photo);
    if (blobs) {
      tx.objectStore('blobs').put({ id: photo.id, ...blobs });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('儲存已取消'));
  });
}

export function removeLocalRecord(db, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['photos', 'blobs'], 'readwrite');
    tx.objectStore('photos').delete(id);
    tx.objectStore('blobs').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function getCachedThumb(db, id) {
  return new Promise((resolve) => {
    try {
      const r = db.transaction('thumbCache').objectStore('thumbCache').get(id);
      r.onsuccess = () => resolve(r.result?.blob || null);
      r.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function putCachedThumb(db, id, blob) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('thumbCache', 'readwrite');
      tx.objectStore('thumbCache').put({ id, blob, savedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function clearThumbCache(db) {
  return new Promise((resolve, reject) => {
    const stores = db.objectStoreNames.contains('cloudMetaCache')
      ? ['thumbCache', 'cloudMetaCache']
      : ['thumbCache'];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore('thumbCache').clear();
    if (stores.includes('cloudMetaCache')) tx.objectStore('cloudMetaCache').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

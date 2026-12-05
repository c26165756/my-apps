'use strict';

const DB_NAME = 'nature-atelier-local-v1';
const DB_VERSION = 2;
const SETTINGS_KEY = 'nature-atelier-cloud-settings-v1';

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
  autoSaveDetail: false,
  customGroups: null
};

export function normalizeGeminiModel(model) {
  const m = String(model || '').trim();
  if (!m || m === 'gemini-2.5-flash' || m === 'gemini-2.0-flash') {
    return 'gemini-3.5-flash-lite';
  }
  if (m === 'gemini-3.5-flash') {
    return 'gemini-3.6-flash';
  }
  return m;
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
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('請關閉其他圖庫視窗後再開啟。'));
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
    const tx = db.transaction('thumbCache', 'readwrite');
    tx.objectStore('thumbCache').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

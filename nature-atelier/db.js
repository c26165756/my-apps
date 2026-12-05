'use strict';

const DB_NAME = 'nature-atelier-local-v1';
const DB_VERSION = 2;
const SETTINGS_KEY = 'nature-atelier-cloud-settings-v1';

const DEFAULT_CLIENT_ID = '802156515776-qvvcq2rcqfot6i6s3gd0e82us64je0pf.apps.googleusercontent.com';

const DEFAULT_SETTINGS = {
  mode: 'firebase',
  googleClientId: DEFAULT_CLIENT_ID,
  driveFolderInput: '內恰的收藏室', // used for optional Drive migration
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  aiDelayMs: 4500, // safe for Free Tier RPM; reduced automatically in turbo mode
  aiConcurrency: 1, // 1 for free tier, 5 for Tier 1 / billing credits
  aiAutoDescription: true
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

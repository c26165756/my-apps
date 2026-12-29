'use strict';

import {
  cloneDefaultGroups,
  normalizeGroups,
  loadSettings,
  saveSettings,
  normalizeGeminiModel,
  loadCachedGeminiModels,
  saveCachedGeminiModels,
  getCurrentMonthKey,
  sanitizeModelKey,
  emptyMonthlyUsage,
  normalizeMonthlyUsage,
  applyUsageDelta,
  loadLocalAiUsage,
  saveLocalAiUsage,
  openDB,
  getCachedCloudPhotos,
  putCachedCloudPhotos,
  getAllLocalPhotos,
  getLocalBlob,
  saveLocalRecord,
  removeLocalRecord,
  getCachedThumb,
  putCachedThumb,
  clearThumbCache
} from './db.js?v=14';

import {
  getCurrentUser,
  observeAuth,
  signInWithGoogle,
  signOutFirebase,
  loadAllFirebasePhotos,
  uploadFirebasePhoto,
  updateFirebasePhoto,
  batchUpdateFirebasePhotos,
  deleteFirebasePhoto,
  getFirebaseAiThumbBlob,
  loadFirebaseConfig,
  saveFirebaseConfig,
  loadFirebaseAiUsage,
  incrementFirebaseAiUsage,
  saveFirebaseAiUsage
} from './firebase-cloud.js?v=12';

import {
  signIn as driveSignIn,
  ensureWorkspace as driveEnsureWorkspace,
  loadCloudIndex as driveLoadIndex,
  scanWorkspaceForNewImages as driveScanImages,
  fetchDriveMediaBlob
} from './drive.js?v=12';

import {
  DEFAULT_GEMINI_MODEL,
  PRESET_GEMINI_MODELS,
  classifyModelGroup,
  getModelPricing,
  estimatePerImageCostUsd,
  fetchAvailableGeminiModels,
  testGeminiConnection,
  analyzeImageWithGemini
} from './ai.js?v=12';
import { computeDHashFromImage, computeDHashFromBlob, groupSimilarPhotos } from './similar.js?v=12';

const $ = (id) => document.getElementById(id);

const ALIASES = {
  內恰: ['內恰', '内恰', '優秀素質', 'nice nature', 'ナイスネイチャ'],
  杏目: ['杏目', '愛醬', 'almond eye', 'アーモンドアイ'],
  潘朵拉: ['潘朵拉', '伏賽奇潘朵拉', 'fusaichi pandora', 'pandora', 'フサイチパンドラ'],
  泳裝: ['泳裝', '泳衣', '比基尼', 'bikini', 'swimsuit'],
  坐著: ['坐著', '坐在', 'sitting'],
  躺著: ['躺著', '躺在', '躺床', 'lying'],
  站著: ['站著', '站在', 'standing'],
  蹲著: ['蹲著', '蹲在', 'squatting'],
  禮服: ['禮服', 'gown'],
  婚紗: ['婚紗', 'wedding dress'],
  低角度: ['低角度', '仰視'],
  俯瞰: ['俯瞰', '俯視', '高角度'],
  運動服: ['運動服', '運動內衣', '運動短褲'],
  賽場: ['賽場', '跑道', '草地', '馬場', 'racecourse'],
  戶外: ['戶外', '室外', '藍天', 'outdoor']
};

const SUPPORTED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const tagsOf = (a) =>
  [...new Set((Array.isArray(a) ? a : []).filter((x) => typeof x === 'string').map((x) => x.trim().slice(0, 30)).filter(Boolean))].slice(0, 40);

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const sizeText = (n) => {
  if (!n) return '—';
  return n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
};

// ---------- Dynamic Customizable Standard Tag Groups ----------

let settings = loadSettings();

function getGroups() {
  return settings.customGroups ? normalizeGroups(settings.customGroups) : cloneDefaultGroups();
}

function getStandardTagSet() {
  return new Set(Object.values(getGroups()).flat());
}

function suggestions(t) {
  const lower = String(t || '').toLowerCase();
  return Object.values(getGroups())
    .flat()
    .filter((tag) => (ALIASES[tag] || [tag]).some((x) => lower.includes(x.toLowerCase())));
}

// ---------- App State ----------

let db = null;
let cloudMode = false;
let photos = [];
let view = 'all';
let active = new Set();
let excluded = new Set();
let excludeMode = false;
let selected = new Set();
let selecting = false;
let pageLimit = 60;
let renderedList = [];
let renderedCount = 0;
let randomWeights = new Map();
let cardUrls = [];
let detailUrl = null;
let current = null;
let detailOrder = [];
let detailLoadVersion = 0;
let renderVersion = 0;
let pendingFiles = [];
let uploadTags = new Set();
let editTags = new Set();
let batchTags = new Set();
let lastSavedTags = [];
let lastBatchUndo = null;
let backupUrls = [];
let busy = false;
let aiBatchStopRequested = false;
let aiBatchAbortController = null;
let migrateStopRequested = false;
let backupStopRequested = false;
let similarStopRequested = false;
let similarGroupsCache = [];
let similarSelected = new Set();
let similarThumbUrls = [];
let draftGroups = null;
let autoSaveTimer = null;
let autoSaveInFlight = Promise.resolve();
let wasDetailSwipe = false;
let toastTimer = null;
let localThumbObserver = null;
let infiniteScrollObserver = null;

// Zoom, Pan & Slideshow state for Pure Viewer
let pureZoomScale = 1;
let purePanX = 0;
let purePanY = 0;
let pureDragging = false;
let pureDragStartX = 0;
let pureDragStartY = 0;
let pureDragMoved = false;
let pureLastTapAt = 0;
let slideshowTimer = null;

// Cached Gemini Models (auto-hydrated + auto-refreshed)
const initialModelCache = loadCachedGeminiModels();
let cachedModelsUpdatedAt = initialModelCache.updatedAt || 0;
let availableGeminiModels = initialModelCache.models.length
  ? initialModelCache.models
  : [...PRESET_GEMINI_MODELS];
let modelFetchInFlight = null;

let lastAiFailedIds = [];
let searchTimer = null;
let monthlyUsage = loadLocalAiUsage(getCurrentMonthKey());
let pendingUsageFlush = null;
const customDrawerState = new Map(); // target -> { open, query, showAll }

function toast(msg, ms = 4800) {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), ms);
}

function showDialog(id) {
  $(id).showModal();
}

function errorText(e) {
  if (!e) return '發生未知錯誤';
  if (e.code === 'permission-denied' || e.code === 'storage/unauthorized') {
    return '權限不足：請確認 Firebase 安全規則已加入你的 Gmail 帳號。';
  }
  if (e.code === 'auth/unauthorized-domain') {
    return '網域未授權：請在 Firebase Authentication → Settings → Authorized domains 加入 c26165756.github.io';
  }
  if (e.code === 'auth/popup-closed-by-user') {
    return '已取消 Google 登入視窗';
  }
  if (e.name === 'QuotaExceededError') return '瀏覽器空間不足，請先清除本機快取。';
  return e.message || String(e);
}

function folderTags(path) {
  return tagsOf(String(path || '').replace(/\\/g, '/').split('/').slice(0, -1));
}

function detectSourceFromFilename(filename, fallback = '其他') {
  const base = String(filename || '')
    .trim()
    .split(/[\\/]/)
    .pop()
    .toLowerCase();
  if (!base) return fallback;
  if (/^file/i.test(base) || /(chatgpt|openai|dall[-_ ]?e)/i.test(base)) {
    return 'GPT';
  }
  if (/gemini/i.test(base) || /^\d{10,14}(\.[^.]+)?$/i.test(base) || /^unnamed/i.test(base)) {
    return 'Gemini';
  }
  return fallback;
}

function changeTags(oldTags, chosen, mode) {
  if (mode === 'replace') return tagsOf(chosen);
  if (mode === 'remove') {
    const remove = new Set(chosen);
    return tagsOf(oldTags).filter((t) => !remove.has(t));
  }
  return tagsOf([...oldTags, ...chosen]);
}

function renameTags(tags, from, to) {
  return tagsOf(tags.map((t) => (t === from ? to : t)));
}

function equalTags(a, b) {
  return a.length === b.length && a.every((t, i) => t === b[i]);
}

function reshuffleOrder() {
  randomWeights = new Map();
  for (const p of photos) {
    randomWeights.set(p.id, Math.random());
  }
}

function sanitizeFilename(name, fallbackExt = 'png') {
  const cleaned = String(name || 'image')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .trim()
    .slice(0, 120);
  if (!cleaned) return `image.${fallbackExt}`;
  return cleaned;
}

function extFromMime(mime) {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/gif') return 'gif';
  return 'jpg';
}

function pickFolderForPhoto(photo) {
  const roleList = (getGroups()['角色'] || []).filter((t) => t !== '多人');
  const pTags = photo.tags || [];
  const matchedRoles = roleList.filter((r) => pTags.includes(r));
  if (matchedRoles.length > 1 || pTags.includes('多人')) {
    return '多人合照';
  }
  if (matchedRoles.length === 1) {
    return sanitizeFilename(matchedRoles[0]);
  }
  return '未分類角色';
}

async function digest(blob) {
  const bytes = await blob.arrayBuffer();
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
}

async function createThumbnails(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    if (!w || !h || w * h > 100_000_000) throw new Error('圖片尺寸過大或無法讀取');

    // Display thumbnail (500px WebP)
    const ratio = Math.min(1, 500 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * ratio);
    c.height = Math.round(h * ratio);
    c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
    const thumb = await new Promise((r) => c.toBlob(r, 'image/webp', 0.8));

    // Compact AI-ready thumbnail (384px WebP/JPEG data URL ~12-20KB, CORS-free across devices)
    const aiRatio = Math.min(1, 384 / Math.max(w, h));
    const ac = document.createElement('canvas');
    ac.width = Math.round(w * aiRatio);
    ac.height = Math.round(h * aiRatio);
    ac.getContext('2d').drawImage(image, 0, 0, ac.width, ac.height);
    let aiThumbDataUrl = ac.toDataURL('image/webp', 0.65);
    if (!aiThumbDataUrl.startsWith('data:image/webp')) {
      aiThumbDataUrl = ac.toDataURL('image/jpeg', 0.68);
    }

    // 64-bit perceptual dHash for instant visual similarity detection
    const dhash = await computeDHashFromImage(image).catch(() => '');

    return { thumb, aiThumbDataUrl, dhash, width: w, height: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- Persistence Abstraction (Firebase Cloud vs Local IndexedDB) ----------

let cloudCacheSaveTimer = null;
function scheduleCloudCacheSave() {
  if (!cloudMode || !db) return;
  const user = getCurrentUser();
  if (!user) return;
  clearTimeout(cloudCacheSaveTimer);
  cloudCacheSaveTimer = setTimeout(() => {
    const u = getCurrentUser();
    if (cloudMode && db && u) {
      putCachedCloudPhotos(db, u.uid, photos).catch(() => {});
    }
  }, 600);
}

async function persistPhotoUpdate(updatedPhoto) {
  if (cloudMode) {
    const idx = photos.findIndex((p) => p.id === updatedPhoto.id);
    if (idx >= 0) photos[idx] = updatedPhoto;
    else photos.unshift(updatedPhoto);
    await updateFirebasePhoto(updatedPhoto);
    scheduleCloudCacheSave();
  } else {
    await saveLocalRecord(db, updatedPhoto);
    const idx = photos.findIndex((p) => p.id === updatedPhoto.id);
    if (idx >= 0) photos[idx] = updatedPhoto;
  }
}

async function persistBatchTransform(ids, transform) {
  const idSet = new Set(ids);
  const changes = [];

  if (cloudMode) {
    const dirty = [];
    for (let i = 0; i < photos.length; i++) {
      const p = photos[i];
      if (!idSet.has(p.id)) continue;
      const next = transform(p);
      if (next && !equalTags(p.tags || [], next.tags || [])) {
        changes.push({ id: p.id, before: [...(p.tags || [])], after: [...(next.tags || [])] });
        photos[i] = next;
        dirty.push(next);
      }
    }
    if (dirty.length) {
      await batchUpdateFirebasePhotos(dirty);
      scheduleCloudCacheSave();
    }
    return changes;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction('photos', 'readwrite');
    const store = tx.objectStore('photos');
    for (const id of idSet) {
      const req = store.get(id);
      req.onsuccess = () => {
        const p = req.result;
        if (!p) return;
        try {
          const next = transform(p);
          if (next && !equalTags(p.tags || [], next.tags || [])) {
            changes.push({ id, before: [...(p.tags || [])], after: [...(next.tags || [])] });
            store.put(next);
          }
        } catch {
          tx.abort();
        }
      };
    }
    tx.oncomplete = () => resolve(changes);
    tx.onerror = () => reject(tx.error || new Error('資料儲存失敗'));
    tx.onabort = () => reject(tx.error || new Error('整批修改已取消'));
  });
}

async function deletePhotoRecord(photo) {
  if (cloudMode) {
    await deleteFirebasePhoto(photo);
    photos = photos.filter((p) => p.id !== photo.id);
    scheduleCloudCacheSave();
  } else {
    await removeLocalRecord(db, photo.id);
    photos = photos.filter((p) => p.id !== photo.id);
  }
}

async function getAiImageBlobForPhoto(photo) {
  if (!cloudMode) {
    const b = await getLocalBlob(db, photo.id);
    return b ? b.thumb || b.original : null;
  }
  const cached = await getCachedThumb(db, photo.id);
  if (cached) return cached;

  const fsThumb = await getFirebaseAiThumbBlob(photo.id).catch(() => null);
  if (fsThumb) {
    putCachedThumb(db, photo.id, fsThumb).catch(() => {});
    return fsThumb;
  }

  if (photo.thumbUrl || photo.origUrl) {
    const res = await fetch(photo.thumbUrl || photo.origUrl);
    if (res.ok) {
      const b = await res.blob();
      putCachedThumb(db, photo.id, b).catch(() => {});
      return b;
    }
  }
  return null;
}

async function syncSettingsToCloud() {
  if (!cloudMode || !getCurrentUser()) return false;
  await saveFirebaseConfig({
    geminiApiKey: settings.geminiApiKey,
    geminiModel: settings.geminiModel,
    aiDelayMs: settings.aiDelayMs,
    aiAutoDescription: settings.aiAutoDescription,
    aiMonthlyBudgetTwd: settings.aiMonthlyBudgetTwd,
    aiUsdToTwd: settings.aiUsdToTwd,
    aiAutoStopAtBudget: Boolean(settings.aiAutoStopAtBudget),
    autoSaveDetail: Boolean(settings.autoSaveDetail),
    customGroups: settings.customGroups || null
  });
  return true;
}

// ---------- Cloud Connection & Auth State UI ----------

function updateCloudUI(syncingText = '') {
  const dot = $('cloudDot');
  const title = $('cloudStatusTitle');
  const desc = $('cloudStatusDesc');
  const banner = $('modeBanner');
  const bannerText = $('modeBannerText');
  const user = getCurrentUser();

  if (syncingText) {
    dot.className = 'status-dot syncing';
    title.textContent = syncingText;
    return;
  }

  if (cloudMode && user) {
    const label = user.email || user.displayName || '已登入 Google';
    dot.className = 'status-dot connected';
    title.textContent = '已登入 · 永久保持同步';
    desc.textContent = `帳號：${label}。手機與電腦開啟即自動同步，圖片走 CDN 秒開。`;
    $('connectCloudBtn').hidden = true;
    $('syncCloudBtn').hidden = false;
    $('disconnectCloudBtn').hidden = false;
    banner.className = 'mode-banner cloud-active';
    banner.hidden = true;
    bannerText.textContent = `☁ Firebase 雲端極速同步中（${label}）· 永久保持登入`;
    $('bannerConnectBtn').hidden = true;
    $('bannerMigrateBtn').hidden = false;
    $('settingsAccountText').textContent = `已登入 Firebase 雲端：${label}（永久保持登入）`;
    $('settingsLoginBtn').hidden = true;
    $('settingsLogoutBtn').hidden = false;
    $('migrateStatus').textContent = '已登入 Firebase，點擊下方按鈕即可把 Google Drive 的照片搬家過來。';
  } else {
    dot.className = 'status-dot';
    title.textContent = '目前：本機模式';
    desc.textContent = '登入 Google 帳號即可啟用 Firebase 永久登入、跨裝置即時同步與 CDN 極速看圖。';
    $('connectCloudBtn').hidden = false;
    $('syncCloudBtn').hidden = true;
    $('disconnectCloudBtn').hidden = true;
    banner.className = 'mode-banner';
    banner.hidden = false;
    bannerText.textContent = '尚未登入雲端：點右側「Google 登入」即可啟用永久保持登入，手機與電腦跨裝置同步。';
    $('bannerConnectBtn').hidden = false;
    $('bannerMigrateBtn').hidden = true;
    $('settingsAccountText').textContent = '目前未登入雲端（本機模式）。';
    $('settingsLoginBtn').hidden = false;
    $('settingsLogoutBtn').hidden = true;
    $('migrateStatus').textContent = '請先登入 Google 帳號（Firebase），再執行 Google Drive 搬家。';
  }
}

async function syncFirebaseConfigAfterLogin() {
  try {
    const cloudCfg = await loadFirebaseConfig();
    let pulled = false;
    let needsPush = false;
    const next = { ...settings };

    if (cloudCfg) {
      if (cloudCfg.geminiApiKey && !next.geminiApiKey) {
        next.geminiApiKey = cloudCfg.geminiApiKey;
        pulled = true;
      }
      if (pulled) {
        next.geminiModel = normalizeGeminiModel(cloudCfg.geminiModel || next.geminiModel);
      } else {
        next.geminiModel = normalizeGeminiModel(next.geminiModel);
      }
      if (cloudCfg.aiDelayMs && pulled) next.aiDelayMs = Number(cloudCfg.aiDelayMs) || next.aiDelayMs;
      if (cloudCfg.aiAutoDescription !== undefined && pulled) next.aiAutoDescription = cloudCfg.aiAutoDescription;
      if (cloudCfg.aiMonthlyBudgetTwd !== undefined) next.aiMonthlyBudgetTwd = Math.max(0, Number(cloudCfg.aiMonthlyBudgetTwd) || 0);
      if (cloudCfg.aiUsdToTwd !== undefined) next.aiUsdToTwd = Math.max(1, Number(cloudCfg.aiUsdToTwd) || 32.5);
      if (cloudCfg.aiAutoStopAtBudget !== undefined) next.aiAutoStopAtBudget = Boolean(cloudCfg.aiAutoStopAtBudget);
      if (cloudCfg.autoSaveDetail !== undefined) next.autoSaveDetail = Boolean(cloudCfg.autoSaveDetail);
      if (cloudCfg.customGroups && typeof cloudCfg.customGroups === 'object') {
        next.customGroups = normalizeGroups(cloudCfg.customGroups);
      } else if (next.customGroups) {
        needsPush = true;
      }
      if (next.geminiApiKey && !cloudCfg.geminiApiKey) needsPush = true;
    } else if (next.geminiApiKey || next.customGroups) {
      needsPush = true;
    }

    settings = saveSettings(next);
    syncAutoSaveUI();
    renderQuotaUI();

    if (needsPush) {
      await syncSettingsToCloud();
      return 'pushed';
    }
    return pulled ? 'pulled' : 'none';
  } catch {}
  return 'none';
}

async function loadCloudGallery(showToast = false) {
  const user = getCurrentUser();
  if (!user) return;
  let showedCache = false;
  if (db) {
    const cached = await getCachedCloudPhotos(db, user.uid);
    if (cached && Array.isArray(cached.photos) && cached.photos.length) {
      photos = cached.photos;
      cloudMode = true;
      selected.clear();
      pageLimit = 60;
      if ($('sort').value === 'random') reshuffleOrder();
      updateCloudUI('已秒開本機快取，背景同步最新中…');
      renderQuotaUI();
      renderFilters();
      render();
      updateStorageLine();
      showedCache = true;
    }
  }
  if (!showedCache) updateCloudUI('載入雲端圖庫中…');
  try {
    const [loadedPhotos, cfgState] = await Promise.all([
      loadAllFirebasePhotos(),
      syncFirebaseConfigAfterLogin(),
      syncFirebaseAiUsage()
    ]);
    photos = loadedPhotos;
    cloudMode = true;
    if (db) putCachedCloudPhotos(db, user.uid, loadedPhotos).catch(() => {});
    selected.clear();
    if (!showedCache) pageLimit = 60;
    if ($('sort').value === 'random' && !showedCache) reshuffleOrder();
    updateCloudUI();
    renderQuotaUI();
    renderFilters();
    render();
    updateStorageLine();
    if (settings.geminiApiKey) {
      ensureLiveGeminiModels(settings.geminiApiKey, { silent: true }).catch(() => {});
    }
    if (cfgState === 'pulled') {
      toast(`歡迎回來！已同步 ${photos.length} 張收藏、標準分類與 Gemini API Key！`);
    } else if (showToast) {
      toast(`已同步雲端圖庫，共 ${photos.length} 張收藏。`);
    }
  } catch (e) {
    if (!showedCache) {
      cloudMode = false;
      updateCloudUI();
    } else {
      updateCloudUI();
    }
    toast(errorText(e), 7000);
  }
}

async function handleGoogleLogin() {
  if (busy) return;
  busy = true;
  updateCloudUI('Google 登入中…');
  try {
    const user = await signInWithGoogle();
    if (user) {
      await loadCloudGallery(true);
    }
  } catch (e) {
    updateCloudUI();
    toast(errorText(e), 6500);
  } finally {
    busy = false;
  }
}

async function handleGoogleLogout() {
  if (busy) return;
  try {
    await flushPendingUsageToCloud().catch(() => {});
    await signOutFirebase();
    cloudMode = false;
    selected.clear();
    monthlyUsage = loadLocalAiUsage(getCurrentMonthKey());
    renderQuotaUI();
    updateCloudUI();
    await reload();
    toast('已登出並切換回本機模式');
  } catch (e) {
    toast(errorText(e));
  }
}

async function reload() {
  const user = getCurrentUser();
  if (cloudMode && user) {
    photos = await loadAllFirebasePhotos();
    if (db) putCachedCloudPhotos(db, user.uid, photos).catch(() => {});
  } else {
    photos = await getAllLocalPhotos(db);
  }
  renderFilters();
  render();
  updateStorageLine();
}

function updateStorageLine() {
  const totalBytes = photos.reduce((a, p) => a + (Number(p.size) || 0), 0);
  const modeLabel = cloudMode ? '☁ Firebase 私人雲端圖庫' : '本機瀏覽器圖庫';
  $('storage').textContent = `${modeLabel} ${photos.length} 張 · 原圖總計 ${sizeText(totalBytes)}`;
}

// ---------- Tag Panels, Exclude Mode & Filtering ----------

function getTagCounts() {
  const counts = new Map();
  for (const p of photos) {
    for (const tag of p.tags || []) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return counts;
}

function customTagList() {
  const stdSet = getStandardTagSet();
  const counts = getTagCounts();
  return [...counts.entries()]
    .filter(([t]) => !stdSet.has(t))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant'))
    .map(([t]) => t);
}

function syncExcludeModeUI() {
  const btn = $('excludeModeBtn');
  btn.classList.toggle('active', excludeMode);
  btn.setAttribute('aria-pressed', String(excludeMode));
  btn.textContent = excludeMode ? '🚫 排除模式：開（點標籤排除）' : '🚫 排除模式：關';
  $('filterPanel').classList.toggle('exclude-mode', excludeMode);
}

function toggleExcludeTag(tag) {
  if (excluded.has(tag)) {
    excluded.delete(tag);
  } else {
    active.delete(tag);
    excluded.add(tag);
  }
  pageLimit = 60;
  renderFilters();
  render();
}

function createChipButton(tag, set, count, target, isFilter) {
  const b = document.createElement('button');
  b.type = 'button';
  const isEx = isFilter && excluded.has(tag);
  const isOn = !isEx && set.has(tag);
  b.className =
    'chip' +
    (isOn ? ' on' : '') +
    (isEx ? ' excluded' : '') +
    (isFilter && count === 0 && !isOn && !isEx ? ' zero' : '');
  b.setAttribute('aria-pressed', String(isOn || isEx));
  if (isFilter) {
    b.title = isEx ? `點此取消排除「${tag}」` : `左鍵篩選／右鍵排除「${tag}」`;
  }
  const labelText = isEx ? `−${tag}` : tag;
  if (isFilter && count > 0) {
    b.innerHTML = `${esc(labelText)}<span class="chip-count">${count}</span>`;
  } else {
    b.textContent = labelText;
  }

  b.onclick = () => {
    if (isFilter) {
      if (excludeMode) {
        toggleExcludeTag(tag);
        return;
      }
      if (excluded.has(tag)) {
        excluded.delete(tag);
      } else {
        set.has(tag) ? set.delete(tag) : set.add(tag);
      }
      tagPanel(target, set, isFilter);
      pageLimit = 60;
      render();
      return;
    }

    set.has(tag) ? set.delete(tag) : set.add(tag);
    tagPanel(target, set, isFilter);
    if (target === 'editTags') {
      scheduleAutoSave(true);
    }
  };

  if (isFilter) {
    b.oncontextmenu = (e) => {
      e.preventDefault();
      toggleExcludeTag(tag);
    };
  }
  return b;
}

function tagPanel(target, set, isFilter = false) {
  const wrap = $(target);
  wrap.innerHTML = '';
  const groups = getGroups();
  const stdSet = getStandardTagSet();
  const counts = getTagCounts();

  // 1. Standard customizable tag groups always visible on top
  for (const [name, tags] of Object.entries(groups)) {
    const row = document.createElement('div');
    row.className = 'filter-group';
    const label = document.createElement('span');
    label.textContent = name;
    row.append(label);
    const chips = document.createElement('div');
    chips.className = 'chips';
    for (const tag of tags) {
      chips.append(createChipButton(tag, set, counts.get(tag) || 0, target, isFilter));
    }
    row.append(chips);
    wrap.append(row);
  }

  // 2. Collect all custom tags (from gallery + currently selected/excluded), sorted by frequency
  const customSet = new Set(customTagList());
  for (const t of set) {
    if (!stdSet.has(t)) customSet.add(t);
  }
  if (isFilter) {
    for (const t of excluded) {
      if (!stdSet.has(t)) customSet.add(t);
    }
  }
  const allCustom = [...customSet].sort(
    (a, b) => (counts.get(b) || 0) - (counts.get(a) || 0) || a.localeCompare(b, 'zh-Hant')
  );
  if (!allCustom.length) return;

  // 3. Always show currently-selected/excluded custom tags cleanly in their own compact row
  const activeCustom = allCustom.filter((t) => set.has(t) || (isFilter && excluded.has(t)));
  if (activeCustom.length) {
    const selRow = document.createElement('div');
    selRow.className = 'filter-group';
    const label = document.createElement('span');
    label.textContent = '已選自訂';
    selRow.append(label);
    const chips = document.createElement('div');
    chips.className = 'chips';
    for (const tag of activeCustom) {
      chips.append(createChipButton(tag, set, counts.get(tag) || 0, target, isFilter));
    }
    selRow.append(chips);
    wrap.append(selRow);
  }

  // 4. Collapsible & searchable drawer for all other custom tags
  const state = customDrawerState.get(target) || { open: false, query: '', showAll: false };
  customDrawerState.set(target, state);

  const drawer = document.createElement('details');
  drawer.className = 'custom-tags-drawer';
  if (state.open) drawer.open = true;
  drawer.addEventListener('toggle', () => {
    state.open = drawer.open;
  });

  const summary = document.createElement('summary');
  summary.textContent = `▸ 其他自訂標籤（共 ${allCustom.length} 個，依常用排序 · 點此展開搜尋）`;
  drawer.append(summary);

  const body = document.createElement('div');
  body.className = 'custom-tags-body';

  const controls = document.createElement('div');
  controls.className = 'custom-tag-controls';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'custom-tag-search';
  searchInput.placeholder = '快速搜尋自訂標籤…';
  searchInput.value = state.query;

  const infoSpan = document.createElement('span');
  infoSpan.className = 'status';
  controls.append(searchInput, infoSpan);
  body.append(controls);

  const chipsWrap = document.createElement('div');
  chipsWrap.className = 'chips custom-chips-scroll';
  body.append(chipsWrap);

  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.className = 'chip';
  moreBtn.style.marginTop = '8px';
  body.append(moreBtn);

  const renderCustomChips = () => {
    const q = state.query.trim().toLowerCase();
    const filtered = q ? allCustom.filter((t) => t.toLowerCase().includes(q)) : allCustom;
    const limit = q || state.showAll ? filtered.length : 24;
    chipsWrap.innerHTML = '';

    if (!filtered.length) {
      infoSpan.textContent = '找不到符合的自訂標籤';
      moreBtn.hidden = true;
      return;
    }

    for (const tag of filtered.slice(0, limit)) {
      chipsWrap.append(createChipButton(tag, set, counts.get(tag) || 0, target, isFilter));
    }

    if (q) {
      infoSpan.textContent = `找到 ${filtered.length} 個`;
      moreBtn.hidden = true;
    } else if (filtered.length > limit) {
      infoSpan.textContent = `顯示最常用前 ${limit} / ${filtered.length} 個`;
      moreBtn.hidden = false;
      moreBtn.textContent = `顯示全部 ${filtered.length} 個自訂標籤`;
    } else {
      infoSpan.textContent = `共 ${filtered.length} 個自訂標籤`;
      moreBtn.hidden = true;
    }
  };

  searchInput.addEventListener('input', () => {
    state.query = searchInput.value;
    renderCustomChips();
  });

  moreBtn.onclick = () => {
    state.showAll = true;
    renderCustomChips();
  };

  renderCustomChips();
  drawer.append(body);
  wrap.append(drawer);
}

function renderFilters() {
  tagPanel('filters', active, true);
}

function renderActiveFilterPills() {
  const wrap = $('activeFilters');
  wrap.innerHTML = '';
  for (const tag of active) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip removable';
    b.textContent = `${tag} ×`;
    b.title = `移除「${tag}」篩選`;
    b.onclick = () => {
      active.delete(tag);
      pageLimit = 60;
      renderFilters();
      render();
    };
    wrap.append(b);
  }
  for (const tag of excluded) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip removable exclude-pill';
    b.textContent = `排除：${tag} ×`;
    b.title = `取消排除「${tag}」`;
    b.onclick = () => {
      excluded.delete(tag);
      pageLimit = 60;
      renderFilters();
      render();
    };
    wrap.append(b);
  }
}

function matchesAspect(p, aspect) {
  if (!aspect) return true;
  const w = Number(p.width) || 0;
  const h = Number(p.height) || 0;
  if (!w || !h) return false;
  if (aspect === 'portrait') return h > w * 1.08;
  if (aspect === 'landscape') return w > h * 1.08;
  if (aspect === 'square') return Math.abs(w - h) <= Math.max(w, h) * 0.08;
  return true;
}

function matching() {
  const q = $('search').value.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const srcFilter = $('sourceFilter').value;
  const aspectFilter = $('aspectFilter').value;
  const matchMode = $('match').value;
  const sortMode = $('sort').value;

  if (sortMode === 'random' && randomWeights.size < photos.length) {
    for (const p of photos) {
      if (!randomWeights.has(p.id)) randomWeights.set(p.id, Math.random());
    }
  }

  return photos
    .filter((p) => {
      if (view === 'favorites' && !p.favorite) return false;
      if (view === 'untagged' && p.tags && p.tags.length) return false;
      if (srcFilter && p.source !== srcFilter) return false;
      if (!matchesAspect(p, aspectFilter)) return false;
      const pTags = p.tags || [];
      if (excluded.size && [...excluded].some((t) => pTags.includes(t))) return false;
      if (words.length) {
        const text = [p.title, p.description, ...pTags, p.source].join(' ').toLowerCase();
        if (!words.every((w) => text.includes(w))) return false;
      }
      if (!active.size) return true;
      return matchMode === 'all'
        ? [...active].every((t) => pTags.includes(t))
        : [...active].some((t) => pTags.includes(t));
    })
    .sort((a, b) => {
      if (sortMode === 'random') {
        return (randomWeights.get(a.id) ?? 0) - (randomWeights.get(b.id) ?? 0);
      }
      if (sortMode === 'name') return String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hant');
      if (sortMode === 'old') return (a.createdAt || 0) - (b.createdAt || 0);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
}

// ---------- Gallery Rendering ----------

function resetLocalThumbObserver() {
  if (localThumbObserver) localThumbObserver.disconnect();
  localThumbObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const card = entry.target;
        localThumbObserver.unobserve(card);
        const photoId = card.dataset.photoId;
        const ver = Number(card.dataset.ver);
        getLocalBlob(db, photoId)
          .then((b) => {
            if (ver !== renderVersion || !b) return;
            const url = URL.createObjectURL(b.thumb || b.original);
            cardUrls.push(url);
            const img = card.querySelector('img');
            const btn = card.querySelector('.photo-button');
            if (img) {
              img.onload = () => {
                img.classList.add('loaded');
                if (btn) btn.classList.remove('loading');
              };
              img.src = url;
            }
          })
          .catch(() => {});
      }
    },
    { rootMargin: '260px 0px' }
  );
}

function syncAtelierThemeUI() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'darkroom';
  const sideBtn = $('sideThemeBtn');
  if (sideBtn) {
    sideBtn.textContent = isDark ? '☀️' : '🌙';
    sideBtn.title = isDark ? '目前：深夜暗房畫廊（點此切換日間美術館）' : '目前：日間美術館（點此切換深夜暗房）';
  }
  const topBtn = $('themeToggleBtn');
  if (topBtn) {
    topBtn.textContent = isDark ? '☀️ 日間' : '🌙 暗房';
  }
  const meta = $('atelierThemeMeta');
  if (meta) meta.setAttribute('content', isDark ? '#0b100e' : '#f4efe6');
}

function applyAtelierTheme(theme, persist = true) {
  const safe = theme === 'darkroom' ? 'darkroom' : 'atelier-light';
  document.documentElement.setAttribute('data-theme', safe);
  if (persist) {
    try {
      localStorage.setItem('nature_atelier_theme_v1', safe);
    } catch (_) {}
  }
  syncAtelierThemeUI();
}

function syncDensityUI() {
  const mode = settings.galleryDensity || 'masonry';
  const grid = $('grid');
  if (grid) {
    grid.classList.toggle('masonry-wall', mode === 'masonry');
    grid.classList.toggle('pure-wall', mode === 'pure');
  }
  const btn = $('densityToggleBtn');
  if (btn) {
    btn.classList.toggle('density-on', mode !== 'normal');
    btn.textContent =
      mode === 'masonry' ? '🏛️ 瀑布流' : mode === 'pure' ? '🖼️ 純圖牆' : '▦ 詳細卡片';
  }
}

function updateHeroVisibility() {
  const hero = $('heroSection');
  if (!hero) return;
  hero.hidden = cloudMode || photos.length > 0;
}

function updateNavCounters() {
  $('nAll').textContent = photos.length;
  $('nFav').textContent = photos.filter((p) => p.favorite).length;
  $('nUntagged').textContent = photos.filter((p) => !p.tags || !p.tags.length).length;
}

function updateMoreButton() {
  const total = renderedList.length;
  const remaining = total - renderedCount;
  $('moreBtn').hidden = remaining <= 0;
  if (remaining > 0) {
    $('moreBtn').textContent = `載入更多（已顯示 ${renderedCount} / ${total} 張）`;
  }
}

function buildPhotoCard(p, ver) {
  const pTags = p.tags || [];
  const card = document.createElement('article');
  card.className = 'card' + (selected.has(p.id) ? ' selected' : '');
  card.dataset.photoId = p.id;
  card.dataset.ver = String(ver);
  const ratioStyle =
    p.width && p.height
      ? ` style="--card-ratio:${Math.max(0.5, Math.min(2.2, p.width / p.height)).toFixed(3)}"`
      : '';
  card.innerHTML =
    `<button class="photo-button loading"${ratioStyle} aria-label="查看 ${esc(p.title)}"><img alt="${esc(p.title)}" loading="lazy" decoding="async"></button>` +
    `<button class="card-fav" aria-label="${p.favorite ? '取消收藏' : '加入收藏'}">${p.favorite ? '♥' : '♡'}</button>` +
    (selecting
      ? `<input type="checkbox" class="select-box" aria-label="選取 ${esc(p.title)}" ${selected.has(p.id) ? 'checked' : ''}>`
      : '') +
    `<div class="card-body">
      <div class="card-source"><span>${esc(p.source || '其他')}</span><span>${p.width ? `${p.width}×${p.height}` : ''}</span></div>
      <p class="card-title">${esc(p.title)}</p>
      <div class="chips">${
        pTags
          .slice(0, 4)
          .map((t) => `<span class="chip tag">${esc(t)}</span>`)
          .join('') +
        (pTags.length > 4 ? `<span class="chip tag">+${pTags.length - 4}</span>` : '') +
        (!pTags.length ? '<span class="chip tag">待分類</span>' : '')
      }</div>
    </div>`;

  const img = card.querySelector('img');
  const photoBtn = card.querySelector('.photo-button');
  const favBtn = card.querySelector('.card-fav');

  if (cloudMode && (p.thumbUrl || p.origUrl)) {
    let triedFallback = false;
    img.onload = () => {
      if (!p.width && img.naturalWidth && img.naturalHeight) {
        photoBtn.style.setProperty(
          '--card-ratio',
          Math.max(0.5, Math.min(2.2, img.naturalWidth / img.naturalHeight)).toFixed(3)
        );
      }
      img.classList.add('loaded');
      photoBtn.classList.remove('loading', 'img-err');
    };
    img.onerror = () => {
      if (!triedFallback && p.origUrl && img.src !== p.origUrl) {
        triedFallback = true;
        img.src = p.origUrl;
      } else {
        photoBtn.classList.remove('loading');
        photoBtn.classList.add('img-err');
      }
    };
    img.src = p.thumbUrl || p.origUrl;
  } else {
    localThumbObserver.observe(card);
  }

  const toggleSelect = () => {
    const isNowSel = !selected.has(p.id);
    if (isNowSel) selected.add(p.id);
    else selected.delete(p.id);
    card.classList.toggle('selected', isNowSel);
    const box = card.querySelector('.select-box');
    if (box) box.checked = isNowSel;
    $('selectedCount').textContent = `已選 ${selected.size} 張`;
  };
  photoBtn.onclick = () => (selecting ? toggleSelect() : openDetail(p.id));
  if (selecting) card.querySelector('.select-box').onchange = toggleSelect;

  favBtn.onclick = async () => {
    const curPhoto = photos.find((x) => x.id === p.id) || p;
    const nextFav = !curPhoto.favorite;
    favBtn.textContent = nextFav ? '♥' : '♡';
    favBtn.setAttribute('aria-label', nextFav ? '取消收藏' : '加入收藏');
    try {
      await persistPhotoUpdate({ ...curPhoto, favorite: nextFav });
      updateNavCounters();
      if (view === 'favorites' && !nextFav) {
        card.remove();
        renderedList = renderedList.filter((x) => x.id !== p.id);
        renderedCount = Math.max(0, renderedCount - 1);
        $('galleryHeading').innerHTML = `我的收藏 <small>${renderedList.length} 張</small>`;
        if (!renderedList.length) render();
      }
    } catch (e) {
      favBtn.textContent = curPhoto.favorite ? '♥' : '♡';
      toast('收藏失敗：' + errorText(e));
    }
  };

  return card;
}

function appendNextPage(batchSize = 60) {
  if (renderedCount >= renderedList.length) return;
  const grid = $('grid');
  const nextEnd = Math.min(renderedList.length, renderedCount + batchSize);
  const frag = document.createDocumentFragment();
  for (let i = renderedCount; i < nextEnd; i++) {
    frag.append(buildPhotoCard(renderedList[i], renderVersion));
  }
  grid.append(frag);
  renderedCount = nextEnd;
  pageLimit = Math.max(pageLimit, renderedCount);
  updateMoreButton();
}

function setupInfiniteScroll() {
  if (infiniteScrollObserver) infiniteScrollObserver.disconnect();
  const sentinel = $('moreWrap');
  if (!sentinel || typeof IntersectionObserver === 'undefined') return;
  infiniteScrollObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && renderedCount < renderedList.length) {
          appendNextPage(60);
        }
      }
    },
    { rootMargin: '420px 0px' }
  );
  infiniteScrollObserver.observe(sentinel);
}

function render() {
  const ver = ++renderVersion;
  cardUrls.forEach(URL.revokeObjectURL);
  cardUrls = [];
  if (!cloudMode) resetLocalThumbObserver();
  else if (localThumbObserver) localThumbObserver.disconnect();

  updateHeroVisibility();
  syncDensityUI();

  const list = matching();
  renderedList = list;
  renderedCount = 0;
  updateNavCounters();

  const headingMap = { all: '所有圖片', favorites: '我的收藏', untagged: '待分類圖片' };
  $('galleryHeading').innerHTML = `${headingMap[view]} <small>${list.length} 張</small>`;
  renderActiveFilterPills();

  const summaryEl = $('filterSummary');
  if (active.size && excluded.size) {
    summaryEl.textContent = `包含 ${active.size} · 排除 ${excluded.size}`;
    summaryEl.classList.remove('is-default');
  } else if (active.size) {
    summaryEl.textContent = `已選 ${active.size} 個`;
    summaryEl.classList.remove('is-default');
  } else if (excluded.size) {
    summaryEl.textContent = `排除 ${excluded.size} 個`;
    summaryEl.classList.remove('is-default');
  } else {
    summaryEl.textContent = '點選標籤，自由組合（右鍵可排除）';
    summaryEl.classList.add('is-default');
  }

  $('batch').hidden = !selecting;
  $('selectedCount').textContent = `已選 ${selected.size} 張`;
  $('selectMode').textContent = selecting ? '結束選取' : '批次選取';

  const grid = $('grid');
  grid.innerHTML = '';

  if (!list.length) {
    updateMoreButton();
    grid.innerHTML = photos.length
      ? '<div class="empty"><div class="empty-icon">⌕</div><h2>還沒找到符合的圖片</h2><p class="muted">試著減少標籤、取消排除條件，或調整圖片比例篩選。</p></div>'
      : `<div class="empty">
          <div class="empty-icon">❧</div>
          <h2>第一張收藏，從這裡開始</h2>
          <p class="muted">${
            cloudMode
              ? '點「上傳圖片」直接批次上傳，或用「從 Google Drive 搬家」把之前的照片一次匯入！'
              : '先登入 Google 帳號啟用 Firebase 永久雲端同步，就能在手機與電腦一起收藏。'
          }</p>
          <div class="row" style="justify-content:center;margin-top:14px">
            <button class="primary" id="emptyUpload">＋ 上傳圖片</button>
            ${
              cloudMode
                ? '<button id="emptyMigrateBtn">☁ 從 Google Drive 搬家</button>'
                : '<button id="emptyCloudBtn">Google 登入（永久保持）</button>'
            }
          </div>
          <div class="examples">
            <div class="example"><small>分類示例</small>內恰 ＋ 禮服 ＋ 坐著 ＋ 沙發</div>
            <div class="example"><small>分類示例</small>杏目 ＋ 泳裝 ＋ 排除：多人</div>
          </div>
        </div>`;
    if ($('emptyUpload')) $('emptyUpload').onclick = () => openUpload('uploadDirect');
    if ($('emptyCloudBtn')) $('emptyCloudBtn').onclick = handleGoogleLogin;
    if ($('emptyMigrateBtn')) $('emptyMigrateBtn').onclick = () => openUpload('uploadDriveMigrate');
    return;
  }

  appendNextPage(pageLimit);
  setupInfiniteScroll();
}

// ---------- Fast 3-Way Concurrent Upload Flow ----------

function setPendingFiles(files) {
  const all = [...files];
  pendingFiles = all.filter((f) => SUPPORTED_MIMES.has(f.type));
  let gptN = 0;
  let gemN = 0;
  let othN = 0;
  for (const f of pendingFiles) {
    const s = detectSourceFromFilename(f.name);
    if (s === 'GPT') gptN++;
    else if (s === 'Gemini') gemN++;
    else othN++;
  }
  const autoNote = pendingFiles.length ? ` · 檔名偵測：GPT ${gptN}、Gemini ${gemN}${othN ? `、其他 ${othN}` : ''}` : '';
  $('fileCount').textContent =
    `${pendingFiles.length} 張 · ${sizeText(pendingFiles.reduce((n, f) => n + f.size, 0))}` +
    autoNote +
    (all.length > pendingFiles.length ? ` · 已排除 ${all.length - pendingFiles.length} 個非支援格式` : '');
}

function openUpload(tabName = 'uploadDirect') {
  if (!pendingFiles.length) uploadTags = new Set();
  tagPanel('uploadTags', uploadTags);
  $('uploadLog').textContent = '';
  $('uploadBarWrap').hidden = true;
  switchUploadTab(tabName);
  showDialog('uploadDialog');
}

function switchUploadTab(tabName) {
  document.querySelectorAll('#uploadDialog .tabs button').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll('#uploadDialog .tab-panel').forEach((panel) => {
    panel.hidden = panel.id !== `tab-${tabName}`;
  });
}

$('startUpload').onclick = async () => {
  const files = [...pendingFiles];
  const importTags = [...uploadTags];
  const importSource = $('uploadSource').value;
  const importDescription = $('uploadDescription').value;
  const useFolders = $('useFolderTags').checked;

  if (!files.length) return toast('請先選擇圖片');
  if (busy) return;
  busy = true;
  $('startUpload').disabled = true;
  $('uploadBarWrap').hidden = false;
  $('uploadBar').style.width = '0%';

  let ok = 0;
  let skip = 0;
  let fail = 0;
  let processed = 0;
  const known = new Set(photos.map((p) => p.id));
  const errors = [];
  let cursor = 0;
  const concurrency = cloudMode ? 3 : 1;

  const updateProgress = () => {
    $('uploadStatus').textContent = `${cloudMode ? '極速上傳中' : '處理中'} ${processed} / ${files.length}（成功 ${ok}、略過 ${skip}、失敗 ${fail}）`;
    $('uploadBar').style.width = `${Math.round((processed / files.length) * 100)}%`;
  };

  async function worker() {
    while (cursor < files.length) {
      const idx = cursor++;
      const f = files[idx];
      try {
        if (!SUPPORTED_MIMES.has(f.type)) throw new Error('不支援此格式');
        if (!f.size || f.size > 20 * 1024 * 1024) throw new Error('單張上限 20 MB');

        const id = await digest(f);
        if (known.has(id)) {
          skip++;
          continue;
        }
        known.add(id);

        const t = await createThumbnails(f);
        const resolvedSource = importSource === 'auto' ? detectSourceFromFilename(f.name) : importSource;
        let p = {
          id,
          title: f.name,
          tags: tagsOf([...importTags, ...(useFolders ? folderTags(f.webkitRelativePath) : [])]),
          source: resolvedSource,
          description: importDescription,
          favorite: false,
          createdAt: Date.now() + idx,
          width: t.width,
          height: t.height,
          dhash: t.dhash || '',
          size: f.size,
          type: f.type
        };

        if (cloudMode) {
          p = await uploadFirebasePhoto(p, f, t.thumb, t.aiThumbDataUrl);
          putCachedThumb(db, p.id, t.thumb).catch(() => {});
          photos.unshift(p);
        } else {
          await saveLocalRecord(db, p, { original: f, thumb: t.thumb });
        }
        ok++;
      } catch (e) {
        fail++;
        errors.push(`${f.name}：${errorText(e)}`);
      } finally {
        processed++;
        updateProgress();
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, () => worker()));
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
      updateStorageLine();
    }

    $('uploadStatus').textContent = `完成：上傳 ${ok} 張；重複略過 ${skip} 張；失敗 ${fail} 張`;
    $('uploadLog').textContent = errors.join('\n');
    if (!fail) {
      $('files').value = '';
      $('folderFiles').value = '';
      pendingFiles = [];
      $('fileCount').textContent = '';
      toast(`已上傳 ${ok} 張${cloudMode ? '至 Firebase 雲端' : ''}，重複略過 ${skip} 張！`);
    }
  } finally {
    busy = false;
    $('startUpload').disabled = false;
  }
};

// ---------- One-Click Google Drive -> Firebase Migration ----------

$('startDriveMigrateBtn').onclick = async () => {
  if (!cloudMode || !getCurrentUser()) {
    toast('請先登入 Google 帳號（Firebase），才能把照片搬家到雲端。');
    await handleGoogleLogin();
    if (!cloudMode) return;
  }
  if (busy) return;
  busy = true;
  migrateStopRequested = false;
  $('startDriveMigrateBtn').disabled = true;
  $('stopMigrateBtn').hidden = false;
  $('migrateBarWrap').hidden = false;
  $('migrateBar').style.width = '0%';
  $('migrateLog').textContent = '';

  const logs = [];
  let moved = 0;
  let skipped = 0;
  let failed = 0;

  try {
    $('migrateStatus').textContent = '正在連線 Google Drive 讀取原本的圖庫…';
    await driveSignIn(settings.googleClientId, 'auto');
    await driveEnsureWorkspace(settings.driveFolderInput || '內恰的收藏室');

    const [driveIndexed, scanRes] = await Promise.all([
      driveLoadIndex(),
      driveScanImages([], (m) => ($('migrateStatus').textContent = m))
    ]);

    const byDriveId = new Map();
    for (const p of driveIndexed) {
      if (p.driveFileId) byDriveId.set(p.driveFileId, p);
    }
    for (const f of scanRes.added) {
      if (f.driveFileId && !byDriveId.has(f.driveFileId)) {
        byDriveId.set(f.driveFileId, f);
      }
    }
    const candidates = [...byDriveId.values()];
    if (!candidates.length) {
      $('migrateStatus').textContent = 'Google Drive 的「內恰的收藏室」資料夾裡目前沒有圖片。';
      return;
    }

    const knownIds = new Set(photos.map((p) => p.id));
    const knownDriveIds = new Set(photos.map((p) => p.driveFileId).filter(Boolean));
    const knownMd5 = new Set(photos.map((p) => p.md5).filter(Boolean));

    for (let i = 0; i < candidates.length; i++) {
      if (migrateStopRequested) {
        logs.unshift('⏹ 已暫停搬家（已完成的圖片都安全保存在 Firebase，下次會自動略過重複）');
        break;
      }
      const item = candidates[i];
      $('migrateStatus').textContent = `搬家中 ${i + 1} / ${candidates.length}：${item.title}`;
      $('migrateBar').style.width = `${Math.round(((i + 1) / candidates.length) * 100)}%`;

      if (
        knownIds.has(item.id) ||
        (item.driveFileId && knownDriveIds.has(item.driveFileId)) ||
        (item.md5 && knownMd5.has(item.md5))
      ) {
        skipped++;
        continue;
      }

      try {
        const blob = await fetchDriveMediaBlob(item.driveFileId);
        const id = await digest(blob);
        if (knownIds.has(id)) {
          skipped++;
          continue;
        }
        const t = await createThumbnails(blob);
        const record = await uploadFirebasePhoto(
          {
            id,
            driveFileId: item.driveFileId || '',
            md5: item.md5 || '',
            title: String(item.title || '未命名圖片').slice(0, 120),
            tags: tagsOf(item.tags),
            source:
              item.source === 'GPT' || item.source === 'Gemini'
                ? item.source
                : detectSourceFromFilename(item.title, '其他'),
            description: String(item.description || '').slice(0, 2000),
            favorite: item.favorite === true,
            createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
            width: t.width,
            height: t.height,
            dhash: t.dhash || '',
            size: blob.size,
            type: blob.type || item.type || 'image/jpeg'
          },
          blob,
          t.thumb,
          t.aiThumbDataUrl
        );
        putCachedThumb(db, record.id, t.thumb).catch(() => {});
        photos.unshift(record);
        knownIds.add(id);
        if (item.driveFileId) knownDriveIds.add(item.driveFileId);
        if (item.md5) knownMd5.add(item.md5);
        moved++;
        logs.unshift(`✓ 已搬家：${record.title}`);
      } catch (e) {
        failed++;
        logs.unshift(`✗ ${item.title}：${errorText(e)}`);
      }
      $('migrateLog').textContent = logs.slice(0, 50).join('\n');
    }

    renderFilters();
    render();
    updateStorageLine();
    const summary = `搬家完成：成功 ${moved} 張，略過重複 ${skipped} 張，失敗 ${failed} 張。`;
    $('migrateStatus').textContent = summary;
    toast(summary, 6000);
  } catch (e) {
    $('migrateStatus').textContent = '搬家失敗：' + errorText(e);
    toast(errorText(e), 6000);
  } finally {
    busy = false;
    $('startDriveMigrateBtn').disabled = false;
    $('stopMigrateBtn').hidden = true;
  }
};

$('stopMigrateBtn').onclick = () => {
  migrateStopRequested = true;
  $('migrateStatus').textContent = '正在停止搬家…';
};

// ---------- Detail View, Pure Fullscreen Viewer & Instant Auto-Save ----------

function syncAutoSaveUI() {
  const on = Boolean(settings.autoSaveDetail);
  $('autoSaveToggle').checked = on;
  $('autoSaveToggleWrap').classList.toggle('on', on);
  if (!on) $('autoSaveStatus').textContent = '';
}

function setPureView(enabled) {
  const dlg = $('detailDialog');
  dlg.classList.toggle('pure-view', Boolean(enabled));
  dlg.classList.remove('hud-hidden');
  updatePureHud();
}

function isPureView() {
  return $('detailDialog').classList.contains('pure-view');
}

function updatePureHud() {
  if (!current) return;
  const i = detailOrder.indexOf(current.id);
  const posText = `${i + 1} / ${detailOrder.length}`;
  $('purePosition').textContent = posText;
  $('purePrevBtn').disabled = i <= 0;
  $('pureNextBtn').disabled = i < 0 || i >= detailOrder.length - 1;
  $('pureRandomBtn').disabled = detailOrder.length < 2;

  const captionParts = [];
  if (current.tags?.length) captionParts.push(current.tags.slice(0, 4).join(' · '));
  if (current.description) captionParts.push(current.description);
  $('pureCaption').textContent = captionParts.join(' — ') || current.title || '';

  const favBtn = $('pureFavBtn');
  favBtn.textContent = current.favorite ? '♥ 已收藏' : '♡ 收藏';
  favBtn.classList.toggle('fav-on', Boolean(current.favorite));
  refreshDetailFavButton();
}

function refreshDetailFavButton() {
  const btn = $('detailFavBtn');
  if (!btn || !current) return;
  const fav = current.favorite === true;
  btn.textContent = fav ? '♥ 已收藏' : '♡ 收藏';
  btn.classList.toggle('accent', fav);
}

function refreshDetailNavigation() {
  const i = detailOrder.indexOf(current?.id);
  $('detailPosition').textContent = `${i + 1} / ${detailOrder.length}`;
  $('previousPhoto').disabled = i <= 0;
  $('nextPhoto').disabled = i < 0 || i >= detailOrder.length - 1;
  $('saveNext').disabled = i < 0 || i >= detailOrder.length - 1;
  $('applyLastTags').disabled = !lastSavedTags.length;
  updatePureHud();
}

function editedPhoto() {
  return {
    ...current,
    title: $('editTitle').value.trim() || '未命名圖片',
    source: $('editSource').value,
    description: $('editDescription').value,
    tags: tagsOf([...editTags])
  };
}

function detailChanged() {
  if (!current) return false;
  const p = editedPhoto();
  return (
    p.title !== current.title ||
    p.source !== current.source ||
    p.description !== (current.description || '') ||
    !equalTags(p.tags, current.tags || [])
  );
}

function performAutoSaveSnapshot(snapshot) {
  $('autoSaveStatus').textContent = '儲存中…';
  autoSaveInFlight = autoSaveInFlight
    .then(async () => {
      await persistPhotoUpdate(snapshot);
      if (current && current.id === snapshot.id) {
        current = snapshot;
        $('detailMeta').textContent = `${current.source || '其他'} · ${current.width ? `${current.width} × ${current.height} · ` : ''}${sizeText(current.size)}`;
        updatePureHud();
      }
      lastSavedTags = [...snapshot.tags];
      $('applyLastTags').disabled = !lastSavedTags.length;
      renderFilters();
      render();
      if ($('detailDialog').open && settings.autoSaveDetail) {
        $('autoSaveStatus').textContent = '✓ 已自動存檔';
      }
    })
    .catch((e) => {
      $('autoSaveStatus').textContent = '✗ 存檔失敗';
      toast('自動存檔失敗：' + errorText(e));
    });
  return autoSaveInFlight;
}

function scheduleAutoSave(immediate = false) {
  if (!settings.autoSaveDetail || !current || !$('detailDialog').open) return;
  clearTimeout(autoSaveTimer);
  const run = () => {
    if (!current || !detailChanged()) return;
    const snap = editedPhoto();
    performAutoSaveSnapshot(snap);
  };
  if (immediate) {
    run();
  } else {
    $('autoSaveStatus').textContent = '等待存檔…';
    autoSaveTimer = setTimeout(run, 550);
  }
}

async function flushPendingAutoSave() {
  clearTimeout(autoSaveTimer);
  if (settings.autoSaveDetail && current && detailChanged()) {
    await performAutoSaveSnapshot(editedPhoto());
  } else {
    await autoSaveInFlight;
  }
}

function preloadAdjacentOriginals() {
  if (!cloudMode || !current || detailOrder.length < 2) return;
  const idx = detailOrder.indexOf(current.id);
  if (idx < 0) return;
  for (const offset of [1, -1]) {
    const neighborId = detailOrder[idx + offset];
    if (!neighborId) continue;
    const neighbor = photos.find((p) => p.id === neighborId);
    const url = neighbor?.origUrl || neighbor?.thumbUrl;
    if (url) {
      const pre = new Image();
      pre.decoding = 'async';
      pre.src = url;
    }
  }
}

async function openDetail(id, keepOrder = false) {
  const candidate = photos.find((p) => p.id === id);
  if (!candidate) return;
  if (!keepOrder) detailOrder = matching().map((p) => p.id);
  if (!detailOrder.includes(id)) detailOrder = [id, ...detailOrder];
  const version = ++detailLoadVersion;
  resetPureZoom();
  $('savePhoto').disabled = true;
  $('saveNext').disabled = true;
  $('autoSaveStatus').textContent = '';

  current = candidate;
  $('editTitle').value = current.title || '';
  $('editSource').value = current.source || '其他';
  $('editDescription').value = current.description || '';
  $('detailMeta').textContent = `${current.source || '其他'} · ${current.width ? `${current.width} × ${current.height} · ` : ''}${sizeText(current.size)}`;
  editTags = new Set(current.tags || []);
  tagPanel('editTags', editTags);
  refreshDetailNavigation();
  if (!$('detailDialog').open) showDialog('detailDialog');

  try {
    if (cloudMode && (candidate.origUrl || candidate.thumbUrl)) {
      if (detailUrl) {
        URL.revokeObjectURL(detailUrl);
        detailUrl = null;
      }
      $('detailImage').src = candidate.thumbUrl || candidate.origUrl;
      if (candidate.origUrl && candidate.origUrl !== candidate.thumbUrl) {
        const hi = new Image();
        hi.onload = () => {
          if (version === detailLoadVersion) {
            $('detailImage').src = candidate.origUrl;
          }
        };
        hi.src = candidate.origUrl;
      }
      preloadAdjacentOriginals();
    } else {
      const b = await getLocalBlob(db, candidate.id);
      if (version !== detailLoadVersion) return;
      if (!b) throw new Error('原圖不存在');
      if (detailUrl) URL.revokeObjectURL(detailUrl);
      detailUrl = URL.createObjectURL(b.original);
      $('detailImage').src = detailUrl;
    }
  } catch (e) {
    toast(errorText(e));
  } finally {
    if (version === detailLoadVersion) {
      $('savePhoto').disabled = false;
      if (current) refreshDetailNavigation();
    }
  }
}

async function goDetail(direction) {
  if (busy || !current) return;
  const i = detailOrder.indexOf(current.id);
  const id = detailOrder[i + direction];
  if (!id) return;
  if (settings.autoSaveDetail) {
    await flushPendingAutoSave();
  } else if (detailChanged() && !confirm('這張有尚未儲存的修改，要放棄並切換圖片嗎？')) {
    return;
  }
  await openDetail(id, true);
}

async function goRandomDetail() {
  if (busy || !current || detailOrder.length < 2) return;
  if (settings.autoSaveDetail) {
    await flushPendingAutoSave();
  } else if (detailChanged() && !confirm('這張有尚未儲存的修改，要放棄並切換圖片嗎？')) {
    return;
  }
  const curIdx = detailOrder.indexOf(current.id);
  let nextIdx = curIdx;
  while (nextIdx === curIdx) {
    nextIdx = Math.floor(Math.random() * detailOrder.length);
  }
  await openDetail(detailOrder[nextIdx], true);
}

async function saveDetail(next) {
  if (!current || busy) return;
  clearTimeout(autoSaveTimer);
  const p = editedPhoto();
  const nextId = detailOrder[detailOrder.indexOf(current.id) + 1];
  busy = true;
  $('savePhoto').disabled = true;
  $('saveNext').disabled = true;
  try {
    await persistPhotoUpdate(p);
    current = p;
    lastSavedTags = [...p.tags];
    renderFilters();
    render();
    if (next && nextId && photos.some((x) => x.id === nextId)) {
      await openDetail(nextId, true);
      toast('已儲存，繼續整理下一張', 2400);
    } else {
      setPureView(false);
      $('detailDialog').close();
      toast('標籤已儲存', 2400);
    }
  } catch (e) {
    toast(errorText(e));
  } finally {
    busy = false;
    $('savePhoto').disabled = false;
    if (current) refreshDetailNavigation();
  }
}

async function downloadSinglePhoto(photo) {
  if (!photo) return;
  if (cloudMode && photo.origUrl) {
    try {
      const res = await fetch(photo.origUrl);
      if (res.ok) {
        downloadBlob(await res.blob(), photo.title || 'nature-image.png');
        return;
      }
    } catch {}
    window.open(photo.origUrl, '_blank', 'noopener');
    return;
  }
  const b = await getLocalBlob(db, photo.id);
  if (!b?.original) throw new Error('找不到原圖');
  downloadBlob(b.original, photo.title || 'nature-image.png');
}

// Single-image AI Auto-Tag
$('aiSingleBtn').onclick = async () => {
  if (!current || busy) return;
  if (!settings.geminiApiKey) {
    toast('請先在「⚙ 設定」填入 Gemini API Key');
    openSettingsDialog();
    return;
  }
  busy = true;
  $('aiSingleBtn').disabled = true;
  const prevText = $('aiSingleBtn').textContent;
  $('aiSingleBtn').textContent = '✨ 分析中…';
  try {
    const thumb = await getAiImageBlobForPhoto(current);
    if (!thumb) throw new Error('無法取得圖片內容');
    const res = await analyzeImageWithGemini({
      blob: thumb,
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
      groups: getGroups(),
      customTags: customTagList(),
      allowNewTags: false
    });
    if (res.usage) recordAiUsage(res.usage, true);
    res.tags.forEach((t) => editTags.add(t));
    tagPanel('editTags', editTags);
    if (settings.aiAutoDescription && res.description && !$('editDescription').value.trim()) {
      $('editDescription').value = res.description;
    }
    if (settings.autoSaveDetail) {
      scheduleAutoSave(true);
      toast(`✨ AI 辨識完成：加入 ${res.tags.length} 個標籤並已自動存檔！`);
    } else {
      toast(`✨ AI 辨識完成：加入 ${res.tags.length} 個標籤，請確認後儲存！`);
    }
  } catch (e) {
    toast(errorText(e), 6000);
  } finally {
    busy = false;
    $('aiSingleBtn').disabled = false;
    $('aiSingleBtn').textContent = prevText;
  }
};

// Pure viewer Zoom, Pan, Slideshow & Native Web Share
function applyPureZoomTransform() {
  const img = $('detailImage');
  const wrap = $('detailImageWrap');
  const btn = $('pureZoomBtn');
  if (!img || !wrap) return;
  if (pureZoomScale <= 1) {
    pureZoomScale = 1;
    purePanX = 0;
    purePanY = 0;
    img.style.transform = '';
    wrap.classList.remove('is-zoomed', 'is-dragging');
    if (btn) {
      btn.classList.remove('zoom-on');
      btn.textContent = '🔍 放大';
    }
  } else {
    img.style.transform = `translate3d(${purePanX}px, ${purePanY}px, 0) scale(${pureZoomScale})`;
    wrap.classList.add('is-zoomed');
    if (btn) {
      btn.classList.add('zoom-on');
      btn.textContent = '🔍 還原';
    }
  }
}

function resetPureZoom() {
  pureZoomScale = 1;
  purePanX = 0;
  purePanY = 0;
  pureDragging = false;
  pureDragMoved = false;
  applyPureZoomTransform();
}

function togglePureZoom() {
  if (!isPureView()) return;
  if (pureZoomScale > 1) {
    resetPureZoom();
  } else {
    pureZoomScale = 2.2;
    purePanX = 0;
    purePanY = 0;
    applyPureZoomTransform();
  }
}

function stopSlideshow() {
  if (slideshowTimer) {
    clearInterval(slideshowTimer);
    slideshowTimer = null;
  }
  const btn = $('pureSlideshowBtn');
  if (btn) {
    btn.classList.remove('slide-on');
    btn.textContent = '▶ 輪播';
  }
}

function startSlideshow() {
  stopSlideshow();
  if (!isPureView() || detailOrder.length < 2) {
    toast('至少需要 2 張圖片才能輪播', 2000);
    return;
  }
  const sec = Math.max(2, Number($('pureSlideshowSec')?.value) || 5);
  const btn = $('pureSlideshowBtn');
  if (btn) {
    btn.classList.add('slide-on');
    btn.textContent = '⏸ 暫停';
  }
  toast(`▶ 開始自動輪播（每 ${sec} 秒切換）`, 2000);
  slideshowTimer = setInterval(() => {
    if (!$('detailDialog').open || !isPureView() || busy || pureZoomScale > 1) return;
    if ($('sort')?.value === 'random') {
      goRandomDetail();
    } else {
      const idx = detailOrder.indexOf(current?.id);
      if (idx >= 0 && idx < detailOrder.length - 1) goDetail(1);
      else if (detailOrder.length > 0) openDetail(detailOrder[0], true);
    }
  }, sec * 1000);
}

async function shareSinglePhoto(photo) {
  if (!photo) return;
  let blob = null;
  if (cloudMode && photo.origUrl) {
    try {
      const res = await fetch(photo.origUrl);
      if (res.ok) blob = await res.blob();
    } catch {}
  } else {
    const b = await getLocalBlob(db, photo.id);
    blob = b?.original || null;
  }
  const filename = photo.title || 'nature-image.png';
  if (blob && navigator.share && navigator.canShare) {
    const file = new File([blob], filename, { type: blob.type || photo.type || 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return;
    }
  }
  if (blob) {
    downloadBlob(blob, filename);
    toast('此瀏覽器不支援直接分享檔案，已改為下載原圖', 2600);
    return;
  }
  await downloadSinglePhoto(photo);
}

// Pure viewer controls
$('pureViewBtn').onclick = () => setPureView(true);
$('exitPureBtn').onclick = () => {
  stopSlideshow();
  resetPureZoom();
  setPureView(false);
};
$('pureCloseBtn').onclick = async () => {
  if (busy) return;
  stopSlideshow();
  resetPureZoom();
  await flushPendingAutoSave();
  setPureView(false);
  $('detailDialog').close();
};
$('purePrevBtn').onclick = () => goDetail(-1);
$('pureNextBtn').onclick = () => goDetail(1);
$('pureRandomBtn').onclick = goRandomDetail;
if ($('pureZoomBtn')) $('pureZoomBtn').onclick = togglePureZoom;
if ($('pureSlideshowBtn')) {
  $('pureSlideshowBtn').onclick = () => (slideshowTimer ? stopSlideshow() : startSlideshow());
}
if ($('pureSlideshowSec')) {
  $('pureSlideshowSec').onchange = () => {
    if (slideshowTimer) startSlideshow();
  };
}
if ($('pureShareBtn')) {
  $('pureShareBtn').onclick = async () => {
    try {
      await shareSinglePhoto(current);
    } catch (e) {
      if (e?.name !== 'AbortError') toast(errorText(e));
    }
  };
}
$('pureDownloadBtn').onclick = async () => {
  try {
    await downloadSinglePhoto(current);
  } catch (e) {
    toast(errorText(e));
  }
};
async function toggleCurrentFavorite() {
  if (!current || busy) return;
  const prev = current;
  const next = { ...current, favorite: !current.favorite };
  current = next;
  updatePureHud();
  try {
    await persistPhotoUpdate(next);
    updateNavCounters();
    const card = document.querySelector(`.card[data-photo-id="${CSS.escape(next.id)}"]`);
    if (card) {
      const btn = card.querySelector('.card-fav');
      if (btn) {
        btn.textContent = next.favorite ? '♥' : '♡';
        btn.setAttribute('aria-label', next.favorite ? '取消收藏' : '加入收藏');
      }
      if (view === 'favorites' && !next.favorite) {
        card.remove();
        renderedList = renderedList.filter((x) => x.id !== next.id);
        renderedCount = Math.max(0, renderedCount - 1);
      }
    }
    toast(next.favorite ? '♥ 已加入收藏' : '已取消收藏', 2000);
  } catch (e) {
    current = prev;
    updatePureHud();
    toast('收藏失敗：' + errorText(e));
  }
}

$('pureFavBtn').onclick = toggleCurrentFavorite;
$('detailFavBtn').onclick = toggleCurrentFavorite;

$('detailImageWrap').addEventListener('dblclick', (e) => {
  if (!isPureView() || e.target.closest('button, select')) return;
  e.preventDefault();
  togglePureZoom();
});

$('detailImageWrap').addEventListener('pointerdown', (e) => {
  if (!isPureView() || pureZoomScale <= 1 || e.target.closest('button, select')) return;
  pureDragging = true;
  pureDragMoved = false;
  pureDragStartX = e.clientX - purePanX;
  pureDragStartY = e.clientY - purePanY;
  $('detailImageWrap').classList.add('is-dragging');
  try { $('detailImageWrap').setPointerCapture(e.pointerId); } catch {}
});

$('detailImageWrap').addEventListener('pointermove', (e) => {
  if (!pureDragging) return;
  const nx = e.clientX - pureDragStartX;
  const ny = e.clientY - pureDragStartY;
  if (Math.abs(nx - purePanX) > 3 || Math.abs(ny - purePanY) > 3) pureDragMoved = true;
  purePanX = Math.max(-420, Math.min(420, nx));
  purePanY = Math.max(-420, Math.min(420, ny));
  applyPureZoomTransform();
});

$('detailImageWrap').addEventListener('pointerup', () => {
  if (!pureDragging) return;
  pureDragging = false;
  $('detailImageWrap').classList.remove('is-dragging');
});

$('detailImageWrap').addEventListener('click', (e) => {
  if (!isPureView()) return;
  if (wasDetailSwipe || pureDragMoved) {
    wasDetailSwipe = false;
    pureDragMoved = false;
    return;
  }
  if (e.target.closest('button, select')) return;
  $('detailDialog').classList.toggle('hud-hidden');
});

$('detailDialog').addEventListener('close', () => {
  clearTimeout(autoSaveTimer);
  stopSlideshow();
  resetPureZoom();
  setPureView(false);
});

$('detailDialog').addEventListener('cancel', (e) => {
  if (busy) {
    e.preventDefault();
    return;
  }
  if (isPureView()) {
    e.preventDefault();
    stopSlideshow();
    resetPureZoom();
    setPureView(false);
    return;
  }
  if (settings.autoSaveDetail) {
    flushPendingAutoSave().catch(() => {});
  }
});

// Auto-save field listeners
$('autoSaveToggle').onchange = async () => {
  settings = saveSettings({ ...settings, autoSaveDetail: $('autoSaveToggle').checked });
  syncAutoSaveUI();
  if (settings.autoSaveDetail) {
    toast('⚡ 已開啟即時自動存檔：點選標籤立刻背景存檔，滑動換圖免按儲存！', 3200);
    scheduleAutoSave(true);
  } else {
    toast('已關閉自動存檔，改回手動按「儲存修改」。', 2400);
  }
  syncSettingsToCloud().catch(() => {});
};
$('editTitle').addEventListener('input', () => scheduleAutoSave(false));
$('editDescription').addEventListener('input', () => scheduleAutoSave(false));
$('editSource').addEventListener('change', () => scheduleAutoSave(true));

// Mobile touch swipe + double-tap zoom in Detail viewer
let touchStartX = 0;
let touchStartY = 0;
$('detailImageWrap').addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length !== 1 || pureZoomScale > 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    wasDetailSwipe = false;
  },
  { passive: true }
);
$('detailImageWrap').addEventListener(
  'touchend',
  (e) => {
    if (!e.changedTouches.length || pureZoomScale > 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      wasDetailSwipe = true;
      goDetail(dx < 0 ? 1 : -1);
      return;
    }
    if (isPureView() && Math.abs(dx) < 12 && Math.abs(dy) < 12 && !e.target.closest('button, select')) {
      const now = Date.now();
      if (now - pureLastTapAt < 280) {
        pureLastTapAt = 0;
        wasDetailSwipe = true;
        togglePureZoom();
      } else {
        pureLastTapAt = now;
      }
    }
  },
  { passive: true }
);

document.addEventListener('keydown', (e) => {
  if (!$('detailDialog').open) return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    saveDetail(true);
    return;
  }
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    goDetail(-1);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    goDetail(1);
  } else if (e.key === 'f' || e.key === 'F') {
    e.preventDefault();
    $('detailFavBtn').click();
  } else if (e.key === 'a' || e.key === 'A') {
    e.preventDefault();
    $('aiSingleBtn').click();
  } else if (e.key === 'v' || e.key === 'V') {
    e.preventDefault();
    setPureView(!isPureView());
  } else if ((e.key === 'r' || e.key === 'R') && isPureView()) {
    e.preventDefault();
    goRandomDetail();
  }
});

// ---------- Monthly AI Quota & Cost Tracker ----------

function formatTwd(val) {
  const n = Number(val) || 0;
  if (Math.abs(n) >= 100) return `NT$ ${n.toFixed(1).replace(/\.0$/, '')}`;
  return `NT$ ${n.toFixed(2)}`;
}

function formatCompactTokens(n) {
  const num = Math.max(0, Math.round(Number(n) || 0));
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

function ensureCurrentMonthUsage() {
  const curKey = getCurrentMonthKey();
  if (!monthlyUsage || monthlyUsage.monthKey !== curKey) {
    monthlyUsage = loadLocalAiUsage(curKey);
  }
  return monthlyUsage;
}

function getQuotaMetrics(modelForEstimate = settings.geminiModel || DEFAULT_GEMINI_MODEL) {
  const usage = ensureCurrentMonthUsage();
  const budgetTwd = Math.max(0, Number(settings.aiMonthlyBudgetTwd) || 0);
  const rate = Math.max(1, Number(settings.aiUsdToTwd) || 32.5);
  const trackedUsd = Math.max(0, Number(usage.costUsd) || 0);
  const trackedTwd = trackedUsd * rate;
  const adjustmentTwd = Math.max(0, Number(usage.adjustmentTwd) || 0);
  const usedTwd = trackedTwd + adjustmentTwd;
  const remainTwd = budgetTwd > 0 ? budgetTwd - usedTwd : Infinity;
  const pct = budgetTwd > 0 ? Math.max(0, (usedTwd / budgetTwd) * 100) : 0;
  const state = budgetTwd > 0 ? (pct >= 90 ? 'danger' : pct >= 70 ? 'warn' : 'ok') : 'ok';

  const mk = sanitizeModelKey(modelForEstimate);
  const modelRec = usage.models?.[mk];
  let perImageUsd = estimatePerImageCostUsd(modelForEstimate);
  let usingActualAvg = false;
  if (modelRec && modelRec.requests >= 3 && modelRec.costUsd > 0) {
    perImageUsd = modelRec.costUsd / modelRec.requests;
    usingActualAvg = true;
  }
  const perImageTwd = perImageUsd * rate;
  const estRemainingImages =
    budgetTwd <= 0
      ? null
      : remainTwd <= 0
        ? 0
        : perImageTwd > 0
          ? Math.floor(remainTwd / perImageTwd)
          : 0;

  return {
    usage,
    monthKey: usage.monthKey,
    budgetTwd,
    rate,
    trackedUsd,
    trackedTwd,
    adjustmentTwd,
    usedTwd,
    remainTwd,
    pct,
    state,
    modelForEstimate,
    perImageUsd,
    perImageTwd,
    usingActualAvg,
    estRemainingImages
  };
}

function renderQuotaUI() {
  const m = getQuotaMetrics(settings.geminiModel || DEFAULT_GEMINI_MODEL);
  const monthNum = Number(m.monthKey.split('-')[1]) || new Date().getMonth() + 1;
  const barPct = Math.min(100, Math.round(m.pct));
  const stateClass = m.state === 'danger' ? 'danger' : m.state === 'warn' ? 'warn' : '';

  // Sidebar card
  $('sideQuotaTitle').textContent = `📊 ${monthNum}月 AI 額度`;
  $('sideQuotaPct').textContent = m.budgetTwd > 0 ? `${Math.round(m.pct)}%` : `${m.usage.requests} 次`;
  $('sideQuotaPct').className = `quota-pct ${stateClass}`.trim();
  $('sideQuotaBar').style.width = `${m.budgetTwd > 0 ? barPct : 0}%`;
  $('sideQuotaBar').className = `quota-bar-fill ${stateClass}`.trim();

  if (m.budgetTwd > 0) {
    const remainText = m.remainTwd >= 0 ? `剩 <b>${formatTwd(m.remainTwd)}</b>` : `<b style="color:var(--rose)">超支 ${formatTwd(-m.remainTwd)}</b>`;
    const estText = m.estRemainingImages > 0 ? ` · 約 ${m.estRemainingImages.toLocaleString()} 張` : '';
    $('sideQuotaMeta').innerHTML = `已用 ${formatTwd(m.usedTwd)} / ${formatTwd(m.budgetTwd)}<br>${remainText}${estText}`;
  } else {
    $('sideQuotaMeta').innerHTML = `本月已用 <b>${formatTwd(m.usedTwd)}</b>（${m.usage.requests} 次）`;
  }

  // Topbar pill (shown on mobile; desktop uses sidebar quota card)
  const pill = $('quotaBtn');
  pill.className = `quota-pill desktop-hide-dup ${stateClass}`.trim();
  if (m.budgetTwd > 0) {
    pill.textContent = m.remainTwd >= 0 ? `📊 剩 ${formatTwd(m.remainTwd)}` : `📊 超支 ${formatTwd(-m.remainTwd)}`;
  } else {
    pill.textContent = `📊 已用 ${formatTwd(m.usedTwd)}`;
  }

  if ($('aiBatchDialog').open) renderBatchQuotaEstimate();
  if ($('quotaDialog').open) renderQuotaDialogBody();
}

function renderBatchQuotaEstimate() {
  const model = $('aiBatchModel')?.value || settings.geminiModel || DEFAULT_GEMINI_MODEL;
  const m = getQuotaMetrics(model);
  const targetMode = $('aiBatchTarget')?.value || 'untagged';
  const limit = Number($('aiBatchLimit')?.value) || 50;
  const availCount =
    targetMode === 'selected'
      ? photos.filter((p) => selected.has(p.id)).length
      : photos.filter((p) => !p.tags || !p.tags.length).length;
  const runCount = Math.min(availCount, limit);
  const batchEstTwd = runCount * m.perImageTwd;

  const box = $('aiBatchQuotaBox');
  box.className = `quota-inline-box ${m.state === 'danger' ? 'danger' : m.state === 'warn' ? 'warn' : ''}`.trim();

  if (m.budgetTwd > 0) {
    const remainLabel = m.remainTwd >= 0 ? `剩餘約 ${formatTwd(m.remainTwd)}` : `已超支 ${formatTwd(-m.remainTwd)}`;
    $('aiBatchQuotaSummary').textContent = `📊 ${m.monthKey} 已用 ${formatTwd(m.usedTwd)} / ${formatTwd(m.budgetTwd)}（${remainLabel}）`;
  } else {
    $('aiBatchQuotaSummary').textContent = `📊 ${m.monthKey} 已用 ${formatTwd(m.usedTwd)}（未設預算上限）`;
  }

  const rateInfo = getModelPricing(model);
  const avgHint = m.usingActualAvg ? '實測均價' : '參考均價';
  if (runCount > 0) {
    $('aiBatchEstimateLine').textContent =
      `本次預計處理 ${runCount} 張（${model}，單價 $${rateInfo.inputPer1M}/$${rateInfo.outputPer1M} per 1M）· 預估花費約 ${formatTwd(batchEstTwd)}（${avgHint} 約 ${formatTwd(m.perImageTwd)}/張）`;
  } else {
    $('aiBatchEstimateLine').textContent = `目前該分類沒有待處理圖片 · 模型單價 $${rateInfo.inputPer1M}/$${rateInfo.outputPer1M} per 1M tokens`;
  }
}

function renderQuotaDialogBody() {
  const m = getQuotaMetrics(settings.geminiModel || DEFAULT_GEMINI_MODEL);
  const stateClass = m.state === 'danger' ? 'danger' : m.state === 'warn' ? 'warn' : '';

  $('quotaDialogTitle').textContent = `📊 ${m.monthKey} AI 額度紀錄`;
  $('quotaUsedTwd').textContent = formatTwd(m.usedTwd);
  $('quotaUsedSub').textContent = `$${m.trackedUsd.toFixed(4)} USD · ${m.usage.requests.toLocaleString()} 次呼叫`;

  const remainCard = $('quotaRemainCard');
  remainCard.className = `quota-kpi ${m.state === 'danger' ? 'accent-danger' : m.state === 'warn' ? 'accent-warn' : 'accent-ok'}`;
  if (m.budgetTwd > 0) {
    $('quotaRemainTwd').textContent = m.remainTwd >= 0 ? formatTwd(m.remainTwd) : `-${formatTwd(-m.remainTwd)}`;
    $('quotaRemainSub').textContent = m.remainTwd >= 0 ? `月預算 ${formatTwd(m.budgetTwd)}` : `已超出預算 ${formatTwd(m.budgetTwd)}`;
  } else {
    $('quotaRemainTwd').textContent = '未設上限';
    $('quotaRemainSub').textContent = '僅統計用量';
  }

  if (m.estRemainingImages === null) {
    $('quotaEstImages').textContent = '無上限';
    $('quotaEstSub').textContent = `${m.modelForEstimate} 約 ${formatTwd(m.perImageTwd)}/張`;
  } else {
    $('quotaEstImages').textContent = `約 ${m.estRemainingImages.toLocaleString()} 張`;
    $('quotaEstSub').textContent = `${m.modelForEstimate}（${m.usingActualAvg ? '實測' : '估計'} ${formatTwd(m.perImageTwd)}/張）`;
  }

  $('quotaMonthBadge').textContent = `統計月份：${m.monthKey}（每月 1 日自動換月）`;
  $('quotaPctText').textContent = m.budgetTwd > 0 ? `已使用 ${m.pct.toFixed(1)}%` : '未設預算';
  $('quotaPctText').className = `quota-pct ${stateClass}`.trim();
  $('quotaDialogBar').style.width = `${m.budgetTwd > 0 ? Math.min(100, m.pct).toFixed(1) : 0}%`;
  $('quotaDialogBar').className = `quota-bar-fill ${stateClass}`.trim();

  const totalTok = m.usage.promptTokens + m.usage.outputTokens;
  const cachePart = m.usage.cachedTokens > 0 ? `（含快取 ${formatCompactTokens(m.usage.cachedTokens)}）` : '';
  const thoughtPart = m.usage.thoughtsTokens > 0 ? `（含思考 ${formatCompactTokens(m.usage.thoughtsTokens)}）` : '';
  $('quotaTokensSummary').textContent =
    `累計 Token：輸入 ${formatCompactTokens(m.usage.promptTokens)}${cachePart} ＋ 輸出 ${formatCompactTokens(m.usage.outputTokens)}${thoughtPart} ＝ 共 ${formatCompactTokens(totalTok)}`;

  $('quotaCalibrationNote').textContent =
    m.adjustmentTwd > 0
      ? `目前已套用帳單校正偏移：＋${formatTwd(m.adjustmentTwd)}（本網站累計 ${formatTwd(m.trackedTwd)} ＋ 校正 ${formatTwd(m.adjustmentTwd)} ＝ ${formatTwd(m.usedTwd)}）`
      : '目前無額外校正偏移，完全以本網站 Token 記錄計算。';

  const listEl = $('quotaModelList');
  const entries = Object.values(m.usage.models || {}).sort((a, b) => (b.costUsd || 0) - (a.costUsd || 0));
  if (!entries.length) {
    listEl.innerHTML = '<div class="status" style="padding:6px 2px">本月尚無 AI 呼叫紀錄，開始分類後會自動記錄於此。</div>';
  } else {
    listEl.innerHTML = entries
      .map((item) => {
        const twd = (item.costUsd || 0) * m.rate;
        return `<div class="quota-model-row">
          <div><code>${esc(item.modelId)}</code> · <b>${item.requests.toLocaleString()}</b> 次</div>
          <div class="status">輸入 ${formatCompactTokens(item.promptTokens)} / 輸出 ${formatCompactTokens(item.outputTokens)} · <b style="color:var(--ink)">${formatTwd(twd)}</b>（$${(item.costUsd || 0).toFixed(4)}）</div>
        </div>`;
      })
      .join('');
  }
}

function openQuotaDialog() {
  ensureCurrentMonthUsage();
  $('quotaBudgetInput').value = settings.aiMonthlyBudgetTwd ?? 330;
  $('quotaRateInput').value = settings.aiUsdToTwd ?? 32.5;
  $('quotaAutoStopCheck').checked = settings.aiAutoStopAtBudget !== false;
  $('quotaCalibrateInput').value = '';
  renderQuotaDialogBody();
  showDialog('quotaDialog');
}

function recordAiUsage(usage, immediateFlush = true) {
  if (!usage) return;
  const curKey = getCurrentMonthKey();
  if (monthlyUsage.monthKey !== curKey) {
    monthlyUsage = loadLocalAiUsage(curKey);
  }
  const delta = {
    requests: 1,
    model: usage.model || settings.geminiModel || DEFAULT_GEMINI_MODEL,
    promptTokens: usage.promptTokens || 0,
    cachedTokens: usage.cachedTokens || 0,
    outputTokens: usage.outputTokens || 0,
    thoughtsTokens: usage.thoughtsTokens || 0,
    costUsd: usage.costUsd || 0
  };
  monthlyUsage = saveLocalAiUsage(curKey, applyUsageDelta(monthlyUsage, delta));

  if (!pendingUsageFlush || pendingUsageFlush.monthKey !== curKey) {
    pendingUsageFlush = {
      monthKey: curKey,
      requests: 0,
      promptTokens: 0,
      cachedTokens: 0,
      outputTokens: 0,
      thoughtsTokens: 0,
      costUsd: 0,
      models: {}
    };
  }
  pendingUsageFlush.requests += 1;
  pendingUsageFlush.promptTokens += delta.promptTokens;
  pendingUsageFlush.cachedTokens += delta.cachedTokens;
  pendingUsageFlush.outputTokens += delta.outputTokens;
  pendingUsageFlush.thoughtsTokens += delta.thoughtsTokens;
  pendingUsageFlush.costUsd += delta.costUsd;

  const mk = sanitizeModelKey(delta.model);
  const curModel = pendingUsageFlush.models[mk] || {
    modelId: delta.model,
    requests: 0,
    promptTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    costUsd: 0
  };
  curModel.requests += 1;
  curModel.promptTokens += delta.promptTokens;
  curModel.cachedTokens += delta.cachedTokens;
  curModel.outputTokens += delta.outputTokens;
  curModel.costUsd += delta.costUsd;
  pendingUsageFlush.models[mk] = curModel;

  renderQuotaUI();

  if (immediateFlush || pendingUsageFlush.requests >= 5) {
    flushPendingUsageToCloud().catch(() => {});
  }
}

async function flushPendingUsageToCloud() {
  if (!pendingUsageFlush || !pendingUsageFlush.requests) return;
  if (!cloudMode || !getCurrentUser()) return;
  const batchDelta = pendingUsageFlush;
  pendingUsageFlush = null;
  try {
    await incrementFirebaseAiUsage(batchDelta.monthKey, batchDelta);
  } catch {
    // Merge failed flush back so it retries next time
    if (!pendingUsageFlush || pendingUsageFlush.monthKey !== batchDelta.monthKey) {
      pendingUsageFlush = batchDelta;
    } else {
      pendingUsageFlush.requests += batchDelta.requests;
      pendingUsageFlush.promptTokens += batchDelta.promptTokens;
      pendingUsageFlush.cachedTokens += batchDelta.cachedTokens;
      pendingUsageFlush.outputTokens += batchDelta.outputTokens;
      pendingUsageFlush.thoughtsTokens += batchDelta.thoughtsTokens;
      pendingUsageFlush.costUsd += batchDelta.costUsd;
      for (const [mk, m] of Object.entries(batchDelta.models)) {
        const cur = pendingUsageFlush.models[mk] || {
          modelId: m.modelId,
          requests: 0,
          promptTokens: 0,
          cachedTokens: 0,
          outputTokens: 0,
          costUsd: 0
        };
        cur.requests += m.requests;
        cur.promptTokens += m.promptTokens;
        cur.cachedTokens += m.cachedTokens;
        cur.outputTokens += m.outputTokens;
        cur.costUsd += m.costUsd;
        pendingUsageFlush.models[mk] = cur;
      }
    }
  }
}

async function syncFirebaseAiUsage() {
  const monthKey = getCurrentMonthKey();
  const local = loadLocalAiUsage(monthKey);
  try {
    const cloudRaw = await loadFirebaseAiUsage(monthKey);
    if (cloudRaw) {
      const cloudUsage = normalizeMonthlyUsage(cloudRaw, monthKey);
      monthlyUsage = saveLocalAiUsage(monthKey, cloudUsage);
    } else if (local.requests > 0 || local.adjustmentTwd > 0) {
      monthlyUsage = local;
      await saveFirebaseAiUsage(monthKey, local);
    } else {
      monthlyUsage = local;
    }
  } catch {
    monthlyUsage = local;
  }
  renderQuotaUI();
}

$('quotaSaveBtn').onclick = async () => {
  const budget = Math.max(0, Number($('quotaBudgetInput').value) || 0);
  const rate = Math.max(1, Number($('quotaRateInput').value) || 32.5);
  const autoStop = $('quotaAutoStopCheck').checked;
  settings = saveSettings({
    ...settings,
    aiMonthlyBudgetTwd: budget,
    aiUsdToTwd: rate,
    aiAutoStopAtBudget: autoStop
  });
  $('aiAutoStopBudget').checked = autoStop;
  renderQuotaUI();
  try {
    await syncSettingsToCloud();
    toast('已儲存並同步每月 AI 預算設定！');
  } catch {
    toast('已儲存每月 AI 預算設定！');
  }
};

$('quotaCalibrateBtn').onclick = async () => {
  const rawVal = $('quotaCalibrateInput').value.trim();
  if (rawVal === '') return toast('請輸入 Google 帳單上本月已用的 NT$ 金額');
  const actualTwd = Math.max(0, Number(rawVal));
  if (!Number.isFinite(actualTwd)) return toast('請輸入有效數字');
  await flushPendingUsageToCloud();
  const rate = Math.max(1, Number($('quotaRateInput').value) || settings.aiUsdToTwd || 32.5);
  const trackedTwd = (monthlyUsage.costUsd || 0) * rate;
  const adj = Math.max(0, Number((actualTwd - trackedTwd).toFixed(2)));
  monthlyUsage = saveLocalAiUsage(monthlyUsage.monthKey, {
    ...monthlyUsage,
    adjustmentTwd: adj,
    updatedAt: Date.now()
  });
  $('quotaCalibrateInput').value = '';
  renderQuotaUI();
  try {
    if (cloudMode && getCurrentUser()) {
      await saveFirebaseAiUsage(monthlyUsage.monthKey, monthlyUsage);
    }
    toast(`已對齊本月已用金額為 ${formatTwd(trackedTwd + adj)}！`);
  } catch {
    toast(`已於本機套用帳單校正（${formatTwd(trackedTwd + adj)}）`);
  }
};

$('quotaResetBtn').onclick = async () => {
  const curKey = getCurrentMonthKey();
  if (!confirm(`確定要歸零 ${curKey} 的本月 AI 額度紀錄嗎？（不會影響 Google 實際帳單）`)) return;
  pendingUsageFlush = null;
  monthlyUsage = saveLocalAiUsage(curKey, emptyMonthlyUsage(curKey));
  renderQuotaUI();
  try {
    if (cloudMode && getCurrentUser()) {
      await saveFirebaseAiUsage(curKey, monthlyUsage);
    }
    toast(`已歸零 ${curKey} 的額度紀錄`);
  } catch {
    toast(`已歸零本機 ${curKey} 的額度紀錄`);
  }
};

// ---------- 5-Way Turbo Concurrent AI Batch Auto-Tagging Queue ----------

function openAiBatchDialog(defaultTarget = 'untagged') {
  if (!settings.geminiApiKey) {
    toast('請先在「⚙ 設定」填入 Gemini API Key');
    openSettingsDialog();
    return;
  }
  populateModelSelect('aiBatchModel', settings.geminiModel || DEFAULT_GEMINI_MODEL, false);
  $('aiBatchTarget').value = defaultTarget;
  $('aiAutoStopBudget').checked = settings.aiAutoStopAtBudget !== false;
  $('aiBarWrap').hidden = true;
  $('aiBatchLog').textContent = '';
  $('retryFailedAiBtn').hidden = lastAiFailedIds.length === 0;
  const untaggedCount = photos.filter((p) => !p.tags || !p.tags.length).length;
  $('aiBatchStatus').textContent = `目前待分類 ${untaggedCount} 張 · 已批次選取 ${selected.size} 張`;
  showDialog('aiBatchDialog');
  renderBatchQuotaEstimate();
  ensureLiveGeminiModels(settings.geminiApiKey, { silent: true }).catch(() => {});
}

$('aiBatchModel').onchange = async () => {
  const picked = $('aiBatchModel').value;
  if (!picked) return;
  settings = saveSettings({ ...settings, geminiModel: picked });
  syncSettingsToCloud().catch(() => {});
  renderQuotaUI();
  toast(`已切換 AI 模型為 ${picked}`);
};

async function runAiBatchQueue(customIds = null) {
  if (busy) return;
  const targetMode = $('aiBatchTarget').value;
  const limit = Number($('aiBatchLimit').value) || 50;
  const keepExisting = $('aiBatchKeepExisting').checked;
  const turboMode = $('aiTurboMode').checked;
  const allowNewTags = $('aiAllowNewTags').checked;
  const autoStopAtBudget = $('aiAutoStopBudget').checked;
  const activeModel = $('aiBatchModel').value || settings.geminiModel || DEFAULT_GEMINI_MODEL;

  const preMetrics = getQuotaMetrics(activeModel);
  if (autoStopAtBudget && preMetrics.budgetTwd > 0 && preMetrics.remainTwd <= 0) {
    toast(`本月估算額度已達預算上限 ${formatTwd(preMetrics.budgetTwd)}！可至「📊 額度明細」調整預算或取消勾選自動暫停。`, 6500);
    return;
  }

  let queue;
  if (Array.isArray(customIds)) {
    const idSet = new Set(customIds);
    queue = photos.filter((p) => idSet.has(p.id));
  } else {
    queue =
      targetMode === 'selected'
        ? photos.filter((p) => selected.has(p.id))
        : photos.filter((p) => !p.tags || !p.tags.length);
    queue = queue.slice(0, limit);
  }

  if (!queue.length) {
    return toast(
      Array.isArray(customIds)
        ? '目前沒有需要重試的失敗圖片'
        : targetMode === 'selected'
          ? '目前沒有勾選任何圖片'
          : '太棒了，目前沒有待分類的圖片！'
    );
  }

  busy = true;
  aiBatchStopRequested = false;
  lastAiFailedIds = [];
  aiBatchAbortController = new AbortController();
  const { signal } = aiBatchAbortController;
  $('startAiBatchBtn').disabled = true;
  $('retryFailedAiBtn').hidden = true;
  $('stopAiBatchBtn').hidden = false;
  $('aiBarWrap').hidden = false;
  $('aiBar').style.width = '0%';
  $('aiBatchLog').textContent = '';

  const concurrency = turboMode ? 5 : 1;
  const delayMs = turboMode ? 250 : Math.max(500, Number(settings.aiDelayMs) || 4500);
  const customTagsSnapshot = customTagList();
  const groupsSnapshot = getGroups();
  const MAX_CONSECUTIVE_FAILURES = 5;

  let done = 0;
  let failed = 0;
  let completed = 0;
  let cursor = 0;
  let consecutiveFailures = 0;
  let batchCostUsd = 0;
  let autoAbortReason = '';
  const logs = [];
  const startTime = Date.now();

  const triggerAutoStop = (reason) => {
    if (!autoAbortReason) {
      autoAbortReason = reason;
      logs.unshift(`🛑 自動煞車：${reason}`);
    }
    aiBatchStopRequested = true;
    aiBatchAbortController?.abort();
  };

  const updateProgressUI = (currentTitle) => {
    const elapsedSec = Math.max(1, (Date.now() - startTime) / 1000);
    const speed = completed > 0 ? (completed / elapsedSec) * 60 : 0;
    const remain = Math.max(0, queue.length - completed);
    const etaSec = speed > 0 ? Math.ceil((remain / speed) * 60) : 0;
    const etaText = etaSec >= 60 ? `約 ${Math.ceil(etaSec / 60)} 分` : etaSec > 0 ? `約 ${etaSec} 秒` : '';
    const speedText = speed > 0 ? ` · ${Math.round(speed)} 張/分${etaText ? ' · 剩 ' + etaText : ''}` : '';
    const costTwd = batchCostUsd * (Math.max(1, Number(settings.aiUsdToTwd) || 32.5));
    const costText = batchCostUsd > 0 ? ` · 本次約 ${formatTwd(costTwd)}` : '';
    $('aiBatchStatus').textContent = `${turboMode ? '⚡ 極速併發' : '一般模式'} ${completed} / ${queue.length}（成功 ${done}、失敗 ${failed}${speedText}${costText}）· ${currentTitle}`;
    $('aiBar').style.width = `${Math.round((completed / queue.length) * 100)}%`;
    $('aiBatchLog').textContent = logs.slice(0, 60).join('\n');
  };

  async function worker() {
    while (cursor < queue.length && !aiBatchStopRequested) {
      const p = queue[cursor++];
      let counted = false;
      try {
        const thumb = await getAiImageBlobForPhoto(p);
        if (!thumb) throw new Error('無法讀取縮圖');

        const res = await analyzeImageWithGemini({
          blob: thumb,
          apiKey: settings.geminiApiKey,
          model: activeModel,
          groups: groupsSnapshot,
          customTags: customTagsSnapshot,
          allowNewTags,
          signal
        });

        if (res.usage) {
          batchCostUsd += res.usage.costUsd || 0;
          recordAiUsage(res.usage, false);
        }

        const mergedTags = keepExisting ? tagsOf([...(p.tags || []), ...res.tags]) : tagsOf(res.tags);
        const nextPhoto = {
          ...p,
          tags: mergedTags,
          description:
            settings.aiAutoDescription && res.description && !p.description
              ? res.description
              : p.description || ''
        };

        if (cloudMode) {
          await updateFirebasePhoto(nextPhoto);
          const idx = photos.findIndex((x) => x.id === p.id);
          if (idx >= 0) photos[idx] = nextPhoto;
        } else {
          await saveLocalRecord(db, nextPhoto);
        }

        done++;
        consecutiveFailures = 0;
        counted = true;
        logs.unshift(`✓ ${p.title} → ${res.tags.join('、') || '（無新增標籤）'}`);

        if (autoStopAtBudget) {
          const curMetrics = getQuotaMetrics(activeModel);
          if (curMetrics.budgetTwd > 0 && curMetrics.remainTwd <= 0) {
            triggerAutoStop(`本月估算用量已達預算上限 ${formatTwd(curMetrics.budgetTwd)}，已自動暫停以避免超支`);
            break;
          }
        }
      } catch (e) {
        if (e?.name === 'AbortError' || e?.aborted || signal.aborted) {
          break;
        }
        failed++;
        consecutiveFailures++;
        lastAiFailedIds.push(p.id);
        counted = true;
        const msg = errorText(e);
        logs.unshift(`✗ ${p.title}：${msg}`);

        if (e?.fatal || [401, 402, 403, 404].includes(e?.status)) {
          triggerAutoStop(msg);
          break;
        }
        if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          triggerAutoStop(`連續失敗 ${MAX_CONSECUTIVE_FAILURES} 張，已自動暫停以避免重複消耗額度（最後錯誤：${msg}）`);
          break;
        }
      } finally {
        if (counted) {
          completed++;
          updateProgressUI(p.title);
        }
      }

      if (cursor < queue.length && !aiBatchStopRequested) {
        await new Promise((r) => {
          if (signal.aborted) return r();
          const t = setTimeout(r, delayMs);
          signal.addEventListener(
            'abort',
            () => {
              clearTimeout(t);
              r();
            },
            { once: true }
          );
        });
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => worker()));
    await flushPendingUsageToCloud();

    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
    }

    const batchCostTwd = batchCostUsd * (Math.max(1, Number(settings.aiUsdToTwd) || 32.5));
    const costNote = batchCostUsd > 0 ? `，本次約花費 ${formatTwd(batchCostTwd)}` : '';
    const summary = autoAbortReason
      ? `已自動暫停（已完成 ${done} 張並安全存檔，失敗 ${failed} 張${costNote}）：${autoAbortReason}`
      : aiBatchStopRequested
        ? `已停止：AI 完成 ${done} 張（全部已存檔），失敗 ${failed} 張${costNote}。`
        : `完成：AI 成功分類 ${done} 張，失敗 ${failed} 張（${activeModel}${costNote}）！`;
    $('aiBatchStatus').textContent = summary;
    $('aiBatchLog').textContent = logs.slice(0, 60).join('\n');
    $('retryFailedAiBtn').hidden = lastAiFailedIds.length === 0;
    renderQuotaUI();
    toast(summary, autoAbortReason ? 8000 : 6000);
  } finally {
    busy = false;
    aiBatchAbortController = null;
    $('startAiBatchBtn').disabled = false;
    $('stopAiBatchBtn').hidden = true;
    await flushPendingUsageToCloud().catch(() => {});
  }
}

$('startAiBatchBtn').onclick = () => runAiBatchQueue(null);
$('retryFailedAiBtn').onclick = () => runAiBatchQueue([...lastAiFailedIds]);

$('stopAiBatchBtn').onclick = () => {
  aiBatchStopRequested = true;
  aiBatchAbortController?.abort();
  $('aiBatchStatus').textContent = '正在停止進行中的請求（已完成的皆已存檔）…';
};

// ---------- Visual Similar Images Cleaner (dHash) ----------

function clearSimilarThumbUrls() {
  similarThumbUrls.forEach(URL.revokeObjectURL);
  similarThumbUrls = [];
}

function updateSimilarSelectionUI() {
  const n = similarSelected.size;
  $('similarSelectedInfo').textContent = `已勾選 ${n} 張待刪除`;
  $('deleteSimilarSelectedBtn').disabled = n === 0 || busy;
}

function renderSimilarGroups() {
  clearSimilarThumbUrls();
  const wrap = $('similarList');
  wrap.innerHTML = '';

  const threshold = Number($('similarThreshold').value) || 10;
  similarGroupsCache = groupSimilarPhotos(photos, threshold);

  // Drop deleted IDs from similarSelected
  const alive = new Set(similarGroupsCache.flatMap((g) => g.photos.map((p) => p.id)));
  for (const id of [...similarSelected]) {
    if (!alive.has(id)) similarSelected.delete(id);
  }

  if (!similarGroupsCache.length) {
    const hashedCount = photos.filter((p) => typeof p.dhash === 'string' && p.dhash.length === 16).length;
    $('similarActionsRow').hidden = true;
    wrap.innerHTML =
      hashedCount >= 2
        ? '<div class="hint">太棒了！在目前相似度門檻下沒有找到重複／相似圖片。你可以調寬門檻（例如「寬鬆」）再看看。</div>'
        : '';
    updateSimilarSelectionUI();
    return;
  }

  const totalDupes = similarGroupsCache.reduce((sum, g) => sum + (g.photos.length - 1), 0);
  $('similarStatus').textContent = `找到 ${similarGroupsCache.length} 組相似圖（共約 ${totalDupes} 張可考慮清理的重複圖）。點圖片可放大確認！`;
  $('similarActionsRow').hidden = false;

  const frag = document.createDocumentFragment();
  similarGroupsCache.forEach((group, gIdx) => {
    const box = document.createElement('div');
    box.className = 'similar-group';
    box.innerHTML = `<div class="similar-group-head"><span>第 ${gIdx + 1} 組 · ${group.photos.length} 張</span><span class="status">最高相似度約 ${group.similarityPct}%</span></div>`;

    const grid = document.createElement('div');
    grid.className = 'similar-grid';

    group.photos.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'similar-card' + (similarSelected.has(p.id) ? ' marked-delete' : '');
      const isBest = idx === 0;
      card.innerHTML =
        `<button class="similar-thumb" type="button" title="點擊放大檢視"><img alt="${esc(p.title)}" loading="lazy"></button>` +
        `<input type="checkbox" class="similar-check" aria-label="勾選刪除 ${esc(p.title)}" ${similarSelected.has(p.id) ? 'checked' : ''}>` +
        (isBest ? '<span class="keep-badge">建議保留</span>' : '') +
        `<div class="similar-meta">
          <b>${p.favorite ? '♥ ' : ''}${esc(p.title)}</b>
          <span class="muted">${p.width ? `${p.width}×${p.height}` : '—'} · ${sizeText(p.size)}</span><br>
          <span class="muted">${esc(p.source || '其他')} · ${(p.tags || []).length} 標籤</span>
        </div>`;

      const img = card.querySelector('img');
      if (cloudMode && (p.thumbUrl || p.origUrl)) {
        img.src = p.thumbUrl || p.origUrl;
      } else {
        getLocalBlob(db, p.id)
          .then((b) => {
            if (!b) return;
            const u = URL.createObjectURL(b.thumb || b.original);
            similarThumbUrls.push(u);
            img.src = u;
          })
          .catch(() => {});
      }

      card.querySelector('.similar-thumb').onclick = () => openDetail(p.id);
      const cb = card.querySelector('.similar-check');
      cb.onchange = () => {
        if (cb.checked) similarSelected.add(p.id);
        else similarSelected.delete(p.id);
        card.classList.toggle('marked-delete', cb.checked);
        updateSimilarSelectionUI();
      };

      grid.append(card);
    });

    box.append(grid);
    frag.append(box);
  });

  wrap.append(frag);
  updateSimilarSelectionUI();
}

function openSimilarDialog() {
  similarSelected.clear();
  $('similarBarWrap').hidden = true;
  const hashed = photos.filter((p) => typeof p.dhash === 'string' && p.dhash.length === 16).length;
  const missing = photos.length - hashed;
  $('similarStatus').textContent =
    photos.length < 2
      ? '圖庫目前少於 2 張圖片，尚無需比對。'
      : missing === 0
      ? `全部 ${photos.length} 張皆已有構圖指紋，已即時完成比對！`
      : `已有 ${hashed} / ${photos.length} 張指紋（剩 ${missing} 張待建立）。點「開始掃描」建立指紋並抓出相似圖。`;
  if (hashed >= 2) renderSimilarGroups();
  else {
    $('similarList').innerHTML = '';
    $('similarActionsRow').hidden = true;
    updateSimilarSelectionUI();
  }
  showDialog('similarDialog');
}

$('startSimilarScanBtn').onclick = async () => {
  if (busy) return;
  if (photos.length < 2) return toast('圖庫至少需要 2 張圖片');

  const missing = photos.filter((p) => typeof p.dhash !== 'string' || p.dhash.length !== 16);
  if (!missing.length) {
    renderSimilarGroups();
    toast('比對完成！', 2200);
    return;
  }

  busy = true;
  similarStopRequested = false;
  $('startSimilarScanBtn').disabled = true;
  $('stopSimilarScanBtn').hidden = false;
  $('similarBarWrap').hidden = false;
  $('similarBar').style.width = '0%';

  let processed = 0;
  let computed = 0;
  let cursor = 0;
  const pendingSave = [];

  const flushHashes = async () => {
    if (!pendingSave.length) return;
    const chunk = pendingSave.splice(0, pendingSave.length);
    if (cloudMode) {
      await batchUpdateFirebasePhotos(chunk).catch(() => {});
    } else {
      for (const item of chunk) {
        await saveLocalRecord(db, item).catch(() => {});
      }
    }
  };

  async function worker() {
    while (cursor < missing.length && !similarStopRequested) {
      const p = missing[cursor++];
      try {
        const blob = await getAiImageBlobForPhoto(p);
        if (blob) {
          const hash = await computeDHashFromBlob(blob);
          if (hash && hash.length === 16) {
            const updated = { ...p, dhash: hash };
            const idx = photos.findIndex((x) => x.id === p.id);
            if (idx >= 0) photos[idx] = updated;
            pendingSave.push(updated);
            computed++;
            if (pendingSave.length >= 40) {
              await flushHashes();
            }
          }
        }
      } catch {}
      processed++;
      $('similarStatus').textContent = `正在建立構圖指紋 ${processed} / ${missing.length}（已快取 ${computed} 張）…`;
      $('similarBar').style.width = `${Math.round((processed / missing.length) * 100)}%`;
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(6, missing.length) }, () => worker()));
    await flushHashes();
    renderSimilarGroups();
    if (similarStopRequested) {
      toast(`已停止掃描，已完成 ${computed} 張指紋快取（下次不需重算）`);
    }
  } finally {
    busy = false;
    $('startSimilarScanBtn').disabled = false;
    $('stopSimilarScanBtn').hidden = true;
    updateSimilarSelectionUI();
  }
};

$('stopSimilarScanBtn').onclick = () => {
  similarStopRequested = true;
  $('similarStatus').textContent = '正在停止並儲存已算好的指紋…';
};

$('similarThreshold').onchange = () => {
  if (photos.filter((p) => p.dhash?.length === 16).length >= 2) {
    renderSimilarGroups();
  }
};

$('similarAutoSelectBtn').onclick = () => {
  similarSelected.clear();
  for (const group of similarGroupsCache) {
    for (let i = 1; i < group.photos.length; i++) {
      similarSelected.add(group.photos[i].id);
    }
  }
  renderSimilarGroups();
  toast(`已自動勾選 ${similarSelected.size} 張較低畫質重複圖（每組保留第 1 張最佳圖）`, 3500);
};

$('similarClearSelectBtn').onclick = () => {
  similarSelected.clear();
  renderSimilarGroups();
};

$('deleteSimilarSelectedBtn').onclick = async () => {
  if (!similarSelected.size || busy) return;
  const targets = photos.filter((p) => similarSelected.has(p.id));
  if (!targets.length) return;
  if (!confirm(`確定永久刪除這 ${targets.length} 張重複圖片？此動作無法復原。`)) return;

  busy = true;
  $('deleteSimilarSelectedBtn').disabled = true;
  $('similarStatus').textContent = `正在刪除 ${targets.length} 張重複圖片…`;
  try {
    for (const p of targets) {
      await deletePhotoRecord(p);
      selected.delete(p.id);
    }
    similarSelected.clear();
    renderFilters();
    render();
    updateStorageLine();
    renderSimilarGroups();
    toast(`🗑️ 已清理 ${targets.length} 張重複圖片！`);
  } catch (e) {
    toast(errorText(e));
  } finally {
    busy = false;
    updateSimilarSelectionUI();
  }
};

$('similarDialog').addEventListener('close', clearSimilarThumbUrls);

// ---------- Batch Manual Edit, Undo, Delete, Download ----------

function rememberBatch(changes) {
  if (changes.length) {
    lastBatchUndo = changes;
    $('undoBatch').hidden = false;
  }
}

$('applyBatch').onclick = async () => {
  if (!selected.size) return toast('請先選取圖片');
  const operation = $('batchOperation').value;
  const tags = tagsOf([...batchTags]);
  if (!tags.length && operation !== 'replace') return toast('請選擇要操作的標籤');
  const ids = [...selected];
  if (
    operation === 'replace' &&
    !confirm(`將取代 ${ids.length} 張圖片的全部標籤${!tags.length ? '（清空標籤）' : ''}，確定繼續？`)
  ) {
    return;
  }
  if (busy) return;
  busy = true;
  $('applyBatch').disabled = true;
  try {
    const changes = await persistBatchTransform(ids, (p) => ({
      ...p,
      tags: changeTags(p.tags || [], tags, operation)
    }));
    rememberBatch(changes);
    $('batchDialog').close();
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
    }
    toast(`已更新 ${changes.length} 張圖片，可復原最近批次`);
  } catch (e) {
    toast('批次修改未完成：' + errorText(e));
  } finally {
    busy = false;
    $('applyBatch').disabled = false;
  }
};

$('undoBatch').onclick = async () => {
  if (!lastBatchUndo || busy) return;
  busy = true;
  $('undoBatch').disabled = true;
  const saved = lastBatchUndo;
  const lookup = new Map(saved.map((x) => [x.id, x]));
  try {
    const restored = await persistBatchTransform(
      saved.map((x) => x.id),
      (p) => {
        const item = lookup.get(p.id);
        return equalTags(p.tags || [], item.after) ? { ...p, tags: item.before } : null;
      }
    );
    lastBatchUndo = null;
    $('undoBatch').hidden = true;
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
    }
    toast(`已復原 ${restored.length} 張`);
  } catch (e) {
    toast(errorText(e));
  } finally {
    busy = false;
    $('undoBatch').disabled = false;
  }
};

$('batchDeleteBtn').onclick = async () => {
  if (!selected.size || busy) return;
  if (!confirm(`確定要刪除已勾選的 ${selected.size} 張圖片？`)) return;
  busy = true;
  try {
    const targets = photos.filter((p) => selected.has(p.id));
    for (const p of targets) {
      await deletePhotoRecord(p);
    }
    selected.clear();
    renderFilters();
    render();
    updateStorageLine();
    toast(`已刪除 ${targets.length} 張圖片`);
  } catch (e) {
    toast(errorText(e));
  } finally {
    busy = false;
  }
};

$('batchDownloadBtn').onclick = async () => {
  if (!selected.size) return toast('請先勾選要下載的圖片');
  if (selected.size === 1) {
    const one = photos.find((p) => selected.has(p.id));
    if (one) {
      try {
        await downloadSinglePhoto(one);
        return;
      } catch (e) {
        toast(errorText(e));
      }
    }
  }
  openBackupDialog('selected');
};

// ---------- Enhanced Backup, Download & Restore ----------

function getBackupTargetPhotos() {
  const scope = $('backupScope').value;
  if (scope === 'selected') return photos.filter((p) => selected.has(p.id));
  if (scope === 'filtered') return matching();
  return photos;
}

function updateBackupScopeInfo() {
  const targets = getBackupTargetPhotos();
  const format = $('backupFormat').value;
  const totalBytes = targets.reduce((sum, p) => sum + (Number(p.size) || 0), 0);
  if (!targets.length) {
    $('backupScopeInfo').textContent = '目前所選範圍沒有任何圖片。';
    $('exportBackup').disabled = true;
    return;
  }
  $('exportBackup').disabled = false;
  if (format === 'thumbs') {
    const est = targets.length * 18 * 1024;
    $('backupScopeInfo').textContent = `將打包 ${targets.length} 張輕量縮圖（預估約 ${sizeText(est)} · 免 CORS 立即下載）。`;
  } else {
    const estChunks = Math.max(1, Math.ceil(totalBytes / (150 * 1024 * 1024)));
    $('backupScopeInfo').textContent = `將打包 ${targets.length} 張原圖（總計約 ${sizeText(totalBytes)} · 預計分 ${estChunks} 卷 ZIP）。`;
  }
}

function openBackupDialog(defaultScope = 'all') {
  $('backupScope').value = defaultScope === 'selected' && selected.size ? 'selected' : defaultScope;
  $('backupBarWrap').hidden = true;
  $('backupStatus').textContent = '';
  updateBackupScopeInfo();
  showDialog('backupDialog');
}

$('backupScope').onchange = updateBackupScopeInfo;
$('backupFormat').onchange = updateBackupScopeInfo;

$('copyCorsCmdBtn').onclick = async () => {
  const cmd = $('corsCmdText').textContent.trim();
  try {
    await navigator.clipboard.writeText(cmd);
    toast('📋 已複製 Cloud Shell 指令！貼上執行即可開啟原圖 ZIP 下載。', 4000);
  } catch {
    toast('請手動選取上方指令複製');
  }
};

$('exportIndexJson').onclick = () => {
  const targets = getBackupTargetPhotos();
  if (!targets.length) return toast('目前範圍沒有圖片');
  const blob = new Blob(
    [
      JSON.stringify(
        {
          format: 'nature-atelier-firebase',
          version: 3,
          updatedAt: Date.now(),
          groups: getGroups(),
          photos: targets
        },
        null,
        2
      )
    ],
    { type: 'application/json' }
  );
  downloadBlob(blob, `nature-index-${new Date().toISOString().slice(0, 10)}.json`);
  toast(`已下載 ${targets.length} 張圖片的標籤索引 JSON`);
};

$('exportOfflineHtml').onclick = () => {
  const targets = getBackupTargetPhotos();
  if (!targets.length) return toast('目前範圍沒有圖片');
  const today = new Date().toISOString().slice(0, 10);
  const rows = targets
    .map((p) => {
      const url = p.origUrl || '';
      const thumb = p.thumbUrl || p.origUrl || '';
      const tagsStr = (p.tags || []).join('、');
      return `<div class="item">
        ${thumb ? `<img src="${esc(thumb)}" loading="lazy" alt="${esc(p.title)}">` : ''}
        <div class="meta">
          <b>${esc(p.title)}</b>
          <small>${esc(p.source || '其他')} · ${p.width ? `${p.width}×${p.height}` : ''} · ${sizeText(p.size)}</small>
          <p>${esc(tagsStr || '待分類')}</p>
          ${p.description ? `<small>${esc(p.description)}</small>` : ''}
          ${url ? `<div style="margin-top:6px"><a href="${esc(url)}" target="_blank" rel="noopener" download="${esc(p.title)}">⬇ 開啟／下載原圖</a></div>` : ''}
        </div>
      </div>`;
    })
    .join('\n');

  const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>內恰的收藏室 · 備份清單 (${today})</title>
<style>body{font:14px/1.5 system-ui,sans-serif;background:#f6f4ee;color:#2b3831;margin:0;padding:24px}h1{margin:0 0 8px}p.sub{color:#6f7972;margin:0 0 20px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px}.item{background:#fffefa;border:1px solid #dfe3d9;border-radius:12px;overflow:hidden}.item img{width:100%;aspect-ratio:3/4;object-fit:cover;display:block;background:#ecece5}.meta{padding:10px}.meta b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.meta p{margin:4px 0;font-size:12px;color:#3b5f4f}a{display:inline-block;padding:4px 10px;background:#3b5f4f;color:#fff;border-radius:8px;text-decoration:none;font-size:12px}</style>
</head><body><h1>內恰的收藏室 · 原圖備份清單（${today}）</h1><p class="sub">共 ${targets.length} 張 · 點擊每張卡片下方按鈕即可開啟或另存原圖（免 CORS 限制）。</p><div class="grid">${rows}</div></body></html>`;

  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `nature-backup-links-${today}.html`);
  toast(`已匯出 ${targets.length} 張圖片的離線原圖下載頁 HTML！`);
};

$('exportBackup').onclick = async () => {
  const targets = getBackupTargetPhotos();
  const format = $('backupFormat').value;
  if (!targets.length) return toast('目前範圍沒有圖片');
  if (typeof window.JSZip === 'undefined') return toast('JSZip 尚未載入完成，請稍候再試');
  if (busy) return;

  busy = true;
  backupStopRequested = false;
  $('exportBackup').disabled = true;
  $('stopBackupBtn').hidden = false;
  $('backupBarWrap').hidden = false;
  $('backupBar').style.width = '0%';
  backupUrls.forEach(URL.revokeObjectURL);
  backupUrls = [];
  $('backupDownloads').innerHTML = '';

  const today = new Date().toISOString().slice(0, 10);
  const maxChunkBytes = format === 'thumbs' ? 80 * 1024 * 1024 : 150 * 1024 * 1024;

  try {
    const chunks = [];
    let chunk = [];
    let bytes = 0;
    for (const p of targets) {
      const estSize = format === 'thumbs' ? 20 * 1024 : Number(p.size) || 1024 * 1024;
      if (bytes + estSize > maxChunkBytes && chunk.length) {
        chunks.push(chunk);
        chunk = [];
        bytes = 0;
      }
      chunk.push(p);
      bytes += estSize;
    }
    if (chunk.length) chunks.push(chunk);

    let globalIdx = 0;
    let failedCount = 0;

    for (let i = 0; i < chunks.length; i++) {
      if (backupStopRequested) break;
      const zip = new window.JSZip();
      const usedPaths = new Set();
      const includedMetas = [];

      for (let j = 0; j < chunks[i].length; j++) {
        if (backupStopRequested) break;
        const p = chunks[i][j];
        globalIdx++;
        $('backupStatus').textContent = `讀取第 ${i + 1} / ${chunks.length} 卷（總進度 ${globalIdx} / ${targets.length}）：${p.title}`;
        $('backupBar').style.width = `${Math.round((globalIdx / targets.length) * 100)}%`;

        let blob = null;
        if (format === 'thumbs') {
          blob = await getAiImageBlobForPhoto(p).catch(() => null);
        } else if (cloudMode && p.origUrl) {
          try {
            const r = await fetch(p.origUrl);
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            blob = await r.blob();
          } catch (fetchErr) {
            if (j === 0 && i === 0) {
              $('corsHelpDetails').open = true;
              throw new Error(
                '瀏覽器因 Firebase Storage 跨域限制（CORS）無法直接打包原圖 ZIP。\n👉 解法 1：打開下方黃色框框，複製 1 行指令到 Cloud Shell 執行即可永久解鎖原圖 ZIP！\n👉 解法 2：立刻把打包格式換成「⚡ 輕量縮圖備份 ZIP」或點「匯出離線原圖下載頁 HTML」。'
              );
            }
            failedCount++;
            continue;
          }
        } else {
          const b = await getLocalBlob(db, p.id);
          blob = b ? b.original : null;
        }

        if (!blob) {
          failedCount++;
          continue;
        }

        includedMetas.push(p);
        if (format === 'restore') {
          zip.file('images/' + p.id, blob);
        } else {
          const folder = pickFolderForPhoto(p);
          const ext = format === 'thumbs' ? 'webp' : extFromMime(p.type || blob.type);
          let base = sanitizeFilename(p.title, ext);
          if (format === 'thumbs') {
            base = base.replace(/\.[^.]+$/, '') + '.webp';
          } else if (!/\.[^.]{2,5}$/.test(base)) {
            base = `${base}.${ext}`;
          }
          let zipPath = `${folder}/${base}`;
          let dup = 2;
          while (usedPaths.has(zipPath.toLowerCase())) {
            zipPath = `${folder}/${base.replace(/(\.[^.]+)$/, ` (${dup++})$1`)}`;
          }
          usedPaths.add(zipPath.toLowerCase());
          zip.file(zipPath, blob);
        }
      }

      if (!includedMetas.length) continue;

      if (format === 'restore') {
        zip.file(
          'manifest.json',
          JSON.stringify({
            format: 'nature-atelier',
            version: 1,
            part: i + 1,
            totalParts: chunks.length,
            photos: includedMetas
          })
        );
      } else {
        zip.file(
          'index.json',
          JSON.stringify(
            {
              format: 'nature-atelier-export',
              kind: format,
              part: i + 1,
              totalParts: chunks.length,
              exportedAt: Date.now(),
              photos: includedMetas
            },
            null,
            2
          )
        );
      }

      const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, (m) => {
        $('backupStatus').textContent = `打包第 ${i + 1} / ${chunks.length} 卷 ZIP：${Math.round(m.percent)}%`;
      });
      const url = URL.createObjectURL(zipBlob);
      backupUrls.push(url);
      const prefix = format === 'thumbs' ? 'nature-thumbs' : format === 'folders' ? 'nature-photos' : 'nature-backup';
      const filename =
        chunks.length === 1 ? `${prefix}-${today}.zip` : `${prefix}-${today}-part${i + 1}.zip`;

      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.className = 'backup-link';
      a.textContent = `⬇ 下載第 ${i + 1} 卷（${includedMetas.length} 張 · ${sizeText(zipBlob.size)}）`;
      $('backupDownloads').append(a);

      // Auto-trigger download when there's only 1 volume for convenience
      if (chunks.length === 1 && !backupStopRequested) {
        a.click();
      }
    }

    if (backupStopRequested) {
      $('backupStatus').textContent = '已停止打包（上方已生成的分卷仍可點擊下載）。';
    } else {
      $('backupStatus').textContent =
        `✅ 打包完成！${chunks.length > 1 ? '請依序點選下方每一卷的綠色按鈕下載。' : '已自動開始下載（若未彈出請點下方綠色按鈕）。'}` +
        (failedCount ? `（有 ${failedCount} 張略過）` : '');
      toast('✅ 圖片備份 ZIP 已準備完成！');
    }
  } catch (e) {
    $('backupStatus').textContent = '備份未完成：\n' + errorText(e);
  } finally {
    busy = false;
    $('stopBackupBtn').hidden = true;
    updateBackupScopeInfo();
  }
};

$('stopBackupBtn').onclick = () => {
  backupStopRequested = true;
  $('backupStatus').textContent = '正在停止打包…';
};

$('restoreBackup').onclick = async () => {
  const files = [...$('restoreFile').files];
  if (!files.length) return toast('請選擇備份 ZIP');
  if (typeof window.JSZip === 'undefined') return toast('JSZip 尚未載入完成，請稍候再試');
  if (busy) return;
  busy = true;
  $('restoreBackup').disabled = true;
  let ok = 0;
  let skip = 0;
  const known = new Set(photos.map((p) => p.id));

  try {
    for (const file of files) {
      if (file.size > 260 * 1024 * 1024) throw new Error('單卷備份過大');
      const zip = await window.JSZip.loadAsync(file);
      const mf = zip.file('manifest.json');
      if (!mf) throw new Error('不是系統還原格式的備份 ZIP（缺少 manifest.json）');
      const m = JSON.parse(await mf.async('string'));
      if (m.format !== 'nature-atelier' || !Array.isArray(m.photos)) {
        throw new Error('備份格式不相容');
      }
      for (const p of m.photos) {
        if (known.has(p.id)) {
          skip++;
          continue;
        }
        const entry = zip.file('images/' + p.id);
        if (!entry) throw new Error('備份缺少原圖');
        const raw = await entry.async('blob');
        const original = new Blob([raw], { type: p.type || 'image/png' });
        const t = await createThumbnails(original);
        let safe = {
          id: p.id,
          title: String(p.title || '未命名圖片').slice(0, 120),
          description: String(p.description || '').slice(0, 2000),
          source: ['GPT', 'Gemini', '其他'].includes(p.source) ? p.source : detectSourceFromFilename(p.title, '其他'),
          tags: tagsOf(p.tags),
          favorite: p.favorite === true,
          createdAt: Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
          size: original.size,
          type: original.type,
          width: t.width,
          height: t.height,
          dhash: t.dhash || ''
        };
        if (cloudMode) {
          safe = await uploadFirebasePhoto(safe, original, t.thumb, t.aiThumbDataUrl);
          putCachedThumb(db, safe.id, t.thumb).catch(() => {});
          photos.unshift(safe);
        } else {
          await saveLocalRecord(db, safe, { original, thumb: t.thumb });
        }
        known.add(safe.id);
        ok++;
        $('backupStatus').textContent = `已還原 ${ok} 張${cloudMode ? '至 Firebase 雲端' : ''}；重複略過 ${skip} 張`;
      }
    }
    $('backupStatus').textContent = `完成：已還原 ${ok} 張；重複略過 ${skip} 張。`;
  } catch (e) {
    $('backupStatus').textContent = `還原中止：${errorText(e)}\n已成功還原 ${ok} 張，修正後可重試。`;
  } finally {
    busy = false;
    $('restoreBackup').disabled = false;
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
      updateStorageLine();
    }
  }
};

// ---------- Settings & Manage Tags (3 Tabs + Custom Standard Group Editor) ----------

function populateModelSelect(selectId, currentVal, allowCustomOption = true) {
  const select = $(selectId);
  if (!select) return;
  const val = String(currentVal || DEFAULT_GEMINI_MODEL).trim();

  // Merge live/cached models with presets (dedup by id)
  const seen = new Set();
  const merged = [];
  for (const m of [...availableGeminiModels, ...PRESET_GEMINI_MODELS]) {
    if (!m || !m.id || seen.has(m.id)) continue;
    seen.add(m.id);
    merged.push({
      id: m.id,
      label: m.label || m.id,
      group: m.group || classifyModelGroup(m.id)
    });
  }
  if (val && !seen.has(val)) {
    seen.add(val);
    merged.unshift({
      id: val,
      label: `${val}（目前設定）`,
      group: classifyModelGroup(val)
    });
  }

  const groupMeta = [
    { key: 'lite', title: '⚡ 輕量極速（Flash-Lite · 省額度）' },
    { key: 'flash', title: '✨ 平衡主力（Flash · 推薦）' },
    { key: 'pro', title: '🧠 進階高精度（Pro）' },
    { key: 'other', title: '🔹 其他可用模型' }
  ];

  select.innerHTML = '';
  for (const gm of groupMeta) {
    const items = merged.filter((m) => m.group === gm.key);
    if (!items.length) continue;
    const og = document.createElement('optgroup');
    og.label = `${gm.title} (${items.length})`;
    for (const m of items) {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label;
      og.append(opt);
    }
    select.append(og);
  }

  if (allowCustomOption) {
    const customOpt = document.createElement('option');
    customOpt.value = '__custom__';
    customOpt.textContent = '✎ 手動輸入其他模型 ID…';
    select.append(customOpt);
  }

  select.value = val || DEFAULT_GEMINI_MODEL;
  if (selectId === 'setGeminiModel') {
    $('setGeminiModelCustom').hidden = true;
    $('setGeminiModelCustom').value = '';
  }
}

async function ensureLiveGeminiModels(apiKey, { force = false, silent = false } = {}) {
  const key = String(apiKey || '').trim();
  if (!key) return availableGeminiModels;
  const SIX_HOURS = 6 * 60 * 60 * 1000;
  if (!force && cachedModelsUpdatedAt && Date.now() - cachedModelsUpdatedAt < SIX_HOURS && availableGeminiModels.length > PRESET_GEMINI_MODELS.length) {
    return availableGeminiModels;
  }
  if (modelFetchInFlight && !force) return modelFetchInFlight;

  const task = (async () => {
    const models = await fetchAvailableGeminiModels(key);
    if (!models.length) throw new Error('未取得任何支援 generateContent 的模型');
    availableGeminiModels = models;
    cachedModelsUpdatedAt = Date.now();
    saveCachedGeminiModels(models);

    const curSet = $('setGeminiModel') ? getSelectedSettingsModel() : (settings.geminiModel || DEFAULT_GEMINI_MODEL);
    if ($('setGeminiModel')) populateModelSelect('setGeminiModel', curSet, true);
    if ($('aiBatchModel')) populateModelSelect('aiBatchModel', $('aiBatchModel').value || settings.geminiModel || DEFAULT_GEMINI_MODEL, false);
    if ($('settingsDialog')?.open && $('aiTestStatus')) {
      $('aiTestStatus').textContent = `✓ 已載入全部 ${models.length} 個可用模型`;
    }
    if (!silent) toast(`已載入 ${models.length} 個可用模型到下拉選單`);
    return models;
  })();

  modelFetchInFlight = task;
  try {
    return await task;
  } finally {
    if (modelFetchInFlight === task) modelFetchInFlight = null;
  }
}

function getSelectedSettingsModel() {
  const sel = $('setGeminiModel').value;
  if (sel === '__custom__') {
    return $('setGeminiModelCustom').value.trim() || DEFAULT_GEMINI_MODEL;
  }
  return sel || DEFAULT_GEMINI_MODEL;
}

$('setGeminiModel').onchange = () => {
  const isCustom = $('setGeminiModel').value === '__custom__';
  $('setGeminiModelCustom').hidden = !isCustom;
  if (isCustom) $('setGeminiModelCustom').focus();
};

$('toggleGeminiKeyBtn').onclick = () => {
  const input = $('setGeminiKey');
  const isPwd = input.type === 'password';
  input.type = isPwd ? 'text' : 'password';
  $('toggleGeminiKeyBtn').textContent = isPwd ? '🙈 隱藏' : '👁 顯示';
};

$('loadModelsBtn').onclick = async () => {
  const key = $('setGeminiKey').value.trim();
  if (!key) return toast('請先在上方填入 Gemini API Key');
  const btn = $('loadModelsBtn');
  btn.disabled = true;
  $('aiTestStatus').textContent = '正在向 Google 查詢全部可用模型…';
  try {
    await ensureLiveGeminiModels(key, { force: true, silent: false });
  } catch (e) {
    $('aiTestStatus').textContent = '✗ ' + errorText(e);
    toast(errorText(e), 6000);
  } finally {
    btn.disabled = false;
  }
};

$('testAiBtn').onclick = async () => {
  const key = $('setGeminiKey').value.trim();
  const model = getSelectedSettingsModel();
  if (!key) return toast('請先填入 Gemini API Key');
  const btn = $('testAiBtn');
  btn.disabled = true;
  $('aiTestStatus').textContent = `測試 ${model} 連線中…`;
  try {
    const res = await testGeminiConnection({ apiKey: key, model });
    if (res.usage) recordAiUsage(res.usage, true);
    $('aiTestStatus').textContent = `✓ 連線成功（${res.latencyMs}ms · ${model}）`;
    toast(`AI 連線測試成功：${model}（${res.latencyMs}ms）`);
  } catch (e) {
    $('aiTestStatus').textContent = '✗ ' + errorText(e);
    toast(errorText(e), 6000);
  } finally {
    btn.disabled = false;
  }
};

function openSettingsDialog() {
  $('setGoogleClientId').value = settings.googleClientId || '';
  $('setDriveFolder').value = settings.driveFolderInput || '內恰的收藏室';
  $('setGeminiKey').value = settings.geminiApiKey || '';
  $('setGeminiKey').type = 'password';
  $('toggleGeminiKeyBtn').textContent = '👁 顯示';
  populateModelSelect('setGeminiModel', settings.geminiModel || DEFAULT_GEMINI_MODEL, true);
  $('setAiDelay').value = settings.aiDelayMs || 4500;
  $('setAiAutoDesc').checked = settings.aiAutoDescription !== false;
  $('aiTestStatus').textContent = cachedModelsUpdatedAt
    ? `✓ 下拉選單已載入 ${availableGeminiModels.length} 個模型`
    : (settings.geminiApiKey ? '正在自動載入可用模型…' : '');
  updateCloudUI();
  showDialog('settingsDialog');
  if (settings.geminiApiKey) {
    ensureLiveGeminiModels(settings.geminiApiKey, { silent: true }).catch(() => {});
  }
}

$('saveSettingsBtn').onclick = async () => {
  settings = saveSettings({
    ...settings,
    googleClientId: $('setGoogleClientId').value.trim(),
    driveFolderInput: $('setDriveFolder').value.trim() || '內恰的收藏室',
    geminiApiKey: $('setGeminiKey').value.trim(),
    geminiModel: getSelectedSettingsModel(),
    aiDelayMs: Math.max(200, Number($('setAiDelay').value) || 4500),
    aiAutoDescription: $('setAiAutoDesc').checked
  });
  renderQuotaUI();
  updateCloudUI();
  $('settingsDialog').close();
  try {
    if (await syncSettingsToCloud()) {
      toast('設定已儲存並同步至你的私人雲端（換手機自動套用）！');
      return;
    }
  } catch {}
  toast('設定已儲存！');
};

$('clearCacheBtn').onclick = async () => {
  try {
    await clearThumbCache(db);
    toast('已清除本機快取');
  } catch (e) {
    toast(errorText(e));
  }
};

function switchManageTab(tabName) {
  document.querySelectorAll('#manageTagsDialog .tabs button').forEach((b) => {
    b.classList.toggle('active', b.dataset.mtab === tabName);
  });
  document.querySelectorAll('#manageTagsDialog .tab-panel').forEach((panel) => {
    panel.hidden = panel.id !== `mtab-${tabName}`;
  });
}

function updateCleanupPreview() {
  const threshold = Number($('cleanupThreshold').value) || 2;
  const stdSet = getStandardTagSet();
  const counts = getTagCounts();
  const toRemove = new Set();
  for (const [tag, n] of counts.entries()) {
    if (!stdSet.has(tag) && n <= threshold) {
      toRemove.add(tag);
    }
  }
  const affectedPhotos = photos.filter((p) => (p.tags || []).some((t) => toRemove.has(t))).length;
  if (!toRemove.size) {
    $('cleanupPreview').textContent = '目前沒有符合條件的雜亂自訂標籤，介面已經很乾淨了！';
    $('cleanupCustomTagsBtn').disabled = true;
  } else {
    $('cleanupPreview').textContent = `將移除 ${toRemove.size} 個自訂標籤（影響 ${affectedPhotos} 張圖片；標準分類與圖片描述完全保留）。`;
    $('cleanupCustomTagsBtn').disabled = false;
  }
  return { toRemove, affectedPhotos };
}

function renderGroupEditor() {
  const wrap = $('groupEditorList');
  wrap.innerHTML = '';
  const entries = Object.entries(draftGroups);
  for (const [groupName, tags] of entries) {
    const card = document.createElement('div');
    card.className = 'group-editor-card';

    const head = document.createElement('div');
    head.className = 'group-editor-head';
    head.innerHTML = `<b>${esc(groupName)} <small class="muted">(${tags.length})</small></b>`;
    if (entries.length > 1) {
      const delGroupBtn = document.createElement('button');
      delGroupBtn.type = 'button';
      delGroupBtn.className = 'ghost';
      delGroupBtn.style.cssText = 'padding:2px 8px;font-size:12px;color:var(--rose)';
      delGroupBtn.textContent = '刪除分類';
      delGroupBtn.onclick = () => {
        if (!confirm(`確定刪除「${groupName}」分類按鈕？（不會刪除圖片既有的標籤）`)) return;
        delete draftGroups[groupName];
        renderGroupEditor();
      };
      head.append(delGroupBtn);
    }
    card.append(head);

    const pills = document.createElement('div');
    pills.className = 'chips';
    for (const tag of tags) {
      const pill = document.createElement('span');
      pill.className = 'group-tag-pill';
      pill.innerHTML = `<span>${esc(tag)}</span>`;
      const xBtn = document.createElement('button');
      xBtn.type = 'button';
      xBtn.textContent = '×';
      xBtn.setAttribute('aria-label', `移除 ${tag}`);
      xBtn.onclick = () => {
        draftGroups[groupName] = draftGroups[groupName].filter((t) => t !== tag);
        renderGroupEditor();
      };
      pill.append(xBtn);
      pills.append(pill);
    }
    card.append(pills);

    const addRow = document.createElement('div');
    addRow.className = 'row';
    addRow.style.marginTop = '8px';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = `新增到「${groupName}」（可一次貼多個，用頓號或逗號隔開）`;
    inp.style.cssText = 'flex:1;padding:6px 10px;font-size:12.5px';
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'compact-btn';
    addBtn.textContent = '＋ 加入';

    const doAdd = () => {
      const parts = inp.value
        .split(/[、,，\s]+/)
        .map((s) => s.trim().slice(0, 30))
        .filter(Boolean);
      if (!parts.length) return;
      draftGroups[groupName] = [...new Set([...draftGroups[groupName], ...parts])].slice(0, 60);
      renderGroupEditor();
    };
    addBtn.onclick = doAdd;
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        doAdd();
      }
    });

    addRow.append(inp, addBtn);
    card.append(addRow);
    wrap.append(card);
  }
}

function refreshManageTagsDialog() {
  const stdSet = getStandardTagSet();
  const counts = getTagCounts();
  const input = $('tagRenameFrom');
  input.innerHTML = '';
  const sorted = [...counts.entries()].sort((a, b) => {
    const aCustom = stdSet.has(a[0]) ? 1 : 0;
    const bCustom = stdSet.has(b[0]) ? 1 : 0;
    if (aCustom !== bCustom) return aCustom - bCustom;
    return b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant');
  });
  for (const [tag, n] of sorted) {
    const o = document.createElement('option');
    o.value = tag;
    const kind = stdSet.has(tag) ? '標準' : '自訂';
    o.textContent = `[${kind}] ${tag}（${n} 張）`;
    input.append(o);
  }
  $('tagRenameTo').value = '';
  $('tagRenameCount').textContent = counts.size ? '修改或刪除會套用到所有包含此標籤的圖片（支援復原）。' : '目前還沒有圖片標籤。';
  $('renameTag').disabled = !counts.size;
  $('deleteTagBtn').disabled = !counts.size;
  updateCleanupPreview();
}

$('manageTagsBtn').onclick = () => {
  draftGroups = getGroups();
  refreshManageTagsDialog();
  renderGroupEditor();
  switchManageTab('tagRename');
  showDialog('manageTagsDialog');
};

$('addGroupBtn').onclick = () => {
  const name = $('newGroupName').value.trim().slice(0, 20);
  if (!name) return toast('請輸入分類名稱（例如：表情）');
  if (draftGroups[name]) return toast(`「${name}」分類已存在`);
  draftGroups[name] = [];
  $('newGroupName').value = '';
  renderGroupEditor();
};

$('newGroupName').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    $('addGroupBtn').click();
  }
});

$('resetGroupsBtn').onclick = () => {
  if (!confirm('確定恢復為預設的 5 大標準分類按鈕？（不會刪除圖片上已存在的標籤）')) return;
  draftGroups = cloneDefaultGroups();
  renderGroupEditor();
  toast('已載入預設分類，點「儲存並同步」即可生效');
};

$('saveGroupsBtn').onclick = async () => {
  const normalized = normalizeGroups(draftGroups);
  settings = saveSettings({ ...settings, customGroups: normalized });
  draftGroups = getGroups();
  renderFilters();
  refreshManageTagsDialog();
  renderGroupEditor();
  try {
    if (await syncSettingsToCloud()) {
      toast('✅ 標準分類已儲存並同步至雲端，AI 也會立刻辨識新標籤！', 4500);
      return;
    }
  } catch {}
  toast('✅ 標準分類已儲存，AI 也會立刻辨識新標籤！', 4000);
};

$('cleanupThreshold').onchange = updateCleanupPreview;

$('deleteTagBtn').onclick = async () => {
  const target = $('tagRenameFrom').value;
  if (!target || busy) return;
  const ids = photos.filter((p) => (p.tags || []).includes(target)).map((p) => p.id);
  if (!ids.length) return;
  if (!confirm(`確定要從 ${ids.length} 張圖片中移除「${target}」標籤？（不會刪除圖片）`)) return;
  busy = true;
  $('deleteTagBtn').disabled = true;
  try {
    const changes = await persistBatchTransform(ids, (p) => ({
      ...p,
      tags: (p.tags || []).filter((t) => t !== target)
    }));
    rememberBatch(changes);
    active.delete(target);
    excluded.delete(target);
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
    }
    refreshManageTagsDialog();
    toast(`已從 ${changes.length} 張圖片移除「${target}」，可復原最近批次`);
  } catch (e) {
    toast(errorText(e));
  } finally {
    busy = false;
    $('deleteTagBtn').disabled = false;
  }
};

$('cleanupCustomTagsBtn').onclick = async () => {
  if (busy) return;
  const { toRemove, affectedPhotos } = updateCleanupPreview();
  if (!toRemove.size) return toast('沒有需要清理的自訂標籤');
  if (
    !confirm(
      `確定要一次清理這 ${toRemove.size} 個自訂標籤（影響 ${affectedPhotos} 張圖片）？\n\n不會刪除任何圖片、標準分類標籤或畫面描述，清完後也可點「復原最近批次」。`
    )
  ) {
    return;
  }
  busy = true;
  $('cleanupCustomTagsBtn').disabled = true;
  $('cleanupPreview').textContent = `正在清理 ${affectedPhotos} 張圖片的雜亂自訂標籤…`;
  try {
    const ids = photos.filter((p) => (p.tags || []).some((t) => toRemove.has(t))).map((p) => p.id);
    const changes = await persistBatchTransform(ids, (p) => ({
      ...p,
      tags: (p.tags || []).filter((t) => !toRemove.has(t))
    }));
    rememberBatch(changes);
    for (const t of toRemove) {
      active.delete(t);
      excluded.delete(t);
    }
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
    }
    refreshManageTagsDialog();
    toast(`🧹 清理完成！已移除 ${toRemove.size} 個雜亂自訂標籤（更新 ${changes.length} 張，可復原）`, 6000);
  } catch (e) {
    $('cleanupPreview').textContent = '清理失敗：' + errorText(e);
    toast(errorText(e));
  } finally {
    busy = false;
    updateCleanupPreview();
  }
};

$('renameTag').onclick = async () => {
  const from = $('tagRenameFrom').value;
  const to = $('tagRenameTo').value.trim().slice(0, 30);
  if (!to || to === from) return toast('請輸入不同的新標籤名稱');
  const ids = photos.filter((p) => (p.tags || []).includes(from)).map((p) => p.id);
  if (!confirm(`將 ${ids.length} 張圖片的「${from}」改成「${to}」？已有同名標籤會合併。`)) return;
  if (busy) return;
  busy = true;
  $('renameTag').disabled = true;
  try {
    const changes = await persistBatchTransform(ids, (p) => ({
      ...p,
      tags: renameTags(p.tags || [], from, to)
    }));
    rememberBatch(changes);
    if (active.has(from)) {
      active.delete(from);
      active.add(to);
    }
    if (excluded.has(from)) {
      excluded.delete(from);
      excluded.add(to);
    }
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
    }
    refreshManageTagsDialog();
    toast(`已修改 ${changes.length} 張，可復原最近批次`);
  } catch (e) {
    toast(errorText(e));
  } finally {
    busy = false;
    $('renameTag').disabled = false;
  }
};

$('autoClassifySourceBtn').onclick = async () => {
  if (busy) return;
  const dirty = [];
  let gptCount = 0;
  let gemCount = 0;
  for (const p of photos) {
    const detected = detectSourceFromFilename(p.title, p.source || '其他');
    if (detected !== p.source) {
      dirty.push({ ...p, source: detected });
      if (detected === 'GPT') gptCount++;
      else if (detected === 'Gemini') gemCount++;
    }
  }
  if (!dirty.length) {
    $('autoSourceStatus').textContent = '全部圖片的來源已經都符合檔名規則了！';
    return toast('所有圖片來源都已經正確，無需更新');
  }
  if (!confirm(`偵測到 ${dirty.length} 張可自動歸類（GPT ${gptCount} 張、Gemini ${gemCount} 張），確定一次更新？`)) {
    return;
  }
  busy = true;
  $('autoClassifySourceBtn').disabled = true;
  $('autoSourceStatus').textContent = `正在更新 ${dirty.length} 張圖片來源…`;
  try {
    if (cloudMode) {
      await batchUpdateFirebasePhotos(dirty);
      const map = new Map(dirty.map((x) => [x.id, x]));
      photos = photos.map((p) => map.get(p.id) || p);
    } else {
      for (const next of dirty) {
        await saveLocalRecord(db, next);
      }
      await reload();
    }
    render();
    const msg = `已完成歸類：更新 ${dirty.length} 張（GPT ${gptCount} 張、Gemini ${gemCount} 張）！`;
    $('autoSourceStatus').textContent = msg;
    toast(msg, 6000);
  } catch (e) {
    $('autoSourceStatus').textContent = '更新失敗：' + errorText(e);
    toast(errorText(e));
  } finally {
    busy = false;
    $('autoClassifySourceBtn').disabled = false;
  }
};

// ---------- Event Bindings ----------

document.querySelectorAll('[data-close]').forEach((b) => {
  b.onclick = async () => {
    if (busy) return;
    const dlg = b.closest('dialog');
    if (dlg.id === 'detailDialog' && settings.autoSaveDetail) {
      await flushPendingAutoSave();
    }
    dlg.close();
  };
});

document.querySelectorAll('dialog').forEach((d) => {
  if (d.id !== 'detailDialog') {
    d.addEventListener('cancel', (e) => {
      if (busy) e.preventDefault();
    });
  }
  d.addEventListener('click', async (e) => {
    if (e.target !== d || busy) return;
    if (d.id === 'detailDialog') {
      if (isPureView()) return;
      if (settings.autoSaveDetail) await flushPendingAutoSave();
    }
    d.close();
  });
});

document.querySelectorAll('#uploadDialog .tabs button').forEach((b) => {
  b.onclick = () => switchUploadTab(b.dataset.tab);
});

document.querySelectorAll('#manageTagsDialog .tabs button').forEach((b) => {
  b.onclick = () => switchManageTab(b.dataset.mtab);
});

document.querySelectorAll('[data-view]').forEach((b) => {
  b.onclick = () => {
    view = b.dataset.view;
    selected.clear();
    pageLimit = 60;
    document.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('active', x.dataset.view === view));
    render();
  };
});

$('search').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    pageLimit = 60;
    render();
  }, 150);
});

for (const id of ['aspectFilter', 'sourceFilter', 'match', 'sort']) {
  $(id).addEventListener('change', () => {
    if (id === 'sort' && $('sort').value === 'random') {
      reshuffleOrder();
    }
    pageLimit = 60;
    render();
  });
}

$('shuffleBtn').onclick = () => {
  if (!photos.length) return toast('圖庫目前沒有圖片');
  $('sort').value = 'random';
  reshuffleOrder();
  pageLimit = 60;
  render();
  toast('🎲 已隨機洗牌！', 1800);
};

$('randomPickBtn').onclick = () => {
  const list = matching();
  if (!list.length) return toast('目前篩選結果沒有圖片可抽');
  const pick = list[Math.floor(Math.random() * list.length)];
  openDetail(pick.id);
};

$('excludeModeBtn').onclick = () => {
  excludeMode = !excludeMode;
  syncExcludeModeUI();
  if (excludeMode) {
    toast('🚫 排除模式已開啟：現在點任何標籤都會將它排除', 2600);
  }
};

$('clearFilters').onclick = () => {
  active.clear();
  excluded.clear();
  excludeMode = false;
  syncExcludeModeUI();
  $('search').value = '';
  $('aspectFilter').value = '';
  $('sourceFilter').value = '';
  renderFilters();
  render();
};

$('moreBtn').onclick = () => {
  appendNextPage(60);
};

if ($('densityToggleBtn')) {
  $('densityToggleBtn').onclick = () => {
    const cur = settings.galleryDensity || 'masonry';
    const order = ['masonry', 'pure', 'normal'];
    const next = order[(order.indexOf(cur) + 1) % order.length];
    settings = saveSettings({ ...settings, galleryDensity: next });
    syncDensityUI();
    const msg =
      next === 'masonry'
        ? '🏛️ 已切換為「藝廊瀑布流」（直圖橫圖原比例自然排布）'
        : next === 'pure'
          ? '🖼️ 已切換為「純圖密集牆」（點圖直接欣賞）'
          : '▦ 已切換為「詳細資訊卡片」';
    toast(msg, 2200);
  };
}

function toggleAtelierTheme() {
  const cur = document.documentElement.getAttribute('data-theme') === 'darkroom' ? 'darkroom' : 'atelier-light';
  const next = cur === 'darkroom' ? 'atelier-light' : 'darkroom';
  applyAtelierTheme(next, true);
  toast(next === 'darkroom' ? '🌙 已進入「深夜墨綠暗房畫廊」' : '☀️ 已切換回「日間和紙美術館」', 2000);
}

if ($('sideThemeBtn')) $('sideThemeBtn').onclick = toggleAtelierTheme;
if ($('themeToggleBtn')) $('themeToggleBtn').onclick = toggleAtelierTheme;
syncAtelierThemeUI();

window.addEventListener('message', (ev) => {
  if (!ev || !ev.data || ev.data.type !== 'xiaoai:set_scene') return;
  const s = String(ev.data.scene || '').toLowerCase();
  applyAtelierTheme(s === 'sunset' ? 'atelier-light' : 'darkroom', false);
});

$('selectMode').onclick = () => {
  selecting = !selecting;
  selected.clear();
  render();
};

$('cancelSelect').onclick = () => {
  selecting = false;
  selected.clear();
  render();
};

$('selectVisible').onclick = () => {
  matching().forEach((p) => selected.add(p.id));
  render();
};

$('invertSelect').onclick = () => {
  for (const p of matching()) {
    if (selected.has(p.id)) selected.delete(p.id);
    else selected.add(p.id);
  }
  render();
};

$('uploadBtn').onclick = () => openUpload('uploadDirect');
$('sideUploadBtn').onclick = () => openUpload('uploadDirect');
$('bannerMigrateBtn').onclick = () => openUpload('uploadDriveMigrate');
$('helpBtn').onclick = () => showDialog('helpDialog');
$('quotaBtn').onclick = openQuotaDialog;
$('sideQuotaCard').onclick = openQuotaDialog;
$('openQuotaFromBatchBtn').onclick = () => openQuotaDialog();
$('backupBtn').onclick = () => openBackupDialog('all');
$('sideBackupBtn').onclick = () => openBackupDialog('all');
$('similarOpenBtn').onclick = openSimilarDialog;
$('sideSimilarBtn').onclick = openSimilarDialog;
$('settingsBtn').onclick = openSettingsDialog;
$('sideSettingsBtn').onclick = openSettingsDialog;
$('mobileCloudBtn').onclick = openSettingsDialog;
$('openGuideFromSettings').onclick = () => {
  $('settingsDialog').close();
  showDialog('helpDialog');
};

$('connectCloudBtn').onclick = handleGoogleLogin;
$('bannerConnectBtn').onclick = handleGoogleLogin;
$('settingsLoginBtn').onclick = async () => {
  $('settingsDialog').close();
  await handleGoogleLogin();
};
$('syncCloudBtn').onclick = () => loadCloudGallery(true);
$('disconnectCloudBtn').onclick = handleGoogleLogout;
$('settingsLogoutBtn').onclick = async () => {
  $('settingsDialog').close();
  await handleGoogleLogout();
};

$('aiBatchOpenBtn').onclick = () => openAiBatchDialog('untagged');
$('sideAiBatchBtn').onclick = () => openAiBatchDialog('untagged');
$('batchAiBtn').onclick = () => openAiBatchDialog('selected');
$('aiBatchTarget').addEventListener('change', renderBatchQuotaEstimate);
$('aiBatchLimit').addEventListener('change', renderBatchQuotaEstimate);
$('aiAutoStopBudget').addEventListener('change', () => {
  settings = saveSettings({ ...settings, aiAutoStopAtBudget: $('aiAutoStopBudget').checked });
  syncSettingsToCloud().catch(() => {});
  renderQuotaUI();
});

$('batchTagBtn').onclick = () => {
  batchTags = new Set();
  tagPanel('batchTags', batchTags);
  $('batchStatus').textContent = `將套用到 ${selected.size} 張`;
  showDialog('batchDialog');
};

$('files').onchange = () => setPendingFiles($('files').files);
$('chooseFolder').onclick = () => $('folderFiles').click();
$('folderFiles').onchange = () => setPendingFiles($('folderFiles').files);

function addCustom(inputId, targetId, set) {
  const t = $(inputId).value.trim();
  if (t) {
    set.add(t.slice(0, 30));
    $(inputId).value = '';
    tagPanel(targetId, set);
    if (targetId === 'editTags') scheduleAutoSave(true);
  }
}

$('addUploadTag').onclick = () => addCustom('customUploadTag', 'uploadTags', uploadTags);
$('addEditTag').onclick = () => addCustom('customEditTag', 'editTags', editTags);
$('addBatchTag').onclick = () => addCustom('customBatchTag', 'batchTags', batchTags);

for (const [inputId, targetId, getSet] of [
  ['customUploadTag', 'uploadTags', () => uploadTags],
  ['customEditTag', 'editTags', () => editTags],
  ['customBatchTag', 'batchTags', () => batchTags]
]) {
  $(inputId).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustom(inputId, targetId, getSet());
    }
  });
}

$('suggestUpload').onclick = () => {
  suggestions($('uploadDescription').value).forEach((t) => uploadTags.add(t));
  tagPanel('uploadTags', uploadTags);
  toast('已加入文字中找到的標籤，請確認。');
};

$('suggestEdit').onclick = () => {
  suggestions($('editDescription').value).forEach((t) => editTags.add(t));
  tagPanel('editTags', editTags);
  scheduleAutoSave(true);
};

$('previousPhoto').onclick = () => goDetail(-1);
$('nextPhoto').onclick = () => goDetail(1);
$('applyLastTags').onclick = () => {
  lastSavedTags.forEach((t) => editTags.add(t));
  tagPanel('editTags', editTags);
  scheduleAutoSave(true);
};
$('savePhoto').onclick = () => saveDetail(false);
$('saveNext').onclick = () => saveDetail(true);

$('deletePhoto').onclick = async () => {
  if (!current) return;
  const note = cloudMode ? '（將從 Firebase 雲端永久刪除）' : '（不會刪除你電腦原本的檔案）';
  if (!confirm(`確定刪除「${current.title}」？${note}`)) return;
  clearTimeout(autoSaveTimer);
  try {
    await deletePhotoRecord(current);
    selected.delete(current.id);
    similarSelected.delete(current.id);
    setPureView(false);
    $('detailDialog').close();
    renderFilters();
    render();
    updateStorageLine();
    if ($('similarDialog').open) renderSimilarGroups();
    toast('已刪除圖片');
  } catch (e) {
    toast(errorText(e));
  }
};

$('downloadOriginal').onclick = async () => {
  try {
    await downloadSinglePhoto(current);
  } catch (e) {
    toast(errorText(e));
  }
};

window.addEventListener('beforeunload', (e) => {
  if (busy) {
    e.preventDefault();
    e.returnValue = '';
  }
});

const FILTER_PANEL_KEY = 'nature-atelier-filter-open-v2';
const savedFilterOpen = localStorage.getItem(FILTER_PANEL_KEY);
if (savedFilterOpen === '1') {
  $('filterPanel').setAttribute('open', '');
} else {
  $('filterPanel').removeAttribute('open');
}
$('filterPanel').addEventListener('toggle', () => {
  try {
    localStorage.setItem(FILTER_PANEL_KEY, $('filterPanel').open ? '1' : '0');
  } catch {}
});

// ---------- Boot ----------

syncAutoSaveUI();
syncExcludeModeUI();
syncDensityUI();
renderQuotaUI();

(async () => {
  try {
    db = await openDB();
    db.onversionchange = () => db.close();
    updateCloudUI();

    let firstAuthHandled = false;
    observeAuth(async (user) => {
      if (user) {
        await loadCloudGallery(!firstAuthHandled ? false : true);
      } else {
        cloudMode = false;
        monthlyUsage = loadLocalAiUsage(getCurrentMonthKey());
        renderQuotaUI();
        updateCloudUI();
        await reload();
      }
      firstAuthHandled = true;
    });
  } catch (e) {
    $('grid').innerHTML = `<div class="empty"><h2>目前無法開啟瀏覽器儲存</h2><p>${esc(errorText(e))}</p></div>`;
    $('uploadBtn').disabled = true;
  }
})();

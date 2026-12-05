'use strict';

import {
  loadSettings,
  saveSettings,
  normalizeGeminiModel,
  openDB,
  getAllLocalPhotos,
  getLocalBlob,
  saveLocalRecord,
  removeLocalRecord,
  getCachedThumb,
  putCachedThumb,
  clearThumbCache
} from './db.js?v=4';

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
  saveFirebaseConfig
} from './firebase-cloud.js?v=3';

import {
  signIn as driveSignIn,
  ensureWorkspace as driveEnsureWorkspace,
  loadCloudIndex as driveLoadIndex,
  scanWorkspaceForNewImages as driveScanImages,
  fetchDriveMediaBlob
} from './drive.js?v=3';

import {
  DEFAULT_GEMINI_MODEL,
  PRESET_GEMINI_MODELS,
  fetchAvailableGeminiModels,
  testGeminiConnection,
  analyzeImageWithGemini
} from './ai.js?v=8';

const $ = (id) => document.getElementById(id);

const GROUPS = {
  角色: ['內恰', '杏目', '潘朵拉', '多人'],
  服裝: ['禮服', '婚紗', '泳裝', '旗袍', '便服', '居家服', '運動服', '制服', '決勝服', '女僕裝', '巫女服'],
  姿勢: ['站著', '坐著', '躺著', '蹲著', '跪坐', '擁抱', '牽手', '自拍'],
  場景: ['沙發', '床上', '室內', '街道', '海邊', '城市', '公園', '宴會廳', '宇宙'],
  構圖: ['全身', '上半身', '臉部特寫', '低角度', '俯瞰', '巨大化', '桌布']
};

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
  運動服: ['運動服', '運動內衣', '運動短褲']
};

const SUPPORTED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const tagsOf = (a) =>
  [...new Set((Array.isArray(a) ? a : []).filter((x) => typeof x === 'string').map((x) => x.trim().slice(0, 30)).filter(Boolean))].slice(0, 40);

const suggestions = (t) =>
  Object.values(GROUPS)
    .flat()
    .filter((tag) => (ALIASES[tag] || [tag]).some((x) => t.toLowerCase().includes(x)));

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const sizeText = (n) => {
  if (!n) return '—';
  return n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
};

// App State
let db = null;
let settings = loadSettings();
let cloudMode = false;
let photos = [];
let view = 'all';
let active = new Set();
let selected = new Set();
let selecting = false;
let pageLimit = 60;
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
let toastTimer = null;
let localThumbObserver = null;
let availableGeminiModels = [...PRESET_GEMINI_MODELS];
let lastAiFailedIds = [];
let randomSeed = Date.now();
let searchTimer = null;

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

    return { thumb, aiThumbDataUrl, width: w, height: h };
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

async function persistPhotoUpdate(updatedPhoto) {
  if (cloudMode) {
    const idx = photos.findIndex((p) => p.id === updatedPhoto.id);
    if (idx >= 0) photos[idx] = updatedPhoto;
    else photos.unshift(updatedPhoto);
    await updateFirebasePhoto(updatedPhoto);
  } else {
    await saveLocalRecord(db, updatedPhoto);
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
  } else {
    await removeLocalRecord(db, photo.id);
  }
}

async function getAiImageBlobForPhoto(photo) {
  if (!cloudMode) {
    const b = await getLocalBlob(db, photo.id);
    return b ? b.thumb || b.original : null;
  }
  // 1. Check local IndexedDB cache first (instant)
  const cached = await getCachedThumb(db, photo.id);
  if (cached) return cached;

  // 2. Fetch compact CORS-free AI thumbnail from Firestore
  const fsThumb = await getFirebaseAiThumbBlob(photo.id).catch(() => null);
  if (fsThumb) {
    putCachedThumb(db, photo.id, fsThumb).catch(() => {});
    return fsThumb;
  }

  // 3. Fallback: try direct URL fetch (works if CORS is configured on bucket)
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
    if (cloudCfg && cloudCfg.geminiApiKey && !settings.geminiApiKey) {
      settings = saveSettings({
        ...settings,
        geminiApiKey: cloudCfg.geminiApiKey,
        geminiModel: normalizeGeminiModel(cloudCfg.geminiModel || settings.geminiModel),
        aiDelayMs: Number(cloudCfg.aiDelayMs) || settings.aiDelayMs,
        aiAutoDescription: cloudCfg.aiAutoDescription !== undefined ? cloudCfg.aiAutoDescription : settings.aiAutoDescription
      });
      return 'pulled';
    }
    if (settings.geminiApiKey && (!cloudCfg || !cloudCfg.geminiApiKey)) {
      await saveFirebaseConfig({
        geminiApiKey: settings.geminiApiKey,
        geminiModel: settings.geminiModel,
        aiDelayMs: settings.aiDelayMs,
        aiAutoDescription: settings.aiAutoDescription
      });
      return 'pushed';
    }
  } catch {}
  return 'none';
}

async function loadCloudGallery(showToast = false) {
  if (!getCurrentUser()) return;
  updateCloudUI('載入雲端圖庫中…');
  try {
    const [loadedPhotos, cfgState] = await Promise.all([
      loadAllFirebasePhotos(),
      syncFirebaseConfigAfterLogin()
    ]);
    photos = loadedPhotos;
    cloudMode = true;
    selected.clear();
    pageLimit = 60;
    updateCloudUI();
    renderFilters();
    render();
    updateStorageLine();
    if (cfgState === 'pulled') {
      toast(`歡迎回來！已同步 ${photos.length} 張收藏與你的 Gemini API Key！`);
    } else if (showToast) {
      toast(`已同步雲端圖庫，共 ${photos.length} 張收藏。`);
    }
  } catch (e) {
    cloudMode = false;
    updateCloudUI();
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
    await signOutFirebase();
    cloudMode = false;
    selected.clear();
    updateCloudUI();
    await reload();
    toast('已登出並切換回本機模式');
  } catch (e) {
    toast(errorText(e));
  }
}

async function reload() {
  if (cloudMode && getCurrentUser()) {
    photos = await loadAllFirebasePhotos();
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

// ---------- Tag Panels & Filtering ----------

const STANDARD_TAG_SET = new Set(Object.values(GROUPS).flat());
const customDrawerState = new Map(); // target -> { open, query, showAll }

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
  const counts = getTagCounts();
  return [...counts.entries()]
    .filter(([t]) => !STANDARD_TAG_SET.has(t))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant'))
    .map(([t]) => t);
}

function createChipButton(tag, set, count, target, isFilter) {
  const b = document.createElement('button');
  b.type = 'button';
  const isOn = set.has(tag);
  b.className = 'chip' + (isOn ? ' on' : '') + (isFilter && count === 0 && !isOn ? ' zero' : '');
  b.setAttribute('aria-pressed', String(isOn));
  if (isFilter && count > 0) {
    b.innerHTML = `${esc(tag)}<span class="chip-count">${count}</span>`;
  } else {
    b.textContent = tag;
  }
  b.onclick = () => {
    set.has(tag) ? set.delete(tag) : set.add(tag);
    tagPanel(target, set, isFilter);
    if (isFilter) {
      pageLimit = 60;
      render();
    }
  };
  return b;
}

function tagPanel(target, set, isFilter = false) {
  const wrap = $(target);
  wrap.innerHTML = '';
  const counts = getTagCounts();

  // 1. Clean 5 standard groups always visible on top
  for (const [name, tags] of Object.entries(GROUPS)) {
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

  // 2. Collect all custom tags (from gallery + currently selected), sorted by frequency
  const customSet = new Set(customTagList());
  for (const t of set) {
    if (!STANDARD_TAG_SET.has(t)) customSet.add(t);
  }
  const allCustom = [...customSet].sort(
    (a, b) => (counts.get(b) || 0) - (counts.get(a) || 0) || a.localeCompare(b, 'zh-Hant')
  );
  if (!allCustom.length) return;

  // 3. Always show currently-selected custom tags cleanly in their own compact row
  const selectedCustom = allCustom.filter((t) => set.has(t));
  if (selectedCustom.length) {
    const selRow = document.createElement('div');
    selRow.className = 'filter-group';
    const label = document.createElement('span');
    label.textContent = '已選自訂';
    selRow.append(label);
    const chips = document.createElement('div');
    chips.className = 'chips';
    for (const tag of selectedCustom) {
      chips.append(createChipButton(tag, set, counts.get(tag) || 0, target, isFilter));
    }
    selRow.append(chips);
    wrap.append(selRow);
  }

  // 4. Tuck remaining custom tags into a clean collapsible & searchable drawer (default collapsed!)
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
  if (!active.size) return;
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
}

function matching() {
  const q = $('search').value.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const srcFilter = $('sourceFilter').value;
  const matchMode = $('match').value;
  const sortMode = $('sort').value;

  const filtered = photos.filter((p) => {
    if (view === 'favorites' && !p.favorite) return false;
    if (view === 'untagged' && p.tags && p.tags.length) return false;
    if (srcFilter && p.source !== srcFilter) return false;
    if (words.length) {
      const text = [p.title, p.description, ...(p.tags || []), p.source].join(' ').toLowerCase();
      if (!words.every((w) => text.includes(w))) return false;
    }
    if (!active.size) return true;
    const pTags = p.tags || [];
    return matchMode === 'all'
      ? [...active].every((t) => pTags.includes(t))
      : [...active].some((t) => pTags.includes(t));
  });

  if (sortMode === 'random') {
    const hash = (id) => {
      let h = randomSeed | 0;
      const s = String(id || '');
      for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 2654435761);
      return ((h ^ (h >>> 16)) >>> 0);
    };
    return filtered.sort((a, b) => hash(a.id) - hash(b.id));
  }

  return filtered.sort((a, b) =>
    sortMode === 'name'
      ? String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hant')
      : sortMode === 'old'
      ? (a.createdAt || 0) - (b.createdAt || 0)
      : (b.createdAt || 0) - (a.createdAt || 0)
  );
}

// ---------- Gallery Rendering (Instant CDN in Cloud Mode / Observer in Local Mode) ----------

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

function render() {
  const ver = ++renderVersion;
  cardUrls.forEach(URL.revokeObjectURL);
  cardUrls = [];
  if (!cloudMode) resetLocalThumbObserver();
  else if (localThumbObserver) localThumbObserver.disconnect();

  const list = matching();
  $('nAll').textContent = photos.length;
  $('nFav').textContent = photos.filter((p) => p.favorite).length;
  $('nUntagged').textContent = photos.filter((p) => !p.tags || !p.tags.length).length;

  const headingMap = { all: '所有圖片', favorites: '我的收藏', untagged: '待分類圖片' };
  $('galleryHeading').innerHTML = `${headingMap[view]} <small>${list.length} 張</small>`;
  renderActiveFilterPills();
  $('filterSummary').textContent = active.size ? `已選 ${active.size} 個` : '點選標籤，自由組合';
  $('batch').hidden = !selecting;
  $('selectedCount').textContent = `已選 ${selected.size} 張`;
  $('selectMode').textContent = selecting ? '結束選取' : '批次選取';
  $('moreBtn').hidden = list.length <= pageLimit;
  if (list.length > pageLimit) {
    $('moreBtn').textContent = `載入更多（已顯示 ${pageLimit} / ${list.length} 張）`;
  }

  const grid = $('grid');
  grid.innerHTML = '';

  if (!list.length) {
    grid.innerHTML = photos.length
      ? '<div class="empty"><div class="empty-icon">⌕</div><h2>還沒找到符合的圖片</h2><p class="muted">試著減少標籤，或清除搜尋條件。</p></div>'
      : `<div class="empty">
          <div class="empty-icon">❧</div>
          <h2>第一張收藏，從這裡開始</h2>
          <p class="muted">${
            cloudMode
              ? '點「上傳圖片」直接批次上傳，或用「從 Google Drive 搬家」把之前的內恰一次匯入！'
              : '先登入 Google 帳號啟用 Firebase 永久雲端同步，就能在手機與電腦一起收藏內恰。'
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
            <div class="example"><small>分類示例</small>內恰 ＋ 泳裝 ＋ 躺著 ＋ 海邊</div>
          </div>
        </div>`;
    if ($('emptyUpload')) $('emptyUpload').onclick = () => openUpload('uploadDirect');
    if ($('emptyCloudBtn')) $('emptyCloudBtn').onclick = handleGoogleLogin;
    if ($('emptyMigrateBtn')) $('emptyMigrateBtn').onclick = () => openUpload('uploadDriveMigrate');
    return;
  }

  const frag = document.createDocumentFragment();
  for (const p of list.slice(0, pageLimit)) {
    const pTags = p.tags || [];
    const card = document.createElement('article');
    card.className = 'card' + (selected.has(p.id) ? ' selected' : '');
    card.dataset.photoId = p.id;
    card.dataset.ver = String(ver);
    card.innerHTML =
      `<button class="photo-button loading" aria-label="查看 ${esc(p.title)}"><img alt="${esc(p.title)}" loading="lazy" decoding="async"></button>` +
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

    if (cloudMode && (p.thumbUrl || p.origUrl)) {
      img.onload = () => {
        img.classList.add('loaded');
        photoBtn.classList.remove('loading');
      };
      img.src = p.thumbUrl || p.origUrl;
    } else {
      localThumbObserver.observe(card);
    }

    const toggle = () => {
      selected.has(p.id) ? selected.delete(p.id) : selected.add(p.id);
      render();
    };
    photoBtn.onclick = () => (selecting ? toggle() : openDetail(p.id));
    if (selecting) card.querySelector('.select-box').onchange = toggle;
    card.querySelector('.card-fav').onclick = async () => {
      try {
        await persistPhotoUpdate({ ...p, favorite: !p.favorite });
        if (!cloudMode) await reload();
        else render();
      } catch (e) {
        toast('收藏失敗：' + errorText(e));
      }
    };

    frag.append(card);
  }
  grid.append(frag);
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
          processed++;
          updateProgress();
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

    // Merge Drive index metadata (preserves tags/favorites/descriptions) with scanned files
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

// ---------- Detail View & Swipe Navigation ----------

function refreshDetailNavigation() {
  const i = detailOrder.indexOf(current?.id);
  $('detailPosition').textContent = `${i + 1} / ${detailOrder.length}`;
  $('previousPhoto').disabled = i <= 0;
  $('nextPhoto').disabled = i < 0 || i >= detailOrder.length - 1;
  $('saveNext').disabled = i < 0 || i >= detailOrder.length - 1;
  $('applyLastTags').disabled = !lastSavedTags.length;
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

async function openDetail(id, keepOrder = false) {
  const candidate = photos.find((p) => p.id === id);
  if (!candidate) return;
  if (!keepOrder) detailOrder = matching().map((p) => p.id);
  const version = ++detailLoadVersion;
  $('savePhoto').disabled = true;
  $('saveNext').disabled = true;

  current = candidate;
  $('editTitle').value = current.title || '';
  $('editSource').value = current.source || '其他';
  $('editDescription').value = current.description || '';
  $('detailMeta').textContent = `${current.source || '其他'} · ${current.width ? `${current.width} × ${current.height} · ` : ''}${sizeText(current.size)}`;
  editTags = new Set(current.tags || []);
  tagPanel('editTags', editTags);
  refreshDetailFavButton();
  refreshDetailNavigation();
  if (!$('detailDialog').open) showDialog('detailDialog');

  try {
    if (cloudMode && (candidate.origUrl || candidate.thumbUrl)) {
      if (detailUrl) {
        URL.revokeObjectURL(detailUrl);
        detailUrl = null;
      }
      // Show cached CDN thumbnail immediately, then smoothly upgrade to full-resolution original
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
  if (detailChanged() && !confirm('這張有尚未儲存的修改，要放棄並切換圖片嗎？')) return;
  await openDetail(id, true);
}

async function saveDetail(next) {
  if (!current || busy) return;
  const p = editedPhoto();
  const nextId = detailOrder[detailOrder.indexOf(current.id) + 1];
  busy = true;
  $('savePhoto').disabled = true;
  $('saveNext').disabled = true;
  try {
    await persistPhotoUpdate(p);
    lastSavedTags = [...p.tags];
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
    }
    if (next && nextId && photos.some((x) => x.id === nextId)) {
      await openDetail(nextId, true);
      toast('已儲存，繼續整理下一張');
    } else {
      $('detailDialog').close();
      toast('標籤已儲存');
    }
  } catch (e) {
    toast(errorText(e));
  } finally {
    busy = false;
    $('savePhoto').disabled = false;
    if (current) refreshDetailNavigation();
  }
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
  $('aiSingleBtn').textContent = '✨ AI 分析中…';
  try {
    const thumb = await getAiImageBlobForPhoto(current);
    if (!thumb) throw new Error('無法取得圖片內容');
    const res = await analyzeImageWithGemini({
      blob: thumb,
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
      groups: GROUPS,
      customTags: customTagList(),
      allowNewTags: false
    });
    res.tags.forEach((t) => editTags.add(t));
    tagPanel('editTags', editTags);
    if (settings.aiAutoDescription && res.description && !$('editDescription').value.trim()) {
      $('editDescription').value = res.description;
    }
    toast(`✨ AI 辨識完成：加入 ${res.tags.length} 個標籤，請確認後儲存！`);
  } catch (e) {
    toast(errorText(e), 6000);
  } finally {
    busy = false;
    $('aiSingleBtn').disabled = false;
    $('aiSingleBtn').textContent = prevText;
  }
};

// Mobile touch swipe in Detail viewer
let touchStartX = 0;
let touchStartY = 0;
$('detailImageWrap').addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  },
  { passive: true }
);
$('detailImageWrap').addEventListener(
  'touchend',
  (e) => {
    if (!e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      goDetail(dx < 0 ? 1 : -1);
    }
  },
  { passive: true }
);

function refreshDetailFavButton() {
  const btn = $('detailFavBtn');
  if (!btn || !current) return;
  const fav = current.favorite === true;
  btn.textContent = fav ? '♥ 已收藏' : '♡ 收藏';
  btn.classList.toggle('accent', fav);
}

$('detailFavBtn').onclick = async () => {
  if (!current || busy) return;
  const next = { ...current, favorite: !current.favorite };
  current = next;
  refreshDetailFavButton();
  try {
    await persistPhotoUpdate(next);
    if (!cloudMode) await reload();
    else render();
    toast(next.favorite ? '♥ 已加入收藏' : '已取消收藏');
  } catch (e) {
    toast(errorText(e));
  }
};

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
  }
});

// ---------- 5-Way Turbo Concurrent AI Batch Auto-Tagging Queue ----------

function openAiBatchDialog(defaultTarget = 'untagged') {
  if (!settings.geminiApiKey) {
    toast('請先在「⚙ 設定」填入 Gemini API Key');
    openSettingsDialog();
    return;
  }
  populateModelSelect('aiBatchModel', settings.geminiModel || DEFAULT_GEMINI_MODEL, false);
  $('aiBatchTarget').value = defaultTarget;
  $('aiBarWrap').hidden = true;
  $('aiBatchLog').textContent = '';
  $('retryFailedAiBtn').hidden = lastAiFailedIds.length === 0;
  const untaggedCount = photos.filter((p) => !p.tags || !p.tags.length).length;
  $('aiBatchStatus').textContent = `目前待分類 ${untaggedCount} 張 · 已批次選取 ${selected.size} 張`;
  showDialog('aiBatchDialog');
}

$('aiBatchModel').onchange = async () => {
  const picked = $('aiBatchModel').value;
  if (!picked) return;
  settings = saveSettings({ ...settings, geminiModel: picked });
  if (cloudMode && getCurrentUser()) {
    saveFirebaseConfig({
      geminiApiKey: settings.geminiApiKey,
      geminiModel: settings.geminiModel,
      aiDelayMs: settings.aiDelayMs,
      aiAutoDescription: settings.aiAutoDescription
    }).catch(() => {});
  }
  toast(`已切換 AI 模型為 ${picked}`);
};

async function runAiBatchQueue(customIds = null) {
  if (busy) return;
  const targetMode = $('aiBatchTarget').value;
  const limit = Number($('aiBatchLimit').value) || 50;
  const keepExisting = $('aiBatchKeepExisting').checked;
  const turboMode = $('aiTurboMode').checked;
  const allowNewTags = $('aiAllowNewTags').checked;
  const activeModel = $('aiBatchModel').value || settings.geminiModel || DEFAULT_GEMINI_MODEL;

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
    return toast(targetMode === 'selected' ? '目前沒有勾選任何圖片' : '太棒了，目前沒有待分類的圖片！');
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
  const MAX_CONSECUTIVE_FAILURES = 5;

  let done = 0;
  let failed = 0;
  let completed = 0;
  let cursor = 0;
  let consecutiveFailures = 0;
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
    $('aiBatchStatus').textContent = `${turboMode ? '⚡ 極速併發' : '一般模式'} ${completed} / ${queue.length}（成功 ${done}、失敗 ${failed}${speedText}）· ${currentTitle}`;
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
          groups: GROUPS,
          customTags: customTagsSnapshot,
          allowNewTags,
          signal
        });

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

    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
    }

    const summary = autoAbortReason
      ? `已自動暫停（已完成 ${done} 張並安全存檔，失敗 ${failed} 張）：${autoAbortReason}`
      : aiBatchStopRequested
        ? `已停止：AI 完成 ${done} 張（全部已存檔），失敗 ${failed} 張。`
        : `完成：AI 成功分類 ${done} 張，失敗 ${failed} 張（${activeModel}）！`;
    $('aiBatchStatus').textContent = summary;
    $('aiBatchLog').textContent = logs.slice(0, 60).join('\n');
    $('retryFailedAiBtn').hidden = lastAiFailedIds.length === 0;
    toast(summary, autoAbortReason ? 8000 : 6000);
  } finally {
    busy = false;
    aiBatchAbortController = null;
    $('startAiBatchBtn').disabled = false;
    $('stopAiBatchBtn').hidden = true;
  }
}

$('startAiBatchBtn').onclick = () => runAiBatchQueue(null);
$('retryFailedAiBtn').onclick = () => runAiBatchQueue([...lastAiFailedIds]);

$('stopAiBatchBtn').onclick = () => {
  aiBatchStopRequested = true;
  aiBatchAbortController?.abort();
  $('aiBatchStatus').textContent = '正在停止進行中的請求（已完成的皆已存檔）…';
};

// ---------- Batch Manual Edit, Undo, Delete ----------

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
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
      updateStorageLine();
    }
    toast(`已刪除 ${targets.length} 張圖片`);
  } catch (e) {
    toast(errorText(e));
  } finally {
    busy = false;
  }
};

// ---------- Backup & Restore (Compatible with v1 nature-atelier ZIP) ----------

$('exportIndexJson').onclick = () => {
  if (!photos.length) return toast('圖庫目前沒有圖片');
  const blob = new Blob(
    [JSON.stringify({ format: 'nature-atelier-firebase', version: 3, updatedAt: Date.now(), photos }, null, 2)],
    { type: 'application/json' }
  );
  downloadBlob(blob, `nature-index-${new Date().toISOString().slice(0, 10)}.json`);
  toast('已下載標籤索引 JSON');
};

$('exportBackup').onclick = async () => {
  if (!photos.length) return toast('圖庫目前沒有圖片');
  if (typeof window.JSZip === 'undefined') return toast('JSZip 尚未載入完成，請稍候再試');
  if (busy) return;
  busy = true;
  $('exportBackup').disabled = true;
  backupUrls.forEach(URL.revokeObjectURL);
  backupUrls = [];
  $('backupDownloads').innerHTML = '';

  try {
    const chunks = [];
    let chunk = [];
    let bytes = 0;
    for (const p of photos) {
      if (bytes + (p.size || 0) > 150 * 1024 * 1024 && chunk.length) {
        chunks.push(chunk);
        chunk = [];
        bytes = 0;
      }
      chunk.push(p);
      bytes += p.size || 0;
    }
    if (chunk.length) chunks.push(chunk);

    for (let i = 0; i < chunks.length; i++) {
      const zip = new window.JSZip();
      for (let j = 0; j < chunks[i].length; j++) {
        const p = chunks[i][j];
        $('backupStatus').textContent = `讀取第 ${i + 1} / ${chunks.length} 卷原圖（${j + 1}/${chunks[i].length}）…`;
        let orig = null;
        if (cloudMode && p.origUrl) {
          const r = await fetch(p.origUrl);
          if (!r.ok) throw new Error('無法讀取雲端原圖（請先設定儲存桶 CORS 或改用索引備份）');
          orig = await r.blob();
        } else {
          const b = await getLocalBlob(db, p.id);
          orig = b ? b.original : null;
        }
        if (!orig) throw new Error('找不到原圖：' + p.title);
        zip.file('images/' + p.id, orig);
      }
      zip.file(
        'manifest.json',
        JSON.stringify({
          format: 'nature-atelier',
          version: 1,
          part: i + 1,
          totalParts: chunks.length,
          photos: chunks[i]
        })
      );
      const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, (m) => {
        $('backupStatus').textContent = `打包第 ${i + 1} / ${chunks.length} 卷：${Math.round(m.percent)}%`;
      });
      const url = URL.createObjectURL(blob);
      backupUrls.push(url);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nature-backup-${new Date().toISOString().slice(0, 10)}-part${i + 1}.zip`;
      a.textContent = `下載第 ${i + 1} 卷（${sizeText(blob.size)}）`;
      $('backupDownloads').append(a);
    }
    $('backupStatus').textContent = '備份已備妥，請點選上方每一卷的連結下載。';
  } catch (e) {
    $('backupStatus').textContent = '備份未完成：' + errorText(e);
  } finally {
    busy = false;
    $('exportBackup').disabled = false;
  }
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
      if (!mf) throw new Error('不是圖庫備份檔');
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
          source: ['GPT', 'Gemini', '其他'].includes(p.source) ? p.source : '其他',
          tags: tagsOf(p.tags),
          favorite: p.favorite === true,
          createdAt: Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
          size: original.size,
          type: original.type,
          width: t.width,
          height: t.height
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

// ---------- Settings & Manage Tags ----------

function populateModelSelect(selectId, currentVal, allowCustomOption = true) {
  const select = $(selectId);
  if (!select) return;
  const val = String(currentVal || DEFAULT_GEMINI_MODEL).trim();
  const list = [...availableGeminiModels];
  const existsInList = list.some((m) => m.id === val);

  select.innerHTML = '';
  for (const m of list) {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = m.label;
    select.append(opt);
  }
  if (!existsInList && val && !allowCustomOption) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = `${val}（自訂）`;
    select.prepend(opt);
  }
  if (allowCustomOption) {
    const customOpt = document.createElement('option');
    customOpt.value = '__custom__';
    customOpt.textContent = '✎ 自訂模型名稱…';
    select.append(customOpt);
  }

  if (existsInList) {
    select.value = val;
    if (selectId === 'setGeminiModel') {
      $('setGeminiModelCustom').hidden = true;
      $('setGeminiModelCustom').value = '';
    }
  } else if (allowCustomOption && selectId === 'setGeminiModel') {
    select.value = '__custom__';
    $('setGeminiModelCustom').hidden = false;
    $('setGeminiModelCustom').value = val;
  } else {
    select.value = val || DEFAULT_GEMINI_MODEL;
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
  $('aiTestStatus').textContent = '正在向 Google 查詢可用模型…';
  try {
    const models = await fetchAvailableGeminiModels(key);
    if (!models.length) throw new Error('未取得任何支援 generateContent 的模型');
    availableGeminiModels = models;
    const prev = getSelectedSettingsModel();
    const keep = models.some((m) => m.id === prev) ? prev : models[0].id;
    populateModelSelect('setGeminiModel', keep, true);
    $('aiTestStatus').textContent = `✓ 已載入 ${models.length} 個可用模型`;
    toast(`已載入 ${models.length} 個可用模型到下拉選單`);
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
  $('aiTestStatus').textContent = '';
  updateCloudUI();
  showDialog('settingsDialog');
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
  updateCloudUI();
  $('settingsDialog').close();
  if (cloudMode && getCurrentUser()) {
    try {
      await saveFirebaseConfig({
        geminiApiKey: settings.geminiApiKey,
        geminiModel: settings.geminiModel,
        aiDelayMs: settings.aiDelayMs,
        aiAutoDescription: settings.aiAutoDescription
      });
      toast('設定已儲存並同步至你的私人雲端（換手機自動套用）！');
      return;
    } catch {}
  }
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

function updateCleanupPreview() {
  const threshold = Number($('cleanupThreshold').value) || 2;
  const counts = getTagCounts();
  const toRemove = new Set();
  for (const [tag, n] of counts.entries()) {
    if (!STANDARD_TAG_SET.has(tag) && n <= threshold) {
      toRemove.add(tag);
    }
  }
  const affectedPhotos = photos.filter((p) => (p.tags || []).some((t) => toRemove.has(t))).length;
  if (!toRemove.size) {
    $('cleanupPreview').textContent = '目前沒有符合條件的雜亂自訂標籤，介面已經很乾淨了！';
    $('cleanupCustomTagsBtn').disabled = true;
  } else {
    $('cleanupPreview').textContent = `將移除 ${toRemove.size} 個自訂標籤（影響 ${affectedPhotos} 張圖片；標準 5 大分類與圖片描述完全保留）。`;
    $('cleanupCustomTagsBtn').disabled = false;
  }
  return { toRemove, affectedPhotos };
}

function refreshManageTagsDialog() {
  const counts = getTagCounts();
  const input = $('tagRenameFrom');
  input.innerHTML = '';
  const sorted = [...counts.entries()].sort((a, b) => {
    const aCustom = STANDARD_TAG_SET.has(a[0]) ? 1 : 0;
    const bCustom = STANDARD_TAG_SET.has(b[0]) ? 1 : 0;
    if (aCustom !== bCustom) return aCustom - bCustom; // Custom tags first for easy cleanup
    return b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant');
  });
  for (const [tag, n] of sorted) {
    const o = document.createElement('option');
    o.value = tag;
    const kind = STANDARD_TAG_SET.has(tag) ? '標準' : '自訂';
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
  refreshManageTagsDialog();
  showDialog('manageTagsDialog');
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
      `確定要一次清理這 ${toRemove.size} 個自訂標籤（影響 ${affectedPhotos} 張圖片）？\n\n不會刪除任何圖片、5 大標準分類標籤或畫面描述，清完後也可點「復原最近批次」。`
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
    for (const t of toRemove) active.delete(t);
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
    $('manageTagsDialog').close();
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
    }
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
  b.onclick = () => {
    if (!busy) b.closest('dialog').close();
  };
});

document.querySelectorAll('dialog').forEach((d) => {
  d.addEventListener('cancel', (e) => {
    if (busy) e.preventDefault();
  });
  d.addEventListener('click', (e) => {
    if (e.target === d && !busy) d.close();
  });
});

document.querySelectorAll('#uploadDialog .tabs button').forEach((b) => {
  b.onclick = () => switchUploadTab(b.dataset.tab);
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

for (const id of ['sourceFilter', 'match', 'sort']) {
  $(id).addEventListener('change', () => {
    if (id === 'sort' && $('sort').value === 'random') {
      randomSeed = Date.now();
    }
    pageLimit = 60;
    render();
  });
}

$('randomPickBtn').onclick = () => {
  const list = matching();
  if (!list.length) return toast('目前篩選結果沒有圖片可抽');
  const pick = list[Math.floor(Math.random() * list.length)];
  openDetail(pick.id);
};

$('clearFilters').onclick = () => {
  active.clear();
  $('search').value = '';
  $('sourceFilter').value = '';
  renderFilters();
  render();
};

$('moreBtn').onclick = () => {
  pageLimit += 60;
  render();
};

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
$('backupBtn').onclick = () => showDialog('backupDialog');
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
};

$('previousPhoto').onclick = () => goDetail(-1);
$('nextPhoto').onclick = () => goDetail(1);
$('applyLastTags').onclick = () => {
  lastSavedTags.forEach((t) => editTags.add(t));
  tagPanel('editTags', editTags);
};
$('savePhoto').onclick = () => saveDetail(false);
$('saveNext').onclick = () => saveDetail(true);

$('deletePhoto').onclick = async () => {
  if (!current) return;
  const note = cloudMode ? '（將從 Firebase 雲端永久刪除）' : '（不會刪除你電腦原本的檔案）';
  if (!confirm(`確定刪除「${current.title}」？${note}`)) return;
  try {
    await deletePhotoRecord(current);
    selected.delete(current.id);
    $('detailDialog').close();
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
      updateStorageLine();
    }
    toast('已刪除圖片');
  } catch (e) {
    toast(errorText(e));
  }
};

$('downloadOriginal').onclick = async () => {
  if (!current) return;
  try {
    if (cloudMode && current.origUrl) {
      try {
        const res = await fetch(current.origUrl);
        if (res.ok) {
          downloadBlob(await res.blob(), current.title || 'nature-image.png');
          return;
        }
      } catch {}
      window.open(current.origUrl, '_blank', 'noopener');
      return;
    }
    const b = await getLocalBlob(db, current.id);
    if (!b?.original) throw new Error('找不到原圖');
    downloadBlob(b.original, current.title || 'nature-image.png');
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

if (window.matchMedia('(max-width: 720px)').matches) {
  $('filterPanel').removeAttribute('open');
}

// ---------- Boot ----------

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

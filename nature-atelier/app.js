'use strict';

import {
  loadSettings,
  saveSettings,
  openDB,
  getAllLocalPhotos,
  getLocalBlob,
  saveLocalRecord,
  removeLocalRecord,
  getCachedThumb,
  putCachedThumb,
  clearThumbCache
} from './db.js?v=2';

import {
  isSignedIn,
  hasSavedValidToken,
  getWorkspaceInfo,
  signIn,
  signOut,
  ensureWorkspace,
  loadCloudIndex,
  saveCloudIndex,
  loadCloudConfig,
  saveCloudConfig,
  uploadCloudPhoto,
  scanWorkspaceForNewImages,
  fetchDriveMediaBlob,
  fetchDriveThumbnailBlob,
  trashDriveFile
} from './drive.js?v=2';

import { analyzeImageWithGemini } from './ai.js?v=2';

const $ = (id) => document.getElementById(id);

const GROUPS = {
  角色: ['內恰', '杏目', '潘朵拉', '多人'],
  服裝: ['禮服', '婚紗', '泳裝', '旗袍', '便服', '居家服', '運動服', '制服', '決勝服', '女僕裝', '巫女服'],
  姿勢: ['站著', '坐著', '躺著', '蹲著', '跪坐', '擁抱', '牽手', '自拍'],
  場景: ['沙發', '床上', '室內', '街道', '海邊', '城市', '公園', '宴會廳', '宇宙'],
  構圖: ['全身', '上半身', '臉部特寫', '低角度', '俯瞰', '巨大化', '桌布']
};

const ALIASES = {
  內恰: ['內恰', '内恰', '優秀素質', 'nice nature'],
  杏目: ['杏目', '愛醬', 'almond eye'],
  潘朵拉: ['潘朵拉', 'pandora'],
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
let toastTimer = null;
let thumbObserver = null;

// Concurrency limiter for Drive thumbnail fetching (prevents mobile OOM / rate bursts)
let activeThumbLoads = 0;
const thumbQueue = [];
const MAX_CONCURRENT_THUMBS = 4;

function enqueueThumbLoad(task) {
  thumbQueue.push(task);
  drainThumbQueue();
}

function drainThumbQueue() {
  while (activeThumbLoads < MAX_CONCURRENT_THUMBS && thumbQueue.length > 0) {
    const task = thumbQueue.shift();
    activeThumbLoads++;
    Promise.resolve()
      .then(task)
      .catch(() => {})
      .finally(() => {
        activeThumbLoads--;
        drainThumbQueue();
      });
  }
}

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
  if (e.name === 'QuotaExceededError') return '瀏覽器空間不足，請先清除縮圖快取或改用 Google Drive 雲端模式。';
  return e.message || String(e);
}

function folderTags(path) {
  return tagsOf(String(path || '').replace(/\\/g, '/').split('/').slice(0, -1));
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

async function createThumbnail(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    if (!w || !h || w * h > 100_000_000) throw new Error('圖片尺寸過大或無法讀取');
    const ratio = Math.min(1, 500 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * ratio);
    c.height = Math.round(h * ratio);
    c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
    const thumb = await new Promise((r) => c.toBlob(r, 'image/webp', 0.8));
    return { thumb, width: w, height: h };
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

// ---------- Persistence abstraction (Local IndexedDB vs Google Drive Cloud) ----------

async function persistPhotoUpdate(updatedPhoto) {
  if (cloudMode) {
    const idx = photos.findIndex((p) => p.id === updatedPhoto.id);
    if (idx >= 0) photos[idx] = updatedPhoto;
    else photos.unshift(updatedPhoto);
    await saveCloudIndex(photos);
  } else {
    await saveLocalRecord(db, updatedPhoto);
  }
}

async function persistBatchTransform(ids, transform) {
  const idSet = new Set(ids);
  const changes = [];

  if (cloudMode) {
    for (let i = 0; i < photos.length; i++) {
      const p = photos[i];
      if (!idSet.has(p.id)) continue;
      const next = transform(p);
      if (next && !equalTags(p.tags, next.tags)) {
        changes.push({ id: p.id, before: [...p.tags], after: [...next.tags] });
        photos[i] = next;
      }
    }
    if (changes.length) {
      await saveCloudIndex(photos);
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
          if (next && !equalTags(p.tags, next.tags)) {
            changes.push({ id, before: [...p.tags], after: [...next.tags] });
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
    if (photo.driveFileId) await trashDriveFile(photo.driveFileId).catch(() => {});
    if (photo.thumbDriveId) await trashDriveFile(photo.thumbDriveId).catch(() => {});
    photos = photos.filter((p) => p.id !== photo.id);
    await saveCloudIndex(photos);
  } else {
    await removeLocalRecord(db, photo.id);
  }
}

async function getThumbBlobForPhoto(photo) {
  if (!cloudMode) {
    const b = await getLocalBlob(db, photo.id);
    return b ? b.thumb || b.original : null;
  }
  const cached = await getCachedThumb(db, photo.id);
  if (cached) return cached;
  const fetched = await fetchDriveThumbnailBlob(photo);
  if (fetched) {
    putCachedThumb(db, photo.id, fetched).catch(() => {});
  }
  return fetched;
}

async function getOriginalBlobForPhoto(photo) {
  if (!cloudMode) {
    const b = await getLocalBlob(db, photo.id);
    return b ? b.original : null;
  }
  if (!photo.driveFileId) throw new Error('找不到此圖片的 Google Drive 檔案 ID');
  return fetchDriveMediaBlob(photo.driveFileId);
}

// ---------- Cloud Connection & Status UI ----------

function updateCloudUI(syncingText = '') {
  const dot = $('cloudDot');
  const title = $('cloudStatusTitle');
  const desc = $('cloudStatusDesc');
  const banner = $('modeBanner');
  const bannerText = $('modeBannerText');

  if (syncingText) {
    dot.className = 'status-dot syncing';
    title.textContent = syncingText;
    return;
  }

  if (cloudMode && isSignedIn()) {
    const ws = getWorkspaceInfo();
    dot.className = 'status-dot connected';
    title.textContent = `已連線：${ws.rootName || 'Google Drive'}`;
    desc.textContent = '手機與電腦即時共用這份雲端圖庫，縮圖自動快取於本機。';
    $('connectDriveBtn').hidden = true;
    $('syncDriveBtn').hidden = false;
    $('disconnectDriveBtn').hidden = false;
    banner.className = 'mode-banner cloud-active';
    bannerText.textContent = `☁ Google Drive 雲端同步中（資料夾：${ws.rootName}）· 原圖安全存放在你的雲端硬碟。`;
    $('bannerConnectBtn').hidden = true;
    $('bannerScanBtn').hidden = false;
    $('scanModalStatus').textContent = `已連線至資料夾「${ws.rootName}」，隨時可掃描新圖。`;
  } else {
    dot.className = 'status-dot';
    title.textContent = '目前：本機模式';
    desc.textContent = settings.googleClientId
      ? '已設定 Client ID，點擊下方按鈕即可登入 Google Drive 同步。'
      : '資料暫存在本機瀏覽器。設定 Google Drive 後即可跨手機與電腦同步。';
    $('connectDriveBtn').hidden = false;
    $('syncDriveBtn').hidden = true;
    $('disconnectDriveBtn').hidden = true;
    banner.className = 'mode-banner';
    bannerText.textContent = settings.googleClientId
      ? '本機模式：點擊右側「連線 Google Drive」即可載入你的雲端圖庫。'
      : '本機模式：可立即試用所有分類功能；若要同步手機 2,500 張照片，請點「⚙ 設定」串接免費 Google Drive。';
    $('bannerConnectBtn').hidden = false;
    $('bannerScanBtn').hidden = true;
    $('scanModalStatus').textContent = '請先點擊「連線 Google Drive」再執行掃描。';
  }
}

async function syncCloudConfigAfterConnect() {
  try {
    const cloudCfg = await loadCloudConfig();
    if (cloudCfg && cloudCfg.geminiApiKey && !settings.geminiApiKey) {
      settings = saveSettings({
        ...settings,
        geminiApiKey: cloudCfg.geminiApiKey,
        geminiModel:
          cloudCfg.geminiModel && cloudCfg.geminiModel !== 'gemini-2.5-flash' && cloudCfg.geminiModel !== 'gemini-2.0-flash'
            ? cloudCfg.geminiModel
            : settings.geminiModel,
        aiDelayMs: Number(cloudCfg.aiDelayMs) || settings.aiDelayMs,
        aiAutoDescription: cloudCfg.aiAutoDescription !== undefined ? cloudCfg.aiAutoDescription : settings.aiAutoDescription
      });
      return 'pulled';
    }
    if (settings.geminiApiKey && (!cloudCfg || !cloudCfg.geminiApiKey)) {
      await saveCloudConfig({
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

async function connectGoogleDrive({ silent = false } = {}) {
  if (!settings.googleClientId) {
    if (!silent) {
      toast('請先填入 Google OAuth Client ID（免費申請只需 5 分鐘）');
      openSettingsDialog();
    }
    return false;
  }
  if (silent && !hasSavedValidToken()) return false;
  if (busy) return false;
  busy = true;
  updateCloudUI(silent ? '自動恢復雲端連線…' : '連線 Google Drive 中…');
  try {
    if (!hasSavedValidToken()) {
      await signIn(settings.googleClientId, 'auto');
    }
    updateCloudUI('初始化雲端資料夾…');
    await ensureWorkspace(settings.driveFolderInput || '內恰的收藏室');
    updateCloudUI('載入雲端索引…');
    const [loadedPhotos, cfgSyncState] = await Promise.all([
      loadCloudIndex(),
      syncCloudConfigAfterConnect()
    ]);
    photos = loadedPhotos;
    cloudMode = true;
    selected.clear();
    pageLimit = 60;
    updateCloudUI();
    renderFilters();
    render();
    updateStorageLine();
    if (cfgSyncState === 'pulled') {
      toast(`已連線 Google Drive（${photos.length} 張），並自動同步你的 Gemini API Key！`);
    } else if (!silent) {
      toast(`已連線 Google Drive，載入 ${photos.length} 張收藏！`);
    }
    return true;
  } catch (e) {
    cloudMode = false;
    updateCloudUI();
    if (!silent) {
      toast(errorText(e), 6500);
    }
    return false;
  } finally {
    busy = false;
  }
}

async function syncFromDrive() {
  if (!cloudMode) return connectGoogleDrive();
  if (busy) return;
  busy = true;
  updateCloudUI('同步中…');
  try {
    photos = await loadCloudIndex();
    updateCloudUI();
    renderFilters();
    render();
    updateStorageLine();
    toast(`同步完成，共 ${photos.length} 張圖片。`);
  } catch (e) {
    updateCloudUI();
    toast(errorText(e));
  } finally {
    busy = false;
  }
}

async function scanDriveFolderFlow() {
  if (!cloudMode) {
    toast('請先連線 Google Drive 才能掃描雲端資料夾。');
    await connectGoogleDrive();
    if (!cloudMode) return;
  }
  if (busy) return;
  busy = true;
  updateCloudUI('掃描雲端資料夾…');
  $('scanModalStatus').textContent = '正在掃描 Google Drive 資料夾…';
  $('startDriveScanBtn').disabled = true;
  try {
    const result = await scanWorkspaceForNewImages(photos, (msg) => {
      $('scanModalStatus').textContent = msg;
    });
    if (result.added.length > 0) {
      photos = [...result.added, ...photos];
      $('scanModalStatus').textContent = `發現 ${result.added.length} 張新圖片，正在寫入索引…`;
      await saveCloudIndex(photos);
      renderFilters();
      render();
      updateStorageLine();
    }
    const summary = `掃描完成：發現 ${result.totalFound} 張，新增 ${result.added.length} 張至待分類，略過已存在 ${result.skipped} 張。`;
    $('scanModalStatus').textContent = summary;
    toast(summary, 6000);
  } catch (e) {
    $('scanModalStatus').textContent = '掃描失敗：' + errorText(e);
    toast(errorText(e), 6000);
  } finally {
    busy = false;
    $('startDriveScanBtn').disabled = false;
    updateCloudUI();
  }
}

async function reload() {
  if (cloudMode) {
    photos = await loadCloudIndex();
  } else {
    photos = await getAllLocalPhotos(db);
  }
  renderFilters();
  render();
  updateStorageLine();
}

function updateStorageLine() {
  const totalBytes = photos.reduce((a, p) => a + (Number(p.size) || 0), 0);
  const modeLabel = cloudMode ? '☁ Google Drive 雲端圖庫' : '本機瀏覽器圖庫';
  $('storage').textContent = `${modeLabel} ${photos.length} 張 · 原圖總計 ${sizeText(totalBytes)}`;
}

// ---------- Tag Panels & Filtering ----------

function allGroups() {
  const known = new Set(Object.values(GROUPS).flat());
  const custom = [...new Set(photos.flatMap((p) => p.tags || []))].filter((t) => !known.has(t));
  return custom.length ? { ...GROUPS, 自訂: custom } : GROUPS;
}

function customTagList() {
  const known = new Set(Object.values(GROUPS).flat());
  return [...new Set(photos.flatMap((p) => p.tags || []))].filter((t) => !known.has(t));
}

function tagPanel(target, set, isFilter = false) {
  const wrap = $(target);
  wrap.innerHTML = '';
  const groups = { ...allGroups() };
  const known = new Set(Object.values(groups).flat());
  const extra = [...set].filter((x) => !known.has(x));
  if (extra.length) groups['自訂'] = [...(groups['自訂'] || []), ...extra];

  for (const [name, tags] of Object.entries(groups)) {
    const row = document.createElement('div');
    row.className = 'filter-group';
    const label = document.createElement('span');
    label.textContent = name;
    row.append(label);
    const chips = document.createElement('div');
    chips.className = 'chips';
    for (const tag of tags) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (set.has(tag) ? ' on' : '');
      b.textContent = tag;
      b.setAttribute('aria-pressed', String(set.has(tag)));
      b.onclick = () => {
        set.has(tag) ? set.delete(tag) : set.add(tag);
        tagPanel(target, set, isFilter);
        if (isFilter) {
          pageLimit = 60;
          render();
        }
      };
      chips.append(b);
    }
    row.append(chips);
    wrap.append(row);
  }
}

function renderFilters() {
  tagPanel('filters', active, true);
}

function matching() {
  const q = $('search').value.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const srcFilter = $('sourceFilter').value;
  const matchMode = $('match').value;
  const sortMode = $('sort').value;

  return photos
    .filter((p) => {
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
    })
    .sort((a, b) =>
      sortMode === 'name'
        ? String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hant')
        : sortMode === 'old'
        ? (a.createdAt || 0) - (b.createdAt || 0)
        : (b.createdAt || 0) - (a.createdAt || 0)
    );
}

// ---------- Gallery Rendering with Lazy Thumbnail Observer ----------

function resetThumbObserver() {
  if (thumbObserver) thumbObserver.disconnect();
  thumbQueue.length = 0;
  thumbObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const card = entry.target;
        thumbObserver.unobserve(card);
        const photoId = card.dataset.photoId;
        const ver = Number(card.dataset.ver);
        const photo = photos.find((p) => p.id === photoId);
        if (!photo || ver !== renderVersion) continue;

        enqueueThumbLoad(async () => {
          if (ver !== renderVersion) return;
          const blob = await getThumbBlobForPhoto(photo);
          if (ver !== renderVersion || !blob) return;
          const url = URL.createObjectURL(blob);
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
        });
      }
    },
    { rootMargin: '260px 0px' }
  );
}

function render() {
  const ver = ++renderVersion;
  cardUrls.forEach(URL.revokeObjectURL);
  cardUrls = [];
  resetThumbObserver();

  const list = matching();
  $('nAll').textContent = photos.length;
  $('nFav').textContent = photos.filter((p) => p.favorite).length;
  $('nUntagged').textContent = photos.filter((p) => !p.tags || !p.tags.length).length;

  const headingMap = { all: '所有圖片', favorites: '我的收藏', untagged: '待分類圖片' };
  $('galleryHeading').innerHTML = `${headingMap[view]} <small>${list.length} 張</small>`;
  $('activeFilters').textContent = [...active].join(' ＋ ');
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
          <p class="muted">直接匯入圖片，或連線 Google Drive 掃描你手機上傳的 2,500 張內恰收藏。</p>
          <div class="row" style="justify-content:center;margin-top:14px">
            <button class="primary" id="emptyUpload">＋ 匯入圖片</button>
            <button id="emptyCloudBtn">☁ 連線 Google Drive</button>
          </div>
          <div class="examples">
            <div class="example"><small>分類示例</small>內恰 ＋ 禮服 ＋ 坐著 ＋ 沙發</div>
            <div class="example"><small>分類示例</small>內恰 ＋ 泳裝 ＋ 躺著 ＋ 海邊</div>
          </div>
        </div>`;
    if ($('emptyUpload')) $('emptyUpload').onclick = () => openUpload('uploadDirect');
    if ($('emptyCloudBtn')) $('emptyCloudBtn').onclick = () => connectGoogleDrive();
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
      `<button class="photo-button loading" aria-label="查看 ${esc(p.title)}"><img alt="${esc(p.title)}"></button>` +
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

    const toggle = () => {
      selected.has(p.id) ? selected.delete(p.id) : selected.add(p.id);
      render();
    };
    card.querySelector('.photo-button').onclick = () => (selecting ? toggle() : openDetail(p.id));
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
    thumbObserver.observe(card);
  }
  grid.append(frag);
}

// ---------- Upload Flow ----------

function setPendingFiles(files) {
  const all = [...files];
  pendingFiles = all.filter((f) => SUPPORTED_MIMES.has(f.type));
  $('fileCount').textContent =
    `${pendingFiles.length} 張 · ${sizeText(pendingFiles.reduce((n, f) => n + f.size, 0))}` +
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
  const known = new Set(photos.map((p) => p.id));
  const errors = [];

  try {
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      $('uploadStatus').textContent = `${cloudMode ? '上傳雲端中' : '處理中'} ${i + 1} / ${files.length}…`;
      $('uploadBar').style.width = `${Math.round(((i + 1) / files.length) * 100)}%`;

      try {
        if (!SUPPORTED_MIMES.has(f.type)) throw new Error('不支援此格式');
        if (!f.size || f.size > 20 * 1024 * 1024) throw new Error('單張上限 20 MB');

        const id = await digest(f);
        if (known.has(id)) {
          skip++;
          continue;
        }
        const t = await createThumbnail(f);
        let p = {
          id,
          title: f.name,
          tags: tagsOf([...importTags, ...(useFolders ? folderTags(f.webkitRelativePath) : [])]),
          source: importSource,
          description: importDescription,
          favorite: false,
          createdAt: Date.now() + i,
          width: t.width,
          height: t.height,
          size: f.size,
          type: f.type
        };

        if (cloudMode) {
          p = await uploadCloudPhoto(p, f, t.thumb);
          await putCachedThumb(db, p.id, t.thumb);
          photos.unshift(p);
          // Checkpoint index every 5 uploads so interrupted uploads never lose progress
          if ((ok + 1) % 5 === 0) {
            await saveCloudIndex(photos);
          }
        } else {
          await saveLocalRecord(db, p, { original: f, thumb: t.thumb });
        }
        known.add(id);
        ok++;
      } catch (e) {
        fail++;
        errors.push(`${f.name}：${errorText(e)}`);
      }
    }

    if (cloudMode && ok > 0) {
      await saveCloudIndex(photos);
    }
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
      updateStorageLine();
    }

    $('uploadStatus').textContent = `完成：匯入 ${ok} 張；重複略過 ${skip} 張；失敗 ${fail} 張`;
    $('uploadLog').textContent = errors.join('\n');
    if (!fail) {
      $('files').value = '';
      $('folderFiles').value = '';
      pendingFiles = [];
      $('fileCount').textContent = '';
      toast(`已匯入 ${ok} 張${cloudMode ? '至 Google Drive' : ''}，重複略過 ${skip} 張。`);
    }
  } finally {
    busy = false;
    $('startUpload').disabled = false;
  }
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
  $('detailMeta').textContent = `${current.width ? `${current.width} × ${current.height} · ` : ''}${sizeText(current.size)}`;
  editTags = new Set(current.tags || []);
  tagPanel('editTags', editTags);
  refreshDetailNavigation();
  if (!$('detailDialog').open) showDialog('detailDialog');

  try {
    // Show cached thumbnail immediately for instant perceived speed, then upgrade to full original
    const thumb = await getThumbBlobForPhoto(candidate).catch(() => null);
    if (version !== detailLoadVersion) return;
    if (thumb) {
      if (detailUrl) URL.revokeObjectURL(detailUrl);
      detailUrl = URL.createObjectURL(thumb);
      $('detailImage').src = detailUrl;
    }

    const orig = await getOriginalBlobForPhoto(candidate);
    if (version !== detailLoadVersion) return;
    if (orig) {
      if (detailUrl) URL.revokeObjectURL(detailUrl);
      detailUrl = URL.createObjectURL(orig);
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
    toast('請先在「⚙ 設定」填入免費的 Gemini API Key');
    openSettingsDialog();
    return;
  }
  busy = true;
  $('aiSingleBtn').disabled = true;
  const prevText = $('aiSingleBtn').textContent;
  $('aiSingleBtn').textContent = '✨ AI 分析中…';
  try {
    const thumb = (await getThumbBlobForPhoto(current)) || (await getOriginalBlobForPhoto(current));
    if (!thumb) throw new Error('無法取得圖片內容');
    const res = await analyzeImageWithGemini({
      blob: thumb,
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
      groups: GROUPS,
      customTags: customTagList()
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

// Keyboard shortcuts in Detail dialog
document.addEventListener('keydown', (e) => {
  if (!$('detailDialog').open) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    goDetail(-1);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    goDetail(1);
  }
});

// ---------- Batch AI Auto-Tagging Queue ----------

function openAiBatchDialog(defaultTarget = 'untagged') {
  if (!settings.geminiApiKey) {
    toast('請先在「⚙ 設定」填入免費的 Gemini API Key');
    openSettingsDialog();
    return;
  }
  $('aiBatchTarget').value = defaultTarget;
  $('aiBarWrap').hidden = true;
  $('aiBatchLog').textContent = '';
  const untaggedCount = photos.filter((p) => !p.tags || !p.tags.length).length;
  $('aiBatchStatus').textContent = `目前待分類 ${untaggedCount} 張 · 已批次選取 ${selected.size} 張`;
  showDialog('aiBatchDialog');
}

$('startAiBatchBtn').onclick = async () => {
  if (busy) return;
  const targetMode = $('aiBatchTarget').value;
  const limit = Number($('aiBatchLimit').value) || 50;
  const keepExisting = $('aiBatchKeepExisting').checked;

  let queue =
    targetMode === 'selected'
      ? photos.filter((p) => selected.has(p.id))
      : photos.filter((p) => !p.tags || !p.tags.length);

  if (!queue.length) {
    return toast(targetMode === 'selected' ? '目前沒有勾選任何圖片' : '太棒了，目前沒有待分類的圖片！');
  }

  queue = queue.slice(0, limit);
  busy = true;
  aiBatchStopRequested = false;
  $('startAiBatchBtn').disabled = true;
  $('stopAiBatchBtn').hidden = false;
  $('aiBarWrap').hidden = false;
  $('aiBar').style.width = '0%';
  $('aiBatchLog').textContent = '';

  let done = 0;
  let failed = 0;
  const delayMs = Math.max(1000, Number(settings.aiDelayMs) || 4500);
  const logs = [];

  try {
    for (let i = 0; i < queue.length; i++) {
      if (aiBatchStopRequested) {
        logs.push('⏹ 使用者手動停止，已保存目前進度。');
        break;
      }
      const p = queue[i];
      $('aiBatchStatus').textContent = `正在分析 ${i + 1} / ${queue.length}：${p.title}`;
      $('aiBar').style.width = `${Math.round(((i + 1) / queue.length) * 100)}%`;

      try {
        const thumb = (await getThumbBlobForPhoto(p)) || (await getOriginalBlobForPhoto(p));
        if (!thumb) throw new Error('無法讀取縮圖');

        const res = await analyzeImageWithGemini({
          blob: thumb,
          apiKey: settings.geminiApiKey,
          model: settings.geminiModel,
          groups: GROUPS,
          customTags: customTagList()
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
          const idx = photos.findIndex((x) => x.id === p.id);
          if (idx >= 0) photos[idx] = nextPhoto;
          if ((done + 1) % 5 === 0) {
            await saveCloudIndex(photos);
          }
        } else {
          await saveLocalRecord(db, nextPhoto);
        }

        done++;
        logs.unshift(`✓ ${p.title} → ${res.tags.join('、') || '（無新增標籤）'}`);
      } catch (e) {
        failed++;
        logs.unshift(`✗ ${p.title}：${errorText(e)}`);
      }

      $('aiBatchLog').textContent = logs.slice(0, 60).join('\n');

      if (i < queue.length - 1 && !aiBatchStopRequested) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }

    if (cloudMode && done > 0) {
      await saveCloudIndex(photos);
    }
    if (!cloudMode) await reload();
    else {
      renderFilters();
      render();
    }

    const summary = `完成：AI 成功分類 ${done} 張，失敗 ${failed} 張。`;
    $('aiBatchStatus').textContent = summary;
    toast(summary, 6000);
  } finally {
    busy = false;
    $('startAiBatchBtn').disabled = false;
    $('stopAiBatchBtn').hidden = true;
  }
};

$('stopAiBatchBtn').onclick = () => {
  aiBatchStopRequested = true;
  $('aiBatchStatus').textContent = '正在停止並儲存目前進度…';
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
  if (!confirm(`確定要刪除已勾選的 ${selected.size} 張圖片？${cloudMode ? '（會移至 Google 雲端硬碟垃圾桶）' : ''}`)) return;
  busy = true;
  try {
    const targets = photos.filter((p) => selected.has(p.id));
    for (const p of targets) {
      if (cloudMode) {
        if (p.driveFileId) await trashDriveFile(p.driveFileId).catch(() => {});
        if (p.thumbDriveId) await trashDriveFile(p.thumbDriveId).catch(() => {});
      } else {
        await removeLocalRecord(db, p.id);
      }
    }
    if (cloudMode) {
      photos = photos.filter((p) => !selected.has(p.id));
      await saveCloudIndex(photos);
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
  const blob = new Blob([JSON.stringify({ format: 'nature-atelier-cloud', version: 2, updatedAt: Date.now(), photos }, null, 2)], {
    type: 'application/json'
  });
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
        const orig = await getOriginalBlobForPhoto(p);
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
        const t = await createThumbnail(original);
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
          safe = await uploadCloudPhoto(safe, original, t.thumb);
          await putCachedThumb(db, safe.id, t.thumb);
          photos.unshift(safe);
          if ((ok + 1) % 5 === 0) await saveCloudIndex(photos);
        } else {
          await saveLocalRecord(db, safe, { original, thumb: t.thumb });
        }
        known.add(safe.id);
        ok++;
        $('backupStatus').textContent = `已還原 ${ok} 張${cloudMode ? '至雲端' : ''}；重複略過 ${skip} 張`;
      }
    }
    if (cloudMode && ok > 0) await saveCloudIndex(photos);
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

function openSettingsDialog() {
  $('setGoogleClientId').value = settings.googleClientId || '';
  $('setDriveFolder').value = settings.driveFolderInput || '內恰的收藏室';
  $('setGeminiKey').value = settings.geminiApiKey || '';
  $('setGeminiModel').value = settings.geminiModel || 'gemini-3.5-flash-lite';
  $('setAiDelay').value = settings.aiDelayMs || 4500;
  $('setAiAutoDesc').checked = settings.aiAutoDescription !== false;
  showDialog('settingsDialog');
}

$('saveSettingsBtn').onclick = async () => {
  settings = saveSettings({
    ...settings,
    googleClientId: $('setGoogleClientId').value.trim(),
    driveFolderInput: $('setDriveFolder').value.trim() || '內恰的收藏室',
    geminiApiKey: $('setGeminiKey').value.trim(),
    geminiModel: $('setGeminiModel').value.trim() || 'gemini-3.5-flash-lite',
    aiDelayMs: Math.max(1000, Number($('setAiDelay').value) || 4500),
    aiAutoDescription: $('setAiAutoDesc').checked
  });
  updateCloudUI();
  $('settingsDialog').close();
  if (cloudMode && isSignedIn()) {
    try {
      await saveCloudConfig({
        geminiApiKey: settings.geminiApiKey,
        geminiModel: settings.geminiModel,
        aiDelayMs: settings.aiDelayMs,
        aiAutoDescription: settings.aiAutoDescription
      });
      toast('設定已儲存並同步至你的私人 Google Drive（其他裝置登入會自動套用）！');
      return;
    } catch {}
  }
  toast('設定已儲存！');
};

$('clearCacheBtn').onclick = async () => {
  try {
    await clearThumbCache(db);
    toast('已清除本機縮圖快取');
  } catch (e) {
    toast(errorText(e));
  }
};

$('manageTagsBtn').onclick = () => {
  const counts = new Map();
  for (const p of photos) {
    for (const tag of p.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  const input = $('tagRenameFrom');
  input.innerHTML = '';
  for (const [tag, n] of [...counts].sort((a, b) => a[0].localeCompare(b[0], 'zh-Hant'))) {
    const o = document.createElement('option');
    o.value = tag;
    o.textContent = `${tag}（${n} 張）`;
    input.append(o);
  }
  $('tagRenameTo').value = '';
  $('tagRenameCount').textContent = counts.size ? '修改會套用到所有包含此標籤的圖片。' : '目前還沒有圖片標籤。';
  $('renameTag').disabled = !counts.size;
  showDialog('manageTagsDialog');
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

for (const id of ['search', 'sourceFilter', 'match', 'sort']) {
  $(id).addEventListener(id === 'search' ? 'input' : 'change', () => {
    pageLimit = 60;
    render();
  });
}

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

$('uploadBtn').onclick = () => openUpload('uploadDirect');
$('helpBtn').onclick = () => showDialog('helpDialog');
$('backupBtn').onclick = () => showDialog('backupDialog');
$('settingsBtn').onclick = openSettingsDialog;
$('sideSettingsBtn').onclick = openSettingsDialog;
$('mobileCloudBtn').onclick = openSettingsDialog;
$('openGuideFromSettings').onclick = () => {
  $('settingsDialog').close();
  showDialog('helpDialog');
};

$('connectDriveBtn').onclick = () => connectGoogleDrive();
$('bannerConnectBtn').onclick = () => connectGoogleDrive();
$('syncDriveBtn').onclick = syncFromDrive;
$('disconnectDriveBtn').onclick = async () => {
  signOut();
  cloudMode = false;
  selected.clear();
  updateCloudUI();
  await reload();
  toast('已切換回本機模式');
};

$('sideScanBtn').onclick = () => openUpload('uploadDriveScan');
$('bannerScanBtn').onclick = scanDriveFolderFlow;
$('startDriveScanBtn').onclick = scanDriveFolderFlow;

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
  const note = cloudMode ? '（原圖將移至 Google 雲端硬碟垃圾桶）' : '（不會刪除你電腦原本的檔案）';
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
    const orig = await getOriginalBlobForPhoto(current);
    if (!orig) throw new Error('找不到原圖');
    downloadBlob(orig, current.title || 'nature-image.png');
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

// Collapse filter panel by default on mobile to maximize gallery viewport
if (window.matchMedia('(max-width: 720px)').matches) {
  $('filterPanel').removeAttribute('open');
}

// ---------- Boot ----------

(async () => {
  try {
    db = await openDB();
    db.onversionchange = () => db.close();
    updateCloudUI();
    const restored = hasSavedValidToken() ? await connectGoogleDrive({ silent: true }) : false;
    if (!restored) {
      await reload();
    }
  } catch (e) {
    $('grid').innerHTML = `<div class="empty"><h2>目前無法開啟瀏覽器儲存</h2><p>${esc(errorText(e))}</p></div>`;
    $('uploadBtn').disabled = true;
  }
})();

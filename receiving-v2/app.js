(function () {
  'use strict';

  const CFG = window.RECEIVING_CONFIG || {};
  const GAS_URL = CFG.gasUrl || 'https://script.google.com/macros/s/AKfycbwnZgveDdkZUahlXaHXvolR5_ExEphICupMUnZgn-p-QeaLcap3DLVai3Ytr1y4owQnbA/exec';
  const ENTRY_MODE = (CFG.mode === 'prep' || CFG.mode === 'qc') ? CFG.mode : 'all';

  const STORAGE_KEY = 'factory_group_secret_key';
  const STORAGE_CACHE = 'receiving_v25_cache_v1';
  const STORAGE_ROLE = 'receiving_v2_role';
  const STORAGE_USER_PREFIX = 'receiving_v2_user_';
  const AUTO_SYNC_INTERVAL_MS = 60000;

  const COMMON_UNITS = ['斤', 'kg', '箱', '包', '桶', '罐', '盒', '袋', '條', '瓶', '個', '件'];
  const DEFAULT_QUICK_PICKS = ['青蔥', '紅蔥頭', '大辣椒', '薑母', '蒜仁', '小辣椒', '酸菜', '薑絲', '紅蘿蔔'];
  const TEMP_HINT_PRODUCTS = new Set([
    '下肉', '絞肉', '細絞肉', '排骨', '大骨', '肉絲',
    '四分干', '四分干-真空包裝', '花枝丸', '米血', '米血3斤',
    '牛蒡天婦羅3kg', '干貝-4S', '冬蝦(蝦仁)'
  ]);

  const ICONS = {
    thermometer: '<svg class="w-3.5 h-3.5 shrink-0 inline-block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-label="需測溫度"><path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z"/></svg>',
    trash: '<svg class="w-3.5 h-3.5 shrink-0 inline-block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
    scale: '<svg class="w-3.5 h-3.5 shrink-0 inline-block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7l-2 6h4l-2-6z"/><path d="M19 7l-2 6h4l-2-6z"/></svg>',
    camera: '<svg class="w-3.5 h-3.5 shrink-0 inline-block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    printer: '<svg class="w-3.5 h-3.5 shrink-0 inline-block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    gear: '<svg class="w-3.5 h-3.5 shrink-0 inline-block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
  };

  const THEME_META = {
    prep: {
      title: '備貨收貨系統',
      lockTitle: '備貨收貨系統',
      lockBtn: '進入備貨作業',
      accentBar: 'bg-emerald-700',
      btnBg: 'bg-emerald-700 hover:bg-emerald-800 text-white',
      accentText: 'text-emerald-800',
      ring: 'focus:border-emerald-700'
    },
    qc: {
      title: '衛管驗收系統',
      lockTitle: '衛管驗收系統',
      lockBtn: '進入品質抽驗',
      accentBar: 'bg-cyan-700',
      btnBg: 'bg-cyan-700 hover:bg-cyan-800 text-white',
      accentText: 'text-cyan-800',
      ring: 'focus:border-cyan-700'
    },
    all: {
      title: '廠內進料驗收系統',
      lockTitle: '廠內進料驗收系統',
      lockBtn: '進入作業系統',
      accentBar: 'bg-slate-900',
      btnBg: 'bg-slate-900 hover:bg-slate-800 text-white',
      accentText: 'text-slate-900',
      ring: 'focus:border-slate-900'
    }
  }[ENTRY_MODE];

  // ==================== 工具函式 ====================
  const DOMAIN = {
    getTodayISO() {
      const d = new Date(Date.now() + 8 * 60 * 60 * 1000);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    },
    shiftISO(dateISO, delta) {
      const p = String(dateISO).split('-');
      const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + delta);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },
    toRocDateDot(isoDate) {
      const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return isoDate;
      return `${Number(m[1]) - 1911}.${m[2]}.${m[3]}`;
    },
    parseBatchKey(raw) {
      const s = String(raw || '').trim();
      let m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
      if (m) return (+m[1]) * 10000 + (+m[2]) * 100 + (+m[3]);
      m = s.match(/^(\d{3})(\d{2})(\d{2})$/);
      if (m) return (+m[1] + 1911) * 10000 + (+m[2]) * 100 + (+m[3]);
      m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
      if (m) return (+m[1]) * 10000 + (+m[2]) * 100 + (+m[3]);
      m = s.match(/^(\d{3})[-./](\d{1,2})[-./](\d{1,2})$/);
      if (m) return (+m[1] + 1911) * 10000 + (+m[2]) * 100 + (+m[3]);
      return null;
    },
    parseBatchEntries(raw) {
      const s = String(raw || '').trim();
      if (!s) return [];
      return s.split(/[\n\r\/／]+/).map(part => {
        const clean = String(part || '').trim();
        if (!clean) return null;
        const m = clean.match(/^(.+?)\s*[（(]([^）)]+)[）)]\s*$/);
        if (m) return { batch: m[1].trim(), qty: m[2].trim() };
        return { batch: clean, qty: '' };
      }).filter(Boolean);
    },
    formatBatchEntries(entries) {
      const valid = (entries || [])
        .map(e => ({ batch: String((e && e.batch) || '').trim(), qty: String((e && e.qty) || '').trim() }))
        .filter(e => e.batch);
      if (valid.length === 0) return '';
      if (valid.length === 1 && !valid[0].qty) return valid[0].batch;
      return valid.map(e => e.qty ? `${e.batch}(${e.qty})` : e.batch).join('\n');
    },
    extractBatchTokens(raw) {
      return DOMAIN.parseBatchEntries(raw).map(e => e.batch).filter(Boolean);
    },
    extractBestBatchToken(raw) {
      const tokens = DOMAIN.extractBatchTokens(raw);
      if (tokens.length === 0) return '';
      let best = tokens[0];
      let bestKey = DOMAIN.parseBatchKey(best) || 0;
      for (let i = 1; i < tokens.length; i++) {
        const k = DOMAIN.parseBatchKey(tokens[i]) || 0;
        if (k > bestKey) { bestKey = k; best = tokens[i]; }
      }
      return best;
    },
    formatHHMM(d) {
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    },
    escapeHtml(str) {
      return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[m]));
    },
    escapeAttr(str) {
      return DOMAIN.escapeHtml(str).replace(/'/g, '&#39;');
    },
    generateStampDataUrl(name, style) {
      const c = document.createElement('canvas');
      c.width = 240; c.height = 84;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);
      if (style === 'box') {
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4;
        ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
      }
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 42px "DFKai-SB", "BiauKai", "PMingLiU", serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(name, c.width / 2, c.height / 2 + 2);
      return c.toDataURL('image/png');
    },
    compressImageFile(file, maxDim = 1200, quality = 0.72) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = ev => {
          const img = new Image();
          img.onload = () => {
            let w = img.width, h = img.height;
            if (w > maxDim || h > maxDim) {
              const ratio = Math.min(maxDim / w, maxDim / h);
              w = Math.round(w * ratio); h = Math.round(h * ratio);
            }
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            resolve(c.toDataURL('image/jpeg', quality));
          };
          img.onerror = reject;
          img.src = ev.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    },
    cropAndResizeCanvasToPng(srcCanvas, maxWidth = 280) {
      const w = srcCanvas.width, h = srcCanvas.height;
      const ctx = srcCanvas.getContext('2d');
      const data = ctx.getImageData(0, 0, w, h).data;
      let minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > 12) {
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX === -1) return '';
      const pad = 8;
      minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
      maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
      const cw = maxX - minX + 1, ch = maxY - minY + 1;
      const scale = cw > maxWidth ? maxWidth / cw : 1;
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(cw * scale));
      out.height = Math.max(1, Math.round(ch * scale));
      out.getContext('2d').drawImage(srcCanvas, minX, minY, cw, ch, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    }
  };

  // ==================== 狀態管理 ====================
  let accessKey = '';
  let dataVersion = '';
  let BOOT = {
    todayStr: DOMAIN.getTodayISO(),
    products: [],
    companies: {},
    staff: { prep: [], qc: [] },
    staffSignatures: {},
    maintenance: { scheduleRetentionDays: 30, recordRetentionDays: 730 },
    quickPicks: DEFAULT_QUICK_PICKS.slice(),
    quickPicksSmart: true,
    frequentProducts: [],
    lineWorksStatus: { enabled: false, configured: false, events: [] }
  };
  let DAILY = {
    date: DOMAIN.getTodayISO(),
    schedule: [],
    upcomingSchedule: [],
    overdueSchedule: [],
    records: [],
    pendingQcQueue: [],
    pendingPrepQueue: [],
    changeRequests: []
  };
  let HISTORY_MAP = {};

  let currentRole = ENTRY_MODE === 'qc' ? 'qc' : 'prep';
  let currentUser = null;
  let currentDate = DOMAIN.getTodayISO();
  let activeTab = ENTRY_MODE === 'qc' ? 'qc' : 'prep';

  // 子分頁狀態（將原本 5 層彩色堆疊收斂為乾淨分段）
  let prepSubTab = 'pending'; // pending | relay | done | other
  let qcSubTab = 'handoff';   // handoff | schedule | done
  let qcSubTabUserPicked = false;
  let prepChipsExpanded = false;
  let qcChipsExpanded = false;

  // 備貨表單狀態
  let prepEditingId = null;
  let prepRelayOrigDate = '';
  let prepMoveMode = ''; // '' | 'early' | 'late'
  let prepMoveOrigDate = '';
  let prepMoveOptOutProduct = '';
  let prepMoveCandidateList = [];
  let prepNewCompany = '注春';
  let weigherOpen = false;
  let weighBoxes = [];
  let prepNoteOpen = false;
  let prepPhotoBase64 = '';
  let prepMultiBatchOpen = false;
  let prepBatchRows = [];
  let isPrepSubmitting = false;

  // 衛管表單狀態
  let qcTargetId = null;
  let qcEditingClosed = false;
  let qcNewCompany = '注春';
  let qcManualTempOpen = false;
  let qcCurrentPattern = { pack: true, appearance: true, foreign: false, hasHistory: false };
  let qcFormState = { pack: '', appearance: '', foreignMode: '', photoBase64: '' };
  let qcNoteOpen = false;
  let qcPhotoOpen = false;
  let qcMultiBatchOpen = false;
  let qcBatchRows = [];
  let isQcSubmitting = false;

  // 彈窗狀態
  let qpEditingItems = [];
  let addProdSourceSide = ''; // '' | 'prep' | 'qc' | 'manager'
  let addProdCompany = '注春';
  let addProdEditMode = false;
  let addProdOrigName = '';
  let addProdOrigVendor = '';
  let addProdOrigCompany = '';
  let addProdRowNum = 0;
  let masterMgrTab = 'products'; // 'products' | 'vendors'
  let masterMgrCompany = 'ALL';
  let masterMgrVendorFilter = null;
  let renameVendorTarget = '';
  let changeReqTargetId = '';
  let changeReqType = 'edit';

  // PDF 狀態
  let pdfCompany = '注春';
  let pdfMode = 'month';

  // 同步控制（防止背景輪詢吃掉送出後的強制重整）
  let isSyncInFlight = false;
  let pendingForceReload = false;
  let lastSyncAt = 0;
  let silentFailCount = 0;

  // 簽名板狀態
  let sigCtx = null;
  let sigDrawing = false;
  let sigPenColor = '#1e3a8a';

  // ==================== 網路層（直接 fetch + 逾時保護 + GET 自動重試，永不卡死） ====================
  function setSyncIndicator(state, text, detail) {
    const dot = document.getElementById('syncDot');
    const lbl = document.getElementById('syncText');
    const btn = document.getElementById('syncBtn');
    if (!dot || !lbl) return;
    if (state === 'syncing') {
      dot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse';
      lbl.textContent = text || '同步中...';
      if (btn) btn.title = detail || '正在與試算表同步...';
    } else if (state === 'error') {
      dot.className = 'w-2 h-2 rounded-full bg-rose-500';
      lbl.textContent = text || '連線異常';
      if (btn) btn.title = detail ? ('同步失敗：' + detail + '（點擊立即重試）') : '連線異常，點擊立即重試';
    } else {
      dot.className = 'w-2 h-2 rounded-full bg-emerald-500';
      lbl.textContent = text || ('同步 ' + DOMAIN.formatHHMM(new Date()));
      if (btn) btn.title = detail || '已連線，點擊立即同步試算表';
    }
  }

  function isRetryableNetworkError(err) {
    if (!err) return true;
    if (err.code === 'AUTH_FAILED' || err.nonRetryable) return false;
    const msg = String(err.message || '');
    return err.name === 'AbortError'
      || err.name === 'TypeError'
      || /逾時|timeout|Failed to fetch|NetworkError|Load failed|HTTP 5\d\d|HTTP 429/i.test(msg);
  }

  async function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onExtAbort = () => ctrl.abort();
    if (externalSignal) {
      if (externalSignal.aborted) ctrl.abort();
      else externalSignal.addEventListener('abort', onExtAbort, { once: true });
    }
    try {
      const res = await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch (_) {
        const e = new Error('伺服器回應格式異常（請確認 GAS 已更新部署）');
        e.nonRetryable = true;
        throw e;
      }
      if (json && json.code === 'AUTH_FAILED') {
        const err = new Error(json.error || '暗號錯誤');
        err.code = 'AUTH_FAILED';
        throw err;
      }
      if (!json || json.ok === false) {
        const e = new Error((json && json.error) || '伺服器處理失敗');
        e.nonRetryable = true;
        throw e;
      }
      return json;
    } catch (err) {
      if (err && err.name === 'AbortError') {
        const e = new Error('連線逾時，請檢查網路後再試一次');
        e.name = 'AbortError';
        throw e;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExtAbort);
    }
  }

  function handleAuthFailure(msg) {
    localStorage.removeItem(STORAGE_KEY);
    accessKey = '';
    const appRoot = document.getElementById('appRoot');
    const lockScreen = document.getElementById('lockScreen');
    if (appRoot) appRoot.classList.add('hidden');
    if (lockScreen) lockScreen.classList.remove('hidden');
    const errEl = document.getElementById('lockErrMsg');
    if (errEl) errEl.textContent = msg || '暗號錯誤，請重新輸入！';
    const inp = document.getElementById('keyInput');
    if (inp) { inp.value = ''; setTimeout(() => inp.focus(), 60); }
  }

  function makeClientTxId(prefix) {
    return (prefix || 'tx') + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  }

  const API = {
    async get(action, params = {}, timeoutMs = 18000, maxRetries = 2) {
      // 針對 GAS googleusercontent.com 偶發轉址停滯採用「延遲併發備援 (Hedged Request)」：
      // 正常 0.5~2.5 秒內完成只會送 1 次請求；若超過 hedgeMs 沒回應立刻併發第 2 條連線搶答，先回來的勝出並取消慢的那條！
      const hedgeMs = action === 'getInitBundle' ? 6000 : 4500;
      const fire = (tag, ms) => {
        const ctrl = new AbortController();
        const qs = new URLSearchParams(Object.assign({ action, key: accessKey, t: String(Date.now()) + '_' + tag }, params));
        const p = fetchWithTimeout(GAS_URL + '?' + qs.toString(), { method: 'GET', redirect: 'follow' }, ms, ctrl.signal);
        return { ctrl, p };
      };

      const racePair = () => new Promise((resolve, reject) => {
        let settled = false;
        let pending = 1;
        let lastErr = null;
        let secondFired = false;
        const first = fire('1', Math.min(timeoutMs, 11000));
        let second = null;
        let hedgeTimer = null;

        const finishOk = (val, winner) => {
          if (settled) return;
          settled = true;
          if (hedgeTimer) clearTimeout(hedgeTimer);
          if (winner !== first) first.ctrl.abort();
          if (second && winner !== second) second.ctrl.abort();
          resolve(val);
        };

        const launchSecond = () => {
          if (settled || secondFired) return;
          secondFired = true;
          pending += 1;
          second = fire('2', Math.min(timeoutMs, 12000));
          second.p.then(
            val => finishOk(val, second),
            err => handleFail(err)
          );
        };

        const handleFail = (err) => {
          if (settled) return;
          lastErr = err;
          if (err && (err.code === 'AUTH_FAILED' || err.nonRetryable)) {
            settled = true;
            if (hedgeTimer) clearTimeout(hedgeTimer);
            first.ctrl.abort();
            if (second) second.ctrl.abort();
            reject(err);
            return;
          }
          pending -= 1;
          if (!secondFired && maxRetries >= 1) {
            if (hedgeTimer) clearTimeout(hedgeTimer);
            launchSecond();
            return;
          }
          if (pending <= 0) {
            settled = true;
            if (hedgeTimer) clearTimeout(hedgeTimer);
            reject(lastErr);
          }
        };

        if (maxRetries >= 1) {
          hedgeTimer = setTimeout(launchSecond, hedgeMs);
        }
        first.p.then(
          val => finishOk(val, first),
          err => handleFail(err)
        );
      });

      try {
        return await racePair();
      } catch (err) {
        if (err && err.code === 'AUTH_FAILED') {
          handleAuthFailure(err.message);
          throw err;
        }
        if (maxRetries >= 2 && isRetryableNetworkError(err)) {
          await new Promise(r => setTimeout(r, 300));
          try {
            const finalTry = fire('3', timeoutMs);
            return await finalTry.p;
          } catch (err2) {
            if (err2 && err2.code === 'AUTH_FAILED') handleAuthFailure(err2.message);
            throw err2;
          }
        }
        throw err;
      }
    },
    async post(action, payload = {}, timeoutMs = 28000) {
      const bodyObj = Object.assign({ action, key: accessKey }, payload);
      const bodyStr = JSON.stringify(bodyObj);
      const canRetry = Boolean(payload && payload.clientTxId);
      const hasPhoto = Boolean(payload && payload.photoBase64);
      const firstTimeout = canRetry ? (hasPhoto ? timeoutMs : Math.min(timeoutMs, 13000)) : timeoutMs;

      for (let attempt = 0; attempt <= (canRetry ? 1 : 0); attempt++) {
        try {
          return await fetchWithTimeout(GAS_URL, {
            method: 'POST',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: bodyStr
          }, attempt === 0 ? firstTimeout : timeoutMs);
        } catch (err) {
          if (err && err.code === 'AUTH_FAILED') {
            handleAuthFailure(err.message);
            throw err;
          }
          if (attempt === 0 && canRetry && isRetryableNetworkError(err)) {
            await new Promise(r => setTimeout(r, 400));
            continue;
          }
          throw err;
        }
      }
    }
  };

  // ==================== 本機瞬開快取 ====================
  function loadLocalCache() {
    try {
      const raw = localStorage.getItem(STORAGE_CACHE);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveLocalCache() {
    try {
      localStorage.setItem(STORAGE_CACHE, JSON.stringify({
        version: dataVersion,
        date: DAILY.date,
        bootstrap: BOOT,
        daily: DAILY,
        historyMap: HISTORY_MAP,
        savedAt: Date.now()
      }));
    } catch (_) {}
  }

  function getCachedProductHistory(name, refDate) {
    const clean = String(name || '').trim();
    if (!clean) return null;
    let e = HISTORY_MAP[clean];
    if (!e) {
      const master = findMasterProduct(clean);
      if (master && master.alias) {
        const aliases = master.alias.split(/[,，、;；]+/).map(s => s.trim()).filter(Boolean);
        for (const a of aliases) {
          if (HISTORY_MAP[a]) { e = HISTORY_MAP[a]; break; }
        }
      }
    }
    if (!e) {
      return {
        product: clean,
        latestBatch: '',
        latestDate: '',
        hasTempHistory: false,
        latestTemp: '',
        checkPattern: { pack: true, appearance: true, foreign: false, hasHistory: false }
      };
    }
    // 嚴格排除「當天（含）以後」的效期，一律取更早之前的批號做 FIFO 比對（避免衛管看到備貨剛填的當天效期）
    const cutDate = refDate || currentDate || DOMAIN.getTodayISO();
    let prevBatch = '';
    let prevDate = '';
    if (e.b && (!e.d || e.d < cutDate)) {
      prevBatch = e.b;
      prevDate = e.d || '';
    } else if (e.pb && (!e.pd || e.pd < cutDate)) {
      prevBatch = e.pb;
      prevDate = e.pd || '';
    }
    return {
      product: clean,
      latestBatch: prevBatch,
      latestDate: prevDate,
      hasTempHistory: Boolean(e.t),
      latestTemp: e.lt || '',
      checkPattern: {
        pack: Boolean(e.p && e.p[0]),
        appearance: Boolean(e.p && e.p[1]),
        foreign: Boolean(e.p && e.p[2]),
        hasHistory: Boolean(e.h)
      }
    };
  }

  function updateLocalHistoryEntry(product, recDate, opts) {
    if (!product) return;
    const o = opts || {};
    const prev = HISTORY_MAP[product] || { b: '', d: '', pb: '', pd: '', t: 0, lt: '', p: [1, 1, 0], h: 0 };
    let nextB = prev.b || '';
    let nextD = prev.d || '';
    let nextPb = prev.pb || '';
    let nextPd = prev.pd || '';
    const cleanBatch = DOMAIN.extractBestBatchToken(o.batch);
    if (cleanBatch && recDate) {
      if (!nextD || recDate === nextD) {
        nextB = cleanBatch;
        nextD = recDate;
      } else if (recDate > nextD) {
        nextPb = nextB;
        nextPd = nextD;
        nextB = cleanBatch;
        nextD = recDate;
      } else if (recDate < nextD && (!nextPd || recDate >= nextPd)) {
        nextPb = cleanBatch;
        nextPd = recDate;
      }
    }
    const hasChecks = Boolean(o.pack || o.appearance || o.foreign);
    HISTORY_MAP[product] = {
      b: nextB,
      d: nextD,
      pb: nextPb,
      pd: nextPd,
      t: (o.temp !== undefined && o.temp !== '') ? 1 : prev.t,
      lt: (o.temp !== undefined && o.temp !== '') ? o.temp : prev.lt,
      p: hasChecks ? [o.pack ? 1 : 0, o.appearance ? 1 : 0, o.foreign ? 1 : 0] : prev.p,
      h: hasChecks ? 1 : prev.h
    };
  }

  // ==================== 渲染主外殼 HTML ====================
  function buildShellHtml() {
    const isPrepOnly = ENTRY_MODE === 'prep';
    const isQcOnly = ENTRY_MODE === 'qc';
    const tabCols = isPrepOnly ? 'grid-cols-2' : (isQcOnly ? 'grid-cols-3' : 'grid-cols-4');

    const unitOptionsHtml = COMMON_UNITS.map(u => `<option value="${u}"></option>`).join('');

    return `
      <datalist id="commonUnitsList">${unitOptionsHtml}</datalist>

      <!-- 解鎖畫面（潔淨紙感登入） -->
      <div id="lockScreen" class="fixed inset-0 z-50 flex flex-col items-center justify-center p-5 bg-[#f2f3ef]">
        <div class="bg-white rounded-xl w-full max-w-xs p-6 shadow-sm border border-[#e2e5de] space-y-5 animate-fade">
          <div class="space-y-1.5">
            <div class="w-8 h-1 rounded-full ${THEME_META.accentBar}"></div>
            <h2 class="text-lg font-bold text-[#181c18] tracking-tight pt-1">${THEME_META.lockTitle}</h2>
            <p class="text-xs text-[#5f665f]">請輸入廠內專屬暗號進入作業介面</p>
          </div>
          <div class="space-y-3">
            <input type="password" id="keyInput" placeholder="請輸入廠內專屬暗號" autocomplete="off"
              class="w-full px-3.5 py-2.5 text-sm text-center font-semibold bg-[#f7f8f5] border border-[#cfd4ca] rounded-lg focus:outline-none ${THEME_META.ring} focus:bg-white transition" />
            <button type="button" id="unlockBtn"
              class="w-full min-h-[44px] rounded-lg ${THEME_META.btnBg} active:scale-[0.99] font-bold text-sm transition cursor-pointer">
              ${THEME_META.lockBtn}
            </button>
          </div>
          <div id="lockErrMsg" class="text-xs font-semibold text-rose-600 min-h-[16px] text-center"></div>
        </div>
      </div>

      <!-- 主介面 -->
      <div id="appRoot" class="hidden min-h-screen pb-28">
        <!-- 頂部潔淨黏滯標頭 -->
        <header class="sticky top-0 z-30 header-blur">
          <div class="max-w-2xl mx-auto px-3.5 pt-2.5 space-y-2">
            <!-- 第 1 列：標題＋同步狀態＋操作人 -->
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-1 h-4 rounded-full ${THEME_META.accentBar} shrink-0"></span>
                <h1 class="text-sm sm:text-base font-bold text-[#181c18] tracking-tight truncate">${THEME_META.title}</h1>
                <button type="button" id="syncBtn" onclick="APP.manualSync()" title="點擊立即同步試算表"
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#f2f3ef] hover:bg-[#e7e9e3] text-[#5f665f] transition shrink-0">
                  <span id="syncDot" class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                  <span id="syncText" class="tabular-nums">準備中</span>
                </button>
              </div>

              <div class="flex items-center gap-1.5 shrink-0">
                <span id="rolePill" class="hidden sm:inline-block text-[11px] font-semibold px-2 py-0.5 rounded bg-[#f2f3ef] text-[#5f665f]">備貨</span>
                <select id="userSelect" onchange="APP.onUserChanged()"
                  class="bg-[#f7f8f5] hover:bg-white text-[#181c18] text-xs font-semibold border border-[#cfd4ca] rounded-lg px-2.5 py-1.5 outline-none max-w-[108px] transition"></select>
              </div>
            </div>

            <!-- 第 2 列：精簡日期控制列 -->
            <div id="dateBarWrap" class="flex items-center gap-1.5">
              <button type="button" onclick="APP.shiftDate(-1)" class="px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#5f665f] bg-[#f7f8f5] hover:bg-[#ebede8] border border-[#e2e5de] transition">◀</button>
              <input type="date" id="datePicker" onchange="APP.onDateChanged()"
                class="flex-1 min-w-0 bg-white text-[#181c18] rounded-lg px-2 py-1.5 text-xs sm:text-sm font-bold text-center outline-none border border-[#cfd4ca] tabular-nums" />
              <button type="button" onclick="APP.goToday()" class="px-3 py-1.5 rounded-lg text-xs font-bold text-[#181c18] bg-[#f7f8f5] border border-[#cfd4ca] hover:bg-[#ebede8] transition">今天</button>
              <button type="button" onclick="APP.shiftDate(1)" class="px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#5f665f] bg-[#f7f8f5] hover:bg-[#ebede8] border border-[#e2e5de] transition">▶</button>
            </div>

            <!-- 第 3 列：俐落底線主分頁 -->
            <nav class="grid ${tabCols} border-t border-[#e2e5de] -mx-3.5 px-2">
              ${!isQcOnly ? `
                <button type="button" id="tab-prep" onclick="APP.switchTab('prep')" class="tab-btn py-2.5 text-xs font-bold border-b-2 transition flex items-center justify-center gap-1.5">
                  <span>收貨作業</span>
                  <span id="prepTabBadge" class="hidden min-w-[18px] px-1 py-0.2 rounded text-[10px] font-bold bg-cyan-700 text-white tabular-nums">0</span>
                </button>` : ''}
              ${!isPrepOnly ? `
                <button type="button" id="tab-qc" onclick="APP.switchTab('qc')" class="tab-btn py-2.5 text-xs font-bold border-b-2 transition flex items-center justify-center gap-1.5">
                  <span>品質抽驗</span>
                  <span id="qcTabBadge" class="hidden min-w-[18px] px-1 py-0.2 rounded text-[10px] font-bold bg-amber-600 text-white tabular-nums">0</span>
                </button>
                <button type="button" id="tab-pdf" onclick="APP.switchTab('pdf')" class="tab-btn py-2.5 text-xs font-bold border-b-2 transition flex items-center justify-center">
                  電子表單
                </button>` : ''}
              <button type="button" id="tab-settings" onclick="APP.switchTab('settings')" class="tab-btn py-2.5 text-xs font-bold border-b-2 transition flex items-center justify-center">
                設定
              </button>
            </nav>
          </div>
        </header>

        <main class="max-w-2xl mx-auto px-3 pt-3 space-y-3">

          <!-- ==================== 分頁 1：備貨收貨 ==================== -->
          <section id="panel-prep" class="hidden space-y-3">
            <!-- 精簡待辦狀態卡 -->
            <div class="card-surface p-3.5 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span id="prepProgressTitle" class="text-xs font-bold text-[#5f665f]">收貨進度</span>
                <span id="prepProgressText" class="text-xs font-bold text-[#181c18] tabular-nums">0 / 0 (0%)</span>
              </div>
              <div class="w-full h-1 bg-[#ebede8] rounded-full overflow-hidden">
                <div id="prepProgressBar" class="h-full bg-emerald-700 rounded-full transition-all duration-300" style="width:0%"></div>
              </div>

              <!-- 衛管已先驗單行快跳提醒 -->
              <button type="button" id="prepRelayShortcut" onclick="APP.setPrepSubTab('relay')"
                class="hidden w-full flex items-center justify-between px-3 py-2 rounded-r-lg border-l-4 border-cyan-700 bg-[#f7f8f5] hover:bg-[#eef1ec] text-xs font-bold text-[#181c18] transition">
                <span id="prepRelayShortcutText">衛管已先抽驗，待補收貨數量</span>
                <span class="text-cyan-800 shrink-0">前往補數 →</span>
              </button>

              <!-- 底線分段子分頁 -->
              <div class="grid grid-cols-4 border-b border-[#e2e5de] text-xs font-bold">
                <button type="button" id="psub-pending" onclick="APP.setPrepSubTab('pending')" class="psub-btn py-2 border-b-2 transition truncate">待收 <span id="pCntPending" class="tabular-nums">0</span></button>
                <button type="button" id="psub-relay" onclick="APP.setPrepSubTab('relay')" class="psub-btn py-2 border-b-2 transition truncate">先驗 <span id="pCntRelay" class="tabular-nums">0</span></button>
                <button type="button" id="psub-done" onclick="APP.setPrepSubTab('done')" class="psub-btn py-2 border-b-2 transition truncate">已收 <span id="pCntDone" class="tabular-nums">0</span></button>
                <button type="button" id="psub-other" onclick="APP.setPrepSubTab('other')" class="psub-btn py-2 border-b-2 transition truncate relative">
                  他日 <span id="pCntOther" class="tabular-nums">0</span>
                  <span id="pOverdueDot" class="hidden absolute top-1.5 right-1 w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                </button>
              </div>

              <!-- 動態佇列內容區 -->
              <div id="prepQueueBody" class="pt-0.5"></div>
            </div>

            <!-- 備貨收貨表單 -->
            <div class="card-surface p-4 space-y-3.5">
              <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-[#ebede8]">
                <h2 id="prepFormHeader" class="text-sm font-bold text-[#181c18]">登錄到貨資訊</h2>
                <div id="prepCompanyBadge"></div>
              </div>

              <!-- 接力補數提示 -->
              <div id="prepRelayHandoffBox" class="hidden border-l-4 border-cyan-700 bg-[#f7f8f5] rounded-r-lg px-3 py-2 text-xs text-[#181c18] space-y-0.5">
                <div class="flex items-center justify-between gap-2 font-bold">
                  <span id="prepRelayQcInfo">衛管已先抽驗</span>
                  <span id="prepRelayBatchInfo" class="tabular-nums text-[#5f665f]">批號：-</span>
                </div>
                <div id="prepRelayNoteInfo" class="text-xs text-[#5f665f]"></div>
              </div>

              <!-- 情境提示條（曾收過提醒 / 昨日逾期補銷 / 未來排程參考） -->
              <div id="prepMoveBanner" class="hidden border-l-4 border-amber-600 bg-[#f7f8f5] rounded-r-lg pl-3.5 pr-3 py-2.5 space-y-2 text-xs text-[#181c18]">
                <div class="flex items-start justify-between gap-2">
                  <span id="prepMoveBannerText" class="font-semibold leading-relaxed"></span>
                  <button type="button" id="prepMoveActionBtn" onclick="APP.toggleAutoMoveOptOut()"
                    class="text-xs font-semibold text-[#181c18] bg-white hover:bg-[#ebede8] border border-[#cfd4ca] px-2.5 py-1 rounded-md shrink-0 whitespace-nowrap transition">
                    不銷案
                  </button>
                </div>
                <div id="prepMoveChoices" class="hidden flex flex-wrap gap-1.5 pt-0.5"></div>
              </div>

              <!-- 產品名稱 + 單行快選 -->
              <div class="space-y-2">
                <div class="relative">
                  <label class="block text-xs font-semibold text-[#5f665f] mb-1">產品名稱 <span class="text-rose-600">*</span></label>
                  <input type="text" id="p_product" autocomplete="off" placeholder="點上方品項，或輸入關鍵字搜尋品名／廠商..."
                    oninput="APP.onProductInput('prep')" onfocus="APP.onProductInput('prep')"
                    class="w-full bg-[#f7f8f5] focus:bg-white border border-[#cfd4ca] focus:border-emerald-700 rounded-lg px-3 py-2.5 text-sm font-bold text-[#181c18] outline-none transition" />
                  <div id="p_acDropdown" class="hidden absolute left-0 right-0 top-[68px] z-30 bg-white border border-[#cfd4ca] rounded-lg shadow-lg max-h-56 overflow-y-auto divide-y divide-[#ebede8]"></div>
                </div>

                <!-- 單行精簡常用快選 -->
                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-medium text-[#5f665f] shrink-0">快選</span>
                  <div id="p_quickPicksWrap" class="flex-1 flex gap-1.5 overflow-x-auto no-scrollbar py-0.5"></div>
                  <button type="button" onclick="APP.openQuickPickModal()" title="設定全廠常用快選"
                    class="shrink-0 p-1.5 rounded-md bg-[#f2f3ef] hover:bg-[#e5e8e1] text-[#5f665f] transition">${ICONS.gear}</button>
                </div>

                <div id="p_metaInfo" class="hidden text-xs text-[#5f665f] bg-[#f7f8f5] border border-[#e2e5de] rounded-lg px-3 py-1.5"></div>
                <div id="p_dupWarnBox" class="hidden rounded-r-lg px-3 py-2.5 text-xs space-y-1.5"></div>

                <!-- 未建檔提醒＋立即建檔＋歸屬公司 -->
                <div id="p_unregisteredBox" class="hidden border-l-4 border-amber-600 bg-[#f7f8f5] rounded-r-lg p-3 space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-semibold text-[#181c18]">主檔查無此品項（可調整單位直接收貨，或立即建檔）</span>
                    <button type="button" onclick="APP.openAddProductModal('prep')"
                      class="shrink-0 px-2.5 py-1 rounded-md bg-[#181c18] hover:bg-slate-800 text-white text-xs font-semibold transition">
                      立即建檔
                    </button>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <span class="text-xs font-medium text-[#5f665f] shrink-0">歸屬公司</span>
                    <div class="grid grid-cols-3 gap-1.5 flex-1">
                      <button type="button" onclick="APP.selectNewCompany('prep','注春')" class="p-new-comp-btn py-1 rounded-md text-xs font-bold border transition">注春</button>
                      <button type="button" onclick="APP.selectNewCompany('prep','春水堂')" class="p-new-comp-btn py-1 rounded-md text-xs font-bold border transition">春水堂</button>
                      <button type="button" onclick="APP.selectNewCompany('prep','香山')" class="p-new-comp-btn py-1 rounded-md text-xs font-bold border transition">香山</button>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 數量與可調整單位 -->
              <div class="space-y-2 pt-1 border-t border-[#ebede8]">
                <div class="flex items-center justify-between gap-2">
                  <label class="text-xs font-semibold text-[#5f665f]">數量紀錄 <span class="text-rose-600">*</span></label>
                  <button type="button" id="weigherToggleBtn" onclick="APP.toggleWeigher()"
                    class="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md bg-[#f2f3ef] hover:bg-[#e5e8e1] text-emerald-800 border border-[#cfd4ca] transition">
                    ${ICONS.scale} 多箱秤重 (斤)
                  </button>
                </div>

                <div class="grid grid-cols-12 gap-2">
                  <div class="col-span-4">
                    <span class="block text-xs font-medium text-[#5f665f] mb-1">採購數量</span>
                    <input type="text" inputmode="decimal" id="p_orderQty" placeholder="選填" oninput="APP.updatePrepQtyDiffHint()"
                      class="w-full bg-[#f7f8f5] border border-[#cfd4ca] rounded-lg px-2.5 py-2.5 text-sm font-semibold text-[#5f665f] outline-none focus:border-emerald-700 focus:bg-white tabular-nums" />
                  </div>
                  <div class="col-span-5">
                    <span class="block text-xs font-semibold text-[#181c18] mb-1">已交數量 <span class="text-rose-600">*</span></span>
                    <input type="text" inputmode="decimal" id="p_qty" placeholder="實到" oninput="APP.updatePrepQtyDiffHint()"
                      class="w-full bg-white border border-[#b8bfb2] rounded-lg px-3 py-2.5 text-sm font-bold text-[#181c18] outline-none focus:border-emerald-700 tabular-nums" />
                  </div>
                  <div class="col-span-3 relative" id="p_unitPickerWrap">
                    <span class="block text-xs font-medium text-[#5f665f] mb-1">單位 <span id="p_unitEditHint" class="hidden text-amber-700">(可調)</span></span>
                    <input type="hidden" id="p_unit" value="件" />
                    <button type="button" id="p_unitBtn" onclick="APP.toggleUnitPopover('prep')"
                      class="w-full bg-[#f7f8f5] hover:bg-[#ebede8] border border-[#cfd4ca] rounded-lg px-2 py-2.5 text-sm font-bold text-[#181c18] flex items-center justify-center gap-1 transition">
                      <span id="p_unitLabel" class="truncate">件</span>
                      <span class="text-[10px] text-[#5f665f]">▼</span>
                    </button>
                    <div id="p_unitPopover" class="hidden absolute right-0 top-[68px] z-40 w-60 bg-white border border-[#cfd4ca] rounded-xl shadow-lg p-2.5 space-y-2 animate-fade">
                      <div class="text-xs font-semibold text-[#5f665f] px-0.5">點選常用單位</div>
                      <div class="grid grid-cols-4 gap-1.5">
                        ${COMMON_UNITS.map(u => `<button type="button" onclick="APP.chooseUnit('prep','${u}')" class="py-1.5 rounded-md text-xs font-bold bg-[#f2f3ef] hover:bg-emerald-50 hover:text-emerald-900 text-[#181c18] transition">${u}</button>`).join('')}
                      </div>
                      <div class="flex items-center gap-1 pt-1 border-t border-[#ebede8]">
                        <input type="text" id="p_unitCustomInput" placeholder="自訂其他單位..."
                          onkeydown="if(event.key==='Enter'){event.preventDefault();APP.applyCustomUnit('prep');}"
                          class="flex-1 min-w-0 bg-[#f7f8f5] border border-[#cfd4ca] rounded-md px-2 py-1 text-xs font-semibold outline-none" />
                        <button type="button" onclick="APP.applyCustomUnit('prep')" class="px-2.5 py-1 rounded-md bg-[#181c18] text-white text-xs font-bold shrink-0">套用</button>
                      </div>
                    </div>
                  </div>
                </div>

                <div id="p_qtyDiffHint" class="hidden text-xs font-semibold px-3 py-1.5 rounded-r-lg border-l-4 border-amber-600 bg-[#f7f8f5] text-[#181c18]"></div>

                <!-- 多箱秤重累加器 -->
                <div id="weigherPanel" class="hidden bg-[#f7f8f5] border border-[#cfd4ca] rounded-lg p-3 space-y-2.5">
                  <div class="flex flex-wrap items-center justify-between gap-1.5">
                    <span class="inline-flex items-center gap-1 text-xs font-bold text-emerald-900">${ICONS.scale} 多箱秤重累加器（斤）</span>
                    <div class="flex items-center gap-2">
                      <button type="button" id="weighRememberBtn" onclick="APP.toggleProductWeighPreference()"
                        class="hidden text-xs font-semibold px-2 py-0.5 rounded-md bg-white border border-[#cfd4ca] text-emerald-800 hover:bg-emerald-50 transition"></button>
                      <button type="button" onclick="APP.clearWeigherBoxes()" class="text-xs font-semibold text-rose-600 hover:underline">清空</button>
                    </div>
                  </div>
                  <div class="flex items-center gap-2">
                    <input type="text" inputmode="decimal" id="w_boxInput" placeholder="單箱重量（如 16.09）"
                      onkeydown="if(event.key==='Enter'){event.preventDefault();APP.addWeighBox();}"
                      class="flex-1 min-w-0 bg-white border border-[#cfd4ca] rounded-lg px-3 py-2 text-sm font-bold outline-none focus:border-emerald-700 tabular-nums" />
                    <button type="button" onclick="APP.addWeighBox()"
                      class="shrink-0 bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-3.5 py-2 rounded-lg text-xs transition">＋ 下一箱</button>
                  </div>
                  <div class="flex items-center justify-between bg-white rounded-lg px-3 py-2 border border-[#e2e5de] text-xs">
                    <span>已秤 <strong id="w_boxCount" class="text-emerald-800 text-sm tabular-nums">0</strong> 箱</span>
                    <span>總重 <strong id="w_totalWeight" class="text-emerald-800 text-base tabular-nums">0</strong> 斤</span>
                  </div>
                  <div id="w_boxChips" class="flex flex-wrap gap-1.5"></div>
                </div>
              </div>

              <!-- 批號 / 有效日期＋多批號＋先進先出比對 -->
              <div class="pt-1 border-t border-[#ebede8]">
                <div class="flex items-center justify-between gap-2 mb-1">
                  <label class="text-xs font-semibold text-[#5f665f]">批號 / 有效日期 <span class="font-normal opacity-80">選填</span></label>
                  <button type="button" id="p_multiBatchToggleBtn" onclick="APP.toggleMultiBatch('prep')"
                    class="shrink-0 text-xs font-semibold px-2.5 py-0.5 rounded-md bg-[#f2f3ef] hover:bg-[#e5e8e1] text-[#181c18] border border-[#cfd4ca] transition">
                    ＋ 多批號
                  </button>
                </div>
                <input type="text" id="p_batch" placeholder="例如：1151204 或 20270130" oninput="APP.checkPrepFifo()"
                  class="w-full bg-[#f7f8f5] focus:bg-white border border-[#cfd4ca] focus:border-emerald-700 rounded-lg px-3 py-2.5 text-sm font-semibold outline-none transition tabular-nums" />
                <div id="p_multiBatchWrap" class="hidden bg-[#f7f8f5] border border-[#cfd4ca] rounded-lg p-2.5 space-y-2 mt-1.5">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-bold text-[#181c18]">同批多效期明細（各批數量選填）</span>
                    <span id="p_multiBatchSum" class="font-bold text-[#5f665f] tabular-nums"></span>
                  </div>
                  <div id="p_multiBatchRows" class="space-y-1.5"></div>
                  <div class="flex items-center justify-between pt-0.5">
                    <button type="button" onclick="APP.addMultiBatchRow('prep')"
                      class="text-xs font-bold px-2.5 py-1 rounded-md bg-white hover:bg-[#ebede8] border border-[#cfd4ca] text-[#181c18] transition">
                      ＋ 再加一批
                    </button>
                    <button type="button" onclick="APP.toggleMultiBatch('prep', false)"
                      class="text-xs font-medium text-[#5f665f] hover:text-[#181c18]">切回單一輸入</button>
                  </div>
                </div>
                <div id="p_lastBatchBar" class="hidden mt-1.5 flex items-center justify-between gap-2 bg-[#f7f8f5] border border-[#e2e5de] rounded-lg px-3 py-1.5 text-xs">
                  <span id="p_lastBatchText" class="text-[#5f665f] tabular-nums"></span>
                  <button type="button" id="p_lastBatchBtn" onclick="APP.applyPrepLastBatch()"
                    class="shrink-0 font-bold text-cyan-800 bg-white hover:bg-cyan-50 border border-[#cfd4ca] px-2.5 py-0.5 rounded-md transition">帶入</button>
                </div>
                <div id="p_fifoBanner" class="hidden mt-1.5 text-xs font-semibold rounded-r-lg px-3 py-2"></div>
              </div>

              <!-- 選填：備註＋拍照 -->
              <div class="space-y-2.5 pt-1 border-t border-[#ebede8]">
                <div class="flex items-center gap-2">
                  <button type="button" id="p_noteToggleBtn" onclick="APP.togglePrepNote()"
                    class="text-xs font-semibold text-[#5f665f] hover:text-[#181c18] bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] px-3 py-1.5 rounded-lg transition">
                    ＋ 填寫備註
                  </button>
                  <button type="button" onclick="APP.triggerPrepPhoto()"
                    class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5f665f] hover:text-[#181c18] bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] px-3 py-1.5 rounded-lg transition">
                    ${ICONS.camera} 拍照 / 附圖
                  </button>
                  <input type="file" id="p_photoInput" accept="image/*" class="hidden" onchange="APP.handlePrepPhoto(this)" />
                </div>
                <div id="p_noteWrap" class="hidden space-y-1">
                  <div class="flex items-center justify-between">
                    <label class="text-xs font-semibold text-[#5f665f]">備註</label>
                    <button type="button" onclick="APP.togglePrepNote(false)" class="text-xs text-[#5f665f] hover:text-[#181c18]">收起</button>
                  </div>
                  <textarea id="p_note" rows="2" placeholder="秤重明細會自動帶入，可補充短交或分批說明..."
                    class="w-full bg-[#f7f8f5] focus:bg-white border border-[#cfd4ca] focus:border-emerald-700 rounded-lg px-3 py-2 text-sm outline-none transition"></textarea>
                </div>
                <div id="p_photoWrap" class="hidden bg-[#f7f8f5] border border-[#e2e5de] rounded-lg p-2.5 flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <img id="p_photoPreview" class="h-14 w-14 object-cover rounded-md border border-[#cfd4ca] cursor-pointer" onclick="APP.openImgModal(this.src)" alt="備貨照片" />
                    <div class="min-w-0">
                      <div class="text-xs font-bold text-emerald-800">照片已壓縮就緒</div>
                      <button type="button" onclick="document.getElementById('p_photoInput').click()" class="text-xs font-semibold text-cyan-800 underline">更換照片</button>
                    </div>
                  </div>
                  <button type="button" onclick="APP.clearPrepPhoto()" class="text-xs font-semibold text-rose-600 px-2 py-1 rounded-md hover:bg-rose-50">移除</button>
                </div>
              </div>
            </div>
          </section>

          <!-- ==================== 分頁 2：衛管驗收 ==================== -->
          <section id="panel-qc" class="hidden space-y-3">
            <!-- 精簡待辦狀態卡 -->
            <div class="card-surface p-3.5 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span id="qcProgressTitle" class="text-xs font-bold text-[#5f665f]">驗收進度</span>
                <span id="qcProgressText" class="text-xs font-bold text-[#181c18] tabular-nums">0 / 0 (0%)</span>
              </div>
              <div class="w-full h-1 bg-[#ebede8] rounded-full overflow-hidden">
                <div id="qcProgressBar" class="h-full bg-cyan-700 rounded-full transition-all duration-300" style="width:0%"></div>
              </div>

              <!-- 備貨申請異動／刪除單行提醒 -->
              <button type="button" id="qcChangeReqShortcut" onclick="APP.openQcChangeReqModal()"
                class="hidden w-full flex items-center justify-between px-3 py-2 rounded-r-lg border-l-4 border-amber-600 bg-[#f7f8f5] hover:bg-[#eef1ec] text-xs font-bold text-[#181c18] transition">
                <span id="qcChangeReqShortcutText">備貨申請異動，待衛管確認</span>
                <span class="text-amber-800 shrink-0">查看處理 →</span>
              </button>

              <div class="grid grid-cols-3 border-b border-[#e2e5de] text-xs font-bold">
                <button type="button" id="qsub-handoff" onclick="APP.setQcSubTab('handoff')" class="qsub-btn py-2 border-b-2 transition">待抽驗 <span id="qCntHandoff" class="tabular-nums">0</span></button>
                <button type="button" id="qsub-schedule" onclick="APP.setQcSubTab('schedule')" class="qsub-btn py-2 border-b-2 transition">今日清單 <span id="qCntSchedule" class="tabular-nums">0</span></button>
                <button type="button" id="qsub-done" onclick="APP.setQcSubTab('done')" class="qsub-btn py-2 border-b-2 transition">已驗收 <span id="qCntDone" class="tabular-nums">0</span></button>
              </div>

              <div id="qcQueueBody" class="pt-0.5"></div>
            </div>

            <!-- 衛管品質抽驗表單 -->
            <div id="qcFormCard" class="card-surface p-4 space-y-3.5">
              <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-[#ebede8]">
                <div class="min-w-0">
                  <h2 id="qcFormTitle" class="text-sm font-bold text-[#181c18] truncate">品質抽驗登錄</h2>
                  <p id="qcFormSub" class="text-xs text-[#5f665f]">可接力備貨完成，或先於備貨提前抽驗</p>
                </div>
                <div id="qcCompanyBadge" class="shrink-0"></div>
              </div>

              <div id="qcHandoffBox" class="hidden border-l-4 border-cyan-700 bg-[#f7f8f5] rounded-r-lg pl-3 pr-3 py-2.5 text-xs text-[#181c18] space-y-1.5">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0 space-y-0.5">
                    <div id="qcHandoffOrder" class="font-bold">採購：- ｜ 已交：-</div>
                    <div id="qcHandoffPrep" class="text-[#5f665f]">收貨：-</div>
                  </div>
                  <button type="button" id="qcDirectDeleteBtn" onclick="APP.deleteCurrentQcPending()"
                    class="hidden shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold transition">
                    ${ICONS.trash} 刪除此待抽驗
                  </button>
                </div>
                <div id="qcHandoffNote" class="text-xs text-[#5f665f]"></div>
                <div id="qcEditQtyWrap" class="hidden pt-1.5 border-t border-[#e2e5de] flex items-center gap-2">
                  <label class="text-xs font-semibold text-[#181c18] shrink-0">勘誤已交數量：</label>
                  <input type="text" inputmode="decimal" id="q_editQty" placeholder="留空維持原數量"
                    class="w-28 bg-white border border-[#cfd4ca] rounded-md px-2 py-1 text-xs font-bold text-[#181c18] outline-none tabular-nums" />
                  <span id="q_editQtyUnit" class="text-xs font-semibold text-[#5f665f]"></span>
                </div>
              </div>

              <!-- 產品名稱 + 單行快選 -->
              <div class="space-y-2">
                <div class="relative">
                  <label class="block text-xs font-semibold text-[#5f665f] mb-1">產品名稱 <span class="text-rose-600">*</span></label>
                  <input type="text" id="q_product" autocomplete="off" placeholder="點上方品項，或輸入關鍵字搜尋品名／廠商..."
                    oninput="APP.onProductInput('qc')" onfocus="APP.onProductInput('qc')"
                    class="w-full bg-[#f7f8f5] focus:bg-white border border-[#cfd4ca] focus:border-cyan-700 rounded-lg px-3 py-2.5 text-sm font-bold text-[#181c18] outline-none transition" />
                  <div id="q_acDropdown" class="hidden absolute left-0 right-0 top-[68px] z-30 bg-white border border-[#cfd4ca] rounded-lg shadow-lg max-h-56 overflow-y-auto divide-y divide-[#ebede8]"></div>
                </div>

                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-medium text-[#5f665f] shrink-0">快選</span>
                  <div id="q_quickPicksWrap" class="flex-1 flex gap-1.5 overflow-x-auto no-scrollbar py-0.5"></div>
                  <button type="button" onclick="APP.openQuickPickModal()" title="設定全廠常用快選"
                    class="shrink-0 p-1.5 rounded-md bg-[#f2f3ef] hover:bg-[#e5e8e1] text-[#5f665f] transition">${ICONS.gear}</button>
                </div>

                <div id="q_metaInfo" class="hidden text-xs text-[#5f665f] bg-[#f7f8f5] border border-[#e2e5de] rounded-lg px-3 py-1.5"></div>
                <div id="q_dupWarnBox" class="hidden rounded-r-lg px-3 py-2.5 text-xs space-y-2"></div>

                <!-- 衛管未建檔提醒＋立即建檔＋歸屬公司＋自調單位 -->
                <div id="q_unregisteredBox" class="hidden border-l-4 border-amber-600 bg-[#f7f8f5] rounded-r-lg p-3 space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-semibold text-[#181c18]">主檔查無此品項（可先抽驗或立即建檔）</span>
                    <button type="button" onclick="APP.openAddProductModal('qc')"
                      class="shrink-0 px-2.5 py-1 rounded-md bg-[#181c18] hover:bg-slate-800 text-white text-xs font-semibold transition">
                      立即建檔
                    </button>
                  </div>
                  <div class="flex items-center gap-2">
                    <div class="grid grid-cols-3 gap-1 flex-1">
                      <button type="button" onclick="APP.selectNewCompany('qc','注春')" class="q-new-comp-btn py-1 rounded-md text-xs font-bold border transition">注春</button>
                      <button type="button" onclick="APP.selectNewCompany('qc','春水堂')" class="q-new-comp-btn py-1 rounded-md text-xs font-bold border transition">春水堂</button>
                      <button type="button" onclick="APP.selectNewCompany('qc','香山')" class="q-new-comp-btn py-1 rounded-md text-xs font-bold border transition">香山</button>
                    </div>
                    <div class="relative" id="q_unitPickerWrap">
                      <input type="hidden" id="q_unit" value="件" />
                      <button type="button" onclick="APP.toggleUnitPopover('qc')" class="w-16 bg-white border border-[#cfd4ca] rounded-md px-2 py-1 text-xs font-bold flex items-center justify-center gap-1">
                        <span id="q_unitLabel">件</span><span class="text-[10px] text-[#5f665f]">▼</span>
                      </button>
                      <div id="q_unitPopover" class="hidden absolute right-0 top-9 z-40 w-60 bg-white border border-[#cfd4ca] rounded-xl shadow-lg p-2.5 space-y-2 animate-fade">
                        <div class="grid grid-cols-4 gap-1.5">
                          ${COMMON_UNITS.map(u => `<button type="button" onclick="APP.chooseUnit('qc','${u}')" class="py-1.5 rounded-md text-xs font-bold bg-[#f2f3ef] hover:bg-cyan-50 text-[#181c18]">${u}</button>`).join('')}
                        </div>
                        <div class="flex items-center gap-1 pt-1 border-t border-[#ebede8]">
                          <input type="text" id="q_unitCustomInput" placeholder="自訂單位..."
                            onkeydown="if(event.key==='Enter'){event.preventDefault();APP.applyCustomUnit('qc');}"
                            class="flex-1 min-w-0 bg-[#f7f8f5] border border-[#cfd4ca] rounded-md px-2 py-1 text-xs font-semibold outline-none" />
                          <button type="button" onclick="APP.applyCustomUnit('qc')" class="px-2.5 py-1 rounded-md bg-[#181c18] text-white text-xs font-bold shrink-0">套用</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 有效日期 / 批號 + 多批號 + FIFO -->
              <div class="pt-1 border-t border-[#ebede8]">
                <div class="flex items-center justify-between gap-2 mb-1">
                  <label class="text-xs font-semibold text-[#5f665f]">有效日期 / 批號 <span class="font-normal opacity-80">選填</span></label>
                  <div class="flex items-center gap-1.5">
                    <button type="button" id="q_lastBatchBtn" onclick="APP.applyQcLastBatch()"
                      class="hidden text-xs font-semibold text-cyan-800 bg-[#f2f3ef] hover:bg-cyan-50 border border-[#cfd4ca] px-2 py-0.5 rounded-md transition tabular-nums"></button>
                    <button type="button" id="q_multiBatchToggleBtn" onclick="APP.toggleMultiBatch('qc')"
                      class="shrink-0 text-xs font-semibold px-2.5 py-0.5 rounded-md bg-[#f2f3ef] hover:bg-[#e5e8e1] text-[#181c18] border border-[#cfd4ca] transition">
                      ＋ 多批號
                    </button>
                  </div>
                </div>
                <input type="text" id="q_batch" placeholder="例如：1151204 或 20270130" oninput="APP.checkQcFifo()"
                  class="w-full bg-[#f7f8f5] focus:bg-white border border-[#cfd4ca] focus:border-cyan-700 rounded-lg px-3 py-2.5 text-sm font-bold outline-none transition tabular-nums" />
                <div id="q_multiBatchWrap" class="hidden bg-[#f7f8f5] border border-[#cfd4ca] rounded-lg p-2.5 space-y-2 mt-1.5">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-bold text-[#181c18]">同批多效期明細（可補寫或修正各批數量）</span>
                    <span id="q_multiBatchSum" class="font-bold text-[#5f665f] tabular-nums"></span>
                  </div>
                  <div id="q_multiBatchRows" class="space-y-1.5"></div>
                  <div class="flex items-center justify-between pt-0.5">
                    <button type="button" onclick="APP.addMultiBatchRow('qc')"
                      class="text-xs font-bold px-2.5 py-1 rounded-md bg-white hover:bg-[#ebede8] border border-[#cfd4ca] text-[#181c18] transition">
                      ＋ 再加一批
                    </button>
                    <button type="button" onclick="APP.toggleMultiBatch('qc', false)"
                      class="text-xs font-medium text-[#5f665f] hover:text-[#181c18]">切回單一輸入</button>
                  </div>
                </div>
                <div id="q_fifoBanner" class="hidden mt-1.5 text-xs font-semibold rounded-r-lg px-3 py-2"></div>
              </div>

              <!-- 智慧測溫（細線溫度計圖示） -->
              <div id="q_tempBox" class="hidden bg-[#f7f8f5] border border-[#cfd4ca] rounded-lg p-3 space-y-2">
                <div class="flex items-center justify-between">
                  <label class="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-800">
                    ${ICONS.thermometer}
                    <span>中心／品溫 (°C)</span>
                    <span id="q_tempReqTag" class="hidden text-xs font-medium text-[#5f665f]">· 此品項需測溫</span>
                  </label>
                  <button type="button" id="q_closeTempBtn" onclick="APP.closeQcManualTemp()" class="hidden text-xs font-medium text-[#5f665f] hover:text-[#181c18]">收起</button>
                </div>
                <div class="flex items-center gap-2">
                  <input type="text" inputmode="decimal" id="q_temp" placeholder="例如：-18 或 5.6"
                    class="flex-1 min-w-0 bg-white border border-[#cfd4ca] focus:border-cyan-700 rounded-lg px-3 py-2 text-sm font-bold outline-none tabular-nums" />
                  <button type="button" onclick="APP.toggleQcTempSign()"
                    class="shrink-0 bg-white hover:bg-[#ebede8] text-[#181c18] border border-[#cfd4ca] px-3 py-2 rounded-lg text-xs font-bold transition">± 負號</button>
                </div>
              </div>
              <div id="q_manualTempTrigger">
                <button type="button" onclick="APP.openQcManualTemp()"
                  class="w-full py-2 border border-dashed border-[#cfd4ca] hover:border-cyan-700 rounded-lg text-xs font-semibold text-[#5f665f] hover:text-cyan-800 bg-[#f7f8f5] inline-flex items-center justify-center gap-1.5 transition">
                  ${ICONS.thermometer} 補測中心／品溫 (°C)
                </button>
              </div>

              <!-- 智慧一鍵合格 + 三項檢驗 -->
              <div class="space-y-2.5 pt-1 border-t border-[#ebede8]">
                <div class="flex items-center gap-1.5">
                  <button type="button" id="qcSmartPassBtn" onclick="APP.applyQcSmartPass()"
                    class="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold py-2.5 px-3 rounded-lg transition">
                    依慣例一鍵合格（包裝＋外觀）
                  </button>
                  <button type="button" onclick="APP.applyQcAllThreePass()"
                    class="bg-[#f2f3ef] hover:bg-emerald-50 text-emerald-900 border border-[#cfd4ca] text-xs font-bold py-2.5 px-2.5 rounded-lg whitespace-nowrap transition">
                    全合格
                  </button>
                  <button type="button" onclick="APP.clearQcChecks()"
                    class="bg-[#f2f3ef] hover:bg-[#e5e8e1] text-[#5f665f] border border-[#e2e5de] text-xs font-semibold py-2.5 px-2.5 rounded-lg whitespace-nowrap transition">
                    清空
                  </button>
                </div>
                <div id="qcPatternHint" class="text-xs text-[#5f665f] px-0.5">選取品項後會自動比對歷史檢查慣例</div>

                <div class="grid grid-cols-3 gap-2">
                  <div class="space-y-1">
                    <span class="block text-xs font-semibold text-[#5f665f] text-center">包裝</span>
                    <div class="grid grid-cols-2 gap-1">
                      <button type="button" data-qfield="pack" data-qval="可以" onclick="APP.toggleQcChoice(this)" class="q-toggle py-2 rounded-lg border border-[#cfd4ca] bg-[#f7f8f5] text-xs font-bold text-[#5f665f] transition">✓</button>
                      <button type="button" data-qfield="pack" data-qval="不可以" onclick="APP.toggleQcChoice(this)" class="q-toggle py-2 rounded-lg border border-[#cfd4ca] bg-[#f7f8f5] text-xs font-bold text-[#5f665f] transition">✕</button>
                    </div>
                  </div>
                  <div class="space-y-1">
                    <span class="block text-xs font-semibold text-[#5f665f] text-center">外觀</span>
                    <div class="grid grid-cols-2 gap-1">
                      <button type="button" data-qfield="appearance" data-qval="可以" onclick="APP.toggleQcChoice(this)" class="q-toggle py-2 rounded-lg border border-[#cfd4ca] bg-[#f7f8f5] text-xs font-bold text-[#5f665f] transition">✓</button>
                      <button type="button" data-qfield="appearance" data-qval="不可以" onclick="APP.toggleQcChoice(this)" class="q-toggle py-2 rounded-lg border border-[#cfd4ca] bg-[#f7f8f5] text-xs font-bold text-[#5f665f] transition">✕</button>
                    </div>
                  </div>
                  <div class="space-y-1">
                    <span class="block text-xs font-semibold text-[#5f665f] text-center">異物</span>
                    <div class="grid grid-cols-2 gap-1">
                      <button type="button" data-qfield="foreignMode" data-qval="無" onclick="APP.toggleQcForeign(this)" class="q-toggle py-2 rounded-lg border border-[#cfd4ca] bg-[#f7f8f5] text-xs font-bold text-[#5f665f] transition">無</button>
                      <button type="button" data-qfield="foreignMode" data-qval="其他" onclick="APP.toggleQcForeign(this)" class="q-toggle py-2 rounded-lg border border-[#cfd4ca] bg-[#f7f8f5] text-xs font-bold text-[#5f665f] transition">有</button>
                    </div>
                  </div>
                </div>
                <input type="text" id="q_foreignText" placeholder="請描述發現的異物內容..."
                  class="hidden w-full border border-rose-300 bg-rose-50/40 rounded-lg px-3 py-2 text-xs font-semibold outline-none" />
              </div>

              <div id="q_abnormalHint" class="hidden border-l-4 border-rose-600 bg-rose-50/70 text-rose-900 rounded-r-lg px-3 py-2 text-xs font-semibold">
                偵測到異常項目，請於備註填寫退貨或異常處理說明
              </div>

              <!-- 選填：備註＋拍照 -->
              <div class="space-y-2.5 pt-1 border-t border-[#ebede8]">
                <div class="flex items-center gap-2">
                  <button type="button" id="q_noteToggleBtn" onclick="APP.toggleQcNote()"
                    class="text-xs font-semibold text-[#5f665f] hover:text-[#181c18] bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] px-3 py-1.5 rounded-lg transition">
                    ＋ 填寫備註
                  </button>
                  <button type="button" id="q_photoToggleBtn" onclick="APP.triggerQcPhoto()"
                    class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5f665f] hover:text-[#181c18] bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] px-3 py-1.5 rounded-lg transition">
                    ${ICONS.camera} 拍照 / 附圖
                  </button>
                  <input type="file" id="q_photoInput" accept="image/*" class="hidden" onchange="APP.handleQcPhoto(this)" />
                </div>

                <div id="q_noteWrap" class="hidden space-y-1">
                  <div class="flex items-center justify-between">
                    <label class="text-xs font-semibold text-[#5f665f]">驗收備註</label>
                    <button type="button" onclick="APP.toggleQcNote(false)" class="text-xs text-[#5f665f] hover:text-[#181c18]">收起</button>
                  </div>
                  <textarea id="q_note" rows="2" placeholder="例如：pH 4.3、6車、異常退貨處理說明..."
                    class="w-full bg-[#f7f8f5] focus:bg-white border border-[#cfd4ca] focus:border-cyan-700 rounded-lg px-3 py-2 text-sm outline-none transition"></textarea>
                </div>

                <div id="q_photoWrap" class="hidden bg-[#f7f8f5] border border-[#e2e5de] rounded-lg p-2.5 flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <img id="q_photoPreview" class="h-14 w-14 object-cover rounded-md border border-[#cfd4ca] cursor-pointer" onclick="APP.openImgModal(this.src)" alt="照片預覽" />
                    <div class="min-w-0">
                      <div id="q_photoHint" class="text-xs font-bold text-emerald-800">照片已壓縮就緒</div>
                      <button type="button" onclick="document.getElementById('q_photoInput').click()" class="text-xs font-semibold text-cyan-800 underline">更換照片</button>
                    </div>
                  </div>
                  <button type="button" onclick="APP.clearQcPhoto()" class="text-xs font-semibold text-rose-600 px-2 py-1 rounded-md hover:bg-rose-50">移除</button>
                </div>
              </div>
            </div>
          </section>

          <!-- ==================== 分頁 3：電子表單 A4 橫式 14 欄 ==================== -->
          <section id="panel-pdf" class="hidden space-y-3">
            <div class="card-surface p-4 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <h2 class="text-sm font-bold text-[#181c18]">電子表單預覽（A4 橫式 14 欄）</h2>
                  <p class="text-xs text-[#5f665f]">同日集中獨立頁面，不同日期自動換頁</p>
                </div>
                <button type="button" onclick="window.print()"
                  class="inline-flex items-center gap-1.5 bg-[#181c18] hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2 rounded-lg transition shrink-0">
                  ${ICONS.printer} 匯出 PDF
                </button>
              </div>

              <div class="grid grid-cols-3 gap-2">
                <button type="button" id="pdfComp-注春" onclick="APP.selectPdfCompany('注春')"
                  class="pdf-comp-btn py-2 px-2 rounded-lg text-xs font-bold border transition">
                  注春<br><span class="text-[11px] font-normal opacity-75">P-009-02-B</span>
                </button>
                <button type="button" id="pdfComp-春水堂" onclick="APP.selectPdfCompany('春水堂')"
                  class="pdf-comp-btn py-2 px-2 rounded-lg text-xs font-bold border transition">
                  春水堂<br><span class="text-[11px] font-normal opacity-75">P-009-02-A</span>
                </button>
                <button type="button" id="pdfComp-香山" onclick="APP.selectPdfCompany('香山')"
                  class="pdf-comp-btn py-2 px-2 rounded-lg text-xs font-bold border transition">
                  香山<br><span class="text-[11px] font-normal opacity-75">P-009-02-A</span>
                </button>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" id="pdfMode-month" onclick="APP.selectPdfMode('month')" class="px-3 py-1.5 rounded-lg text-xs font-bold transition">整月總表</button>
                <button type="button" id="pdfMode-day" onclick="APP.selectPdfMode('day')" class="px-3 py-1.5 rounded-lg text-xs font-bold transition">單一日期</button>
                <button type="button" id="pdfMode-range" onclick="APP.selectPdfMode('range')" class="px-3 py-1.5 rounded-lg text-xs font-bold transition">自訂區間</button>
              </div>

              <div id="pdfRangeBar" class="hidden flex items-center gap-2 bg-[#f7f8f5] p-2 rounded-lg border border-[#e2e5de] text-xs">
                <input type="date" id="pdfStartDate" onchange="APP.renderPdfPreview()" class="border border-[#cfd4ca] rounded-md px-2 py-1 font-bold bg-white tabular-nums" />
                <span class="text-[#5f665f]">至</span>
                <input type="date" id="pdfEndDate" onchange="APP.renderPdfPreview()" class="border border-[#cfd4ca] rounded-md px-2 py-1 font-bold bg-white tabular-nums" />
              </div>

              <div id="pdfUnsignedAlert" class="hidden text-xs font-semibold text-[#181c18] border-l-4 border-amber-600 bg-[#f7f8f5] px-3 py-2 rounded-r-lg"></div>
            </div>

            <div class="overflow-x-auto pb-4">
              <div id="printArea" class="min-w-[840px] space-y-6"></div>
            </div>
          </section>

          <!-- ==================== 分頁 4：設定、主檔與簽名 ==================== -->
          <section id="panel-settings" class="hidden space-y-3">
            <!-- 產品與廠商主檔管理 -->
            <div class="card-surface p-4 space-y-2.5">
              <div class="flex items-center justify-between">
                <div>
                  <h2 class="text-sm font-bold text-[#181c18]">主檔與快選管理</h2>
                  <p class="text-xs text-[#5f665f]">目前啟用主檔 <span id="masterCountText" class="font-bold text-[#181c18] tabular-nums">0</span> 項 · <span id="vendorCountText" class="font-bold text-[#181c18] tabular-nums">0</span> 家廠商</p>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <button type="button" onclick="APP.openMasterManagerModal('products')"
                  class="py-2.5 px-3 rounded-lg bg-[#181c18] hover:bg-slate-800 text-white text-xs font-bold transition">
                  查詢／修改主檔
                </button>
                <button type="button" onclick="APP.openAddProductModal('')"
                  class="py-2.5 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition">
                  ＋ 新增產品／廠商
                </button>
                <button type="button" onclick="APP.openMasterManagerModal('vendors')"
                  class="py-2.5 px-3 rounded-lg bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] text-[#181c18] text-xs font-semibold transition">
                  廠商名稱管理
                </button>
                <button type="button" onclick="APP.openQuickPickModal()"
                  class="py-2.5 px-3 rounded-lg bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] text-[#181c18] text-xs font-semibold transition">
                  管理全廠常用快選
                </button>
              </div>
            </div>

            <!-- 簽名檔設定 -->
            <div class="card-surface p-4 space-y-3">
              <div class="flex items-center justify-between gap-2 pb-2 border-b border-[#ebede8]">
                <div>
                  <h2 class="text-sm font-bold text-[#181c18]">我的簽名檔</h2>
                  <p class="text-xs text-[#5f665f]">對象：<strong id="sigTargetUser" class="text-[#181c18]">-</strong></p>
                </div>
                <div class="flex items-center gap-1.5">
                  ${ENTRY_MODE === 'all' ? `
                    <button type="button" id="setRole-prep" onclick="APP.switchRole('prep')" class="px-2 py-1 rounded-md text-xs font-bold border transition">備貨</button>
                    <button type="button" id="setRole-qc" onclick="APP.switchRole('qc')" class="px-2 py-1 rounded-md text-xs font-bold border transition">衛管</button>` : ''}
                  <div id="sigCurrentBox" class="bg-[#f7f8f5] border border-[#e2e5de] rounded-md px-2 py-1 h-8 min-w-[60px] flex items-center justify-center"></div>
                </div>
              </div>

              <div class="space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-semibold text-[#5f665f]">手寫簽名板</span>
                  <button type="button" onclick="APP.clearSigCanvas()" class="text-xs font-semibold text-[#5f665f] hover:text-[#181c18]">清除</button>
                </div>
                <div class="border border-[#cfd4ca] rounded-lg bg-white overflow-hidden touch-none">
                  <canvas id="sigCanvas" width="520" height="160" class="w-full h-32 cursor-crosshair block"></canvas>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <button type="button" onclick="APP.setPenColor('#1e3a8a')" title="藍筆" class="w-6 h-6 rounded-full bg-blue-900 border-2 border-white shadow"></button>
                  <button type="button" onclick="APP.setPenColor('#0f172a')" title="黑筆" class="w-6 h-6 rounded-full bg-slate-900 border-2 border-white shadow"></button>
                  <button type="button" onclick="document.getElementById('sigPhotoUpload').click()"
                    class="ml-auto inline-flex items-center gap-1 text-xs font-semibold bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] text-[#181c18] px-3 py-1.5 rounded-lg transition">
                    ${ICONS.camera} 白紙拍照去背
                  </button>
                  <input type="file" id="sigPhotoUpload" accept="image/*" class="hidden" onchange="APP.processPaperSigPhoto(this)" />
                  <button type="button" onclick="APP.saveCanvasSignature()"
                    class="text-xs font-bold bg-[#181c18] hover:bg-slate-800 text-white px-3.5 py-1.5 rounded-lg transition">
                    儲存手寫簽名
                  </button>
                </div>
              </div>

              <hr class="border-[#ebede8]" />

              <div class="space-y-2">
                <span class="block text-xs font-semibold text-[#5f665f]">電子姓名章</span>
                <div class="flex flex-wrap items-center gap-2">
                  <input type="text" id="stampNameInput" placeholder="姓名"
                    class="flex-1 min-w-[110px] bg-[#f7f8f5] border border-[#cfd4ca] rounded-lg px-3 py-2 text-sm font-bold outline-none" />
                  <select id="stampStyleSelect" class="border border-[#cfd4ca] rounded-lg px-2.5 py-2 text-xs font-bold bg-white">
                    <option value="box">黑框標楷章</option>
                    <option value="plain">無框楷體</option>
                  </select>
                  <button type="button" onclick="APP.generateAndSaveStamp()"
                    class="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-3.5 py-2 rounded-lg transition">
                    生成並儲存
                  </button>
                </div>
              </div>

              <div id="sigPreviewResult" class="hidden bg-[#f7f8f5] border-l-4 border-emerald-700 rounded-r-lg p-2.5 flex items-center justify-between text-xs">
                <span id="sigSizeInfo" class="font-bold text-emerald-900"></span>
                <img id="sigSavedImgPreview" class="h-7 bg-white px-2 py-0.5 rounded border border-[#e2e5de]" alt="簽名預覽" />
              </div>
            </div>

            <!-- 系統維護與帳號 -->
            <div class="card-surface p-4 space-y-3">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-bold text-[#181c18]">系統維護與連線</h2>
                <span id="lwStatusBadge" class="text-xs font-medium px-2 py-0.5 rounded bg-[#f2f3ef] text-[#5f665f]">LINE WORKS 未啟用</span>
              </div>
              <div class="bg-[#f7f8f5] border border-[#e2e5de] rounded-lg px-3 py-2 text-xs text-[#5f665f] leading-relaxed">
                已保留 <strong class="text-[#181c18]">LINE WORKS Webhook 推播</strong> 架構（收貨、未到貨、抽驗異常、結案自動通知），日後於試算表「系統設定」填入 Webhook 並啟用即可生效。
              </div>
              <div class="grid grid-cols-2 gap-2 text-xs">
                <div class="bg-[#f7f8f5] border border-[#e2e5de] rounded-lg p-2.5">
                  <div class="text-[#5f665f]">排程保留</div>
                  <div class="text-sm font-bold text-[#181c18] tabular-nums"><span id="maintSchedDays">30</span> 天</div>
                </div>
                <div class="bg-[#f7f8f5] border border-[#e2e5de] rounded-lg p-2.5">
                  <div class="text-[#5f665f]">紀錄保留</div>
                  <div class="text-sm font-bold text-[#181c18] tabular-nums"><span id="maintRecDays">730</span> 天</div>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <button type="button" onclick="APP.runCleanupSchedule()"
                  class="py-2 px-3 rounded-lg bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] text-[#181c18] text-xs font-semibold transition">
                  清理過期排程
                </button>
                <button type="button" onclick="APP.runArchiveRecords()"
                  class="py-2 px-3 rounded-lg bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] text-[#181c18] text-xs font-semibold transition">
                  封存過期紀錄
                </button>
              </div>
              <div class="pt-2 border-t border-[#ebede8] flex items-center justify-between text-xs">
                <span class="text-[#5f665f]">獨立 PWA v2.7（潔淨作業版）</span>
                <button type="button" onclick="APP.resetAuth()" class="text-rose-700 hover:underline font-semibold">清除暗號重新登入</button>
              </div>
            </div>
          </section>
        </main>

        <!-- 手機底部固定送出列：備貨（精簡兩鍵） -->
        <div id="prepStickyBar" class="hidden fixed bottom-0 left-0 right-0 z-30 sticky-bar-blur">
          <div class="max-w-2xl mx-auto px-3 py-2.5 flex items-center gap-2.5">
            <button type="button" id="prepSubmitBtn" onclick="APP.submitPrepReceiving('normal')"
              class="flex-1 min-w-0 min-h-[44px] bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] text-white font-bold px-3 rounded-lg text-sm whitespace-nowrap transition">
              確認收貨
            </button>
            <button type="button" id="prepNoShowBtn" onclick="APP.submitPrepReceiving('noshow')" title="標記當日未到貨"
              class="flex-1 min-w-0 min-h-[44px] bg-rose-600 hover:bg-rose-700 active:scale-[0.99] text-white font-bold px-3 rounded-lg text-sm whitespace-nowrap transition">
              未到貨
            </button>
            <button type="button" id="prepCancelEditBtn" onclick="APP.cancelPrepEdit()"
              class="hidden min-h-[44px] px-4 bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#cfd4ca] text-[#181c18] font-bold rounded-lg text-xs whitespace-nowrap transition">
              取消
            </button>
          </div>
        </div>

        <!-- 手機底部固定送出列：衛管 -->
        <div id="qcStickyBar" class="hidden fixed bottom-0 left-0 right-0 z-30 sticky-bar-blur">
          <div class="max-w-2xl mx-auto px-3 py-2.5 flex items-center gap-2.5">
            <button type="button" id="qcSubmitBtn" onclick="APP.submitQcInspection()"
              class="flex-1 min-h-[44px] bg-cyan-700 hover:bg-cyan-800 active:scale-[0.99] text-white font-bold rounded-lg text-sm transition">
              完成品質抽驗
            </button>
            <button type="button" id="qcCancelBtn" onclick="APP.resetQcForm()"
              class="hidden min-h-[44px] px-4 bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#cfd4ca] text-[#181c18] font-bold rounded-lg text-xs whitespace-nowrap transition">
              取消
            </button>
          </div>
        </div>
      </div>

      <!-- Toast & 圖片燈箱 -->
      <div id="toast" class="hidden fixed bottom-20 left-1/2 -translate-x-1/2 z-[70] max-w-[92vw] bg-slate-900/95 text-white px-4 py-2.5 rounded-2xl shadow-xl text-xs sm:text-sm font-bold text-center leading-relaxed"></div>
      <div id="imgModal" onclick="this.classList.add('hidden')" class="hidden fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4">
        <img id="modalImg" src="" class="max-w-full max-h-[85vh] rounded-2xl shadow-2xl" alt="放大照片" />
      </div>

      <!-- 備貨申請異動／刪除（已結案紀錄需衛管確認） -->
      <div id="changeReqModal" class="hidden fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col">
          <div class="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 class="text-sm font-extrabold text-slate-900">📋 申請異動／刪除（需衛管確認）</h3>
              <p id="crTargetSummary" class="text-[11px] text-slate-500 mt-0.5"></p>
            </div>
            <button type="button" onclick="APP.closeChangeReqModal()" class="text-slate-400 hover:text-slate-700 text-lg font-bold px-2">✕</button>
          </div>
          <div class="p-4 space-y-3">
            <div class="grid grid-cols-2 gap-2">
              <button type="button" id="crTypeEditBtn" onclick="APP.selectChangeReqType('edit')"
                class="py-2 rounded-xl text-xs font-extrabold border-2 transition">✏️ 申請修改內容</button>
              <button type="button" id="crTypeDelBtn" onclick="APP.selectChangeReqType('delete')"
                class="py-2 rounded-xl text-xs font-extrabold border-2 transition">🗑️ 申請刪除此筆</button>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">說明調整內容或刪除原因 <span class="text-rose-500">*</span></label>
              <textarea id="crReasonInput" rows="3" placeholder="例如：補寫第 3 個批號 20270324 (20箱)／實到數量更正為 780／多打重複一筆..."
                class="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-amber-500 rounded-xl px-3 py-2 text-sm outline-none transition"></textarea>
            </div>
          </div>
          <div class="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex justify-end gap-2">
            <button type="button" onclick="APP.closeChangeReqModal()" class="px-4 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600">取消</button>
            <button type="button" id="crSubmitBtn" onclick="APP.submitChangeRequest()" class="px-5 py-2 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-xs transition">送出給衛管確認</button>
          </div>
        </div>
      </div>

      <!-- 衛管審核備貨異動申請視窗 -->
      <div id="qcChangeReqModal" class="hidden fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[82vh] overflow-hidden flex flex-col">
          <div class="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 class="text-sm font-extrabold text-slate-900">🔔 備貨異動申請待確認</h3>
              <p class="text-[11px] text-slate-400">衛管可直接核准刪除、帶入勘誤修改或駁回</p>
            </div>
            <button type="button" onclick="APP.closeQcChangeReqModal()" class="text-slate-400 hover:text-slate-700 text-lg font-bold px-2">✕</button>
          </div>
          <div id="qcChangeReqList" class="p-4 overflow-y-auto space-y-2.5 flex-1"></div>
        </div>
      </div>

      <!-- 新增／修改產品與廠商主檔彈窗 -->
      <div id="addProductModal" class="hidden fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[60] flex items-end sm:items-center justify-center p-2 sm:p-4">
        <div class="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden animate-fade">
          <div class="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <div>
              <h3 id="ap_modalTitle" class="text-sm font-extrabold">➕ 新增產品／新廠商至主檔</h3>
              <p id="ap_modalSub" class="text-[11px] text-slate-300">存檔直接寫入《產品主檔》，立即生效免開試算表</p>
            </div>
            <button type="button" onclick="APP.closeAddProductModal()" class="text-white/80 hover:text-white text-lg font-bold px-2">✕</button>
          </div>
          <div class="p-4 space-y-3 overflow-y-auto flex-1">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">歸屬公司 <span class="text-rose-500">*</span></label>
              <div class="grid grid-cols-3 gap-1.5">
                <button type="button" onclick="APP.selectAddProdCompany('注春')" class="ap-comp-btn py-2 rounded-xl text-xs font-bold border transition">注春</button>
                <button type="button" onclick="APP.selectAddProdCompany('春水堂')" class="ap-comp-btn py-2 rounded-xl text-xs font-bold border transition">春水堂</button>
                <button type="button" onclick="APP.selectAddProdCompany('香山')" class="ap-comp-btn py-2 rounded-xl text-xs font-bold border transition">香山</button>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="text-xs font-bold text-slate-700">廠商簡稱 <span class="text-rose-500">*</span></label>
                <span id="ap_newVendorBadge" class="hidden text-[10px] font-extrabold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">🆕 新廠商</span>
              </div>
              <input type="text" id="ap_vendor" list="existingVendorsList" placeholder="選取既有廠商，或直接輸入新廠商名稱..."
                oninput="APP.onAddProdVendorInput(); APP.onAddProdFieldChange()"
                class="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-800 rounded-xl px-3 py-2.5 text-sm font-semibold outline-none transition" />
              <datalist id="existingVendorsList"></datalist>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">產品名稱 <span class="text-rose-500">*</span></label>
              <input type="text" id="ap_name" placeholder="請輸入正式品名"
                oninput="APP.onAddProdFieldChange()"
                class="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-800 rounded-xl px-3 py-2.5 text-sm font-semibold outline-none transition" />
              <p id="ap_renameHint" class="hidden text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1.5 leading-relaxed">💡 改名會自動將原品名保留於「舊品名對照」以維持歷史效期與溫度紀錄，並自動更新《來貨排程V2》中的品名。</p>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">規格 <span class="text-slate-400 font-normal">選填</span></label>
                <input type="text" id="ap_spec" placeholder="例：箱/6桶"
                  class="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-800 rounded-xl px-3 py-2 text-sm font-semibold outline-none transition" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">單位 <span class="text-rose-500">*</span></label>
                <input type="text" id="ap_unit" list="commonUnitsList" placeholder="例：箱、斤、kg"
                  class="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-800 rounded-xl px-3 py-2 text-sm font-bold outline-none transition" />
              </div>
            </div>

            <div class="flex flex-wrap gap-1">
              ${COMMON_UNITS.slice(0, 10).map(u => `<button type="button" onclick="document.getElementById('ap_unit').value='${u}'" class="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 transition">${u}</button>`).join('')}
            </div>

            <label class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 cursor-pointer">
              <div>
                <div class="text-xs font-bold text-slate-800">⚖️ 預設啟用多箱秤重（斤）</div>
                <div class="text-[11px] text-slate-400">肉品或散裝斤重品項可開啟，收貨時自動展開秤重器</div>
              </div>
              <input type="checkbox" id="ap_isWeigh" class="w-4 h-4 accent-emerald-600" />
            </label>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">舊品名對照／搜尋別名 <span class="text-slate-400 font-normal">選填（逗號分隔）</span></label>
              <input type="text" id="ap_alias" placeholder="例如：原簡稱、常見別名（方便搜尋與對照歷史效期）"
                class="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-800 rounded-xl px-3 py-2 text-xs font-medium outline-none transition" />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">備註 <span class="text-slate-400 font-normal">選填</span></label>
              <input type="text" id="ap_note" placeholder="選填說明"
                class="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-800 rounded-xl px-3 py-2 text-xs font-medium outline-none transition" />
            </div>

            <label id="ap_syncRecordsWrap" class="hidden flex items-start gap-2 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2.5 cursor-pointer">
              <input type="checkbox" id="ap_syncRecords" class="w-4 h-4 mt-0.5 accent-sky-600 shrink-0" />
              <div>
                <div class="text-xs font-bold text-sky-950">同步更正《V2驗收紀錄》中的舊品名／廠商／公司</div>
                <div class="text-[11px] text-sky-800/80">勾選後會將歷史與當日驗收紀錄一併修正錯字（電子表單同步更新）</div>
              </div>
            </label>
          </div>
          <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
            <button type="button" id="ap_disableBtn" onclick="APP.disableEditingProductMaster()"
              class="hidden px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition">
              🚫 停用
            </button>
            <div class="flex items-center gap-2 ml-auto">
              <button type="button" onclick="APP.closeAddProductModal()" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700">取消</button>
              <button type="button" id="ap_saveBtn" onclick="APP.submitAddProductMaster()" class="px-4 py-2 rounded-xl text-xs font-extrabold bg-slate-900 hover:bg-slate-800 text-white shadow-xs transition">💾 寫入產品主檔</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 產品與廠商主檔管理彈窗 -->
      <div id="masterManagerModal" class="hidden fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 h-[88vh] sm:h-[82vh] flex flex-col overflow-hidden animate-fade">
          <div class="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
            <div class="min-w-0">
              <h3 class="text-sm font-extrabold">📋 產品與廠商主檔管理</h3>
              <p id="mmSummaryText" class="text-[11px] text-slate-300 truncate"></p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="APP.refreshMasterData()" title="重新讀取主檔" class="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold transition">↻</button>
              <button type="button" onclick="APP.openAddProductModal('manager')" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-extrabold transition">➕ 新增</button>
              <button type="button" onclick="APP.closeMasterManagerModal()" class="text-white/80 hover:text-white text-lg font-bold px-1.5">✕</button>
            </div>
          </div>

          <div class="p-3 border-b border-slate-200 space-y-2.5 bg-white shrink-0">
            <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 text-xs font-bold">
              <button type="button" id="mmTab-products" onclick="APP.setMasterManagerTab('products')" class="py-1.5 rounded-lg transition">📦 產品主檔 (<span id="mmProdTabCount" class="tabular-nums">0</span>)</button>
              <button type="button" id="mmTab-vendors" onclick="APP.setMasterManagerTab('vendors')" class="py-1.5 rounded-lg transition">🏢 廠商管理 (<span id="mmVendorTabCount" class="tabular-nums">0</span>)</button>
            </div>

            <div class="relative flex items-center">
              <input type="text" id="mmSearchInput" oninput="APP.renderMasterManagerList()" placeholder="搜尋品名、廠商、規格、別名..."
                class="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-800 rounded-xl pl-3 pr-8 py-2 text-xs font-bold outline-none transition" />
              <button type="button" id="mmSearchClearBtn" onclick="APP.clearMasterSearch()" class="hidden absolute right-2 text-slate-400 hover:text-slate-700 text-xs font-bold px-1">✕</button>
            </div>

            <div id="mmCompanyFilterBar" class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button type="button" onclick="APP.setMasterManagerCompany('ALL')" data-comp="ALL" class="mm-comp-btn shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border transition">全部</button>
              <button type="button" onclick="APP.setMasterManagerCompany('注春')" data-comp="注春" class="mm-comp-btn shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border transition">注春</button>
              <button type="button" onclick="APP.setMasterManagerCompany('春水堂')" data-comp="春水堂" class="mm-comp-btn shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border transition">春水堂</button>
              <button type="button" onclick="APP.setMasterManagerCompany('香山')" data-comp="香山" class="mm-comp-btn shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border transition">香山</button>
            </div>

            <div id="mmVendorFilterBanner" class="hidden bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5 flex items-center justify-between text-xs text-amber-950">
              <span>目前篩選廠商：<strong id="mmVendorFilterLabel"></strong></span>
              <button type="button" onclick="APP.clearMasterVendorFilter()" class="text-[11px] font-bold bg-white border border-amber-300 px-2 py-0.5 rounded-lg hover:bg-amber-100">✕ 清除</button>
            </div>
          </div>

          <div id="mmListContainer" class="flex-1 overflow-y-auto p-3 space-y-2 bg-slate-50/50"></div>
        </div>
      </div>

      <!-- 批次修改廠商名稱彈窗 -->
      <div id="renameVendorModal" class="hidden fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[60] flex items-end sm:items-center justify-center p-2 sm:p-4">
        <div class="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-fade">
          <div class="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <div>
              <h3 class="text-sm font-extrabold">🏢 批次修改廠商名稱</h3>
              <p class="text-[11px] text-slate-300">將一次把該廠商名下所有產品同步更新為新名稱</p>
            </div>
            <button type="button" onclick="APP.closeRenameVendorModal()" class="text-white/80 hover:text-white text-lg font-bold px-2">✕</button>
          </div>
          <div class="p-4 space-y-3">
            <div id="rv_origInfo" class="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700"></div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">修改為新廠商名稱 <span class="text-rose-500">*</span></label>
              <input type="text" id="rv_newVendor" oninput="APP.onRenameVendorInput()" placeholder="請輸入正確的廠商簡稱"
                class="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-800 rounded-xl px-3 py-2.5 text-sm font-bold outline-none transition" />
              <p id="rv_mergeHint" class="hidden text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1.5">ℹ️ 「主檔」已有同名廠商，儲存後將把這些產品一併合併歸入該廠商。</p>
            </div>
            <label class="flex items-start gap-2 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2.5 cursor-pointer">
              <input type="checkbox" id="rv_syncRecords" checked class="w-4 h-4 mt-0.5 accent-sky-600 shrink-0" />
              <div>
                <div class="text-xs font-bold text-sky-950">同時更正《V2驗收紀錄》中的舊廠商名稱</div>
                <div class="text-[11px] text-sky-800/80">讓電子表單與歷史紀錄一併修正錯字，不影響簽名與數量</div>
              </div>
            </label>
          </div>
          <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
            <button type="button" onclick="APP.closeRenameVendorModal()" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700">取消</button>
            <button type="button" id="rv_saveBtn" onclick="APP.submitRenameVendorMaster()" class="px-4 py-2 rounded-xl text-xs font-extrabold bg-slate-900 hover:bg-slate-800 text-white shadow-xs transition">💾 確認批次修改</button>
          </div>
        </div>
      </div>

      <!-- 全廠共用快選設定彈窗 -->
      <div id="quickPickModal" class="hidden fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-2 sm:p-4">
        <div class="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 max-h-[88vh] flex flex-col overflow-hidden animate-fade">
          <div class="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <div>
              <h3 class="text-sm font-extrabold">⚙️ 全廠共用快選品項</h3>
              <p class="text-[11px] text-slate-300">儲存後同步至《系統設定》，備貨與衛管共用</p>
            </div>
            <button type="button" onclick="APP.closeQuickPickModal()" class="text-white/80 hover:text-white text-lg font-bold px-2">✕</button>
          </div>
          <div class="p-4 space-y-3 overflow-y-auto flex-1">
            <label class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 cursor-pointer">
              <div>
                <div class="text-xs font-extrabold text-slate-800">✨ 智慧依收貨頻率排序</div>
                <div class="text-[11px] text-slate-500">依近 45 天收貨頻率自動將最常用項排最前</div>
              </div>
              <input type="checkbox" id="qpSmartToggle" class="w-4 h-4 accent-slate-900" />
            </label>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold text-slate-700">目前快選（<span id="qpCountText">0</span> 項）</span>
                <button type="button" onclick="APP.applyFrequentQuickPicks()" class="text-[11px] font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-lg">🔥 帶入高頻 Top 9</button>
              </div>
              <div id="qpCurrentList" class="flex flex-wrap gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-2.5 min-h-[44px]"></div>
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs font-bold text-slate-700">從主檔搜尋或自訂加入</label>
              <div class="flex items-center gap-1.5">
                <input type="text" id="qpSearchInput" oninput="APP.renderQuickPickCandidates()" placeholder="搜尋品名或廠商..."
                  class="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-slate-800" />
                <button type="button" onclick="APP.addCustomQuickPick()" class="shrink-0 bg-slate-900 text-white text-xs font-bold px-3 py-2 rounded-xl">＋ 加入</button>
              </div>
              <div id="qpCandidateList" class="max-h-44 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white"></div>
            </div>
          </div>
          <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
            <button type="button" onclick="APP.closeQuickPickModal()" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700">取消</button>
            <button type="button" id="qpSaveBtn" onclick="APP.saveQuickPickModal()" class="px-4 py-2 rounded-xl text-xs font-extrabold bg-slate-900 hover:bg-slate-800 text-white shadow-xs">💾 儲存設定</button>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== 初始化流程 ====================
  async function startAppWithKey(key) {
    accessKey = key;
    document.getElementById('lockScreen').classList.add('hidden');
    document.getElementById('appRoot').classList.remove('hidden');

    initSignatureCanvas();

    const savedRole = localStorage.getItem(STORAGE_ROLE);
    if (ENTRY_MODE === 'prep') currentRole = 'prep';
    else if (ENTRY_MODE === 'qc') currentRole = 'qc';
    else if (savedRole === 'qc' || savedRole === 'prep') currentRole = savedRole;

    // 1. 先從本機快取秒開渲染（0ms 無白屏）
    const cached = loadLocalCache();
    let hasCachedToday = false;
    const liveToday = DOMAIN.getTodayISO();
    if (cached && cached.bootstrap) {
      dataVersion = cached.version || '';
      BOOT = Object.assign({}, BOOT, cached.bootstrap, { todayStr: liveToday });
      hydrateBootStaffSignatures();
      HISTORY_MAP = cached.historyMap || {};
      if (cached.daily && cached.daily.date === liveToday) {
        DAILY = cached.daily;
        hasCachedToday = true;
      }
      currentDate = liveToday;
      applyBootstrapToDom();
      applyInitialTabAndRole();
      refreshAllViews();
    } else {
      BOOT.todayStr = liveToday;
      currentDate = liveToday;
      document.getElementById('datePicker').value = currentDate;
      document.getElementById('pdfStartDate').value = currentDate.slice(0, 7) + '-01';
      document.getElementById('pdfEndDate').value = currentDate;
      applyInitialTabAndRole();
    }

    // 2. 背景／預抓同步最新資料包
    setSyncIndicator('syncing', hasCachedToday ? '更新中...' : '讀取中...');
    try {
      let bundle = null;
      const pre = window.__receivingPrefetch;
      if (pre && pre.key === key && pre.promise) {
        window.__receivingPrefetch = null;
        try {
          const resp = await Promise.race([
            pre.promise,
            new Promise((_, reject) => setTimeout(() => reject(new Error('prefetch_timeout')), 5500))
          ]);
          if (resp && resp.ok) {
            const parsed = await resp.json();
            if (parsed && parsed.code === 'AUTH_FAILED') {
              handleAuthFailure(parsed.error || '暗號錯誤，請重新輸入！');
              return;
            }
            if (parsed && parsed.ok !== false) bundle = parsed;
          }
        } catch (_) {}
      }

      if (!bundle) {
        bundle = await API.get('getInitBundle', {
          date: currentDate,
          clientVersion: hasCachedToday ? dataVersion : '',
          clientDate: hasCachedToday ? DAILY.date : ''
        }, 22000, 2);
      }

      silentFailCount = 0;
      if (bundle.notModified) {
        lastSyncAt = Date.now();
        setSyncIndicator('ok');
      } else {
        applyInitBundle(bundle);
      }
    } catch (err) {
      if (err && err.code === 'AUTH_FAILED') return;
      setSyncIndicator('error', '同步失敗', err && err.message);
      showToast('連線同步失敗：' + err.message);
    }
  }

  function hydrateBootStaffSignatures() {
    const sigs = BOOT.staffSignatures || {};
    ['prep', 'qc'].forEach(role => {
      if (BOOT.staff && Array.isArray(BOOT.staff[role])) {
        BOOT.staff[role] = BOOT.staff[role].map(u => Object.assign({}, u, {
          sigDataUrl: u.sigDataUrl || sigs[u.name] || ''
        }));
      }
    });
  }

  function applyDailyPayload(res) {
    if (!res) return;
    DAILY = {
      date: res.date || currentDate,
      schedule: res.schedule || [],
      upcomingSchedule: res.upcomingSchedule || [],
      overdueSchedule: res.overdueSchedule || [],
      records: res.records || [],
      pendingQcQueue: res.pendingQcQueue || [],
      pendingPrepQueue: res.pendingPrepQueue || [],
      changeRequests: res.changeRequests || []
    };
    if (res.version) dataVersion = res.version;
    silentFailCount = 0;
    lastSyncAt = Date.now();
    saveLocalCache();
    refreshAllViews();
    const pInp = document.getElementById('p_product');
    if (pInp && pInp.value.trim() && !prepEditingId) {
      syncAutoMoveForProduct(pInp.value.trim());
    }
    setSyncIndicator('ok');
  }

  function applyInitBundle(bundle) {
    if (bundle.version) dataVersion = bundle.version;
    if (bundle.bootstrap) {
      BOOT = Object.assign({
        quickPicks: DEFAULT_QUICK_PICKS.slice(),
        quickPicksSmart: true,
        frequentProducts: [],
        lineWorksStatus: { enabled: false, configured: false, events: [] }
      }, bundle.bootstrap);
      hydrateBootStaffSignatures();
    }
    if (bundle.historyMap) HISTORY_MAP = bundle.historyMap;
    if (bundle.daily) {
      DAILY = Object.assign({
        date: currentDate,
        schedule: [],
        upcomingSchedule: [],
        overdueSchedule: [],
        records: [],
        pendingQcQueue: [],
        pendingPrepQueue: [],
        changeRequests: []
      }, bundle.daily);
      if (DAILY.date) currentDate = DAILY.date;
    }
    lastSyncAt = Date.now();
    saveLocalCache();
    applyBootstrapToDom();
    populateUserDropdown();

    // 衛管端若剛打開且有備貨待抽驗，預設切到待抽驗子分頁
    if (!qcSubTabUserPicked) {
      qcSubTab = (DAILY.pendingQcQueue && DAILY.pendingQcQueue.length > 0) ? 'handoff' : 'schedule';
    }
    refreshAllViews();
    setSyncIndicator('ok');
  }

  function updateMasterCountBadges() {
    const mc = document.getElementById('masterCountText');
    if (mc) mc.textContent = String((BOOT.products || []).length);
    const vc = document.getElementById('vendorCountText');
    if (vc) vc.textContent = String(getUniqueVendors().length);
  }

  function applyBootstrapToDom() {
    document.getElementById('datePicker').value = currentDate;
    if (!document.getElementById('pdfStartDate').value) {
      document.getElementById('pdfStartDate').value = currentDate.slice(0, 7) + '-01';
    }
    if (!document.getElementById('pdfEndDate').value) {
      document.getElementById('pdfEndDate').value = currentDate;
    }
    document.getElementById('maintSchedDays').textContent = (BOOT.maintenance && BOOT.maintenance.scheduleRetentionDays) || 30;
    document.getElementById('maintRecDays').textContent = (BOOT.maintenance && BOOT.maintenance.recordRetentionDays) || 730;
    updateMasterCountBadges();
    renderQuickPickChips('prep');
    renderQuickPickChips('qc');
    selectNewCompany('prep', prepNewCompany);
    selectNewCompany('qc', qcNewCompany);
    refreshVendorDatalist();
  }

  function applyInitialTabAndRole() {
    if (ENTRY_MODE === 'prep') {
      currentRole = 'prep';
      switchTab('prep');
    } else if (ENTRY_MODE === 'qc') {
      currentRole = 'qc';
      switchTab('qc');
    } else {
      switchTab(currentRole === 'qc' ? 'qc' : 'prep');
    }
  }

  async function loadDaily(opts = {}) {
    const showNotice = Boolean(opts.showNotice);
    const force = Boolean(opts.force);
    const nocache = Boolean(opts.nocache || force);

    if (isSyncInFlight) {
      if (force) pendingForceReload = true;
      return;
    }
    isSyncInFlight = true;
    setSyncIndicator('syncing', showNotice ? '同步中...' : '更新中...');
    try {
      const res = await API.get('getDailyData', {
        date: currentDate,
        nocache: nocache ? '1' : ''
      }, 18000, showNotice || force ? 2 : 1);
      applyDailyPayload(res);
      if (showNotice) showToast('✅ 已同步最新試算表資料');
    } catch (err) {
      if (err && err.code === 'AUTH_FAILED') return;
      if (showNotice || force) {
        setSyncIndicator('error', '同步失敗', err && err.message);
        if (showNotice) showToast('同步失敗：' + err.message);
      } else {
        silentFailCount += 1;
        if (silentFailCount >= 2 || !lastSyncAt) {
          setSyncIndicator('error', '同步失敗', err && err.message);
        } else {
          setSyncIndicator('ok', '同步 ' + DOMAIN.formatHHMM(new Date(lastSyncAt)), '背景更新遇暫時波動，下次將自動重試');
        }
      }
    } finally {
      isSyncInFlight = false;
      if (pendingForceReload) {
        pendingForceReload = false;
        loadDaily({ force: true, nocache: true });
      }
    }
  }

  function autoSilentSync() {
    if (!accessKey || document.visibilityState !== 'visible' || isSyncInFlight) return;
    if (prepEditingId || qcTargetId || isPrepSubmitting || isQcSubmitting) return;
    if (activeTab === 'settings' || activeTab === 'pdf') return;
    const pProd = document.getElementById('p_product');
    const pQty = document.getElementById('p_qty');
    const qProd = document.getElementById('q_product');
    const qBatch = document.getElementById('q_batch');
    if (activeTab === 'prep' && ((pProd && pProd.value.trim()) || (pQty && pQty.value.trim()))) return;
    if (activeTab === 'qc' && ((qProd && qProd.value.trim()) || (qBatch && qBatch.value.trim()))) return;
    loadDaily({ showNotice: false, nocache: false });
  }

  // ==================== 角色、人員與分頁 ====================
  function switchRole(role) {
    if (ENTRY_MODE === 'prep' && role !== 'prep') return;
    if (ENTRY_MODE === 'qc' && role !== 'qc') return;
    currentRole = role;
    localStorage.setItem(STORAGE_ROLE, role);
    applyRoleUI(role);
  }

  function applyRoleUI(role) {
    const pill = document.getElementById('rolePill');
    if (pill) {
      pill.textContent = role === 'prep' ? '備貨組' : '衛管組';
      pill.className = role === 'prep'
        ? 'hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900'
        : 'hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-100 text-sky-900';
    }
    const setPrep = document.getElementById('setRole-prep');
    const setQc = document.getElementById('setRole-qc');
    if (setPrep && setQc) {
      setPrep.className = role === 'prep'
        ? 'px-2 py-1 rounded-lg text-[11px] font-bold bg-amber-500 text-slate-950 border border-amber-600'
        : 'px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200';
      setQc.className = role === 'qc'
        ? 'px-2 py-1 rounded-lg text-[11px] font-bold bg-sky-600 text-white border border-sky-700'
        : 'px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200';
    }
    populateUserDropdown();
    renderSettingsTab();
  }

  function populateUserDropdown() {
    const sel = document.getElementById('userSelect');
    if (!sel) return;
    const list = (BOOT.staff && BOOT.staff[currentRole]) || [];
    sel.innerHTML = list.map(u => `<option value="${DOMAIN.escapeAttr(u.name)}">${DOMAIN.escapeHtml(u.name)}</option>`).join('');
    const savedName = localStorage.getItem(STORAGE_USER_PREFIX + currentRole);
    const matched = list.find(u => u.name === savedName) || list[0] || { name: '', sigDataUrl: '' };
    if (matched.name) sel.value = matched.name;
    currentUser = matched;
  }

  function onUserChanged() {
    const sel = document.getElementById('userSelect');
    const list = (BOOT.staff && BOOT.staff[currentRole]) || [];
    currentUser = list.find(u => u.name === sel.value) || list[0] || { name: '', sigDataUrl: '' };
    if (currentUser && currentUser.name) {
      localStorage.setItem(STORAGE_USER_PREFIX + currentRole, currentUser.name);
    }
    renderSettingsTab();
  }

  function getRememberedStaff(role) {
    const list = (BOOT.staff && BOOT.staff[role]) || [];
    if (currentRole === role && currentUser && currentUser.name) return currentUser;
    if (currentRole === role) {
      const sel = document.getElementById('userSelect');
      if (sel && sel.value) {
        return list.find(u => u.name === sel.value) || { name: sel.value, sigDataUrl: '' };
      }
    }
    const saved = localStorage.getItem(STORAGE_USER_PREFIX + role);
    if (saved) return list.find(u => u.name === saved) || { name: saved, sigDataUrl: '' };
    return list[0] || { name: '', sigDataUrl: '' };
  }

  function renderSigThumbnail(name, dataUrl, fallbackText) {
    if (dataUrl && dataUrl.startsWith('data:image/')) {
      return `<img src="${dataUrl}" alt="${DOMAIN.escapeAttr(name)}" class="h-6 max-w-[66px] object-contain" />`;
    }
    return `<span class="text-[11px] font-bold text-slate-400">${DOMAIN.escapeHtml(fallbackText || name || '未設定')}</span>`;
  }

  function getStaffSigHtml(name) {
    if (!name) return '';
    const all = ((BOOT.staff && BOOT.staff.prep) || []).concat((BOOT.staff && BOOT.staff.qc) || []);
    const found = all.find(s => s.name === name);
    const sigUrl = (found && found.sigDataUrl) || (BOOT.staffSignatures && BOOT.staffSignatures[name]) || '';
    if (sigUrl && sigUrl.startsWith('data:image/')) {
      return `<img src="${sigUrl}" alt="${DOMAIN.escapeAttr(name)}" class="sig-img-cell" />`;
    }
    return `<span style="font-weight:700;font-size:11px;">${DOMAIN.escapeHtml(name)}</span>`;
  }

  function switchTab(tabName) {
    if (ENTRY_MODE === 'prep' && (tabName === 'qc' || tabName === 'pdf')) tabName = 'prep';
    if (ENTRY_MODE === 'qc' && tabName === 'prep') tabName = 'qc';

    activeTab = tabName;
    ['prep', 'qc', 'pdf', 'settings'].forEach(t => {
      const panel = document.getElementById('panel-' + t);
      if (panel) panel.classList.toggle('hidden', t !== tabName);
      const btn = document.getElementById('tab-' + t);
      if (btn) {
        btn.className = t === tabName
          ? 'tab-btn py-2.5 text-xs font-bold border-b-2 border-[#181c18] text-[#181c18] transition flex items-center justify-center gap-1.5'
          : 'tab-btn py-2.5 text-xs font-semibold border-b-2 border-transparent text-[#5f665f] hover:text-[#181c18] transition flex items-center justify-center gap-1.5';
      }
    });

    const dateBar = document.getElementById('dateBarWrap');
    if (dateBar) dateBar.classList.toggle('hidden', tabName === 'settings');

    const prepBar = document.getElementById('prepStickyBar');
    const qcBar = document.getElementById('qcStickyBar');
    if (prepBar) prepBar.classList.toggle('hidden', tabName !== 'prep');
    if (qcBar) qcBar.classList.toggle('hidden', tabName !== 'qc');

    if (tabName === 'prep') {
      currentRole = 'prep';
      applyRoleUI('prep');
    } else if (tabName === 'qc' || tabName === 'pdf') {
      currentRole = 'qc';
      applyRoleUI('qc');
    } else {
      applyRoleUI(currentRole);
    }

    if (tabName === 'pdf') {
      updatePdfControlsUI();
      renderPdfPreview();
    }
    if (tabName === 'settings') renderSettingsTab();
  }

  function goToday() {
    currentDate = DOMAIN.getTodayISO();
    BOOT.todayStr = currentDate;
    document.getElementById('datePicker').value = currentDate;
    onDateChanged();
  }

  function shiftDate(delta) {
    currentDate = DOMAIN.shiftISO(currentDate, delta);
    document.getElementById('datePicker').value = currentDate;
    onDateChanged();
  }

  function onDateChanged() {
    currentDate = document.getElementById('datePicker').value || DOMAIN.getTodayISO();
    loadDaily({ showNotice: false, force: true, nocache: false });
    if (activeTab === 'pdf') renderPdfPreview();
  }

  function refreshAllViews() {
    renderPrepTab();
    renderQcTab();
    renderQuickPickChips('prep');
    renderQuickPickChips('qc');
    renderSettingsTab();
    if (activeTab === 'pdf') renderPdfPreview();
  }

  // ==================== 共用元件：公司標籤、主檔查找、快選 ====================
  function getCompanyBadgeHtml(comp) {
    if (!comp) return '';
    if (comp === '注春') return '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">注春</span>';
    if (comp === '春水堂') return '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-sky-100 text-sky-800">春水堂</span>';
    if (comp === '香山') return '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900">香山</span>';
    return `<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">${DOMAIN.escapeHtml(comp)}</span>`;
  }

  function findMasterProduct(name) {
    const clean = String(name || '').trim();
    if (!clean) return null;
    return (BOOT.products || []).find(p => p.name === clean) || null;
  }

  function getEffectiveQuickPicks() {
    const base = (Array.isArray(BOOT.quickPicks) && BOOT.quickPicks.length > 0) ? BOOT.quickPicks.slice() : DEFAULT_QUICK_PICKS.slice();
    if (!BOOT.quickPicksSmart) return base;
    const freqMap = {};
    (BOOT.frequentProducts || []).forEach(f => { freqMap[f.name] = f.count || 0; });
    return base.sort((a, b) => (freqMap[b] || 0) - (freqMap[a] || 0));
  }

  function renderQuickPickChips(side) {
    const wrap = document.getElementById(side === 'prep' ? 'p_quickPicksWrap' : 'q_quickPicksWrap');
    if (!wrap) return;
    const items = getEffectiveQuickPicks();
    if (items.length === 0) {
      wrap.innerHTML = '<span class="text-xs text-[#5f665f]">尚未設定快選</span>';
      return;
    }
    wrap.innerHTML = items.map(name => `
      <button type="button" onclick="APP.pickExtraProduct('${side}','${DOMAIN.escapeAttr(name)}')"
        class="shrink-0 bg-[#f2f3ef] hover:bg-[#e5e8e1] text-[#181c18] border border-[#e2e5de] px-2.5 py-1 rounded-md text-xs font-medium transition whitespace-nowrap">
        ${DOMAIN.escapeHtml(name)}
      </button>
    `).join('');
  }

  function pickExtraProduct(side, name) {
    if (side === 'prep') {
      const relay = (DAILY.pendingPrepQueue || []).find(r => r.date === currentDate && r.product === name);
      if (relay) { loadPrepRelay(relay.id); return; }
      pickPrepScheduleItem(name, '');
    } else {
      const relay = (DAILY.pendingQcQueue || []).find(r => r.date === currentDate && r.product === name);
      if (relay) { loadQcHandoff(relay.id); return; }
      pickQcScheduleItem(name, '');
    }
  }

  let inputDebounceTimer = null;
  function onProductInput(side) {
    const isPrep = side === 'prep';
    const inputEl = document.getElementById(isPrep ? 'p_product' : 'q_product');
    const dd = document.getElementById(isPrep ? 'p_acDropdown' : 'q_acDropdown');
    const kw = inputEl.value.trim();

    clearTimeout(inputDebounceTimer);
    inputDebounceTimer = setTimeout(() => {
      if (isPrep) applyPrepProductMeta(kw, null);
      else applyQcProductMeta(kw);
    }, 90);

    const low = kw.toLowerCase();
    const list = kw
      ? (BOOT.products || []).filter(p =>
          p.name.toLowerCase().includes(low) ||
          (p.vendor && p.vendor.toLowerCase().includes(low)) ||
          (p.alias && p.alias.toLowerCase().includes(low))
        )
      : (BOOT.products || []).slice(0, 20);

    if (list.length === 0) {
      dd.classList.add('hidden');
      return;
    }
    let schedHintMap = null;
    if (isPrep) {
      schedHintMap = {};
      (DAILY.schedule || []).forEach(s => {
        if (!s.product || schedHintMap[s.product]) return;
        schedHintMap[s.product] = '<span class="shrink-0 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded">今日排程</span>';
      });
      (DAILY.overdueSchedule || []).forEach(s => {
        if (!s.product || schedHintMap[s.product]) return;
        const qtyTag = s.orderQty ? ` ${s.orderQty}${s.unit || ''}` : '';
        schedHintMap[s.product] = `<span class="shrink-0 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded tabular-nums">${s.date.slice(5).replace('-', '/')} 逾期${DOMAIN.escapeHtml(qtyTag)}</span>`;
      });
      (DAILY.upcomingSchedule || []).forEach(s => {
        if (!s.product || schedHintMap[s.product]) return;
        const qtyTag = s.orderQty ? ` ${s.orderQty}${s.unit || ''}` : '';
        schedHintMap[s.product] = `<span class="shrink-0 text-[11px] font-medium bg-[#f2f3ef] text-[#5f665f] border border-[#cfd4ca] px-1.5 py-0.5 rounded tabular-nums">${s.date.slice(5).replace('-', '/')} 排程${DOMAIN.escapeHtml(qtyTag)}</span>`;
      });
    }

    dd.innerHTML = list.slice(0, 35).map(p => {
      const esc = DOMAIN.escapeAttr(p.name);
      const fn = isPrep ? `APP.pickPrepScheduleItem('${esc}','')` : `APP.pickQcScheduleItem('${esc}','')`;
      const schedBadge = (schedHintMap && schedHintMap[p.name]) || '';
      const hist = !isPrep ? getCachedProductHistory(p.name) : null;
      const isTemp = !isPrep && ((hist && hist.hasTempHistory) || TEMP_HINT_PRODUCTS.has(p.name));
      const leadIcon = isPrep
        ? (p.isWeigh ? `<span class="text-emerald-800 mr-1">${ICONS.scale}</span>` : '')
        : (isTemp ? `<span class="text-cyan-700 mr-1">${ICONS.thermometer}</span>` : '');
      return `<div onclick="${fn}" class="px-3 py-2.5 hover:bg-[#f7f8f5] cursor-pointer flex items-center justify-between gap-2 text-xs">
        <div class="min-w-0">
          <div class="font-bold text-[#181c18] truncate flex items-center">${leadIcon}<span class="truncate">${DOMAIN.escapeHtml(p.name)}</span></div>
          <div class="text-[11px] text-[#5f665f] truncate">${DOMAIN.escapeHtml(p.vendor)}${p.spec ? ' · ' + DOMAIN.escapeHtml(p.spec) : ''} · ${DOMAIN.escapeHtml(p.unit)}</div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${schedBadge}
          ${getCompanyBadgeHtml(p.company)}
        </div>
      </div>`;
    }).join('');
    dd.classList.remove('hidden');
  }

  function selectNewCompany(side, comp) {
    if (side === 'prep') {
      prepNewCompany = comp;
      const prod = document.getElementById('p_product');
      if (prod && prod.value.trim() && !findMasterProduct(prod.value.trim())) {
        document.getElementById('prepCompanyBadge').innerHTML = getCompanyBadgeHtml(comp);
      }
      document.querySelectorAll('.p-new-comp-btn').forEach(b => {
        const active = b.textContent.trim() === comp;
        b.className = active
          ? 'p-new-comp-btn py-1 rounded-lg text-xs font-extrabold border-2 border-slate-900 bg-slate-900 text-white transition'
          : 'p-new-comp-btn py-1 rounded-lg text-xs font-bold border border-amber-300 bg-white text-slate-700 transition';
      });
    } else {
      qcNewCompany = comp;
      const prod = document.getElementById('q_product');
      if (prod && prod.value.trim() && !findMasterProduct(prod.value.trim())) {
        document.getElementById('qcCompanyBadge').innerHTML = getCompanyBadgeHtml(comp);
      }
      document.querySelectorAll('.q-new-comp-btn').forEach(b => {
        const active = b.textContent.trim() === comp;
        b.className = active
          ? 'q-new-comp-btn py-1 rounded-lg text-xs font-extrabold border-2 border-slate-900 bg-slate-900 text-white transition'
          : 'q-new-comp-btn py-1 rounded-lg text-xs font-bold border border-amber-300 bg-white text-slate-700 transition';
      });
    }
  }

  // ==================== 分頁 1：備貨收貨邏輯 ====================
  function setUnitValue(side, val) {
    const clean = String(val || '件').trim() || '件';
    const inp = document.getElementById(side === 'prep' ? 'p_unit' : 'q_unit');
    const lbl = document.getElementById(side === 'prep' ? 'p_unitLabel' : 'q_unitLabel');
    if (inp) inp.value = clean;
    if (lbl) lbl.textContent = clean;
    if (side === 'prep') updatePrepQtyDiffHint();
  }

  function toggleUnitPopover(side) {
    const pop = document.getElementById(side === 'prep' ? 'p_unitPopover' : 'q_unitPopover');
    const other = document.getElementById(side === 'prep' ? 'q_unitPopover' : 'p_unitPopover');
    if (other) other.classList.add('hidden');
    if (pop) pop.classList.toggle('hidden');
  }

  function chooseUnit(side, u) {
    setUnitValue(side, u);
    const pop = document.getElementById(side === 'prep' ? 'p_unitPopover' : 'q_unitPopover');
    if (pop) pop.classList.add('hidden');
  }

  function applyCustomUnit(side) {
    const inp = document.getElementById(side === 'prep' ? 'p_unitCustomInput' : 'q_unitCustomInput');
    const v = inp ? inp.value.trim() : '';
    if (!v) return;
    setUnitValue(side, v);
    inp.value = '';
    const pop = document.getElementById(side === 'prep' ? 'p_unitPopover' : 'q_unitPopover');
    if (pop) pop.classList.add('hidden');
  }

  function renderCompactChipList(itemsHtmlArr, expanded, toggleFnName) {
    if (itemsHtmlArr.length === 0) return '';
    if (itemsHtmlArr.length <= 5) {
      return `<div class="flex flex-wrap gap-1.5">${itemsHtmlArr.join('')}</div>`;
    }
    if (expanded) {
      return `<div class="space-y-1.5">
        <div class="flex items-center justify-between text-xs text-[#5f665f]">
          <span>共 ${itemsHtmlArr.length} 項（已展開）</span>
          <button type="button" onclick="${toggleFnName}" class="font-semibold text-[#181c18] hover:underline">收合橫滑</button>
        </div>
        <div class="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-0.5">${itemsHtmlArr.join('')}</div>
      </div>`;
    }
    return `<div class="space-y-1.5">
      <div class="flex items-center justify-between text-xs text-[#5f665f]">
        <span>左右滑動挑選（共 ${itemsHtmlArr.length} 項）</span>
        <button type="button" onclick="${toggleFnName}" class="font-semibold text-[#181c18] bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] px-2 py-0.5 rounded-md transition">展開全部</button>
      </div>
      <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">${itemsHtmlArr.join('')}</div>
    </div>`;
  }

  function detectRelayArrivalMatch(rec) {
    if (!rec || !rec.product) return null;
    const inToday = (DAILY.schedule || []).some(s => s.product === rec.product && s.date === rec.date);
    if (inToday) return null;
    // 只針對「過去 7 天確定已逾期」自動補銷，不預先銷掉未來排程
    const lateMatch = (DAILY.overdueSchedule || []).find(s => s.product === rec.product);
    if (lateMatch) return { mode: 'late', origDate: lateMatch.date, orderQty: lateMatch.orderQty, unit: lateMatch.unit };
    return null;
  }

  function getRecentPriorReceivedDate(product, refDate) {
    const clean = String(product || '').trim();
    const targetDate = refDate || currentDate || DOMAIN.getTodayISO();
    if (!clean || !targetDate) return '';
    const hist = getCachedProductHistory(clean, targetDate);
    if (!hist || !hist.latestDate) return '';
    const minDate = DOMAIN.shiftISO(targetDate, -7);
    if (hist.latestDate >= minDate && hist.latestDate < targetDate) {
      return hist.latestDate;
    }
    return '';
  }

  function togglePrepChipsExpand() {
    prepChipsExpanded = !prepChipsExpanded;
    renderPrepTab();
  }

  function toggleQcChipsExpand() {
    qcChipsExpanded = !qcChipsExpanded;
    renderQcTab();
  }

  function setPrepSubTab(sub) {
    prepSubTab = sub;
    renderPrepTab();
  }

  function renderPrepTab() {
    const sched = DAILY.schedule || [];
    const upcoming = DAILY.upcomingSchedule || [];
    const overdue = DAILY.overdueSchedule || [];
    const dayRecs = DAILY.records || [];
    const prepRelayQueue = DAILY.pendingPrepQueue || [];

    const isPrepDone = r => Boolean(r.prepSigner || r.prepTime || r.status === '未到貨' || r.status === '待衛管驗收');
    const prepDoneMap = {};
    dayRecs.forEach(r => { if (isPrepDone(r)) prepDoneMap[r.product] = true; });
    const todayRelaySet = {};
    prepRelayQueue.forEach(r => { if (r.date === currentDate) todayRelaySet[r.product] = true; });

    const pendingSched = sched.filter(s => !prepDoneMap[s.product] && !todayRelaySet[s.product]);
    const prepRecs = dayRecs.filter(isPrepDone);
    const totalSched = sched.length;
    const doneSchedCount = sched.filter(s => prepDoneMap[s.product]).length;
    const pct = totalSched > 0 ? Math.round((doneSchedCount / totalSched) * 100) : 0;

    document.getElementById('prepProgressTitle').textContent = `${currentDate.slice(5).replace('-', '/')} 收貨進度`;
    document.getElementById('prepProgressText').textContent = `${doneSchedCount} / ${totalSched} 項 (${pct}%)`;
    document.getElementById('prepProgressBar').style.width = pct + '%';

    const tabBadge = document.getElementById('prepTabBadge');
    if (tabBadge) {
      tabBadge.textContent = String(prepRelayQueue.length);
      tabBadge.classList.toggle('hidden', prepRelayQueue.length === 0);
    }

    document.getElementById('pCntPending').textContent = String(pendingSched.length);
    document.getElementById('pCntRelay').textContent = String(prepRelayQueue.length);
    document.getElementById('pCntDone').textContent = String(prepRecs.length);
    document.getElementById('pCntOther').textContent = String(overdue.length + upcoming.length);
    document.getElementById('pOverdueDot').classList.toggle('hidden', overdue.length === 0);

    const shortcut = document.getElementById('prepRelayShortcut');
    if (prepRelayQueue.length > 0 && prepSubTab !== 'relay') {
      shortcut.classList.remove('hidden');
      document.getElementById('prepRelayShortcutText').textContent = `衛管已先抽驗 ${prepRelayQueue.length} 筆，待補收貨數量`;
    } else {
      shortcut.classList.add('hidden');
    }

    ['pending', 'relay', 'done', 'other'].forEach(k => {
      const btn = document.getElementById('psub-' + k);
      if (!btn) return;
      const isActive = prepSubTab === k;
      btn.className = isActive
        ? 'psub-btn py-2 border-b-2 border-[#181c18] text-[#181c18] font-bold transition truncate relative'
        : 'psub-btn py-2 border-b-2 border-transparent text-[#5f665f] hover:text-[#181c18] font-semibold transition truncate relative';
    });

    const body = document.getElementById('prepQueueBody');
    if (prepSubTab === 'pending') {
      if (pendingSched.length === 0) {
        body.innerHTML = `<div class="text-xs text-[#5f665f] text-center py-2">${totalSched > 0 ? '本日排程已全數收貨或進入接力' : '本日無預排清單，請從下方輸入或點選快選'}</div>`;
      } else {
        const chips = pendingSched.map(s => {
          const qtyTag = s.orderQty ? `${s.orderQty}${s.unit}` : '';
          const priorDate = getRecentPriorReceivedDate(s.product, currentDate);
          const priorTag = priorDate
            ? ` <span class="text-[11px] text-amber-700 font-bold">· ${priorDate.slice(5).replace('-', '/')}曾收</span>`
            : '';
          const weighIcon = s.isWeigh ? `<span class="text-emerald-800">${ICONS.scale}</span>` : '';
          return `<button type="button" onclick="APP.pickPrepScheduleItem('${DOMAIN.escapeAttr(s.product)}','${DOMAIN.escapeAttr(s.orderQty)}')"
            class="shrink-0 bg-[#f7f8f5] hover:bg-[#ebede8] text-[#181c18] border border-[#cfd4ca] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition">
            ${weighIcon}<span>${DOMAIN.escapeHtml(s.product)}</span>${qtyTag ? ` <span class="text-[11px] text-[#5f665f] font-semibold tabular-nums">${DOMAIN.escapeHtml(qtyTag)}</span>` : ''}${priorTag}
          </button>`;
        });
        body.innerHTML = renderCompactChipList(chips, prepChipsExpanded, 'APP.togglePrepChipsExpand()');
      }
    } else if (prepSubTab === 'relay') {
      if (prepRelayQueue.length === 0) {
        body.innerHTML = '<div class="text-xs text-[#5f665f] text-center py-2">目前沒有衛管先驗待補數量的品項</div>';
      } else {
        body.innerHTML = `<div class="flex flex-wrap gap-1.5">${prepRelayQueue.map(r => {
          const match = detectRelayArrivalMatch(r);
          const autoTag = match
            ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-bold">補原${match.origDate.slice(5).replace('-', '/')}</span>`
            : '';
          return `<button type="button" onclick="APP.loadPrepRelay('${DOMAIN.escapeAttr(r.id)}')"
            class="shrink-0 bg-[#f7f8f5] hover:bg-[#ebede8] text-[#181c18] border border-[#cfd4ca] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition">
            <span class="w-1.5 h-1.5 rounded-full bg-cyan-700"></span>
            <span>${DOMAIN.escapeHtml(r.product)}</span>${autoTag}
            <span class="text-[11px] text-[#5f665f] font-medium">(${r.date.slice(5)} · ${DOMAIN.escapeHtml(r.qcSigner || '衛管')})</span>
          </button>`;
        }).join('')}</div>`;
      }
    } else if (prepSubTab === 'done') {
      if (prepRecs.length === 0) {
        body.innerHTML = '<div class="text-xs text-[#5f665f] text-center py-2">本日尚無收貨紀錄</div>';
      } else {
        const reqByRecId = {};
        (DAILY.changeRequests || []).forEach(cr => { reqByRecId[cr.recordId] = cr; });
        body.innerHTML = `<div class="divide-y divide-[#ebede8] border border-[#e2e5de] rounded-lg max-h-72 overflow-y-auto">${prepRecs.map(r => {
          const isLocked = r.status === '已結案';
          const pendingReq = reqByRecId[r.id];
          const badge = isLocked
            ? '<span class="text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded">已結案</span>'
            : (r.status === '未到貨'
              ? '<span class="text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded">未到貨</span>'
              : '<span class="text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded">待衛管</span>');
          const photoBtn = r.photoUrl
            ? `<button type="button" onclick="APP.openImgModal('${DOMAIN.escapeAttr(r.photoUrl)}')" class="text-xs font-semibold text-cyan-800 hover:underline">照片</button>`
            : '';
          const lockedBtn = pendingReq
            ? `<button type="button" onclick="APP.openChangeReqModal('${DOMAIN.escapeAttr(r.id)}')" class="text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded whitespace-nowrap">待衛管確認</button>`
            : `<button type="button" onclick="APP.openChangeReqModal('${DOMAIN.escapeAttr(r.id)}')" class="text-xs font-semibold text-[#5f665f] hover:text-[#181c18] bg-white border border-[#cfd4ca] px-2 py-0.5 rounded whitespace-nowrap transition">申請調整</button>`;
          const actions = isLocked
            ? `<div class="flex items-center gap-1.5 shrink-0">${photoBtn}${lockedBtn}</div>`
            : `<div class="flex items-center gap-1.5 shrink-0">
                ${photoBtn}
                <button type="button" onclick="APP.editPrepRecord('${DOMAIN.escapeAttr(r.id)}')" class="text-xs font-semibold text-[#181c18] bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] px-2.5 py-1 rounded-md">修改</button>
                <button type="button" onclick="APP.deletePrepRecord('${DOMAIN.escapeAttr(r.id)}')" class="text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-md">刪除</button>
              </div>`;
          const batchInline = r.batch ? String(r.batch).replace(/\s*\n+\s*/g, ' / ') : '';
          return `<div class="px-3 py-2.5 bg-white space-y-1">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                ${getCompanyBadgeHtml(r.company)}
                <span class="font-bold text-xs sm:text-sm text-[#181c18] truncate">${DOMAIN.escapeHtml(r.product)}</span>
              </div>
              ${badge}
            </div>
            <div class="flex items-center justify-between gap-2 text-xs text-[#5f665f]">
              <div class="flex flex-wrap gap-1.5 min-w-0">
                <span class="font-bold text-[#181c18] tabular-nums">${DOMAIN.escapeHtml(r.qty || '0')} ${DOMAIN.escapeHtml(r.unit)}</span>
                ${batchInline ? `<span class="tabular-nums">批號 ${DOMAIN.escapeHtml(batchInline)}</span>` : ''}
                <span>備貨 ${DOMAIN.escapeHtml(r.prepSigner || '-')}</span>
                ${r.qcSigner ? `<span>衛管 ${DOMAIN.escapeHtml(r.qcSigner)}</span>` : ''}
              </div>
              ${actions}
            </div>
            ${pendingReq ? `<div class="text-xs text-amber-900 bg-amber-50/70 rounded px-2 py-1">已申請${pendingReq.type === 'delete' ? '刪除' : '修改'}：${DOMAIN.escapeHtml(pendingReq.reason)}</div>` : ''}
            ${r.note ? `<div class="text-xs text-[#5f665f] truncate">備註：${DOMAIN.escapeHtml(r.note)}</div>` : ''}
          </div>`;
        }).join('')}</div>`;
      }
    } else {
      const sections = [];
      if (overdue.length > 0) {
        sections.push(`<div class="space-y-1.5">
          <div class="text-xs font-bold text-rose-700">過去 7 天未處理排程（${overdue.length}）</div>
          ${overdue.map(s => {
            const mmdd = s.date.slice(5).replace('-', '/');
            const escD = DOMAIN.escapeAttr(s.date), escP = DOMAIN.escapeAttr(s.product), escQ = DOMAIN.escapeAttr(s.orderQty);
            return `<div class="p-2.5 rounded-lg border border-rose-200 bg-rose-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <div class="text-xs font-bold text-[#181c18]"><span class="text-[11px] bg-rose-600 text-white px-1.5 py-0.5 rounded mr-1.5 tabular-nums">${mmdd}</span>${DOMAIN.escapeHtml(s.product)} ${s.orderQty ? `<span class="text-[#5f665f] font-normal">(${DOMAIN.escapeHtml(s.orderQty)}${DOMAIN.escapeHtml(s.unit)})</span>` : ''}</div>
              <div class="flex gap-1 shrink-0">
                <button type="button" onclick="APP.pickLateScheduleItem('${escD}','${escP}','${escQ}')" class="text-xs font-bold bg-amber-600 text-white px-2.5 py-1 rounded-md">今日補到</button>
                <button type="button" onclick="APP.jumpToOverdueDate('${escD}','${escP}','${escQ}')" class="text-xs font-semibold bg-white border border-[#cfd4ca] text-[#181c18] px-2 py-1 rounded-md">補記原日</button>
                <button type="button" onclick="APP.markOverdueNoShow('${escD}','${escP}','${escQ}')" class="text-xs font-semibold bg-rose-50 border border-rose-200 text-rose-700 px-2 py-1 rounded-md">未到貨</button>
              </div>
            </div>`;
          }).join('')}
        </div>`);
      }
      if (upcoming.length > 0) {
        sections.push(`<div class="space-y-1.5">
          <div class="text-xs font-bold text-[#5f665f]">未來 7 天排程（點選帶入品名收貨，不預銷原排程，${upcoming.length}）</div>
          <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">${upcoming.map(s => {
            const mmdd = s.date.slice(5).replace('-', '/');
            return `<button type="button" onclick="APP.pickPrepScheduleItem('${DOMAIN.escapeAttr(s.product)}','${DOMAIN.escapeAttr(s.orderQty)}')"
              class="shrink-0 bg-[#f7f8f5] hover:bg-[#ebede8] text-[#181c18] border border-[#cfd4ca] px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition">
              <span class="text-[11px] text-[#5f665f] mr-1 tabular-nums">${mmdd}</span>${DOMAIN.escapeHtml(s.product)}
            </button>`;
          }).join('')}</div>
        </div>`);
      }
      body.innerHTML = sections.length > 0
        ? `<div class="space-y-3 max-h-72 overflow-y-auto">${sections.join('')}</div>`
        : '<div class="text-xs text-[#5f665f] text-center py-2">前後 7 天無其他待處理排程</div>';
    }
  }

  function findPrepMoveCandidates(product) {
    const clean = String(product || '').trim();
    if (!clean) return [];
    // 今天（或檢視日）原本就有此品項排程 → 照常當今日收貨
    if ((DAILY.schedule || []).some(s => s.product === clean)) {
      return [];
    }
    // 方案 A：只針對「過去 7 天確定已逾期未到」自動提供補銷；絕不預先銷掉未來排程
    const out = [];
    const seen = new Set();
    (DAILY.overdueSchedule || []).forEach(s => {
      if (s.product !== clean || !s.date) return;
      const key = 'late|' + s.date;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ mode: 'late', date: s.date, orderQty: s.orderQty || '', unit: s.unit || '' });
    });
    return out;
  }

  function renderPrepMoveUI() {
    const banner = document.getElementById('prepMoveBanner');
    const textEl = document.getElementById('prepMoveBannerText');
    const actBtn = document.getElementById('prepMoveActionBtn');
    const choicesEl = document.getElementById('prepMoveChoices');
    const submitBtn = document.getElementById('prepSubmitBtn');
    if (!banner || !textEl || !actBtn || !choicesEl || !submitBtn) return;

    const currentProd = (document.getElementById('p_product') && document.getElementById('p_product').value.trim()) || '';
    const isRelayEdit = Boolean(prepEditingId && prepRelayOrigDate);
    const isNormalEdit = Boolean(prepEditingId && !prepRelayOrigDate);

    // 預設按鈕文案
    const setDefaultSubmitLabel = () => {
      if (isRelayEdit) submitBtn.textContent = '補齊收貨並結案';
      else if (isNormalEdit) submitBtn.textContent = '儲存修改';
      else submitBtn.textContent = '確認收貨';
    };

    // 情境 1：已啟用逾期補銷（過去 7 天未到）
    if (prepMoveMode && prepMoveOrigDate) {
      const mmdd = prepMoveOrigDate.slice(5).replace('-', '/');
      const activeCand = prepMoveCandidateList.find(c => c.mode === prepMoveMode && c.date === prepMoveOrigDate) || null;
      const qtyNote = (activeCand && activeCand.orderQty) ? `（預計 ${activeCand.orderQty}${activeCand.unit || ''}）` : '';

      banner.className = 'border-l-4 border-amber-600 bg-[#f7f8f5] rounded-r-lg pl-3.5 pr-3 py-2.5 space-y-2 text-xs text-[#181c18]';
      actBtn.className = 'text-xs font-semibold text-[#181c18] bg-white hover:bg-[#ebede8] border border-[#cfd4ca] px-2.5 py-1 rounded-md shrink-0 whitespace-nowrap transition';
      actBtn.classList.remove('hidden');
      actBtn.onclick = APP.toggleAutoMoveOptOut;
      actBtn.textContent = '不銷案';

      textEl.textContent = isRelayEdit
        ? `原訂 ${mmdd} 逾期排程${qtyNote}，送出將自動補銷`
        : `偵測到 ${mmdd} 逾期未到${qtyNote}，送出將記於今日並自動補銷`;

      if (prepMoveCandidateList.length > 1) {
        choicesEl.innerHTML = prepMoveCandidateList.map(c => {
          const dLabel = c.date.slice(5).replace('-', '/');
          const active = c.mode === prepMoveMode && c.date === prepMoveOrigDate;
          const qTag = c.orderQty ? ` (${c.orderQty})` : '';
          return `<button type="button" onclick="APP.selectMoveCandidate('${c.mode}','${DOMAIN.escapeAttr(c.date)}')"
            class="px-2.5 py-1 rounded-md text-xs font-semibold border transition ${active
              ? 'bg-[#181c18] text-white border-[#181c18]'
              : 'bg-white text-[#181c18] border-[#cfd4ca] hover:bg-[#ebede8]'}">${dLabel} 逾期${DOMAIN.escapeHtml(qTag)}</button>`;
        }).join('');
        choicesEl.classList.remove('hidden');
      } else {
        choicesEl.innerHTML = '';
        choicesEl.classList.add('hidden');
      }

      banner.classList.remove('hidden');
      if (!isNormalEdit) {
        submitBtn.textContent = isRelayEdit ? `補收結案（補 ${mmdd}）` : `確認收貨（補 ${mmdd}）`;
      }
      return;
    }

    // 情境 2：使用者剛取消逾期補銷 → 保留一鍵改回
    if (prepMoveOptOutProduct && prepMoveOptOutProduct === currentProd && prepMoveCandidateList.length > 0) {
      const first = prepMoveCandidateList[0];
      const mmdd = first.date.slice(5).replace('-', '/');
      banner.className = 'border-l-4 border-[#cfd4ca] bg-[#f7f8f5] rounded-r-lg pl-3.5 pr-3 py-2 text-xs text-[#5f665f]';
      actBtn.className = 'text-xs font-semibold text-[#181c18] bg-white hover:bg-[#ebede8] border border-[#cfd4ca] px-2.5 py-1 rounded-md shrink-0 whitespace-nowrap transition';
      actBtn.classList.remove('hidden');
      actBtn.onclick = APP.toggleAutoMoveOptOut;
      textEl.textContent = `已改為一般收貨（保留 ${mmdd} 逾期不銷案）`;
      actBtn.textContent = `改回補銷 ${mmdd}`;
      choicesEl.innerHTML = '';
      choicesEl.classList.add('hidden');
      banner.classList.remove('hidden');
      setDefaultSubmitLabel();
      return;
    }

    // 情境 3（方案 A 核心）：今日排程內，且近 7 天剛收過 → 提醒並提供一鍵「已於 MM/DD 提前到貨（今日免收）」
    if (currentProd && !prepEditingId) {
      const inTodaySched = (DAILY.schedule || []).some(s => s.product === currentProd);
      if (inTodaySched) {
        const priorDate = getRecentPriorReceivedDate(currentProd, currentDate);
        if (priorDate) {
          const priorMmdd = priorDate.slice(5).replace('-', '/');
          banner.className = 'border-l-4 border-amber-600 bg-[#f7f8f5] rounded-r-lg pl-3.5 pr-3 py-2.5 space-y-2 text-xs text-[#181c18]';
          textEl.innerHTML = `<strong>${priorMmdd} 剛收過「${DOMAIN.escapeHtml(currentProd)}」</strong>。今天有再來貨請直接按下方確認收貨；若那批就是提前送完、今天沒再送貨：`;
          actBtn.classList.add('hidden');
          choicesEl.innerHTML = `<button type="button" onclick="APP.markPrepAlreadyArrivedEarly('${DOMAIN.escapeAttr(priorMmdd)}')"
            class="w-full py-2 px-3 rounded-lg border border-[#cfd4ca] bg-white hover:bg-[#ebede8] text-[#181c18] text-xs font-bold transition">
            已於 ${priorMmdd} 提前到貨（今日免收）
          </button>`;
          choicesEl.classList.remove('hidden');
          banner.classList.remove('hidden');
          setDefaultSubmitLabel();
          return;
        }
      } else {
        // 情境 4（方案 A 核心）：今日無排程、未來 7 天另有排程 → 僅提醒＋可參考帶入數量，絕不預銷未來排程
        const futureMatch = (DAILY.upcomingSchedule || []).find(s => s.product === currentProd);
        if (futureMatch) {
          const fMmdd = futureMatch.date.slice(5).replace('-', '/');
          const qText = futureMatch.orderQty ? `（預計 ${futureMatch.orderQty}${futureMatch.unit || ''}）` : '';
          banner.className = 'border-l-4 border-cyan-700 bg-[#f7f8f5] rounded-r-lg pl-3.5 pr-3 py-2.5 space-y-1 text-xs text-[#5f665f]';
          textEl.innerHTML = `<strong class="text-[#181c18]">${fMmdd}</strong> 另有排程${DOMAIN.escapeHtml(qText)}。今天照常收貨，<strong class="text-[#181c18]">不會提前銷掉 ${fMmdd} 排程</strong>。`;
          if (futureMatch.orderQty) {
            actBtn.className = 'text-xs font-bold text-[#181c18] bg-white hover:bg-[#ebede8] border border-[#cfd4ca] px-2.5 py-1 rounded-md shrink-0 whitespace-nowrap transition';
            actBtn.classList.remove('hidden');
            actBtn.textContent = `帶入 ${futureMatch.orderQty}`;
            actBtn.onclick = () => APP.applyFutureOrderQty(futureMatch.orderQty);
          } else {
            actBtn.classList.add('hidden');
          }
          choicesEl.innerHTML = '';
          choicesEl.classList.add('hidden');
          banner.classList.remove('hidden');
          setDefaultSubmitLabel();
          return;
        }
      }
    }

    banner.classList.add('hidden');
    choicesEl.innerHTML = '';
    choicesEl.classList.add('hidden');
    actBtn.classList.remove('hidden');
    actBtn.onclick = APP.toggleAutoMoveOptOut;
    setDefaultSubmitLabel();
  }

  function applyFutureOrderQty(qty) {
    const clean = (document.getElementById('p_product') && document.getElementById('p_product').value.trim()) || '';
    const info = findMasterProduct(clean);
    document.getElementById('p_orderQty').value = qty || '';
    if (!info || !info.isWeigh) document.getElementById('p_qty').value = qty || '';
    updatePrepQtyDiffHint();
    showToast(`已帶入參考數量 ${qty}（未來排程維持保留）`);
  }

  async function markPrepAlreadyArrivedEarly(priorMmdd) {
    const product = (document.getElementById('p_product') && document.getElementById('p_product').value.trim()) || '';
    if (!product) return;
    const noteEl = document.getElementById('p_note');
    const existing = noteEl ? noteEl.value.trim() : '';
    const tag = `已於 ${priorMmdd} 提前到貨`;
    if (noteEl && !existing.includes(tag)) {
      noteEl.value = existing ? `${tag}｜${existing}` : tag;
    }
    await submitPrepReceiving('noshow');
  }

  function syncAutoMoveForProduct(cleanName) {
    if (!cleanName) {
      prepMoveOptOutProduct = '';
      prepMoveCandidateList = [];
      clearMoveMode();
      return null;
    }
    if (prepEditingId) {
      renderPrepMoveUI();
      return null;
    }
    if (prepMoveOptOutProduct && prepMoveOptOutProduct !== cleanName) {
      prepMoveOptOutProduct = '';
    }

    const candidates = findPrepMoveCandidates(cleanName);
    prepMoveCandidateList = candidates;

    if (candidates.length === 0) {
      prepMoveMode = '';
      prepMoveOrigDate = '';
      renderPrepMoveUI();
      return null;
    }

    if (prepMoveOptOutProduct === cleanName) {
      prepMoveMode = '';
      prepMoveOrigDate = '';
      renderPrepMoveUI();
      return null;
    }

    const kept = candidates.find(c => c.mode === prepMoveMode && c.date === prepMoveOrigDate);
    const chosen = kept || candidates[0];
    prepMoveMode = chosen.mode;
    prepMoveOrigDate = chosen.date;
    renderPrepMoveUI();
    return chosen;
  }

  function selectMoveCandidate(mode, origDate) {
    const clean = (document.getElementById('p_product') && document.getElementById('p_product').value.trim()) || '';
    const match = prepMoveCandidateList.find(c => c.mode === mode && c.date === origDate);
    if (!match) return;
    prepMoveOptOutProduct = '';
    prepMoveMode = match.mode;
    prepMoveOrigDate = match.date;
    if (match.orderQty) {
      document.getElementById('p_orderQty').value = match.orderQty;
      const info = findMasterProduct(clean);
      if (!info || !info.isWeigh) document.getElementById('p_qty').value = match.orderQty;
      updatePrepQtyDiffHint();
    }
    renderPrepMoveUI();
  }

  function toggleAutoMoveOptOut() {
    const clean = (document.getElementById('p_product') && document.getElementById('p_product').value.trim()) || '';
    if (prepMoveMode) {
      const prevCand = prepMoveCandidateList.find(c => c.mode === prepMoveMode && c.date === prepMoveOrigDate);
      prepMoveOptOutProduct = clean;
      prepMoveMode = '';
      prepMoveOrigDate = '';
      if (!prepEditingId && prevCand && prevCand.orderQty) {
        const oqEl = document.getElementById('p_orderQty');
        if (oqEl && oqEl.value.trim() === String(prevCand.orderQty).trim()) {
          oqEl.value = '';
          updatePrepQtyDiffHint();
        }
      }
      renderPrepMoveUI();
    } else if (prepMoveCandidateList.length > 0) {
      const first = prepMoveCandidateList[0];
      prepMoveOptOutProduct = '';
      prepMoveMode = first.mode;
      prepMoveOrigDate = first.date;
      if (!prepEditingId && first.orderQty) {
        const oqEl = document.getElementById('p_orderQty');
        if (oqEl && !oqEl.value.trim()) {
          oqEl.value = first.orderQty;
          updatePrepQtyDiffHint();
        }
      }
      renderPrepMoveUI();
    } else {
      clearMoveMode();
    }
  }

  function clearMoveMode() {
    prepMoveMode = '';
    prepMoveOrigDate = '';
    prepMoveCandidateList = [];
    prepMoveOptOutProduct = '';
    renderPrepMoveUI();
    if (!prepEditingId) {
      document.getElementById('prepNoShowBtn').classList.remove('hidden');
      document.getElementById('prepCancelEditBtn').classList.add('hidden');
    }
  }

  function pickEarlyScheduleItem(origDate, name, orderQty) {
    // 方案 A：點選未來排程僅帶入品名與數量於今日收貨，不預先銷掉未來排程
    pickPrepScheduleItem(name, orderQty);
  }

  function pickLateScheduleItem(origDate, name, orderQty) {
    cancelPrepEdit();
    prepMoveOptOutProduct = '';
    prepMoveMode = 'late';
    prepMoveOrigDate = origDate;
    document.getElementById('p_product').value = name;
    applyPrepProductMeta(name, orderQty);
    if (prepMoveMode !== 'late' || prepMoveOrigDate !== origDate) {
      prepMoveMode = 'late';
      prepMoveOrigDate = origDate;
      if (!prepMoveCandidateList.some(c => c.mode === 'late' && c.date === origDate)) {
        prepMoveCandidateList.unshift({ mode: 'late', date: origDate, orderQty: orderQty || '', unit: '' });
      }
      renderPrepMoveUI();
    }
    document.getElementById('p_qty').focus();
  }

  async function jumpToOverdueDate(origDate, name, orderQty) {
    cancelPrepEdit();
    currentDate = origDate;
    document.getElementById('datePicker').value = currentDate;
    await loadDaily({ showNotice: false, force: true });
    pickPrepScheduleItem(name, orderQty);
    showToast(`📅 已切至 ${origDate} 補登「${name}」`);
  }

  async function markOverdueNoShow(origDate, name, orderQty) {
    if (!confirm(`確定要將 ${origDate} 的「${name}」標記為「未到貨」嗎？`)) return;
    const info = findMasterProduct(name);
    const schedMatch = (DAILY.overdueSchedule || []).find(s => s.date === origDate && s.product === name);
    const signer = getRememberedStaff('prep').name || '';
    try {
      const res = await API.post('submitReceiving', {
        clientTxId: makeClientTxId('noshow'),
        viewDate: currentDate,
        id: '',
        date: origDate,
        company: info ? info.company : (schedMatch ? schedMatch.company : prepNewCompany),
        vendor: info ? info.vendor : (schedMatch ? schedMatch.vendor : '未建檔廠商'),
        product: name,
        spec: info ? info.spec : (schedMatch ? schedMatch.spec : ''),
        unit: info ? info.unit : (schedMatch ? schedMatch.unit : '件'),
        orderQty: orderQty || '',
        qty: '0',
        batch: '',
        prepSigner: signer,
        note: '逾期未到貨補標記',
        weighDetails: [],
        markNoShow: true
      });
      showToast(`🚫 已標記 ${origDate.slice(5).replace('-', '/')}「${name}」為未到貨`);
      if (res && res.daily) applyDailyPayload(res.daily);
      else await loadDaily({ force: true, nocache: true });
    } catch (err) {
      showToast('標記失敗：' + err.message);
    }
  }

  function pickPrepScheduleItem(name, orderQty) {
    clearMoveMode();
    const relay = (DAILY.pendingPrepQueue || []).find(r => r.date === currentDate && r.product === name);
    if (relay) { loadPrepRelay(relay.id); return; }
    if (prepEditingId) cancelPrepEdit();
    document.getElementById('p_product').value = name;
    document.getElementById('p_acDropdown').classList.add('hidden');
    applyPrepProductMeta(name, orderQty);
    const qtyEl = document.getElementById('p_qty');
    if (qtyEl) qtyEl.focus();
  }

  function loadPrepRelay(id) {
    const rec = (DAILY.pendingPrepQueue || []).concat(DAILY.records || []).find(r => r.id === id);
    if (!rec || rec.status === '已結案') return;
    clearMoveMode();
    prepEditingId = id;
    prepRelayOrigDate = rec.date || currentDate;

    // 自動判斷衛管先驗品項是否對應「延遲補到貨」或「提早來貨」
    const autoMatch = detectRelayArrivalMatch(rec);
    const effOrderQty = rec.orderQty || (autoMatch ? autoMatch.orderQty : '');

    document.getElementById('prepFormHeader').textContent = `接力補收貨：${rec.product}`;
    document.getElementById('prepNoShowBtn').classList.add('hidden');
    document.getElementById('prepCancelEditBtn').classList.remove('hidden');

    if (autoMatch) {
      prepMoveMode = autoMatch.mode;
      prepMoveOrigDate = autoMatch.origDate;
      prepMoveCandidateList = [{
        mode: autoMatch.mode,
        date: autoMatch.origDate,
        orderQty: autoMatch.orderQty || '',
        unit: autoMatch.unit || '',
        isFutureView: false
      }];
    }

    document.getElementById('prepRelayQcInfo').textContent = `衛管已先驗：${rec.qcSigner || '-'} (${rec.qcTime || '-'})`;
    document.getElementById('prepRelayBatchInfo').textContent = `批號：${rec.batch || '無'}`;
    document.getElementById('prepRelayNoteInfo').textContent = rec.note ? `衛管備註：${rec.note}` : '衛管無額外備註';
    document.getElementById('prepRelayHandoffBox').classList.remove('hidden');

    document.getElementById('p_product').value = rec.product;
    applyPrepProductMeta(rec.product, effOrderQty);
    document.getElementById('p_orderQty').value = effOrderQty || '';
    document.getElementById('p_qty').value = rec.qty || effOrderQty || '';
    if (rec.unit) setUnitValue('prep', rec.unit);
    loadBatchIntoSide('prep', rec.batch || '');
    document.getElementById('p_note').value = '';
    togglePrepNote(false);
    renderPrepMoveUI();
    updatePrepQtyDiffHint();
    document.getElementById('p_qty').focus();
  }

  function getSameDayProductRecords(product, excludeId) {
    const clean = String(product || '').trim();
    if (!clean) return [];
    return (DAILY.records || []).filter(r =>
      r.product === clean &&
      r.id !== excludeId &&
      r.status !== '未到貨'
    );
  }

  function syncQcDirectDeleteBtn(hasDupDeleteAction) {
    const btn = document.getElementById('qcDirectDeleteBtn');
    if (!btn) return;
    // 畫面同一時間只顯示 1 顆刪除按鈕：有重複提醒卡時隱藏交接卡的刪除鍵，避免兩顆並存造成混淆
    const show = Boolean(qcTargetId && !qcEditingClosed && !hasDupDeleteAction);
    btn.classList.toggle('hidden', !show);
  }

  function renderSameDayDupWarning(side, product) {
    const box = document.getElementById(side === 'prep' ? 'p_dupWarnBox' : 'q_dupWarnBox');
    if (!box) return;
    const clean = String(product || '').trim();
    const excludeId = side === 'prep' ? prepEditingId : qcTargetId;
    if (!clean) {
      box.classList.add('hidden');
      box.innerHTML = '';
      if (side === 'qc') syncQcDirectDeleteBtn(false);
      return;
    }

    const matches = getSameDayProductRecords(clean, excludeId);
    if (matches.length === 0) {
      box.classList.add('hidden');
      box.innerHTML = '';
      if (side === 'qc') syncQcDirectDeleteBtn(false);
      return;
    }

    if (side === 'prep') {
      const openQcRelay = matches.find(r => r.status === '待備貨收貨');
      const prepExisting = matches.filter(r => r.status !== '待備貨收貨');
      if (prepExisting.length > 0) {
        const latest = prepExisting[0];
        const summary = [
          latest.prepTime || latest.qcTime || '',
          latest.qty ? `${latest.qty}${latest.unit || ''}` : '',
          latest.batch ? `效期 ${latest.batch}` : '',
          latest.prepSigner ? `備貨 ${latest.prepSigner}` : '',
          latest.status || ''
        ].filter(Boolean).join(' · ');
        const editBtn = latest.status !== '已結案'
          ? `<button type="button" onclick="APP.editPrepRecord('${DOMAIN.escapeAttr(latest.id)}')" class="shrink-0 px-2.5 py-1 rounded-md bg-white hover:bg-[#ebede8] border border-[#cfd4ca] text-[#181c18] font-semibold transition">修改該筆</button>`
          : '';
        box.className = 'rounded-r-lg px-3 py-2.5 text-xs space-y-1.5 border-l-4 border-amber-600 bg-[#f7f8f5] text-[#181c18]';
        box.innerHTML = `
          <div class="flex items-start justify-between gap-2">
            <div class="font-bold text-amber-900">今日已有 ${prepExisting.length} 筆「${DOMAIN.escapeHtml(clean)}」收貨紀錄</div>
            ${editBtn}
          </div>
          <div class="text-xs text-[#5f665f] tabular-nums">最近一筆：${DOMAIN.escapeHtml(summary)}</div>
          <div class="text-xs text-[#5f665f]">請確認是否為<strong class="text-[#181c18]">同日再次來貨</strong>（同一批貨請勿重複上傳，直接點「修改該筆」即可）。</div>
        `;
        box.classList.remove('hidden');
        return;
      }
      if (openQcRelay) {
        box.className = 'rounded-r-lg px-3 py-2.5 text-xs space-y-1.5 border-l-4 border-cyan-700 bg-[#f7f8f5] text-[#181c18]';
        box.innerHTML = `
          <div class="flex items-center justify-between gap-2">
            <div class="font-bold text-cyan-900">衛管今日已先抽驗「${DOMAIN.escapeHtml(clean)}」</div>
            <button type="button" onclick="APP.loadPrepRelay('${DOMAIN.escapeAttr(openQcRelay.id)}')" class="shrink-0 px-2.5 py-1 rounded-md bg-cyan-700 hover:bg-cyan-800 text-white font-semibold transition">改為接力補數</button>
          </div>
          <div class="text-xs text-[#5f665f]">衛管：${DOMAIN.escapeHtml(openQcRelay.qcSigner || '-')} (${DOMAIN.escapeHtml(openQcRelay.qcTime || '-')}) · 若是同一批貨請直接接力補填數量。</div>
        `;
        box.classList.remove('hidden');
        return;
      }
    } else {
      const openPrepRelay = matches.find(r => r.status === '待衛管驗收');
      const qcExisting = matches.filter(r => r.qcSigner || r.status === '已結案');
      if (qcExisting.length > 0) {
        const latest = qcExisting[0];
        const summary = [
          latest.qcTime || latest.prepTime || '',
          latest.qty ? `${latest.qty}${latest.unit || ''}` : '',
          latest.batch ? `效期 ${latest.batch}` : '',
          latest.qcSigner ? `衛管 ${latest.qcSigner}` : '',
          latest.status || ''
        ].filter(Boolean).join(' · ');
        const isPendingDup = Boolean(qcTargetId && !qcEditingClosed);
        syncQcDirectDeleteBtn(isPendingDup);
        box.className = 'rounded-r-lg px-3 py-2.5 text-xs space-y-2 border-l-4 border-amber-600 bg-[#f7f8f5] text-[#181c18]';
        if (isPendingDup) {
          box.innerHTML = `
            <div class="space-y-1">
              <div class="font-bold text-amber-900">今日已有 ${qcExisting.length} 筆「${DOMAIN.escapeHtml(clean)}」驗收紀錄</div>
              <div class="text-xs text-[#5f665f] tabular-nums">原紀錄：${DOMAIN.escapeHtml(summary)}</div>
              <div class="text-xs text-[#5f665f]">若備貨不小心重複登錄，可直接刪除這筆待抽驗（不會影響原本已結案紀錄）。</div>
            </div>
            <div class="flex flex-wrap items-center gap-2 pt-0.5">
              <button type="button" onclick="APP.deleteCurrentQcPending()"
                class="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-rose-700 hover:bg-rose-800 text-white font-bold transition">
                ${ICONS.trash} 刪除這筆重複
              </button>
              <button type="button" onclick="APP.loadQcHandoff('${DOMAIN.escapeAttr(latest.id)}')"
                class="px-3 py-1.5 rounded-md bg-white hover:bg-[#ebede8] border border-[#cfd4ca] text-[#181c18] font-semibold transition">
                修改原紀錄
              </button>
            </div>
          `;
        } else {
          box.innerHTML = `
            <div class="flex items-start justify-between gap-2">
              <div class="font-bold text-amber-900">今日已有 ${qcExisting.length} 筆「${DOMAIN.escapeHtml(clean)}」驗收紀錄</div>
              <button type="button" onclick="APP.loadQcHandoff('${DOMAIN.escapeAttr(latest.id)}')"
                class="shrink-0 px-2.5 py-1 rounded-md bg-white hover:bg-[#ebede8] border border-[#cfd4ca] text-[#181c18] font-semibold transition">
                勘誤該筆
              </button>
            </div>
            <div class="text-xs text-[#5f665f] tabular-nums">最近一筆：${DOMAIN.escapeHtml(summary)}</div>
            <div class="text-xs text-[#5f665f]">請確認是否為<strong class="text-[#181c18]">同日再次來貨</strong>（若是同一批貨請點「勘誤該筆」，避免重複上傳）。</div>
          `;
        }
        box.classList.remove('hidden');
        return;
      }
      if (openPrepRelay) {
        syncQcDirectDeleteBtn(false);
        box.className = 'rounded-r-lg px-3 py-2.5 text-xs space-y-1.5 border-l-4 border-cyan-700 bg-[#f7f8f5] text-[#181c18]';
        box.innerHTML = `
          <div class="flex items-center justify-between gap-2">
            <div class="font-bold text-cyan-900">備貨今日已收貨「${DOMAIN.escapeHtml(clean)}」待抽驗</div>
            <button type="button" onclick="APP.loadQcHandoff('${DOMAIN.escapeAttr(openPrepRelay.id)}')" class="shrink-0 px-2.5 py-1 rounded-md bg-cyan-700 hover:bg-cyan-800 text-white font-semibold transition">接力抽驗此筆</button>
          </div>
          <div class="text-xs text-[#5f665f] tabular-nums">備貨：${DOMAIN.escapeHtml(openPrepRelay.prepSigner || '-')} · ${DOMAIN.escapeHtml(openPrepRelay.qty || '-')}${DOMAIN.escapeHtml(openPrepRelay.unit || '')} · 若是同一批貨請點接力結案。</div>
        `;
        box.classList.remove('hidden');
        return;
      }
      syncQcDirectDeleteBtn(false);
    }

    box.classList.add('hidden');
    box.innerHTML = '';
  }

  function applyPrepProductMeta(name, orderQty) {
    const clean = String(name || '').trim();
    const info = findMasterProduct(clean);
    const compBadge = document.getElementById('prepCompanyBadge');
    const metaEl = document.getElementById('p_metaInfo');
    const unregBox = document.getElementById('p_unregisteredBox');
    const unitBtn = document.getElementById('p_unitBtn');
    const unitHint = document.getElementById('p_unitEditHint');
    const lastBatchBar = document.getElementById('p_lastBatchBar');
    const lastBatchBtn = document.getElementById('p_lastBatchBtn');

    if (!clean) {
      syncAutoMoveForProduct('');
      compBadge.innerHTML = '';
      metaEl.classList.add('hidden');
      unregBox.classList.add('hidden');
      unitHint.classList.add('hidden');
      setUnitValue('prep', '件');
      if (unitBtn) unitBtn.className = 'w-full bg-[#f7f8f5] hover:bg-[#ebede8] border border-[#cfd4ca] rounded-lg px-2 py-2.5 text-sm font-bold text-[#181c18] flex items-center justify-center gap-1 transition';
      lastBatchBar.classList.add('hidden');
      document.getElementById('p_fifoBanner').classList.add('hidden');
      document.getElementById('p_qtyDiffHint').classList.add('hidden');
      renderSameDayDupWarning('prep', '');
      updateWeighRememberBtn('');
      return;
    }

    const autoMove = syncAutoMoveForProduct(clean);
    const todaySchedMatch = (DAILY.schedule || []).find(s => s.product === clean);
    // 僅針對今日排程或過去 7 天逾期補到貨自動帶入採購量；未來排程改由人員主動點擊「帶入」
    const schedMatch = todaySchedMatch || autoMove;
    const anySchedForUnit = schedMatch || (DAILY.overdueSchedule || []).concat(DAILY.upcomingSchedule || []).find(s => s.product === clean);

    const effOrderQty = (orderQty !== null && orderQty !== '') ? orderQty : (schedMatch ? schedMatch.orderQty : '');
    if (!prepEditingId && effOrderQty !== '') {
      document.getElementById('p_orderQty').value = effOrderQty;
      if (!info || !info.isWeigh) document.getElementById('p_qty').value = effOrderQty;
    }

    if (info) {
      compBadge.innerHTML = getCompanyBadgeHtml(info.company);
      unregBox.classList.add('hidden');
      unitHint.classList.add('hidden');
      metaEl.innerHTML = `<div class="flex items-center justify-between gap-2">
        <span class="truncate">廠商：${DOMAIN.escapeHtml(info.vendor || '-')}${info.spec ? ' ｜ 規格：' + DOMAIN.escapeHtml(info.spec) : ''}</span>
        <button type="button" data-name="${DOMAIN.escapeAttr(info.name)}" onclick="APP.openEditProductModal(this.dataset.name,'prep')"
          class="shrink-0 text-xs font-semibold text-[#181c18] bg-white border border-[#cfd4ca] hover:bg-[#ebede8] px-2 py-0.5 rounded-md transition">改主檔</button>
      </div>`;
      metaEl.classList.remove('hidden');
      setUnitValue('prep', weigherOpen ? '斤' : (info.unit || '件'));
      if (unitBtn) unitBtn.className = 'w-full bg-[#f7f8f5] hover:bg-[#ebede8] border border-[#cfd4ca] rounded-lg px-2 py-2.5 text-sm font-bold text-[#181c18] flex items-center justify-center gap-1 transition';
      updateWeighRememberBtn(clean);
      if (info.isWeigh && !weigherOpen) toggleWeigher(true);
      else if (!info.isWeigh && weigherOpen && weighBoxes.length === 0) toggleWeigher(false);
    } else {
      compBadge.innerHTML = getCompanyBadgeHtml(prepNewCompany);
      metaEl.classList.add('hidden');
      unregBox.classList.remove('hidden');
      unitHint.classList.remove('hidden');
      if (anySchedForUnit && anySchedForUnit.unit) setUnitValue('prep', anySchedForUnit.unit);
      if (unitBtn) unitBtn.className = 'w-full bg-amber-50 hover:bg-amber-100 border-2 border-amber-500 rounded-lg px-2 py-2.5 text-sm font-bold text-amber-950 flex items-center justify-center gap-1 transition';
      updateWeighRememberBtn('');
    }

    // 0ms 即時歷史效期（嚴格取當天之前）與先進先出比對
    const hist = getCachedProductHistory(clean, currentDate);
    if (hist && hist.latestBatch) {
      const dTag = hist.latestDate ? ` (${hist.latestDate.slice(5)})` : '';
      document.getElementById('p_lastBatchText').innerHTML = `上次效期${dTag}：<strong class="text-[#181c18]">${DOMAIN.escapeHtml(hist.latestBatch)}</strong>`;
      lastBatchBtn.dataset.batch = hist.latestBatch;
      lastBatchBar.classList.remove('hidden');
    } else {
      lastBatchBar.classList.add('hidden');
    }
    renderSameDayDupWarning('prep', clean);
    checkPrepFifo();
    updatePrepQtyDiffHint();
  }

  function applyPrepLastBatch() {
    const btn = document.getElementById('p_lastBatchBtn');
    const b = btn && btn.dataset.batch;
    if (b) {
      if (prepMultiBatchOpen) {
        const emptyIdx = prepBatchRows.findIndex(r => !String(r.batch || '').trim());
        if (emptyIdx !== -1) prepBatchRows[emptyIdx].batch = b;
        else prepBatchRows.push({ batch: b, qty: '' });
        renderMultiBatchRows('prep');
        syncMultiBatchToInput('prep');
      } else {
        document.getElementById('p_batch').value = b;
      }
      checkPrepFifo();
      showToast('已帶入上次效期：' + b);
    }
  }

  function getBatchValue(side) {
    const isPrep = side === 'prep';
    if (isPrep ? prepMultiBatchOpen : qcMultiBatchOpen) {
      return DOMAIN.formatBatchEntries(isPrep ? prepBatchRows : qcBatchRows);
    }
    const el = document.getElementById(isPrep ? 'p_batch' : 'q_batch');
    return el ? el.value.trim() : '';
  }

  function syncMultiBatchToInput(side) {
    const isPrep = side === 'prep';
    const rows = isPrep ? prepBatchRows : qcBatchRows;
    const formatted = DOMAIN.formatBatchEntries(rows);
    const inp = document.getElementById(isPrep ? 'p_batch' : 'q_batch');
    if (inp) inp.value = formatted;

    // 計算各批純數字加總提示（如 30箱+30箱+20箱 = 80）
    const sumEl = document.getElementById(isPrep ? 'p_multiBatchSum' : 'q_multiBatchSum');
    if (sumEl) {
      const validCount = rows.filter(r => String(r.batch || '').trim()).length;
      let numSum = 0, numCnt = 0;
      rows.forEach(r => {
        const m = String(r.qty || '').trim().match(/^(\d+(?:\.\d+)?)/);
        if (m) { numSum += parseFloat(m[1]); numCnt++; }
      });
      if (validCount > 0) {
        sumEl.textContent = numCnt > 0
          ? `共 ${validCount} 批 · 明細合計 ${Number(numSum.toFixed(3))}`
          : `共 ${validCount} 批`;
      } else {
        sumEl.textContent = '';
      }
    }
    if (isPrep) checkPrepFifo();
    else checkQcFifo();
  }

  function renderMultiBatchRows(side) {
    const isPrep = side === 'prep';
    const rows = isPrep ? prepBatchRows : qcBatchRows;
    const wrap = document.getElementById(isPrep ? 'p_multiBatchRows' : 'q_multiBatchRows');
    if (!wrap) return;
    const borderCls = isPrep ? 'border-amber-200 focus:border-amber-500' : 'border-sky-200 focus:border-sky-500';
    wrap.innerHTML = rows.map((r, i) => `
      <div class="flex items-center gap-1.5">
        <span class="text-[11px] font-extrabold text-slate-400 w-5 text-center shrink-0">#${i + 1}</span>
        <input type="text" value="${DOMAIN.escapeAttr(r.batch || '')}" placeholder="效期 / 批號 (如 20270223)"
          oninput="APP.onMultiBatchInput('${side}', ${i}, 'batch', this.value)"
          class="flex-1 min-w-0 bg-white border ${borderCls} rounded-lg px-2.5 py-1.5 text-xs font-bold outline-none tabular-nums" />
        <input type="text" value="${DOMAIN.escapeAttr(r.qty || '')}" placeholder="幾箱/包 (選填)"
          oninput="APP.onMultiBatchInput('${side}', ${i}, 'qty', this.value)"
          class="w-24 sm:w-28 bg-white border ${borderCls} rounded-lg px-2 py-1.5 text-xs font-semibold outline-none tabular-nums" />
        <button type="button" onclick="APP.removeMultiBatchRow('${side}', ${i})"
          class="shrink-0 w-7 h-7 rounded-lg bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 text-xs font-extrabold transition">✕</button>
      </div>
    `).join('');
  }

  function toggleMultiBatch(side, forceState) {
    const isPrep = side === 'prep';
    const next = typeof forceState === 'boolean' ? forceState : !(isPrep ? prepMultiBatchOpen : qcMultiBatchOpen);
    const inp = document.getElementById(isPrep ? 'p_batch' : 'q_batch');
    const wrap = document.getElementById(isPrep ? 'p_multiBatchWrap' : 'q_multiBatchWrap');
    const btn = document.getElementById(isPrep ? 'p_multiBatchToggleBtn' : 'q_multiBatchToggleBtn');

    if (next) {
      const existing = DOMAIN.parseBatchEntries(inp ? inp.value : '');
      const seed = existing.length >= 2
        ? existing
        : (existing.length === 1 ? [existing[0], { batch: '', qty: '' }] : [{ batch: '', qty: '' }, { batch: '', qty: '' }]);
      if (isPrep) { prepMultiBatchOpen = true; prepBatchRows = seed; }
      else { qcMultiBatchOpen = true; qcBatchRows = seed; }
      if (inp) inp.classList.add('hidden');
      if (wrap) wrap.classList.remove('hidden');
      if (btn) btn.textContent = '收起多批號';
      renderMultiBatchRows(side);
      syncMultiBatchToInput(side);
    } else {
      const formatted = DOMAIN.formatBatchEntries(isPrep ? prepBatchRows : qcBatchRows);
      if (isPrep) { prepMultiBatchOpen = false; prepBatchRows = []; }
      else { qcMultiBatchOpen = false; qcBatchRows = []; }
      if (inp) {
        inp.value = formatted.replace(/\n+/g, ' / ');
        inp.classList.remove('hidden');
      }
      if (wrap) wrap.classList.add('hidden');
      if (btn) btn.textContent = '＋ 多批號';
      if (isPrep) checkPrepFifo();
      else checkQcFifo();
    }
  }

  function addMultiBatchRow(side) {
    const rows = side === 'prep' ? prepBatchRows : qcBatchRows;
    rows.push({ batch: '', qty: '' });
    renderMultiBatchRows(side);
    syncMultiBatchToInput(side);
  }

  function removeMultiBatchRow(side, idx) {
    const rows = side === 'prep' ? prepBatchRows : qcBatchRows;
    rows.splice(idx, 1);
    if (rows.length === 0) rows.push({ batch: '', qty: '' });
    renderMultiBatchRows(side);
    syncMultiBatchToInput(side);
  }

  function onMultiBatchInput(side, idx, field, val) {
    const rows = side === 'prep' ? prepBatchRows : qcBatchRows;
    if (!rows[idx]) return;
    rows[idx][field] = val;
    syncMultiBatchToInput(side);
  }

  function loadBatchIntoSide(side, rawBatch) {
    const entries = DOMAIN.parseBatchEntries(rawBatch);
    const needMulti = entries.length > 1 || (entries.length === 1 && Boolean(entries[0].qty));
    const isPrep = side === 'prep';
    const inp = document.getElementById(isPrep ? 'p_batch' : 'q_batch');
    if (needMulti) {
      if (isPrep) { prepMultiBatchOpen = true; prepBatchRows = entries.map(e => Object.assign({}, e)); }
      else { qcMultiBatchOpen = true; qcBatchRows = entries.map(e => Object.assign({}, e)); }
      if (inp) { inp.value = DOMAIN.formatBatchEntries(entries); inp.classList.add('hidden'); }
      const wrap = document.getElementById(isPrep ? 'p_multiBatchWrap' : 'q_multiBatchWrap');
      const btn = document.getElementById(isPrep ? 'p_multiBatchToggleBtn' : 'q_multiBatchToggleBtn');
      if (wrap) wrap.classList.remove('hidden');
      if (btn) btn.textContent = '收起多批號';
      renderMultiBatchRows(side);
      syncMultiBatchToInput(side);
    } else {
      if (isPrep) { prepMultiBatchOpen = false; prepBatchRows = []; }
      else { qcMultiBatchOpen = false; qcBatchRows = []; }
      if (inp) { inp.value = String(rawBatch || '').trim(); inp.classList.remove('hidden'); }
      const wrap = document.getElementById(isPrep ? 'p_multiBatchWrap' : 'q_multiBatchWrap');
      const btn = document.getElementById(isPrep ? 'p_multiBatchToggleBtn' : 'q_multiBatchToggleBtn');
      if (wrap) wrap.classList.add('hidden');
      if (btn) btn.textContent = '＋ 多批號';
      if (isPrep) checkPrepFifo();
      else checkQcFifo();
    }
  }

  function evaluateFifoBanner(banner, rawCur, prev, prevDate) {
    if (!banner) return;
    const tokens = DOMAIN.extractBatchTokens(rawCur);
    if (tokens.length === 0 || !prev) { banner.classList.add('hidden'); return; }
    const prevKey = DOMAIN.parseBatchKey(prev);
    const dTag = prevDate ? ` (${prevDate.slice(5)})` : '';

    const older = [];
    const same = [];
    let newerCount = 0;

    tokens.forEach(tok => {
      const ck = DOMAIN.parseBatchKey(tok);
      if (tok === prev || (prevKey && ck && prevKey === ck)) {
        same.push(tok);
      } else if (prevKey && ck && ck < prevKey) {
        older.push(tok);
      } else if (prevKey && ck && ck > prevKey) {
        newerCount++;
      }
    });

    if (older.length > 0) {
      banner.className = 'mt-1.5 text-xs font-semibold rounded-r-lg px-3 py-2 border-l-4 border-rose-600 bg-rose-50/70 text-rose-900';
      banner.textContent = `FIFO 警告：批號 ${older.join('、')} 早於上次${dTag}（${prev}），請確認廠商先進先出`;
      banner.classList.remove('hidden');
    } else if (same.length > 0) {
      banner.className = 'mt-1.5 text-xs font-semibold rounded-r-lg px-3 py-2 border-l-4 border-cyan-700 bg-[#f7f8f5] text-[#181c18]';
      banner.textContent = tokens.length > 1
        ? `包含與上次${dTag}相同效期（${same.join('、')}），其餘較新`
        : `與上次${dTag}效期相同（${prev}，同一批貨）`;
      banner.classList.remove('hidden');
    } else if (newerCount > 0) {
      banner.className = 'mt-1.5 text-xs font-semibold rounded-r-lg px-3 py-2 border-l-4 border-emerald-700 bg-emerald-50/60 text-emerald-900';
      banner.textContent = tokens.length > 1
        ? `全部 ${tokens.length} 組效期皆較上次${dTag}更新（符合先進先出）`
        : `效期較上次${dTag}更新（符合先進先出）`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }

  function checkPrepFifo() {
    const prod = document.getElementById('p_product').value.trim();
    const cur = getBatchValue('prep');
    const banner = document.getElementById('p_fifoBanner');
    const hist = getCachedProductHistory(prod, currentDate);
    evaluateFifoBanner(banner, cur, hist ? hist.latestBatch : '', hist ? hist.latestDate : '');
  }

  function triggerPrepPhoto() {
    document.getElementById('p_photoInput').click();
  }

  async function handlePrepPhoto(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const dataUrl = await DOMAIN.compressImageFile(file, 1200, 0.72);
      prepPhotoBase64 = dataUrl;
      document.getElementById('p_photoPreview').src = dataUrl;
      document.getElementById('p_photoWrap').classList.remove('hidden');
    } catch (_) {
      showToast('照片讀取失敗');
    }
  }

  function clearPrepPhoto() {
    prepPhotoBase64 = '';
    const inp = document.getElementById('p_photoInput');
    if (inp) inp.value = '';
    const wrap = document.getElementById('p_photoWrap');
    if (wrap) wrap.classList.add('hidden');
  }

  function updatePrepQtyDiffHint() {
    const oStr = document.getElementById('p_orderQty').value.trim();
    const qStr = document.getElementById('p_qty').value.trim();
    const hint = document.getElementById('p_qtyDiffHint');
    const o = parseFloat(oStr), q = parseFloat(qStr);
    if (!oStr || !qStr || isNaN(o) || isNaN(q) || Math.abs(q - o) < 0.0001) {
      hint.classList.add('hidden');
      return;
    }
    const diff = Number((q - o).toFixed(3));
    const unit = document.getElementById('p_unit').value.trim() || '';
    hint.textContent = diff < 0
      ? `實到比採購少 ${Math.abs(diff)} ${unit}（短交），建議點下方「＋ 填寫備註」說明`
      : `實到比採購多 +${diff} ${unit}（超交），請確認數量`;
    hint.classList.remove('hidden');
  }

  function togglePrepNote(forceState) {
    prepNoteOpen = typeof forceState === 'boolean' ? forceState : !prepNoteOpen;
    document.getElementById('p_noteWrap').classList.toggle('hidden', !prepNoteOpen);
    document.getElementById('p_noteToggleBtn').classList.toggle('hidden', prepNoteOpen);
    if (prepNoteOpen) setTimeout(() => document.getElementById('p_note').focus(), 40);
  }

  function updateWeighRememberBtn(productName) {
    const btn = document.getElementById('weighRememberBtn');
    const info = findMasterProduct(productName);
    if (!info) { btn.classList.add('hidden'); return; }
    btn.classList.remove('hidden');
    btn.textContent = info.isWeigh ? '取消自動秤重' : '下次自動開啟';
  }

  async function toggleProductWeighPreference() {
    const prod = document.getElementById('p_product').value.trim();
    const info = findMasterProduct(prod);
    if (!info) return;
    const nextVal = !info.isWeigh;
    const btn = document.getElementById('weighRememberBtn');
    btn.disabled = true;
    btn.textContent = '儲存中...';
    try {
      await API.post('updateProductWeighFlag', { product: prod, isWeigh: nextVal });
      info.isWeigh = nextVal;
      (DAILY.schedule || []).forEach(s => { if (s.product === prod) s.isWeigh = nextVal; });
      saveLocalCache();
      updateWeighRememberBtn(prod);
      renderPrepTab();
      if (!nextVal) {
        weighBoxes = [];
        recalcWeigher();
        toggleWeigher(false);
        setUnitValue('prep', info.unit || '件');
        showToast(`已關閉「${prod}」自動秤重`);
      } else {
        showToast(`已記住「${prod}」下次自動開啟秤重`);
      }
    } catch (err) {
      showToast('更新失敗：' + err.message);
      updateWeighRememberBtn(prod);
    } finally {
      btn.disabled = false;
    }
  }

  function toggleWeigher(forceState) {
    weigherOpen = typeof forceState === 'boolean' ? forceState : !weigherOpen;
    document.getElementById('weigherPanel').classList.toggle('hidden', !weigherOpen);
    document.getElementById('weigherToggleBtn').innerHTML = weigherOpen
      ? `${ICONS.scale} 收起秤重器`
      : `${ICONS.scale} 多箱秤重 (斤)`;
    if (weigherOpen) {
      setUnitValue('prep', '斤');
      updateWeighRememberBtn(document.getElementById('p_product').value.trim());
    } else {
      const info = findMasterProduct(document.getElementById('p_product').value.trim());
      if (info && info.unit) setUnitValue('prep', info.unit);
    }
  }

  function addWeighBox() {
    const inp = document.getElementById('w_boxInput');
    const raw = inp.value.trim().replace(/[。，,]/g, '.');
    const val = parseFloat(raw);
    if (isNaN(val) || val <= 0) { showToast('請輸入大於 0 的單箱重量'); return; }
    weighBoxes.push(Number(val.toFixed(3)));
    inp.value = '';
    inp.focus();
    recalcWeigher();
  }

  function removeWeighBox(idx) {
    weighBoxes.splice(idx, 1);
    recalcWeigher();
  }

  function clearWeigherBoxes() {
    weighBoxes = [];
    recalcWeigher();
  }

  function recalcWeigher() {
    const total = Number(weighBoxes.reduce((a, b) => a + b, 0).toFixed(3));
    document.getElementById('w_boxCount').textContent = String(weighBoxes.length);
    document.getElementById('w_totalWeight').textContent = String(total);
    document.getElementById('w_boxChips').innerHTML = weighBoxes.map((w, i) => `
      <span class="inline-flex items-center gap-1 bg-white border border-emerald-200 text-emerald-900 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums">
        #${i + 1}: ${w}
        <button type="button" onclick="APP.removeWeighBox(${i})" class="text-rose-500 font-extrabold ml-0.5">×</button>
      </span>
    `).join('');

    if (weighBoxes.length > 0) {
      document.getElementById('p_qty').value = String(total);
      setUnitValue('prep', '斤');
      const noteEl = document.getElementById('p_note');
      const detailStr = `共${weighBoxes.length}箱(${weighBoxes.join('+')}=${total}斤)`;
      const cleaned = noteEl.value.replace(/共\d+箱\([^)]+\)/g, '').replace(/^｜+|｜+$/g, '').trim();
      noteEl.value = cleaned ? `${detailStr}｜${cleaned}` : detailStr;
      togglePrepNote(true);
    }
    updatePrepQtyDiffHint();
  }

  async function submitPrepReceiving(mode) {
    if (isPrepSubmitting) return;
    const markNoShow = mode === 'noshow';
    const isEarly = !markNoShow && (mode === 'early' || prepMoveMode === 'early');
    const isLate = !markNoShow && !isEarly && prepMoveMode === 'late';

    if (!markNoShow && weigherOpen) {
      const pendingW = parseFloat(document.getElementById('w_boxInput').value.trim().replace(/[。，,]/g, '.'));
      if (!isNaN(pendingW) && pendingW > 0) addWeighBox();
    }

    const product = document.getElementById('p_product').value.trim();
    const orderQty = document.getElementById('p_orderQty').value.trim();
    const qty = markNoShow ? '0' : document.getElementById('p_qty').value.trim();
    const unitVal = weigherOpen ? '斤' : (document.getElementById('p_unit').value.trim() || '件');
    if (!product) { showToast('請先輸入或選擇產品名稱'); return; }
    if (!markNoShow && !qty) { showToast('請輸入實際已交數量'); return; }

    const todayStr = DOMAIN.getTodayISO();
    let actualDate = prepRelayOrigDate || currentDate;
    let origSchedDate = prepMoveOrigDate || '';
    if (isEarly) {
      actualDate = prepRelayOrigDate || currentDate;
      if (!prepRelayOrigDate && currentDate > todayStr) {
        origSchedDate = origSchedDate || currentDate;
        actualDate = todayStr;
      } else if (!origSchedDate) {
        const upMatch = (DAILY.upcomingSchedule || []).find(s => s.product === product);
        if (upMatch) origSchedDate = upMatch.date;
      }
    } else if (isLate) {
      actualDate = prepRelayOrigDate || currentDate;
    }

    let targetId = prepEditingId || '';
    let allowNewDuplicate = false;
    if (!targetId && !markNoShow) {
      const relay = (DAILY.pendingPrepQueue || []).find(r => r.date === actualDate && r.product === product);
      if (relay) {
        targetId = relay.id;
      } else if (actualDate === currentDate) {
        const existingToday = getSameDayProductRecords(product, '').filter(r => r.status !== '待備貨收貨');
        if (existingToday.length > 0) {
          const latest = existingToday[0];
          const desc = [latest.prepTime || '', latest.qty ? `${latest.qty}${latest.unit || ''}` : '', latest.status || ''].filter(Boolean).join(' · ');
          const ok = confirm(
            `⚠️ 今日 (${currentDate.slice(5).replace('-', '/')}) 已有 ${existingToday.length} 筆「${product}」收貨紀錄（${desc}）。\n\n` +
            `請確認這是「同日再次來貨（新增第 ${existingToday.length + 1} 筆）」嗎？\n` +
            `・按「確定」＝確認再次來貨，建立新紀錄\n` +
            `・按「取消」＝返回檢查（若為同一批貨請改點「修改」）`
          );
          if (!ok) return;
          allowNewDuplicate = true;
        }
      }
    }

    const info = findMasterProduct(product);
    const schedMatch = (DAILY.schedule || []).concat(DAILY.upcomingSchedule || [], DAILY.overdueSchedule || []).find(s => s.product === product);
    const signer = getRememberedStaff('prep').name || '';
    if (!signer) {
      showToast('請先等待人員名單載入完成，或點右上角選擇收貨人員');
      return;
    }

    const targetViewDate = (isEarly || isLate) ? actualDate : currentDate;
    const payload = {
      clientTxId: makeClientTxId('prep'),
      viewDate: targetViewDate,
      allowNewDuplicate,
      id: targetId,
      date: actualDate,
      company: info ? info.company : prepNewCompany,
      vendor: info ? info.vendor : '未建檔廠商',
      product,
      spec: info ? info.spec : (schedMatch ? schedMatch.spec : ''),
      unit: unitVal,
      orderQty,
      qty,
      batch: getBatchValue('prep'),
      prepSigner: signer,
      note: document.getElementById('p_note').value.trim(),
      weighDetails: weighBoxes.slice(),
      photoBase64: prepPhotoBase64,
      markNoShow,
      isEarlyArrival: isEarly,
      isLateArrival: isLate,
      originalScheduleDate: origSchedDate
    };

    isPrepSubmitting = true;
    const submitBtn = document.getElementById('prepSubmitBtn');
    const noShowBtn = document.getElementById('prepNoShowBtn');
    const origText = submitBtn.textContent;
    submitBtn.disabled = true; noShowBtn.disabled = true;
    submitBtn.textContent = '上傳中...';

    try {
      const res = await API.post('submitReceiving', payload, 30000);
      if (payload.batch && !markNoShow) {
        updateLocalHistoryEntry(product, actualDate, { batch: payload.batch });
      }
      cancelPrepEdit();
      if (markNoShow) {
        showToast(`已標記「${product}」未到貨`);
      } else if (res.record && res.record.status === '已結案') {
        const extra = res.cancelledScheduleDate ? `並對銷原 ${res.cancelledScheduleDate.slice(5).replace('-', '/')} 排程` : '';
        showToast(`「${product}」已完成雙簽結案${extra}`);
      } else if (isEarly || isLate) {
        const tag = isEarly ? '提早來貨' : '延遲補到';
        const dStr = (res.cancelledScheduleDate || origSchedDate)
          ? `並對銷原 ${(res.cancelledScheduleDate || origSchedDate).slice(5).replace('-', '/')} 排程`
          : '並對銷排程';
        showToast(`${tag}「${product}」已完成${dStr}`);
        if (currentDate !== actualDate) {
          currentDate = actualDate;
          document.getElementById('datePicker').value = currentDate;
        }
      } else {
        showToast(`「${product}」收貨完成，已推至衛管抽驗`);
      }
      if (res && res.daily) applyDailyPayload(res.daily);
      else await loadDaily({ force: true, nocache: true });
    } catch (err) {
      showToast('上傳失敗：' + err.message);
      submitBtn.textContent = origText;
    } finally {
      isPrepSubmitting = false;
      submitBtn.disabled = false; noShowBtn.disabled = false;
      if (!prepEditingId && !prepMoveMode) submitBtn.textContent = '確認收貨';
    }
  }

  function editPrepRecord(id) {
    const rec = (DAILY.records || []).find(r => r.id === id);
    if (!rec || rec.status === '已結案') return;
    clearMoveMode();
    prepEditingId = id;
    prepRelayOrigDate = '';
    document.getElementById('prepFormHeader').textContent = `修改收貨：${rec.product}`;
    document.getElementById('prepSubmitBtn').textContent = '儲存修改';
    document.getElementById('prepNoShowBtn').classList.add('hidden');
    document.getElementById('prepCancelEditBtn').classList.remove('hidden');
    document.getElementById('prepRelayHandoffBox').classList.add('hidden');

    document.getElementById('p_product').value = rec.product;
    applyPrepProductMeta(rec.product, rec.orderQty);
    document.getElementById('p_orderQty').value = rec.orderQty || '';
    document.getElementById('p_qty').value = rec.qty || '';
    if (rec.unit) setUnitValue('prep', rec.unit);
    loadBatchIntoSide('prep', rec.batch || '');
    document.getElementById('p_note').value = rec.note || '';
    togglePrepNote(Boolean(rec.note));
    if (Array.isArray(rec.weighDetails) && rec.weighDetails.length > 0) {
      weighBoxes = rec.weighDetails.slice();
      toggleWeigher(true);
      recalcWeigher();
    }
    updatePrepQtyDiffHint();
    document.getElementById('p_qty').focus();
  }

  function cancelPrepEdit() {
    prepEditingId = null;
    prepRelayOrigDate = '';
    clearMoveMode();
    document.getElementById('prepFormHeader').textContent = '登錄到貨資訊';
    document.getElementById('prepSubmitBtn').textContent = '確認收貨';
    document.getElementById('prepNoShowBtn').classList.remove('hidden');
    document.getElementById('prepCancelEditBtn').classList.add('hidden');
    document.getElementById('prepRelayHandoffBox').classList.add('hidden');
    document.getElementById('p_product').value = '';
    document.getElementById('p_orderQty').value = '';
    document.getElementById('p_qty').value = '';
    loadBatchIntoSide('prep', '');
    document.getElementById('p_note').value = '';
    document.getElementById('p_fifoBanner').classList.add('hidden');
    togglePrepNote(false);
    clearPrepPhoto();
    weighBoxes = [];
    recalcWeigher();
    toggleWeigher(false);
    applyPrepProductMeta('', null);
  }

  async function deletePrepRecord(id) {
    if (!confirm('確定要刪除這筆尚未結案的收貨紀錄嗎？')) return;
    try {
      const res = await API.post('deleteReceiving', { id, role: 'prep', viewDate: currentDate });
      showToast('🗑️ 已刪除該筆紀錄');
      if (res && res.daily) applyDailyPayload(res.daily);
      else await loadDaily({ force: true, nocache: true });
    } catch (err) {
      showToast('刪除失敗：' + err.message);
    }
  }

  // ==================== 分頁 2：衛管驗收邏輯 ====================
  function setQcSubTab(sub) {
    qcSubTab = sub;
    qcSubTabUserPicked = true;
    renderQcTab();
  }

  function renderQcTab() {
    const sched = DAILY.schedule || [];
    const dayRecs = DAILY.records || [];
    const qcRelayQueue = DAILY.pendingQcQueue || [];

    const qcDoneMap = {};
    dayRecs.forEach(r => { if (r.qcSigner || r.status === '未到貨') qcDoneMap[r.product] = true; });
    const todayRelaySet = {};
    qcRelayQueue.forEach(r => { if (r.date === currentDate) todayRelaySet[r.product] = true; });

    const pendingSched = sched.filter(s => !qcDoneMap[s.product] && !todayRelaySet[s.product]);
    const qcRecs = dayRecs.filter(r => r.qcSigner);
    const totalSched = sched.length;
    const doneSchedCount = sched.filter(s => qcDoneMap[s.product]).length;
    const pct = totalSched > 0 ? Math.round((doneSchedCount / totalSched) * 100) : 0;

    document.getElementById('qcProgressTitle').textContent = `${currentDate.slice(5).replace('-', '/')} 驗收進度`;
    document.getElementById('qcProgressText').textContent = `${doneSchedCount} / ${totalSched} 項 (${pct}%)`;
    document.getElementById('qcProgressBar').style.width = pct + '%';

    const tabBadge = document.getElementById('qcTabBadge');
    const pendingReqs = DAILY.changeRequests || [];
    const totalQcAlerts = qcRelayQueue.length + pendingReqs.length;
    if (tabBadge) {
      tabBadge.textContent = String(totalQcAlerts);
      tabBadge.classList.toggle('hidden', totalQcAlerts === 0);
    }

    const crBar = document.getElementById('qcChangeReqShortcut');
    if (crBar) {
      if (pendingReqs.length > 0) {
        const first = pendingReqs[0];
        const actLabel = first.type === 'delete' ? '申請刪除' : '申請修改';
        document.getElementById('qcChangeReqShortcutText').textContent =
          `備貨申請異動 ${pendingReqs.length} 筆（${first.product} · ${actLabel}）`;
        crBar.classList.remove('hidden');
      } else {
        crBar.classList.add('hidden');
      }
    }

    document.getElementById('qCntHandoff').textContent = String(qcRelayQueue.length);
    document.getElementById('qCntSchedule').textContent = String(pendingSched.length);
    document.getElementById('qCntDone').textContent = String(qcRecs.length);

    ['handoff', 'schedule', 'done'].forEach(k => {
      const btn = document.getElementById('qsub-' + k);
      if (!btn) return;
      btn.className = qcSubTab === k
        ? 'qsub-btn py-2 border-b-2 border-[#181c18] text-[#181c18] font-bold transition'
        : 'qsub-btn py-2 border-b-2 border-transparent text-[#5f665f] hover:text-[#181c18] font-medium transition';
    });

    const body = document.getElementById('qcQueueBody');
    if (qcSubTab === 'handoff') {
      if (qcRelayQueue.length === 0) {
        body.innerHTML = '<div class="text-xs text-[#5f665f] text-center py-2">目前沒有備貨待抽驗項目（可切「今日清單」先驗）</div>';
      } else {
        const chips = qcRelayQueue.map(r => {
          const hist = getCachedProductHistory(r.product, currentDate);
          const isTemp = (hist && hist.hasTempHistory) || TEMP_HINT_PRODUCTS.has(r.product);
          const isDup = r.date === currentDate && qcRecs.some(d => d.product === r.product && (d.qcSigner || d.status === '已結案'));
          const dotCls = isDup ? 'bg-amber-500' : 'bg-cyan-700';
          const borderCls = isDup
            ? 'border-amber-300 bg-amber-50/50 hover:bg-amber-50'
            : 'border-[#cfd4ca] bg-[#f7f8f5] hover:bg-[#ebede8]';
          return `<button type="button" onclick="APP.loadQcHandoff('${DOMAIN.escapeAttr(r.id)}')"
            class="shrink-0 ${borderCls} text-[#181c18] border px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition">
            <span class="w-1.5 h-1.5 rounded-full ${dotCls} shrink-0"></span>
            ${isTemp ? `<span class="text-cyan-700 shrink-0" title="此品項需測溫">${ICONS.thermometer}</span>` : ''}
            <span>${DOMAIN.escapeHtml(r.product)}</span>
            <span class="text-xs font-normal text-[#5f665f] tabular-nums">${DOMAIN.escapeHtml(r.qty)}${DOMAIN.escapeHtml(r.unit)} · ${DOMAIN.escapeHtml(r.prepSigner || '備貨')}</span>
            ${isDup ? '<span class="text-xs font-semibold text-amber-800">· 疑重複</span>' : ''}
          </button>`;
        });
        body.innerHTML = renderCompactChipList(chips, qcChipsExpanded, 'APP.toggleQcChipsExpand()');
      }
    } else if (qcSubTab === 'schedule') {
      if (pendingSched.length === 0) {
        body.innerHTML = `<div class="text-xs text-[#5f665f] text-center py-2">${totalSched > 0 ? '本日清單已全部抽驗或進入待抽驗' : '本日無預排清單，請從下方輸入或點選快選'}</div>`;
      } else {
        const chips = pendingSched.map(s => {
          const hist = getCachedProductHistory(s.product, currentDate);
          const isTemp = (hist && hist.hasTempHistory) || TEMP_HINT_PRODUCTS.has(s.product);
          return `<button type="button" onclick="APP.pickQcScheduleItem('${DOMAIN.escapeAttr(s.product)}','${DOMAIN.escapeAttr(s.orderQty)}')"
            class="shrink-0 bg-[#f7f8f5] hover:bg-[#ebede8] text-[#181c18] border border-[#cfd4ca] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition">
            ${isTemp ? `<span class="text-cyan-700 shrink-0" title="此品項需測溫">${ICONS.thermometer}</span>` : ''}
            <span>${DOMAIN.escapeHtml(s.product)}</span>
          </button>`;
        });
        body.innerHTML = renderCompactChipList(chips, qcChipsExpanded, 'APP.toggleQcChipsExpand()');
      }
    } else {
      if (qcRecs.length === 0) {
        body.innerHTML = '<div class="text-xs text-[#5f665f] text-center py-2">本日尚無抽驗紀錄</div>';
      } else {
        body.innerHTML = `<div class="divide-y divide-[#ebede8] border border-[#e2e5de] rounded-lg max-h-72 overflow-y-auto">${qcRecs.map(r => {
          const isBad = r.pack === '不可以' || r.appearance === '不可以' || (r.foreign && r.foreign !== '無');
          const statusBadge = isBad
            ? '<span class="text-xs font-semibold text-rose-700">異常</span>'
            : (r.status === '已結案'
              ? '<span class="text-xs font-semibold text-emerald-800">已結案</span>'
              : '<span class="text-xs font-semibold text-cyan-800">待備貨補數</span>');
          const batchInline = r.batch ? String(r.batch).replace(/\s*\n+\s*/g, ' / ') : '';
          return `<div class="px-3 py-2.5 ${isBad ? 'bg-rose-50/40' : 'bg-white'} space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                ${getCompanyBadgeHtml(r.company)}
                <span class="font-bold text-xs sm:text-sm text-[#181c18] truncate">${DOMAIN.escapeHtml(r.product)}</span>
                ${r.qty ? `<span class="text-xs text-[#5f665f] tabular-nums">${DOMAIN.escapeHtml(r.qty)}${DOMAIN.escapeHtml(r.unit)}</span>` : ''}
              </div>
              <span class="shrink-0">${statusBadge}</span>
            </div>
            <div class="flex flex-wrap gap-1.5 text-xs text-[#5f665f]">
              ${batchInline ? `<span class="bg-[#f7f8f5] border border-[#e2e5de] px-1.5 py-0.5 rounded tabular-nums">批號 ${DOMAIN.escapeHtml(batchInline)}</span>` : ''}
              ${r.temp !== '' ? `<span class="inline-flex items-center gap-0.5 bg-cyan-50 text-cyan-900 border border-cyan-200 px-1.5 py-0.5 rounded font-semibold tabular-nums">${ICONS.thermometer}${DOMAIN.escapeHtml(r.temp)}°C</span>` : ''}
              ${r.pack ? `<span class="px-1.5 py-0.5 rounded ${r.pack === '不可以' ? 'bg-rose-100 text-rose-800 font-semibold' : 'bg-[#f7f8f5] border border-[#e2e5de]'}">包裝 ${r.pack}</span>` : ''}
              ${r.appearance ? `<span class="px-1.5 py-0.5 rounded ${r.appearance === '不可以' ? 'bg-rose-100 text-rose-800 font-semibold' : 'bg-[#f7f8f5] border border-[#e2e5de]'}">外觀 ${r.appearance}</span>` : ''}
              ${r.foreign ? `<span class="px-1.5 py-0.5 rounded ${r.foreign !== '無' ? 'bg-rose-100 text-rose-800 font-semibold' : 'bg-[#f7f8f5] border border-[#e2e5de]'}">異物 ${DOMAIN.escapeHtml(r.foreign)}</span>` : ''}
            </div>
            <div class="flex items-center justify-between text-xs text-[#5f665f] pt-0.5">
              <span>備貨 ${DOMAIN.escapeHtml(r.prepSigner || '待補')} · 衛管 ${DOMAIN.escapeHtml(r.qcSigner)}</span>
              <div class="flex items-center gap-2">
                ${r.photoUrl ? `<button type="button" onclick="APP.openImgModal('${DOMAIN.escapeAttr(r.photoUrl)}')" class="text-cyan-800 font-semibold hover:underline">照片</button>` : ''}
                <button type="button" onclick="APP.loadQcHandoff('${DOMAIN.escapeAttr(r.id)}')" class="text-[#181c18] font-semibold bg-[#f2f3ef] hover:bg-[#e5e8e1] border border-[#e2e5de] px-2 py-0.5 rounded-md transition">勘誤</button>
                <button type="button" onclick="APP.deleteQcRecord('${DOMAIN.escapeAttr(r.id)}')" class="text-rose-700 font-semibold hover:underline">刪除</button>
              </div>
            </div>
          </div>`;
        }).join('')}</div>`;
      }
    }
  }

  function pickQcScheduleItem(name) {
    const relay = (DAILY.pendingQcQueue || []).find(r => r.date === currentDate && r.product === name);
    if (relay) { loadQcHandoff(relay.id); return; }
    resetQcForm();
    document.getElementById('q_product').value = name;
    document.getElementById('q_acDropdown').classList.add('hidden');
    applyQcProductMeta(name);
  }

  function loadQcHandoff(id) {
    const rec = (DAILY.pendingQcQueue || []).concat(DAILY.records || []).find(r => r.id === id);
    if (!rec) return;
    resetQcForm();
    qcTargetId = id;
    qcEditingClosed = rec.status === '已結案';
    document.getElementById('qcFormTitle').textContent = qcEditingClosed ? `衛管勘誤：${rec.product}` : `接力抽驗：${rec.product}`;
    document.getElementById('qcFormSub').textContent = qcEditingClosed ? '可補寫多批號、修改已交數量或抽驗結果' : '已帶入備貨資料，送出即雙簽結案';
    document.getElementById('qcSubmitBtn').textContent = qcEditingClosed ? '儲存勘誤' : '完成抽驗並結案';
    document.getElementById('qcCancelBtn').classList.remove('hidden');

    document.getElementById('q_product').value = rec.product;
    document.getElementById('qcHandoffOrder').textContent = `採購：${rec.orderQty || '-'} ｜ 已交：${rec.qty || '-'} ${rec.unit}`;
    document.getElementById('qcHandoffPrep').textContent = `收貨：${rec.prepSigner || '未收'} (${rec.prepTime || '-'})`;
    const noteEl = document.getElementById('qcHandoffNote');
    const noteText = rec.note ? `備註：${DOMAIN.escapeHtml(rec.note)}` : '無備註';
    const photoLink = rec.photoUrl
      ? ` <button type="button" onclick="APP.openImgModal('${DOMAIN.escapeAttr(rec.photoUrl)}')" class="ml-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#cfd4ca] text-cyan-800 font-semibold hover:bg-[#ebede8]">${ICONS.camera} 查看備貨照片</button>`
      : '';
    noteEl.innerHTML = noteText + photoLink;

    const editQtyWrap = document.getElementById('qcEditQtyWrap');
    if (editQtyWrap) {
      if (qcEditingClosed) {
        document.getElementById('q_editQty').value = rec.qty || '';
        document.getElementById('q_editQtyUnit').textContent = rec.unit || '';
        editQtyWrap.classList.remove('hidden');
      } else {
        document.getElementById('q_editQty').value = '';
        editQtyWrap.classList.add('hidden');
      }
    }
    document.getElementById('qcHandoffBox').classList.remove('hidden');

    loadBatchIntoSide('qc', rec.batch || '');
    document.getElementById('q_note').value = rec.note || '';
    if (rec.note) toggleQcNote(true);

    if (rec.temp !== '') {
      openQcManualTemp();
      document.getElementById('q_temp').value = rec.temp;
    }
    if (rec.pack) setQcToggleUI('pack', rec.pack);
    if (rec.appearance) setQcToggleUI('appearance', rec.appearance);
    if (rec.foreign) {
      if (rec.foreign === '無') setQcForeignUI('無', '');
      else setQcForeignUI('其他', rec.foreign);
    }

    applyQcProductMeta(rec.product);
    document.getElementById('qcFormCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function applyQcProductMeta(prod) {
    const clean = String(prod || '').trim();
    const master = findMasterProduct(clean);
    const compBadge = document.getElementById('qcCompanyBadge');
    const metaEl = document.getElementById('q_metaInfo');
    const unregBox = document.getElementById('q_unregisteredBox');
    const lastBatchBtn = document.getElementById('q_lastBatchBtn');
    const tempReqTag = document.getElementById('q_tempReqTag');

    if (!clean) {
      compBadge.innerHTML = '';
      metaEl.classList.add('hidden');
      unregBox.classList.add('hidden');
      lastBatchBtn.classList.add('hidden');
      if (tempReqTag) tempReqTag.classList.add('hidden');
      document.getElementById('q_fifoBanner').classList.add('hidden');
      renderSameDayDupWarning('qc', '');
      updateQcSmartPassUI(null, '');
      return;
    }

    if (master) {
      compBadge.innerHTML = getCompanyBadgeHtml(master.company);
      unregBox.classList.add('hidden');
      metaEl.innerHTML = `<div class="flex items-center justify-between gap-2">
        <span class="truncate">廠商：${DOMAIN.escapeHtml(master.vendor || '-')}${master.spec ? ' ｜ 規格：' + DOMAIN.escapeHtml(master.spec) : ''} ｜ 單位：${DOMAIN.escapeHtml(master.unit || '件')}</span>
        <button type="button" data-name="${DOMAIN.escapeAttr(master.name)}" onclick="APP.openEditProductModal(this.dataset.name,'qc')"
          class="shrink-0 text-xs font-semibold text-[#181c18] bg-white border border-[#cfd4ca] hover:bg-[#ebede8] px-2 py-0.5 rounded-md transition">改主檔</button>
      </div>`;
      metaEl.classList.remove('hidden');
    } else {
      compBadge.innerHTML = getCompanyBadgeHtml(qcNewCompany);
      metaEl.classList.add('hidden');
      unregBox.classList.remove('hidden');
    }

    // 0ms 即時歷史紀錄（嚴格排除當天批號，取更早之前的效期）
    const hist = getCachedProductHistory(clean, currentDate);
    updateQcSmartPassUI(hist ? hist.checkPattern : null, clean);

    const needTemp = (hist && hist.hasTempHistory) || TEMP_HINT_PRODUCTS.has(clean);
    if (tempReqTag) tempReqTag.classList.toggle('hidden', !needTemp);
    if (needTemp && !qcManualTempOpen && !document.getElementById('q_temp').value) {
      document.getElementById('q_tempBox').classList.remove('hidden');
      document.getElementById('q_manualTempTrigger').classList.add('hidden');
      document.getElementById('q_closeTempBtn').classList.add('hidden');
    } else if (!qcManualTempOpen && !document.getElementById('q_temp').value) {
      document.getElementById('q_tempBox').classList.add('hidden');
      document.getElementById('q_manualTempTrigger').classList.remove('hidden');
    }

    if (hist && hist.latestBatch) {
      const dTag = hist.latestDate ? ` (${hist.latestDate.slice(5)})` : '';
      lastBatchBtn.textContent = `上次${dTag} ${hist.latestBatch}`;
      lastBatchBtn.dataset.batch = hist.latestBatch;
      lastBatchBtn.classList.remove('hidden');
    } else {
      lastBatchBtn.classList.add('hidden');
    }
    renderSameDayDupWarning('qc', clean);
    checkQcFifo();
  }

  function formatCheckPatternLabel(pat) {
    const parts = [];
    if (pat.pack) parts.push('包裝');
    if (pat.appearance) parts.push('外觀');
    if (pat.foreign) parts.push('無異物');
    return parts.length > 0 ? parts.join('＋') : '包裝＋外觀';
  }

  function updateQcSmartPassUI(pat, prodName) {
    qcCurrentPattern = pat || { pack: true, appearance: true, foreign: false, hasHistory: false };
    const lbl = formatCheckPatternLabel(qcCurrentPattern);
    document.getElementById('qcSmartPassBtn').textContent = `依慣例一鍵合格（${lbl}）`;
    const hint = document.getElementById('qcPatternHint');
    if (!prodName) hint.textContent = '選取品項後會自動比對歷史檢查慣例';
    else if (qcCurrentPattern.hasHistory) hint.textContent = `依「${prodName}」慣例對應【${lbl}】，不需填項留空`;
    else hint.textContent = `尚無歷史慣例，預設【${lbl}】，各項可自由點選`;
  }

  function applyQcSmartPass() {
    const pat = qcCurrentPattern || { pack: true, appearance: true, foreign: false };
    setQcToggleUI('pack', pat.pack ? '可以' : '');
    setQcToggleUI('appearance', pat.appearance ? '可以' : '');
    setQcForeignUI(pat.foreign ? '無' : '', '');
  }

  function applyQcAllThreePass() {
    setQcToggleUI('pack', '可以');
    setQcToggleUI('appearance', '可以');
    setQcForeignUI('無', '');
  }

  function clearQcChecks() {
    setQcToggleUI('pack', '');
    setQcToggleUI('appearance', '');
    setQcForeignUI('', '');
  }

  function applyQcLastBatch() {
    const btn = document.getElementById('q_lastBatchBtn');
    const b = btn && btn.dataset.batch;
    if (b) {
      if (qcMultiBatchOpen) {
        const emptyIdx = qcBatchRows.findIndex(r => !String(r.batch || '').trim());
        if (emptyIdx !== -1) qcBatchRows[emptyIdx].batch = b;
        else qcBatchRows.push({ batch: b, qty: '' });
        renderMultiBatchRows('qc');
        syncMultiBatchToInput('qc');
      } else {
        document.getElementById('q_batch').value = b;
      }
      checkQcFifo();
      showToast('已帶入上次批號：' + b);
    }
  }

  function checkQcFifo() {
    const prod = document.getElementById('q_product').value.trim();
    const cur = getBatchValue('qc');
    const banner = document.getElementById('q_fifoBanner');
    const hist = getCachedProductHistory(prod, currentDate);
    evaluateFifoBanner(banner, cur, hist ? hist.latestBatch : '', hist ? hist.latestDate : '');
  }

  function openQcManualTemp() {
    qcManualTempOpen = true;
    document.getElementById('q_tempBox').classList.remove('hidden');
    document.getElementById('q_manualTempTrigger').classList.add('hidden');
    document.getElementById('q_closeTempBtn').classList.remove('hidden');
    document.getElementById('q_temp').focus();
  }

  function closeQcManualTemp() {
    qcManualTempOpen = false;
    document.getElementById('q_temp').value = '';
    document.getElementById('q_tempBox').classList.add('hidden');
    document.getElementById('q_manualTempTrigger').classList.remove('hidden');
  }

  function toggleQcTempSign() {
    const el = document.getElementById('q_temp');
    const v = el.value.trim();
    el.value = !v ? '-' : (v.startsWith('-') ? v.slice(1) : '-' + v);
    el.focus();
  }

  function setQcToggleUI(field, val) {
    qcFormState[field] = val;
    document.querySelectorAll(`.q-toggle[data-qfield="${field}"]`).forEach(b => {
      b.className = 'q-toggle py-2 rounded-lg border border-[#cfd4ca] bg-[#f7f8f5] text-xs font-bold text-[#5f665f] transition';
      if (val && b.dataset.qval === val) {
        b.className = val === '可以'
          ? 'q-toggle py-2 rounded-lg border-2 border-emerald-700 bg-emerald-50 text-emerald-800 text-xs font-bold transition'
          : 'q-toggle py-2 rounded-lg border-2 border-rose-600 bg-rose-50 text-rose-700 text-xs font-bold transition';
      }
    });
    updateAbnormalHint();
  }

  function toggleQcChoice(btn) {
    setQcToggleUI(btn.dataset.qfield, qcFormState[btn.dataset.qfield] === btn.dataset.qval ? '' : btn.dataset.qval);
  }

  function setQcForeignUI(mode, txt) {
    qcFormState.foreignMode = mode;
    const input = document.getElementById('q_foreignText');
    document.querySelectorAll('.q-toggle[data-qfield="foreignMode"]').forEach(b => {
      b.className = 'q-toggle py-2 rounded-lg border border-[#cfd4ca] bg-[#f7f8f5] text-xs font-bold text-[#5f665f] transition';
      if (mode && b.dataset.qval === mode) {
        b.className = mode === '無'
          ? 'q-toggle py-2 rounded-lg border-2 border-emerald-700 bg-emerald-50 text-emerald-800 text-xs font-bold transition'
          : 'q-toggle py-2 rounded-lg border-2 border-rose-600 bg-rose-50 text-rose-700 text-xs font-bold transition';
      }
    });
    if (mode === '其他') { input.classList.remove('hidden'); input.value = txt || ''; }
    else { input.classList.add('hidden'); input.value = ''; }
    updateAbnormalHint();
  }

  function toggleQcForeign(btn) {
    setQcForeignUI(qcFormState.foreignMode === btn.dataset.qval ? '' : btn.dataset.qval, '');
  }

  function updateAbnormalHint() {
    const isBad = qcFormState.pack === '不可以' || qcFormState.appearance === '不可以' || qcFormState.foreignMode === '其他';
    document.getElementById('q_abnormalHint').classList.toggle('hidden', !isBad);
    if (isBad && !qcNoteOpen) toggleQcNote(true);
  }

  function toggleQcNote(forceState) {
    qcNoteOpen = typeof forceState === 'boolean' ? forceState : !qcNoteOpen;
    document.getElementById('q_noteWrap').classList.toggle('hidden', !qcNoteOpen);
    document.getElementById('q_noteToggleBtn').classList.toggle('hidden', qcNoteOpen);
    if (qcNoteOpen) setTimeout(() => document.getElementById('q_note').focus(), 40);
  }

  function triggerQcPhoto() {
    document.getElementById('q_photoInput').click();
  }

  async function handleQcPhoto(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const dataUrl = await DOMAIN.compressImageFile(file, 1200, 0.72);
      qcFormState.photoBase64 = dataUrl;
      qcPhotoOpen = true;
      document.getElementById('q_photoPreview').src = dataUrl;
      document.getElementById('q_photoWrap').classList.remove('hidden');
      document.getElementById('q_photoHint').textContent = '照片已壓縮就緒';
    } catch (_) {
      showToast('照片讀取失敗');
    }
  }

  function clearQcPhoto() {
    qcFormState.photoBase64 = '';
    qcPhotoOpen = false;
    document.getElementById('q_photoInput').value = '';
    document.getElementById('q_photoWrap').classList.add('hidden');
  }

  async function submitQcInspection() {
    if (isQcSubmitting) return;
    const prod = document.getElementById('q_product').value.trim();
    if (!prod) { showToast('請先輸入或選擇要驗收的品項'); return; }

    let targetId = qcTargetId || '';
    let isAutoRelay = false;
    let allowNewDuplicate = false;
    if (!targetId) {
      const relay = (DAILY.pendingQcQueue || []).find(r => r.date === currentDate && r.product === prod);
      if (relay) {
        targetId = relay.id;
        isAutoRelay = true;
      } else {
        const existingToday = getSameDayProductRecords(prod, '').filter(r => r.qcSigner || r.status === '已結案');
        if (existingToday.length > 0) {
          const latest = existingToday[0];
          const desc = [latest.qcTime || latest.prepTime || '', latest.qty ? `${latest.qty}${latest.unit || ''}` : '', latest.status || ''].filter(Boolean).join(' · ');
          const ok = confirm(
            `今日 (${currentDate.slice(5).replace('-', '/')}) 已有 ${existingToday.length} 筆「${prod}」驗收紀錄（${desc}）。\n\n` +
            `請確認這是「同日再次來貨（新增第 ${existingToday.length + 1} 筆）」嗎？\n` +
            `・按「確定」＝確認再次來貨，建立新紀錄\n` +
            `・按「取消」＝返回檢查（若為同一批貨請改點「勘誤」）`
          );
          if (!ok) return;
          allowNewDuplicate = true;
        }
      }
    }

    const master = findMasterProduct(prod);
    const schedMatch = (DAILY.schedule || []).find(s => s.product === prod);
    const tempVisible = !document.getElementById('q_tempBox').classList.contains('hidden');
    const foreign = qcFormState.foreignMode === '無' ? '無' : (qcFormState.foreignMode === '其他' ? (document.getElementById('q_foreignText').value.trim() || '有異物') : '');
    const qcSigner = getRememberedStaff('qc').name || '';
    if (!qcSigner) {
      showToast('請先等待人員名單載入完成，或點右上角選擇衛管人員');
      return;
    }
    const customUnitEl = document.getElementById('q_unit');
    const unitVal = master ? master.unit : ((customUnitEl && customUnitEl.value.trim()) || (schedMatch ? schedMatch.unit : '件'));

    const editQtyEl = document.getElementById('q_editQty');
    const editedQty = (qcEditingClosed && editQtyEl && editQtyEl.value.trim()) ? editQtyEl.value.trim() : undefined;
    const payload = {
      clientTxId: makeClientTxId('qc'),
      viewDate: currentDate,
      allowNewDuplicate,
      id: targetId,
      isAutoRelay,
      date: currentDate,
      company: master ? master.company : qcNewCompany,
      vendor: master ? master.vendor : '未建檔廠商',
      product: prod,
      spec: master ? master.spec : (schedMatch ? schedMatch.spec : ''),
      unit: unitVal,
      orderQty: schedMatch ? schedMatch.orderQty : '',
      qty: editedQty,
      batch: getBatchValue('qc'),
      temp: tempVisible ? document.getElementById('q_temp').value.trim() : '',
      pack: qcFormState.pack,
      appearance: qcFormState.appearance,
      foreign,
      note: document.getElementById('q_note').value.trim(),
      qcSigner,
      photoBase64: qcFormState.photoBase64
    };

    isQcSubmitting = true;
    const btn = document.getElementById('qcSubmitBtn');
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '上傳中...';

    try {
      const res = await API.post('submitQC', payload, 30000);
      // 即時更新本機歷史索引（保留當天之前的 pb/pd，避免覆蓋上一次效期）
      updateLocalHistoryEntry(prod, currentDate, {
        batch: payload.batch,
        temp: payload.temp,
        pack: payload.pack,
        appearance: payload.appearance,
        foreign: payload.foreign
      });
      resetQcForm();
      if (res.record && res.record.status === '已結案') {
        showToast(`「${prod}」雙簽結案完成（${qcSigner}）`);
      } else {
        showToast(`「${prod}」抽驗完成，已推送給備貨補數量`);
      }
      if (res && res.daily) applyDailyPayload(res.daily);
      else await loadDaily({ force: true, nocache: true });
    } catch (err) {
      showToast('驗收上傳失敗：' + err.message);
      btn.textContent = origText;
    } finally {
      isQcSubmitting = false;
      btn.disabled = false;
      if (!qcTargetId) btn.textContent = '完成品質抽驗';
    }
  }

  function resetQcForm() {
    qcTargetId = null; qcEditingClosed = false; qcManualTempOpen = false;
    updateQcSmartPassUI(null, '');
    document.getElementById('qcFormTitle').textContent = '品質抽驗登錄';
    document.getElementById('qcFormSub').textContent = '可接力備貨完成，或先於備貨提前抽驗';
    document.getElementById('qcSubmitBtn').textContent = '完成品質抽驗';
    document.getElementById('qcCompanyBadge').innerHTML = '';
    document.getElementById('qcHandoffBox').classList.add('hidden');
    syncQcDirectDeleteBtn(false);
    const editQtyWrap = document.getElementById('qcEditQtyWrap');
    if (editQtyWrap) editQtyWrap.classList.add('hidden');
    const editQtyInp = document.getElementById('q_editQty');
    if (editQtyInp) editQtyInp.value = '';
    document.getElementById('qcCancelBtn').classList.add('hidden');
    document.getElementById('q_product').value = '';
    loadBatchIntoSide('qc', '');
    document.getElementById('q_temp').value = '';
    document.getElementById('q_note').value = '';
    document.getElementById('q_metaInfo').classList.add('hidden');
    renderSameDayDupWarning('qc', '');
    document.getElementById('q_unregisteredBox').classList.add('hidden');
    document.getElementById('q_lastBatchBtn').classList.add('hidden');
    document.getElementById('q_fifoBanner').classList.add('hidden');
    document.getElementById('q_tempBox').classList.add('hidden');
    const tempReqTag = document.getElementById('q_tempReqTag');
    if (tempReqTag) tempReqTag.classList.add('hidden');
    document.getElementById('q_manualTempTrigger').classList.remove('hidden');
    qcFormState = { pack: '', appearance: '', foreignMode: '', photoBase64: '' };
    setQcToggleUI('pack', ''); setQcToggleUI('appearance', ''); setQcForeignUI('', '');
    toggleQcNote(false);
    clearQcPhoto();
  }

  async function deleteCurrentQcPending() {
    const targetId = qcTargetId;
    if (!targetId || qcEditingClosed) return;
    const rec = (DAILY.pendingQcQueue || []).concat(DAILY.records || []).find(r => r.id === targetId);
    const prod = rec ? rec.product : (document.getElementById('q_product').value.trim() || targetId);
    const qtyInfo = rec && rec.qty ? `${rec.qty}${rec.unit || ''}` : '無數量';
    const hasSameDayClosed = getSameDayProductRecords(prod, targetId).some(r => r.qcSigner || r.status === '已結案');
    const msg = hasSameDayClosed
      ? `確定刪除這筆重複的待抽驗紀錄「${prod}」（${qtyInfo}）嗎？\n（原本已驗收結案的紀錄會完整保留，不受影響）`
      : `確定刪除這筆待抽驗紀錄「${prod}」（${qtyInfo}）嗎？\n刪除後將一併從試算表與待抽驗清單移除。`;
    if (!confirm(msg)) return;
    try {
      const res = await API.post('deleteReceiving', { id: targetId, role: 'qc', viewDate: currentDate });
      resetQcForm();
      showToast(hasSameDayClosed ? `已刪除重複待抽驗「${prod}」（原紀錄保留）` : `已刪除待抽驗「${prod}」`);
      if (res && res.daily) applyDailyPayload(res.daily);
      else await loadDaily({ force: true, nocache: true });
    } catch (err) {
      showToast('刪除失敗：' + err.message);
    }
  }

  async function deleteQcRecord(id) {
    const rec = (DAILY.records || []).concat(DAILY.pendingQcQueue || []).find(r => r.id === id);
    const label = rec
      ? `「${rec.product}」（${rec.qty ? rec.qty + (rec.unit || '') : '無數量'} · ${rec.status}）`
      : id;
    if (!confirm(`確定要永久刪除 ${label} 這筆驗收紀錄嗎？\n刪除後將一併從試算表與電子表單移除。`)) return;
    try {
      const res = await API.post('deleteReceiving', { id, role: 'qc', viewDate: currentDate });
      if (qcTargetId === id) resetQcForm();
      showToast('已刪除該筆驗收紀錄');
      if (res && res.daily) applyDailyPayload(res.daily);
      else await loadDaily({ force: true, nocache: true });
    } catch (err) {
      showToast('刪除失敗：' + err.message);
    }
  }

  // ==================== 備貨異動申請 & 衛管核准 ====================
  function openChangeReqModal(recordId) {
    const rec = (DAILY.records || []).find(r => r.id === recordId);
    if (!rec) return;
    changeReqTargetId = recordId;
    const existing = (DAILY.changeRequests || []).find(cr => cr.recordId === recordId);
    changeReqType = existing ? existing.type : 'edit';
    const summary = `${rec.product} · ${rec.qty || '0'}${rec.unit || ''} · ${rec.batch ? '批號 ' + String(rec.batch).replace(/\n+/g, '/') : '無批號'}`;
    document.getElementById('crTargetSummary').textContent = summary;
    document.getElementById('crReasonInput').value = existing ? existing.reason : '';
    selectChangeReqType(changeReqType);
    document.getElementById('changeReqModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('crReasonInput').focus(), 40);
  }

  function selectChangeReqType(type) {
    changeReqType = type === 'delete' ? 'delete' : 'edit';
    const editBtn = document.getElementById('crTypeEditBtn');
    const delBtn = document.getElementById('crTypeDelBtn');
    if (editBtn) {
      editBtn.className = changeReqType === 'edit'
        ? 'py-2 rounded-xl text-xs font-extrabold border-2 border-amber-500 bg-amber-50 text-amber-950 transition'
        : 'py-2 rounded-xl text-xs font-bold border border-slate-200 bg-slate-50 text-slate-500 transition';
    }
    if (delBtn) {
      delBtn.className = changeReqType === 'delete'
        ? 'py-2 rounded-xl text-xs font-extrabold border-2 border-rose-500 bg-rose-50 text-rose-800 transition'
        : 'py-2 rounded-xl text-xs font-bold border border-slate-200 bg-slate-50 text-slate-500 transition';
    }
  }

  function closeChangeReqModal() {
    changeReqTargetId = '';
    document.getElementById('changeReqModal').classList.add('hidden');
  }

  async function submitChangeRequest() {
    const reason = document.getElementById('crReasonInput').value.trim();
    if (!changeReqTargetId) return;
    if (!reason) { showToast('請填寫要調整的內容或刪除原因'); return; }
    const btn = document.getElementById('crSubmitBtn');
    btn.disabled = true;
    btn.textContent = '⏳ 送出中...';
    try {
      const requester = getRememberedStaff('prep').name || '備貨人員';
      const res = await API.post('requestRecordChange', {
        recordId: changeReqTargetId,
        type: changeReqType,
        reason,
        requester,
        viewDate: currentDate
      });
      closeChangeReqModal();
      showToast('📨 已送出異動申請，待衛管確認處理');
      if (res && res.daily) applyDailyPayload(res.daily);
      else await loadDaily({ force: true, nocache: true });
    } catch (err) {
      showToast('送出申請失敗：' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '送出給衛管確認';
    }
  }

  function openQcChangeReqModal() {
    renderQcChangeReqModal();
    document.getElementById('qcChangeReqModal').classList.remove('hidden');
  }

  function closeQcChangeReqModal() {
    document.getElementById('qcChangeReqModal').classList.add('hidden');
  }

  function renderQcChangeReqModal() {
    const listEl = document.getElementById('qcChangeReqList');
    if (!listEl) return;
    const reqs = DAILY.changeRequests || [];
    if (reqs.length === 0) {
      listEl.innerHTML = '<div class="text-xs text-slate-400 text-center py-6">目前沒有待處理的備貨異動申請</div>';
      return;
    }
    listEl.innerHTML = reqs.map(cr => {
      const isDel = cr.type === 'delete';
      const tag = isDel
        ? '<span class="text-[10px] font-extrabold bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">申請刪除</span>'
        : '<span class="text-[10px] font-extrabold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">申請修改</span>';
      const batchStr = cr.batch ? String(cr.batch).replace(/\s*\n+\s*/g, ' / ') : '無批號';
      const actionBtn = isDel
        ? `<button type="button" onclick="APP.approveDeleteChangeReq('${DOMAIN.escapeAttr(cr.recordId)}')" class="flex-1 py-2 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-700 text-white transition">🗑️ 核准並刪除</button>`
        : `<button type="button" onclick="APP.openEditFromChangeReq('${DOMAIN.escapeAttr(cr.recordId)}','${DOMAIN.escapeAttr(cr.date || '')}')" class="flex-1 py-2 rounded-xl text-xs font-extrabold bg-sky-600 hover:bg-sky-700 text-white transition">✏️ 帶入勘誤修改</button>`;
      return `<div class="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            ${getCompanyBadgeHtml(cr.company)}
            <span class="font-extrabold text-sm text-slate-900 truncate">${DOMAIN.escapeHtml(cr.product)}</span>
            <span class="text-[11px] text-slate-400 tabular-nums">${DOMAIN.escapeHtml((cr.date || '').slice(5))}</span>
          </div>
          ${tag}
        </div>
        <div class="text-[11px] text-slate-500">原資料：${DOMAIN.escapeHtml(cr.qty || '-')}${DOMAIN.escapeHtml(cr.unit || '')} · 批號 ${DOMAIN.escapeHtml(batchStr)} · 備貨:${DOMAIN.escapeHtml(cr.prepSigner || '-')}</div>
        <div class="text-xs font-bold text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-2">
          ${DOMAIN.escapeHtml(cr.requester || '備貨')}（${DOMAIN.escapeHtml((cr.createdAt || '').slice(5))}）：${DOMAIN.escapeHtml(cr.reason)}
        </div>
        <div class="flex items-center gap-2 pt-0.5">
          ${actionBtn}
          <button type="button" onclick="APP.rejectChangeReq('${DOMAIN.escapeAttr(cr.recordId)}')" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 transition">駁回／忽略</button>
        </div>
      </div>`;
    }).join('');
  }

  async function approveDeleteChangeReq(recordId) {
    if (!confirm('確定核准備貨的刪除申請，並將此筆紀錄永久刪除嗎？')) return;
    try {
      const res = await API.post('resolveRecordChange', { recordId, decision: 'approve_delete', viewDate: currentDate });
      showToast('🗑️ 已核准並刪除該筆紀錄');
      if (res && res.daily) applyDailyPayload(res.daily);
      else await loadDaily({ force: true, nocache: true });
      renderQcChangeReqModal();
      if (!(DAILY.changeRequests && DAILY.changeRequests.length)) closeQcChangeReqModal();
    } catch (err) {
      showToast('核准刪除失敗：' + err.message);
    }
  }

  async function rejectChangeReq(recordId) {
    if (!confirm('確定駁回此筆異動申請並維持原紀錄不變嗎？')) return;
    try {
      const res = await API.post('resolveRecordChange', { recordId, decision: 'reject', viewDate: currentDate });
      showToast('已清除該筆異動申請');
      if (res && res.daily) applyDailyPayload(res.daily);
      else await loadDaily({ force: true, nocache: true });
      renderQcChangeReqModal();
      if (!(DAILY.changeRequests && DAILY.changeRequests.length)) closeQcChangeReqModal();
    } catch (err) {
      showToast('操作失敗：' + err.message);
    }
  }

  async function openEditFromChangeReq(recordId, recDate) {
    closeQcChangeReqModal();
    if (recDate && recDate !== currentDate) {
      currentDate = recDate;
      document.getElementById('datePicker').value = currentDate;
      await loadDaily({ force: true, nocache: true });
    }
    loadQcHandoff(recordId);
    showToast('✏️ 已帶入該筆紀錄，修改後按「儲存勘誤」即完成處理');
  }

  // ==================== 新增／修改／查詢產品與廠商主檔彈窗 ====================
  function getUniqueVendors() {
    const set = new Set();
    (BOOT.products || []).forEach(p => { if (p.vendor) set.add(p.vendor.trim()); });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  }

  function refreshVendorDatalist() {
    const dl = document.getElementById('existingVendorsList');
    if (!dl) return;
    dl.innerHTML = getUniqueVendors().map(v => `<option value="${DOMAIN.escapeAttr(v)}"></option>`).join('');
  }

  function applyMasterProductsUpdate(products) {
    if (Array.isArray(products)) {
      BOOT.products = products;
    }
    saveLocalCache();
    refreshVendorDatalist();
    updateMasterCountBadges();
    const mm = document.getElementById('masterManagerModal');
    if (mm && !mm.classList.contains('hidden')) {
      renderMasterManagerList();
    }
  }

  function openAddProductModal(sourceSide, presetVendor, presetName) {
    addProdSourceSide = sourceSide || '';
    addProdEditMode = false;
    addProdOrigName = '';
    addProdOrigVendor = '';
    addProdOrigCompany = '';
    addProdRowNum = 0;
    refreshVendorDatalist();

    const isPrep = sourceSide === 'prep';
    const isQc = sourceSide === 'qc';
    const preName = isPrep
      ? document.getElementById('p_product').value.trim()
      : (isQc ? document.getElementById('q_product').value.trim() : (presetName ? String(presetName).trim() : ''));
    const preUnit = isPrep
      ? (document.getElementById('p_unit').value.trim() || '件')
      : (isQc ? (document.getElementById('q_unit').value.trim() || '件') : '箱');
    const preComp = isPrep ? prepNewCompany : (isQc ? qcNewCompany : (masterMgrCompany !== 'ALL' ? masterMgrCompany : '注春'));

    document.getElementById('ap_modalTitle').textContent = '➕ 新增產品／新廠商至主檔';
    document.getElementById('ap_modalSub').textContent = '存檔直接寫入《產品主檔》，立即生效免開試算表';
    document.getElementById('ap_saveBtn').textContent = '💾 寫入產品主檔';
    document.getElementById('ap_disableBtn').classList.add('hidden');
    document.getElementById('ap_renameHint').classList.add('hidden');
    document.getElementById('ap_syncRecordsWrap').classList.add('hidden');
    document.getElementById('ap_syncRecords').checked = false;

    selectAddProdCompany(preComp);
    document.getElementById('ap_vendor').value = presetVendor ? String(presetVendor).trim() : '';
    document.getElementById('ap_name').value = preName;
    document.getElementById('ap_spec').value = '';
    document.getElementById('ap_unit').value = preUnit;
    document.getElementById('ap_isWeigh').checked = (preUnit === '斤' && weigherOpen);
    document.getElementById('ap_alias').value = '';
    document.getElementById('ap_note').value = '';
    onAddProdVendorInput();
    document.getElementById('addProductModal').classList.remove('hidden');
    setTimeout(() => {
      const vEl = document.getElementById('ap_vendor');
      const nEl = document.getElementById('ap_name');
      if (vEl && vEl.value.trim() && nEl) nEl.focus();
      else if (vEl) vEl.focus();
    }, 80);
  }

  function openEditProductModal(productName, sourceSide) {
    const p = findMasterProduct(productName);
    if (!p) {
      showToast('主檔中找不到該品項，請先點 ↻ 重新讀取');
      return;
    }
    addProdSourceSide = sourceSide || '';
    addProdEditMode = true;
    addProdOrigName = p.name;
    addProdOrigVendor = p.vendor || '';
    addProdOrigCompany = p.company || '注春';
    addProdRowNum = Number(p.rowNum || 0);
    refreshVendorDatalist();

    document.getElementById('ap_modalTitle').textContent = '✏️ 修改產品／廠商主檔';
    document.getElementById('ap_modalSub').textContent = '修改後立即更新《產品主檔》，免開試算表';
    document.getElementById('ap_saveBtn').textContent = '💾 儲存修改';
    document.getElementById('ap_disableBtn').classList.remove('hidden');
    document.getElementById('ap_renameHint').classList.add('hidden');
    document.getElementById('ap_syncRecordsWrap').classList.add('hidden');
    document.getElementById('ap_syncRecords').checked = false;

    selectAddProdCompany(p.company || '注春');
    document.getElementById('ap_vendor').value = p.vendor || '';
    document.getElementById('ap_name').value = p.name || '';
    document.getElementById('ap_spec').value = p.spec || '';
    document.getElementById('ap_unit').value = p.unit || '箱';
    document.getElementById('ap_isWeigh').checked = Boolean(p.isWeigh);
    document.getElementById('ap_alias').value = p.alias || '';
    document.getElementById('ap_note').value = p.note || '';
    onAddProdVendorInput();
    onAddProdFieldChange();
    document.getElementById('addProductModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('ap_name').focus(), 80);
  }

  function closeAddProductModal() {
    document.getElementById('addProductModal').classList.add('hidden');
  }

  function selectAddProdCompany(comp) {
    addProdCompany = comp;
    document.querySelectorAll('.ap-comp-btn').forEach(b => {
      const active = b.textContent.trim() === comp;
      b.className = active
        ? 'ap-comp-btn py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 bg-slate-900 text-white transition'
        : 'ap-comp-btn py-2 rounded-xl text-xs font-bold border border-slate-200 bg-slate-50 text-slate-700 transition';
    });
    onAddProdFieldChange();
  }

  function onAddProdVendorInput() {
    const val = document.getElementById('ap_vendor').value.trim();
    const badge = document.getElementById('ap_newVendorBadge');
    if (!val) { badge.classList.add('hidden'); return; }
    const exists = getUniqueVendors().includes(val);
    badge.classList.toggle('hidden', exists);
  }

  function onAddProdFieldChange() {
    const renameHint = document.getElementById('ap_renameHint');
    const syncWrap = document.getElementById('ap_syncRecordsWrap');
    if (!addProdEditMode) {
      if (renameHint) renameHint.classList.add('hidden');
      if (syncWrap) syncWrap.classList.add('hidden');
      return;
    }
    const vendor = document.getElementById('ap_vendor').value.trim();
    const name = document.getElementById('ap_name').value.trim();
    const nameChanged = Boolean(name && name !== addProdOrigName);
    const coreChanged = nameChanged || vendor !== addProdOrigVendor || addProdCompany !== addProdOrigCompany;
    if (renameHint) renameHint.classList.toggle('hidden', !nameChanged);
    if (syncWrap) syncWrap.classList.toggle('hidden', !coreChanged);
  }

  async function submitAddProductMaster() {
    const vendor = document.getElementById('ap_vendor').value.trim();
    const name = document.getElementById('ap_name').value.trim();
    const spec = document.getElementById('ap_spec').value.trim();
    const unit = document.getElementById('ap_unit').value.trim();
    const isWeigh = document.getElementById('ap_isWeigh').checked;
    const alias = document.getElementById('ap_alias').value.trim();
    const note = document.getElementById('ap_note').value.trim();
    const syncRecords = Boolean(addProdEditMode && document.getElementById('ap_syncRecords').checked);

    if (!vendor) { showToast('請輸入或選擇廠商簡稱'); return; }
    if (!name) { showToast('請輸入產品名稱'); return; }
    if (!unit) { showToast('請輸入計量單位'); return; }

    const btn = document.getElementById('ap_saveBtn');
    const disBtn = document.getElementById('ap_disableBtn');
    const wasEdit = addProdEditMode;
    const origName = addProdOrigName;
    btn.disabled = true;
    if (disBtn) disBtn.disabled = true;
    btn.textContent = wasEdit ? '儲存中...' : '寫入中...';
    try {
      let res;
      if (wasEdit) {
        res = await API.post('updateProductMaster', {
          rowNum: addProdRowNum,
          origName: origName,
          company: addProdCompany,
          vendor,
          name,
          spec,
          unit,
          isWeigh,
          alias,
          note,
          syncRecords
        });
        if (HISTORY_MAP && origName && name !== origName && HISTORY_MAP[origName] && !HISTORY_MAP[name]) {
          HISTORY_MAP[name] = HISTORY_MAP[origName];
        }
        if (Array.isArray(res.products)) {
          applyMasterProductsUpdate(res.products);
        } else if (res.product) {
          applyMasterProductsUpdate((BOOT.products || []).map(p => (p.name === origName ? res.product : p)));
        }
        closeAddProductModal();
        const extras = [
          res.updatedScheduleCount ? `排程 ${res.updatedScheduleCount} 筆` : '',
          res.updatedRecordCount ? `紀錄 ${res.updatedRecordCount} 筆` : ''
        ].filter(Boolean);
        showToast(extras.length ? `✅ 已修改「${name}」（同步 ${extras.join('、')}）` : `✅ 已儲存「${name}」主檔修改！`);
      } else {
        res = await API.post('addProductMaster', {
          company: addProdCompany,
          vendor,
          name,
          spec,
          unit,
          isWeigh,
          alias,
          note
        });
        if (Array.isArray(res.products)) {
          applyMasterProductsUpdate(res.products);
        } else if (res.product) {
          applyMasterProductsUpdate((BOOT.products || []).concat([res.product]));
        }
        closeAddProductModal();
        showToast(`✅ 已建檔「${name}」（${vendor}），立即可用！`);
      }

      const pInput = document.getElementById('p_product');
      const qInput = document.getElementById('q_product');
      if (addProdSourceSide === 'prep' || (wasEdit && pInput && pInput.value.trim() === origName)) {
        if (pInput) pInput.value = name;
        applyPrepProductMeta(name, null);
      }
      if (addProdSourceSide === 'qc' || (wasEdit && qInput && qInput.value.trim() === origName)) {
        if (qInput) qInput.value = name;
        applyQcProductMeta(name);
      }
      if (wasEdit && (res.updatedScheduleCount > 0 || res.updatedRecordCount > 0)) {
        await loadDaily({ force: true, nocache: true });
      }
    } catch (err) {
      showToast((wasEdit ? '修改失敗：' : '建檔失敗：') + err.message);
    } finally {
      btn.disabled = false;
      if (disBtn) disBtn.disabled = false;
      btn.textContent = addProdEditMode ? '💾 儲存修改' : '💾 寫入產品主檔';
    }
  }

  async function disableEditingProductMaster() {
    if (!addProdEditMode || !addProdOrigName) return;
    const targetName = addProdOrigName;
    const ok = confirm(
      `確定要停用「${targetName}」嗎？\n\n` +
      `・停用後不會再出現於主檔搜尋與下拉選單\n` +
      `・既有驗收紀錄完整保留，日後可隨時在試算表改回「啟用」`
    );
    if (!ok) return;

    const btn = document.getElementById('ap_saveBtn');
    const disBtn = document.getElementById('ap_disableBtn');
    btn.disabled = true;
    disBtn.disabled = true;
    disBtn.textContent = '停用中...';
    try {
      const res = await API.post('updateProductMaster', {
        rowNum: addProdRowNum,
        origName: targetName,
        disable: true
      });
      if (Array.isArray(res.products)) {
        applyMasterProductsUpdate(res.products);
      } else {
        applyMasterProductsUpdate((BOOT.products || []).filter(p => p.name !== targetName));
      }
      closeAddProductModal();
      showToast(`🚫 已停用「${targetName}」`);

      const pInput = document.getElementById('p_product');
      const qInput = document.getElementById('q_product');
      if (pInput && pInput.value.trim() === targetName) applyPrepProductMeta(targetName, null);
      if (qInput && qInput.value.trim() === targetName) applyQcProductMeta(targetName);
    } catch (err) {
      showToast('停用失敗：' + err.message);
    } finally {
      btn.disabled = false;
      disBtn.disabled = false;
      disBtn.textContent = '🚫 停用';
    }
  }

  // ==================== 主檔查詢與管理彈窗 ====================
  function openMasterManagerModal(tab) {
    masterMgrTab = tab === 'vendors' ? 'vendors' : 'products';
    masterMgrVendorFilter = null;
    const inp = document.getElementById('mmSearchInput');
    if (inp) inp.value = '';
    setMasterManagerTab(masterMgrTab);
    document.getElementById('masterManagerModal').classList.remove('hidden');
  }

  function closeMasterManagerModal() {
    document.getElementById('masterManagerModal').classList.add('hidden');
  }

  function setMasterManagerTab(tab) {
    masterMgrTab = tab === 'vendors' ? 'vendors' : 'products';
    const pBtn = document.getElementById('mmTab-products');
    const vBtn = document.getElementById('mmTab-vendors');
    if (pBtn) {
      pBtn.className = masterMgrTab === 'products'
        ? 'py-1.5 rounded-lg bg-white text-slate-900 shadow-xs font-extrabold transition'
        : 'py-1.5 rounded-lg text-slate-500 hover:text-slate-800 transition';
    }
    if (vBtn) {
      vBtn.className = masterMgrTab === 'vendors'
        ? 'py-1.5 rounded-lg bg-white text-slate-900 shadow-xs font-extrabold transition'
        : 'py-1.5 rounded-lg text-slate-500 hover:text-slate-800 transition';
    }
    const compBar = document.getElementById('mmCompanyFilterBar');
    if (compBar) compBar.classList.toggle('hidden', masterMgrTab !== 'products');
    const inp = document.getElementById('mmSearchInput');
    if (inp) {
      inp.placeholder = masterMgrTab === 'products'
        ? '搜尋品名、廠商、規格、別名...'
        : '搜尋廠商名稱或旗下產品...';
    }
    renderMasterManagerList();
  }

  function setMasterManagerCompany(comp) {
    masterMgrCompany = comp || 'ALL';
    renderMasterManagerList();
  }

  function clearMasterSearch() {
    const inp = document.getElementById('mmSearchInput');
    if (inp) { inp.value = ''; inp.focus(); }
    renderMasterManagerList();
  }

  function clearMasterVendorFilter() {
    masterMgrVendorFilter = null;
    renderMasterManagerList();
  }

  function filterMasterByVendor(vendor) {
    masterMgrVendorFilter = String(vendor ?? '');
    masterMgrCompany = 'ALL';
    const inp = document.getElementById('mmSearchInput');
    if (inp) inp.value = '';
    setMasterManagerTab('products');
  }

  function openAddProductForVendor(vendor) {
    const clean = String(vendor || '').trim();
    const match = clean ? (BOOT.products || []).find(p => (p.vendor || '').trim() === clean) : null;
    openAddProductModal('manager', clean);
    if (match && match.company) selectAddProdCompany(match.company);
  }

  async function refreshMasterData() {
    showToast('🔄 重新讀取主檔中...');
    try {
      const res = await API.get('getBootstrapData', {}, 18000, 1);
      if (Array.isArray(res.products)) {
        applyMasterProductsUpdate(res.products);
        showToast(`✅ 主檔已同步（共 ${res.products.length} 項）`);
      }
    } catch (err) {
      showToast('讀取失敗：' + err.message);
    }
  }

  function renderMasterManagerList() {
    const products = BOOT.products || [];
    const vendorsList = getUniqueVendors();

    const pCntEl = document.getElementById('mmProdTabCount');
    const vCntEl = document.getElementById('mmVendorTabCount');
    const sumEl = document.getElementById('mmSummaryText');
    if (pCntEl) pCntEl.textContent = String(products.length);
    if (vCntEl) vCntEl.textContent = String(vendorsList.length);
    if (sumEl) sumEl.textContent = `啟用產品 ${products.length} 項 · 廠商 ${vendorsList.length} 家（點擊即可修改）`;

    const searchEl = document.getElementById('mmSearchInput');
    const kw = searchEl ? searchEl.value.trim() : '';
    const low = kw.toLowerCase();
    const clearBtn = document.getElementById('mmSearchClearBtn');
    if (clearBtn) clearBtn.classList.toggle('hidden', !kw);

    document.querySelectorAll('.mm-comp-btn').forEach(b => {
      const active = b.dataset.comp === masterMgrCompany;
      b.className = active
        ? 'mm-comp-btn shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold border border-slate-900 bg-slate-900 text-white transition'
        : 'mm-comp-btn shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 transition';
    });

    const vfBanner = document.getElementById('mmVendorFilterBanner');
    const vfLabel = document.getElementById('mmVendorFilterLabel');
    if (vfBanner) {
      const showVf = masterMgrTab === 'products' && masterMgrVendorFilter !== null;
      vfBanner.classList.toggle('hidden', !showVf);
      if (showVf && vfLabel) vfLabel.textContent = masterMgrVendorFilter || '（未填廠商）';
    }

    const container = document.getElementById('mmListContainer');
    if (!container) return;

    if (masterMgrTab === 'products') {
      const filtered = products.filter(p => {
        if (masterMgrCompany !== 'ALL' && p.company !== masterMgrCompany) return false;
        if (masterMgrVendorFilter !== null && (p.vendor || '').trim() !== masterMgrVendorFilter) return false;
        if (!low) return true;
        return [p.name, p.vendor, p.company, p.spec, p.unit, p.alias, p.note]
          .some(v => v && String(v).toLowerCase().includes(low));
      }).sort((a, b) => {
        const vc = String(a.vendor || '').localeCompare(String(b.vendor || ''), 'zh-Hant');
        if (vc !== 0) return vc;
        return String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hant');
      });

      if (filtered.length === 0) {
        container.innerHTML = `<div class="text-center py-8 space-y-2.5">
          <div class="text-xs font-bold text-slate-400">找不到符合條件的產品</div>
          ${kw ? `<button type="button" data-kw="${DOMAIN.escapeAttr(kw)}" data-vendor="${DOMAIN.escapeAttr(masterMgrVendorFilter || '')}" onclick="APP.openAddProductModal('manager', this.dataset.vendor, this.dataset.kw)"
            class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition">➕ 立即新增「${DOMAIN.escapeHtml(kw)}」</button>` : ''}
        </div>`;
        return;
      }

      container.innerHTML = `<div class="text-[11px] font-bold text-slate-400 px-1 pb-0.5">顯示 ${filtered.length} / ${products.length} 項</div>` +
        filtered.map(p => `
          <div class="bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl p-2.5 flex items-center justify-between gap-2 transition">
            <div class="min-w-0 space-y-0.5">
              <div class="flex items-center gap-1.5 flex-wrap">
                ${getCompanyBadgeHtml(p.company)}
                <span class="font-extrabold text-xs sm:text-sm text-slate-900 truncate">${p.isWeigh ? '⚖️ ' : ''}${DOMAIN.escapeHtml(p.name)}</span>
              </div>
              <div class="text-[11px] text-slate-500 truncate">
                廠商：<strong class="text-slate-700">${DOMAIN.escapeHtml(p.vendor || '未填')}</strong>${p.spec ? ' · ' + DOMAIN.escapeHtml(p.spec) : ''} · 單位：${DOMAIN.escapeHtml(p.unit || '-')}
              </div>
              ${(p.alias || p.note) ? `<div class="text-[10px] text-slate-400 truncate">${p.alias ? '別名：' + DOMAIN.escapeHtml(p.alias) : ''}${p.alias && p.note ? ' ｜ ' : ''}${p.note ? '備註：' + DOMAIN.escapeHtml(p.note) : ''}</div>` : ''}
            </div>
            <button type="button" data-name="${DOMAIN.escapeAttr(p.name)}" onclick="APP.openEditProductModal(this.dataset.name,'manager')"
              class="shrink-0 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition">
              ✏️ 修改
            </button>
          </div>
        `).join('');
      return;
    }

    // 廠商管理頁籤
    const vendorMap = {};
    products.forEach(p => {
      const vKey = String(p.vendor || '').trim();
      if (!vendorMap[vKey]) {
        vendorMap[vKey] = { vendor: vKey, companies: new Set(), items: [] };
      }
      if (p.company) vendorMap[vKey].companies.add(p.company);
      vendorMap[vKey].items.push(p);
    });

    const groups = Object.values(vendorMap).filter(g => {
      if (!low) return true;
      const vText = (g.vendor || '未填廠商').toLowerCase();
      if (vText.includes(low)) return true;
      return g.items.some(p =>
        String(p.name || '').toLowerCase().includes(low) ||
        String(p.company || '').toLowerCase().includes(low)
      );
    }).sort((a, b) => {
      if (!a.vendor && b.vendor) return 1;
      if (a.vendor && !b.vendor) return -1;
      return a.vendor.localeCompare(b.vendor, 'zh-Hant');
    });

    if (groups.length === 0) {
      container.innerHTML = `<div class="text-center py-8 space-y-2.5">
        <div class="text-xs font-bold text-slate-400">找不到符合條件的廠商</div>
        ${kw ? `<button type="button" data-vendor="${DOMAIN.escapeAttr(kw)}" onclick="APP.openAddProductModal('manager', this.dataset.vendor)"
          class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition">➕ 以新廠商「${DOMAIN.escapeHtml(kw)}」新增產品</button>` : ''}
      </div>`;
      return;
    }

    container.innerHTML = `<div class="text-[11px] font-bold text-slate-400 px-1 pb-0.5">共 ${groups.length} 家廠商（可整間改名或加新品項）</div>` +
      groups.map(g => {
        const compBadges = Array.from(g.companies).map(c => getCompanyBadgeHtml(c)).join('');
        const previewNames = g.items.slice(0, 4).map(p => DOMAIN.escapeHtml(p.name)).join('、') + (g.items.length > 4 ? `… 等 ${g.items.length} 項` : '');
        const vLabel = g.vendor ? DOMAIN.escapeHtml(g.vendor) : '（未填廠商）';
        return `<div class="bg-white border border-slate-200/90 rounded-xl p-3 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 space-y-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="font-extrabold text-sm text-slate-900">${vLabel}</span>
                ${compBadges}
                <span class="text-[10px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full tabular-nums">${g.items.length} 項</span>
              </div>
              <div class="text-[11px] text-slate-500 line-clamp-1">${previewNames}</div>
            </div>
          </div>
          <div class="flex items-center gap-1.5 pt-0.5">
            <button type="button" data-vendor="${DOMAIN.escapeAttr(g.vendor)}" onclick="APP.filterMasterByVendor(this.dataset.vendor)"
              class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition">查看品項</button>
            <button type="button" data-vendor="${DOMAIN.escapeAttr(g.vendor)}" onclick="APP.openAddProductForVendor(this.dataset.vendor)"
              class="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition">➕ 加品項</button>
            ${g.vendor ? `<button type="button" data-vendor="${DOMAIN.escapeAttr(g.vendor)}" onclick="APP.openRenameVendorModal(this.dataset.vendor)"
              class="ml-auto px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition">✏️ 改名</button>` : ''}
          </div>
        </div>`;
      }).join('');
  }

  // ==================== 批次修改廠商名稱彈窗 ====================
  function openRenameVendorModal(vendor) {
    const clean = String(vendor || '').trim();
    if (!clean) return;
    renameVendorTarget = clean;
    const cnt = (BOOT.products || []).filter(p => (p.vendor || '').trim() === clean).length;
    document.getElementById('rv_origInfo').textContent = `原廠商簡稱：${clean}（目前涵蓋 ${cnt} 項啟用產品主檔）`;
    document.getElementById('rv_newVendor').value = clean;
    document.getElementById('rv_syncRecords').checked = true;
    document.getElementById('rv_mergeHint').classList.add('hidden');
    document.getElementById('renameVendorModal').classList.remove('hidden');
    setTimeout(() => {
      const el = document.getElementById('rv_newVendor');
      if (el) { el.focus(); el.select(); }
    }, 80);
  }

  function closeRenameVendorModal() {
    document.getElementById('renameVendorModal').classList.add('hidden');
  }

  function onRenameVendorInput() {
    const val = document.getElementById('rv_newVendor').value.trim();
    const hint = document.getElementById('rv_mergeHint');
    if (!hint) return;
    const show = Boolean(val && val !== renameVendorTarget && getUniqueVendors().includes(val));
    hint.classList.toggle('hidden', !show);
  }

  async function submitRenameVendorMaster() {
    const oldVendor = renameVendorTarget;
    const newVendor = document.getElementById('rv_newVendor').value.trim();
    const syncRecords = document.getElementById('rv_syncRecords').checked;

    if (!oldVendor) return;
    if (!newVendor) { showToast('請輸入新的廠商名稱'); return; }
    if (newVendor === oldVendor) { showToast('新廠商名稱與原本相同，無需修改'); return; }

    const btn = document.getElementById('rv_saveBtn');
    btn.disabled = true;
    btn.textContent = '批次更新中...';
    try {
      const hadSched = (DAILY.schedule || []).concat(DAILY.upcomingSchedule || [], DAILY.overdueSchedule || []).some(s => s.vendor === oldVendor);
      const res = await API.post('renameVendorMaster', {
        oldVendor,
        newVendor,
        syncRecords
      });
      if (masterMgrVendorFilter === oldVendor) masterMgrVendorFilter = newVendor;
      if (Array.isArray(res.products)) {
        applyMasterProductsUpdate(res.products);
      } else {
        applyMasterProductsUpdate((BOOT.products || []).map(p => (p.vendor === oldVendor ? Object.assign({}, p, { vendor: newVendor }) : p)));
      }
      closeRenameVendorModal();
      const extraRec = res.updatedRecordCount ? `、驗收紀錄 ${res.updatedRecordCount} 筆` : '';
      showToast(`✅ 已將廠商「${oldVendor}」改為「${newVendor}」（主檔 ${res.updatedMasterCount || 0} 項${extraRec}）`);

      const pVal = document.getElementById('p_product') && document.getElementById('p_product').value.trim();
      const qVal = document.getElementById('q_product') && document.getElementById('q_product').value.trim();
      if (pVal) applyPrepProductMeta(pVal, null);
      if (qVal) applyQcProductMeta(qVal);
      if (res.updatedRecordCount > 0 || hadSched) {
        await loadDaily({ force: true, nocache: true });
      }
    } catch (err) {
      showToast('修改失敗：' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '💾 確認批次修改';
    }
  }

  // ==================== 快選設定彈窗 ====================
  function openQuickPickModal() {
    qpEditingItems = (Array.isArray(BOOT.quickPicks) && BOOT.quickPicks.length > 0) ? BOOT.quickPicks.slice() : DEFAULT_QUICK_PICKS.slice();
    document.getElementById('qpSmartToggle').checked = Boolean(BOOT.quickPicksSmart);
    document.getElementById('qpSearchInput').value = '';
    renderQuickPickModalCurrent();
    renderQuickPickCandidates();
    document.getElementById('quickPickModal').classList.remove('hidden');
  }

  function closeQuickPickModal() {
    document.getElementById('quickPickModal').classList.add('hidden');
  }

  function renderQuickPickModalCurrent() {
    document.getElementById('qpCountText').textContent = String(qpEditingItems.length);
    const box = document.getElementById('qpCurrentList');
    if (qpEditingItems.length === 0) {
      box.innerHTML = '<span class="text-xs text-slate-400">清單為空，請從下方加入</span>';
      return;
    }
    box.innerHTML = qpEditingItems.map(name => `
      <span class="inline-flex items-center gap-1 bg-white border border-slate-200 text-slate-800 px-2.5 py-1 rounded-full text-xs font-bold">
        ${DOMAIN.escapeHtml(name)}
        <button type="button" onclick="APP.removeQuickPickItem('${DOMAIN.escapeAttr(name)}')" class="text-rose-500 font-extrabold ml-0.5">✕</button>
      </span>
    `).join('');
  }

  function renderQuickPickCandidates() {
    const kw = document.getElementById('qpSearchInput').value.trim().toLowerCase();
    const box = document.getElementById('qpCandidateList');
    const selectedSet = new Set(qpEditingItems);
    const list = (BOOT.products || []).filter(p =>
      !kw || p.name.toLowerCase().includes(kw) || (p.vendor && p.vendor.toLowerCase().includes(kw))
    ).slice(0, 40);
    if (list.length === 0) {
      box.innerHTML = '<div class="p-3 text-center text-xs text-slate-400">查無主檔品項，可直接按「＋ 加入」</div>';
      return;
    }
    box.innerHTML = list.map(p => {
      const added = selectedSet.has(p.name);
      return `<div class="px-3 py-2 flex items-center justify-between gap-2 text-xs">
        <div class="min-w-0">
          <div class="font-bold text-slate-800 truncate">${DOMAIN.escapeHtml(p.name)}</div>
          <div class="text-[10px] text-slate-400 truncate">${DOMAIN.escapeHtml(p.company)} · ${DOMAIN.escapeHtml(p.vendor)}</div>
        </div>
        ${added
          ? '<span class="text-[11px] font-bold text-emerald-700 shrink-0">✓ 已加入</span>'
          : `<button type="button" onclick="APP.addQuickPickItem('${DOMAIN.escapeAttr(p.name)}')" class="shrink-0 bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1 rounded-lg font-bold">＋</button>`}
      </div>`;
    }).join('');
  }

  function addQuickPickItem(name) {
    const clean = String(name || '').trim();
    if (!clean || qpEditingItems.includes(clean)) return;
    qpEditingItems.push(clean);
    renderQuickPickModalCurrent();
    renderQuickPickCandidates();
  }

  function removeQuickPickItem(name) {
    qpEditingItems = qpEditingItems.filter(x => x !== name);
    renderQuickPickModalCurrent();
    renderQuickPickCandidates();
  }

  function addCustomQuickPick() {
    const inp = document.getElementById('qpSearchInput');
    const val = inp.value.trim();
    if (!val) return;
    addQuickPickItem(val);
    inp.value = '';
    renderQuickPickCandidates();
  }

  function applyFrequentQuickPicks() {
    const top = (BOOT.frequentProducts || []).slice(0, 9).map(f => f.name);
    if (top.length === 0) { showToast('尚無足夠紀錄可推薦'); return; }
    qpEditingItems = top;
    renderQuickPickModalCurrent();
    renderQuickPickCandidates();
  }

  async function saveQuickPickModal() {
    const btn = document.getElementById('qpSaveBtn');
    const smartMode = document.getElementById('qpSmartToggle').checked;
    btn.disabled = true;
    btn.textContent = '儲存中...';
    try {
      const res = await API.post('saveQuickPicks', { items: qpEditingItems, smartMode });
      BOOT.quickPicks = res.quickPicks || qpEditingItems.slice();
      BOOT.quickPicksSmart = res.quickPicksSmart !== undefined ? res.quickPicksSmart : smartMode;
      saveLocalCache();
      renderQuickPickChips('prep');
      renderQuickPickChips('qc');
      closeQuickPickModal();
      showToast(`✅ 已更新全廠共用快選（${BOOT.quickPicks.length} 項）`);
    } catch (err) {
      showToast('儲存失敗：' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '💾 儲存設定';
    }
  }

  // ==================== 分頁 3：電子表單 A4 橫式 14 欄 ====================
  function updatePdfControlsUI() {
    document.querySelectorAll('.pdf-comp-btn').forEach(b => {
      const active = b.id === 'pdfComp-' + pdfCompany;
      b.className = active
        ? 'pdf-comp-btn py-2 px-2 rounded-lg text-xs font-bold border-2 border-[#181c18] bg-[#181c18] text-white transition'
        : 'pdf-comp-btn py-2 px-2 rounded-lg text-xs font-semibold border border-[#cfd4ca] bg-[#f7f8f5] hover:bg-[#ebede8] text-[#181c18] transition';
    });
    ['month', 'day', 'range'].forEach(m => {
      const el = document.getElementById('pdfMode-' + m);
      if (!el) return;
      el.className = m === pdfMode
        ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-[#181c18] text-white transition'
        : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#f2f3ef] hover:bg-[#e5e8e1] text-[#5f665f] transition';
    });
    const rb = document.getElementById('pdfRangeBar');
    if (rb) rb.classList.toggle('hidden', pdfMode !== 'range');
  }

  function selectPdfCompany(comp) {
    pdfCompany = comp;
    updatePdfControlsUI();
    renderPdfPreview();
  }

  function selectPdfMode(mode) {
    pdfMode = mode;
    updatePdfControlsUI();
    renderPdfPreview();
  }

  async function renderPdfPreview() {
    let startDate = currentDate, endDate = currentDate;
    if (pdfMode === 'month') {
      const ym = currentDate.slice(0, 7);
      startDate = ym + '-01'; endDate = ym + '-31';
    } else if (pdfMode === 'range') {
      startDate = document.getElementById('pdfStartDate').value || currentDate;
      endDate = document.getElementById('pdfEndDate').value || currentDate;
    }

    const compCfg = (BOOT.companies && BOOT.companies[pdfCompany]) || {
      fullName: pdfCompany,
      docCode: pdfCompany === '注春' ? 'P-009-02-B' : 'P-009-02-A',
      footerText: '備貨組及衛管依『原物料驗收標準』驗收'
    };

    const printArea = document.getElementById('printArea');
    const unsignedAlert = document.getElementById('pdfUnsignedAlert');
    printArea.innerHTML = '<div class="card-surface p-8 text-center text-xs text-slate-400">載入報表中...</div>';

    try {
      const res = await API.get('getReportRecords', { company: pdfCompany, startDate, endDate });
      const dates = res.dates || [], grouped = res.grouped || {};
      if (dates.length === 0) {
        unsignedAlert.classList.add('hidden');
        printArea.innerHTML = `<div class="card-surface p-10 text-center text-sm text-slate-400">「${DOMAIN.escapeHtml(compCfg.fullName)}」於 ${startDate} ～ ${endDate} 尚無驗收紀錄</div>`;
        return;
      }

      let missingPrep = 0, missingQc = 0;
      dates.forEach(d => {
        (grouped[d] || []).forEach(r => {
          if (!r.prepSigner) missingPrep++;
          if (!r.qcSigner) missingQc++;
        });
      });
      if (missingPrep + missingQc > 0) {
        const parts = [];
        if (missingQc > 0) parts.push(`缺衛管簽章 ${missingQc} 筆`);
        if (missingPrep > 0) parts.push(`缺備貨簽章 ${missingPrep} 筆`);
        unsignedAlert.textContent = `⚠️ 此匯出範圍尚有未雙簽結案紀錄（${parts.join('、')}），建議補齊後再匯出正式 PDF。`;
        unsignedAlert.classList.remove('hidden');
      } else {
        unsignedAlert.classList.add('hidden');
      }

      function groupRowsByVendor(rows) {
        if (!Array.isArray(rows) || rows.length <= 1) return rows || [];
        const buckets = new Map();
        const tail = [];
        rows.forEach(r => {
          const v = String(r.vendor || '').trim();
          if (!v || v === '未建檔廠商') {
            tail.push(r);
            return;
          }
          if (!buckets.has(v)) buckets.set(v, []);
          buckets.get(v).push(r);
        });
        const out = [];
        buckets.forEach(list => out.push(...list));
        if (tail.length) out.push(...tail);
        return out;
      }

      const MAX_ROWS_PER_PAGE = 15;
      const MAX_BODY_PX = 500;

      function visualUnits(str) {
        let units = 0;
        for (const ch of String(str || '')) {
          units += /[\u0000-\u00ff]/.test(ch) ? 0.56 : 1;
        }
        return units;
      }

      function countWrappedLines(str, maxUnits) {
        const s = String(str || '').trim();
        if (!s) return 1;
        const segments = s.split(/\r?\n/);
        let total = 0;
        for (const seg of segments) {
          const u = visualUnits(seg.trim());
          total += Math.max(1, Math.ceil(u / maxUnits));
        }
        return Math.max(1, total);
      }

      function estimateRowHeightPx(r) {
        const batchNorm = String(r.batch || '').replace(/\s*\/\s*/g, '\n');
        const lines = Math.max(
          countWrappedLines(r.vendor, 9),
          countWrappedLines(r.product, 11),
          countWrappedLines(r.spec, 10),
          countWrappedLines(batchNorm, 7.2),
          countWrappedLines(r.note, 12)
        );
        return Math.max(31, lines * 14 + 14);
      }

      function paginateDayRows(rows) {
        if (!Array.isArray(rows) || rows.length === 0) {
          return [{ rows: [], heightPx: 0 }];
        }
        const pages = [];
        let cur = { rows: [], heightPx: 0 };
        for (const r of rows) {
          const rowPx = estimateRowHeightPx(r);
          if (cur.rows.length > 0 && (cur.rows.length >= MAX_ROWS_PER_PAGE || cur.heightPx + rowPx > MAX_BODY_PX)) {
            pages.push(cur);
            cur = { rows: [], heightPx: 0 };
          }
          cur.rows.push(r);
          cur.heightPx += rowPx;
        }
        if (cur.rows.length > 0) pages.push(cur);
        return pages;
      }

      const sheetsHtml = [];
      let sheetIdx = 0;
      dates.forEach(dStr => {
        const dayRows = groupRowsByVendor(grouped[dStr] || []);
        const pages = paginateDayRows(dayRows);
        const totalPages = pages.length;

        pages.forEach((page, pageIdx) => {
          const maxBlankByHeight = Math.max(0, Math.floor((MAX_BODY_PX - page.heightPx) / 26));
          const emptyCount = Math.min(Math.max(0, 12 - page.rows.length), maxBlankByHeight);
          const rowsHtml = page.rows.map(r => {
            const packMark = r.pack === '可以' ? '✓' : (r.pack === '不可以' ? '<span style="color:#dc2626;font-weight:700;">✕</span>' : '');
            const appMark = r.appearance === '可以' ? '✓' : (r.appearance === '不可以' ? '<span style="color:#dc2626;font-weight:700;">✕</span>' : '');
            const forMark = r.foreign === '無' ? '✓' : (r.foreign ? `<span style="color:#dc2626;font-weight:700;">${DOMAIN.escapeHtml(r.foreign)}</span>` : '');
            return `<tr style="height:30px;">
              <td>${DOMAIN.escapeHtml(r.vendor)}</td>
              <td style="font-weight:700;">${DOMAIN.escapeHtml(r.product)}</td>
              <td>${DOMAIN.escapeHtml(r.spec)}</td>
              <td style="text-align:center;">${DOMAIN.escapeHtml(r.unit)}</td>
              <td style="text-align:center;">${DOMAIN.escapeHtml(r.orderQty)}</td>
              <td style="text-align:center;font-weight:700;">${DOMAIN.escapeHtml(r.qty)}</td>
              <td style="text-align:center;white-space:pre-line;line-height:1.25;">${DOMAIN.escapeHtml(String(r.batch || '').replace(/\s*\/\s*/g, '\n'))}</td>
              <td style="text-align:center;">${getStaffSigHtml(r.prepSigner)}</td>
              <td style="text-align:center;">${r.temp !== '' ? DOMAIN.escapeHtml(r.temp) : ''}</td>
              <td style="text-align:center;font-size:13px;">${packMark}</td>
              <td style="text-align:center;font-size:13px;">${appMark}</td>
              <td style="text-align:center;font-size:12px;">${forMark}</td>
              <td>${DOMAIN.escapeHtml(r.note)}</td>
              <td style="text-align:center;">${getStaffSigHtml(r.qcSigner)}</td>
            </tr>`;
          }).join('');
          const emptyHtml = Array.from({ length: emptyCount }).map(() => `<tr style="height:26px;">${'<td></td>'.repeat(14)}</tr>`).join('');
          const divider = sheetIdx > 0
            ? `<div class="page-break-indicator text-center text-[11px] font-bold text-slate-500 bg-slate-100 border border-dashed border-slate-300 py-1.5 rounded-lg mb-3">${pageIdx > 0 ? `✂️ 自動分頁線（${DOMAIN.toRocDateDot(dStr)} 第 ${pageIdx + 1} / ${totalPages} 頁）` : '✂️ 自動分頁線（不同日期獨立換頁）'}</div>`
            : '';

          sheetsHtml.push(`<div class="day-sheet">${divider}
            <div class="paper-sheet p-5 rounded-md border border-slate-300">
              <div style="text-align:center; font-size:19px; font-weight:700; letter-spacing:2px; margin-bottom:4px;">${DOMAIN.escapeHtml(compCfg.fullName)}</div>
              <div style="display:flex; justify-content:space-between; align-items:flex-end; border-top:1.5px solid #000; padding-top:4px; margin-bottom:4px;">
                <div style="width:150px; font-size:11px; font-weight:700;">${totalPages > 1 ? `頁次 ${pageIdx + 1} / ${totalPages}` : ''}</div>
                <div style="font-size:15px; font-weight:700; letter-spacing:3px;">進料驗收紀錄表</div>
                <div style="width:150px; text-align:right; font-size:12px; font-weight:700;">日期 ${DOMAIN.toRocDateDot(dStr)}</div>
              </div>
              <table class="paper-table">
                <thead>
                  <tr>
                    <th rowspan="2" style="width:10%;">廠商簡稱</th>
                    <th rowspan="2" style="width:12%;">品名</th>
                    <th rowspan="2" style="width:11%;">規格</th>
                    <th rowspan="2" style="width:4%;">單位</th>
                    <th rowspan="2" style="width:5%;">採購<br>數量</th>
                    <th rowspan="2" style="width:5%;">已交<br>數量</th>
                    <th rowspan="2" style="width:8%;">批號</th>
                    <th rowspan="2" style="width:8%;">驗收人</th>
                    <th colspan="4" style="width:16%;">品質抽驗(檢查結果)</th>
                    <th rowspan="2" style="width:13%;">備註</th>
                    <th rowspan="2" style="width:8%;">衛管</th>
                  </tr>
                  <tr>
                    <th style="width:4%;">溫度</th>
                    <th style="width:4%;">包裝</th>
                    <th style="width:4%;">外觀</th>
                    <th style="width:4%;">無異物</th>
                  </tr>
                </thead>
                <tbody>${rowsHtml}${emptyHtml}</tbody>
              </table>
              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px; font-size:11px; font-weight:700;">
                <span>${DOMAIN.escapeHtml(compCfg.footerText || '備貨組及衛管依『原物料驗收標準』驗收')}</span>
                <span>${DOMAIN.escapeHtml(compCfg.docCode)}</span>
              </div>
            </div>
          </div>`);
          sheetIdx++;
        });
      });

      printArea.innerHTML = sheetsHtml.join('');
    } catch (err) {
      printArea.innerHTML = `<div class="card-surface p-6 text-center text-rose-600 text-xs">報表讀取失敗：${DOMAIN.escapeHtml(err.message)}</div>`;
    }
  }

  // ==================== 分頁 4：設定與簽名檔 ====================
  function renderSettingsTab() {
    const u = currentUser || { name: '-', sigDataUrl: '' };
    const tgt = document.getElementById('sigTargetUser');
    if (tgt) tgt.textContent = u.name || '-';
    const box = document.getElementById('sigCurrentBox');
    if (box) box.innerHTML = renderSigThumbnail(u.name, u.sigDataUrl, '未設定');
    const stampIn = document.getElementById('stampNameInput');
    if (stampIn && u.name && u.name !== '-') stampIn.value = u.name;

    const lwBadge = document.getElementById('lwStatusBadge');
    if (lwBadge) {
      const lw = BOOT.lineWorksStatus || {};
      if (lw.enabled && lw.configured) {
        lwBadge.textContent = '🟢 LINE WORKS 已啟用';
        lwBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800';
      } else if (lw.configured) {
        lwBadge.textContent = '🟡 已填 Webhook';
        lwBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800';
      } else {
        lwBadge.textContent = 'LINE WORKS 未啟用';
        lwBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500';
      }
    }
  }

  function initSignatureCanvas() {
    const canvas = document.getElementById('sigCanvas');
    if (!canvas || canvas.dataset.bound) return;
    canvas.dataset.bound = '1';
    sigCtx = canvas.getContext('2d');
    sigCtx.lineCap = 'round'; sigCtx.lineJoin = 'round'; sigCtx.lineWidth = 4; sigCtx.strokeStyle = sigPenColor;
    const getPos = e => {
      const rect = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return { x: (t.clientX - rect.left) * (canvas.width / rect.width), y: (t.clientY - rect.top) * (canvas.height / rect.height) };
    };
    const start = e => {
      sigDrawing = true;
      const p = getPos(e);
      sigCtx.strokeStyle = sigPenColor;
      sigCtx.beginPath();
      sigCtx.moveTo(p.x, p.y);
      if (e.cancelable) e.preventDefault();
    };
    const move = e => {
      if (!sigDrawing) return;
      const p = getPos(e);
      sigCtx.lineTo(p.x, p.y);
      sigCtx.stroke();
      if (e.cancelable) e.preventDefault();
    };
    const end = () => { sigDrawing = false; };
    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end);
  }

  function setPenColor(c) { sigPenColor = c; if (sigCtx) sigCtx.strokeStyle = c; }
  function clearSigCanvas() { const c = document.getElementById('sigCanvas'); if (sigCtx && c) sigCtx.clearRect(0, 0, c.width, c.height); }

  async function saveCanvasSignature() {
    const dataUrl = DOMAIN.cropAndResizeCanvasToPng(document.getElementById('sigCanvas'), 280);
    if (!dataUrl) { showToast('請先在畫板上簽名再儲存'); return; }
    await persistUserSignature(dataUrl);
  }

  function processPaperSigPhoto(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const scale = Math.min(1, 320 / img.width);
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const imgData = ctx.getImageData(0, 0, c.width, c.height), d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          d[i + 3] = lum > 185 ? 0 : 255;
        }
        ctx.putImageData(imgData, 0, 0);
        const cleanUrl = DOMAIN.cropAndResizeCanvasToPng(c, 280);
        if (!cleanUrl) { showToast('未偵測到深色筆跡，請重拍白紙簽名'); return; }
        persistUserSignature(cleanUrl);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  async function generateAndSaveStamp() {
    const name = document.getElementById('stampNameInput').value.trim();
    if (!name) { showToast('請輸入姓名'); return; }
    await persistUserSignature(DOMAIN.generateStampDataUrl(name, document.getElementById('stampStyleSelect').value));
  }

  async function persistUserSignature(dataUrl) {
    if (!currentUser || !currentUser.name) return;
    try {
      await API.post('saveSignature', { name: currentUser.name, dataUrl });
      currentUser.sigDataUrl = dataUrl;
      if (!BOOT.staffSignatures) BOOT.staffSignatures = {};
      BOOT.staffSignatures[currentUser.name] = dataUrl;
      saveLocalCache();
      renderSettingsTab();
      const kb = (dataUrl.length / 1024).toFixed(1);
      document.getElementById('sigSizeInfo').textContent = `✅ 已儲存「${currentUser.name}」簽名（${kb} KB）`;
      document.getElementById('sigSavedImgPreview').src = dataUrl;
      document.getElementById('sigPreviewResult').classList.remove('hidden');
      showToast(`✅ 已儲存「${currentUser.name}」簽名檔`);
    } catch (err) {
      showToast('儲存簽名失敗：' + err.message);
    }
  }

  async function runCleanupSchedule() {
    if (!confirm('確定要清理超過保留天數的「來貨排程V2」嗎？（未結案來貨會自動保留）')) return;
    try {
      const res = await API.post('cleanupOldSchedule', {});
      showToast(`🧹 已刪除 ${res.deletedCount} 筆過期排程（保留 ${res.skippedPending} 筆未結案）`);
      await loadDaily({ force: true, nocache: true });
    } catch (err) { showToast('清理失敗：' + err.message); }
  }

  async function runArchiveRecords() {
    if (!confirm('確定要封存超過保留天數的已結案驗收紀錄嗎？')) return;
    try {
      const res = await API.post('archiveOldRecords', {});
      showToast(`📦 已封存 ${res.archivedCount} 筆過期紀錄`);
      await loadDaily({ force: true, nocache: true });
    } catch (err) { showToast('封存失敗：' + err.message); }
  }

  function resetAuth() {
    if (!confirm('要清除記憶並重新輸入暗號嗎？')) return;
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_CACHE);
    handleAuthFailure('');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function openImgModal(src) {
    document.getElementById('modalImg').src = src;
    document.getElementById('imgModal').classList.remove('hidden');
  }

  // ==================== 啟動入口 ====================
  function bootstrap() {
    document.body.classList.add('theme-' + ENTRY_MODE);
    const root = document.getElementById('appMount');
    root.innerHTML = buildShellHtml();

    const unlockBtn = document.getElementById('unlockBtn');
    const keyInput = document.getElementById('keyInput');
    function doUnlock() {
      const k = keyInput.value.trim();
      if (!k) return;
      document.getElementById('lockErrMsg').textContent = '';
      localStorage.setItem(STORAGE_KEY, k);
      startAppWithKey(k);
    }
    unlockBtn.addEventListener('click', doUnlock);
    keyInput.addEventListener('keydown', e => { if (e.key === 'Enter') doUnlock(); });

    if (new URLSearchParams(location.search).get('reset') === '1') {
      localStorage.removeItem(STORAGE_KEY);
      history.replaceState(null, '', location.pathname);
    }

    const savedKey = (localStorage.getItem(STORAGE_KEY) || '').trim();
    if (savedKey) startAppWithKey(savedKey);
    else setTimeout(() => keyInput.focus(), 60);

    setInterval(() => autoSilentSync(), AUTO_SYNC_INTERVAL_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSyncAt > 12000) autoSilentSync();
    });
    document.addEventListener('click', e => {
      const pdd = document.getElementById('p_acDropdown');
      const qdd = document.getElementById('q_acDropdown');
      if (pdd && !e.target.closest('#p_product') && !e.target.closest('#p_acDropdown')) pdd.classList.add('hidden');
      if (qdd && !e.target.closest('#q_product') && !e.target.closest('#q_acDropdown')) qdd.classList.add('hidden');
      const pup = document.getElementById('p_unitPopover');
      const qup = document.getElementById('q_unitPopover');
      if (pup && !e.target.closest('#p_unitPickerWrap')) pup.classList.add('hidden');
      if (qup && !e.target.closest('#q_unitPickerWrap')) qup.classList.add('hidden');
    });
  }

  // 匯出統一全域命名空間給事件屬性使用
  window.APP = {
    manualSync: () => {
      if (!(BOOT.products && BOOT.products.length) || !(BOOT.staff && BOOT.staff.prep && BOOT.staff.prep.length)) {
        return startAppWithKey(accessKey);
      }
      return loadDaily({ showNotice: true, force: true, nocache: true });
    },
    onUserChanged,
    switchRole,
    switchTab,
    goToday,
    shiftDate,
    onDateChanged,
    togglePrepChipsExpand,
    toggleQcChipsExpand,
    toggleUnitPopover,
    chooseUnit,
    applyCustomUnit,
    setPrepSubTab,
    setQcSubTab,
    pickExtraProduct,
    onProductInput,
    selectNewCompany,
    clearMoveMode,
    toggleAutoMoveOptOut,
    selectMoveCandidate,
    applyFutureOrderQty,
    markPrepAlreadyArrivedEarly,
    pickEarlyScheduleItem,
    pickLateScheduleItem,
    jumpToOverdueDate,
    markOverdueNoShow,
    pickPrepScheduleItem,
    loadPrepRelay,
    applyPrepLastBatch,
    checkPrepFifo,
    toggleMultiBatch,
    addMultiBatchRow,
    removeMultiBatchRow,
    onMultiBatchInput,
    triggerPrepPhoto,
    handlePrepPhoto,
    clearPrepPhoto,
    updatePrepQtyDiffHint,
    togglePrepNote,
    toggleProductWeighPreference,
    toggleWeigher,
    addWeighBox,
    removeWeighBox,
    clearWeigherBoxes,
    submitPrepReceiving,
    editPrepRecord,
    cancelPrepEdit,
    deletePrepRecord,
    deleteCurrentQcPending,
    deleteQcRecord,
    openChangeReqModal,
    selectChangeReqType,
    closeChangeReqModal,
    submitChangeRequest,
    openQcChangeReqModal,
    closeQcChangeReqModal,
    approveDeleteChangeReq,
    rejectChangeReq,
    openEditFromChangeReq,
    pickQcScheduleItem,
    loadQcHandoff,
    applyQcSmartPass,
    applyQcAllThreePass,
    clearQcChecks,
    applyQcLastBatch,
    checkQcFifo,
    openQcManualTemp,
    closeQcManualTemp,
    toggleQcTempSign,
    toggleQcChoice,
    toggleQcForeign,
    toggleQcNote,
    triggerQcPhoto,
    handleQcPhoto,
    clearQcPhoto,
    submitQcInspection,
    resetQcForm,
    openAddProductModal,
    openEditProductModal,
    closeAddProductModal,
    selectAddProdCompany,
    onAddProdVendorInput,
    onAddProdFieldChange,
    submitAddProductMaster,
    disableEditingProductMaster,
    openMasterManagerModal,
    closeMasterManagerModal,
    setMasterManagerTab,
    setMasterManagerCompany,
    clearMasterSearch,
    clearMasterVendorFilter,
    filterMasterByVendor,
    openAddProductForVendor,
    refreshMasterData,
    renderMasterManagerList,
    openRenameVendorModal,
    closeRenameVendorModal,
    onRenameVendorInput,
    submitRenameVendorMaster,
    openQuickPickModal,
    closeQuickPickModal,
    renderQuickPickCandidates,
    addQuickPickItem,
    removeQuickPickItem,
    addCustomQuickPick,
    applyFrequentQuickPicks,
    saveQuickPickModal,
    selectPdfCompany,
    selectPdfMode,
    renderPdfPreview,
    setPenColor,
    clearSigCanvas,
    saveCanvasSignature,
    processPaperSigPhoto,
    generateAndSaveStamp,
    runCleanupSchedule,
    runArchiveRecords,
    resetAuth,
    openImgModal
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();

/**
 * 注春股份有限公司 — 儀器校正管理系統 V1 (PWA 前端核心)
 */
(function () {
  'use strict';

  const EXP = window.CALIBRATION_EXPORT;
  const CFG = window.CALIBRATION_CONFIG || {};

  const LS_KEY_SECRET = 'factory_group_secret_key';
  const LS_KEY_GAS = 'calibration_gas_url';
  const LS_KEY_LOCAL_DB = 'calibration_v1_local_db';
  const LS_KEY_TEAM = 'calibration_v1_last_team';
  const LS_KEY_BATCH_STD = 'calibration_v1_batch_std';
  const LS_KEY_OFFLINE_Q = 'calibration_v1_offline_queue';
  const LS_KEY_USER = 'calibration_v1_current_user';

  const FORM_TYPES = [
    { id: 'scale', label: '磅秤', defaultLabelSize: '50x30', defaultStdRef: ['1F-Q-W-01', '1F-Q-W-02', '1F-Q-W-03', '1F-Q-W-04'] },
    { id: 'scale_mixue', label: '磅秤-米血', defaultLabelSize: '50x30', defaultStdRef: ['1F-Q-W-01', '1F-Q-W-02', '1F-Q-W-03', '1F-Q-W-04'] },
    { id: 'thermometer', label: '溫度計', defaultLabelSize: '30x20', defaultStdRef: ['1F-Q-ST-02'] },
    { id: 'brix_salt', label: '糖鹽度計', defaultLabelSize: '30x20', defaultStdRef: ['1F-Q-SS-01'] },
    { id: 'hygrometer', label: '溫濕度計', defaultLabelSize: '30x20', defaultStdRef: ['1F-Q-ST-05'] },
    { id: 'weight', label: '砝碼', defaultLabelSize: '50x30', defaultStdRef: [] },
    { id: 'cooler', label: '冷卻機', defaultLabelSize: '50x30', defaultStdRef: ['1F-Q-ST-04'] },
    { id: 'cold_room', label: '冷凍藏庫', defaultLabelSize: '50x30', defaultStdRef: ['1F-Q-ST-04'] },
    { id: 'other', label: '其他儀器', defaultLabelSize: '50x30', defaultStdRef: [] }
  ];
  const FORM_MAP = Object.fromEntries(FORM_TYPES.map(t => [t.id, t]));

  // ==================== 全域狀態 ====================
  const state = {
    mode: 'local', // 'local' | 'cloud'
    gasUrl: '',
    accessKey: '',
    spreadsheetName: '',
    loading: false,
    syncing: false,
    activeTab: 'dashboard', // dashboard | calibrate | instruments | export | settings
    instruments: [],
    calibrations: [],
    auditLogs: [],
    settings: {
      staff: ['黃鈺婷', '蔡昕岑', '亞諾士'],
      lineWorks: { enabled: false, webhookUrl: '', remindDays: 30, stdRemindDays: 45 }
    },
    signatures: {},
    currentUser: '蔡昕岑',
    offlineQueue: [],

    // Dashboard
    calYear: new Date().getFullYear(),
    selectedCalMonth: null,

    // Calibrate tab
    patrolFilter: 'due', // due | location | category | suspended | all
    patrolSubFilter: '',
    selectedUid: '',
    activeTeam: ['黃鈺婷', '蔡昕岑'],
    batchStdMemory: {},
    calDraft: null,
    pendingUploadFile: null, // { name, mime, base64, size }

    // Instruments tab
    instSubTab: 'instrument', // instrument | equipment | audit
    instSearch: '',
    instStatusFilter: 'ALL',
    instScopeFilter: 'ALL',
    instCategoryFilter: 'ALL',
    detailUid: '',

    // Export & Sign tab
    signFilter: 'unconfirmed', // unconfirmed | unapproved | all
    selectedSignIds: {},
    exportCats: Object.fromEntries(FORM_TYPES.map(t => [t.id, t.id !== 'scale_mixue'])),
    exportScopeTag: '驗證範圍內',
    exportDateMode: 'roc',
    exportIncludeLists: true,
    exportIncludeResumes: true,
    exportIncludeSignatures: true,
    exportDateFrom: '',
    exportDateTo: '',
    labelBatchMode: 'latestDate', // latestDate | active | all
    labelSelectedDate: '',

    // Modal state
    modal: null, // null | { type, ... }
    toast: null
  };

  // ==================== 工具函式 ====================
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function roundSafe(n, d = 5) {
    if (n === null || n === undefined || Number.isNaN(Number(n))) return null;
    const p = Math.pow(10, d);
    const r = Math.round(Number(n) * p) / p;
    return Object.is(r, -0) ? 0 : r;
  }

  function parseNum(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function addMonthsISO(iso, months) {
    if (!iso || !months) return '';
    const parts = String(iso).split('-').map(Number);
    if (parts.length !== 3) return '';
    const totalM = parts[0] * 12 + (parts[1] - 1) + Number(months);
    const ny = Math.floor(totalM / 12);
    const nm = (totalM % 12) + 1;
    const maxD = new Date(ny, nm, 0).getDate();
    const nd = Math.min(parts[2], maxD);
    return ny + '-' + String(nm).padStart(2, '0') + '-' + String(nd).padStart(2, '0');
  }

  function daysBetween(fromIso, toIso) {
    if (!fromIso || !toIso) return null;
    const a = new Date(fromIso + 'T00:00:00');
    const b = new Date(toIso + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  }

  function judgePoint(diff, tol, inclusive) {
    if (diff === null || diff === undefined || tol === null || tol === undefined) return '';
    const ad = roundSafe(Math.abs(diff), 5);
    const ok = inclusive ? (ad <= Number(tol)) : (ad < Number(tol));
    return ok ? '合格' : '不合格';
  }

  function fmtROC(iso) {
    return EXP.formatDate(iso, 'roc');
  }

  function showToast(msg, type = 'success') {
    state.toast = { msg, type };
    renderToastOnly();
    clearTimeout(window.__calToastTimer);
    window.__calToastTimer = setTimeout(() => {
      state.toast = null;
      renderToastOnly();
    }, 3400);
  }

  function renderToastOnly() {
    let el = document.getElementById('calToast');
    if (!el) return;
    if (!state.toast) {
      el.className = 'hidden';
      el.innerHTML = '';
      return;
    }
    const bg = state.toast.type === 'error' ? 'bg-rose-600' : (state.toast.type === 'warn' ? 'bg-amber-600' : 'bg-teal-700');
    el.className = `fixed bottom-20 left-1/2 -translate-x-1/2 z-50 ${bg} text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold flex items-center gap-2 max-w-[92vw] animate-fade`;
    el.innerHTML = esc(state.toast.msg);
  }

  // ==================== 資料索引計算 ====================
  function getLatestCalibrationMap() {
    const map = {};
    state.calibrations.forEach(c => {
      const prev = map[c.uid];
      if (!prev || (c.date || '') > (prev.date || '') || ((c.date || '') === (prev.date || '') && (c.id || '') > (prev.id || ''))) {
        map[c.uid] = c;
      }
    });
    return map;
  }

  function getCalibrationsByUid() {
    const map = {};
    state.calibrations.forEach(c => {
      if (!map[c.uid]) map[c.uid] = [];
      map[c.uid].push(c);
    });
    return map;
  }

  function getInstrumentDueInfo(inst, latestMap) {
    if (inst.status !== '使用中') return { state: 'inactive', label: inst.status, daysLeft: null, nextDate: '' };
    if (inst.cycle === '免校' || !inst.cycleMonths) return { state: 'exempt', label: '免校', daysLeft: null, nextDate: '' };
    const lat = latestMap[inst.uid];
    if (!lat || !lat.nextDate) return { state: 'overdue', label: '尚無紀錄', daysLeft: -999, nextDate: '' };
    const dLeft = daysBetween(todayISO(), lat.nextDate);
    if (dLeft < 0) return { state: 'overdue', label: `逾期 ${Math.abs(dLeft)} 天`, daysLeft: dLeft, nextDate: lat.nextDate };
    const warnDays = inst.isStandard ? 45 : 30;
    if (dLeft <= warnDays) return { state: 'soon', label: `${dLeft} 天內到期`, daysLeft: dLeft, nextDate: lat.nextDate };
    return { state: 'ok', label: '正常', daysLeft: dLeft, nextDate: lat.nextDate };
  }

  function getStandardRefAlerts(latestMap) {
    return state.instruments
      .filter(i => i.isStandard && i.status === '使用中')
      .map(i => ({ inst: i, due: getInstrumentDueInfo(i, latestMap), latest: latestMap[i.uid] }))
      .filter(x => x.due.state === 'overdue' || x.due.state === 'soon')
      .sort((a, b) => (a.due.daysLeft ?? -999) - (b.due.daysLeft ?? -999));
  }

  // ==================== 儲存 / 雲端同步 ====================
  function persistLocalDb() {
    try {
      localStorage.setItem(LS_KEY_LOCAL_DB, JSON.stringify({
        instruments: state.instruments,
        calibrations: state.calibrations,
        auditLogs: state.auditLogs,
        settings: state.settings,
        signatures: state.signatures
      }));
    } catch (_) {}
  }

  function loadLocalDbOrSeed() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEY_LOCAL_DB) || 'null');
      if (saved && Array.isArray(saved.instruments) && saved.instruments.length > 0) {
        state.instruments = saved.instruments;
        state.calibrations = saved.calibrations || [];
        state.auditLogs = saved.auditLogs || [];
        state.settings = saved.settings || state.settings;
        state.signatures = saved.signatures || {};
        return;
      }
    } catch (_) {}
    if (window.CALIBRATION_SEED) {
      const seed = JSON.parse(JSON.stringify(window.CALIBRATION_SEED));
      state.instruments = seed.instruments || [];
      state.calibrations = seed.calibrations || [];
      state.auditLogs = seed.auditLogs || [];
      if (seed.defaultStaff) state.settings.staff = seed.defaultStaff;
      persistLocalDb();
    }
  }

  function saveOfflineQueue() {
    try { localStorage.setItem(LS_KEY_OFFLINE_Q, JSON.stringify(state.offlineQueue)); } catch (_) {}
  }

  async function gasRequest(action, payload, method = 'POST') {
    if (!state.gasUrl) throw new Error('尚未設定公司 GAS 網址');
    if (method === 'GET') {
      const url = state.gasUrl + '?action=' + encodeURIComponent(action) + '&key=' + encodeURIComponent(state.accessKey || '') + '&t=' + Date.now();
      const res = await fetch(url, { method: 'GET', redirect: 'follow' });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || '雲端請求失敗');
      return data;
    }
    const body = Object.assign({ action, accessKey: state.accessKey || '' }, payload || {});
    const res = await fetch(state.gasUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '雲端寫入失敗');
    return data;
  }

  async function syncFromCloud(silent = false) {
    if (!state.gasUrl) return;
    state.syncing = true;
    render();
    try {
      const data = await gasRequest('getBundle', null, 'GET');
      state.authError = false;
      state.mode = 'cloud';
      state.spreadsheetName = data.spreadsheetName || '公司試算表';
      if (Array.isArray(data.instruments) && data.instruments.length > 0) {
        state.instruments = data.instruments;
        state.calibrations = data.calibrations || [];
        state.auditLogs = data.auditLogs || [];
      } else {
        state.instruments = data.instruments || [];
        state.calibrations = data.calibrations || [];
        state.auditLogs = data.auditLogs || [];
      }
      if (data.settings) state.settings = Object.assign(state.settings, data.settings);
      if (data.signatures) state.signatures = data.signatures;
      persistLocalDb();
      if (!silent) showToast('已從公司試算表同步最新資料');
    } catch (err) {
      if (String(err.message || '').includes('暗號') || String(err.message || '').includes('授權')) {
        state.authError = true;
      }
      if (!silent) showToast('雲端同步失敗（改用本機快取）：' + err.message, 'warn');
    } finally {
      state.syncing = false;
      render();
    }
  }

  async function flushOfflineQueue() {
    if (!state.offlineQueue.length || state.mode !== 'cloud' || !state.gasUrl) return;
    let okCount = 0;
    const remain = [];
    for (const item of state.offlineQueue) {
      try {
        await gasRequest(item.action, item.payload, 'POST');
        okCount++;
      } catch (_) {
        remain.push(item);
      }
    }
    state.offlineQueue = remain;
    saveOfflineQueue();
    if (okCount > 0) {
      showToast(`已自動補傳 ${okCount} 筆離線校正紀錄至公司試算表！`);
      syncFromCloud(true);
    } else {
      render();
    }
  }

  // ==================== 校正草稿建立器 ====================
  function createDraftForInstrument(inst, isRetest = false) {
    const ft = inst.formType;
    const date = todayISO();
    const nextDate = inst.cycleMonths ? addMonthsISO(date, inst.cycleMonths) : '';
    const team = state.activeTeam.length ? state.activeTeam.slice() : [state.currentUser];
    const mem = state.batchStdMemory[ft] || null;
    const defaultStdRefs = (FORM_MAP[ft] && FORM_MAP[ft].defaultStdRef && !inst.isStandard)
      ? FORM_MAP[ft].defaultStdRef.slice()
      : [];

    let points = [];
    if (ft === 'scale') {
      const stds = (inst.stdValues && inst.stdValues.length) ? inst.stdValues : [50, 100, 300];
      const units = (inst.stdUnits && inst.stdUnits.length) ? inst.stdUnits : stds.map(() => 'g');
      points = stds.map((s, idx) => ({
        label: '標準' + (idx + 1),
        unit: units[idx] || 'g',
        std: s,
        m1: '', m2: '', m3: '',
        diff: null,
        tol: inst.toleranceValue || 20,
        result: ''
      }));
    } else if (ft === 'scale_mixue') {
      const defStds = [50, 100, 200, 5, 10, 15];
      const defUnits = ['g', 'g', 'g', 'kg', 'kg', 'kg'];
      points = defStds.map((s, idx) => ({
        label: `標準${idx < 3 ? idx + 1 : idx - 2}(${defUnits[idx]})`,
        unit: defUnits[idx],
        std: s,
        m1: '', m2: '', m3: '',
        diff: null,
        tol: defUnits[idx] === 'g' ? 20 : 0.02,
        result: ''
      }));
    } else if (ft === 'thermometer') {
      points = [0, 1, 2].map(i => ({
        label: ['高溫點', '中溫點', '低溫點'][i],
        unit: '℃',
        std: mem && mem[i] !== undefined ? mem[i] : '',
        meas: '',
        diff: null,
        tol: inst.toleranceValue || 2,
        result: ''
      }));
    } else if (ft === 'brix_salt') {
      const defaultUnit = inst.name.includes('鹽度計') ? '%鹽度' : '%';
      points = [{
        label: '測點1',
        unit: defaultUnit,
        std: mem && mem[0] !== undefined ? mem[0] : (inst.isStandard ? 60 : 0),
        meas: '',
        diff: null,
        tol: inst.toleranceValue || 0.5,
        result: ''
      }];
    } else if (ft === 'hygrometer') {
      points = [
        { label: '溫度1', kind: 'temp', unit: '℃', std: mem && mem.temp !== undefined ? mem.temp : '', meas: '', diff: null, tol: 2, result: '' },
        { label: '濕度1', kind: 'rh', unit: '%RH', std: mem && mem.rh !== undefined ? mem.rh : '', meas: '', diff: null, tol: 5, result: '' }
      ];
    } else if (ft === 'weight') {
      const m = inst.name.match(/(\d+(?:\.\d+)?)\s*(kg|g)/i);
      const defStd = m ? Number(m[1]) : 50;
      const unit = m ? m[2].toLowerCase() : 'g';
      const tol = (unit === 'kg' && (inst.toleranceText || '').includes('g') && !(inst.toleranceText || '').includes('kg'))
        ? (inst.toleranceValue || 5) / 1000
        : (inst.toleranceValue || 2);
      points = [{ label: '標準砝碼', unit, std: defStd, meas: '', diff: null, tol, result: '' }];
    } else if (ft === 'cooler') {
      const leftCal = team[0] || '';
      const rightCal = team[1] || team[0] || '';
      points = [
        { probe: '左', label: '左探針-低溫', unit: '℃', calibrator: leftCal, fault: false, std: '', meas: '', diff: null, tol: 2, result: '' },
        { probe: '左', label: '左探針-高溫', unit: '℃', calibrator: leftCal, fault: false, std: '', meas: '', diff: null, tol: 2, result: '' },
        { probe: '右', label: '右探針-低溫', unit: '℃', calibrator: rightCal, fault: false, std: '', meas: '', diff: null, tol: 2, result: '' },
        { probe: '右', label: '右探針-高溫', unit: '℃', calibrator: rightCal, fault: false, std: '', meas: '', diff: null, tol: 2, result: '' }
      ];
    } else if (ft === 'cold_room') {
      points = [{ label: '庫溫面板比對', unit: '℃', std: '', meas: '', diff: null, tol: 2, result: '' }];
    } else {
      points = [{ label: '測點1', unit: inst.minUnit || '', std: '', meas: '', diff: null, tol: inst.toleranceValue || 1, result: '' }];
    }

    return {
      uid: inst.uid,
      code: inst.code,
      formType: ft,
      date,
      nextDate,
      calibrators: inst.isStandard ? ['亞諾士'] : team,
      isExternal: Boolean(inst.isStandard),
      stdRefs: defaultStdRefs,
      points,
      result: '',
      reportNo: '',
      reportUrl: '',
      note: '',
      isRetest: Boolean(isRetest || inst.status === '暫停使用'),
      linkSuspend: true,
      linkResume: true
    };
  }

  function recalcDraft() {
    const d = state.calDraft;
    if (!d) return;
    const inst = state.instruments.find(i => i.uid === d.uid);
    if (!inst) return;
    const inclusive = Boolean(inst.toleranceInclusive || d.formType === 'cooler' || d.formType === 'cold_room');
    let hasFault = false, hasFail = false, hasAny = false;

    d.points.forEach(p => {
      if (p.fault) {
        p.diff = null;
        p.result = '故障';
        hasFault = true;
        hasAny = true;
        return;
      }
      if (d.formType === 'scale' || d.formType === 'scale_mixue') {
        const s = parseNum(p.std);
        const ms = [parseNum(p.m1), parseNum(p.m2), parseNum(p.m3)].filter(x => x !== null);
        if (s !== null && ms.length > 0) {
          const avg = ms.reduce((a, b) => a + b, 0) / ms.length;
          p.diff = roundSafe(avg - s, 4);
          p.result = judgePoint(p.diff, p.tol, inclusive);
          hasAny = true;
          if (p.result === '不合格') hasFail = true;
        } else {
          p.diff = null;
          p.result = '';
        }
      } else {
        const s = parseNum(p.std);
        const m = parseNum(p.meas);
        if (s !== null && m !== null) {
          p.diff = roundSafe(m - s, 5);
          p.result = judgePoint(p.diff, p.tol, inclusive);
          hasAny = true;
          if (p.result === '不合格') hasFail = true;
        } else {
          p.diff = null;
          p.result = '';
        }
      }
    });

    d.result = !hasAny ? '' : (hasFault ? '故障' : (hasFail ? '不合格' : '合格'));
  }

  // ==================== 巡檢清單篩選 ====================
  function getPatrolList(latestMap) {
    let list = state.instruments.slice();
    if (state.patrolFilter === 'due') {
      list = list.filter(i => {
        const d = getInstrumentDueInfo(i, latestMap);
        return d.state === 'overdue' || d.state === 'soon';
      }).sort((a, b) => (getInstrumentDueInfo(a, latestMap).daysLeft ?? -999) - (getInstrumentDueInfo(b, latestMap).daysLeft ?? -999));
    } else if (state.patrolFilter === 'location') {
      list = list.filter(i => i.status === '使用中' && i.cycle !== '免校');
      if (state.patrolSubFilter) list = list.filter(i => (i.location || '未設地點') === state.patrolSubFilter);
    } else if (state.patrolFilter === 'category') {
      list = list.filter(i => i.status === '使用中' && i.cycle !== '免校');
      if (state.patrolSubFilter) list = list.filter(i => i.formType === state.patrolSubFilter);
    } else if (state.patrolFilter === 'suspended') {
      list = list.filter(i => i.status === '暫停使用');
    } else {
      list = list.filter(i => i.status === '使用中' && i.cycle !== '免校');
    }
    return list;
  }

  // ==================== 主畫面渲染 ====================
  function render() {
    const mount = document.getElementById('appMount');
    if (!mount) return;
    const latestMap = getLatestCalibrationMap();
    const calsByUid = getCalibrationsByUid();
    const stdAlerts = getStandardRefAlerts(latestMap);
    const pendingConfirmCount = state.calibrations.filter(c => !c.confirmedBy).length;
    const pendingApproveCount = state.calibrations.filter(c => c.confirmedBy && !c.approvedBy).length;

    mount.innerHTML = `
      <div class="min-h-screen pb-24">
        ${renderHeader(latestMap, pendingConfirmCount + pendingApproveCount)}
        ${state.offlineQueue.length ? renderOfflineBanner() : ''}
        ${state.authError ? `
          <div class="bg-slate-900 text-white px-4 py-3 text-xs">
            <div class="max-w-6xl mx-auto flex items-center justify-between gap-2 flex-wrap">
              <span class="font-bold">🔐 請輸入廠內共用暗號（與進料驗收 V2 相同）以連線公司試算表：</span>
              <div class="flex items-center gap-2">
                <input id="quickKeyInput" type="password" placeholder="輸入暗號" class="px-3 py-1.5 rounded-lg text-slate-900 font-bold w-44" />
                <button onclick="CAL_APP.applyQuickKey()" class="px-3.5 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold">連線驗證</button>
              </div>
            </div>
          </div>` : ''}
        ${(state.mode === 'cloud' && state.instruments.length === 0 && window.CALIBRATION_SEED) ? `
          <div class="bg-indigo-700 text-white px-4 py-3 text-xs">
            <div class="max-w-6xl mx-auto flex items-center justify-between gap-3 flex-wrap">
              <span class="font-bold">☁️ 已成功連線公司試算表「${esc(state.spreadsheetName)}」（目前尚無設備資料）— 是否立即匯入原 Excel 的 96 台設備與 224 筆歷史紀錄？</span>
              <button onclick="CAL_APP.pushSeedToCloud()" class="px-4 py-1.5 rounded-xl bg-white text-indigo-800 font-extrabold shadow-sm shrink-0">🚀 一鍵匯入 96 台初始資料</button>
            </div>
          </div>` : ''}
        <main class="max-w-6xl mx-auto px-3 sm:px-5 pt-4 space-y-4">
          ${state.activeTab === 'dashboard' ? renderDashboard(latestMap, stdAlerts, pendingConfirmCount, pendingApproveCount) : ''}
          ${state.activeTab === 'calibrate' ? renderCalibrateTab(latestMap) : ''}
          ${state.activeTab === 'instruments' ? renderInstrumentsTab(latestMap, calsByUid) : ''}
          ${state.activeTab === 'export' ? renderExportTab(latestMap, calsByUid) : ''}
          ${state.activeTab === 'settings' ? renderSettingsTab() : ''}
        </main>
        ${renderBottomNav(pendingConfirmCount + pendingApproveCount)}
      </div>
      ${state.modal ? renderModal(latestMap, calsByUid) : ''}
      <div id="calToast" class="hidden"></div>
    `;

    renderToastOnly();
    if (state.activeTab === 'settings') {
      setTimeout(initSignatureCanvas, 0);
    }
    if (state.modal && state.modal.type === 'detail') {
      setTimeout(() => renderQrCanvas(state.modal.uid), 0);
    }
  }

  function renderHeader(latestMap, pendingSignTotal) {
    const modeBadge = state.mode === 'cloud'
      ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">☁️ 公司雲端已連線</span>`
      : `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer" onclick="CAL_APP.switchTab('settings')">🧪 本機預覽模式（點此連公司試算表）</span>`;

    return `
      <header class="header-blur sticky top-0 z-30">
        <div class="max-w-6xl mx-auto px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <img src="./icon.png" alt="logo" class="w-9 h-9 rounded-xl shadow-sm shrink-0" />
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <h1 class="text-sm sm:text-base font-extrabold text-slate-900 truncate">注春儀器校正管理</h1>
                ${modeBadge}
              </div>
              <p class="text-[11px] text-slate-500 truncate">P-006 量規儀器與生產設備履歷系統｜目前人員：<b class="text-slate-700">${esc(state.currentUser)}</b></p>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            ${state.mode === 'cloud' ? `
              <button onclick="CAL_APP.syncNow()" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition">
                ${state.syncing ? '同步中...' : '🔄 同步'}
              </button>` : ''}
            <button onclick="CAL_APP.openNewInstrumentModal()" class="px-2.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-sm transition">
              ＋ 新增設備
            </button>
          </div>
        </div>
      </header>`;
  }

  function renderOfflineBanner() {
    return `
      <div class="bg-amber-500 text-white px-4 py-2 text-xs font-bold flex items-center justify-between gap-2 max-w-6xl mx-auto">
        <span>📦 離線待補傳佇列：尚有 ${state.offlineQueue.length} 筆校正紀錄暫存於本機（冷凍庫無訊號保護）</span>
        <button onclick="CAL_APP.flushOffline()" class="bg-white text-amber-800 px-3 py-1 rounded-lg font-extrabold shrink-0">立即補送</button>
      </div>`;
  }

  function renderBottomNav(pendingSignTotal) {
    const tabs = [
      { id: 'dashboard', icon: '📊', label: '看板' },
      { id: 'calibrate', icon: '📝', label: '現場校正' },
      { id: 'instruments', icon: '🧰', label: '儀器管理' },
      { id: 'export', icon: '🖨️', label: '簽核匯出', badge: pendingSignTotal },
      { id: 'settings', icon: '⚙️', label: '設定' }
    ];
    return `
      <nav class="sticky-bar-blur fixed bottom-0 left-0 right-0 z-30">
        <div class="max-w-6xl mx-auto grid grid-cols-5 px-1 py-1.5">
          ${tabs.map(t => {
            const active = state.activeTab === t.id;
            return `
              <button onclick="CAL_APP.switchTab('${t.id}')" class="relative flex flex-col items-center justify-center py-1 rounded-xl transition ${active ? 'text-teal-700 bg-teal-50/90 font-extrabold' : 'text-slate-500 font-semibold'}">
                <span class="text-lg leading-none">${t.icon}</span>
                <span class="text-[11px] mt-0.5">${t.label}</span>
                ${t.badge ? `<span class="absolute top-0.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">${t.badge > 99 ? '99+' : t.badge}</span>` : ''}
              </button>`;
          }).join('')}
        </div>
      </nav>`;
  }

  // ==================== 分頁 1：總覽看板 ====================
  function renderDashboard(latestMap, stdAlerts, pendingConfirm, pendingApprove) {
    const activeNonExempt = state.instruments.filter(i => i.status === '使用中' && i.cycle !== '免校' && i.cycleMonths > 0);
    const overdue = activeNonExempt.filter(i => getInstrumentDueInfo(i, latestMap).state === 'overdue');
    const dueSoon = activeNonExempt.filter(i => getInstrumentDueInfo(i, latestMap).state === 'soon');
    const suspended = state.instruments.filter(i => i.status === '暫停使用');

    // 年度校正行事曆計算
    const year = state.calYear;
    const monthsData = Array.from({ length: 12 }, () => []);
    activeNonExempt.forEach(inst => {
      const lat = latestMap[inst.uid];
      let anchor = lat && lat.nextDate ? lat.nextDate : (lat && lat.date ? addMonthsISO(lat.date, inst.cycleMonths) : `${year}-01-01`);
      if (!anchor) return;
      const step = inst.cycleMonths || 12;
      // 往前/往後推齊整年度落點
      let cur = anchor;
      let guard = 0;
      while (Number(cur.slice(0, 4)) > year && guard++ < 24) cur = addMonthsISO(cur, -step);
      guard = 0;
      while (Number(cur.slice(0, 4)) < year && guard++ < 24) cur = addMonthsISO(cur, step);
      guard = 0;
      while (Number(cur.slice(0, 4)) === year && guard++ < 12) {
        const mIdx = Number(cur.slice(5, 7)) - 1;
        if (mIdx >= 0 && mIdx < 12 && !monthsData[mIdx].some(x => x.inst.uid === inst.uid)) {
          monthsData[mIdx].push({ inst, dueDate: cur });
        }
        cur = addMonthsISO(cur, step);
      }
    });

    const urgentList = [...overdue, ...dueSoon].slice(0, 12);

    return `
      <!-- 標準件過期防呆警示（ISO / HACCP 重點） -->
      ${stdAlerts.length ? `
        <div class="rounded-2xl bg-gradient-to-r from-rose-600 to-amber-600 text-white p-4 shadow-md animate-fade">
          <div class="flex items-start justify-between gap-3">
            <div>
              <div class="text-sm font-extrabold flex items-center gap-1.5">🚨 標準件／外校砝碼到期防呆警示（ISO / HACCP 重點）</div>
              <p class="text-xs text-rose-50 mt-1">下列標準件已過期或 45 天內到期，請儘速安排送外校（如亞諾士），避免使用逾期標準件進行廠內校正：</p>
            </div>
          </div>
          <div class="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            ${stdAlerts.map(({ inst, due }) => `
              <div class="bg-white/15 backdrop-blur rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div class="font-extrabold">${esc(inst.code)}｜${esc(inst.name)}</div>
                  <div class="text-rose-100 text-[11px]">${due.nextDate ? '到期：' + fmtROC(due.nextDate) : '尚無外校紀錄'}（${esc(due.label)}）</div>
                </div>
                <button onclick="CAL_APP.startCalibrate('${inst.uid}')" class="px-2.5 py-1 rounded-lg bg-white text-rose-700 font-extrabold shrink-0">登錄外校</button>
              </div>`).join('')}
          </div>
        </div>` : `
        <div class="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-800 flex items-center justify-between">
          <span>✅ 標準件防呆檢查正常：所有廠內標準件與外校砝碼均在有效期內</span>
          <span class="text-[11px] text-emerald-600">ISO / HACCP 追溯保護中</span>
        </div>`}

      <!-- KPI 卡片 -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button onclick="CAL_APP.goPatrol('due')" class="card-surface p-3.5 text-left hover:border-rose-300 transition">
          <div class="text-xs font-bold text-slate-500">已逾期未校</div>
          <div class="text-2xl font-black tabular-nums mt-1 ${overdue.length ? 'text-rose-600' : 'text-emerald-600'}">${overdue.length} <span class="text-xs font-bold text-slate-400">台</span></div>
          <div class="text-[11px] text-slate-400 mt-1">點此進入到期巡檢 →</div>
        </button>
        <button onclick="CAL_APP.goPatrol('due')" class="card-surface p-3.5 text-left hover:border-amber-300 transition">
          <div class="text-xs font-bold text-slate-500">30 天內即將到期</div>
          <div class="text-2xl font-black tabular-nums mt-1 ${dueSoon.length ? 'text-amber-600' : 'text-slate-700'}">${dueSoon.length} <span class="text-xs font-bold text-slate-400">台</span></div>
          <div class="text-[11px] text-slate-400 mt-1">含外校標準件提前 45 天</div>
        </button>
        <button onclick="CAL_APP.goPatrol('suspended')" class="card-surface p-3.5 text-left hover:border-orange-300 transition">
          <div class="text-xs font-bold text-slate-500">故障／暫停使用</div>
          <div class="text-2xl font-black tabular-nums mt-1 text-orange-600">${suspended.length} <span class="text-xs font-bold text-slate-400">台</span></div>
          <div class="text-[11px] text-slate-400 mt-1">點此執行維修後複校 →</div>
        </button>
        <button onclick="CAL_APP.switchTab('export')" class="card-surface p-3.5 text-left hover:border-teal-300 transition">
          <div class="text-xs font-bold text-slate-500">待簽核校正紀錄</div>
          <div class="text-2xl font-black tabular-nums mt-1 text-teal-700">${pendingConfirm + pendingApprove} <span class="text-xs font-bold text-slate-400">筆</span></div>
          <div class="text-[11px] text-slate-400 mt-1">待確認 ${pendingConfirm}｜待主管 ${pendingApprove}</div>
        </button>
      </div>

      <!-- 年度校正行事曆 -->
      <section class="card-surface p-4">
        <div class="flex items-center justify-between flex-wrap gap-2 mb-3">
          <div>
            <h2 class="text-sm font-extrabold text-slate-900">📅 年度校正行事曆（民國 ${year - 1911} 年 / ${year}）</h2>
            <p class="text-[11px] text-slate-500">自動依各設備校驗週期（季／半年／年）排定；點選月份可展開該月待校明細</p>
          </div>
          <div class="flex items-center gap-1.5">
            <button onclick="CAL_APP.shiftCalYear(-1)" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">◀ 上一年</button>
            <span class="text-xs font-extrabold px-2 tabular-nums">${year}</span>
            <button onclick="CAL_APP.shiftCalYear(1)" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">下一年 ▶</button>
          </div>
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          ${monthsData.map((items, idx) => {
            const m = idx + 1;
            const stdCnt = items.filter(x => x.inst.isStandard).length;
            const isSel = state.selectedCalMonth === m;
            const isCurMonth = year === new Date().getFullYear() && m === (new Date().getMonth() + 1);
            return `
              <button onclick="CAL_APP.selectCalMonth(${m})" class="p-2.5 rounded-xl border text-left transition ${isSel ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-200' : (isCurMonth ? 'border-teal-300 bg-teal-50/40' : 'border-slate-200 bg-white hover:border-slate-300')}">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-extrabold text-slate-800">${m} 月</span>
                  ${isCurMonth ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-teal-600 text-white font-bold">本月</span>' : ''}
                </div>
                <div class="mt-1.5 text-lg font-black tabular-nums ${items.length >= 20 ? 'text-amber-600' : 'text-slate-800'}">${items.length} <span class="text-[11px] font-semibold text-slate-400">台</span></div>
                <div class="text-[10px] mt-0.5 truncate ${stdCnt ? 'text-rose-600 font-bold' : 'text-slate-400'}">
                  ${stdCnt ? `⭐ 含外校標準件 ${stdCnt} 台` : '廠內定期校正'}
                </div>
              </button>`;
          }).join('')}
        </div>
        ${state.selectedCalMonth ? renderSelectedMonthDetail(year, state.selectedCalMonth, monthsData[state.selectedCalMonth - 1]) : ''}
      </section>

      <!-- 急迫到期明細 -->
      <section class="card-surface p-4">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-sm font-extrabold text-slate-900">⏰ 急迫處理清單（逾期／即將到期）</h2>
          <button onclick="CAL_APP.goPatrol('due')" class="text-xs font-bold text-teal-700 hover:underline">進入巡檢模式 →</button>
        </div>
        ${urgentList.length ? `
          <div class="divide-y divide-slate-100">
            ${urgentList.map(inst => {
              const due = getInstrumentDueInfo(inst, latestMap);
              const badge = due.state === 'overdue' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800';
              return `
                <div class="py-2.5 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="font-extrabold text-sm text-slate-900">${esc(inst.code)}</span>
                      <span class="text-xs text-slate-600">${esc(inst.name)}</span>
                      ${inst.isStandard ? '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-700">標準件</span>' : ''}
                      ${inst.scope !== '驗證範圍內' ? '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">米血</span>' : ''}
                    </div>
                    <div class="text-[11px] text-slate-500 mt-0.5">${esc(inst.location || '-')}｜週期：${esc(inst.cycle)}｜到期：${due.nextDate ? fmtROC(due.nextDate) : '尚無紀錄'}</div>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badge}">${esc(due.label)}</span>
                    <button onclick="CAL_APP.startCalibrate('${inst.uid}')" class="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-bold">去校正</button>
                  </div>
                </div>`;
            }).join('')}
          </div>` : `<div class="text-center py-6 text-xs text-slate-400 font-semibold">🎉 目前沒有逾期或 30 天內到期的儀器！</div>`}
      </section>`;
  }

  function renderSelectedMonthDetail(year, month, items) {
    return `
      <div class="mt-3 pt-3 border-t border-slate-200 animate-fade">
        <div class="flex items-center justify-between mb-2">
          <div class="text-xs font-extrabold text-teal-800">${year} 年 ${month} 月預定校正清單（共 ${items.length} 台）</div>
          <button onclick="CAL_APP.selectCalMonth(null)" class="text-xs text-slate-400 hover:text-slate-700">收合 ✕</button>
        </div>
        ${items.length ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
            ${items.map(({ inst, dueDate }) => `
              <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                <div class="min-w-0">
                  <div class="font-extrabold text-slate-900 truncate">${inst.isStandard ? '⭐ ' : ''}${esc(inst.code)}</div>
                  <div class="text-[11px] text-slate-500 truncate">${esc(inst.name)}｜${esc(inst.location || '-')}｜${fmtROC(dueDate)}</div>
                </div>
                <button onclick="CAL_APP.startCalibrate('${inst.uid}')" class="px-2.5 py-1 rounded-lg bg-teal-700 text-white font-bold shrink-0">校正</button>
              </div>`).join('')}
          </div>` : '<div class="text-xs text-slate-400 py-2">本月無排定校正設備</div>'}
      </div>`;
  }

  // ==================== 分頁 2：現場校正（巡檢路線 + 兩人協作 + 7+1 表單） ====================
  function renderCalibrateTab(latestMap) {
    const patrolList = getPatrolList(latestMap);
    const locations = [...new Set(state.instruments.filter(i => i.status === '使用中').map(i => i.location || '未設地點'))].sort();

    // 若尚未選取儀器，自動選第一台
    if (!state.selectedUid && patrolList.length) {
      state.selectedUid = patrolList[0].uid;
      state.calDraft = createDraftForInstrument(patrolList[0]);
    }
    const selInst = state.instruments.find(i => i.uid === state.selectedUid) || null;
    if (selInst && (!state.calDraft || state.calDraft.uid !== selInst.uid)) {
      state.calDraft = createDraftForInstrument(selInst);
    }

    // 計算本批進度條（30 天內有合格紀錄即算本輪完成）
    const doneInList = patrolList.filter(i => {
      const lat = latestMap[i.uid];
      return lat && lat.result === '合格' && daysBetween(lat.date, todayISO()) <= 25;
    }).length;
    const pct = patrolList.length ? Math.round((doneInList / patrolList.length) * 100) : 0;

    return `
      <!-- 兩人協作團隊記憶列 -->
      <section class="card-surface p-3.5">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div class="text-xs font-extrabold text-slate-800">👥 今日校驗人員（自動記憶帶入每一台，可多選）</div>
          <span class="text-[11px] text-slate-400">已選：${esc(state.activeTeam.join(' / ') || '尚未選取')}</span>
        </div>
        <div class="mt-2 flex items-center gap-1.5 flex-wrap">
          ${state.settings.staff.map(name => {
            const on = state.activeTeam.includes(name);
            return `
              <button type="button" onclick="CAL_APP.toggleActiveTeam('${esc(name)}')" class="px-3 py-1.5 rounded-xl text-xs font-bold border transition ${on ? 'bg-teal-700 text-white border-teal-700 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:border-teal-400'}">
                ${on ? '✓ ' : ''}${esc(name)}
              </button>`;
          }).join('')}
        </div>
      </section>

      <!-- 巡檢路線模式 + 進度條 -->
      <section class="card-surface p-3.5 space-y-2.5">
        <div class="flex items-center gap-1.5 flex-wrap">
          ${[
            ['due', '⏰ 到期優先'],
            ['location', '📍 依區域巡檢'],
            ['category', '📂 依表單分類'],
            ['suspended', '🔧 暫停待複校'],
            ['all', '📋 全部使用中']
          ].map(([k, lbl]) => `
            <button onclick="CAL_APP.setPatrolFilter('${k}')" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${state.patrolFilter === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">${lbl}</button>
          `).join('')}
        </div>

        ${state.patrolFilter === 'location' ? `
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button onclick="CAL_APP.setPatrolSub('')" class="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${!state.patrolSubFilter ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'}">全區域</button>
            ${locations.map(loc => `
              <button onclick="CAL_APP.setPatrolSub('${esc(loc)}')" class="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${state.patrolSubFilter === loc ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'}">${esc(loc)}</button>
            `).join('')}
          </div>` : ''}

        ${state.patrolFilter === 'category' ? `
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button onclick="CAL_APP.setPatrolSub('')" class="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${!state.patrolSubFilter ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'}">全分類</button>
            ${FORM_TYPES.filter(t => t.id !== 'other').map(t => `
              <button onclick="CAL_APP.setPatrolSub('${t.id}')" class="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${state.patrolSubFilter === t.id ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'}">${t.label}</button>
            `).join('')}
          </div>` : ''}

        <div class="flex items-center gap-3">
          <div class="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div class="h-full bg-teal-600 rounded-full transition-all" style="width:${pct}%"></div>
          </div>
          <span class="text-xs font-extrabold tabular-nums text-slate-700 shrink-0">近期完成 ${doneInList} / ${patrolList.length} 台 (${pct}%)</span>
        </div>
      </section>

      <!-- 主工作區：左巡檢清單 + 右校正表單 -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside class="lg:col-span-4 card-surface p-3 max-h-[340px] lg:max-h-[720px] overflow-y-auto space-y-1.5">
          <div class="text-xs font-extrabold text-slate-500 px-1 pb-1">巡檢清單（共 ${patrolList.length} 台）</div>
          ${patrolList.length ? patrolList.map(inst => {
            const due = getInstrumentDueInfo(inst, latestMap);
            const active = inst.uid === state.selectedUid;
            const lat = latestMap[inst.uid];
            const recentDone = lat && lat.result === '合格' && daysBetween(lat.date, todayISO()) <= 25;
            return `
              <button onclick="CAL_APP.selectCalInstrument('${inst.uid}')" class="w-full text-left p-2.5 rounded-xl border transition ${active ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-200' : 'border-slate-100 hover:border-slate-300 bg-white'}">
                <div class="flex items-center justify-between gap-1">
                  <span class="font-extrabold text-xs text-slate-900 truncate">${recentDone ? '✅ ' : ''}${esc(inst.code)}</span>
                  <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full ${due.state === 'overdue' ? 'bg-rose-100 text-rose-700' : (due.state === 'soon' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600')}">${esc(due.label)}</span>
                </div>
                <div class="text-[11px] text-slate-500 truncate mt-0.5">${esc(inst.name)}｜${esc(inst.location || '-')}｜${esc(FORM_MAP[inst.formType]?.label || '')}</div>
              </button>`;
          }).join('') : `<div class="text-xs text-slate-400 text-center py-8">此篩選條件下目前沒有待校儀器</div>`}
        </aside>

        <section class="lg:col-span-8">
          ${selInst && state.calDraft ? renderCalibrationForm(selInst, latestMap, patrolList) : `
            <div class="card-surface p-8 text-center text-sm text-slate-400 font-bold">請從左側巡檢清單選擇一台儀器開始校正</div>`}
        </section>
      </div>`;
  }

  function renderCalibrationForm(inst, latestMap, patrolList) {
    const d = state.calDraft;
    recalcDraft();
    const inclusive = Boolean(inst.toleranceInclusive || d.formType === 'cooler' || d.formType === 'cold_room');
    const ruleText = inclusive
      ? `含邊界允收（|器差| ≤ ${inst.toleranceValue} 合格）`
      : `嚴格小於允收（|器差| < ${inst.toleranceText || inst.toleranceValue} 合格）`;

    // 檢查本次內校所用標準件是否過期
    const stdList = state.instruments.filter(i => i.isStandard);
    const expiredUsedStds = (d.stdRefs || []).map(code => {
      const sInst = state.instruments.find(i => i.code === code);
      if (!sInst) return null;
      const due = getInstrumentDueInfo(sInst, latestMap);
      return (due.state === 'overdue' || due.state === 'soon') ? { inst: sInst, due } : null;
    }).filter(Boolean);

    const hasNext = patrolList.findIndex(x => x.uid === inst.uid) >= 0 && patrolList.findIndex(x => x.uid === inst.uid) < patrolList.length - 1;
    const canReuseStd = ['thermometer', 'brix_salt', 'hygrometer'].includes(d.formType) && Boolean(state.batchStdMemory[d.formType]);

    const resBadge = !d.result
      ? '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-500">尚未判定</span>'
      : d.result === '合格'
        ? '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">✅ 合格</span>'
        : `<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-700">❌ ${esc(d.result)}</span>`;

    return `
      <div class="card-surface p-4 space-y-4 animate-fade">
        <!-- 儀器標頭 -->
        <div class="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-lg font-black text-slate-900">${esc(inst.code)}</span>
              <span class="text-sm font-bold text-slate-700">${esc(inst.name)}</span>
              <span class="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-teal-50 text-teal-800">${esc(FORM_MAP[inst.formType]?.label || '')}</span>
              ${inst.scope !== '驗證範圍內' ? '<span class="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-200 text-slate-700">非驗證範圍(米血)</span>' : ''}
            </div>
            <div class="text-xs text-slate-500 mt-1">
              地點：<b>${esc(inst.location || '-')}</b>｜範圍：${esc(inst.range || '-')}｜判定規則：<b class="text-teal-800">${esc(ruleText)}</b>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span id="draftOverallBadge">${resBadge}</span>
            <button onclick="CAL_APP.openDetail('${inst.uid}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">履歷</button>
          </div>
        </div>

        <!-- 標準件過期即時警示 -->
        ${!d.isExternal && expiredUsedStds.length ? `
          <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-bold">
            ⚠️ 注意：本次選用的內校標準件已有到期警示 — ${expiredUsedStds.map(x => `${x.inst.code}（${x.due.label}）`).join('、')}，請確認外校效期！
          </div>` : ''}

        <!-- 基本欄位：日期 / 外校切換 / 校驗者 -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-slate-500 mb-1">校正日期（民國：${fmtROC(d.date)}）</label>
            <input type="date" value="${esc(d.date)}" onchange="CAL_APP.updateDraftField('date', this.value)" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold tabular-nums bg-white" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 mb-1">下次校正日期（民國：${fmtROC(d.nextDate)}）</label>
            <input type="date" value="${esc(d.nextDate)}" onchange="CAL_APP.updateDraftField('nextDate', this.value)" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold tabular-nums bg-white" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 mb-1">校正方式</label>
            <div class="grid grid-cols-2 gap-1.5">
              <button type="button" onclick="CAL_APP.setDraftExternal(false)" class="py-2 rounded-xl text-xs font-bold border ${!d.isExternal ? 'bg-teal-700 text-white border-teal-700' : 'bg-white text-slate-600 border-slate-200'}">廠內校正</button>
              <button type="button" onclick="CAL_APP.setDraftExternal(true)" class="py-2 rounded-xl text-xs font-bold border ${d.isExternal ? 'bg-purple-700 text-white border-purple-700' : 'bg-white text-slate-600 border-slate-200'}">委外校正</button>
            </div>
          </div>
        </div>

        <!-- 本筆校驗者 -->
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">本筆校驗者（可兩人多選）</label>
          <div class="flex items-center gap-1.5 flex-wrap">
            ${state.settings.staff.map(name => {
              const on = (d.calibrators || []).includes(name);
              return `<button type="button" onclick="CAL_APP.toggleDraftCalibrator('${esc(name)}')" class="px-2.5 py-1 rounded-lg text-xs font-bold border ${on ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-600 border-slate-200'}">${on ? '✓ ' : ''}${esc(name)}</button>`;
            }).join('')}
          </div>
        </div>

        <!-- 內校標準件追溯 -->
        ${!d.isExternal && stdList.length ? `
          <div class="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
            <div class="text-[11px] font-bold text-slate-600 mb-1.5">🎯 本次比對使用標準件（ISO 追溯鏈）</div>
            <div class="flex items-center gap-1.5 flex-wrap">
              ${stdList.map(s => {
                const on = (d.stdRefs || []).includes(s.code);
                return `<button type="button" onclick="CAL_APP.toggleDraftStdRef('${esc(s.code)}')" class="px-2 py-1 rounded-lg text-[11px] font-bold border ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'}">${esc(s.code)} ${esc(s.name)}</button>`;
              }).join('')}
            </div>
          </div>` : ''}

        <!-- 量測數據區塊（7+1 表單引擎） -->
        <div class="space-y-2">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <span class="text-xs font-extrabold text-slate-800">📏 量測數值輸入</span>
            <div class="flex items-center gap-1.5">
              ${canReuseStd ? `<button type="button" onclick="CAL_APP.applyBatchStdMemory()" class="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold">📋 沿用上一台標準值</button>` : ''}
              ${d.formType !== 'cooler' ? `<button type="button" onclick="CAL_APP.addDraftPoint()" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">＋ 新增量測點</button>` : ''}
            </div>
          </div>
          ${renderDraftPointsEditor(d)}
        </div>

        <!-- 外校報告編號 & PDF 上傳 -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-1">外校報告編號（選填，如 ANS-N01501569）</label>
            <input type="text" value="${esc(d.reportNo || '')}" oninput="CAL_APP.updateDraftField('reportNo', this.value)" placeholder="例：ANS-G1150022" class="w-full border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold bg-white" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-1">上傳外校報告 PDF / 照片（存入公司雲端硬碟，限 10MB）</label>
            <input type="file" accept=".pdf,image/*" onchange="CAL_APP.handleReportFileSelect(this)" class="w-full text-xs text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-teal-100 file:text-teal-800" />
            ${state.pendingUploadFile ? `<div class="text-[11px] text-teal-700 font-bold mt-1">📎 已選檔案：${esc(state.pendingUploadFile.name)} (${Math.round(state.pendingUploadFile.size / 1024)} KB)</div>` : ''}
          </div>
        </div>

        <!-- 備註 & 異常連動暫停 / 維修複校恢復 -->
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">備註 / 異常處置說明</label>
          <input type="text" value="${esc(d.note || '')}" oninput="CAL_APP.updateDraftField('note', this.value)" placeholder="例：送修調整後複校、正常使用..." class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold bg-white" />
        </div>

        ${(d.result === '不合格' || d.result === '故障') ? `
          <label class="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-extrabold text-rose-800 cursor-pointer">
            <input type="checkbox" ${d.linkSuspend ? 'checked' : ''} onchange="CAL_APP.updateDraftField('linkSuspend', this.checked)" class="w-4 h-4 accent-rose-600" />
            <span>🛑 判定為「${esc(d.result)}」，儲存時一鍵連動將此儀器狀態改為「暫停使用」並寫入異動日誌</span>
          </label>` : ''}

        ${(inst.status === '暫停使用' && d.result === '合格') ? `
          <label class="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800 cursor-pointer">
            <input type="checkbox" ${d.linkResume ? 'checked' : ''} onchange="CAL_APP.updateDraftField('linkResume', this.checked)" class="w-4 h-4 accent-emerald-600" />
            <span>✅ 維修後複校「合格」，儲存時一鍵將此儀器恢復為「使用中」並寫入異動日誌</span>
          </label>` : ''}

        <!-- 儲存操作列 -->
        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onclick="CAL_APP.saveCurrentCalibration(false)" class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold transition">
            💾 僅儲存本筆
          </button>
          ${hasNext ? `
            <button type="button" onclick="CAL_APP.saveCurrentCalibration(true)" class="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold shadow-sm transition">
              💾 儲存並跳下一台 →
            </button>` : ''}
        </div>
      </div>`;
  }

  function renderDraftPointsEditor(d) {
    if (d.formType === 'scale' || d.formType === 'scale_mixue') {
      return `
        <div class="space-y-2">
          ${d.points.map((p, idx) => {
            const rCls = p.result === '不合格' ? 'bg-rose-100 text-rose-700' : (p.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400');
            return `
              <div class="p-2.5 rounded-xl border border-slate-200 bg-white space-y-2">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <div class="flex items-center gap-1.5">
                    <span class="text-xs font-extrabold text-slate-700">${esc(p.label)}</span>
                    <input type="number" step="any" value="${esc(p.std)}" oninput="CAL_APP.updatePoint(${idx}, 'std', this.value)" class="w-20 border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-right tabular-nums" />
                    <select onchange="CAL_APP.updatePoint(${idx}, 'unit', this.value)" class="border border-slate-300 rounded-lg px-1.5 py-1 text-xs font-bold bg-slate-50">
                      <option value="g" ${p.unit === 'g' ? 'selected' : ''}>g</option>
                      <option value="kg" ${p.unit === 'kg' ? 'selected' : ''}>kg</option>
                    </select>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button type="button" onclick="CAL_APP.copyScaleM1(${idx})" class="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-bold">⚡ 帶入 2、3 次</button>
                    <span id="ptDiff-${idx}" class="text-xs font-bold tabular-nums text-slate-600">器差：${p.diff !== null ? EXP.formatNum(p.diff) : '-'}</span>
                    <span id="ptRes-${idx}" class="px-2 py-0.5 rounded-full text-[11px] font-extrabold ${rCls}">${p.result || '-'}</span>
                    ${d.points.length > 1 ? `<button type="button" onclick="CAL_APP.removeDraftPoint(${idx})" class="text-slate-400 hover:text-rose-600 text-xs px-1">✕</button>` : ''}
                  </div>
                </div>
                <div class="grid grid-cols-3 gap-2">
                  <div>
                    <label class="text-[10px] text-slate-400 font-bold">1.測定值</label>
                    <input type="number" step="any" value="${esc(p.m1)}" oninput="CAL_APP.updatePoint(${idx}, 'm1', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="第1次" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums" />
                  </div>
                  <div>
                    <label class="text-[10px] text-slate-400 font-bold">2.測定值</label>
                    <input type="number" step="any" value="${esc(p.m2)}" oninput="CAL_APP.updatePoint(${idx}, 'm2', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="第2次" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums" />
                  </div>
                  <div>
                    <label class="text-[10px] text-slate-400 font-bold">3.測定值</label>
                    <input type="number" step="any" value="${esc(p.m3)}" oninput="CAL_APP.updatePoint(${idx}, 'm3', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="第3次" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums" />
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>`;
    }

    if (d.formType === 'cooler') {
      return ['左', '右'].map(probe => {
        const idxs = d.points.map((p, i) => p.probe === probe ? i : -1).filter(i => i >= 0);
        const first = d.points[idxs[0]];
        const isFault = first && first.fault;
        return `
          <div class="p-3 rounded-xl border ${isFault ? 'border-orange-300 bg-orange-50/60' : 'border-slate-200 bg-white'} space-y-2.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-extrabold">${probe}側探針</span>
                <select onchange="CAL_APP.setCoolerProbeCalibrator('${probe}', this.value)" class="border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold bg-white">
                  <option value="">選擇校驗者</option>
                  ${state.settings.staff.map(n => `<option value="${esc(n)}" ${first && first.calibrator === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
                </select>
              </div>
              <label class="flex items-center gap-1.5 text-xs font-extrabold text-orange-800 cursor-pointer">
                <input type="checkbox" ${isFault ? 'checked' : ''} onchange="CAL_APP.toggleCoolerProbeFault('${probe}', this.checked)" class="w-4 h-4 accent-orange-600" />
                標記${probe}探針故障（顯示 ×）
              </label>
            </div>
            ${isFault ? `<div class="text-xs font-bold text-orange-700 py-1">⚠️ ${probe}側探針已標記為「故障」，履歷表將自動帶出 × 與故障狀態。</div>` : `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                ${idxs.map(idx => {
                  const p = d.points[idx];
                  const rCls = p.result === '不合格' ? 'bg-rose-100 text-rose-700' : (p.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400');
                  return `
                    <div class="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                      <div class="flex items-center justify-between text-xs font-bold">
                        <span>${esc(p.label)}</span>
                        <span id="ptRes-${idx}" class="px-2 py-0.5 rounded-full text-[11px] ${rCls}">${p.diff !== null ? '器差 ' + EXP.formatNum(p.diff) + '℃｜' : ''}${p.result || '-'}</span>
                      </div>
                      <div class="grid grid-cols-2 gap-2">
                        <input type="number" step="any" value="${esc(p.std)}" oninput="CAL_APP.updatePoint(${idx}, 'std', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="標準值(℃)" class="border border-slate-300 rounded-lg px-2 py-1.5 text-sm font-bold bg-white tabular-nums" />
                        <input type="number" step="any" value="${esc(p.meas)}" oninput="CAL_APP.updatePoint(${idx}, 'meas', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="測定值(℃)" class="border border-slate-300 rounded-lg px-2 py-1.5 text-sm font-bold bg-white tabular-nums" />
                      </div>
                    </div>`;
                }).join('')}
              </div>`}
          </div>`;
      }).join('');
    }

    // 溫度計 / 糖鹽度計 / 溫濕度計 / 砝碼 / 冷凍藏庫
    const measPh = d.formType === 'cold_room' ? '面板值' : '測定值';
    return `
      <div class="space-y-2">
        ${d.points.map((p, idx) => {
          const rCls = p.result === '不合格' ? 'bg-rose-100 text-rose-700' : (p.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400');
          return `
            <div class="p-2.5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center gap-2">
              <div class="flex items-center gap-1.5 sm:w-44 shrink-0">
                <input type="text" value="${esc(p.label)}" oninput="CAL_APP.updatePoint(${idx}, 'label', this.value)" class="w-28 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold bg-slate-50" />
                ${d.formType === 'brix_salt' ? `
                  <select onchange="CAL_APP.updatePoint(${idx}, 'unit', this.value)" class="border border-slate-200 rounded-lg px-1 py-1 text-[11px] font-bold">
                    <option value="%" ${p.unit === '%' ? 'selected' : ''}>%</option>
                    <option value="%糖度" ${p.unit === '%糖度' ? 'selected' : ''}>%糖度</option>
                    <option value="%鹽度" ${p.unit === '%鹽度' ? 'selected' : ''}>%鹽度</option>
                  </select>` : `<span class="text-xs font-bold text-slate-500">${esc(p.unit)}</span>`}
              </div>
              <div class="grid grid-cols-2 gap-2 flex-1">
                <input type="number" step="any" value="${esc(p.std)}" oninput="CAL_APP.updatePoint(${idx}, 'std', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="標準值(${esc(p.unit)})" class="border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums" />
                <input type="number" step="any" value="${esc(p.meas)}" oninput="CAL_APP.updatePoint(${idx}, 'meas', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="${measPh}(${esc(p.unit)})" class="border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums" />
              </div>
              <div class="flex items-center justify-between sm:justify-end gap-2 sm:w-36 shrink-0">
                <span id="ptDiff-${idx}" class="text-xs font-bold tabular-nums text-slate-600">${p.diff !== null ? EXP.formatNum(p.diff) : '-'}</span>
                <span id="ptRes-${idx}" class="px-2 py-0.5 rounded-full text-[11px] font-extrabold ${rCls}">${p.result || '-'}</span>
                ${d.points.length > 1 ? `<button type="button" onclick="CAL_APP.removeDraftPoint(${idx})" class="text-slate-400 hover:text-rose-600 text-xs">✕</button>` : ''}
              </div>
            </div>`;
        }).join('')}
      </div>`;
  }

  // ==================== 分頁 3：儀器管理（一覽表 + 異動日誌） ====================
  function renderInstrumentsTab(latestMap, calsByUid) {
    const q = state.instSearch.trim().toLowerCase();
    const filtered = state.instruments.filter(i => {
      if (state.instSubTab !== 'audit' && i.masterGroup !== state.instSubTab) return false;
      if (state.instStatusFilter !== 'ALL') {
        if (state.instStatusFilter === '免校') { if (i.cycle !== '免校') return false; }
        else if (i.status !== state.instStatusFilter) return false;
      }
      if (state.instScopeFilter !== 'ALL' && i.scope !== state.instScopeFilter) return false;
      if (state.instCategoryFilter !== 'ALL' && i.formType !== state.instCategoryFilter) return false;
      if (q) {
        const hay = [i.code, i.name, i.location, i.brandModel, i.note, ...(i.previousCodes || [])].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return `
      <div class="flex items-center justify-between flex-wrap gap-2">
        <div class="flex items-center gap-1.5">
          <button onclick="CAL_APP.setInstSubTab('instrument')" class="px-3.5 py-2 rounded-xl text-xs font-extrabold ${state.instSubTab === 'instrument' ? 'bg-teal-700 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200'}">量規儀器一覽表 (${state.instruments.filter(i => i.masterGroup === 'instrument').length})</button>
          <button onclick="CAL_APP.setInstSubTab('equipment')" class="px-3.5 py-2 rounded-xl text-xs font-extrabold ${state.instSubTab === 'equipment' ? 'bg-teal-700 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200'}">生產設備一覽表 (${state.instruments.filter(i => i.masterGroup === 'equipment').length})</button>
          <button onclick="CAL_APP.setInstSubTab('audit')" class="px-3.5 py-2 rounded-xl text-xs font-extrabold ${state.instSubTab === 'audit' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200'}">📜 異動日誌 (${state.auditLogs.length})</button>
        </div>
        <button onclick="CAL_APP.openNewInstrumentModal()" class="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold shadow-sm">＋ 新增儀器 / 設備</button>
      </div>

      ${state.instSubTab === 'audit' ? renderAuditLogsList() : `
        <section class="card-surface p-3.5 space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="text" value="${esc(state.instSearch)}" oninput="CAL_APP.setInstFilter('instSearch', this.value)" placeholder="搜尋編號、曾用編號、名稱、地點..." class="sm:col-span-2 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold" />
            <select onchange="CAL_APP.setInstFilter('instStatusFilter', this.value)" class="border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white">
              <option value="ALL" ${state.instStatusFilter === 'ALL' ? 'selected' : ''}>全部狀態</option>
              <option value="使用中" ${state.instStatusFilter === '使用中' ? 'selected' : ''}>使用中</option>
              <option value="暫停使用" ${state.instStatusFilter === '暫停使用' ? 'selected' : ''}>暫停使用</option>
              <option value="報廢" ${state.instStatusFilter === '報廢' ? 'selected' : ''}>報廢</option>
              <option value="免校" ${state.instStatusFilter === '免校' ? 'selected' : ''}>免校</option>
            </select>
            <select onchange="CAL_APP.setInstFilter('instScopeFilter', this.value)" class="border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white">
              <option value="ALL" ${state.instScopeFilter === 'ALL' ? 'selected' : ''}>全部範圍</option>
              <option value="驗證範圍內" ${state.instScopeFilter === '驗證範圍內' ? 'selected' : ''}>僅驗證範圍內</option>
              <option value="非驗證範圍(米血)" ${state.instScopeFilter === '非驗證範圍(米血)' ? 'selected' : ''}>非驗證範圍(米血)</option>
            </select>
          </div>

          <div class="text-xs text-slate-500 font-bold">顯示 ${filtered.length} 台設備（點任一列查看完整履歷、外校 PDF、改編號或變更狀態）</div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-slate-200 text-slate-500 bg-slate-50">
                  <th class="py-2 px-2">編號 / 標籤</th>
                  <th class="py-2 px-2">名稱 / 允收</th>
                  <th class="py-2 px-2">地點 / 週期</th>
                  <th class="py-2 px-2">狀態</th>
                  <th class="py-2 px-2">最近校正 / 到期</th>
                  <th class="py-2 px-2 text-right">操作</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${filtered.map(inst => {
                  const lat = latestMap[inst.uid];
                  const due = getInstrumentDueInfo(inst, latestMap);
                  const stCls = inst.status === '使用中' ? 'bg-emerald-100 text-emerald-800' : (inst.status === '報廢' ? 'bg-slate-200 text-slate-600' : 'bg-orange-100 text-orange-800');
                  return `
                    <tr class="hover:bg-teal-50/40 cursor-pointer" onclick="CAL_APP.openDetail('${inst.uid}')">
                      <td class="py-2.5 px-2">
                        <div class="font-extrabold text-slate-900">${esc(inst.code)}</div>
                        <div class="flex items-center gap-1 mt-0.5 flex-wrap">
                          <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${inst.labelSize === '30x20' ? '小標30×20' : '大標50×30'}${inst.useQr ? '+QR' : ''}</span>
                          ${inst.isStandard ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 font-bold">標準件</span>' : ''}
                          ${inst.scope !== '驗證範圍內' ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">米血</span>' : ''}
                        </div>
                      </td>
                      <td class="py-2.5 px-2">
                        <div class="font-bold text-slate-800">${esc(inst.name)}</div>
                        <div class="text-[11px] text-slate-400">${esc(inst.toleranceText || '-')}｜${esc(inst.brandModel || '')}</div>
                      </td>
                      <td class="py-2.5 px-2">
                        <div class="font-semibold text-slate-700">${esc(inst.location || '-')}</div>
                        <div class="text-[11px] text-slate-400">週期：${esc(inst.cycle)}</div>
                      </td>
                      <td class="py-2.5 px-2">
                        <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${stCls}">${esc(inst.status)}</span>
                      </td>
                      <td class="py-2.5 px-2 tabular-nums">
                        ${lat ? `<div class="font-bold ${lat.result === '合格' ? 'text-slate-700' : 'text-rose-600'}">${fmtROC(lat.date)} (${esc(lat.result)})</div>` : '<div class="text-slate-400">尚無紀錄</div>'}
                        ${due.nextDate ? `<div class="text-[11px] ${due.state === 'overdue' ? 'text-rose-600 font-extrabold' : 'text-slate-400'}">下次：${fmtROC(due.nextDate)}</div>` : ''}
                      </td>
                      <td class="py-2.5 px-2 text-right" onclick="event.stopPropagation()">
                        <button onclick="CAL_APP.startCalibrate('${inst.uid}')" class="px-2.5 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-bold">校正</button>
                      </td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </section>`}`;
  }

  function renderAuditLogsList() {
    return `
      <section class="card-surface p-4 space-y-2">
        <div class="text-xs font-extrabold text-slate-700">儀器生命週期異動日誌（新增、編號變更、狀態異動、資料修改自動留痕）</div>
        <div class="divide-y divide-slate-100">
          ${state.auditLogs.length ? state.auditLogs.slice(0, 120).map(l => `
            <div class="py-2.5 flex items-start justify-between gap-3 text-xs">
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold">${esc(l.action)}</span>
                  <span class="font-extrabold text-slate-900">${esc(l.code)}</span>
                  <span class="text-slate-500">操作者：${esc(l.operator || '-')}</span>
                </div>
                <div class="text-slate-600 mt-1">${esc(l.detail)}</div>
              </div>
              <div class="text-[11px] text-slate-400 tabular-nums shrink-0">${esc((l.timestamp || '').replace('T', ' ').slice(0, 16))}</div>
            </div>`).join('') : '<div class="text-xs text-slate-400 py-6 text-center">尚無異動日誌</div>'}
        </div>
      </section>`;
  }

  // ==================== 分頁 4：簽核與匯出（批次簽核 / PDF & XLSX / 精臣雲標籤） ====================
  function renderExportTab(latestMap, calsByUid) {
    const instMap = Object.fromEntries(state.instruments.map(i => [i.uid, i]));
    const signList = state.calibrations
      .filter(c => {
        if (state.signFilter === 'unconfirmed') return !c.confirmedBy;
        if (state.signFilter === 'unapproved') return Boolean(c.confirmedBy) && !c.approvedBy;
        return true;
      })
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const selectedSignCount = Object.keys(state.selectedSignIds).filter(k => state.selectedSignIds[k]).length;

    // 精臣雲可選校正日期批次
    const distinctDates = [...new Set(state.calibrations.map(c => c.date).filter(Boolean))].sort().reverse();
    if (!state.labelSelectedDate && distinctDates.length) state.labelSelectedDate = distinctDates[0];
    const labelTargets = getNiimbotTargetInstruments(latestMap);
    const bigCount = labelTargets.filter(i => (i.labelSize || '50x30') === '50x30').length;
    const smallCount = labelTargets.filter(i => i.labelSize === '30x20').length;

    const exportTargets = getSelectedExportInstruments();

    return `
      <!-- A. 待簽核集中審核區 -->
      <section class="card-surface p-4 space-y-3">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 class="text-sm font-extrabold text-slate-900">✍️ 待簽核集中審核（確認者 ／ 主管）</h2>
            <p class="text-[11px] text-slate-500">目前操作簽核人：<b>${esc(state.currentUser)}</b>（${state.signatures[state.currentUser] ? '✅ 已設定簽名檔，匯出時自動套印' : '⚠️ 尚未設簽名檔，可至「設定」手寫或產生印章'}）</p>
          </div>
          <div class="flex items-center gap-1.5">
            ${[
              ['unconfirmed', '待確認者'],
              ['unapproved', '待主管核准'],
              ['all', '全部紀錄']
            ].map(([k, lbl]) => `
              <button onclick="CAL_APP.setSignFilter('${k}')" class="px-3 py-1.5 rounded-xl text-xs font-bold ${state.signFilter === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}">${lbl}</button>
            `).join('')}
          </div>
        </div>

        <div class="flex items-center justify-between flex-wrap gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
          <div class="flex items-center gap-2">
            <button onclick="CAL_APP.toggleSelectAllSign(true)" class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-bold">全選目前 (${Math.min(signList.length, 50)})</button>
            <button onclick="CAL_APP.toggleSelectAllSign(false)" class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-bold">取消全選</button>
            <span class="text-xs font-bold text-slate-600">已勾選 ${selectedSignCount} 筆</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button onclick="CAL_APP.runBatchSign('confirm')" class="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold">✓ 批次「確認者」簽核</button>
            <button onclick="CAL_APP.runBatchSign('approve')" class="px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold">★ 批次「主管」核准</button>
          </div>
        </div>

        <div class="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
          ${signList.slice(0, 50).map(c => {
            const inst = instMap[c.uid];
            const checked = Boolean(state.selectedSignIds[c.id]);
            const rCls = c.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700';
            return `
              <label class="flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer text-xs">
                <div class="flex items-center gap-2.5 min-w-0">
                  <input type="checkbox" ${checked ? 'checked' : ''} onchange="CAL_APP.toggleSignId('${c.id}', this.checked)" class="w-4 h-4 accent-teal-700 shrink-0" />
                  <div class="min-w-0">
                    <div class="font-extrabold text-slate-900 truncate">${esc(c.code)} ${inst ? esc(inst.name) : ''} <span class="font-normal text-slate-400">(${fmtROC(c.date)})</span></div>
                    <div class="text-[11px] text-slate-500 truncate">校驗者：${esc((c.calibrators || []).join('/'))}｜確認：${esc(c.confirmedBy || '未簽')}｜主管：${esc(c.approvedBy || '未簽')}</div>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold shrink-0 ${rCls}">${esc(c.result)}</span>
              </label>`;
          }).join('') || '<div class="text-xs text-slate-400 py-6 text-center">沒有符合條件的待簽核紀錄</div>'}
        </div>
      </section>

      <!-- B. 稽核報表匯出（PDF + XLSX，彈性選分類/排除米血） -->
      <section class="card-surface p-4 space-y-3">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 class="text-sm font-extrabold text-slate-900">📄 稽核報表匯出（P-006-03-B 履歷表 ＋ P-006-02-B 一覽表）</h2>
            <p class="text-[11px] text-slate-500">可自由勾選要匯出的設備類別（支援一鍵排除非驗證範圍的米血區）</p>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button onclick="CAL_APP.applyExportPreset('verified')" class="px-2.5 py-1.5 rounded-xl bg-teal-50 border border-teal-300 text-teal-900 text-xs font-extrabold">✅ 僅驗證範圍（排除米血）</button>
            <button onclick="CAL_APP.applyExportPreset('mixue')" class="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-extrabold">僅米血區</button>
            <button onclick="CAL_APP.applyExportPreset('all')" class="px-2.5 py-1.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold">全選</button>
          </div>
        </div>

        <div class="flex items-center gap-1.5 flex-wrap">
          ${FORM_TYPES.map(t => {
            const on = Boolean(state.exportCats[t.id]);
            const cnt = state.instruments.filter(i => i.formType === t.id).length;
            return `
              <button onclick="CAL_APP.toggleExportCat('${t.id}')" class="px-3 py-1.5 rounded-xl text-xs font-bold border transition ${on ? 'bg-teal-700 text-white border-teal-700' : 'bg-white text-slate-500 border-slate-200'}">
                ${on ? '✓ ' : ''}${t.label} (${cnt})
              </button>`;
          }).join('')}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
          <div class="space-y-1.5">
            <div class="font-extrabold text-slate-700">匯出內容</div>
            <label class="flex items-center gap-1.5 font-semibold"><input type="checkbox" ${state.exportIncludeLists ? 'checked' : ''} onchange="CAL_APP.setExportOpt('exportIncludeLists', this.checked)" class="accent-teal-700" /> 包含一覽表 (P-006-02-B)</label>
            <label class="flex items-center gap-1.5 font-semibold"><input type="checkbox" ${state.exportIncludeResumes ? 'checked' : ''} onchange="CAL_APP.setExportOpt('exportIncludeResumes', this.checked)" class="accent-teal-700" /> 包含各儀器履歷表 (P-006-03-B)</label>
            <label class="flex items-center gap-1.5 font-semibold"><input type="checkbox" ${state.exportIncludeSignatures ? 'checked' : ''} onchange="CAL_APP.setExportOpt('exportIncludeSignatures', this.checked)" class="accent-teal-700" /> 套印電子簽名／印章（取消則留空手簽）</label>
          </div>
          <div class="space-y-1.5">
            <div class="font-extrabold text-slate-700">校正日期區間（選填）</div>
            <input type="date" value="${esc(state.exportDateFrom)}" onchange="CAL_APP.setExportOpt('exportDateFrom', this.value)" class="w-full border border-slate-300 rounded-lg px-2 py-1 bg-white" />
            <input type="date" value="${esc(state.exportDateTo)}" onchange="CAL_APP.setExportOpt('exportDateTo', this.value)" class="w-full border border-slate-300 rounded-lg px-2 py-1 bg-white" />
          </div>
          <div class="space-y-1.5">
            <div class="font-extrabold text-slate-700">日期顯示格式</div>
            <select onchange="CAL_APP.setExportOpt('exportDateMode', this.value)" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 font-bold bg-white">
              <option value="roc" ${state.exportDateMode === 'roc' ? 'selected' : ''}>民國年（例：115/8/31）</option>
              <option value="ad" ${state.exportDateMode === 'ad' ? 'selected' : ''}>西元年（例：2026/08/31）</option>
            </select>
            <div class="text-[11px] text-teal-800 font-extrabold pt-1">目前選取：共 ${exportTargets.length} 台設備</div>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 flex-wrap">
          <button onclick="CAL_APP.runPrintPdf()" class="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-sm">
            🖨️ 匯出 PDF ／ 列印紙本
          </button>
          <button onclick="CAL_APP.runDownloadXlsx()" class="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-sm">
            📊 下載正式 XLSX（乾淨無卡頓公式）
          </button>
        </div>
      </section>

      <!-- C. 精臣雲（NIIMBOT）批次標籤匯出 -->
      <section class="card-surface p-4 space-y-3">
        <div>
          <h2 class="text-sm font-extrabold text-slate-900">🏷️ 精臣雲（NIIMBOT）批次標籤匯出</h2>
          <p class="text-[11px] text-slate-500">自動區分「大標籤 50×30mm（含 QR 網址欄）」與「小標籤 30×20mm（糖鹽／溫度／溫濕度計純文字）」，匯入精臣雲直接整批印！</p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <select onchange="CAL_APP.setExportOpt('labelBatchMode', this.value)" class="border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white">
            <option value="latestDate" ${state.labelBatchMode === 'latestDate' ? 'selected' : ''}>依校正日期批次匯出</option>
            <option value="active" ${state.labelBatchMode === 'active' ? 'selected' : ''}>全部「使用中」應校設備</option>
            <option value="all" ${state.labelBatchMode === 'all' ? 'selected' : ''}>全部設備（含暫停）</option>
          </select>
          ${state.labelBatchMode === 'latestDate' ? `
            <select onchange="CAL_APP.setExportOpt('labelSelectedDate', this.value)" class="border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white tabular-nums">
              ${distinctDates.map(dt => `<option value="${dt}" ${state.labelSelectedDate === dt ? 'selected' : ''}>校正批次：${fmtROC(dt)} (${dt})</option>`).join('')}
            </select>` : ''}
        </div>

        <!-- 標籤實體預覽 -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col justify-between gap-2">
            <div class="text-xs font-extrabold text-slate-700">大標籤 50×30mm（本次共 ${bigCount} 張｜磅秤／冷卻機／冷凍藏庫／砝碼）</div>
            <div class="niimbot-preview p-2 rounded text-[11px] max-w-[240px]">
              <div class="text-center font-extrabold border-b border-black pb-0.5 mb-1 text-xs">校正合格</div>
              <div>設備名稱：冷卻機</div>
              <div>設備編號：COLD-A</div>
              <div>校正日期：115/11/9</div>
              <div>下次校正日期：116/2/9</div>
              <div>校正者：黃鈺婷/蔡昕岑</div>
            </div>
            <button onclick="CAL_APP.runDownloadNiimbot('50x30')" class="w-full py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold">⬇️ 下載大標籤 50×30mm (.xlsx)</button>
          </div>

          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col justify-between gap-2">
            <div class="text-xs font-extrabold text-slate-700">小標籤 30×20mm（本次共 ${smallCount} 張｜糖鹽度／溫度／溫濕度計）</div>
            <div class="niimbot-preview p-2 rounded text-[10px] max-w-[200px]">
              <div class="text-center font-extrabold border-b border-black pb-0.5 mb-1 text-[11px]">校正合格</div>
              <div>設備名稱：糖鹽度計</div>
              <div>設備編號：1F-P-S-08</div>
              <div>校正日期：115/11/9</div>
              <div>下次校正日期：116/2/9</div>
              <div>校正者：黃鈺婷/蔡昕岑</div>
            </div>
            <button onclick="CAL_APP.runDownloadNiimbot('30x20')" class="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold">⬇️ 下載小標籤 30×20mm (.xlsx)</button>
          </div>
        </div>
      </section>`;
  }

  // ==================== 分頁 5：設定（簽名檔 / 公司試算表連線 / LINE WORKS 預留） ====================
  function renderSettingsTab() {
    const lw = state.settings.lineWorks || {};
    return `
      <!-- 1. 目前操作人與簽名檔（手寫板 + 電子印章，沿用 receiving-v2） -->
      <section class="card-surface p-4 space-y-3">
        <h2 class="text-sm font-extrabold text-slate-900">✍️ 我的操作身分與簽名檔（手寫 ＋ 蓋章）</h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-slate-500 mb-1">目前操作／簽核人員姓名</label>
            <div class="flex gap-2">
              <input id="currentUserInput" type="text" value="${esc(state.currentUser)}" class="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold" />
              <button onclick="CAL_APP.saveCurrentUser()" class="px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-extrabold">套用</button>
            </div>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 mb-1">廠內校驗人員名單（逗號分隔）</label>
            <div class="flex gap-2">
              <input id="staffListInput" type="text" value="${esc(state.settings.staff.join(', '))}" class="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold" />
              <button onclick="CAL_APP.saveStaffList()" class="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-extrabold">儲存名單</button>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2">
          <!-- 手寫簽名板 -->
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-extrabold text-slate-700">手寫簽名板</span>
              <button onclick="CAL_APP.clearSigCanvas()" class="text-xs font-bold text-slate-500 hover:text-rose-600">清除重寫</button>
            </div>
            <canvas id="sigCanvas" width="480" height="140" class="w-full h-32 bg-white border border-slate-300 rounded-xl cursor-crosshair touch-none"></canvas>
            <button onclick="CAL_APP.saveHandwrittenSig()" class="w-full py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold">💾 儲存為「${esc(state.currentUser)}」的手寫簽名</button>
          </div>

          <!-- 電子印章產生器 -->
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 flex flex-col justify-between">
            <div class="space-y-2">
              <div class="text-xs font-extrabold text-slate-700">自動產生電子職名章（蓋章版）</div>
              <div class="grid grid-cols-2 gap-2">
                <input id="stampNameInput" type="text" value="${esc(state.currentUser)}" placeholder="印章姓名" class="border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white" />
                <select id="stampStyleSelect" class="border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white">
                  <option value="rect">紅框長方職名章</option>
                  <option value="oval">紅框橢圓審核章</option>
                </select>
              </div>
              <button onclick="CAL_APP.generateAndSaveStamp()" class="w-full py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold">🔴 產生並儲存為「${esc(state.currentUser)}」的印章</button>
            </div>
            <div class="pt-2 border-t border-slate-200">
              <div class="text-[11px] font-bold text-slate-500 mb-1.5">已儲存的簽名／印章：</div>
              <div class="flex items-center gap-2 flex-wrap">
                ${Object.keys(state.signatures).length ? Object.entries(state.signatures).map(([n, url]) => `
                  <div class="px-2 py-1 rounded-lg bg-white border border-slate-200 flex items-center gap-1.5">
                    <span class="text-[11px] font-bold text-slate-600">${esc(n)}</span>
                    <img src="${url}" class="h-6 max-w-[64px] object-contain" />
                  </div>`).join('') : '<span class="text-xs text-slate-400">尚未建立任何簽名檔</span>'}
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. 公司 Google 試算表 & 雲端連線設定 -->
      <section class="card-surface p-4 space-y-3">
        <div>
          <h2 class="text-sm font-extrabold text-slate-900">☁️ 公司 Google 試算表與雲端硬碟連線</h2>
          <p class="text-[11px] text-slate-500">將 <code>gas/Code.gs</code> 貼到公司 Google 試算表的 Apps Script 並部署後，貼上 <code>/exec</code> 網址即可啟用多人即時雲端同步與 PDF 上傳。</p>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-slate-500 mb-1">GAS Web App 網址 (/exec)</label>
            <input id="gasUrlInput" type="url" value="${esc(state.gasUrl)}" placeholder="https://script.google.com/macros/s/....../exec" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 mb-1">廠內共用暗號 (ACCESS_KEY)</label>
            <input id="accessKeyInput" type="password" value="${esc(state.accessKey)}" placeholder="與進料驗收 V2 共用" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold" />
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button onclick="CAL_APP.saveCloudConnection()" class="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold">💾 儲存並連線測試</button>
          ${state.gasUrl ? `
            <button onclick="CAL_APP.pushSeedToCloud()" class="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold">🚀 一鍵匯入 96 台設備與 224 筆歷史紀錄至公司試算表</button>` : ''}
          <button onclick="CAL_APP.resetLocalSeed()" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">🔄 重置本機初始範例資料</button>
        </div>
      </section>

      <!-- 3. LINE WORKS 自動到期提醒（預留架構） -->
      <section class="card-surface p-4 space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-sm font-extrabold text-slate-900">🔔 LINE WORKS 自動到期提醒（預留架構）</h2>
            <p class="text-[11px] text-slate-500">待公司正式導入 LINE WORKS 後，貼上群組 Webhook 並於 GAS 執行 <code>setupWeeklyReminderTrigger</code> 即可每週自動推播。</p>
          </div>
          <label class="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 cursor-pointer">
            <input id="lwEnabledInput" type="checkbox" ${lw.enabled ? 'checked' : ''} class="w-4 h-4 accent-teal-700" /> 啟用
          </label>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-slate-500 mb-1">LINE WORKS Webhook URL</label>
            <input id="lwUrlInput" type="url" value="${esc(lw.webhookUrl || '')}" placeholder="https://..." class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 mb-1">一般設備提前提醒（天）</label>
            <input id="lwDaysInput" type="number" value="${Number(lw.remindDays || 30)}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 mb-1">標準件外校提前（天）</label>
            <input id="lwStdDaysInput" type="number" value="${Number(lw.stdRemindDays || 45)}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold" />
          </div>
        </div>
        <div class="flex items-center gap-2">
          <button onclick="CAL_APP.saveLineWorksConfig()" class="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold">儲存提醒設定</button>
          <button onclick="CAL_APP.testLineWorks()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">發送測試訊息</button>
        </div>
      </section>`;
  }

  // ==================== 彈窗：儀器詳情 / 新增編輯 / 改編號 / 變更狀態 ====================
  function renderModal(latestMap, calsByUid) {
    const m = state.modal;
    let body = '';
    if (m.type === 'detail') {
      const inst = state.instruments.find(i => i.uid === m.uid);
      if (!inst) return '';
      const recs = (calsByUid[inst.uid] || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const due = getInstrumentDueInfo(inst, latestMap);
      body = `
        <div class="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="text-lg font-black text-slate-900">${esc(inst.code)}</h3>
              <span class="text-sm font-bold text-slate-700">${esc(inst.name)}</span>
              <span class="px-2 py-0.5 rounded-full text-xs font-bold ${inst.status === '使用中' ? 'bg-emerald-100 text-emerald-800' : 'bg-orange-100 text-orange-800'}">${esc(inst.status)}</span>
            </div>
            ${inst.previousCodes && inst.previousCodes.length ? `<div class="text-xs font-bold text-indigo-700 mt-0.5">🔗 曾用編號（履歷已保留串接）：${esc(inst.previousCodes.join(' → '))}</div>` : ''}
          </div>
          <button onclick="CAL_APP.closeModal()" class="text-slate-400 hover:text-slate-700 text-xl font-bold px-2">✕</button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 py-3 text-xs">
          <div class="sm:col-span-2 grid grid-cols-2 gap-y-1.5 gap-x-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div><span class="text-slate-400">地點：</span><b>${esc(inst.location || '-')}</b></div>
            <div><span class="text-slate-400">單位：</span><b>${esc(inst.department || '-')}</b></div>
            <div><span class="text-slate-400">週期：</span><b>${esc(inst.cycle)}</b></div>
            <div><span class="text-slate-400">到期：</span><b>${due.nextDate ? fmtROC(due.nextDate) + ' (' + due.label + ')' : due.label}</b></div>
            <div><span class="text-slate-400">允收：</span><b>${esc(inst.toleranceText || '-')} (${inst.toleranceInclusive ? '含邊界≤' : '嚴格<'})</b></div>
            <div><span class="text-slate-400">標籤：</span><b>${inst.labelSize === '30x20' ? '小 30×20mm' : '大 50×30mm'}${inst.useQr ? ' + QR' : ''}</b></div>
            <div><span class="text-slate-400">範圍：</span><b>${esc(inst.scope)}</b></div>
            <div><span class="text-slate-400">廠牌：</span><b>${esc(inst.brandModel || '-')}</b></div>
            <div class="col-span-2"><span class="text-slate-400">備註：</span>${esc(inst.note || '-')}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col items-center justify-center text-center">
            <div id="detailQrBox" class="bg-white p-1.5 rounded-lg border border-slate-200"></div>
            <div class="text-[10px] text-slate-500 mt-1.5 font-bold">${inst.useQr ? '精臣雲大標籤 QR 預覽' : '此設備預設純文字小標籤'}</div>
          </div>
        </div>

        <!-- 生命週期快捷操作 -->
        <div class="flex items-center gap-1.5 flex-wrap pb-3 border-b border-slate-200">
          <button onclick="CAL_APP.closeModal(); CAL_APP.startCalibrate('${inst.uid}')" class="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-extrabold">📝 ${inst.status === '暫停使用' ? '維修後複校' : '新增校正'}</button>
          <button onclick="CAL_APP.openEditInstrumentModal('${inst.uid}')" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">✏️ 編輯資料</button>
          <button onclick="CAL_APP.openChangeCodeModal('${inst.uid}')" class="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold">🔀 變更編號（不斷鏈）</button>
          <button onclick="CAL_APP.openStatusModal('${inst.uid}')" class="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold">⚡ 暫停／恢復／報廢</button>
          <button onclick="CAL_APP.printSingleResume('${inst.uid}')" class="px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-bold">🖨️ 單台 PDF 履歷</button>
        </div>

        <!-- 歷史校正紀錄 -->
        <div class="pt-3 space-y-2 max-h-72 overflow-y-auto">
          <div class="text-xs font-extrabold text-slate-700">歷史校正履歷（共 ${recs.length} 筆）</div>
          ${recs.length ? recs.map(r => `
            <div class="p-3 rounded-xl border border-slate-200 bg-white space-y-1 text-xs">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="font-extrabold text-slate-900">
                  ${fmtROC(r.date)}（${esc((r.calibrators || []).join('/'))}）
                  ${r.isRetest ? '<span class="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px]">複校</span>' : ''}
                </div>
                <div class="flex items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold ${r.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}">${esc(r.result)}</span>
                  ${r.reportUrl ? `<a href="${esc(r.reportUrl)}" target="_blank" rel="noopener" class="px-2 py-0.5 rounded-lg bg-purple-100 text-purple-800 font-bold hover:underline">📄 外校 PDF</a>` : ''}
                  <button onclick="CAL_APP.deleteCalRecord('${r.id}')" class="text-slate-400 hover:text-rose-600 px-1" title="刪除此筆">🗑️</button>
                </div>
              </div>
              <div class="text-[11px] text-slate-600">
                ${(r.points || []).map(p => `${esc(p.label)}: ${p.fault ? '故障(×)' : `標準 ${EXP.formatNum(p.std)} / 差 ${EXP.formatNum(p.diff)} (${esc(p.result)})`}`).join(' ｜ ')}
              </div>
              <div class="text-[11px] text-slate-400">
                下次：${fmtROC(r.nextDate)}｜確認：${esc(r.confirmedBy || '未簽')}｜主管：${esc(r.approvedBy || '未簽')}
                ${r.reportNo ? `｜報告編號：<b>${esc(r.reportNo)}</b>` : ''}
                ${r.stdRefs && r.stdRefs.length ? `｜標準件：${esc(r.stdRefs.join(','))}` : ''}
                ${r.note ? `｜${esc(r.note)}` : ''}
              </div>
            </div>`).join('') : '<div class="text-xs text-slate-400 text-center py-6">尚無校正紀錄</div>'}
        </div>`;
    } else if (m.type === 'editInst') {
      const i = m.draft;
      body = `
        <div class="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 class="text-base font-extrabold text-slate-900">${i.uid ? '編輯設備資料：' + esc(i.code) : '＋ 新增量規儀器／生產設備'}</h3>
          <button onclick="CAL_APP.closeModal()" class="text-slate-400 text-xl font-bold px-2">✕</button>
        </div>
        <form onsubmit="event.preventDefault(); CAL_APP.submitInstrumentForm();" class="pt-3 space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block font-bold text-slate-600 mb-1">儀器／設備編號 *</label>
              <input id="fCode" required value="${esc(i.code)}" ${i.uid ? 'readonly class="w-full border border-slate-200 bg-slate-100 rounded-xl px-3 py-2 font-bold"' : 'class="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold"'} placeholder="例：1F-P-E-27" />
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">儀器名稱 *</label>
              <input id="fName" required value="${esc(i.name)}" class="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold" placeholder="例：電子秤" />
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">主檔歸屬</label>
              <select id="fMasterGroup" class="w-full border border-slate-300 rounded-xl px-2.5 py-2 font-bold bg-white">
                <option value="instrument" ${i.masterGroup === 'instrument' ? 'selected' : ''}>量規儀器一覽表</option>
                <option value="equipment" ${i.masterGroup === 'equipment' ? 'selected' : ''}>生產設備一覽表</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">校正表單類型</label>
              <select id="fFormType" onchange="CAL_APP.onFormTypeChangeInModal(this.value)" class="w-full border border-slate-300 rounded-xl px-2.5 py-2 font-bold bg-white">
                ${FORM_TYPES.map(t => `<option value="${t.id}" ${i.formType === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">使用地點（區域）</label>
              <input id="fLocation" value="${esc(i.location)}" class="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold" placeholder="例：備料區 / 冷卻區" />
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">使用單位</label>
              <input id="fDept" value="${esc(i.department || '生產部')}" class="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold" />
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">校驗週期</label>
              <select id="fCycle" class="w-full border border-slate-300 rounded-xl px-2.5 py-2 font-bold bg-white">
                ${['季', '半年', '年', '免校'].map(c => `<option value="${c}" ${i.cycle === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">允收範圍文字 / 數值</label>
              <div class="flex gap-1.5">
                <input id="fTolText" value="${esc(i.toleranceText)}" placeholder="±2℃" class="w-1/2 border border-slate-300 rounded-xl px-2 py-2 font-bold" />
                <input id="fTolVal" type="number" step="any" value="${esc(i.toleranceValue ?? 2)}" class="w-1/2 border border-slate-300 rounded-xl px-2 py-2 font-bold" />
              </div>
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">驗證範圍</label>
              <select id="fScope" class="w-full border border-slate-300 rounded-xl px-2.5 py-2 font-bold bg-white">
                <option value="驗證範圍內" ${i.scope === '驗證範圍內' ? 'selected' : ''}>驗證範圍內</option>
                <option value="非驗證範圍(米血)" ${i.scope !== '驗證範圍內' ? 'selected' : ''}>非驗證範圍(米血)</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">精臣雲標籤尺寸</label>
              <select id="fLabelSize" class="w-full border border-slate-300 rounded-xl px-2.5 py-2 font-bold bg-white">
                <option value="50x30" ${i.labelSize === '50x30' ? 'selected' : ''}>大標籤 50×30mm</option>
                <option value="30x20" ${i.labelSize === '30x20' ? 'selected' : ''}>小標籤 30×20mm</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">廠牌及型號</label>
              <input id="fBrand" value="${esc(i.brandModel)}" class="w-full border border-slate-300 rounded-xl px-3 py-2" />
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">量測範圍 / 最小單位</label>
              <div class="flex gap-1.5">
                <input id="fRange" value="${esc(i.range)}" placeholder="0~30kg" class="w-3/5 border border-slate-300 rounded-xl px-2 py-2" />
                <input id="fMinUnit" value="${esc(i.minUnit)}" placeholder="2g" class="w-2/5 border border-slate-300 rounded-xl px-2 py-2" />
              </div>
            </div>
            <div class="col-span-2">
              <label class="block font-bold text-slate-600 mb-1">磅秤預設標準值（逗號分隔，例：50, 300, 5000）</label>
              <input id="fStdVals" value="${esc((i.stdValues || []).join(', '))}" class="w-full border border-slate-300 rounded-xl px-3 py-2" />
            </div>
            <div class="col-span-2 flex items-center gap-4 flex-wrap bg-slate-50 p-2.5 rounded-xl">
              <label class="flex items-center gap-1.5 font-bold"><input id="fIsStd" type="checkbox" ${i.isStandard ? 'checked' : ''} class="accent-purple-700" /> 設為「標準件 / 外校砝碼」</label>
              <label class="flex items-center gap-1.5 font-bold"><input id="fUseQr" type="checkbox" ${i.useQr ? 'checked' : ''} class="accent-teal-700" /> 標籤加印 QR Code</label>
              <label class="flex items-center gap-1.5 font-bold"><input id="fInclusive" type="checkbox" ${i.toleranceInclusive ? 'checked' : ''} class="accent-teal-700" /> 含邊界允收 (≤ 合格)</label>
            </div>
            <div class="col-span-2">
              <label class="block font-bold text-slate-600 mb-1">備註</label>
              <input id="fNote" value="${esc(i.note)}" class="w-full border border-slate-300 rounded-xl px-3 py-2" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2 rounded-xl bg-slate-100 font-bold">取消</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-teal-700 text-white font-extrabold">💾 儲存設備</button>
          </div>
        </form>`;
    } else if (m.type === 'changeCode') {
      const inst = state.instruments.find(i => i.uid === m.uid);
      body = `
        <div class="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 class="text-base font-extrabold text-slate-900">🔀 變更儀器編號（保留所有歷史履歷不斷鏈）</h3>
          <button onclick="CAL_APP.closeModal()" class="text-slate-400 text-xl font-bold px-2">✕</button>
        </div>
        <form onsubmit="event.preventDefault(); CAL_APP.submitChangeCode();" class="pt-3 space-y-3 text-xs">
          <div class="p-3 rounded-xl bg-indigo-50 text-indigo-900 font-bold">
            目前編號：${esc(inst.code)}（${esc(inst.name)}）<br/>
            變更後系統會自動把「${esc(inst.code)}」記入曾用編號，過去所有校正履歷都會無縫接軌！
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">新儀器編號 *</label>
            <input id="ccNewCode" required placeholder="例：2F-P-E-55" class="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold" />
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">新使用地點（若同時移區可填）</label>
            <input id="ccNewLoc" value="${esc(inst.location || '')}" class="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold" />
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">異動原因 *</label>
            <input id="ccReason" required placeholder="例：移至 2F 米血區使用" class="w-full border border-slate-300 rounded-xl px-3 py-2" />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2 rounded-xl bg-slate-100 font-bold">取消</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-indigo-700 text-white font-extrabold">確認變更編號</button>
          </div>
        </form>`;
    } else if (m.type === 'status') {
      const inst = state.instruments.find(i => i.uid === m.uid);
      body = `
        <div class="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 class="text-base font-extrabold text-slate-900">⚡ 變更設備狀態：${esc(inst.code)}</h3>
          <button onclick="CAL_APP.closeModal()" class="text-slate-400 text-xl font-bold px-2">✕</button>
        </div>
        <form onsubmit="event.preventDefault(); CAL_APP.submitStatusChange();" class="pt-3 space-y-3 text-xs">
          <div>
            <label class="block font-bold text-slate-600 mb-1">目標狀態</label>
            <select id="stNext" class="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold bg-white">
              <option value="使用中" ${inst.status === '使用中' ? 'selected' : ''}>使用中</option>
              <option value="暫停使用" ${inst.status === '暫停使用' ? 'selected' : ''}>暫停使用（故障／送修／備品）</option>
              <option value="報廢" ${inst.status === '報廢' ? 'selected' : ''}>報廢</option>
            </select>
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">異動原因（將寫入異動日誌）*</label>
            <input id="stReason" required placeholder="例：115/12/15 濕度偏移超標報廢 / 維修完成恢復" class="w-full border border-slate-300 rounded-xl px-3 py-2" />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2 rounded-xl bg-slate-100 font-bold">取消</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-amber-600 text-white font-extrabold">確認更新狀態</button>
          </div>
        </form>`;
    }

    return `
      <div class="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3" onclick="if(event.target===this) CAL_APP.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-4 max-h-[92vh] overflow-y-auto animate-fade">
          ${body}
        </div>
      </div>`;
  }

  function renderQrCanvas(uid) {
    const box = document.getElementById('detailQrBox');
    const inst = state.instruments.find(i => i.uid === uid);
    if (!box || !inst) return;
    if (window.qrcode) {
      try {
        const qr = window.qrcode(0, 'M');
        qr.addData(EXP.buildQrUrl(inst));
        qr.make();
        box.innerHTML = qr.createSvgTag(3, 2);
        return;
      } catch (_) {}
    }
    box.innerHTML = `<div class="text-[10px] text-slate-400 p-2 break-all">${esc(EXP.buildQrUrl(inst))}</div>`;
  }

  // ==================== 簽名板與電子印章（沿用 receiving-v2） ====================
  let sigDrawing = false;
  let sigCtx = null;

  function initSignatureCanvas() {
    const canvas = document.getElementById('sigCanvas');
    if (!canvas || canvas.dataset.bound) return;
    canvas.dataset.bound = '1';
    sigCtx = canvas.getContext('2d');
    sigCtx.lineWidth = 3;
    sigCtx.lineCap = 'round';
    sigCtx.lineJoin = 'round';
    sigCtx.strokeStyle = '#0f172a';

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return {
        x: (t.clientX - rect.left) * (canvas.width / rect.width),
        y: (t.clientY - rect.top) * (canvas.height / rect.height)
      };
    };
    const start = (e) => { e.preventDefault(); sigDrawing = true; const p = getPos(e); sigCtx.beginPath(); sigCtx.moveTo(p.x, p.y); };
    const move = (e) => { if (!sigDrawing) return; e.preventDefault(); const p = getPos(e); sigCtx.lineTo(p.x, p.y); sigCtx.stroke(); };
    const end = () => { sigDrawing = false; };
    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end);
  }

  function makeStampDataUrl(name, style) {
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 100;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#dc2626';
    ctx.fillStyle = '#dc2626';
    ctx.lineWidth = 5;
    if (style === 'oval') {
      ctx.beginPath();
      ctx.ellipse(120, 50, 108, 40, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeRect(8, 10, 224, 80);
    }
    ctx.font = 'bold 42px "DFKai-SB", "BiauKai", "Noto Serif TC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 120, 53);
    return c.toDataURL('image/png');
  }

  // ==================== 匯出篩選助手 ====================
  function getSelectedExportInstruments() {
    return state.instruments.filter(i => Boolean(state.exportCats[i.formType]));
  }

  function getFilteredCalsByUid() {
    const map = {};
    state.calibrations.forEach(c => {
      if (state.exportDateFrom && c.date < state.exportDateFrom) return;
      if (state.exportDateTo && c.date > state.exportDateTo) return;
      if (!map[c.uid]) map[c.uid] = [];
      map[c.uid].push(c);
    });
    return map;
  }

  function getNiimbotTargetInstruments(latestMap) {
    if (state.labelBatchMode === 'latestDate' && state.labelSelectedDate) {
      const uidsOnDate = new Set(state.calibrations.filter(c => c.date === state.labelSelectedDate).map(c => c.uid));
      return state.instruments.filter(i => uidsOnDate.has(i.uid));
    }
    if (state.labelBatchMode === 'active') {
      return state.instruments.filter(i => i.status === '使用中' && i.cycle !== '免校');
    }
    return state.instruments.filter(i => i.cycle !== '免校');
  }

  // ==================== 公開操作 API (window.CAL_APP) ====================
  window.CAL_APP = {
    switchTab(tab) {
      state.activeTab = tab;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    syncNow() { syncFromCloud(false); },
    flushOffline() { flushOfflineQueue(); },
    shiftCalYear(delta) { state.calYear += delta; state.selectedCalMonth = null; render(); },
    selectCalMonth(m) { state.selectedCalMonth = (state.selectedCalMonth === m ? null : m); render(); },
    goPatrol(filter) {
      state.activeTab = 'calibrate';
      state.patrolFilter = filter;
      state.patrolSubFilter = '';
      state.selectedUid = '';
      state.calDraft = null;
      render();
    },
    startCalibrate(uid) {
      const inst = state.instruments.find(i => i.uid === uid);
      if (!inst) return;
      state.activeTab = 'calibrate';
      state.patrolFilter = inst.status === '暫停使用' ? 'suspended' : 'all';
      state.patrolSubFilter = '';
      state.selectedUid = uid;
      state.calDraft = createDraftForInstrument(inst, inst.status === '暫停使用');
      state.pendingUploadFile = null;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    setPatrolFilter(f) {
      state.patrolFilter = f;
      state.patrolSubFilter = '';
      state.selectedUid = '';
      state.calDraft = null;
      render();
    },
    setPatrolSub(val) {
      state.patrolSubFilter = val;
      state.selectedUid = '';
      state.calDraft = null;
      render();
    },
    selectCalInstrument(uid) {
      const inst = state.instruments.find(i => i.uid === uid);
      if (!inst) return;
      state.selectedUid = uid;
      state.calDraft = createDraftForInstrument(inst, inst.status === '暫停使用');
      state.pendingUploadFile = null;
      render();
    },
    toggleActiveTeam(name) {
      const idx = state.activeTeam.indexOf(name);
      if (idx >= 0) state.activeTeam.splice(idx, 1);
      else state.activeTeam.push(name);
      try { localStorage.setItem(LS_KEY_TEAM, JSON.stringify(state.activeTeam)); } catch (_) {}
      if (state.calDraft && !state.calDraft.isExternal) {
        state.calDraft.calibrators = state.activeTeam.slice();
      }
      render();
    },
    toggleDraftCalibrator(name) {
      if (!state.calDraft) return;
      const arr = state.calDraft.calibrators || [];
      const idx = arr.indexOf(name);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(name);
      state.calDraft.calibrators = arr;
      render();
    },
    toggleDraftStdRef(code) {
      if (!state.calDraft) return;
      const arr = state.calDraft.stdRefs || [];
      const idx = arr.indexOf(code);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(code);
      state.calDraft.stdRefs = arr;
      render();
    },
    setDraftExternal(isExt) {
      if (!state.calDraft) return;
      state.calDraft.isExternal = isExt;
      if (isExt) {
        state.calDraft.calibrators = ['亞諾士'];
        state.calDraft.stdRefs = [];
      } else {
        state.calDraft.calibrators = state.activeTeam.slice();
      }
      render();
    },
    updateDraftField(field, val) {
      if (!state.calDraft) return;
      state.calDraft[field] = val;
      if (field === 'date') {
        const inst = state.instruments.find(i => i.uid === state.calDraft.uid);
        if (inst && inst.cycleMonths) state.calDraft.nextDate = addMonthsISO(val, inst.cycleMonths);
        render();
      }
    },
    updatePoint(idx, field, val) {
      if (!state.calDraft || !state.calDraft.points[idx]) return;
      state.calDraft.points[idx][field] = val;
      if (field === 'unit' && state.calDraft.formType === 'scale_mixue') {
        state.calDraft.points[idx].tol = val === 'kg' ? 0.02 : 20;
      }
      recalcDraft();
      if (field === 'unit') {
        render();
        return;
      }
      // 就地更新差值與判定徽章，避免手機輸入小數點時游標失焦
      const p = state.calDraft.points[idx];
      const diffEl = document.getElementById('ptDiff-' + idx);
      if (diffEl) {
        const isScale = state.calDraft.formType === 'scale' || state.calDraft.formType === 'scale_mixue';
        diffEl.textContent = (isScale ? '器差：' : '') + (p.diff !== null ? EXP.formatNum(p.diff) : '-');
      }
      const resEl = document.getElementById('ptRes-' + idx);
      if (resEl) {
        const rCls = p.result === '不合格' ? 'bg-rose-100 text-rose-700' : (p.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400');
        resEl.className = 'px-2 py-0.5 rounded-full text-[11px] font-extrabold ' + rCls;
        resEl.textContent = state.calDraft.formType === 'cooler'
          ? ((p.diff !== null ? '器差 ' + EXP.formatNum(p.diff) + '℃｜' : '') + (p.result || '-'))
          : (p.result || '-');
      }
      const overallEl = document.getElementById('draftOverallBadge');
      if (overallEl) {
        const r = state.calDraft.result;
        overallEl.innerHTML = !r
          ? '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-500">尚未判定</span>'
          : r === '合格'
            ? '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">✅ 合格</span>'
            : `<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-700">❌ ${esc(r)}</span>`;
      }
    },
    refreshDraftUI() {
      recalcDraft();
      render();
    },
    copyScaleM1(idx) {
      if (!state.calDraft || !state.calDraft.points[idx]) return;
      const m1 = state.calDraft.points[idx].m1;
      if (m1 === '' || m1 === null) { showToast('請先輸入 1.測定值', 'warn'); return; }
      state.calDraft.points[idx].m2 = m1;
      state.calDraft.points[idx].m3 = m1;
      recalcDraft();
      render();
    },
    setCoolerProbeCalibrator(probe, name) {
      if (!state.calDraft) return;
      state.calDraft.points.forEach(p => { if (p.probe === probe) p.calibrator = name; });
      const people = [...new Set(state.calDraft.points.map(p => p.calibrator).filter(Boolean))];
      if (people.length) state.calDraft.calibrators = people;
      render();
    },
    toggleCoolerProbeFault(probe, isFault) {
      if (!state.calDraft) return;
      state.calDraft.points.forEach(p => { if (p.probe === probe) p.fault = isFault; });
      recalcDraft();
      render();
    },
    addDraftPoint() {
      const d = state.calDraft;
      if (!d) return;
      const inst = state.instruments.find(i => i.uid === d.uid);
      const n = d.points.length + 1;
      if (d.formType === 'scale' || d.formType === 'scale_mixue') {
        d.points.push({ label: '標準' + n, unit: 'g', std: '', m1: '', m2: '', m3: '', diff: null, tol: inst ? (inst.toleranceValue || 20) : 20, result: '' });
      } else if (d.formType === 'hygrometer') {
        const g = Math.floor(d.points.length / 2) + 1;
        d.points.push({ label: '溫度' + g, kind: 'temp', unit: '℃', std: '', meas: '', diff: null, tol: 2, result: '' });
        d.points.push({ label: '濕度' + g, kind: 'rh', unit: '%RH', std: '', meas: '', diff: null, tol: 5, result: '' });
      } else {
        const unit = d.formType === 'thermometer' || d.formType === 'cold_room' ? '℃' : (d.formType === 'brix_salt' ? '%' : (inst?.minUnit || ''));
        d.points.push({ label: '測點' + n, unit, std: '', meas: '', diff: null, tol: inst ? (inst.toleranceValue || 2) : 2, result: '' });
      }
      render();
    },
    removeDraftPoint(idx) {
      if (!state.calDraft || state.calDraft.points.length <= 1) return;
      state.calDraft.points.splice(idx, 1);
      recalcDraft();
      render();
    },
    applyBatchStdMemory() {
      const d = state.calDraft;
      if (!d) return;
      const mem = state.batchStdMemory[d.formType];
      if (!mem) return;
      if (d.formType === 'hygrometer') {
        d.points.forEach(p => {
          if (p.kind === 'temp' && mem.temp !== undefined) p.std = mem.temp;
          if (p.kind === 'rh' && mem.rh !== undefined) p.std = mem.rh;
        });
      } else if (Array.isArray(mem)) {
        d.points.forEach((p, idx) => { if (mem[idx] !== undefined) p.std = mem[idx]; });
      }
      recalcDraft();
      render();
      showToast('已沿用上一台標準值');
    },
    handleReportFileSelect(input) {
      const file = input.files && input.files[0];
      if (!file) { state.pendingUploadFile = null; render(); return; }
      if (file.size > 10 * 1024 * 1024) {
        showToast('檔案超過 10MB 上限，請壓縮後再上傳', 'error');
        input.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        state.pendingUploadFile = { name: file.name, mime: file.type || 'application/pdf', size: file.size, base64: reader.result };
        render();
      };
      reader.readAsDataURL(file);
    },
    async saveCurrentCalibration(goNext) {
      const d = state.calDraft;
      if (!d) return;
      recalcDraft();
      if (!d.result) { showToast('請先輸入至少一筆量測數值（或標記故障）', 'warn'); return; }
      if (!d.calibrators || !d.calibrators.length) { showToast('請選取至少一位校驗者', 'warn'); return; }

      const inst = state.instruments.find(i => i.uid === d.uid);
      // 記憶同批次標準值
      if (d.formType === 'hygrometer') {
        const tp = d.points.find(p => p.kind === 'temp');
        const rp = d.points.find(p => p.kind === 'rh');
        state.batchStdMemory.hygrometer = { temp: tp ? tp.std : '', rh: rp ? rp.std : '' };
      } else if (['thermometer', 'brix_salt'].includes(d.formType)) {
        state.batchStdMemory[d.formType] = d.points.map(p => p.std);
      }
      try { localStorage.setItem(LS_KEY_BATCH_STD, JSON.stringify(state.batchStdMemory)); } catch (_) {}

      const calObj = {
        id: 'CAL-' + d.date.replace(/-/g, '') + '-' + Date.now().toString().slice(-4),
        uid: d.uid,
        code: d.code,
        formType: d.formType,
        date: d.date,
        nextDate: d.nextDate,
        calibrators: d.calibrators.slice(),
        isExternal: Boolean(d.isExternal),
        stdRefs: (d.stdRefs || []).slice(),
        points: JSON.parse(JSON.stringify(d.points)),
        result: d.result,
        reportNo: d.reportNo || '',
        reportUrl: d.reportUrl || '',
        note: d.note || '',
        confirmedBy: '',
        confirmedAt: '',
        approvedBy: '',
        approvedAt: '',
        isRetest: Boolean(d.isRetest)
      };

      let linkStatusChange = '';
      if ((d.result === '不合格' || d.result === '故障') && d.linkSuspend && inst && inst.status === '使用中') {
        linkStatusChange = '暫停使用';
      } else if (d.result === '合格' && d.linkResume && inst && inst.status === '暫停使用') {
        linkStatusChange = '使用中';
      }

      const payload = {
        calibration: calObj,
        linkStatusChange,
        operator: state.currentUser
      };
      if (state.pendingUploadFile) {
        payload.reportFileBase64 = state.pendingUploadFile.base64;
        payload.reportFileName = `${d.code}_${d.date}_${state.pendingUploadFile.name}`;
        payload.reportFileMime = state.pendingUploadFile.mime;
        if (state.mode === 'local') {
          calObj.reportUrl = state.pendingUploadFile.base64;
        }
      }

      // 樂觀更新本機狀態
      state.calibrations.push(calObj);
      if (linkStatusChange && inst) {
        const prev = inst.status;
        inst.status = linkStatusChange;
        state.auditLogs.unshift({
          id: 'LOG-' + Date.now(),
          timestamp: new Date().toISOString(),
          uid: inst.uid,
          code: inst.code,
          action: '校正連動狀態',
          operator: state.currentUser,
          detail: `${prev} → ${linkStatusChange}（${d.date} 結果：${d.result}）`
        });
      }
      persistLocalDb();

      if (state.mode === 'cloud' && state.gasUrl) {
        try {
          const res = await gasRequest('saveCalibration', payload, 'POST');
          if (res.calibration && res.calibration.reportUrl) calObj.reportUrl = res.calibration.reportUrl;
          persistLocalDb();
          showToast(`✅ ${d.code} 校正已儲存至公司試算表（${d.result}）`);
        } catch (err) {
          state.offlineQueue.push({ action: 'saveCalibration', payload, queuedAt: Date.now() });
          saveOfflineQueue();
          showToast(`📦 目前無網路，${d.code} 已暫存本機待補傳佇列！`, 'warn');
        }
      } else {
        showToast(`✅ ${d.code} 校正已儲存（本機模式｜${d.result}）`);
      }

      state.pendingUploadFile = null;
      const latestMap = getLatestCalibrationMap();
      const patrolList = getPatrolList(latestMap);
      if (goNext) {
        const curIdx = patrolList.findIndex(x => x.uid === d.uid);
        const nextInst = patrolList[curIdx + 1] || patrolList[0];
        if (nextInst) {
          state.selectedUid = nextInst.uid;
          state.calDraft = createDraftForInstrument(nextInst);
        }
      } else {
        state.calDraft = createDraftForInstrument(inst);
      }
      render();
    },

    // 儀器管理
    setInstSubTab(t) { state.instSubTab = t; render(); },
    setInstFilter(k, v) { state[k] = v; render(); },
    openDetail(uid) { state.modal = { type: 'detail', uid }; render(); },
    closeModal() { state.modal = null; render(); },
    openNewInstrumentModal() {
      state.modal = {
        type: 'editInst',
        draft: {
          uid: '', code: '', name: '', masterGroup: 'instrument', formType: 'scale',
          range: '', brandModel: '', purchaseDate: fmtROC(todayISO()),
          toleranceText: '±20g', toleranceValue: 20, toleranceValue2: null, toleranceInclusive: false,
          location: '', department: '生產部', cycle: '半年', cycleMonths: 6, minUnit: '2g',
          status: '使用中', scope: '驗證範圍內', isStandard: false, labelSize: '50x30', useQr: true,
          stdValues: [50, 300, 5000], stdUnits: ['g', 'g', 'g'], previousCodes: [], note: ''
        }
      };
      render();
    },
    openEditInstrumentModal(uid) {
      const inst = state.instruments.find(i => i.uid === uid);
      if (!inst) return;
      state.modal = { type: 'editInst', draft: JSON.parse(JSON.stringify(inst)) };
      render();
    },
    onFormTypeChangeInModal(ft) {
      const lblSel = document.getElementById('fLabelSize');
      const incChk = document.getElementById('fInclusive');
      const qrChk = document.getElementById('fUseQr');
      const scopeSel = document.getElementById('fScope');
      const isSmall = ['brix_salt', 'thermometer', 'hygrometer'].includes(ft);
      if (lblSel) lblSel.value = isSmall ? '30x20' : '50x30';
      if (qrChk) qrChk.checked = !isSmall;
      if (incChk) incChk.checked = (ft === 'cooler' || ft === 'cold_room');
      if (scopeSel) scopeSel.value = ft === 'scale_mixue' ? '非驗證範圍(米血)' : '驗證範圍內';
    },
    async submitInstrumentForm() {
      const d = state.modal.draft;
      const code = document.getElementById('fCode').value.trim();
      const name = document.getElementById('fName').value.trim();
      if (!code || !name) return;
      if (!d.uid && state.instruments.some(x => x.code === code)) {
        showToast('儀器編號已存在：' + code, 'error');
        return;
      }
      const cycle = document.getElementById('fCycle').value;
      const cycleMap = { '季': 3, '半年': 6, '年': 12, '免校': 0 };
      const stdRaw = document.getElementById('fStdVals').value.trim();
      const stdVals = stdRaw ? stdRaw.split(/[,，\s]+/).map(Number).filter(Number.isFinite) : [];
      const ft = document.getElementById('fFormType').value;

      const updated = Object.assign({}, d, {
        uid: d.uid || ((document.getElementById('fMasterGroup').value === 'equipment' ? 'EQP-' : 'INS-') + Date.now().toString().slice(-6)),
        code, name,
        masterGroup: document.getElementById('fMasterGroup').value,
        formType: ft,
        location: document.getElementById('fLocation').value.trim(),
        department: document.getElementById('fDept').value.trim(),
        cycle,
        cycleMonths: cycleMap[cycle] ?? 0,
        toleranceText: document.getElementById('fTolText').value.trim(),
        toleranceValue: parseNum(document.getElementById('fTolVal').value) ?? 2,
        toleranceInclusive: document.getElementById('fInclusive').checked,
        scope: document.getElementById('fScope').value,
        labelSize: document.getElementById('fLabelSize').value,
        useQr: document.getElementById('fUseQr').checked,
        isStandard: document.getElementById('fIsStd').checked,
        brandModel: document.getElementById('fBrand').value.trim(),
        range: document.getElementById('fRange').value.trim(),
        minUnit: document.getElementById('fMinUnit').value.trim(),
        stdValues: stdVals,
        stdUnits: ft === 'scale_mixue' ? ['g', 'g', 'g', 'kg', 'kg', 'kg'] : stdVals.map(() => 'g'),
        note: document.getElementById('fNote').value.trim()
      });

      const idx = state.instruments.findIndex(x => x.uid === updated.uid);
      const isNew = idx < 0;
      if (isNew) state.instruments.push(updated);
      else state.instruments[idx] = updated;

      state.auditLogs.unshift({
        id: 'LOG-' + Date.now(),
        timestamp: new Date().toISOString(),
        uid: updated.uid,
        code: updated.code,
        action: isNew ? '新增儀器' : '修改資料',
        operator: state.currentUser,
        detail: `${isNew ? '新增' : '更新'} ${updated.name}（${updated.location || '-'}｜${updated.cycle}）`
      });
      persistLocalDb();

      if (state.mode === 'cloud' && state.gasUrl) {
        try {
          await gasRequest('saveInstrument', { instrument: updated, operator: state.currentUser }, 'POST');
        } catch (err) {
          showToast('本機已存，但雲端寫入失敗：' + err.message, 'warn');
        }
      }
      state.modal = null;
      render();
      showToast(isNew ? `已新增設備 ${updated.code}` : `已更新設備 ${updated.code}`);
    },
    openChangeCodeModal(uid) { state.modal = { type: 'changeCode', uid }; render(); },
    async submitChangeCode() {
      const uid = state.modal.uid;
      const newCode = document.getElementById('ccNewCode').value.trim();
      const newLoc = document.getElementById('ccNewLoc').value.trim();
      const reason = document.getElementById('ccReason').value.trim();
      if (!newCode) return;
      if (state.instruments.some(x => x.code === newCode && x.uid !== uid)) {
        showToast('新編號已被其他設備使用！', 'error');
        return;
      }
      const inst = state.instruments.find(i => i.uid === uid);
      const oldCode = inst.code;
      if (!Array.isArray(inst.previousCodes)) inst.previousCodes = [];
      if (!inst.previousCodes.includes(oldCode)) inst.previousCodes.push(oldCode);
      inst.code = newCode;
      if (newLoc) inst.location = newLoc;
      state.calibrations.forEach(c => { if (c.uid === uid) c.code = newCode; });
      state.auditLogs.unshift({
        id: 'LOG-' + Date.now(),
        timestamp: new Date().toISOString(),
        uid, code: newCode,
        action: '編號變更',
        operator: state.currentUser,
        detail: `原編號 ${oldCode} → 新編號 ${newCode}（${reason}）`
      });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('changeInstrumentCode', { uid, newCode, newLocation: newLoc, reason, operator: state.currentUser }, 'POST'); }
        catch (err) { showToast('雲端同步失敗：' + err.message, 'warn'); }
      }
      state.modal = { type: 'detail', uid };
      render();
      showToast(`編號已變更為 ${newCode}，歷史履歷完整保留！`);
    },
    openStatusModal(uid) { state.modal = { type: 'status', uid }; render(); },
    async submitStatusChange() {
      const uid = state.modal.uid;
      const status = document.getElementById('stNext').value;
      const reason = document.getElementById('stReason').value.trim();
      const inst = state.instruments.find(i => i.uid === uid);
      const old = inst.status;
      inst.status = status;
      if (reason) inst.note = inst.note ? `${inst.note}；${fmtROC(todayISO())} ${status}：${reason}` : `${fmtROC(todayISO())} ${status}：${reason}`;
      state.auditLogs.unshift({
        id: 'LOG-' + Date.now(),
        timestamp: new Date().toISOString(),
        uid, code: inst.code,
        action: '狀態變更',
        operator: state.currentUser,
        detail: `${old} → ${status}（${reason}）`
      });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('updateInstrumentStatus', { uid, status, reason, operator: state.currentUser }, 'POST'); }
        catch (err) { showToast('雲端同步失敗：' + err.message, 'warn'); }
      }
      state.modal = { type: 'detail', uid };
      render();
      showToast(`已更新 ${inst.code} 狀態為「${status}」`);
    },
    async deleteCalRecord(id) {
      if (!confirm('確定要刪除此筆校正紀錄嗎？')) return;
      const idx = state.calibrations.findIndex(c => c.id === id);
      if (idx < 0) return;
      const rec = state.calibrations[idx];
      state.calibrations.splice(idx, 1);
      state.auditLogs.unshift({
        id: 'LOG-' + Date.now(),
        timestamp: new Date().toISOString(),
        uid: rec.uid, code: rec.code,
        action: '刪除校正紀錄',
        operator: state.currentUser,
        detail: `刪除 ${rec.date} 紀錄 (${rec.id})`
      });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('deleteCalibration', { id, operator: state.currentUser }, 'POST'); } catch (_) {}
      }
      render();
      showToast('已刪除校正紀錄');
    },

    // 簽核與匯出
    setSignFilter(f) { state.signFilter = f; state.selectedSignIds = {}; render(); },
    toggleSignId(id, checked) { state.selectedSignIds[id] = checked; render(); },
    toggleSelectAllSign(on) {
      state.selectedSignIds = {};
      if (on) {
        state.calibrations
          .filter(c => state.signFilter === 'unconfirmed' ? !c.confirmedBy : (state.signFilter === 'unapproved' ? (c.confirmedBy && !c.approvedBy) : true))
          .slice(0, 50)
          .forEach(c => { state.selectedSignIds[c.id] = true; });
      }
      render();
    },
    async runBatchSign(role) {
      const ids = Object.keys(state.selectedSignIds).filter(k => state.selectedSignIds[k]);
      if (!ids.length) { showToast('請先勾選要簽核的校正紀錄', 'warn'); return; }
      const now = new Date().toISOString();
      state.calibrations.forEach(c => {
        if (!ids.includes(c.id)) return;
        if (role === 'approve') { c.approvedBy = state.currentUser; c.approvedAt = now; }
        else { c.confirmedBy = state.currentUser; c.confirmedAt = now; }
      });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('batchSign', { ids, role, signer: state.currentUser }, 'POST'); }
        catch (err) { showToast('雲端寫入失敗：' + err.message, 'warn'); }
      }
      state.selectedSignIds = {};
      render();
      showToast(`已完成 ${ids.length} 筆「${role === 'approve' ? '主管核准' : '確認者'}」簽核！`);
    },
    applyExportPreset(preset) {
      FORM_TYPES.forEach(t => {
        if (preset === 'all') state.exportCats[t.id] = true;
        else if (preset === 'mixue') state.exportCats[t.id] = (t.id === 'scale_mixue');
        else state.exportCats[t.id] = (t.id !== 'scale_mixue');
      });
      state.exportScopeTag = preset === 'all' ? '全廠' : (preset === 'mixue' ? '米血區' : '驗證範圍內');
      render();
    },
    toggleExportCat(id) { state.exportCats[id] = !state.exportCats[id]; state.exportScopeTag = '自訂範圍'; render(); },
    setExportOpt(k, v) { state[k] = v; render(); },
    printSingleResume(uid) {
      const inst = state.instruments.find(i => i.uid === uid);
      if (!inst) return;
      const recs = state.calibrations.filter(c => c.uid === uid);
      document.getElementById('printArea').innerHTML = EXP.renderResumePageHtml(inst, recs, state.signatures, {
        dateMode: state.exportDateMode,
        includeSignatures: state.exportIncludeSignatures
      });
      setTimeout(() => window.print(), 120);
    },
    runPrintPdf() {
      const targets = getSelectedExportInstruments();
      if (!targets.length) { showToast('請至少勾選一個設備分類', 'warn'); return; }
      const latestMap = getLatestCalibrationMap();
      const calsByUid = getFilteredCalsByUid();
      const opts = { dateMode: state.exportDateMode, includeSignatures: state.exportIncludeSignatures };
      let html = '';
      if (state.exportIncludeLists) {
        const instList = targets.filter(i => i.masterGroup === 'instrument');
        const eqpList = targets.filter(i => i.masterGroup === 'equipment');
        if (instList.length) html += EXP.renderMasterListHtml('instrument', instList, latestMap, opts);
        if (eqpList.length) html += EXP.renderMasterListHtml('equipment', eqpList, latestMap, opts);
      }
      if (state.exportIncludeResumes) {
        targets.forEach(inst => {
          html += EXP.renderResumePageHtml(inst, calsByUid[inst.uid] || [], state.signatures, opts);
        });
      }
      if (!html) { showToast('請至少勾選一覽表或履歷表', 'warn'); return; }
      document.getElementById('printArea').innerHTML = html;
      setTimeout(() => window.print(), 150);
    },
    async runDownloadXlsx() {
      const targets = getSelectedExportInstruments();
      if (!targets.length) { showToast('請至少勾選一個設備分類', 'warn'); return; }
      try {
        showToast('正在產生正式 XLSX 報表...');
        await EXP.exportAuditXlsx({
          instruments: targets,
          calibrationsByUid: getFilteredCalsByUid(),
          latestMap: getLatestCalibrationMap(),
          signatures: state.signatures,
          opts: {
            dateMode: state.exportDateMode,
            includeLists: state.exportIncludeLists,
            includeResumes: state.exportIncludeResumes,
            includeSignatures: state.exportIncludeSignatures,
            scopeTag: state.exportScopeTag
          }
        });
        showToast('✅ XLSX 報表下載完成！');
      } catch (err) {
        showToast('匯出失敗：' + err.message, 'error');
      }
    },
    async runDownloadNiimbot(sizeFilter) {
      const latestMap = getLatestCalibrationMap();
      const targets = getNiimbotTargetInstruments(latestMap);
      try {
        await EXP.exportNiimbotXlsx(targets, latestMap, { dateMode: 'roc', sizeFilter });
        showToast('✅ 精臣雲批次標籤檔下載完成！');
      } catch (err) {
        showToast(err.message, 'warn');
      }
    },

    // 設定與簽名檔
    saveCurrentUser() {
      const val = document.getElementById('currentUserInput').value.trim();
      if (!val) return;
      state.currentUser = val;
      try { localStorage.setItem(LS_KEY_USER, val); } catch (_) {}
      render();
      showToast('已切換目前人員為：' + val);
    },
    async saveStaffList() {
      const raw = document.getElementById('staffListInput').value;
      const arr = raw.split(/[,，、\n]+/).map(s => s.trim()).filter(Boolean);
      if (!arr.length) return;
      state.settings.staff = arr;
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveSettings', { staff: arr }, 'POST'); } catch (_) {}
      }
      render();
      showToast('人員名單已更新');
    },
    clearSigCanvas() {
      const c = document.getElementById('sigCanvas');
      if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height);
    },
    async saveHandwrittenSig() {
      const c = document.getElementById('sigCanvas');
      if (!c) return;
      const dataUrl = c.toDataURL('image/png');
      state.signatures[state.currentUser] = dataUrl;
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveSignature', { name: state.currentUser, dataUrl }, 'POST'); } catch (_) {}
      }
      render();
      showToast(`已儲存「${state.currentUser}」的手寫簽名檔`);
    },
    async generateAndSaveStamp() {
      const name = document.getElementById('stampNameInput').value.trim() || state.currentUser;
      const style = document.getElementById('stampStyleSelect').value;
      const dataUrl = makeStampDataUrl(name, style);
      state.signatures[name] = dataUrl;
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveSignature', { name, dataUrl }, 'POST'); } catch (_) {}
      }
      render();
      showToast(`已產生並儲存「${name}」的電子印章`);
    },
    async saveCloudConnection() {
      const url = document.getElementById('gasUrlInput').value.trim();
      const key = document.getElementById('accessKeyInput').value.trim();
      state.gasUrl = url;
      state.accessKey = key;
      try {
        localStorage.setItem(LS_KEY_GAS, url);
        if (key) localStorage.setItem(LS_KEY_SECRET, key);
      } catch (_) {}
      if (!url) {
        state.mode = 'local';
        loadLocalDbOrSeed();
        render();
        showToast('已切回本機預覽模式');
        return;
      }
      try {
        const res = await gasRequest('ping', null, 'GET');
        state.mode = 'cloud';
        state.spreadsheetName = res.spreadsheetName || '公司試算表';
        showToast(`✅ 成功連線公司試算表「${state.spreadsheetName}」！`);
        await syncFromCloud(true);
      } catch (err) {
        showToast('連線測試失敗：' + err.message, 'error');
      }
    },
    async pushSeedToCloud() {
      if (!state.gasUrl || !window.CALIBRATION_SEED) return;
      if (!confirm('確定要將 96 台儀器／設備與 224 筆歷史校正紀錄匯入公司試算表嗎？（已存在的編號會自動略過不重複）')) return;
      try {
        showToast('正在匯入公司試算表，請稍候...');
        const res = await gasRequest('importSeedData', {
          instruments: window.CALIBRATION_SEED.instruments,
          calibrations: window.CALIBRATION_SEED.calibrations,
          defaultStaff: window.CALIBRATION_SEED.defaultStaff,
          operator: state.currentUser,
          overwrite: false
        }, 'POST');
        showToast(`🚀 匯入完成！新增 ${res.importedInstruments} 台設備、${res.importedCalibrations} 筆歷史校正紀錄`);
        await syncFromCloud(true);
      } catch (err) {
        showToast('匯入失敗：' + err.message, 'error');
      }
    },
    resetLocalSeed() {
      if (!confirm('確定重置本機快取並重新載入 96 台初始 Excel 資料？')) return;
      localStorage.removeItem(LS_KEY_LOCAL_DB);
      loadLocalDbOrSeed();
      render();
      showToast('已重新載入初始 Excel 資料');
    },
    async saveLineWorksConfig() {
      const lw = {
        enabled: document.getElementById('lwEnabledInput').checked,
        webhookUrl: document.getElementById('lwUrlInput').value.trim(),
        remindDays: Number(document.getElementById('lwDaysInput').value || 30),
        stdRemindDays: Number(document.getElementById('lwStdDaysInput').value || 45)
      };
      state.settings.lineWorks = lw;
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveSettings', { lineWorks: lw }, 'POST'); } catch (_) {}
      }
      showToast('已儲存 LINE WORKS 到期提醒設定');
    },
    async applyQuickKey() {
      const inp = document.getElementById('quickKeyInput');
      const key = inp ? inp.value.trim() : '';
      if (!key) { showToast('請輸入暗號', 'warn'); return; }
      state.accessKey = key;
      try { localStorage.setItem(LS_KEY_SECRET, key); } catch (_) {}
      await syncFromCloud(false);
    },
    async testLineWorks() {
      const webhookUrl = document.getElementById('lwUrlInput').value.trim();
      if (!webhookUrl) { showToast('請先填入 LINE WORKS Webhook URL', 'warn'); return; }
      if (state.mode !== 'cloud') { showToast('請先連線公司 GAS 試算表才能由後端發送 LINE WORKS 測試訊息', 'warn'); return; }
      try {
        await gasRequest('testLineWorks', { webhookUrl }, 'POST');
        showToast('✅ LINE WORKS 測試訊息已發送！');
      } catch (err) {
        showToast('發送失敗：' + err.message, 'error');
      }
    }
  };

  // ==================== 啟動初始化 ====================
  function boot() {
    state.gasUrl = String(CFG.gasUrl || localStorage.getItem(LS_KEY_GAS) || '').trim();
    state.accessKey = String(localStorage.getItem(LS_KEY_SECRET) || '').trim();
    state.currentUser = String(localStorage.getItem(LS_KEY_USER) || '蔡昕岑').trim();
    try {
      const t = JSON.parse(localStorage.getItem(LS_KEY_TEAM) || 'null');
      if (Array.isArray(t) && t.length) state.activeTeam = t;
    } catch (_) {}
    try {
      const m = JSON.parse(localStorage.getItem(LS_KEY_BATCH_STD) || 'null');
      if (m && typeof m === 'object') state.batchStdMemory = m;
    } catch (_) {}
    try {
      const q = JSON.parse(localStorage.getItem(LS_KEY_OFFLINE_Q) || 'null');
      if (Array.isArray(q)) state.offlineQueue = q;
    } catch (_) {}

    loadLocalDbOrSeed();
    window.addEventListener('online', () => { flushOfflineQueue(); });

    // 支援 QR Code 掃描直達指定儀器 (?id=1F-P-E-08)
    const qrCodeParam = new URLSearchParams(location.search).get('id');
    if (qrCodeParam) {
      const found = state.instruments.find(i => i.code === qrCodeParam || (i.previousCodes || []).includes(qrCodeParam));
      if (found) {
        state.activeTab = 'instruments';
        state.modal = { type: 'detail', uid: found.uid };
      }
    }

    render();
    if (state.gasUrl) {
      syncFromCloud(true).then(() => flushOfflineQueue());
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();

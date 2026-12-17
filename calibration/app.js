/**
 * 注春股份有限公司 — 儀器校正管理系統 V1.1 (清爽精簡版 PWA 前端)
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

  const DEFAULT_STAFF_PROFILES = [
    { name: '黃鈺婷', role: '校驗/確認' },
    { name: '蔡昕岑', role: '校驗/確認' },
    { name: '羅懷恩', role: '檢查員' },
    { name: '田裕僑', role: '主管' },
    { name: '亞諾士', role: '外校機構' }
  ];

  const ROLE_OPTIONS = ['校驗/確認', '檢查員', '主管', '外校機構'];

  const FORM_TYPES = [
    { id: 'scale', label: '磅秤', masterGroup: 'instrument', defaultLabelSize: '50x30', defaultStdRef: '1F-Q-W-01' },
    { id: 'scale_mixue', label: '磅秤-米血', masterGroup: 'instrument', defaultLabelSize: '50x30', defaultStdRef: '1F-Q-W-01' },
    { id: 'thermometer', label: '溫度計', masterGroup: 'instrument', defaultLabelSize: '30x20', defaultStdRef: '1F-Q-ST-02' },
    { id: 'brix_salt', label: '糖鹽度計', masterGroup: 'instrument', defaultLabelSize: '30x20', defaultStdRef: '1F-Q-SS-01' },
    { id: 'hygrometer', label: '溫濕度計', masterGroup: 'instrument', defaultLabelSize: '30x20', defaultStdRef: '1F-Q-ST-05' },
    { id: 'weight', label: '砝碼', masterGroup: 'instrument', defaultLabelSize: '50x30', defaultStdRef: '' },
    { id: 'cooler', label: '冷卻機', masterGroup: 'equipment', defaultLabelSize: '50x30', defaultStdRef: '1F-Q-ST-04' },
    { id: 'cold_room', label: '冷凍藏庫', masterGroup: 'equipment', defaultLabelSize: '50x30', defaultStdRef: '1F-Q-ST-04' },
    { id: 'other', label: '其他儀器', masterGroup: 'instrument', defaultLabelSize: '50x30', defaultStdRef: '' }
  ];
  const FORM_MAP = Object.fromEntries(FORM_TYPES.map(t => [t.id, t]));

  // ==================== 全域狀態 ====================
  const state = {
    mode: 'local',
    gasUrl: '',
    accessKey: '',
    spreadsheetName: '',
    authError: false,
    syncing: false,
    activeTab: 'dashboard',
    instruments: [],
    calibrations: [],
    auditLogs: [],
    settings: {
      staff: DEFAULT_STAFF_PROFILES.map(p => p.name),
      staffProfiles: JSON.parse(JSON.stringify(DEFAULT_STAFF_PROFILES)),
      lineWorks: { enabled: false, webhookUrl: '', remindDays: 30, stdRemindDays: 45 }
    },
    signatures: {},
    currentUser: '蔡昕岑',
    offlineQueue: [],

    // Dashboard
    stdAlertExpanded: false,
    dashUrgentFilter: 'ALL', // ALL | general | standard
    calYear: new Date().getFullYear(),
    selectedCalMonth: null,

    // Calibrate tab（明確分離：一般件 vs 標準件；且分離量規儀器 vs 生產設備）
    calMode: 'general', // 'general' | 'standard'
    patrolMasterGroup: 'instrument', // 'instrument' | 'equipment'
    patrolStatus: 'due', // due | all | suspended
    patrolLocations: [], // 多選區域（空陣列 = 全部區域）
    patrolCategory: 'ALL',
    selectedUid: '',
    teamPrimary: '黃鈺婷',
    teamSecondary: '蔡昕岑',
    batchStdMemory: {},
    calDraft: null,
    pendingUploadFile: null,

    // Instruments tab（多選區域 + 批次同時編輯 + 量規/設備不混淆）
    instSubTab: 'instrument', // instrument | equipment | audit
    instSearch: '',
    instCategoryFilter: 'ALL',
    instLocations: [], // 多選區域（空陣列 = 全部區域）
    instStatusFilter: 'ALL',
    instScopeFilter: 'ALL',
    selectedInstUids: {},
    openLocDropdown: '', // '' | 'inst' | 'patrol'

    // Export & Sign tab（拆成 3 個清爽子頁籤）
    exportSubTab: 'sign', // sign | report | label
    signFilter: 'unconfirmed',
    signCategoryFilter: 'ALL',
    signDateFilter: 'ALL',
    signConfirmer: '羅懷恩',
    signApprover: '田裕僑',
    selectedSignIds: {},

    exportPreset: 'verified', // verified | all | mixue | standard | single | custom
    exportSingleUid: '',
    exportCats: Object.fromEntries(FORM_TYPES.map(t => [t.id, t.id !== 'scale_mixue'])),
    exportScopeTag: '驗證範圍內',
    exportDateMode: 'roc',
    exportIncludeLists: true,
    exportIncludeResumes: true,
    exportIncludeSignatures: true,
    exportDateFrom: '',
    exportDateTo: '',

    labelBatchMode: 'latestDate', // latestDate | active | location | all
    labelSelectedDate: '',
    labelLocation: 'ALL',

    // Settings
    sigTargetUser: '羅懷恩',

    modal: null,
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
    return Math.round((new Date(toIso + 'T00:00:00') - new Date(fromIso + 'T00:00:00')) / 86400000);
  }

  function judgePoint(diff, tol, inclusive) {
    if (diff === null || diff === undefined || tol === null || tol === undefined) return '';
    const ad = roundSafe(Math.abs(diff), 5);
    return (inclusive ? (ad <= Number(tol)) : (ad < Number(tol))) ? '合格' : '不合格';
  }

  function fmtROC(iso) { return EXP.formatDate(iso, 'roc'); }

  function showToast(msg, type = 'success') {
    state.toast = { msg, type };
    renderToastOnly();
    clearTimeout(window.__calToastTimer);
    window.__calToastTimer = setTimeout(() => { state.toast = null; renderToastOnly(); }, 3200);
  }

  function renderToastOnly() {
    const el = document.getElementById('calToast');
    if (!el) return;
    if (!state.toast) { el.className = 'hidden'; el.innerHTML = ''; return; }
    const bg = state.toast.type === 'error' ? 'bg-rose-600' : (state.toast.type === 'warn' ? 'bg-amber-600' : 'bg-teal-700');
    el.className = `fixed bottom-20 left-1/2 -translate-x-1/2 z-50 ${bg} text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold max-w-[92vw] animate-fade`;
    el.textContent = state.toast.msg;
  }

  // ==================== 人員與角色輔助 ====================
  function ensureDefaultStaffMerged() {
    let profiles = Array.isArray(state.settings.staffProfiles) ? state.settings.staffProfiles.slice() : [];
    const existingNames = new Set(profiles.map(p => p.name));

    // 先補入舊版純 staff 字串名單
    (state.settings.staff || []).forEach(n => {
      if (n && !existingNames.has(n)) {
        const def = DEFAULT_STAFF_PROFILES.find(d => d.name === n);
        profiles.push({ name: n, role: def ? def.role : '校驗/確認' });
        existingNames.add(n);
      }
    });
    // 確保新增的 羅懷恩(檢查員) 與 田裕僑(主管) 預設存在
    DEFAULT_STAFF_PROFILES.forEach(def => {
      if (!existingNames.has(def.name)) {
        profiles.push({ name: def.name, role: def.role });
        existingNames.add(def.name);
      }
    });

    state.settings.staffProfiles = profiles;
    state.settings.staff = profiles.map(p => p.name);
  }

  function getStaffProfiles() {
    ensureDefaultStaffMerged();
    return state.settings.staffProfiles;
  }

  function getInternalStaff() {
    return getStaffProfiles().filter(p => p.role !== '外校機構');
  }

  function getExternalLabs() {
    const labs = getStaffProfiles().filter(p => p.role === '外校機構').map(p => p.name);
    return labs.length ? labs : ['亞諾士'];
  }

  function getConfirmers() {
    const list = getStaffProfiles().filter(p => p.role === '檢查員' || p.role === '校驗/確認');
    return list.length ? list : getInternalStaff();
  }

  function getSupervisors() {
    const list = getStaffProfiles().filter(p => p.role === '主管');
    return list.length ? list : getInternalStaff();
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
      .map(i => ({ inst: i, due: getInstrumentDueInfo(i, latestMap) }))
      .filter(x => x.due.state === 'overdue' || x.due.state === 'soon')
      .sort((a, b) => (a.due.daysLeft ?? -999) - (b.due.daysLeft ?? -999));
  }

  function getAllLocations(list) {
    return [...new Set((list || state.instruments).map(i => i.location || '未設地點'))].sort();
  }

  // ==================== 本機 / 雲端同步 ====================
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
        state.settings = Object.assign(state.settings, saved.settings || {});
        state.signatures = saved.signatures || {};
        ensureDefaultStaffMerged();
        return;
      }
    } catch (_) {}
    if (window.CALIBRATION_SEED) {
      const seed = JSON.parse(JSON.stringify(window.CALIBRATION_SEED));
      state.instruments = seed.instruments || [];
      state.calibrations = seed.calibrations || [];
      state.auditLogs = seed.auditLogs || [];
      if (seed.defaultStaff) state.settings.staff = seed.defaultStaff;
      if (seed.defaultStaffProfiles) state.settings.staffProfiles = seed.defaultStaffProfiles;
      ensureDefaultStaffMerged();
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
      state.instruments = data.instruments || [];
      state.calibrations = data.calibrations || [];
      state.auditLogs = data.auditLogs || [];
      if (data.settings) state.settings = Object.assign(state.settings, data.settings);
      ensureDefaultStaffMerged();
      if (data.signatures) state.signatures = data.signatures;
      persistLocalDb();
      if (!silent) showToast('已從公司試算表同步最新資料');
    } catch (err) {
      if (String(err.message || '').includes('暗號') || String(err.message || '').includes('授權')) {
        state.authError = true;
      }
      if (!silent) showToast('雲端同步失敗（使用本機快取）：' + err.message, 'warn');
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
      try { await gasRequest(item.action, item.payload, 'POST'); okCount++; }
      catch (_) { remain.push(item); }
    }
    state.offlineQueue = remain;
    saveOfflineQueue();
    if (okCount > 0) {
      showToast(`已補傳 ${okCount} 筆離線紀錄至公司試算表！`);
      syncFromCloud(true);
    } else render();
  }

  // ==================== 校正草稿建立器 ====================
  function createDraftForInstrument(inst, isRetest = false) {
    const ft = inst.formType;
    const date = todayISO();
    const nextDate = inst.cycleMonths ? addMonthsISO(date, inst.cycleMonths) : '';
    const isStd = Boolean(inst.isStandard);
    const mem = state.batchStdMemory[ft] || null;
    const defRef = (!isStd && FORM_MAP[ft] && FORM_MAP[ft].defaultStdRef) ? FORM_MAP[ft].defaultStdRef : '';

    let points = [];
    if (ft === 'scale') {
      const stds = (inst.stdValues && inst.stdValues.length) ? inst.stdValues : [50, 100, 300];
      const units = (inst.stdUnits && inst.stdUnits.length) ? inst.stdUnits : stds.map(() => 'g');
      // 預設三個測定值先帶入與標準值相同，有差異再直接點進去微調
      points = stds.map((s, idx) => ({
        label: '標準' + (idx + 1), unit: units[idx] || 'g', std: s,
        m1: s, m2: s, m3: s, diff: 0, tol: inst.toleranceValue || 20, result: '合格'
      }));
    } else if (ft === 'scale_mixue') {
      const defStds = [50, 100, 200, 5, 10, 15];
      const defUnits = ['g', 'g', 'g', 'kg', 'kg', 'kg'];
      points = defStds.map((s, idx) => ({
        label: `標準${idx < 3 ? idx + 1 : idx - 2}(${defUnits[idx]})`, unit: defUnits[idx], std: s,
        m1: s, m2: s, m3: s, diff: 0, tol: defUnits[idx] === 'g' ? 20 : 0.02, result: '合格'
      }));
    } else if (ft === 'thermometer') {
      points = [0, 1, 2].map(i => ({
        label: ['高溫點', '中溫點', '低溫點'][i], unit: '℃',
        std: mem && mem[i] !== undefined ? mem[i] : '', meas: '', diff: null, tol: inst.toleranceValue || 2, result: ''
      }));
    } else if (ft === 'brix_salt') {
      const u = inst.name.includes('鹽度計') ? '%鹽度' : '%';
      points = [{
        label: '測點1', unit: u,
        std: mem && mem[0] !== undefined ? mem[0] : (isStd ? 60 : 0),
        meas: '', diff: null, tol: inst.toleranceValue || 0.5, result: ''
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
        ? (inst.toleranceValue || 5) / 1000 : (inst.toleranceValue || 2);
      points = [{ label: '標準砝碼', unit, std: defStd, meas: '', diff: null, tol, result: '' }];
    } else if (ft === 'cooler') {
      const leftCal = state.teamPrimary || '黃鈺婷';
      const rightCal = state.teamSecondary || leftCal;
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

    const activeCalibrators = isStd
      ? [getExternalLabs()[0] || '亞諾士']
      : [state.teamPrimary, state.teamSecondary].filter(Boolean);

    return {
      uid: inst.uid,
      code: inst.code,
      formType: ft,
      date,
      nextDate,
      calibrators: activeCalibrators.length ? [...new Set(activeCalibrators)] : [state.currentUser],
      externalLab: getExternalLabs()[0] || '亞諾士',
      isExternal: isStd,
      stdRefPrimary: defRef,
      stdRefs: defRef ? [defRef] : [],
      points,
      result: '',
      reportNo: '',
      reportUrl: '',
      note: '',
      isRetest: Boolean(isRetest || inst.status === '暫停使用'),
      linkSuspend: true,
      linkResume: true,
      coolerNotifyMaint: true,
      coolerCanContinue: false,
      coolerBothBad: false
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
        p.diff = null; p.result = '故障'; hasFault = true; hasAny = true; return;
      }
      if (d.formType === 'scale' || d.formType === 'scale_mixue') {
        const s = parseNum(p.std);
        const ms = [parseNum(p.m1), parseNum(p.m2), parseNum(p.m3)].filter(x => x !== null);
        if (s !== null && ms.length > 0) {
          p.diff = roundSafe(ms.reduce((a, b) => a + b, 0) / ms.length - s, 4);
          p.result = judgePoint(p.diff, p.tol, inclusive);
          hasAny = true;
          if (p.result === '不合格') hasFail = true;
        } else { p.diff = null; p.result = ''; }
      } else {
        const s = parseNum(p.std), m = parseNum(p.meas);
        if (s !== null && m !== null) {
          p.diff = roundSafe(m - s, 5);
          p.result = judgePoint(p.diff, p.tol, inclusive);
          hasAny = true;
          if (p.result === '不合格') hasFail = true;
        } else { p.diff = null; p.result = ''; }
      }
    });

    // 冷卻機雙探針規則：只要有一邊合格就仍維持使用中，故障側照樣標示故障並帶入「已通知廠務維修」
    d.coolerCanContinue = false;
    d.coolerBothBad = false;
    if (d.formType === 'cooler') {
      const evalProbe = (probe) => {
        const pts = d.points.filter(p => p.probe === probe);
        if (!pts.length) return 'empty';
        if (pts.some(p => p.fault)) return 'fault';
        const filled = pts.filter(p => p.result);
        if (!filled.length) return 'empty';
        if (filled.some(p => p.result === '不合格')) return 'fail';
        return 'pass';
      };
      const lSt = evalProbe('左');
      const rSt = evalProbe('右');
      const onePass = (lSt === 'pass' || rSt === 'pass');
      const anyBad = (lSt === 'fault' || lSt === 'fail' || rSt === 'fault' || rSt === 'fail');
      if (onePass && anyBad) {
        d.coolerCanContinue = true;
      } else if (!onePass && anyBad) {
        d.coolerBothBad = true;
      }
    }

    d.result = !hasAny ? '' : (hasFault ? '故障' : (hasFail ? '不合格' : '合格'));
  }

  // ==================== 巡檢清單（嚴格分離：一般件/標準件 & 量規儀器/生產設備） ====================
  function getPatrolList(latestMap) {
    let list = state.instruments.filter(i => {
      if (state.calMode === 'standard') return Boolean(i.isStandard) && i.status !== '報廢';
      return !i.isStandard && i.masterGroup === state.patrolMasterGroup;
    });

    if (state.calMode === 'standard') {
      return list.sort((a, b) => (getInstrumentDueInfo(a, latestMap).daysLeft ?? 999) - (getInstrumentDueInfo(b, latestMap).daysLeft ?? 999));
    }

    if (state.patrolStatus === 'due') {
      list = list.filter(i => {
        const s = getInstrumentDueInfo(i, latestMap).state;
        return s === 'overdue' || s === 'soon';
      });
    } else if (state.patrolStatus === 'suspended') {
      list = list.filter(i => i.status === '暫停使用');
    } else {
      list = list.filter(i => i.status === '使用中' && i.cycle !== '免校');
    }

    if (Array.isArray(state.patrolLocations) && state.patrolLocations.length > 0) {
      list = list.filter(i => state.patrolLocations.includes(i.location || '未設地點'));
    }
    if (state.patrolCategory !== 'ALL') {
      list = list.filter(i => i.formType === state.patrolCategory);
    }
    return list.sort((a, b) => (getInstrumentDueInfo(a, latestMap).daysLeft ?? 999) - (getInstrumentDueInfo(b, latestMap).daysLeft ?? 999));
  }

  // ==================== 主畫面渲染 ====================
  function render() {
    const mount = document.getElementById('appMount');
    if (!mount) return;
    ensureDefaultStaffMerged();
    const latestMap = getLatestCalibrationMap();
    const calsByUid = getCalibrationsByUid();
    const stdAlerts = getStandardRefAlerts(latestMap);
    const pendingConfirm = state.calibrations.filter(c => !c.confirmedBy).length;
    const pendingApprove = state.calibrations.filter(c => c.confirmedBy && !c.approvedBy).length;

    mount.innerHTML = `
      <div class="min-h-screen pb-24">
        ${renderHeader()}
        ${state.offlineQueue.length ? renderOfflineBanner() : ''}
        ${state.authError ? renderAuthBanner() : ''}
        ${(state.mode === 'cloud' && state.instruments.length === 0 && window.CALIBRATION_SEED) ? renderEmptyCloudBanner() : ''}
        <main class="max-w-5xl mx-auto px-3 sm:px-5 pt-4 space-y-4">
          ${state.activeTab === 'dashboard' ? renderDashboard(latestMap, stdAlerts, pendingConfirm, pendingApprove) : ''}
          ${state.activeTab === 'calibrate' ? renderCalibrateTab(latestMap) : ''}
          ${state.activeTab === 'instruments' ? renderInstrumentsTab(latestMap) : ''}
          ${state.activeTab === 'export' ? renderExportTab(latestMap) : ''}
          ${state.activeTab === 'settings' ? renderSettingsTab() : ''}
        </main>
        ${renderBottomNav(pendingConfirm + pendingApprove)}
      </div>
      ${state.modal ? renderModal(latestMap, calsByUid) : ''}
      <div id="calToast" class="hidden"></div>
    `;

    renderToastOnly();
    if (state.activeTab === 'settings') setTimeout(initSignatureCanvas, 0);
    if (state.modal && state.modal.type === 'detail') setTimeout(() => renderQrCanvas(state.modal.uid), 0);
  }

  function renderHeader() {
    const internalStaff = getInternalStaff();
    const dot = state.mode === 'cloud'
      ? '<span class="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>雲端</span>'
      : '<button onclick="CAL_APP.switchTab(\'settings\')" class="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700"><span class="w-2 h-2 rounded-full bg-amber-500"></span>本機</button>';

    return `
      <header class="header-blur sticky top-0 z-30">
        <div class="max-w-5xl mx-auto px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <img src="./icon.png" alt="logo" class="w-8 h-8 rounded-xl shrink-0" />
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h1 class="text-sm sm:text-base font-extrabold text-slate-900 truncate">注春儀器校正</h1>
                ${dot}
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <select aria-label="切換操作人員" onchange="CAL_APP.switchCurrentUser(this.value)" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold bg-slate-50 text-slate-800">
              ${internalStaff.map(p => `<option value="${esc(p.name)}" ${state.currentUser === p.name ? 'selected' : ''}>${esc(p.name)}（${esc(p.role)}）</option>`).join('')}
            </select>
            ${state.mode === 'cloud' ? `
              <button onclick="CAL_APP.syncNow()" title="重新同步" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600">
                ${state.syncing ? '...' : '🔄'}
              </button>` : ''}
          </div>
        </div>
      </header>`;
  }

  function renderOfflineBanner() {
    return `
      <div class="bg-amber-500 text-white px-4 py-2 text-xs font-bold">
        <div class="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <span>📦 待補傳佇列：${state.offlineQueue.length} 筆離線暫存中</span>
          <button onclick="CAL_APP.flushOffline()" class="bg-white text-amber-800 px-3 py-1 rounded-lg font-extrabold">立即補送</button>
        </div>
      </div>`;
  }

  function renderAuthBanner() {
    return `
      <div class="bg-slate-900 text-white px-4 py-2.5 text-xs">
        <div class="max-w-5xl mx-auto flex items-center justify-between gap-2 flex-wrap">
          <span class="font-bold">🔐 請輸入廠內共用暗號以連線公司試算表：</span>
          <div class="flex items-center gap-2">
            <input id="quickKeyInput" type="password" placeholder="輸入暗號" class="px-3 py-1.5 rounded-lg text-slate-900 font-bold w-40" />
            <button onclick="CAL_APP.applyQuickKey()" class="px-3 py-1.5 rounded-lg bg-teal-500 text-slate-950 font-extrabold">驗證</button>
          </div>
        </div>
      </div>`;
  }

  function renderEmptyCloudBanner() {
    return `
      <div class="bg-indigo-700 text-white px-4 py-2.5 text-xs">
        <div class="max-w-5xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <span class="font-bold">☁️ 已連線公司試算表「${esc(state.spreadsheetName)}」（目前空白）</span>
          <button onclick="CAL_APP.pushSeedToCloud()" class="px-3.5 py-1.5 rounded-xl bg-white text-indigo-800 font-extrabold">🚀 一鍵匯入 96 台初始資料</button>
        </div>
      </div>`;
  }

  function renderBottomNav(pendingSignTotal) {
    const tabs = [
      { id: 'dashboard', icon: '📊', label: '看板' },
      { id: 'calibrate', icon: '📝', label: '校正輸入' },
      { id: 'instruments', icon: '🧰', label: '儀器管理' },
      { id: 'export', icon: '🖨️', label: '簽核匯出', badge: pendingSignTotal },
      { id: 'settings', icon: '⚙️', label: '設定' }
    ];
    return `
      <nav class="sticky-bar-blur fixed bottom-0 left-0 right-0 z-30">
        <div class="max-w-5xl mx-auto grid grid-cols-5 px-1 py-1.5">
          ${tabs.map(t => {
            const active = state.activeTab === t.id;
            return `
              <button onclick="CAL_APP.switchTab('${t.id}')" class="relative flex flex-col items-center justify-center py-1 rounded-xl transition ${active ? 'text-teal-700 bg-teal-50 font-extrabold' : 'text-slate-500 font-semibold'}">
                <span class="text-base leading-none">${t.icon}</span>
                <span class="text-[11px] mt-1">${t.label}</span>
                ${t.badge ? `<span class="absolute top-0.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">${t.badge > 99 ? '99+' : t.badge}</span>` : ''}
              </button>`;
          }).join('')}
        </div>
      </nav>`;
  }

  // ==================== 分頁 1：總覽看板（清爽低噪設計） ====================
  function renderDashboard(latestMap, stdAlerts, pendingConfirm, pendingApprove) {
    const activeNonExempt = state.instruments.filter(i => i.status === '使用中' && i.cycle !== '免校' && i.cycleMonths > 0);
    const overdue = activeNonExempt.filter(i => getInstrumentDueInfo(i, latestMap).state === 'overdue');
    const dueSoon = activeNonExempt.filter(i => getInstrumentDueInfo(i, latestMap).state === 'soon');
    const suspended = state.instruments.filter(i => i.status === '暫停使用');

    // 年度行事曆
    const year = state.calYear;
    const monthsData = Array.from({ length: 12 }, () => []);
    activeNonExempt.forEach(inst => {
      const lat = latestMap[inst.uid];
      let anchor = lat && lat.nextDate ? lat.nextDate : (lat && lat.date ? addMonthsISO(lat.date, inst.cycleMonths) : `${year}-01-01`);
      if (!anchor) return;
      const step = inst.cycleMonths || 12;
      let cur = anchor, guard = 0;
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

    let urgentList = [...overdue, ...dueSoon];
    if (state.dashUrgentFilter === 'general') urgentList = urgentList.filter(i => !i.isStandard);
    else if (state.dashUrgentFilter === 'standard') urgentList = urgentList.filter(i => i.isStandard);

    return `
      <!-- 標準件防呆精簡條（可折疊，不佔版面） -->
      ${stdAlerts.length ? `
        <div class="card-surface border-rose-200 bg-rose-50/70 px-4 py-3">
          <div class="flex items-center justify-between gap-2">
            <button onclick="CAL_APP.toggleStdAlert()" class="flex items-center gap-2 text-left min-w-0">
              <span class="w-2 h-2 rounded-full bg-rose-600 shrink-0"></span>
              <span class="text-xs font-extrabold text-rose-900 truncate">標準件防呆提醒：${stdAlerts.length} 台標準件／砝碼已到期或 45 天內到期</span>
            </button>
            <div class="flex items-center gap-2 shrink-0">
              <button onclick="CAL_APP.goCalMode('standard')" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold">前往標準件外校</button>
              <button onclick="CAL_APP.toggleStdAlert()" class="text-xs font-bold text-rose-700">${state.stdAlertExpanded ? '收合 ▲' : '展開 ▼'}</button>
            </div>
          </div>
          ${state.stdAlertExpanded ? `
            <div class="mt-3 pt-2.5 border-t border-rose-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 animate-fade">
              ${stdAlerts.map(({ inst, due }) => `
                <div class="bg-white rounded-xl px-3 py-2 border border-rose-100 flex items-center justify-between gap-2 text-xs">
                  <div class="min-w-0">
                    <div class="font-bold text-slate-900 truncate">${esc(inst.code)} ${esc(inst.name)}</div>
                    <div class="text-[11px] text-rose-600">${due.nextDate ? fmtROC(due.nextDate) : '無紀錄'}（${esc(due.label)}）</div>
                  </div>
                  <button onclick="CAL_APP.startCalibrate('${inst.uid}')" class="px-2 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold shrink-0">登錄</button>
                </div>`).join('')}
            </div>` : ''}
        </div>` : `
        <div class="card-surface border-emerald-200 bg-emerald-50/60 px-4 py-2.5 text-xs font-bold text-emerald-800 flex items-center justify-between">
          <span>✅ 標準件防呆正常（全部標準件與砝碼均在效期內）</span>
          <button onclick="CAL_APP.goCalMode('standard')" class="text-emerald-700 underline text-[11px]">查看標準件</button>
        </div>`}

      <!-- 4 大極簡 KPI 卡片 -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button onclick="CAL_APP.goCalMode('general', 'due')" class="card-surface p-4 text-left hover:border-slate-300 transition">
          <div class="text-xs font-bold text-slate-500">已逾期未校</div>
          <div class="text-2xl font-black tabular-nums mt-1 ${overdue.length ? 'text-rose-600' : 'text-emerald-600'}">${overdue.length}</div>
          <div class="text-[11px] text-slate-400 mt-1">進入一般件巡檢 →</div>
        </button>
        <button onclick="CAL_APP.goCalMode('general', 'due')" class="card-surface p-4 text-left hover:border-slate-300 transition">
          <div class="text-xs font-bold text-slate-500">30 天內到期</div>
          <div class="text-2xl font-black tabular-nums mt-1 ${dueSoon.length ? 'text-amber-600' : 'text-slate-700'}">${dueSoon.length}</div>
          <div class="text-[11px] text-slate-400 mt-1">含標準件 45 天提醒</div>
        </button>
        <button onclick="CAL_APP.goCalMode('general', 'suspended')" class="card-surface p-4 text-left hover:border-slate-300 transition">
          <div class="text-xs font-bold text-slate-500">故障／暫停</div>
          <div class="text-2xl font-black tabular-nums mt-1 text-orange-600">${suspended.length}</div>
          <div class="text-[11px] text-slate-400 mt-1">維修後執行複校 →</div>
        </button>
        <button onclick="CAL_APP.openExportSubTab('sign')" class="card-surface p-4 text-left hover:border-slate-300 transition">
          <div class="text-xs font-bold text-slate-500">待簽核紀錄</div>
          <div class="text-2xl font-black tabular-nums mt-1 text-teal-700">${pendingConfirm + pendingApprove}</div>
          <div class="text-[11px] text-slate-400 mt-1">確認 ${pendingConfirm}｜主管 ${pendingApprove}</div>
        </button>
      </div>

      <!-- 急迫到期清單（附下拉篩選） -->
      <section class="card-surface p-4">
        <div class="flex items-center justify-between gap-2 flex-wrap mb-3">
          <h2 class="text-sm font-extrabold text-slate-900">近期需校正清單（${urgentList.length} 台）</h2>
          <div class="flex items-center gap-2">
            <select onchange="CAL_APP.setStateField('dashUrgentFilter', this.value)" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold bg-slate-50">
              <option value="ALL" ${state.dashUrgentFilter === 'ALL' ? 'selected' : ''}>全部件別</option>
              <option value="general" ${state.dashUrgentFilter === 'general' ? 'selected' : ''}>僅一般件（廠內）</option>
              <option value="standard" ${state.dashUrgentFilter === 'standard' ? 'selected' : ''}>僅標準件（外校）</option>
            </select>
          </div>
        </div>
        ${urgentList.length ? `
          <div class="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            ${urgentList.slice(0, 15).map(inst => {
              const due = getInstrumentDueInfo(inst, latestMap);
              const badge = due.state === 'overdue' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200';
              return `
                <div class="py-2.5 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span class="font-bold text-sm text-slate-900">${esc(inst.code)}</span>
                      <span class="text-xs text-slate-500 truncate">${esc(inst.name)}</span>
                      ${inst.isStandard ? '<span class="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-bold">標準件</span>' : ''}
                    </div>
                    <div class="text-[11px] text-slate-400">${esc(inst.location || '-')}｜到期：${due.nextDate ? fmtROC(due.nextDate) : '無紀錄'}</div>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    <span class="px-2 py-0.5 rounded-full border text-[11px] font-bold ${badge}">${esc(due.label)}</span>
                    <button onclick="CAL_APP.startCalibrate('${inst.uid}')" class="px-3 py-1 rounded-lg bg-teal-700 text-white text-xs font-bold">校正</button>
                  </div>
                </div>`;
            }).join('')}
          </div>` : '<div class="text-center py-6 text-xs text-slate-400">目前無逾期或即將到期項目</div>'}
      </section>

      <!-- 年度校正行事曆 -->
      <section class="card-surface p-4">
        <div class="flex items-center justify-between gap-2 mb-3">
          <h2 class="text-sm font-extrabold text-slate-900">年度校正行事曆（民國 ${year - 1911} 年）</h2>
          <select onchange="CAL_APP.setCalYear(Number(this.value))" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold bg-slate-50 tabular-nums">
            ${[year - 1, year, year + 1].map(y => `<option value="${y}" ${y === year ? 'selected' : ''}>${y} 年（民國 ${y - 1911} 年）</option>`).join('')}
          </select>
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          ${monthsData.map((items, idx) => {
            const m = idx + 1;
            const stdCnt = items.filter(x => x.inst.isStandard).length;
            const isSel = state.selectedCalMonth === m;
            return `
              <button onclick="CAL_APP.selectCalMonth(${m})" class="p-2.5 rounded-xl border text-left transition ${isSel ? 'border-teal-600 bg-teal-50/70' : 'border-slate-200 bg-white hover:border-slate-300'}">
                <div class="text-xs font-bold text-slate-500">${m} 月</div>
                <div class="text-lg font-black tabular-nums text-slate-900 mt-0.5">${items.length} <span class="text-[11px] font-normal text-slate-400">台</span></div>
                <div class="text-[10px] truncate ${stdCnt ? 'text-purple-700 font-bold' : 'text-slate-400'}">${stdCnt ? `含標準件 ${stdCnt}` : '一般定期'}</div>
              </button>`;
          }).join('')}
        </div>
        ${state.selectedCalMonth ? `
          <div class="mt-3 pt-3 border-t border-slate-200 animate-fade">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-extrabold text-slate-800">${year} 年 ${state.selectedCalMonth} 月排程（${monthsData[state.selectedCalMonth - 1].length} 台）</span>
              <button onclick="CAL_APP.selectCalMonth(null)" class="text-xs text-slate-400">收合 ✕</button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto">
              ${monthsData[state.selectedCalMonth - 1].map(({ inst, dueDate }) => `
                <div class="p-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <div class="min-w-0">
                    <div class="font-bold text-slate-900 truncate">${inst.isStandard ? '⭐ ' : ''}${esc(inst.code)}</div>
                    <div class="text-[11px] text-slate-500 truncate">${esc(inst.name)}｜${fmtROC(dueDate)}</div>
                  </div>
                  <button onclick="CAL_APP.startCalibrate('${inst.uid}')" class="px-2 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-bold shrink-0">校正</button>
                </div>`).join('') || '<div class="text-xs text-slate-400">本月無排程</div>'}
            </div>
          </div>` : ''}
      </section>`;
  }

  // ==================== 通用多選區域下拉元件 ====================
  function renderMultiLocDropdown(key, locations, selectedArr, label) {
    const isOpen = state.openLocDropdown === key;
    const count = selectedArr.length;
    const text = count === 0
      ? '全部區域'
      : (count <= 2 ? selectedArr.join('、') : `已選 ${count} 個區域`);
    return `
      <div class="relative">
        ${label ? `<label class="ui-label">${label}</label>` : ''}
        <button type="button" onclick="event.stopPropagation(); CAL_APP.toggleLocDropdown('${key}')" class="ui-select text-left flex items-center justify-between gap-1">
          <span class="truncate ${count ? 'text-teal-800 font-bold' : ''}">${esc(text)}</span>
          <span class="text-[10px] text-slate-400 shrink-0">${isOpen ? '▲' : '▼'}</span>
        </button>
        ${isOpen ? `
          <div onclick="event.stopPropagation()" class="absolute left-0 right-0 mt-1 z-30 bg-white border border-slate-200 rounded-xl shadow-xl p-2 space-y-1.5 min-w-[210px] animate-fade">
            <div class="flex items-center justify-between pb-1.5 border-b border-slate-100 text-[11px]">
              <span class="font-bold text-slate-500">可勾選多個區域</span>
              <div class="flex items-center gap-2">
                <button type="button" onclick="CAL_APP.clearMultiLoc('${key}')" class="text-teal-700 font-bold hover:underline">清除(全部)</button>
                <button type="button" onclick="CAL_APP.toggleLocDropdown('')" class="text-slate-400 font-bold">完成</button>
              </div>
            </div>
            <div class="max-h-52 overflow-y-auto space-y-0.5">
              ${locations.map(loc => {
                const checked = selectedArr.includes(loc);
                return `
                  <label class="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs">
                    <input type="checkbox" ${checked ? 'checked' : ''} onchange="CAL_APP.toggleMultiLoc('${key}', '${esc(loc)}')" class="w-3.5 h-3.5 accent-teal-700" />
                    <span class="${checked ? 'font-bold text-teal-900' : 'text-slate-700'}">${esc(loc)}</span>
                  </label>`;
              }).join('')}
            </div>
          </div>` : ''}
      </div>`;
  }

  // ==================== 分頁 2：校正輸入（一般件/標準件分離 ＋ 量規/設備不混淆 ＋ 多選區域） ====================
  function renderCalibrateTab(latestMap) {
    const patrolList = getPatrolList(latestMap);
    const generalInstCount = state.instruments.filter(i => !i.isStandard && i.masterGroup === 'instrument' && i.status === '使用中' && i.cycle !== '免校').length;
    const generalEqpCount = state.instruments.filter(i => !i.isStandard && i.masterGroup === 'equipment' && i.status === '使用中' && i.cycle !== '免校').length;
    const stdCount = state.instruments.filter(i => i.isStandard && i.status !== '報廢').length;

    // 區域與分類嚴格只顯示目前「量規儀器」或「生產設備」的項目，絕不混在一起
    const groupItems = state.instruments.filter(i => !i.isStandard && i.masterGroup === state.patrolMasterGroup);
    const locations = getAllLocations(groupItems);
    const groupCategories = FORM_TYPES.filter(t => t.masterGroup === state.patrolMasterGroup && !['weight', 'other'].includes(t.id));

    let selInst = patrolList.find(i => i.uid === state.selectedUid) || null;
    if (!selInst && patrolList.length) {
      selInst = patrolList[0];
      state.selectedUid = selInst.uid;
      state.calDraft = createDraftForInstrument(selInst, selInst.status === '暫停使用');
    }
    if (selInst && (!state.calDraft || state.calDraft.uid !== selInst.uid)) {
      state.calDraft = createDraftForInstrument(selInst, selInst.status === '暫停使用');
    }

    const curIdx = selInst ? patrolList.findIndex(x => x.uid === selInst.uid) : -1;
    const doneInList = patrolList.filter(i => {
      const lat = latestMap[i.uid];
      return lat && lat.result === '合格' && daysBetween(lat.date, todayISO()) <= 25;
    }).length;
    const pct = patrolList.length ? Math.round((doneInList / patrolList.length) * 100) : 0;

    return `
      <!-- 1. 頂部分流：量規儀器（一般件）/ 生產設備 / 標準件外校 -->
      <div class="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 rounded-2xl">
        <button onclick="CAL_APP.setCalGroup('general', 'instrument')" class="py-2.5 px-2 rounded-xl text-xs font-extrabold transition ${state.calMode === 'general' && state.patrolMasterGroup === 'instrument' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}">
          📏 量規儀器 (${generalInstCount})
        </button>
        <button onclick="CAL_APP.setCalGroup('general', 'equipment')" class="py-2.5 px-2 rounded-xl text-xs font-extrabold transition ${state.calMode === 'general' && state.patrolMasterGroup === 'equipment' ? 'bg-white text-sky-800 shadow-sm' : 'text-slate-600'}">
          ❄️ 生產設備 (${generalEqpCount})
        </button>
        <button onclick="CAL_APP.setCalGroup('standard', 'instrument')" class="py-2.5 px-2 rounded-xl text-xs font-extrabold transition ${state.calMode === 'standard' ? 'bg-white text-purple-800 shadow-sm' : 'text-slate-600'}">
          ⭐ 標準件外校 (${stdCount})
        </button>
      </div>

      <!-- 2. 精簡下拉篩選與設備選擇列 -->
      <section class="card-surface p-4 space-y-3">
        ${state.calMode === 'general' ? `
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label class="ui-label">巡檢清單範圍</label>
              <select onchange="CAL_APP.setPatrolFilterField('patrolStatus', this.value)" class="ui-select">
                <option value="due" ${state.patrolStatus === 'due' ? 'selected' : ''}>⏰ 到期優先（逾期／30天內）</option>
                <option value="all" ${state.patrolStatus === 'all' ? 'selected' : ''}>📋 全部使用中</option>
                <option value="suspended" ${state.patrolStatus === 'suspended' ? 'selected' : ''}>🔧 暫停使用（維修複校）</option>
              </select>
            </div>
            ${renderMultiLocDropdown('patrol', locations, state.patrolLocations, '依使用地點（可多選區域）')}
            <div>
              <label class="ui-label">依${state.patrolMasterGroup === 'equipment' ? '設備' : '儀器'}分類</label>
              <select onchange="CAL_APP.setPatrolFilterField('patrolCategory', this.value)" class="ui-select">
                <option value="ALL">全部分類</option>
                ${groupCategories.map(t => `<option value="${t.id}" ${state.patrolCategory === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
              </select>
            </div>
          </div>` : ''}

        <!-- 快速下拉選擇目標儀器 + 上/下一台巡檢 -->
        <div class="flex flex-col sm:flex-row sm:items-end gap-2">
          <div class="flex-1">
            <label class="ui-label">${state.calMode === 'standard' ? '選擇要登錄外校的標準件／砝碼' : '選擇要校正的儀器設備'}（共 ${patrolList.length} 台）</label>
            <select onchange="CAL_APP.selectCalInstrument(this.value)" class="ui-select font-bold">
              ${patrolList.length ? patrolList.map(inst => {
                const due = getInstrumentDueInfo(inst, latestMap);
                const lat = latestMap[inst.uid];
                const doneMark = (lat && lat.result === '合格' && daysBetween(lat.date, todayISO()) <= 25) ? '✅ ' : '';
                return `<option value="${inst.uid}" ${inst.uid === state.selectedUid ? 'selected' : ''}>${doneMark}${esc(inst.code)}｜${esc(inst.name)}（${esc(inst.location || '-')}・${esc(due.label)}）</option>`;
              }).join('') : '<option value="">此篩選條件下無設備</option>'}
            </select>
          </div>
          ${patrolList.length > 1 ? `
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" ${curIdx <= 0 ? 'disabled' : ''} onclick="CAL_APP.stepPatrol(-1)" class="px-3 py-2 rounded-xl border border-slate-300 bg-white disabled:opacity-40 text-xs font-bold">◀ 上一台</button>
              <button type="button" ${curIdx < 0 || curIdx >= patrolList.length - 1 ? 'disabled' : ''} onclick="CAL_APP.stepPatrol(1)" class="px-3 py-2 rounded-xl border border-slate-300 bg-white disabled:opacity-40 text-xs font-bold">下一台 ▶</button>
            </div>` : ''}
        </div>

        ${patrolList.length ? `
          <div class="flex items-center gap-3">
            <div class="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full ${state.calMode === 'standard' ? 'bg-purple-600' : 'bg-teal-600'} rounded-full" style="width:${pct}%"></div>
            </div>
            <span class="text-[11px] font-bold text-slate-500 tabular-nums shrink-0">第 ${curIdx + 1}/${patrolList.length} 台・近期已完成 ${doneInList} 台</span>
          </div>` : ''}
      </section>

      <!-- 3. 校正輸入主表單 -->
      ${selInst && state.calDraft ? renderCalibrationForm(selInst, latestMap, patrolList, curIdx) : `
        <div class="card-surface p-8 text-center text-xs text-slate-400 font-semibold">目前篩選條件沒有待校設備，請調整上方下拉條件</div>`}`;
  }

  function renderCalibrationForm(inst, latestMap, patrolList, curIdx) {
    const d = state.calDraft;
    recalcDraft();
    const isStdMode = state.calMode === 'standard';
    const inclusive = Boolean(inst.toleranceInclusive || d.formType === 'cooler' || d.formType === 'cold_room');
    const ruleText = inclusive ? `≤ ${inst.toleranceValue} 合格` : `< ${inst.toleranceText || inst.toleranceValue} 合格`;
    const internalStaff = getInternalStaff();
    const stdInstruments = state.instruments.filter(i => i.isStandard);
    const hasNext = curIdx >= 0 && curIdx < patrolList.length - 1;
    const canReuseStd = ['thermometer', 'brix_salt', 'hygrometer'].includes(d.formType) && Boolean(state.batchStdMemory[d.formType]);

    const selectedStdInst = !isStdMode && d.stdRefPrimary ? stdInstruments.find(s => s.code === d.stdRefPrimary) : null;
    const selectedStdDue = selectedStdInst ? getInstrumentDueInfo(selectedStdInst, latestMap) : null;
    const stdExpiredWarn = selectedStdDue && (selectedStdDue.state === 'overdue' || selectedStdDue.state === 'soon');

    const resBadge = !d.result
      ? '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-500">待輸入</span>'
      : d.result === '合格'
        ? '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">✅ 合格</span>'
        : d.coolerCanContinue
          ? '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-800">⚠️ 單側故障（維持使用中）</span>'
          : `<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-700">❌ ${esc(d.result)}</span>`;

    // 是否需要顯示「暫停使用」連動（冷卻機只要有一側合格就不暫停！）
    const shouldOfferSuspend = (d.formType === 'cooler')
      ? d.coolerBothBad
      : (d.result === '不合格' || d.result === '故障');

    return `
      <div class="card-surface p-4 sm:p-5 space-y-4 animate-fade">
        <!-- 設備標頭 -->
        <div class="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-base sm:text-lg font-black text-slate-900">${esc(inst.code)}</span>
              <span class="text-sm font-bold text-slate-600">${esc(inst.name)}</span>
              ${inst.scope !== '驗證範圍內' ? '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800">非驗證範圍(米血)</span>' : ''}
            </div>
            <div class="text-xs text-slate-400 mt-0.5">
              ${esc(inst.location || '-')}｜範圍 ${esc(inst.range || '-')}｜允收 <b class="text-slate-700">${esc(ruleText)}</b>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span id="draftOverallBadge">${resBadge}</span>
            <button onclick="CAL_APP.openDetail('${inst.uid}')" class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50">履歷</button>
          </div>
        </div>

        <!-- 日期 ＋ 人員（全下拉式） -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label class="ui-label">校正日期（民國 ${fmtROC(d.date)}）</label>
            <input type="date" value="${esc(d.date)}" onchange="CAL_APP.updateDraftField('date', this.value)" class="ui-input tabular-nums" />
          </div>
          <div>
            <label class="ui-label">下次校正日（民國 ${fmtROC(d.nextDate)}）</label>
            <input type="date" value="${esc(d.nextDate)}" onchange="CAL_APP.updateDraftField('nextDate', this.value)" class="ui-input tabular-nums" />
          </div>

          ${isStdMode ? `
            <div>
              <label class="ui-label">委外校正機構</label>
              <select onchange="CAL_APP.setDraftExternalLab(this.value)" class="ui-select">
                ${getExternalLabs().map(n => `<option value="${esc(n)}" ${d.externalLab === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
                <option value="其他外校" ${d.externalLab === '其他外校' ? 'selected' : ''}>其他外校機構</option>
              </select>
            </div>
            <div>
              <label class="ui-label">外校報告編號</label>
              <input type="text" value="${esc(d.reportNo || '')}" oninput="CAL_APP.updateDraftField('reportNo', this.value)" placeholder="例：ANS-N01501569" class="ui-input" />
            </div>` : `
            <div>
              <label class="ui-label">主校驗者（自動記憶）</label>
              <select onchange="CAL_APP.setTeamMember('primary', this.value)" class="ui-select">
                ${internalStaff.map(p => `<option value="${esc(p.name)}" ${state.teamPrimary === p.name ? 'selected' : ''}>${esc(p.name)}（${esc(p.role)}）</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="ui-label">協同校驗者（兩人合作）</label>
              <select onchange="CAL_APP.setTeamMember('secondary', this.value)" class="ui-select">
                <option value="">無（單人校正）</option>
                ${internalStaff.map(p => `<option value="${esc(p.name)}" ${state.teamSecondary === p.name ? 'selected' : ''}>${esc(p.name)}（${esc(p.role)}）</option>`).join('')}
              </select>
            </div>`}
        </div>

        ${isStdMode ? `
          <div class="p-3 rounded-xl bg-purple-50/60 border border-purple-200/80">
            <label class="ui-label text-purple-900">📎 上傳外校報告 PDF / 照片（存入公司雲端硬碟，限 10MB）</label>
            <input type="file" accept=".pdf,image/*" onchange="CAL_APP.handleReportFileSelect(this)" class="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-purple-700 file:text-white" />
            ${state.pendingUploadFile ? `<div class="text-xs text-purple-800 font-bold mt-1.5">已選取：${esc(state.pendingUploadFile.name)} (${Math.round(state.pendingUploadFile.size / 1024)} KB)</div>` : ''}
          </div>` : `
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label class="ui-label">本次比對標準件（ISO 追溯）</label>
              <select onchange="CAL_APP.setDraftStdRef(this.value)" class="ui-select">
                <option value="">無 / 不指定</option>
                ${stdInstruments.map(s => {
                  const sDue = getInstrumentDueInfo(s, latestMap);
                  const flag = sDue.state === 'overdue' ? ' [已過期]' : (sDue.state === 'soon' ? ` [${sDue.daysLeft}天到期]` : '');
                  return `<option value="${esc(s.code)}" ${d.stdRefPrimary === s.code ? 'selected' : ''}>${esc(s.code)}｜${esc(s.name)}${flag}</option>`;
                }).join('')}
              </select>
            </div>
            <div class="text-xs pb-2">
              ${stdExpiredWarn
                ? `<span class="text-rose-700 font-bold">⚠️ 所選標準件 ${esc(selectedStdInst.code)}（${esc(selectedStdDue.label)}），請留意效期</span>`
                : (selectedStdInst ? `<span class="text-emerald-700 font-semibold">✓ 標準件效期正常（到期 ${fmtROC(selectedStdDue.nextDate)}）</span>` : '')}
            </div>
          </div>`}

        <!-- 量測數據區塊 -->
        <div class="space-y-2 pt-1">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-extrabold text-slate-800">量測數值${(d.formType === 'scale' || d.formType === 'scale_mixue') ? ' <span class="font-normal text-slate-400">（已預填與標準值相同，有差異直接點進去改即可）</span>' : ''}</span>
            <div class="flex items-center gap-1.5">
              ${canReuseStd ? `<button type="button" onclick="CAL_APP.applyBatchStdMemory()" class="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">📋 沿用上一台標準值</button>` : ''}
              ${d.formType !== 'cooler' ? `<button type="button" onclick="CAL_APP.addDraftPoint()" class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold">＋ 新增測點</button>` : ''}
            </div>
          </div>
          ${renderDraftPointsEditor(d)}
        </div>

        <!-- 備註 & 選填附件 -->
        <div class="space-y-2.5">
          <div>
            <label class="ui-label">備註 / 處置說明</label>
            <input type="text" value="${esc(d.note || '')}" oninput="CAL_APP.updateDraftField('note', this.value)" placeholder="選填" class="ui-input" />
          </div>
          ${!isStdMode ? `
            <details class="text-xs text-slate-500">
              <summary class="cursor-pointer font-bold text-slate-500 hover:text-slate-700 select-none">＋ 選填：附加外校報告編號或 PDF 檔案</summary>
              <div class="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <input type="text" value="${esc(d.reportNo || '')}" oninput="CAL_APP.updateDraftField('reportNo', this.value)" placeholder="報告編號（選填）" class="ui-input" />
                <input type="file" accept=".pdf,image/*" onchange="CAL_APP.handleReportFileSelect(this)" class="text-xs" />
              </div>
            </details>` : ''}
        </div>

        <!-- 冷卻機單側合格提示：不暫停使用，改帶入「已通知廠務維修」 -->
        ${d.coolerCanContinue ? `
          <label class="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 cursor-pointer">
            <input type="checkbox" ${d.coolerNotifyMaint ? 'checked' : ''} onchange="CAL_APP.updateDraftField('coolerNotifyMaint', this.checked)" class="w-4 h-4 accent-amber-600" />
            <span>🔧 另一側探針合格，冷卻機維持「使用中」；儲存時自動在備註加上「已通知廠務維修」</span>
          </label>` : ''}

        <!-- 不合格／雙側皆故障才連動暫停使用 -->
        ${shouldOfferSuspend ? `
          <label class="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 cursor-pointer">
            <input type="checkbox" ${d.linkSuspend ? 'checked' : ''} onchange="CAL_APP.updateDraftField('linkSuspend', this.checked)" class="w-4 h-4 accent-rose-600" />
            <span>🛑 ${d.formType === 'cooler' ? '兩側探針皆異常' : `判定「${esc(d.result)}」`}，儲存時同步改為「暫停使用」${d.formType === 'cooler' ? '並備註「已通知廠務維修」' : ''}</span>
          </label>` : ''}

        ${(inst.status === '暫停使用' && (d.result === '合格' || d.coolerCanContinue)) ? `
          <label class="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 cursor-pointer">
            <input type="checkbox" ${d.linkResume ? 'checked' : ''} onchange="CAL_APP.updateDraftField('linkResume', this.checked)" class="w-4 h-4 accent-emerald-600" />
            <span>複校已達可使用標準，儲存時同步恢復為「使用中」</span>
          </label>` : ''}

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onclick="CAL_APP.saveCurrentCalibration(false)" class="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-extrabold">儲存本筆</button>
          ${hasNext ? `<button type="button" onclick="CAL_APP.saveCurrentCalibration(true)" class="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold">儲存並下一台 →</button>` : ''}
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
              <div class="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <div class="flex items-center gap-1.5">
                    <span class="text-xs font-bold text-slate-700">${esc(p.label)}</span>
                    <input type="number" step="any" value="${esc(p.std)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'std', this.value)" onchange="CAL_APP.refreshDraftUI()" class="w-20 border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-right bg-white tabular-nums" />
                    <select onchange="CAL_APP.updatePoint(${idx}, 'unit', this.value)" class="border border-slate-300 rounded-lg px-1.5 py-1 text-xs font-bold bg-white">
                      <option value="g" ${p.unit === 'g' ? 'selected' : ''}>g</option>
                      <option value="kg" ${p.unit === 'kg' ? 'selected' : ''}>kg</option>
                    </select>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button type="button" onclick="CAL_APP.copyScaleM1(${idx})" class="px-2 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-bold">⚡ 帶入 2、3 次</button>
                    <button type="button" onclick="CAL_APP.resetScaleRow(${idx})" title="重設為標準值" class="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-500 text-[11px] font-bold">↺</button>
                    <span id="ptDiff-${idx}" class="text-xs font-bold tabular-nums text-slate-600">器差：${p.diff !== null ? EXP.formatNum(p.diff) : '-'}</span>
                    <span id="ptRes-${idx}" class="px-2 py-0.5 rounded-full text-[11px] font-extrabold ${rCls}">${p.result || '-'}</span>
                    ${d.points.length > 1 ? `<button type="button" onclick="CAL_APP.removeDraftPoint(${idx})" class="text-slate-400 hover:text-rose-600 text-xs px-1">✕</button>` : ''}
                  </div>
                </div>
                <div class="grid grid-cols-3 gap-2">
                  <input type="number" step="any" value="${esc(p.m1)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'm1', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="1.測定值" class="ui-input text-center tabular-nums" />
                  <input type="number" step="any" value="${esc(p.m2)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'm2', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="2.測定值" class="ui-input text-center tabular-nums" />
                  <input type="number" step="any" value="${esc(p.m3)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'm3', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="3.測定值" class="ui-input text-center tabular-nums" />
                </div>
              </div>`;
          }).join('')}
        </div>`;
    }

    if (d.formType === 'cooler') {
      const internalStaff = getInternalStaff();
      return ['左', '右'].map(probe => {
        const idxs = d.points.map((p, i) => p.probe === probe ? i : -1).filter(i => i >= 0);
        const first = d.points[idxs[0]];
        const isFault = first && first.fault;
        return `
          <div class="p-3 rounded-xl border ${isFault ? 'border-orange-300 bg-orange-50/50' : 'border-slate-200 bg-slate-50/50'} space-y-2.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded-md bg-slate-800 text-white text-xs font-bold">${probe}側探針</span>
                <select onchange="CAL_APP.setCoolerProbeCalibrator('${probe}', this.value)" class="border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold bg-white">
                  <option value="">選擇校驗者</option>
                  ${internalStaff.map(p => `<option value="${esc(p.name)}" ${first && first.calibrator === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                </select>
              </div>
              <label class="flex items-center gap-1.5 text-xs font-bold text-orange-800 cursor-pointer">
                <input type="checkbox" ${isFault ? 'checked' : ''} onchange="CAL_APP.toggleCoolerProbeFault('${probe}', this.checked)" class="w-4 h-4 accent-orange-600" />
                探針故障 (×)
              </label>
            </div>
            ${isFault ? '<div class="text-xs text-orange-700 font-semibold">已標記為故障（若另一側合格仍維持使用中，並自動備註「已通知廠務維修」）</div>' : `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                ${idxs.map(idx => {
                  const p = d.points[idx];
                  const rCls = p.result === '不合格' ? 'bg-rose-100 text-rose-700' : (p.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400');
                  return `
                    <div class="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                      <div class="flex items-center justify-between text-xs font-bold">
                        <span class="text-slate-700">${esc(p.label)}</span>
                        <span id="ptRes-${idx}" class="px-2 py-0.5 rounded-full text-[11px] ${rCls}">${p.diff !== null ? '差 ' + EXP.formatNum(p.diff) + '℃｜' : ''}${p.result || '-'}</span>
                      </div>
                      <div class="grid grid-cols-2 gap-2">
                        <input type="number" step="any" value="${esc(p.std)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'std', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="標準值(℃)" class="ui-input tabular-nums" />
                        <input type="number" step="any" value="${esc(p.meas)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'meas', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="測定值(℃)" class="ui-input tabular-nums" />
                      </div>
                    </div>`;
                }).join('')}
              </div>`}
          </div>`;
      }).join('');
    }

    const measPh = d.formType === 'cold_room' ? '面板值' : '測定值';
    return `
      <div class="space-y-2">
        ${d.points.map((p, idx) => {
          const rCls = p.result === '不合格' ? 'bg-rose-100 text-rose-700' : (p.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400');
          return `
            <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center gap-2">
              <div class="flex items-center gap-1.5 sm:w-44 shrink-0">
                <input type="text" value="${esc(p.label)}" oninput="CAL_APP.updatePoint(${idx}, 'label', this.value)" class="w-28 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold bg-white" />
                ${d.formType === 'brix_salt' ? `
                  <select onchange="CAL_APP.updatePoint(${idx}, 'unit', this.value)" class="border border-slate-200 rounded-lg px-1 py-1 text-[11px] font-bold bg-white">
                    <option value="%" ${p.unit === '%' ? 'selected' : ''}>%</option>
                    <option value="%糖度" ${p.unit === '%糖度' ? 'selected' : ''}>%糖度</option>
                    <option value="%鹽度" ${p.unit === '%鹽度' ? 'selected' : ''}>%鹽度</option>
                  </select>` : `<span class="text-xs font-bold text-slate-500">${esc(p.unit)}</span>`}
              </div>
              <div class="grid grid-cols-2 gap-2 flex-1">
                <input type="number" step="any" value="${esc(p.std)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'std', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="標準值(${esc(p.unit)})" class="ui-input tabular-nums" />
                <input type="number" step="any" value="${esc(p.meas)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'meas', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="${measPh}(${esc(p.unit)})" class="ui-input tabular-nums" />
              </div>
              <div class="flex items-center justify-between sm:justify-end gap-2 sm:w-32 shrink-0">
                <span id="ptDiff-${idx}" class="text-xs font-bold tabular-nums text-slate-600">${p.diff !== null ? EXP.formatNum(p.diff) : '-'}</span>
                <span id="ptRes-${idx}" class="px-2 py-0.5 rounded-full text-[11px] font-extrabold ${rCls}">${p.result || '-'}</span>
                ${d.points.length > 1 ? `<button type="button" onclick="CAL_APP.removeDraftPoint(${idx})" class="text-slate-400 hover:text-rose-600 text-xs">✕</button>` : ''}
              </div>
            </div>`;
        }).join('')}
      </div>`;
  }

  // ==================== 分頁 3：儀器管理（量規/設備選項完全分離 ＋ 多選區域 ＋ 批次同時編輯） ====================
  function renderInstrumentsTab(latestMap) {
    const q = state.instSearch.trim().toLowerCase();
    const curGroup = state.instSubTab === 'equipment' ? 'equipment' : 'instrument';
    const groupPool = state.instruments.filter(i => i.masterGroup === curGroup);
    const locations = getAllLocations(groupPool);
    const groupCategories = FORM_TYPES.filter(t => t.masterGroup === curGroup);

    const filtered = groupPool.filter(i => {
      if (state.instCategoryFilter !== 'ALL' && i.formType !== state.instCategoryFilter) return false;
      if (Array.isArray(state.instLocations) && state.instLocations.length > 0 && !state.instLocations.includes(i.location || '未設地點')) return false;
      if (state.instStatusFilter !== 'ALL') {
        if (state.instStatusFilter === '免校') { if (i.cycle !== '免校') return false; }
        else if (i.status !== state.instStatusFilter) return false;
      }
      if (state.instScopeFilter === 'standard' && !i.isStandard) return false;
      else if (state.instScopeFilter === 'general' && i.isStandard) return false;
      else if (state.instScopeFilter === 'verified' && i.scope !== '驗證範圍內') return false;
      else if (state.instScopeFilter === 'mixue' && i.scope === '驗證範圍內') return false;
      if (q) {
        const hay = [i.code, i.name, i.location, i.brandModel, i.note, ...(i.previousCodes || [])].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const selectedUids = Object.keys(state.selectedInstUids).filter(k => state.selectedInstUids[k]);
    const allFilteredChecked = filtered.length > 0 && filtered.every(i => state.selectedInstUids[i.uid]);

    return `
      <div class="flex items-center justify-between flex-wrap gap-2">
        <div class="inline-flex p-1 bg-slate-200/70 rounded-xl">
          <button onclick="CAL_APP.setInstSubTab('instrument')" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${state.instSubTab === 'instrument' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}">量規儀器 (${state.instruments.filter(i => i.masterGroup === 'instrument').length})</button>
          <button onclick="CAL_APP.setInstSubTab('equipment')" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${state.instSubTab === 'equipment' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}">生產設備 (${state.instruments.filter(i => i.masterGroup === 'equipment').length})</button>
          <button onclick="CAL_APP.setInstSubTab('audit')" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${state.instSubTab === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}">異動日誌</button>
        </div>
        <button onclick="CAL_APP.openNewInstrumentModal()" class="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold">＋ 新增設備</button>
      </div>

      ${state.instSubTab === 'audit' ? renderAuditLogsList() : `
        <section class="card-surface p-4 space-y-3">
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input type="text" value="${esc(state.instSearch)}" oninput="CAL_APP.setStateField('instSearch', this.value)" placeholder="搜尋編號 / 名稱..." class="col-span-2 sm:col-span-1 ui-input" />
            <select onchange="CAL_APP.setStateField('instCategoryFilter', this.value)" class="ui-select">
              <option value="ALL">全部${curGroup === 'equipment' ? '設備' : '儀器'}類別</option>
              ${groupCategories.map(t => `<option value="${t.id}" ${state.instCategoryFilter === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
            </select>
            ${renderMultiLocDropdown('inst', locations, state.instLocations, '')}
            <select onchange="CAL_APP.setStateField('instStatusFilter', this.value)" class="ui-select">
              <option value="ALL">全部狀態</option>
              <option value="使用中" ${state.instStatusFilter === '使用中' ? 'selected' : ''}>使用中</option>
              <option value="暫停使用" ${state.instStatusFilter === '暫停使用' ? 'selected' : ''}>暫停使用</option>
              <option value="報廢" ${state.instStatusFilter === '報廢' ? 'selected' : ''}>報廢</option>
              <option value="免校" ${state.instStatusFilter === '免校' ? 'selected' : ''}>免校</option>
            </select>
            <select onchange="CAL_APP.setStateField('instScopeFilter', this.value)" class="ui-select">
              <option value="ALL">全部件別／範圍</option>
              ${curGroup === 'instrument' ? `
                <option value="general" ${state.instScopeFilter === 'general' ? 'selected' : ''}>僅一般件</option>
                <option value="standard" ${state.instScopeFilter === 'standard' ? 'selected' : ''}>僅標準件</option>
                <option value="verified" ${state.instScopeFilter === 'verified' ? 'selected' : ''}>僅驗證範圍內</option>
                <option value="mixue" ${state.instScopeFilter === 'mixue' ? 'selected' : ''}>僅米血區</option>
              ` : `
                <option value="verified" ${state.instScopeFilter === 'verified' ? 'selected' : ''}>僅驗證範圍內</option>
                <option value="mixue" ${state.instScopeFilter === 'mixue' ? 'selected' : ''}>非驗證範圍</option>
              `}
            </select>
          </div>

          <!-- 批次同時編輯操作列 -->
          <div class="flex items-center justify-between flex-wrap gap-2">
            <div class="text-xs text-slate-400 font-semibold">共 ${filtered.length} 台（勾選多台可批次編輯，點任一列查看履歷）</div>
            ${selectedUids.length ? `
              <div class="flex items-center gap-2 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-xl text-xs animate-fade">
                <span class="font-extrabold text-teal-900">已勾選 ${selectedUids.length} 台</span>
                <button onclick="CAL_APP.openBatchEditModal()" class="px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-extrabold">✏️ 批次同時編輯</button>
                <button onclick="CAL_APP.clearInstSelection()" class="text-slate-500 hover:text-slate-800 font-bold">取消</button>
              </div>` : ''}
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-slate-200 text-slate-500">
                  <th class="py-2 px-2 w-8"><input type="checkbox" ${allFilteredChecked ? 'checked' : ''} onchange="CAL_APP.toggleAllInstCheck(this.checked)" class="w-4 h-4 accent-teal-700" title="全選目前篩選結果" /></th>
                  <th class="py-2 px-2">編號</th>
                  <th class="py-2 px-2">名稱 / 允收</th>
                  <th class="py-2 px-2">地點 / 週期</th>
                  <th class="py-2 px-2">狀態</th>
                  <th class="py-2 px-2">最近校正 / 下次</th>
                  <th class="py-2 px-2 text-right">操作</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${filtered.map(inst => {
                  const lat = latestMap[inst.uid];
                  const due = getInstrumentDueInfo(inst, latestMap);
                  const stCls = inst.status === '使用中' ? 'bg-emerald-50 text-emerald-700' : (inst.status === '報廢' ? 'bg-slate-100 text-slate-500' : 'bg-orange-50 text-orange-700');
                  const checked = Boolean(state.selectedInstUids[inst.uid]);
                  return `
                    <tr class="hover:bg-slate-50 cursor-pointer ${checked ? 'bg-teal-50/40' : ''}" onclick="CAL_APP.openDetail('${inst.uid}')">
                      <td class="py-2.5 px-2" onclick="event.stopPropagation()">
                        <input type="checkbox" ${checked ? 'checked' : ''} onchange="CAL_APP.toggleInstCheck('${inst.uid}', this.checked)" class="w-4 h-4 accent-teal-700" />
                      </td>
                      <td class="py-2.5 px-2">
                        <div class="font-bold text-slate-900">${inst.isStandard ? '⭐ ' : ''}${esc(inst.code)}</div>
                        <div class="text-[10px] text-slate-400">${inst.labelSize === '30x20' ? '30×20' : '50×30'}${inst.scope !== '驗證範圍內' ? '・米血' : ''}</div>
                      </td>
                      <td class="py-2.5 px-2">
                        <div class="font-semibold text-slate-800">${esc(inst.name)}</div>
                        <div class="text-[11px] text-slate-400">${esc(inst.toleranceText || '-')}</div>
                      </td>
                      <td class="py-2.5 px-2">
                        <div class="text-slate-700">${esc(inst.location || '-')}</div>
                        <div class="text-[11px] text-slate-400">${esc(inst.cycle)}</div>
                      </td>
                      <td class="py-2.5 px-2"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${stCls}">${esc(inst.status)}</span></td>
                      <td class="py-2.5 px-2 tabular-nums">
                        ${lat ? `<div class="${lat.result === '合格' ? 'text-slate-700' : 'text-rose-600 font-bold'}">${fmtROC(lat.date)} (${esc(lat.result)})</div>` : '<div class="text-slate-400">-</div>'}
                        ${due.nextDate ? `<div class="text-[11px] ${due.state === 'overdue' ? 'text-rose-600 font-bold' : 'text-slate-400'}">${fmtROC(due.nextDate)}</div>` : ''}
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
        <div class="divide-y divide-slate-100">
          ${state.auditLogs.length ? state.auditLogs.slice(0, 120).map(l => `
            <div class="py-2.5 flex items-start justify-between gap-3 text-xs">
              <div>
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">${esc(l.action)}</span>
                  <span class="font-bold text-slate-900">${esc(l.code)}</span>
                  <span class="text-slate-400">${esc(l.operator || '-')}</span>
                </div>
                <div class="text-slate-600 mt-0.5">${esc(l.detail)}</div>
              </div>
              <div class="text-[11px] text-slate-400 tabular-nums shrink-0">${esc((l.timestamp || '').replace('T', ' ').slice(0, 16))}</div>
            </div>`).join('') : '<div class="text-xs text-slate-400 py-6 text-center">尚無異動日誌</div>'}
        </div>
      </section>`;
  }

  // ==================== 分頁 4：簽核與匯出（拆 3 個清爽子頁籤） ====================
  function renderExportTab(latestMap) {
    const subTabs = [
      ['sign', '✍️ 待簽核審核'],
      ['report', '📄 PDF / XLSX 報表'],
      ['label', '🏷️ 精臣雲標籤']
    ];
    return `
      <div class="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 rounded-2xl">
        ${subTabs.map(([id, lbl]) => `
          <button onclick="CAL_APP.openExportSubTab('${id}')" class="py-2 px-2 rounded-xl text-xs font-extrabold transition ${state.exportSubTab === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}">${lbl}</button>
        `).join('')}
      </div>
      ${state.exportSubTab === 'sign' ? renderSignSubTab() : ''}
      ${state.exportSubTab === 'report' ? renderReportSubTab() : ''}
      ${state.exportSubTab === 'label' ? renderLabelSubTab(latestMap) : ''}`;
  }

  function renderSignSubTab() {
    const instMap = Object.fromEntries(state.instruments.map(i => [i.uid, i]));
    const distinctDates = [...new Set(state.calibrations.map(c => c.date).filter(Boolean))].sort().reverse();
    const signList = getFilteredSignList();
    const selectedCount = Object.keys(state.selectedSignIds).filter(k => state.selectedSignIds[k]).length;
    const confirmers = getConfirmers();
    const supervisors = getSupervisors();

    return `
      <section class="card-surface p-4 space-y-3">
        <!-- 下拉式篩選 -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label class="ui-label">簽核狀態</label>
            <select onchange="CAL_APP.setSignFilter(this.value)" class="ui-select">
              <option value="unconfirmed" ${state.signFilter === 'unconfirmed' ? 'selected' : ''}>待確認者（檢查員）簽核</option>
              <option value="unapproved" ${state.signFilter === 'unapproved' ? 'selected' : ''}>待主管核准</option>
              <option value="wrongApprover" ${state.signFilter === 'wrongApprover' ? 'selected' : ''}>🔄 主管非「${esc(state.signApprover)}」（方便改簽）</option>
              <option value="all" ${state.signFilter === 'all' ? 'selected' : ''}>全部校正紀錄</option>
            </select>
          </div>
          <div>
            <label class="ui-label">依設備分類</label>
            <select onchange="CAL_APP.setStateField('signCategoryFilter', this.value)" class="ui-select">
              <option value="ALL">全部分類</option>
              ${FORM_TYPES.map(t => `<option value="${t.id}" ${state.signCategoryFilter === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="ui-label">依校正日期</label>
            <select onchange="CAL_APP.setStateField('signDateFilter', this.value)" class="ui-select tabular-nums">
              <option value="ALL">全部日期</option>
              ${distinctDates.map(dt => `<option value="${dt}" ${state.signDateFilter === dt ? 'selected' : ''}>${fmtROC(dt)} (${dt})</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- 簽核人下拉 ＋ 批次簽核操作列 -->
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="flex items-end gap-2">
            <div class="flex-1">
              <label class="ui-label">確認者（檢查員）</label>
              <select onchange="CAL_APP.setStateField('signConfirmer', this.value)" class="ui-select">
                ${confirmers.map(p => `<option value="${esc(p.name)}" ${state.signConfirmer === p.name ? 'selected' : ''}>${esc(p.name)}（${esc(p.role)}）${state.signatures[p.name] ? ' ✓有章' : ''}</option>`).join('')}
              </select>
            </div>
            <button onclick="CAL_APP.runBatchSign('confirm')" class="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold shrink-0">批次確認 (${selectedCount})</button>
          </div>
          <div class="flex items-end gap-2">
            <div class="flex-1">
              <label class="ui-label">核准主管</label>
              <select onchange="CAL_APP.setStateField('signApprover', this.value)" class="ui-select">
                ${supervisors.map(p => `<option value="${esc(p.name)}" ${state.signApprover === p.name ? 'selected' : ''}>${esc(p.name)}（${esc(p.role)}）${state.signatures[p.name] ? ' ✓有章' : ''}</option>`).join('')}
              </select>
            </div>
            <button onclick="CAL_APP.runBatchSign('approve')" class="px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold shrink-0">主管核准 (${selectedCount})</button>
          </div>
        </div>

        <div class="flex items-center justify-between flex-wrap gap-2 text-xs">
          <div class="flex items-center gap-2 flex-wrap">
            <button onclick="CAL_APP.toggleSelectAllSign(true)" class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-bold">全選 (${Math.min(signList.length, 300)})</button>
            <button onclick="CAL_APP.toggleSelectAllSign(false)" class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-bold">取消全選</button>
            ${selectedCount ? `<button onclick="CAL_APP.runClearSign('approve')" class="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-bold">清除已選主管簽核</button>` : ''}
          </div>
          <span class="text-slate-400">符合 ${signList.length} 筆</span>
        </div>

        <div class="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
          ${signList.slice(0, 300).map(c => {
            const inst = instMap[c.uid];
            const checked = Boolean(state.selectedSignIds[c.id]);
            const rCls = c.result === '合格' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700';
            return `
              <label class="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-slate-50 cursor-pointer text-xs">
                <div class="flex items-center gap-2.5 min-w-0">
                  <input type="checkbox" ${checked ? 'checked' : ''} onchange="CAL_APP.toggleSignId('${c.id}', this.checked)" class="w-4 h-4 accent-teal-700 shrink-0" />
                  <div class="min-w-0">
                    <div class="font-bold text-slate-900 truncate">${esc(c.code)} ${inst ? esc(inst.name) : ''} <span class="font-normal text-slate-400">${fmtROC(c.date)}</span></div>
                    <div class="text-[11px] text-slate-500 truncate">校驗：${esc((c.calibrators || []).join('/'))}｜確認：${esc(c.confirmedBy || '未簽')}｜主管：${esc(c.approvedBy || '未簽')}</div>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${rCls}">${esc(c.result)}</span>
              </label>`;
          }).join('') || '<div class="text-xs text-slate-400 py-8 text-center">沒有待簽核紀錄</div>'}
        </div>
      </section>`;
  }

  function renderReportSubTab() {
    const targets = getSelectedExportInstruments();
    return `
      <section class="card-surface p-4 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="ui-label">匯出範圍預設</label>
            <select onchange="CAL_APP.applyExportPreset(this.value)" class="ui-select">
              <option value="verified" ${state.exportPreset === 'verified' ? 'selected' : ''}>✅ 僅驗證範圍內（自動排除米血）</option>
              <option value="all" ${state.exportPreset === 'all' ? 'selected' : ''}>全廠全部設備</option>
              <option value="mixue" ${state.exportPreset === 'mixue' ? 'selected' : ''}>僅米血區</option>
              <option value="standard" ${state.exportPreset === 'standard' ? 'selected' : ''}>僅標準件與外校砝碼</option>
              <option value="single" ${state.exportPreset === 'single' ? 'selected' : ''}>單一指定儀器履歷</option>
              <option value="custom" ${state.exportPreset === 'custom' ? 'selected' : ''}>自訂勾選分類</option>
            </select>
          </div>
          <div>
            <label class="ui-label">日期顯示格式</label>
            <select onchange="CAL_APP.setStateField('exportDateMode', this.value)" class="ui-select">
              <option value="roc" ${state.exportDateMode === 'roc' ? 'selected' : ''}>民國年（例：115/8/31）</option>
              <option value="ad" ${state.exportDateMode === 'ad' ? 'selected' : ''}>西元年（例：2026/08/31）</option>
            </select>
          </div>
        </div>

        ${state.exportPreset === 'single' ? `
          <div>
            <label class="ui-label">選擇指定儀器</label>
            <select onchange="CAL_APP.setStateField('exportSingleUid', this.value)" class="ui-select">
              ${state.instruments.map(i => `<option value="${i.uid}" ${state.exportSingleUid === i.uid ? 'selected' : ''}>${esc(i.code)}｜${esc(i.name)}（${esc(i.location || '-')}）</option>`).join('')}
            </select>
          </div>` : `
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            ${FORM_TYPES.map(t => `
              <label class="flex items-center gap-1.5 font-semibold cursor-pointer">
                <input type="checkbox" ${state.exportCats[t.id] ? 'checked' : ''} onchange="CAL_APP.toggleExportCat('${t.id}')" class="accent-teal-700" />
                <span>${t.label} (${state.instruments.filter(i => i.formType === t.id).length})</span>
              </label>`).join('')}
          </div>`}

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div class="space-y-1.5 p-3 rounded-xl border border-slate-200">
            <div class="font-bold text-slate-700 mb-1">匯出選項</div>
            <label class="flex items-center gap-1.5"><input type="checkbox" ${state.exportIncludeLists ? 'checked' : ''} onchange="CAL_APP.setStateField('exportIncludeLists', this.checked)" class="accent-teal-700" /> 一覽表 (P-006-02-B)</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" ${state.exportIncludeResumes ? 'checked' : ''} onchange="CAL_APP.setStateField('exportIncludeResumes', this.checked)" class="accent-teal-700" /> 各儀器履歷表 (P-006-03-B)</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" ${state.exportIncludeSignatures ? 'checked' : ''} onchange="CAL_APP.setStateField('exportIncludeSignatures', this.checked)" class="accent-teal-700" /> 套印電子簽名／印章</label>
          </div>
          <div class="space-y-2 p-3 rounded-xl border border-slate-200">
            <div class="font-bold text-slate-700">校正日期區間（選填）</div>
            <div class="grid grid-cols-2 gap-2">
              <input type="date" value="${esc(state.exportDateFrom)}" onchange="CAL_APP.setStateField('exportDateFrom', this.value)" class="ui-input" />
              <input type="date" value="${esc(state.exportDateTo)}" onchange="CAL_APP.setStateField('exportDateTo', this.value)" class="ui-input" />
            </div>
            <div class="text-[11px] font-bold text-teal-700">預計匯出：${targets.length} 台設備</div>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2">
          <button onclick="CAL_APP.runPrintPdf()" class="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold">🖨️ 匯出 PDF ／ 列印</button>
          <button onclick="CAL_APP.runDownloadXlsx()" class="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold">📊 下載正式 XLSX</button>
        </div>
      </section>`;
  }

  function renderLabelSubTab(latestMap) {
    const distinctDates = [...new Set(state.calibrations.map(c => c.date).filter(Boolean))].sort().reverse();
    if (!state.labelSelectedDate && distinctDates.length) state.labelSelectedDate = distinctDates[0];
    const locations = getAllLocations();
    const targets = getNiimbotTargetInstruments(latestMap);
    const bigCount = targets.filter(i => (i.labelSize || '50x30') === '50x30').length;
    const smallCount = targets.filter(i => i.labelSize === '30x20').length;

    return `
      <section class="card-surface p-4 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="ui-label">匯出標籤對象</label>
            <select onchange="CAL_APP.setStateField('labelBatchMode', this.value)" class="ui-select">
              <option value="latestDate" ${state.labelBatchMode === 'latestDate' ? 'selected' : ''}>依校正日期批次匯出</option>
              <option value="location" ${state.labelBatchMode === 'location' ? 'selected' : ''}>依使用地點（區域）</option>
              <option value="active" ${state.labelBatchMode === 'active' ? 'selected' : ''}>全部使用中應校設備</option>
              <option value="all" ${state.labelBatchMode === 'all' ? 'selected' : ''}>全部設備</option>
            </select>
          </div>
          ${state.labelBatchMode === 'latestDate' ? `
            <div>
              <label class="ui-label">選擇校正日期批次</label>
              <select onchange="CAL_APP.setStateField('labelSelectedDate', this.value)" class="ui-select tabular-nums">
                ${distinctDates.map(dt => `<option value="${dt}" ${state.labelSelectedDate === dt ? 'selected' : ''}>${fmtROC(dt)} (${dt})</option>`).join('')}
              </select>
            </div>` : (state.labelBatchMode === 'location' ? `
            <div>
              <label class="ui-label">選擇區域</label>
              <select onchange="CAL_APP.setStateField('labelLocation', this.value)" class="ui-select">
                <option value="ALL">全部區域</option>
                ${locations.map(l => `<option value="${esc(l)}" ${state.labelLocation === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}
              </select>
            </div>` : '<div></div>')}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div class="text-xs font-extrabold text-slate-800">大標籤 50×30mm（共 ${bigCount} 張｜含 QR 網址欄）</div>
            <div class="text-[11px] text-slate-500">適用：磅秤、米血磅秤、冷卻機、冷凍藏庫、砝碼</div>
            <button onclick="CAL_APP.runDownloadNiimbot('50x30')" class="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold">⬇️ 下載大標籤 50×30mm (.xlsx)</button>
          </div>
          <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div class="text-xs font-extrabold text-slate-800">小標籤 30×20mm（共 ${smallCount} 張｜純文字）</div>
            <div class="text-[11px] text-slate-500">適用：糖鹽度計、溫度計、溫濕度計</div>
            <button onclick="CAL_APP.runDownloadNiimbot('30x20')" class="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold">⬇️ 下載小標籤 30×20mm (.xlsx)</button>
          </div>
        </div>
      </section>`;
  }

  // ==================== 分頁 5：設定（人員職稱表 / 簽名檔 / 公司連線 / LINE WORKS） ====================
  function renderSettingsTab() {
    const profiles = getStaffProfiles();
    const internalStaff = getInternalStaff();
    const lw = state.settings.lineWorks || {};

    return `
      <!-- 1. 人員與職稱管理 -->
      <section class="card-surface p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-extrabold text-slate-900">👥 人員與角色管理</h2>
          <span class="text-[11px] text-slate-400">決定各下拉選單出現的人員</span>
        </div>
        <div class="divide-y divide-slate-100 border border-slate-100 rounded-xl">
          ${profiles.map((p, idx) => `
            <div class="px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span class="font-bold text-slate-900">${esc(p.name)}</span>
              <div class="flex items-center gap-2">
                <select onchange="CAL_APP.updateStaffRole(${idx}, this.value)" class="border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold bg-slate-50">
                  ${ROLE_OPTIONS.map(r => `<option value="${r}" ${p.role === r ? 'selected' : ''}>${r}</option>`).join('')}
                </select>
                <button onclick="CAL_APP.removeStaffProfile(${idx})" class="text-slate-400 hover:text-rose-600 px-1">✕</button>
              </div>
            </div>`).join('')}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="newStaffName" type="text" placeholder="新增人員姓名" class="ui-input" />
          <select id="newStaffRole" class="ui-select">
            ${ROLE_OPTIONS.map(r => `<option value="${r}">${r}</option>`).join('')}
          </select>
          <button onclick="CAL_APP.addStaffProfile()" class="py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold">＋ 新增人員</button>
        </div>
      </section>

      <!-- 2. 簽名檔（手寫 ＋ 電子印章，可下拉選擇幫哪位人員建立） -->
      <section class="card-surface p-4 space-y-3">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <h2 class="text-sm font-extrabold text-slate-900">✍️ 簽名檔與電子印章設定</h2>
          <div class="flex items-center gap-2">
            <span class="text-xs text-slate-500 font-bold">設定對象：</span>
            <select onchange="CAL_APP.setStateField('sigTargetUser', this.value)" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold bg-slate-50">
              ${internalStaff.map(p => `<option value="${esc(p.name)}" ${state.sigTargetUser === p.name ? 'selected' : ''}>${esc(p.name)}（${esc(p.role)}）</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="font-bold text-slate-700">手寫簽名板</span>
              <button onclick="CAL_APP.clearSigCanvas()" class="text-slate-500 hover:text-rose-600 font-bold">清除</button>
            </div>
            <canvas id="sigCanvas" width="480" height="130" class="w-full h-28 bg-white border border-slate-300 rounded-xl cursor-crosshair touch-none"></canvas>
            <button onclick="CAL_APP.saveHandwrittenSig()" class="w-full py-2 rounded-xl bg-teal-700 text-white text-xs font-extrabold">儲存「${esc(state.sigTargetUser)}」手寫簽名</button>
          </div>

          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-2">
            <div class="space-y-2">
              <div class="text-xs font-bold text-slate-700">自動產生電子印章</div>
              <select id="stampStyleSelect" class="ui-select">
                <option value="rect">紅框長方職名章</option>
                <option value="oval">紅框橢圓審核章</option>
              </select>
              <button onclick="CAL_APP.generateAndSaveStamp()" class="w-full py-2 rounded-xl bg-rose-700 text-white text-xs font-extrabold">🔴 產生「${esc(state.sigTargetUser)}」電子印章</button>
            </div>
            <div class="pt-2 border-t border-slate-200 flex items-center gap-2 flex-wrap">
              ${Object.keys(state.signatures).length ? Object.entries(state.signatures).map(([n, url]) => `
                <div class="px-2 py-1 rounded-lg bg-white border border-slate-200 flex items-center gap-1.5">
                  <span class="text-[11px] font-bold text-slate-600">${esc(n)}</span>
                  <img src="${url}" class="h-6 max-w-[60px] object-contain" />
                </div>`).join('') : '<span class="text-xs text-slate-400">尚未建立簽名檔</span>'}
            </div>
          </div>
        </div>
      </section>

      <!-- 3. 公司試算表連線 & LINE WORKS（收整潔卡片） -->
      <section class="card-surface p-4 space-y-3">
        <h2 class="text-sm font-extrabold text-slate-900">☁️ 公司 Google 試算表連線</h2>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div class="sm:col-span-2">
            <label class="ui-label">GAS Web App 網址 (/exec)</label>
            <input id="gasUrlInput" type="url" value="${esc(state.gasUrl)}" class="ui-input" />
          </div>
          <div>
            <label class="ui-label">廠內共用暗號</label>
            <input id="accessKeyInput" type="password" value="${esc(state.accessKey)}" class="ui-input" />
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button onclick="CAL_APP.saveCloudConnection()" class="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-extrabold">儲存並測試連線</button>
          ${state.gasUrl ? `<button onclick="CAL_APP.pushSeedToCloud()" class="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">🚀 匯入 96 台初始資料</button>` : ''}
        </div>
      </section>

      <section class="card-surface p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-extrabold text-slate-900">🔔 LINE WORKS 到期提醒（預留架構）</h2>
          <label class="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input id="lwEnabledInput" type="checkbox" ${lw.enabled ? 'checked' : ''} class="accent-teal-700" /> 啟用
          </label>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div class="sm:col-span-2"><label class="ui-label">Webhook URL</label><input id="lwUrlInput" type="url" value="${esc(lw.webhookUrl || '')}" class="ui-input" /></div>
          <div><label class="ui-label">一般提前(天)</label><input id="lwDaysInput" type="number" value="${Number(lw.remindDays || 30)}" class="ui-input" /></div>
          <div><label class="ui-label">標準件提前(天)</label><input id="lwStdDaysInput" type="number" value="${Number(lw.stdRemindDays || 45)}" class="ui-input" /></div>
        </div>
        <div class="flex items-center gap-2">
          <button onclick="CAL_APP.saveLineWorksConfig()" class="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold">儲存設定</button>
          <button onclick="CAL_APP.testLineWorks()" class="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold">測試推播</button>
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
              <h3 class="text-lg font-black text-slate-900">${inst.isStandard ? '⭐ ' : ''}${esc(inst.code)}</h3>
              <span class="text-sm font-bold text-slate-600">${esc(inst.name)}</span>
              <span class="px-2 py-0.5 rounded-full text-xs font-bold ${inst.status === '使用中' ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-50 text-orange-700'}">${esc(inst.status)}</span>
            </div>
            ${inst.previousCodes && inst.previousCodes.length ? `<div class="text-xs font-bold text-indigo-700 mt-0.5">曾用編號：${esc(inst.previousCodes.join(' → '))}</div>` : ''}
          </div>
          <button onclick="CAL_APP.closeModal()" class="text-slate-400 hover:text-slate-700 text-xl px-2">✕</button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 py-3 text-xs">
          <div class="sm:col-span-2 grid grid-cols-2 gap-y-1.5 gap-x-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div><span class="text-slate-400">地點：</span><b>${esc(inst.location || '-')}</b></div>
            <div><span class="text-slate-400">單位：</span><b>${esc(inst.department || '-')}</b></div>
            <div><span class="text-slate-400">週期：</span><b>${esc(inst.cycle)}</b></div>
            <div><span class="text-slate-400">到期：</span><b>${due.nextDate ? fmtROC(due.nextDate) : due.label}</b></div>
            <div><span class="text-slate-400">允收：</span><b>${esc(inst.toleranceText || '-')} (${inst.toleranceInclusive ? '≤' : '<'})</b></div>
            <div><span class="text-slate-400">標籤：</span><b>${inst.labelSize === '30x20' ? '小 30×20' : '大 50×30'}${inst.useQr ? '+QR' : ''}</b></div>
            <div><span class="text-slate-400">範圍：</span><b>${esc(inst.scope)}</b></div>
            <div><span class="text-slate-400">廠牌：</span><b>${esc(inst.brandModel || '-')}</b></div>
            <div class="col-span-2"><span class="text-slate-400">備註：</span>${esc(inst.note || '-')}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col items-center justify-center">
            <div id="detailQrBox" class="bg-white p-1.5 rounded-lg border border-slate-200"></div>
            <div class="text-[10px] text-slate-400 mt-1.5 font-bold">${inst.useQr ? '50×30 大標 QR' : '30×20 純文字小標'}</div>
          </div>
        </div>

        <div class="flex items-center gap-1.5 flex-wrap pb-3 border-b border-slate-200">
          <button onclick="CAL_APP.closeModal(); CAL_APP.startCalibrate('${inst.uid}')" class="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-extrabold">📝 ${inst.status === '暫停使用' ? '維修複校' : '新增校正'}</button>
          <button onclick="CAL_APP.openEditInstrumentModal('${inst.uid}')" class="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold">編輯</button>
          <button onclick="CAL_APP.openChangeCodeModal('${inst.uid}')" class="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-bold">變更編號</button>
          <button onclick="CAL_APP.openStatusModal('${inst.uid}')" class="px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs font-bold">暫停/報廢</button>
          <button onclick="CAL_APP.printSingleResume('${inst.uid}')" class="px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-bold">🖨️ PDF 履歷</button>
        </div>

        <div class="pt-3 space-y-2 max-h-64 overflow-y-auto">
          <div class="text-xs font-bold text-slate-600">歷史校正紀錄（${recs.length} 筆）</div>
          ${recs.length ? recs.map(r => `
            <div class="p-2.5 rounded-xl border border-slate-200 text-xs space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-slate-900">${fmtROC(r.date)}（${esc((r.calibrators || []).join('/'))}）</span>
                <div class="flex items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${r.result === '合格' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}">${esc(r.result)}</span>
                  ${r.reportUrl ? `<a href="${esc(r.reportUrl)}" target="_blank" rel="noopener" class="px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-bold">📄 PDF</a>` : ''}
                  <button onclick="CAL_APP.deleteCalRecord('${r.id}')" class="text-slate-400 hover:text-rose-600">🗑️</button>
                </div>
              </div>
              <div class="text-[11px] text-slate-500">
                ${(r.points || []).map(p => `${esc(p.label)}: ${p.fault ? '故障' : `差 ${EXP.formatNum(p.diff)} (${esc(p.result)})`}`).join(' ｜ ')}
              </div>
              <div class="text-[11px] text-slate-400">
                確認：${esc(r.confirmedBy || '未簽')}｜主管：${esc(r.approvedBy || '未簽')}${r.reportNo ? '｜報告：' + esc(r.reportNo) : ''}${r.note ? '｜' + esc(r.note) : ''}
              </div>
            </div>`).join('') : '<div class="text-xs text-slate-400 text-center py-6">尚無紀錄</div>'}
        </div>`;
    } else if (m.type === 'editInst') {
      const i = m.draft;
      body = `
        <div class="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 class="text-base font-extrabold text-slate-900">${i.uid ? '編輯設備：' + esc(i.code) : '＋ 新增儀器／設備'}</h3>
          <button onclick="CAL_APP.closeModal()" class="text-slate-400 text-xl px-2">✕</button>
        </div>
        <form onsubmit="event.preventDefault(); CAL_APP.submitInstrumentForm();" class="pt-3 space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-2.5">
            <div><label class="ui-label">編號 *</label><input id="fCode" required value="${esc(i.code)}" ${i.uid ? 'readonly' : ''} class="ui-input ${i.uid ? 'bg-slate-100' : ''}" /></div>
            <div><label class="ui-label">名稱 *</label><input id="fName" required value="${esc(i.name)}" class="ui-input" /></div>
            <div><label class="ui-label">主檔歸屬</label>
              <select id="fMasterGroup" class="ui-select">
                <option value="instrument" ${i.masterGroup === 'instrument' ? 'selected' : ''}>量規儀器一覽表</option>
                <option value="equipment" ${i.masterGroup === 'equipment' ? 'selected' : ''}>生產設備一覽表</option>
              </select>
            </div>
            <div><label class="ui-label">表單分類</label>
              <select id="fFormType" onchange="CAL_APP.onFormTypeChangeInModal(this.value)" class="ui-select">
                ${FORM_TYPES.map(t => `<option value="${t.id}" ${i.formType === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
              </select>
            </div>
            <div><label class="ui-label">使用地點</label><input id="fLocation" value="${esc(i.location)}" class="ui-input" /></div>
            <div><label class="ui-label">使用單位</label><input id="fDept" value="${esc(i.department || '生產部')}" class="ui-input" /></div>
            <div><label class="ui-label">校驗週期</label>
              <select id="fCycle" class="ui-select">
                ${['季', '半年', '年', '免校'].map(c => `<option value="${c}" ${i.cycle === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div><label class="ui-label">允收文字 / 數值</label>
              <div class="flex gap-1.5">
                <input id="fTolText" value="${esc(i.toleranceText)}" class="ui-input" />
                <input id="fTolVal" type="number" step="any" value="${esc(i.toleranceValue ?? 2)}" class="ui-input" />
              </div>
            </div>
            <div><label class="ui-label">驗證範圍</label>
              <select id="fScope" class="ui-select">
                <option value="驗證範圍內" ${i.scope === '驗證範圍內' ? 'selected' : ''}>驗證範圍內</option>
                <option value="非驗證範圍(米血)" ${i.scope !== '驗證範圍內' ? 'selected' : ''}>非驗證範圍(米血)</option>
              </select>
            </div>
            <div><label class="ui-label">標籤尺寸</label>
              <select id="fLabelSize" class="ui-select">
                <option value="50x30" ${i.labelSize === '50x30' ? 'selected' : ''}>大標籤 50×30mm</option>
                <option value="30x20" ${i.labelSize === '30x20' ? 'selected' : ''}>小標籤 30×20mm</option>
              </select>
            </div>
            <div><label class="ui-label">廠牌型號</label><input id="fBrand" value="${esc(i.brandModel)}" class="ui-input" /></div>
            <div><label class="ui-label">範圍 / 最小單位</label>
              <div class="flex gap-1.5">
                <input id="fRange" value="${esc(i.range)}" class="ui-input" />
                <input id="fMinUnit" value="${esc(i.minUnit)}" class="ui-input" />
              </div>
            </div>
            <div class="col-span-2"><label class="ui-label">磅秤預設標準值（逗號分隔）</label><input id="fStdVals" value="${esc((i.stdValues || []).join(', '))}" class="ui-input" /></div>
            <div class="col-span-2 flex items-center gap-4 flex-wrap bg-slate-50 p-2.5 rounded-xl">
              <label class="flex items-center gap-1.5 font-bold"><input id="fIsStd" type="checkbox" ${i.isStandard ? 'checked' : ''} class="accent-purple-700" /> 標準件／外校砝碼</label>
              <label class="flex items-center gap-1.5 font-bold"><input id="fUseQr" type="checkbox" ${i.useQr ? 'checked' : ''} class="accent-teal-700" /> 含 QR Code</label>
              <label class="flex items-center gap-1.5 font-bold"><input id="fInclusive" type="checkbox" ${i.toleranceInclusive ? 'checked' : ''} class="accent-teal-700" /> 含邊界允收 (≤)</label>
            </div>
            <div class="col-span-2"><label class="ui-label">備註</label><input id="fNote" value="${esc(i.note)}" class="ui-input" /></div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 font-bold">取消</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-teal-700 text-white font-extrabold">儲存</button>
          </div>
        </form>`;
    } else if (m.type === 'changeCode') {
      const inst = state.instruments.find(i => i.uid === m.uid);
      body = `
        <div class="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 class="text-base font-extrabold text-slate-900">🔀 變更編號：${esc(inst.code)}</h3>
          <button onclick="CAL_APP.closeModal()" class="text-slate-400 text-xl px-2">✕</button>
        </div>
        <form onsubmit="event.preventDefault(); CAL_APP.submitChangeCode();" class="pt-3 space-y-3 text-xs">
          <div><label class="ui-label">新儀器編號 *</label><input id="ccNewCode" required class="ui-input" placeholder="例：2F-P-E-55" /></div>
          <div><label class="ui-label">新使用地點</label><input id="ccNewLoc" value="${esc(inst.location || '')}" class="ui-input" /></div>
          <div><label class="ui-label">異動原因 *</label><input id="ccReason" required class="ui-input" placeholder="例：移區使用" /></div>
          <div class="flex justify-end gap-2">
            <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 font-bold">取消</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-indigo-700 text-white font-extrabold">確認變更</button>
          </div>
        </form>`;
    } else if (m.type === 'status') {
      const inst = state.instruments.find(i => i.uid === m.uid);
      body = `
        <div class="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 class="text-base font-extrabold text-slate-900">⚡ 變更狀態：${esc(inst.code)}</h3>
          <button onclick="CAL_APP.closeModal()" class="text-slate-400 text-xl px-2">✕</button>
        </div>
        <form onsubmit="event.preventDefault(); CAL_APP.submitStatusChange();" class="pt-3 space-y-3 text-xs">
          <div><label class="ui-label">目標狀態</label>
            <select id="stNext" class="ui-select">
              <option value="使用中" ${inst.status === '使用中' ? 'selected' : ''}>使用中</option>
              <option value="暫停使用" ${inst.status === '暫停使用' ? 'selected' : ''}>暫停使用</option>
              <option value="報廢" ${inst.status === '報廢' ? 'selected' : ''}>報廢</option>
            </select>
          </div>
          <div><label class="ui-label">異動原因 *</label><input id="stReason" required class="ui-input" placeholder="例：報廢／送修／恢復" /></div>
          <div class="flex justify-end gap-2">
            <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 font-bold">取消</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-amber-600 text-white font-extrabold">確認更新</button>
          </div>
        </form>`;
    } else if (m.type === 'batchEdit') {
      const uids = m.uids || [];
      const selectedItems = state.instruments.filter(i => uids.includes(i.uid));
      const existingLocs = getAllLocations(state.instruments.filter(i => i.masterGroup === (state.instSubTab === 'equipment' ? 'equipment' : 'instrument'))).filter(l => l !== '未設地點');
      body = `
        <div class="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 class="text-base font-extrabold text-slate-900">✏️ 批次同時編輯（共 ${selectedItems.length} 台）</h3>
          <button onclick="CAL_APP.closeModal()" class="text-slate-400 text-xl px-2">✕</button>
        </div>
        <form onsubmit="event.preventDefault(); CAL_APP.submitBatchEdit();" class="pt-3 space-y-3 text-xs">
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 max-h-20 overflow-y-auto">
            <b>已選設備：</b>${selectedItems.map(x => esc(x.code)).join('、')}
          </div>
          <p class="text-[11px] text-teal-800 font-bold">💡 只需填寫或選擇要統一修改的欄位，保留「不變更」或留空的欄位不會覆蓋原資料。</p>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="ui-label">統一修改「使用地點（區域）」</label>
              <input id="beLocation" list="beLocSuggest" placeholder="留空表示不變更" class="ui-input" />
              <datalist id="beLocSuggest">
                ${existingLocs.map(l => `<option value="${esc(l)}"></option>`).join('')}
              </datalist>
            </div>
            <div>
              <label class="ui-label">統一修改「使用單位」</label>
              <input id="beDept" placeholder="留空表示不變更（如 生產部 / 品保部）" class="ui-input" />
            </div>
            <div>
              <label class="ui-label">統一修改「使用狀況」</label>
              <select id="beStatus" class="ui-select">
                <option value="">（不變更）</option>
                <option value="使用中">使用中</option>
                <option value="暫停使用">暫停使用</option>
                <option value="報廢">報廢</option>
              </select>
            </div>
            <div>
              <label class="ui-label">統一修改「校驗週期」</label>
              <select id="beCycle" class="ui-select">
                <option value="">（不變更）</option>
                <option value="季">季（3個月）</option>
                <option value="半年">半年（6個月）</option>
                <option value="年">年（12個月）</option>
                <option value="免校">免校</option>
              </select>
            </div>
            <div>
              <label class="ui-label">統一修改「驗證範圍」</label>
              <select id="beScope" class="ui-select">
                <option value="">（不變更）</option>
                <option value="驗證範圍內">驗證範圍內</option>
                <option value="非驗證範圍(米血)">非驗證範圍(米血)</option>
              </select>
            </div>
            <div>
              <label class="ui-label">統一修改「精臣雲標籤尺寸」</label>
              <select id="beLabelSize" class="ui-select">
                <option value="">（不變更）</option>
                <option value="50x30">大標籤 50×30mm</option>
                <option value="30x20">小標籤 30×20mm</option>
              </select>
            </div>
            <div>
              <label class="ui-label">統一修改「標籤加印 QR」</label>
              <select id="beUseQr" class="ui-select">
                <option value="">（不變更）</option>
                <option value="true">是（含 QR Code）</option>
                <option value="false">否（純文字）</option>
              </select>
            </div>
            <div>
              <label class="ui-label">異動原因 / 追加備註（選填）</label>
              <input id="beNote" placeholder="例：備品統一歸入品檢室" class="ui-input" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 font-bold">取消</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-teal-700 text-white font-extrabold">💾 套用至這 ${selectedItems.length} 台設備</button>
          </div>
        </form>`;
    }

    return `
      <div class="fixed inset-0 z-40 bg-slate-900/45 flex items-center justify-center p-3" onclick="if(event.target===this) CAL_APP.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-4 sm:p-5 max-h-[90vh] overflow-y-auto animate-fade">${body}</div>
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
    box.textContent = EXP.buildQrUrl(inst);
  }

  // ==================== 簽名板與印章 ====================
  let sigDrawing = false, sigCtx = null;
  function initSignatureCanvas() {
    const canvas = document.getElementById('sigCanvas');
    if (!canvas || canvas.dataset.bound) return;
    canvas.dataset.bound = '1';
    sigCtx = canvas.getContext('2d');
    sigCtx.lineWidth = 3; sigCtx.lineCap = 'round'; sigCtx.lineJoin = 'round'; sigCtx.strokeStyle = '#0f172a';
    const getPos = (e) => {
      const r = canvas.getBoundingClientRect(), t = e.touches ? e.touches[0] : e;
      return { x: (t.clientX - r.left) * (canvas.width / r.width), y: (t.clientY - r.top) * (canvas.height / r.height) };
    };
    const start = (e) => { e.preventDefault(); sigDrawing = true; const p = getPos(e); sigCtx.beginPath(); sigCtx.moveTo(p.x, p.y); };
    const move = (e) => { if (!sigDrawing) return; e.preventDefault(); const p = getPos(e); sigCtx.lineTo(p.x, p.y); sigCtx.stroke(); };
    const end = () => { sigDrawing = false; };
    canvas.addEventListener('mousedown', start); canvas.addEventListener('mousemove', move); window.addEventListener('mouseup', end);
    canvas.addEventListener('touchstart', start, { passive: false }); canvas.addEventListener('touchmove', move, { passive: false }); window.addEventListener('touchend', end);
  }

  function makeStampDataUrl(name, style) {
    const c = document.createElement('canvas'); c.width = 240; c.height = 100;
    const ctx = c.getContext('2d');
    ctx.strokeStyle = '#dc2626'; ctx.fillStyle = '#dc2626'; ctx.lineWidth = 5;
    if (style === 'oval') { ctx.beginPath(); ctx.ellipse(120, 50, 108, 40, 0, 0, Math.PI * 2); ctx.stroke(); }
    else ctx.strokeRect(8, 10, 224, 80);
    ctx.font = 'bold 42px "DFKai-SB", "BiauKai", "Noto Serif TC", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(name, 120, 53);
    return c.toDataURL('image/png');
  }

  // ==================== 篩選輔助 ====================
  function getFilteredSignList() {
    return state.calibrations.filter(c => {
      if (state.signFilter === 'unconfirmed' && c.confirmedBy) return false;
      if (state.signFilter === 'unapproved' && (!c.confirmedBy || c.approvedBy)) return false;
      if (state.signFilter === 'wrongApprover' && (!c.approvedBy || c.approvedBy === state.signApprover)) return false;
      if (state.signCategoryFilter !== 'ALL' && c.formType !== state.signCategoryFilter) return false;
      if (state.signDateFilter !== 'ALL' && c.date !== state.signDateFilter) return false;
      return true;
    }).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }

  function getSelectedExportInstruments() {
    if (state.exportPreset === 'single') {
      const uid = state.exportSingleUid || (state.instruments[0] && state.instruments[0].uid);
      return state.instruments.filter(i => i.uid === uid);
    }
    if (state.exportPreset === 'standard') {
      return state.instruments.filter(i => i.isStandard);
    }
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

  function getNiimbotTargetInstruments() {
    if (state.labelBatchMode === 'latestDate' && state.labelSelectedDate) {
      const set = new Set(state.calibrations.filter(c => c.date === state.labelSelectedDate).map(c => c.uid));
      return state.instruments.filter(i => set.has(i.uid));
    }
    if (state.labelBatchMode === 'location') {
      return state.instruments.filter(i => i.cycle !== '免校' && (state.labelLocation === 'ALL' || (i.location || '未設地點') === state.labelLocation));
    }
    if (state.labelBatchMode === 'active') return state.instruments.filter(i => i.status === '使用中' && i.cycle !== '免校');
    return state.instruments.filter(i => i.cycle !== '免校');
  }

  // ==================== 公開操作 API ====================
  window.CAL_APP = {
    switchTab(tab) { state.activeTab = tab; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    setStateField(k, v) { state[k] = v; render(); },
    switchCurrentUser(name) {
      state.currentUser = name;
      try { localStorage.setItem(LS_KEY_USER, name); } catch (_) {}
      render();
      showToast('已切換目前人員：' + name);
    },
    syncNow() { syncFromCloud(false); },
    flushOffline() { flushOfflineQueue(); },
    toggleStdAlert() { state.stdAlertExpanded = !state.stdAlertExpanded; render(); },
    setCalYear(y) { state.calYear = y; state.selectedCalMonth = null; render(); },
    selectCalMonth(m) { state.selectedCalMonth = state.selectedCalMonth === m ? null : m; render(); },

    goCalMode(mode, status) {
      state.activeTab = 'calibrate';
      state.calMode = mode;
      if (status) state.patrolStatus = status;
      state.patrolLocations = [];
      state.patrolCategory = 'ALL';
      state.selectedUid = '';
      state.calDraft = null;
      state.openLocDropdown = '';
      render();
    },
    setCalGroup(mode, masterGroup) {
      state.calMode = mode;
      if (masterGroup) state.patrolMasterGroup = masterGroup;
      state.patrolLocations = [];
      state.patrolCategory = 'ALL';
      state.selectedUid = '';
      state.calDraft = null;
      state.pendingUploadFile = null;
      state.openLocDropdown = '';
      render();
    },
    toggleLocDropdown(key) {
      state.openLocDropdown = (state.openLocDropdown === key ? '' : key);
      render();
    },
    toggleMultiLoc(key, loc) {
      const arrKey = key === 'patrol' ? 'patrolLocations' : 'instLocations';
      const arr = Array.isArray(state[arrKey]) ? state[arrKey].slice() : [];
      const idx = arr.indexOf(loc);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(loc);
      state[arrKey] = arr;
      if (key === 'patrol') { state.selectedUid = ''; state.calDraft = null; }
      render();
    },
    clearMultiLoc(key) {
      const arrKey = key === 'patrol' ? 'patrolLocations' : 'instLocations';
      state[arrKey] = [];
      if (key === 'patrol') { state.selectedUid = ''; state.calDraft = null; }
      state.openLocDropdown = '';
      render();
    },
    setPatrolFilterField(field, val) {
      state[field] = val;
      state.selectedUid = '';
      state.calDraft = null;
      render();
    },
    startCalibrate(uid) {
      const inst = state.instruments.find(i => i.uid === uid);
      if (!inst) return;
      state.activeTab = 'calibrate';
      state.calMode = inst.isStandard ? 'standard' : 'general';
      state.patrolMasterGroup = inst.masterGroup === 'equipment' ? 'equipment' : 'instrument';
      state.patrolStatus = inst.status === '暫停使用' ? 'suspended' : 'all';
      state.patrolLocations = [];
      state.patrolCategory = 'ALL';
      state.selectedUid = uid;
      state.calDraft = createDraftForInstrument(inst, inst.status === '暫停使用');
      state.pendingUploadFile = null;
      state.openLocDropdown = '';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    selectCalInstrument(uid) {
      const inst = state.instruments.find(i => i.uid === uid);
      if (!inst) return;
      state.selectedUid = uid;
      state.calDraft = createDraftForInstrument(inst, inst.status === '暫停使用');
      state.pendingUploadFile = null;
      render();
    },
    stepPatrol(delta) {
      const list = getPatrolList(getLatestCalibrationMap());
      const idx = list.findIndex(i => i.uid === state.selectedUid);
      const next = list[idx + delta];
      if (next) this.selectCalInstrument(next.uid);
    },
    setTeamMember(slot, name) {
      if (slot === 'primary') state.teamPrimary = name;
      else state.teamSecondary = name;
      try { localStorage.setItem(LS_KEY_TEAM, JSON.stringify([state.teamPrimary, state.teamSecondary])); } catch (_) {}
      if (state.calDraft && !state.calDraft.isExternal) {
        state.calDraft.calibrators = [...new Set([state.teamPrimary, state.teamSecondary].filter(Boolean))];
      }
      render();
    },
    setDraftExternalLab(name) {
      if (!state.calDraft) return;
      state.calDraft.externalLab = name;
      state.calDraft.calibrators = [name];
      render();
    },
    setDraftStdRef(code) {
      if (!state.calDraft) return;
      state.calDraft.stdRefPrimary = code;
      state.calDraft.stdRefs = code ? [code] : [];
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
      if (field === 'unit') { render(); return; }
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
          ? ((p.diff !== null ? '差 ' + EXP.formatNum(p.diff) + '℃｜' : '') + (p.result || '-'))
          : (p.result || '-');
      }
      const overallEl = document.getElementById('draftOverallBadge');
      if (overallEl) {
        const r = state.calDraft.result;
        overallEl.innerHTML = !r
          ? '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-500">待輸入</span>'
          : r === '合格'
            ? '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">✅ 合格</span>'
            : state.calDraft.coolerCanContinue
              ? '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-800">⚠️ 單側故障（維持使用中）</span>'
              : `<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-700">❌ ${esc(r)}</span>`;
      }
    },
    refreshDraftUI() { recalcDraft(); render(); },
    copyScaleM1(idx) {
      if (!state.calDraft || !state.calDraft.points[idx]) return;
      const m1 = state.calDraft.points[idx].m1;
      if (m1 === '' || m1 === null) { showToast('請先輸入 1.測定值', 'warn'); return; }
      state.calDraft.points[idx].m2 = m1;
      state.calDraft.points[idx].m3 = m1;
      recalcDraft(); render();
    },
    resetScaleRow(idx) {
      if (!state.calDraft || !state.calDraft.points[idx]) return;
      const s = state.calDraft.points[idx].std;
      state.calDraft.points[idx].m1 = s;
      state.calDraft.points[idx].m2 = s;
      state.calDraft.points[idx].m3 = s;
      recalcDraft(); render();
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
      recalcDraft(); render();
    },
    addDraftPoint() {
      const d = state.calDraft;
      if (!d) return;
      const inst = state.instruments.find(i => i.uid === d.uid);
      const n = d.points.length + 1;
      if (d.formType === 'scale' || d.formType === 'scale_mixue') {
        d.points.push({ label: '標準' + n, unit: 'g', std: '', m1: '', m2: '', m3: '', diff: null, tol: inst?.toleranceValue || 20, result: '' });
      } else if (d.formType === 'hygrometer') {
        const g = Math.floor(d.points.length / 2) + 1;
        d.points.push({ label: '溫度' + g, kind: 'temp', unit: '℃', std: '', meas: '', diff: null, tol: 2, result: '' });
        d.points.push({ label: '濕度' + g, kind: 'rh', unit: '%RH', std: '', meas: '', diff: null, tol: 5, result: '' });
      } else {
        const unit = (d.formType === 'thermometer' || d.formType === 'cold_room') ? '℃' : (d.formType === 'brix_salt' ? '%' : (inst?.minUnit || ''));
        d.points.push({ label: '測點' + n, unit, std: '', meas: '', diff: null, tol: inst?.toleranceValue || 2, result: '' });
      }
      render();
    },
    removeDraftPoint(idx) {
      if (!state.calDraft || state.calDraft.points.length <= 1) return;
      state.calDraft.points.splice(idx, 1); recalcDraft(); render();
    },
    applyBatchStdMemory() {
      const d = state.calDraft; if (!d) return;
      const mem = state.batchStdMemory[d.formType]; if (!mem) return;
      if (d.formType === 'hygrometer') {
        d.points.forEach(p => {
          if (p.kind === 'temp' && mem.temp !== undefined) p.std = mem.temp;
          if (p.kind === 'rh' && mem.rh !== undefined) p.std = mem.rh;
        });
      } else if (Array.isArray(mem)) {
        d.points.forEach((p, idx) => { if (mem[idx] !== undefined) p.std = mem[idx]; });
      }
      recalcDraft(); render(); showToast('已沿用上一台標準值');
    },
    handleReportFileSelect(input) {
      const file = input.files && input.files[0];
      if (!file) { state.pendingUploadFile = null; render(); return; }
      if (file.size > 10 * 1024 * 1024) { showToast('檔案超過 10MB 上限', 'error'); input.value = ''; return; }
      const reader = new FileReader();
      reader.onload = () => { state.pendingUploadFile = { name: file.name, mime: file.type || 'application/pdf', size: file.size, base64: reader.result }; render(); };
      reader.readAsDataURL(file);
    },
    async saveCurrentCalibration(goNext) {
      const d = state.calDraft; if (!d) return;
      recalcDraft();
      if (!d.result) { showToast('請先輸入量測數值（或標記故障）', 'warn'); return; }

      const inst = state.instruments.find(i => i.uid === d.uid);
      if (d.formType === 'hygrometer') {
        const tp = d.points.find(p => p.kind === 'temp'), rp = d.points.find(p => p.kind === 'rh');
        state.batchStdMemory.hygrometer = { temp: tp ? tp.std : '', rh: rp ? rp.std : '' };
      } else if (['thermometer', 'brix_salt'].includes(d.formType)) {
        state.batchStdMemory[d.formType] = d.points.map(p => p.std);
      }
      try { localStorage.setItem(LS_KEY_BATCH_STD, JSON.stringify(state.batchStdMemory)); } catch (_) {}

      // 冷卻機有探針故障時自動補入「已通知廠務維修」
      let finalNote = String(d.note || '').trim();
      if (d.formType === 'cooler' && (d.coolerCanContinue || d.coolerBothBad) && d.coolerNotifyMaint) {
        if (!finalNote.includes('已通知廠務維修')) {
          finalNote = finalNote ? (finalNote + '；已通知廠務維修') : '已通知廠務維修';
        }
      }

      const calObj = {
        id: 'CAL-' + d.date.replace(/-/g, '') + '-' + Date.now().toString().slice(-4),
        uid: d.uid, code: d.code, formType: d.formType, date: d.date, nextDate: d.nextDate,
        calibrators: d.isExternal ? [d.externalLab || '亞諾士'] : [...new Set([state.teamPrimary, state.teamSecondary].filter(Boolean))],
        isExternal: Boolean(d.isExternal),
        stdRefs: d.stdRefPrimary ? [d.stdRefPrimary] : [],
        points: JSON.parse(JSON.stringify(d.points)),
        result: d.result, reportNo: d.reportNo || '', reportUrl: d.reportUrl || '',
        note: finalNote, confirmedBy: '', confirmedAt: '', approvedBy: '', approvedAt: '',
        isRetest: Boolean(d.isRetest)
      };

      // 冷卻機只要單側合格就不連動暫停使用；兩側皆異常或其他儀器不合格才連動暫停
      let linkStatusChange = '';
      if (d.formType === 'cooler') {
        if (d.coolerBothBad && d.linkSuspend && inst && inst.status === '使用中') linkStatusChange = '暫停使用';
        else if ((d.result === '合格' || d.coolerCanContinue) && d.linkResume && inst && inst.status === '暫停使用') linkStatusChange = '使用中';
      } else {
        if ((d.result === '不合格' || d.result === '故障') && d.linkSuspend && inst && inst.status === '使用中') linkStatusChange = '暫停使用';
        else if (d.result === '合格' && d.linkResume && inst && inst.status === '暫停使用') linkStatusChange = '使用中';
      }

      const payload = { calibration: calObj, linkStatusChange, operator: state.currentUser };
      if (state.pendingUploadFile) {
        payload.reportFileBase64 = state.pendingUploadFile.base64;
        payload.reportFileName = `${d.code}_${d.date}_${state.pendingUploadFile.name}`;
        payload.reportFileMime = state.pendingUploadFile.mime;
        if (state.mode === 'local') calObj.reportUrl = state.pendingUploadFile.base64;
      }

      state.calibrations.push(calObj);
      if (linkStatusChange && inst) {
        const prev = inst.status; inst.status = linkStatusChange;
        state.auditLogs.unshift({
          id: 'LOG-' + Date.now(), timestamp: new Date().toISOString(), uid: inst.uid, code: inst.code,
          action: '校正連動狀態', operator: state.currentUser, detail: `${prev} → ${linkStatusChange}（${d.date} ${d.result}）`
        });
      }
      persistLocalDb();

      if (state.mode === 'cloud' && state.gasUrl) {
        try {
          const res = await gasRequest('saveCalibration', payload, 'POST');
          if (res.calibration && res.calibration.reportUrl) calObj.reportUrl = res.calibration.reportUrl;
          persistLocalDb();
          showToast(`✅ ${d.code} 已儲存至公司試算表（${d.coolerCanContinue ? '單側故障・維持使用中' : d.result}）`);
        } catch (_) {
          state.offlineQueue.push({ action: 'saveCalibration', payload, queuedAt: Date.now() });
          saveOfflineQueue();
          showToast(`📦 目前斷線，${d.code} 已暫存離線佇列`, 'warn');
        }
      } else {
        showToast(`✅ ${d.code} 已儲存（${d.coolerCanContinue ? '單側故障・維持使用中' : d.result}）`);
      }

      state.pendingUploadFile = null;
      const patrolList = getPatrolList(getLatestCalibrationMap());
      if (goNext) {
        const curIdx = patrolList.findIndex(x => x.uid === d.uid);
        const nextInst = patrolList[curIdx + 1] || patrolList[0];
        if (nextInst) { state.selectedUid = nextInst.uid; state.calDraft = createDraftForInstrument(nextInst); }
      } else if (inst) {
        state.calDraft = createDraftForInstrument(inst);
      }
      render();
    },

    // 儀器管理（切換量規/設備自動重置篩選，避免跨類混淆）
    setInstSubTab(t) {
      state.instSubTab = t;
      state.instCategoryFilter = 'ALL';
      state.instLocations = [];
      state.selectedInstUids = {};
      state.openLocDropdown = '';
      render();
    },
    toggleInstCheck(uid, checked) {
      if (checked) state.selectedInstUids[uid] = true;
      else delete state.selectedInstUids[uid];
      render();
    },
    toggleAllInstCheck(checked) {
      state.selectedInstUids = {};
      if (checked) {
        const curGroup = state.instSubTab === 'equipment' ? 'equipment' : 'instrument';
        const q = state.instSearch.trim().toLowerCase();
        state.instruments.filter(i => {
          if (i.masterGroup !== curGroup) return false;
          if (state.instCategoryFilter !== 'ALL' && i.formType !== state.instCategoryFilter) return false;
          if (state.instLocations.length && !state.instLocations.includes(i.location || '未設地點')) return false;
          if (state.instStatusFilter !== 'ALL') {
            if (state.instStatusFilter === '免校') { if (i.cycle !== '免校') return false; }
            else if (i.status !== state.instStatusFilter) return false;
          }
          if (state.instScopeFilter === 'standard' && !i.isStandard) return false;
          else if (state.instScopeFilter === 'general' && i.isStandard) return false;
          else if (state.instScopeFilter === 'verified' && i.scope !== '驗證範圍內') return false;
          else if (state.instScopeFilter === 'mixue' && i.scope === '驗證範圍內') return false;
          if (q && ![i.code, i.name, i.location, i.brandModel, i.note, ...(i.previousCodes || [])].join(' ').toLowerCase().includes(q)) return false;
          return true;
        }).forEach(i => { state.selectedInstUids[i.uid] = true; });
      }
      render();
    },
    clearInstSelection() { state.selectedInstUids = {}; render(); },
    openBatchEditModal() {
      const uids = Object.keys(state.selectedInstUids).filter(k => state.selectedInstUids[k]);
      if (!uids.length) { showToast('請先勾選至少一台設備', 'warn'); return; }
      state.modal = { type: 'batchEdit', uids };
      render();
    },
    async submitBatchEdit() {
      const uids = (state.modal && state.modal.uids) || [];
      if (!uids.length) return;
      const loc = document.getElementById('beLocation').value.trim();
      const dept = document.getElementById('beDept').value.trim();
      const status = document.getElementById('beStatus').value;
      const cycle = document.getElementById('beCycle').value;
      const scope = document.getElementById('beScope').value;
      const labelSize = document.getElementById('beLabelSize').value;
      const useQrRaw = document.getElementById('beUseQr').value;
      const noteAdd = document.getElementById('beNote').value.trim();

      if (!loc && !dept && !status && !cycle && !scope && !labelSize && !useQrRaw && !noteAdd) {
        showToast('請至少填寫一項要批次修改的欄位', 'warn');
        return;
      }

      const cycleMap = { '季': 3, '半年': 6, '年': 12, '免校': 0 };
      const changes = [];
      if (loc) changes.push('地點→' + loc);
      if (dept) changes.push('單位→' + dept);
      if (status) changes.push('狀態→' + status);
      if (cycle) changes.push('週期→' + cycle);
      if (scope) changes.push('範圍→' + scope);
      if (labelSize) changes.push('標籤→' + labelSize);
      if (useQrRaw) changes.push('QR→' + (useQrRaw === 'true' ? '是' : '否'));
      if (noteAdd) changes.push('備註:' + noteAdd);
      const summary = `批次修改 ${uids.length} 台：${changes.join('、')}`;

      const updatedList = [];
      state.instruments.forEach(inst => {
        if (!uids.includes(inst.uid)) return;
        if (loc) inst.location = loc;
        if (dept) inst.department = dept;
        if (status) inst.status = status;
        if (cycle) { inst.cycle = cycle; inst.cycleMonths = cycleMap[cycle] ?? 0; }
        if (scope) inst.scope = scope;
        if (labelSize) inst.labelSize = labelSize;
        if (useQrRaw) inst.useQr = (useQrRaw === 'true');
        if (noteAdd) inst.note = inst.note ? `${inst.note}；${noteAdd}` : noteAdd;
        updatedList.push(inst);
      });

      state.auditLogs.unshift({
        id: 'LOG-' + Date.now(), timestamp: new Date().toISOString(),
        uid: 'BATCH', code: `${updatedList.length}台設備`,
        action: '批次編輯', operator: state.currentUser, detail: summary
      });
      persistLocalDb();

      if (state.mode === 'cloud' && state.gasUrl) {
        try {
          await gasRequest('batchUpdateInstruments', { instruments: updatedList, operator: state.currentUser, summary }, 'POST');
        } catch (_) {
          // 兼容尚未更新 Code.gs 的舊版雲端：自動逐筆回退寫入 saveInstrument
          for (const item of updatedList) {
            try { await gasRequest('saveInstrument', { instrument: item, operator: state.currentUser, reason: summary }, 'POST'); } catch (__) {}
          }
        }
      }
      state.modal = null;
      state.selectedInstUids = {};
      render();
      showToast(`✅ 已同時更新 ${updatedList.length} 台設備！`);
    },
    openDetail(uid) { state.modal = { type: 'detail', uid }; render(); },
    closeModal() { state.modal = null; render(); },
    openNewInstrumentModal() {
      const isEqp = state.instSubTab === 'equipment';
      state.modal = {
        type: 'editInst',
        draft: {
          uid: '', code: '', name: '', masterGroup: isEqp ? 'equipment' : 'instrument', formType: isEqp ? 'cooler' : 'scale',
          range: '', brandModel: '', purchaseDate: fmtROC(todayISO()),
          toleranceText: isEqp ? '±2℃' : '±20g', toleranceValue: isEqp ? 2 : 20, toleranceValue2: null, toleranceInclusive: isEqp,
          location: '', department: '生產部', cycle: isEqp ? '季' : '半年', cycleMonths: isEqp ? 3 : 6, minUnit: isEqp ? '0.5℃' : '2g',
          status: '使用中', scope: '驗證範圍內', isStandard: false, labelSize: '50x30', useQr: true,
          stdValues: isEqp ? [] : [50, 300, 5000], stdUnits: isEqp ? [] : ['g', 'g', 'g'], previousCodes: [], note: ''
        }
      };
      render();
    },
    openEditInstrumentModal(uid) {
      const inst = state.instruments.find(i => i.uid === uid);
      if (inst) { state.modal = { type: 'editInst', draft: JSON.parse(JSON.stringify(inst)) }; render(); }
    },
    onFormTypeChangeInModal(ft) {
      const isSmall = ['brix_salt', 'thermometer', 'hygrometer'].includes(ft);
      const el = (id) => document.getElementById(id);
      if (el('fLabelSize')) el('fLabelSize').value = isSmall ? '30x20' : '50x30';
      if (el('fUseQr')) el('fUseQr').checked = !isSmall;
      if (el('fInclusive')) el('fInclusive').checked = (ft === 'cooler' || ft === 'cold_room');
      if (el('fScope')) el('fScope').value = ft === 'scale_mixue' ? '非驗證範圍(米血)' : '驗證範圍內';
    },
    async submitInstrumentForm() {
      const d = state.modal.draft;
      const code = document.getElementById('fCode').value.trim();
      const name = document.getElementById('fName').value.trim();
      if (!code || !name) return;
      if (!d.uid && state.instruments.some(x => x.code === code)) { showToast('編號已存在：' + code, 'error'); return; }
      const cycle = document.getElementById('fCycle').value;
      const cycleMap = { '季': 3, '半年': 6, '年': 12, '免校': 0 };
      const stdRaw = document.getElementById('fStdVals').value.trim();
      const stdVals = stdRaw ? stdRaw.split(/[,，\s]+/).map(Number).filter(Number.isFinite) : [];
      const ft = document.getElementById('fFormType').value;

      const updated = Object.assign({}, d, {
        uid: d.uid || ((document.getElementById('fMasterGroup').value === 'equipment' ? 'EQP-' : 'INS-') + Date.now().toString().slice(-6)),
        code, name,
        masterGroup: document.getElementById('fMasterGroup').value, formType: ft,
        location: document.getElementById('fLocation').value.trim(),
        department: document.getElementById('fDept').value.trim(),
        cycle, cycleMonths: cycleMap[cycle] ?? 0,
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
      if (isNew) state.instruments.push(updated); else state.instruments[idx] = updated;
      state.auditLogs.unshift({
        id: 'LOG-' + Date.now(), timestamp: new Date().toISOString(), uid: updated.uid, code: updated.code,
        action: isNew ? '新增儀器' : '修改資料', operator: state.currentUser, detail: `${isNew ? '新增' : '更新'} ${updated.name}`
      });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveInstrument', { instrument: updated, operator: state.currentUser }, 'POST'); }
        catch (err) { showToast('雲端寫入失敗：' + err.message, 'warn'); }
      }
      state.modal = null; render();
      showToast(isNew ? `已新增 ${updated.code}` : `已更新 ${updated.code}`);
    },
    openChangeCodeModal(uid) { state.modal = { type: 'changeCode', uid }; render(); },
    async submitChangeCode() {
      const uid = state.modal.uid;
      const newCode = document.getElementById('ccNewCode').value.trim();
      const newLoc = document.getElementById('ccNewLoc').value.trim();
      const reason = document.getElementById('ccReason').value.trim();
      if (!newCode) return;
      if (state.instruments.some(x => x.code === newCode && x.uid !== uid)) { showToast('新編號已存在', 'error'); return; }
      const inst = state.instruments.find(i => i.uid === uid);
      const oldCode = inst.code;
      inst.previousCodes = Array.isArray(inst.previousCodes) ? inst.previousCodes : [];
      if (!inst.previousCodes.includes(oldCode)) inst.previousCodes.push(oldCode);
      inst.code = newCode;
      if (newLoc) inst.location = newLoc;
      state.calibrations.forEach(c => { if (c.uid === uid) c.code = newCode; });
      state.auditLogs.unshift({
        id: 'LOG-' + Date.now(), timestamp: new Date().toISOString(), uid, code: newCode,
        action: '編號變更', operator: state.currentUser, detail: `${oldCode} → ${newCode}（${reason}）`
      });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('changeInstrumentCode', { uid, newCode, newLocation: newLoc, reason, operator: state.currentUser }, 'POST'); } catch (_) {}
      }
      state.modal = { type: 'detail', uid }; render();
      showToast(`編號已變更為 ${newCode}`);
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
        id: 'LOG-' + Date.now(), timestamp: new Date().toISOString(), uid, code: inst.code,
        action: '狀態變更', operator: state.currentUser, detail: `${old} → ${status}（${reason}）`
      });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('updateInstrumentStatus', { uid, status, reason, operator: state.currentUser }, 'POST'); } catch (_) {}
      }
      state.modal = { type: 'detail', uid }; render();
      showToast(`已更新狀態為「${status}」`);
    },
    async deleteCalRecord(id) {
      if (!confirm('確定要刪除此筆校正紀錄嗎？')) return;
      const idx = state.calibrations.findIndex(c => c.id === id);
      if (idx < 0) return;
      const rec = state.calibrations[idx];
      state.calibrations.splice(idx, 1);
      state.auditLogs.unshift({ id: 'LOG-' + Date.now(), timestamp: new Date().toISOString(), uid: rec.uid, code: rec.code, action: '刪除校正紀錄', operator: state.currentUser, detail: rec.id });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('deleteCalibration', { id, operator: state.currentUser }, 'POST'); } catch (_) {}
      }
      render(); showToast('已刪除紀錄');
    },

    // 簽核與匯出
    openExportSubTab(sub) { state.activeTab = 'export'; state.exportSubTab = sub; render(); },
    setSignFilter(f) { state.signFilter = f; state.selectedSignIds = {}; render(); },
    toggleSignId(id, checked) { state.selectedSignIds[id] = checked; render(); },
    toggleSelectAllSign(on) {
      state.selectedSignIds = {};
      if (on) getFilteredSignList().slice(0, 300).forEach(c => { state.selectedSignIds[c.id] = true; });
      render();
    },
    async runBatchSign(role) {
      const ids = Object.keys(state.selectedSignIds).filter(k => state.selectedSignIds[k]);
      if (!ids.length) { showToast('請先勾選紀錄', 'warn'); return; }
      const signer = role === 'approve' ? state.signApprover : state.signConfirmer;
      const now = new Date().toISOString();
      state.calibrations.forEach(c => {
        if (!ids.includes(c.id)) return;
        if (role === 'approve') { c.approvedBy = signer; c.approvedAt = now; }
        else { c.confirmedBy = signer; c.confirmedAt = now; }
      });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('batchSign', { ids, role, signer }, 'POST'); }
        catch (err) { showToast('雲端寫入失敗：' + err.message, 'warn'); }
      }
      state.selectedSignIds = {}; render();
      showToast(`已由「${signer}」完成 ${ids.length} 筆${role === 'approve' ? '主管核准' : '確認'}簽核！`);
    },
    async runClearSign(role) {
      const ids = Object.keys(state.selectedSignIds).filter(k => state.selectedSignIds[k]);
      if (!ids.length) return;
      if (!confirm(`確定要清除這 ${ids.length} 筆的「${role === 'approve' ? '主管' : '確認者'}」簽核嗎？`)) return;
      state.calibrations.forEach(c => {
        if (!ids.includes(c.id)) return;
        if (role === 'approve') { c.approvedBy = ''; c.approvedAt = ''; }
        else { c.confirmedBy = ''; c.confirmedAt = ''; }
      });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('batchSign', { ids, role, clear: true }, 'POST'); }
        catch (err) { showToast('提示：請先選「田裕僑」按主管核准即可直接覆蓋（或更新 Code.gs 啟用清除）', 'warn'); }
      }
      state.selectedSignIds = {}; render();
      showToast(`已清除 ${ids.length} 筆簽核`);
    },
    applyExportPreset(preset) {
      state.exportPreset = preset;
      if (preset === 'verified') {
        FORM_TYPES.forEach(t => { state.exportCats[t.id] = t.id !== 'scale_mixue'; });
        state.exportScopeTag = '驗證範圍內';
      } else if (preset === 'all') {
        FORM_TYPES.forEach(t => { state.exportCats[t.id] = true; });
        state.exportScopeTag = '全廠';
      } else if (preset === 'mixue') {
        FORM_TYPES.forEach(t => { state.exportCats[t.id] = t.id === 'scale_mixue'; });
        state.exportScopeTag = '米血區';
      } else if (preset === 'standard') {
        state.exportScopeTag = '標準件';
      } else if (preset === 'single') {
        if (!state.exportSingleUid && state.instruments.length) state.exportSingleUid = state.instruments[0].uid;
        state.exportScopeTag = '單台履歷';
      }
      render();
    },
    toggleExportCat(id) { state.exportPreset = 'custom'; state.exportCats[id] = !state.exportCats[id]; state.exportScopeTag = '自訂範圍'; render(); },
    printSingleResume(uid) {
      const inst = state.instruments.find(i => i.uid === uid); if (!inst) return;
      document.getElementById('printArea').innerHTML = EXP.renderResumePageHtml(inst, state.calibrations.filter(c => c.uid === uid), state.signatures, { dateMode: state.exportDateMode, includeSignatures: state.exportIncludeSignatures });
      setTimeout(() => window.print(), 120);
    },
    runPrintPdf() {
      const targets = getSelectedExportInstruments();
      if (!targets.length) { showToast('沒有選取任何設備', 'warn'); return; }
      const latestMap = getLatestCalibrationMap(), calsByUid = getFilteredCalsByUid();
      const opts = { dateMode: state.exportDateMode, includeSignatures: state.exportIncludeSignatures };
      let html = '';
      if (state.exportIncludeLists) {
        const l1 = targets.filter(i => i.masterGroup === 'instrument'), l2 = targets.filter(i => i.masterGroup === 'equipment');
        if (l1.length) html += EXP.renderMasterListHtml('instrument', l1, latestMap, opts);
        if (l2.length) html += EXP.renderMasterListHtml('equipment', l2, latestMap, opts);
      }
      if (state.exportIncludeResumes) targets.forEach(inst => { html += EXP.renderResumePageHtml(inst, calsByUid[inst.uid] || [], state.signatures, opts); });
      if (!html) { showToast('請勾選匯出項目', 'warn'); return; }
      document.getElementById('printArea').innerHTML = html;
      setTimeout(() => window.print(), 150);
    },
    async runDownloadXlsx() {
      const targets = getSelectedExportInstruments();
      if (!targets.length) { showToast('沒有選取任何設備', 'warn'); return; }
      try {
        showToast('正在產生 XLSX...');
        await EXP.exportAuditXlsx({
          instruments: targets, calibrationsByUid: getFilteredCalsByUid(), latestMap: getLatestCalibrationMap(),
          signatures: state.signatures,
          opts: { dateMode: state.exportDateMode, includeLists: state.exportIncludeLists, includeResumes: state.exportIncludeResumes, includeSignatures: state.exportIncludeSignatures, scopeTag: state.exportScopeTag }
        });
        showToast('✅ XLSX 下載完成！');
      } catch (err) { showToast('匯出失敗：' + err.message, 'error'); }
    },
    async runDownloadNiimbot(sizeFilter) {
      try {
        await EXP.exportNiimbotXlsx(getNiimbotTargetInstruments(), getLatestCalibrationMap(), { dateMode: 'roc', sizeFilter });
        showToast('✅ 精臣雲標籤檔下載完成！');
      } catch (err) { showToast(err.message, 'warn'); }
    },

    // 設定：人員職稱與簽名檔
    async addStaffProfile() {
      const name = document.getElementById('newStaffName').value.trim();
      const role = document.getElementById('newStaffRole').value;
      if (!name) return;
      const profiles = getStaffProfiles();
      if (profiles.some(p => p.name === name)) { showToast('人員已存在', 'warn'); return; }
      profiles.push({ name, role });
      state.settings.staffProfiles = profiles;
      state.settings.staff = profiles.map(p => p.name);
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveSettings', { staff: state.settings.staff, staffProfiles: profiles }, 'POST'); } catch (_) {}
      }
      render(); showToast(`已新增 ${name}（${role}）`);
    },
    async updateStaffRole(idx, role) {
      const profiles = getStaffProfiles();
      if (!profiles[idx]) return;
      profiles[idx].role = role;
      state.settings.staffProfiles = profiles;
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveSettings', { staff: state.settings.staff, staffProfiles: profiles }, 'POST'); } catch (_) {}
      }
      render(); showToast('角色已更新');
    },
    async removeStaffProfile(idx) {
      const profiles = getStaffProfiles();
      if (profiles.length <= 1) return;
      profiles.splice(idx, 1);
      state.settings.staffProfiles = profiles;
      state.settings.staff = profiles.map(p => p.name);
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveSettings', { staff: state.settings.staff, staffProfiles: profiles }, 'POST'); } catch (_) {}
      }
      render();
    },
    clearSigCanvas() { const c = document.getElementById('sigCanvas'); if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height); },
    async saveHandwrittenSig() {
      const c = document.getElementById('sigCanvas'); if (!c) return;
      const name = state.sigTargetUser;
      const dataUrl = c.toDataURL('image/png');
      state.signatures[name] = dataUrl;
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveSignature', { name, dataUrl }, 'POST'); } catch (_) {}
      }
      render(); showToast(`已儲存「${name}」手寫簽名`);
    },
    async generateAndSaveStamp() {
      const name = state.sigTargetUser;
      const style = document.getElementById('stampStyleSelect').value;
      const dataUrl = makeStampDataUrl(name, style);
      state.signatures[name] = dataUrl;
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveSignature', { name, dataUrl }, 'POST'); } catch (_) {}
      }
      render(); showToast(`已產生「${name}」電子印章`);
    },
    async saveCloudConnection() {
      const url = document.getElementById('gasUrlInput').value.trim();
      const key = document.getElementById('accessKeyInput').value.trim();
      state.gasUrl = url; state.accessKey = key;
      try { localStorage.setItem(LS_KEY_GAS, url); if (key) localStorage.setItem(LS_KEY_SECRET, key); } catch (_) {}
      if (!url) { state.mode = 'local'; loadLocalDbOrSeed(); render(); showToast('已切回本機模式'); return; }
      try {
        const res = await gasRequest('ping', null, 'GET');
        state.mode = 'cloud'; state.spreadsheetName = res.spreadsheetName || '公司試算表';
        showToast(`✅ 成功連線「${state.spreadsheetName}」`);
        await syncFromCloud(true);
      } catch (err) { showToast('連線失敗：' + err.message, 'error'); }
    },
    async pushSeedToCloud() {
      if (!state.gasUrl || !window.CALIBRATION_SEED) return;
      if (!confirm('確定匯入 96 台設備與 224 筆歷史紀錄至公司試算表嗎？')) return;
      try {
        showToast('正在匯入公司試算表...');
        const res = await gasRequest('importSeedData', {
          instruments: window.CALIBRATION_SEED.instruments,
          calibrations: window.CALIBRATION_SEED.calibrations,
          defaultStaff: state.settings.staff,
          operator: state.currentUser, overwrite: false
        }, 'POST');
        showToast(`🚀 匯入完成！新增 ${res.importedInstruments} 台、${res.importedCalibrations} 筆`);
        await syncFromCloud(true);
      } catch (err) { showToast('匯入失敗：' + err.message, 'error'); }
    },
    async saveLineWorksConfig() {
      const lw = {
        enabled: document.getElementById('lwEnabledInput').checked,
        webhookUrl: document.getElementById('lwUrlInput').value.trim(),
        remindDays: Number(document.getElementById('lwDaysInput').value || 30),
        stdRemindDays: Number(document.getElementById('lwStdDaysInput').value || 45)
      };
      state.settings.lineWorks = lw; persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveSettings', { lineWorks: lw }, 'POST'); } catch (_) {}
      }
      showToast('已儲存 LINE WORKS 設定');
    },
    async applyQuickKey() {
      const key = (document.getElementById('quickKeyInput')?.value || '').trim();
      if (!key) { showToast('請輸入暗號', 'warn'); return; }
      state.accessKey = key;
      try { localStorage.setItem(LS_KEY_SECRET, key); } catch (_) {}
      await syncFromCloud(false);
    },
    async testLineWorks() {
      const webhookUrl = document.getElementById('lwUrlInput').value.trim();
      if (!webhookUrl) { showToast('請先填入 Webhook URL', 'warn'); return; }
      if (state.mode !== 'cloud') { showToast('請先連線公司試算表', 'warn'); return; }
      try { await gasRequest('testLineWorks', { webhookUrl }, 'POST'); showToast('✅ 測試訊息已發送'); }
      catch (err) { showToast('發送失敗：' + err.message, 'error'); }
    }
  };

  // ==================== 啟動 ====================
  function boot() {
    state.gasUrl = String(CFG.gasUrl || localStorage.getItem(LS_KEY_GAS) || '').trim();
    state.accessKey = String(localStorage.getItem(LS_KEY_SECRET) || '').trim();
    state.currentUser = String(localStorage.getItem(LS_KEY_USER) || '蔡昕岑').trim();
    try {
      const t = JSON.parse(localStorage.getItem(LS_KEY_TEAM) || 'null');
      if (Array.isArray(t) && t.length) { state.teamPrimary = t[0] || '黃鈺婷'; state.teamSecondary = t[1] || ''; }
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
    document.addEventListener('click', () => {
      if (state.openLocDropdown) { state.openLocDropdown = ''; render(); }
    });

    const qrCodeParam = new URLSearchParams(location.search).get('id');
    if (qrCodeParam) {
      const found = state.instruments.find(i => i.code === qrCodeParam || (i.previousCodes || []).includes(qrCodeParam));
      if (found) { state.activeTab = 'instruments'; state.modal = { type: 'detail', uid: found.uid }; }
    }

    render();
    if (state.gasUrl) {
      syncFromCloud(true).then(() => flushOfflineQueue());
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();

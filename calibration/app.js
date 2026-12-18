/**
 * 注春股份有限公司 / 香山有限公司 — 儀器校正管理系統 V2.0 (多廠區＋手機極簡版 PWA 前端)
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
  const LS_KEY_PLANT = 'calibration_v2_plant';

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

  const COMMON_NAMES_BY_TYPE = {
    scale: ['電子秤', '指針磅秤'],
    scale_mixue: ['電子秤'],
    thermometer: ['紅外線溫度計', '探針式溫度計', '數字式溫度計', '酒精溫度計'],
    brix_salt: ['糖度計(0-32%)', '糖度計(45-93%)', '糖度計(58-92%)', '糖度計(45-82%)', '鹽度計(0-28%)', '糖鹽度計(糖度0-32%鹽度0-28%)'],
    hygrometer: ['溫濕度計'],
    weight: ['砝碼50g', '砝碼100g', '砝碼200g', '砝碼5kg', '砝碼10kg', '砝碼20kg'],
    cooler: ['冷卻機'],
    cold_room: ['冷藏庫', '冷凍庫', '急速冷凍庫'],
    other: ['pH計', '加熱攪拌器']
  };

  const TYPE_DEFAULTS = {
    scale: { masterGroup: 'instrument', cycle: '半年', tolText: '±20g', tolVal: 20, minUnit: '2g', range: '2g~30kg', labelSize: '50x30', useQr: true, inclusive: false, scope: '驗證範圍內', stdVals: [50, 300, 5000] },
    scale_mixue: { masterGroup: 'instrument', cycle: '半年', tolText: '±20g', tolVal: 20, minUnit: '2g', range: '40g~30kg', labelSize: '50x30', useQr: true, inclusive: false, scope: '非驗證範圍(米血)', stdVals: [50, 100, 200, 5, 10, 15] },
    thermometer: { masterGroup: 'instrument', cycle: '季', tolText: '±2℃', tolVal: 2, minUnit: '0.1℃', range: '表-55~250℃ / 中-55~330℃', labelSize: '30x20', useQr: false, inclusive: false, scope: '驗證範圍內', stdVals: [] },
    brix_salt: { masterGroup: 'instrument', cycle: '季', tolText: '±0.5%', tolVal: 0.5, minUnit: '0.5%', range: '0~32%', labelSize: '30x20', useQr: false, inclusive: false, scope: '驗證範圍內', stdVals: [] },
    hygrometer: { masterGroup: 'instrument', cycle: '季', tolText: '溫度±2℃\n濕度±5%', tolVal: 2, minUnit: '溫度0.1℃\n濕度1%', range: '溫度-5~50℃\n濕度20~95%', labelSize: '30x20', useQr: false, inclusive: false, scope: '驗證範圍內', stdVals: [] },
    weight: { masterGroup: 'instrument', cycle: '年', tolText: '±2g', tolVal: 2, minUnit: '50g', range: '50g', labelSize: '50x30', useQr: true, inclusive: false, scope: '驗證範圍內', stdVals: [] },
    cooler: { masterGroup: 'equipment', cycle: '季', tolText: '±2℃', tolVal: 2, minUnit: '0.5℃', range: '15~30℃', labelSize: '50x30', useQr: true, inclusive: true, scope: '驗證範圍內', stdVals: [] },
    cold_room: { masterGroup: 'equipment', cycle: '半年', tolText: '±2℃', tolVal: 2, minUnit: '0.1℃', range: '0~10℃', labelSize: '50x30', useQr: true, inclusive: true, scope: '驗證範圍內', stdVals: [] },
    other: { masterGroup: 'instrument', cycle: '免校', tolText: '±0.5pH', tolVal: 0.5, minUnit: '0.01pH', range: 'pH 1~15', labelSize: '50x30', useQr: true, inclusive: false, scope: '驗證範圍內', stdVals: [] }
  };

  // ==================== 全域狀態 ====================
  const state = {
    mode: 'local',
    gasUrl: '',
    accessKey: '',
    spreadsheetName: '',
    authError: false,
    syncing: false,
    currentPlant: '注春', // '注春' | '香山'
    activeTab: 'dashboard',
    instruments: [],
    calibrations: [],
    auditLogs: [],
    settings: {
      staff: DEFAULT_STAFF_PROFILES.map(p => p.name),
      staffProfiles: JSON.parse(JSON.stringify(DEFAULT_STAFF_PROFILES)),
      lineWorks: { enabled: false, webhookUrl: '', remindDays: 30, stdRemindDays: 45 },
      maintenance: { retentionDays: 1825, archiveFolderId: '', lastArchiveAt: '', lastArchiveFolderUrl: '' }
    },
    signatures: {},
    currentUser: '蔡昕岑',
    offlineQueue: [],

    // Dashboard
    stdAlertExpanded: false,
    dashUrgentFilter: 'ALL',
    calYear: new Date().getFullYear(),
    selectedCalMonth: null,

    // Calibrate tab（一般件/標準件分離 ＋ 量規/設備不混淆 ＋ 多選區域與分類 ＋ 手機收合篩選）
    calMode: 'general',
    patrolMasterGroup: 'instrument',
    patrolStatus: 'due',
    patrolLocations: [],
    patrolCategories: [],
    patrolSearch: '',
    patrolFilterOpen: false,
    stdRefsOpen: false,
    showNextDateOverride: false,
    selectedUid: '',
    teamPrimary: '黃鈺婷',
    teamSecondary: '蔡昕岑',
    batchStdMemory: {},
    calDraft: null,
    pendingUploadFile: null,

    // Instruments tab（多選區域與分類 + 批次同時編輯）
    instSubTab: 'instrument',
    instSearch: '',
    instCategories: [],
    instLocations: [],
    instStatusFilter: 'ALL',
    instScopeFilter: 'ALL',
    selectedInstUids: {},
    openDropdown: '',

    // Export & Sign tab
    exportSubTab: 'sign',
    signFilter: 'unconfirmed',
    signCategories: [],
    signDateFilter: 'ALL',
    signConfirmer: '羅懷恩',
    signApprover: '田裕僑',
    selectedSignIds: {},

    exportPreset: 'verified',
    exportSingleUid: '',
    exportCats: Object.fromEntries(FORM_TYPES.map(t => [t.id, t.id !== 'scale_mixue'])),
    exportScopeTag: '驗證範圍內',
    exportDateMode: 'roc',
    exportYearPreset: 'ALL',
    exportIncludeLists: true,
    exportIncludeResumes: true,
    exportIncludeSignatures: true,
    exportSupervisorStampDate: true,
    exportDateFrom: '',
    exportDateTo: '',

    labelBatchMode: 'latestDate',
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

  function normPlant(item) {
    if (!item) return '注春';
    if (item.plant === '香山') return '香山';
    if (item.plant === '注春') return '注春';
    return String(item.uid || '').startsWith('XS-') ? '香山' : '注春';
  }

  function getPlantMeta(plant) {
    return EXP.getPlantMeta(plant || state.currentPlant);
  }

  function getPlantInstruments(plant) {
    const p = plant || state.currentPlant;
    return state.instruments.filter(i => normPlant(i) === p);
  }

  function getPlantCalibrations(plant) {
    const p = plant || state.currentPlant;
    return state.calibrations.filter(c => normPlant(c) === p);
  }

  /** 香山內校共用注春的標準件做 ISO 追溯 */
  function getSharedStandardInstruments() {
    return state.instruments.filter(i => i.isStandard && i.status !== '報廢' && i.status !== '已轉號');
  }

  /** 偵測尚未改為「已轉號」的舊編號（例如備註為「轉儀器編號1F-Q-T-01」、「轉1F-Q-ST-02」） */
  function getLegacyTransferredInstruments(plant) {
    const list = plant ? getPlantInstruments(plant) : state.instruments;
    return list.filter(i => (i.status === '使用中' || i.status === '暫停使用') && /^轉/.test(String(i.note || '').trim()));
  }

  function statusBadgeClass(status) {
    if (status === '使用中') return 'bg-emerald-50 text-emerald-700';
    if (status === '已轉號') return 'bg-indigo-50 text-indigo-700';
    if (status === '報廢') return 'bg-slate-100 text-slate-500';
    return 'bg-orange-50 text-orange-700';
  }

  function getMissingSeedStats() {
    if (!window.CALIBRATION_SEED) return { insts: [], cals: [] };
    const existUids = new Set(state.instruments.map(i => i.uid));
    const existCalIds = new Set(state.calibrations.map(c => c.id));
    return {
      insts: (window.CALIBRATION_SEED.instruments || []).filter(i => !existUids.has(i.uid)),
      cals: (window.CALIBRATION_SEED.calibrations || []).filter(c => !existCalIds.has(c.id))
    };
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

  function normalizeNumStr(v) {
    return String(v == null ? '' : v)
      .replace(/[－−–—]/g, '-')
      .replace(/[．。]/g, '.')
      .replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFF10 + 48))
      .trim();
  }

  function parseNum(v) {
    if (v === '' || v === null || v === undefined) return null;
    const s = normalizeNumStr(v);
    if (!s || s === '-' || s === '.' || s === '-.') return null;
    const n = Number(s);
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
    window.__calToastTimer = setTimeout(() => { state.toast = null; renderToastOnly(); }, 3400);
  }

  function renderToastOnly() {
    const el = document.getElementById('calToast');
    if (!el) return;
    if (!state.toast) { el.className = 'hidden'; el.innerHTML = ''; return; }
    const bg = state.toast.type === 'error' ? 'bg-rose-600' : (state.toast.type === 'warn' ? 'bg-amber-600' : 'bg-teal-700');
    el.className = `fixed bottom-20 left-1/2 -translate-x-1/2 z-50 ${bg} text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold max-w-[92vw] animate-fade`;
    el.textContent = state.toast.msg;
  }

  // ==================== 自動連號引擎（防跳號／防重號） ====================
  function collectPlantCodes(plant) {
    const codes = [];
    getPlantInstruments(plant).forEach(i => {
      if (i.code) codes.push(i.code);
      if (Array.isArray(i.previousCodes)) i.previousCodes.forEach(pc => { if (pc) codes.push(pc); });
    });
    return codes;
  }

  function getPrefixOptionsForPlant(plant) {
    const seen = new Set();
    const defaults = plant === '香山'
      ? ['2F-P-E-', '2F-P-T-', '2F-P-S-', '食材區-冷藏-', '半成品區-冷凍-', '成品區-冷凍-']
      : ['1F-P-E-', '1F-P-T-', '1F-P-S-', '1F-Q-E-', '1F-Q-T-', '1F-Q-S-', '1F-Q-ST-', '1F-Q-SS-', '1F-Q-W-', '2F-P-E-', '2F-P-T-', 'COLD-'];
    defaults.forEach(p => seen.add(p));
    collectPlantCodes(plant).forEach(code => {
      // 略過日期流水號（如 2F-P-E-1150616-1）以免污染前綴選單
      const m = String(code).match(/^([A-Za-z0-9]+-[A-Za-z]+-[A-Za-z]+-|COLD-)(\d{1,3})$/);
      if (m) seen.add(m[1]);
    });
    return [...seen];
  }

  function computeNextCodeForPrefix(plant, prefix) {
    if (!prefix) return { nextCode: '', maxCode: '' };
    // 1F-/2F- 儀器流水號兩廠共用同一編碼序列（例：2F-P-E-53 在香山、2F-P-E-54 在注春），跨廠掃描避免撞號
    const isSharedSerial = /^[12]F-[A-Z]+-[A-Z]+-$/.test(prefix);
    const codes = isSharedSerial
      ? [...collectPlantCodes('注春'), ...collectPlantCodes('香山')]
      : collectPlantCodes(plant);
    // 支援數字流水號（例：1F-P-E-26 -> 1F-P-E-27）或字母流水號（例：食材區-冷藏-B -> 食材區-冷藏-C）
    let maxNum = 0;
    let padLen = 2;
    let maxCode = '';
    const escPfx = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const numRe = new RegExp('^' + escPfx + '(\\d{1,3})$');
    const alphaRe = new RegExp('^' + escPfx + '([A-Z])$');
    let maxCharCode = 0;
    let maxAlphaCode = '';

    codes.forEach(c => {
      const mn = String(c).match(numRe);
      if (mn) {
        const v = parseInt(mn[1], 10);
        if (v >= maxNum) { maxNum = v; padLen = Math.max(2, mn[1].length); maxCode = c; }
        return;
      }
      const ma = String(c).match(alphaRe);
      if (ma) {
        const cc = ma[1].charCodeAt(0);
        if (cc >= maxCharCode) { maxCharCode = cc; maxAlphaCode = c; }
      }
    });

    if (maxCharCode > 0 && maxNum === 0) {
      const nextChar = String.fromCharCode(Math.min(90, maxCharCode + 1));
      return { nextCode: prefix + nextChar, maxCode: maxAlphaCode };
    }
    const usePad = prefix === 'COLD-' ? 1 : padLen;
    const nextStr = String(maxNum + 1).padStart(usePad, '0');
    return { nextCode: prefix + nextStr, maxCode };
  }

  function pickDefaultPrefix(plant, formType, department, isStandard) {
    if (formType === 'cooler') return 'COLD-';
    if (formType === 'cold_room') return '食材區-冷藏-';
    if (plant === '香山') {
      if (formType === 'scale' || formType === 'scale_mixue') return '2F-P-E-';
      if (formType === 'thermometer' || formType === 'hygrometer') return '2F-P-T-';
      if (formType === 'brix_salt') return '2F-P-S-';
      return '2F-P-E-';
    }
    const deptChar = (department === '品保部') ? 'Q' : 'P';
    if (isStandard) {
      if (formType === 'weight') return '1F-Q-W-';
      if (formType === 'brix_salt') return '1F-Q-SS-';
      return '1F-Q-ST-';
    }
    if (formType === 'scale_mixue') return '2F-P-E-';
    if (formType === 'scale') return `1F-${deptChar}-E-`;
    if (formType === 'thermometer' || formType === 'hygrometer') return `1F-${deptChar}-T-`;
    if (formType === 'brix_salt') return `1F-${deptChar}-S-`;
    if (formType === 'weight') return '1F-Q-W-';
    return `1F-${deptChar}-E-`;
  }

  // ==================== 人員與角色輔助 ====================
  function ensureDefaultStaffMerged() {
    let profiles = Array.isArray(state.settings.staffProfiles) ? state.settings.staffProfiles.slice() : [];
    const existingNames = new Set(profiles.map(p => p.name));
    (state.settings.staff || []).forEach(n => {
      if (n && !existingNames.has(n)) {
        const def = DEFAULT_STAFF_PROFILES.find(d => d.name === n);
        profiles.push({ name: n, role: def ? def.role : '校驗/確認' });
        existingNames.add(n);
      }
    });
    DEFAULT_STAFF_PROFILES.forEach(def => {
      if (!existingNames.has(def.name)) {
        profiles.push({ name: def.name, role: def.role });
        existingNames.add(def.name);
      }
    });
    state.settings.staffProfiles = profiles;
    state.settings.staff = profiles.map(p => p.name);
    if (!state.settings.maintenance) {
      state.settings.maintenance = { retentionDays: 1825, archiveFolderId: '', lastArchiveAt: '', lastArchiveFolderUrl: '' };
    }
  }

  function getStaffProfiles() { ensureDefaultStaffMerged(); return state.settings.staffProfiles; }
  function getInternalStaff() { return getStaffProfiles().filter(p => p.role !== '外校機構'); }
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
    return getSharedStandardInstruments()
      .filter(i => i.status === '使用中')
      .map(i => ({ inst: i, due: getInstrumentDueInfo(i, latestMap) }))
      .filter(x => x.due.state === 'overdue' || x.due.state === 'soon')
      .sort((a, b) => (a.due.daysLeft ?? -999) - (b.due.daysLeft ?? -999));
  }

  function getAllLocations(list) {
    return [...new Set((list || getPlantInstruments()).map(i => i.location || '未設地點'))].sort();
  }

  // ==================== 本機 / 雲端同步 ====================
  function normalizeAllPlants() {
    state.instruments.forEach(i => { i.plant = normPlant(i); });
    state.calibrations.forEach(c => { c.plant = normPlant(c); });
  }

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
        normalizeAllPlants();
        // 本機模式若尚未包含 v2.0 新增的香山／米血資料，自動補齊（不覆蓋既有本機修改）
        if (!state.gasUrl && window.CALIBRATION_SEED) {
          const miss = getMissingSeedStats();
          if (miss.insts.length) state.instruments.push(...JSON.parse(JSON.stringify(miss.insts)));
          if (miss.cals.length) state.calibrations.push(...JSON.parse(JSON.stringify(miss.cals)));
          normalizeAllPlants();
        }
        ensureDefaultStaffMerged();
        return;
      }
    } catch (_) {}
    if (window.CALIBRATION_SEED) {
      const seed = JSON.parse(JSON.stringify(window.CALIBRATION_SEED));
      state.instruments = seed.instruments || [];
      state.calibrations = seed.calibrations || [];
      state.auditLogs = seed.auditLogs || [];
      normalizeAllPlants();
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
      normalizeAllPlants();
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

  function parseWeightGrams(name) {
    const m = String(name || '').match(/(\d+(?:\.\d+)?)\s*(kg|g)/i);
    if (!m) return 0;
    const v = Number(m[1]);
    return m[2].toLowerCase() === 'kg' ? v * 1000 : v;
  }

  /** 依磅秤各測點標準值（如 50g/100g/300g/5000g/15kg）自動拆解所需的標準砝碼組合 */
  function inferScaleWeightRefs(points) {
    const weights = getSharedStandardInstruments()
      .filter(s => s.formType === 'weight')
      .map(s => ({ code: s.code, grams: parseWeightGrams(s.name) }))
      .filter(w => w.grams > 0)
      .sort((a, b) => b.grams - a.grams);
    if (!weights.length) return [];
    const used = new Set();
    (points || []).forEach(p => {
      const val = parseNum(p.std);
      if (!val || val <= 0) return;
      let rem = p.unit === 'kg' ? val * 1000 : val;
      for (const w of weights) {
        if (rem >= w.grams - 0.001) {
          used.add(w.code);
          rem -= w.grams;
        }
      }
    });
    const ordered = getSharedStandardInstruments()
      .filter(s => s.formType === 'weight' && used.has(s.code))
      .map(s => s.code);
    if (ordered.length) return ordered;
    return getSharedStandardInstruments().filter(s => s.formType === 'weight').slice(0, 3).map(s => s.code);
  }

  function getLatestCalibrationForUid(uid) {
    let best = null;
    state.calibrations.forEach(c => {
      if (c.uid !== uid) return;
      if (!best || (c.date || '') > (best.date || '') || ((c.date || '') === (best.date || '') && (c.id || '') > (best.id || ''))) {
        best = c;
      }
    });
    return best;
  }

  function isDualReportInstrument(inst, existingReportNo) {
    if (inst && inst.formType === 'thermometer' && /紅外線/.test(String(inst.name || ''))) return true;
    return /探針\s*[:：]/.test(String(existingReportNo || ''));
  }

  function parseReportNos(raw, isDual) {
    const s = String(raw || '').trim();
    if (!isDual) return { ir: '', probe: '', single: s };
    if (!s) return { ir: '', probe: '', single: '' };
    const mIr = s.match(/紅外線\s*[:：]\s*([^/／\n]+)/);
    const mPr = s.match(/探針\s*[:：]\s*([^/／\n]+)/);
    if (mIr || mPr) {
      return { ir: mIr ? mIr[1].trim() : '', probe: mPr ? mPr[1].trim() : '', single: s };
    }
    const parts = s.split(/\s*[/／]\s*/);
    return { ir: (parts[0] || '').trim(), probe: (parts[1] || '').trim(), single: s };
  }

  function formatReportNos(d) {
    if (!d) return '';
    if (!d.isDualReport) return String(d.reportNo || '').trim();
    const ir = String(d.reportNoIr || '').trim();
    const pr = String(d.reportNoProbe || '').trim();
    const segs = [];
    if (ir) segs.push('紅外線:' + ir);
    if (pr) segs.push('探針:' + pr);
    return segs.join(' / ');
  }

  // ==================== 校正草稿建立器（支援新增 & 編輯既有紀錄） ====================
  function createDraftForInstrument(inst, isRetest = false, existingRec = null) {
    const ft = inst.formType;
    const isStd = Boolean(inst.isStandard);
    state.showNextDateOverride = false;
    state.stdRefsOpen = false;

    if (existingRec) {
      const pts = JSON.parse(JSON.stringify(existingRec.points || []));
      pts.forEach(p => {
        if (p.tol === undefined || p.tol === null) {
          if (ft === 'hygrometer') p.tol = (p.kind === 'rh' || String(p.unit || '').includes('RH')) ? 5 : 2;
          else if ((ft === 'scale' || ft === 'scale_mixue') && p.unit === 'kg') p.tol = (inst.toleranceValue || 20) / 1000;
          else p.tol = inst.toleranceValue || 2;
        }
        if (ft === 'hygrometer' && !p.kind) {
          p.kind = (String(p.unit || '').includes('RH') || String(p.label || '').includes('濕')) ? 'rh' : 'temp';
        }
      });
      const existRefs = Array.isArray(existingRec.stdRefs) ? existingRec.stdRefs.filter(Boolean) : [];
      const dualRep = isDualReportInstrument(inst, existingRec.reportNo);
      const repParsed = parseReportNos(existingRec.reportNo, dualRep);
      return {
        editingCalId: existingRec.id,
        uid: inst.uid,
        plant: normPlant(inst),
        code: inst.code,
        formType: ft,
        date: existingRec.date || todayISO(),
        nextDate: existingRec.nextDate || (inst.cycleMonths ? addMonthsISO(existingRec.date || todayISO(), inst.cycleMonths) : ''),
        calibrators: Array.isArray(existingRec.calibrators) && existingRec.calibrators.length ? existingRec.calibrators.slice() : [state.teamPrimary],
        externalLab: (existingRec.calibrators && existingRec.calibrators[0]) || getExternalLabs()[0] || '亞諾士',
        isExternal: Boolean(existingRec.isExternal || isStd),
        stdRefs: existRefs,
        points: pts,
        result: existingRec.result || '',
        isDualReport: dualRep,
        reportNo: repParsed.single,
        reportNoIr: repParsed.ir,
        reportNoProbe: repParsed.probe,
        reportNoPrefilled: false,
        prefilledFromDate: '',
        reportUrl: existingRec.reportUrl || '',
        note: existingRec.note || '',
        confirmedBy: existingRec.confirmedBy || '',
        confirmedAt: existingRec.confirmedAt || '',
        approvedBy: existingRec.approvedBy || '',
        approvedAt: existingRec.approvedAt || '',
        isRetest: Boolean(existingRec.isRetest),
        linkSuspend: false,
        linkResume: false,
        coolerNotifyMaint: true,
        coolerCanContinue: false,
        coolerBothBad: false
      };
    }

    const date = todayISO();
    const nextDate = inst.cycleMonths ? addMonthsISO(date, inst.cycleMonths) : '';
    const mem = state.batchStdMemory[ft] || null;
    const defRef = (!isStd && FORM_MAP[ft] && FORM_MAP[ft].defaultStdRef) ? FORM_MAP[ft].defaultStdRef : '';
    const prevRec = getLatestCalibrationForUid(inst.uid);
    const prevPts = (prevRec && Array.isArray(prevRec.points)) ? prevRec.points : [];
    let prefilledAny = false;
    const hasVal = (v) => v !== '' && v !== null && v !== undefined;

    let points = [];
    if (ft === 'scale') {
      const stds = (inst.stdValues && inst.stdValues.length) ? inst.stdValues : [50, 100, 300];
      const units = (inst.stdUnits && inst.stdUnits.length) ? inst.stdUnits : stds.map(() => 'g');
      points = stds.map((s, idx) => {
        const u = units[idx] || 'g';
        const tol = u === 'kg' ? ((inst.toleranceValue || 20) >= 1 ? (inst.toleranceValue || 20) / 1000 : (inst.toleranceValue || 0.02)) : (inst.toleranceValue || 20);
        const pp = prevPts[idx];
        const usePrev = pp && !pp.fault && Number(pp.std) === Number(s) && (pp.unit || 'g') === u && (hasVal(pp.m1) || hasVal(pp.m2) || hasVal(pp.m3));
        if (usePrev) prefilledAny = true;
        return {
          label: '標準' + (idx + 1), unit: u, std: s,
          m1: usePrev ? pp.m1 : s,
          m2: usePrev ? (hasVal(pp.m2) ? pp.m2 : pp.m1) : s,
          m3: usePrev ? (hasVal(pp.m3) ? pp.m3 : pp.m1) : s,
          diff: 0, tol, result: '合格'
        };
      });
    } else if (ft === 'scale_mixue') {
      const defStds = [50, 100, 200, 5, 10, 15];
      const defUnits = ['g', 'g', 'g', 'kg', 'kg', 'kg'];
      points = defStds.map((s, idx) => {
        const u = defUnits[idx];
        const pp = prevPts[idx];
        const usePrev = pp && !pp.fault && Number(pp.std) === Number(s) && (pp.unit || u) === u && (hasVal(pp.m1) || hasVal(pp.m2) || hasVal(pp.m3));
        if (usePrev) prefilledAny = true;
        return {
          label: `標準${idx < 3 ? idx + 1 : idx - 2}(${u})`, unit: u, std: s,
          m1: usePrev ? pp.m1 : s,
          m2: usePrev ? (hasVal(pp.m2) ? pp.m2 : pp.m1) : s,
          m3: usePrev ? (hasVal(pp.m3) ? pp.m3 : pp.m1) : s,
          diff: 0, tol: u === 'g' ? 20 : 0.02, result: '合格'
        };
      });
    } else if (ft === 'thermometer') {
      const count = Math.max(3, prevPts.length || 3);
      points = Array.from({ length: count }, (_, i) => {
        const pp = prevPts[i];
        const stdV = (mem && hasVal(mem[i])) ? mem[i] : (pp && !pp.fault && hasVal(pp.std) ? pp.std : '');
        const measV = (pp && !pp.fault && hasVal(pp.meas)) ? pp.meas : '';
        if (hasVal(measV)) prefilledAny = true;
        return {
          label: (pp && pp.label) || ['高溫點', '中溫點', '低溫點'][i] || ('測點' + (i + 1)),
          unit: '℃', std: stdV, meas: measV, diff: null, tol: inst.toleranceValue || 2, result: ''
        };
      });
    } else if (ft === 'brix_salt') {
      const u = inst.name.includes('鹽度計') ? '%鹽度' : '%';
      const pp = prevPts[0];
      const stdV = (mem && hasVal(mem[0])) ? mem[0] : (pp && !pp.fault && hasVal(pp.std) ? pp.std : (isStd ? 60 : 0));
      const measV = (pp && !pp.fault && hasVal(pp.meas)) ? pp.meas : '';
      if (hasVal(measV)) prefilledAny = true;
      points = [{
        label: (pp && pp.label) || '測點1', unit: (pp && pp.unit) || u,
        std: stdV, meas: measV, diff: null, tol: inst.toleranceValue || 0.5, result: ''
      }];
    } else if (ft === 'hygrometer') {
      const ppT = prevPts.find(p => p.kind === 'temp' || String(p.label || '').includes('溫')) || prevPts[0];
      const ppR = prevPts.find(p => p.kind === 'rh' || String(p.label || '').includes('濕')) || prevPts[1];
      const tStd = (mem && hasVal(mem.temp)) ? mem.temp : (ppT && !ppT.fault && hasVal(ppT.std) ? ppT.std : '');
      const tMeas = (ppT && !ppT.fault && hasVal(ppT.meas)) ? ppT.meas : '';
      const rStd = (mem && hasVal(mem.rh)) ? mem.rh : (ppR && !ppR.fault && hasVal(ppR.std) ? ppR.std : '');
      const rMeas = (ppR && !ppR.fault && hasVal(ppR.meas)) ? ppR.meas : '';
      if (hasVal(tMeas) || hasVal(rMeas)) prefilledAny = true;
      points = [
        { label: '溫度1', kind: 'temp', unit: '℃', std: tStd, meas: tMeas, diff: null, tol: 2, result: '' },
        { label: '濕度1', kind: 'rh', unit: '%RH', std: rStd, meas: rMeas, diff: null, tol: 5, result: '' }
      ];
    } else if (ft === 'weight') {
      const m = inst.name.match(/(\d+(?:\.\d+)?)\s*(kg|g)/i);
      const defStd = m ? Number(m[1]) : 50;
      const unit = m ? m[2].toLowerCase() : 'g';
      const tol = (unit === 'kg' && (inst.toleranceText || '').includes('g') && !(inst.toleranceText || '').includes('kg'))
        ? (inst.toleranceValue || 5) / 1000 : (inst.toleranceValue || 2);
      const pp = prevPts[0];
      const stdV = (pp && !pp.fault && hasVal(pp.std)) ? pp.std : defStd;
      const measV = (pp && !pp.fault && hasVal(pp.meas)) ? pp.meas : '';
      if (hasVal(measV)) prefilledAny = true;
      points = [{ label: '標準砝碼', unit, std: stdV, meas: measV, diff: null, tol, result: '' }];
    } else if (ft === 'cooler') {
      const leftCal = state.teamPrimary || '黃鈺婷';
      const rightCal = state.teamSecondary || leftCal;
      const templates = [
        { probe: '左', label: '左探針-低溫', calibrator: leftCal },
        { probe: '左', label: '左探針-高溫', calibrator: leftCal },
        { probe: '右', label: '右探針-低溫', calibrator: rightCal },
        { probe: '右', label: '右探針-高溫', calibrator: rightCal }
      ];
      points = templates.map((t, idx) => {
        const pp = prevPts.find(p => p.probe === t.probe && p.label === t.label) || prevPts[idx];
        const okPrev = pp && !pp.fault;
        const stdV = okPrev && hasVal(pp.std) ? pp.std : '';
        const measV = okPrev && hasVal(pp.meas) ? pp.meas : '';
        if (hasVal(measV)) prefilledAny = true;
        return {
          probe: t.probe, label: t.label, unit: '℃', calibrator: t.calibrator,
          fault: false, std: stdV, meas: measV, diff: null, tol: 2, result: ''
        };
      });
    } else if (ft === 'cold_room') {
      const pp = prevPts[0];
      const stdV = (pp && !pp.fault && hasVal(pp.std)) ? pp.std : '';
      const measV = (pp && !pp.fault && hasVal(pp.meas)) ? pp.meas : '';
      if (hasVal(measV)) prefilledAny = true;
      points = [{ label: '庫溫面板比對', unit: '℃', std: stdV, meas: measV, diff: null, tol: 2, result: '' }];
    } else {
      const pp = prevPts[0];
      const stdV = (pp && !pp.fault && hasVal(pp.std)) ? pp.std : '';
      const measV = (pp && !pp.fault && hasVal(pp.meas)) ? pp.meas : '';
      if (hasVal(measV)) prefilledAny = true;
      points = [{ label: '測點1', unit: inst.minUnit || '', std: stdV, meas: measV, diff: null, tol: inst.toleranceValue || 1, result: '' }];
    }

    const activeCalibrators = isStd
      ? [getExternalLabs()[0] || '亞諾士']
      : [state.teamPrimary, state.teamSecondary].filter(Boolean);

    const initStdRefs = isStd
      ? []
      : ((ft === 'scale' || ft === 'scale_mixue')
          ? inferScaleWeightRefs(points)
          : (defRef ? [defRef] : []));

    // 外校報告編號自動帶入：同次巡檢剛輸入的同類外校編號優先，否則帶入本儀器上次紀錄的報告編號
    const sessionReportMem = (state.batchStdMemory && state.batchStdMemory.__extReportNo && state.batchStdMemory.__extReportNo[ft]) || '';
    const lastHistWithReport = state.calibrations
      .filter(c => c.uid === inst.uid && c.reportNo)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
    const autoReportRaw = (isStd && sessionReportMem)
      ? sessionReportMem
      : ((prevRec && prevRec.reportNo) || (lastHistWithReport && lastHistWithReport.reportNo) || '');
    const dualRep = isDualReportInstrument(inst, autoReportRaw);
    const repParsed = parseReportNos(autoReportRaw, dualRep);

    return {
      editingCalId: '',
      uid: inst.uid,
      plant: normPlant(inst),
      code: inst.code,
      formType: ft,
      date,
      nextDate,
      calibrators: activeCalibrators.length ? [...new Set(activeCalibrators)] : [state.currentUser],
      externalLab: getExternalLabs()[0] || '亞諾士',
      isExternal: isStd,
      stdRefs: initStdRefs,
      points,
      result: '',
      isDualReport: dualRep,
      reportNo: repParsed.single,
      reportNoIr: repParsed.ir,
      reportNoProbe: repParsed.probe,
      reportNoPrefilled: Boolean(autoReportRaw),
      prefilledFromDate: prefilledAny && prevRec ? (prevRec.date || '') : '',
      reportUrl: '',
      note: '',
      confirmedBy: '',
      confirmedAt: '',
      approvedBy: '',
      approvedAt: '',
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
      if (onePass && anyBad) d.coolerCanContinue = true;
      else if (!onePass && anyBad) d.coolerBothBad = true;
    }

    d.result = !hasAny ? '' : (hasFault ? '故障' : (hasFail ? '不合格' : '合格'));
  }

  // ==================== 巡檢清單（廠區隔離 ＋ 一般件/標準件分離 ＋ 多選區域與分類 ＋ 快搜） ====================
  function getPatrolList(latestMap) {
    const plantInsts = getPlantInstruments();
    let list = plantInsts.filter(i => {
      if (state.calMode === 'standard') return Boolean(i.isStandard) && i.status !== '報廢' && i.status !== '已轉號';
      return !i.isStandard && i.masterGroup === state.patrolMasterGroup;
    });

    const q = (state.patrolSearch || '').trim().toLowerCase();

    if (state.calMode === 'standard') {
      if (q) list = list.filter(i => [i.code, i.name, i.location].join(' ').toLowerCase().includes(q));
      return list.sort((a, b) => (getInstrumentDueInfo(a, latestMap).daysLeft ?? 999) - (getInstrumentDueInfo(b, latestMap).daysLeft ?? 999));
    }

    if (state.patrolStatus === 'due') {
      list = list.filter(i => {
        const s = getInstrumentDueInfo(i, latestMap).state;
        return s === 'overdue' || s === 'soon';
      });
    } else if (state.patrolStatus === 'suspended') {
      list = list.filter(i => i.status === '暫停使用');
    } else if (state.patrolStatus === 'active_and_suspended') {
      list = list.filter(i => (i.status === '使用中' && i.cycle !== '免校') || i.status === '暫停使用');
    } else {
      list = list.filter(i => i.status === '使用中' && i.cycle !== '免校');
    }

    if (Array.isArray(state.patrolLocations) && state.patrolLocations.length > 0) {
      list = list.filter(i => state.patrolLocations.includes(i.location || '未設地點'));
    }
    if (Array.isArray(state.patrolCategories) && state.patrolCategories.length > 0) {
      list = list.filter(i => state.patrolCategories.includes(i.formType));
    }
    if (q) {
      list = list.filter(i => [i.code, i.name, i.location, ...(i.previousCodes || [])].join(' ').toLowerCase().includes(q));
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
    const plantCals = getPlantCalibrations();
    const pendingConfirm = plantCals.filter(c => !c.confirmedBy).length;
    const pendingApprove = plantCals.filter(c => c.confirmedBy && !c.approvedBy).length;
    const missingSeed = (state.mode === 'cloud' && window.CALIBRATION_SEED) ? getMissingSeedStats() : { insts: [], cals: [] };
    const legacyTransferred = getLegacyTransferredInstruments();

    mount.innerHTML = `
      <div class="min-h-screen pb-24">
        ${renderHeader()}
        ${state.offlineQueue.length ? renderOfflineBanner() : ''}
        ${state.authError ? renderAuthBanner() : ''}
        ${(state.mode === 'cloud' && (missingSeed.insts.length > 0 || missingSeed.cals.length > 0)) ? renderMissingSeedBanner(missingSeed) : ''}
        ${legacyTransferred.length ? renderLegacyTransferredBanner(legacyTransferred) : ''}
        <main class="max-w-5xl mx-auto px-2.5 sm:px-5 pt-3 space-y-3">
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
    const isXS = state.currentPlant === '香山';
    const zcCount = getPlantInstruments('注春').length;
    const xsCount = getPlantInstruments('香山').length;
    const dot = state.mode === 'cloud'
      ? '<span class="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 whitespace-nowrap shrink-0"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>雲端</span>'
      : '<button onclick="CAL_APP.switchTab(\'settings\')" class="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 whitespace-nowrap shrink-0"><span class="w-2 h-2 rounded-full bg-amber-500"></span>本機</button>';

    return `
      <header class="header-blur sticky top-0 z-30">
        <div class="max-w-5xl mx-auto px-2.5 sm:px-5 pt-2 pb-1.5 space-y-1.5">
          <!-- 第 1 列：標題 ＋ 雲端狀態 ＋ 精簡人員選單（不截斷、不直排） -->
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <img src="./icon.png" alt="logo" class="w-7 h-7 sm:w-8 sm:h-8 rounded-xl shrink-0" />
              <h1 class="text-sm sm:text-base font-extrabold text-slate-900 whitespace-nowrap">${isXS ? '香山' : '注春'}儀器校正</h1>
              ${dot}
            </div>

            <div class="flex items-center gap-1.5 shrink-0">
              <select aria-label="切換操作人員" onchange="CAL_APP.switchCurrentUser(this.value)" class="border border-slate-200 rounded-xl px-2 py-1 text-xs font-bold bg-slate-50 text-slate-800 max-w-[105px] sm:max-w-none">
                ${internalStaff.map(p => `<option value="${esc(p.name)}" ${state.currentUser === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
              </select>
              ${state.mode === 'cloud' ? `
                <button onclick="CAL_APP.syncNow()" title="重新同步" class="px-2 py-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 shrink-0">
                  ${state.syncing ? '...' : '🔄'}
                </button>` : ''}
            </div>
          </div>

          <!-- 第 2 列：注春 ／ 香山 獨立廠區切換 -->
          <div class="grid grid-cols-2 gap-1.5 p-0.5 bg-slate-100 rounded-xl">
            <button type="button" onclick="CAL_APP.switchPlant('注春')" class="py-1.5 px-2 rounded-lg text-xs font-extrabold transition flex items-center justify-center gap-1 ${!isXS ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}">
              <span>🏢 注春</span>
              <span class="text-[10px] ${!isXS ? 'text-teal-100' : 'text-slate-400'}">(${zcCount})</span>
            </button>
            <button type="button" onclick="CAL_APP.switchPlant('香山')" class="py-1.5 px-2 rounded-lg text-xs font-extrabold transition flex items-center justify-center gap-1 ${isXS ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}">
              <span>🏭 香山</span>
              <span class="text-[10px] ${isXS ? 'text-amber-100' : 'text-slate-400'}">(${xsCount})</span>
            </button>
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

  function renderMissingSeedBanner(miss) {
    return `
      <div class="bg-indigo-700 text-white px-3 sm:px-4 py-2 text-xs">
        <div class="max-w-5xl mx-auto flex items-center justify-between gap-2 flex-wrap">
          <span class="font-bold">✨ 偵測到新資料尚未匯入雲端：${miss.insts.length} 台設備（含香山＋移入米血區凍庫）、${miss.cals.length} 筆紀錄</span>
          <button onclick="CAL_APP.pushSeedToCloud()" class="px-3 py-1.5 rounded-xl bg-white text-indigo-800 font-extrabold shrink-0">🚀 一鍵補匯入（不覆蓋舊資料）</button>
        </div>
      </div>`;
  }

  function renderLegacyTransferredBanner(list) {
    const codes = list.map(i => i.code).join('、');
    return `
      <div class="bg-violet-700 text-white px-3 sm:px-4 py-2 text-xs">
        <div class="max-w-5xl mx-auto flex items-center justify-between gap-2 flex-wrap">
          <span class="font-bold">🔀 偵測到 ${list.length} 筆已轉號舊編號仍在待校清單中（${esc(codes)}）</span>
          <button onclick="CAL_APP.fixLegacyTransferredCodes()" class="px-3 py-1.5 rounded-xl bg-white text-violet-800 font-extrabold shrink-0">✅ 一鍵改為「已轉號」${state.mode === 'cloud' ? '並同步雲端' : ''}</button>
        </div>
      </div>`;
  }

  function renderBottomNav(pendingSignTotal) {
    const isXS = state.currentPlant === '香山';
    const activeCls = isXS ? 'text-amber-700 bg-amber-50 font-extrabold' : 'text-teal-700 bg-teal-50 font-extrabold';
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
              <button onclick="CAL_APP.switchTab('${t.id}')" class="relative flex flex-col items-center justify-center py-1 rounded-xl transition ${active ? activeCls : 'text-slate-500 font-semibold'}">
                <span class="text-base leading-none">${t.icon}</span>
                <span class="text-[11px] mt-0.5">${t.label}</span>
                ${t.badge ? `<span class="absolute top-0.5 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">${t.badge > 99 ? '99+' : t.badge}</span>` : ''}
              </button>`;
          }).join('')}
        </div>
      </nav>`;
  }

  // ==================== 分頁 1：總覽看板（依目前廠區獨立顯示） ====================
  function renderDashboard(latestMap, stdAlerts, pendingConfirm, pendingApprove) {
    const plantInsts = getPlantInstruments();
    const isXS = state.currentPlant === '香山';
    const brandBtn = isXS ? 'bg-amber-600 hover:bg-amber-700' : 'bg-teal-700 hover:bg-teal-800';
    const activeNonExempt = plantInsts.filter(i => i.status === '使用中' && i.cycle !== '免校' && i.cycleMonths > 0);
    const overdue = activeNonExempt.filter(i => getInstrumentDueInfo(i, latestMap).state === 'overdue');
    const dueSoon = activeNonExempt.filter(i => getInstrumentDueInfo(i, latestMap).state === 'soon');
    const suspended = plantInsts.filter(i => i.status === '暫停使用');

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
      <!-- 共用標準件防呆精簡條（注春與香山皆共用注春標準件） -->
      ${stdAlerts.length ? `
        <div class="card-surface border-rose-200 bg-rose-50/70 px-3.5 py-2.5">
          <div class="flex items-center justify-between gap-2">
            <button onclick="CAL_APP.toggleStdAlert()" class="flex items-center gap-2 text-left min-w-0">
              <span class="w-2 h-2 rounded-full bg-rose-600 shrink-0"></span>
              <span class="text-xs font-extrabold text-rose-900 truncate">共用標準件防呆：${stdAlerts.length} 台已到期或 45 天內到期</span>
            </button>
            <div class="flex items-center gap-2 shrink-0">
              <button onclick="CAL_APP.goSharedStandard()" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold">標準件外校</button>
              <button onclick="CAL_APP.toggleStdAlert()" class="text-xs font-bold text-rose-700">${state.stdAlertExpanded ? '▲' : '▼'}</button>
            </div>
          </div>
          ${state.stdAlertExpanded ? `
            <div class="mt-2.5 pt-2.5 border-t border-rose-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 animate-fade">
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
        <div class="card-surface border-emerald-200 bg-emerald-50/60 px-3.5 py-2 text-xs font-bold text-emerald-800 flex items-center justify-between">
          <span>✅ 共用標準件效期正常${isXS ? '（香山共用注春標準件）' : ''}</span>
          <button onclick="CAL_APP.goSharedStandard()" class="text-emerald-700 underline text-[11px] shrink-0">查看</button>
        </div>`}

      <!-- 4 大極簡 KPI 卡片 -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <button onclick="CAL_APP.goCalMode('general', 'due')" class="card-surface p-3.5 text-left hover:border-slate-300 transition">
          <div class="text-xs font-bold text-slate-500">已逾期未校</div>
          <div class="text-2xl font-black tabular-nums mt-0.5 ${overdue.length ? 'text-rose-600' : 'text-emerald-600'}">${overdue.length}</div>
          <div class="text-[11px] text-slate-400 mt-0.5">進入巡檢 →</div>
        </button>
        <button onclick="CAL_APP.goCalMode('general', 'due')" class="card-surface p-3.5 text-left hover:border-slate-300 transition">
          <div class="text-xs font-bold text-slate-500">30 天內到期</div>
          <div class="text-2xl font-black tabular-nums mt-0.5 ${dueSoon.length ? 'text-amber-600' : 'text-slate-700'}">${dueSoon.length}</div>
          <div class="text-[11px] text-slate-400 mt-0.5">${esc(getPlantMeta().companyName)}</div>
        </button>
        <button onclick="CAL_APP.goCalMode('general', 'suspended')" class="card-surface p-3.5 text-left hover:border-slate-300 transition">
          <div class="text-xs font-bold text-slate-500">暫停／備機</div>
          <div class="text-2xl font-black tabular-nums mt-0.5 text-orange-600">${suspended.length}</div>
          <div class="text-[11px] text-slate-400 mt-0.5">複校或啟用 →</div>
        </button>
        <button onclick="CAL_APP.openExportSubTab('sign')" class="card-surface p-3.5 text-left hover:border-slate-300 transition">
          <div class="text-xs font-bold text-slate-500">待簽核紀錄</div>
          <div class="text-2xl font-black tabular-nums mt-0.5 ${isXS ? 'text-amber-700' : 'text-teal-700'}">${pendingConfirm + pendingApprove}</div>
          <div class="text-[11px] text-slate-400 mt-0.5">確認 ${pendingConfirm}｜主管 ${pendingApprove}</div>
        </button>
      </div>

      <!-- 急迫到期清單 -->
      <section class="card-surface p-3.5 sm:p-4">
        <div class="flex items-center justify-between gap-2 flex-wrap mb-2.5">
          <h2 class="text-sm font-extrabold text-slate-900">近期需校正清單（${urgentList.length} 台）</h2>
          ${!isXS ? `
            <select onchange="CAL_APP.setStateField('dashUrgentFilter', this.value)" class="border border-slate-200 rounded-xl px-2.5 py-1 text-xs font-bold bg-slate-50">
              <option value="ALL" ${state.dashUrgentFilter === 'ALL' ? 'selected' : ''}>全部件別</option>
              <option value="general" ${state.dashUrgentFilter === 'general' ? 'selected' : ''}>僅一般件</option>
              <option value="standard" ${state.dashUrgentFilter === 'standard' ? 'selected' : ''}>僅標準件</option>
            </select>` : ''}
        </div>
        ${urgentList.length ? `
          <div class="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            ${urgentList.slice(0, 15).map(inst => {
              const due = getInstrumentDueInfo(inst, latestMap);
              const badge = due.state === 'overdue' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200';
              return `
                <div class="py-2 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span class="font-bold text-sm text-slate-900">${esc(inst.code)}</span>
                      <span class="text-xs text-slate-500 truncate">${esc(inst.name)}</span>
                      ${inst.isStandard ? '<span class="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-bold shrink-0">標準件</span>' : ''}
                    </div>
                    <div class="text-[11px] text-slate-400">${esc(inst.location || '-')}｜到期：${due.nextDate ? fmtROC(due.nextDate) : '無紀錄'}</div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span class="px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge}">${esc(due.label)}</span>
                    <button onclick="CAL_APP.startCalibrate('${inst.uid}')" class="px-2.5 py-1 rounded-lg ${brandBtn} text-white text-xs font-bold">校正</button>
                  </div>
                </div>`;
            }).join('')}
          </div>` : '<div class="text-center py-5 text-xs text-slate-400">目前無逾期或即將到期項目</div>'}
      </section>

      <!-- 年度校正行事曆 -->
      <section class="card-surface p-3.5 sm:p-4">
        <div class="flex items-center justify-between gap-2 mb-2.5">
          <h2 class="text-sm font-extrabold text-slate-900">年度校正行事曆（民國 ${year - 1911} 年）</h2>
          <select onchange="CAL_APP.setCalYear(Number(this.value))" class="border border-slate-200 rounded-xl px-2 py-1 text-xs font-bold bg-slate-50 tabular-nums">
            ${[year - 1, year, year + 1].map(y => `<option value="${y}" ${y === year ? 'selected' : ''}>民國 ${y - 1911} 年 (${y})</option>`).join('')}
          </select>
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          ${monthsData.map((items, idx) => {
            const m = idx + 1;
            const stdCnt = items.filter(x => x.inst.isStandard).length;
            const isSel = state.selectedCalMonth === m;
            return `
              <button onclick="CAL_APP.selectCalMonth(${m})" class="p-2 rounded-xl border text-left transition ${isSel ? (isXS ? 'border-amber-600 bg-amber-50/70' : 'border-teal-600 bg-teal-50/70') : 'border-slate-200 bg-white hover:border-slate-300'}">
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
                  <button onclick="CAL_APP.startCalibrate('${inst.uid}')" class="px-2 py-1 rounded-lg ${brandBtn} text-white text-[11px] font-bold shrink-0">校正</button>
                </div>`).join('') || '<div class="text-xs text-slate-400">本月無排程</div>'}
            </div>
          </div>` : ''}
      </section>`;
  }

  // ==================== 通用多選勾選下拉元件（支援區域 & 分類多選） ====================
  function renderMultiCheckDropdown(key, items, selectedArr, label, allLabel, titleText) {
    const isOpen = state.openDropdown === key;
    const count = selectedArr.length;
    const labelMap = Object.fromEntries(items.map(it => [it.value, it.label]));
    const text = count === 0
      ? allLabel
      : (count <= 2 ? selectedArr.map(v => labelMap[v] || v).join('、') : `已選 ${count} 項`);
    return `
      <div class="relative">
        ${label ? `<label class="ui-label">${label}</label>` : ''}
        <button type="button" onclick="event.stopPropagation(); CAL_APP.toggleDropdown('${key}')" class="ui-select text-left flex items-center justify-between gap-1">
          <span class="truncate ${count ? 'text-teal-800 font-bold' : ''}">${esc(text)}</span>
          <span class="text-[10px] text-slate-400 shrink-0">${isOpen ? '▲' : '▼'}</span>
        </button>
        ${isOpen ? `
          <div onclick="event.stopPropagation()" class="absolute left-0 right-0 mt-1 z-30 bg-white border border-slate-200 rounded-xl shadow-xl p-2 space-y-1.5 min-w-[190px] animate-fade">
            <div class="flex items-center justify-between pb-1.5 border-b border-slate-100 text-[11px]">
              <span class="font-bold text-slate-500">${esc(titleText || '可勾選多項')}</span>
              <div class="flex items-center gap-2">
                <button type="button" onclick="CAL_APP.clearMultiCheck('${key}')" class="text-teal-700 font-bold hover:underline">${key === 'draftStdRefs' ? '清除' : '全部'}</button>
                <button type="button" onclick="CAL_APP.toggleDropdown('')" class="text-slate-500 font-bold">完成</button>
              </div>
            </div>
            <div class="max-h-52 overflow-y-auto space-y-0.5">
              ${items.map(it => {
                const checked = selectedArr.includes(it.value);
                return `
                  <label class="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs">
                    <input type="checkbox" ${checked ? 'checked' : ''} onchange="CAL_APP.toggleMultiCheck('${key}', '${esc(it.value)}')" class="w-3.5 h-3.5 accent-teal-700 shrink-0" />
                    <span class="${checked ? 'font-bold text-teal-900' : 'text-slate-700'} truncate">${esc(it.label)}</span>
                  </label>`;
              }).join('')}
            </div>
          </div>` : ''}
      </div>`;
  }

  // ==================== 分頁 2：校正輸入（手機極簡版：可收合篩選 ＋ 多選分類/地點 ＋ 快搜 ＋ 全自動下次日期） ====================
  function renderCalibrateTab(latestMap) {
    const plantInsts = getPlantInstruments();
    const isXS = state.currentPlant === '香山';
    const patrolList = getPatrolList(latestMap);
    const generalInstCount = plantInsts.filter(i => !i.isStandard && i.masterGroup === 'instrument' && i.status === '使用中' && i.cycle !== '免校').length;
    const generalEqpCount = plantInsts.filter(i => !i.isStandard && i.masterGroup === 'equipment' && i.status === '使用中' && i.cycle !== '免校').length;
    const stdCount = plantInsts.filter(i => i.isStandard && i.status !== '報廢' && i.status !== '已轉號').length;

    const groupItems = plantInsts.filter(i => !i.isStandard && i.masterGroup === state.patrolMasterGroup);
    const locOptions = getAllLocations(groupItems).map(l => ({ value: l, label: l }));
    const catOptions = FORM_TYPES
      .filter(t => t.masterGroup === state.patrolMasterGroup && !['weight', 'other'].includes(t.id) && groupItems.some(i => i.formType === t.id))
      .map(t => ({ value: t.id, label: t.label }));

    let selInst = patrolList.find(i => i.uid === state.selectedUid) || null;
    if (!selInst && state.calDraft && state.calDraft.editingCalId) {
      selInst = state.instruments.find(i => i.uid === state.calDraft.uid) || null;
    }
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

    const statusLabelMap = { due: '到期優先', all: '全部使用中', active_and_suspended: '使用中＋暫停/備機', suspended: '暫停/備機' };
    const activeFilterCount = (state.patrolLocations.length ? 1 : 0) + (state.patrolCategories.length ? 1 : 0) + (state.patrolStatus !== 'due' ? 1 : 0);
    const filterSummary = [
      statusLabelMap[state.patrolStatus] || '到期優先',
      state.patrolLocations.length ? `${state.patrolLocations.length}區` : '',
      state.patrolCategories.length ? state.patrolCategories.map(c => (FORM_MAP[c] && FORM_MAP[c].label) || c).join('/') : ''
    ].filter(Boolean).join('・');

    return `
      <!-- 1. 頂部分流：量規 / 設備 / 標準件（手機單行不擁擠） -->
      <div class="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-2xl">
        <button onclick="CAL_APP.setCalGroup('general', 'instrument')" class="py-2 px-1 rounded-xl text-[11px] sm:text-xs font-extrabold transition truncate ${state.calMode === 'general' && state.patrolMasterGroup === 'instrument' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'}">
          📏 量規 (${generalInstCount})
        </button>
        <button onclick="CAL_APP.setCalGroup('general', 'equipment')" class="py-2 px-1 rounded-xl text-[11px] sm:text-xs font-extrabold transition truncate ${state.calMode === 'general' && state.patrolMasterGroup === 'equipment' ? 'bg-white text-sky-800 shadow-xs' : 'text-slate-600'}">
          ❄️ 設備 (${generalEqpCount})
        </button>
        <button onclick="CAL_APP.setCalGroup('standard', 'instrument')" class="py-2 px-1 rounded-xl text-[11px] sm:text-xs font-extrabold transition truncate ${state.calMode === 'standard' ? 'bg-white text-purple-800 shadow-xs' : 'text-slate-600'}">
          ⭐ 標準件 (${stdCount})
        </button>
      </div>

      ${state.calMode === 'standard' && stdCount === 0 && isXS ? `
        <div class="card-surface p-5 text-center space-y-2.5 bg-purple-50/50 border-purple-200">
          <div class="text-sm font-extrabold text-purple-900">⭐ 香山共用注春標準件（10 件）</div>
          <p class="text-xs text-slate-600">香山內校時可直接於表單選用注春的標準件做 ISO 追溯；若要登錄標準件外校報告，請切換至注春廠區。</p>
          <button onclick="CAL_APP.goSharedStandard()" class="px-4 py-2 rounded-xl bg-purple-700 text-white text-xs font-extrabold">前往注春標準件外校 →</button>
        </div>` : `

      <!-- 2. 手機精簡選單與快搜（預設收合進階篩選，一打開就看得到表單） -->
      <section class="card-surface p-3 sm:p-4 space-y-2.5">
        ${state.calMode === 'general' ? `
          <div class="flex items-center justify-between gap-2">
            <button type="button" onclick="CAL_APP.togglePatrolFilter()" class="inline-flex items-center gap-1.5 text-xs font-extrabold ${activeFilterCount ? 'text-teal-800 bg-teal-50 border-teal-200' : 'text-slate-700 bg-slate-50 border-slate-200'} border px-2.5 py-1.5 rounded-xl">
              <span>🎛️ 篩選</span>
              <span class="text-[11px] font-semibold text-slate-500 max-w-[170px] sm:max-w-none truncate">${esc(filterSummary)}</span>
              <span class="text-[10px]">${state.patrolFilterOpen ? '▲' : '▼'}</span>
            </button>
            <input type="text" value="${esc(state.patrolSearch)}" oninput="CAL_APP.setPatrolSearch(this.value)" placeholder="🔍 搜編號/名稱..." class="w-36 sm:w-52 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold bg-slate-50 focus:bg-white focus:outline-none focus:border-teal-600" />
          </div>

          ${state.patrolFilterOpen ? `
            <div class="pt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-2 animate-fade">
              <div class="col-span-2 sm:col-span-1">
                <label class="ui-label">巡檢清單範圍</label>
                <select onchange="CAL_APP.setPatrolFilterField('patrolStatus', this.value)" class="ui-select">
                  <option value="due" ${state.patrolStatus === 'due' ? 'selected' : ''}>⏰ 到期優先（逾期／30天內）</option>
                  <option value="all" ${state.patrolStatus === 'all' ? 'selected' : ''}>📋 全部使用中</option>
                  <option value="active_and_suspended" ${state.patrolStatus === 'active_and_suspended' ? 'selected' : ''}>📋 使用中＋暫停／備機</option>
                  <option value="suspended" ${state.patrolStatus === 'suspended' ? 'selected' : ''}>🔧 僅暫停使用／備機</option>
                </select>
              </div>
              ${renderMultiCheckDropdown('patrolLoc', locOptions, state.patrolLocations, '使用地點（多選）', '全部區域', '可勾選多個區域')}
              ${renderMultiCheckDropdown('patrolCat', catOptions, state.patrolCategories, (state.patrolMasterGroup === 'equipment' ? '設備' : '儀器') + '分類（多選）', '全部分類', '可勾選多個分類')}
            </div>` : ''}` : ''}

        <!-- 目標儀器下拉 ＋ 精簡上下台切換與進度條 -->
        <div class="flex items-center gap-1.5">
          <select aria-label="選擇要校正的儀器" onchange="CAL_APP.selectCalInstrument(this.value)" class="ui-select font-bold flex-1 min-w-0">
            ${patrolList.length ? patrolList.map(inst => {
              const due = getInstrumentDueInfo(inst, latestMap);
              const lat = latestMap[inst.uid];
              const doneMark = (lat && lat.result === '合格' && daysBetween(lat.date, todayISO()) <= 25) ? '✅ ' : '';
              const suspMark = inst.status === '暫停使用' ? '🔧 ' : '';
              return `<option value="${inst.uid}" ${inst.uid === state.selectedUid ? 'selected' : ''}>${doneMark}${suspMark}${esc(inst.code)}｜${esc(inst.name)}（${esc(inst.location || '-')}・${esc(due.label)}）</option>`;
            }).join('') : '<option value="">此篩選條件下無設備（點上方篩選切換全部）</option>'}
          </select>
          ${patrolList.length > 1 ? `
            <button type="button" ${curIdx <= 0 ? 'disabled' : ''} onclick="CAL_APP.stepPatrol(-1)" title="上一台" class="px-2.5 py-2 rounded-xl border border-slate-300 bg-white disabled:opacity-35 text-xs font-extrabold shrink-0">◀</button>
            <button type="button" ${curIdx < 0 || curIdx >= patrolList.length - 1 ? 'disabled' : ''} onclick="CAL_APP.stepPatrol(1)" title="下一台" class="px-2.5 py-2 rounded-xl border border-slate-300 bg-white disabled:opacity-35 text-xs font-extrabold shrink-0">▶</button>` : ''}
        </div>

        ${patrolList.length ? `
          <div class="flex items-center gap-2.5">
            <div class="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full ${state.calMode === 'standard' ? 'bg-purple-600' : (isXS ? 'bg-amber-600' : 'bg-teal-600')} rounded-full" style="width:${pct}%"></div>
            </div>
            <span class="text-[11px] font-bold text-slate-400 tabular-nums shrink-0">${curIdx + 1}/${patrolList.length} 台・已完成 ${doneInList}</span>
          </div>` : ''}
      </section>

      <!-- 3. 校正輸入主表單 -->
      ${selInst && state.calDraft ? renderCalibrationForm(selInst, latestMap, patrolList, curIdx) : `
        <div class="card-surface p-6 text-center space-y-2">
          <div class="text-xs text-slate-500 font-semibold">目前篩選條件沒有待校設備</div>
          ${state.patrolStatus === 'due' ? `<button onclick="CAL_APP.setPatrolFilterField('patrolStatus', 'active_and_suspended')" class="px-3.5 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-bold">切換顯示「使用中＋暫停／備機」</button>` : ''}
        </div>`}`}`;
  }

  function renderCalibrationForm(inst, latestMap, patrolList, curIdx) {
    const d = state.calDraft;
    recalcDraft();
    const isXS = state.currentPlant === '香山';
    const isStdMode = state.calMode === 'standard';
    const isEditing = Boolean(d.editingCalId);
    const inclusive = Boolean(inst.toleranceInclusive || d.formType === 'cooler' || d.formType === 'cold_room');
    const ruleText = inclusive ? `≤ ${inst.toleranceValue} 合格` : `< ${inst.toleranceText || inst.toleranceValue} 合格`;
    const internalStaff = getInternalStaff();
    const stdInstruments = getSharedStandardInstruments();
    const hasNext = !isEditing && curIdx >= 0 && curIdx < patrolList.length - 1;
    const canReuseStd = ['thermometer', 'brix_salt', 'hygrometer'].includes(d.formType) && Boolean(state.batchStdMemory[d.formType]);

    const prevRec = isEditing ? null : (latestMap[inst.uid] || null);
    const isScaleForm = d.formType === 'scale' || d.formType === 'scale_mixue';
    const selectedStdCodes = Array.isArray(d.stdRefs) ? d.stdRefs.filter(Boolean) : [];
    const selectedStdEntries = !isStdMode
      ? selectedStdCodes.map(code => {
          const s = stdInstruments.find(x => x.code === code);
          return s ? { inst: s, due: getInstrumentDueInfo(s, latestMap) } : null;
        }).filter(Boolean)
      : [];
    const stdOverdueEntries = selectedStdEntries.filter(x => x.due.state === 'overdue');
    const stdSoonEntries = selectedStdEntries.filter(x => x.due.state === 'soon');
    const earliestStdDate = selectedStdEntries.map(x => x.due.nextDate).filter(Boolean).sort()[0] || '';
    const minSoonDays = stdSoonEntries.length ? Math.min(...stdSoonEntries.map(x => x.due.daysLeft ?? 999)) : null;

    const weightStds = stdInstruments.filter(s => s.formType === 'weight');
    const defStdCode = (FORM_MAP[d.formType] && FORM_MAP[d.formType].defaultStdRef) || '';
    const sortedStdInsts = stdInstruments.slice().sort((a, b) => {
      if (a.code === defStdCode) return -1;
      if (b.code === defStdCode) return 1;
      return (a.code || '').localeCompare(b.code || '');
    });

    // 精簡版單行摘要（如 1F-Q-W-01/02/03/04）
    const shortStdSummary = (() => {
      if (!selectedStdCodes.length) return '無 / 不指定';
      if (isScaleForm && selectedStdCodes.every(c => c.startsWith('1F-Q-W-'))) {
        return `1F-Q-W-${selectedStdCodes.map(c => c.slice(7)).join('/')}（${selectedStdCodes.length}顆）`;
      }
      if (selectedStdCodes.length === 1) {
        const one = selectedStdEntries[0];
        return one ? `${one.inst.code} ${one.inst.name}` : selectedStdCodes[0];
      }
      return `${selectedStdCodes.join('、')}（${selectedStdCodes.length}件）`;
    })();

    const compactStdBadge = stdOverdueEntries.length
      ? '<span class="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold shrink-0">⚠️已過期</span>'
      : stdSoonEntries.length
        ? `<span class="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold shrink-0">⚠️${minSoonDays}天</span>`
        : selectedStdEntries.length
          ? '<span class="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-extrabold shrink-0">✓正常</span>'
          : '';

    const stdStatusHtml = stdOverdueEntries.length
      ? `<span class="text-rose-700 font-bold">⚠️ 已逾期：${esc(stdOverdueEntries.map(x => x.inst.code).join('、'))}</span>`
      : stdSoonEntries.length
        ? `<span class="text-rose-700 font-bold">⚠️ 即將到期：${esc(stdSoonEntries.map(x => x.inst.code).join('、'))}（${minSoonDays} 天內到期）</span>`
        : selectedStdEntries.length
          ? `<span class="text-emerald-700 font-semibold">✓ 已選 ${selectedStdEntries.length} 件效期正常${earliestStdDate ? `（最早到期 ${fmtROC(earliestStdDate)}）` : ''}</span>`
          : '<span class="text-slate-400">未指定比對標準件</span>';

    const resBadge = !d.result
      ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500">待輸入</span>'
      : d.result === '合格'
        ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800">✅ 合格</span>'
        : d.coolerCanContinue
          ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800">⚠️ 單側故障</span>'
          : `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-100 text-rose-700">❌ ${esc(d.result)}</span>`;

    const shouldOfferSuspend = !isEditing && ((d.formType === 'cooler')
      ? d.coolerBothBad
      : (d.result === '不合格' || d.result === '故障'));

    const reportPrefillTag = d.reportNoPrefilled ? ' <span class="text-purple-600 font-normal">（已帶入上次）</span>' : '';

    return `
      <div class="card-surface p-3.5 sm:p-5 space-y-3.5 animate-fade ${isEditing ? 'ring-2 ring-indigo-500' : ''}">
        ${isEditing ? `
          <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs">
            <span class="font-extrabold text-indigo-900">✏️ 編輯既有紀錄（民國 ${fmtROC(d.date)}）— 儲存將更新原紀錄</span>
            <button type="button" onclick="CAL_APP.cancelEditCalibration()" class="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 font-bold shrink-0">取消編輯</button>
          </div>` : ''}

        <!-- 設備標頭 -->
        <div class="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-base sm:text-lg font-black text-slate-900">${esc(inst.code)}</span>
              <span class="text-xs sm:text-sm font-bold text-slate-600">${esc(inst.name)}</span>
              ${inst.status === '暫停使用' ? '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-800">暫停/備機</span>' : ''}
              ${inst.scope !== '驗證範圍內' ? '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">米血</span>' : ''}
            </div>
            <div class="text-[11px] text-slate-400 mt-0.5">
              ${esc(inst.location || '-')}｜範圍 ${esc(inst.range || '-')}｜允收 <b class="text-slate-700">${esc(ruleText)}</b>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span id="draftOverallBadge">${resBadge}</span>
            <button onclick="CAL_APP.openDetail('${inst.uid}')" class="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-50">履歷</button>
          </div>
        </div>

        <!-- 校正日期（自動帶入下次校正日）＋ 人員／外校報告編號 -->
        <div class="space-y-2.5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
            <div>
              <label class="ui-label">校正日期（民國 ${fmtROC(d.date)}）</label>
              <input type="date" value="${esc(d.date)}" onchange="CAL_APP.updateDraftField('date', this.value)" class="ui-input tabular-nums" />
            </div>
            <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
              <span class="text-slate-600 font-semibold">📅 下次自動排程：<b class="text-slate-900 tabular-nums">${d.nextDate ? '民國 ' + fmtROC(d.nextDate) : '免排程'}</b> <span class="text-[11px] text-slate-400">(${esc(inst.cycle || '-')})</span></span>
              ${isStdMode ? `<button type="button" onclick="CAL_APP.toggleNextDateOverride()" class="text-[11px] font-bold text-purple-700 hover:underline shrink-0">${state.showNextDateOverride ? '收合' : '微調'}</button>` : ''}
            </div>
          </div>

          ${isStdMode && state.showNextDateOverride ? `
            <div class="p-2.5 rounded-xl bg-purple-50/50 border border-purple-200">
              <label class="ui-label text-purple-800">手動指定外校下次日期（民國 ${fmtROC(d.nextDate)}）</label>
              <input type="date" value="${esc(d.nextDate)}" onchange="CAL_APP.updateDraftField('nextDate', this.value)" class="ui-input tabular-nums" />
            </div>` : ''}

          ${isStdMode ? `
            <div class="space-y-2">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label class="ui-label">委外校正機構</label>
                  <select onchange="CAL_APP.setDraftExternalLab(this.value)" class="ui-select">
                    ${getExternalLabs().map(n => `<option value="${esc(n)}" ${d.externalLab === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
                    <option value="其他外校" ${d.externalLab === '其他外校' ? 'selected' : ''}>其他外校機構</option>
                  </select>
                </div>
                ${d.isDualReport ? '' : `
                <div>
                  <label class="ui-label">外校報告編號${reportPrefillTag}</label>
                  <input type="text" value="${esc(d.reportNo || '')}" oninput="CAL_APP.updateDraftField('reportNo', this.value)" placeholder="例：ANS-N015..." class="ui-input" />
                </div>`}
              </div>
              ${d.isDualReport ? `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-xl bg-purple-50/40 border border-purple-200/70">
                  <div>
                    <label class="ui-label text-purple-900">紅外線外校報告編號（表）${reportPrefillTag}</label>
                    <input type="text" value="${esc(d.reportNoIr || '')}" oninput="CAL_APP.updateDraftField('reportNoIr', this.value)" placeholder="例：紅外線報告編號..." class="ui-input" />
                  </div>
                  <div>
                    <label class="ui-label text-purple-900">探針外校報告編號（中）</label>
                    <input type="text" value="${esc(d.reportNoProbe || '')}" oninput="CAL_APP.updateDraftField('reportNoProbe', this.value)" placeholder="例：探針報告編號..." class="ui-input" />
                  </div>
                </div>` : ''}
            </div>` : `
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="ui-label">主校驗者（記憶）</label>
                <select onchange="CAL_APP.setTeamMember('primary', this.value)" class="ui-select">
                  ${internalStaff.map(p => `<option value="${esc(p.name)}" ${(isEditing ? d.calibrators[0] : state.teamPrimary) === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="ui-label">協同校驗者</label>
                <select onchange="CAL_APP.setTeamMember('secondary', this.value)" class="ui-select">
                  <option value="">無（單人）</option>
                  ${internalStaff.map(p => `<option value="${esc(p.name)}" ${(isEditing ? (d.calibrators[1] || '') : state.teamSecondary) === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                </select>
              </div>
            </div>`}
        </div>

        ${isStdMode ? `
          <div class="p-3 rounded-xl bg-purple-50/60 border border-purple-200/80 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <label class="ui-label text-purple-900 mb-0">📎 上傳外校報告 PDF / 照片（限 10MB）</label>
              ${d.reportUrl ? `<a href="${esc(d.reportUrl)}" target="_blank" rel="noopener" class="text-[11px] font-bold text-purple-700 underline shrink-0">📄 查看目前附件</a>` : ''}
            </div>
            <input type="file" accept=".pdf,image/*" onchange="CAL_APP.handleReportFileSelect(this)" class="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-purple-700 file:text-white" />
            ${state.pendingUploadFile ? `<div class="text-xs text-purple-800 font-bold">已選取：${esc(state.pendingUploadFile.name)} (${Math.round(state.pendingUploadFile.size / 1024)} KB)</div>` : ''}
          </div>` : `
          <!-- 精簡可收合比對標準件列（手機省空間，有需要再點開更改） -->
          <div class="rounded-xl bg-slate-50/90 border border-slate-200/80 overflow-hidden">
            <button type="button" onclick="CAL_APP.toggleStdRefsOpen()" class="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 transition">
              <div class="flex items-center gap-1.5 min-w-0 text-xs">
                <span class="text-slate-500 font-bold shrink-0">📐 標準件：</span>
                <span class="font-extrabold text-slate-800 truncate tabular-nums">${esc(shortStdSummary)}</span>
                ${compactStdBadge}
              </div>
              <span class="text-[11px] font-bold ${isXS ? 'text-amber-700' : 'text-teal-700'} shrink-0">${state.stdRefsOpen ? '收合 ▲' : '更改 ▼'}</span>
            </button>
            ${state.stdRefsOpen ? `
              <div class="px-3 pb-2.5 pt-2 border-t border-slate-200/70 space-y-2 animate-fade">
                ${isScaleForm ? `
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <span class="text-[11px] font-bold text-slate-500">點選標準砝碼（${isXS ? '共用注春・' : ''}已選 ${selectedStdCodes.length} 顆）</span>
                    <button type="button" onclick="CAL_APP.autoMatchScaleStdRefs()" class="px-2 py-0.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-teal-800 shrink-0">⚡ 依測點自動勾選</button>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    ${weightStds.map(s => {
                      const on = selectedStdCodes.includes(s.code);
                      const sDue = getInstrumentDueInfo(s, latestMap);
                      const warnDot = (sDue.state === 'overdue' || sDue.state === 'soon')
                        ? `<span class="w-1.5 h-1.5 rounded-full ${on ? 'bg-amber-300' : 'bg-rose-500'} shrink-0"></span>` : '';
                      const massLabel = String(s.name || '').replace(/^砝碼/, '');
                      return `
                        <button type="button" onclick="CAL_APP.toggleDraftStdRef('${esc(s.code)}')" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-bold transition ${on ? (isXS ? 'bg-amber-600 text-white border-amber-600' : 'bg-teal-700 text-white border-teal-700') : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'}">
                          <span>${on ? '✓' : '＋'}</span>
                          <span class="tabular-nums">${esc(s.code)}</span>
                          <span class="text-[11px] ${on ? 'opacity-90' : 'text-slate-500'}">${esc(massLabel)}</span>
                          ${warnDot}
                        </button>`;
                    }).join('')}
                  </div>` : `
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-bold text-slate-500">勾選比對標準件（${isXS ? '共用注春・' : ''}可複選）</span>
                    ${selectedStdCodes.length ? `<button type="button" onclick="CAL_APP.clearMultiCheck('draftStdRefs')" class="text-[11px] font-bold text-slate-500 hover:text-rose-600">清除</button>` : ''}
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-48 overflow-y-auto">
                    ${sortedStdInsts.map(s => {
                      const on = selectedStdCodes.includes(s.code);
                      const sDue = getInstrumentDueInfo(s, latestMap);
                      const flag = sDue.state === 'overdue' ? ' [已過期]' : (sDue.state === 'soon' ? ` [${sDue.daysLeft}天]` : '');
                      return `
                        <label class="flex items-center gap-2 px-2 py-1.5 rounded-lg border cursor-pointer text-xs ${on ? 'bg-teal-50 border-teal-300 font-bold text-teal-900' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}">
                          <input type="checkbox" ${on ? 'checked' : ''} onchange="CAL_APP.toggleDraftStdRef('${esc(s.code)}')" class="w-3.5 h-3.5 accent-teal-700 shrink-0" />
                          <span class="truncate">${esc(s.code)}｜${esc(s.name)}<span class="${sDue.state === 'overdue' || sDue.state === 'soon' ? 'text-rose-600 font-bold' : 'text-slate-400'}">${esc(flag)}</span></span>
                        </label>`;
                    }).join('')}
                  </div>`}
                <div class="text-[11px]">${stdStatusHtml}</div>
              </div>` : ''}
          </div>`}

        <!-- 量測數據區塊 -->
        <div class="space-y-2 pt-0.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="text-xs font-extrabold text-slate-800">量測數值${d.prefilledFromDate ? ` <span class="font-normal text-teal-700">（已預帶 ${fmtROC(d.prefilledFromDate)} 紀錄，點入微調）</span>` : (isScaleForm ? ' <span class="font-normal text-slate-400">（已預填標準值，點入微調）</span>' : '')}</span>
            <div class="flex items-center gap-1.5">
              ${canReuseStd ? `<button type="button" onclick="CAL_APP.applyBatchStdMemory()" class="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">📋 沿用標準值</button>` : ''}
              ${!isScaleForm ? `<button type="button" onclick="CAL_APP.clearDraftMeasurements()" title="清空測定值重新填寫" class="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 text-[11px] font-bold">🧹 清空</button>` : ''}
              ${d.formType !== 'cooler' ? `<button type="button" onclick="CAL_APP.addDraftPoint()" class="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold">＋ 測點</button>` : ''}
            </div>
          </div>
          ${renderDraftPointsEditor(d, prevRec)}
        </div>

        <!-- 備註 & 選填附件 -->
        <div class="space-y-2">
          <div>
            <label class="ui-label">備註 / 處置說明</label>
            <input type="text" value="${esc(d.note || '')}" oninput="CAL_APP.updateDraftField('note', this.value)" placeholder="選填" class="ui-input" />
          </div>
          ${!isStdMode ? `
            <details class="text-xs text-slate-500" ${d.reportUrl || d.reportNo || d.reportNoIr || d.reportNoProbe ? 'open' : ''}>
              <summary class="cursor-pointer font-bold text-slate-500 hover:text-slate-700 select-none">＋ 選填：附加外校報告編號或 PDF 檔案${d.reportUrl ? '（已有附件）' : ''}</summary>
              <div class="mt-2 space-y-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                ${d.isDualReport ? `
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input type="text" value="${esc(d.reportNoIr || '')}" oninput="CAL_APP.updateDraftField('reportNoIr', this.value)" placeholder="紅外線外校報告編號（表）" class="ui-input" />
                    <input type="text" value="${esc(d.reportNoProbe || '')}" oninput="CAL_APP.updateDraftField('reportNoProbe', this.value)" placeholder="探針外校報告編號（中）" class="ui-input" />
                  </div>` : `
                  <input type="text" value="${esc(d.reportNo || '')}" oninput="CAL_APP.updateDraftField('reportNo', this.value)" placeholder="報告編號（選填）" class="ui-input" />`}
                <div class="space-y-1">
                  <input type="file" accept=".pdf,image/*" onchange="CAL_APP.handleReportFileSelect(this)" class="text-xs w-full" />
                  ${d.reportUrl ? `<a href="${esc(d.reportUrl)}" target="_blank" rel="noopener" class="text-[11px] font-bold text-purple-700 underline">📄 開啟已上傳附件</a>` : ''}
                </div>
              </div>
            </details>` : ''}
        </div>

        <!-- 冷卻機單側合格提示 -->
        ${d.coolerCanContinue ? `
          <label class="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 cursor-pointer">
            <input type="checkbox" ${d.coolerNotifyMaint ? 'checked' : ''} onchange="CAL_APP.updateDraftField('coolerNotifyMaint', this.checked)" class="w-4 h-4 accent-amber-600 shrink-0" />
            <span>🔧 另一側探針合格，維持「使用中」；儲存自動備註「已通知廠務維修」</span>
          </label>` : ''}

        <!-- 不合格／雙側皆故障才連動暫停 -->
        ${shouldOfferSuspend ? `
          <label class="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 cursor-pointer">
            <input type="checkbox" ${d.linkSuspend ? 'checked' : ''} onchange="CAL_APP.updateDraftField('linkSuspend', this.checked)" class="w-4 h-4 accent-rose-600 shrink-0" />
            <span>🛑 ${d.formType === 'cooler' ? '兩側探針皆異常' : `判定「${esc(d.result)}」`}，儲存時同步改為「暫停使用」${d.formType === 'cooler' ? '並備註已通知廠務維修' : ''}</span>
          </label>` : ''}

        ${(!isEditing && inst.status === '暫停使用' && (d.result === '合格' || d.coolerCanContinue)) ? `
          <label class="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 cursor-pointer">
            <input type="checkbox" ${d.linkResume ? 'checked' : ''} onchange="CAL_APP.updateDraftField('linkResume', this.checked)" class="w-4 h-4 accent-emerald-600 shrink-0" />
            <span>複校已達可使用標準，儲存時同步恢復為「使用中」</span>
          </label>` : ''}

        <div class="flex items-center gap-2 pt-2 border-t border-slate-100">
          <button type="button" onclick="CAL_APP.saveCurrentCalibration(false)" class="flex-1 sm:flex-none px-4 py-2.5 rounded-xl ${hasNext ? 'border border-slate-300 bg-white text-slate-800' : (isXS ? 'bg-amber-600 text-white' : 'bg-teal-700 text-white')} text-xs font-extrabold">${isEditing ? '💾 更新此筆紀錄' : '儲存本筆'}</button>
          ${hasNext ? `<button type="button" onclick="CAL_APP.saveCurrentCalibration(true)" class="flex-1 sm:flex-none px-5 py-2.5 rounded-xl ${isXS ? 'bg-amber-600 hover:bg-amber-700' : 'bg-teal-700 hover:bg-teal-800'} text-white text-xs font-extrabold">儲存並下一台 →</button>` : ''}
        </div>
      </div>`;
  }

  function renderDraftPointsEditor(d, prevRec) {
    const prevPts = (prevRec && Array.isArray(prevRec.points)) ? prevRec.points : [];
    const fmtPrevHint = (pp) => {
      if (!pp) return '';
      if (pp.fault) return `上次(${fmtROC(prevRec.date)}): 故障`;
      if (pp.m1 !== undefined) return `上次(${fmtROC(prevRec.date)}): 差 ${EXP.formatNum(pp.diff)}`;
      if (pp.meas !== undefined && pp.meas !== '') return `上次(${fmtROC(prevRec.date)}): ${EXP.formatNum(pp.meas)} (差 ${EXP.formatNum(pp.diff)})`;
      return '';
    };
    const renderSignedNumInput = (idx, field, val, placeholder) => `
      <div class="flex items-stretch gap-1 min-w-0">
        <button type="button" onmousedown="event.preventDefault()" onclick="CAL_APP.togglePointSign(${idx}, '${field}')" title="切換正負號" class="px-2 min-w-[32px] rounded-xl bg-sky-100 hover:bg-sky-200 active:bg-sky-300 text-sky-900 border border-sky-200 font-black text-sm shrink-0 select-none">±</button>
        <input id="ptInp-${idx}-${field}" type="text" inputmode="decimal" autocomplete="off" value="${esc(val)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, '${field}', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="${placeholder}" class="ui-input tabular-nums min-w-0 flex-1 px-2" />
      </div>`;

    if (d.formType === 'scale' || d.formType === 'scale_mixue') {
      return `
        <div class="space-y-2">
          ${d.points.map((p, idx) => {
            const rCls = p.result === '不合格' ? 'bg-rose-100 text-rose-700' : (p.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400');
            const hint = fmtPrevHint(prevPts[idx]);
            return `
              <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                <div class="flex items-center justify-between gap-1.5 flex-wrap">
                  <div class="flex items-center gap-1.5">
                    <span class="text-xs font-bold text-slate-700">${esc(p.label)}</span>
                    <input id="ptInp-${idx}-std" type="text" inputmode="decimal" autocomplete="off" value="${esc(p.std)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'std', this.value)" onchange="CAL_APP.refreshDraftUI()" class="w-16 sm:w-20 border border-slate-300 rounded-lg px-1.5 py-1 text-xs font-bold text-right bg-white tabular-nums" />
                    <select onchange="CAL_APP.updatePoint(${idx}, 'unit', this.value)" class="border border-slate-300 rounded-lg px-1 py-1 text-xs font-bold bg-white">
                      <option value="g" ${p.unit === 'g' ? 'selected' : ''}>g</option>
                      <option value="kg" ${p.unit === 'kg' ? 'selected' : ''}>kg</option>
                    </select>
                  </div>
                  <div class="flex items-center gap-1">
                    <button type="button" onclick="CAL_APP.copyScaleM1(${idx})" class="px-1.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-bold">⚡帶2、3</button>
                    <button type="button" onclick="CAL_APP.resetScaleRow(${idx})" title="重設為標準值" class="px-1.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-500 text-[10px] font-bold">↺</button>
                    <span id="ptDiff-${idx}" class="text-[11px] font-bold tabular-nums text-slate-600">差:${p.diff !== null ? EXP.formatNum(p.diff) : '-'}</span>
                    <span id="ptRes-${idx}" class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${rCls}">${p.result || '-'}</span>
                    ${d.points.length > 1 ? `<button type="button" onclick="CAL_APP.removeDraftPoint(${idx})" class="text-slate-400 hover:text-rose-600 text-xs px-0.5">✕</button>` : ''}
                  </div>
                </div>
                <div class="grid grid-cols-3 gap-1.5">
                  <input id="ptInp-${idx}-m1" type="text" inputmode="decimal" autocomplete="off" value="${esc(p.m1)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'm1', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="1.測定值" class="ui-input text-center tabular-nums" />
                  <input id="ptInp-${idx}-m2" type="text" inputmode="decimal" autocomplete="off" value="${esc(p.m2)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'm2', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="2.測定值" class="ui-input text-center tabular-nums" />
                  <input id="ptInp-${idx}-m3" type="text" inputmode="decimal" autocomplete="off" value="${esc(p.m3)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'm3', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="3.測定值" class="ui-input text-center tabular-nums" />
                </div>
                ${hint ? `<div class="text-[10px] text-slate-400 tabular-nums">${esc(hint)}</div>` : ''}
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
          <div class="p-2.5 rounded-xl border ${isFault ? 'border-orange-300 bg-orange-50/50' : 'border-slate-200 bg-slate-50/50'} space-y-2">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-1.5">
                <span class="px-2 py-0.5 rounded-md bg-slate-800 text-white text-xs font-bold">${probe}探針</span>
                <select onchange="CAL_APP.setCoolerProbeCalibrator('${probe}', this.value)" class="border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold bg-white">
                  <option value="">校驗者</option>
                  ${internalStaff.map(p => `<option value="${esc(p.name)}" ${first && first.calibrator === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                </select>
              </div>
              <label class="flex items-center gap-1.5 text-xs font-bold text-orange-800 cursor-pointer">
                <input type="checkbox" ${isFault ? 'checked' : ''} onchange="CAL_APP.toggleCoolerProbeFault('${probe}', this.checked)" class="w-4 h-4 accent-orange-600" />
                故障 (×)
              </label>
            </div>
            ${isFault ? '<div class="text-[11px] text-orange-700 font-semibold">已標記故障（若另一側合格維持使用中，並自動備註「已通知廠務維修」）</div>' : `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                ${idxs.map(idx => {
                  const p = d.points[idx];
                  const rCls = p.result === '不合格' ? 'bg-rose-100 text-rose-700' : (p.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400');
                  const hint = fmtPrevHint(prevPts[idx]);
                  return `
                    <div class="p-2 rounded-xl bg-white border border-slate-200 space-y-1.5">
                      <div class="flex items-center justify-between text-xs font-bold">
                        <span class="text-slate-700">${esc(p.label)}</span>
                        <span id="ptRes-${idx}" class="px-2 py-0.5 rounded-full text-[10px] ${rCls}">${p.diff !== null ? '差 ' + EXP.formatNum(p.diff) + '℃｜' : ''}${p.result || '-'}</span>
                      </div>
                      <div class="grid grid-cols-2 gap-1.5">
                        ${renderSignedNumInput(idx, 'std', p.std, '標準值(℃)')}
                        ${renderSignedNumInput(idx, 'meas', p.meas, '測定值(℃)')}
                      </div>
                      ${hint ? `<div class="text-[10px] text-slate-400 tabular-nums">${esc(hint)}</div>` : ''}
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
          const hint = fmtPrevHint(prevPts[idx]);
          const isTemp = d.formType === 'cold_room' || d.formType === 'thermometer' || p.kind === 'temp' || /℃|°C/i.test(String(p.unit || ''));
          return `
            <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                  <input type="text" value="${esc(p.label)}" oninput="CAL_APP.updatePoint(${idx}, 'label', this.value)" class="w-28 border border-slate-200 rounded-lg px-2 py-0.5 text-xs font-bold bg-white" />
                  ${d.formType === 'brix_salt' ? `
                    <select onchange="CAL_APP.updatePoint(${idx}, 'unit', this.value)" class="border border-slate-200 rounded-lg px-1 py-0.5 text-[11px] font-bold bg-white">
                      <option value="%" ${p.unit === '%' ? 'selected' : ''}>%</option>
                      <option value="%糖度" ${p.unit === '%糖度' ? 'selected' : ''}>%糖度</option>
                      <option value="%鹽度" ${p.unit === '%鹽度' ? 'selected' : ''}>%鹽度</option>
                    </select>` : `<span class="text-xs font-bold text-slate-500">${esc(p.unit)}</span>`}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <span id="ptDiff-${idx}" class="text-xs font-bold tabular-nums text-slate-600">${p.diff !== null ? EXP.formatNum(p.diff) : '-'}</span>
                  <span id="ptRes-${idx}" class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${rCls}">${p.result || '-'}</span>
                  ${d.points.length > 1 ? `<button type="button" onclick="CAL_APP.removeDraftPoint(${idx})" class="text-slate-400 hover:text-rose-600 text-xs">✕</button>` : ''}
                </div>
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                ${isTemp ? `
                  ${renderSignedNumInput(idx, 'std', p.std, `標準值(${esc(p.unit)})`)}
                  ${renderSignedNumInput(idx, 'meas', p.meas, `${measPh}(${esc(p.unit)})`)}
                ` : `
                  <input id="ptInp-${idx}-std" type="text" inputmode="decimal" autocomplete="off" value="${esc(p.std)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'std', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="標準值(${esc(p.unit)})" class="ui-input tabular-nums" />
                  <input id="ptInp-${idx}-meas" type="text" inputmode="decimal" autocomplete="off" value="${esc(p.meas)}" onfocus="this.select()" oninput="CAL_APP.updatePoint(${idx}, 'meas', this.value)" onchange="CAL_APP.refreshDraftUI()" placeholder="${measPh}(${esc(p.unit)})" class="ui-input tabular-nums" />
                `}
              </div>
              ${hint ? `<div class="text-[10px] text-slate-400 tabular-nums">${esc(hint)}</div>` : ''}
            </div>`;
        }).join('')}
      </div>`;
  }

  // ==================== 分頁 3：儀器管理（多廠區隔離 ＋ 多選分類/區域 ＋ 手機卡片視圖 ＋ 批次同時編輯） ====================
  function renderInstrumentsTab(latestMap) {
    const plantInsts = getPlantInstruments();
    const isXS = state.currentPlant === '香山';
    const brandBtn = isXS ? 'bg-amber-600 hover:bg-amber-700' : 'bg-teal-700 hover:bg-teal-800';
    const q = state.instSearch.trim().toLowerCase();
    const curGroup = state.instSubTab === 'equipment' ? 'equipment' : 'instrument';
    const groupPool = plantInsts.filter(i => i.masterGroup === curGroup);
    const locOptions = getAllLocations(groupPool).map(l => ({ value: l, label: l }));
    const catOptions = FORM_TYPES.filter(t => t.masterGroup === curGroup && groupPool.some(i => i.formType === t.id)).map(t => ({ value: t.id, label: t.label }));

    const filtered = groupPool.filter(i => {
      if (Array.isArray(state.instCategories) && state.instCategories.length > 0 && !state.instCategories.includes(i.formType)) return false;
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
          <button onclick="CAL_APP.setInstSubTab('instrument')" class="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-extrabold ${state.instSubTab === 'instrument' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}">量規 (${plantInsts.filter(i => i.masterGroup === 'instrument').length})</button>
          <button onclick="CAL_APP.setInstSubTab('equipment')" class="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-extrabold ${state.instSubTab === 'equipment' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}">設備 (${plantInsts.filter(i => i.masterGroup === 'equipment').length})</button>
          <button onclick="CAL_APP.setInstSubTab('audit')" class="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-extrabold ${state.instSubTab === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}">異動日誌</button>
        </div>
        <button onclick="CAL_APP.openNewInstrumentModal()" class="px-3.5 py-2 rounded-xl ${brandBtn} text-white text-xs font-extrabold">＋ 新增設備</button>
      </div>

      ${state.instSubTab === 'audit' ? renderAuditLogsList() : `
        <section class="card-surface p-3 sm:p-4 space-y-3">
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input type="text" value="${esc(state.instSearch)}" oninput="CAL_APP.setStateField('instSearch', this.value)" placeholder="🔍 搜編號/名稱..." class="col-span-2 sm:col-span-1 ui-input" />
            ${renderMultiCheckDropdown('instCat', catOptions, state.instCategories, '', '全部分類', '可勾選多個分類')}
            ${renderMultiCheckDropdown('instLoc', locOptions, state.instLocations, '', '全部區域', '可勾選多個區域')}
            <select onchange="CAL_APP.setStateField('instStatusFilter', this.value)" class="ui-select">
              <option value="ALL">全部狀態</option>
              <option value="使用中" ${state.instStatusFilter === '使用中' ? 'selected' : ''}>使用中</option>
              <option value="暫停使用" ${state.instStatusFilter === '暫停使用' ? 'selected' : ''}>暫停使用／備機</option>
              <option value="已轉號" ${state.instStatusFilter === '已轉號' ? 'selected' : ''}>已轉號</option>
              <option value="報廢" ${state.instStatusFilter === '報廢' ? 'selected' : ''}>報廢</option>
              <option value="免校" ${state.instStatusFilter === '免校' ? 'selected' : ''}>免校</option>
            </select>
            <select onchange="CAL_APP.setStateField('instScopeFilter', this.value)" class="ui-select">
              <option value="ALL">全部範圍</option>
              ${curGroup === 'instrument' ? `
                <option value="general" ${state.instScopeFilter === 'general' ? 'selected' : ''}>僅一般件</option>
                <option value="standard" ${state.instScopeFilter === 'standard' ? 'selected' : ''}>僅標準件</option>
                <option value="verified" ${state.instScopeFilter === 'verified' ? 'selected' : ''}>僅驗證範圍內</option>
                <option value="mixue" ${state.instScopeFilter === 'mixue' ? 'selected' : ''}>僅米血區</option>
              ` : `
                <option value="verified" ${state.instScopeFilter === 'verified' ? 'selected' : ''}>僅驗證範圍內</option>
                <option value="mixue" ${state.instScopeFilter === 'mixue' ? 'selected' : ''}>非驗證範圍(米血)</option>
              `}
            </select>
          </div>

          <!-- 批次同時編輯操作列 -->
          <div class="flex items-center justify-between flex-wrap gap-2">
            <label class="flex items-center gap-2 text-xs text-slate-500 font-semibold cursor-pointer">
              <input type="checkbox" ${allFilteredChecked ? 'checked' : ''} onchange="CAL_APP.toggleAllInstCheck(this.checked)" class="w-4 h-4 accent-teal-700" />
              <span>共 ${filtered.length} 台（點任一項看履歷）</span>
            </label>
            ${selectedUids.length ? `
              <div class="flex items-center gap-2 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-xl text-xs animate-fade">
                <span class="font-extrabold text-teal-900">已選 ${selectedUids.length} 台</span>
                <button onclick="CAL_APP.openBatchEditModal()" class="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-extrabold">✏️ 批次編輯</button>
                <button onclick="CAL_APP.clearInstSelection()" class="text-slate-500 hover:text-slate-800 font-bold">取消</button>
              </div>` : ''}
          </div>

          <!-- 手機版精簡卡片清單（好查好點，不用左右滑表格） -->
          <div class="sm:hidden divide-y divide-slate-100 border-t border-slate-100">
            ${filtered.map(inst => {
              const lat = latestMap[inst.uid];
              const due = getInstrumentDueInfo(inst, latestMap);
              const stCls = statusBadgeClass(inst.status);
              const isRetired = inst.status === '已轉號' || inst.status === '報廢';
              const checked = Boolean(state.selectedInstUids[inst.uid]);
              return `
                <div class="py-2.5 flex items-start gap-2.5 ${checked ? 'bg-teal-50/40 -mx-2 px-2 rounded-lg' : ''} ${isRetired ? 'opacity-75' : ''}" onclick="CAL_APP.openDetail('${inst.uid}')">
                  <input type="checkbox" ${checked ? 'checked' : ''} onclick="event.stopPropagation()" onchange="CAL_APP.toggleInstCheck('${inst.uid}', this.checked)" class="w-4 h-4 mt-1 accent-teal-700 shrink-0" />
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="font-extrabold text-sm ${isRetired ? 'text-slate-500 line-through' : 'text-slate-900'}">${inst.isStandard ? '⭐ ' : ''}${esc(inst.code)}</span>
                      <span class="text-xs font-semibold text-slate-600 truncate">${esc(inst.name)}</span>
                      <span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold ${stCls}">${esc(inst.status)}</span>
                    </div>
                    <div class="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <span>${esc(inst.location || '-')}</span><span>·</span><span>${esc(inst.cycle)}</span>
                      ${inst.status === '已轉號' && inst.note ? `<span class="text-indigo-700 font-bold">·${esc(inst.note)}</span>` : ''}
                      ${inst.scope !== '驗證範圍內' ? '<span class="text-amber-700 font-bold">·米血</span>' : ''}
                      ${lat ? `<span>·上次 ${fmtROC(lat.date)}</span>` : ''}
                      ${due.nextDate ? `<span class="${due.state === 'overdue' ? 'text-rose-600 font-bold' : ''}">·到期 ${fmtROC(due.nextDate)}</span>` : ''}
                    </div>
                  </div>
                  ${isRetired
                    ? `<button onclick="event.stopPropagation(); CAL_APP.openDetail('${inst.uid}')" class="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 text-[11px] font-bold shrink-0">履歷</button>`
                    : `<button onclick="event.stopPropagation(); CAL_APP.startCalibrate('${inst.uid}')" class="px-2.5 py-1.5 rounded-lg ${brandBtn} text-white text-[11px] font-bold shrink-0">校正</button>`}
                </div>`;
            }).join('') || '<div class="py-8 text-center text-xs text-slate-400">查無符合條件的設備</div>'}
          </div>

          <!-- 桌面版完整表格 -->
          <div class="hidden sm:block overflow-x-auto">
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
                  const stCls = statusBadgeClass(inst.status);
                  const isRetired = inst.status === '已轉號' || inst.status === '報廢';
                  const checked = Boolean(state.selectedInstUids[inst.uid]);
                  return `
                    <tr class="hover:bg-slate-50 cursor-pointer ${checked ? 'bg-teal-50/40' : ''} ${isRetired ? 'opacity-75' : ''}" onclick="CAL_APP.openDetail('${inst.uid}')">
                      <td class="py-2.5 px-2" onclick="event.stopPropagation()">
                        <input type="checkbox" ${checked ? 'checked' : ''} onchange="CAL_APP.toggleInstCheck('${inst.uid}', this.checked)" class="w-4 h-4 accent-teal-700" />
                      </td>
                      <td class="py-2.5 px-2">
                        <div class="font-bold ${isRetired ? 'text-slate-500 line-through' : 'text-slate-900'}">${inst.isStandard ? '⭐ ' : ''}${esc(inst.code)}</div>
                        <div class="text-[10px] text-slate-400">${inst.labelSize === '30x20' ? '30×20' : '50×30'}${inst.scope !== '驗證範圍內' ? '・米血' : ''}</div>
                      </td>
                      <td class="py-2.5 px-2">
                        <div class="font-semibold text-slate-800">${esc(inst.name)}</div>
                        <div class="text-[11px] ${inst.status === '已轉號' && inst.note ? 'text-indigo-700 font-bold' : 'text-slate-400'}">${esc(inst.status === '已轉號' && inst.note ? inst.note : (inst.toleranceText || '-'))}</div>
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
                        ${isRetired
                          ? `<button onclick="CAL_APP.openDetail('${inst.uid}')" class="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 text-[11px] font-bold">履歷</button>`
                          : `<button onclick="CAL_APP.startCalibrate('${inst.uid}')" class="px-2.5 py-1 rounded-lg ${brandBtn} text-white text-[11px] font-bold">校正</button>`}
                      </td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </section>`}`;
  }

  function renderAuditLogsList() {
    const plantUids = new Set(getPlantInstruments().map(i => i.uid));
    const logs = state.auditLogs.filter(l => l.uid === 'SYSTEM' || l.uid === 'BATCH' || plantUids.has(l.uid));
    return `
      <section class="card-surface p-3.5 sm:p-4 space-y-2">
        <div class="divide-y divide-slate-100">
          ${logs.length ? logs.slice(0, 120).map(l => `
            <div class="py-2.5 flex items-start justify-between gap-3 text-xs">
              <div>
                <div class="flex items-center gap-1.5 flex-wrap">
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

  // ==================== 分頁 4：簽核與匯出（依目前廠區獨立顯示） ====================
  function renderExportTab(latestMap) {
    const subTabs = [
      ['sign', '✍️ 待簽核'],
      ['report', '📄 PDF / XLSX'],
      ['label', '🏷️ 精臣雲標籤']
    ];
    return `
      <div class="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-2xl">
        ${subTabs.map(([id, lbl]) => `
          <button onclick="CAL_APP.openExportSubTab('${id}')" class="py-2 px-1 rounded-xl text-[11px] sm:text-xs font-extrabold transition ${state.exportSubTab === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}">${lbl}</button>
        `).join('')}
      </div>
      ${state.exportSubTab === 'sign' ? renderSignSubTab() : ''}
      ${state.exportSubTab === 'report' ? renderReportSubTab() : ''}
      ${state.exportSubTab === 'label' ? renderLabelSubTab(latestMap) : ''}`;
  }

  function renderSignSubTab() {
    const plantInsts = getPlantInstruments();
    const plantCals = getPlantCalibrations();
    const instMap = Object.fromEntries(plantInsts.map(i => [i.uid, i]));
    const distinctDates = [...new Set(plantCals.map(c => c.date).filter(Boolean))].sort().reverse();
    const signCatOptions = FORM_TYPES.filter(t => plantCals.some(c => c.formType === t.id)).map(t => ({ value: t.id, label: t.label }));
    const signList = getFilteredSignList();
    const selectedCount = Object.keys(state.selectedSignIds).filter(k => state.selectedSignIds[k]).length;
    const confirmers = getConfirmers();
    const supervisors = getSupervisors();

    return `
      <section class="card-surface p-3.5 sm:p-4 space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <label class="ui-label">簽核狀態</label>
            <select onchange="CAL_APP.setSignFilter(this.value)" class="ui-select">
              <option value="unconfirmed" ${state.signFilter === 'unconfirmed' ? 'selected' : ''}>待確認者（檢查員）簽核</option>
              <option value="unapproved" ${state.signFilter === 'unapproved' ? 'selected' : ''}>待主管核准</option>
              <option value="wrongApprover" ${state.signFilter === 'wrongApprover' ? 'selected' : ''}>🔄 主管非「${esc(state.signApprover)}」（方便改簽）</option>
              <option value="all" ${state.signFilter === 'all' ? 'selected' : ''}>全部校正紀錄</option>
            </select>
          </div>
          ${renderMultiCheckDropdown('signCat', signCatOptions, state.signCategories, '依設備分類（多選）', '全部分類', '可勾選多個分類')}
          <div>
            <label class="ui-label">依校正日期</label>
            <select onchange="CAL_APP.setStateField('signDateFilter', this.value)" class="ui-select tabular-nums">
              <option value="ALL">全部日期</option>
              ${distinctDates.map(dt => `<option value="${dt}" ${state.signDateFilter === dt ? 'selected' : ''}>${fmtROC(dt)} (${dt})</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div class="flex items-end gap-2">
            <div class="flex-1 min-w-0">
              <label class="ui-label">確認者（檢查員）</label>
              <select onchange="CAL_APP.setStateField('signConfirmer', this.value)" class="ui-select">
                ${confirmers.map(p => `<option value="${esc(p.name)}" ${state.signConfirmer === p.name ? 'selected' : ''}>${esc(p.name)}${state.signatures[p.name] ? ' ✓有章' : ''}</option>`).join('')}
              </select>
            </div>
            <button onclick="CAL_APP.runBatchSign('confirm')" class="px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold shrink-0">批次確認 (${selectedCount})</button>
          </div>
          <div class="flex items-end gap-2">
            <div class="flex-1 min-w-0">
              <label class="ui-label">核准主管</label>
              <select onchange="CAL_APP.setStateField('signApprover', this.value)" class="ui-select">
                ${supervisors.map(p => `<option value="${esc(p.name)}" ${state.signApprover === p.name ? 'selected' : ''}>${esc(p.name)}${state.signatures[p.name] ? ' ✓有章' : ''}</option>`).join('')}
              </select>
            </div>
            <button onclick="CAL_APP.runBatchSign('approve')" class="px-3 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold shrink-0">主管核准 (${selectedCount})</button>
          </div>
        </div>

        <div class="flex items-center justify-between flex-wrap gap-2 text-xs">
          <div class="flex items-center gap-1.5 flex-wrap">
            <button onclick="CAL_APP.toggleSelectAllSign(true)" class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-bold">全選 (${Math.min(signList.length, 300)})</button>
            <button onclick="CAL_APP.toggleSelectAllSign(false)" class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-bold">取消全選</button>
            ${selectedCount ? `<button onclick="CAL_APP.runClearSign('approve')" class="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-bold">清除主管簽核</button>` : ''}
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
    const plantInsts = getPlantInstruments();
    const plantCals = getPlantCalibrations();
    const pm = getPlantMeta();
    const targets = getSelectedExportInstruments();
    const curY = new Date().getFullYear();
    const yearSet = new Set([curY, curY + 1, ...plantCals.map(c => Number((c.date || '').slice(0, 4))).filter(y => y >= 2020)]);
    const years = [...yearSet].sort((a, b) => b - a);
    const hasMixue = plantInsts.some(i => i.scope !== '驗證範圍內');

    return `
      <section class="card-surface p-3.5 sm:p-4 space-y-3.5">
        <div class="px-3 py-2 rounded-xl ${state.currentPlant === '香山' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-teal-50 border-teal-200 text-teal-900'} border text-xs font-bold flex items-center justify-between gap-2 flex-wrap">
          <span>匯出廠區：${esc(pm.companyName)}</span>
          <span class="text-[11px] opacity-80">一覽表 ${esc(pm.docCodeList)}｜履歷表 ${esc(pm.docCodeResume)}</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label class="ui-label">匯出範圍預設</label>
            <select onchange="CAL_APP.applyExportPreset(this.value)" class="ui-select">
              <option value="verified" ${state.exportPreset === 'verified' ? 'selected' : ''}>✅ 僅驗證範圍內${hasMixue ? '（排除米血）' : ''}</option>
              <option value="all" ${state.exportPreset === 'all' ? 'selected' : ''}>全廠全部設備</option>
              ${hasMixue ? `<option value="mixue" ${state.exportPreset === 'mixue' ? 'selected' : ''}>僅米血區（非驗證範圍）</option>` : ''}
              ${plantInsts.some(i => i.isStandard) ? `<option value="standard" ${state.exportPreset === 'standard' ? 'selected' : ''}>僅標準件與外校砝碼</option>` : ''}
              <option value="single" ${state.exportPreset === 'single' ? 'selected' : ''}>單一指定儀器履歷</option>
              <option value="custom" ${state.exportPreset === 'custom' ? 'selected' : ''}>自訂勾選分類</option>
            </select>
          </div>
          <div>
            <label class="ui-label">快速選擇匯出年度</label>
            <select onchange="CAL_APP.applyExportYear(this.value)" class="ui-select tabular-nums">
              <option value="ALL" ${state.exportYearPreset === 'ALL' ? 'selected' : ''}>全部年份紀錄</option>
              ${years.map(y => `<option value="${y}" ${String(state.exportYearPreset) === String(y) ? 'selected' : ''}>民國 ${y - 1911} 年 (${y} 全年)</option>`).join('')}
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
              ${plantInsts.map(i => `<option value="${i.uid}" ${state.exportSingleUid === i.uid ? 'selected' : ''}>${esc(i.code)}｜${esc(i.name)}（${esc(i.location || '-')}）</option>`).join('')}
            </select>
          </div>` : `
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            ${FORM_TYPES.filter(t => plantInsts.some(i => i.formType === t.id)).map(t => `
              <label class="flex items-center gap-1.5 font-semibold cursor-pointer">
                <input type="checkbox" ${state.exportCats[t.id] ? 'checked' : ''} onchange="CAL_APP.toggleExportCat('${t.id}')" class="accent-teal-700" />
                <span>${t.label} (${plantInsts.filter(i => i.formType === t.id).length})</span>
              </label>`).join('')}
          </div>`}

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div class="space-y-1.5 p-3 rounded-xl border border-slate-200">
            <div class="font-bold text-slate-700 mb-1">匯出項目</div>
            <label class="flex items-center gap-1.5"><input type="checkbox" ${state.exportIncludeLists ? 'checked' : ''} onchange="CAL_APP.setStateField('exportIncludeLists', this.checked)" class="accent-teal-700" /> 一覽表 (${esc(pm.docCodeList)})</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" ${state.exportIncludeResumes ? 'checked' : ''} onchange="CAL_APP.setStateField('exportIncludeResumes', this.checked)" class="accent-teal-700" /> 各儀器履歷表 (${esc(pm.docCodeResume)})</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" ${state.exportIncludeSignatures ? 'checked' : ''} onchange="CAL_APP.setStateField('exportIncludeSignatures', this.checked)" class="accent-teal-700" /> 套印電子簽名／印章（含左下角主管簽名：${esc(state.signApprover)}）</label>
            <label class="flex items-center gap-1.5 pl-4 text-slate-600"><input type="checkbox" ${state.exportSupervisorStampDate ? 'checked' : ''} onchange="CAL_APP.setStateField('exportSupervisorStampDate', this.checked)" class="accent-rose-700" /> 主管章加印日期（簽核日／列印日）</label>
          </div>
          <div class="space-y-2 p-3 rounded-xl border border-slate-200">
            <div class="font-bold text-slate-700">自訂日期區間（選填）</div>
            <div class="grid grid-cols-2 gap-2">
              <input type="date" value="${esc(state.exportDateFrom)}" onchange="CAL_APP.setExportDateRange('from', this.value)" class="ui-input" />
              <input type="date" value="${esc(state.exportDateTo)}" onchange="CAL_APP.setExportDateRange('to', this.value)" class="ui-input" />
            </div>
            <div class="text-[11px] font-bold text-teal-700">預計匯出：${targets.length} 台設備</div>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <button onclick="CAL_APP.runPrintPdf()" class="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold">🖨️ 匯出 PDF</button>
          <button onclick="CAL_APP.runDownloadXlsx()" class="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold">📊 下載 XLSX</button>
        </div>
      </section>`;
  }

  function renderLabelSubTab(latestMap) {
    const plantCals = getPlantCalibrations();
    const distinctDates = [...new Set(plantCals.map(c => c.date).filter(Boolean))].sort().reverse();
    if ((!state.labelSelectedDate || !distinctDates.includes(state.labelSelectedDate)) && distinctDates.length) {
      state.labelSelectedDate = distinctDates[0];
    }
    const locations = getAllLocations();
    const targets = getNiimbotTargetInstruments(latestMap);
    const bigCount = targets.filter(i => (i.labelSize || '50x30') === '50x30').length;
    const smallCount = targets.filter(i => i.labelSize === '30x20').length;

    return `
      <section class="card-surface p-3.5 sm:p-4 space-y-3.5">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label class="ui-label">匯出標籤對象（${esc(state.currentPlant)}）</label>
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
                ${distinctDates.map(dt => `<option value="${dt}" ${state.labelSelectedDate === dt ? 'selected' : ''}>${fmtROC(dt)} (${dt})</option>`).join('') || '<option value="">尚無校正日期</option>'}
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
          <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div class="text-xs font-extrabold text-slate-800">大標籤 50×30mm（共 ${bigCount} 張｜含 QR 網址欄）</div>
            <div class="text-[11px] text-slate-500">適用：磅秤、冷卻機、冷凍藏庫、砝碼</div>
            <button onclick="CAL_APP.runDownloadNiimbot('50x30')" class="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold">⬇️ 下載大標籤 50×30mm (.xlsx)</button>
          </div>
          <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div class="text-xs font-extrabold text-slate-800">小標籤 30×20mm（共 ${smallCount} 張｜純文字）</div>
            <div class="text-[11px] text-slate-500">適用：糖鹽度計、溫度計、溫濕度計</div>
            <button onclick="CAL_APP.runDownloadNiimbot('30x20')" class="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold">⬇️ 下載小標籤 30×20mm (.xlsx)</button>
          </div>
        </div>
      </section>`;
  }

  // ==================== 分頁 5：設定（人員 / 簽名 / 雲端連線 / 5年歷史封存 / LINE WORKS） ====================
  function renderSettingsTab() {
    const profiles = getStaffProfiles();
    const internalStaff = getInternalStaff();
    const lw = state.settings.lineWorks || {};
    const maint = state.settings.maintenance || { retentionDays: 1825, archiveFolderId: '', lastArchiveAt: '', lastArchiveFolderUrl: '' };
    const miss = getMissingSeedStats();

    return `
      <!-- 1. 人員與職稱管理 -->
      <section class="card-surface p-3.5 sm:p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-extrabold text-slate-900">👥 人員與角色管理（注春／香山共用）</h2>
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

      <!-- 2. 簽名檔 -->
      <section class="card-surface p-3.5 sm:p-4 space-y-3">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <h2 class="text-sm font-extrabold text-slate-900">✍️ 簽名檔與電子印章</h2>
          <div class="flex items-center gap-2">
            <span class="text-xs text-slate-500 font-bold">對象：</span>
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
                <option value="supervisor">紅框主管核准章（雙格日期章樣式）</option>
              </select>
              <div class="text-[11px] text-slate-500">💡 匯出 PDF／XLSX 時，系統會自動於<b>主管簽章下方動態帶入簽核日／列印日</b>（不需每次重製印章）。</div>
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

      <!-- 3. 歷史資料封存（預設保留 5 年 / 1825 天） -->
      <section class="card-surface p-3.5 sm:p-4 space-y-3">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <h2 class="text-sm font-extrabold text-slate-900">📦 歷史資料封存（防試算表肥大）</h2>
          ${maint.lastArchiveFolderUrl ? `<a href="${esc(maint.lastArchiveFolderUrl)}" target="_blank" rel="noopener" class="text-xs font-bold text-teal-700 underline">📂 開啟雲端封存資料夾</a>` : ''}
        </div>
        <div class="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 leading-relaxed">
          🛡️ <b>四重防呆保護</b>：刪除前必先依年度備份至雲端資料夾（預設自動建立「儀器校正_歷史封存」）；每台非報廢儀器<b>必留最新 1 筆</b>在主表、<b>未完成雙簽核不封存</b>、儀器主檔與外校 PDF 連結永久保留。
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label class="ui-label">主表保留期限</label>
            <select id="maintRetentionSelect" class="ui-select">
              <option value="730" ${Number(maint.retentionDays) === 730 ? 'selected' : ''}>2 年（730 天，與驗收一致）</option>
              <option value="1095" ${Number(maint.retentionDays) === 1095 ? 'selected' : ''}>3 年（1095 天）</option>
              <option value="1825" ${!maint.retentionDays || Number(maint.retentionDays) === 1825 ? 'selected' : ''}>5 年（1825 天，推薦）</option>
            </select>
          </div>
          <div class="sm:col-span-2">
            <label class="ui-label">指定雲端封存資料夾 ID（留空自動建立「儀器校正_歷史封存」）</label>
            <input id="maintFolderIdInput" type="text" value="${esc(maint.archiveFolderId || '')}" placeholder="留空即可自動建立於公司雲端硬碟" class="ui-input" />
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button onclick="CAL_APP.saveMaintenanceConfig()" class="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold">儲存封存設定</button>
          <button onclick="CAL_APP.runArchiveNow()" class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold">📦 立即執行歷史封存</button>
          ${maint.lastArchiveAt ? `<span class="text-[11px] text-slate-400">上次執行：${esc(maint.lastArchiveAt.replace('T', ' ').slice(0, 16))}</span>` : ''}
        </div>
      </section>

      <!-- 4. 公司試算表連線 -->
      <section class="card-surface p-3.5 sm:p-4 space-y-3">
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
          ${state.gasUrl ? `<button onclick="CAL_APP.pushSeedToCloud()" class="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">🚀 ${miss.insts.length ? `補匯入 ${miss.insts.length} 台新資料（含香山）` : '同步／補匯入初始資料'}</button>` : ''}
        </div>
      </section>

      <!-- 5. LINE WORKS 預留架構 -->
      <section class="card-surface p-3.5 sm:p-4 space-y-3">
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

  // ==================== 彈窗：儀器詳情 / 新增編輯（自動連號＋全面下拉化） / 改編號 / 變更狀態 / 批次編輯 ====================
  function renderModal(latestMap, calsByUid) {
    const m = state.modal;
    let headerHtml = '';
    let contentHtml = '';
    let footerHtml = '';

    if (m.type === 'detail') {
      const inst = state.instruments.find(i => i.uid === m.uid);
      if (!inst) return '';
      const recs = (calsByUid[inst.uid] || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const due = getInstrumentDueInfo(inst, latestMap);
      headerHtml = `
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${normPlant(inst) === '香山' ? 'bg-amber-100 text-amber-800' : 'bg-teal-100 text-teal-800'}">${esc(normPlant(inst))}</span>
            <h3 class="text-base sm:text-lg font-black text-slate-900">${inst.isStandard ? '⭐ ' : ''}${esc(inst.code)}</h3>
            <span class="text-xs sm:text-sm font-bold text-slate-600">${esc(inst.name)}</span>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${statusBadgeClass(inst.status)}">${esc(inst.status)}</span>
          </div>
          ${inst.previousCodes && inst.previousCodes.length ? `<div class="text-[11px] font-bold text-indigo-700 mt-0.5">曾用編號：${esc(inst.previousCodes.join(' → '))}</div>` : ''}
        </div>`;
      contentHtml = `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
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

        <div class="flex items-center gap-1.5 flex-wrap py-3 border-b border-slate-200">
          ${(inst.status === '已轉號' || inst.status === '報廢') ? '' : `<button onclick="CAL_APP.closeModal(); CAL_APP.startCalibrate('${inst.uid}')" class="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-extrabold">📝 ${inst.status === '暫停使用' ? '維修複校' : '新增校正'}</button>`}
          <button onclick="CAL_APP.openEditInstrumentModal('${inst.uid}')" class="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold">編輯</button>
          <button onclick="CAL_APP.openChangeCodeModal('${inst.uid}')" class="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-bold">變更編號</button>
          <button onclick="CAL_APP.openStatusModal('${inst.uid}')" class="px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs font-bold">變更狀態</button>
          <button onclick="CAL_APP.printSingleResume('${inst.uid}')" class="px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-bold">🖨️ PDF</button>
        </div>

        <div class="pt-3 space-y-2">
          <div class="text-xs font-bold text-slate-600">歷史校正紀錄（${recs.length} 筆）</div>
          ${recs.length ? recs.map(r => `
            <div class="p-2.5 rounded-xl border border-slate-200 text-xs space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-slate-900">${fmtROC(r.date)}（${esc((r.calibrators || []).join('/'))}）</span>
                <div class="flex items-center gap-1.5 shrink-0">
                  <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${r.result === '合格' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}">${esc(r.result)}</span>
                  ${r.reportUrl ? `<a href="${esc(r.reportUrl)}" target="_blank" rel="noopener" class="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-bold">📄 PDF</a>` : ''}
                  <button onclick="CAL_APP.editCalRecord('${r.id}')" title="編輯此筆紀錄或補傳PDF" class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold">✏️ 編輯</button>
                  <button onclick="CAL_APP.deleteCalRecord('${r.id}')" title="刪除" class="text-slate-400 hover:text-rose-600">🗑️</button>
                </div>
              </div>
              <div class="text-[11px] text-slate-500">
                ${(r.points || []).map(p => `${esc(p.label)}: ${p.fault ? '故障' : `差 ${EXP.formatNum(p.diff)} (${esc(p.result)})`}`).join(' ｜ ')}
              </div>
              <div class="text-[11px] text-slate-400">
                ${Array.isArray(r.stdRefs) && r.stdRefs.length ? `標準件：${esc(r.stdRefs.join('、'))}｜` : ''}確認：${esc(r.confirmedBy || '未簽')}｜主管：${esc(r.approvedBy || '未簽')}${r.reportNo ? '｜報告：' + esc(r.reportNo) : ''}${r.note ? '｜' + esc(r.note) : ''}
              </div>
            </div>`).join('') : '<div class="text-xs text-slate-400 text-center py-6">尚無紀錄</div>'}
        </div>`;
    } else if (m.type === 'editInst') {
      const i = m.draft;
      const isNew = !i.uid;
      const plant = normPlant(i);
      const prefixes = getPrefixOptionsForPlant(plant);
      const selectedPfx = m.codePrefix || pickDefaultPrefix(plant, i.formType, i.department, i.isStandard);
      const autoHint = isNew ? computeNextCodeForPrefix(plant, selectedPfx) : { maxCode: '' };
      const existingLocs = getAllLocations(getPlantInstruments(plant)).filter(l => l !== '未設地點');
      const isCustomLoc = Boolean(m.customLocMode) || (i.location && !existingLocs.includes(i.location));
      const deptOptions = [...new Set(['生產部', '品保部', '香山', '茶葉部', ...getPlantInstruments(plant).map(x => x.department).filter(Boolean)])];
      const nameSuggests = COMMON_NAMES_BY_TYPE[i.formType] || [];
      const isScaleType = i.formType === 'scale' || i.formType === 'scale_mixue';
      const rangeSuggests = [...new Set(getPlantInstruments(plant).filter(x => x.formType === i.formType && x.range).map(x => x.range))];
      const unitSuggests = [...new Set(getPlantInstruments(plant).filter(x => x.formType === i.formType && x.minUnit).map(x => x.minUnit))];

      headerHtml = `<h3 class="text-base font-extrabold text-slate-900">${isNew ? `＋ 新增${plant}儀器／設備` : `編輯設備：${esc(i.code)}`}</h3>`;
      contentHtml = `
        <form id="instEditForm" onsubmit="event.preventDefault(); CAL_APP.submitInstrumentForm();" class="space-y-3 text-xs">
          <!-- 1. 先選分類與歸屬，下面編號與預設值自動帶入 -->
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="ui-label">主檔歸屬</label>
              <select id="fMasterGroup" onchange="CAL_APP.onAddInstRuleChange()" class="ui-select">
                <option value="instrument" ${i.masterGroup === 'instrument' ? 'selected' : ''}>量規儀器一覽表</option>
                <option value="equipment" ${i.masterGroup === 'equipment' ? 'selected' : ''}>生產設備一覽表</option>
              </select>
            </div>
            <div>
              <label class="ui-label">表單分類</label>
              <select id="fFormType" onchange="CAL_APP.onAddInstRuleChange(true)" class="ui-select">
                ${FORM_TYPES.map(t => `<option value="${t.id}" ${i.formType === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
              </select>
            </div>
          </div>

          <!-- 2. 編號前綴下拉 ＋ 自動連號（防跳號） -->
          ${isNew ? `
            <div class="p-2.5 rounded-xl bg-teal-50/60 border border-teal-200/80 space-y-2">
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="ui-label text-teal-900">編號規則（自動帶入下一號）</label>
                  <select id="fCodePrefix" onchange="CAL_APP.onCodePrefixChange(this.value)" class="ui-select">
                    ${prefixes.map(p => `<option value="${esc(p)}" ${selectedPfx === p ? 'selected' : ''}>${esc(p)}XX</option>`).join('')}
                    <option value="__CUSTOM__" ${selectedPfx === '__CUSTOM__' ? 'selected' : ''}>（自行輸入編號）</option>
                  </select>
                </div>
                <div>
                  <label class="ui-label text-teal-900">儀器編號 *</label>
                  <input id="fCode" required value="${esc(i.code)}" class="ui-input font-extrabold" placeholder="例：1F-P-E-27" />
                </div>
              </div>
              <div id="fCodeHint" class="text-[11px] font-bold text-teal-800">
                ${autoHint.maxCode ? `💡 目前最大編號：${esc(autoHint.maxCode)} → 已自動帶入下一號防跳號（可手動微調）` : '💡 已依分類與單位自動產生建議編號（可手動微調）'}
              </div>
            </div>` : `
            <div>
              <label class="ui-label">儀器編號（變更編號請用「變更編號」功能保留舊履歷）</label>
              <input id="fCode" required readonly value="${esc(i.code)}" class="ui-input bg-slate-100" />
            </div>`}

          <!-- 3. 名稱、地點、單位（全支援下拉快選＋自訂） -->
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="ui-label">儀器／設備名稱 *</label>
              <input id="fName" required list="dlCommonNames" value="${esc(i.name)}" placeholder="選擇或輸入名稱" class="ui-input" />
              <datalist id="dlCommonNames">
                ${nameSuggests.map(n => `<option value="${esc(n)}"></option>`).join('')}
              </datalist>
            </div>
            <div>
              <label class="ui-label">使用單位</label>
              <select id="fDept" onchange="CAL_APP.onAddInstRuleChange()" class="ui-select">
                ${deptOptions.map(d => `<option value="${esc(d)}" ${i.department === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
              </select>
            </div>
            <div class="${isCustomLoc ? 'col-span-2 grid grid-cols-2 gap-2' : ''}">
              <div>
                <label class="ui-label">使用地點（區域）</label>
                <select id="fLocationSel" onchange="CAL_APP.onLocSelectInModal(this.value)" class="ui-select">
                  <option value="">選擇區域...</option>
                  ${existingLocs.map(l => `<option value="${esc(l)}" ${!isCustomLoc && i.location === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}
                  <option value="__CUSTOM__" ${isCustomLoc ? 'selected' : ''}>＋ 自行輸入新地點</option>
                </select>
              </div>
              ${isCustomLoc ? `
                <div>
                  <label class="ui-label">輸入新地點名稱</label>
                  <input id="fLocationCustom" value="${esc(i.location)}" placeholder="例：二樓新包裝區" class="ui-input" />
                </div>` : ''}
            </div>
            <div>
              <label class="ui-label">校驗週期</label>
              <select id="fCycle" class="ui-select">
                ${['季', '半年', '年', '免校'].map(c => `<option value="${c}" ${i.cycle === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="ui-label">允收文字 / 數值</label>
              <div class="flex gap-1.5">
                <input id="fTolText" list="dlTolText" value="${esc(i.toleranceText)}" class="ui-input" />
                <input id="fTolVal" type="number" step="any" value="${esc(i.toleranceValue ?? 2)}" class="ui-input w-20 shrink-0" />
                <datalist id="dlTolText">
                  <option value="±1g"></option><option value="±20g"></option><option value="±50g"></option>
                  <option value="±2℃"></option><option value="±0.5%"></option><option value="溫度±2℃ 濕度±5%"></option>
                </datalist>
              </div>
            </div>
            <div>
              <label class="ui-label">標籤尺寸</label>
              <select id="fLabelSize" class="ui-select">
                <option value="50x30" ${i.labelSize === '50x30' ? 'selected' : ''}>大標籤 50×30mm</option>
                <option value="30x20" ${i.labelSize === '30x20' ? 'selected' : ''}>小標籤 30×20mm</option>
              </select>
            </div>
            <div>
              <label class="ui-label">驗證範圍</label>
              <select id="fScope" class="ui-select">
                <option value="驗證範圍內" ${i.scope === '驗證範圍內' ? 'selected' : ''}>驗證範圍內</option>
                <option value="非驗證範圍(米血)" ${i.scope !== '驗證範圍內' ? 'selected' : ''}>非驗證範圍(米血)</option>
              </select>
            </div>
            <div>
              <label class="ui-label">廠牌型號</label>
              <input id="fBrand" value="${esc(i.brandModel)}" placeholder="選填" class="ui-input" />
            </div>
            <div class="col-span-2 grid grid-cols-2 gap-2">
              <div>
                <label class="ui-label">量測範圍</label>
                <input id="fRange" list="dlRanges" value="${esc(i.range)}" placeholder="選填" class="ui-input" />
                <datalist id="dlRanges">${rangeSuggests.map(r => `<option value="${esc(r)}"></option>`).join('')}</datalist>
              </div>
              <div>
                <label class="ui-label">最小單位</label>
                <input id="fMinUnit" list="dlUnits" value="${esc(i.minUnit)}" placeholder="選填" class="ui-input" />
                <datalist id="dlUnits">${unitSuggests.map(u => `<option value="${esc(u)}"></option>`).join('')}</datalist>
              </div>
            </div>
            <div id="fStdValsWrap" class="col-span-2 ${isScaleType ? '' : 'hidden'}">
              <label class="ui-label">磅秤預設標準值（逗號分隔）</label>
              <input id="fStdVals" value="${esc((i.stdValues || []).join(', '))}" placeholder="例：50, 100, 200" class="ui-input" />
            </div>
            <div class="col-span-2 flex items-center gap-3.5 flex-wrap bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
              <label class="flex items-center gap-1.5 font-bold"><input id="fIsStd" type="checkbox" ${i.isStandard ? 'checked' : ''} onchange="CAL_APP.onAddInstRuleChange()" class="accent-purple-700" /> 標準件／砝碼</label>
              <label class="flex items-center gap-1.5 font-bold"><input id="fUseQr" type="checkbox" ${i.useQr ? 'checked' : ''} class="accent-teal-700" /> 含 QR Code</label>
              <label class="flex items-center gap-1.5 font-bold"><input id="fInclusive" type="checkbox" ${i.toleranceInclusive ? 'checked' : ''} class="accent-teal-700" /> 含邊界允收 (≤)</label>
            </div>
            <div class="col-span-2"><label class="ui-label">備註</label><input id="fNote" value="${esc(i.note)}" placeholder="選填（例：備機）" class="ui-input" /></div>
          </div>
        </form>`;
      footerHtml = `
        <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold">取消</button>
        <button type="submit" form="instEditForm" class="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold">💾 儲存設備</button>`;
    } else if (m.type === 'changeCode') {
      const inst = state.instruments.find(i => i.uid === m.uid);
      headerHtml = `<h3 class="text-base font-extrabold text-slate-900">🔀 變更編號：${esc(inst.code)}</h3>`;
      contentHtml = `
        <form id="ccForm" onsubmit="event.preventDefault(); CAL_APP.submitChangeCode();" class="space-y-3 text-xs">
          <div><label class="ui-label">新儀器編號 *</label><input id="ccNewCode" required class="ui-input" placeholder="例：2F-P-E-55" /></div>
          <div><label class="ui-label">新使用地點</label><input id="ccNewLoc" value="${esc(inst.location || '')}" class="ui-input" /></div>
          <div><label class="ui-label">異動原因 *</label><input id="ccReason" required class="ui-input" placeholder="例：移區使用" /></div>
        </form>`;
      footerHtml = `
        <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold">取消</button>
        <button type="submit" form="ccForm" class="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">確認變更</button>`;
    } else if (m.type === 'status') {
      const inst = state.instruments.find(i => i.uid === m.uid);
      headerHtml = `<h3 class="text-base font-extrabold text-slate-900">⚡ 變更狀態：${esc(inst.code)}</h3>`;
      contentHtml = `
        <form id="stForm" onsubmit="event.preventDefault(); CAL_APP.submitStatusChange();" class="space-y-3 text-xs">
          <div><label class="ui-label">目標狀態</label>
            <select id="stNext" class="ui-select">
              <option value="使用中" ${inst.status === '使用中' ? 'selected' : ''}>使用中</option>
              <option value="暫停使用" ${inst.status === '暫停使用' ? 'selected' : ''}>暫停使用</option>
              <option value="已轉號" ${inst.status === '已轉號' ? 'selected' : ''}>已轉號</option>
              <option value="報廢" ${inst.status === '報廢' ? 'selected' : ''}>報廢</option>
            </select>
          </div>
          <div><label class="ui-label">異動原因 *</label><input id="stReason" required class="ui-input" placeholder="例：已轉編號／報廢／送修／恢復" /></div>
        </form>`;
      footerHtml = `
        <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold">取消</button>
        <button type="submit" form="stForm" class="px-5 py-2 rounded-xl bg-amber-600 text-white text-xs font-extrabold">確認更新</button>`;
    } else if (m.type === 'batchEdit') {
      const uids = m.uids || [];
      const selectedItems = state.instruments.filter(i => uids.includes(i.uid));
      const existingLocs = getAllLocations(getPlantInstruments().filter(i => i.masterGroup === (state.instSubTab === 'equipment' ? 'equipment' : 'instrument'))).filter(l => l !== '未設地點');
      headerHtml = `<h3 class="text-base font-extrabold text-slate-900">✏️ 批次同時編輯（共 ${selectedItems.length} 台）</h3>`;
      contentHtml = `
        <form id="beForm" onsubmit="event.preventDefault(); CAL_APP.submitBatchEdit();" class="space-y-3 text-xs">
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 max-h-20 overflow-y-auto">
            <b>已選設備：</b>${selectedItems.map(x => esc(x.code)).join('、')}
          </div>
          <p class="text-[11px] text-teal-800 font-bold">💡 只需填寫或選擇要統一修改的欄位，保留「不變更」或留空的欄位不會覆蓋原資料。</p>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="ui-label">統一修改「使用地點」</label>
              <input id="beLocation" list="beLocSuggest" placeholder="留空不變更" class="ui-input" />
              <datalist id="beLocSuggest">${existingLocs.map(l => `<option value="${esc(l)}"></option>`).join('')}</datalist>
            </div>
            <div>
              <label class="ui-label">統一修改「使用單位」</label>
              <input id="beDept" placeholder="留空不變更" class="ui-input" />
            </div>
            <div>
              <label class="ui-label">統一修改「使用狀況」</label>
              <select id="beStatus" class="ui-select">
                <option value="">（不變更）</option>
                <option value="使用中">使用中</option>
                <option value="暫停使用">暫停使用</option>
                <option value="已轉號">已轉號</option>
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
              <label class="ui-label">統一修改「標籤尺寸」</label>
              <select id="beLabelSize" class="ui-select">
                <option value="">（不變更）</option>
                <option value="50x30">大標籤 50×30mm</option>
                <option value="30x20">小標籤 30×20mm</option>
              </select>
            </div>
            <div>
              <label class="ui-label">統一修改「含 QR」</label>
              <select id="beUseQr" class="ui-select">
                <option value="">（不變更）</option>
                <option value="true">是（含 QR Code）</option>
                <option value="false">否（純文字）</option>
              </select>
            </div>
            <div>
              <label class="ui-label">追加備註（選填）</label>
              <input id="beNote" placeholder="選填" class="ui-input" />
            </div>
          </div>
        </form>`;
      footerHtml = `
        <button type="button" onclick="CAL_APP.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold">取消</button>
        <button type="submit" form="beForm" class="px-5 py-2 rounded-xl bg-teal-700 text-white text-xs font-extrabold">💾 套用至 ${selectedItems.length} 台</button>`;
    }

    return `
      <div class="fixed inset-0 z-40 bg-slate-900/50 flex items-end sm:items-center justify-center p-2 sm:p-4" onclick="if(event.target===this) CAL_APP.closeModal()">
        <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[86vh] flex flex-col overflow-hidden animate-fade">
          <div class="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-white">
            ${headerHtml}
            <button onclick="CAL_APP.closeModal()" class="text-slate-400 hover:text-slate-700 text-xl px-1.5 shrink-0">✕</button>
          </div>
          <div class="p-4 overflow-y-auto flex-1">${contentHtml}</div>
          ${footerHtml ? `<div class="px-4 py-3 border-t border-slate-200 bg-slate-50/90 flex items-center justify-end gap-2 shrink-0">${footerHtml}</div>` : ''}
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
    if (style === 'supervisor') {
      ctx.strokeRect(8, 6, 224, 88);
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(8, 36); ctx.lineTo(232, 36); ctx.stroke();
      ctx.font = 'bold 20px "Microsoft JhengHei", "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('主 管 核 准', 120, 22);
      ctx.font = 'bold 38px "DFKai-SB", "BiauKai", "Noto Serif TC", serif';
      ctx.fillText(name, 120, 66);
      return c.toDataURL('image/png');
    }
    if (style === 'oval') { ctx.beginPath(); ctx.ellipse(120, 50, 108, 40, 0, 0, Math.PI * 2); ctx.stroke(); }
    else ctx.strokeRect(8, 10, 224, 80);
    ctx.font = 'bold 42px "DFKai-SB", "BiauKai", "Noto Serif TC", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(name, 120, 53);
    return c.toDataURL('image/png');
  }

  // ==================== 篩選輔助（嚴格依目前廠區隔離） ====================
  function getFilteredSignList() {
    return getPlantCalibrations().filter(c => {
      if (state.signFilter === 'unconfirmed' && c.confirmedBy) return false;
      if (state.signFilter === 'unapproved' && (!c.confirmedBy || c.approvedBy)) return false;
      if (state.signFilter === 'wrongApprover' && (!c.approvedBy || c.approvedBy === state.signApprover)) return false;
      if (Array.isArray(state.signCategories) && state.signCategories.length > 0 && !state.signCategories.includes(c.formType)) return false;
      if (state.signDateFilter !== 'ALL' && c.date !== state.signDateFilter) return false;
      return true;
    }).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }

  function getSelectedExportInstruments() {
    const plantInsts = getPlantInstruments();
    if (state.exportPreset === 'single') {
      const uid = state.exportSingleUid || (plantInsts[0] && plantInsts[0].uid);
      return plantInsts.filter(i => i.uid === uid);
    }
    if (state.exportPreset === 'standard') {
      return plantInsts.filter(i => i.isStandard);
    }
    if (state.exportPreset === 'verified') {
      return plantInsts.filter(i => i.scope === '驗證範圍內');
    }
    if (state.exportPreset === 'mixue') {
      return plantInsts.filter(i => i.scope !== '驗證範圍內');
    }
    if (state.exportPreset === 'all') {
      return plantInsts.slice();
    }
    return plantInsts.filter(i => Boolean(state.exportCats[i.formType]));
  }

  function getFilteredCalsByUid() {
    const map = {};
    getPlantCalibrations().forEach(c => {
      if (state.exportDateFrom && c.date < state.exportDateFrom) return;
      if (state.exportDateTo && c.date > state.exportDateTo) return;
      if (!map[c.uid]) map[c.uid] = [];
      map[c.uid].push(c);
    });
    return map;
  }

  function getNiimbotTargetInstruments() {
    const plantInsts = getPlantInstruments();
    const plantCals = getPlantCalibrations();
    if (state.labelBatchMode === 'latestDate' && state.labelSelectedDate) {
      const set = new Set(plantCals.filter(c => c.date === state.labelSelectedDate).map(c => c.uid));
      return plantInsts.filter(i => set.has(i.uid));
    }
    if (state.labelBatchMode === 'location') {
      return plantInsts.filter(i => i.cycle !== '免校' && (state.labelLocation === 'ALL' || (i.location || '未設地點') === state.labelLocation));
    }
    if (state.labelBatchMode === 'active') return plantInsts.filter(i => i.status === '使用中' && i.cycle !== '免校');
    return plantInsts.filter(i => i.cycle !== '免校');
  }

  // ==================== 公開操作 API ====================
  window.CAL_APP = {
    switchTab(tab) { state.activeTab = tab; state.openDropdown = ''; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    setStateField(k, v) { state[k] = v; render(); },
    switchPlant(plant) {
      const p = plant === '香山' ? '香山' : '注春';
      if (state.currentPlant === p) return;
      state.currentPlant = p;
      try { localStorage.setItem(LS_KEY_PLANT, p); } catch (_) {}
      // 重置跨廠區篩選狀態，確保兩廠 100% 不混淆
      state.patrolLocations = [];
      state.patrolCategories = [];
      state.patrolSearch = '';
      state.selectedUid = '';
      state.calDraft = null;
      state.pendingUploadFile = null;
      if (p === '香山' && state.calMode === 'standard') state.calMode = 'general';
      state.instLocations = [];
      state.instCategories = [];
      state.instSearch = '';
      state.selectedInstUids = {};
      state.signCategories = [];
      state.signDateFilter = 'ALL';
      state.selectedSignIds = {};
      state.exportSingleUid = '';
      state.labelSelectedDate = '';
      state.labelLocation = 'ALL';
      state.selectedCalMonth = null;
      state.openDropdown = '';
      render();
      showToast(`已切換至「${getPlantMeta(p).companyName}」`);
    },
    goSharedStandard() {
      state.currentPlant = '注春';
      try { localStorage.setItem(LS_KEY_PLANT, '注春'); } catch (_) {}
      state.activeTab = 'calibrate';
      state.calMode = 'standard';
      state.selectedUid = '';
      state.calDraft = null;
      state.openDropdown = '';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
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
      state.patrolCategories = [];
      state.patrolSearch = '';
      state.selectedUid = '';
      state.calDraft = null;
      state.openDropdown = '';
      render();
    },
    setCalGroup(mode, masterGroup) {
      state.calMode = mode;
      if (masterGroup) state.patrolMasterGroup = masterGroup;
      state.patrolLocations = [];
      state.patrolCategories = [];
      state.patrolSearch = '';
      state.selectedUid = '';
      state.calDraft = null;
      state.pendingUploadFile = null;
      state.openDropdown = '';
      render();
    },
    togglePatrolFilter() {
      state.patrolFilterOpen = !state.patrolFilterOpen;
      state.openDropdown = '';
      render();
    },
    setPatrolSearch(val) {
      state.patrolSearch = val;
      const list = getPatrolList(getLatestCalibrationMap());
      if (list.length && !list.some(i => i.uid === state.selectedUid)) {
        state.selectedUid = list[0].uid;
        state.calDraft = createDraftForInstrument(list[0], list[0].status === '暫停使用');
      }
      render();
      // 恢復搜尋框游標焦點
      setTimeout(() => {
        const inp = document.querySelector('input[placeholder*="搜編號"]');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      }, 0);
    },
    toggleNextDateOverride() {
      state.showNextDateOverride = !state.showNextDateOverride;
      render();
    },
    toggleDropdown(key) {
      state.openDropdown = (state.openDropdown === key ? '' : key);
      render();
    },
    toggleMultiCheck(key, val) {
      if (key === 'draftStdRefs') {
        this.toggleDraftStdRef(val);
        return;
      }
      const mapKey = {
        patrolLoc: 'patrolLocations',
        patrolCat: 'patrolCategories',
        instLoc: 'instLocations',
        instCat: 'instCategories',
        signCat: 'signCategories'
      }[key];
      if (!mapKey) return;
      const arr = Array.isArray(state[mapKey]) ? state[mapKey].slice() : [];
      const idx = arr.indexOf(val);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(val);
      state[mapKey] = arr;
      if (key === 'patrolLoc' || key === 'patrolCat') { state.selectedUid = ''; state.calDraft = null; }
      render();
    },
    clearMultiCheck(key) {
      if (key === 'draftStdRefs') {
        if (state.calDraft) state.calDraft.stdRefs = [];
        state.openDropdown = '';
        render();
        return;
      }
      const mapKey = {
        patrolLoc: 'patrolLocations',
        patrolCat: 'patrolCategories',
        instLoc: 'instLocations',
        instCat: 'instCategories',
        signCat: 'signCategories'
      }[key];
      if (!mapKey) return;
      state[mapKey] = [];
      if (key === 'patrolLoc' || key === 'patrolCat') { state.selectedUid = ''; state.calDraft = null; }
      state.openDropdown = '';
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
      const p = normPlant(inst);
      if (state.currentPlant !== p) {
        state.currentPlant = p;
        try { localStorage.setItem(LS_KEY_PLANT, p); } catch (_) {}
      }
      state.activeTab = 'calibrate';
      state.calMode = inst.isStandard ? 'standard' : 'general';
      state.patrolMasterGroup = inst.masterGroup === 'equipment' ? 'equipment' : 'instrument';
      state.patrolStatus = inst.status === '暫停使用' ? 'suspended' : 'all';
      state.patrolLocations = [];
      state.patrolCategories = [];
      state.patrolSearch = '';
      state.selectedUid = uid;
      state.calDraft = createDraftForInstrument(inst, inst.status === '暫停使用');
      state.pendingUploadFile = null;
      state.openDropdown = '';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    editCalRecord(calId) {
      const rec = state.calibrations.find(c => c.id === calId);
      if (!rec) return;
      const inst = state.instruments.find(i => i.uid === rec.uid);
      if (!inst) return;
      state.modal = null;
      state.currentPlant = normPlant(inst);
      state.activeTab = 'calibrate';
      state.calMode = (inst.isStandard || rec.isExternal) ? 'standard' : 'general';
      state.patrolMasterGroup = inst.masterGroup === 'equipment' ? 'equipment' : 'instrument';
      state.patrolStatus = 'all';
      state.patrolLocations = [];
      state.patrolCategories = [];
      state.patrolSearch = '';
      state.selectedUid = inst.uid;
      state.calDraft = createDraftForInstrument(inst, rec.isRetest, rec);
      state.pendingUploadFile = null;
      state.openDropdown = '';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('已載入既有紀錄，修改後按「更新此筆紀錄」即可');
    },
    cancelEditCalibration() {
      const inst = state.instruments.find(i => i.uid === state.selectedUid);
      state.calDraft = inst ? createDraftForInstrument(inst, inst.status === '暫停使用') : null;
      state.pendingUploadFile = null;
      render();
      showToast('已取消編輯');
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
        if (state.calDraft.editingCalId) {
          const cur = state.calDraft.calibrators.slice();
          if (slot === 'primary') cur[0] = name;
          else cur[1] = name;
          state.calDraft.calibrators = [...new Set(cur.filter(Boolean))];
        } else {
          state.calDraft.calibrators = [...new Set([state.teamPrimary, state.teamSecondary].filter(Boolean))];
        }
      }
      render();
    },
    setDraftExternalLab(name) {
      if (!state.calDraft) return;
      state.calDraft.externalLab = name;
      state.calDraft.calibrators = [name];
      render();
    },
    toggleDraftStdRef(code) {
      if (!state.calDraft || !code) return;
      const cur = Array.isArray(state.calDraft.stdRefs) ? state.calDraft.stdRefs.slice() : [];
      const idx = cur.indexOf(code);
      if (idx >= 0) cur.splice(idx, 1);
      else cur.push(code);
      const order = getSharedStandardInstruments().map(s => s.code);
      cur.sort((a, b) => {
        const ia = order.indexOf(a), ib = order.indexOf(b);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
      state.calDraft.stdRefs = cur;
      render();
    },
    autoMatchScaleStdRefs() {
      if (!state.calDraft) return;
      const inferred = inferScaleWeightRefs(state.calDraft.points);
      state.calDraft.stdRefs = inferred;
      render();
      showToast(`已依測點自動勾選 ${inferred.length} 顆砝碼（${inferred.join('、')}）`);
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
      const isNumField = ['std', 'meas', 'm1', 'm2', 'm3'].includes(field);
      const nextVal = isNumField ? normalizeNumStr(val) : val;
      state.calDraft.points[idx][field] = nextVal;
      if (isNumField && nextVal !== String(val)) {
        const inp = document.getElementById(`ptInp-${idx}-${field}`);
        if (inp) inp.value = nextVal;
      }
      if (field === 'unit' && (state.calDraft.formType === 'scale_mixue' || state.calDraft.formType === 'scale')) {
        const inst = state.instruments.find(i => i.uid === state.calDraft.uid);
        const baseTol = (inst && inst.toleranceValue) || 20;
        state.calDraft.points[idx].tol = val === 'kg' ? (baseTol >= 1 ? baseTol / 1000 : baseTol) : baseTol;
      }
      recalcDraft();
      if (field === 'unit') { render(); return; }
      const p = state.calDraft.points[idx];
      const diffEl = document.getElementById('ptDiff-' + idx);
      if (diffEl) {
        const isScale = state.calDraft.formType === 'scale' || state.calDraft.formType === 'scale_mixue';
        diffEl.textContent = (isScale ? '差:' : '') + (p.diff !== null ? EXP.formatNum(p.diff) : '-');
      }
      const resEl = document.getElementById('ptRes-' + idx);
      if (resEl) {
        const rCls = p.result === '不合格' ? 'bg-rose-100 text-rose-700' : (p.result === '合格' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400');
        resEl.className = 'px-2 py-0.5 rounded-full text-[10px] font-extrabold ' + rCls;
        resEl.textContent = state.calDraft.formType === 'cooler'
          ? ((p.diff !== null ? '差 ' + EXP.formatNum(p.diff) + '℃｜' : '') + (p.result || '-'))
          : (p.result || '-');
      }
      const overallEl = document.getElementById('draftOverallBadge');
      if (overallEl) {
        const r = state.calDraft.result;
        overallEl.innerHTML = !r
          ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500">待輸入</span>'
          : r === '合格'
            ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800">✅ 合格</span>'
            : state.calDraft.coolerCanContinue
              ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800">⚠️ 單側故障</span>'
              : `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-100 text-rose-700">❌ ${esc(r)}</span>`;
      }
    },
    togglePointSign(idx, field) {
      const d = state.calDraft;
      if (!d || !d.points[idx]) return;
      const prevResult = d.result;
      const prevCoolerCan = d.coolerCanContinue;
      const cur = normalizeNumStr(d.points[idx][field]);
      let next = '';
      if (!cur) next = '-';
      else if (cur === '-') next = '';
      else if (cur.startsWith('-')) next = cur.slice(1);
      else next = '-' + cur;
      const inp = document.getElementById(`ptInp-${idx}-${field}`);
      if (inp) inp.value = next;
      this.updatePoint(idx, field, next);
      if (prevResult !== d.result || prevCoolerCan !== d.coolerCanContinue) {
        render();
      }
      const elAfter = document.getElementById(`ptInp-${idx}-${field}`);
      if (elAfter) {
        elAfter.focus();
        try { const len = elAfter.value.length; elAfter.setSelectionRange(len, len); } catch (_) {}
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
    toggleStdRefsOpen() {
      state.stdRefsOpen = !state.stdRefsOpen;
      render();
    },
    clearDraftMeasurements() {
      const d = state.calDraft;
      if (!d) return;
      d.points.forEach(p => {
        if (p.meas !== undefined) p.meas = '';
        if (p.m1 !== undefined) { p.m1 = ''; p.m2 = ''; p.m3 = ''; }
        p.diff = null;
        p.result = '';
      });
      d.prefilledFromDate = '';
      recalcDraft();
      render();
      showToast('已清空測定值');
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
      const isEditing = Boolean(d.editingCalId);
      const finalReportNo = formatReportNos(d);

      if (!isEditing) {
        if (d.formType === 'hygrometer') {
          const tp = d.points.find(p => p.kind === 'temp'), rp = d.points.find(p => p.kind === 'rh');
          state.batchStdMemory.hygrometer = { temp: tp ? tp.std : '', rh: rp ? rp.std : '' };
        } else if (['thermometer', 'brix_salt'].includes(d.formType)) {
          state.batchStdMemory[d.formType] = d.points.map(p => p.std);
        }
        if (d.isExternal && finalReportNo) {
          if (!state.batchStdMemory.__extReportNo || typeof state.batchStdMemory.__extReportNo !== 'object') {
            state.batchStdMemory.__extReportNo = {};
          }
          state.batchStdMemory.__extReportNo[d.formType] = finalReportNo;
        }
        try { localStorage.setItem(LS_KEY_BATCH_STD, JSON.stringify(state.batchStdMemory)); } catch (_) {}
      }

      let finalNote = String(d.note || '').trim();
      if (d.formType === 'cooler' && (d.coolerCanContinue || d.coolerBothBad) && d.coolerNotifyMaint) {
        if (!finalNote.includes('已通知廠務維修')) {
          finalNote = finalNote ? (finalNote + '；已通知廠務維修') : '已通知廠務維修';
        }
      }

      const cleanPoints = JSON.parse(JSON.stringify(d.points)).map(p => {
        ['std', 'meas', 'm1', 'm2', 'm3'].forEach(k => {
          if (p[k] !== undefined) {
            const n = parseNum(p[k]);
            p[k] = n !== null ? n : '';
          }
        });
        return p;
      });

      const calObj = {
        id: isEditing ? d.editingCalId : ('CAL-' + d.date.replace(/-/g, '') + '-' + Date.now().toString().slice(-4)),
        uid: d.uid,
        plant: normPlant(inst || d),
        code: d.code, formType: d.formType, date: d.date, nextDate: d.nextDate,
        calibrators: d.isExternal ? [d.externalLab || '亞諾士'] : (isEditing ? d.calibrators : [...new Set([state.teamPrimary, state.teamSecondary].filter(Boolean))]),
        isExternal: Boolean(d.isExternal),
        stdRefs: Array.isArray(d.stdRefs) ? d.stdRefs.filter(Boolean) : [],
        points: cleanPoints,
        result: d.result, reportNo: finalReportNo, reportUrl: d.reportUrl || '',
        note: finalNote,
        confirmedBy: isEditing ? (d.confirmedBy || '') : '',
        confirmedAt: isEditing ? (d.confirmedAt || '') : '',
        approvedBy: isEditing ? (d.approvedBy || '') : '',
        approvedAt: isEditing ? (d.approvedAt || '') : '',
        isRetest: Boolean(d.isRetest)
      };

      let linkStatusChange = '';
      if (!isEditing) {
        if (d.formType === 'cooler') {
          if (d.coolerBothBad && d.linkSuspend && inst && inst.status === '使用中') linkStatusChange = '暫停使用';
          else if ((d.result === '合格' || d.coolerCanContinue) && d.linkResume && inst && inst.status === '暫停使用') linkStatusChange = '使用中';
        } else {
          if ((d.result === '不合格' || d.result === '故障') && d.linkSuspend && inst && inst.status === '使用中') linkStatusChange = '暫停使用';
          else if (d.result === '合格' && d.linkResume && inst && inst.status === '暫停使用') linkStatusChange = '使用中';
        }
      }

      const payload = { calibration: calObj, linkStatusChange, operator: state.currentUser };
      if (state.pendingUploadFile) {
        payload.reportFileBase64 = state.pendingUploadFile.base64;
        payload.reportFileName = `${d.code}_${d.date}_${state.pendingUploadFile.name}`;
        payload.reportFileMime = state.pendingUploadFile.mime;
        if (state.mode === 'local') calObj.reportUrl = state.pendingUploadFile.base64;
      }

      const existIdx = state.calibrations.findIndex(c => c.id === calObj.id);
      if (existIdx >= 0) state.calibrations[existIdx] = calObj;
      else state.calibrations.push(calObj);

      if (linkStatusChange && inst) {
        const prev = inst.status; inst.status = linkStatusChange;
        state.auditLogs.unshift({
          id: 'LOG-' + Date.now(), timestamp: new Date().toISOString(), uid: inst.uid, code: inst.code,
          action: '校正連動狀態', operator: state.currentUser, detail: `${prev} → ${linkStatusChange}（${d.date} ${d.result}）`
        });
      }
      persistLocalDb();

      const actionVerb = isEditing ? '已更新' : '已儲存';
      if (state.mode === 'cloud' && state.gasUrl) {
        try {
          const res = await gasRequest('saveCalibration', payload, 'POST');
          if (res.calibration && res.calibration.reportUrl) calObj.reportUrl = res.calibration.reportUrl;
          persistLocalDb();
          showToast(`✅ ${d.code} ${actionVerb}至公司試算表（${d.coolerCanContinue ? '單側故障・維持使用中' : d.result}）`);
        } catch (_) {
          state.offlineQueue.push({ action: 'saveCalibration', payload, queuedAt: Date.now() });
          saveOfflineQueue();
          showToast(`📦 目前斷線，${d.code} 已暫存離線佇列`, 'warn');
        }
      } else {
        showToast(`✅ ${d.code} ${actionVerb}（${d.coolerCanContinue ? '單側故障・維持使用中' : d.result}）`);
      }

      state.pendingUploadFile = null;
      const patrolList = getPatrolList(getLatestCalibrationMap());
      if (goNext && !isEditing) {
        const curIdx = patrolList.findIndex(x => x.uid === d.uid);
        const nextInst = patrolList[curIdx + 1] || patrolList[0];
        if (nextInst) { state.selectedUid = nextInst.uid; state.calDraft = createDraftForInstrument(nextInst); }
      } else if (inst) {
        state.calDraft = createDraftForInstrument(inst);
      }
      render();
    },

    // 儀器管理
    setInstSubTab(t) {
      state.instSubTab = t;
      state.instCategories = [];
      state.instLocations = [];
      state.selectedInstUids = {};
      state.openDropdown = '';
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
        getPlantInstruments().filter(i => {
          if (i.masterGroup !== curGroup) return false;
          if (state.instCategories.length && !state.instCategories.includes(i.formType)) return false;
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
      const summary = `[${state.currentPlant}] 批次修改 ${uids.length} 台：${changes.join('、')}`;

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
    async fixLegacyTransferredCodes() {
      const targets = getLegacyTransferredInstruments();
      if (!targets.length) { showToast('目前沒有尚未整理的舊轉號設備'); return; }
      const updatedMap = new Map();
      const oldCodes = [];
      targets.forEach(inst => {
        inst.status = '已轉號';
        oldCodes.push(inst.code);
        updatedMap.set(inst.uid, inst);
        const m = String(inst.note || '').trim().match(/^轉(?:儀器編號)?\s*([A-Za-z0-9-]+)/);
        if (m && m[1]) {
          const newInst = state.instruments.find(x => x.code === m[1] && x.uid !== inst.uid);
          if (newInst) {
            newInst.previousCodes = Array.isArray(newInst.previousCodes) ? newInst.previousCodes : [];
            if (!newInst.previousCodes.includes(inst.code)) {
              newInst.previousCodes.push(inst.code);
              updatedMap.set(newInst.uid, newInst);
            }
          }
        }
      });
      const updatedList = [...updatedMap.values()];
      const summary = `舊轉號整理：${oldCodes.join('、')} → 已轉號`;
      state.auditLogs.unshift({
        id: 'LOG-' + Date.now(), timestamp: new Date().toISOString(),
        uid: 'BATCH', code: `${targets.length}筆舊編號`,
        action: '批次轉號整理', operator: state.currentUser, detail: summary
      });
      if (state.calDraft && targets.some(t => t.uid === state.calDraft.uid)) {
        state.selectedUid = '';
        state.calDraft = null;
      }
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try {
          await gasRequest('batchUpdateInstruments', { instruments: updatedList, operator: state.currentUser, summary }, 'POST');
        } catch (_) {
          for (const item of updatedList) {
            try { await gasRequest('saveInstrument', { instrument: item, operator: state.currentUser, reason: summary }, 'POST'); } catch (__) {}
          }
        }
      }
      render();
      showToast(`✅ 已將 ${oldCodes.join('、')} 改為「已轉號」，不會再跳出校正提醒！`);
    },
    openDetail(uid) { state.modal = { type: 'detail', uid }; render(); },
    closeModal() { state.modal = null; render(); },
    openNewInstrumentModal() {
      const plant = state.currentPlant;
      const isEqp = state.instSubTab === 'equipment';
      const ft = isEqp ? (plant === '香山' ? 'cold_room' : 'cooler') : 'scale';
      const def = TYPE_DEFAULTS[ft] || TYPE_DEFAULTS.scale;
      const dept = plant === '香山' ? (isEqp ? '生產部' : '香山') : '生產部';
      const pfx = pickDefaultPrefix(plant, ft, dept, false);
      const { nextCode } = computeNextCodeForPrefix(plant, pfx);
      const defName = (COMMON_NAMES_BY_TYPE[ft] && COMMON_NAMES_BY_TYPE[ft][0]) || '';

      state.modal = {
        type: 'editInst',
        codePrefix: pfx,
        customLocMode: false,
        draft: {
          uid: '', plant, code: nextCode, name: defName,
          masterGroup: def.masterGroup, formType: ft,
          range: def.range, brandModel: '', purchaseDate: fmtROC(todayISO()),
          toleranceText: def.tolText, toleranceValue: def.tolVal, toleranceValue2: null, toleranceInclusive: def.inclusive,
          location: '', department: dept, cycle: def.cycle, cycleMonths: { '季': 3, '半年': 6, '年': 12, '免校': 0 }[def.cycle] || 6,
          minUnit: def.minUnit, status: '使用中', scope: def.scope, isStandard: false,
          labelSize: def.labelSize, useQr: def.useQr,
          stdValues: def.stdVals.slice(), stdUnits: def.stdVals.map((_, idx) => (ft === 'scale_mixue' && idx >= 3) ? 'kg' : 'g'),
          previousCodes: [], note: ''
        }
      };
      render();
    },
    openEditInstrumentModal(uid) {
      const inst = state.instruments.find(i => i.uid === uid);
      if (inst) { state.modal = { type: 'editInst', draft: JSON.parse(JSON.stringify(inst)), customLocMode: false }; render(); }
    },
    onAddInstRuleChange(fromFormType = false) {
      if (!state.modal || state.modal.type !== 'editInst') return;
      const d = state.modal.draft;
      const el = (id) => document.getElementById(id);
      const ft = el('fFormType') ? el('fFormType').value : d.formType;
      const dept = el('fDept') ? el('fDept').value : d.department;
      const isStd = el('fIsStd') ? el('fIsStd').checked : d.isStandard;
      const mg = el('fMasterGroup') ? el('fMasterGroup').value : d.masterGroup;
      const locSel = el('fLocationSel') ? el('fLocationSel').value : d.location;
      const locVal = locSel === '__CUSTOM__' ? (el('fLocationCustom') ? el('fLocationCustom').value : d.location) : locSel;

      d.formType = ft;
      d.department = dept;
      d.isStandard = isStd;
      d.masterGroup = fromFormType ? ((TYPE_DEFAULTS[ft] && TYPE_DEFAULTS[ft].masterGroup) || mg) : mg;
      d.location = locVal;
      if (el('fBrand')) d.brandModel = el('fBrand').value;
      if (el('fNote')) d.note = el('fNote').value;

      if (fromFormType && TYPE_DEFAULTS[ft]) {
        const def = TYPE_DEFAULTS[ft];
        d.cycle = isStd ? '年' : def.cycle;
        d.toleranceText = def.tolText;
        d.toleranceValue = def.tolVal;
        d.minUnit = def.minUnit;
        d.range = def.range;
        d.labelSize = def.labelSize;
        d.useQr = def.useQr;
        d.toleranceInclusive = def.inclusive;
        d.scope = def.scope;
        d.stdValues = def.stdVals.slice();
        if (!d.uid) {
          d.name = (COMMON_NAMES_BY_TYPE[ft] && COMMON_NAMES_BY_TYPE[ft][0]) || '';
        }
      } else {
        if (el('fName')) d.name = el('fName').value;
        if (el('fCycle')) d.cycle = isStd ? '年' : el('fCycle').value;
        if (el('fTolText')) d.toleranceText = el('fTolText').value;
        if (el('fTolVal')) d.toleranceValue = parseNum(el('fTolVal').value) ?? d.toleranceValue;
        if (el('fLabelSize')) d.labelSize = el('fLabelSize').value;
        if (el('fScope')) d.scope = el('fScope').value;
        if (el('fRange')) d.range = el('fRange').value;
        if (el('fMinUnit')) d.minUnit = el('fMinUnit').value;
        if (el('fUseQr')) d.useQr = el('fUseQr').checked;
        if (el('fInclusive')) d.toleranceInclusive = el('fInclusive').checked;
      }

      // 新增模式自動依規則帶入下一個流水號
      if (!d.uid) {
        const pfx = pickDefaultPrefix(normPlant(d), d.formType, d.department, d.isStandard);
        state.modal.codePrefix = pfx;
        d.code = computeNextCodeForPrefix(normPlant(d), pfx).nextCode;
      }
      render();
    },
    onCodePrefixChange(pfx) {
      if (!state.modal || state.modal.type !== 'editInst') return;
      state.modal.codePrefix = pfx;
      const d = state.modal.draft;
      if (pfx !== '__CUSTOM__') {
        const res = computeNextCodeForPrefix(normPlant(d), pfx);
        d.code = res.nextCode;
        const codeInput = document.getElementById('fCode');
        if (codeInput) codeInput.value = res.nextCode;
        const hintEl = document.getElementById('fCodeHint');
        if (hintEl) {
          hintEl.textContent = res.maxCode
            ? `💡 目前最大編號：${res.maxCode} → 已自動帶入下一號防跳號（可手動微調）`
            : '💡 已依所選前綴產生起始編號（可手動微調）';
        }
      } else {
        const codeInput = document.getElementById('fCode');
        if (codeInput) { codeInput.value = ''; codeInput.focus(); }
      }
    },
    onLocSelectInModal(val) {
      if (!state.modal || state.modal.type !== 'editInst') return;
      const d = state.modal.draft;
      // 保留已編輯中的文字欄位
      const el = (id) => document.getElementById(id);
      if (el('fCode')) d.code = el('fCode').value;
      if (el('fName')) d.name = el('fName').value;
      if (el('fBrand')) d.brandModel = el('fBrand').value;
      if (el('fNote')) d.note = el('fNote').value;
      if (val === '__CUSTOM__') {
        state.modal.customLocMode = true;
        d.location = '';
      } else {
        state.modal.customLocMode = false;
        d.location = val;
      }
      render();
    },
    async submitInstrumentForm() {
      const d = state.modal.draft;
      const plant = normPlant(d);
      const code = document.getElementById('fCode').value.trim();
      const name = document.getElementById('fName').value.trim();
      if (!code || !name) return;
      if (!d.uid && collectPlantCodes(plant).includes(code)) {
        showToast(`${plant}廠區內編號已存在（含舊編號）：${code}`, 'error');
        return;
      }
      const cycle = document.getElementById('fCycle').value;
      const cycleMap = { '季': 3, '半年': 6, '年': 12, '免校': 0 };
      const stdRaw = (document.getElementById('fStdVals')?.value || '').trim();
      const stdVals = stdRaw ? stdRaw.split(/[,，\s]+/).map(Number).filter(Number.isFinite) : [];
      const ft = document.getElementById('fFormType').value;
      const mg = document.getElementById('fMasterGroup').value;
      const locSel = document.getElementById('fLocationSel');
      const locVal = (locSel && locSel.value === '__CUSTOM__')
        ? (document.getElementById('fLocationCustom')?.value || '').trim()
        : (locSel ? locSel.value.trim() : '');

      const newUidPrefix = (plant === '香山' ? 'XS-' : '') + (mg === 'equipment' ? 'EQP-' : 'INS-');
      const updated = Object.assign({}, d, {
        uid: d.uid || (newUidPrefix + Date.now().toString().slice(-6)),
        plant,
        code, name,
        masterGroup: mg, formType: ft,
        location: locVal,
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
        stdUnits: (ft === 'scale_mixue' || (ft === 'scale' && stdVals.length === 6)) ? ['g', 'g', 'g', 'kg', 'kg', 'kg'] : stdVals.map(() => 'g'),
        note: document.getElementById('fNote').value.trim()
      });

      const idx = state.instruments.findIndex(x => x.uid === updated.uid);
      const isNew = idx < 0;
      if (isNew) state.instruments.push(updated); else state.instruments[idx] = updated;
      state.auditLogs.unshift({
        id: 'LOG-' + Date.now(), timestamp: new Date().toISOString(), uid: updated.uid, code: updated.code,
        action: isNew ? '新增儀器' : '修改資料', operator: state.currentUser, detail: `[${plant}] ${isNew ? '新增' : '更新'} ${updated.name}`
      });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try { await gasRequest('saveInstrument', { instrument: updated, operator: state.currentUser }, 'POST'); }
        catch (err) { showToast('雲端寫入失敗：' + err.message, 'warn'); }
      }
      state.modal = null; render();
      showToast(isNew ? `✅ 已新增 ${plant} ${updated.code}` : `✅ 已更新 ${updated.code}`);
    },
    openChangeCodeModal(uid) { state.modal = { type: 'changeCode', uid }; render(); },
    async submitChangeCode() {
      const uid = state.modal.uid;
      const newCode = document.getElementById('ccNewCode').value.trim();
      const newLoc = document.getElementById('ccNewLoc').value.trim();
      const reason = document.getElementById('ccReason').value.trim();
      if (!newCode) return;
      const inst = state.instruments.find(i => i.uid === uid);
      const plant = normPlant(inst);
      if (getPlantInstruments(plant).some(x => x.code === newCode && x.uid !== uid)) {
        showToast('同廠區內新編號已存在', 'error'); return;
      }
      const oldCode = inst.code;
      inst.previousCodes = Array.isArray(inst.previousCodes) ? inst.previousCodes : [];
      if (!inst.previousCodes.includes(oldCode)) inst.previousCodes.push(oldCode);
      inst.code = newCode;
      if (newLoc) inst.location = newLoc;
      state.calibrations.forEach(c => { if (c.uid === uid) c.code = newCode; });
      state.auditLogs.unshift({
        id: 'LOG-' + Date.now(), timestamp: new Date().toISOString(), uid, code: newCode,
        action: '編號變更', operator: state.currentUser, detail: `[${plant}] ${oldCode} → ${newCode}（${reason}）`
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
    openExportSubTab(sub) { state.activeTab = 'export'; state.exportSubTab = sub; state.openDropdown = ''; render(); },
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
        catch (_) { showToast('提示：請更新公司端 Code.gs 至 v2.0 即可雲端清除，或直接選「田裕僑」按主管核准覆蓋', 'warn'); }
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
        const list = getPlantInstruments();
        if (!state.exportSingleUid && list.length) state.exportSingleUid = list[0].uid;
        state.exportScopeTag = '單台履歷';
      }
      render();
    },
    applyExportYear(yr) {
      state.exportYearPreset = yr;
      if (yr === 'ALL') {
        state.exportDateFrom = '';
        state.exportDateTo = '';
      } else {
        state.exportDateFrom = `${yr}-01-01`;
        state.exportDateTo = `${yr}-12-31`;
      }
      render();
    },
    setExportDateRange(bound, val) {
      if (bound === 'from') state.exportDateFrom = val;
      else state.exportDateTo = val;
      state.exportYearPreset = 'ALL';
      render();
    },
    toggleExportCat(id) { state.exportPreset = 'custom'; state.exportCats[id] = !state.exportCats[id]; state.exportScopeTag = '自訂範圍'; render(); },
    printSingleResume(uid) {
      const inst = state.instruments.find(i => i.uid === uid); if (!inst) return;
      document.getElementById('printArea').innerHTML = EXP.renderResumePageHtml(inst, state.calibrations.filter(c => c.uid === uid), state.signatures, {
        plant: normPlant(inst),
        dateMode: state.exportDateMode,
        includeSignatures: state.exportIncludeSignatures,
        supervisorStampDate: state.exportSupervisorStampDate,
        supervisorName: state.signApprover,
        printDate: todayISO()
      });
      setTimeout(() => window.print(), 120);
    },
    runPrintPdf() {
      const targets = getSelectedExportInstruments();
      if (!targets.length) { showToast('沒有選取任何設備', 'warn'); return; }
      const latestMap = getLatestCalibrationMap(), calsByUid = getFilteredCalsByUid();
      const opts = {
        plant: state.currentPlant,
        dateMode: state.exportDateMode,
        includeSignatures: state.exportIncludeSignatures,
        supervisorStampDate: state.exportSupervisorStampDate,
        supervisorName: state.signApprover,
        printDate: todayISO()
      };
      let html = '';
      if (state.exportIncludeLists) {
        const l1 = targets.filter(i => i.masterGroup === 'instrument'), l2 = targets.filter(i => i.masterGroup === 'equipment');
        if (l1.length) html += EXP.renderMasterListHtml('instrument', l1, latestMap, state.signatures, opts);
        if (l2.length) html += EXP.renderMasterListHtml('equipment', l2, latestMap, state.signatures, opts);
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
        const yrTag = state.exportYearPreset !== 'ALL' ? `_民國${Number(state.exportYearPreset) - 1911}年` : '';
        await EXP.exportAuditXlsx({
          instruments: targets, calibrationsByUid: getFilteredCalsByUid(), latestMap: getLatestCalibrationMap(),
          signatures: state.signatures,
          opts: {
            plant: state.currentPlant,
            dateMode: state.exportDateMode,
            includeLists: state.exportIncludeLists,
            includeResumes: state.exportIncludeResumes,
            includeSignatures: state.exportIncludeSignatures,
            supervisorStampDate: state.exportSupervisorStampDate,
            supervisorName: state.signApprover,
            printDate: todayISO(),
            scopeTag: state.exportScopeTag + yrTag
          }
        });
        showToast('✅ XLSX 下載完成！');
      } catch (err) { showToast('匯出失敗：' + err.message, 'error'); }
    },
    async runDownloadNiimbot(sizeFilter) {
      try {
        await EXP.exportNiimbotXlsx(getNiimbotTargetInstruments(), getLatestCalibrationMap(), {
          plant: state.currentPlant, dateMode: 'roc', sizeFilter
        });
        showToast('✅ 精臣雲標籤檔下載完成！');
      } catch (err) { showToast(err.message, 'warn'); }
    },

    // 設定：人員、簽名檔、5年歷史封存、連線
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
    async saveMaintenanceConfig() {
      const retentionDays = Number(document.getElementById('maintRetentionSelect')?.value || 1825);
      const archiveFolderId = (document.getElementById('maintFolderIdInput')?.value || '').trim();
      state.settings.maintenance = Object.assign({}, state.settings.maintenance || {}, { retentionDays, archiveFolderId });
      persistLocalDb();
      if (state.mode === 'cloud' && state.gasUrl) {
        try {
          await gasRequest('saveSettings', { maintenance: state.settings.maintenance }, 'POST');
          showToast(`✅ 已儲存封存設定（保留 ${retentionDays} 天）`);
        } catch (err) {
          showToast('本機已存；雲端需先更新 Code.gs v2.0', 'warn');
        }
      } else {
        showToast(`✅ 已儲存封存設定（保留 ${retentionDays} 天）`);
      }
      render();
    },
    async runArchiveNow() {
      if (state.mode !== 'cloud' || !state.gasUrl) { showToast('請先連線公司 Google 試算表', 'warn'); return; }
      const retentionDays = Number(document.getElementById('maintRetentionSelect')?.value || (state.settings.maintenance && state.settings.maintenance.retentionDays) || 1825);
      const archiveFolderId = (document.getElementById('maintFolderIdInput')?.value || '').trim();
      if (!confirm(`確定要封存超過 ${retentionDays} 天（已雙簽核且非儀器最新 1 筆）的歷史紀錄至雲端資料夾嗎？\n\n系統會先完整寫入年度備份試算表後，才會從主表移除。`)) return;
      try {
        showToast('正在封存至公司雲端資料夾...');
        const res = await gasRequest('archiveOldRecords', { retentionDays, archiveFolderId, operator: state.currentUser }, 'POST');
        if (res.maintenance) state.settings.maintenance = res.maintenance;
        persistLocalDb();
        showToast(`📦 封存完成！校正 ${res.archivedCalibrations} 筆、日誌 ${res.archivedLogs} 筆（保護最新 ${res.skippedLatest} 筆、未簽 ${res.skippedUnsigned} 筆）`);
        await syncFromCloud(true);
      } catch (err) {
        showToast('封存失敗（請確認公司端 Code.gs 已更新至 v2.0）：' + err.message, 'error');
      }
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
      const miss = getMissingSeedStats();
      const targetInsts = miss.insts.length ? miss.insts : window.CALIBRATION_SEED.instruments;
      const targetCals = miss.cals.length ? miss.cals : window.CALIBRATION_SEED.calibrations;
      const msg = miss.insts.length
        ? `確定要補匯入缺少的 ${miss.insts.length} 台設備（含香山 30 台＋移入注春米血區 3 座凍庫）與 ${miss.cals.length} 筆歷史紀錄至公司試算表嗎？\n\n（不會覆蓋或影響原本已簽核的資料）`
        : '目前雲端已包含全部初始資料，要再次檢查並補齊缺少項目嗎？';
      if (!confirm(msg)) return;
      try {
        showToast('正在寫入公司試算表...');
        const res = await gasRequest('importSeedData', {
          instruments: targetInsts,
          calibrations: targetCals,
          defaultStaff: state.settings.staff,
          operator: state.currentUser, overwrite: false
        }, 'POST');
        showToast(`🚀 補匯入完成！新增 ${res.importedInstruments} 台、${res.importedCalibrations} 筆`);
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
    const savedPlant = String(localStorage.getItem(LS_KEY_PLANT) || '注春').trim();
    state.currentPlant = savedPlant === '香山' ? '香山' : '注春';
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
      if (state.openDropdown) { state.openDropdown = ''; render(); }
    });

    const params = new URLSearchParams(location.search);
    const qrPlant = params.get('plant');
    if (qrPlant === '香山' || qrPlant === '注春') state.currentPlant = qrPlant;
    const qrCodeParam = params.get('id');
    if (qrCodeParam) {
      const pool = qrPlant ? getPlantInstruments(qrPlant) : state.instruments;
      const found = pool.find(i => i.code === qrCodeParam || (i.previousCodes || []).includes(qrCodeParam));
      if (found) {
        state.currentPlant = normPlant(found);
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

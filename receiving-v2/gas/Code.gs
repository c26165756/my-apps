/**
 * 廠內進料驗收系統 V2.5 — 純 JSON API 後端 (Google Apps Script V8)
 * =====================================================================
 * 前端已獨立託管於 GitHub Pages（receiving-v2 / receiving-prep / receiving-qc 共用核心），
 * 本 Apps Script 只需要這「唯一一個 Code.gs 檔案」，不需再保留 Index.html！
 *
 * 【更新既有部署步驟（保留原本 /exec 網址，不用改 GitHub）】
 * 1. 開啟原本的 Apps Script 專案「進料驗收系統 V2」，將本檔完整貼入 Code.gs 並存檔
 * 2. 左側「專案設定 → 指令碼屬性」確認已新增：
 *    屬性：ACCESS_KEY   值：廠內專屬暗號
 *    （本檔不含明碼暗號，請務必於指令碼屬性設定 ACCESS_KEY）
 * 3. 右上「部署 → 管理部署作業 → 點選鉛筆編輯 → 版本選『建立新版本』→ 部署」
 *    ※ 使用「管理部署作業」更新版本，網址不會改變！
 * 4. （如尚未設定）於編輯器執行一次 setupMaintenanceTriggers()，啟用每週日凌晨自動清理與封存。
 */

const TZ = 'Asia/Taipei';
const TZ_OFFSET_MS = 8 * 60 * 60 * 1000;
const SPREADSHEET_ID = '1jMJDKreFCt1v22UZQuPOMC6J8hqFZEi_Zr69EUw8w9A';
const PHOTO_FOLDER_NAME = '驗收紀錄照片';

const SHEET_MASTER = '產品主檔';
const SHEET_SCHEDULE = '來貨排程V2';
const SHEET_V2_RECORDS = 'V2驗收紀錄';
const SHEET_SETTINGS = '系統設定';
const SHEET_V1_RESP = '表單回應 2';

const DEFAULT_QUICK_PICKS = ['青蔥', '紅蔥頭', '大辣椒', '薑母', '蒜仁', '小辣椒', '酸菜', '薑絲', '紅蘿蔔'];

const V2_HEADERS = [
  '紀錄ID', '進貨日期', '歸屬公司', '廠商簡稱', '品名',
  '規格', '單位', '採購數量', '已交數量', '批號',
  '備貨驗收人', '備貨時間', '溫度', '包裝', '外觀',
  '無異物', '備註', '衛管人員', '衛管時間', '照片連結',
  '多箱秤重明細', '狀態'
];

// CacheService 鍵值（拆分為多鍵，確保單筆永不超過 100KB 上限）
const CACHE_VER = 'recv_v25_ver';
const CACHE_BOOT_CORE = 'recv_v25_boot_core';
const CACHE_BOOT_SIGS = 'recv_v25_boot_sigs';
const CACHE_HIST_MAP = 'recv_v26_hist_map';
const CACHE_DAILY_PREFIX = 'recv_v25_daily_';
const CACHE_TX_PREFIX = 'recv_v25_tx_';
const PROP_DATA_VER = 'RECEIVING_V2_DATA_VERSION';
const PROP_CHANGE_REQS = 'RECEIVING_V2_CHANGE_REQUESTS';

// 寫入時都會即時失效或增量更新快取，因此可安心拉長 TTL，讓大部分讀取 0 次存取試算表
const TTL_BOOT_CORE = 600;
const TTL_BOOT_SIGS = 1800;
const TTL_HIST_MAP = 1800;
const TTL_DAILY = 300;
const TTL_TX = 180;

// ==================== 試算表與快取工具 ====================

function getSpreadsheet_() {
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active && (!SPREADSHEET_ID || active.getId() === SPREADSHEET_ID)) {
      return active;
    }
  } catch (_) {}
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function readCacheJson_(key) {
  try {
    const raw = CacheService.getScriptCache().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function writeCacheJson_(key, obj, ttlSec) {
  try {
    const str = JSON.stringify(obj);
    if (str.length < 95000) {
      CacheService.getScriptCache().put(key, str, ttlSec);
    }
  } catch (_) {}
}

function readChangeRequests_() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(PROP_CHANGE_REQS);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

function writeChangeRequests_(list) {
  const safe = Array.isArray(list) ? list.slice(-50) : [];
  PropertiesService.getScriptProperties().setProperty(PROP_CHANGE_REQS, JSON.stringify(safe));
  return safe;
}

function removeChangeRequestByRecordId_(recordId) {
  const id = String(recordId || '').trim();
  if (!id) return false;
  const list = readChangeRequests_();
  const next = list.filter(function (x) { return String(x.recordId || '').trim() !== id; });
  if (next.length !== list.length) {
    writeChangeRequests_(next);
    return true;
  }
  return false;
}

function parseBatchKeyNum_(raw) {
  const s = String(raw || '').trim();
  let m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
  m = s.match(/^(\d{3})(\d{2})(\d{2})$/);
  if (m) return (Number(m[1]) + 1911) * 10000 + Number(m[2]) * 100 + Number(m[3]);
  m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
  if (m) return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
  m = s.match(/^(\d{3})[-./](\d{1,2})[-./](\d{1,2})$/);
  if (m) return (Number(m[1]) + 1911) * 10000 + Number(m[2]) * 100 + Number(m[3]);
  return 0;
}

/**
 * 支援多批號（如 "20270223(30箱)\n20270310(30箱)" 或 "20270223 / 20270324"）
 * 萃取出最新的一組純批號，作為下次來貨的 FIFO 比對基準
 */
function extractBestBatchToken_(rawBatch) {
  const s = String(rawBatch || '').trim();
  if (!s) return '';
  const parts = s.split(/[\n\r\/／,，;；]+/).map(function (p) {
    return String(p || '').replace(/[（(][^）)]*[）)]/g, '').trim();
  }).filter(Boolean);
  if (parts.length === 0) return s;
  let best = parts[0];
  let bestKey = parseBatchKeyNum_(best);
  for (let i = 1; i < parts.length; i++) {
    const k = parseBatchKeyNum_(parts[i]);
    if (k > bestKey) {
      bestKey = k;
      best = parts[i];
    }
  }
  return best;
}

function patchHistoryCache_(rec) {
  if (!rec || !rec.product || rec.status === '未到貨') return;
  try {
    const map = readCacheJson_(CACHE_HIST_MAP);
    if (!map) return;
    const prev = map[rec.product] || { b: '', d: '', pb: '', pd: '', t: 0, lt: '', p: [1, 1, 0], h: 0 };
    const hasP = rec.pack ? 1 : 0;
    const hasA = rec.appearance ? 1 : 0;
    const hasF = rec.foreign ? 1 : 0;
    const cleanBatch = extractBestBatchToken_(rec.batch);

    let nextB = prev.b || '';
    let nextD = prev.d || '';
    let nextPb = prev.pb || '';
    let nextPd = prev.pd || '';
    if (cleanBatch && rec.date) {
      if (!nextD || rec.date === nextD) {
        nextB = cleanBatch;
        nextD = rec.date;
      } else if (rec.date > nextD) {
        nextPb = nextB;
        nextPd = nextD;
        nextB = cleanBatch;
        nextD = rec.date;
      } else if (rec.date < nextD && (!nextPd || rec.date >= nextPd)) {
        nextPb = cleanBatch;
        nextPd = rec.date;
      }
    }

    map[rec.product] = {
      b: nextB,
      d: nextD,
      pb: nextPb,
      pd: nextPd,
      t: rec.temp !== '' && rec.temp !== undefined ? 1 : prev.t,
      lt: rec.temp !== '' && rec.temp !== undefined ? String(rec.temp) : prev.lt,
      p: (hasP || hasA || hasF) ? [hasP, hasA, hasF] : prev.p,
      h: (hasP || hasA || hasF) ? 1 : prev.h
    };
    writeCacheJson_(CACHE_HIST_MAP, map, TTL_HIST_MAP);
  } catch (_) {}
}

function getDataVersion_() {
  try {
    const cached = CacheService.getScriptCache().get(CACHE_VER);
    if (cached) return cached;
  } catch (_) {}
  const props = PropertiesService.getScriptProperties();
  let ver = props.getProperty(PROP_DATA_VER);
  if (!ver) {
    ver = String(Date.now());
    props.setProperty(PROP_DATA_VER, ver);
  }
  try {
    CacheService.getScriptCache().put(CACHE_VER, ver, 600);
  } catch (_) {}
  return ver;
}

function invalidateCaches_(opts) {
  const o = opts || {};
  const newVer = String(Date.now());
  try {
    PropertiesService.getScriptProperties().setProperty(PROP_DATA_VER, newVer);
  } catch (_) {}
  try {
    const cache = CacheService.getScriptCache();
    const keys = [CACHE_VER];
    if (o.bootCore) keys.push(CACHE_BOOT_CORE);
    if (o.bootSigs) keys.push(CACHE_BOOT_SIGS);
    if (o.histMap) keys.push(CACHE_HIST_MAP);

    const today = getTodayISO_();
    const dateSet = {};
    dateSet[today] = true;
    dateSet[shiftDateISO_(today, -1)] = true;
    dateSet[shiftDateISO_(today, 1)] = true;
    if (Array.isArray(o.dates)) {
      o.dates.forEach(function (d) {
        const iso = formatDateISO_(d);
        if (iso) dateSet[iso] = true;
      });
    }
    Object.keys(dateSet).forEach(function (d) {
      keys.push(CACHE_DAILY_PREFIX + d);
    });
    cache.removeAll(keys);
    cache.put(CACHE_VER, newVer, 600);
  } catch (_) {}
  return newVer;
}

// ==================== 驗證與 HTTP 進入點 ====================

function getAccessKey_() {
  return String(PropertiesService.getScriptProperties().getProperty('ACCESS_KEY') || '').trim();
}

function isAuthorized_(providedKey) {
  const expected = getAccessKey_();
  if (!expected) return true;
  return String(providedKey || '').trim() === expected;
}

function jsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function unauthorizedJsonResponse_() {
  return jsonOutput_({ ok: false, code: 'AUTH_FAILED', error: '暗號錯誤或未授權' });
}

function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  const reqKey = params.key ? String(params.key).trim() : '';
  if (!isAuthorized_(reqKey)) {
    return unauthorizedJsonResponse_();
  }
  const action = String(params.action || 'getInitBundle').trim();
  try {
    const data = dispatchApi_(action, params);
    return jsonOutput_(Object.assign({ ok: true }, data));
  } catch (err) {
    return jsonOutput_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    const params = (e && e.parameter) ? e.parameter : {};
    const reqKey = (payload && (payload.accessKey || payload.key)) || params.key || '';
    if (!isAuthorized_(reqKey)) {
      return unauthorizedJsonResponse_();
    }
    const action = String((payload && payload.action) || params.action || '').trim();
    if (!action) throw new Error('缺少 action 參數');
    const result = dispatchApi_(action, payload);
    return jsonOutput_(Object.assign({ ok: true }, result));
  } catch (err) {
    return jsonOutput_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function apiCall(action, payload) {
  try {
    const result = dispatchApi_(String(action || ''), payload || {});
    return Object.assign({ ok: true }, result);
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
}

function dispatchApi_(action, payload) {
  switch (action) {
    case 'ping': return { version: getDataVersion_(), todayStr: getTodayISO_() };
    case 'getInitBundle': return getInitBundle(payload);
    case 'getBootstrapData': return getBootstrapData();
    case 'getDailyData': return getDailyData(payload);
    case 'getHistoryMap': return { historyMap: getHistoryMap_() };
    case 'getProductHistory': return getProductHistory(payload);
    case 'submitReceiving': return submitReceiving(payload);
    case 'deleteReceiving': return deleteReceiving(payload);
    case 'requestRecordChange': return requestRecordChange(payload);
    case 'resolveRecordChange': return resolveRecordChange(payload);
    case 'submitQC': return submitQC(payload);
    case 'batchSign': return batchSign(payload);
    case 'saveSignature': return saveSignature(payload);
    case 'saveQuickPicks': return saveQuickPicks(payload);
    case 'updateProductWeighFlag': return updateProductWeighFlag(payload);
    case 'addProductMaster': return addProductMaster(payload);
    case 'updateProductMaster': return updateProductMaster(payload);
    case 'renameVendorMaster': return renameVendorMaster(payload);
    case 'getReportRecords': return getReportRecords(payload);
    case 'cleanupOldSchedule': return cleanupOldSchedule();
    case 'archiveOldRecords': return archiveOldRecords();
    default:
      throw new Error('不支援的 action：' + action);
  }
}

// ==================== 快速日期與格式輔助（免迴圈呼叫 Utilities.formatDate） ====================

function pad2_(n) {
  return n < 10 ? '0' + n : '' + n;
}

function formatDateISO_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    const t = val.getTime();
    if (isNaN(t)) return '';
    const d = new Date(t + TZ_OFFSET_MS);
    return d.getUTCFullYear() + '-' + pad2_(d.getUTCMonth() + 1) + '-' + pad2_(d.getUTCDate());
  }
  const s = String(val).trim().replace(/\//g, '-');
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + pad2_(Number(m[2])) + '-' + pad2_(Number(m[3]));
  return s;
}

function formatTimeHHMM_(val) {
  if (!val && val !== 0) return '';
  if (val instanceof Date) {
    const t = val.getTime();
    if (isNaN(t)) return '';
    const d = new Date(t + TZ_OFFSET_MS);
    return pad2_(d.getUTCHours()) + ':' + pad2_(d.getUTCMinutes());
  }
  if (typeof val === 'number' && val >= 0 && val < 1) {
    const totalMin = Math.round(val * 24 * 60);
    return pad2_(Math.floor(totalMin / 60) % 24) + ':' + pad2_(totalMin % 60);
  }
  const m = String(val).match(/(\d{1,2}):(\d{2})/);
  return m ? pad2_(Number(m[1])) + ':' + m[2] : String(val).trim();
}

function getTodayISO_() {
  return formatDateISO_(new Date());
}

function getNowHHMM_() {
  return formatTimeHHMM_(new Date());
}

function shiftDateISO_(dateISO, deltaDays) {
  const parts = String(dateISO).split('-');
  const ms = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + deltaDays);
  const d = new Date(ms);
  return d.getUTCFullYear() + '-' + pad2_(d.getUTCMonth() + 1) + '-' + pad2_(d.getUTCDate());
}

function normalizeTemp_(raw) {
  if (raw === '' || raw === null || raw === undefined) return '';
  const cleaned = String(raw)
    .trim()
    .replace(/[－—–﹣]/g, '-')
    .replace(/[。，,]/g, '.');
  if (cleaned === '' || cleaned === '-') return '';
  return !isNaN(Number(cleaned)) ? String(Number(cleaned)) : cleaned;
}

function formatBatchText_(val) {
  if (val === '' || val === null || val === undefined) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return formatDateISO_(val);
  }
  const s = String(val).trim();
  // 相容早期被試算表轉成浮點數的批號（如 1151207.0）
  if (/^\d+\.0+$/.test(s)) return s.replace(/\.0+$/, '');
  return s;
}

function parseV2Row_(row, rowNum) {
  let weighDetails = [];
  if (row[20]) {
    try {
      const parsed = JSON.parse(String(row[20]));
      if (Array.isArray(parsed)) weighDetails = parsed;
    } catch (_) {}
  }
  return {
    rowNum: rowNum,
    id: String(row[0] || '').trim(),
    date: formatDateISO_(row[1]),
    company: String(row[2] || '').trim(),
    vendor: String(row[3] || '').trim(),
    product: String(row[4] || '').trim(),
    spec: String(row[5] || '').trim(),
    unit: String(row[6] || '').trim(),
    orderQty: row[7] !== '' && row[7] !== null && row[7] !== undefined ? String(row[7]).trim() : '',
    qty: row[8] !== '' && row[8] !== null && row[8] !== undefined ? String(row[8]).trim() : '',
    batch: formatBatchText_(row[9]),
    prepSigner: String(row[10] || '').trim(),
    prepTime: formatTimeHHMM_(row[11]),
    temp: row[12] !== '' && row[12] !== null && row[12] !== undefined ? String(row[12]).trim() : '',
    pack: String(row[13] || '').trim(),
    appearance: String(row[14] || '').trim(),
    foreign: String(row[15] || '').trim(),
    note: String(row[16] || '').trim(),
    qcSigner: String(row[17] || '').trim(),
    qcTime: formatTimeHHMM_(row[18]),
    photoUrl: String(row[19] || '').trim(),
    weighDetails: weighDetails,
    status: String(row[21] || '').trim()
  };
}

function ensureV2Sheet_(ss) {
  let sheet = ss.getSheetByName(SHEET_V2_RECORDS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_V2_RECORDS);
    sheet.getRange(1, 1, 1, V2_HEADERS.length).setValues([V2_HEADERS]);
    sheet.getRange(1, 1, 1, V2_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// ==================== 讀取設定、主檔與快取 ====================

function readProducts_(ss) {
  const sheet = ss.getSheetByName(SHEET_MASTER);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, 9).getValues();
  const list = [];
  for (let i = 0; i < vals.length; i++) {
    const r = vals[i];
    const name = String(r[2] || '').trim();
    const status = String(r[6] || '').trim();
    if (!name || status !== '啟用') continue;
    list.push({
      rowNum: i + 2,
      company: String(r[0] || '').trim(),
      vendor: String(r[1] || '').trim(),
      name: name,
      spec: String(r[3] || '').trim(),
      unit: String(r[4] || '').trim(),
      isWeigh: String(r[5] || '').trim() === '是',
      alias: String(r[7] || '').trim(),
      note: String(r[8] || '').trim()
    });
  }
  return list;
}

function readSettings_(ss) {
  const sheet = ss.getSheetByName(SHEET_SETTINGS);
  const companies = {};
  const staff = { prep: [], qc: [] };
  const staffSignatures = {};
  const maintenance = {
    scheduleRetentionDays: 30,
    recordRetentionDays: 730,
    archiveFolderId: ''
  };
  let quickPicks = DEFAULT_QUICK_PICKS.slice();
  let quickPicksSmart = true;
  let quickPicksRow = -1;
  let quickPicksSmartRow = -1;
  const lineWorks = {
    enabled: false,
    webhookUrl: '',
    events: ['receiving_submitted', 'qc_abnormal', 'qc_waiting_prep']
  };

  if (!sheet || sheet.getLastRow() < 2) {
    return {
      companies: companies,
      staff: staff,
      staffSignatures: staffSignatures,
      maintenance: maintenance,
      quickPicks: quickPicks,
      quickPicksSmart: quickPicksSmart,
      quickPicksRow: quickPicksRow,
      quickPicksSmartRow: quickPicksSmartRow,
      lineWorks: lineWorks
    };
  }

  const vals = sheet.getRange(1, 1, sheet.getLastRow(), Math.max(5, sheet.getLastColumn())).getValues();
  let mode = '';
  for (let i = 0; i < vals.length; i++) {
    const c0 = String(vals[i][0] || '').trim();
    const c1 = String(vals[i][1] || '').trim();
    const c2 = String(vals[i][2] || '').trim();
    const c3 = String(vals[i][3] || '').trim();

    if (!c0 && !c1) continue;
    if (c0 === '公司簡稱') { mode = 'company'; continue; }
    if (c0 === '角色' && c1 === '人員姓名') { mode = 'staff'; continue; }
    if (c0 === '已停用品項紀錄' || c0 === '停用品名') { mode = 'disabled'; continue; }
    if (c0 === '人員與簽名檔設定') { mode = ''; continue; }
    if (c0 === '系統維護參數' || c0 === '參數名稱') { mode = 'maint'; continue; }

    if (c0 === '常用快選品項') {
      quickPicksRow = i + 1;
      const parsed = c1.split(/[,，、\n]+/).map(function (x) { return String(x || '').trim(); }).filter(Boolean);
      if (parsed.length > 0) quickPicks = parsed;
      continue;
    }
    if (c0 === '快選智慧模式') {
      quickPicksSmartRow = i + 1;
      quickPicksSmart = !(c1 === '關閉' || c1 === 'false' || c1 === '0' || c1 === '否');
      continue;
    }
    if (c0 === 'LINEWORKS通知啟用') {
      lineWorks.enabled = (c1 === '開啟' || c1 === 'true' || c1 === '1' || c1 === '是');
      continue;
    }
    if (c0 === 'LINEWORKS_WEBHOOK') {
      lineWorks.webhookUrl = c1;
      continue;
    }
    if (c0 === 'LINEWORKS通知事件') {
      const evs = c1.split(/[,，、\s]+/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (evs.length > 0) lineWorks.events = evs;
      continue;
    }

    if (mode === 'company') {
      const status = String(vals[i][4] || '啟用').trim();
      if (c0 && status === '啟用') {
        companies[c0] = {
          shortName: c0,
          fullName: c1 || c0,
          docCode: c2,
          footerText: c3 || '備貨組及衛管依『原物料驗收標準』驗收'
        };
      }
    } else if (mode === 'staff') {
      const status = c3 || '啟用';
      if (c1 && c2) {
        staffSignatures[c1] = c2;
      }
      if (c1 && status === '啟用') {
        const isPrep = c0.indexOf('備貨') !== -1;
        const group = isPrep ? 'prep' : 'qc';
        staff[group].push({
          rowNum: i + 1,
          roleLabel: c0,
          name: c1,
          sigDataUrl: c2
        });
      }
    } else if (mode === 'maint' || c0 === '排程保留天數' || c0 === '驗收紀錄保留天數' || c0 === '封存資料夾ID') {
      if (c0 === '排程保留天數' && !isNaN(Number(c1)) && Number(c1) > 0) {
        maintenance.scheduleRetentionDays = Number(c1);
      } else if (c0 === '驗收紀錄保留天數' && !isNaN(Number(c1)) && Number(c1) > 0) {
        maintenance.recordRetentionDays = Number(c1);
      } else if (c0 === '封存資料夾ID') {
        maintenance.archiveFolderId = c1;
      }
    }
  }

  try {
    const props = PropertiesService.getScriptProperties();
    const pEnabled = props.getProperty('LINEWORKS_ENABLED');
    const pWebhook = props.getProperty('LINEWORKS_WEBHOOK_URL');
    if (pEnabled !== null && pEnabled !== '') {
      lineWorks.enabled = (pEnabled === 'true' || pEnabled === '1' || pEnabled === '開啟');
    }
    if (pWebhook) lineWorks.webhookUrl = pWebhook;
  } catch (_) {}

  return {
    companies: companies,
    staff: staff,
    staffSignatures: staffSignatures,
    maintenance: maintenance,
    quickPicks: quickPicks,
    quickPicksSmart: quickPicksSmart,
    quickPicksRow: quickPicksRow,
    quickPicksSmartRow: quickPicksSmartRow,
    lineWorks: lineWorks
  };
}

function computeFrequentProducts_(ss) {
  const counts = {};
  const cutoff = shiftDateISO_(getTodayISO_(), -45);

  const v2Sheet = ss.getSheetByName(SHEET_V2_RECORDS);
  if (v2Sheet && v2Sheet.getLastRow() >= 2) {
    const vals = v2Sheet.getRange(2, 1, v2Sheet.getLastRow() - 1, V2_HEADERS.length).getValues();
    for (let i = 0; i < vals.length; i++) {
      const d = formatDateISO_(vals[i][1]);
      const p = String(vals[i][4] || '').trim();
      const st = String(vals[i][21] || '').trim();
      if (!p || st === '未到貨' || (d && d < cutoff)) continue;
      counts[p] = (counts[p] || 0) + 2;
    }
  }

  const v1Sheet = ss.getSheetByName(SHEET_V1_RESP);
  if (v1Sheet && v1Sheet.getLastRow() >= 2) {
    const lastRow = v1Sheet.getLastRow();
    const startRow = Math.max(2, lastRow - 400);
    const v1Vals = v1Sheet.getRange(startRow, 1, lastRow - startRow + 1, 4).getValues();
    for (let i = 0; i < v1Vals.length; i++) {
      const p = String(v1Vals[i][1] || v1Vals[i][2] || v1Vals[i][3] || '').trim();
      if (!p) continue;
      counts[p] = (counts[p] || 0) + 1;
    }
  }

  return Object.keys(counts)
    .map(function (name) { return { name: name, count: counts[name] }; })
    .sort(function (a, b) { return b.count - a.count; })
    .slice(0, 30);
}

/**
 * 一次計算並快取全品項歷史索引（批號、測溫、慣例檢查點）
 * 讓前端選取品項時 0ms 即時回應，不再每次點品項都重掃 1,200 列 V1 表單！
 */
function buildHistoryMap_(ss, products) {
  const aliasToCanon = {};
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    if (p.alias) {
      p.alias.split(/[,，、;；]+/).forEach(function (al) {
        const clean = String(al || '').trim();
        if (clean) aliasToCanon[clean] = p.name;
      });
    }
  }

  const map = {};
  function ensureEntry(name) {
    if (!map[name]) {
      map[name] = {
        b: '',    // latestBatch
        bd: '',   // latestBatchDate
        pb: '',   // prevBatch (strictly earlier date than bd)
        pbd: '',  // prevBatchDate
        t: 0,     // hasTempHistory (0/1)
        lt: '',   // latestTemp
        td: '',   // latestTempDate
        p: null,  // [pack, app, foreign] 0/1
        pd: ''    // checkPatternDate
      };
    }
    return map[name];
  }

  function recordBatch(entry, rawBatch, recDate) {
    const batch = extractBestBatchToken_(rawBatch);
    if (!batch || !recDate) return;
    if (!entry.bd) {
      entry.b = batch;
      entry.bd = recDate;
    } else if (recDate > entry.bd) {
      entry.pb = entry.b;
      entry.pbd = entry.bd;
      entry.b = batch;
      entry.bd = recDate;
    } else if (recDate < entry.bd && (!entry.pbd || recDate > entry.pbd)) {
      entry.pb = batch;
      entry.pbd = recDate;
    }
  }

  // 1. V2 驗收紀錄（由新往舊掃描，嚴格區分不同日期確保抓得到「當天之前」的上一次效期）
  const v2Sheet = ss.getSheetByName(SHEET_V2_RECORDS);
  if (v2Sheet && v2Sheet.getLastRow() >= 2) {
    const vals = v2Sheet.getRange(2, 1, v2Sheet.getLastRow() - 1, V2_HEADERS.length).getValues();
    for (let i = vals.length - 1; i >= 0; i--) {
      const rawName = String(vals[i][4] || '').trim();
      if (!rawName) continue;
      const status = String(vals[i][21] || '').trim();
      if (status === '未到貨') continue;
      const name = aliasToCanon[rawName] || rawName;
      const entry = ensureEntry(name);
      const recDate = formatDateISO_(vals[i][1]);
      const batch = formatBatchText_(vals[i][9]);
      const temp = vals[i][12] !== '' && vals[i][12] !== null && vals[i][12] !== undefined ? String(vals[i][12]).trim() : '';
      const hasP = String(vals[i][13] || '').trim() ? 1 : 0;
      const hasA = String(vals[i][14] || '').trim() ? 1 : 0;
      const hasF = String(vals[i][15] || '').trim() ? 1 : 0;

      recordBatch(entry, batch, recDate);
      if (temp !== '') {
        entry.t = 1;
        if (!entry.td || recDate > entry.td) {
          entry.lt = temp;
          entry.td = recDate;
        }
      }
      if ((hasP || hasA || hasF) && (!entry.pd || recDate > entry.pd)) {
        entry.p = [hasP, hasA, hasF];
        entry.pd = recDate;
      }
    }
  }

  // 2. V1 表單回應 2（近 1,200 列，由新往舊）
  const v1Sheet = ss.getSheetByName(SHEET_V1_RESP);
  if (v1Sheet && v1Sheet.getLastRow() >= 2) {
    const lastRow = v1Sheet.getLastRow();
    const startRow = Math.max(2, lastRow - 1200);
    const v1Vals = v1Sheet.getRange(startRow, 1, lastRow - startRow + 1, 9).getValues();
    for (let i = v1Vals.length - 1; i >= 0; i--) {
      const row = v1Vals[i];
      const rawName = String(row[1] || row[2] || row[3] || '').trim();
      if (!rawName) continue;
      const name = aliasToCanon[rawName] || rawName;
      const entry = ensureEntry(name);
      const recDate = formatDateISO_(row[0]);
      const batch = formatBatchText_(row[4]);
      const temp = row[5] !== '' && row[5] !== null && row[5] !== undefined ? String(row[5]).trim() : '';
      const hasP = String(row[6] || '').trim() ? 1 : 0;
      const hasA = String(row[7] || '').trim() ? 1 : 0;
      const hasF = String(row[8] || '').trim() ? 1 : 0;

      recordBatch(entry, batch, recDate);
      if (temp !== '') {
        entry.t = 1;
        if (!entry.td || recDate > entry.td) {
          entry.lt = temp;
          entry.td = recDate;
        }
      }
      if ((hasP || hasA || hasF) && (!entry.pd || recDate > entry.pd)) {
        entry.p = [hasP, hasA, hasF];
        entry.pd = recDate;
      }
    }
  }

  // 壓縮輸出格式，節省傳輸量與 CacheService 空間
  const compact = {};
  Object.keys(map).forEach(function (k) {
    const e = map[k];
    compact[k] = {
      b: e.b,
      d: e.bd,
      pb: e.pb,
      pd: e.pbd,
      t: e.t,
      lt: e.lt,
      p: e.p || [1, 1, 0],
      h: e.p ? 1 : 0
    };
  });
  return compact;
}

function getHistoryMap_(ssOpt, productsOpt) {
  const cached = readCacheJson_(CACHE_HIST_MAP);
  if (cached) return cached;
  const ss = typeof ssOpt === 'function' ? ssOpt() : (ssOpt || getSpreadsheet_());
  const products = productsOpt || readProducts_(ss);
  const built = buildHistoryMap_(ss, products);
  writeCacheJson_(CACHE_HIST_MAP, built, TTL_HIST_MAP);
  return built;
}

function getBootstrapData(ssOpt) {
  const cachedCore = readCacheJson_(CACHE_BOOT_CORE);
  const cachedSigs = readCacheJson_(CACHE_BOOT_SIGS);

  if (cachedCore && cachedSigs) {
    return {
      todayStr: getTodayISO_(),
      products: cachedCore.products,
      companies: cachedCore.companies,
      staff: cachedCore.staff,
      staffSignatures: cachedSigs,
      maintenance: cachedCore.maintenance,
      quickPicks: cachedCore.quickPicks,
      quickPicksSmart: cachedCore.quickPicksSmart,
      frequentProducts: cachedCore.frequentProducts,
      lineWorksStatus: cachedCore.lineWorksStatus
    };
  }

  const ss = typeof ssOpt === 'function' ? ssOpt() : (ssOpt || getSpreadsheet_());
  const products = readProducts_(ss);
  const settings = readSettings_(ss);
  const frequentProducts = computeFrequentProducts_(ss);

  const staffMeta = {
    prep: settings.staff.prep.map(function (u) {
      return { rowNum: u.rowNum, roleLabel: u.roleLabel, name: u.name };
    }),
    qc: settings.staff.qc.map(function (u) {
      return { rowNum: u.rowNum, roleLabel: u.roleLabel, name: u.name };
    })
  };

  const coreObj = {
    todayStr: getTodayISO_(),
    products: products,
    companies: settings.companies,
    staff: staffMeta,
    maintenance: settings.maintenance,
    quickPicks: settings.quickPicks,
    quickPicksSmart: settings.quickPicksSmart,
    frequentProducts: frequentProducts,
    lineWorks: settings.lineWorks,
    lineWorksStatus: {
      enabled: Boolean(settings.lineWorks && settings.lineWorks.enabled),
      configured: Boolean(settings.lineWorks && settings.lineWorks.webhookUrl),
      events: (settings.lineWorks && settings.lineWorks.events) || []
    }
  };

  writeCacheJson_(CACHE_BOOT_CORE, coreObj, TTL_BOOT_CORE);
  writeCacheJson_(CACHE_BOOT_SIGS, settings.staffSignatures || {}, TTL_BOOT_SIGS);

  return {
    todayStr: coreObj.todayStr,
    products: products,
    companies: settings.companies,
    staff: staffMeta,
    staffSignatures: settings.staffSignatures || {},
    maintenance: settings.maintenance,
    quickPicks: settings.quickPicks,
    quickPicksSmart: settings.quickPicksSmart,
    frequentProducts: frequentProducts,
    lineWorksStatus: coreObj.lineWorksStatus
  };
}

function getDailyData(payload, ssOpt) {
  const reqDate = formatDateISO_(payload && payload.date) || getTodayISO_();
  const skipCache = Boolean(payload && payload.nocache);
  const cacheKey = CACHE_DAILY_PREFIX + reqDate;
  if (!skipCache) {
    const cached = readCacheJson_(cacheKey);
    if (cached) {
      cached.changeRequests = readChangeRequests_();
      return cached;
    }
  }

  const ss = typeof ssOpt === 'function' ? ssOpt() : (ssOpt || getSpreadsheet_());
  const upcomingLimit = shiftDateISO_(reqDate, 7);
  const overdueStart = shiftDateISO_(reqDate, -7);
  const moveLookbackStart = shiftDateISO_(reqDate, -14);

  const dailyRecords = [];
  const pendingQcQueue = [];
  const pendingPrepQueue = [];
  const movedCancelledSet = {};
  const handledRecentSet = {};

  const v2Sheet = ss.getSheetByName(SHEET_V2_RECORDS);
  if (v2Sheet && v2Sheet.getLastRow() >= 2) {
    const rVals = v2Sheet.getRange(2, 1, v2Sheet.getLastRow() - 1, V2_HEADERS.length).getValues();
    for (let i = 0; i < rVals.length; i++) {
      if (!rVals[i][0] && !rVals[i][4]) continue;
      const rec = parseV2Row_(rVals[i], i + 2);
      if (rec.date === reqDate) {
        dailyRecords.push(rec);
      }
      if (rec.date >= overdueStart && rec.date <= upcomingLimit) {
        handledRecentSet[rec.date + '|' + rec.product] = true;
      }
      if (rec.status === '待衛管驗收') {
        pendingQcQueue.push(rec);
      } else if (rec.status === '待備貨收貨') {
        pendingPrepQueue.push(rec);
      }
      if (rec.status !== '未到貨' && rec.note && rec.date >= moveLookbackStart && rec.date <= upcomingLimit) {
        const m = String(rec.note).match(/(?:提早來貨|延遲到貨)\(原(\d{2})\/(\d{2})\)/);
        if (m) {
          movedCancelledSet[m[1] + '/' + m[2] + '|' + rec.product] = rec.date;
        }
      }
    }
  }

  const schedule = [];
  const upcomingSchedule = [];
  const overdueSchedule = [];
  const schedSheet = ss.getSheetByName(SHEET_SCHEDULE);
  if (schedSheet && schedSheet.getLastRow() >= 2) {
    const sVals = schedSheet.getRange(2, 1, schedSheet.getLastRow() - 1, 8).getValues();
    for (let i = 0; i < sVals.length; i++) {
      const row = sVals[i];
      const d = formatDateISO_(row[0]);
      const prod = String(row[1] || '').trim();
      if (!prod || !d) continue;
      const mmddKey = d.slice(5).replace('-', '/') + '|' + prod;
      const item = {
        rowNum: i + 2,
        date: d,
        product: prod,
        spec: String(row[2] || '').trim(),
        unit: String(row[3] || '').trim(),
        orderQty: row[4] !== '' && row[4] !== null && row[4] !== undefined ? String(row[4]).trim() : '',
        company: String(row[5] || '').trim(),
        vendor: String(row[6] || '').trim(),
        isWeigh: String(row[7] || '').trim() === '是'
      };

      if (d === reqDate) {
        if (movedCancelledSet[mmddKey] && movedCancelledSet[mmddKey] !== reqDate) continue;
        schedule.push(item);
      } else if (d > reqDate && d <= upcomingLimit) {
        if (movedCancelledSet[mmddKey]) continue;
        upcomingSchedule.push(item);
      } else if (d >= overdueStart && d < reqDate) {
        if (handledRecentSet[d + '|' + prod] || movedCancelledSet[mmddKey]) continue;
        overdueSchedule.push(item);
      }
    }
  }

  upcomingSchedule.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
  overdueSchedule.sort(function (a, b) { return a.date > b.date ? -1 : (a.date < b.date ? 1 : 0); });
  dailyRecords.reverse();
  pendingQcQueue.reverse();
  pendingPrepQueue.reverse();

  const result = {
    date: reqDate,
    version: getDataVersion_(),
    schedule: schedule,
    upcomingSchedule: upcomingSchedule,
    overdueSchedule: overdueSchedule,
    records: dailyRecords,
    pendingQcQueue: pendingQcQueue,
    pendingPrepQueue: pendingPrepQueue,
    changeRequests: readChangeRequests_()
  };
  writeCacheJson_(cacheKey, result, TTL_DAILY);
  return result;
}

/**
 * 單次請求取得初始化完整資料包（Bootstrap + 當日排程與佇列 + 全品項歷史索引）
 * 全部命中 CacheService 時完全不開啟 SpreadsheetApp，速度 < 0.5 秒！
 */
function getInitBundle(payload) {
  const version = getDataVersion_();
  const reqDate = formatDateISO_(payload && payload.date) || getTodayISO_();
  const clientVersion = String((payload && payload.clientVersion) || '').trim();
  const clientDate = formatDateISO_(payload && payload.clientDate);

  if (clientVersion && clientVersion === version && clientDate === reqDate) {
    return {
      notModified: true,
      version: version,
      todayStr: getTodayISO_()
    };
  }

  let cachedSs = null;
  function lazySs() {
    if (!cachedSs) cachedSs = getSpreadsheet_();
    return cachedSs;
  }

  const bootstrap = getBootstrapData(lazySs);
  const daily = getDailyData({ date: reqDate }, lazySs);
  const historyMap = getHistoryMap_(lazySs, bootstrap.products);

  return {
    notModified: false,
    version: version,
    todayStr: bootstrap.todayStr,
    bootstrap: bootstrap,
    daily: daily,
    historyMap: historyMap
  };
}

function getProductHistory(payload) {
  const product = String((payload && payload.product) || '').trim();
  if (!product) {
    return {
      product: '',
      latestBatch: '',
      latestDate: '',
      hasTempHistory: false,
      latestTemp: '',
      checkPattern: { pack: true, appearance: true, foreign: false, hasHistory: false }
    };
  }

  const hMap = getHistoryMap_();
  const e = hMap[product];
  if (!e) {
    return {
      product: product,
      latestBatch: '',
      latestDate: '',
      hasTempHistory: false,
      latestTemp: '',
      checkPattern: { pack: true, appearance: true, foreign: false, hasHistory: false }
    };
  }
  const cutDate = formatDateISO_(payload && payload.beforeDate) || getTodayISO_();
  let latestBatch = '';
  let latestDate = '';
  if (e.b && (!e.d || e.d < cutDate)) {
    latestBatch = e.b;
    latestDate = e.d || '';
  } else if (e.pb && (!e.pd || e.pd < cutDate)) {
    latestBatch = e.pb;
    latestDate = e.pd || '';
  }
  return {
    product: product,
    latestBatch: latestBatch,
    latestDate: latestDate,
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

// ==================== 寫入操作（全數加鎖 LockService） ====================

function generateNextRecordId_(sheet, dateISO) {
  const compact = String(dateISO).replace(/-/g, '');
  const prefix = 'REC-' + compact + '-';
  let maxSeq = 0;
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      const id = String(ids[i][0] || '').trim();
      if (id.indexOf(prefix) === 0) {
        const seq = parseInt(id.slice(prefix.length), 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      }
    }
  }
  return prefix + ('00' + (maxSeq + 1)).slice(-3);
}

function findV2RowById_(sheet, recordId) {
  if (!recordId || sheet.getLastRow() < 2) return -1;
  const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  const needle = String(recordId).trim();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === needle) {
      return i + 2;
    }
  }
  return -1;
}

/**
 * 後端自動接力配對：當前端快取尚未同步到對方的先驗/先收紀錄時，自動合併避免重複建列
 */
function findOpenRelayRow_(sheet, dateISO, product, targetStatus) {
  if (!dateISO || !product || sheet.getLastRow() < 2) return -1;
  const vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, V2_HEADERS.length).getValues();
  for (let i = vals.length - 1; i >= 0; i--) {
    const d = formatDateISO_(vals[i][1]);
    const p = String(vals[i][4] || '').trim();
    const st = String(vals[i][21] || '').trim();
    if (d === dateISO && p === product && st === targetStatus) {
      return i + 2;
    }
  }
  return -1;
}

function writeV2RowSafe_(sheet, rowNum, rowVals) {
  // 單次 RangeList 批次設定 批號(J)、備貨時間(L)、衛管時間(S) 為純文字格式，省下 2 次 RPC
  sheet.getRangeList(['J' + rowNum, 'L' + rowNum, 'S' + rowNum]).setNumberFormat('@');
  sheet.getRange(rowNum, 1, 1, V2_HEADERS.length).setValues([rowVals]);
}

function reconcileMovedSchedule_(ss, product, actualDateISO, originalScheduleDate, direction) {
  const schedSheet = ss.getSheetByName(SHEET_SCHEDULE);
  if (!schedSheet || schedSheet.getLastRow() < 2) return originalScheduleDate || '';

  const sVals = schedSheet.getRange(2, 1, schedSheet.getLastRow() - 1, 2).getValues();
  const futureLimit = shiftDateISO_(actualDateISO, 14);
  const pastLimit = shiftDateISO_(actualDateISO, -14);
  let targetRow = -1;
  let matchedDate = '';

  for (let i = 0; i < sVals.length; i++) {
    const d = formatDateISO_(sVals[i][0]);
    const p = String(sVals[i][1] || '').trim();
    if (p !== product || !d) continue;
    if (originalScheduleDate && d === originalScheduleDate) {
      targetRow = i + 2;
      matchedDate = d;
      break;
    }
    if (direction === 'early' && d > actualDateISO && d <= futureLimit) {
      if (!matchedDate || d < matchedDate) {
        targetRow = i + 2;
        matchedDate = d;
      }
    } else if (direction === 'late' && d < actualDateISO && d >= pastLimit) {
      if (!matchedDate || d > matchedDate) {
        targetRow = i + 2;
        matchedDate = d;
      }
    }
  }

  if (targetRow !== -1) {
    schedSheet.getRange(targetRow, 1).setValue(actualDateISO);
  }
  return matchedDate || originalScheduleDate || '';
}

function submitReceiving(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const txId = String((payload && payload.clientTxId) || '').trim();
    if (txId) {
      const prevRes = readCacheJson_(CACHE_TX_PREFIX + txId);
      if (prevRes) return prevRes;
    }

    const ss = getSpreadsheet_();
    const sheet = ensureV2Sheet_(ss);

    const product = String((payload && payload.product) || '').trim();
    if (!product) throw new Error('缺少品名');

    const isEarlyArrival = Boolean(payload && payload.isEarlyArrival && !payload.markNoShow);
    const isLateArrival = Boolean(payload && payload.isLateArrival && !payload.markNoShow && !isEarlyArrival);
    const dateISO = formatDateISO_(payload.date) || getTodayISO_();
    const viewDate = formatDateISO_(payload.viewDate) || dateISO;
    let cancelledScheduleDate = '';
    let noteText = payload.note !== undefined ? String(payload.note).trim() : '';

    if (isEarlyArrival || isLateArrival) {
      const dir = isEarlyArrival ? 'early' : 'late';
      const label = isEarlyArrival ? '提早來貨' : '延遲到貨';
      const origReq = formatDateISO_(payload.originalScheduleDate);
      cancelledScheduleDate = reconcileMovedSchedule_(ss, product, dateISO, origReq, dir);
      const tag = cancelledScheduleDate
        ? (label + '(原' + cancelledScheduleDate.slice(5).replace('-', '/') + ')')
        : label;
      if (noteText.indexOf(label) === -1) {
        noteText = noteText ? (tag + '｜' + noteText) : tag;
      }
    }

    const nowTime = getNowHHMM_();
    let photoUrl = String(payload.photoUrl || '').trim();
    if (payload.photoBase64) {
      photoUrl = savePhotoToDrive_(payload.photoBase64, product || '備貨照片');
    }
    const weighJson = Array.isArray(payload.weighDetails) && payload.weighDetails.length > 0
      ? JSON.stringify(payload.weighDetails)
      : '';

    const existingId = String(payload.id || '').trim();
    let targetRow = -1;
    if (existingId) {
      targetRow = findV2RowById_(sheet, existingId);
      if (targetRow === -1) throw new Error('找不到該筆紀錄：' + existingId);
    } else if (!payload.markNoShow && !payload.allowNewDuplicate) {
      // 後端自動防呆：若衛管剛先驗收但備貨畫面尚未同步到，自動接力合併避免重複建列
      targetRow = findOpenRelayRow_(sheet, dateISO, product, '待備貨收貨');
    }

    if (targetRow !== -1) {
      const rowVals = sheet.getRange(targetRow, 1, 1, V2_HEADERS.length).getValues()[0];
      const currentStatus = String(rowVals[21] || '').trim();
      if (currentStatus === '已結案') {
        throw new Error('此紀錄已由衛管驗收結案並鎖定，備貨組不可修改');
      }

      const origDateISO = formatDateISO_(rowVals[1]) || dateISO;
      const hasQc = Boolean(String(rowVals[17] || '').trim());
      const nextStatus = payload.markNoShow ? '未到貨' : (hasQc ? '已結案' : '待衛管驗收');
      const incomingBatch = payload.batch !== undefined ? String(payload.batch).trim() : '';
      const existingNote = String(rowVals[16] || '').trim();

      // 衛管先驗接力時保留原始進貨日期，避免跨日補數誤改進貨日
      rowVals[1] = hasQc ? origDateISO : dateISO;
      rowVals[2] = payload.company !== undefined && String(payload.company).trim() ? String(payload.company).trim() : rowVals[2];
      rowVals[3] = payload.vendor !== undefined && String(payload.vendor).trim() ? String(payload.vendor).trim() : rowVals[3];
      rowVals[4] = product;
      rowVals[5] = payload.spec !== undefined ? String(payload.spec).trim() : rowVals[5];
      rowVals[6] = payload.unit !== undefined && String(payload.unit).trim() ? String(payload.unit).trim() : rowVals[6];
      rowVals[7] = payload.orderQty !== undefined && payload.orderQty !== '' ? payload.orderQty : rowVals[7];
      rowVals[8] = payload.qty !== undefined ? payload.qty : rowVals[8];
      if (incomingBatch) {
        rowVals[9] = incomingBatch;
      } else if (!hasQc) {
        rowVals[9] = '';
      } else {
        rowVals[9] = formatBatchText_(rowVals[9]);
      }
      rowVals[10] = payload.prepSigner !== undefined ? String(payload.prepSigner).trim() : rowVals[10];
      rowVals[11] = nowTime;
      rowVals[18] = formatTimeHHMM_(rowVals[18]);

      // 關鍵修正：衛管已先驗收時，若備貨未輸入新備註，完整保留衛管原有備註（絕不洗空）
      if (hasQc) {
        if (noteText) {
          rowVals[16] = existingNote
            ? (existingNote.indexOf(noteText) !== -1 ? existingNote : existingNote + '｜' + noteText)
            : noteText;
        } else {
          rowVals[16] = existingNote;
        }
      } else if (payload.note !== undefined || isEarlyArrival || isLateArrival) {
        rowVals[16] = noteText;
      }

      if (photoUrl) {
        rowVals[19] = photoUrl;
      }
      rowVals[20] = weighJson;
      rowVals[21] = nextStatus;

      writeV2RowSafe_(sheet, targetRow, rowVals);
      invalidateCaches_({ dates: [rowVals[1], cancelledScheduleDate, viewDate] });
      const updated = parseV2Row_(rowVals, targetRow);
      patchHistoryCache_(updated);
      notifyEvent(nextStatus === '已結案' ? 'qc_completed' : 'receiving_updated', updated, ss);
      const daily = getDailyData({ date: viewDate, nocache: true }, ss);
      const out = { record: updated, cancelledScheduleDate: cancelledScheduleDate, daily: daily };
      if (txId) writeCacheJson_(CACHE_TX_PREFIX + txId, out, TTL_TX);
      return out;
    }

    const status = payload.markNoShow ? '未到貨' : '待衛管驗收';
    const newId = generateNextRecordId_(sheet, dateISO);
    const newRow = [
      newId,
      dateISO,
      String(payload.company || '').trim(),
      String(payload.vendor || '').trim(),
      product,
      String(payload.spec || '').trim(),
      String(payload.unit || '').trim(),
      payload.orderQty !== undefined ? payload.orderQty : '',
      payload.qty !== undefined ? payload.qty : '',
      String(payload.batch || '').trim(),
      String(payload.prepSigner || '').trim(),
      nowTime,
      '', '', '', '',
      noteText,
      '', '',
      photoUrl,
      weighJson,
      status
    ];

    const nextRow = sheet.getLastRow() + 1;
    writeV2RowSafe_(sheet, nextRow, newRow);
    invalidateCaches_({ dates: [dateISO, cancelledScheduleDate, viewDate] });
    const created = parseV2Row_(newRow, nextRow);
    patchHistoryCache_(created);
    notifyEvent('receiving_submitted', created, ss);
    const daily = getDailyData({ date: viewDate, nocache: true }, ss);
    const out = { record: created, cancelledScheduleDate: cancelledScheduleDate, daily: daily };
    if (txId) writeCacheJson_(CACHE_TX_PREFIX + txId, out, TTL_TX);
    return out;
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function deleteReceiving(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const ss = getSpreadsheet_();
    const sheet = ensureV2Sheet_(ss);
    const recordId = String((payload && payload.id) || '').trim();
    const actorRole = String((payload && payload.role) || 'prep').trim();
    if (!recordId) throw new Error('缺少紀錄ID');

    const rowNum = findV2RowById_(sheet, recordId);
    if (rowNum === -1) throw new Error('找不到該筆紀錄');
    const recDate = formatDateISO_(sheet.getRange(rowNum, 2).getValue());
    const viewDate = formatDateISO_(payload && payload.viewDate) || recDate || getTodayISO_();
    const currentStatus = String(sheet.getRange(rowNum, 22).getValue() || '').trim();
    if (currentStatus === '已結案' && actorRole !== 'qc') {
      throw new Error('此紀錄已結案鎖定，備貨不可直接刪除，請點「申請調整」由衛管確認');
    }
    sheet.deleteRow(rowNum);
    removeChangeRequestByRecordId_(recordId);
    invalidateCaches_({ histMap: true, dates: [recDate, viewDate] });
    const daily = getDailyData({ date: viewDate, nocache: true }, ss);
    return { deletedId: recordId, daily: daily };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function requestRecordChange(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const recordId = String((payload && payload.recordId) || '').trim();
    const type = String((payload && payload.type) || 'edit').trim() === 'delete' ? 'delete' : 'edit';
    const reason = String((payload && payload.reason) || '').trim();
    const requester = String((payload && payload.requester) || '').trim() || '備貨人員';
    const viewDate = formatDateISO_(payload && payload.viewDate) || getTodayISO_();
    if (!recordId) throw new Error('缺少紀錄ID');
    if (!reason) throw new Error('請填寫申請調整或刪除的原因');

    const ss = getSpreadsheet_();
    const sheet = ensureV2Sheet_(ss);
    const rowNum = findV2RowById_(sheet, recordId);
    if (rowNum === -1) throw new Error('找不到該筆紀錄：' + recordId);
    const rowVals = sheet.getRange(rowNum, 1, 1, V2_HEADERS.length).getValues()[0];
    const rec = parseV2Row_(rowVals, rowNum);

    const list = readChangeRequests_().filter(function (x) {
      return String(x.recordId || '').trim() !== recordId;
    });
    const reqObj = {
      recordId: recordId,
      date: rec.date,
      product: rec.product,
      company: rec.company,
      qty: rec.qty,
      unit: rec.unit,
      batch: rec.batch,
      prepSigner: rec.prepSigner,
      qcSigner: rec.qcSigner,
      type: type,
      reason: reason,
      requester: requester,
      createdAt: getTodayISO_() + ' ' + getNowHHMM_()
    };
    list.push(reqObj);
    writeChangeRequests_(list);
    invalidateCaches_({ dates: [rec.date, viewDate] });
    const daily = getDailyData({ date: viewDate, nocache: true }, ss);
    return { request: reqObj, daily: daily };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function resolveRecordChange(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const recordId = String((payload && payload.recordId) || '').trim();
    const decision = String((payload && payload.decision) || 'reject').trim();
    const viewDate = formatDateISO_(payload && payload.viewDate) || getTodayISO_();
    if (!recordId) throw new Error('缺少紀錄ID');

    const ss = getSpreadsheet_();
    const sheet = ensureV2Sheet_(ss);
    let recDate = viewDate;
    let deleted = false;

    if (decision === 'approve_delete') {
      const rowNum = findV2RowById_(sheet, recordId);
      if (rowNum !== -1) {
        recDate = formatDateISO_(sheet.getRange(rowNum, 2).getValue()) || viewDate;
        sheet.deleteRow(rowNum);
        deleted = true;
      }
    }

    removeChangeRequestByRecordId_(recordId);
    invalidateCaches_({ histMap: deleted, dates: [recDate, viewDate] });
    const daily = getDailyData({ date: viewDate, nocache: true }, ss);
    return { recordId: recordId, decision: decision, deleted: deleted, daily: daily };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function submitQC(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const txId = String((payload && payload.clientTxId) || '').trim();
    if (txId) {
      const prevRes = readCacheJson_(CACHE_TX_PREFIX + txId);
      if (prevRes) return prevRes;
    }

    const ss = getSpreadsheet_();
    const sheet = ensureV2Sheet_(ss);

    const product = String((payload && payload.product) || '').trim();
    const dateISO = formatDateISO_(payload && payload.date) || getTodayISO_();
    const viewDate = formatDateISO_(payload && payload.viewDate) || dateISO;
    const nowTime = getNowHHMM_();
    const tempNormalized = normalizeTemp_(payload.temp);

    let photoUrl = String(payload.photoUrl || '').trim();
    if (payload.photoBase64) {
      photoUrl = savePhotoToDrive_(payload.photoBase64, product || '驗收照片');
    }

    const existingId = String(payload.id || '').trim();
    let targetRow = -1;
    let isAutoMerged = false;
    if (existingId) {
      targetRow = findV2RowById_(sheet, existingId);
      if (targetRow === -1) throw new Error('找不到該筆紀錄：' + existingId);
    } else if (product && !payload.allowNewDuplicate) {
      // 後端自動防呆：若備貨剛先收貨但衛管畫面尚未同步到，自動合併避免重複建列
      targetRow = findOpenRelayRow_(sheet, dateISO, product, '待衛管驗收');
      if (targetRow !== -1) isAutoMerged = true;
    }

    if (targetRow !== -1) {
      const rowVals = sheet.getRange(targetRow, 1, 1, V2_HEADERS.length).getValues()[0];
      const hasPrep = Boolean(String(rowVals[10] || '').trim() || String(rowVals[11] || '').trim());
      const incomingBatch = payload.batch !== undefined ? String(payload.batch).trim() : '';
      const incomingNote = payload.note !== undefined ? String(payload.note).trim() : '';
      const existingNote = String(rowVals[16] || '').trim();
      const autoRelay = Boolean(payload.isAutoRelay) || isAutoMerged;

      if (payload.qty !== undefined && payload.qty !== '') rowVals[8] = payload.qty;
      if (payload.unit !== undefined && String(payload.unit).trim() && !String(rowVals[6] || '').trim()) {
        rowVals[6] = String(payload.unit).trim();
      }

      // 關鍵修正：衛管自動接力或未填批號時，保留備貨已填批號不被洗空
      if (incomingBatch) {
        rowVals[9] = incomingBatch;
      } else if (!autoRelay && !hasPrep) {
        rowVals[9] = '';
      } else {
        rowVals[9] = formatBatchText_(rowVals[9]);
      }

      rowVals[11] = formatTimeHHMM_(rowVals[11]);
      rowVals[12] = tempNormalized;
      rowVals[13] = String(payload.pack || '').trim();
      rowVals[14] = String(payload.appearance || '').trim();
      rowVals[15] = String(payload.foreign || '').trim();

      // 關鍵修正：衛管自動接力時合併備註，保留備貨秤重明細與提早來貨標記
      if (autoRelay && hasPrep && existingNote) {
        if (incomingNote) {
          rowVals[16] = existingNote.indexOf(incomingNote) !== -1 ? existingNote : (existingNote + '｜' + incomingNote);
        } else {
          rowVals[16] = existingNote;
        }
      } else if (payload.note !== undefined) {
        rowVals[16] = incomingNote;
      }

      rowVals[17] = String(payload.qcSigner || '').trim();
      rowVals[18] = nowTime;
      if (photoUrl) rowVals[19] = photoUrl;
      rowVals[21] = hasPrep ? '已結案' : '待備貨收貨';

      writeV2RowSafe_(sheet, targetRow, rowVals);
      if (existingId) removeChangeRequestByRecordId_(existingId);
      const recDate = formatDateISO_(rowVals[1]) || dateISO;
      invalidateCaches_({ dates: [recDate, viewDate] });
      const updated = parseV2Row_(rowVals, targetRow);
      patchHistoryCache_(updated);
      notifyEvent(updated.status === '已結案' ? 'qc_completed' : 'qc_waiting_prep', updated, ss);
      const daily = getDailyData({ date: viewDate, nocache: true }, ss);
      const out = { record: updated, daily: daily };
      if (txId) writeCacheJson_(CACHE_TX_PREFIX + txId, out, TTL_TX);
      return out;
    }

    if (!product) throw new Error('缺少品名');
    const newId = generateNextRecordId_(sheet, dateISO);
    const newRow = [
      newId,
      dateISO,
      String(payload.company || '').trim(),
      String(payload.vendor || '').trim(),
      product,
      String(payload.spec || '').trim(),
      String(payload.unit || '').trim(),
      payload.orderQty !== undefined ? payload.orderQty : '',
      payload.qty !== undefined ? payload.qty : '',
      String(payload.batch || '').trim(),
      '', '',
      tempNormalized,
      String(payload.pack || '').trim(),
      String(payload.appearance || '').trim(),
      String(payload.foreign || '').trim(),
      String(payload.note || '').trim(),
      String(payload.qcSigner || '').trim(),
      nowTime,
      photoUrl,
      '',
      '待備貨收貨'
    ];
    const nextRow = sheet.getLastRow() + 1;
    writeV2RowSafe_(sheet, nextRow, newRow);
    invalidateCaches_({ dates: [dateISO, viewDate] });
    const created = parseV2Row_(newRow, nextRow);
    patchHistoryCache_(created);
    notifyEvent('qc_waiting_prep', created, ss);
    const daily = getDailyData({ date: viewDate, nocache: true }, ss);
    const out = { record: created, daily: daily };
    if (txId) writeCacheJson_(CACHE_TX_PREFIX + txId, out, TTL_TX);
    return out;
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function batchSign(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const role = String(payload.role || '').trim();
    const signerName = String(payload.signerName || '').trim();
    const ids = Array.isArray(payload.ids) ? payload.ids : [];
    if (!signerName || ids.length === 0) throw new Error('缺少簽名人或紀錄 ID');

    const ss = getSpreadsheet_();
    const sheet = ensureV2Sheet_(ss);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return { updatedCount: 0 };

    const idSet = {};
    ids.forEach(function (id) { idSet[String(id).trim()] = true; });
    const vals = sheet.getRange(2, 1, lastRow - 1, V2_HEADERS.length).getValues();
    const nowTime = getNowHHMM_();
    let updatedCount = 0;
    const touchedDates = [];

    for (let i = 0; i < vals.length; i++) {
      const id = String(vals[i][0] || '').trim();
      if (!idSet[id]) continue;
      let changed = false;
      if (role === 'prep' && !String(vals[i][10] || '').trim()) {
        vals[i][10] = signerName;
        if (!vals[i][11]) vals[i][11] = nowTime;
        sheet.getRange(i + 2, 12).setNumberFormat('@');
        sheet.getRange(i + 2, 11, 1, 2).setValues([[vals[i][10], formatTimeHHMM_(vals[i][11])]]);
        changed = true;
      } else if (role === 'qc' && !String(vals[i][17] || '').trim()) {
        vals[i][17] = signerName;
        if (!vals[i][18]) vals[i][18] = nowTime;
        sheet.getRange(i + 2, 19).setNumberFormat('@');
        sheet.getRange(i + 2, 18, 1, 2).setValues([[vals[i][17], formatTimeHHMM_(vals[i][18])]]);
        changed = true;
      }
      if (changed) {
        const hasPrep = Boolean(String(vals[i][10] || '').trim());
        const hasQc = Boolean(String(vals[i][17] || '').trim());
        const curStatus = String(vals[i][21] || '').trim();
        if (hasPrep && hasQc && curStatus !== '未到貨' && curStatus !== '已結案') {
          sheet.getRange(i + 2, 22).setValue('已結案');
        }
        touchedDates.push(formatDateISO_(vals[i][1]));
        updatedCount++;
      }
    }
    const viewDate = formatDateISO_(payload && payload.viewDate) || getTodayISO_();
    if (updatedCount > 0) {
      invalidateCaches_({ dates: touchedDates.concat([viewDate]) });
    }
    const daily = getDailyData({ date: viewDate, nocache: true }, ss);
    return { updatedCount: updatedCount, daily: daily };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function saveSignature(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const name = String((payload && payload.name) || '').trim();
    const dataUrl = String((payload && payload.dataUrl) || '').trim();
    if (!name) throw new Error('缺少人員姓名');
    if (dataUrl && dataUrl.indexOf('data:image/png;base64,') !== 0) {
      throw new Error('簽名圖檔必須為透明 PNG Base64 格式');
    }
    if (dataUrl.length > 48000) {
      throw new Error('簽名圖檔過大（超過試算表儲存格限制），請縮小後再存');
    }

    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_SETTINGS);
    if (!sheet) throw new Error('找不到「系統設定」工作表');

    const settings = readSettings_(ss);
    const allStaff = settings.staff.prep.concat(settings.staff.qc);
    const target = allStaff.find(function (s) { return s.name === name; });
    if (!target) throw new Error('找不到人員設定：' + name);

    sheet.getRange(target.rowNum, 3).setValue(dataUrl);
    SpreadsheetApp.flush();
    invalidateCaches_({ bootSigs: true });
    return { name: name, savedLength: dataUrl.length };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function saveQuickPicks(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const rawItems = Array.isArray(payload && payload.items) ? payload.items : [];
    const seen = {};
    const items = [];
    for (let i = 0; i < rawItems.length; i++) {
      const n = String(rawItems[i] || '').trim();
      if (n && !seen[n]) {
        seen[n] = true;
        items.push(n);
      }
    }
    const smartMode = payload && payload.smartMode !== undefined ? Boolean(payload.smartMode) : true;

    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_SETTINGS);
    if (!sheet) throw new Error('找不到「系統設定」工作表');

    const settings = readSettings_(ss);
    const joined = items.join(',');
    const smartLabel = smartMode ? '開啟' : '關閉';

    if (settings.quickPicksRow !== -1) {
      sheet.getRange(settings.quickPicksRow, 2).setValue(joined);
    } else {
      sheet.appendRow(['常用快選品項', joined, '', '', '全廠共用快選（逗號分隔）']);
    }

    if (settings.quickPicksSmartRow !== -1) {
      sheet.getRange(settings.quickPicksSmartRow, 2).setValue(smartLabel);
    } else {
      sheet.appendRow(['快選智慧模式', smartLabel, '', '', '依近45天收貨頻率自動調整排序']);
    }

    SpreadsheetApp.flush();
    invalidateCaches_({ bootCore: true });
    return { quickPicks: items, quickPicksSmart: smartMode };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function updateProductWeighFlag(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const product = String((payload && payload.product) || '').trim();
    if (!product) throw new Error('缺少品名');
    const isWeigh = Boolean(payload && payload.isWeigh);

    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_MASTER);
    if (!sheet || sheet.getLastRow() < 2) throw new Error('找不到「產品主檔」工作表');

    const vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
    let updatedRow = -1;
    for (let i = 0; i < vals.length; i++) {
      const name = String(vals[i][2] || '').trim();
      const status = String(vals[i][6] || '').trim();
      if (name === product && status === '啟用') {
        updatedRow = i + 2;
        break;
      }
    }
    if (updatedRow === -1) throw new Error('產品主檔中找不到啟用中的品項：' + product);

    sheet.getRange(updatedRow, 6).setValue(isWeigh ? '是' : '否');
    SpreadsheetApp.flush();
    invalidateCaches_({ bootCore: true });
    return { product: product, isWeigh: isWeigh };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/**
 * 新增產品／新廠商至《產品主檔》（備貨與衛管皆可在 App 內一鍵建檔）
 */
function addProductMaster(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const company = String((payload && payload.company) || '').trim();
    const vendor = String((payload && payload.vendor) || '').trim();
    const name = String((payload && payload.name) || '').trim();
    const spec = String((payload && payload.spec) || '').trim();
    const unit = String((payload && payload.unit) || '').trim();
    const isWeigh = Boolean(payload && payload.isWeigh);
    const alias = String((payload && payload.alias) || '').trim();
    const note = String((payload && payload.note) || '').trim();

    if (!company) throw new Error('請選擇歸屬公司');
    if (!vendor) throw new Error('請輸入或選擇廠商簡稱');
    if (!name) throw new Error('請輸入產品名稱');
    if (!unit) throw new Error('請輸入計量單位');

    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_MASTER);
    if (!sheet) throw new Error('找不到「產品主檔」工作表');

    const lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      const vals = sheet.getRange(2, 1, lastRow - 1, 7).getValues();
      for (let i = 0; i < vals.length; i++) {
        const existingName = String(vals[i][2] || '').trim();
        const status = String(vals[i][6] || '').trim();
        if (existingName === name && status === '啟用') {
          throw new Error('《產品主檔》已有同名品項「' + name + '」，請勿重複建檔');
        }
      }
    }

    const nextRow = lastRow + 1;
    const newRow = [company, vendor, name, spec, unit, isWeigh ? '是' : '否', '啟用', alias, note];
    sheet.getRange(nextRow, 1, 1, 9).setValues([newRow]);
    SpreadsheetApp.flush();
    invalidateCaches_({ bootCore: true, histMap: true });

    return {
      product: {
        rowNum: nextRow,
        company: company,
        vendor: vendor,
        name: name,
        spec: spec,
        unit: unit,
        isWeigh: isWeigh,
        alias: alias,
        note: note
      },
      products: readProducts_(ss)
    };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/**
 * 修改或停用《產品主檔》既有品項（並可自動保留舊品名對照、連動更新排程與選擇性同步紀錄）
 */
function updateProductMaster(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const origName = String((payload && payload.origName) || '').trim();
    const rowNum = Number((payload && payload.rowNum) || 0);
    const disable = Boolean(payload && payload.disable);
    const syncRecords = Boolean(payload && payload.syncRecords);

    if (!origName) throw new Error('缺少原品名資訊');

    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_MASTER);
    if (!sheet) throw new Error('找不到「產品主檔」工作表');
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      throw new Error('《產品主檔》找不到啟用中的品項「' + origName + '」，請先重新整理同步主檔');
    }

    const vals = sheet.getRange(2, 1, lastRow - 1, 9).getValues();
    let targetRow = -1;
    if (rowNum >= 2 && rowNum <= lastRow) {
      const candidate = vals[rowNum - 2];
      if (candidate && String(candidate[2] || '').trim() === origName && String(candidate[6] || '').trim() === '啟用') {
        targetRow = rowNum;
      }
    }
    if (targetRow === -1) {
      for (let i = 0; i < vals.length; i++) {
        if (String(vals[i][2] || '').trim() === origName && String(vals[i][6] || '').trim() === '啟用') {
          targetRow = i + 2;
          break;
        }
      }
    }
    if (targetRow === -1) {
      throw new Error('《產品主檔》找不到啟用中的品項「' + origName + '」，請先重新整理同步主檔');
    }

    const origCompany = String(vals[targetRow - 2][0] || '').trim();
    const origVendor = String(vals[targetRow - 2][1] || '').trim();

    if (disable) {
      sheet.getRange(targetRow, 7).setValue('停用');
      SpreadsheetApp.flush();
      invalidateCaches_({ bootCore: true, histMap: true });
      return {
        disabled: true,
        origName: origName,
        products: readProducts_(ss)
      };
    }

    const company = String((payload && payload.company) || '').trim();
    const vendor = String((payload && payload.vendor) || '').trim();
    const name = String((payload && payload.name) || '').trim();
    const spec = String((payload && payload.spec) || '').trim();
    const unit = String((payload && payload.unit) || '').trim();
    const isWeigh = Boolean(payload && payload.isWeigh);
    const aliasRaw = String((payload && payload.alias) || '').trim();
    const note = String((payload && payload.note) || '').trim();

    if (!company) throw new Error('請選擇歸屬公司');
    if (!vendor) throw new Error('請輸入或選擇廠商簡稱');
    if (!name) throw new Error('請輸入產品名稱');
    if (!unit) throw new Error('請輸入計量單位');

    if (name !== origName) {
      for (let i = 0; i < vals.length; i++) {
        if ((i + 2) === targetRow) continue;
        const existingName = String(vals[i][2] || '').trim();
        const status = String(vals[i][6] || '').trim();
        if (existingName === name && status === '啟用') {
          throw new Error('《產品主檔》已有同名品項「' + name + '」，請勿重複');
        }
      }
    }

    let finalAlias = aliasRaw;
    if (name !== origName) {
      const aliasParts = aliasRaw
        ? aliasRaw.split(/[,，、;；]+/).map(function (s) { return String(s || '').trim(); }).filter(function (s) { return s && s !== name; })
        : [];
      const seenAlias = {};
      const deduped = [];
      aliasParts.forEach(function (a) {
        if (!seenAlias[a]) {
          seenAlias[a] = true;
          deduped.push(a);
        }
      });
      if (!seenAlias[origName]) {
        deduped.push(origName);
      }
      finalAlias = deduped.join(', ');
    }

    sheet.getRange(targetRow, 1, 1, 9).setValues([[
      company, vendor, name, spec, unit, isWeigh ? '是' : '否', '啟用', finalAlias, note
    ]]);

    const affectedDates = [];
    let updatedScheduleCount = 0;
    let updatedRecordCount = 0;

    if (name !== origName) {
      const schedSheet = ss.getSheetByName(SHEET_SCHEDULE);
      if (schedSheet && schedSheet.getLastRow() >= 2) {
        const sVals = schedSheet.getRange(2, 1, schedSheet.getLastRow() - 1, 2).getValues();
        for (let i = 0; i < sVals.length; i++) {
          if (String(sVals[i][1] || '').trim() === origName) {
            schedSheet.getRange(i + 2, 2).setValue(name);
            updatedScheduleCount += 1;
            const dIso = formatDateISO_(sVals[i][0]);
            if (dIso) affectedDates.push(dIso);
          }
        }
      }
    }

    if (syncRecords && (name !== origName || vendor !== origVendor || company !== origCompany)) {
      const v2Sheet = ss.getSheetByName(SHEET_V2_RECORDS);
      if (v2Sheet && v2Sheet.getLastRow() >= 2) {
        const v2Last = v2Sheet.getLastRow();
        const rVals = v2Sheet.getRange(2, 1, v2Last - 1, 5).getValues();
        const cde = [];
        for (let i = 0; i < rVals.length; i++) {
          const r = rVals[i];
          if (String(r[4] || '').trim() === origName) {
            cde.push([company, vendor, name]);
            updatedRecordCount += 1;
            const dIso = formatDateISO_(r[1]);
            if (dIso) affectedDates.push(dIso);
          } else {
            cde.push([r[2], r[3], r[4]]);
          }
        }
        if (updatedRecordCount > 0) {
          v2Sheet.getRange(2, 3, cde.length, 3).setValues(cde);
        }
      }
    }

    SpreadsheetApp.flush();
    invalidateCaches_({ bootCore: true, histMap: true, dates: affectedDates });

    return {
      product: {
        rowNum: targetRow,
        company: company,
        vendor: vendor,
        name: name,
        spec: spec,
        unit: unit,
        isWeigh: isWeigh,
        alias: finalAlias,
        note: note
      },
      origName: origName,
      updatedScheduleCount: updatedScheduleCount,
      updatedRecordCount: updatedRecordCount,
      products: readProducts_(ss)
    };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/**
 * 批次修改《產品主檔》中的廠商簡稱（並可選擇性同步更正《V2驗收紀錄》中的舊廠商名稱）
 */
function renameVendorMaster(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const oldVendor = String((payload && payload.oldVendor) || '').trim();
    const newVendor = String((payload && payload.newVendor) || '').trim();
    const syncRecords = (payload && payload.syncRecords !== undefined) ? Boolean(payload.syncRecords) : true;

    if (!oldVendor) throw new Error('請指定原廠商名稱');
    if (!newVendor) throw new Error('請輸入新的廠商名稱');
    if (oldVendor === newVendor) throw new Error('新的廠商名稱與原本相同，無需修改');

    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_MASTER);
    if (!sheet || sheet.getLastRow() < 2) {
      throw new Error('《產品主檔》找不到啟用中的廠商「' + oldVendor + '」');
    }

    const lastRow = sheet.getLastRow();
    const vals = sheet.getRange(2, 1, lastRow - 1, 7).getValues();
    const colB = [];
    let updatedMasterCount = 0;
    for (let i = 0; i < vals.length; i++) {
      const status = String(vals[i][6] || '').trim();
      const v = String(vals[i][1] || '').trim();
      if (status === '啟用' && v === oldVendor) {
        colB.push([newVendor]);
        updatedMasterCount += 1;
      } else {
        colB.push([vals[i][1]]);
      }
    }

    if (updatedMasterCount === 0) {
      throw new Error('《產品主檔》找不到啟用中的廠商「' + oldVendor + '」');
    }

    sheet.getRange(2, 2, colB.length, 1).setValues(colB);

    let updatedRecordCount = 0;
    const affectedDates = [];
    if (syncRecords) {
      const v2Sheet = ss.getSheetByName(SHEET_V2_RECORDS);
      if (v2Sheet && v2Sheet.getLastRow() >= 2) {
        const v2Last = v2Sheet.getLastRow();
        const rVals = v2Sheet.getRange(2, 2, v2Last - 1, 3).getValues();
        const colD = [];
        for (let i = 0; i < rVals.length; i++) {
          const r = rVals[i];
          if (String(r[2] || '').trim() === oldVendor) {
            colD.push([newVendor]);
            updatedRecordCount += 1;
            const dIso = formatDateISO_(r[0]);
            if (dIso) affectedDates.push(dIso);
          } else {
            colD.push([r[2]]);
          }
        }
        if (updatedRecordCount > 0) {
          v2Sheet.getRange(2, 4, colD.length, 1).setValues(colD);
        }
      }
    }

    SpreadsheetApp.flush();
    invalidateCaches_({ bootCore: true, histMap: true, dates: affectedDates });

    return {
      oldVendor: oldVendor,
      newVendor: newVendor,
      updatedMasterCount: updatedMasterCount,
      updatedRecordCount: updatedRecordCount,
      products: readProducts_(ss)
    };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function getReportRecords(payload) {
  const company = String((payload && payload.company) || '').trim();
  const startDate = formatDateISO_(payload && payload.startDate) || '0000-01-01';
  const endDate = formatDateISO_(payload && payload.endDate) || '9999-12-31';

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEET_V2_RECORDS);
  const grouped = {};
  if (!sheet || sheet.getLastRow() < 2) {
    return { company: company, dates: [], grouped: grouped };
  }

  const vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, V2_HEADERS.length).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (!vals[i][0] && !vals[i][4]) continue;
    const rec = parseV2Row_(vals[i], i + 2);
    if (rec.status === '未到貨') continue;
    if (company && rec.company !== company) continue;
    if (rec.date < startDate || rec.date > endDate) continue;
    if (!grouped[rec.date]) grouped[rec.date] = [];
    grouped[rec.date].push(rec);
  }

  const dates = Object.keys(grouped).sort();
  return { company: company, dates: dates, grouped: grouped };
}

// ==================== 照片上傳 ====================

function savePhotoToDrive_(base64Data, productName) {
  const m = String(base64Data).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  const contentType = m ? m[1] : 'image/jpeg';
  const rawBase64 = m ? m[2] : String(base64Data);
  const bytes = Utilities.base64Decode(rawBase64);
  const ext = contentType.indexOf('png') !== -1 ? 'png' : 'jpg';
  const d = new Date(Date.now() + TZ_OFFSET_MS);
  const stamp = '' + d.getUTCFullYear() + pad2_(d.getUTCMonth() + 1) + pad2_(d.getUTCDate()) +
    '_' + pad2_(d.getUTCHours()) + pad2_(d.getUTCMinutes()) + pad2_(d.getUTCSeconds());
  const safeName = String(productName || '驗收照片').replace(/[\\/:*?"<>|]/g, '_');
  const fileName = stamp + '_' + safeName + '.' + ext;

  const folders = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(PHOTO_FOLDER_NAME);
  const blob = Utilities.newBlob(bytes, contentType, fileName);
  const file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (_) {
    try {
      file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (__) {}
  }
  return 'https://lh3.googleusercontent.com/d/' + file.getId();
}

// ==================== 自動清理與年度封存 ====================

function cleanupOldSchedule() {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const ss = getSpreadsheet_();
    const settings = readSettings_(ss);
    const retentionDays = settings.maintenance.scheduleRetentionDays || 30;
    const cutoffISO = shiftDateISO_(getTodayISO_(), -retentionDays);

    const schedSheet = ss.getSheetByName(SHEET_SCHEDULE);
    if (!schedSheet || schedSheet.getLastRow() < 2) {
      return { deletedCount: 0, skippedPending: 0, cutoffDate: cutoffISO };
    }

    const pendingSet = {};
    const v2Sheet = ss.getSheetByName(SHEET_V2_RECORDS);
    if (v2Sheet && v2Sheet.getLastRow() >= 2) {
      const rVals = v2Sheet.getRange(2, 1, v2Sheet.getLastRow() - 1, V2_HEADERS.length).getValues();
      for (let i = 0; i < rVals.length; i++) {
        const st = String(rVals[i][21] || '').trim();
        if (st === '待衛管驗收' || st === '待備貨收貨') {
          pendingSet[formatDateISO_(rVals[i][1]) + '|' + String(rVals[i][4] || '').trim()] = true;
        }
      }
    }

    const totalRows = schedSheet.getLastRow() - 1;
    const aeVals = schedSheet.getRange(2, 1, totalRows, 5).getValues();
    const keptRows = [];
    let deletedCount = 0;
    let skippedPending = 0;

    for (let i = 0; i < aeVals.length; i++) {
      const row = aeVals[i];
      const dISO = formatDateISO_(row[0]);
      const prod = String(row[1] || '').trim();
      if (!dISO && !prod) continue;

      if (dISO && dISO < cutoffISO) {
        if (pendingSet[dISO + '|' + prod]) {
          keptRows.push(row);
          skippedPending++;
        } else {
          deletedCount++;
        }
      } else {
        keptRows.push(row);
      }
    }

    if (deletedCount > 0) {
      schedSheet.getRange(2, 1, totalRows, 5).clearContent();
      if (keptRows.length > 0) {
        schedSheet.getRange(2, 1, keptRows.length, 5).setValues(keptRows);
      }
      SpreadsheetApp.flush();
      invalidateCaches_({});
    }

    return { deletedCount: deletedCount, skippedPending: skippedPending, cutoffDate: cutoffISO };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function archiveOldRecords() {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const ss = getSpreadsheet_();
    const settings = readSettings_(ss);
    const retentionDays = settings.maintenance.recordRetentionDays || 730;
    const cutoffISO = shiftDateISO_(getTodayISO_(), -retentionDays);
    const folderId = settings.maintenance.archiveFolderId;

    const v2Sheet = ss.getSheetByName(SHEET_V2_RECORDS);
    if (!v2Sheet || v2Sheet.getLastRow() < 2) {
      return { archivedCount: 0, cutoffDate: cutoffISO };
    }

    const vals = v2Sheet.getRange(2, 1, v2Sheet.getLastRow() - 1, V2_HEADERS.length).getValues();
    const byYear = {};
    const rowsToDelete = [];

    for (let i = 0; i < vals.length; i++) {
      const dISO = formatDateISO_(vals[i][1]);
      const status = String(vals[i][21] || '').trim();
      if (dISO && dISO < cutoffISO && (status === '已結案' || status === '未到貨')) {
        const yr = dISO.slice(0, 4);
        if (!byYear[yr]) byYear[yr] = [];
        byYear[yr].push(vals[i]);
        rowsToDelete.push(i + 2);
      }
    }

    if (rowsToDelete.length === 0) {
      return { archivedCount: 0, cutoffDate: cutoffISO };
    }

    let targetFolder = null;
    if (folderId) {
      try { targetFolder = DriveApp.getFolderById(folderId); } catch (_) {}
    }
    if (!targetFolder) targetFolder = DriveApp.getRootFolder();

    const years = Object.keys(byYear);
    for (let y = 0; y < years.length; y++) {
      const yr = years[y];
      const fileName = '驗收紀錄_封存_' + yr;
      const existing = targetFolder.getFilesByName(fileName);
      let archiveSS;
      if (existing.hasNext()) {
        archiveSS = SpreadsheetApp.openById(existing.next().getId());
      } else {
        archiveSS = SpreadsheetApp.create(fileName);
        if (targetFolder.getId() !== DriveApp.getRootFolder().getId()) {
          DriveApp.getFileById(archiveSS.getId()).moveTo(targetFolder);
        }
      }
      const archSheet = archiveSS.getSheets()[0];
      if (archSheet.getLastRow() === 0) {
        archSheet.getRange(1, 1, 1, V2_HEADERS.length).setValues([V2_HEADERS]);
        archSheet.setFrozenRows(1);
      }
      const rows = byYear[yr];
      archSheet.getRange(archSheet.getLastRow() + 1, 1, rows.length, V2_HEADERS.length).setValues(rows);
      SpreadsheetApp.flush();
    }

    for (let i = rowsToDelete.length - 1; i >= 0; i--) {
      v2Sheet.deleteRow(rowsToDelete[i]);
    }
    SpreadsheetApp.flush();
    invalidateCaches_({ histMap: true });

    return { archivedCount: rowsToDelete.length, cutoffDate: cutoffISO };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function runWeeklyMaintenance() {
  const sRes = cleanupOldSchedule();
  const aRes = archiveOldRecords();
  Logger.log('Weekly maintenance completed: ' + JSON.stringify({ schedule: sRes, archive: aRes }));
  return { schedule: sRes, archive: aRes };
}

function setupMaintenanceTriggers() {
  const existing = ScriptApp.getProjectTriggers();
  for (let i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'runWeeklyMaintenance') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger('runWeeklyMaintenance')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SUNDAY)
    .atHour(3)
    .create();
  return { ok: true, message: '已安裝每週日凌晨 03:00 自動維護觸發器' };
}

// ==================== LINE WORKS 通知架構（優先讀快取，不拖慢送出速度） ====================

function buildLineWorksMessage_(type, rec) {
  if (!rec) return '';
  const compVendor = [rec.company, rec.vendor].filter(Boolean).join('／');
  const qtyText = rec.qty ? (rec.qty + (rec.unit ? ' ' + rec.unit : '')) : '-';
  const orderText = rec.orderQty ? ('（採購 ' + rec.orderQty + '）') : '';

  if (type === 'receiving_submitted') {
    if (rec.status === '未到貨') return '';
    return [
      '📦【備貨已收貨，請衛管抽驗】',
      '日期：' + (rec.date || '') + (rec.prepTime ? ' ' + rec.prepTime : ''),
      '品名：' + (rec.product || '') + (compVendor ? '（' + compVendor + '）' : ''),
      '數量：' + qtyText + orderText,
      rec.batch ? ('批號：' + rec.batch) : '',
      '備貨人：' + (rec.prepSigner || '-'),
      rec.note ? ('備註：' + rec.note) : ''
    ].filter(Boolean).join('\n');
  }

  if (type === 'qc_waiting_prep') {
    return [
      '🔬【衛管已先抽驗，請備貨補填數量】',
      '日期：' + (rec.date || '') + (rec.qcTime ? ' ' + rec.qcTime : ''),
      '品名：' + (rec.product || '') + (compVendor ? '（' + compVendor + '）' : ''),
      '衛管人：' + (rec.qcSigner || '-'),
      rec.note ? ('備註：' + rec.note) : ''
    ].filter(Boolean).join('\n');
  }

  if (type === 'qc_completed') {
    const isAbnormal = rec.pack === '不可以' || rec.appearance === '不可以' || (rec.foreign && rec.foreign !== '無');
    if (!isAbnormal) return '';
    return [
      '⚠️【進料品質抽驗異常通知】',
      '日期：' + (rec.date || '') + (rec.qcTime ? ' ' + rec.qcTime : ''),
      '品名：' + (rec.product || '') + (compVendor ? '（' + compVendor + '）' : ''),
      '檢查：包裝=' + (rec.pack || '-') + '／外觀=' + (rec.appearance || '-') + '／異物=' + (rec.foreign || '-'),
      rec.temp !== '' ? ('溫度：' + rec.temp + '°C') : '',
      '衛管人：' + (rec.qcSigner || '-'),
      rec.note ? ('說明：' + rec.note) : ''
    ].filter(Boolean).join('\n');
  }

  return '';
}

function sendLineWorksWebhook_(webhookUrl, text, extraPayload) {
  const props = PropertiesService.getScriptProperties();
  const botToken = props.getProperty('LINEWORKS_BOT_TOKEN') || '';
  const body = Object.assign({
    content: { type: 'text', text: text },
    text: text
  }, extraPayload || {});

  const headers = { 'Content-Type': 'application/json' };
  if (botToken) headers['Authorization'] = 'Bearer ' + botToken;

  const resp = UrlFetchApp.fetch(webhookUrl, {
    method: 'post',
    headers: headers,
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
  return { statusCode: resp.getResponseCode(), body: resp.getContentText() };
}

function notifyEvent(type, payload, ssOpt) {
  try {
    const cachedCore = readCacheJson_(CACHE_BOOT_CORE);
    const lw = (cachedCore && cachedCore.lineWorks)
      ? cachedCore.lineWorks
      : readSettings_(ssOpt || getSpreadsheet_()).lineWorks;
    if (!lw || !lw.enabled || !lw.webhookUrl) return;

    const effectiveEvent = (type === 'qc_completed') ? 'qc_abnormal' : type;
    if (Array.isArray(lw.events) && lw.events.length > 0 && lw.events.indexOf(effectiveEvent) === -1) {
      return;
    }

    const msg = buildLineWorksMessage_(type, payload);
    if (!msg) return;

    sendLineWorksWebhook_(lw.webhookUrl, msg, { eventType: effectiveEvent, recordId: payload && payload.id });
  } catch (err) {
    Logger.log('LINE WORKS notify skipped/error: ' + (err && err.message ? err.message : String(err)));
  }
}

function testLineWorksNotification() {
  const lw = readSettings_(getSpreadsheet_()).lineWorks;
  if (!lw || !lw.webhookUrl) {
    throw new Error('尚未設定 LINEWORKS_WEBHOOK（請於《系統設定》或 ScriptProperties 填入）');
  }
  return sendLineWorksWebhook_(lw.webhookUrl, '✅ 進料驗收系統 V2.5 連線測試成功！（' + getTodayISO_() + '）', { eventType: 'test' });
}

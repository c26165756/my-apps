/**
 * 日旅低價雷達 — Google Apps Script JSON API + 自動巡檢後端 (v5.1)
 * 前端：https://c26165756.github.io/my-apps/flight/ （GitHub Pages PWA）
 *
 * 對應試算表：「日旅低價雷達」（工作表名稱與欄位結構完全沿用 v4）
 *   - 重點追蹤清單 (A:L)：行程名稱 / 追蹤月份 / 跨月彈性 / 行程天數 / 去程航線 / 回程航線 / 目標總價 / 狀態 / 最新最低組合價 / 最低價日期組合 / 航空公司明細 / 更新時間
 *   - 目標價設定 (A:L)：區域 / 機場代碼 / 名稱 / 台灣直飛出發地 / 目標來回 / 目標單程 / 啟用監控 / 備註 / 便宜區間 / 飛行時間 / 主要航空 / 歷史最低來回
 *   - 低價快照紀錄 (A:Q)：出發地 / 目的地代碼 / 名稱 / 類型 / 去程 / 回程 / 天數 / 直飛轉機 / 航空 / 票價 / 目標價 / 是否低於目標 / 查詢時間 / 來源 / 航空類型 / 含行李總價 / 刷卡折6%實付
 *   - 2027連假與旺季指南 (A:E)
 *
 * ───────────── 部署步驟 ─────────────
 * 1. 用這份檔案「整份取代」原本 Apps Script 專案中的 Code.gs（舊的 index.html 可刪除，前端已移到 GitHub Pages）。
 * 2. 專案設定 → 指令碼屬性，確認已設定：
 *      ACCESS_KEY            （必填）自訂暗號，前端第一次開啟時輸入
 *      GEMINI_API_KEY        （建議）可沿用「刷哪張」App 的同一把金鑰 → Gemini 連網估價
 *      SERPAPI_KEY           （建議）serpapi.com 金鑰 → Google Flights 即時查價與自動巡檢（每月免費 250 次）
 *      SERPAPI_MONTHLY_LIMIT （選填）每月 SerpApi 使用上限，預設 240
 *      SERPAPI_AUTO_RESERVE  （選填）自動巡檢保留給手動即時查的次數，預設 40
 *      GEMINI_DAILY_LIMIT    （選填）每日 Gemini 查價上限，預設 60
 *      GEMINI_MODEL          （選填）指定優先使用的 Gemini 模型
 * 3. 部署 → 管理部署作業 → 編輯（鉛筆）→ 版本選「新版本」→ 部署（網址不變）。
 * 4. 定期自動巡檢（推薦）：觸發條件新增「runScheduledScan」每週一、週四 09:00–10:00（台北時間）。
 */

const SPREADSHEET_ID = '17OzaS7GXnVQXI7ixB6U66HEoPCRhdvUaEjhjZqVHIKc';
const SHEET_WATCHLIST = '重點追蹤清單';
const SHEET_TARGETS = '目標價設定';
const SHEET_SNAPSHOTS = '低價快照紀錄';
const SHEET_HOLIDAYS = '2027連假與旺季指南';

const TIMEZONE = 'Asia/Taipei';
const APP_URL = 'https://c26165756.github.io/my-apps/flight/';
const API_VERSION = '5.1';

const DEFAULT_GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];
const DEFAULT_SERP_MONTHLY_LIMIT = 240;
const DEFAULT_AUTO_RESERVE = 40;
const DEFAULT_GEMINI_DAILY_LIMIT = 60;
const WATCH_HORIZON_DAYS = 300;
const JAPAN_KGMID = '/m/03_3d';

const BAG_FEE_ROUND = 2200;
const BAG_FEE_ONEWAY = 1100;

const CACHE_KEY_DATA = 'flight_radar_data_v5';
const DATA_CACHE_TTL_SEC = 90;
const SERP_CACHE_TTL_SEC = 3600;
const GEMINI_CACHE_TTL_SEC = 1800;

const PROP_REPAIR_DONE = 'FLIGHT_REPAIR_V5_DONE';
const PROP_SNAP_ROWS = 'FLIGHT_SNAP_ROWS';
const PROP_LAST_SCAN = 'FLIGHT_LAST_SCAN';

const TW_AIRPORTS = ['TPE', 'TSA', 'RMQ', 'KHH', 'TNN', 'HUN'];
const LCC_RE = /tigerair|虎航|peach|樂桃|jetstar|捷星|scoot|酷航|airasia|亞航|vietjet|越捷|lion|獅航|zipair|spring|春秋|hk express|香港快運|jeju|濟州|t'way|德威|eastar|易斯達|cebu|宿霧|air busan|釜山航空|batik|峇迪/i;

/* ==================== 基礎工具與驗證 ==================== */

function getSpreadsheet_() {
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active && active.getId() === SPREADSHEET_ID) return active;
  } catch (_) {}
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function prop_(name) {
  try {
    return String(PropertiesService.getScriptProperties().getProperty(name) || '').trim();
  } catch (_) {
    return '';
  }
}

function getAccessKey_() {
  return prop_('ACCESS_KEY') || prop_('SECRET_KEY');
}

function isAuthorized_(providedKey) {
  const expected = getAccessKey_();
  if (!expected) return false;
  return String(providedKey || '').trim() === expected;
}

function nowStr_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm');
}

function todayStr_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
}

function parseNum_(rawVal, dispVal) {
  if (typeof rawVal === 'number' && isFinite(rawVal)) return rawVal;
  const s = String(dispVal == null ? '' : dispVal).replace(/[^0-9.\-]/g, '');
  const n = Number(s);
  return isFinite(n) ? n : 0;
}

function normDate_(rawVal, dispVal) {
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
    return Utilities.formatDate(rawVal, TIMEZONE, 'yyyy-MM-dd');
  }
  const s = String(dispVal || rawVal || '').trim();
  const m = s.match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
  if (!m) return s;
  return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
}

function isIata_(code) {
  return /^[A-Z]{3}$/.test(String(code || ''));
}

function isDate_(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
}

function daysBetween_(a, b) {
  const da = new Date(a + 'T00:00:00Z').getTime();
  const db = new Date(b + 'T00:00:00Z').getTime();
  return Math.round((db - da) / 86400000);
}

function fmtMoney_(n) {
  return '$' + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function lastDataRow_(sheet, col) {
  const last = sheet.getLastRow();
  if (last < 2) return 1;
  const vals = sheet.getRange(2, col, last - 1, 1).getDisplayValues();
  for (let i = vals.length - 1; i >= 0; i--) {
    if (String(vals[i][0] || '').trim()) return i + 2;
  }
  return 1;
}

function hashKey_(prefix, obj) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(obj), Utilities.Charset.UTF_8);
  return prefix + Utilities.base64EncodeWebSafe(raw).replace(/=+$/, '');
}

function cacheGet_(key) {
  try {
    const raw = CacheService.getScriptCache().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function cachePut_(key, obj, ttl) {
  try {
    const str = JSON.stringify(obj);
    if (str.length < 95000) CacheService.getScriptCache().put(key, str, ttl);
  } catch (_) {}
}

function clearDataCache_() {
  try { CacheService.getScriptCache().remove(CACHE_KEY_DATA); } catch (_) {}
}

/** 手動改試算表時清除資料快取（綁定試算表的腳本才會觸發） */
function onEdit(e) {
  clearDataCache_();
}

/* ==================== 額度計數 ==================== */

function serpMonthKey_() {
  return 'SERP_USED_' + Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMM');
}

function geminiDayKey_() {
  return 'GEM_USED_' + Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMdd');
}

function counterGet_(key) {
  return Number(prop_(key)) || 0;
}

let HOLDING_SCRIPT_LOCK_ = false;

function counterAdd_(key, n) {
  let lock = null;
  let locked = false;
  if (!HOLDING_SCRIPT_LOCK_) {
    lock = LockService.getScriptLock();
    try { locked = lock.tryLock(3000); } catch (_) {}
  }
  try {
    const props = PropertiesService.getScriptProperties();
    const v = (Number(props.getProperty(key)) || 0) + (n || 1);
    props.setProperty(key, String(v));
    return v;
  } finally {
    if (locked && lock) lock.releaseLock();
  }
}

function getAutoSerpReserve_() {
  const raw = prop_('SERPAPI_AUTO_RESERVE');
  if (raw !== '') {
    const n = Number(raw);
    if (isFinite(n) && n >= 0) return Math.round(n);
  }
  return DEFAULT_AUTO_RESERVE;
}

function getMeta_() {
  let lastScan = null;
  const rawScan = prop_(PROP_LAST_SCAN);
  if (rawScan) {
    try { lastScan = JSON.parse(rawScan); } catch (_) { lastScan = null; }
  }
  return {
    apiVersion: API_VERSION,
    hasGemini: Boolean(prop_('GEMINI_API_KEY')),
    hasSerp: Boolean(prop_('SERPAPI_KEY')),
    serpUsed: counterGet_(serpMonthKey_()),
    serpLimit: Number(prop_('SERPAPI_MONTHLY_LIMIT')) || DEFAULT_SERP_MONTHLY_LIMIT,
    serpAutoReserve: getAutoSerpReserve_(),
    geminiUsedToday: counterGet_(geminiDayKey_()),
    geminiLimit: Number(prop_('GEMINI_DAILY_LIMIT')) || DEFAULT_GEMINI_DAILY_LIMIT,
    repairedAt: prop_(PROP_REPAIR_DONE),
    lastScan: lastScan,
    serverTime: nowStr_()
  };
}

/* ==================== HTTP 入口 ==================== */

function doGet(e) {
  const params = (e && e.parameter) || {};
  if (!params.action) {
    return HtmlService.createHtmlOutput(
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<div style="font-family:sans-serif;padding:32px;text-align:center">' +
      '<h2>✈️ 日旅低價雷達已搬家</h2><p>新版 App 位於 GitHub Pages：</p>' +
      '<p><a href="' + APP_URL + '" target="_top" style="font-size:18px">' + APP_URL + '</a></p></div>' +
      '<script>try{window.top.location.href=' + JSON.stringify(APP_URL) + ';}catch(e){}</script>'
    ).setTitle('日旅低價雷達').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  try {
    const auth = checkAuth_(params.key);
    if (auth) return jsonResponse_(auth);

    const action = String(params.action || '').trim();
    if (action === 'ping') {
      return jsonResponse_({ ok: true, meta: getMeta_() });
    }
    if (action === 'data') {
      const force = params.force === '1' || params.force === 'true';
      return jsonResponse_(getRadarDataResponse_(force));
    }
    if (action === 'quota') {
      return jsonResponse_({ ok: true, meta: getMeta_(), serpAccount: fetchSerpAccount_() });
    }
    return jsonResponse_({ ok: false, error: '不支援的 GET action：' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: '伺服器錯誤：' + String(err) });
  }
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: '請求內容為空' });
    }
    let body;
    try {
      body = JSON.parse(e.postData.contents);
    } catch (_) {
      return jsonResponse_({ ok: false, error: '請求格式非有效 JSON' });
    }
    const auth = checkAuth_(body.key);
    if (auth) return jsonResponse_(auth);

    const action = String(body.action || '').trim();
    const payload = body.payload || {};

    switch (action) {
      case 'live_search':
        return jsonResponse_(handleLiveSearch_(payload));
      case 'save_snapshot':
        return jsonResponse_(withLock_(function () { return handleSaveSnapshot_(payload); }));
      case 'update_watch_best':
        return jsonResponse_(withLock_(function () { return handleUpdateWatchBest_(payload); }));
      case 'save_watch':
        return jsonResponse_(withLock_(function () { return handleSaveWatch_(payload); }));
      case 'delete_watch':
        return jsonResponse_(withLock_(function () { return handleDeleteWatch_(payload); }));
      case 'save_targets':
        return jsonResponse_(withLock_(function () { return handleSaveTargets_(payload); }));
      case 'repair_sheets':
        return jsonResponse_(withLock_(function () {
          const report = repairSheets_();
          return { ok: true, report: report, data: buildRadarData_(), meta: getMeta_() };
        }));
      case 'run_scheduled_scan':
        return jsonResponse_(handleRunScheduledScan_());
      case 'test_engines':
        return jsonResponse_(handleTestEngines_());
      default:
        return jsonResponse_({ ok: false, error: '不支援的 POST action：' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: '處理請求失敗：' + String(err) });
  }
}

function checkAuth_(key) {
  if (!getAccessKey_()) {
    return {
      ok: false,
      authFailed: true,
      setupNeeded: true,
      error: '後端尚未設定 ACCESS_KEY，請至 Apps Script「專案設定 → 指令碼屬性」新增 ACCESS_KEY。'
    };
  }
  if (!isAuthorized_(key)) {
    return { ok: false, authFailed: true, error: '暗號錯誤，請重新輸入！' };
  }
  return null;
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, error: '試算表忙碌中，請稍後再試一次。' };
  }
  HOLDING_SCRIPT_LOCK_ = true;
  try {
    const res = fn();
    clearDataCache_();
    if (res && res.ok && !res.data) {
      res.data = buildRadarData_();
    }
    if (res) res.meta = getMeta_();
    return res;
  } finally {
    HOLDING_SCRIPT_LOCK_ = false;
    lock.releaseLock();
  }
}

/* ==================== 讀取資料 ==================== */

function getRadarDataResponse_(force) {
  // 首次使用自動修復公式；之後若排程新增了快照列，自動補上公式
  maintainSheets_();

  if (!force) {
    const cached = cacheGet_(CACHE_KEY_DATA);
    if (cached) {
      cached.fromCache = true;
      cached.meta = getMeta_();
      return cached;
    }
  }
  const data = buildRadarData_();
  cachePut_(CACHE_KEY_DATA, data, DATA_CACHE_TTL_SEC);
  data.meta = getMeta_();
  return data;
}

function buildRadarData_() {
  const ss = getSpreadsheet_();
  return {
    ok: true,
    apiVersion: API_VERSION,
    syncedAt: nowStr_(),
    watchlist: readWatchlist_(ss),
    targets: readTargets_(ss),
    snapshots: readSnapshots_(ss),
    holidays: readHolidays_(ss)
  };
}

function readWatchlist_(ss) {
  const out = [];
  const sh = ss.getSheetByName(SHEET_WATCHLIST);
  if (!sh) return out;
  const last = sh.getLastRow();
  if (last < 2) return out;
  const rng = sh.getRange(2, 1, last - 1, 12);
  const disp = rng.getDisplayValues();
  const raw = rng.getValues();
  for (let i = 0; i < disp.length; i++) {
    const d = disp[i];
    const r = raw[i];
    const name = String(d[0] || '').trim();
    if (!name) continue;
    out.push({
      rowIndex: i + 2,
      name: name,
      targetMonth: normDate_(r[1], d[1]).slice(0, 7),
      flexNote: String(d[2] || '').trim(),
      stayPattern: String(d[3] || '').trim(),
      outboundRoute: String(d[4] || '').trim(),
      returnRoute: String(d[5] || '').trim(),
      targetTotal: parseNum_(r[6], d[6]),
      status: String(d[7] || '追蹤中').trim(),
      bestPrice: parseNum_(r[8], d[8]),
      bestPriceText: String(d[8] || '').trim(),
      bestDates: String(d[9] || '').trim(),
      airlineDetail: String(d[10] || '').trim(),
      updatedAt: String(d[11] || '').trim()
    });
  }
  return out;
}

function readTargets_(ss) {
  const out = [];
  const sh = ss.getSheetByName(SHEET_TARGETS);
  if (!sh) return out;
  const last = sh.getLastRow();
  if (last < 2) return out;
  const rng = sh.getRange(2, 1, last - 1, 12);
  const disp = rng.getDisplayValues();
  const raw = rng.getValues();
  for (let i = 0; i < disp.length; i++) {
    const d = disp[i];
    const r = raw[i];
    const code = String(d[1] || '').trim().toUpperCase();
    if (!code) continue;
    out.push({
      rowIndex: i + 2,
      region: String(d[0] || '').trim(),
      code: code,
      name: String(d[2] || '').trim(),
      origins: String(d[3] || '').trim(),
      targetRoundTrip: parseNum_(r[4], d[4]),
      targetOneWay: parseNum_(r[5], d[5]),
      enabled: String(d[6] || '是').trim() !== '否',
      note: String(d[7] || '').trim(),
      cheapRange: String(d[8] || '').trim(),
      flightTime: String(d[9] || '').trim(),
      airlines: String(d[10] || '').trim(),
      histLow: parseNum_(r[11], d[11])
    });
  }
  return out;
}

function readSnapshots_(ss) {
  const out = [];
  const sh = ss.getSheetByName(SHEET_SNAPSHOTS);
  if (!sh) return out;
  const last = sh.getLastRow();
  if (last < 2) return out;
  const rng = sh.getRange(2, 1, last - 1, 17);
  const disp = rng.getDisplayValues();
  const raw = rng.getValues();
  for (let i = 0; i < disp.length; i++) {
    const d = disp[i];
    const r = raw[i];
    const dest = String(d[1] || '').trim().toUpperCase();
    const price = parseNum_(r[9], d[9]);
    if (!dest || price <= 0) continue;
    out.push({
      rowIndex: i + 2,
      origin: String(d[0] || '').trim().toUpperCase(),
      dest: dest,
      destName: String(d[2] || '').trim(),
      tripType: String(d[3] || '來回').trim() || '來回',
      depDate: normDate_(r[4], d[4]),
      retDate: normDate_(r[5], d[5]),
      stayDays: parseNum_(r[6], d[6]),
      stops: String(d[7] || '').trim(),
      airline: String(d[8] || '').trim(),
      price: price,
      target: parseNum_(r[10], d[10]),
      belowTarget: String(d[11] || '').indexOf('低於') >= 0,
      checkedAt: String(d[12] || '').trim(),
      source: String(d[13] || '').trim(),
      carrierType: String(d[14] || '').trim(),
      totalWithBag: parseNum_(r[15], d[15]),
      netPrice: parseNum_(r[16], d[16])
    });
  }
  return out;
}

function readHolidays_(ss) {
  const out = [];
  const sh = ss.getSheetByName(SHEET_HOLIDAYS);
  if (!sh) return out;
  const last = sh.getLastRow();
  if (last < 2) return out;
  const rng = sh.getRange(2, 1, last - 1, 5);
  const disp = rng.getDisplayValues();
  const raw = rng.getValues();
  for (let i = 0; i < disp.length; i++) {
    const d = disp[i];
    const name = String(d[1] || '').trim();
    if (!name) continue;
    const range = String(d[2] || '').trim();
    const ds = range.match(/\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}/g) || [];
    out.push({
      month: normDate_(raw[i][0], d[0]).slice(0, 7),
      name: name,
      range: range,
      start: ds[0] ? normDate_('', ds[0]) : '',
      end: ds[1] ? normDate_('', ds[1]) : (ds[0] ? normDate_('', ds[0]) : ''),
      days: String(d[3] || '').trim(),
      tip: String(d[4] || '').trim()
    });
  }
  return out;
}

/* ==================== 試算表修復 / 自我維護 ==================== */

function snapshotFormulas_(r) {
  const T = "'" + SHEET_TARGETS + "'";
  return {
    kl: [
      '=IF(D' + r + '="單程",IFERROR(INDEX(' + T + '!$F:$F,MATCH(B' + r + ',' + T + '!$B:$B,0)),""),IFERROR(INDEX(' + T + '!$E:$E,MATCH(B' + r + ',' + T + '!$B:$B,0)),""))',
      '=IF(AND(N(J' + r + ')>0,N(K' + r + ')>0),IF(J' + r + '<=K' + r + ',"低於目標！","高於目標"),"")'
    ],
    pq: [
      '=IF(N(J' + r + ')=0,"",IF(O' + r + '="廉航",J' + r + '+IF(D' + r + '="單程",' + BAG_FEE_ONEWAY + ',' + BAG_FEE_ROUND + '),J' + r + '))',
      '=IF(P' + r + '="","",ROUND(P' + r + '*0.94,0))'
    ]
  };
}

function writeSnapshotFormulas_(sheet, fromRow, toRow) {
  if (toRow < fromRow) return 0;
  const kl = [];
  const pq = [];
  for (let r = fromRow; r <= toRow; r++) {
    const f = snapshotFormulas_(r);
    kl.push(f.kl);
    pq.push(f.pq);
  }
  sheet.getRange(fromRow, 11, kl.length, 2).setFormulas(kl);
  sheet.getRange(fromRow, 16, pq.length, 2).setFormulas(pq);
  return kl.length;
}

function repairSheets_() {
  const ss = getSpreadsheet_();
  const report = [];
  const props = PropertiesService.getScriptProperties();

  // 1) 低價快照紀錄：統一 K/L/P/Q 公式（行李費 2200/1100、實付 = 含行李總價 × 0.94）
  const snap = ss.getSheetByName(SHEET_SNAPSHOTS);
  if (snap) {
    const last = lastDataRow_(snap, 1);
    const n = writeSnapshotFormulas_(snap, 2, last);
    props.setProperty(PROP_SNAP_ROWS, String(last));
    report.push('低價快照紀錄：統一 ' + n + ' 列的目標價 / 是否低於目標 / 含行李總價 / 刷卡實付公式');
  }

  // 2) 目標價設定：歷史最低改為整欄範圍（舊公式只算到第 50 列）
  const tgt = ss.getSheetByName(SHEET_TARGETS);
  if (tgt) {
    const last = lastDataRow_(tgt, 2);
    if (last >= 2) {
      const S = "'" + SHEET_SNAPSHOTS + "'";
      const fs = [];
      for (let r = 2; r <= last; r++) {
        fs.push(['=IF(MINIFS(' + S + '!$J$2:$J,' + S + '!$B$2:$B,B' + r + ',' + S + '!$D$2:$D,"來回")=0,"-",MINIFS(' + S + '!$J$2:$J,' + S + '!$B$2:$B,B' + r + ',' + S + '!$D$2:$D,"來回"))']);
      }
      tgt.getRange(2, 12, fs.length, 1).setFormulas(fs);
      report.push('目標價設定：歷史最低來回改為整欄計算（' + fs.length + ' 個機場）');
    }
  }

  // 3) 連假指南：補上端午、中秋
  const hol = ss.getSheetByName(SHEET_HOLIDAYS);
  if (hol) {
    const last = Math.max(1, lastDataRow_(hol, 2));
    const names = last >= 2 ? hol.getRange(2, 2, last - 1, 1).getDisplayValues().map(function (x) { return String(x[0]); }) : [];
    const add = [];
    if (!names.some(function (n) { return n.indexOf('端午') >= 0; })) {
      add.push([Utilities.parseDate('2027-06-01', TIMEZONE, 'yyyy-MM-dd'), '端午節', '2027/06/09 ～ 2027/06/09', '1 天 (週三)', '請 6/10~6/11 兩天可連休 5 天 (6/9~6/13)，梅雨季票價相對便宜']);
    }
    if (!names.some(function (n) { return n.indexOf('中秋') >= 0; })) {
      add.push([Utilities.parseDate('2027-09-01', TIMEZONE, 'yyyy-MM-dd'), '中秋節', '2027/09/15 ～ 2027/09/15', '1 天 (週三)', '請 9/16~9/17 兩天可連休 5 天 (9/15~9/19)，暑假後淡季好時機']);
    }
    if (add.length) {
      const start = last + 1;
      hol.getRange(start, 1, add.length, 5).setValues(add);
      if (last >= 2) {
        hol.getRange(2, 1, 1, 5).copyFormatToRange(hol, 1, 5, start, start + add.length - 1);
      }
      const newLast = start + add.length - 1;
      hol.getRange(2, 1, newLast - 1, 5).sort([{ column: 1, ascending: true }, { column: 3, ascending: true }]);
      report.push('連假指南：新增 ' + add.map(function (a) { return a[1]; }).join('、'));
    }
  }

  SpreadsheetApp.flush();
  props.setProperty(PROP_REPAIR_DONE, nowStr_());
  clearDataCache_();
  return report;
}

function maintainSheets_() {
  try {
    if (!prop_(PROP_REPAIR_DONE)) {
      const lock = LockService.getScriptLock();
      if (lock.tryLock(10000)) {
        try {
          if (!prop_(PROP_REPAIR_DONE)) repairSheets_();
        } finally {
          lock.releaseLock();
        }
      }
      return;
    }
    const known = Number(prop_(PROP_SNAP_ROWS)) || 0;
    const snap = getSpreadsheet_().getSheetByName(SHEET_SNAPSHOTS);
    if (!snap) return;
    const lastRaw = snap.getLastRow();
    if (lastRaw === known) return;
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(2000)) return;
    try {
      const last = lastDataRow_(snap, 1);
      if (last > known) {
        writeSnapshotFormulas_(snap, Math.max(2, known + 1), last);
        PropertiesService.getScriptProperties().setProperty(PROP_SNAP_ROWS, String(last));
        clearDataCache_();
      } else if (last < known) {
        PropertiesService.getScriptProperties().setProperty(PROP_SNAP_ROWS, String(last));
        clearDataCache_();
      }
    } finally {
      lock.releaseLock();
    }
  } catch (_) {}
}

/** 在 Apps Script 編輯器手動執行：重新修復所有公式 */
function runRepairSheets() {
  const report = repairSheets_();
  Logger.log(report.join('\n'));
}

/* ==================== 寫入動作 ==================== */

function handleSaveSnapshot_(p) {
  const origin = String(p.origin || '').toUpperCase();
  const dest = String(p.dest || '').toUpperCase();
  const tripType = p.tripType === '單程' ? '單程' : '來回';
  const dep = String(p.depDate || '');
  const ret = tripType === '來回' ? String(p.retDate || '') : '';
  const price = Math.round(Number(p.price) || 0);

  if (!isIata_(origin) || !isIata_(dest)) return { ok: false, error: '機場代碼格式錯誤' };
  if (TW_AIRPORTS.indexOf(origin) < 0) return { ok: false, error: '快照紀錄僅收「台灣出發 → 日本」航段（出發地需為台灣機場）' };
  if (!isDate_(dep) || (tripType === '來回' && !isDate_(ret))) return { ok: false, error: '日期格式錯誤' };
  if (price <= 0) return { ok: false, error: '票價需大於 0' };

  const ss = getSpreadsheet_();
  const sh = ss.getSheetByName(SHEET_SNAPSHOTS);
  if (!sh) return { ok: false, error: '找不到工作表：' + SHEET_SNAPSHOTS };

  let destName = String(p.destName || '');
  if (!destName) {
    const targets = readTargets_(ss);
    for (let i = 0; i < targets.length; i++) {
      if (targets[i].code === dest) { destName = targets[i].name; break; }
    }
  }
  const airline = String(p.airline || '').slice(0, 80);
  const carrierType = p.carrierType === '傳航' || p.carrierType === '廉航'
    ? p.carrierType
    : (LCC_RE.test(airline) ? '廉航' : '傳航');
  const stay = tripType === '來回' ? daysBetween_(dep, ret) : 0;

  const lastRow = lastDataRow_(sh, 1);
  const r = lastRow + 1;
  const depObj = Utilities.parseDate(dep, TIMEZONE, 'yyyy-MM-dd');
  const retObj = ret ? Utilities.parseDate(ret, TIMEZONE, 'yyyy-MM-dd') : '';
  sh.getRange(r, 1, 1, 10).setValues([[
    origin, dest, destName, tripType, depObj, retObj, stay,
    p.stops === '轉機' ? '轉機' : '直飛', airline, price
  ]]);
  sh.getRange(r, 13, 1, 3).setValues([[nowStr_(), String(p.source || 'App 即時查價').slice(0, 40), carrierType]]);
  const f = snapshotFormulas_(r);
  sh.getRange(r, 11, 1, 2).setFormulas([f.kl]);
  sh.getRange(r, 16, 1, 2).setFormulas([f.pq]);
  if (r > 2) {
    sh.getRange(2, 1, 1, 17).copyFormatToRange(sh, 1, 17, r, r);
  }
  PropertiesService.getScriptProperties().setProperty(PROP_SNAP_ROWS, String(r));
  return { ok: true, message: '已存入快照（第 ' + r + ' 列）', rowIndex: r };
}

function findWatchRow_(sh, rowIndex, expectedName) {
  const r = Number(rowIndex) || 0;
  if (r < 2 || r > sh.getLastRow()) return 0;
  const name = String(sh.getRange(r, 1).getDisplayValue() || '').trim();
  if (expectedName && name !== String(expectedName).trim()) return 0;
  return r;
}

function handleUpdateWatchBest_(p) {
  const sh = getSpreadsheet_().getSheetByName(SHEET_WATCHLIST);
  if (!sh) return { ok: false, error: '找不到工作表：' + SHEET_WATCHLIST };
  const r = findWatchRow_(sh, p.rowIndex, p.expectedName);
  if (!r) return { ok: false, error: '追蹤項目已被移動或改名，請重新同步後再試。' };
  const price = Math.round(Number(p.bestPrice) || 0);
  if (price <= 0) return { ok: false, error: '請輸入有效的最低組合價' };
  sh.getRange(r, 9, 1, 4).setValues([[
    price,
    String(p.bestDates || '').slice(0, 120),
    String(p.airlineDetail || '').slice(0, 160),
    nowStr_()
  ]]);
  if (p.status) sh.getRange(r, 8).setValue(String(p.status).slice(0, 20));
  return { ok: true, message: '已更新追蹤最低價' };
}

function handleSaveWatch_(p) {
  const sh = getSpreadsheet_().getSheetByName(SHEET_WATCHLIST);
  if (!sh) return { ok: false, error: '找不到工作表：' + SHEET_WATCHLIST };
  const name = String(p.name || '').trim().slice(0, 60);
  if (!name) return { ok: false, error: '請輸入行程名稱' };
  const month = String(p.targetMonth || '').trim();
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, error: '追蹤月份格式需為 YYYY-MM' };
  const monthObj = Utilities.parseDate(month + '-01', TIMEZONE, 'yyyy-MM-dd');
  const row = [
    name,
    monthObj,
    String(p.flexNote || '').slice(0, 60),
    String(p.stayPattern || '').slice(0, 60),
    String(p.outboundRoute || '').toUpperCase().slice(0, 20),
    String(p.returnRoute || '').toUpperCase().slice(0, 20),
    Math.round(Number(p.targetTotal) || 0),
    String(p.status || '追蹤中').slice(0, 20)
  ];

  if (Number(p.rowIndex) > 0) {
    const r = findWatchRow_(sh, p.rowIndex, p.expectedName);
    if (!r) return { ok: false, error: '追蹤項目已被移動或改名，請重新同步後再試。' };
    sh.getRange(r, 1, 1, 8).setValues([row]);
    sh.getRange(r, 12).setValue(nowStr_());
    return { ok: true, message: '已更新追蹤設定', rowIndex: r };
  }

  const bestPrice = Math.round(Number(p.bestPrice) || 0);
  const tail = bestPrice > 0
    ? [bestPrice, String(p.bestDates || '').slice(0, 120), String(p.airlineDetail || '').slice(0, 160), nowStr_()]
    : ['尚未查價', '', '', nowStr_()];
  const r = lastDataRow_(sh, 1) + 1;
  sh.getRange(r, 1, 1, 12).setValues([row.concat(tail)]);
  if (r > 2) sh.getRange(2, 1, 1, 12).copyFormatToRange(sh, 1, 12, r, r);
  return { ok: true, message: '已新增追蹤', rowIndex: r };
}

function handleDeleteWatch_(p) {
  const sh = getSpreadsheet_().getSheetByName(SHEET_WATCHLIST);
  if (!sh) return { ok: false, error: '找不到工作表：' + SHEET_WATCHLIST };
  const r = findWatchRow_(sh, p.rowIndex, p.expectedName);
  if (!r || !p.expectedName) return { ok: false, error: '追蹤項目已被移動或改名，請重新同步後再試。' };
  sh.deleteRow(r);
  return { ok: true, message: '已刪除追蹤：' + p.expectedName };
}

function handleSaveTargets_(p) {
  const items = Array.isArray(p.items) ? p.items : [];
  if (!items.length) return { ok: false, error: '沒有要儲存的變更' };
  const sh = getSpreadsheet_().getSheetByName(SHEET_TARGETS);
  if (!sh) return { ok: false, error: '找不到工作表：' + SHEET_TARGETS };
  const last = lastDataRow_(sh, 2);
  if (last < 2) return { ok: false, error: '目標價設定沒有資料' };

  const codes = sh.getRange(2, 2, last - 1, 1).getDisplayValues().map(function (x) { return String(x[0]).trim().toUpperCase(); });
  const block = sh.getRange(2, 5, last - 1, 3);
  const vals = block.getValues();
  let changed = 0;
  const missing = [];
  items.forEach(function (it) {
    const code = String(it.code || '').toUpperCase();
    const idx = codes.indexOf(code);
    if (idx < 0) { missing.push(code); return; }
    if (it.rt != null && Number(it.rt) > 0) vals[idx][0] = Math.round(Number(it.rt));
    if (it.ow != null && Number(it.ow) > 0) vals[idx][1] = Math.round(Number(it.ow));
    if (typeof it.enabled === 'boolean') vals[idx][2] = it.enabled ? '是' : '否';
    changed++;
  });
  block.setValues(vals);
  return {
    ok: true,
    message: '已儲存 ' + changed + ' 個機場的目標價' + (missing.length ? '（找不到：' + missing.join(',') + '）' : '')
  };
}

/* ==================== 即時查價 ==================== */

function handleLiveSearch_(p) {
  const mode = ['roundtrip', 'oneway', 'openjaw'].indexOf(p.mode) >= 0 ? p.mode : 'roundtrip';
  const o1 = String(p.o1 || '').toUpperCase();
  const d1 = String(p.d1 || '').toUpperCase();
  const dep = String(p.dep || '');
  let d2 = String(p.d2 || '').toUpperCase();
  let o2 = String(p.o2 || '').toUpperCase();
  const ret = String(p.ret || '');
  const nonstop = p.nonstop !== false;

  if (!isIata_(o1) || !isIata_(d1)) return { ok: false, error: '請選擇有效的去程機場' };
  if (!isDate_(dep)) return { ok: false, error: '請選擇去程日期' };
  if (dep < todayStr_()) return { ok: false, error: '去程日期已過' };
  if (mode === 'roundtrip') { d2 = d1; o2 = o1; }
  if (mode !== 'oneway') {
    if (!isIata_(d2) || !isIata_(o2)) return { ok: false, error: '請選擇有效的回程機場' };
    if (!isDate_(ret)) return { ok: false, error: '請選擇回程日期' };
    if (ret < dep) return { ok: false, error: '回程日期不可早於去程' };
  }

  const q = { mode: mode, o1: o1, d1: d1, dep: dep, d2: d2, o2: o2, ret: mode === 'oneway' ? '' : ret, nonstop: nonstop };
  const meta = getMeta_();
  const want = String(p.engine || 'auto');
  const notes = [];

  let res = null;
  if (want === 'auto' || want === 'serpapi') {
    if (meta.hasSerp) {
      res = searchSerp_(q, Boolean(p.force));
      if (!res.ok) notes.push('SerpApi：' + res.error);
    } else if (want === 'serpapi') {
      notes.push('尚未設定 SERPAPI_KEY');
    }
  }

  if ((!res || !res.ok) && (want === 'auto' || want === 'gemini')) {
    if (meta.hasGemini) {
      const g = searchGemini_(q, Boolean(p.force));
      if (g.ok) res = g; else notes.push('Gemini：' + g.error);
    } else if (want === 'gemini') {
      notes.push('尚未設定 GEMINI_API_KEY');
    }
  }

  if (!res || !res.ok) {
    return {
      ok: false,
      error: notes.join('；') || '尚未設定任何查價引擎（SERPAPI_KEY 或 GEMINI_API_KEY）',
      meta: getMeta_()
    };
  }
  if (notes.length) res.note = (res.note ? res.note + '；' : '') + notes.join('；');
  finalizeLiveResult_(res, q);
  res.meta = getMeta_();
  return res;
}

function finalizeLiveResult_(res, q) {
  res.query = q;
  let total = 0;
  let complete = true;
  const parts = [];
  (res.legs || []).forEach(function (leg) {
    const priced = (leg.flights || []).filter(function (f) { return f.price > 0; });
    priced.sort(function (a, b) { return a.price - b.price; });
    leg.cheapest = priced[0] || null;
    if (leg.cheapest) {
      total += leg.cheapest.price;
      const tag = leg.label === '來回' ? '來回' : (leg.label === '回程' ? '回' : '去');
      parts.push(tag + ':' + (leg.cheapest.airline || '?') + fmtMoney_(leg.cheapest.price));
    } else {
      complete = false;
    }
  });
  res.total = complete ? total : 0;
  res.detail = parts.join(' + ') + (res.engine === 'gemini' ? ' (Gemini 連網估價)' : ' (Google Flights 即時)');
}

function buildLegsSpec_(q) {
  if (q.mode === 'roundtrip') {
    return [{ label: '來回', o: q.o1, d: q.d1, date: q.dep, retDate: q.ret }];
  }
  const legs = [{ label: '去程', o: q.o1, d: q.d1, date: q.dep }];
  if (q.mode === 'openjaw') legs.push({ label: '回程', o: q.d2, d: q.o2, date: q.ret });
  return legs;
}

/* ---------- SerpApi：Google Flights 即時票價 ---------- */

function searchSerp_(q, force) {
  const key = prop_('SERPAPI_KEY');
  const limit = Number(prop_('SERPAPI_MONTHLY_LIMIT')) || DEFAULT_SERP_MONTHLY_LIMIT;
  const specs = buildLegsSpec_(q);
  const legs = [];
  let allCached = true;

  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const params = {
      engine: 'google_flights',
      departure_id: s.o,
      arrival_id: s.d,
      outbound_date: s.date,
      type: s.retDate ? '1' : '2',
      currency: 'TWD',
      hl: 'zh-TW',
      gl: 'tw',
      adults: '1'
    };
    if (s.retDate) params.return_date = s.retDate;
    if (q.nonstop) params.stops = '1';

    const ck = hashKey_('serp_', params);
    let parsed = force ? null : cacheGet_(ck);
    if (!parsed) {
      const used = counterGet_(serpMonthKey_());
      if (used >= limit) {
        return { ok: false, error: 'SerpApi 本月額度已用完（' + used + '/' + limit + '），且沒有可用的快取結果' };
      }
      allCached = false;
      const qs = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
      let json;
      try {
        const resp = UrlFetchApp.fetch('https://serpapi.com/search.json?' + qs + '&api_key=' + encodeURIComponent(key), { muteHttpExceptions: true });
        counterAdd_(serpMonthKey_(), 1);
        json = JSON.parse(resp.getContentText() || '{}');
        if (resp.getResponseCode() !== 200 && !json.error) json.error = 'HTTP ' + resp.getResponseCode();
      } catch (err) {
        return { ok: false, error: '連線失敗：' + String(err) };
      }
      if (json.error && !/hasn't returned any results/i.test(json.error)) {
        return { ok: false, error: String(json.error) };
      }
      parsed = parseSerpResult_(json);
      cachePut_(ck, parsed, SERP_CACHE_TTL_SEC);
    }
    legs.push({
      label: s.label, o: s.o, d: s.d, date: s.date, retDate: s.retDate || '',
      flights: parsed.flights, insights: parsed.insights, gfUrl: parsed.gfUrl
    });
  }

  return {
    ok: true,
    engine: 'serpapi',
    fromCache: allCached,
    mode: q.mode,
    legs: legs,
    sources: [],
    note: q.mode === 'roundtrip' ? '來回價為 Google Flights 來回總價（列出去程航班，回程航班請點 Google Flights 選擇）' : ''
  };
}

function parseSerpResult_(json) {
  const all = [].concat(json.best_flights || [], json.other_flights || []);
  const flights = [];
  all.forEach(function (item) {
    const segs = item.flights || [];
    if (!segs.length) return;
    const first = segs[0];
    const last = segs[segs.length - 1];
    const names = [];
    segs.forEach(function (sg) { if (sg.airline && names.indexOf(sg.airline) < 0) names.push(sg.airline); });
    const airline = names.join(' / ');
    flights.push({
      airline: airline,
      flightNo: segs.map(function (sg) { return sg.flight_number || ''; }).filter(String).join(' + '),
      dep: String((first.departure_airport || {}).time || ''),
      arr: String((last.arrival_airport || {}).time || ''),
      from: String((first.departure_airport || {}).id || ''),
      to: String((last.arrival_airport || {}).id || ''),
      duration: Number(item.total_duration) || 0,
      stops: segs.length - 1,
      price: Math.round(Number(item.price) || 0),
      carrierType: LCC_RE.test(airline) ? '廉航' : '傳航',
      logo: String(item.airline_logo || first.airline_logo || '')
    });
  });
  flights.sort(function (a, b) { return (a.price || 9e9) - (b.price || 9e9); });
  const pi = json.price_insights || null;
  return {
    flights: flights.slice(0, 10),
    insights: pi ? {
      lowest: Number(pi.lowest_price) || 0,
      level: String(pi.price_level || ''),
      range: Array.isArray(pi.typical_price_range) ? pi.typical_price_range : []
    } : null,
    gfUrl: String((json.search_metadata || {}).google_flights_url || '')
  };
}

function fetchSerpAccount_() {
  const key = prop_('SERPAPI_KEY');
  if (!key) return null;
  try {
    const resp = UrlFetchApp.fetch('https://serpapi.com/account.json?api_key=' + encodeURIComponent(key), { muteHttpExceptions: true });
    const j = JSON.parse(resp.getContentText() || '{}');
    if (j.error) return { ok: false, error: String(j.error) };
    return {
      ok: true,
      plan: String(j.plan_name || ''),
      searchesPerMonth: Number(j.searches_per_month) || 0,
      thisMonthUsage: Number(j.this_month_usage) || 0,
      left: Number(j.total_searches_left != null ? j.total_searches_left : j.plan_searches_left) || 0
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/* ---------- Gemini：Google 搜尋連網估價 ---------- */

function searchGemini_(q, force) {
  const limit = Number(prop_('GEMINI_DAILY_LIMIT')) || DEFAULT_GEMINI_DAILY_LIMIT;
  const specs = buildLegsSpec_(q);
  const ck = hashKey_('gem_', q);
  if (!force) {
    const hit = cacheGet_(ck);
    if (hit) { hit.fromCache = true; return hit; }
  }
  const used = counterGet_(geminiDayKey_());
  if (used >= limit) {
    return { ok: false, error: 'Gemini 今日查價額度已用完（' + used + '/' + limit + '），且沒有可用的快取結果' };
  }

  const lines = specs.map(function (s, i) {
    return '航段' + (i + 1) + '：' + s.o + ' → ' + s.d + '，' +
      (s.retDate ? '來回（去 ' + s.date + '、回 ' + s.retDate + '），price 請填「來回總價」' : '單程 ' + s.date);
  });
  const prompt = [
    '你是機票查價助理。請使用 Google 搜尋，查詢以下航段「目前」在 Google Flights、Skyscanner、Trip.com 或航空公司官網可查到的最低經濟艙票價（新台幣 TWD、成人 1 位、未含托運行李）。',
    '今天日期：' + todayStr_(),
    lines.join('\n'),
    q.nonstop ? '條件：只要直飛航班。' : '條件：直飛優先，可含轉機。',
    '只輸出一個 JSON 物件，不要任何其他文字或 markdown，格式：',
    '{"legs":[{"leg":1,"flights":[{"airline":"台灣虎航","flightNo":"IT 240","dep":"06:50","arr":"10:20","stops":0,"price":4899}]}],"confidence":"high|medium|low","note":"一句話說明資料來源與注意事項"}',
    '規則：每個航段最多 4 筆，依價格由低到高；查不到確切價格時 price 填 0，絕對不可捏造或猜測數字；外幣請換算成 TWD 整數。'
  ].join('\n');

  counterAdd_(geminiDayKey_(), 1);
  const g = callGemini_([{ text: prompt }], { useSearch: true });
  if (!g.ok) return { ok: false, error: g.error };

  let obj = null;
  try {
    const t = g.text || '';
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a >= 0 && b > a) obj = JSON.parse(t.slice(a, b + 1));
  } catch (_) {}
  if (!obj || !Array.isArray(obj.legs)) {
    return { ok: false, error: 'Gemini 回覆格式無法解析，請稍後再試' };
  }

  const legs = specs.map(function (s, i) {
    const src = obj.legs.filter(function (l) { return Number(l.leg) === i + 1; })[0] || obj.legs[i] || {};
    const flights = (src.flights || []).slice(0, 4).map(function (f) {
      const airline = String(f.airline || '').trim().slice(0, 40);
      return {
        airline: airline,
        flightNo: String(f.flightNo || '').trim().slice(0, 30),
        dep: String(f.dep || '').trim(),
        arr: String(f.arr || '').trim(),
        from: s.o,
        to: s.d,
        duration: 0,
        stops: Number(f.stops) || 0,
        price: Math.max(0, Math.round(Number(String(f.price).replace(/[^0-9.]/g, '')) || 0)),
        carrierType: LCC_RE.test(airline) ? '廉航' : '傳航',
        logo: ''
      };
    }).filter(function (f) {
      return f.airline || f.price > 0;
    });
    return { label: s.label, o: s.o, d: s.d, date: s.date, retDate: s.retDate || '', flights: flights, insights: null, gfUrl: '' };
  });

  const res = {
    ok: true,
    engine: 'gemini',
    model: g.model,
    fromCache: false,
    mode: q.mode,
    legs: legs,
    confidence: String(obj.confidence || ''),
    note: String(obj.note || '').slice(0, 200),
    sources: g.sources || []
  };
  cachePut_(ck, res, GEMINI_CACHE_TTL_SEC);
  return res;
}

function normalizeGeminiModel_(model) {
  const m = String(model || '').trim();
  if (!m) return '';
  if (m === 'gemini-2.5-flash' || m === 'gemini-2.0-flash') return 'gemini-3.5-flash-lite';
  if (m === 'gemini-3.5-flash') return 'gemini-3.6-flash';
  return m;
}

function getGeminiModelCandidates_() {
  const list = [];
  const custom = normalizeGeminiModel_(prop_('GEMINI_MODEL'));
  if (custom) list.push(custom);
  DEFAULT_GEMINI_MODELS.forEach(function (m) { if (list.indexOf(m) < 0) list.push(m); });
  return list;
}

function buildThinkingConfig_(model) {
  const m = String(model || '').toLowerCase();
  if (/^gemini-(3\.5-flash-lite|3\.1-flash-lite|3\.6-flash|3\.5-flash|3-flash)/.test(m)) return { thinkingLevel: 'minimal' };
  if (/^gemini-(3\.8-flash|4-)/.test(m)) return { thinkingLevel: 'low' };
  return null;
}

function callGemini_(parts, options) {
  const apiKey = prop_('GEMINI_API_KEY');
  if (!apiKey) return { ok: false, needKey: true, error: '尚未設定 GEMINI_API_KEY' };
  const useSearch = Boolean(options && options.useSearch);
  const models = getGeminiModelCandidates_();
  let lastErr = '無法連線至 Gemini API';

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
    const genCfg = {};
    const th = buildThinkingConfig_(model);
    if (th) genCfg.thinkingConfig = th;
    const req = { contents: [{ parts: parts }] };
    if (useSearch) req.tools = [{ google_search: {} }];
    if (Object.keys(genCfg).length) req.generationConfig = genCfg;

    const a = fetchGeminiOnce_(url, apiKey, req);
    if (a.ok) { a.model = model; return a; }
    lastErr = a.error;
    // 刻意不降級成「無 google_search」：未連網的模型票價一定過期或為幻覺數字。
    // 401 金鑰無效 / 402 預付餘額不足 / 403 權限：立即停止，避免連續呼叫更貴的備援模型
    if (a.code === 401 || a.code === 402 || a.code === 403) break;
  }
  return { ok: false, error: lastErr };
}

function fetchGeminiOnce_(url, apiKey, payloadObj) {
  try {
    const resp = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': apiKey },
      payload: JSON.stringify(payloadObj),
      muteHttpExceptions: true
    });
    const code = resp.getResponseCode();
    let json = {};
    try { json = JSON.parse(resp.getContentText() || '{}'); } catch (_) {}
    if (code !== 200) {
      const msg = (json.error && json.error.message) ? json.error.message : ('HTTP ' + code);
      if (code === 402) {
        return { ok: false, code: code, error: 'Gemini 預付餘額不足 (402)：請至 Google AI Studio Billing 確認 Prepay 餘額 > 0。' };
      }
      return { ok: false, code: code, error: 'Gemini API 錯誤 (' + code + ')：' + msg };
    }
    const cand = (json.candidates && json.candidates[0]) || {};
    const outParts = (cand.content && cand.content.parts) || [];
    const text = outParts.filter(function (x) { return !x.thought; }).map(function (x) { return x.text || ''; }).join('\n').trim();
    const chunks = (cand.groundingMetadata && cand.groundingMetadata.groundingChunks) || [];
    const sources = [];
    const seen = {};
    for (let i = 0; i < chunks.length && sources.length < 5; i++) {
      const web = chunks[i] && chunks[i].web;
      if (web && web.uri && !seen[web.uri]) {
        seen[web.uri] = true;
        sources.push({ title: web.title || '參考來源', uri: web.uri });
      }
    }
    return { ok: true, code: 200, text: text, sources: sources };
  } catch (err) {
    return { ok: false, code: 0, error: '連線失敗：' + String(err) };
  }
}

function handleTestEngines_() {
  const out = { ok: true, gemini: null, serp: null, meta: getMeta_() };
  if (prop_('GEMINI_API_KEY')) {
    const g = callGemini_([{ text: '只回覆兩個字：OK' }], { useSearch: false });
    out.gemini = g.ok ? { ok: true, model: g.model, reply: String(g.text || '').slice(0, 20) } : { ok: false, error: g.error };
  }
  out.serp = fetchSerpAccount_();
  return out;
}

/* ==================== 定期自動巡檢 (Explore + Calendar) ==================== */

function addDaysIso_(iso, delta) {
  const parts = String(iso || '').split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + delta));
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}

function parseRoute_(routeStr) {
  const parts = String(routeStr || '').toUpperCase().split(/→|->|-|\s+/).filter(Boolean);
  return { o: parts[0] || '', d: parts[1] || '' };
}

function parseStayInfo_(stayPattern) {
  const s = String(stayPattern || '');
  const mDays = s.match(/(\d+)\s*天/);
  const days = mDays ? Math.max(2, Math.min(30, Number(mDays[1]))) : 8;
  const dowMap = { '日': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6 };
  const mDow = s.match(/週([日一二三四五六])去/);
  const dow = mDow ? dowMap[mDow[1]] : 4;
  return { days: days, dow: dow };
}

function getWatchPairs_(w) {
  const ym = String(w.targetMonth || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(ym)) return [];
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  const info = parseStayInfo_(w.stayPattern);
  const flex = /跨月/.test(w.flexNote || '');

  const startMonth = new Date(Date.UTC(y, m - 1, 1));
  const endMonth = new Date(Date.UTC(y, m, 0));
  const scanStart = flex ? new Date(startMonth.getTime() - 7 * 86400000) : startMonth;
  const scanEnd = flex ? new Date(endMonth.getTime() + 5 * 86400000) : endMonth;
  const today = todayStr_();

  const pairs = [];
  for (let cur = new Date(scanStart.getTime()); cur <= scanEnd; cur = new Date(cur.getTime() + 86400000)) {
    if (cur.getUTCDay() !== info.dow) continue;
    const dep = cur.getUTCFullYear() + '-' + ('0' + (cur.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + cur.getUTCDate()).slice(-2);
    if (dep <= today) continue;
    pairs.push({ dep: dep, ret: addDaysIso_(dep, info.days - 1) });
  }
  return pairs;
}

function getAutoSerpCeiling_() {
  const limit = Number(prop_('SERPAPI_MONTHLY_LIMIT')) || DEFAULT_SERP_MONTHLY_LIMIT;
  return Math.max(0, limit - getAutoSerpReserve_());
}

function serpAutoCanSpend_(need) {
  return counterGet_(serpMonthKey_()) + (need || 1) <= getAutoSerpCeiling_();
}

function fetchSerpRaw_(params) {
  const key = prop_('SERPAPI_KEY');
  if (!key) return { ok: false, error: '尚未設定 SERPAPI_KEY' };
  const qs = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
  try {
    const resp = UrlFetchApp.fetch('https://serpapi.com/search.json?' + qs + '&api_key=' + encodeURIComponent(key), { muteHttpExceptions: true });
    counterAdd_(serpMonthKey_(), 1);
    const code = resp.getResponseCode();
    const json = JSON.parse(resp.getContentText() || '{}');
    if (code !== 200 && !json.error) json.error = 'HTTP ' + code;
    if (json.error && !/hasn't returned any results/i.test(json.error)) {
      return { ok: false, error: String(json.error) };
    }
    return { ok: true, json: json };
  } catch (err) {
    return { ok: false, error: '連線失敗：' + String(err) };
  }
}

function scanExploreSnapshots_(ss, stats) {
  const sh = ss.getSheetByName(SHEET_SNAPSHOTS);
  if (!sh) return;

  const targets = readTargets_(ss);
  const enabledMap = {};
  targets.forEach(function (t) {
    if (t.enabled) enabledMap[t.code] = t;
  });

  const today = todayStr_();
  const nowStr = nowStr_();
  const bestMap = {};

  const exploreQueries = [
    { o: 'TPE', dur: '2' }, // 1 週左右
    { o: 'TPE', dur: '1' }, // 週末／短天數
    { o: 'RMQ', dur: '2' },
    { o: 'RMQ', dur: '1' }
  ];

  for (let i = 0; i < exploreQueries.length; i++) {
    const q = exploreQueries[i];
    if (!serpAutoCanSpend_(1)) {
      stats.notes.push('SerpApi 自動巡檢保留額度已滿（保留 ' + getAutoSerpReserve_() + ' 次給手動查價），中止探索掃描');
      break;
    }
    const res = fetchSerpRaw_({
      engine: 'google_travel_explore',
      departure_id: q.o,
      arrival_area_id: JAPAN_KGMID,
      stops: '1',
      travel_duration: q.dur,
      month: '0',
      currency: 'TWD',
      gl: 'tw',
      hl: 'zh-TW',
      adults: '1'
    });
    if (!res.ok) {
      stats.notes.push('Explore(' + q.o + ') 失敗：' + res.error);
      continue;
    }
    const dests = res.json.destinations || [];
    dests.forEach(function (d) {
      const code = String((d.destination_airport && d.destination_airport.code) || '').toUpperCase();
      const tgt = enabledMap[code];
      if (!tgt) return;
      const price = Math.round(Number(d.flight_price) || 0);
      const stops = d.number_of_stops != null ? Number(d.number_of_stops) : 9;
      const dep = normDate_('', d.start_date);
      const ret = normDate_('', d.end_date);
      if (price <= 0 || stops !== 0 || !isDate_(dep) || !isDate_(ret) || dep < today || ret <= dep) return;

      const bk = q.o + '|' + code;
      if (!bestMap[bk] || price < bestMap[bk].price) {
        bestMap[bk] = {
          origin: q.o,
          dest: code,
          destName: tgt.name,
          dep: dep,
          ret: ret,
          airline: String(d.airline || 'Multiple airlines').trim().slice(0, 80),
          price: price
        };
      }
    });
  }

  const existingKeys = {};
  readSnapshots_(ss).forEach(function (s) {
    if (String(s.checkedAt || '').slice(0, 10) === today) {
      existingKeys[s.origin + '|' + s.dest + '|' + s.tripType + '|' + s.depDate + '|' + s.retDate + '|' + Math.round(s.price)] = true;
    }
  });

  const rowsAJ = [];
  const rowsMO = [];
  Object.keys(bestMap).sort().forEach(function (k) {
    const it = bestMap[k];
    const sig = it.origin + '|' + it.dest + '|來回|' + it.dep + '|' + it.ret + '|' + it.price;
    if (existingKeys[sig]) return;
    const depObj = Utilities.parseDate(it.dep, TIMEZONE, 'yyyy-MM-dd');
    const retObj = Utilities.parseDate(it.ret, TIMEZONE, 'yyyy-MM-dd');
    const stay = daysBetween_(it.dep, it.ret);
    const carrierType = LCC_RE.test(it.airline) ? '廉航' : '傳航';
    rowsAJ.push([it.origin, it.dest, it.destName, '來回', depObj, retObj, stay, '直飛', it.airline, it.price]);
    rowsMO.push([nowStr, 'Google Flights (自動巡檢)', carrierType]);
  });

  if (rowsAJ.length) {
    const startRow = lastDataRow_(sh, 1) + 1;
    sh.getRange(startRow, 1, rowsAJ.length, 10).setValues(rowsAJ);
    sh.getRange(startRow, 13, rowsMO.length, 3).setValues(rowsMO);
    writeSnapshotFormulas_(sh, startRow, startRow + rowsAJ.length - 1);
    if (startRow > 2) {
      sh.getRange(2, 1, 1, 17).copyFormatToRange(sh, 1, 17, startRow, startRow + rowsAJ.length - 1);
    }
    PropertiesService.getScriptProperties().setProperty(PROP_SNAP_ROWS, String(startRow + rowsAJ.length - 1));
    stats.snapAdded += rowsAJ.length;
  }
}

function scanWatchlistItems_(ss, stats) {
  const sh = ss.getSheetByName(SHEET_WATCHLIST);
  if (!sh) return;
  const list = readWatchlist_(ss);
  const today = todayStr_();
  const nowStr = nowStr_();

  for (let i = 0; i < list.length; i++) {
    const w = list[i];
    if (w.status === '暫停') continue;
    const pairs = getWatchPairs_(w);
    if (!pairs.length) continue;

    if (daysBetween_(today, pairs[0].dep) > WATCH_HORIZON_DAYS && w.bestPrice <= 0) {
      stats.notes.push(w.name + '：距出發逾 ' + WATCH_HORIZON_DAYS + ' 天，暫不查詢以省額度');
      continue;
    }

    const out = parseRoute_(w.outboundRoute);
    const ret = parseRoute_(w.returnRoute);
    if (!isIata_(out.o) || !isIata_(out.d) || !isIata_(ret.o) || !isIata_(ret.d)) continue;

    const isOpenJaw = out.o !== ret.d || out.d !== ret.o;
    const shortFmt = function (iso) { return iso.slice(5).replace('-', '/'); };

    if (isOpenJaw) {
      if (!serpAutoCanSpend_(2)) {
        stats.notes.push(w.name + '：SerpApi 自動保留額度不足 2 次，略過');
        break;
      }
      const outCal = fetchSerpRaw_({
        engine: 'google_flights_calendar',
        departure_id: out.o,
        arrival_id: out.d,
        type: '2',
        date_range_start: pairs[0].dep,
        date_range_end: pairs[pairs.length - 1].dep,
        stops: '1',
        currency: 'TWD',
        gl: 'tw',
        hl: 'zh-TW',
        adults: '1'
      });
      const retCal = fetchSerpRaw_({
        engine: 'google_flights_calendar',
        departure_id: ret.o,
        arrival_id: ret.d,
        type: '2',
        date_range_start: pairs[0].ret,
        date_range_end: pairs[pairs.length - 1].ret,
        stops: '1',
        currency: 'TWD',
        gl: 'tw',
        hl: 'zh-TW',
        adults: '1'
      });
      if (!outCal.ok || !retCal.ok) {
        stats.notes.push(w.name + ' 日曆查詢失敗：' + (outCal.error || retCal.error));
        continue;
      }

      const outMap = {};
      (outCal.json.prices || []).forEach(function (x) {
        if (x.outbound_date && Number(x.price) > 0) outMap[x.outbound_date] = Math.round(Number(x.price));
      });
      const retMap = {};
      (retCal.json.prices || []).forEach(function (x) {
        if (x.outbound_date && Number(x.price) > 0) retMap[x.outbound_date] = Math.round(Number(x.price));
      });

      const scored = [];
      pairs.forEach(function (p) {
        const op = outMap[p.dep] || 0;
        const rp = retMap[p.ret] || 0;
        if (op > 0 && rp > 0) scored.push({ dep: p.dep, ret: p.ret, outP: op, retP: rp, total: op + rp });
      });
      if (!scored.length) {
        stats.notes.push(w.name + '：尚無直飛組合票價');
        continue;
      }

      scored.sort(function (a, b) { return a.total - b.total; });
      const best = scored[0];
      const ties = scored.filter(function (x, idx) { return idx > 0 && x.total === best.total; }).slice(0, 2);
      const tieStr = ties.length
        ? (' (另 ' + ties.map(function (t) { return shortFmt(t.dep) + '→' + shortFmt(t.ret); }).join('、') + ' 同價)')
        : '';
      let bestDates = best.dep + ' → ' + best.ret + tieStr;
      let finalPrice = best.total;
      let detail = '';

      if (best.total === w.bestPrice && w.bestDates.indexOf(best.dep + ' → ' + best.ret) === 0 && w.airlineDetail.indexOf('去:') === 0) {
        detail = w.airlineDetail;
      } else if (serpAutoCanSpend_(2)) {
        const gf = searchSerp_({
          mode: 'openjaw',
          o1: out.o, d1: out.d, dep: best.dep,
          d2: ret.o, o2: ret.d, ret: best.ret,
          nonstop: true
        }, false);
        if (gf.ok && gf.legs && gf.legs.length === 2) {
          const oFl = (gf.legs[0].flights || []).filter(function (f) { return f.price > 0; })[0];
          const rFl = (gf.legs[1].flights || []).filter(function (f) { return f.price > 0; })[0];
          if (oFl && rFl) {
            finalPrice = oFl.price + rFl.price;
            detail = '去:' + oFl.airline + fmtMoney_(oFl.price) + ' + 回:' + rFl.airline + fmtMoney_(rFl.price) + ' (直飛單程組合・自動巡檢)';
            bestDates = best.dep + ' → ' + best.ret + (finalPrice === best.total ? tieStr : '');
          }
        }
      }
      if (!detail) {
        detail = '去:' + fmtMoney_(best.outP) + ' + 回:' + fmtMoney_(best.retP) + ' (Google Flights 日曆組合)';
      }

      sh.getRange(w.rowIndex, 9, 1, 4).setValues([[finalPrice, bestDates, detail, nowStr]]);
      stats.watchUpdated++;
    } else {
      if (!serpAutoCanSpend_(1)) {
        stats.notes.push(w.name + '：SerpApi 自動保留額度不足 1 次，略過');
        break;
      }
      const info = parseStayInfo_(w.stayPattern);
      const rtCal = fetchSerpRaw_({
        engine: 'google_flights_calendar',
        departure_id: out.o,
        arrival_id: out.d,
        type: '1',
        date_range_start: pairs[0].dep,
        date_range_end: pairs[pairs.length - 1].dep,
        round_trip_days: String(info.days - 1),
        stops: '1',
        currency: 'TWD',
        gl: 'tw',
        hl: 'zh-TW',
        adults: '1'
      });
      if (!rtCal.ok) {
        stats.notes.push(w.name + ' 來回日曆查詢失敗：' + rtCal.error);
        continue;
      }

      const rtMap = {};
      (rtCal.json.prices || []).forEach(function (x) {
        if (x.outbound_date && Number(x.price) > 0) rtMap[x.outbound_date] = Math.round(Number(x.price));
      });

      const scored = [];
      pairs.forEach(function (p) {
        const tp = rtMap[p.dep] || 0;
        if (tp > 0) scored.push({ dep: p.dep, ret: p.ret, total: tp });
      });
      if (!scored.length) {
        stats.notes.push(w.name + '：尚無直飛來回票價');
        continue;
      }

      scored.sort(function (a, b) { return a.total - b.total; });
      const best = scored[0];
      const ties = scored.filter(function (x, idx) { return idx > 0 && x.total === best.total; }).slice(0, 2);
      const tieStr = ties.length
        ? (' (另 ' + ties.map(function (t) { return shortFmt(t.dep) + '→' + shortFmt(t.ret); }).join('、') + ' 同價)')
        : '';
      const bestDates = best.dep + ' → ' + best.ret + tieStr;
      let finalPrice = best.total;
      let detail = '';

      if (best.total === w.bestPrice && w.bestDates.indexOf(best.dep + ' → ' + best.ret) === 0 && w.airlineDetail) {
        detail = w.airlineDetail;
      } else if (serpAutoCanSpend_(1)) {
        const gf = searchSerp_({
          mode: 'roundtrip',
          o1: out.o, d1: out.d, dep: best.dep,
          d2: out.d, o2: out.o, ret: best.ret,
          nonstop: true
        }, false);
        if (gf.ok && gf.legs && gf.legs[0]) {
          const fl = (gf.legs[0].flights || []).filter(function (f) { return f.price > 0; })[0];
          if (fl) {
            finalPrice = fl.price;
            detail = fl.airline + ' ' + fmtMoney_(fl.price) + ' (直飛來回・自動巡檢)';
          }
        }
      }
      if (!detail) {
        detail = 'Google Flights 直飛日曆組合 ' + fmtMoney_(finalPrice);
      }

      sh.getRange(w.rowIndex, 9, 1, 4).setValues([[finalPrice, bestDates, detail, nowStr]]);
      stats.watchUpdated++;
    }
  }
}

function handleRunScheduledScan_() {
  if (!prop_('SERPAPI_KEY')) {
    return { ok: false, error: '尚未設定 SERPAPI_KEY，無法執行自動巡檢' };
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return { ok: false, error: '試算表忙碌中，請稍後再試' };
  }
  HOLDING_SCRIPT_LOCK_ = true;
  try {
    if (!prop_(PROP_REPAIR_DONE)) repairSheets_();
    const ss = getSpreadsheet_();
    const serpBefore = counterGet_(serpMonthKey_());
    const stats = { snapAdded: 0, watchUpdated: 0, notes: [] };

    scanExploreSnapshots_(ss, stats);
    scanWatchlistItems_(ss, stats);

    SpreadsheetApp.flush();
    clearDataCache_();

    const serpCalls = counterGet_(serpMonthKey_()) - serpBefore;
    const summary = {
      at: nowStr_(),
      ok: true,
      serpCalls: serpCalls,
      snapAdded: stats.snapAdded,
      watchUpdated: stats.watchUpdated,
      notes: stats.notes
    };
    PropertiesService.getScriptProperties().setProperty(PROP_LAST_SCAN, JSON.stringify(summary));

    const radarData = buildRadarData_();
    const discordResult = pushDiscordDeals_(radarData, summary, false);
    const msg = '自動巡檢完成：新增快照 ' + stats.snapAdded + ' 筆、更新追蹤 ' + stats.watchUpdated + ' 筆（消耗 SerpApi ' + serpCalls + ' 次）' +
      (discordResult.sent ? '｜已推播 ' + discordResult.dealCount + ' 筆低價到 Discord' : '');
    return { ok: true, summary: summary, discord: discordResult, message: msg, data: radarData, meta: getMeta_() };
  } catch (err) {
    return { ok: false, error: '自動巡檢失敗：' + String(err), meta: getMeta_() };
  } finally {
    HOLDING_SCRIPT_LOCK_ = false;
    lock.releaseLock();
  }
}

/**
 * 若有在指令碼屬性設定 DISCORD_WEBHOOK_URL，掃到低於目標價的機票或追蹤行程時自動推播至 Discord 頻道
 */
function pushDiscordDeals_(radarData, summary, forceNotify) {
  const webhookUrl = String(prop_('DISCORD_WEBHOOK_URL') || '').trim();
  if (!webhookUrl) return { sent: false, reason: 'DISCORD_WEBHOOK_URL 未設定' };

  const todayStr = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  const snapshots = (radarData && radarData.snapshots) || [];
  const watchlist = (radarData && radarData.watchlist) || [];

  const deals = snapshots
    .filter(function (s) {
      return s.belowTarget && (!s.depDate || s.depDate >= todayStr);
    })
    .sort(function (a, b) {
      return (a.netPrice || a.price) - (b.netPrice || b.price);
    });

  const seen = {};
  const uniqueDeals = [];
  for (let i = 0; i < deals.length; i++) {
    const s = deals[i];
    const sig = s.origin + '-' + s.dest + '-' + s.depDate + '-' + s.retDate;
    if (seen[sig]) continue;
    seen[sig] = true;
    uniqueDeals.push(s);
    if (uniqueDeals.length >= 6) break;
  }

  const watchHits = watchlist.filter(function (w) {
    return w.status !== '已購買' && w.status !== '暫停' && w.bestPrice > 0 && w.targetTotal > 0 && w.bestPrice <= w.targetTotal;
  });

  const totalDeals = uniqueDeals.length + watchHits.length;
  if (totalDeals === 0 && !forceNotify) {
    return { sent: false, dealCount: 0, reason: '無達標低價，略過推播' };
  }

  const fields = [];
  for (let i = 0; i < watchHits.length; i++) {
    const w = watchHits[i];
    fields.push({
      name: '🎯 重點追蹤達標｜' + w.name + '（' + (w.targetMonth || '') + '）',
      value: '💰 目前最低 **' + fmtMoney_(w.bestPrice) + '**（目標 ' + fmtMoney_(w.targetTotal) + '）\n📅 ' + (w.bestDates || '詳見雷達'),
      inline: false
    });
  }
  for (let i = 0; i < uniqueDeals.length; i++) {
    const s = uniqueDeals[i];
    const dateRange = s.retDate ? (s.depDate + ' → ' + s.retDate) : (s.depDate || '待定');
    fields.push({
      name: '🔥 ' + s.origin + ' → ' + (s.destName || s.dest) + ' (' + s.dest + ')｜' + fmtMoney_(s.price),
      value: '📅 ' + dateRange + '｜' + (s.airline || '多航司') + (s.target > 0 ? '（目標 ' + fmtMoney_(s.target) + '）' : ''),
      inline: false
    });
  }

  if (fields.length === 0) {
    fields.push({
      name: '✅ Webhook 連線測試成功',
      value: '目前還沒有低於目標價的航班，等下次巡檢掃到甜甜價時小愛會立刻通知你喔！',
      inline: false
    });
  }

  const payload = {
    username: '小愛・日旅低價雷達',
    avatar_url: 'https://c26165756.github.io/my-apps/xiaoai/xiaoai_cheer.png',
    embeds: [{
      color: totalDeals > 0 ? 0x2ecc71 : 0xff7eb6,
      title: totalDeals > 0
        ? '✈️ 叮咚！小愛雷達掃到 ' + totalDeals + ' 筆低於目標價機票！'
        : '✈️ 小愛機票雷達 Discord 推播測試',
      url: APP_URL,
      description: summary
        ? '本次自動巡檢新增快照 ' + (summary.snapAdded || 0) + ' 筆、更新追蹤 ' + (summary.watchUpdated || 0) + ' 筆。\n👉 [打開日旅低價雷達 App](' + APP_URL + ')'
        : '👉 [打開日旅低價雷達 App](' + APP_URL + ')',
      fields: fields,
      footer: { text: '掃描時間：' + nowStr_() }
    }]
  };

  try {
    const resp = UrlFetchApp.fetch(webhookUrl, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    const code = resp.getResponseCode();
    return { sent: code >= 200 && code < 300, status: code, dealCount: totalDeals };
  } catch (err) {
    return { sent: false, error: String(err), dealCount: totalDeals };
  }
}

/** 在 Apps Script 編輯器測試 Discord Webhook 推播 */
function testDiscordWebhook() {
  const res = pushDiscordDeals_(buildRadarData_(), null, true);
  Logger.log(JSON.stringify(res));
}

/** 在 Apps Script 編輯器測試 Gemini 與 SerpApi 連線 */
function testEngines() {
  Logger.log(JSON.stringify(handleTestEngines_()));
}

/** 定期自動巡檢進入點：在 Apps Script「觸發條件」設定每週一、週四 09:00–10:00 執行 */
function runScheduledScan() {
  const res = handleRunScheduledScan_();
  Logger.log(JSON.stringify(res.summary || res));
}


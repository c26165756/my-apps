/**
 * 昕 × 小愛・台日制縣地圖 — Google Apps Script JSON API + 試算表維護後端 (v3.1)
 * 前端：https://c26165756.github.io/my-apps/twjp-map/
 * 對應試算表：「昕×小愛 台日制縣地圖紀錄表」
 *
 * 工作表結構：
 *   - 日本制縣 (A:M)：代碼 / 區域 / 都道府縣 / 制縣等級 / 等級名稱(公式) / 造訪次數 / 最近日期 / 同行夥伴 / 一句話備註 / 詳細足跡JSON / 最後更新 / 想去星標(Checkbox) / 主題標籤
 *   - 台灣制縣 (A:M)：代碼 / 區域 / 縣市 / 制縣等級 / 等級名稱(公式) / 造訪次數 / 最近日期 / 同行夥伴 / 一句話備註 / 詳細足跡JSON / 最後更新 / 想去星標(Checkbox) / 主題標籤
 *   - 旅程倒數 (A:H)：編號 / 活動名稱 / 目標日期 / 圖示 / 類別 / 備註 / 剩餘天數(公式) / 綁定縣市
 *   - 統計總覽：自動統計總覽＋主題標籤統計
 *   - 系統狀態 (A:D)：鍵名 / 數值JSON / 最後更新 / 說明（存放 achievements 等系統狀態）
 *
 * ───────────── 部署與升級步驟 ─────────────
 * 1. 打開試算表 → 擴充功能 → Apps Script，以本檔案內容整份覆蓋 Code.gs 並儲存。
 * 2. 專案設定 → 指令碼屬性，確認已設定 `ACCESS_KEY`（專屬暗號）。
 * 3. 部署 → 管理部署作業 → 編輯（鉛筆）→ 版本選「新版本」→ 部署（網址維持不變）。
 * 4. 回到試算表或網頁點「🔧 一鍵優化試算表公式與欄位」（首次讀取時亦會自動無損優化一次）。
 */

var SPREADSHEET_ID = '1GslHy2JhafnJnQ_WTjwb0XWV7tsL9S9IuHnsNyWhFrg';
var API_VERSION = '3.1';
var TIMEZONE = 'Asia/Taipei';

var SHEET_JP = '日本制縣';
var SHEET_TW = '台灣制縣';
var SHEET_OVERVIEW = '統計總覽';
var SHEET_COUNTDOWN = '旅程倒數';
var SHEET_STATE = '系統狀態';
var REGION_SHEETS = [SHEET_JP, SHEET_TW];

var CACHE_KEY_DATA = 'twjp_map_data_v3';
var DATA_CACHE_TTL_SEC = 60;
var PROP_OPTIMIZE_V3_DONE = 'TWJP_OPTIMIZE_V3_1_DONE';

var VALID_TAGS = [
  '🎤 演唱會',
  '🥩 燒肉美食',
  '🥾 登山步道',
  '♨️ 溫泉',
  '🚗 自駕',
  '🎒 獨旅',
  '📷 觀光散策',
  '🏝️ 離島探索'
];

var TAG_DESCRIPTIONS = {
  '🎤 演唱會': '現場 Live 演出、巡迴演唱會與應援回憶',
  '🥩 燒肉美食': '在地燒肉、特色餐廳與美食巡禮',
  '🥾 登山步道': '山林步道、自然健行與展望風景',
  '♨️ 溫泉': '湯屋泡湯、溫泉街與療癒旅宿',
  '🚗 自駕': '租車公路旅行與自由兜風路線',
  '🎒 獨旅': '一個人的輕裝冒險與漫步時光',
  '📷 觀光散策': '城市街景、古蹟散策與經典地標',
  '🏝️ 離島探索': '跨海跳島、海風吹拂與離島記憶'
};

/* ==================== 基礎工具與驗證 ==================== */

function getSpreadsheet_() {
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active && (!SPREADSHEET_ID || active.getId() === SPREADSHEET_ID)) {
      return active;
    }
  } catch (err) {}
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function prop_(name) {
  try {
    return String(PropertiesService.getScriptProperties().getProperty(name) || '').trim();
  } catch (err) {
    return '';
  }
}

function getAccessKey_() {
  return prop_('ACCESS_KEY') || prop_('SECRET_KEY') || prop_('AUTH_KEY');
}

function checkAuth_(providedKey) {
  var expected = getAccessKey_();
  if (!expected) {
    return {
      ok: false,
      code: 'AUTH_FAILED',
      setupNeeded: true,
      error: '後端尚未設定 ACCESS_KEY，請至 Apps Script「專案設定 → 指令碼屬性」新增 ACCESS_KEY。'
    };
  }
  if (String(providedKey || '').trim() !== expected) {
    return {
      ok: false,
      code: 'AUTH_FAILED',
      error: '暗號錯誤，請重新輸入！'
    };
  }
  return null;
}

function nowStr_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd HH:mm');
}

function clearDataCache_() {
  try {
    CacheService.getScriptCache().remove(CACHE_KEY_DATA);
  } catch (err) {}
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, error: '試算表目前忙碌中，請稍後再試一次。' };
  }
  try {
    var res = fn();
    clearDataCache_();
    return res;
  } finally {
    lock.releaseLock();
  }
}

/* ==================== 日期、標籤與狀態正規化 ==================== */

function formatDateCell_(val, dispVal) {
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd');
  }
  var s = String(dispVal != null ? dispVal : (val != null ? val : '')).trim();
  if (!s) return '';
  var m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m) {
    return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  }
  return s;
}

function normalizeTagList_(input) {
  if (!input) return [];
  var arr = Array.isArray(input) ? input : String(input).split(/[,，、|]+/);
  var seen = {};
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var s = String(arr[i] || '').trim();
    if (!s) continue;
    var matched = null;
    if (s.indexOf('唱會') !== -1) {
      matched = '🎤 演唱會';
    } else {
      for (var j = 0; j < VALID_TAGS.length; j++) {
        var vt = VALID_TAGS[j];
        var shortLabel = vt.split(' ').slice(1).join(' ');
        if (s === vt || s === shortLabel || (shortLabel && s.indexOf(shortLabel) !== -1)) {
          matched = vt;
          break;
        }
      }
    }
    if (matched && !seen[matched]) {
      seen[matched] = true;
      out.push(matched);
    }
  }
  return out;
}

function mergeTags_(logs, colMTags) {
  var combined = [];
  if (Array.isArray(logs)) {
    for (var i = 0; i < logs.length; i++) {
      var lt = normalizeTagList_(logs[i] && logs[i].tags);
      for (var k = 0; k < lt.length; k++) combined.push(lt[k]);
    }
  }
  var mt = normalizeTagList_(colMTags);
  for (var m = 0; m < mt.length; m++) combined.push(mt[m]);

  var dedup = normalizeTagList_(combined);
  var ordered = [];
  for (var v = 0; v < VALID_TAGS.length; v++) {
    if (dedup.indexOf(VALID_TAGS[v]) !== -1) ordered.push(VALID_TAGS[v]);
  }
  return ordered;
}

function normalizeAchievements_(raw) {
  var obj = raw && typeof raw === 'object' ? raw : {};
  var unlockedAt = {};
  if (obj.unlockedAt && typeof obj.unlockedAt === 'object') {
    var keys = Object.keys(obj.unlockedAt);
    for (var i = 0; i < keys.length; i++) {
      var k = String(keys[i] || '').trim();
      var v = String(obj.unlockedAt[k] || '').trim();
      if (k && v) unlockedAt[k] = v;
    }
  }
  return {
    initialized: Boolean(obj.initialized),
    unlockedAt: unlockedAt,
    dreamUnlocks: Math.max(0, Number(obj.dreamUnlocks) || 0),
    xiaoaiTaps: Math.max(0, Number(obj.xiaoaiTaps) || 0),
    midnightVisit: Boolean(obj.midnightVisit)
  };
}

function mergeAchievements_(existingRaw, incomingRaw) {
  var a = normalizeAchievements_(existingRaw);
  var b = normalizeAchievements_(incomingRaw);
  var mergedDates = {};
  var allIds = Object.keys(a.unlockedAt).concat(Object.keys(b.unlockedAt));
  for (var i = 0; i < allIds.length; i++) {
    var id = allIds[i];
    var da = a.unlockedAt[id] || '';
    var db = b.unlockedAt[id] || '';
    if (da && db) {
      mergedDates[id] = da <= db ? da : db;
    } else {
      mergedDates[id] = da || db;
    }
  }
  return {
    initialized: a.initialized || b.initialized,
    unlockedAt: mergedDates,
    dreamUnlocks: Math.max(a.dreamUnlocks, b.dreamUnlocks),
    xiaoaiTaps: Math.max(a.xiaoaiTaps, b.xiaoaiTaps),
    midnightVisit: a.midnightVisit || b.midnightVisit
  };
}

/* ==================== HTTP 入口 ==================== */

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var providedKey = params.key || params.accessKey || '';
    var authErr = checkAuth_(providedKey);
    if (authErr) return jsonResponse_(authErr);

    maintainSheets_();

    var force = params.nocache === '1' || params.force === '1';
    if (!force) {
      try {
        var cached = CacheService.getScriptCache().get(CACHE_KEY_DATA);
        if (cached) {
          var parsed = JSON.parse(cached);
          parsed.fromCache = true;
          return jsonResponse_(parsed);
        }
      } catch (err) {}
    }

    var ss = getSpreadsheet_();
    var payload = buildMapPayload_(ss);
    try {
      var jsonStr = JSON.stringify(payload);
      if (jsonStr.length < 95000) {
        CacheService.getScriptCache().put(CACHE_KEY_DATA, jsonStr, DATA_CACHE_TTL_SEC);
      }
    } catch (err) {}

    return jsonResponse_(payload);
  } catch (err) {
    return jsonResponse_({ ok: false, error: '讀取試算表失敗：' + String(err) });
  }
}

function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload;
    try {
      payload = JSON.parse(rawBody);
    } catch (parseErr) {
      return jsonResponse_({ ok: false, error: '請求格式非有效 JSON' });
    }

    var params = (e && e.parameter) || {};
    var providedKey = payload.accessKey || payload.key || params.key || '';
    var authErr = checkAuth_(providedKey);
    if (authErr) return jsonResponse_(authErr);

    var action = String(payload.action || 'saveAll').trim();
    var result = withLock_(function () {
      var ss = getSpreadsheet_();
      var nowStr = nowStr_();

      if (action === 'saveRegion' && payload.code && payload.region) {
        writeSingleRegion_(ss, payload.code, payload.region, nowStr);
        return { ok: true, apiVersion: API_VERSION, action: action, updatedAt: nowStr };
      }

      if (action === 'saveBatchRegions' && payload.batch && typeof payload.batch === 'object') {
        writeBatchRegions_(ss, payload.batch, nowStr);
        return { ok: true, apiVersion: API_VERSION, action: action, updatedAt: nowStr };
      }

      if (action === 'saveCountdowns') {
        writeCountdowns_(ss, payload.countdowns || []);
        return { ok: true, apiVersion: API_VERSION, action: action, updatedAt: nowStr };
      }

      if (action === 'saveAchievements' && payload.achievements) {
        var mergedAch = writeAchievementsState_(ss, payload.achievements, nowStr);
        return { ok: true, apiVersion: API_VERSION, action: action, updatedAt: nowStr, achievements: mergedAch };
      }

      if (action === 'repairSheets') {
        var report = repairAndOptimizeSheet_(ss);
        var full = buildMapPayload_(ss);
        full.report = report;
        full.action = action;
        return full;
      }

      if (payload.regions && typeof payload.regions === 'object') {
        writeAllRegions_(ss, payload.regions, nowStr);
      }
      if (Array.isArray(payload.countdowns)) {
        writeCountdowns_(ss, payload.countdowns);
      }
      if (payload.achievements && typeof payload.achievements === 'object') {
        writeAchievementsState_(ss, payload.achievements, nowStr);
      }
      return { ok: true, apiVersion: API_VERSION, action: action, updatedAt: nowStr };
    });

    return jsonResponse_(result);
  } catch (err) {
    return jsonResponse_({ ok: false, error: '寫入試算表失敗：' + String(err) });
  }
}

/* ==================== 資料讀取 ==================== */

function buildMapPayload_(ss) {
  return {
    ok: true,
    apiVersion: API_VERSION,
    syncedAt: nowStr_(),
    regions: readRegions_(ss),
    countdowns: readCountdowns_(ss),
    achievements: readAchievementsState_(ss)
  };
}

function readRegions_(ss) {
  var regions = {};
  REGION_SHEETS.forEach(function (sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return;

    var range = sheet.getRange(2, 1, lastRow - 1, 13);
    var values = range.getValues();
    var displays = range.getDisplayValues();

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var disp = displays[i];
      var code = String(disp[0] || row[0] || '').trim();
      if (!code) continue;

      var level = Number(row[3]) || 0;
      var visits = Number(row[5]) || 0;
      var lastDate = String(disp[6] || '').trim();
      var companion = String(disp[7] || '').trim();
      var note = String(disp[8] || '').trim();
      var logsRaw = String(disp[9] || '').trim();
      var updatedAt = String(disp[10] || '').trim();
      var wish = row[11] === true || Number(row[11]) === 1 || String(disp[11]).toUpperCase() === 'TRUE';
      var colMTags = normalizeTagList_(disp[12]);

      var logs = [];
      if (logsRaw) {
        try {
          var parsed = JSON.parse(logsRaw);
          if (Array.isArray(parsed)) {
            logs = parsed.map(function (item, idx) {
              return {
                id: String((item && item.id) || ('sheet_' + code + '_' + idx)),
                date: String((item && item.date) || ''),
                companion: String((item && item.companion) || ''),
                note: String((item && item.note) || ''),
                tags: normalizeTagList_(item && item.tags)
              };
            });
          }
        } catch (err) {}
      }

      if (logs.length === 0 && (lastDate || companion || note)) {
        logs.push({
          id: 'sheet_' + code,
          date: lastDate,
          companion: companion,
          note: note,
          tags: colMTags
        });
      } else if (logs.length === 1 && logs[0].tags.length === 0 && colMTags.length > 0) {
        logs[0].tags = colMTags;
      }

      var mergedTags = mergeTags_(logs, colMTags);
      if (level > 0 || visits > 0 || wish || logs.length > 0 || mergedTags.length > 0) {
        regions[code] = {
          level: level,
          visits: visits,
          lastDate: lastDate,
          companion: companion,
          note: note,
          logs: logs,
          updatedAt: updatedAt,
          wish: wish,
          tags: mergedTags
        };
      }
    }
  });
  return regions;
}

function parsePlacesList_(input) {
  if (!input) return [];
  var arr = Array.isArray(input) ? input : String(input).split(/[,，、;\s]+/);
  var seen = {};
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var s = String(arr[i] || '').trim().toLowerCase();
    if (/^(tw|jp)-\d{2}$/.test(s) && !seen[s]) {
      seen[s] = true;
      out.push(s);
    }
  }
  return out;
}

function readCountdowns_(ss) {
  var countdowns = [];
  var cdSheet = ss.getSheetByName(SHEET_COUNTDOWN);
  if (!cdSheet || cdSheet.getLastRow() < 2) return countdowns;

  var numCols = cdSheet.getLastColumn() >= 8 ? 8 : 7;
  var range = cdSheet.getRange(2, 1, cdSheet.getLastRow() - 1, numCols);
  var values = range.getValues();
  var displays = range.getDisplayValues();
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var disp = displays[i];
    var id = String(disp[0] || row[0] || '').trim();
    var title = String(disp[1] || row[1] || '').trim();
    if (!title) continue;
    countdowns.push({
      id: id || ('cd_' + Utilities.getUuid().slice(0, 6)),
      title: title,
      date: formatDateCell_(row[2], disp[2]),
      icon: String(disp[3] || '✈️').trim(),
      category: String(disp[4] || '').trim(),
      note: String(disp[5] || '').trim(),
      places: numCols >= 8 ? parsePlacesList_(disp[7]) : []
    });
  }
  return countdowns;
}

function readAchievementsState_(ss) {
  var sheet = ss.getSheetByName(SHEET_STATE);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getDisplayValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === 'achievements') {
      var raw = String(values[i][1] || '').trim();
      if (!raw) return null;
      try {
        return normalizeAchievements_(JSON.parse(raw));
      } catch (err) {
        return null;
      }
    }
  }
  return null;
}

/* ==================== 資料寫入 ==================== */

function sanitizeRegionPayload_(rec) {
  var r = rec || {};
  var lv = Number(r.level) || 0;
  var visits = Number(r.visits) || 0;
  var rawLogs = Array.isArray(r.logs) ? r.logs : [];
  var logs = rawLogs.map(function (item, idx) {
    return {
      id: String((item && item.id) || ('trip_' + idx)),
      date: String((item && item.date) || ''),
      companion: String((item && item.companion) || ''),
      note: String((item && item.note) || ''),
      tags: normalizeTagList_(item && item.tags)
    };
  });
  var latest = logs.length > 0 ? logs[logs.length - 1] : null;
  var lastDate = r.lastDate !== undefined ? String(r.lastDate || '') : (latest ? latest.date : '');
  var companion = r.companion !== undefined ? String(r.companion || '') : (latest ? latest.companion : '');
  var note = r.note !== undefined ? String(r.note || '') : (latest ? latest.note : '');
  var wish = Boolean(r.wish);
  var mergedTags = mergeTags_(logs, r.tags);
  var tagsStr = mergedTags.join(', ');
  var active = lv > 0 || visits > 0 || wish || logs.length > 0 || mergedTags.length > 0;
  return {
    lv: lv,
    visits: visits,
    lastDate: lastDate,
    companion: companion,
    note: note,
    logs: logs,
    wish: wish,
    tagsStr: tagsStr,
    active: active
  };
}

function writeSingleRegion_(ss, code, rec, nowStr) {
  var sheetName = String(code).indexOf('tw-') === 0 ? SHEET_TW : SHEET_JP;
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  var codes = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
  for (var i = 0; i < codes.length; i++) {
    if (String(codes[i][0] || '').trim() === code) {
      var r = i + 2;
      var s = sanitizeRegionPayload_(rec);
      sheet.getRange(r, 7, 1, 1).setNumberFormat('@');
      sheet.getRange(r, 11, 1, 1).setNumberFormat('@');
      sheet.getRange(r, 4, 1, 1).setValue(s.lv);
      sheet.getRange(r, 6, 1, 6).setValues([[
        s.visits,
        s.lastDate,
        s.companion,
        s.note,
        s.logs.length > 0 ? JSON.stringify(s.logs) : '',
        s.active ? nowStr : ''
      ]]);
      sheet.getRange(r, 12, 1, 2).setValues([[s.wish, s.tagsStr]]);
      return;
    }
  }
}

function writeBatchRegions_(ss, batchObj, nowStr) {
  var groups = {};
  groups[SHEET_JP] = {};
  groups[SHEET_TW] = {};

  var keys = Object.keys(batchObj || {});
  for (var i = 0; i < keys.length; i++) {
    var code = String(keys[i] || '').trim();
    if (!code) continue;
    var targetSheet = code.indexOf('tw-') === 0 ? SHEET_TW : SHEET_JP;
    groups[targetSheet][code] = batchObj[code];
  }

  REGION_SHEETS.forEach(function (sheetName) {
    var updates = groups[sheetName];
    if (!updates || Object.keys(updates).length === 0) return;

    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return;

    var count = lastRow - 1;
    var codes = sheet.getRange(2, 1, count, 1).getDisplayValues();
    var colD = sheet.getRange(2, 4, count, 1).getValues();
    var colsFK = sheet.getRange(2, 6, count, 6).getValues();
    var dispFK = sheet.getRange(2, 6, count, 6).getDisplayValues();
    var colsLM = sheet.getRange(2, 12, count, 2).getValues();

    var touched = false;
    for (var r = 0; r < count; r++) {
      // 保持既有的 G（最近日期）與 K（最後更新）為字串，避免未被寫入的列在回寫時轉格式
      colsFK[r][1] = String(dispFK[r][1] || '');
      colsFK[r][2] = String(dispFK[r][2] || '');
      colsFK[r][3] = String(dispFK[r][3] || '');
      colsFK[r][4] = String(dispFK[r][4] || '');
      colsFK[r][5] = String(dispFK[r][5] || '');

      var rowCode = String(codes[r][0] || '').trim();
      if (!Object.prototype.hasOwnProperty.call(updates, rowCode)) continue;

      var s = sanitizeRegionPayload_(updates[rowCode]);
      colD[r][0] = s.lv;
      colsFK[r] = [
        s.visits,
        s.lastDate,
        s.companion,
        s.note,
        s.logs.length > 0 ? JSON.stringify(s.logs) : '',
        s.active ? nowStr : ''
      ];
      colsLM[r] = [s.wish, s.tagsStr];
      touched = true;
    }

    if (!touched) return;
    sheet.getRange(2, 7, count, 1).setNumberFormat('@');
    sheet.getRange(2, 11, count, 1).setNumberFormat('@');
    sheet.getRange(2, 4, count, 1).setValues(colD);
    sheet.getRange(2, 6, count, 6).setValues(colsFK);
    sheet.getRange(2, 12, count, 2).setValues(colsLM);
  });
}

function writeAllRegions_(ss, regionsObj, nowStr) {
  REGION_SHEETS.forEach(function (sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return;

    var count = lastRow - 1;
    var codes = sheet.getRange(2, 1, count, 1).getDisplayValues();
    var colD = [];
    var colsFK = [];
    var colsLM = [];

    for (var i = 0; i < count; i++) {
      var code = String(codes[i][0] || '').trim();
      var s = sanitizeRegionPayload_(regionsObj[code] || {});
      colD.push([s.lv]);
      colsFK.push([
        s.visits,
        s.lastDate,
        s.companion,
        s.note,
        s.logs.length > 0 ? JSON.stringify(s.logs) : '',
        s.active ? nowStr : ''
      ]);
      colsLM.push([s.wish, s.tagsStr]);
    }

    sheet.getRange(2, 7, count, 1).setNumberFormat('@');
    sheet.getRange(2, 11, count, 1).setNumberFormat('@');
    sheet.getRange(2, 4, count, 1).setValues(colD);
    sheet.getRange(2, 6, count, 6).setValues(colsFK);
    sheet.getRange(2, 12, count, 2).setValues(colsLM);
  });
}

function parseDateForSheet_(dateStr) {
  var s = String(dateStr || '').trim();
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) {
    var parts = s.split('-');
    var normalized = parts[0] + '-' + ('0' + parts[1]).slice(-2) + '-' + ('0' + parts[2]).slice(-2);
    return Utilities.parseDate(normalized, TIMEZONE, 'yyyy-MM-dd');
  }
  return s;
}

function ensureCountdownPlaceHeader_(sheet) {
  var h1 = String(sheet.getRange(1, 8).getDisplayValue() || '').trim();
  if (!h1) {
    sheet.getRange(1, 7, 1, 1).copyFormatToRange(sheet, 8, 8, 1, 1);
    sheet.getRange(1, 8).setValue('綁定縣市');
    sheet.setColumnWidth(8, 180);
  }
}

function writeCountdowns_(ss, list) {
  var sheet = ss.getSheetByName(SHEET_COUNTDOWN);
  if (!sheet) return;
  ensureCountdownPlaceHeader_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var clearCols = Math.max(8, sheet.getLastColumn());
    sheet.getRange(2, 1, lastRow - 1, Math.min(clearCols, 8)).clearContent();
  }
  if (!Array.isArray(list) || list.length === 0) return;

  var rowsAF = [];
  var colG = [];
  var colH = [];
  for (var i = 0; i < list.length; i++) {
    var c = list[i] || {};
    var r = i + 2;
    rowsAF.push([
      String(c.id || ('cd-' + (i + 1))),
      String(c.title || ''),
      parseDateForSheet_(c.date),
      String(c.icon || '✈️'),
      String(c.category || ''),
      String(c.note || '')
    ]);
    colG.push(['=IF(C' + r + '="","",C' + r + '-TODAY())']);
    colH.push([parsePlacesList_(c.places).join(', ')]);
  }

  sheet.getRange(2, 1, rowsAF.length, 6).setValues(rowsAF);
  sheet.getRange(2, 3, rowsAF.length, 1).setNumberFormat('yyyy-mm-dd');
  sheet.getRange(2, 7, colG.length, 1).setFormulas(colG).setNumberFormat('0');
  sheet.getRange(2, 8, colH.length, 1).setNumberFormat('@').setValues(colH);
}

function writeAchievementsState_(ss, incomingAch, nowStr) {
  var sheet = ensureStateSheet_(ss);
  var existing = readAchievementsState_(ss);
  var merged = mergeAchievements_(existing, incomingAch);
  setStateEntry_(sheet, 'achievements', JSON.stringify(merged), nowStr, '專屬成就解鎖與互動進度（v3 自動合併同步）');
  setStateEntry_(sheet, 'schemaVersion', API_VERSION, nowStr, 'GAS 後端與試算表結構版本');
  return merged;
}

/* ==================== 試算表無損修復與結構優化 ==================== */

function maintainSheets_() {
  try {
    if (prop_(PROP_OPTIMIZE_V3_DONE) === '1') return;
    withLock_(function () {
      if (prop_(PROP_OPTIMIZE_V3_DONE) === '1') return;
      repairAndOptimizeSheet_(getSpreadsheet_());
    });
  } catch (err) {}
}

function ensureStateSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_STATE);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_STATE);
  }
  var headers = ['鍵名', '數值JSON', '最後更新', '說明'];
  var firstRow = sheet.getRange(1, 1, 1, 4).getDisplayValues()[0];
  if (String(firstRow[0] || '').trim() !== '鍵名') {
    sheet.getRange(1, 1, 1, 4).setValues([headers]);
  }
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, 4)
    .setBackground('#31628D')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setColumnWidth(1, 140);
  sheet.setColumnWidth(2, 380);
  sheet.setColumnWidth(3, 150);
  sheet.setColumnWidth(4, 260);
  var maxRows = Math.max(20, sheet.getMaxRows());
  sheet.getRange(2, 2, maxRows - 1, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  sheet.getRange(2, 3, maxRows - 1, 1).setNumberFormat('@');
  return sheet;
}

function setStateEntry_(sheet, key, valStr, nowStr, desc) {
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var keys = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0] || '').trim() === key) {
        var r = i + 2;
        sheet.getRange(r, 2, 1, 3).setValues([[valStr, nowStr, desc]]);
        return;
      }
    }
  }
  var nextRow = Math.max(2, lastRow + 1);
  sheet.getRange(nextRow, 1, 1, 4).setValues([[key, valStr, nowStr, desc]]);
}

function repairAndOptimizeSheet_(ssInput) {
  var ss = ssInput || getSpreadsheet_();
  var nowStr = nowStr_();
  var report = [];

  // 1. 優化「日本制縣」與「台灣制縣」
  REGION_SHEETS.forEach(function (sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return;
    var count = lastRow - 1;

    sheet.setFrozenRows(1);

    // 補齊 E 欄等級名稱公式
    var formulasE = [];
    for (var i = 0; i < count; i++) {
      var r = i + 2;
      formulasE.push(['=IF(D' + r + '=5,"住居",IF(D' + r + '=4,"宿泊",IF(D' + r + '=3,"訪問",IF(D' + r + '=2,"接地",IF(D' + r + '=1,"通過","沒去過")))))']);
    }
    sheet.getRange(2, 5, count, 1).setFormulas(formulasE);

    // 鎖定 G 欄（最近日期）與 K 欄（最後更新）為純文字格式 @，避免自動轉 Date
    var gVals = sheet.getRange(2, 7, count, 1).getDisplayValues();
    var kVals = sheet.getRange(2, 11, count, 1).getDisplayValues();
    sheet.getRange(2, 7, count, 1).setNumberFormat('@').setValues(gVals);
    sheet.getRange(2, 11, count, 1).setNumberFormat('@').setValues(kVals);

    // J 欄（詳細足跡 JSON）單行截斷顯示
    sheet.getRange(2, 10, count, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);

    // L 欄（想去星標）正規化為布林值並轉為原生核取方塊
    var lRange = sheet.getRange(2, 12, count, 1);
    var lRaw = lRange.getValues();
    var lDisp = lRange.getDisplayValues();
    var lNorm = [];
    for (var j = 0; j < count; j++) {
      var isWish = lRaw[j][0] === true || Number(lRaw[j][0]) === 1 || String(lDisp[j][0]).toUpperCase() === 'TRUE';
      lNorm.push([isWish]);
    }
    lRange.setValues(lNorm);
    lRange.insertCheckboxes();

    // D 欄（0~5 整數）與 F 欄（>=0 整數）軟驗證（allowInvalid = true 不阻擋程式與特殊情境）
    var ruleLv = SpreadsheetApp.newDataValidation()
      .requireFormulaSatisfied('=AND(ISNUMBER(D2),INT(D2)=D2,D2>=0,D2<=5)')
      .setAllowInvalid(true)
      .setHelpText('請輸入 0～5 的整數（0=沒去過, 1=通過, 2=接地, 3=訪問, 4=宿泊, 5=住居）')
      .build();
    sheet.getRange(2, 4, count, 1).setDataValidation(ruleLv);

    var ruleVisits = SpreadsheetApp.newDataValidation()
      .requireFormulaSatisfied('=AND(ISNUMBER(F2),INT(F2)=F2,F2>=0)')
      .setAllowInvalid(true)
      .setHelpText('請輸入大於等於 0 的整數')
      .build();
    sheet.getRange(2, 6, count, 1).setDataValidation(ruleVisits);

    report.push(sheetName + '：已驗證 E 欄公式、文字日期格式、JSON 截斷、星標核取方塊與資料驗證（' + count + ' 列）');
  });

  // 2. 優化「旅程倒數」
  var cdSheet = ss.getSheetByName(SHEET_COUNTDOWN);
  if (cdSheet) {
    cdSheet.setFrozenRows(1);
    ensureCountdownPlaceHeader_(cdSheet);
    var cdLast = cdSheet.getLastRow();
    if (cdLast >= 2) {
      var cdCount = cdLast - 1;
      var cRaw = cdSheet.getRange(2, 3, cdCount, 1).getValues();
      var cDisp = cdSheet.getRange(2, 3, cdCount, 1).getDisplayValues();
      var titles = cdSheet.getRange(2, 2, cdCount, 1).getDisplayValues();
      var cFixed = [];
      var gFormulas = [];
      for (var k = 0; k < cdCount; k++) {
        var rCd = k + 2;
        var hasTitle = String(titles[k][0] || '').trim() !== '';
        if (Object.prototype.toString.call(cRaw[k][0]) === '[object Date]' && !isNaN(cRaw[k][0].getTime())) {
          cFixed.push([cRaw[k][0]]);
        } else {
          var ds = formatDateCell_(cRaw[k][0], cDisp[k][0]);
          cFixed.push([ds ? parseDateForSheet_(ds) : '']);
        }
        gFormulas.push([hasTitle ? '=IF(C' + rCd + '="","",C' + rCd + '-TODAY())' : '']);
      }
      cdSheet.getRange(2, 3, cdCount, 1).setValues(cFixed);
      cdSheet.getRange(2, 7, cdCount, 1).setFormulas(gFormulas);
    }
    cdSheet.getRange('C2:C50').setNumberFormat('yyyy-mm-dd');
    cdSheet.getRange('G2:G50').setNumberFormat('0');
    cdSheet.getRange('H2:H50').setNumberFormat('@').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);

    var gRange = cdSheet.getRange('G2:G50');
    var rules = [
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=AND(ISNUMBER(G2),G2<0)')
        .setBackground('#F1F5F9')
        .setFontColor('#64748B')
        .setRanges([gRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=AND(ISNUMBER(G2),G2=0)')
        .setBackground('#FFE4E6')
        .setFontColor('#BE123C')
        .setBold(true)
        .setRanges([gRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=AND(ISNUMBER(G2),G2>=1,G2<=14)')
        .setBackground('#FEF3C7')
        .setFontColor('#92400E')
        .setBold(true)
        .setRanges([gRange])
        .build()
    ];
    cdSheet.setConditionalFormatRules(rules);
    report.push('旅程倒數：已正規化日期格式、G 欄剩餘天數公式、H 欄綁定縣市與到期醒目標示');
  }

  // 3. 優化「統計總覽」：修正 38~41 列動態公式並冪等建立 43~52 列主題標籤統計
  var ovSheet = ss.getSheetByName(SHEET_OVERVIEW);
  if (ovSheet) {
    ovSheet.getRange('G38').setFormula('=IF(D38=0,"目前無星標",IFERROR(TEXTJOIN("、",TRUE,FILTER(\'日本制縣\'!$C$2:$C$48,\'日本制縣\'!$L$2:$L$48=TRUE)),"目前無星標"))');
    ovSheet.getRange('G39').setFormula('=IF(D39=0,"目前無星標",IFERROR(TEXTJOIN("、",TRUE,FILTER(\'台灣制縣\'!$C$2:$C$23,\'台灣制縣\'!$L$2:$L$23=TRUE)),"目前無星標"))');
    ovSheet.getRange('G40').setFormula('="台日合計共 "&D40&" 個夢想解鎖目標（日本 "&D38&" ＋ 台灣 "&D39&"）"');
    ovSheet.getRange('D41').setFormula('=COUNTIFS(\'旅程倒數\'!$B$2:$B$50,"<>",\'旅程倒數\'!$G$2:$G$50,">=0")');
    ovSheet.getRange('G41').setFormula('=IF(D41=0,"目前無進行中倒數",IFERROR(TEXTJOIN("、",TRUE,FILTER(\'旅程倒數\'!$B$2:$B$50,(\'旅程倒數\'!$B$2:$B$50<>"")*(\'旅程倒數\'!$G$2:$G$50>=0))),"目前無進行中倒數"))');

    // 冪等重建列 43~52：🏷️ 主題足跡標籤統計
    var secRange = ovSheet.getRange(43, 1, 10, 7);
    secRange.breakApart();
    secRange.clearContent();
    secRange.clearFormat();

    ovSheet.getRange(43, 1, 1, 7).merge()
      .setValue('🏷️ 主題足跡標籤統計')
      .setBackground('#CFE5FF')
      .setFontColor('#0F172A')
      .setFontWeight('bold')
      .setFontSize(11)
      .setHorizontalAlignment('left')
      .setVerticalAlignment('middle');
    ovSheet.setRowHeight(43, 28);

    ovSheet.getRange(44, 1, 1, 7)
      .setValues([['主題標籤', '標籤說明', '日本縣市數', '台灣縣市數', '台日合計', '占比（已踏足）', '已點亮縣市名單']])
      .setBackground('#31628D')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
    ovSheet.setRowHeight(44, 26);

    for (var t = 0; t < VALID_TAGS.length; t++) {
      var tag = VALID_TAGS[t];
      var rowNum = 45 + t;
      var bg = (t % 2 === 1) ? '#F7F9FF' : '#FFFFFF';
      var rowRng = ovSheet.getRange(rowNum, 1, 1, 7);
      rowRng.setBackground(bg).setVerticalAlignment('middle');

      ovSheet.getRange(rowNum, 1, 1, 2).setValues([[tag, TAG_DESCRIPTIONS[tag] || '']]);
      ovSheet.getRange(rowNum, 1).setFontWeight('bold').setHorizontalAlignment('left');
      ovSheet.getRange(rowNum, 2).setHorizontalAlignment('left').setFontColor('#475569');

      ovSheet.getRange(rowNum, 3).setFormula('=COUNTIFS(\'日本制縣\'!$D$2:$D$48,">0",\'日本制縣\'!$M$2:$M$48,"*"&A' + rowNum + '&"*")');
      ovSheet.getRange(rowNum, 4).setFormula('=COUNTIFS(\'台灣制縣\'!$D$2:$D$23,">0",\'台灣制縣\'!$M$2:$M$23,"*"&A' + rowNum + '&"*")');
      ovSheet.getRange(rowNum, 5).setFormula('=C' + rowNum + '+D' + rowNum).setFontWeight('bold');
      ovSheet.getRange(rowNum, 6).setFormula('=IF($D$7=0,0,E' + rowNum + '/$D$7)').setNumberFormat('0.0%');
      ovSheet.getRange(rowNum, 3, 1, 4).setHorizontalAlignment('center');

      ovSheet.getRange(rowNum, 7)
        .setFormula('=IF(E' + rowNum + '=0,"尚未點亮",TEXTJOIN("、",TRUE,IFERROR(FILTER(\'日本制縣\'!$C$2:$C$48,(\'日本制縣\'!$D$2:$D$48>0)*ISNUMBER(SEARCH(A' + rowNum + ',\'日本制縣\'!$M$2:$M$48))),""),IFERROR(FILTER(\'台灣制縣\'!$C$2:$C$23,(\'台灣制縣\'!$D$2:$D$23>0)*ISNUMBER(SEARCH(A' + rowNum + ',\'台灣制縣\'!$M$2:$M$23))),"")))')
        .setHorizontalAlignment('left')
        .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);

      ovSheet.setRowHeight(rowNum, 24);
    }

    ovSheet.getRange(44, 1, 9, 7).setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    report.push('統計總覽：已修正 G38～G41/D41 動態公式，並建立 8 款主題足跡標籤統計');
  }

  // 4. 確保「系統狀態」分頁就緒
  var stateSheet = ensureStateSheet_(ss);
  setStateEntry_(stateSheet, 'schemaVersion', API_VERSION, nowStr, 'GAS 後端與試算表結構版本');
  report.push('系統狀態：已確認分頁就緒並寫入 schemaVersion v' + API_VERSION);

  try {
    PropertiesService.getScriptProperties().setProperty(PROP_OPTIMIZE_V3_DONE, '1');
  } catch (err) {}
  clearDataCache_();
  return report;
}

/* ==================== 試算表內建選單與手動觸發 ==================== */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('🗺️ 台日制縣地圖')
      .addItem('🔧 修復與優化試算表', 'runOptimizeSpreadsheet')
      .addToUi();
  } catch (err) {}
}

function runOptimizeSpreadsheet() {
  var result = withLock_(function () {
    return repairAndOptimizeSheet_(getSpreadsheet_());
  });
  Logger.log(JSON.stringify(result));
  try {
    SpreadsheetApp.getUi().alert(
      '試算表優化完成 (v' + API_VERSION + ')',
      Array.isArray(result) ? result.join('\n') : JSON.stringify(result),
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (err) {}
}

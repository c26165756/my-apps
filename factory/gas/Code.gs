/**
 * 廠內工作記事與交接系統 — 純 JSON API 後端 (v2.0)
 * ======================================================
 * 前端已獨立託管於 GitHub Pages（factory/index.html），
 * 本 Apps Script 只需要這「唯一一個 Code.gs 檔案」，不需再保留 Index.html！
 *
 * 【更新既有部署步驟（保留原本 /exec 網址，不用改 GitHub）】
 * 1. 開啟原本的 Apps Script 專案，將本檔完整貼入 Code.gs 並存檔
 * 2. （建議）左側「專案設定 → 指令碼屬性」確認或新增：
 *    屬性：ACCESS_KEY   值：廠內專屬暗號
 * 3. 右上「部署 → 管理部署作業 → 點選鉛筆編輯 → 版本選『建立新版本』→ 部署」
 *    ※ 使用「管理部署作業」更新版本，網址不會改變！
 *
 * 【選配：自動每月定期清理一年前已結案紀錄】
 * 左側「觸發條件 → 新增觸發條件」：
 * - 函式：scheduledCleanupOldRecords
 * - 事件來源：時間驅動 → 月計時器（每月 1 號凌晨）
 * ※ 只會清理「已完成／僅供知悉」且超過 12 個月的紀錄，未結案案件絕對保留！
 */

const SPREADSHEET_ID = '1YIFMvGndrGYkzB5SguHsEXXFgUBtdXZG4rwWqVx7Wis';
const SHEET_DATA = '記事與交接紀錄';
const SHEET_CONFIG = '系統選單設定';
const SHEET_ARCHIVE = '已封存紀錄';
const TIMEZONE = 'Asia/Taipei';

const DEFAULT_CONFIG = {
  systemName: '廠內工作記事與交接系統',
  idPrefix: 'LOG',
  photoFolderId: '',
  maxPhotos: 5,
  defaultSort: '未結案優先'
};

// 若未於「指令碼屬性」設定 ACCESS_KEY 時之相容備援
const DEFAULT_ACCESS_KEY = '16715713';

const CACHE_KEY_INIT = 'factory_init_data_v2';
const CACHE_KEY_VER = 'factory_data_ver_v2';
const PROP_KEY_VER = 'FACTORY_DATA_VERSION';
const INIT_CACHE_TTL_SEC = 60;
const VER_CACHE_TTL_SEC = 300;

/* ==================== 基礎工具與快取 ==================== */

function getSpreadsheet_() {
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active && (!SPREADSHEET_ID || active.getId() === SPREADSHEET_ID)) {
      return active;
    }
  } catch (_) {}
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getAccessKey_() {
  const propKey = PropertiesService.getScriptProperties().getProperty('ACCESS_KEY');
  return String(propKey || DEFAULT_ACCESS_KEY || '').trim();
}

function isAuthorized_(providedKey) {
  const expected = getAccessKey_();
  if (!expected) return true;
  return String(providedKey || '').trim() === expected;
}

function getDataVersion_() {
  try {
    const cached = CacheService.getScriptCache().get(CACHE_KEY_VER);
    if (cached) return cached;
  } catch (_) {}

  const props = PropertiesService.getScriptProperties();
  let ver = props.getProperty(PROP_KEY_VER);
  if (!ver) {
    ver = String(Date.now());
    props.setProperty(PROP_KEY_VER, ver);
  }
  try {
    CacheService.getScriptCache().put(CACHE_KEY_VER, ver, VER_CACHE_TTL_SEC);
  } catch (_) {}
  return ver;
}

function bumpDataVersion_() {
  const newVer = String(Date.now());
  try {
    PropertiesService.getScriptProperties().setProperty(PROP_KEY_VER, newVer);
  } catch (_) {}
  try {
    const cache = CacheService.getScriptCache();
    cache.remove(CACHE_KEY_INIT);
    cache.put(CACHE_KEY_VER, newVer, VER_CACHE_TTL_SEC);
  } catch (_) {}
  return newVer;
}

function readInitCache_() {
  try {
    const raw = CacheService.getScriptCache().get(CACHE_KEY_INIT);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function writeInitCache_(obj) {
  try {
    const str = JSON.stringify(obj);
    // Apps Script CacheService 單筆上限 100KB
    if (str.length < 95000) {
      CacheService.getScriptCache().put(CACHE_KEY_INIT, str, INIT_CACHE_TTL_SEC);
    }
  } catch (_) {}
}

/**
 * 若同仁直接手動在 Google 試算表編輯，自動遞增版本號以讓網頁端即時同步
 */
function onEdit(e) {
  try {
    const sheetName = e && e.range ? e.range.getSheet().getName() : '';
    if (sheetName === SHEET_DATA || sheetName === SHEET_CONFIG) {
      bumpDataVersion_();
    }
  } catch (_) {}
}

/* ==================== HTTP 入口 (doGet / doPost) ==================== */

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const reqKey = params.key ? String(params.key).trim() : '';
    if (!isAuthorized_(reqKey)) {
      return jsonResponse_({ ok: false, code: 'AUTH_FAILED', error: '暗號錯誤或無存取權限' });
    }

    const action = params.action ? String(params.action).trim() : 'init';

    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        service: '廠內工作記事與交接 API v2.0',
        version: getDataVersion_(),
        today: Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd')
      });
    }

    if (action === 'previewCleanup') {
      const months = Math.max(1, Number(params.months) || 12);
      return jsonResponse_(previewCleanupOldRecords_(months));
    }

    if (action === 'exportOld') {
      const months = Math.max(1, Number(params.months) || 12);
      return jsonResponse_(exportOldRecords_(months));
    }

    // 預設：init（支援 clientVersion 輕量比對與 nocache 強制刷新）
    const clientVersion = params.clientVersion ? String(params.clientVersion).trim() : '';
    const skipCache = params.nocache === '1';
    const currentVersion = getDataVersion_();
    const today = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');

    if (!skipCache && clientVersion && clientVersion === currentVersion) {
      return jsonResponse_({
        ok: true,
        unchanged: true,
        version: currentVersion,
        today: today
      });
    }

    const data = getInitialData_(skipCache, currentVersion);
    return jsonResponse_(Object.assign({ ok: true, unchanged: false }, data));
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '';
    const body = raw ? JSON.parse(raw) : {};
    const reqKey = body.key ? String(body.key).trim() : '';
    if (!isAuthorized_(reqKey)) {
      return jsonResponse_({ ok: false, code: 'AUTH_FAILED', error: '暗號錯誤或無存取權限' });
    }

    const action = String(body.action || '').trim();
    const payload = body.payload || {};

    switch (action) {
      case 'addRecord':
        return jsonResponse_(addRecord_(payload));
      case 'quickUpdateRecord':
        return jsonResponse_(quickUpdateRecord_(payload));
      case 'fullUpdateRecord':
        return jsonResponse_(fullUpdateRecord_(payload));
      case 'deleteRecord':
        return jsonResponse_(archiveAndDeleteRecord_(payload));
      case 'cleanupOldRecords':
        return jsonResponse_(cleanupOldRecords_(Math.max(1, Number(payload.months) || 12)));
      default:
        return jsonResponse_({ ok: false, error: '不支援的 API 指令：' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: '請求處理失敗：' + String(err && err.message ? err.message : err) });
  }
}

/* ==================== 設定與選單讀取 ==================== */

function getSystemConfig_(ss) {
  const sheet = ss.getSheetByName(SHEET_CONFIG);
  const cfg = Object.assign({}, DEFAULT_CONFIG);
  if (!sheet) return cfg;

  const rows = sheet.getRange('G2:H20').getValues();
  for (let i = 0; i < rows.length; i++) {
    const key = String(rows[i][0] || '').trim();
    const val = rows[i][1];
    if (!key) continue;
    if (key === '系統名稱' && String(val).trim()) cfg.systemName = String(val).trim();
    if (key === '案件編號前綴' && String(val).trim()) cfg.idPrefix = String(val).trim();
    if (key === '照片存放資料夾ID' && String(val).trim()) cfg.photoFolderId = String(val).trim();
    if (key === '單筆照片上限' && Number(val) > 0) cfg.maxPhotos = Number(val);
    if (key === '預設排序方式' && String(val).trim()) cfg.defaultSort = String(val).trim();
  }
  return cfg;
}

function getDropdownOptions_(ss) {
  const sheet = ss.getSheetByName(SHEET_CONFIG);
  if (!sheet) {
    return {
      recorders: ['懷恩', '昕岑', '小鈺'],
      locations: ['全廠', '包裝區', '其他'],
      categories: ['異物／食安異常', '設備／機台維修', '其他交辦'],
      statuses: ['待處理', '追蹤中', '已完成', '僅供知悉'],
      priorities: ['緊急', '重要', '一般']
    };
  }

  const lastRow = Math.max(sheet.getLastRow(), 30);
  const values = sheet.getRange(2, 1, lastRow - 1, 5).getValues();

  function extractCol(colIdx) {
    const list = [];
    const seen = {};
    for (let i = 0; i < values.length; i++) {
      const v = String(values[i][colIdx] || '').trim();
      if (v && !seen[v]) {
        seen[v] = true;
        list.push(v);
      }
    }
    return list;
  }

  return {
    recorders: extractCol(0),
    locations: extractCol(1),
    categories: extractCol(2),
    statuses: extractCol(3),
    priorities: extractCol(4)
  };
}

/**
 * 若使用者輸入了新的「地點」或「事件大類」，自動寫回「系統選單設定」
 * 優先插入在「其他」或「其他交辦」上方，並動態延伸主表資料驗證範圍
 */
function ensureOptionInConfig_(ss, colNumber, newValue, otherKeywords) {
  const cleanVal = String(newValue || '').trim();
  if (!cleanVal) return { added: false, value: '' };

  const sheet = ss.getSheetByName(SHEET_CONFIG);
  if (!sheet) return { added: false, value: cleanVal };

  const maxScan = Math.max(sheet.getLastRow(), 30);
  const colValues = sheet.getRange(2, colNumber, maxScan - 1, 1).getValues();

  const existing = [];
  for (let i = 0; i < colValues.length; i++) {
    const v = String(colValues[i][0] || '').trim();
    if (v) existing.push(v);
  }

  for (let j = 0; j < existing.length; j++) {
    if (existing[j].toLowerCase() === cleanVal.toLowerCase()) {
      return { added: false, value: existing[j] };
    }
  }

  let insertIdx = existing.length;
  for (let k = 0; k < existing.length; k++) {
    if (otherKeywords.indexOf(existing[k]) !== -1) {
      insertIdx = k;
      break;
    }
  }
  existing.splice(insertIdx, 0, cleanVal);

  const writeRows = Math.max(existing.length, maxScan - 1);
  const output = [];
  for (let r = 0; r < writeRows; r++) {
    output.push([r < existing.length ? existing[r] : '']);
  }
  sheet.getRange(2, colNumber, output.length, 1).setValues(output);

  if (existing.length + 1 > 30) {
    const dataSheet = ss.getSheetByName(SHEET_DATA);
    if (dataSheet) {
      const targetColLetter = colNumber === 2 ? 'D' : (colNumber === 3 ? 'E' : '');
      const cfgColLetter = colNumber === 2 ? 'B' : (colNumber === 3 ? 'C' : '');
      if (targetColLetter) {
        const targetMaxRow = Math.max(dataSheet.getMaxRows(), 1000);
        const newRange = sheet.getRange(cfgColLetter + '2:' + cfgColLetter + (existing.length + 10));
        const rule = SpreadsheetApp.newDataValidation().requireValueInRange(newRange, true).build();
        dataSheet.getRange(targetColLetter + '2:' + targetColLetter + targetMaxRow).setDataValidation(rule);
      }
    }
  }

  return { added: true, value: cleanVal };
}

/* ==================== 日期與資料格式化 ==================== */

function formatDateCell_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  if (!s) return '';
  const m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m) {
    return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  }
  return s;
}

function formatDateTimeCell_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  }
  return String(val).trim();
}

function parsePhotosCell_(val) {
  const photoStr = String(val || '').trim();
  if (!photoStr) return [];
  return photoStr
    .split(',')
    .map(function (u) { return u.trim(); })
    .filter(function (u) { return u.length > 0; });
}

/* ==================== 讀取完整初始化資料 ==================== */

function getInitialData_(skipCache, knownVersion) {
  const ver = knownVersion || getDataVersion_();
  const today = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');

  if (!skipCache) {
    const cached = readInitCache_();
    if (cached && cached.version === ver && cached.today === today) {
      cached.fromCache = true;
      return cached;
    }
  }

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEET_DATA);
  const cfg = getSystemConfig_(ss);
  const options = getDropdownOptions_(ss);
  const records = [];

  if (sheet && sheet.getLastRow() >= 2) {
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 15).getValues();
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const caseId = String(row[0] || '').trim();
      const title = String(row[6] || '').trim();
      const content = String(row[7] || '').trim();
      if (!caseId && !title && !content) continue;

      records.push({
        caseId: caseId,
        occurredDate: formatDateCell_(row[1]),
        recorder: String(row[2] || '').trim(),
        location: String(row[3] || '').trim(),
        category: String(row[4] || '').trim(),
        priority: String(row[5] || '一般').trim(),
        title: title,
        content: content,
        handled: String(row[8] || '').trim(),
        handover: String(row[9] || '').trim(),
        status: String(row[10] || '待處理').trim(),
        dueDate: formatDateCell_(row[11]),
        photos: parsePhotosCell_(row[12]),
        createdAt: formatDateTimeCell_(row[13]),
        updatedAt: String(row[14] || '').trim()
      });
    }
  }

  const result = {
    version: ver,
    fromCache: false,
    config: {
      systemName: cfg.systemName,
      idPrefix: cfg.idPrefix,
      maxPhotos: cfg.maxPhotos,
      defaultSort: cfg.defaultSort
    },
    options: options,
    records: records,
    today: today
  };

  writeInitCache_(result);
  return result;
}

/* ==================== 案件編號、照片上傳與查詢 ==================== */

function generateNextCaseId_(sheet, occurredDateStr, prefix) {
  const ym = (occurredDateStr || Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd'))
    .replace(/[^0-9]/g, '')
    .slice(0, 6);
  const keyPrefix = prefix + '-' + ym + '-';
  let maxSeq = 0;

  if (sheet.getLastRow() >= 2) {
    const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      const id = String(ids[i][0] || '').trim();
      if (id.indexOf(keyPrefix) === 0) {
        const seq = parseInt(id.substring(keyPrefix.length), 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      }
    }
  }
  return keyPrefix + ('000' + (maxSeq + 1)).slice(-3);
}

function uploadPhotosToDrive_(photoPayloads, caseId, folderId, startIndex) {
  if (!photoPayloads || !photoPayloads.length) return [];

  let folder;
  if (folderId) {
    try {
      folder = DriveApp.getFolderById(folderId);
    } catch (_) {
      folder = DriveApp.getRootFolder();
    }
  } else {
    folder = DriveApp.getRootFolder();
  }

  const urls = [];
  for (let i = 0; i < photoPayloads.length; i++) {
    const item = photoPayloads[i];
    if (!item || !item.base64) continue;
    const mime = item.mimeType || 'image/jpeg';
    const ext = mime.indexOf('png') !== -1 ? 'png' : 'jpg';
    const fileName = caseId + '_' + (startIndex + i + 1) + '_' + Utilities.formatDate(new Date(), TIMEZONE, 'MMddHHmmss') + '.' + ext;
    const bytes = Utilities.base64Decode(item.base64);
    const blob = Utilities.newBlob(bytes, mime, fileName);
    const file = folder.createFile(blob);
    urls.push('https://drive.google.com/open?id=' + file.getId());
  }
  return urls;
}

function findRowByCaseId_(sheet, caseId) {
  const target = String(caseId || '').trim();
  if (!target || sheet.getLastRow() < 2) return -1;
  const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === target) {
      return i + 2;
    }
  }
  return -1;
}

/* ==================== CRUD 核心寫入 ==================== */

function addRecord_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_DATA);
    if (!sheet) throw new Error('找不到「' + SHEET_DATA + '」工作表');

    const cfg = getSystemConfig_(ss);
    const now = new Date();
    const nowFull = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
    const nowShort = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm');
    const operator = String(payload.operator || payload.recorder || '').trim() || '同仁';

    const addedNotices = [];
    let finalLocation = String(payload.location || '').trim();
    if (payload.customLocation && String(payload.customLocation).trim()) {
      const locRes = ensureOptionInConfig_(ss, 2, payload.customLocation, ['其他']);
      finalLocation = locRes.value;
      if (locRes.added) addedNotices.push('地點「' + locRes.value + '」');
    }

    let finalCategory = String(payload.category || '').trim();
    if (payload.customCategory && String(payload.customCategory).trim()) {
      const catRes = ensureOptionInConfig_(ss, 3, payload.customCategory, ['其他交辦', '其他']);
      finalCategory = catRes.value;
      if (catRes.added) addedNotices.push('事件大類「' + catRes.value + '」');
    }

    const occurredDate = formatDateCell_(payload.occurredDate) || Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd');
    const caseId = generateNextCaseId_(sheet, occurredDate, cfg.idPrefix);

    const photosToUpload = (payload.newPhotos || []).slice(0, cfg.maxPhotos);
    const photoUrls = uploadPhotosToDrive_(photosToUpload, caseId, cfg.photoFolderId, 0);

    const newRow = [
      caseId,
      occurredDate,
      String(payload.recorder || '').trim(),
      finalLocation,
      finalCategory,
      String(payload.priority || '一般').trim(),
      String(payload.title || '').trim(),
      String(payload.content || '').trim(),
      String(payload.handled || '').trim(),
      String(payload.handover || '').trim(),
      String(payload.status || '待處理').trim(),
      formatDateCell_(payload.dueDate),
      photoUrls.join(', '),
      nowFull,
      nowShort + ' ' + operator
    ];

    sheet.appendRow(newRow);
    const newVer = bumpDataVersion_();

    return {
      ok: true,
      caseId: caseId,
      addedNotices: addedNotices,
      data: getInitialData_(true, newVer)
    };
  } finally {
    lock.releaseLock();
  }
}

function quickUpdateRecord_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_DATA);
    const cfg = getSystemConfig_(ss);
    const rowIdx = findRowByCaseId_(sheet, payload.caseId);
    if (rowIdx === -1) throw new Error('找不到案件編號：' + payload.caseId);

    const now = new Date();
    const mmdd = Utilities.formatDate(now, TIMEZONE, 'MM/dd');
    const nowShort = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm');
    const operator = String(payload.operator || '').trim() || '同仁';

    const rowVals = sheet.getRange(rowIdx, 1, 1, 15).getValues()[0];

    if (payload.status) {
      rowVals[10] = String(payload.status).trim();
    }

    const appendText = String(payload.appendText || '').trim();
    if (appendText) {
      const targetColIdx = payload.appendTarget === 'handled' ? 8 : 9; // 8=已處理情況, 9=後續交接
      const existingText = String(rowVals[targetColIdx] || '').trim();
      const stampLine = '[' + mmdd + ' ' + operator + '] ' + appendText;
      rowVals[targetColIdx] = existingText ? (existingText + '\n' + stampLine) : stampLine;
    }

    let existingPhotos = parsePhotosCell_(rowVals[12]);
    if (payload.newPhotos && payload.newPhotos.length) {
      const remain = Math.max(0, cfg.maxPhotos - existingPhotos.length);
      if (remain > 0) {
        const uploaded = uploadPhotosToDrive_(payload.newPhotos.slice(0, remain), payload.caseId, cfg.photoFolderId, existingPhotos.length);
        existingPhotos = existingPhotos.concat(uploaded);
        rowVals[12] = existingPhotos.join(', ');
      }
    }

    rowVals[14] = nowShort + ' ' + operator;

    // 一次寫回 I~O 欄（第 9~15 欄），大幅減少試算表 API 呼叫次數
    sheet.getRange(rowIdx, 9, 1, 7).setValues([[
      rowVals[8],
      rowVals[9],
      rowVals[10],
      rowVals[11],
      rowVals[12],
      rowVals[13],
      rowVals[14]
    ]]);

    const newVer = bumpDataVersion_();
    return {
      ok: true,
      data: getInitialData_(true, newVer)
    };
  } finally {
    lock.releaseLock();
  }
}

function fullUpdateRecord_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_DATA);
    const cfg = getSystemConfig_(ss);
    const rowIdx = findRowByCaseId_(sheet, payload.caseId);
    if (rowIdx === -1) throw new Error('找不到案件編號：' + payload.caseId);

    const existingRow = sheet.getRange(rowIdx, 1, 1, 15).getValues()[0];
    const currentUpdatedAt = String(existingRow[14] || '').trim();

    // 樂觀鎖防覆蓋檢查：若開啟編輯後已有其他同仁修改，提醒重新載入
    if (payload.expectedUpdatedAt && !payload.forceOverwrite) {
      if (currentUpdatedAt && String(payload.expectedUpdatedAt).trim() !== currentUpdatedAt) {
        return {
          ok: false,
          code: 'CONFLICT',
          error: '此案件剛剛已被更新（' + currentUpdatedAt + '），為避免覆蓋他人修改，請確認是否強制覆蓋或先重新載入。',
          latestUpdatedAt: currentUpdatedAt
        };
      }
    }

    const now = new Date();
    const nowShort = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm');
    const operator = String(payload.operator || payload.recorder || '').trim() || '同仁';

    const addedNotices = [];
    let finalLocation = String(payload.location || '').trim();
    if (payload.customLocation && String(payload.customLocation).trim()) {
      const locRes = ensureOptionInConfig_(ss, 2, payload.customLocation, ['其他']);
      finalLocation = locRes.value;
      if (locRes.added) addedNotices.push('地點「' + locRes.value + '」');
    }

    let finalCategory = String(payload.category || '').trim();
    if (payload.customCategory && String(payload.customCategory).trim()) {
      const catRes = ensureOptionInConfig_(ss, 3, payload.customCategory, ['其他交辦', '其他']);
      finalCategory = catRes.value;
      if (catRes.added) addedNotices.push('事件大類「' + catRes.value + '」');
    }

    let keptPhotos = Array.isArray(payload.existingPhotos) ? payload.existingPhotos.filter(Boolean) : [];
    if (payload.newPhotos && payload.newPhotos.length) {
      const remain = Math.max(0, cfg.maxPhotos - keptPhotos.length);
      if (remain > 0) {
        const uploaded = uploadPhotosToDrive_(payload.newPhotos.slice(0, remain), payload.caseId, cfg.photoFolderId, keptPhotos.length);
        keptPhotos = keptPhotos.concat(uploaded);
      }
    }

    const createdAt = existingRow[13];

    const updatedRow = [
      payload.caseId,
      formatDateCell_(payload.occurredDate),
      String(payload.recorder || '').trim(),
      finalLocation,
      finalCategory,
      String(payload.priority || '一般').trim(),
      String(payload.title || '').trim(),
      String(payload.content || '').trim(),
      String(payload.handled || '').trim(),
      String(payload.handover || '').trim(),
      String(payload.status || '待處理').trim(),
      formatDateCell_(payload.dueDate),
      keptPhotos.join(', '),
      createdAt,
      nowShort + ' ' + operator
    ];

    sheet.getRange(rowIdx, 1, 1, 15).setValues([updatedRow]);
    const newVer = bumpDataVersion_();

    return {
      ok: true,
      addedNotices: addedNotices,
      data: getInitialData_(true, newVer)
    };
  } finally {
    lock.releaseLock();
  }
}

/* ==================== 軟刪除（移至已封存紀錄） ==================== */

function getOrCreateArchiveSheet_(ss, dataSheet) {
  let archiveSheet = ss.getSheetByName(SHEET_ARCHIVE);
  if (!archiveSheet) {
    archiveSheet = ss.insertSheet(SHEET_ARCHIVE);
    const headers = dataSheet.getRange(1, 1, 1, 15).getValues()[0];
    const archiveHeaders = headers.concat(['封存時間', '封存操作人', '封存原因']);
    archiveSheet.getRange(1, 1, 1, archiveHeaders.length).setValues([archiveHeaders]);
    archiveSheet.setFrozenRows(1);
    archiveSheet.getRange(1, 1, 1, archiveHeaders.length)
      .setFontWeight('bold')
      .setBackground('#1E3A5F')
      .setFontColor('#FFFFFF');
  }
  return archiveSheet;
}

function archiveAndDeleteRecord_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const caseId = typeof payload === 'string' ? payload : String(payload.caseId || '').trim();
    const operator = typeof payload === 'object' && payload.operator ? String(payload.operator).trim() : '同仁';

    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_DATA);
    const rowIdx = findRowByCaseId_(sheet, caseId);
    if (rowIdx === -1) throw new Error('找不到案件編號：' + caseId);

    const rowData = sheet.getRange(rowIdx, 1, 1, 15).getValues()[0];
    const archiveSheet = getOrCreateArchiveSheet_(ss, sheet);
    const nowFull = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm:ss');

    archiveSheet.appendRow(rowData.concat([nowFull, operator, '網頁手動封存刪除']));
    sheet.deleteRow(rowIdx);

    const newVer = bumpDataVersion_();
    return {
      ok: true,
      archived: true,
      caseId: caseId,
      data: getInitialData_(true, newVer)
    };
  } finally {
    lock.releaseLock();
  }
}

/* ==================== 定期清理過舊已結案事件 ==================== */

function getCutoffDateIso_(months) {
  const d = new Date();
  d.setMonth(d.getMonth() - (months || 12));
  return Utilities.formatDate(d, TIMEZONE, 'yyyy-MM-dd');
}

function isClosedStatus_(status) {
  const s = String(status || '').trim();
  return s === '已完成' || s === '僅供知悉';
}

function scanOldClosedRows_(sheet, cutoffISO) {
  const matches = [];
  if (!sheet || sheet.getLastRow() < 2) return matches;

  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 15).getValues();
  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const caseId = String(row[0] || '').trim();
    const title = String(row[6] || '').trim();
    if (!caseId && !title) continue;

    const status = String(row[10] || '').trim();
    const occurred = formatDateCell_(row[1]);
    if (isClosedStatus_(status) && occurred && occurred < cutoffISO) {
      matches.push({
        rowIdx: i + 2,
        row: row,
        caseId: caseId,
        occurredDate: occurred,
        status: status
      });
    }
  }
  return matches;
}

function previewCleanupOldRecords_(months) {
  const ss = getSpreadsheet_();
  const dataSheet = ss.getSheetByName(SHEET_DATA);
  const archiveSheet = ss.getSheetByName(SHEET_ARCHIVE);
  const cutoffISO = getCutoffDateIso_(months);

  const oldData = scanOldClosedRows_(dataSheet, cutoffISO);
  let oldArchiveCount = 0;
  if (archiveSheet && archiveSheet.getLastRow() >= 2) {
    const archRows = archiveSheet.getRange(2, 2, archiveSheet.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < archRows.length; i++) {
      const occurred = formatDateCell_(archRows[i][0]);
      if (occurred && occurred < cutoffISO) oldArchiveCount++;
    }
  }

  return {
    ok: true,
    months: months,
    cutoffDate: cutoffISO,
    dataToDelete: oldData.length,
    archiveToDelete: oldArchiveCount,
    totalToDelete: oldData.length + oldArchiveCount
  };
}

function exportOldRecords_(months) {
  const ss = getSpreadsheet_();
  const dataSheet = ss.getSheetByName(SHEET_DATA);
  const cutoffISO = getCutoffDateIso_(months);
  const oldData = scanOldClosedRows_(dataSheet, cutoffISO);

  const headers = dataSheet && dataSheet.getLastRow() >= 1
    ? dataSheet.getRange(1, 1, 1, 15).getValues()[0].map(String)
    : ['案件編號', '發生日期', '記錄人', '地點', '事件大類', '重要程度', '事件主旨', '事件內容', '已處理情況', '後續交接', '目前狀態', '預計完成日', '現場照片', '建立時間', '最後更新'];

  const rows = oldData.map(function (item) {
    const r = item.row;
    return [
      String(r[0] || ''),
      formatDateCell_(r[1]),
      String(r[2] || ''),
      String(r[3] || ''),
      String(r[4] || ''),
      String(r[5] || ''),
      String(r[6] || ''),
      String(r[7] || ''),
      String(r[8] || ''),
      String(r[9] || ''),
      String(r[10] || ''),
      formatDateCell_(r[11]),
      String(r[12] || ''),
      formatDateTimeCell_(r[13]),
      String(r[14] || '')
    ];
  });

  return {
    ok: true,
    months: months,
    cutoffDate: cutoffISO,
    headers: headers,
    rows: rows
  };
}

/**
 * 由下往上合併連續列區段刪除，大幅加速清理效能
 */
function deleteRowIndicesBatched_(sheet, rowIndices) {
  if (!sheet || !rowIndices.length) return 0;
  const sortedDesc = rowIndices.slice().sort(function (a, b) { return b - a; });
  let blockStart = sortedDesc[0];
  let blockCount = 1;

  for (let i = 1; i < sortedDesc.length; i++) {
    if (sortedDesc[i] === blockStart - 1) {
      blockStart = sortedDesc[i];
      blockCount++;
    } else {
      sheet.deleteRows(blockStart, blockCount);
      blockStart = sortedDesc[i];
      blockCount = 1;
    }
  }
  sheet.deleteRows(blockStart, blockCount);
  return sortedDesc.length;
}

function cleanupOldRecords_(months) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const ss = getSpreadsheet_();
    const dataSheet = ss.getSheetByName(SHEET_DATA);
    const archiveSheet = ss.getSheetByName(SHEET_ARCHIVE);
    const cutoffISO = getCutoffDateIso_(months);

    const oldData = scanOldClosedRows_(dataSheet, cutoffISO);
    const dataIndices = oldData.map(function (m) { return m.rowIdx; });
    const deletedData = deleteRowIndicesBatched_(dataSheet, dataIndices);

    let deletedArchive = 0;
    if (archiveSheet && archiveSheet.getLastRow() >= 2) {
      const archRows = archiveSheet.getRange(2, 2, archiveSheet.getLastRow() - 1, 1).getValues();
      const archIndices = [];
      for (let i = 0; i < archRows.length; i++) {
        const occurred = formatDateCell_(archRows[i][0]);
        if (occurred && occurred < cutoffISO) archIndices.push(i + 2);
      }
      deletedArchive = deleteRowIndicesBatched_(archiveSheet, archIndices);
    }

    const newVer = bumpDataVersion_();
    return {
      ok: true,
      months: months,
      cutoffDate: cutoffISO,
      deletedData: deletedData,
      deletedArchive: deletedArchive,
      totalDeleted: deletedData + deletedArchive,
      data: getInitialData_(true, newVer)
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 供 Apps Script 時間驅動觸發條件使用（建議每月 1 號自動執行一次）
 * 自動清理超過 12 個月且已結案（已完成／僅供知悉）的過舊事件
 */
function scheduledCleanupOldRecords() {
  const res = cleanupOldRecords_(12);
  Logger.log('定期清理完成：cutoff=' + res.cutoffDate + ', 主表清理=' + res.deletedData + ', 封存表清理=' + res.deletedArchive);
  return res;
}

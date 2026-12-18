/**
 * 注春股份有限公司 — 量規儀器與生產設備校正管理系統 (Google Apps Script V8 後端)
 * =====================================================================
 * 【公司 Google 帳戶快速建置步驟】
 * 1. 用公司 Google 帳戶建立一份空白 Google 試算表（例如命名：「P-006 量規儀器校正管理資料庫」）。
 * 2. 點上方選單「擴充功能 → Apps Script」，將本檔完整貼入 Code.gs 並按 Ctrl+S 存檔。
 * 3. （選用）左側「專案設定 → 指令碼屬性」新增：
 *    - 屬性：ACCESS_KEY    值：廠內共用暗號（與進料驗收 V2 相同即可；若暫不設定則免暗號測試）
 * 4. 點上方函式選單選擇 `initSpreadsheetSheets` 按「執行」授權一次（會自動建立 4 張工作表與外校報告資料夾）。
 * 5. 點右上「部署 → 新增部署作業 → 類型選『網頁應用程式』」：
 *    - 執行身分：我（公司帳戶）
 *    - 誰可以存取：所有人
 *    - 按「部署」並複製產生的 `/exec` 網址。
 * 6. 開啟前端網頁 →「設定」分頁 → 貼上 `/exec` 網址與暗號 → 按「一鍵匯入 96 台初始資料」，即完成上線！
 *
 * 【日後啟用 LINE WORKS 自動到期提醒】
 * 1. 於網頁「設定」分頁填入 LINE WORKS Webhook URL 並開啟通知。
 * 2. 在 Apps Script 編輯器執行一次 `setupWeeklyReminderTrigger()`，每週一 08:30 自動推播到期清單。
 */

const TZ = 'Asia/Taipei';
const SPREADSHEET_ID = ''; // 綁定於公司試算表時留空即可自動使用 ActiveSpreadsheet
const REPORT_FOLDER_NAME = '儀器外校報告PDF';
const ARCHIVE_FOLDER_NAME = '儀器校正_歷史封存';

const SHEET_INSTRUMENTS = '儀器設備主檔';
const SHEET_CALIBRATIONS = '校正紀錄';
const SHEET_AUDIT = '儀器異動日誌';
const SHEET_SETTINGS = '系統設定';

const INST_HEADERS = [
  '永久ID', '儀器編號', '儀器名稱', '主檔類別', '表單樣式',
  '量測範圍', '廠牌及型號', '購置日期', '允收文字', '允收值1',
  '允收值2', '含邊界允收', '使用地點', '使用單位', '校驗週期',
  '週期月數', '最小單位', '使用狀況', '驗證範圍', '標準件',
  '標籤尺寸', '含QR', '預設標準值JSON', '預設單位JSON', '曾用編號JSON', '備註', '廠區'
];

const CAL_HEADERS = [
  '紀錄ID', '永久ID', '儀器編號', '表單樣式', '校正日期',
  '下次校正日期', '校驗者JSON', '是否外校', '使用標準件JSON', '量測明細JSON',
  '判定結果', '報告編號', '外校報告連結', '備註', '確認者',
  '確認時間', '主管', '核准時間', '是否複校', '廠區'
];

const AUDIT_HEADERS = [
  '日誌ID', '時間', '永久ID', '儀器編號', '異動類型', '操作者', '詳細內容'
];

const SETTING_HEADERS = ['設定鍵', '設定值'];

const PROP_DATA_VER = 'CALIBRATION_V2_DATA_VER';

// ==================== 試算表初始化與工具 ====================

function getSpreadsheet_() {
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active && (!SPREADSHEET_ID || active.getId() === SPREADSHEET_ID)) {
      return active;
    }
  } catch (_) {}
  if (SPREADSHEET_ID) return SpreadsheetApp.openById(SPREADSHEET_ID);
  throw new Error('找不到綁定的 Google 試算表，請由公司試算表的「擴充功能 → Apps Script」開啟，或填入 SPREADSHEET_ID');
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#0f172a')
      .setFontColor('#ffffff');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < headers.length) {
    // 自動補齊 v2.0 新增欄位標題（如「廠區」），完全保留舊資料
    const missingStart = sh.getLastColumn() + 1;
    const missingHeaders = headers.slice(missingStart - 1);
    sh.getRange(1, missingStart, 1, missingHeaders.length)
      .setValues([missingHeaders])
      .setFontWeight('bold')
      .setBackground('#0f172a')
      .setFontColor('#ffffff');
  }
  return sh;
}

/**
 * 首次建置時於 Apps Script 編輯器手動執行一次，自動建立工作表與雲端資料夾並完成授權。
 */
function initSpreadsheetSheets() {
  const ss = getSpreadsheet_();
  ensureSheet_(ss, SHEET_INSTRUMENTS, INST_HEADERS);
  ensureSheet_(ss, SHEET_CALIBRATIONS, CAL_HEADERS);
  ensureSheet_(ss, SHEET_AUDIT, AUDIT_HEADERS);
  ensureSheet_(ss, SHEET_SETTINGS, SETTING_HEADERS);
  getOrCreateReportFolder_();
  getOrCreateArchiveFolder_('');
  bumpVersion_();
  Logger.log('初始化完成！工作表、外校報告資料夾與歷史封存資料夾皆已就緒。');
}

function getOrCreateReportFolder_() {
  const iter = DriveApp.getFoldersByName(REPORT_FOLDER_NAME);
  if (iter.hasNext()) return iter.next();
  return DriveApp.createFolder(REPORT_FOLDER_NAME);
}

function getOrCreateArchiveFolder_(folderId) {
  if (folderId) {
    try { return DriveApp.getFolderById(String(folderId).trim()); } catch (_) {}
  }
  const iter = DriveApp.getFoldersByName(ARCHIVE_FOLDER_NAME);
  if (iter.hasNext()) return iter.next();
  return DriveApp.createFolder(ARCHIVE_FOLDER_NAME);
}

function getDataVersion_() {
  return String(PropertiesService.getScriptProperties().getProperty(PROP_DATA_VER) || '1');
}

function bumpVersion_() {
  const v = String(Date.now());
  PropertiesService.getScriptProperties().setProperty(PROP_DATA_VER, v);
  return v;
}

function getTodayISO_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

function getNowISO_() {
  return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss+08:00");
}

function safeJsonParse_(raw, fallback) {
  if (!raw) return fallback;
  try { return JSON.parse(String(raw)); } catch (_) { return fallback; }
}

function toBool_(v) {
  if (v === true || v === 1) return true;
  const s = String(v || '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === '是' || s === 'y';
}

function formatDateCell_(v) {
  if (!v) return '';
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  }
  return String(v).trim();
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

function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  const reqKey = String(params.key || '').trim();
  if (!isAuthorized_(reqKey)) {
    return jsonOutput_({ ok: false, code: 'AUTH_FAILED', error: '暗號錯誤或未授權' });
  }
  const action = String(params.action || 'getBundle').trim();
  try {
    const res = dispatchApi_(action, params);
    return jsonOutput_(Object.assign({ ok: true }, res));
  } catch (err) {
    return jsonOutput_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    const params = (e && e.parameter) ? e.parameter : {};
    const reqKey = String((payload && (payload.accessKey || payload.key)) || params.key || '').trim();
    if (!isAuthorized_(reqKey)) {
      return jsonOutput_({ ok: false, code: 'AUTH_FAILED', error: '暗號錯誤或未授權' });
    }
    const action = String((payload && payload.action) || params.action || '').trim();
    if (!action) throw new Error('缺少 action 參數');
    const res = dispatchApi_(action, payload);
    return jsonOutput_(Object.assign({ ok: true }, res));
  } catch (err) {
    return jsonOutput_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function dispatchApi_(action, payload) {
  switch (action) {
    case 'ping':
      return { version: getDataVersion_(), todayStr: getTodayISO_(), spreadsheetName: getSpreadsheet_().getName() };
    case 'getBundle':
      return getBundle();
    case 'saveInstrument':
      return saveInstrument(payload);
    case 'batchUpdateInstruments':
      return batchUpdateInstruments(payload);
    case 'changeInstrumentCode':
      return changeInstrumentCode(payload);
    case 'updateInstrumentStatus':
      return updateInstrumentStatus(payload);
    case 'saveCalibration':
      return saveCalibration(payload);
    case 'deleteCalibration':
      return deleteCalibration(payload);
    case 'batchSign':
      return batchSign(payload);
    case 'saveSignature':
      return saveSignature(payload);
    case 'saveSettings':
      return saveSettings(payload);
    case 'importSeedData':
      return importSeedData(payload);
    case 'archiveOldRecords':
      return archiveOldRecords(payload);
    case 'testLineWorks':
      return testLineWorks(payload);
    default:
      throw new Error('不支援的 action：' + action);
  }
}

// ==================== 讀取完整資料包 ====================

function inferPlant_(val, uid) {
  const s = String(val || '').trim();
  if (s === '香山' || s === '注春') return s;
  return String(uid || '').indexOf('XS-') === 0 ? '香山' : '注春';
}

function readInstruments_(ss) {
  const sh = ensureSheet_(ss, SHEET_INSTRUMENTS, INST_HEADERS);
  const lastRow = sh.getLastRow();
  if (lastRow <= 1) return [];
  const vals = sh.getRange(2, 1, lastRow - 1, INST_HEADERS.length).getValues();
  return vals.filter(r => String(r[0] || '').trim() !== '').map(r => {
    const uid = String(r[0] || '').trim();
    return {
      uid: uid,
      code: String(r[1] || '').trim(),
      name: String(r[2] || '').trim(),
      masterGroup: String(r[3] || 'instrument').trim(),
      formType: String(r[4] || 'other').trim(),
      range: String(r[5] || '').trim(),
      brandModel: String(r[6] || '').trim(),
      purchaseDate: formatDateCell_(r[7]),
      toleranceText: String(r[8] || '').trim(),
      toleranceValue: r[9] === '' ? null : Number(r[9]),
      toleranceValue2: r[10] === '' ? null : Number(r[10]),
      toleranceInclusive: toBool_(r[11]),
      location: String(r[12] || '').trim(),
      department: String(r[13] || '').trim(),
      cycle: String(r[14] || '免校').trim(),
      cycleMonths: Number(r[15] || 0),
      minUnit: String(r[16] || '').trim(),
      status: String(r[17] || '使用中').trim(),
      scope: String(r[18] || '驗證範圍內').trim(),
      isStandard: toBool_(r[19]),
      labelSize: String(r[20] || '50x30').trim(),
      useQr: toBool_(r[21]),
      stdValues: safeJsonParse_(r[22], []),
      stdUnits: safeJsonParse_(r[23], []),
      previousCodes: safeJsonParse_(r[24], []),
      note: String(r[25] || '').trim(),
      plant: inferPlant_(r[26], uid)
    };
  });
}

function instrumentToRow_(inst) {
  const uid = String(inst.uid || '');
  return [
    uid,
    String(inst.code || ''),
    String(inst.name || ''),
    String(inst.masterGroup || 'instrument'),
    String(inst.formType || 'other'),
    String(inst.range || ''),
    String(inst.brandModel || ''),
    String(inst.purchaseDate || ''),
    String(inst.toleranceText || ''),
    inst.toleranceValue === null || inst.toleranceValue === undefined || inst.toleranceValue === '' ? '' : Number(inst.toleranceValue),
    inst.toleranceValue2 === null || inst.toleranceValue2 === undefined || inst.toleranceValue2 === '' ? '' : Number(inst.toleranceValue2),
    Boolean(inst.toleranceInclusive),
    String(inst.location || ''),
    String(inst.department || ''),
    String(inst.cycle || '免校'),
    Number(inst.cycleMonths || 0),
    String(inst.minUnit || ''),
    String(inst.status || '使用中'),
    String(inst.scope || '驗證範圍內'),
    Boolean(inst.isStandard),
    String(inst.labelSize || '50x30'),
    Boolean(inst.useQr),
    JSON.stringify(Array.isArray(inst.stdValues) ? inst.stdValues : []),
    JSON.stringify(Array.isArray(inst.stdUnits) ? inst.stdUnits : []),
    JSON.stringify(Array.isArray(inst.previousCodes) ? inst.previousCodes : []),
    String(inst.note || ''),
    inferPlant_(inst.plant, uid)
  ];
}

function readCalibrations_(ss) {
  const sh = ensureSheet_(ss, SHEET_CALIBRATIONS, CAL_HEADERS);
  const lastRow = sh.getLastRow();
  if (lastRow <= 1) return [];
  const vals = sh.getRange(2, 1, lastRow - 1, CAL_HEADERS.length).getValues();
  return vals.filter(r => String(r[0] || '').trim() !== '').map(r => {
    const uid = String(r[1] || '').trim();
    return {
      id: String(r[0] || '').trim(),
      uid: uid,
      code: String(r[2] || '').trim(),
      formType: String(r[3] || '').trim(),
      date: formatDateCell_(r[4]),
      nextDate: formatDateCell_(r[5]),
      calibrators: safeJsonParse_(r[6], []),
      isExternal: toBool_(r[7]),
      stdRefs: safeJsonParse_(r[8], []),
      points: safeJsonParse_(r[9], []),
      result: String(r[10] || '').trim(),
      reportNo: String(r[11] || '').trim(),
      reportUrl: String(r[12] || '').trim(),
      note: String(r[13] || '').trim(),
      confirmedBy: String(r[14] || '').trim(),
      confirmedAt: String(r[15] || '').trim(),
      approvedBy: String(r[16] || '').trim(),
      approvedAt: String(r[17] || '').trim(),
      isRetest: toBool_(r[18]),
      plant: inferPlant_(r[19], uid)
    };
  });
}

function calibrationToRow_(cal) {
  const uid = String(cal.uid || '');
  return [
    String(cal.id || ''),
    uid,
    String(cal.code || ''),
    String(cal.formType || ''),
    String(cal.date || ''),
    String(cal.nextDate || ''),
    JSON.stringify(Array.isArray(cal.calibrators) ? cal.calibrators : []),
    Boolean(cal.isExternal),
    JSON.stringify(Array.isArray(cal.stdRefs) ? cal.stdRefs : []),
    JSON.stringify(Array.isArray(cal.points) ? cal.points : []),
    String(cal.result || ''),
    String(cal.reportNo || ''),
    String(cal.reportUrl || ''),
    String(cal.note || ''),
    String(cal.confirmedBy || ''),
    String(cal.confirmedAt || ''),
    String(cal.approvedBy || ''),
    String(cal.approvedAt || ''),
    Boolean(cal.isRetest),
    inferPlant_(cal.plant, uid)
  ];
}

function readAuditLogs_(ss) {
  const sh = ensureSheet_(ss, SHEET_AUDIT, AUDIT_HEADERS);
  const lastRow = sh.getLastRow();
  if (lastRow <= 1) return [];
  const vals = sh.getRange(2, 1, lastRow - 1, AUDIT_HEADERS.length).getValues();
  return vals.filter(r => String(r[0] || '').trim() !== '').map(r => ({
    id: String(r[0] || ''),
    timestamp: String(r[1] || ''),
    uid: String(r[2] || ''),
    code: String(r[3] || ''),
    action: String(r[4] || ''),
    operator: String(r[5] || ''),
    detail: String(r[6] || '')
  })).reverse();
}

function appendAuditLog_(ss, uid, code, action, operator, detail) {
  const sh = ensureSheet_(ss, SHEET_AUDIT, AUDIT_HEADERS);
  const log = {
    id: 'LOG-' + Date.now() + '-' + Math.floor(Math.random() * 900 + 100),
    timestamp: getNowISO_(),
    uid: String(uid || ''),
    code: String(code || ''),
    action: String(action || ''),
    operator: String(operator || '系統'),
    detail: String(detail || '')
  };
  sh.appendRow([log.id, log.timestamp, log.uid, log.code, log.action, log.operator, log.detail]);
  return log;
}

function readSettingsMap_(ss) {
  const sh = ensureSheet_(ss, SHEET_SETTINGS, SETTING_HEADERS);
  const lastRow = sh.getLastRow();
  const map = {};
  if (lastRow > 1) {
    const vals = sh.getRange(2, 1, lastRow - 1, 2).getValues();
    vals.forEach(r => {
      const k = String(r[0] || '').trim();
      if (k) map[k] = String(r[1] || '');
    });
  }
  const staff = safeJsonParse_(map.staff, ['黃鈺婷', '蔡昕岑', '羅懷恩', '田裕僑', '亞諾士']);
  const staffProfiles = safeJsonParse_(map.staffProfiles, [
    { name: '黃鈺婷', role: '校驗/確認' },
    { name: '蔡昕岑', role: '校驗/確認' },
    { name: '羅懷恩', role: '檢查員' },
    { name: '田裕僑', role: '主管' },
    { name: '亞諾士', role: '外校機構' }
  ]);
  const lineWorks = safeJsonParse_(map.lineWorks, {
    enabled: false,
    webhookUrl: '',
    remindDays: 30,
    stdRemindDays: 45
  });
  const maintenance = safeJsonParse_(map.maintenance, {
    retentionDays: 1825,
    archiveFolderId: '',
    lastArchiveAt: '',
    lastArchiveFolderUrl: ''
  });
  const signatures = {};
  Object.keys(map).forEach(k => {
    if (k.indexOf('sig:') === 0) {
      signatures[k.slice(4)] = map[k];
    }
  });
  return { staff, staffProfiles, lineWorks, maintenance, signatures };
}

function upsertSettingKey_(ss, key, valueStr) {
  const sh = ensureSheet_(ss, SHEET_SETTINGS, SETTING_HEADERS);
  const lastRow = sh.getLastRow();
  if (lastRow > 1) {
    const keys = sh.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0] || '').trim() === key) {
        sh.getRange(i + 2, 2).setValue(valueStr);
        return;
      }
    }
  }
  sh.appendRow([key, valueStr]);
}

function getBundle() {
  const ss = getSpreadsheet_();
  const cfg = readSettingsMap_(ss);
  return {
    version: getDataVersion_(),
    todayStr: getTodayISO_(),
    spreadsheetName: ss.getName(),
    instruments: readInstruments_(ss),
    calibrations: readCalibrations_(ss),
    auditLogs: readAuditLogs_(ss),
    settings: {
      staff: cfg.staff,
      staffProfiles: cfg.staffProfiles,
      lineWorks: cfg.lineWorks,
      maintenance: cfg.maintenance
    },
    signatures: cfg.signatures
  };
}

// ==================== 儀器設備 CRUD 與異動日誌 ====================

function findRowIndexByCol1_(sh, targetId) {
  const lastRow = sh.getLastRow();
  if (lastRow <= 1) return -1;
  const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === targetId) return i + 2;
  }
  return -1;
}

function saveInstrument(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ensureSheet_(ss, SHEET_INSTRUMENTS, INST_HEADERS);
    const inst = payload.instrument;
    if (!inst || !inst.code) throw new Error('缺少儀器編號');
    const operator = String(payload.operator || '現場人員');

    const plant = inferPlant_(inst.plant, inst.uid);
    inst.plant = plant;
    const isNew = !inst.uid;
    if (isNew) {
      const pfx = (plant === '香山' ? 'XS-' : '') + (inst.masterGroup === 'equipment' ? 'EQP-' : 'INS-');
      inst.uid = pfx + Date.now().toString().slice(-6);
    }
    const rowVals = instrumentToRow_(inst);
    const rowIdx = findRowIndexByCol1_(sh, inst.uid);
    if (rowIdx > 0) {
      sh.getRange(rowIdx, 1, 1, INST_HEADERS.length).setValues([rowVals]);
      appendAuditLog_(ss, inst.uid, inst.code, '修改資料', operator, payload.reason || ('[' + plant + '] 更新基本資料（' + inst.name + '）'));
    } else {
      sh.appendRow(rowVals);
      appendAuditLog_(ss, inst.uid, inst.code, '新增儀器', operator, '[' + plant + '] 新增 ' + inst.name + '（' + (inst.location || '未設地點') + '，週期：' + inst.cycle + '）');
    }
    return { instrument: inst, version: bumpVersion_() };
  } finally {
    lock.releaseLock();
  }
}

function changeInstrumentCode(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ensureSheet_(ss, SHEET_INSTRUMENTS, INST_HEADERS);
    const uid = String(payload.uid || '').trim();
    const newCode = String(payload.newCode || '').trim();
    const reason = String(payload.reason || '').trim();
    const operator = String(payload.operator || '現場人員');
    if (!uid || !newCode) throw new Error('缺少永久ID或新編號');

    const rowIdx = findRowIndexByCol1_(sh, uid);
    if (rowIdx < 0) throw new Error('找不到該儀器：' + uid);

    const instruments = readInstruments_(ss);
    const inst = instruments.find(x => x.uid === uid);
    const targetPlant = inferPlant_(inst && inst.plant, uid);
    if (instruments.some(x => x.code === newCode && x.uid !== uid && inferPlant_(x.plant, x.uid) === targetPlant)) {
      throw new Error('同廠區內新編號已存在：' + newCode);
    }
    const oldCode = inst.code;
    if (!Array.isArray(inst.previousCodes)) inst.previousCodes = [];
    if (oldCode && inst.previousCodes.indexOf(oldCode) === -1) {
      inst.previousCodes.push(oldCode);
    }
    inst.code = newCode;
    if (payload.newLocation !== undefined && payload.newLocation !== '') {
      inst.location = String(payload.newLocation);
    }
    sh.getRange(rowIdx, 1, 1, INST_HEADERS.length).setValues([instrumentToRow_(inst)]);

    // 同步更新校正紀錄中的儀器編號顯示（底層仍以永久ID連結不斷鏈）
    const calSh = ensureSheet_(ss, SHEET_CALIBRATIONS, CAL_HEADERS);
    const calLast = calSh.getLastRow();
    if (calLast > 1) {
      const calUids = calSh.getRange(2, 2, calLast - 1, 1).getValues();
      for (let i = 0; i < calUids.length; i++) {
        if (String(calUids[i][0] || '').trim() === uid) {
          calSh.getRange(i + 2, 3).setValue(newCode);
        }
      }
    }

    appendAuditLog_(ss, uid, newCode, '編號變更', operator, '原編號 ' + oldCode + ' → 新編號 ' + newCode + (reason ? '（原因：' + reason + '）' : ''));
    return { instrument: inst, version: bumpVersion_() };
  } finally {
    lock.releaseLock();
  }
}

function updateInstrumentStatus(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ensureSheet_(ss, SHEET_INSTRUMENTS, INST_HEADERS);
    const uid = String(payload.uid || '').trim();
    const nextStatus = String(payload.status || '').trim();
    const reason = String(payload.reason || '').trim();
    const operator = String(payload.operator || '現場人員');
    const rowIdx = findRowIndexByCol1_(sh, uid);
    if (rowIdx < 0) throw new Error('找不到該儀器：' + uid);

    const oldStatus = String(sh.getRange(rowIdx, 18).getValue() || '');
    const code = String(sh.getRange(rowIdx, 2).getValue() || '');
    sh.getRange(rowIdx, 18).setValue(nextStatus);
    if (reason) {
      const oldNote = String(sh.getRange(rowIdx, 26).getValue() || '').trim();
      const stamp = Utilities.formatDate(new Date(), TZ, 'yyyy/MM/dd');
      const merged = oldNote ? (oldNote + '；' + stamp + ' ' + nextStatus + '：' + reason) : (stamp + ' ' + nextStatus + '：' + reason);
      sh.getRange(rowIdx, 26).setValue(merged);
    }
    appendAuditLog_(ss, uid, code, '狀態變更', operator, oldStatus + ' → ' + nextStatus + (reason ? '（' + reason + '）' : ''));
    return { uid: uid, status: nextStatus, version: bumpVersion_() };
  } finally {
    lock.releaseLock();
  }
}

// ==================== 外校報告上傳至公司 Google Drive ====================

function saveReportFileToDrive_(fileBase64, fileName, mimeType) {
  const folder = getOrCreateReportFolder_();
  let cleanB64 = String(fileBase64 || '');
  let detectedMime = mimeType || 'application/pdf';
  const m = cleanB64.match(/^data:([^;]+);base64,(.+)$/);
  if (m) {
    detectedMime = m[1];
    cleanB64 = m[2];
  }
  const bytes = Utilities.base64Decode(cleanB64);
  const safeName = String(fileName || ('外校報告_' + Date.now() + '.pdf')).replace(/[\\/:*?"<>|]/g, '_');
  const blob = Utilities.newBlob(bytes, detectedMime, safeName);
  const file = folder.createFile(blob);
  // 讓公司內部點開連結即可直接檢視（若公司網域政策限制，可於資料夾權限統一管理）
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (_) {}
  return file.getUrl();
}

// ==================== 校正紀錄 CRUD 與批次簽核 ====================

function saveCalibration(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ensureSheet_(ss, SHEET_CALIBRATIONS, CAL_HEADERS);
    const cal = payload.calibration;
    if (!cal || !cal.uid || !cal.date) throw new Error('缺少儀器或校正日期');
    const operator = String(payload.operator || (Array.isArray(cal.calibrators) ? cal.calibrators.join('/') : '現場人員'));

    // 若有夾帶外校報告 PDF / 圖片，存進公司 Google Drive
    if (payload.reportFileBase64) {
      const extName = payload.reportFileName || (cal.code + '_' + cal.date + '.pdf');
      cal.reportUrl = saveReportFileToDrive_(payload.reportFileBase64, extName, payload.reportFileMime);
    }

    if (!cal.id) {
      cal.id = 'CAL-' + String(cal.date).replace(/-/g, '') + '-' + Date.now().toString().slice(-4);
    }

    const rowVals = calibrationToRow_(cal);
    const rowIdx = findRowIndexByCol1_(sh, cal.id);
    if (rowIdx > 0) {
      sh.getRange(rowIdx, 1, 1, CAL_HEADERS.length).setValues([rowVals]);
    } else {
      sh.appendRow(rowVals);
    }

    // 異常連動暫停使用 或 維修複校合格連動恢復使用
    if (payload.linkStatusChange) {
      const instSh = ensureSheet_(ss, SHEET_INSTRUMENTS, INST_HEADERS);
      const instRow = findRowIndexByCol1_(instSh, cal.uid);
      if (instRow > 0) {
        const prevSt = String(instSh.getRange(instRow, 18).getValue() || '');
        const nextSt = String(payload.linkStatusChange);
        if (prevSt !== nextSt) {
          instSh.getRange(instRow, 18).setValue(nextSt);
          appendAuditLog_(ss, cal.uid, cal.code, '校正連動狀態', operator,
            prevSt + ' → ' + nextSt + '（校正日期 ' + cal.date + '，結果：' + cal.result + (cal.isRetest ? ' / 複校' : '') + '）');
        }
      }
    }

    // 若校正異常且已啟用 LINE WORKS，立即發送異常通知
    if (cal.result === '不合格' || cal.result === '故障') {
      try {
        const cfg = readSettingsMap_(ss);
        if (cfg.lineWorks && cfg.lineWorks.enabled && cfg.lineWorks.webhookUrl) {
          sendLineWorksMessage_(cfg.lineWorks.webhookUrl,
            '⚠️【儀器校正異常通知】\n儀器：' + cal.code + '\n日期：' + cal.date + '\n結果：' + cal.result +
            '\n校驗者：' + (cal.calibrators || []).join('/') +
            (payload.linkStatusChange ? '\n狀態已連動變更為：' + payload.linkStatusChange : '') +
            (cal.note ? '\n備註：' + cal.note : ''));
        }
      } catch (_) {}
    }

    return { calibration: cal, version: bumpVersion_() };
  } finally {
    lock.releaseLock();
  }
}

function deleteCalibration(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ensureSheet_(ss, SHEET_CALIBRATIONS, CAL_HEADERS);
    const id = String(payload.id || '').trim();
    const rowIdx = findRowIndexByCol1_(sh, id);
    if (rowIdx < 0) throw new Error('找不到校正紀錄：' + id);
    const uid = String(sh.getRange(rowIdx, 2).getValue() || '');
    const code = String(sh.getRange(rowIdx, 3).getValue() || '');
    const date = formatDateCell_(sh.getRange(rowIdx, 5).getValue());
    sh.deleteRow(rowIdx);
    appendAuditLog_(ss, uid, code, '刪除校正紀錄', String(payload.operator || '現場人員'), '刪除紀錄 ' + id + '（' + date + '）');
    return { deletedId: id, version: bumpVersion_() };
  } finally {
    lock.releaseLock();
  }
}

function batchSign(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ensureSheet_(ss, SHEET_CALIBRATIONS, CAL_HEADERS);
    const ids = Array.isArray(payload.ids) ? payload.ids : [];
    const role = String(payload.role || 'confirm'); // 'confirm' | 'approve'
    const isClear = Boolean(payload.clear);
    const signer = isClear ? '' : String(payload.signer || '').trim();
    if (!ids.length || (!isClear && !signer)) throw new Error('缺少簽核紀錄或簽核人姓名');

    const lastRow = sh.getLastRow();
    if (lastRow <= 1) return { signedCount: 0, version: getDataVersion_() };
    const idSet = {};
    ids.forEach(x => { idSet[String(x)] = true; });
    const allIds = sh.getRange(2, 1, lastRow - 1, 1).getValues();
    const nowStr = isClear ? '' : getNowISO_();
    let count = 0;

    for (let i = 0; i < allIds.length; i++) {
      const rid = String(allIds[i][0] || '').trim();
      if (idSet[rid]) {
        const r = i + 2;
        if (role === 'approve') {
          sh.getRange(r, 17, 1, 2).setValues([[signer, nowStr]]);
        } else {
          sh.getRange(r, 15, 1, 2).setValues([[signer, nowStr]]);
        }
        count++;
      }
    }
    return { signedCount: count, signedAt: nowStr, version: bumpVersion_() };
  } finally {
    lock.releaseLock();
  }
}

function batchUpdateInstruments(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const sh = ensureSheet_(ss, SHEET_INSTRUMENTS, INST_HEADERS);
    const list = Array.isArray(payload.instruments) ? payload.instruments : [];
    const operator = String(payload.operator || '現場人員');
    const summary = String(payload.summary || '');
    if (!list.length) return { updatedCount: 0, version: getDataVersion_() };

    const lastRow = sh.getLastRow();
    const rowMap = {};
    if (lastRow > 1) {
      sh.getRange(2, 1, lastRow - 1, 1).getValues().forEach((r, idx) => {
        rowMap[String(r[0] || '').trim()] = idx + 2;
      });
    }
    let count = 0;
    list.forEach(inst => {
      const rIdx = rowMap[String(inst.uid || '').trim()];
      if (rIdx) {
        sh.getRange(rIdx, 1, 1, INST_HEADERS.length).setValues([instrumentToRow_(inst)]);
        count++;
      }
    });
    if (count > 0) {
      appendAuditLog_(ss, 'BATCH', count + '台設備', '批次編輯', operator,
        summary || ('批次更新 ' + count + ' 台設備基本資料'));
    }
    return { updatedCount: count, version: bumpVersion_() };
  } finally {
    lock.releaseLock();
  }
}

// ==================== 簽名檔、設定與初始資料批次匯入 ====================

function saveSignature(payload) {
  const ss = getSpreadsheet_();
  const name = String(payload.name || '').trim();
  const dataUrl = String(payload.dataUrl || '').trim();
  if (!name || !dataUrl) throw new Error('缺少姓名或簽名圖片');
  upsertSettingKey_(ss, 'sig:' + name, dataUrl);
  return { name: name, version: bumpVersion_() };
}

function saveSettings(payload) {
  const ss = getSpreadsheet_();
  if (Array.isArray(payload.staff)) {
    upsertSettingKey_(ss, 'staff', JSON.stringify(payload.staff));
  }
  if (Array.isArray(payload.staffProfiles)) {
    upsertSettingKey_(ss, 'staffProfiles', JSON.stringify(payload.staffProfiles));
  }
  if (payload.lineWorks && typeof payload.lineWorks === 'object') {
    upsertSettingKey_(ss, 'lineWorks', JSON.stringify(payload.lineWorks));
  }
  if (payload.maintenance && typeof payload.maintenance === 'object') {
    const prev = readSettingsMap_(ss).maintenance || {};
    const merged = Object.assign({}, prev, payload.maintenance);
    merged.retentionDays = Math.max(180, Number(merged.retentionDays || 1825));
    upsertSettingKey_(ss, 'maintenance', JSON.stringify(merged));
  }
  return { version: bumpVersion_() };
}

/**
 * 冪等匯入初始資料（從網頁端點一下即可把缺少的儀器與歷史紀錄寫入公司試算表，絕不覆蓋既有紀錄）
 */
function importSeedData(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = getSpreadsheet_();
    const instSh = ensureSheet_(ss, SHEET_INSTRUMENTS, INST_HEADERS);
    const calSh = ensureSheet_(ss, SHEET_CALIBRATIONS, CAL_HEADERS);

    const overwrite = Boolean(payload.overwrite);
    const instruments = Array.isArray(payload.instruments) ? payload.instruments : [];
    const calibrations = Array.isArray(payload.calibrations) ? payload.calibrations : [];

    if (overwrite) {
      if (instSh.getLastRow() > 1) instSh.getRange(2, 1, instSh.getLastRow() - 1, INST_HEADERS.length).clearContent();
      if (calSh.getLastRow() > 1) calSh.getRange(2, 1, calSh.getLastRow() - 1, CAL_HEADERS.length).clearContent();
    }

    const existingUids = {};
    if (!overwrite && instSh.getLastRow() > 1) {
      instSh.getRange(2, 1, instSh.getLastRow() - 1, 1).getValues().forEach(r => { existingUids[String(r[0])] = true; });
    }
    const newInstRows = instruments.filter(x => !existingUids[x.uid]).map(instrumentToRow_);
    if (newInstRows.length > 0) {
      instSh.getRange(instSh.getLastRow() + 1, 1, newInstRows.length, INST_HEADERS.length).setValues(newInstRows);
    }

    const existingCalIds = {};
    if (!overwrite && calSh.getLastRow() > 1) {
      calSh.getRange(2, 1, calSh.getLastRow() - 1, 1).getValues().forEach(r => { existingCalIds[String(r[0])] = true; });
    }
    const newCalRows = calibrations.filter(x => !existingCalIds[x.id]).map(calibrationToRow_);
    if (newCalRows.length > 0) {
      calSh.getRange(calSh.getLastRow() + 1, 1, newCalRows.length, CAL_HEADERS.length).setValues(newCalRows);
    }

    if (Array.isArray(payload.defaultStaff)) {
      upsertSettingKey_(ss, 'staff', JSON.stringify(payload.defaultStaff));
    }

    appendAuditLog_(ss, 'SYSTEM', 'ALL', '初始匯入', String(payload.operator || '管理員'),
      '匯入儀器 ' + newInstRows.length + ' 台、歷史校正紀錄 ' + newCalRows.length + ' 筆');

    return {
      importedInstruments: newInstRows.length,
      importedCalibrations: newCalRows.length,
      version: bumpVersion_()
    };
  } finally {
    lock.releaseLock();
  }
}

// ==================== 歷史資料封存（預設保留 5 年 / 1825 天） ====================

function shiftDateISO_(isoDate, deltaDays) {
  const parts = String(isoDate).split('-').map(Number);
  const d = new Date(parts[0], (parts[1] || 1) - 1, (parts[2] || 1) + Number(deltaDays || 0));
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}

function appendRowsToArchiveSheet_(folder, fileName, headers, rows) {
  if (!rows || !rows.length) return null;
  const existing = folder.getFilesByName(fileName);
  let archiveSS;
  if (existing.hasNext()) {
    archiveSS = SpreadsheetApp.openById(existing.next().getId());
  } else {
    archiveSS = SpreadsheetApp.create(fileName);
    try {
      DriveApp.getFileById(archiveSS.getId()).moveTo(folder);
    } catch (_) {}
  }
  const archSh = archiveSS.getSheets()[0];
  if (archSh.getLastRow() === 0) {
    archSh.getRange(1, 1, 1, headers.length).setValues([headers]);
    archSh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0f172a').setFontColor('#ffffff');
    archSh.setFrozenRows(1);
  }
  archSh.getRange(archSh.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
  SpreadsheetApp.flush();
  return archiveSS.getUrl();
}

/**
 * 封存超過保留天數的歷史校正紀錄與異動日誌至專屬雲端資料夾（先備份確認成功再從主表移除）：
 * 防呆保護：
 * 1. 每台「非報廢」儀器永遠保留最新 1 筆校正紀錄於主表，不中斷到期計算。
 * 2. 未完成「確認者＋主管」雙簽核之紀錄不封存。
 * 3. 儀器設備主檔永久保留，外校 PDF 連結完整保留於封存檔內。
 */
function archiveOldRecords(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = getSpreadsheet_();
    const cfg = readSettingsMap_(ss);
    const maint = cfg.maintenance || {};
    const retentionDays = Math.max(180, Number((payload && payload.retentionDays) || maint.retentionDays || 1825));
    const folderId = String((payload && payload.archiveFolderId) !== undefined ? payload.archiveFolderId : (maint.archiveFolderId || '')).trim();
    const cutoffISO = shiftDateISO_(getTodayISO_(), -retentionDays);

    const targetFolder = getOrCreateArchiveFolder_(folderId);
    const folderUrl = targetFolder.getUrl();
    const folderName = targetFolder.getName();

    // 1. 找出每台非報廢儀器的最新 1 筆校正紀錄 ID（強制保護不封存）
    const instruments = readInstruments_(ss);
    const activeUidSet = {};
    instruments.forEach(inst => {
      if (inst.status !== '報廢') activeUidSet[inst.uid] = true;
    });

    const calSh = ensureSheet_(ss, SHEET_CALIBRATIONS, CAL_HEADERS);
    const calLast = calSh.getLastRow();
    const calByYear = {};
    const calRowsToDelete = [];
    let skippedUnsigned = 0;
    let skippedLatest = 0;

    if (calLast > 1) {
      const vals = calSh.getRange(2, 1, calLast - 1, CAL_HEADERS.length).getValues();
      const latestIdByUid = {};
      const latestDateByUid = {};
      vals.forEach(r => {
        const id = String(r[0] || '').trim();
        const uid = String(r[1] || '').trim();
        const dISO = formatDateCell_(r[4]);
        if (!id || !uid || !dISO) return;
        if (!latestDateByUid[uid] || dISO >= latestDateByUid[uid]) {
          latestDateByUid[uid] = dISO;
          latestIdByUid[uid] = id;
        }
      });

      for (let i = 0; i < vals.length; i++) {
        const r = vals[i];
        const id = String(r[0] || '').trim();
        const uid = String(r[1] || '').trim();
        const dISO = formatDateCell_(r[4]);
        if (!id || !dISO || dISO >= cutoffISO) continue;
        if (activeUidSet[uid] && latestIdByUid[uid] === id) {
          skippedLatest++;
          continue;
        }
        const confirmedBy = String(r[14] || '').trim();
        const approvedBy = String(r[16] || '').trim();
        if (!confirmedBy || !approvedBy) {
          skippedUnsigned++;
          continue;
        }
        const yr = dISO.slice(0, 4);
        if (!calByYear[yr]) calByYear[yr] = [];
        calByYear[yr].push(r);
        calRowsToDelete.push(i + 2);
      }
    }

    // 寫入年度封存試算表（校正紀錄）
    Object.keys(calByYear).forEach(yr => {
      appendRowsToArchiveSheet_(targetFolder, '儀器校正紀錄_封存_' + yr, CAL_HEADERS, calByYear[yr]);
    });
    for (let i = calRowsToDelete.length - 1; i >= 0; i--) {
      calSh.deleteRow(calRowsToDelete[i]);
    }
    if (calRowsToDelete.length) SpreadsheetApp.flush();

    // 2. 封存超過保留天數的舊異動日誌
    const auditSh = ensureSheet_(ss, SHEET_AUDIT, AUDIT_HEADERS);
    const auditLast = auditSh.getLastRow();
    const logByYear = {};
    const logRowsToDelete = [];
    if (auditLast > 1) {
      const lVals = auditSh.getRange(2, 1, auditLast - 1, AUDIT_HEADERS.length).getValues();
      for (let i = 0; i < lVals.length; i++) {
        const ts = String(lVals[i][1] || '').trim();
        const dISO = ts.slice(0, 10);
        if (dISO && /^\d{4}-\d{2}-\d{2}$/.test(dISO) && dISO < cutoffISO) {
          const yr = dISO.slice(0, 4);
          if (!logByYear[yr]) logByYear[yr] = [];
          logByYear[yr].push(lVals[i]);
          logRowsToDelete.push(i + 2);
        }
      }
    }
    Object.keys(logByYear).forEach(yr => {
      appendRowsToArchiveSheet_(targetFolder, '儀器異動日誌_封存_' + yr, AUDIT_HEADERS, logByYear[yr]);
    });
    for (let i = logRowsToDelete.length - 1; i >= 0; i--) {
      auditSh.deleteRow(logRowsToDelete[i]);
    }
    if (logRowsToDelete.length) SpreadsheetApp.flush();

    const updatedMaint = Object.assign({}, maint, {
      retentionDays: retentionDays,
      archiveFolderId: folderId || targetFolder.getId(),
      lastArchiveAt: getNowISO_(),
      lastArchiveFolderUrl: folderUrl
    });
    upsertSettingKey_(ss, 'maintenance', JSON.stringify(updatedMaint));

    if (calRowsToDelete.length || logRowsToDelete.length) {
      appendAuditLog_(ss, 'SYSTEM', 'ARCHIVE', '歷史封存', String((payload && payload.operator) || '系統'),
        '封存 ' + cutoffISO + ' 以前紀錄：校正 ' + calRowsToDelete.length + ' 筆、日誌 ' + logRowsToDelete.length + ' 筆至「' + folderName + '」');
    }

    return {
      archivedCalibrations: calRowsToDelete.length,
      archivedLogs: logRowsToDelete.length,
      skippedUnsigned: skippedUnsigned,
      skippedLatest: skippedLatest,
      cutoffDate: cutoffISO,
      folderName: folderName,
      folderUrl: folderUrl,
      maintenance: updatedMaint,
      version: bumpVersion_()
    };
  } finally {
    lock.releaseLock();
  }
}

function setupMaintenanceTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'archiveOldRecords') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('archiveOldRecords')
    .timeBased()
    .onMonthDay(1)
    .atHour(3)
    .create();
  Logger.log('已建立每月 1 日凌晨 03:00 自動歷史封存排程！');
}

// ==================== LINE WORKS 自動到期提醒（預留架構） ====================

function sendLineWorksMessage_(webhookUrl, text) {
  if (!webhookUrl) throw new Error('尚未設定 LINE WORKS Webhook URL');
  const res = UrlFetchApp.fetch(webhookUrl, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ text: text, body: { text: text } }),
    muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('LINE WORKS 回應 HTTP ' + code + '：' + res.getContentText());
  }
  return true;
}

function testLineWorks(payload) {
  const ss = getSpreadsheet_();
  const cfg = readSettingsMap_(ss);
  const url = String(payload.webhookUrl || (cfg.lineWorks && cfg.lineWorks.webhookUrl) || '').trim();
  sendLineWorksMessage_(url, '✅【儀器校正管理系統】LINE WORKS 通知測試成功！（' + getNowISO_() + '）');
  return { sent: true };
}

/**
 * 每週到期掃描推播（等公司導入 LINE WORKS 後，執行 setupWeeklyReminderTrigger 即可啟用）
 */
function sendDueReminderToLineWorks() {
  const ss = getSpreadsheet_();
  const cfg = readSettingsMap_(ss);
  if (!cfg.lineWorks || !cfg.lineWorks.enabled || !cfg.lineWorks.webhookUrl) return;

  const instruments = readInstruments_(ss);
  const calibrations = readCalibrations_(ss);
  const latestByUid = {};
  calibrations.forEach(c => {
    if (!latestByUid[c.uid] || c.date > latestByUid[c.uid].date) {
      latestByUid[c.uid] = c;
    }
  });

  const today = new Date();
  const remindDays = Number(cfg.lineWorks.remindDays || 30);
  const stdRemindDays = Number(cfg.lineWorks.stdRemindDays || 45);
  const overdue = [];
  const stdSoon = [];
  const dueSoon = [];

  instruments.forEach(inst => {
    if (inst.status !== '使用中' || inst.cycle === '免校' || !inst.cycleMonths) return;
    const tag = '[' + (inst.plant || '注春') + '] ';
    const latest = latestByUid[inst.uid];
    if (!latest || !latest.nextDate) {
      overdue.push(tag + inst.code + '（' + inst.name + '，尚無紀錄）');
      return;
    }
    const dueDate = new Date(latest.nextDate + 'T00:00:00+08:00');
    const diffDays = Math.ceil((dueDate.getTime() - today.getTime()) / 86400000);
    if (diffDays < 0) {
      overdue.push(tag + inst.code + ' ' + inst.name + '（逾期 ' + Math.abs(diffDays) + ' 天）');
    } else if (inst.isStandard && diffDays <= stdRemindDays) {
      stdSoon.push('⭐[標準件外校] ' + tag + inst.code + ' ' + inst.name + '（' + latest.nextDate + ' 到期）');
    } else if (diffDays <= remindDays) {
      dueSoon.push(tag + inst.code + ' ' + inst.name + '（' + latest.nextDate + '）');
    }
  });

  if (!overdue.length && !stdSoon.length && !dueSoon.length) return;
  const lines = ['📋【注春／香山 儀器校正到期週報】' + getTodayISO_()];
  if (stdSoon.length) lines.push('\n🔴 標準件即將到期（請提早送外校）：\n' + stdSoon.join('\n'));
  if (overdue.length) lines.push('\n⚠️ 已逾期未校（' + overdue.length + ' 台）：\n' + overdue.slice(0, 15).join('\n'));
  if (dueSoon.length) lines.push('\n🟡 ' + remindDays + ' 天內到期（' + dueSoon.length + ' 台）：\n' + dueSoon.slice(0, 15).join('\n'));

  sendLineWorksMessage_(cfg.lineWorks.webhookUrl, lines.join('\n'));
}

function setupWeeklyReminderTrigger() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'sendDueReminderToLineWorks') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendDueReminderToLineWorks')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(8)
    .nearMinute(30)
    .create();
  Logger.log('已建立每週一 08:30 LINE WORKS 到期提醒排程！');
}

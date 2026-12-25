/**
 * 💪 健身戰情室 — 純 JSON API 後端 (v2.0)
 * =========================================================================
 * 前端託管於 GitHub Pages（gym/index.html + app.js + app.css），
 * 本 Apps Script 只需要這「唯一一個 Code.gs 檔案」，100% 保留原有試算表結構。
 *
 * 【支援工作表（原樣相容 Gemini 教練更新流程，不增刪分頁與欄位）】
 * - 健身器材（A2:H）：61+ 項動作、分類、重量/組數/次數、品牌與歷次突破備註
 * - 本週課表（A8:I）：週一～週日課表、建議重量、安全防護、執行狀態（可一鍵寫回）
 * - 體重紀錄（B8:F）：體重歷史追蹤與教練筆記（新增體重時自動將第 5 列公式升級為 D8:D）
 *
 * 【更新既有部署步驟（保留原本 /exec 網址，不用改 GitHub）】
 * 1. 開啟「健身器材重量」試算表 → 擴充功能 → Apps Script，將本檔覆蓋貼入 Code.gs 並存檔
 * 2. 專案設定 → 指令碼屬性：確認已設定 ACCESS_KEY（建議與小愛基地暗號相同，即可免重打自動登入）
 * 3. 右上「部署 → 管理部署作業 → 編輯（鉛筆）→ 版本選『建立新版本』→ 部署」
 */

const SPREADSHEET_ID = '1jl1PK4P0APLoec1yu8zIXfG1JcrDxl4BZUf7oFVy1aQ';
const SHEET_MACHINES = '健身器材';
const SHEET_PLAN = '本週課表';
const SHEET_WEIGHT = '體重紀錄';
const TIMEZONE = 'Asia/Taipei';
const API_VERSION = '2.0';

const CACHE_KEY_INIT = 'gym_app_init_v2';
const CACHE_KEY_VER = 'gym_app_ver_v2';
const INIT_CACHE_TTL_SEC = 180;

/* ==================== 權限、工具與快取 ==================== */

function getSpreadsheet_() {
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active && active.getId() === SPREADSHEET_ID) return active;
  } catch (_) {}
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function getAccessKey_() {
  const props = PropertiesService.getScriptProperties();
  return String(
    props.getProperty('ACCESS_KEY') ||
    props.getProperty('SECRET_KEY') ||
    props.getProperty('APP_KEY') ||
    props.getProperty('KEY') ||
    ''
  ).trim();
}

function isAuthorized_(reqKey) {
  const expected = getAccessKey_();
  if (!expected) return false;
  return String(reqKey || '').trim() === expected;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getDataVersion_() {
  const props = PropertiesService.getScriptProperties();
  let v = props.getProperty(CACHE_KEY_VER);
  if (!v) {
    v = String(Date.now());
    props.setProperty(CACHE_KEY_VER, v);
  }
  return v;
}

function bumpDataVersion_() {
  const newVer = String(Date.now());
  PropertiesService.getScriptProperties().setProperty(CACHE_KEY_VER, newVer);
  try {
    CacheService.getScriptCache().remove(CACHE_KEY_INIT);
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
    if (str.length < 95000) {
      CacheService.getScriptCache().put(CACHE_KEY_INIT, str, INIT_CACHE_TTL_SEC);
    }
  } catch (_) {}
}

function onEdit(e) {
  onSheetEdit(e);
}

function onSheetEdit(e) {
  try {
    const name = e && e.range ? e.range.getSheet().getName() : '';
    if (!name || name === SHEET_MACHINES || name === SHEET_PLAN || name === SHEET_WEIGHT) {
      bumpDataVersion_();
    }
  } catch (_) {
    bumpDataVersion_();
  }
}

/* ==================== HTTP 入口 (doGet / doPost) ==================== */

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const reqKey = String(params.key || '').trim();

    if (!getAccessKey_()) {
      return jsonResponse_({
        ok: false,
        authFailed: true,
        error: '後端尚未設定 ACCESS_KEY，請至 Apps Script「專案設定 → 指令碼屬性」新增 ACCESS_KEY。'
      });
    }

    if (!isAuthorized_(reqKey)) {
      return jsonResponse_({
        ok: false,
        authFailed: true,
        error: '暗號錯誤，請重新輸入！'
      });
    }

    const action = String(params.action || 'init').trim();
    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        apiVersion: API_VERSION,
        version: getDataVersion_(),
        serverTime: Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd HH:mm:ss')
      });
    }

    if (action === 'init' || action === 'data') {
      const force = params.force === '1' || params.force === 'true';
      const clientVersion = String(params.clientVersion || '').trim();
      const serverVersion = getDataVersion_();

      if (!force && clientVersion && clientVersion === serverVersion) {
        return jsonResponse_({
          ok: true,
          apiVersion: API_VERSION,
          notModified: true,
          version: serverVersion,
          syncedAt: Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd HH:mm')
        });
      }

      if (!force) {
        const cached = readInitCache_();
        if (cached && cached.ok && cached.version === serverVersion) {
          return jsonResponse_(cached);
        }
      }

      const fresh = getGymData_(serverVersion);
      writeInitCache_(fresh);
      return jsonResponse_(fresh);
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

    if (!getAccessKey_()) {
      return jsonResponse_({
        ok: false,
        authFailed: true,
        error: '後端尚未設定 ACCESS_KEY，請至 Apps Script 指令碼屬性設定。'
      });
    }

    if (!isAuthorized_(body.key)) {
      return jsonResponse_({
        ok: false,
        authFailed: true,
        error: '暗號錯誤，請重新輸入！'
      });
    }

    const action = String(body.action || '').trim();
    const payload = body.payload || {};

    switch (action) {
      case 'update_plan_status':
        return jsonResponse_(handleUpdatePlanStatus_(payload));
      case 'update_machine':
        return jsonResponse_(handleUpdateMachine_(payload));
      case 'add_weight':
        return jsonResponse_(handleAddWeight_(payload));
      default:
        return jsonResponse_({ ok: false, error: '不支援的 POST action：' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: '處理請求失敗：' + String(err) });
  }
}

/* ==================== 讀取三個試算表完整資料 ==================== */

function parseDayOfWeek_(dayLabel) {
  const s = String(dayLabel || '');
  if (s.indexOf('週一') >= 0 || s.indexOf('星期一') >= 0) return 1;
  if (s.indexOf('週二') >= 0 || s.indexOf('星期二') >= 0) return 2;
  if (s.indexOf('週三') >= 0 || s.indexOf('星期三') >= 0) return 3;
  if (s.indexOf('週四') >= 0 || s.indexOf('星期四') >= 0) return 4;
  if (s.indexOf('週五') >= 0 || s.indexOf('星期五') >= 0) return 5;
  if (s.indexOf('週六') >= 0 || s.indexOf('星期六') >= 0) return 6;
  if (s.indexOf('週日') >= 0 || s.indexOf('星期日') >= 0 || s.indexOf('週天') >= 0) return 7;
  return 0;
}

function formatDateCell_(rawVal, dispVal) {
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
    return Utilities.formatDate(rawVal, TIMEZONE, 'yyyy/MM/dd');
  }
  const s = String(dispVal || rawVal || '').trim();
  if (!s) return '';
  const m = s.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m) {
    return m[1] + '/' + ('0' + m[2]).slice(-2) + '/' + ('0' + m[3]).slice(-2);
  }
  return s;
}

function weekdayZhFromDate_(dateObj) {
  const names = ['日', '一', '二', '三', '四', '五', '六'];
  return names[dateObj.getDay()] || '';
}

function getGymData_(knownVersion) {
  const ss = getSpreadsheet_();
  const nowStr = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd HH:mm');
  const version = knownVersion || getDataVersion_();

  let sheetUpdatedAt = '';
  try {
    const file = DriveApp.getFileById(SPREADSHEET_ID);
    sheetUpdatedAt = Utilities.formatDate(file.getLastUpdated(), TIMEZONE, 'yyyy/MM/dd HH:mm');
  } catch (_) {}

  // 1. 讀取「健身器材」(A2:H)
  const machines = [];
  const mSheet = ss.getSheetByName(SHEET_MACHINES);
  if (mSheet) {
    const lastRow = mSheet.getLastRow();
    if (lastRow >= 2) {
      const disp = mSheet.getRange(2, 1, lastRow - 1, 8).getDisplayValues();
      const raw = mSheet.getRange(2, 1, lastRow - 1, 8).getValues();
      for (let i = 0; i < disp.length; i++) {
        const name = String(disp[i][1] || '').trim();
        if (!name) continue;
        const wRaw = raw[i][2];
        const wNum = (typeof wRaw === 'number' && !isNaN(wRaw)) ? wRaw : parseFloat(String(disp[i][2] || '').replace(/[^\d.]/g, ''));
        machines.push({
          rowIndex: i + 2,
          category: String(disp[i][0] || '').trim(),
          name: name,
          weightText: String(disp[i][2] || '').trim(),
          weightNum: isNaN(wNum) ? null : wNum,
          sets: String(disp[i][3] || '').trim(),
          reps: String(disp[i][4] || '').trim(),
          equipType: String(disp[i][5] || '').trim(),
          brand: String(disp[i][6] || '').trim(),
          notes: String(disp[i][7] || '').trim()
        });
      }
    }
  }

  // 2. 讀取「本週課表」(A1:I)
  const planMeta = { title: '', focus: '', cycleRange: '' };
  const planItems = [];
  const pSheet = ss.getSheetByName(SHEET_PLAN);
  if (pSheet) {
    const lastRow = Math.min(pSheet.getLastRow(), 120);
    if (lastRow >= 1) {
      planMeta.title = String(pSheet.getRange('A1').getDisplayValue() || '').trim();
      planMeta.focus = String(pSheet.getRange('A2').getDisplayValue() || '').trim();
      planMeta.cycleRange = String(pSheet.getRange('A5').getDisplayValue() || '').trim();
    }
    if (lastRow >= 8) {
      const disp = pSheet.getRange(8, 1, lastRow - 7, 9).getDisplayValues();
      for (let i = 0; i < disp.length; i++) {
        const dayLabel = String(disp[i][0] || '').trim();
        const exercise = String(disp[i][2] || '').trim();
        if (!dayLabel && !exercise) continue;
        planItems.push({
          rowIndex: i + 8,
          dayLabel: dayLabel,
          dayOfWeek: parseDayOfWeek_(dayLabel),
          category: String(disp[i][1] || '').trim(),
          exercise: exercise,
          equipType: String(disp[i][3] || '').trim(),
          targetWeight: String(disp[i][4] || '').trim(),
          sets: String(disp[i][5] || '').trim(),
          reps: String(disp[i][6] || '').trim(),
          focusNote: String(disp[i][7] || '').trim(),
          status: String(disp[i][8] || '').trim() || '未開始'
        });
      }
    }
  }

  // 3. 讀取「體重紀錄」(B8:F，動態讀到最後一列不卡第 81 列)
  const weights = [];
  const wSheet = ss.getSheetByName(SHEET_WEIGHT);
  if (wSheet) {
    const lastRow = wSheet.getLastRow();
    if (lastRow >= 8) {
      const range = wSheet.getRange(8, 2, lastRow - 7, 5);
      const disp = range.getDisplayValues();
      const raw = range.getValues();
      for (let i = 0; i < disp.length; i++) {
        const dateStr = formatDateCell_(raw[i][0], disp[i][0]);
        const kgVal = typeof raw[i][2] === 'number' ? raw[i][2] : parseFloat(String(disp[i][2] || '').replace(/[^\d.]/g, ''));
        if (!dateStr && isNaN(kgVal)) continue;
        if (isNaN(kgVal) || kgVal <= 0) continue;
        weights.push({
          rowIndex: i + 8,
          date: dateStr,
          weekday: String(disp[i][1] || '').trim(),
          kg: Math.round(kgVal * 10) / 10,
          period: String(disp[i][3] || '').trim(),
          note: String(disp[i][4] || '').trim()
        });
      }
    }
  }

  // 計算體重統計
  let weightStats = { latest: null, min: null, avg: null, count: weights.length, deltaPrev: null };
  if (weights.length > 0) {
    const kgs = weights.map(function (w) { return w.kg; });
    const sum = kgs.reduce(function (a, b) { return a + b; }, 0);
    const latest = kgs[kgs.length - 1];
    const prev = kgs.length >= 2 ? kgs[kgs.length - 2] : null;
    weightStats = {
      latest: latest,
      latestDate: weights[weights.length - 1].date,
      min: Math.min.apply(null, kgs),
      avg: Math.round((sum / kgs.length) * 10) / 10,
      count: weights.length,
      deltaPrev: prev !== null ? Math.round((latest - prev) * 10) / 10 : null
    };
  }

  return {
    ok: true,
    apiVersion: API_VERSION,
    version: version,
    syncedAt: nowStr,
    sheetUpdatedAt: sheetUpdatedAt,
    planMeta: planMeta,
    planItems: planItems,
    machines: machines,
    weights: weights,
    weightStats: weightStats
  };
}

/* ==================== 寫入試算表處理函式 ==================== */

/**
 * 更新「本週課表」單一動作執行狀態 (I 欄)
 * payload: { rowIndex, status }
 */
function handleUpdatePlanStatus_(payload) {
  const rowIndex = parseInt((payload && payload.rowIndex) || 0, 10) || 0;
  const status = String((payload && payload.status) || '').trim();
  const allowed = ['未開始', '已完成', '超標完成', '休兵'];
  if (rowIndex < 8) return { ok: false, error: '無效的課表列號' };
  if (allowed.indexOf(status) < 0) return { ok: false, error: '無效的狀態：' + status };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ss.getSheetByName(SHEET_PLAN);
    if (!sh) return { ok: false, error: '找不到工作表「' + SHEET_PLAN + '」' };

    const exercise = String(sh.getRange(rowIndex, 3).getDisplayValue() || '').trim();
    sh.getRange(rowIndex, 9).setValue(status);
    SpreadsheetApp.flush();

    const newVer = bumpDataVersion_();
    const fresh = getGymData_(newVer);
    writeInitCache_(fresh);

    return {
      ok: true,
      message: (exercise ? ('「' + exercise + '」') : '動作') + '已更新為：' + status,
      data: fresh
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 更新「健身器材」重量 / 組數 / 次數 / 品牌，並可追加今日歷史突破備註 (H 欄)
 * payload: { rowIndex, weightText, sets, reps, brand, appendLog }
 */
function handleUpdateMachine_(payload) {
  const rowIndex = parseInt((payload && payload.rowIndex) || 0, 10) || 0;
  if (rowIndex < 2) return { ok: false, error: '無效的器材列號' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ss.getSheetByName(SHEET_MACHINES);
    if (!sh) return { ok: false, error: '找不到工作表「' + SHEET_MACHINES + '」' };

    const name = String(sh.getRange(rowIndex, 2).getDisplayValue() || '').trim();
    if (!name) return { ok: false, error: '找不到該列器材資料' };

    const wStr = String((payload && payload.weightText) != null ? payload.weightText : '').trim();
    const setsStr = String((payload && payload.sets) != null ? payload.sets : '').trim();
    const repsStr = String((payload && payload.reps) != null ? payload.reps : '').trim();
    const brandStr = String((payload && payload.brand) != null ? payload.brand : '').trim();
    const appendLog = String((payload && payload.appendLog) || '').trim();

    if (wStr !== '') {
      const asNum = Number(wStr);
      sh.getRange(rowIndex, 3).setValue(!isNaN(asNum) && wStr !== '' ? asNum : wStr);
    }
    if (setsStr !== '') {
      const sNum = Number(setsStr);
      sh.getRange(rowIndex, 4).setValue(!isNaN(sNum) && setsStr !== '' ? sNum : setsStr);
    }
    if (repsStr !== '') {
      sh.getRange(rowIndex, 5).setValue(repsStr);
    }
    sh.getRange(rowIndex, 7).setValue(brandStr);

    if (appendLog) {
      const oldNotes = String(sh.getRange(rowIndex, 8).getDisplayValue() || '').trim();
      const todayStr = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd');
      const entry = appendLog.indexOf(todayStr) >= 0 ? appendLog : (todayStr + ' ' + appendLog);
      const merged = oldNotes ? (oldNotes + ' | ' + entry) : entry;
      sh.getRange(rowIndex, 8).setValue(merged);
    }

    SpreadsheetApp.flush();
    const newVer = bumpDataVersion_();
    const fresh = getGymData_(newVer);
    writeInitCache_(fresh);

    return {
      ok: true,
      message: '已更新「' + name + '」重量紀錄',
      data: fresh
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 新增或更新今日「體重紀錄」(B8:F)，並自動將第 5 列儀表板公式升級成動態範圍 D8:D
 * payload: { date (YYYY-MM-DD or YYYY/MM/DD), kg, period, note }
 */
function handleAddWeight_(payload) {
  const kg = Math.round((parseFloat(payload && payload.kg) || 0) * 10) / 10;
  if (!(kg > 20 && kg < 250)) {
    return { ok: false, error: '請輸入合理的體重數字 (kg)' };
  }
  const period = String((payload && payload.period) || '飯後').trim();
  const note = String((payload && payload.note) || '').trim();

  const rawDate = String((payload && payload.date) || '').trim();
  let dtObj = new Date();
  const m = rawDate.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m) {
    dtObj = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  }
  const dateFmt = Utilities.formatDate(dtObj, TIMEZONE, 'yyyy/MM/dd');
  const wkZh = weekdayZhFromDate_(dtObj);

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ss.getSheetByName(SHEET_WEIGHT);
    if (!sh) return { ok: false, error: '找不到工作表「' + SHEET_WEIGHT + '」' };

    // 掃描 B8:D 找最後一筆有效資料，同時檢查是否已有同一天紀錄
    const maxScan = Math.max(sh.getLastRow(), 85);
    const colB = sh.getRange(8, 2, maxScan - 7, 3).getValues();
    const colBDisp = sh.getRange(8, 2, maxScan - 7, 3).getDisplayValues();
    let targetRow = 0;
    let lastFilledRow = 7;
    let isUpdate = false;

    for (let i = 0; i < colB.length; i++) {
      const rNum = i + 8;
      const dCell = formatDateCell_(colB[i][0], colBDisp[i][0]);
      const kCell = colB[i][2];
      if (dCell || (kCell !== '' && kCell !== null)) {
        lastFilledRow = rNum;
      }
      if (dCell === dateFmt) {
        targetRow = rNum;
        isUpdate = true;
      }
    }
    if (!targetRow) {
      targetRow = lastFilledRow + 1;
    }

    sh.getRange(targetRow, 2, 1, 5).setValues([[dtObj, wkZh, kg, period, note]]);
    sh.getRange(targetRow, 2).setNumberFormat('yyyy/mm/dd');
    sh.getRange(targetRow, 4).setNumberFormat('0.0');

    // 自動把第 5 列舊的 D8:D81 公式升級成動態全欄 D8:D（避免超過第 81 列停住）
    try {
      const fB5 = String(sh.getRange('B5').getFormula() || '');
      if (fB5 && /D8:D\d+/.test(fB5)) {
        sh.getRange('B5').setFormula('=LOOKUP(999, D8:D)');
        sh.getRange('C5').setFormula('=MIN(D8:D)');
        sh.getRange('E5').setFormula('=AVERAGE(D8:D)');
        sh.getRange('F5').setFormula('=COUNT(D8:D)');
      }
    } catch (_) {}

    SpreadsheetApp.flush();
    const newVer = bumpDataVersion_();
    const fresh = getGymData_(newVer);
    writeInitCache_(fresh);

    return {
      ok: true,
      message: (isUpdate ? '已更新 ' : '已記錄 ') + dateFmt + ' 體重 ' + kg.toFixed(1) + ' kg',
      data: fresh
    };
  } finally {
    lock.releaseLock();
  }
}

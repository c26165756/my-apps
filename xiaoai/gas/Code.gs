/**
 * 小愛的電子幽靈秘密基地 — Google Apps Script JSON API + 試算表後端 (v2.1)
 * 前端：https://c26165756.github.io/my-apps/xiaoai/
 * 對應試算表：「小愛秘密基地資料庫」
 *
 * 工作表結構：
 *   - Config      (key, value, note)
 *   - Memory      (id, category, content, updated_at)
 *   - Quotes      (id, time_slot, mood, text)
 *   - Countdowns  (id, title, target_date, icon, note)
 *   - QuickNotes  (id, title, content, pinned, updated_at)                    [v2.1 新增：雲端便籤]
 *   - TravelCards (id, category, title, content, sub_text, updated_at)        [v2.1 新增：旅日速查卡]
 *   - Checklists  (id, title, icon, category, items_json, updated_at)         [v2.0]
 *   - PocketList  (id, category, title, note, url, done, created_at)          [v2.0]
 *   - _Archive    (archived_at, source_sheet, original_id, summary, raw_json)
 *
 * ───────────── 部署與升級步驟 ─────────────
 * 1. 打開試算表「小愛秘密基地資料庫」→ 擴充功能 → Apps Script。
 * 2. 以本檔案內容覆蓋 Code.gs 並儲存。
 * 3. 專案設定 → 指令碼屬性，確認已設定 `ACCESS_KEY` 與 `GEMINI_API_KEY`。
 * 4. 部署 → 管理部署作業 → 編輯（鉛筆）→ 版本選「新版本」→ 部署（網址不變）。
 * 5. 【每週自動更新語錄】在 Apps Script 上方函式下拉選 `setupWeeklyTrigger` 點「執行」一次，
 *    或到左側「⏰ 觸發條件」新增每週執行 `weeklyAutoMaintenance`！
 * 6. 回到基地「⚙️ 設定」點「🔧 一鍵初始化／整理試算表」即可完成 v2.1 升級！
 */

var SPREADSHEET_ID = '1FnUGQcpJCjFcwVll7HMR81pZoED4Sr4zQcf76Z9Myvc';
var API_VERSION = '2.1';
var TIMEZONE = 'Asia/Taipei';
var MAX_QUOTES_POOL = 40;

var SCHEMAS = {
  Config:      ['key', 'value', 'note'],
  Memory:      ['id', 'category', 'content', 'updated_at'],
  Quotes:      ['id', 'time_slot', 'mood', 'text'],
  Countdowns:  ['id', 'title', 'target_date', 'icon', 'note'],
  QuickNotes:  ['id', 'title', 'content', 'pinned', 'updated_at'],
  TravelCards: ['id', 'category', 'title', 'content', 'sub_text', 'updated_at'],
  Checklists:  ['id', 'title', 'icon', 'category', 'items_json', 'updated_at'],
  PocketList:  ['id', 'category', 'title', 'note', 'url', 'done', 'created_at'],
  _Archive:    ['archived_at', 'source_sheet', 'original_id', 'summary', 'raw_json']
};

var ENTITY_SHEETS = ['Countdowns', 'Quotes', 'Memory', 'Checklists', 'PocketList', 'QuickNotes', 'TravelCards'];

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

function jsonOut_(obj) {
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

function getGeminiKey_() {
  return prop_('GEMINI_API_KEY') || prop_('API_KEY');
}

function checkAuth_(providedKey) {
  var expected = getAccessKey_();
  if (!expected) {
    return {
      status: 'error',
      code: 'AUTH_FAILED',
      message: '尚未設定 ACCESS_KEY，請至 Apps Script 指令碼屬性設定專屬暗號。'
    };
  }
  if (String(providedKey || '').trim() !== expected) {
    return {
      status: 'error',
      code: 'AUTH_FAILED',
      message: '暗號錯誤，請重新輸入！'
    };
  }
  return null;
}

function todayStr_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
}

function formatCellValue_(val, headerName) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd');
  }
  if (headerName === 'done' || headerName === 'pinned') {
    if (val === true || val === 'true' || val === 'TRUE' || val === 1 || val === '1') return true;
    return false;
  }
  if (headerName === 'interval_days' || headerName === 'streak_count') {
    var n = Number(val);
    return isNaN(n) ? (headerName === 'interval_days' ? 1 : 0) : n;
  }
  if (val === null || val === undefined) return '';
  return val;
}

function makeId_(prefix) {
  return (prefix || 'id') + '_' + Date.now() + '_' + Math.floor(Math.random() * 900 + 100);
}

/* ==================== 工作表讀寫與 V2 初始化 ==================== */

function ensureSheetWithHeaders_(ss, sheetName, headers, headerBg) {
  var sh = ss.getSheetByName(sheetName);
  var created = false;
  if (!sh) {
    sh = ss.insertSheet(sheetName);
    created = true;
  }
  var lastCol = sh.getLastColumn();
  if (lastCol === 0 || sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground(headerBg || '#fce7f3')
      .setFontColor('#3e2c30');
    sh.setFrozenRows(1);
    return { sheet: sh, created: created, addedCols: headers.slice() };
  }

  var existingHeaders = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var addedCols = [];
  headers.forEach(function (colName) {
    if (existingHeaders.indexOf(colName) === -1) {
      existingHeaders.push(colName);
      addedCols.push(colName);
      var newColIdx = existingHeaders.length;
      sh.getRange(1, newColIdx)
        .setValue(colName)
        .setFontWeight('bold')
        .setBackground(headerBg || '#fce7f3')
        .setFontColor('#3e2c30');
    }
  });
  return { sheet: sh, created: created, addedCols: addedCols };
}

function getStarterChecklists_() {
  var today = todayStr_();
  return [
    {
      id: 'chk_jp_travel',
      title: '日本自由行打包清單',
      icon: '✈️',
      category: '旅遊',
      items_json: JSON.stringify([
        { id: 'jp1', text: '護照（效期 6 個月以上）', done: false },
        { id: 'jp2', text: 'Visit Japan Web QR 截圖', done: false },
        { id: 'jp3', text: 'eSIM / 漫遊方案開通', done: false },
        { id: 'jp4', text: '實體回饋信用卡 + 日幣現金', done: false },
        { id: 'jp5', text: '行動電源（限隨身手提上機）', done: false },
        { id: 'jp6', text: '充電線 / 轉接頭 / 常備藥品', done: false },
        { id: 'jp7', text: '購物摺疊袋 + 好走運動鞋', done: false }
      ]),
      updated_at: today
    },
    {
      id: 'chk_concert',
      title: '演唱會應援裝備',
      icon: '🎵',
      category: '活動',
      items_json: JSON.stringify([
        { id: 'cn1', text: '電子 / 實體門票 & 身分證件', done: false },
        { id: 'cn2', text: '應援手燈 + 備用電池', done: false },
        { id: 'cn3', text: '滿電行動電源 + 短線', done: false },
        { id: 'cn4', text: '望遠鏡 / 潤喉糖 / 飲用水', done: false },
        { id: 'cn5', text: '輕便雨衣或薄外套', done: false }
      ]),
      updated_at: today
    },
    {
      id: 'chk_weekend',
      title: '國內兩天一夜小旅行',
      icon: '🧳',
      category: '出遊',
      items_json: JSON.stringify([
        { id: 'wk1', text: '換洗衣物 & 貼身衣物', done: false },
        { id: 'wk2', text: '盥洗用品 / 隱形眼鏡', done: false },
        { id: 'wk3', text: '充電器 & 行動電源', done: false },
        { id: 'wk4', text: '身分證 / 健保卡 / 駕照', done: false }
      ]),
      updated_at: today
    }
  ];
}

function getStarterTravelCards_() {
  var today = todayStr_();
  return [
    {
      id: 'tc_hotel_sample',
      category: '住宿地址',
      title: '下榻飯店日文地址（點我編輯）',
      content: '〒160-0022 東京都新宿区新宿 3-XX-XX',
      sub_text: '搭計程車時點「🔍 放大給對方看」即可直接出示',
      updated_at: today
    },
    {
      id: 'tc_flight_sample',
      category: '航班會員',
      title: '航空會員／常用編號（點我編輯）',
      content: '虎航 / JAL / ANA 會員號或訂位代號',
      sub_text: '出國前把班機時間、航廈與報到櫃檯記在這裡',
      updated_at: today
    }
  ];
}

function ensureV2Sheets_(ss) {
  var createdSheets = [];
  var updatedHeaders = [];

  ['Config', 'Memory', 'Quotes', 'Countdowns', '_Archive'].forEach(function (name) {
    var r = ensureSheetWithHeaders_(ss, name, SCHEMAS[name], '#f1f5f9');
    if (r.created) createdSheets.push(name);
    if (r.addedCols.length) updatedHeaders.push(name + '+' + r.addedCols.join(','));
  });

  var chkRes = ensureSheetWithHeaders_(ss, 'Checklists', SCHEMAS.Checklists, '#fce7f3');
  if (chkRes.created) {
    createdSheets.push('Checklists');
  }
  if (chkRes.sheet.getLastRow() <= 1 && chkRes.created) {
    getStarterChecklists_().forEach(function (item) {
      addRow_(ss, 'Checklists', item);
    });
  }

  var pktRes = ensureSheetWithHeaders_(ss, 'PocketList', SCHEMAS.PocketList, '#e0f2fe');
  if (pktRes.created) {
    createdSheets.push('PocketList');
  }

  var noteRes = ensureSheetWithHeaders_(ss, 'QuickNotes', SCHEMAS.QuickNotes, '#fef3c7');
  if (noteRes.created) {
    createdSheets.push('QuickNotes');
  }

  var cardRes = ensureSheetWithHeaders_(ss, 'TravelCards', SCHEMAS.TravelCards, '#ede9fe');
  if (cardRes.created) {
    createdSheets.push('TravelCards');
  }
  if (cardRes.sheet.getLastRow() <= 1 && cardRes.created) {
    getStarterTravelCards_().forEach(function (item) {
      addRow_(ss, 'TravelCards', item);
    });
  }

  return { createdSheets: createdSheets, updatedHeaders: updatedHeaders };
}

function readSheetObjects_(ss, sheetName) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh) return [];
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  var values = sh.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var out = [];

  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var obj = {};
    var hasAny = false;
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key) continue;
      var formatted = formatCellValue_(row[c], key);
      if (formatted !== '' && formatted !== false) hasAny = true;
      obj[key] = formatted;
    }
    if (hasAny) out.push(obj);
  }
  return out;
}

function addRow_(ss, sheetName, data) {
  var schema = SCHEMAS[sheetName];
  if (!schema) throw new Error('不支援的工作表：' + sheetName);
  var res = ensureSheetWithHeaders_(ss, sheetName, schema);
  var sh = res.sheet;

  // Countdowns 防止重複新增同標題＋同日期或同 ID
  if (sheetName === 'Countdowns' && data && sh.getLastRow() >= 2) {
    var existing = readSheetObjects_(ss, 'Countdowns');
    var newId = String(data.id || '').trim();
    var newTitle = String(data.title || '').trim().toLowerCase();
    var newDate = String(data.target_date || '').trim().slice(0, 10);
    for (var k = 0; k < existing.length; k++) {
      var ex = existing[k];
      var exId = String(ex.id || '').trim();
      var exTitle = String(ex.title || '').trim().toLowerCase();
      var exDate = String(ex.target_date || '').trim().slice(0, 10);
      var sameId = newId && exId && newId === exId;
      var sameEvent = newTitle && newDate && newTitle === exTitle && newDate === exDate;
      if (sameId || sameEvent) {
        if (exId) {
          updateRow_(ss, 'Countdowns', exId, {
            icon: data.icon || ex.icon || '⏳',
            title: data.title || ex.title,
            target_date: data.target_date || ex.target_date,
            note: data.note !== undefined ? data.note : (ex.note || '')
          });
        }
        return true;
      }
    }
  }

  var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  var rowVals = headers.map(function (col) {
    if (data[col] === undefined || data[col] === null) return '';
    return data[col];
  });
  sh.appendRow(rowVals);
  return true;
}

function dedupeCountdowns_(ss) {
  var sh = ss.getSheetByName('Countdowns');
  if (!sh || sh.getLastRow() < 3) return 0;
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  var values = sh.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var idCol = headers.indexOf('id');
  var titleCol = headers.indexOf('title');
  var dateCol = headers.indexOf('target_date');
  if (titleCol === -1 || dateCol === -1) return 0;

  var seen = {};
  var toDelete = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var id = idCol !== -1 ? String(row[idCol] || '').trim() : '';
    var title = String(formatCellValue_(row[titleCol], 'title') || '').trim().toLowerCase();
    var date = String(formatCellValue_(row[dateCol], 'target_date') || '').trim().slice(0, 10);
    var sig = (title && date) ? (title + '|' + date) : (id ? ('id:' + id) : '');
    if (!sig) continue;
    if (seen[sig]) {
      toDelete.push(r + 1);
    } else {
      seen[sig] = true;
    }
  }
  for (var d = toDelete.length - 1; d >= 0; d--) {
    sh.deleteRow(toDelete[d]);
  }
  return toDelete.length;
}

function updateRow_(ss, sheetName, idVal, patch) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return false;

  var lastCol = sh.getLastColumn();
  var headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  // 自動補齊尚未存在的新欄位（例如 Habits.streak_count）
  Object.keys(patch || {}).forEach(function (k) {
    if (headers.indexOf(k) === -1 && SCHEMAS[sheetName] && SCHEMAS[sheetName].indexOf(k) !== -1) {
      headers.push(k);
      sh.getRange(1, headers.length).setValue(k).setFontWeight('bold');
    }
  });

  var idCol = headers.indexOf('id');
  if (idCol === -1) return false;

  var lastRow = sh.getLastRow();
  var idValues = sh.getRange(2, idCol + 1, lastRow - 1, 1).getValues();
  var target = String(idVal || '').trim();
  if (!target) return false;

  for (var i = 0; i < idValues.length; i++) {
    if (String(idValues[i][0] || '').trim() === target) {
      var rowNum = i + 2;
      Object.keys(patch || {}).forEach(function (k) {
        var colIdx = headers.indexOf(k);
        if (colIdx !== -1) {
          sh.getRange(rowNum, colIdx + 1).setValue(patch[k]);
        }
      });
      return true;
    }
  }
  return false;
}

function deleteRow_(ss, sheetName, idVal) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return false;

  var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var idCol = headers.indexOf('id');
  if (idCol === -1) return false;

  var lastRow = sh.getLastRow();
  var idValues = sh.getRange(2, idCol + 1, lastRow - 1, 1).getValues();
  var target = String(idVal || '').trim();
  if (!target) return false;

  var deletedAny = false;
  for (var i = idValues.length - 1; i >= 0; i--) {
    if (String(idValues[i][0] || '').trim() === target) {
      sh.deleteRow(i + 2);
      deletedAny = true;
    }
  }
  return deletedAny;
}

function upsertConfig_(ss, key, value, note) {
  var res = ensureSheetWithHeaders_(ss, 'Config', SCHEMAS.Config);
  var sh = res.sheet;
  var lastRow = sh.getLastRow();
  var target = String(key || '').trim();
  if (!target) return false;

  if (lastRow >= 2) {
    var rows = sh.getRange(2, 1, lastRow - 1, Math.max(3, sh.getLastColumn())).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim() === target) {
        sh.getRange(i + 2, 2).setValue(value);
        if (note !== undefined) sh.getRange(i + 2, 3).setValue(note);
        return true;
      }
    }
  }
  sh.appendRow([target, value, note || '']);
  return true;
}

/* ==================== 試算表維護、升級與 AI 語錄 ==================== */

function archiveAndRemoveSheet_(ss, sheetName, summaryFn) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh) return { count: 0, removed: false };
  var rows = readSheetObjects_(ss, sheetName);
  var count = 0;
  rows.forEach(function (row) {
    addRow_(ss, '_Archive', {
      archived_at: todayStr_(),
      source_sheet: sheetName,
      original_id: row.id || '',
      summary: summaryFn(row),
      raw_json: JSON.stringify(row)
    });
    count++;
  });
  ss.deleteSheet(sh);
  return { count: count, removed: true };
}

function upgradeSpreadsheet_(ss, opts) {
  var info = ensureV2Sheets_(ss);
  var dedupedCountdowns = dedupeCountdowns_(ss);
  var cleanedConfigKeys = [];
  var archivedPortals = 0;
  var removedPortalsSheet = false;
  var archivedHabits = 0;
  var removedHabitsSheet = false;

  // 清除舊版網頁像素頭像 Config 鍵值（avatar_idle / float / happy / cheer）
  var cfgSheet = ss.getSheetByName('Config');
  if (cfgSheet && cfgSheet.getLastRow() >= 2) {
    var vals = cfgSheet.getRange(2, 1, cfgSheet.getLastRow() - 1, 1).getValues();
    for (var i = vals.length - 1; i >= 0; i--) {
      var k = String(vals[i][0] || '').trim();
      if (k.indexOf('avatar_') === 0) {
        cfgSheet.deleteRow(i + 2);
        cleanedConfigKeys.push(k);
      }
    }
  }

  // 若使用者勾選清理舊 Portals 工作表：先備份到 _Archive 再移除工作表
  if (opts && opts.removeLegacyPortals) {
    var pRes = archiveAndRemoveSheet_(ss, 'Portals', function (row) {
      return (row.title || '') + ' ' + (row.url || '');
    });
    archivedPortals = pRes.count;
    removedPortalsSheet = pRes.removed;
  }

  // 若使用者勾選清理舊 Habits 打卡工作表：先備份到 _Archive 再移除工作表
  if (opts && opts.removeLegacyHabits) {
    var hRes = archiveAndRemoveSheet_(ss, 'Habits', function (row) {
      return (row.title || '') + ' (上次 ' + (row.last_done_date || '') + ')';
    });
    archivedHabits = hRes.count;
    removedHabitsSheet = hRes.removed;
  }

  return {
    createdSheets: info.createdSheets,
    updatedHeaders: info.updatedHeaders,
    dedupedCountdowns: dedupedCountdowns,
    cleanedConfigKeys: cleanedConfigKeys,
    archivedPortals: archivedPortals,
    removedPortalsSheet: removedPortalsSheet,
    archivedHabits: archivedHabits,
    removedHabitsSheet: removedHabitsSheet
  };
}

function callGeminiForXiaoai_(promptText) {
  var apiKey = getGeminiKey_();
  if (!apiKey) return { ok: false, reason: '未設定 GEMINI_API_KEY 指令碼屬性' };

  var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
  var payload = {
    contents: [{ role: 'user', parts: [{ text: promptText }] }],
    generationConfig: {
      temperature: 0.9,
      responseMimeType: 'application/json'
    }
  };

  var res = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': apiKey },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  if (res.getResponseCode() < 200 || res.getResponseCode() >= 300) {
    return { ok: false, reason: 'Gemini HTTP ' + res.getResponseCode() };
  }
  var parsed = JSON.parse(res.getContentText());
  var text = parsed && parsed.candidates && parsed.candidates[0] &&
             parsed.candidates[0].content && parsed.candidates[0].content.parts &&
             parsed.candidates[0].content.parts[0] && parsed.candidates[0].content.parts[0].text;
  if (!text) return { ok: false, reason: 'Gemini 回傳空白' };
  return { ok: true, data: JSON.parse(text) };
}

function runMaintenance_(ss) {
  ensureV2Sheets_(ss);
  dedupeCountdowns_(ss);
  var archivedCountdowns = 0;
  var archivedQuotes = 0;
  var addedQuotes = 0;
  var aiSkippedReason = '';

  // 1. 歸檔已過期超過 30 天的倒數到 _Archive
  var countdowns = readSheetObjects_(ss, 'Countdowns');
  var cutoffMs = Date.now() - 30 * 86400000;
  countdowns.forEach(function (cd) {
    if (!cd.target_date) return;
    var parts = String(cd.target_date).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!parts) return;
    var targetMs = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])).getTime();
    if (targetMs < cutoffMs) {
      addRow_(ss, '_Archive', {
        archived_at: todayStr_(),
        source_sheet: 'Countdowns',
        original_id: cd.id || '',
        summary: (cd.title || '') + ' (' + cd.target_date + ')',
        raw_json: JSON.stringify(cd)
      });
      if (cd.id) deleteRow_(ss, 'Countdowns', cd.id);
      archivedCountdowns++;
    }
  });

  // 2. 語錄去重，並控制總語錄上限避免試算表膨脹（超過上限先把最舊的歸檔）
  var quotes = readSheetObjects_(ss, 'Quotes');
  var seenTexts = {};
  var uniqueQuotes = [];
  quotes.forEach(function (q) {
    var t = String(q.text || '').trim();
    if (!t) return;
    if (seenTexts[t] && q.id) {
      deleteRow_(ss, 'Quotes', q.id);
    } else {
      seenTexts[t] = true;
      uniqueQuotes.push(q);
    }
  });

  var maxKeepBeforeAdd = Math.max(10, MAX_QUOTES_POOL - 5);
  if (uniqueQuotes.length > maxKeepBeforeAdd) {
    var excessCount = uniqueQuotes.length - maxKeepBeforeAdd;
    uniqueQuotes.slice(0, excessCount).forEach(function (oldQ) {
      addRow_(ss, '_Archive', {
        archived_at: todayStr_(),
        source_sheet: 'Quotes',
        original_id: oldQ.id || '',
        summary: '[' + (oldQ.time_slot || 'any') + '] ' + (oldQ.text || ''),
        raw_json: JSON.stringify(oldQ)
      });
      if (oldQ.id) deleteRow_(ss, 'Quotes', oldQ.id);
      archivedQuotes++;
    });
  }

  // 3. 依 Memory、近期倒數與口袋清單生成 5 句各時段新語錄
  if (!getGeminiKey_()) {
    aiSkippedReason = '尚未設定 GEMINI_API_KEY';
  } else {
    var memories = readSheetObjects_(ss, 'Memory').slice(0, 12).map(function (m) {
      return '[' + (m.category || '記憶') + '] ' + (m.content || '');
    }).join('\n');
    var cdSummary = readSheetObjects_(ss, 'Countdowns').slice(0, 5).map(function (c) {
      return c.title + ' (' + c.target_date + ')';
    }).join('、');
    var pocketSummary = readSheetObjects_(ss, 'PocketList').filter(function (p) {
      return !p.done;
    }).slice(0, 6).map(function (p) {
      return (p.category || '') + ':' + (p.title || '');
    }).join('、');

    var prompt = [
      '你是電子幽靈少女「小愛」（愛彌斯風格），駐守在昕的個人秘密基地。',
      '請根據主人的個人記憶、近期重要倒數與口袋清單，為 morning / afternoon / evening / night / any 五個時段各寫 1 句繁體中文打氣語錄（共 5 句）。',
      '每句 20～45 字、溫柔親切帶星海科幻感、自然呼應主人近況、不能與既有語錄重複。',
      '回傳 JSON 陣列：[{"time_slot":"morning","mood":"float","text":"..."}, ...]，mood 可選 idle/float/happy/cheer。',
      '主人記憶：\n' + (memories || '無'),
      '近期倒數：' + (cdSummary || '無'),
      '口袋清單（想吃/想買/待看）：' + (pocketSummary || '無')
    ].join('\n\n');

    try {
      var aiRes = callGeminiForXiaoai_(prompt);
      if (!aiRes.ok) {
        aiSkippedReason = aiRes.reason;
      } else if (Array.isArray(aiRes.data)) {
        aiRes.data.slice(0, 5).forEach(function (item) {
          var txt = String(item && item.text || '').trim();
          if (!txt || seenTexts[txt]) return;
          seenTexts[txt] = true;
          addRow_(ss, 'Quotes', {
            id: makeId_('q'),
            time_slot: ['morning', 'afternoon', 'evening', 'night', 'any'].indexOf(item.time_slot) >= 0 ? item.time_slot : 'any',
            mood: ['idle', 'float', 'happy', 'cheer'].indexOf(item.mood) >= 0 ? item.mood : 'happy',
            text: txt
          });
          addedQuotes++;
        });
      }
    } catch (err) {
      aiSkippedReason = String(err.message || err);
    }
  }

  var runTimestamp = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm');
  upsertConfig_(ss, 'last_weekly_maintenance', runTimestamp, '最近一次 AI 巡檢與語錄更新時間');

  return {
    archivedCountdowns: archivedCountdowns,
    archivedQuotes: archivedQuotes,
    addedQuotes: addedQuotes,
    aiSkippedReason: aiSkippedReason,
    lastRunAt: runTimestamp
  };
}

/**
 * ⏰ 每週自動排程入口函式（可直接在 Apps Script「觸發條件」中選取）
 * 每次執行會：歸檔超過 30 天舊倒數、整理語錄上限、呼叫 Gemini 依最新 Memory 生成 5 句新語錄。
 */
function weeklyAutoMaintenance() {
  var ss = getSpreadsheet_();
  var result = runMaintenance_(ss);
  Logger.log('XiaoAi weeklyAutoMaintenance result: ' + JSON.stringify(result));
  return result;
}

/**
 * 🪄 一鍵建立每週排程觸發器（在 Apps Script 編輯器上方選此函式點「執行」一次即可）
 * 預設：每週日早上 10:00（台灣時間）自動執行 weeklyAutoMaintenance()
 */
function setupWeeklyTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function (t) {
    if (t.getHandlerFunction() === 'weeklyAutoMaintenance') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('weeklyAutoMaintenance')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SUNDAY)
    .atHour(10)
    .inTimezone(TIMEZONE)
    .create();
  Logger.log('已建立每週日 10:00 (Asia/Taipei) weeklyAutoMaintenance 排程！');
}

function runAiCheer_(ss, timeSlot) {
  var memories = readSheetObjects_(ss, 'Memory').slice(0, 8).map(function (m) {
    return (m.category || '') + ': ' + (m.content || '');
  }).join('；');

  var prompt = [
    '你是電子幽靈少女「小愛」，請對主人「昕」說一句貼心應援（繁體中文、20～42字）。',
    '目前時段：' + (timeSlot || 'any') + '。',
    '主人記憶參考：' + (memories || '保持運動與日文學習'),
    '回傳 JSON 物件：{"time_slot":"' + (timeSlot || 'any') + '","mood":"cheer","text":"..."}'
  ].join('\n');

  var aiRes = callGeminiForXiaoai_(prompt);
  if (!aiRes.ok) {
    return { status: 'error', message: aiRes.reason };
  }
  return { status: 'ok', data: aiRes.data };
}

function importSyncPack_(ss, pack) {
  ensureV2Sheets_(ss);
  var imported = { memories: 0, countdowns: 0, quotes: 0, checklists: 0, pocketList: 0, quickNotes: 0, travelCards: 0 };
  var today = todayStr_();

  (Array.isArray(pack.memories) ? pack.memories : []).forEach(function (m) {
    if (!m || !m.content) return;
    addRow_(ss, 'Memory', {
      id: m.id || makeId_('mem'),
      category: m.category || '近期備忘',
      content: m.content,
      updated_at: m.updated_at || today
    });
    imported.memories++;
  });

  (Array.isArray(pack.countdowns) ? pack.countdowns : []).forEach(function (c) {
    if (!c || !c.title || !c.target_date) return;
    addRow_(ss, 'Countdowns', {
      id: c.id || makeId_('cd'),
      title: c.title,
      target_date: c.target_date,
      icon: c.icon || '⏳',
      note: c.note || ''
    });
    imported.countdowns++;
  });

  (Array.isArray(pack.quotes) ? pack.quotes : []).forEach(function (q) {
    if (!q || !q.text) return;
    addRow_(ss, 'Quotes', {
      id: q.id || makeId_('q'),
      time_slot: q.time_slot || 'any',
      mood: q.mood || 'happy',
      text: q.text
    });
    imported.quotes++;
  });

  (Array.isArray(pack.checklists) ? pack.checklists : []).forEach(function (cl) {
    if (!cl || !cl.title) return;
    var itemsJson = typeof cl.items_json === 'string'
      ? cl.items_json
      : JSON.stringify(Array.isArray(cl.items) ? cl.items : []);
    addRow_(ss, 'Checklists', {
      id: cl.id || makeId_('chk'),
      title: cl.title,
      icon: cl.icon || '🧳',
      category: cl.category || '清單',
      items_json: itemsJson,
      updated_at: cl.updated_at || today
    });
    imported.checklists++;
  });

  (Array.isArray(pack.pocketList) ? pack.pocketList : []).forEach(function (p) {
    if (!p || !p.title) return;
    addRow_(ss, 'PocketList', {
      id: p.id || makeId_('pkt'),
      category: p.category || '想買',
      title: p.title,
      note: p.note || '',
      url: p.url || '',
      done: Boolean(p.done),
      created_at: p.created_at || today
    });
    imported.pocketList++;
  });

  (Array.isArray(pack.quickNotes) ? pack.quickNotes : []).forEach(function (n) {
    if (!n || !n.content) return;
    addRow_(ss, 'QuickNotes', {
      id: n.id || makeId_('note'),
      title: n.title || '',
      content: n.content,
      pinned: Boolean(n.pinned),
      updated_at: n.updated_at || today
    });
    imported.quickNotes++;
  });

  (Array.isArray(pack.travelCards) ? pack.travelCards : []).forEach(function (tc) {
    if (!tc || !tc.title || !tc.content) return;
    addRow_(ss, 'TravelCards', {
      id: tc.id || makeId_('tc'),
      category: tc.category || '常用備忘',
      title: tc.title,
      content: tc.content,
      sub_text: tc.sub_text || '',
      updated_at: tc.updated_at || today
    });
    imported.travelCards++;
  });

  return imported;
}

/* ==================== HTTP 入口 (doGet / doPost) ==================== */

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var authErr = checkAuth_(params.key || params.accessKey);
    if (authErr) return jsonOut_(authErr);

    var ss = getSpreadsheet_();
    var getAction = String(params.action || 'getAll').trim();

    if (getAction === 'getPetProfile') {
      var cfgList = readSheetObjects_(ss, 'Config');
      var profileJson = '';
      var updatedAt = 0;
      cfgList.forEach(function (row) {
        if (row.key === 'pet_profile_json') profileJson = String(row.value || '');
        if (row.key === 'pet_profile_updated_at') updatedAt = Number(row.value || 0) || 0;
      });
      return jsonOut_({
        status: 'ok',
        apiVersion: API_VERSION,
        data: {
          profileJson: profileJson,
          updatedAt: updatedAt
        }
      });
    }

    ensureV2Sheets_(ss);

    var data = {
      Config: readSheetObjects_(ss, 'Config'),
      Quotes: readSheetObjects_(ss, 'Quotes'),
      Countdowns: readSheetObjects_(ss, 'Countdowns'),
      Memory: readSheetObjects_(ss, 'Memory'),
      Checklists: readSheetObjects_(ss, 'Checklists'),
      PocketList: readSheetObjects_(ss, 'PocketList'),
      QuickNotes: readSheetObjects_(ss, 'QuickNotes'),
      TravelCards: readSheetObjects_(ss, 'TravelCards')
    };

    return jsonOut_({
      status: 'ok',
      apiVersion: API_VERSION,
      aiEnabled: Boolean(getGeminiKey_()),
      data: data
    });
  } catch (err) {
    return jsonOut_({ status: 'error', message: String(err.message || err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return jsonOut_({ status: 'error', message: '試算表目前忙碌中，請稍後再試' });
  }
  try {
    var raw = (e && e.postData && e.postData.contents) || '{}';
    var body = JSON.parse(raw);

    var authErr = checkAuth_(body.accessKey || body.key);
    if (authErr) return jsonOut_(authErr);

    var ss = getSpreadsheet_();
    var action = String(body.action || '').trim();

    if (action === 'add') {
      var sheetAdd = String(body.sheet || '').trim();
      if (ENTITY_SHEETS.indexOf(sheetAdd) === -1) {
        return jsonOut_({ status: 'error', message: '不支援的工作表：' + sheetAdd });
      }
      addRow_(ss, sheetAdd, body.data || {});
      return jsonOut_({ status: 'ok', apiVersion: API_VERSION });
    }

    if (action === 'update') {
      var sheetUpd = String(body.sheet || '').trim();
      if (ENTITY_SHEETS.indexOf(sheetUpd) === -1) {
        return jsonOut_({ status: 'error', message: '不支援的工作表：' + sheetUpd });
      }
      var updated = updateRow_(ss, sheetUpd, body.id, body.data || {});
      return jsonOut_({ status: 'ok', updated: updated, apiVersion: API_VERSION });
    }

    if (action === 'delete') {
      var sheetDel = String(body.sheet || '').trim();
      if (ENTITY_SHEETS.indexOf(sheetDel) === -1) {
        return jsonOut_({ status: 'error', message: '不支援的工作表：' + sheetDel });
      }
      var deleted = deleteRow_(ss, sheetDel, body.id);
      return jsonOut_({ status: 'ok', deleted: deleted, apiVersion: API_VERSION });
    }

    if (action === 'saveConfig') {
      upsertConfig_(ss, body.key, body.value, body.note);
      return jsonOut_({ status: 'ok', apiVersion: API_VERSION });
    }

    if (action === 'savePetProfile') {
      var profileRaw = typeof body.profileJson === 'string'
        ? body.profileJson
        : JSON.stringify(body.profile || {});
      var ts = Number(body.updatedAt) || Date.now();
      upsertConfig_(ss, 'pet_profile_json', profileRaw, '桌寵跨裝置雲端存檔（手機／平板互通）');
      upsertConfig_(ss, 'pet_profile_updated_at', String(ts), '桌寵存檔最後同步時間戳');
      return jsonOut_({
        status: 'ok',
        apiVersion: API_VERSION,
        data: { updatedAt: ts }
      });
    }

    if (action === 'upgradeSheet') {
      var upg = upgradeSpreadsheet_(ss, {
        removeLegacyPortals: Boolean(body.removeLegacyPortals),
        removeLegacyHabits: Boolean(body.removeLegacyHabits)
      });
      return jsonOut_({ status: 'ok', apiVersion: API_VERSION, data: upg });
    }

    if (action === 'importSyncPack') {
      var imp = importSyncPack_(ss, body.pack || {});
      return jsonOut_({ status: 'ok', apiVersion: API_VERSION, data: { imported: imp } });
    }

    if (action === 'runMaintenance') {
      var maint = runMaintenance_(ss);
      return jsonOut_({ status: 'ok', apiVersion: API_VERSION, data: maint });
    }

    if (action === 'aiCheer') {
      return jsonOut_(runAiCheer_(ss, body.time_slot));
    }

    return jsonOut_({ status: 'error', message: '未知操作：' + action });
  } catch (err) {
    return jsonOut_({ status: 'error', message: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

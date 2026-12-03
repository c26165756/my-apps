/**
 * 每日糖鹽度快記 — 純 JSON API 後端 (v4.1)
 * ======================================================
 * 前端已完全獨立託管於 GitHub Pages（brix/index.html），
 * 本 Apps Script 只需要這「唯一一個 Code.gs 檔案」，不需再貼任何 HTML！
 *
 * 【公司帳號初次部署步驟】
 * 1. 用公司帳號登入 script.google.com，建立新專案「糖鹽度 API」
 * 2. 將本檔完整貼進 Code.gs 並存檔
 * 3. 左側「專案設定 → 指令碼屬性」新增：
 *    屬性：ACCESS_KEY   值：廠內專屬暗號
 * 4. 右上「部署 → 新增部署 → 類型選網頁應用程式」：
 *    - 執行身分：我（公司帳號）
 *    - 誰可以存取：所有人
 * 5. 複製產生的 /exec 網址更新到 GitHub 的 brix/index.html 即可！
 *
 * 【選配：自動每月定期清理一年前紀錄】
 * 若希望全自動清理，可在左側「觸發條件」新增：
 * 函式選 scheduledCleanupOldRecords → 時間驅動 → 月計時器
 */

const SPREADSHEET_ID = "15cGzAK7D8IX2qRtaafr8kV6I7IAk7Bub9Vb73tYBxq8";
const SPEC_SHEET_NAME = "品項標準";
const RESPONSE_SHEET_NAME = "表單回應 3";
const ARCHIVE_SHEET_NAME = "糖鹽度記錄";
const POT_LOG_SHEET_NAME = "鍋數記錄";

// 左表品項名稱與右表品名不同時的備援對應（優先仍會自動解析 F 欄公式）
const RIGHT_NAME_ALIASES = {
  "肉排滷汁": "滷汁"
};

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getAccessKey_() {
  return String(PropertiesService.getScriptProperties().getProperty("ACCESS_KEY") || "").trim();
}

function isAuthorized_(providedKey) {
  const expected = getAccessKey_();
  if (!expected) return true;
  return String(providedKey || "").trim() === expected;
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const reqKey = params.key ? String(params.key).trim() : "";
  if (!isAuthorized_(reqKey)) {
    return jsonResponse_({ ok: false, code: "AUTH_FAILED", error: "暗號錯誤或無存取權限" });
  }

  const action = params.action ? String(params.action).trim() : "daily";
  if (action === "ping") {
    return jsonResponse_({
      ok: true,
      service: "糖鹽度記錄 API v4.1",
      authConfigured: Boolean(getAccessKey_())
    });
  }
  if (action === "history") {
    return jsonResponse_(
      getHistoryRecords({
        date: params.date || "",
        days: Number(params.days) || 0
      })
    );
  }
  if (action === "previewCleanup") {
    return jsonResponse_(previewCleanupOldRecords(Number(params.years) || 1));
  }
  if (action === "exportOld") {
    return jsonResponse_(exportOldRecords(Number(params.years) || 1));
  }
  // 預設：daily
  const reqDate = params.date ? String(params.date).trim() : "";
  return jsonResponse_(getDailyPotData(reqDate));
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : "";
    const body = raw ? JSON.parse(raw) : {};
    const reqKey = body.key ? String(body.key).trim() : "";
    if (!isAuthorized_(reqKey)) {
      return jsonResponse_({ ok: false, code: "AUTH_FAILED", error: "暗號錯誤或無存取權限" });
    }

    const action = String(body.action || "").trim();
    const payload = body.payload || {};

    switch (action) {
      case "addRecord":
        return jsonResponse_(addCloudRecord(payload));
      case "updateRecord":
        return jsonResponse_(updateCloudRecord(payload));
      case "deleteRecord":
        return jsonResponse_(deleteCloudRecord(payload));
      case "updateTargetPots":
        return jsonResponse_(updateTargetPotsInSheet(payload.potsMap || {}, payload.date || ""));
      case "updateManufactureQty":
        return jsonResponse_(updateManufactureQtyInSheet(payload.qtyMap || {}, payload.date || ""));
      case "saveSpecs":
        return jsonResponse_(saveSpecsToSheet(payload.specs || {}, payload.date || ""));
      case "cleanupOldRecords":
        return jsonResponse_(cleanupOldRecords(Number(payload.years) || 1));
      default:
        return jsonResponse_({ ok: false, error: "不支援的 API 指令：" + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: "請求解析失敗：" + String(err) });
  }
}

/* ==================== 查詢與寫入主功能 ==================== */

/** 讀取指定日期的品項規格、當天鍋數、製造量換算表、當日已測明細與各品項最近數值 */
function getDailyPotData(reqDate) {
  try {
    const tz = Session.getScriptTimeZone() || "Asia/Taipei";
    const dateISO =
      reqDate && String(reqDate).trim()
        ? String(reqDate).trim()
        : Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const specData = readSpecSheet_(ss);
    const progress = readDateProgressAndLastValues_(ss, dateISO, tz, specData.products);

    return {
      ok: true,
      date: dateISO,
      updatedAt: Utilities.formatDate(new Date(), tz, "yyyy-MM-dd HH:mm:ss"),
      authConfigured: Boolean(getAccessKey_()),
      products: specData.products,
      specs: specData.specs,
      targetPots: specData.targetPots,
      unitPerPot: specData.unitPerPot,
      manufactureQty: specData.manufactureQty,
      donePots: progress.donePots,
      loggedPotNumbers: progress.loggedPotNumbers,
      records: progress.records,
      lastValuesByProduct: progress.lastValuesByProduct
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/** 查詢雲端歷史紀錄（支援指定單一日期，或近 N 天） */
function getHistoryRecords(params) {
  try {
    const tz = Session.getScriptTimeZone() || "Asia/Taipei";
    const reqDate = params && params.date ? String(params.date).trim() : "";
    const reqDays = params && params.days ? Math.min(Math.max(Number(params.days) || 0, 1), 180) : 0;

    let cutoffISO = "";
    if (!reqDate) {
      const days = reqDays || 30;
      const d = new Date();
      d.setDate(d.getDate() - days);
      cutoffISO = Utilities.formatDate(d, tz, "yyyy-MM-dd");
    }

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const respSheet = ss.getSheetByName(RESPONSE_SHEET_NAME);
    const archSheet = ss.getSheetByName(ARCHIVE_SHEET_NAME);

    const records = [];
    const seenDatesInResp = {};

    function collectFromSheet_(sheet, sourceTag, skipDatesMap) {
      if (!sheet) return;
      const lastRow = sheet.getLastRow();
      if (lastRow < 2) return;
      const values = sheet.getRange(2, 1, lastRow - 1, 7).getValues();
      for (let i = 0; i < values.length; i++) {
        const row = values[i];
        const prod = String(row[2] || "").trim();
        if (!prod) continue;
        const rowISO = normalizeDateToISO_(row[1] || row[0], tz);
        if (!rowISO) continue;

        if (reqDate) {
          if (rowISO !== reqDate) continue;
        } else if (cutoffISO && rowISO < cutoffISO) {
          continue;
        }

        if (skipDatesMap && skipDatesMap[rowISO]) continue;
        if (!skipDatesMap) seenDatesInResp[rowISO] = true;

        const sheetRow = i + 2;
        records.push({
          id: sourceTag + "_" + sheetRow,
          sheetRow: sourceTag === "cloud" ? sheetRow : 0,
          archiveRow: sourceTag === "arch" ? sheetRow : 0,
          date: rowISO,
          time: formatTimeHHMM_(row[0], tz),
          product: prod,
          brix: cellToCleanStr_(row[3]),
          salt: cellToCleanStr_(row[4]),
          pot: cellToCleanStr_(row[5]),
          note: String(row[6] || "").trim(),
          synced: true,
          fromCloud: true
        });
      }
    }

    collectFromSheet_(respSheet, "cloud", null);

    if (archSheet && ((reqDate && records.length === 0) || (!reqDate && cutoffISO))) {
      collectFromSheet_(archSheet, "arch", seenDatesInResp);
    }

    records.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      if (a.time !== b.time) return a.time < b.time ? 1 : -1;
      return (b.sheetRow || b.archiveRow || 0) - (a.sheetRow || a.archiveRow || 0);
    });

    return {
      ok: true,
      mode: reqDate ? "date" : "range",
      date: reqDate,
      days: reqDate ? 0 : reqDays || 30,
      count: records.length,
      records: records
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/** 網頁新增一筆紀錄，直接寫入「表單回應 3」 */
function addCloudRecord(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const tz = Session.getScriptTimeZone() || "Asia/Taipei";
    const validated = validateRecordPayload_(payload, tz);
    if (!validated.ok) return validated;

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const respSheet = ss.getSheetByName(RESPONSE_SHEET_NAME);
    if (!respSheet) return { ok: false, error: "找不到「表單回應 3」工作表" };

    const now = new Date();
    respSheet.appendRow([
      now,
      validated.recordDateObj,
      validated.product,
      validated.brixNum,
      validated.saltNum,
      validated.potNum,
      validated.note
    ]);
    const insertedRow = respSheet.getLastRow();
    SpreadsheetApp.flush();

    return {
      ok: true,
      sheetRow: insertedRow,
      data: getDailyPotData(validated.dateISO)
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/** 網頁編輯既有紀錄，同步更新「表單回應 3」與「糖鹽度記錄」（保留原時間戳記） */
function updateCloudRecord(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const tz = Session.getScriptTimeZone() || "Asia/Taipei";
    const orig = (payload && payload.original) || {};
    const validated = validateRecordPayload_(payload && payload.updated, tz);
    if (!validated.ok) return validated;

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const respSheet = ss.getSheetByName(RESPONSE_SHEET_NAME);
    const archSheet = ss.getSheetByName(ARCHIVE_SHEET_NAME);
    if (!respSheet) return { ok: false, error: "找不到「表單回應 3」工作表" };

    const target = {
      date: String(orig.date || "").trim(),
      product: String(orig.product || "").trim(),
      brix: orig.brix,
      salt: orig.salt,
      pot: orig.pot
    };

    const updatedCells = [
      validated.recordDateObj,
      validated.product,
      validated.brixNum,
      validated.saltNum,
      validated.potNum,
      validated.note
    ];

    function findAndUpdate_(sheet, hintRow) {
      const matchRow = findMatchingRow_(sheet, target, hintRow, 10000, tz);
      if (matchRow !== -1) {
        sheet.getRange(matchRow, 2, 1, 6).setValues([updatedCells]);
      }
      return matchRow;
    }

    const updatedRespRow = findAndUpdate_(respSheet, Number(orig.sheetRow) || 0);
    const updatedArchRow = findAndUpdate_(archSheet, Number(orig.archiveRow) || 0);

    if (updatedRespRow === -1 && updatedArchRow === -1) {
      return {
        ok: false,
        notFound: true,
        error: "在試算表中找不到對應列（可能已被其他人刪除或修改）"
      };
    }

    SpreadsheetApp.flush();
    const refreshDate =
      payload && payload.activeDate ? String(payload.activeDate).trim() : validated.dateISO;
    return {
      ok: true,
      updatedRespRow: updatedRespRow,
      updatedArchRow: updatedArchRow,
      data: getDailyPotData(refreshDate)
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/** 網頁刪除紀錄，雙邊同步刪除「表單回應 3」與「糖鹽度記錄」 */
function deleteCloudRecord(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const tz = Session.getScriptTimeZone() || "Asia/Taipei";
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const respSheet = ss.getSheetByName(RESPONSE_SHEET_NAME);
    const archSheet = ss.getSheetByName(ARCHIVE_SHEET_NAME);
    if (!respSheet) return { ok: false, error: "找不到「表單回應 3」工作表" };

    const target = {
      date: String((payload && payload.date) || "").trim(),
      product: String((payload && payload.product) || "").trim(),
      brix: payload && payload.brix,
      salt: payload && payload.salt,
      pot: payload && payload.pot
    };

    const deletedRespRow = findMatchingRow_(
      respSheet,
      target,
      Number(payload && payload.sheetRow) || 0,
      10000,
      tz
    );
    if (deletedRespRow !== -1) respSheet.deleteRow(deletedRespRow);

    const deletedArchRow = findMatchingRow_(
      archSheet,
      target,
      Number(payload && payload.archiveRow) || 0,
      10000,
      tz
    );
    if (deletedArchRow !== -1) archSheet.deleteRow(deletedArchRow);

    if (deletedRespRow === -1 && deletedArchRow === -1) {
      return {
        ok: false,
        notFound: true,
        error: "在「表單回應 3」與「糖鹽度記錄」都找不到完全符合的列（可能已被刪除）",
        data: getDailyPotData(target.date)
      };
    }

    SpreadsheetApp.flush();
    return {
      ok: true,
      deletedRespRow: deletedRespRow,
      deletedArchRow: deletedArchRow,
      data: getDailyPotData(target.date)
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/** 批次更新「當天鍋數」→ 換算寫回 J 欄製造量，保留 F 欄公式 */
function updateTargetPotsInSheet(potsMap, reqDate) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = ss.getSheetByName(SPEC_SHEET_NAME);
    if (!sheet) return { ok: false, error: "找不到「品項標準」工作表" };

    const updatedCount = batchWritePotsOrQty_(sheet, potsMap || {}, "pots");
    SpreadsheetApp.flush();

    const fresh = getDailyPotData(reqDate);
    fresh.updatedCount = updatedCount;
    return fresh;
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/** 批次更新「製造量 (J 欄)」 */
function updateManufactureQtyInSheet(qtyMap, reqDate) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = ss.getSheetByName(SPEC_SHEET_NAME);
    if (!sheet) return { ok: false, error: "找不到「品項標準」工作表" };

    const updatedCount = batchWritePotsOrQty_(sheet, qtyMap || {}, "qty");
    SpreadsheetApp.flush();

    const fresh = getDailyPotData(reqDate);
    fresh.updatedCount = updatedCount;
    return fresh;
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/** 批次儲存參考規格 (B:E) 與當天鍋數 (J) */
function saveSpecsToSheet(specsPayload, reqDate) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = ss.getSheetByName(SPEC_SHEET_NAME);
    if (!sheet) return { ok: false, error: "找不到「品項標準」工作表" };

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return { ok: false, error: "「品項標準」工作表為空" };

    const numRows = lastRow - 1;
    const leftBlockValues = sheet.getRange(2, 1, numRows, 5).getValues();
    const beFormulas = sheet.getRange(2, 2, numRows, 4).getFormulas();
    const outBE = [];
    const potsMap = {};
    let specUpdatedCount = 0;

    for (let i = 0; i < numRows; i++) {
      const prod = String(leftBlockValues[i][0] || "").trim();
      const rowOut = [];
      for (let c = 0; c < 4; c++) {
        rowOut.push(beFormulas[i][c] ? beFormulas[i][c] : leftBlockValues[i][c + 1]);
      }

      if (prod && specsPayload && Object.prototype.hasOwnProperty.call(specsPayload, prod)) {
        const sp = specsPayload[prod] || {};
        const fields = ["bMin", "bMax", "sMin", "sMax"];
        for (let c = 0; c < 4; c++) {
          if (beFormulas[i][c]) continue;
          const raw = sp[fields[c]];
          if (raw === "" || raw === null || raw === undefined) {
            rowOut[c] = "";
          } else {
            const num = Number(raw);
            if (!isNaN(num)) rowOut[c] = num;
          }
        }
        specUpdatedCount += 1;
        if (sp.targetPot !== undefined && sp.targetPot !== "") {
          potsMap[prod] = Number(sp.targetPot);
        }
      }
      outBE.push(rowOut);
    }

    sheet.getRange(2, 2, numRows, 4).setValues(outBE);
    const potUpdatedCount = batchWritePotsOrQty_(sheet, potsMap, "pots");

    SpreadsheetApp.flush();
    const fresh = getDailyPotData(reqDate);
    fresh.updatedCount = specUpdatedCount;
    fresh.potUpdatedCount = potUpdatedCount;
    return fresh;
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/* ==================== 一年以前舊資料清理功能 ==================== */

function getCleanupTargets_() {
  return [
    { name: RESPONSE_SHEET_NAME, primaryDateCol: 1, fallbackDateCol: 0 }, // 表單回應 3: B欄日期、A欄時間戳
    { name: ARCHIVE_SHEET_NAME, primaryDateCol: 1, fallbackDateCol: 0 },  // 糖鹽度記錄: B欄日期、A欄時間戳
    { name: POT_LOG_SHEET_NAME, primaryDateCol: 0, fallbackDateCol: 0 }   // 鍋數記錄: A欄日期
  ];
}

function calcCleanupCutoffISO_(years, tz) {
  const safeYears = Math.min(Math.max(Number(years) || 1, 0.5), 10);
  const d = new Date();
  d.setDate(d.getDate() - Math.round(safeYears * 365));
  return Utilities.formatDate(d, tz, "yyyy-MM-dd");
}

/** 找出指定工作表中日期早於 cutoffISO 的列號清單（1-indexed，不含第 1 列標題） */
function findOldRowNumbers_(sheet, primaryDateCol, fallbackDateCol, cutoffISO, tz) {
  const oldRows = [];
  if (!sheet) return { totalDataRows: 0, oldRows: oldRows, oldestDate: "" };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { totalDataRows: 0, oldRows: oldRows, oldestDate: "" };

  const numCols = Math.max(primaryDateCol, fallbackDateCol) + 1;
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  let oldestDate = "";

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const rowISO = normalizeDateToISO_(row[primaryDateCol] || row[fallbackDateCol], tz);
    if (!rowISO) continue; // 無法解析日期的列一律保留，避免誤刪
    if (!oldestDate || rowISO < oldestDate) oldestDate = rowISO;
    if (rowISO < cutoffISO) {
      oldRows.push(i + 2);
    }
  }
  return { totalDataRows: values.length, oldRows: oldRows, oldestDate: oldestDate };
}

/** 將排序好的列號合併為連續區段，並由下往上排列以便安全呼叫 deleteRows() */
function groupContiguousRowsDesc_(sortedRowNumbers) {
  if (!sortedRowNumbers || !sortedRowNumbers.length) return [];
  const runs = [];
  let start = sortedRowNumbers[0];
  let count = 1;
  for (let i = 1; i < sortedRowNumbers.length; i++) {
    if (sortedRowNumbers[i] === start + count) {
      count += 1;
    } else {
      runs.push({ start: start, count: count });
      start = sortedRowNumbers[i];
      count = 1;
    }
  }
  runs.push({ start: start, count: count });
  runs.reverse();
  return runs;
}

/** 預覽 N 年前（預設 1 年）將被清理的各分頁筆數（唯讀不刪除） */
function previewCleanupOldRecords(years) {
  try {
    const tz = Session.getScriptTimeZone() || "Asia/Taipei";
    const safeYears = Math.min(Math.max(Number(years) || 1, 0.5), 10);
    const cutoffISO = calcCleanupCutoffISO_(safeYears, tz);
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const targets = getCleanupTargets_();

    const summary = {};
    let totalToDelete = 0;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const sheet = ss.getSheetByName(t.name);
      const scan = findOldRowNumbers_(sheet, t.primaryDateCol, t.fallbackDateCol, cutoffISO, tz);
      summary[t.name] = {
        exists: Boolean(sheet),
        totalRows: scan.totalDataRows,
        oldCount: scan.oldRows.length,
        oldestDate: scan.oldestDate
      };
      totalToDelete += scan.oldRows.length;
    }

    return {
      ok: true,
      years: safeYears,
      cutoffDate: cutoffISO,
      totalToDelete: totalToDelete,
      sheets: summary
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/** 匯出 N 年前舊資料供清理前備份 CSV（整合「表單回應 3」與「糖鹽度記錄」，自動以日期去重） */
function exportOldRecords(years) {
  try {
    const tz = Session.getScriptTimeZone() || "Asia/Taipei";
    const safeYears = Math.min(Math.max(Number(years) || 1, 0.5), 10);
    const cutoffISO = calcCleanupCutoffISO_(safeYears, tz);
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

    const rowsOut = [];
    const seenDates = {};

    function collectOld_(sheetName, skipSeen) {
      const sheet = ss.getSheetByName(sheetName);
      if (!sheet) return;
      const lastRow = sheet.getLastRow();
      if (lastRow < 2) return;
      const values = sheet.getRange(2, 1, lastRow - 1, 7).getValues();
      for (let i = 0; i < values.length; i++) {
        const row = values[i];
        const rowISO = normalizeDateToISO_(row[1] || row[0], tz);
        if (!rowISO || rowISO >= cutoffISO) continue;
        if (skipSeen && seenDates[rowISO]) continue;
        if (!skipSeen) seenDates[rowISO] = true;
        rowsOut.push({
          date: rowISO,
          time: formatTimeHHMM_(row[0], tz),
          product: String(row[2] || "").trim(),
          brix: cellToCleanStr_(row[3]),
          salt: cellToCleanStr_(row[4]),
          pot: cellToCleanStr_(row[5]),
          note: String(row[6] || "").trim(),
          source: sheetName
        });
      }
    }

    collectOld_(ARCHIVE_SHEET_NAME, false);
    collectOld_(RESPONSE_SHEET_NAME, true);

    rowsOut.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return String(a.time || "").localeCompare(String(b.time || ""));
    });

    return {
      ok: true,
      cutoffDate: cutoffISO,
      count: rowsOut.length,
      records: rowsOut
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/** 正式清理 N 年前（預設 1 年）舊紀錄：以連續區段由下往上批次 deleteRows，速度快且保留格式與表單連動 */
function cleanupOldRecords(years) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const tz = Session.getScriptTimeZone() || "Asia/Taipei";
    const safeYears = Math.min(Math.max(Number(years) || 1, 0.5), 10);
    const cutoffISO = calcCleanupCutoffISO_(safeYears, tz);
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const targets = getCleanupTargets_();

    const deletedBySheet = {};
    let totalDeleted = 0;

    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const sheet = ss.getSheetByName(t.name);
      if (!sheet) {
        deletedBySheet[t.name] = 0;
        continue;
      }
      const scan = findOldRowNumbers_(sheet, t.primaryDateCol, t.fallbackDateCol, cutoffISO, tz);
      const runs = groupContiguousRowsDesc_(scan.oldRows);
      for (let r = 0; r < runs.length; r++) {
        sheet.deleteRows(runs[r].start, runs[r].count);
      }
      deletedBySheet[t.name] = scan.oldRows.length;
      totalDeleted += scan.oldRows.length;
    }

    SpreadsheetApp.flush();
    return {
      ok: true,
      years: safeYears,
      cutoffDate: cutoffISO,
      totalDeleted: totalDeleted,
      deletedBySheet: deletedBySheet
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/** 選配：供 Apps Script 時間驅動觸發條件使用（每月自動清理一年以前舊資料） */
function scheduledCleanupOldRecords() {
  const res = cleanupOldRecords(1);
  Logger.log("scheduledCleanupOldRecords: " + JSON.stringify(res));
  return res;
}

/* ==================== 內部工具函式 ==================== */

function readSpecSheet_(ss) {
  const sheet = ss.getSheetByName(SPEC_SHEET_NAME);
  const products = [];
  const specs = {};
  const targetPots = {};
  const unitPerPot = {};
  const manufactureQty = {};
  const leftMeta = {};
  const rightIndexByName = {};
  const rightIndexByRow = {};

  if (!sheet) {
    return {
      products: products,
      specs: specs,
      targetPots: targetPots,
      unitPerPot: unitPerPot,
      manufactureQty: manufactureQty,
      leftMeta: leftMeta,
      rightIndexByName: rightIndexByName,
      rightIndexByRow: rightIndexByRow
    };
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return {
      products: products,
      specs: specs,
      targetPots: targetPots,
      unitPerPot: unitPerPot,
      manufactureQty: manufactureQty,
      leftMeta: leftMeta,
      rightIndexByName: rightIndexByName,
      rightIndexByRow: rightIndexByRow
    };
  }

  const numRows = lastRow - 1;
  const maxCol = Math.max(10, sheet.getLastColumn());
  const values = sheet.getRange(2, 1, numRows, Math.min(maxCol, 10)).getValues();
  const fFormulas = sheet.getRange(2, 6, numRows, 1).getFormulas();

  for (let i = 0; i < numRows; i++) {
    const row = values[i];
    if (row.length < 10) continue;
    const rName = String(row[7] || "").trim();
    if (!rName || rName === "品名") continue;
    const unitNum = Number(row[8]);
    const qtyNum = Number(row[9]);
    const info = {
      row: i + 2,
      name: rName,
      unitPerPot: !isNaN(unitNum) && unitNum > 0 ? unitNum : 1,
      manufactureQty: isNaN(qtyNum) || qtyNum < 0 ? 0 : qtyNum
    };
    rightIndexByName[rName] = info;
    rightIndexByRow[info.row] = info;
  }

  for (let i = 0; i < numRows; i++) {
    const row = values[i];
    const name = String(row[0] || "").trim();
    if (!name) continue;

    const fFormula = String(fFormulas[i][0] || "").trim();
    let rightInfo = null;

    if (fFormula) {
      const m = fFormula.match(/\$?J\$?(\d+)/i);
      if (m) {
        const refRow = Number(m[1]);
        if (rightIndexByRow[refRow]) {
          rightInfo = rightIndexByRow[refRow];
        } else if (refRow >= 2 && refRow <= lastRow) {
          const refVals = values[refRow - 2];
          const unitNum = Number(refVals[8]);
          const qtyNum = Number(refVals[9]);
          rightInfo = {
            row: refRow,
            name: String(refVals[7] || name).trim(),
            unitPerPot: !isNaN(unitNum) && unitNum > 0 ? unitNum : 1,
            manufactureQty: isNaN(qtyNum) || qtyNum < 0 ? 0 : qtyNum
          };
        }
      }
    }
    if (!rightInfo && rightIndexByName[name]) {
      rightInfo = rightIndexByName[name];
    }
    if (!rightInfo && RIGHT_NAME_ALIASES[name] && rightIndexByName[RIGHT_NAME_ALIASES[name]]) {
      rightInfo = rightIndexByName[RIGHT_NAME_ALIASES[name]];
    }

    const potNum = Number(row[5]);
    const safePot = isNaN(potNum) || potNum < 0 ? 0 : Math.round(potNum * 10) / 10;

    products.push(name);
    targetPots[name] = safePot;
    if (rightInfo) {
      unitPerPot[name] = rightInfo.unitPerPot;
      manufactureQty[name] = rightInfo.manufactureQty;
    }

    specs[name] = {
      bMin: cellToNumOrEmpty_(row[1]),
      bMax: cellToNumOrEmpty_(row[2]),
      sMin: cellToNumOrEmpty_(row[3]),
      sMax: cellToNumOrEmpty_(row[4]),
      targetPot: safePot,
      unitPerPot: rightInfo ? rightInfo.unitPerPot : 1,
      manufactureQty: rightInfo ? rightInfo.manufactureQty : 0,
      hasRightLink: Boolean(rightInfo),
      rightName: rightInfo ? rightInfo.name : ""
    };

    leftMeta[name] = {
      leftRow: i + 2,
      hasFormula: Boolean(fFormula),
      rightInfo: rightInfo
    };
  }

  return {
    products: products,
    specs: specs,
    targetPots: targetPots,
    unitPerPot: unitPerPot,
    manufactureQty: manufactureQty,
    leftMeta: leftMeta,
    rightIndexByName: rightIndexByName,
    rightIndexByRow: rightIndexByRow
  };
}

function batchWritePotsOrQty_(sheet, inputMap, mode) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;

  const ss = sheet.getParent();
  const specData = readSpecSheet_(ss);
  const numRows = lastRow - 1;

  const colJValues = sheet.getRange(2, 10, numRows, 1).getValues();
  const colJFormulas = sheet.getRange(2, 10, numRows, 1).getFormulas();
  const outJ = [];
  for (let i = 0; i < numRows; i++) {
    outJ.push([colJFormulas[i][0] ? colJFormulas[i][0] : colJValues[i][0]]);
  }

  const colFValues = sheet.getRange(2, 6, numRows, 1).getValues();
  const colFFormulas = sheet.getRange(2, 6, numRows, 1).getFormulas();
  const outF = [];
  for (let i = 0; i < numRows; i++) {
    outF.push([colFFormulas[i][0] ? colFFormulas[i][0] : colFValues[i][0]]);
  }

  let jDirty = false;
  let fDirty = false;
  let updatedCount = 0;

  const keys = Object.keys(inputMap || {});
  for (let k = 0; k < keys.length; k++) {
    const prod = keys[k];
    const val = Number(inputMap[prod]);
    if (isNaN(val) || val < 0) continue;

    const meta = specData.leftMeta[prod];
    let rightInfo = meta ? meta.rightInfo : null;
    if (!rightInfo && specData.rightIndexByName[prod]) {
      rightInfo = specData.rightIndexByName[prod];
    }

    if (rightInfo) {
      const idx = rightInfo.row - 2;
      if (idx >= 0 && idx < numRows && !colJFormulas[idx][0]) {
        const newQty =
          mode === "qty"
            ? Math.round(val * 100) / 100
            : Math.round(val * rightInfo.unitPerPot * 100) / 100;
        outJ[idx][0] = newQty;
        jDirty = true;
        updatedCount += 1;
      }
    } else if (meta && !meta.hasFormula && mode === "pots") {
      const idx = meta.leftRow - 2;
      if (idx >= 0 && idx < numRows) {
        outF[idx][0] = val;
        fDirty = true;
        updatedCount += 1;
      }
    }
  }

  if (jDirty) sheet.getRange(2, 10, numRows, 1).setValues(outJ);
  if (fDirty) sheet.getRange(2, 6, numRows, 1).setValues(outF);
  return updatedCount;
}

function readDateProgressAndLastValues_(ss, targetDateISO, tz, productList) {
  const sheet = ss.getSheetByName(RESPONSE_SHEET_NAME);
  const donePots = {};
  const loggedPotNumbers = {};
  const records = [];
  const lastValuesByProduct = {};

  if (!sheet) {
    return {
      donePots: donePots,
      loggedPotNumbers: loggedPotNumbers,
      records: records,
      lastValuesByProduct: lastValuesByProduct
    };
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return {
      donePots: donePots,
      loggedPotNumbers: loggedPotNumbers,
      records: records,
      lastValuesByProduct: lastValuesByProduct
    };
  }

  const startRow = Math.max(2, lastRow - 1000);
  const numRows = lastRow - startRow + 1;
  const values = sheet.getRange(startRow, 1, numRows, 7).getValues();

  for (let i = values.length - 1; i >= 0; i--) {
    const row = values[i];
    const tsVal = row[0];
    const dateVal = row[1];
    const prod = String(row[2] || "").trim();
    if (!prod) continue;

    const brix = cellToCleanStr_(row[3]);
    const salt = cellToCleanStr_(row[4]);
    const potRaw = cellToCleanStr_(row[5]);
    const note = String(row[6] || "").trim();
    const rowISO = normalizeDateToISO_(dateVal || tsVal, tz);

    if (!lastValuesByProduct[prod] && brix !== "" && salt !== "") {
      lastValuesByProduct[prod] = {
        brix: brix,
        salt: salt,
        pot: potRaw,
        date: rowISO,
        time: formatTimeHHMM_(tsVal, tz)
      };
    }

    if (rowISO !== targetDateISO) continue;

    donePots[prod] = (donePots[prod] || 0) + 1;
    const potNum = Number(potRaw);
    if (!isNaN(potNum) && potNum > 0) {
      if (!loggedPotNumbers[prod]) loggedPotNumbers[prod] = [];
      if (loggedPotNumbers[prod].indexOf(potNum) === -1) {
        loggedPotNumbers[prod].push(potNum);
      }
    }

    records.push({
      id: "cloud_" + (startRow + i),
      sheetRow: startRow + i,
      date: rowISO,
      time: formatTimeHHMM_(tsVal, tz),
      product: prod,
      brix: brix,
      salt: salt,
      pot: potRaw,
      note: note,
      synced: true,
      fromCloud: true
    });
  }

  const missingProducts = (productList || []).filter(function (p) {
    return !lastValuesByProduct[p];
  });
  if (missingProducts.length > 0 && startRow > 2) {
    const missingMap = {};
    missingProducts.forEach(function (p) { missingMap[p] = true; });
    let remaining = missingProducts.length;
    const olderValues = sheet.getRange(2, 1, startRow - 2, 6).getValues();
    for (let i = olderValues.length - 1; i >= 0 && remaining > 0; i--) {
      const row = olderValues[i];
      const prod = String(row[2] || "").trim();
      if (!missingMap[prod]) continue;
      const brix = cellToCleanStr_(row[3]);
      const salt = cellToCleanStr_(row[4]);
      if (brix === "" || salt === "") continue;
      lastValuesByProduct[prod] = {
        brix: brix,
        salt: salt,
        pot: cellToCleanStr_(row[5]),
        date: normalizeDateToISO_(row[1] || row[0], tz),
        time: formatTimeHHMM_(row[0], tz)
      };
      delete missingMap[prod];
      remaining -= 1;
    }
  }

  return {
    donePots: donePots,
    loggedPotNumbers: loggedPotNumbers,
    records: records,
    lastValuesByProduct: lastValuesByProduct
  };
}

function validateRecordPayload_(payload, tz) {
  const product = String((payload && payload.product) || "").trim();
  const brixNum = Number(payload && payload.brix);
  const saltNum = Number(payload && payload.salt);
  const potNum = Number(payload && payload.pot);
  const note = String((payload && payload.note) || "").trim();

  if (!product) return { ok: false, error: "請選擇品項名稱" };
  if (!payload || payload.brix === "" || payload.brix === null || payload.brix === undefined || isNaN(brixNum)) {
    return { ok: false, error: "請輸入正確的糖度數值" };
  }
  if (payload.salt === "" || payload.salt === null || payload.salt === undefined || isNaN(saltNum)) {
    return { ok: false, error: "請輸入正確的鹽度數值" };
  }
  if (isNaN(potNum) || potNum < 1) {
    return { ok: false, error: "請輸入正確的鍋號（至少為 1）" };
  }

  const now = new Date();
  const dateISO =
    normalizeDateToISO_(payload && payload.date, tz) ||
    Utilities.formatDate(now, tz, "yyyy-MM-dd");
  const parts = dateISO.split("-");
  const recordDateObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));

  return {
    ok: true,
    product: product,
    brixNum: brixNum,
    saltNum: saltNum,
    potNum: potNum,
    note: note,
    dateISO: dateISO,
    recordDateObj: recordDateObj
  };
}

function numOrStrEqual_(a, b) {
  const sa = cellToCleanStr_(a);
  const sb = cellToCleanStr_(b);
  if (sa === sb) return true;
  if (sa === "" || sb === "") return false;
  const na = Number(sa);
  const nb = Number(sb);
  if (!isNaN(na) && !isNaN(nb)) {
    return Math.abs(na - nb) < 1e-6;
  }
  return false;
}

function rowMatchesTarget_(row, target, tz) {
  const rowISO = normalizeDateToISO_(row[1] || row[0], tz);
  const prod = String(row[2] || "").trim();
  return (
    rowISO === target.date &&
    prod === target.product &&
    numOrStrEqual_(row[5], target.pot) &&
    numOrStrEqual_(row[3], target.brix) &&
    numOrStrEqual_(row[4], target.salt)
  );
}

function findMatchingRow_(sheet, target, preferredRow, scanLimit, tz) {
  if (!sheet) return -1;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;

  if (preferredRow >= 2 && preferredRow <= lastRow) {
    const candidate = sheet.getRange(preferredRow, 1, 1, 7).getValues()[0];
    if (rowMatchesTarget_(candidate, target, tz)) {
      return preferredRow;
    }
  }

  const startRow = Math.max(2, lastRow - scanLimit);
  const numRows = lastRow - startRow + 1;
  const values = sheet.getRange(startRow, 1, numRows, 7).getValues();
  for (let i = values.length - 1; i >= 0; i--) {
    if (rowMatchesTarget_(values[i], target, tz)) {
      return startRow + i;
    }
  }
  return -1;
}

function cellToCleanStr_(val) {
  if (val === "" || val === null || val === undefined) return "";
  return String(val).trim();
}

function cellToNumOrEmpty_(val) {
  if (val === "" || val === null || val === undefined) return "";
  const n = Number(val);
  return isNaN(n) ? "" : n;
}

function normalizeDateToISO_(val, tz) {
  if (!val) return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, "yyyy-MM-dd");
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (!m) return "";
  const y = m[1];
  const mo = ("0" + m[2]).slice(-2);
  const d = ("0" + m[3]).slice(-2);
  return y + "-" + mo + "-" + d;
}

function formatTimeHHMM_(val, tz) {
  if (!val) return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, "HH:mm");
  }
  const s = String(val);
  const m = s.match(/(\d{1,2}):(\d{2})/);
  return m ? ("0" + m[1]).slice(-2) + ":" + m[2] : "";
}

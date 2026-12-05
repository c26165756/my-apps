/**
 * 刷哪張？3 秒快查 — 純 JSON API 後端 (v4.0)
 * =========================================================================
 * 前端已完全獨立託管於 GitHub Pages（card/index.html + app.js + app.css），
 * 本 Apps Script 只需要這「唯一一個 Code.gs 檔案」，不需再保留 index.html！
 *
 * 【更新既有部署步驟（保留原本 /exec 網址，不用改 GitHub）】
 * 1. 開啟原本的 Apps Script 專案，將本檔完整貼入 Code.gs 並存檔（舊的 index.html 可留可刪）
 * 2. 左側「專案設定 → 指令碼屬性」新增以下屬性（不要把金鑰寫死在程式碼裡！）：
 *    - ACCESS_KEY      ：你的專屬暗號（相容舊鍵名 SECRET_KEY）
 *    - GEMINI_API_KEY  ：你的 Google AI Studio API Key（綁在 GCP 抵免額專案即可穩用連網搜尋）
 *    - GEMINI_MODEL    ：（選填）預設 gemini-3.5-flash-lite，若額度/模型異動可自行覆寫
 * 3. 右上「部署 → 管理部署作業 → 點選鉛筆編輯 → 版本選『建立新版本』→ 部署」
 *    ※ 使用「管理部署作業」更新版本，/exec 網址不會改變！
 *
 * 【選配：手動改試算表即時失效快取】
 * 左側「觸發條件 → 新增觸發條件」：
 * - 函式：onSheetEdit
 * - 事件來源：試算表 → 編輯時
 */

const SPREADSHEET_ID = '18dIoPVHQDLXmwOcvCDD5kl4A47rGr_zlNUs-ZCnWMY8';
const SHEET_CARDS = '帳單明細';
const SHEET_JAPAN = '日本刷卡建議';
const SHEET_ALL_CARDS = '所有卡片';
const TIMEZONE = 'Asia/Taipei';

const DEFAULT_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash'
];

const CACHE_KEY_INIT = 'card_app_init_v4';
const CACHE_KEY_VER = 'card_app_ver_v4';
const PROP_KEY_VER = 'CARD_DATA_VERSION';
const INIT_CACHE_TTL_SEC = 60;
const VER_CACHE_TTL_SEC = 300;
const AI_CACHE_TTL_SEC = 600;

/* ==================== 基礎工具與驗證 ==================== */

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
  const props = PropertiesService.getScriptProperties();
  const k = props.getProperty('ACCESS_KEY') || props.getProperty('SECRET_KEY') || '';
  return String(k).trim();
}

function isAuthorized_(providedKey) {
  const expected = getAccessKey_();
  if (!expected) return false;
  return String(providedKey || '').trim() === expected;
}

function getGeminiApiKey_() {
  try {
    const k = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '';
    return String(k).trim();
  } catch (_) {
    return '';
  }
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
  try {
    const custom = normalizeGeminiModel_(PropertiesService.getScriptProperties().getProperty('GEMINI_MODEL') || '');
    if (custom) list.push(custom);
  } catch (_) {}
  for (let i = 0; i < DEFAULT_GEMINI_MODELS.length; i++) {
    if (list.indexOf(DEFAULT_GEMINI_MODELS[i]) < 0) {
      list.push(DEFAULT_GEMINI_MODELS[i]);
    }
  }
  return list;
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
    if (str.length < 95000) {
      CacheService.getScriptCache().put(CACHE_KEY_INIT, str, INIT_CACHE_TTL_SEC);
    }
  } catch (_) {}
}

/**
 * 簡單觸發器 & 可安裝觸發器：手動改試算表時自動清快取
 */
function onEdit(e) {
  onSheetEdit(e);
}

function onSheetEdit(e) {
  try {
    const name = e && e.range ? e.range.getSheet().getName() : '';
    if (!name || name === SHEET_CARDS || name === SHEET_JAPAN || name === SHEET_ALL_CARDS) {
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
        version: getDataVersion_(),
        hasApiKey: Boolean(getGeminiApiKey_()),
        models: getGeminiModelCandidates_(),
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

      const fresh = getCardData_(serverVersion);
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
        error: '後端尚未設定 ACCESS_KEY，請至 Apps Script「專案設定 → 指令碼屬性」新增 ACCESS_KEY。'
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
      case 'ask_ai':
        return jsonResponse_(handleAskAi_(payload));
      case 'parse_spend_ai':
        return jsonResponse_(handleParseSpendAi_(payload));
      case 'update_spent':
        return jsonResponse_(handleUpdateSpent_(payload));
      case 'add_keyword':
        return jsonResponse_(handleAddKeyword_(payload));
      case 'update_jpy_cash':
        return jsonResponse_(handleUpdateJpyCash_(payload));
      case 'test_ai':
        return jsonResponse_(handleTestAi_());
      default:
        return jsonResponse_({ ok: false, error: '不支援的 POST action：' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: '處理請求失敗：' + String(err) });
  }
}

/* ==================== 讀取試算表完整資料 ==================== */

function getCardData_(knownVersion) {
  const ss = getSpreadsheet_();
  const nowStr = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd HH:mm');
  const version = knownVersion || getDataVersion_();

  let sheetUpdatedAt = '';
  try {
    const file = DriveApp.getFileById(SPREADSHEET_ID);
    sheetUpdatedAt = Utilities.formatDate(file.getLastUpdated(), TIMEZONE, 'yyyy/MM/dd HH:mm');
  } catch (_) {
    sheetUpdatedAt = '';
  }

  // 1. 讀取「帳單明細」A2:P
  const cardSheet = ss.getSheetByName(SHEET_CARDS);
  const cards = [];
  if (cardSheet) {
    const lastRow = cardSheet.getLastRow();
    if (lastRow >= 2) {
      const range = cardSheet.getRange(2, 1, lastRow - 1, 16);
      const values = range.getDisplayValues();
      const rawValues = range.getValues();
      const formulas = cardSheet.getRange(2, 6, lastRow - 1, 1).getFormulas();

      for (let i = 0; i < values.length; i++) {
        const row = values[i];
        const raw = rawValues[i];
        const name = String(row[1] || '').trim();
        if (!name) continue;

        cards.push({
          rowIndex: i + 2,
          bank: String(row[0] || '').trim(),
          name: name,
          channels: String(row[2] || '').trim(),
          rateText: String(row[3] || '').trim(),
          cap: parseNum_(raw[4], row[4]),
          spent: parseNum_(raw[5], row[5]),
          spentFormula: String(formulas[i][0] || '').trim(),
          remaining: parseNum_(raw[6], row[6]),
          quotaStatus: String(row[7] || '').trim(),
          billingCycle: String(row[8] || '').trim(),
          expiry: formatDateCell_(raw[9], row[9]),
          notes: String(row[10] || '').trim(),
          cardState: String(row[11] || '使用中').trim() || '使用中',
          rateNum: parseNum_(raw[12], row[12]),
          keywords: String(row[13] || '').trim(),
          fallbackRole: String(row[14] || '無').trim() || '無',
          gamingRole: String(row[15] || '非課金主力').trim() || '非課金主力'
        });
      }
    }
  }

  // 2. 讀取「日本刷卡建議」A1:J
  const jpSheet = ss.getSheetByName(SHEET_JAPAN);
  let jpyRate = 4.8683;
  let jpyCash = 41976;
  const japanCards = [];
  if (jpSheet) {
    const topVals = jpSheet.getRange('A1:G1').getValues()[0];
    const topDisp = jpSheet.getRange('A1:G1').getDisplayValues()[0];
    const rateVal = parseNum_(topVals[1], topDisp[1]);
    if (rateVal > 0) jpyRate = rateVal;

    const cashVal = parseNum_(topVals[4], topDisp[4]);
    if (cashVal >= 0) jpyCash = cashVal;

    const jpLastRow = jpSheet.getLastRow();
    if (jpLastRow >= 4) {
      const jpRange = jpSheet.getRange(4, 1, jpLastRow - 3, 10);
      const jpDisp = jpRange.getDisplayValues();
      const jpRaw = jpRange.getValues();

      for (let i = 0; i < jpDisp.length; i++) {
        const d = jpDisp[i];
        const r = jpRaw[i];
        const name = String(d[1] || '').trim();
        if (!name) continue;

        japanCards.push({
          rank: parseNum_(r[0], d[0]) || (i + 1),
          name: name,
          rateText: String(d[2] || '').trim(),
          capTwd: parseNum_(r[3], d[3]),
          capJpy: parseNum_(r[4], d[4]),
          netText: String(d[5] || '').trim(),
          desc: String(d[6] || '').trim(),
          netRate: parseNum_(r[7], d[7]),
          scenes: String(d[8] || '').trim(),
          cardState: String(d[9] || '使用中').trim() || '使用中'
        });
      }
    }
  }

  // 3. 讀取「所有卡片」A2:I（固定訂閱/分期 + 銀行繳費時程 + 其他未列主力卡）
  const allSheet = ss.getSheetByName(SHEET_ALL_CARDS);
  const subscriptions = [];
  const bankSchedules = [];
  const otherCards = [];
  if (allSheet) {
    const allLastRow = Math.min(allSheet.getLastRow(), 80);
    if (allLastRow >= 3) {
      const allDisp = allSheet.getRange(2, 1, allLastRow - 1, 9).getDisplayValues();
      let readingOtherCards = false;

      for (let i = 1; i < allDisp.length; i++) {
        const r = allDisp[i];

        // 左表 A~F：固定扣款與訂閱
        const subItem = String(r[0] || '').trim();
        if (subItem) {
          const amtText = String(r[1] || '').trim();
          const cardName = String(r[2] || '').trim();
          const rateText = String(r[3] || '').trim();
          const benefit = String(r[4] || '').trim();
          const note = String(r[5] || '').trim();
          subscriptions.push({
            item: subItem,
            amountText: amtText,
            monthlyEst: estimateMonthlyTwd_(amtText),
            card: cardName,
            rateText: rateText,
            benefit: benefit,
            note: note,
            isInstallment: subItem.indexOf('分期') >= 0 || benefit.indexOf('分期') >= 0,
            isAnnual: amtText.indexOf('/ 年') >= 0 || amtText.indexOf('/年') >= 0 || amtText.indexOf('年繳') >= 0
          });
        }

        // 右表 H~I：先是「銀行 / 繳費與扣款時程」，遇到第二個「銀行 / 卡片名稱」後切換為其他卡片
        const colH = String(r[7] || '').trim();
        const colI = String(r[8] || '').trim();
        if (colH === '銀行' && colI.indexOf('卡片') >= 0) {
          readingOtherCards = true;
          continue;
        }
        if (colH && colI) {
          if (readingOtherCards) {
            otherCards.push({ bank: colH, name: colI });
          } else {
            bankSchedules.push({
              bank: colH,
              schedule: colI,
              dueDay: parseDueDay_(colI)
            });
          }
        }
      }
    }
  }

  return {
    ok: true,
    version: version,
    syncedAt: nowStr,
    sheetUpdatedAt: sheetUpdatedAt,
    jpyRate: jpyRate,
    jpyCash: jpyCash,
    hasApiKey: Boolean(getGeminiApiKey_()),
    models: getGeminiModelCandidates_(),
    cards: cards,
    japanCards: japanCards,
    subscriptions: subscriptions,
    bankSchedules: bankSchedules,
    otherCards: otherCards
  };
}

/* ==================== 試算表寫回功能 ==================== */

/**
 * 單張或批次更新「當月已刷」(F 欄)
 * payload.updates: [{ cardName, amount, mode: 'set' | 'add' | 'reset' }]
 */
function handleUpdateSpent_(payload) {
  const updates = Array.isArray(payload.updates) ? payload.updates : [];
  if (updates.length === 0) {
    return { ok: false, error: '沒有需要更新的卡片資料' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_CARDS);
    if (!sheet) return { ok: false, error: '找不到「' + SHEET_CARDS + '」工作表' };

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return { ok: false, error: '帳單明細無卡片資料' };

    const names = sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues();
    const rowByNorm = {};
    const exactByNorm = {};
    for (let i = 0; i < names.length; i++) {
      const nm = String(names[i][0] || '').trim();
      if (!nm) continue;
      const norm = normalizeCardKey_(nm);
      rowByNorm[norm] = i + 2;
      exactByNorm[norm] = nm;
    }

    const applied = [];
    const notFound = [];

    for (let u = 0; u < updates.length; u++) {
      const item = updates[u] || {};
      const targetName = String(item.cardName || '').trim();
      const norm = normalizeCardKey_(targetName);
      const rowIdx = rowByNorm[norm];
      if (!rowIdx) {
        notFound.push(targetName);
        continue;
      }

      const mode = String(item.mode || 'set').trim();
      const amt = Math.round((Number(item.amount) || 0) * 100) / 100;
      const cell = sheet.getRange(rowIdx, 6); // Column F: 當月已刷
      const prevFormula = String(cell.getFormula() || '').trim();
      const prevVal = parseNum_(cell.getValue(), cell.getDisplayValue());

      if (mode === 'reset') {
        cell.setValue(0);
      } else if (mode === 'add') {
        if (amt === 0) continue;
        const sign = amt >= 0 ? '+' : '-';
        const absAmt = Math.abs(amt);
        if (prevFormula && prevFormula.charAt(0) === '=') {
          cell.setFormula(prevFormula + sign + absAmt);
        } else if (prevVal > 0) {
          cell.setFormula('=' + prevVal + sign + absAmt);
        } else {
          cell.setValue(Math.max(0, amt));
        }
      } else {
        // 'set'：直接設定大概已刷金額
        cell.setValue(Math.max(0, amt));
      }

      applied.push({
        cardName: exactByNorm[norm],
        mode: mode,
        amount: amt,
        previousValue: prevVal,
        previousFormula: prevFormula
      });
    }

    SpreadsheetApp.flush();
    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return {
      ok: true,
      applied: applied,
      notFound: notFound,
      data: fresh
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 一鍵把新店家關鍵字寫入「帳單明細」N 欄（常用店家與搜尋關鍵字）
 * payload: { cardName, keyword, rate }
 */
function handleAddKeyword_(payload) {
  const cardName = String(payload.cardName || '').trim();
  const keyword = String(payload.keyword || '').trim().replace(/[,，、@]/g, '');
  const rateRaw = payload.rate;
  const hasRate = rateRaw !== null && rateRaw !== undefined && String(rateRaw).trim() !== '' && !isNaN(Number(rateRaw));
  const rateNum = hasRate ? Number(rateRaw) : null;

  if (!cardName || !keyword) {
    return { ok: false, error: '請指定卡片與店家關鍵字' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(SHEET_CARDS);
    if (!sheet) return { ok: false, error: '找不到工作表' };

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return { ok: false, error: '帳單明細無卡片資料' };
    const names = sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues();
    const targetNorm = normalizeCardKey_(cardName);
    let rowIdx = -1;
    let exactName = cardName;

    for (let i = 0; i < names.length; i++) {
      const nm = String(names[i][0] || '').trim();
      if (nm && normalizeCardKey_(nm) === targetNorm) {
        rowIdx = i + 2;
        exactName = nm;
        break;
      }
    }

    if (rowIdx < 0) {
      return { ok: false, error: '試算表中找不到卡片：' + cardName };
    }

    const cell = sheet.getRange(rowIdx, 14); // Column N: 常用店家與搜尋關鍵字
    const current = String(cell.getDisplayValue() || '').trim();
    const entry = rateNum !== null ? (keyword + '@' + rateNum) : keyword;

    const parts = current ? current.split(/[,，、]/).map(function(s) { return s.trim(); }).filter(Boolean) : [];
    const kwLower = keyword.toLowerCase();
    let replaced = false;
    const nextParts = parts.map(function(p) {
      const base = p.split('@')[0].trim().toLowerCase();
      if (base === kwLower) {
        replaced = true;
        return entry;
      }
      return p;
    });
    if (!replaced) nextParts.push(entry);

    cell.setValue(nextParts.join(', '));
    SpreadsheetApp.flush();

    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return {
      ok: true,
      cardName: exactName,
      entry: entry,
      replaced: replaced,
      data: fresh
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 同步更新「日本刷卡建議!E1」目前持有日幣現金
 */
function handleUpdateJpyCash_(payload) {
  const val = Math.max(0, Math.round(Number(payload.jpyCash)));
  if (isNaN(val)) return { ok: false, error: '日幣現金數值無效' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const jpSheet = ss.getSheetByName(SHEET_JAPAN);
    if (!jpSheet) return { ok: false, error: '找不到「' + SHEET_JAPAN + '」工作表' };

    jpSheet.getRange('E1').setValue(val);
    SpreadsheetApp.flush();

    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return { ok: true, jpyCash: val, data: fresh };
  } finally {
    lock.releaseLock();
  }
}

/* ==================== Gemini AI 連網快查 / 權益健檢 / 懶人解析 ==================== */

function buildThinkingConfig_(model) {
  const m = String(model || '').toLowerCase();
  if (/^gemini-(3\.5-flash-lite|3\.1-flash-lite|3\.6-flash|3\.5-flash|3-flash)/.test(m)) {
    return { thinkingLevel: 'minimal' };
  }
  if (/^gemini-(3\.8-flash|4-)/.test(m)) {
    return { thinkingLevel: 'low' };
  }
  return null;
}

function callGemini_(parts, options) {
  const apiKey = getGeminiApiKey_();
  if (!apiKey) {
    return {
      ok: false,
      needKey: true,
      error: '尚未設定 GEMINI_API_KEY。請至 Apps Script「專案設定 → 指令碼屬性」新增 GEMINI_API_KEY。'
    };
  }

  const opts = options || {};
  const useSearch = Boolean(opts.useSearch);
  const responseMimeType = opts.responseMimeType || '';
  const models = getGeminiModelCandidates_();

  let lastErr = '無法連線至 Gemini API';

  for (let m = 0; m < models.length; m++) {
    const model = models[m];
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';

    const genCfg = {};
    if (responseMimeType) {
      genCfg.responseMimeType = responseMimeType;
    }
    const thinkingCfg = buildThinkingConfig_(model);
    if (thinkingCfg) {
      genCfg.thinkingConfig = thinkingCfg;
    }

    const reqPayload = {
      contents: [{ parts: parts }]
    };
    if (useSearch) {
      reqPayload.tools = [{ google_search: {} }];
    }
    if (Object.keys(genCfg).length > 0) {
      reqPayload.generationConfig = genCfg;
    }

    const attempt = fetchGeminiOnce_(url, apiKey, reqPayload);
    if (attempt.ok) {
      attempt.model = model;
      attempt.usedSearch = useSearch;
      return attempt;
    }

    // 401 金鑰無效 / 402 預付餘額為 0：立刻中止，避免重試其他更貴的備援模型
    if (attempt.code === 401 || attempt.code === 402) {
      lastErr = attempt.error;
      break;
    }

    // 若啟用 Google Search 被限流/拒絕，同一模型先降級純模型重試一次
    if (useSearch && (attempt.code === 400 || attempt.code === 403 || attempt.code === 429)) {
      const noSearchPayload = { contents: [{ parts: parts }] };
      if (Object.keys(genCfg).length > 0) {
        noSearchPayload.generationConfig = genCfg;
      }
      const retry = fetchGeminiOnce_(url, apiKey, noSearchPayload);
      if (retry.ok) {
        retry.model = model;
        retry.usedSearch = false;
        return retry;
      }
      lastErr = retry.error || attempt.error;
      if (retry.code === 401 || retry.code === 402 || retry.code === 403) {
        break;
      }
    } else {
      lastErr = attempt.error;
      if (attempt.code === 403) {
        break;
      }
    }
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
    const rawText = resp.getContentText() || '{}';
    let json = {};
    try { json = JSON.parse(rawText); } catch (_) {}

    if (code !== 200) {
      const msg = (json.error && json.error.message) ? json.error.message : ('HTTP ' + code);
      if (code === 402) {
        return {
          ok: false,
          code: code,
          error: 'Gemini API 預付餘額不足 (402)：Prepay 帳戶餘額為 $0 時會暫停套用抵免額，請至 Google AI Studio Billing 確認。（' + msg + '）'
        };
      }
      return { ok: false, code: code, error: 'Gemini API 錯誤 (' + code + ')：' + msg };
    }

    const cand = (json.candidates && json.candidates[0]) || {};
    const outParts = (cand.content && cand.content.parts) || [];
    const text = outParts
      .filter(function(p) { return !p.thought; })
      .map(function(p) { return p.text || ''; })
      .join('\n')
      .trim();

    const chunks = (cand.groundingMetadata && cand.groundingMetadata.groundingChunks) || [];
    const sources = [];
    const seen = {};
    for (let i = 0; i < chunks.length; i++) {
      const web = chunks[i] && chunks[i].web;
      if (web && web.uri && !seen[web.uri]) {
        seen[web.uri] = true;
        sources.push({ title: web.title || '參考來源', uri: web.uri });
        if (sources.length >= 4) break;
      }
    }

    return { ok: true, code: 200, text: text, sources: sources };
  } catch (err) {
    return { ok: false, code: 0, error: '連線失敗：' + String(err) };
  }
}

/**
 * 台灣快查 / 日本快查 / 單卡新年度權益健檢
 */
function handleAskAi_(payload) {
  const mode = String(payload.mode || 'tw').trim();
  const query = String(payload.query || '').trim();
  const amount = Number(payload.amount) || 0;
  const cardName = String(payload.cardName || '').trim();
  const manualFull = Array.isArray(payload.manualFull) ? payload.manualFull : [];
  const forceRefresh = Boolean(payload.forceRefresh);

  if (mode !== 'card_renewal' && !query) {
    return { ok: false, error: '請先輸入店家、商品或消費項目再查詢。' };
  }
  if (mode === 'card_renewal' && !cardName) {
    return { ok: false, error: '請指定要健檢權益的卡片名稱。' };
  }

  // 短效快取避免重複點擊浪費時間
  const cacheKey = 'ai_' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, [mode, query, Math.round(amount), cardName, manualFull.join(',')].join('|'))
  ).slice(0, 32);

  if (!forceRefresh) {
    try {
      const hit = CacheService.getScriptCache().get(cacheKey);
      if (hit) {
        const parsed = JSON.parse(hit);
        parsed.fromCache = true;
        return parsed;
      }
    } catch (_) {}
  }

  const data = getCardData_();
  const todayStr = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd');
  const nextYear = new Date().getFullYear() + 1;
  const fullSet = {};
  manualFull.forEach(function(n) { fullSet[normalizeCardKey_(n)] = true; });

  let prompt = '';
  let validCardNames = [];

  if (mode === 'jp') {
    const jpCards = (data.japanCards || []).filter(function(c) {
      return c.cardState !== '已剪卡' && c.cardState !== '冰凍中';
    });
    const jpSummary = jpCards.map(function(c) {
      const isFull = fullSet[normalizeCardKey_(c.name)] ? '【使用者標記本月已滿】' : '';
      return '- #' + c.rank + ' ' + c.name + isFull + '：' + c.rateText + '（淨賺 ' + c.netRate + '%，上限 NT$' + c.capTwd + ' / 約 ¥' + Math.round(c.capTwd * data.jpyRate) + '）；特色：' + c.desc;
    }).join('\n');

    const jpyText = amount > 0 ? ('，消費金額約 ¥' + Math.round(amount) + '（約 NT$' + Math.round(amount / data.jpyRate) + '）') : '';
    prompt =
      '今天日期是 ' + todayStr + '。使用者正在或計畫去日本旅遊，想問在日本「' + query + '」消費' + jpyText + '，該刷手上哪張卡（或付日幣現金 / PayPay / Suica）最划算？\n' +
      '目前匯率約 1 TWD = ' + data.jpyRate.toFixed(4) + ' JPY，持有日幣現金 ¥' + Math.round(data.jpyCash) + '。\n' +
      '以下是使用者手上的日本主力卡清單：\n' + jpSummary + '\n\n' +
      '請利用 Google 搜尋確認該日本店家/通路最新的台灣信用卡實測（含特店名單認定、是否需登錄、1.5%手續費與免稅注意事項），用繁體中文精簡回答（180 字內，手機好讀）：\n' +
      '1. **首選刷哪張**（註明扣 1.5% 後實質淨回饋與支付方式，如實體卡/Apple Pay/Suica）\n' +
      '2. **實戰提醒**（是否需登錄、容易踩雷的排除項目或免稅提醒）\n' +
      '3. **備用第 2 順位**';
  } else if (mode === 'card_renewal') {
    const targetCard = (data.cards || []).find(function(c) {
      return normalizeCardKey_(c.name) === normalizeCardKey_(cardName);
    });
    const currentInfo = targetCard
      ? ('目前試算表記錄：' + targetCard.bank + ' ' + targetCard.name + '｜回饋：' + targetCard.rateText + '｜月上限：NT$' + targetCard.cap + '｜權益截止：' + targetCard.expiry + '｜備註：' + targetCard.notes)
      : ('查詢卡片：' + cardName);

    prompt =
      '今天日期是 ' + todayStr + '。請用 Google 搜尋查詢台灣「' + cardName + '」在 ' + nextYear + ' 年（最新一期）的信用卡權益公告與最新回饋變動。\n' +
      currentInfo + '\n\n' +
      '請用繁體中文條列精簡重點（220 字內，手機好讀）：\n' +
      '1. **' + nextYear + ' 最新公告狀態**（已公布最新權益？或尚未公告仍沿用至年底？）\n' +
      '2. **回饋率／上限／門檻有無改惡或加碼**（對比目前試算表記錄）\n' +
      '3. **持有建議**（繼續當主力／調降用途／可考慮剪卡或改刷其他卡）';
  } else {
    // mode === 'tw'
    const activeCards = (data.cards || []).filter(function(c) {
      return c.cardState !== '已剪卡' && c.cardState !== '冰凍中';
    });
    validCardNames = activeCards.map(function(c) { return c.name; });

    const cardSummary = activeCards.map(function(c) {
      const isFull = fullSet[normalizeCardKey_(c.name)] ? '【使用者標記本月已滿】' : '';
      return '- ' + c.name + '（' + c.bank + '）' + isFull +
        '：' + c.rateText +
        '｜上限 NT$' + c.cap + '（試算表參考剩餘 NT$' + c.remaining + '）' +
        '｜通路：' + c.channels +
        (c.notes ? ('｜備註：' + c.notes) : '');
    }).join('\n');

    const amtText = amount > 0 ? ('，預計消費金額約 NT$' + Math.round(amount)) : '';
    prompt =
      '今天日期是 ' + todayStr + '。使用者在台灣消費，想問：「' + query + '」' + amtText + '，該刷手上哪張信用卡最划算？\n' +
      '以下是使用者目前持有的信用卡清單（含試算表參考剩餘額度與備註）：\n' + cardSummary + '\n\n' +
      '請利用 Google 搜尋確認該店家或通路最新的台灣信用卡實測、MCC 認定與最新銀行權益，用繁體中文精簡回答（180 字內，手機好讀）：\n' +
      '1. **首選刷哪張**（註明預估回饋%與支付方式，如 Apple Pay / LINE Pay / 實體卡；若為外幣消費請註明是否扣 1.5% 手續費）\n' +
      '2. **避雷提醒**（是否排除回饋、小額支付陷阱、需登錄或超上限拆刷提醒）\n' +
      '3. **備用第 2 順位**\n\n' +
      '最後請另起一行輸出這行機器標記（請務必從上方持有卡名完全照抄首選卡名，若不確定或無特定加碼則略過該行）：\n' +
      '[[LEARN:首選卡片完整名稱|' + query + '|預估回饋純數字]]';
  }

  const res = callGemini_([{ text: prompt }], { useSearch: true });
  if (!res.ok) return res;

  let cleanText = res.text || '查詢完成，但未取得明確回覆，請改點「複製問題問 Gemini ↗」。';
  let suggestedLearn = null;

  // 解析 [[LEARN:卡名|關鍵字|回饋%]]
  const learnMatch = cleanText.match(/\[\[LEARN:([^|\]]+)\|([^|\]]+)\|([^\]]*)\]\]/);
  if (learnMatch) {
    cleanText = cleanText.replace(learnMatch[0], '').trim();
    const rawCard = String(learnMatch[1] || '').trim();
    const rawKw = String(learnMatch[2] || '').trim();
    const rawRate = parseFloat(String(learnMatch[3] || '').replace(/[^\d.]/g, ''));

    // 確認卡名確實存在於使用者的試算表卡片中
    const matchedCard = validCardNames.find(function(n) {
      return normalizeCardKey_(n) === normalizeCardKey_(rawCard);
    });
    if (matchedCard && rawKw) {
      suggestedLearn = {
        cardName: matchedCard,
        keyword: rawKw,
        rate: isNaN(rawRate) ? null : rawRate
      };
    }
  }

  const prefix = res.usedSearch ? '' : '（目前未啟用 Google 搜尋外掛，改依你的試算表與模型知識分析）\n\n';
  const out = {
    ok: true,
    mode: mode,
    model: res.model,
    usedSearch: res.usedSearch,
    answer: prefix + cleanText,
    sources: res.sources || [],
    suggestedLearn: suggestedLearn
  };

  try {
    CacheService.getScriptCache().put(cacheKey, JSON.stringify(out), AI_CACHE_TTL_SEC);
  } catch (_) {}

  return out;
}

/**
 * 懶人批次更新已刷：解析一句話或網銀 App 截圖
 * payload: { text, imageBase64, imageMimeType }
 */
function handleParseSpendAi_(payload) {
  const text = String(payload.text || '').trim();
  const imageBase64 = String(payload.imageBase64 || '').trim();
  const imageMimeType = String(payload.imageMimeType || 'image/jpeg').trim();

  if (!text && !imageBase64) {
    return { ok: false, error: '請貼上一句話（例：sport 3500、傳說 2800）或上傳網銀截圖。' };
  }

  const data = getCardData_();
  const cardList = (data.cards || []).map(function(c) {
    return '- ' + c.name + '（' + c.bank + '，目前試算表已刷 NT$' + c.spent + ' / 上限 NT$' + c.cap + '）';
  }).join('\n');

  const prompt =
    '你是信用卡消費金額解析助手。請從使用者提供的文字或網銀 App 截圖中，辨識出每張信用卡「本期/當月已刷總金額」或「新增消費金額」。\n' +
    '以下是使用者試算表中的所有信用卡名稱（cardName 必須完全符合其中之一）：\n' + cardList + '\n\n' +
    '判斷規則：\n' +
    '1. 若使用者寫「sport 3500」或截圖顯示本期未出帳/累積消費總額 → mode 設為 "set"（覆寫為當月已刷）。\n' +
    '2. 若使用者明確寫「+500」「多刷了 500」「新增 500」→ mode 設為 "add"（累加）。\n' +
    '3. 若使用者寫「歸零」「清零」→ mode 設為 "reset"，amount 為 0。\n' +
    '4. 金額請轉為純台幣整數（若截圖只有日圓金額，請以目前匯率 1 TWD = ' + data.jpyRate.toFixed(4) + ' JPY 換算並在 note 說明）。\n' +
    '5. 只回傳純 JSON 物件，格式嚴格如下：\n' +
    '{"updates":[{"cardName":"完整卡名","amount":3500,"mode":"set","note":"簡短說明"}],"summary":"一句話總結辨識結果"}\n' +
    (text ? ('\n使用者輸入文字：\n' + text) : '\n請辨識圖片中的卡片與已刷金額。');

  const parts = [{ text: prompt }];
  if (imageBase64) {
    parts.push({
      inlineData: {
        mimeType: imageMimeType,
        data: imageBase64
      }
    });
  }

  const res = callGemini_(parts, { useSearch: false, responseMimeType: 'application/json' });
  if (!res.ok) return res;

  let parsed = null;
  try {
    const raw = String(res.text || '').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, error: 'AI 回傳格式無法解析，請再試一次或改用文字簡短輸入。' };
  }

  const validMap = {};
  (data.cards || []).forEach(function(c) {
    validMap[normalizeCardKey_(c.name)] = c;
  });

  const cleanUpdates = [];
  const rawUpdates = Array.isArray(parsed && parsed.updates) ? parsed.updates : [];
  for (let i = 0; i < rawUpdates.length; i++) {
    const item = rawUpdates[i] || {};
    const matched = validMap[normalizeCardKey_(item.cardName)];
    if (!matched) continue;
    const mode = (item.mode === 'add' || item.mode === 'reset') ? item.mode : 'set';
    const amt = Math.max(0, Math.round(Number(item.amount) || 0));
    cleanUpdates.push({
      cardName: matched.name,
      bank: matched.bank,
      currentSpent: matched.spent,
      cap: matched.cap,
      amount: amt,
      mode: mode,
      note: String(item.note || '').trim()
    });
  }

  return {
    ok: true,
    model: res.model,
    summary: String((parsed && parsed.summary) || '').trim(),
    updates: cleanUpdates
  };
}

/**
 * 測試 AI 連線與 Google Search Grounding 狀態
 */
function handleTestAi_() {
  const start = Date.now();
  const res = callGemini_(
    [{ text: '請只回覆「OK」兩個字，並附帶今天日期（西元年/月/日）。' }],
    { useSearch: true }
  );
  const latencyMs = Date.now() - start;
  if (!res.ok) {
    return {
      ok: false,
      latencyMs: latencyMs,
      error: res.error
    };
  }
  return {
    ok: true,
    model: res.model,
    usedSearch: res.usedSearch,
    latencyMs: latencyMs,
    reply: res.text
  };
}

/* ==================== 資料解析輔助函式 ==================== */

function normalizeCardKey_(name) {
  return String(name || '')
    .replace(/\(.*?\)/g, '')
    .replace(/聯名卡|現金回饋|雙幣卡|卡/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function parseNum_(rawVal, dispVal) {
  if (typeof rawVal === 'number' && !isNaN(rawVal)) return rawVal;
  const cleaned = String(dispVal || rawVal || '').replace(/[^\d.-]/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

function formatDateCell_(rawVal, dispVal) {
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
    return Utilities.formatDate(rawVal, TIMEZONE, 'yyyy/MM/dd');
  }
  return String(dispVal || '').trim();
}

function parseDueDay_(scheduleText) {
  const m = String(scheduleText || '').match(/(\d{1,2})/);
  return m ? Number(m[1]) : 99;
}

function estimateMonthlyTwd_(amtText) {
  const s = String(amtText || '');
  if (!s) return 0;

  // 1. 優先抓「約 X 元」或「約 X~Y 元」
  const approxRange = s.match(/約\s*([\d,]+)\s*[~～-]\s*([\d,]+)/);
  if (approxRange) {
    const a = parseFloat(approxRange[1].replace(/,/g, '')) || 0;
    const b = parseFloat(approxRange[2].replace(/,/g, '')) || 0;
    return Math.round((a + b) / 2);
  }
  const approxSingle = s.match(/約\s*([\d,]+)/);
  if (approxSingle) {
    return Math.round(parseFloat(approxSingle[1].replace(/,/g, '')) || 0);
  }

  // 2. 範圍「529 ~ 750 元 / 月」
  const plainRange = s.match(/([\d,]+)\s*[~～-]\s*([\d,]+)\s*元/);
  if (plainRange) {
    const a = parseFloat(plainRange[1].replace(/,/g, '')) || 0;
    const b = parseFloat(plainRange[2].replace(/,/g, '')) || 0;
    return Math.round((a + b) / 2);
  }

  // 3. 年繳「3,250 元 / 年」-> 月攤提（供參考，介面會標註年繳）
  const annual = s.match(/([\d,]+)\s*元\s*\/\s*年/);
  if (annual) {
    return 0; // 年繳不計入每月固定現金流
  }

  // 4. 一般「888 元 / 月」或「3,848 元 / 月」
  const monthly = s.match(/([\d,]+)\s*元/);
  if (monthly) {
    return Math.round(parseFloat(monthly[1].replace(/,/g, '')) || 0);
  }

  return 0;
}

/**
 * 刷哪張？3 秒快查 — 純 JSON API + 站內記帳與自動結算後端 (v5.1)
 * =========================================================================
 * 前端託管於 GitHub Pages（card/index.html + app.js + app.css），
 * 本 Apps Script 只需要這「唯一一個 Code.gs 檔案」。
 *
 * 【v5.0 / v5.1 新增功能（自動建立輔助分頁，不動既有帳單明細欄位）】
 * - 消費記帳：逐筆記錄消費（支援台幣 / 日幣雙幣、自動區分台幣帳戶與日幣帳戶扣款），自動同步回寫「帳單明細」F 欄
 * - 歷史結算：到了各卡結算日自動彙總上期消費（含台幣帳戶／日幣帳戶分計）歸檔留底，並自動歸零新週期
 * - 結算設定：各銀行結帳日與各卡歸零模式（日曆月 1 號 / 銀行結帳日隔天），可在網頁直接調整
 * - 固定訂閱管理（v5.1）：支援在網頁新增、修改、刪除「所有卡片」A~F 欄固定訂閱（不影響右側 H~I 欄）
 *
 * 【更新既有部署步驟（保留原本 /exec 網址，不用改 GitHub）】
 * 1. 開啟原本的 Apps Script 專案，將本檔完整貼入 Code.gs 並存檔
 * 2. 右上「部署 → 管理部署作業 → 點選鉛筆編輯 → 版本選『建立新版本』→ 部署」
 * 3. （建議）執行一次函式 `setupDailySettlementTrigger` 或手動新增時間驅動觸發條件：
 *    - 函式：runDailySettlement｜每日凌晨 00:00～01:00（台北時間）
 *    ※ 即使未設觸發器，每次開啟網頁同步時也會自動檢查並補跑到期結算！
 */

const SPREADSHEET_ID = '18dIoPVHQDLXmwOcvCDD5kl4A47rGr_zlNUs-ZCnWMY8';
const SHEET_CARDS = '帳單明細';
const SHEET_JAPAN = '日本刷卡建議';
const SHEET_ALL_CARDS = '所有卡片';
const SHEET_LEDGER = '消費記帳';
const SHEET_SETTLEMENTS = '歷史結算';
const SHEET_CYCLE_SETTINGS = '結算設定';
const TIMEZONE = 'Asia/Taipei';
const API_VERSION = '5.1';

const DEFAULT_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash'
];

const DEFAULT_BANK_CYCLES = [
  { bank: '永豐銀行', closingDay: 19, dueDay: 5, note: '上月20日～當月19日結帳；5～6日扣繳（含日幣帳戶）' },
  { bank: '玉山銀行', closingDay: 1, dueDay: 23, note: '每月初結帳（可微調）；23～24日扣繳（含日幣帳戶）' },
  { bank: '星展銀行', closingDay: 1, dueDay: 24, note: '每月1日前後結帳；24日前後扣繳' },
  { bank: '中國信託', closingDay: 6, dueDay: 23, note: '約每月6日前後結帳（可微調）；23日扣繳' },
  { bank: '聯邦銀行', closingDay: 9, dueDay: 24, note: '約每月9～10日結帳（可微調）；24日繳款' }
];

const CACHE_KEY_INIT = 'card_app_init_v5';
const CACHE_KEY_VER = 'card_app_ver_v5';
const PROP_KEY_VER = 'CARD_DATA_VERSION';
const PROP_LAST_AUTO_SETTLE = 'CARD_LAST_AUTO_SETTLE_DATE';
const PROP_CARD_CYCLE_PREFIX = 'CARD_CYCLE_KEY_';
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
    if (!name || name === SHEET_CARDS || name === SHEET_JAPAN || name === SHEET_ALL_CARDS || name === SHEET_LEDGER || name === SHEET_SETTLEMENTS || name === SHEET_CYCLE_SETTINGS) {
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
        hasApiKey: Boolean(getGeminiApiKey_()),
        models: getGeminiModelCandidates_(),
        serverTime: Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd HH:mm:ss')
      });
    }

    if (action === 'init' || action === 'data') {
      const force = params.force === '1' || params.force === 'true';
      const clientVersion = String(params.clientVersion || '').trim();
      maybeRunDailySettlement_();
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
      case 'add_tx':
        return jsonResponse_(handleAddTx_(payload));
      case 'add_tx_batch':
        return jsonResponse_(handleAddTxBatch_(payload));
      case 'update_tx':
        return jsonResponse_(handleUpdateTx_(payload));
      case 'delete_tx':
        return jsonResponse_(handleDeleteTx_(payload));
      case 'save_cycle_settings':
        return jsonResponse_(handleSaveCycleSettings_(payload));
      case 'run_settlement':
        return jsonResponse_(handleRunSettlement_(payload));
      case 'save_subscription':
        return jsonResponse_(handleSaveSubscription_(payload));
      case 'delete_subscription':
        return jsonResponse_(handleDeleteSubscription_(payload));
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
    const allLastRow = Math.min(allSheet.getLastRow(), 150);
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
            rowIndex: i + 2,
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

  // 4. 讀取結算設定、消費記帳與歷史結算（自動沿用預設值，不破壞舊分頁）
  const todayIso = todayIso_();
  const cycleSettings = readCycleSettings_(ss, cards, bankSchedules);
  const ledgerRows = readLedgerRows_(ss, 160);
  const settlements = readSettlements_(ss, 50);

  // 統計每張卡在本期中的台幣帳戶／日幣帳戶消費
  const activeStatsByNorm = {};
  for (let i = 0; i < ledgerRows.length; i++) {
    const tx = ledgerRows[i];
    if (tx.status !== '本期') continue;
    const nk = normalizeCardKey_(tx.cardName);
    if (!activeStatsByNorm[nk]) {
      activeStatsByNorm[nk] = { count: 0, twdTotal: 0, twdAccount: 0, jpyAccount: 0 };
    }
    const st = activeStatsByNorm[nk];
    st.count += 1;
    st.twdTotal += Number(tx.amountTwd) || 0;
    if (tx.payAccount === '日幣帳戶') {
      st.jpyAccount += Number(tx.origAmount) || 0;
    } else {
      st.twdAccount += Number(tx.amountTwd) || 0;
    }
  }

  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    const rule = resolveCardCycleRule_(c, cycleSettings);
    const cy = getCycleInfoForDate_(todayIso, rule.resetMode, rule.closingDay);
    const st = activeStatsByNorm[normalizeCardKey_(c.name)] || { count: 0, twdTotal: 0, twdAccount: 0, jpyAccount: 0 };
    c.closingDay = rule.closingDay;
    c.dueDay = rule.dueDay;
    c.resetMode = rule.resetMode;
    c.cycleKey = cy.cycleKey;
    c.cycleLabel = cy.label;
    c.cycleStart = cy.start;
    c.cycleEnd = cy.end;
    c.daysToSettle = daysBetweenIso_(todayIso, cy.end);
    c.isDualJpy = isDualJpyCard_(c);
    c.currentTxCount = st.count;
    c.currentJpySpent = Math.round(st.jpyAccount);
    c.currentTwdAccountSpent = Math.round(st.count > 0 ? st.twdAccount : (c.isDualJpy ? 0 : c.spent));
  }

  let lastAutoSettleDate = '';
  try {
    lastAutoSettleDate = String(PropertiesService.getScriptProperties().getProperty(PROP_LAST_AUTO_SETTLE) || '');
  } catch (_) {}

  return {
    ok: true,
    apiVersion: API_VERSION,
    version: version,
    syncedAt: nowStr,
    sheetUpdatedAt: sheetUpdatedAt,
    lastAutoSettleDate: lastAutoSettleDate,
    jpyRate: jpyRate,
    jpyCash: jpyCash,
    hasApiKey: Boolean(getGeminiApiKey_()),
    models: getGeminiModelCandidates_(),
    cards: cards,
    japanCards: japanCards,
    subscriptions: subscriptions,
    bankSchedules: bankSchedules,
    otherCards: otherCards,
    cycleSettings: cycleSettings,
    ledger: ledgerRows,
    settlements: settlements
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

/* ==================== v5.0 站內記帳、雙幣帳戶與自動結算引擎 ==================== */

function todayIso_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
}

function nowDateTimeStr_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd HH:mm');
}

function normalizeIsoDate_(rawVal, dispVal) {
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
    return Utilities.formatDate(rawVal, TIMEZONE, 'yyyy-MM-dd');
  }
  const s = String(dispVal || rawVal || '').trim();
  const m = s.match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
  if (!m) return todayIso_();
  return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
}

function daysInMonth_(year, month1) {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

function clampDay_(year, month1, day) {
  const d = Math.max(1, Math.min(31, Math.round(Number(day) || 1)));
  return Math.min(d, daysInMonth_(year, month1));
}

function formatUtcIso_(y, m1, d) {
  return y + '-' + ('0' + m1).slice(-2) + '-' + ('0' + d).slice(-2);
}

function addDaysIso_(iso, delta) {
  const parts = String(iso).split('-').map(Number);
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + delta));
  return formatUtcIso_(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function daysBetweenIso_(startIso, endIso) {
  const a = String(startIso).split('-').map(Number);
  const b = String(endIso).split('-').map(Number);
  const ta = Date.UTC(a[0], a[1] - 1, a[2]);
  const tb = Date.UTC(b[0], b[1] - 1, b[2]);
  return Math.round((tb - ta) / 86400000);
}

function shortMd_(iso) {
  const p = String(iso || '').split('-');
  if (p.length < 3) return iso;
  return Number(p[1]) + '/' + Number(p[2]);
}

function isDualJpyCard_(card) {
  if (!card) return false;
  const hay = [card.name, card.billingCycle, card.notes, card.channels].join(' ');
  return /雙幣|幣倍|日圓帳戶|外幣帳戶|日幣扣/.test(hay);
}

function defaultResetModeForCard_(card) {
  const bc = String((card && card.billingCycle) || '');
  if (bc.indexOf('日曆月') >= 0) return 'calendar';
  return 'statement';
}

function getCycleInfoForDate_(dateIso, resetMode, closingDay) {
  const clean = normalizeIsoDate_(dateIso, dateIso);
  const parts = clean.split('-').map(Number);
  const y = parts[0];
  const m = parts[1];
  const d = parts[2];

  if (resetMode === 'calendar') {
    const start = formatUtcIso_(y, m, 1);
    const end = formatUtcIso_(y, m, daysInMonth_(y, m));
    return {
      cycleKey: y + '-' + ('0' + m).slice(-2) + '@CAL',
      start: start,
      end: end,
      label: y + '/' + ('0' + m).slice(-2) + ' 日曆月'
    };
  }

  const cDay = clampDay_(y, m, closingDay || 1);
  let start = '';
  let end = '';
  if (d <= cDay) {
    end = formatUtcIso_(y, m, cDay);
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    const prevClose = formatUtcIso_(py, pm, clampDay_(py, pm, closingDay || 1));
    start = addDaysIso_(prevClose, 1);
  } else {
    const currClose = formatUtcIso_(y, m, cDay);
    start = addDaysIso_(currClose, 1);
    const ny = m === 12 ? y + 1 : y;
    const nm = m === 12 ? 1 : m + 1;
    end = formatUtcIso_(ny, nm, clampDay_(ny, nm, closingDay || 1));
  }

  return {
    cycleKey: end.slice(0, 7) + '@S' + (closingDay || 1),
    start: start,
    end: end,
    label: shortMd_(start) + '～' + shortMd_(end)
  };
}

function ensureLedgerSheet_(ss) {
  let sh = ss.getSheetByName(SHEET_LEDGER);
  if (!sh) {
    sh = ss.insertSheet(SHEET_LEDGER);
    sh.getRange(1, 1, 1, 12).setValues([[
      '紀錄ID', '消費日期', '卡片名稱', '銀行', '商家/項目', '幣別',
      '原幣金額', '折合台幣', '扣款帳戶', '狀態', '週期標籤', '備註'
    ]]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function ensureSettlementsSheet_(ss) {
  let sh = ss.getSheetByName(SHEET_SETTLEMENTS);
  if (!sh) {
    sh = ss.insertSheet(SHEET_SETTLEMENTS);
    sh.getRange(1, 1, 1, 10).setValues([[
      '結算ID', '週期標籤', '卡片名稱', '銀行', '結算模式',
      '筆數', '台幣總刷(含折合)', '日幣帳戶扣款(¥)', '台幣帳戶扣款(NT$)', '結算時間'
    ]]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function ensureCycleSettingsSheet_(ss, cards, bankSchedules) {
  let sh = ss.getSheetByName(SHEET_CYCLE_SETTINGS);
  if (!sh) {
    sh = ss.insertSheet(SHEET_CYCLE_SETTINGS);
    sh.getRange(1, 1, 1, 6).setValues([[
      '類型', '名稱', '結帳日', '扣款日', '歸零模式', '備註'
    ]]);
    sh.setFrozenRows(1);

    const rows = [];
    const seenBank = {};
    DEFAULT_BANK_CYCLES.forEach(function (b) {
      seenBank[b.bank] = true;
      rows.push(['bank', b.bank, b.closingDay, b.dueDay, 'statement', b.note]);
    });
    (bankSchedules || []).forEach(function (bs) {
      if (bs.bank && !seenBank[bs.bank]) {
        seenBank[bs.bank] = true;
        rows.push(['bank', bs.bank, 1, bs.dueDay || 15, 'statement', bs.schedule || '']);
      }
    });
    (cards || []).forEach(function (c) {
      if (!c.name) return;
      const mode = defaultResetModeForCard_(c);
      rows.push(['card', c.name, '', '', mode, c.billingCycle || '']);
    });
    if (rows.length > 0) {
      sh.getRange(2, 1, rows.length, 6).setValues(rows);
    }
  }
  return sh;
}

function readCycleSettings_(ss, cards, bankSchedules) {
  const sh = ss.getSheetByName(SHEET_CYCLE_SETTINGS);
  const bankMap = {};
  const cardMap = {};

  // 先載入內建預設
  DEFAULT_BANK_CYCLES.forEach(function (b) {
    bankMap[b.bank] = { bank: b.bank, closingDay: b.closingDay, dueDay: b.dueDay, note: b.note };
  });
  (bankSchedules || []).forEach(function (bs) {
    if (bs.bank && !bankMap[bs.bank]) {
      bankMap[bs.bank] = { bank: bs.bank, closingDay: 1, dueDay: bs.dueDay || 15, note: bs.schedule || '' };
    }
  });
  (cards || []).forEach(function (c) {
    if (c.name) {
      cardMap[normalizeCardKey_(c.name)] = { name: c.name, bank: c.bank, resetMode: defaultResetModeForCard_(c) };
    }
  });

  if (sh && sh.getLastRow() >= 2) {
    const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues();
    for (let i = 0; i < vals.length; i++) {
      const type = String(vals[i][0] || '').trim().toLowerCase();
      const name = String(vals[i][1] || '').trim();
      if (!name) continue;
      if (type === 'bank') {
        const cDay = Math.max(1, Math.min(31, Math.round(Number(vals[i][2]) || 1)));
        const dDay = Math.max(1, Math.min(31, Math.round(Number(vals[i][3]) || 15)));
        bankMap[name] = {
          bank: name,
          closingDay: cDay,
          dueDay: dDay,
          note: String(vals[i][5] || '').trim()
        };
      } else if (type === 'card') {
        const mode = String(vals[i][4] || '').trim() === 'calendar' ? 'calendar' : 'statement';
        const nk = normalizeCardKey_(name);
        cardMap[nk] = {
          name: (cardMap[nk] && cardMap[nk].name) || name,
          bank: (cardMap[nk] && cardMap[nk].bank) || '',
          resetMode: mode
        };
      }
    }
  }

  return {
    banks: Object.keys(bankMap).map(function (k) { return bankMap[k]; }),
    cards: Object.keys(cardMap).map(function (k) { return cardMap[k]; })
  };
}

function resolveCardCycleRule_(card, cycleSettings) {
  const banks = (cycleSettings && cycleSettings.banks) || DEFAULT_BANK_CYCLES;
  const cardRules = (cycleSettings && cycleSettings.cards) || [];
  const bankShort = String(card.bank || '').replace(/銀行|中國信託/g, function (m) { return m === '中國信託' ? '中信' : ''; });
  const bMatch = banks.find(function (b) {
    return b.bank === card.bank || (bankShort && b.bank.indexOf(bankShort) >= 0);
  });
  const cMatch = cardRules.find(function (r) {
    return normalizeCardKey_(r.name) === normalizeCardKey_(card.name);
  });
  return {
    closingDay: bMatch ? Number(bMatch.closingDay) || 1 : 1,
    dueDay: bMatch ? Number(bMatch.dueDay) || 15 : 15,
    resetMode: cMatch ? cMatch.resetMode : defaultResetModeForCard_(card)
  };
}

function readLedgerRows_(ss, limit) {
  const sh = ss.getSheetByName(SHEET_LEDGER);
  if (!sh || sh.getLastRow() < 2) return [];
  const lastRow = sh.getLastRow();
  const range = sh.getRange(2, 1, lastRow - 1, 12);
  const raw = range.getValues();
  const disp = range.getDisplayValues();
  const rows = [];
  for (let i = 0; i < raw.length; i++) {
    const id = String(disp[i][0] || '').trim();
    const cardName = String(disp[i][2] || '').trim();
    if (!id || !cardName) continue;
    rows.push({
      rowIndex: i + 2,
      id: id,
      date: normalizeIsoDate_(raw[i][1], disp[i][1]),
      cardName: cardName,
      bank: String(disp[i][3] || '').trim(),
      merchant: String(disp[i][4] || '').trim(),
      currency: String(disp[i][5] || 'TWD').trim().toUpperCase() === 'JPY' ? 'JPY' : 'TWD',
      origAmount: parseNum_(raw[i][6], disp[i][6]),
      amountTwd: parseNum_(raw[i][7], disp[i][7]),
      payAccount: String(disp[i][8] || '台幣帳戶').trim() === '日幣帳戶' ? '日幣帳戶' : '台幣帳戶',
      status: String(disp[i][9] || '本期').trim() === '已結算' ? '已結算' : '本期',
      cycleLabel: String(disp[i][10] || '').trim(),
      note: String(disp[i][11] || '').trim()
    });
  }
  rows.sort(function (a, b) {
    if (a.status !== b.status) return a.status === '本期' ? -1 : 1;
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.rowIndex - a.rowIndex;
  });
  return limit ? rows.slice(0, limit) : rows;
}

function readSettlements_(ss, limit) {
  const sh = ss.getSheetByName(SHEET_SETTLEMENTS);
  if (!sh || sh.getLastRow() < 2) return [];
  const lastRow = sh.getLastRow();
  const range = sh.getRange(2, 1, lastRow - 1, 10);
  const raw = range.getValues();
  const disp = range.getDisplayValues();
  const list = [];
  for (let i = raw.length - 1; i >= 0; i--) {
    const id = String(disp[i][0] || '').trim();
    const cardName = String(disp[i][2] || '').trim();
    if (!id || !cardName) continue;
    list.push({
      id: id,
      cycleLabel: String(disp[i][1] || '').trim(),
      cardName: cardName,
      bank: String(disp[i][3] || '').trim(),
      resetMode: String(disp[i][4] || '').trim(),
      txCount: Math.round(parseNum_(raw[i][5], disp[i][5])),
      totalTwd: Math.round(parseNum_(raw[i][6], disp[i][6])),
      jpyAccountTotal: Math.round(parseNum_(raw[i][7], disp[i][7])),
      twdAccountTotal: Math.round(parseNum_(raw[i][8], disp[i][8])),
      settledAt: String(disp[i][9] || '').trim()
    });
    if (limit && list.length >= limit) break;
  }
  return list;
}

function readSimpleCards_(ss) {
  const cardSheet = ss.getSheetByName(SHEET_CARDS);
  if (!cardSheet || cardSheet.getLastRow() < 2) return [];
  const lastRow = cardSheet.getLastRow();
  const range = cardSheet.getRange(2, 1, lastRow - 1, 16);
  const raw = range.getValues();
  const disp = range.getDisplayValues();
  const list = [];
  for (let i = 0; i < disp.length; i++) {
    const name = String(disp[i][1] || '').trim();
    if (!name) continue;
    list.push({
      rowIndex: i + 2,
      bank: String(disp[i][0] || '').trim(),
      name: name,
      channels: String(disp[i][2] || '').trim(),
      cap: parseNum_(raw[i][4], disp[i][4]),
      spent: parseNum_(raw[i][5], disp[i][5]),
      billingCycle: String(disp[i][8] || '').trim(),
      notes: String(disp[i][10] || '').trim(),
      cardState: String(disp[i][11] || '使用中').trim() || '使用中',
      rateNum: parseNum_(raw[i][12], disp[i][12])
    });
  }
  return list;
}

function getJpyRateFast_(ss) {
  try {
    const jpSheet = ss.getSheetByName(SHEET_JAPAN);
    if (jpSheet) {
      const v = parseNum_(jpSheet.getRange('B1').getValue(), jpSheet.getRange('B1').getDisplayValue());
      if (v > 0) return v;
    }
  } catch (_) {}
  return 4.8683;
}

/**
 * 依「消費記帳」中狀態為「本期」的明細，重算指定卡片在「帳單明細」F 欄的已刷金額
 */
function recalcCardSpentFromLedger_(ss, targetCardNorms) {
  const cardSheet = ss.getSheetByName(SHEET_CARDS);
  if (!cardSheet || cardSheet.getLastRow() < 2) return;
  const ledgerRows = readLedgerRows_(ss, 0);
  const sumByNorm = {};
  for (let i = 0; i < ledgerRows.length; i++) {
    const tx = ledgerRows[i];
    if (tx.status !== '本期') continue;
    const nk = normalizeCardKey_(tx.cardName);
    sumByNorm[nk] = (sumByNorm[nk] || 0) + (Number(tx.amountTwd) || 0);
  }

  const lastRow = cardSheet.getLastRow();
  const names = cardSheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues();
  const filterSet = Array.isArray(targetCardNorms) && targetCardNorms.length > 0 ? {} : null;
  if (filterSet) {
    targetCardNorms.forEach(function (n) { filterSet[n] = true; });
  }

  for (let i = 0; i < names.length; i++) {
    const nm = String(names[i][0] || '').trim();
    if (!nm) continue;
    const nk = normalizeCardKey_(nm);
    if (filterSet && !filterSet[nk]) continue;
    const total = Math.max(0, Math.round(sumByNorm[nk] || 0));
    cardSheet.getRange(i + 2, 6).setValue(total);
  }
}

function buildTxRowValues_(txId, item, card, jpyRate, cycleSettings) {
  const txDate = normalizeIsoDate_(item.date, item.date);
  const currency = String(item.currency || 'TWD').trim().toUpperCase() === 'JPY' ? 'JPY' : 'TWD';
  const origAmt = Math.max(0, Math.round(Number(item.origAmount != null ? item.origAmount : item.amount) || 0));
  let amountTwd = Math.max(0, Math.round(Number(item.amountTwd) || 0));
  if (currency === 'JPY') {
    if (!(amountTwd > 0)) {
      amountTwd = Math.round(origAmt / (jpyRate || 4.8683));
    }
  } else {
    amountTwd = origAmt;
  }

  let payAccount = String(item.payAccount || '').trim();
  if (payAccount !== '日幣帳戶' && payAccount !== '台幣帳戶') {
    payAccount = (currency === 'JPY' && isDualJpyCard_(card)) ? '日幣帳戶' : '台幣帳戶';
  }

  const rule = resolveCardCycleRule_(card, cycleSettings);
  const cy = getCycleInfoForDate_(txDate, rule.resetMode, rule.closingDay);
  const todayCy = getCycleInfoForDate_(todayIso_(), rule.resetMode, rule.closingDay);
  const status = txDate < todayCy.start ? '已結算' : '本期';

  return [
    txId,
    txDate,
    card.name,
    card.bank,
    String(item.merchant || item.item || '一般消費').trim(),
    currency,
    origAmt,
    amountTwd,
    payAccount,
    status,
    cy.label,
    String(item.note || '').trim()
  ];
}

function handleAddTx_(payload) {
  const cardName = String(payload.cardName || '').trim();
  const origAmt = Number(payload.origAmount != null ? payload.origAmount : payload.amount) || 0;
  if (!cardName || origAmt <= 0) {
    return { ok: false, error: '請選擇卡片並輸入大於 0 的消費金額' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const cards = readSimpleCards_(ss);
    const card = cards.find(function (c) { return normalizeCardKey_(c.name) === normalizeCardKey_(cardName); });
    if (!card) return { ok: false, error: '試算表中找不到卡片：' + cardName };

    const cycleSettings = readCycleSettings_(ss, cards, []);
    const jpyRate = getJpyRateFast_(ss);
    const sh = ensureLedgerSheet_(ss);
    const txId = 'tx_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const rowVals = buildTxRowValues_(txId, payload, card, jpyRate, cycleSettings);
    sh.appendRow(rowVals);

    // 記錄此卡已進入目前週期（避免後續重複誤判舊額度）
    try {
      const rule = resolveCardCycleRule_(card, cycleSettings);
      const cy = getCycleInfoForDate_(todayIso_(), rule.resetMode, rule.closingDay);
      PropertiesService.getScriptProperties().setProperty(PROP_CARD_CYCLE_PREFIX + normalizeCardKey_(card.name), cy.cycleKey);
    } catch (_) {}

    recalcCardSpentFromLedger_(ss, [normalizeCardKey_(card.name)]);
    SpreadsheetApp.flush();

    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return {
      ok: true,
      id: txId,
      cardName: card.name,
      amountTwd: rowVals[7],
      payAccount: rowVals[8],
      data: fresh
    };
  } finally {
    lock.releaseLock();
  }
}

function handleAddTxBatch_(payload) {
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) return { ok: false, error: '沒有要寫入的記帳項目' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const cards = readSimpleCards_(ss);
    const cycleSettings = readCycleSettings_(ss, cards, []);
    const jpyRate = getJpyRateFast_(ss);
    const sh = ensureLedgerSheet_(ss);
    const touchedNorms = {};
    const rowsToAppend = [];
    const baseTs = Date.now();

    for (let i = 0; i < items.length; i++) {
      const it = items[i] || {};
      const card = cards.find(function (c) { return normalizeCardKey_(c.name) === normalizeCardKey_(it.cardName); });
      const origAmt = Number(it.origAmount != null ? it.origAmount : it.amount) || 0;
      if (!card || origAmt <= 0) continue;
      const txId = 'tx_' + (baseTs + i) + '_' + Math.floor(Math.random() * 1000);
      rowsToAppend.push(buildTxRowValues_(txId, it, card, jpyRate, cycleSettings));
      touchedNorms[normalizeCardKey_(card.name)] = true;
    }

    if (rowsToAppend.length === 0) {
      return { ok: false, error: '找不到對應卡片或金額無效，未寫入任何明細' };
    }

    sh.getRange(sh.getLastRow() + 1, 1, rowsToAppend.length, 12).setValues(rowsToAppend);
    recalcCardSpentFromLedger_(ss, Object.keys(touchedNorms));
    SpreadsheetApp.flush();

    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return { ok: true, addedCount: rowsToAppend.length, data: fresh };
  } finally {
    lock.releaseLock();
  }
}

function handleUpdateTx_(payload) {
  const txId = String(payload.id || '').trim();
  if (!txId) return { ok: false, error: '缺少記帳 ID' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ss.getSheetByName(SHEET_LEDGER);
    if (!sh || sh.getLastRow() < 2) return { ok: false, error: '找不到消費記帳資料' };

    const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getDisplayValues();
    let rowIdx = -1;
    let oldCardName = '';
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === txId) {
        rowIdx = i + 2;
        oldCardName = String(ids[i][2] || '').trim();
        break;
      }
    }
    if (rowIdx < 0) return { ok: false, error: '找不到該筆記帳紀錄' };

    const cards = readSimpleCards_(ss);
    const card = cards.find(function (c) { return normalizeCardKey_(c.name) === normalizeCardKey_(payload.cardName || oldCardName); });
    if (!card) return { ok: false, error: '找不到對應卡片' };

    const cycleSettings = readCycleSettings_(ss, cards, []);
    const jpyRate = getJpyRateFast_(ss);
    const rowVals = buildTxRowValues_(txId, payload, card, jpyRate, cycleSettings);
    sh.getRange(rowIdx, 1, 1, 12).setValues([rowVals]);

    const touched = [normalizeCardKey_(card.name)];
    if (oldCardName && normalizeCardKey_(oldCardName) !== normalizeCardKey_(card.name)) {
      touched.push(normalizeCardKey_(oldCardName));
    }
    recalcCardSpentFromLedger_(ss, touched);
    SpreadsheetApp.flush();

    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return { ok: true, id: txId, data: fresh };
  } finally {
    lock.releaseLock();
  }
}

function handleDeleteTx_(payload) {
  const txId = String(payload.id || '').trim();
  if (!txId) return { ok: false, error: '缺少記帳 ID' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ss.getSheetByName(SHEET_LEDGER);
    if (!sh || sh.getLastRow() < 2) return { ok: false, error: '找不到消費記帳資料' };

    const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getDisplayValues();
    let rowIdx = -1;
    let cardName = '';
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === txId) {
        rowIdx = i + 2;
        cardName = String(ids[i][2] || '').trim();
        break;
      }
    }
    if (rowIdx < 0) return { ok: false, error: '找不到該筆記帳紀錄' };

    sh.deleteRow(rowIdx);
    if (cardName) {
      recalcCardSpentFromLedger_(ss, [normalizeCardKey_(cardName)]);
    }
    SpreadsheetApp.flush();

    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return { ok: true, deletedId: txId, data: fresh };
  } finally {
    lock.releaseLock();
  }
}

function handleSaveCycleSettings_(payload) {
  const banks = Array.isArray(payload.banks) ? payload.banks : [];
  const cardRules = Array.isArray(payload.cards) ? payload.cards : [];

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const cards = readSimpleCards_(ss);
    const sh = ensureCycleSettingsSheet_(ss, cards, []);
    if (sh.getLastRow() >= 2) {
      sh.getRange(2, 1, sh.getLastRow() - 1, 6).clearContent();
    }

    const rows = [];
    banks.forEach(function (b) {
      if (!b || !b.bank) return;
      const cDay = Math.max(1, Math.min(31, Math.round(Number(b.closingDay) || 1)));
      const dDay = Math.max(1, Math.min(31, Math.round(Number(b.dueDay) || 15)));
      rows.push(['bank', String(b.bank).trim(), cDay, dDay, 'statement', String(b.note || '').trim()]);
    });
    cardRules.forEach(function (r) {
      if (!r || !r.name) return;
      const mode = r.resetMode === 'calendar' ? 'calendar' : 'statement';
      rows.push(['card', String(r.name).trim(), '', '', mode, '']);
    });
    if (rows.length > 0) {
      sh.getRange(2, 1, rows.length, 6).setValues(rows);
    }

    // 同步重新檢查是否有卡因結帳日調整而需結算
    settleExpiredCycles_(ss, {});
    SpreadsheetApp.flush();

    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return { ok: true, message: '已儲存各銀行結帳日與卡片歸零設定', data: fresh };
  } finally {
    lock.releaseLock();
  }
}

function handleRunSettlement_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const res = settleExpiredCycles_(ss, {
      forceCardName: String((payload && payload.cardName) || '').trim()
    });
    SpreadsheetApp.flush();

    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return {
      ok: true,
      settledCount: res.settledCards.length,
      settledCards: res.settledCards,
      message: res.settledCards.length > 0
        ? ('已完成結算歸零：' + res.settledCards.join('、'))
        : '所有卡片目前都在本期週期內，暫無需結算項目',
      data: fresh
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 新增或修改固定訂閱項目（只操作「所有卡片」左表 A~F 欄，絕對不影響右側 H~I 欄）
 * payload: { rowIndex (0或空=新增), item, amountText, card, rateText, benefit, note }
 */
function handleSaveSubscription_(payload) {
  const item = String((payload && payload.item) || '').trim();
  const amountText = String((payload && payload.amountText) || '').trim();
  const card = String((payload && payload.card) || '').trim();
  const rateText = String((payload && payload.rateText) || '').trim();
  const benefit = String((payload && payload.benefit) || '').trim();
  const note = String((payload && payload.note) || '').trim();
  const reqRow = parseInt((payload && payload.rowIndex) || 0, 10) || 0;

  if (!item) return { ok: false, error: '請填寫訂閱項目名稱' };
  if (!amountText) return { ok: false, error: '請填寫金額（例如 $399/月）' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ss.getSheetByName(SHEET_ALL_CARDS);
    if (!sh) return { ok: false, error: '找不到工作表「' + SHEET_ALL_CARDS + '」' };

    let targetRow = reqRow;
    if (targetRow >= 3 && targetRow <= 150) {
      sh.getRange(targetRow, 1, 1, 6).setValues([[item, amountText, card, rateText, benefit, note]]);
    } else {
      // 找左表 A3:A150 第一個空列（只看 A 欄，不動 H~I 欄）
      const colA = sh.getRange(3, 1, 148, 1).getDisplayValues();
      targetRow = 0;
      for (let i = 0; i < colA.length; i++) {
        if (!String(colA[i][0] || '').trim()) {
          targetRow = i + 3;
          break;
        }
      }
      if (!targetRow) return { ok: false, error: '固定訂閱清單已達上限（第 150 列）' };
      sh.getRange(targetRow, 1, 1, 6).setValues([[item, amountText, card, rateText, benefit, note]]);
    }

    SpreadsheetApp.flush();
    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return {
      ok: true,
      rowIndex: targetRow,
      message: (reqRow >= 3 ? '已更新訂閱：' : '已新增訂閱：') + item,
      data: fresh
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 刪除固定訂閱項目（只平移並清空「所有卡片」左表 A~F 欄，不使用 deleteRow 保護 H~I 欄）
 * payload: { rowIndex }
 */
function handleDeleteSubscription_(payload) {
  const reqRow = parseInt((payload && payload.rowIndex) || 0, 10) || 0;
  if (reqRow < 3 || reqRow > 150) return { ok: false, error: '無效的訂閱列號' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const sh = ss.getSheetByName(SHEET_ALL_CARDS);
    if (!sh) return { ok: false, error: '找不到工作表「' + SHEET_ALL_CARDS + '」' };

    const leftRows = sh.getRange(3, 1, 148, 6).getValues();
    const idx = reqRow - 3;
    const deletedName = String(leftRows[idx][0] || '').trim();
    if (!deletedName) return { ok: false, error: '找不到該筆訂閱項目（可能已被刪除）' };

    // 只壓實左表 A3:F80，完全不碰 G~I 欄
    const kept = [];
    for (let i = 0; i < leftRows.length; i++) {
      if (i === idx) continue;
      if (String(leftRows[i][0] || '').trim()) {
        kept.push(leftRows[i]);
      }
    }
    while (kept.length < leftRows.length) {
      kept.push(['', '', '', '', '', '']);
    }
    sh.getRange(3, 1, leftRows.length, 6).setValues(kept);

    SpreadsheetApp.flush();
    const newVer = bumpDataVersion_();
    const fresh = getCardData_(newVer);
    writeInitCache_(fresh);

    return {
      ok: true,
      message: '已刪除訂閱：' + deletedName,
      data: fresh
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 核心結算邏輯：檢查每張卡是否已跨過結算日，將上期消費歸檔至「歷史結算」並自動歸零新期 F 欄
 */
function settleExpiredCycles_(ss, options) {
  const opts = options || {};
  const forceNorm = opts.forceCardName ? normalizeCardKey_(opts.forceCardName) : '';
  const todayIso = todayIso_();
  const nowStr = nowDateTimeStr_();
  const props = PropertiesService.getScriptProperties();

  const cards = readSimpleCards_(ss);
  if (!cards.length) return { settledCards: [] };
  const cycleSettings = readCycleSettings_(ss, cards, []);
  const ledgerSh = ss.getSheetByName(SHEET_LEDGER);
  const ledgerRows = ledgerSh ? readLedgerRows_(ss, 0) : [];

  const settledCards = [];
  const touchedNorms = {};
  const settlementAppendRows = [];
  const ledgerRowsToMarkSettled = []; // { rowIndex, cycleLabel }

  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    const nk = normalizeCardKey_(c.name);
    if (forceNorm && nk !== forceNorm) continue;

    const rule = resolveCardCycleRule_(c, cycleSettings);
    const currCy = getCycleInfoForDate_(todayIso, rule.resetMode, rule.closingDay);
    const propKey = PROP_CARD_CYCLE_PREFIX + nk;
    const lastCycleKey = String(props.getProperty(propKey) || '');

    // 找出此卡在消費記帳中所有「本期」紀錄
    const activeTx = ledgerRows.filter(function (tx) {
      return tx.status === '本期' && normalizeCardKey_(tx.cardName) === nk;
    });

    // 篩出已過期的消費（date < 本期開始日；若手動強制結算單卡則全數結算）
    const expiredTx = forceNorm
      ? activeTx
      : activeTx.filter(function (tx) { return tx.date < currCy.start; });

    if (expiredTx.length > 0) {
      // 依週期分組歸檔
      const groups = {};
      expiredTx.forEach(function (tx) {
        const txCy = getCycleInfoForDate_(tx.date, rule.resetMode, rule.closingDay);
        const gk = txCy.cycleKey;
        if (!groups[gk]) {
          groups[gk] = { label: txCy.label, count: 0, totalTwd: 0, jpyAmt: 0, twdAcct: 0 };
        }
        groups[gk].count += 1;
        groups[gk].totalTwd += Number(tx.amountTwd) || 0;
        if (tx.payAccount === '日幣帳戶') groups[gk].jpyAmt += Number(tx.origAmount) || 0;
        else groups[gk].twdAcct += Number(tx.amountTwd) || 0;
        ledgerRowsToMarkSettled.push({ rowIndex: tx.rowIndex, cycleLabel: txCy.label });
      });

      Object.keys(groups).forEach(function (gk) {
        const g = groups[gk];
        settlementAppendRows.push([
          'st_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
          g.label,
          c.name,
          c.bank,
          rule.resetMode === 'calendar' ? '日曆月' : ('結帳日 ' + rule.closingDay + ' 號'),
          g.count,
          Math.round(g.totalTwd),
          Math.round(g.jpyAmt),
          Math.round(g.twdAcct),
          nowStr
        ]);
      });

      touchedNorms[nk] = true;
      settledCards.push(c.name);
      props.setProperty(propKey, currCy.cycleKey);
    } else if (!forceNorm && lastCycleKey && lastCycleKey !== currCy.cycleKey && c.spent > 0 && activeTx.length === 0) {
      // 舊制手動填寫的 F 欄已刷金額：遇到換期自動歸檔並歸零
      settlementAppendRows.push([
        'st_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        lastCycleKey.replace(/@.*/, '') + ' (舊帳自動歸零)',
        c.name,
        c.bank,
        rule.resetMode === 'calendar' ? '日曆月' : ('結帳日 ' + rule.closingDay + ' 號'),
        0,
        Math.round(c.spent),
        0,
        Math.round(c.spent),
        nowStr
      ]);
      touchedNorms[nk] = true;
      settledCards.push(c.name);
      props.setProperty(propKey, currCy.cycleKey);
    } else if (forceNorm && c.spent > 0 && activeTx.length === 0) {
      settlementAppendRows.push([
        'st_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        currCy.label + ' (手動結算)',
        c.name,
        c.bank,
        rule.resetMode === 'calendar' ? '日曆月' : ('結帳日 ' + rule.closingDay + ' 號'),
        0,
        Math.round(c.spent),
        0,
        Math.round(c.spent),
        nowStr
      ]);
      touchedNorms[nk] = true;
      settledCards.push(c.name);
      props.setProperty(propKey, currCy.cycleKey);
    } else if (!lastCycleKey) {
      // 首次初始化記錄目前週期基準
      props.setProperty(propKey, currCy.cycleKey);
    }
  }

  if (ledgerSh && ledgerRowsToMarkSettled.length > 0) {
    ledgerRowsToMarkSettled.forEach(function (item) {
      ledgerSh.getRange(item.rowIndex, 10, 1, 2).setValues([['已結算', item.cycleLabel]]);
    });
  }

  if (settlementAppendRows.length > 0) {
    const stSh = ensureSettlementsSheet_(ss);
    stSh.getRange(stSh.getLastRow() + 1, 1, settlementAppendRows.length, 10).setValues(settlementAppendRows);
  }

  const touchedKeys = Object.keys(touchedNorms);
  if (touchedKeys.length > 0) {
    recalcCardSpentFromLedger_(ss, touchedKeys);
    bumpDataVersion_();
  }

  return { settledCards: settledCards };
}

/**
 * 每次同步時自動補檢：確保即使尚未設時間觸發器，每天首次開啟也會自動執行到期結算
 */
function maybeRunDailySettlement_() {
  try {
    const today = todayIso_();
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty(PROP_LAST_AUTO_SETTLE) === today) return;
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return;
    try {
      if (props.getProperty(PROP_LAST_AUTO_SETTLE) === today) return;
      const ss = getSpreadsheet_();
      settleExpiredCycles_(ss, {});
      props.setProperty(PROP_LAST_AUTO_SETTLE, today);
    } finally {
      lock.releaseLock();
    }
  } catch (_) {}
}

/**
 * 排程入口：每天凌晨 00:00～01:00 自動巡檢各銀行結算日並結算歸零
 */
function runDailySettlement() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const res = settleExpiredCycles_(ss, {});
    PropertiesService.getScriptProperties().setProperty(PROP_LAST_AUTO_SETTLE, todayIso_());
    SpreadsheetApp.flush();
    return res;
  } finally {
    lock.releaseLock();
  }
}

/**
 * 一鍵建立「每日自動結算」時間驅動觸發器（在 Apps Script 編輯器手動執行一次即可）
 */
function setupDailySettlementTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'runDailySettlement') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('runDailySettlement')
    .timeBased()
    .everyDays(1)
    .atHour(0)
    .nearMinute(30)
    .inTimezone(TIMEZONE)
    .create();
  return '已建立每日 00:30 自動結算觸發器 (runDailySettlement)';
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

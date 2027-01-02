/**
 * 🏇 特雷森大賽備戰台 — Google Apps Script 純 JSON API 後端 (v1.0)
 * =========================================================================
 * 前端託管於 GitHub Pages（my-apps/uma-cm/index.html），
 * 本 Apps Script 只需要這「唯一一個 Code.gs 檔案」，100% 保留原有試算表公式與下拉選單。
 *
 * 【支援工作表】
 * - 我的支援卡庫（A2:J）：95+ 張繁中主流 SSR 與自訂卡（支援網頁雙向讀寫）
 * - 大賽備戰總覽：自動統計公式分頁（本程式絕不覆寫，完整保留 COUNTIF / COUNTIFS 公式）
 * - 核心技能速查表：199 招繁中實戰技能表（唯讀參考）
 *
 * 【首次部署 3 步驟】
 * 1. 開啟你的「特雷森大賽備戰台｜昕的繁中卡庫與大賽總表」試算表 → 擴充功能 → Apps Script，
 *    將本檔完整貼入 Code.gs 並存檔。
 * 2. 左側「專案設定 → 指令碼屬性」新增：
 *      屬性名稱：ACCESS_KEY
 *      屬性值　：你的專屬暗號（建議與小愛空間／健身戰情室相同，切換分頁免重打自動登入！）
 * 3. 右上「部署 → 新增部署作業 → 類型選『網頁應用程式』」：
 *      執行身分：我
 *      誰可以存取：所有人
 *    按下部署後複製 `/exec` 網址，貼進網頁解鎖畫面即可永久記憶並雙向同步！
 */

const SHEET_CARDS = '我的支援卡庫';
const TIMEZONE = 'Asia/Taipei';
const API_VERSION = '1.0';

const CACHE_KEY_INIT = 'uma_cm_init_v1';
const CACHE_KEY_VER = 'uma_cm_ver_v1';
const INIT_CACHE_TTL_SEC = 180;

const CARD_HEADERS = [
  '卡片ID',
  '屬性',
  '支援卡名稱',
  '卡面副標題',
  '持有狀態',
  '突破數',
  '主力金技（頓號分隔）',
  '實戰提示技能（頓號分隔）',
  '適用跑法',
  '備註'
];

/* ==================== 權限、工具與快取 ==================== */

function getSpreadsheet_() {
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (_) {}
  const sid = String(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID') || '').trim();
  if (sid) return SpreadsheetApp.openById(sid);
  throw new Error('找不到綁定的試算表，請從試算表的「擴充功能 → Apps Script」開啟本腳本，或在指令碼屬性設定 SPREADSHEET_ID。');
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
  try {
    const name = e && e.range ? e.range.getSheet().getName() : '';
    if (!name || name === SHEET_CARDS) {
      bumpDataVersion_();
    }
  } catch (_) {
    bumpDataVersion_();
  }
}

/* ==================== 資料轉換工具 ==================== */

function parseList_(val) {
  return String(val || '')
    .split(/[、,，;；\/]+/)
    .map(function (s) { return s.trim(); })
    .filter(function (s) { return s.length > 0; });
}

function parseOwned_(val) {
  const s = String(val || '').trim().toLowerCase();
  if (['已持有', '持有', '有', 'true', '1', 'yes', 'y', '✓', '✔', 'o', '○'].indexOf(s) >= 0) return true;
  return false;
}

function parseLb_(val) {
  const s = String(val || '').trim();
  if (!s) return 0;
  if (s.indexOf('滿') >= 0 || s.toLowerCase() === 'mlb') return 4;
  const m = s.match(/[0-4]/);
  return m ? Number(m[0]) : 0;
}

function lbToLabel_(lb) {
  return Number(lb) === 4 ? '滿破' : (Number(lb) || 0) + '突';
}

function normalizeType_(val) {
  const s = String(val || '').trim();
  if (s.indexOf('速') === 0) return '速';
  if (s.indexOf('耐') === 0 || s.indexOf('持') === 0) return '耐';
  if (s.indexOf('力') === 0) return '力';
  if (s.indexOf('根') === 0 || s.indexOf('意') === 0) return '根';
  if (s.indexOf('智') === 0) return '智';
  if (s.indexOf('友') === 0 || s.indexOf('團') === 0) return '友';
  return '';
}

function cardToSheetRow_(c, idx) {
  const styles = Array.isArray(c.styles) && c.styles.length ? c.styles : ['領頭', '前列', '居中', '後追'];
  return [
    String(c.id || ('custom_' + Date.now() + '_' + idx)),
    normalizeType_(c.type) || '速',
    String(c.name || '').trim(),
    String(c.sub || '').trim(),
    c.owned ? '已持有' : '未持有',
    lbToLabel_(c.lb),
    (Array.isArray(c.golds) ? c.golds : []).join('、'),
    (Array.isArray(c.whites) ? c.whites : []).join('、'),
    styles.join('、'),
    String(c.note || '').trim()
  ];
}

function readAllCards_(knownVersion) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEET_CARDS);
  if (!sheet) {
    throw new Error('試算表內找不到「' + SHEET_CARDS + '」分頁');
  }

  const lastRow = sheet.getLastRow();
  const cards = [];
  if (lastRow >= 2) {
    const values = sheet.getRange(2, 1, lastRow - 1, CARD_HEADERS.length).getDisplayValues();
    for (let i = 0; i < values.length; i++) {
      const r = values[i];
      const id = String(r[0] || '').trim();
      const type = normalizeType_(r[1]);
      const name = String(r[2] || '').trim();
      if (!name || !type) continue;
      const styles = parseList_(r[8]).filter(function (s) {
        return ['領頭', '前列', '居中', '後追'].indexOf(s) >= 0;
      });
      cards.push({
        id: id || ('sheet_row_' + (i + 2)),
        type: type,
        name: name,
        sub: String(r[3] || '').trim(),
        owned: parseOwned_(r[4]),
        lb: parseLb_(r[5]),
        golds: parseList_(r[6]),
        whites: parseList_(r[7]),
        styles: styles.length ? styles : ['領頭', '前列', '居中', '後追'],
        note: String(r[9] || '').trim(),
        custom: id.indexOf('custom_') === 0
      });
    }
  }

  return {
    ok: true,
    apiVersion: API_VERSION,
    version: knownVersion || getDataVersion_(),
    syncedAt: Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd HH:mm'),
    sheetUrl: ss.getUrl(),
    cardsCount: cards.length,
    cards: cards
  };
}

/**
 * 覆寫「我的支援卡庫」A2:J 資料列（保留第 1 列標題、所有下拉驗證與條件格式，絕不觸碰大賽總覽公式）
 */
function handleSyncCards_(payload) {
  const incoming = Array.isArray(payload.cards) ? payload.cards : [];
  if (!incoming.length) {
    return { ok: false, error: '卡片清單為空，已取消寫入以保護原試算表資料' };
  }

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEET_CARDS);
  if (!sheet) {
    return { ok: false, error: '找不到「' + SHEET_CARDS + '」分頁' };
  }

  const rows = incoming
    .filter(function (c) { return c && String(c.name || '').trim() && normalizeType_(c.type); })
    .map(cardToSheetRow_);

  const oldLastRow = sheet.getLastRow();
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, CARD_HEADERS.length).setValues(rows);
  }
  const newLastRow = rows.length + 1;
  if (oldLastRow > newLastRow) {
    // 僅清除多餘舊列內容，保留下拉選單驗證與條件格式
    sheet.getRange(newLastRow + 1, 1, oldLastRow - newLastRow, CARD_HEADERS.length).clearContent();
  }

  const newVer = bumpDataVersion_();
  return {
    ok: true,
    apiVersion: API_VERSION,
    version: newVer,
    syncedAt: Utilities.formatDate(new Date(), TIMEZONE, 'yyyy/MM/dd HH:mm'),
    writtenCount: rows.length
  };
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

      const fresh = readAllCards_(serverVersion);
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
      case 'sync_cards':
        return jsonResponse_(handleSyncCards_(payload));
      default:
        return jsonResponse_({ ok: false, error: '不支援的 POST action：' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: '處理請求失敗：' + String(err) });
  }
}

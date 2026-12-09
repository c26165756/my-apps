export const DEFAULTS = {
  CARD_APP_URL: 'https://c26165756.github.io/my-apps/card/',
  FLIGHT_APP_URL: 'https://c26165756.github.io/my-apps/flight/',
  TWJP_APP_URL: 'https://c26165756.github.io/my-apps/twjp-map/',
  XIAOAI_AVATAR_URL: 'https://c26165756.github.io/my-apps/xiaoai/xiaoai_happy.png',
  CARD_GAS_URL: 'https://script.google.com/macros/s/AKfycbw6DYAh1HISq1WWhMVxX6pYoxYujH7F5vIYd6n4gMSrKMbNJ4vYsFQlYPdAN5kOdISh3w/exec',
  FLIGHT_GAS_URL: 'https://script.google.com/macros/s/AKfycbxAxgKGrWw5NEMCgY7pxpmrg_Rtlqa8-zAKoeoyOYdrrgD0ZzQQtlFJRpPiYYpM72Mn/exec',
  TWJP_GAS_URL: 'https://script.google.com/macros/s/AKfycbzf1j56QHIZG1yETSERZl0IN98fRJuwMff8Epzio5X2CUSXhIEQ4pla7P1dDkVVGbQz/exec'
};

export const COLORS = {
  PINK: 0xff7eb6,
  CYAN: 0x7ce8ff,
  GOLD: 0xf5c518,
  GREEN: 0x2ecc71,
  RED: 0xe5484d,
  PURPLE: 0x9b87f5
};

/** 取得台灣時間 (UTC+8) 的日期資訊 */
export function getTaiwanNow(now = new Date()) {
  const twMs = now.getTime() + 8 * 60 * 60 * 1000;
  const tw = new Date(twMs);
  const year = tw.getUTCFullYear();
  const month = tw.getUTCMonth() + 1;
  const day = tw.getUTCDate();
  const hour = tw.getUTCHours();
  const minute = tw.getUTCMinutes();
  const weekday = ['日', '一', '二', '三', '四', '五', '六'][tw.getUTCDay()];
  const pad = (n) => String(n).padStart(2, '0');
  return {
    year,
    month,
    day,
    hour,
    minute,
    weekday,
    dateStr: `${year}-${pad(month)}-${pad(day)}`,
    displayDate: `${year}/${pad(month)}/${pad(day)} (週${weekday})`,
    timeStr: `${pad(hour)}:${pad(minute)}`
  };
}

/** 計算目標 YYYY-MM-DD 距離台灣今天的天數（未來為正數、今天為 0、過去為負數） */
export function diffDaysFromTaiwanToday(targetDateStr, now = new Date()) {
  if (!targetDateStr) return null;
  const m = String(targetDateStr).trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!m) return null;
  const tw = getTaiwanNow(now);
  const todayUtc = Date.UTC(tw.year, tw.month - 1, tw.day);
  const targetUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.round((targetUtc - todayUtc) / 86400000);
}

export function fmtMoney(n) {
  const num = Math.round(Number(n) || 0);
  return '$' + num.toLocaleString('en-US');
}

export function cfg(env, key) {
  return (env && env[key]) || DEFAULTS[key] || '';
}

/**
 * 簡易記憶體快取（同一個 Worker isolate 內 5 分鐘快取，減少 GAS 冷啟動延遲）
 */
const memCache = new Map();

export async function fetchGasJson(url, { cacheKey, ttlMs = 5 * 60 * 1000, force = false, method = 'GET', body = null } = {}) {
  const now = Date.now();
  if (method === 'GET' && cacheKey && !force) {
    const hit = memCache.get(cacheKey);
    if (hit && hit.expiresAt > now) {
      return hit.data;
    }
  }

  const init = {
    method,
    redirect: 'follow',
    headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {}
  };
  if (body !== null) {
    init.body = JSON.stringify(body);
  }

  const res = await fetch(url, init);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`GAS 回傳非 JSON（HTTP ${res.status}）：${text.slice(0, 120)}`);
  }

  if (method === 'GET' && cacheKey && data && data.ok !== false) {
    memCache.set(cacheKey, { data, expiresAt: now + ttlMs });
  }
  return data;
}

export function clearGasCache(prefix = '') {
  if (!prefix) {
    memCache.clear();
    return;
  }
  for (const k of memCache.keys()) {
    if (k.startsWith(prefix)) memCache.delete(k);
  }
}

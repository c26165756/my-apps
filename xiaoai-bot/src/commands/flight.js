import { cfg, clearGasCache, COLORS, fetchGasJson, fmtMoney, getTaiwanNow } from '../config.js';
import { actionRow, button, BUTTON_STYLE } from '../discord.js';

export async function fetchFlightData(env, { force = false } = {}) {
  const key = env.FLIGHT_ACCESS_KEY;
  if (!key) {
    throw new Error('尚未設定 `FLIGHT_ACCESS_KEY` Secret，小愛連不上你的機票雷達試算表喔！');
  }
  const baseUrl = cfg(env, 'FLIGHT_GAS_URL');
  const url = `${baseUrl}?action=data&key=${encodeURIComponent(key)}${force ? '&force=1' : ''}`;
  const data = await fetchGasJson(url, { cacheKey: 'flight:data', force });
  if (!data || data.ok === false) {
    throw new Error(data?.error || '讀取機票雷達資料失敗');
  }
  return data;
}

export async function triggerFlightScan(env) {
  const key = env.FLIGHT_ACCESS_KEY;
  if (!key) {
    throw new Error('尚未設定 `FLIGHT_ACCESS_KEY` Secret，無法觸發自動巡檢。');
  }
  const baseUrl = cfg(env, 'FLIGHT_GAS_URL');
  const res = await fetchGasJson(baseUrl, {
    method: 'POST',
    body: { key, action: 'run_scheduled_scan', payload: {} }
  });
  clearGasCache('flight:');
  return res;
}

export function filterActiveSnapshots(snapshots, { dest = '', belowOnly = false, now = new Date() } = {}) {
  const today = getTaiwanNow(now).dateStr;
  const q = String(dest || '').trim().toLowerCase();

  const list = (snapshots || []).filter((s) => {
    if (s.depDate && s.depDate < today) return false;
    if (belowOnly && !s.belowTarget) return false;
    if (q) {
      const hay = `${s.dest || ''} ${s.destName || ''} ${s.origin || ''} ${s.airline || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // 按淨價（若無則原價）由低到高排序，同一航線＋日期去重留最低
  list.sort((a, b) => (a.netPrice || a.price) - (b.netPrice || b.price));
  const seen = new Set();
  const dedup = [];
  for (const s of list) {
    const sig = `${s.origin}-${s.dest}-${s.depDate}-${s.retDate}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    dedup.push(s);
  }
  return dedup;
}

function buildFlightButtons(env) {
  return [
    actionRow([
      button({ label: '只看達標低價', customId: 'flight:below', style: BUTTON_STYLE.SUCCESS, emoji: '🔥' }),
      button({ label: '重點追蹤清單', customId: 'flight:watch', style: BUTTON_STYLE.PRIMARY, emoji: '📋' }),
      button({ label: '立即執行巡檢', customId: 'flight:scan', style: BUTTON_STYLE.SECONDARY, emoji: '🔄' }),
      button({ label: '開啟機票雷達', url: cfg(env, 'FLIGHT_APP_URL'), emoji: '🔗' })
    ])
  ];
}

export function buildFlightListReply(data, { dest = '', belowOnly = false, env = {}, now = new Date() } = {}) {
  const items = filterActiveSnapshots(data.snapshots, { dest, belowOnly, now });
  const top = items.slice(0, 6);
  const belowCount = items.filter((s) => s.belowTarget).length;

  const titleSuffix = dest ? `「${dest}」` : (belowOnly ? '（🔥 低於目標價）' : '（精選低價 Top 6）');

  if (top.length === 0) {
    return {
      embeds: [{
        color: COLORS.GOLD,
        title: `✈️ 日旅低價雷達 ${titleSuffix}`,
        description: belowOnly
          ? '目前還沒有低於目標價的未過期機票～你可以按下方「🔄 立即執行巡檢」或進網頁調整目標價！'
          : '目前找不到符合條件的未過期快照資料，試著換個城市關鍵字（例如 `東京`、`大阪`、`福岡`、`沖繩`、`NRT`）或按「🔄 立即執行巡檢」。',
        footer: { text: `同步時間：${data.syncedAt || '即時'}`, icon_url: cfg(env, 'XIAOAI_AVATAR_URL') }
      }],
      components: buildFlightButtons(env)
    };
  }

  const fields = top.map((s) => {
    const tag = s.belowTarget ? '🔥 **達標！** ' : '';
    const dateRange = s.retDate ? `${s.depDate} → ${s.retDate}${s.stayDays ? ` (${s.stayDays}天)` : ''}` : (s.depDate || '待定');
    const netText = s.netPrice && s.netPrice !== s.price ? `｜淨價 **${fmtMoney(s.netPrice)}**` : '';
    const targetText = s.target > 0 ? `（目標 ${fmtMoney(s.target)}）` : '';
    return {
      name: `${tag}${s.origin} → ${s.destName || s.dest} (${s.dest})｜${fmtMoney(s.price)}`,
      value: `📅 ${dateRange}｜${s.airline || '多航司'} ${s.stops || ''}\n🏷️ ${s.tripType || '來回'}${netText} ${targetText}`,
      inline: false
    };
  });

  return {
    embeds: [{
      color: belowCount > 0 ? COLORS.GREEN : COLORS.CYAN,
      title: `✈️ 日旅低價雷達 ${titleSuffix}`,
      description: belowCount > 0
        ? `小愛雷達響起來啦！目前有 **${belowCount} 筆** 低於你的目標價 🔥`
        : `以下是最新的 ${items.length} 筆有效機票快照中，價格最漂亮的前 ${top.length} 筆：`,
      fields,
      footer: {
        text: `共 ${items.length} 筆有效快照 ｜ 同步：${data.syncedAt || '即時'}`,
        icon_url: cfg(env, 'XIAOAI_AVATAR_URL')
      }
    }],
    components: buildFlightButtons(env)
  };
}

export function buildWatchlistReply(data, env = {}) {
  const list = (data.watchlist || []).filter((w) => w.status !== '已購買' && w.status !== '暫停');
  if (list.length === 0) {
    return {
      embeds: [{
        color: COLORS.GOLD,
        title: '📋 機票重點追蹤清單',
        description: '目前沒有追蹤中的行程喔！可以打開機票雷達 App 新增想盯的月份與航線。',
        footer: { text: `同步：${data.syncedAt || '即時'}`, icon_url: cfg(env, 'XIAOAI_AVATAR_URL') }
      }],
      components: buildFlightButtons(env)
    };
  }

  const fields = list.slice(0, 8).map((w) => {
    const hit = w.bestPrice > 0 && w.targetTotal > 0 && w.bestPrice <= w.targetTotal;
    const priceStr = w.bestPrice > 0 ? `**${fmtMoney(w.bestPrice)}**` : (w.bestPriceText || '尚未查價');
    const targetStr = w.targetTotal > 0 ? `目標 ${fmtMoney(w.targetTotal)}` : '未設目標價';
    return {
      name: `${hit ? '🔥 ' : '🎯 '}${w.name}（${w.targetMonth || '未定月'}）`,
      value: `🛫 ${w.outboundRoute || '-'} / ${w.returnRoute || '-'}\n💰 目前最低：${priceStr}（${targetStr}）${w.bestDates ? `\n📅 ${w.bestDates}` : ''}`,
      inline: false
    };
  });

  return {
    embeds: [{
      color: COLORS.PINK,
      title: '📋 機票重點追蹤清單',
      description: `小愛正在幫你盯緊這 **${list.length} 個**重點行程喔！`,
      fields,
      footer: { text: `同步：${data.syncedAt || '即時'}`, icon_url: cfg(env, 'XIAOAI_AVATAR_URL') }
    }],
    components: buildFlightButtons(env)
  };
}

export async function handleFlightCommand({ dest, belowOnly, mode, env }) {
  if (mode === 'scan') {
    const res = await triggerFlightScan(env);
    if (!res || !res.ok) {
      return {
        embeds: [{
          color: COLORS.RED,
          title: '⚠️ 機票自動巡檢失敗',
          description: res?.error || 'GAS 回傳錯誤，請稍後再試。'
        }],
        components: buildFlightButtons(env)
      };
    }
    const s = res.summary || {};
    return {
      embeds: [{
        color: COLORS.GREEN,
        title: '🔄 小愛巡檢完成！',
        description: res.message || `新增快照 ${s.snapAdded || 0} 筆、更新追蹤 ${s.watchUpdated || 0} 筆（消耗 SerpApi ${s.serpCalls || 0} 次）。`,
        footer: { text: `巡檢時間：${s.at || '剛剛'}`, icon_url: cfg(env, 'XIAOAI_AVATAR_URL') }
      }],
      components: buildFlightButtons(env)
    };
  }

  const data = await fetchFlightData(env);
  if (mode === 'watch') return buildWatchlistReply(data, env);
  return buildFlightListReply(data, { dest, belowOnly, env });
}

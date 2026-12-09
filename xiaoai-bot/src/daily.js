import { cfg, COLORS, fmtMoney, getTaiwanNow } from './config.js';
import { actionRow, button } from './discord.js';
import { fetchCardData } from './commands/card.js';
import { fetchFlightData, filterActiveSnapshots } from './commands/flight.js';
import { fetchTripData, summarizeTripData } from './commands/trip.js';

/**
 * 彙整三邊 App 資料，組裝「小愛早安日報」Embed
 * 未設定暗號的模組會自動略過，不會導致整份日報失敗
 */
export async function buildDailyDigestPayload(env, now = new Date()) {
  const tw = getTaiwanNow(now);
  const fields = [];

  // 1. 旅程倒數 (twjp-map)
  if (env.TWJP_ACCESS_KEY) {
    try {
      const tripData = await fetchTripData(env);
      const s = summarizeTripData(tripData, now);
      if (s.upcoming.length > 0) {
        const lines = s.upcoming.slice(0, 3).map((cd) => {
          const dLabel = cd.daysLeft === 0 ? '🎉 **今天出發！**' : `倒數 **${cd.daysLeft} 天**`;
          return `${cd.icon || '✈️'} ${cd.title}（${cd.date}）— ${dLabel}`;
        });
        fields.push({ name: '🗺️ 旅程倒數', value: lines.join('\n'), inline: false });
      } else {
        fields.push({
          name: '🗺️ 台日制縣進度',
          value: `🇯🇵 日本 ${s.jpVisited}/${s.jpTotal} (${s.jpPct}%) ｜ 🇹🇼 台灣 ${s.twVisited}/${s.twTotal} (${s.twPct}%)`,
          inline: false
        });
      }
    } catch (err) {
      fields.push({ name: '🗺️ 旅程倒數', value: `讀取失敗：${err.message}`, inline: false });
    }
  }

  // 2. 機票達標低價 (flight)
  if (env.FLIGHT_ACCESS_KEY) {
    try {
      const flightData = await fetchFlightData(env);
      const deals = filterActiveSnapshots(flightData.snapshots, { belowOnly: true, now }).slice(0, 3);
      if (deals.length > 0) {
        const lines = deals.map((s) => {
          const dateRange = s.retDate ? `${s.depDate}→${s.retDate}` : s.depDate;
          return `🔥 **${s.origin}→${s.destName || s.dest}** ${fmtMoney(s.price)}（${dateRange}｜${s.airline || '多航司'}）`;
        });
        fields.push({ name: `✈️ 低於目標價快訊（共 ${deals.length} 筆精選）`, value: lines.join('\n'), inline: false });
      } else {
        fields.push({ name: '✈️ 日旅機票雷達', value: '目前沒有低於目標價的航班，小愛會繼續幫你盯緊雷達！', inline: false });
      }
    } catch (err) {
      fields.push({ name: '✈️ 日旅機票雷達', value: `讀取失敗：${err.message}`, inline: false });
    }
  }

  // 3. 信用卡近期繳款提醒 & 日圓匯率 (card)
  if (env.CARD_ACCESS_KEY) {
    try {
      const cardData = await fetchCardData(env);
      const dueSoon = (cardData.bankSchedules || [])
        .map((s) => {
          const d = Number(s.dueDay) || 0;
          if (!d) return null;
          const diff = d >= tw.day ? d - tw.day : (30 - tw.day + d);
          return { ...s, diff };
        })
        .filter((s) => s && s.diff <= 3);

      const cardLines = [];
      if (dueSoon.length > 0) {
        for (const s of dueSoon) {
          const when = s.diff === 0 ? '🔔 **今天扣款**' : `⚠️ 還有 ${s.diff} 天`;
          cardLines.push(`${when}｜**${s.bank}**（${s.schedule}）`);
        }
      } else {
        cardLines.push('✅ 近 3 天內無信用卡帳單扣款');
      }
      if (cardData.jpyRate) {
        cardLines.push(`💴 參考日圓匯率：1 台幣 ≈ **${cardData.jpyRate}** 日圓`);
      }
      fields.push({ name: '💳 帳務與日圓速報', value: cardLines.join('\n'), inline: false });
    } catch (err) {
      fields.push({ name: '💳 帳務速報', value: `讀取失敗：${err.message}`, inline: false });
    }
  }

  if (fields.length === 0) {
    fields.push({
      name: '⚙️ 尚未連結 App 暗號',
      value: '請至 Cloudflare Worker Secrets 設定 `CARD_ACCESS_KEY`、`FLIGHT_ACCESS_KEY` 或 `TWJP_ACCESS_KEY`，小愛就能幫你彙整每日情報囉！',
      inline: false
    });
  }

  return {
    embeds: [{
      color: COLORS.PINK,
      title: `☀️ 早安！小愛的每日情報 — ${tw.displayDate}`,
      description: '叮咚～電子幽靈訊號滿格！今天也要元氣滿滿喔，昕 ✨',
      fields,
      footer: {
        text: '輸入 /card、/flight、/trip 或 /xiaoai 隨時呼叫小愛',
        icon_url: cfg(env, 'XIAOAI_AVATAR_URL')
      }
    }],
    components: [
      actionRow([
        button({ label: '機票雷達', url: cfg(env, 'FLIGHT_APP_URL'), emoji: '✈️' }),
        button({ label: '刷哪張', url: cfg(env, 'CARD_APP_URL'), emoji: '💳' }),
        button({ label: '制縣地圖', url: cfg(env, 'TWJP_APP_URL'), emoji: '🗺️' })
      ])
    ]
  };
}

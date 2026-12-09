import { cfg, COLORS, fetchGasJson, fmtMoney, getTaiwanNow } from '../config.js';
import { actionRow, button, BUTTON_STYLE } from '../discord.js';

// 與 card/app.js 一致的口語同義詞對照表
export const SYNONYM_MAP = {
  '711': '7-11',
  '小七': '7-11',
  '7eleven': '7-11',
  '統一超商': '7-11',
  '星巴': '星巴克',
  'starbucks': '星巴克',
  '麥當當': '麥當勞',
  '老麥': '麥當勞',
  'mcd': '麥當勞',
  'kfc': '肯德基',
  '肯爺爺': '肯德基',
  'mos': '摩斯',
  'ubereats': 'Uber Eats',
  '熊貓': 'foodpanda',
  'panda': 'foodpanda',
  '西瓜卡': 'Suica',
  '全家': '實體感應',
  '萊爾富': '實體感應',
  '好市多': '一般實體',
  'costco': '一般實體',
  '中油': '加油',
  '買菜': '全聯',
  '保險': '保費',
  '抽卡': 'Google Play課金',
  '手遊': '手遊課金',
  '儲值': '遊戲儲值',
  'vpn': '日本VPN課金',
  '日幣課金': '日本VPN課金',
  '日區': '日區課金',
  'gpt': 'ChatGPT',
  'switch': 'Nintendo',
  'eshop': 'Nintendo',
  'thsr': '高鐵',
  'mrt': '捷運',
  '北捷': '台北捷運',
  '中捷': '台中捷運',
  'wg': 'World Gym',
  'worldgym': 'World Gym',
  '威秀': '威秀影城',
  '唐吉': '唐吉訶德',
  '驚安': '唐吉訶德',
  '無印': '無印良品',
  '優衣庫': 'UNIQLO',
  'uq': 'UNIQLO',
  '松本': '松本清',
  '大國': '大國藥妝',
  '蝦皮購物': '蝦皮',
  'pchome24': 'PChome',
  'coupang': '酷澎'
};

const FX_KEYWORDS = [
  'vpn', '日區', '日圓', '海外', '國外', '日本', '韓國', '美國', '歐洲', '泰國',
  'chatgpt', 'openai', 'claude', 'patreon', 'paypal', 'dmm', 'agoda', 'booking',
  'spotify', 'netflix', 'disney', 'youtube', 'steam', 'nintendo', 'google play'
];

export function expandQueryTokens(rawQuery) {
  const clean = String(rawQuery || '').trim().toLowerCase();
  if (!clean) return [];
  const rawTokens = clean.split(/[\s,，、/+]+/).filter(Boolean);
  const out = new Set(rawTokens);
  out.add(clean);
  for (const tk of rawTokens) {
    if (SYNONYM_MAP[tk]) {
      out.add(SYNONYM_MAP[tk].toLowerCase());
    }
  }
  if (SYNONYM_MAP[clean]) {
    out.add(SYNONYM_MAP[clean].toLowerCase());
  }
  return Array.from(out);
}

export function evaluateCardMatch(card, query) {
  const baseRate = Number(card.rateNum) || 0;
  if (!query) return { score: 1, effectiveRate: baseRate, hasOverride: false };

  const tokens = expandQueryTokens(query);
  const kwEntries = String(card.keywords || '')
    .split(/[,，、]/)
    .map((raw) => {
      const s = raw.trim();
      if (!s) return null;
      const atIdx = s.lastIndexOf('@');
      if (atIdx > 0) {
        const term = s.slice(0, atIdx).trim().toLowerCase();
        const r = parseFloat(s.slice(atIdx + 1));
        return { term, rate: Number.isNaN(r) ? null : r };
      }
      return { term: s.toLowerCase(), rate: null };
    })
    .filter(Boolean);

  let score = 0;
  const matchedRates = [];

  for (const tk of tokens) {
    let hitKw = false;
    for (const ent of kwEntries) {
      if (ent.term === tk || ent.term.includes(tk) || tk.includes(ent.term)) {
        score += ent.term === tk ? 14 : 10;
        hitKw = true;
        if (ent.rate !== null) matchedRates.push(ent.rate);
      }
    }
    if (!hitKw) {
      const hayCh = String(card.channels || '').toLowerCase();
      const hayGame = String(card.gamingRole || '').toLowerCase();
      const hayName = `${card.bank || ''} ${card.name || ''} ${card.notes || ''}`.toLowerCase();
      if (hayCh.includes(tk)) score += 8;
      else if (hayGame.includes(tk) && !hayGame.includes('非課金') && !hayGame.includes('非線上')) score += 7;
      else if (hayName.includes(tk)) score += 4;
    }
  }

  let effectiveRate = baseRate;
  let hasOverride = false;
  if (matchedRates.length > 0) {
    effectiveRate = Math.max(...matchedRates);
    hasOverride = effectiveRate !== baseRate;
  }

  return { score, effectiveRate, hasOverride };
}

export function rankCards(cards, query) {
  const active = (cards || []).filter((c) => !c.cardState || c.cardState === '使用中');
  const scored = active
    .map((card) => {
      const m = evaluateCardMatch(card, query);
      const isFull = (Number(card.cap) > 0 && Number(card.remaining) <= 0) ||
        String(card.quotaStatus || '').includes('已達上限');
      return { card, ...m, isFull };
    })
    .filter((item) => item.score > 0);

  scored.sort((a, b) => {
    if (a.isFull !== b.isFull) return a.isFull ? 1 : -1;
    if (b.effectiveRate !== a.effectiveRate) return b.effectiveRate - a.effectiveRate;
    if (b.score !== a.score) return b.score - a.score;
    return (Number(b.card.remaining) || 0) - (Number(a.card.remaining) || 0);
  });

  return scored;
}

export async function fetchCardData(env, { force = false } = {}) {
  const key = env.CARD_ACCESS_KEY;
  if (!key) {
    throw new Error('尚未設定 `CARD_ACCESS_KEY` Secret，小愛連不上你的刷卡試算表喔！');
  }
  const baseUrl = cfg(env, 'CARD_GAS_URL');
  const url = `${baseUrl}?action=init&key=${encodeURIComponent(key)}${force ? '&force=1' : ''}`;
  const data = await fetchGasJson(url, { cacheKey: 'card:init', force });
  if (!data || data.ok === false) {
    throw new Error(data?.error || '讀取刷卡資料失敗');
  }
  return data;
}

function buildButtons(env) {
  return [
    actionRow([
      button({ label: '日本刷卡排行', customId: 'card:jp', style: BUTTON_STYLE.PRIMARY, emoji: '🇯🇵' }),
      button({ label: '繳款日＆匯率', customId: 'card:due', style: BUTTON_STYLE.SECONDARY, emoji: '📅' }),
      button({ label: '開啟刷卡 App', url: cfg(env, 'CARD_APP_URL'), emoji: '🔗' })
    ])
  ];
}

export function buildCardSearchReply(data, { query = '', amount = 0, env = {} }) {
  const q = String(query || '').trim();
  const ranked = rankCards(data.cards, q);
  const top = ranked.slice(0, 3);
  const isFx = FX_KEYWORDS.some((kw) => q.toLowerCase().includes(kw));

  if (top.length === 0) {
    return {
      embeds: [{
        color: COLORS.GOLD,
        title: `💳 刷哪張快查：「${q || '全部'}」`,
        description: '小愛在關鍵字裡找不到完全符合的卡片～\n建議改查像是 `711`、`蝦皮`、`實體感應`、`LINE Pay`、`課金`、`日本` 或點下方按鈕看日本排行！',
        footer: { text: `資料同步：${data.syncedAt || data.sheetUpdatedAt || '即時'}`, icon_url: cfg(env, 'XIAOAI_AVATAR_URL') }
      }],
      components: buildButtons(env)
    };
  }

  const medals = ['🥇 首選推薦', '🥈 次選備案', '🥉 第三順位'];
  const fields = top.map((item, idx) => {
    const c = item.card;
    const cap = Number(c.cap) || 0;
    const rem = Number(c.remaining) || 0;
    const rateLabel = item.hasOverride ? `${item.effectiveRate}%（本通路加碼）` : (c.rateText || `${item.effectiveRate}%`);
    const quotaText = item.isFull
      ? '⚠️ **本月額度已滿**'
      : (cap > 0 ? `參考剩餘 **${fmtMoney(rem)}** / 上限 ${fmtMoney(cap)}` : '無特別上限');

    let estLine = '';
    if (amount > 0) {
      const gross = Math.round(amount * (item.effectiveRate / 100));
      const net = isFx ? Math.round(amount * ((item.effectiveRate - 1.5) / 100)) : gross;
      estLine = `\n💰 刷 ${fmtMoney(amount)} 預估回饋：**${fmtMoney(net)}**${isFx ? '（已扣 1.5% 海外手續費）' : ''}`;
    }

    return {
      name: `${medals[idx]}｜${c.name}`,
      value: `✨ 回饋：**${rateLabel}**\n📊 ${quotaText}${estLine}${c.notes ? `\n📝 ${c.notes.slice(0, 90)}` : ''}`,
      inline: false
    };
  });

  // 拆刷建議
  let splitNotice = '';
  if (amount > 0 && top.length >= 2 && !top[0].isFull) {
    const first = top[0];
    const second = top[1];
    const rem1 = Number(first.card.remaining) || 0;
    const cap1 = Number(first.card.cap) || 0;
    const limit = rem1 > 0 && rem1 < cap1 ? rem1 : cap1;
    if (limit > 0 && amount > limit) {
      const part2 = amount - limit;
      splitNotice = `\n\n✂️ **小愛拆刷建議**：先用 **${first.card.name}** 刷 ${fmtMoney(limit)}，剩下 **${fmtMoney(part2)}** 改刷 **${second.card.name}** 才不會爆上限喔！`;
    }
  }

  return {
    embeds: [{
      color: COLORS.PINK,
      title: `💳 刷哪張快查：「${q || '主力卡總覽'}」${amount > 0 ? `（${fmtMoney(amount)}）` : ''}`,
      description: `叮咚～小愛幫你算好了！${isFx ? '\n🌏 *偵測到海外／外幣通路，別忘了留意 1.5% 國外交易手續費喔～*' : ''}${splitNotice}`,
      fields,
      footer: {
        text: `日圓參考匯率 ${data.jpyRate || '-'} ｜ 同步：${data.syncedAt || data.sheetUpdatedAt || '即時'}`,
        icon_url: cfg(env, 'XIAOAI_AVATAR_URL')
      }
    }],
    components: buildButtons(env)
  };
}

export function buildJapanCardsReply(data, env = {}) {
  const list = (data.japanCards || []).filter((c) => !c.cardState || c.cardState === '使用中').slice(0, 7);
  const lines = list.map((c) => {
    const capStr = c.capJpy ? `上限約 ¥${Number(c.capJpy).toLocaleString('en-US')} (${fmtMoney(c.capTwd)})` : '';
    return `**${c.rank}. ${c.name}** — ${c.rateText}\n　└ ${c.netText || ''}${capStr ? `｜${capStr}` : ''}`;
  });

  return {
    embeds: [{
      color: COLORS.CYAN,
      title: '🇯🇵 日本旅遊刷卡推薦順位',
      description: lines.length ? lines.join('\n') : '目前試算表還沒有日本卡排行資料。',
      footer: {
        text: `參考匯率：1 台幣 ≈ ${data.jpyRate || '-'} 日圓 ｜ 日圓現金庫存：¥${Number(data.jpyCash || 0).toLocaleString('en-US')}`,
        icon_url: cfg(env, 'XIAOAI_AVATAR_URL')
      }
    }],
    components: buildButtons(env)
  };
}

export function buildDueScheduleReply(data, env = {}, now = new Date()) {
  const tw = getTaiwanNow(now);
  const schedules = data.bankSchedules || [];
  const lines = schedules.map((s) => {
    const d = Number(s.dueDay) || 0;
    let badge = '';
    if (d > 0) {
      const diff = d >= tw.day ? d - tw.day : (30 - tw.day + d);
      if (diff === 0) badge = ' 🔔 **就是今天！**';
      else if (diff <= 3) badge = ` ⚠️ 還有 ${diff} 天`;
    }
    return `• **${s.bank}**：${s.schedule}${badge}`;
  });

  const monthlySub = (data.subscriptions || [])
    .filter((s) => !s.isAnnual)
    .reduce((sum, s) => sum + (Number(s.monthlyEst) || 0), 0);

  return {
    embeds: [{
      color: COLORS.PURPLE,
      title: '📅 信用卡扣款日 & 固定支出總覽',
      description: lines.length ? lines.join('\n') : '試算表尚未設定繳款時程。',
      fields: [
        { name: '🔁 每月固定扣款／分期估算', value: `約 **${fmtMoney(monthlySub)}** / 月`, inline: true },
        { name: '💴 日圓參考匯率', value: `**${data.jpyRate || '-'}**（庫存 ¥${Number(data.jpyCash || 0).toLocaleString('en-US')}）`, inline: true }
      ],
      footer: {
        text: `今天台灣時間：${tw.displayDate}`,
        icon_url: cfg(env, 'XIAOAI_AVATAR_URL')
      }
    }],
    components: buildButtons(env)
  };
}

export async function handleCardCommand({ query, amount, mode, env }) {
  const data = await fetchCardData(env);
  if (mode === 'jp') return buildJapanCardsReply(data, env);
  if (mode === 'due') return buildDueScheduleReply(data, env);
  return buildCardSearchReply(data, { query, amount, env });
}

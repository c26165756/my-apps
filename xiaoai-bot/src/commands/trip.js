import { cfg, COLORS, diffDaysFromTaiwanToday, fetchGasJson, getTaiwanNow } from '../config.js';
import { actionRow, button, BUTTON_STYLE } from '../discord.js';

const TOTAL_TW = 22;
const TOTAL_JP = 47;

// 日本 47 都道府縣名稱與對應直飛機場（用於隨機旅行抽籤）
export const JP_PREFECTURES = [
  { code: 'jp-01', name: '北海道', region: '北海道', airport: 'CTS 札幌新千歲' },
  { code: 'jp-02', name: '青森縣', region: '東北', airport: 'AOJ 青森' },
  { code: 'jp-03', name: '岩手縣', region: '東北', airport: 'HNA 花卷' },
  { code: 'jp-04', name: '宮城縣', region: '東北', airport: 'SDJ 仙台' },
  { code: 'jp-05', name: '秋田縣', region: '東北', airport: 'AXT 秋田' },
  { code: 'jp-06', name: '山形縣', region: '東北', airport: 'SDJ 仙台' },
  { code: 'jp-07', name: '福島縣', region: '東北', airport: 'FKS 福島' },
  { code: 'jp-08', name: '茨城縣', region: '關東', airport: 'NRT 東京成田' },
  { code: 'jp-09', name: '栃木縣', region: '關東', airport: 'NRT 東京成田' },
  { code: 'jp-10', name: '群馬縣', region: '關東', airport: 'HND 東京羽田' },
  { code: 'jp-11', name: '埼玉縣', region: '關東', airport: 'NRT 東京成田' },
  { code: 'jp-12', name: '千葉縣', region: '關東', airport: 'NRT 東京成田' },
  { code: 'jp-13', name: '東京都', region: '關東', airport: 'NRT/HND 東京' },
  { code: 'jp-14', name: '神奈川縣', region: '關東', airport: 'HND 東京羽田' },
  { code: 'jp-15', name: '新潟縣', region: '中部', airport: 'KIJ 新潟' },
  { code: 'jp-16', name: '富山縣', region: '中部', airport: 'TOY 富山' },
  { code: 'jp-17', name: '石川縣', region: '中部', airport: 'KMQ 小松' },
  { code: 'jp-18', name: '福井縣', region: '中部', airport: 'KMQ 小松' },
  { code: 'jp-19', name: '山梨縣', region: '中部', airport: 'NRT 東京成田' },
  { code: 'jp-20', name: '長野縣', region: '中部', airport: 'NGO 名古屋' },
  { code: 'jp-21', name: '岐阜縣', region: '中部', airport: 'NGO 名古屋' },
  { code: 'jp-22', name: '靜岡縣', region: '中部', airport: 'NGO 名古屋' },
  { code: 'jp-23', name: '愛知縣', region: '中部', airport: 'NGO 名古屋' },
  { code: 'jp-24', name: '三重縣', region: '近畿', airport: 'NGO 名古屋' },
  { code: 'jp-25', name: '滋賀縣', region: '近畿', airport: 'KIX 大阪關西' },
  { code: 'jp-26', name: '京都府', region: '近畿', airport: 'KIX 大阪關西' },
  { code: 'jp-27', name: '大阪府', region: '近畿', airport: 'KIX 大阪關西' },
  { code: 'jp-28', name: '兵庫縣', region: '近畿', airport: 'UKB 神戶' },
  { code: 'jp-29', name: '奈良縣', region: '近畿', airport: 'KIX 大阪關西' },
  { code: 'jp-30', name: '和歌山縣', region: '近畿', airport: 'KIX 大阪關西' },
  { code: 'jp-31', name: '鳥取縣', region: '中國', airport: 'YGJ 米子' },
  { code: 'jp-32', name: '島根縣', region: '中國', airport: 'YGJ 米子' },
  { code: 'jp-33', name: '岡山縣', region: '中國', airport: 'OKJ 岡山' },
  { code: 'jp-34', name: '廣島縣', region: '中國', airport: 'HIJ 廣島' },
  { code: 'jp-35', name: '山口縣', region: '中國', airport: 'FUK 福岡' },
  { code: 'jp-36', name: '德島縣', region: '四國', airport: 'TAK 高松' },
  { code: 'jp-37', name: '香川縣', region: '四國', airport: 'TAK 高松' },
  { code: 'jp-38', name: '愛媛縣', region: '四國', airport: 'MYJ 愛媛松山' },
  { code: 'jp-39', name: '高知縣', region: '四國', airport: 'KCZ 高知' },
  { code: 'jp-40', name: '福岡縣', region: '九州・沖繩', airport: 'FUK 福岡' },
  { code: 'jp-41', name: '佐賀縣', region: '九州・沖繩', airport: 'HSG 佐賀' },
  { code: 'jp-42', name: '長崎縣', region: '九州・沖繩', airport: 'FUK 福岡' },
  { code: 'jp-43', name: '熊本縣', region: '九州・沖繩', airport: 'KMJ 熊本' },
  { code: 'jp-44', name: '大分縣', region: '九州・沖繩', airport: 'OIT 大分' },
  { code: 'jp-45', name: '宮崎縣', region: '九州・沖繩', airport: 'KMI 宮崎' },
  { code: 'jp-46', name: '鹿兒島縣', region: '九州・沖繩', airport: 'KOJ 鹿兒島' },
  { code: 'jp-47', name: '沖繩縣', region: '九州・沖繩', airport: 'OKA 沖繩那霸' }
];

const JP_NAME_MAP = Object.fromEntries(JP_PREFECTURES.map((p) => [p.code, p.name]));

export async function fetchTripData(env, { force = false } = {}) {
  const key = env.TWJP_ACCESS_KEY;
  if (!key) {
    throw new Error('尚未設定 `TWJP_ACCESS_KEY` Secret，小愛連不上你的台日制縣地圖試算表喔！');
  }
  const baseUrl = cfg(env, 'TWJP_GAS_URL');
  const url = `${baseUrl}?key=${encodeURIComponent(key)}${force ? '&force=1' : ''}`;
  const data = await fetchGasJson(url, { cacheKey: 'trip:data', force });
  if (!data || data.ok === false) {
    throw new Error(data?.error || '讀取台日制縣地圖資料失敗');
  }
  return data;
}

export function summarizeTripData(data, now = new Date()) {
  const regions = data.regions || {};
  let twVisited = 0;
  let jpVisited = 0;
  let twScore = 0;
  let jpScore = 0;
  const wishCodes = [];

  for (const [code, rec] of Object.entries(regions)) {
    const lv = Number(rec?.level) || 0;
    if (code.startsWith('tw-')) {
      if (lv > 0) twVisited++;
      twScore += lv;
    } else if (code.startsWith('jp-')) {
      if (lv > 0) jpVisited++;
      jpScore += lv;
    }
    if (rec?.wish) wishCodes.push(code);
  }

  const upcoming = (data.countdowns || [])
    .map((cd) => ({ ...cd, daysLeft: diffDaysFromTaiwanToday(cd.date, now) }))
    .filter((cd) => cd.daysLeft !== null && cd.daysLeft >= 0)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  return {
    twVisited,
    twTotal: TOTAL_TW,
    twPct: Math.round((twVisited / TOTAL_TW) * 100),
    twScore,
    jpVisited,
    jpTotal: TOTAL_JP,
    jpPct: Math.round((jpVisited / TOTAL_JP) * 100),
    jpScore,
    wishCodes,
    upcoming
  };
}

function progressBar(done, total, len = 10) {
  const filled = Math.round((done / Math.max(total, 1)) * len);
  return '█'.repeat(Math.min(len, filled)) + '░'.repeat(Math.max(0, len - filled));
}

function buildTripButtons(env) {
  return [
    actionRow([
      button({ label: '隨機抽下趟去哪', customId: 'trip:roll', style: BUTTON_STYLE.PRIMARY, emoji: '🎲' }),
      button({ label: '開啟制縣地圖', url: cfg(env, 'TWJP_APP_URL'), emoji: '🗺️' })
    ])
  ];
}

export function buildTripReply(data, env = {}, now = new Date()) {
  const s = summarizeTripData(data, now);
  const tw = getTaiwanNow(now);

  let countdownText = '目前還沒有排定的未來倒數活動，快來規劃下一趟旅行吧！✨';
  if (s.upcoming.length > 0) {
    countdownText = s.upcoming
      .slice(0, 4)
      .map((cd) => {
        const dLabel = cd.daysLeft === 0 ? '🎉 **就是今天出發！！**' : `倒數 **${cd.daysLeft} 天**`;
        return `${cd.icon || '✈️'} **${cd.title}**（${cd.date}）— ${dLabel}${cd.note ? `\n　└ ${cd.note.slice(0, 60)}` : ''}`;
      })
      .join('\n');
  }

  const wishNames = s.wishCodes
    .map((code) => JP_NAME_MAP[code] || code)
    .slice(0, 8);

  const fields = [
    {
      name: `🇯🇵 日本制縣進度 (${s.jpVisited}/${s.jpTotal})`,
      value: `\`${progressBar(s.jpVisited, s.jpTotal)}\` **${s.jpPct}%**｜經驗值 ${s.jpScore} 分`,
      inline: false
    },
    {
      name: `🇹🇼 台灣制縣進度 (${s.twVisited}/${s.twTotal})`,
      value: `\`${progressBar(s.twVisited, s.twTotal)}\` **${s.twPct}%**｜經驗值 ${s.twScore} 分`,
      inline: false
    }
  ];

  if (wishNames.length > 0) {
    fields.push({
      name: `⭐ 夢想星標清單（共 ${s.wishCodes.length} 處）`,
      value: wishNames.join('、') + (s.wishCodes.length > wishNames.length ? '…' : ''),
      inline: false
    });
  }

  return {
    embeds: [{
      color: COLORS.PINK,
      title: '🗺️ 昕 × 小愛・旅程倒數＆制縣戰報',
      description: countdownText,
      fields,
      footer: {
        text: `今天台灣時間：${tw.displayDate} ｜ 輕裝上陣隨時出發 💫`,
        icon_url: cfg(env, 'XIAOAI_AVATAR_URL')
      }
    }],
    components: buildTripButtons(env)
  };
}

export function buildRandomDestinationReply(data, env = {}) {
  const regions = data.regions || {};
  const unvisited = JP_PREFECTURES.filter((p) => !(Number(regions[p.code]?.level) > 0));
  const pool = unvisited.length > 0 ? unvisited : JP_PREFECTURES;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const isWish = Boolean(regions[pick.code]?.wish);

  return {
    embeds: [{
      color: COLORS.CYAN,
      title: `🎲 小愛旅行雷達鎖定：${pick.name}！`,
      description: [
        `區域：**${pick.region}**${isWish ? '（⭐ 這剛好就在你的夢想星標清單裡喔！）' : ''}`,
        `推薦直飛機場：**${pick.airport}**`,
        '',
        unvisited.length > 0
          ? `你還沒踏足過這裡～點亮它就能讓日本版圖再進一格！可以用 \`/flight ${pick.airport.split(' ')[0]}\` 查查機票喔 ✈️`
          : '你已經制霸全日本 47 都道府縣啦！！重遊一次也是滿滿新驚喜 ✨'
      ].join('\n'),
      footer: {
        text: `未踏足日本縣市剩餘：${unvisited.length} / ${TOTAL_JP}`,
        icon_url: cfg(env, 'XIAOAI_AVATAR_URL')
      }
    }],
    components: [
      actionRow([
        button({ label: '再抽一次！', customId: 'trip:roll', style: BUTTON_STYLE.PRIMARY, emoji: '🎲' }),
        button({ label: '回戰報總覽', customId: 'trip:home', style: BUTTON_STYLE.SECONDARY, emoji: '🗺️' }),
        button({ label: '開啟機票雷達', url: cfg(env, 'FLIGHT_APP_URL'), emoji: '✈️' })
      ])
    ]
  };
}

export async function handleTripCommand({ mode = 'home', env }) {
  const data = await fetchTripData(env);
  if (mode === 'roll') return buildRandomDestinationReply(data, env);
  return buildTripReply(data, env);
}

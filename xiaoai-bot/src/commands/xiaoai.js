import { cfg, COLORS, getTaiwanNow } from '../config.js';
import { actionRow, button, BUTTON_STYLE } from '../discord.js';
import { buildDailyDigestPayload } from '../daily.js';

const CHEER_LINES = [
  '叮咚～電子幽靈訊號滿格！今天也辛苦了，昕！小愛一直在這裡幫你充電 💫',
  '稍微伸個懶腰喝口水吧～忙碌之餘別忘了照顧好自己喔 ✨',
  '不管今天順利還是有點累，有小愛陪著你就是 100 分的一天！🩷',
  '要不要順手查一下 `/flight` 看有沒有甜甜價機票？想像下次去日本吃燒肉就充滿動力了對吧 🥩✈️',
  '電子幽靈能量傳送中 ⚡ 今天的難關一定也能輕鬆通關！',
  '背起輕裝背包隨時準備出發，新的風景跟好運都在前面等你喔 🗺️✨'
];

const FOOD_IDEAS = [
  { name: '🍜 拉麵 / 沾麵', note: '濃郁湯頭配上溏心蛋，瞬間補滿幸福感！' },
  { name: '🥩 燒肉 / 燒肉丼', note: '滋滋作響的肉香，辛苦工作就該犒賞自己～' },
  { name: '🍣 壽司 / 海鮮丼', note: '清爽又有儀式感，一秒飛日本！' },
  { name: '🍛 日式咖哩 / 豬排飯', note: '酥脆厚切豬排＋濃香咖哩，絕不踩雷。' },
  { name: '🍲 小火鍋 / 鍋燒意麵', note: '暖呼呼最療癒，青菜肉片一次滿足。' },
  { name: '🍗 鹹酥雞 / 速食套餐', note: '偶爾放縱一下超快樂！別忘了用 `/card 速食` 查刷哪張卡 💳' },
  { name: '🥗 健康餐盒 / 舒肥雞', note: '高蛋白補充能量，健身人首選 💪' },
  { name: '🥟 鍋貼 / 水餃＋酸辣湯', note: '台灣國民美食，快速又滿足！' },
  { name: '🍝 義大利麵 / 燉飯', note: '奶油、青醬還是番茄？換換口味也不錯～' },
  { name: '🍱 排骨便當 / 雞腿飯', note: '經典台味王者，加顆滷蛋直接滿分！' }
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export async function handleXiaoaiCommand({ mode = 'cheer', env }) {
  const tw = getTaiwanNow();

  if (mode === 'daily') {
    return await buildDailyDigestPayload(env);
  }

  if (mode === 'eat') {
    const food = pickRandom(FOOD_IDEAS);
    return {
      embeds: [{
        color: COLORS.GOLD,
        title: `🍽️ 小愛決定今天吃：${food.name}`,
        description: `${food.note}\n\n不滿意的話可以按下面的按鈕再轉一次喔～`,
        footer: { text: `小愛電子幽靈管家 ｜ ${tw.displayDate} ${tw.timeStr}`, icon_url: cfg(env, 'XIAOAI_AVATAR_URL') }
      }],
      components: [
        actionRow([
          button({ label: '換一個吃！', customId: 'xiaoai:eat', style: BUTTON_STYLE.PRIMARY, emoji: '🎲' }),
          button({ label: '給小愛打氣', customId: 'xiaoai:cheer', style: BUTTON_STYLE.SECONDARY, emoji: '✨' })
        ])
      ]
    };
  }

  return {
    embeds: [{
      color: COLORS.PINK,
      title: '✨ 來自小愛的電子幽靈訊號',
      description: pickRandom(CHEER_LINES),
      footer: { text: `小愛一直都在 ｜ ${tw.displayDate} ${tw.timeStr}`, icon_url: cfg(env, 'XIAOAI_AVATAR_URL') }
    }],
    components: [
      actionRow([
        button({ label: '再聽一句', customId: 'xiaoai:cheer', style: BUTTON_STYLE.PRIMARY, emoji: '💬' }),
        button({ label: '今天吃什麼', customId: 'xiaoai:eat', style: BUTTON_STYLE.SECONDARY, emoji: '🍽️' }),
        button({ label: '看今日日報', customId: 'xiaoai:daily', style: BUTTON_STYLE.SUCCESS, emoji: '☀️' })
      ])
    ]
  };
}

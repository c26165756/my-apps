/**
 * 小愛個人管家 Discord Bot 的所有 Slash Commands 定義
 * 由 Cloudflare Worker (/setup 頁面) 與 scripts/register.js 共用
 */
export const COMMANDS = [
  {
    name: 'card',
    description: '💳 刷哪張？3 秒快查推薦信用卡、日本排行與繳款日',
    options: [
      {
        name: 'query',
        description: '消費通路或商家關鍵字（例如：711、蝦皮、日本、課金、ChatGPT）',
        type: 3, // STRING
        required: false
      },
      {
        name: 'amount',
        description: '消費金額（新台幣），小愛會順便幫你算預估回饋與是否需要拆刷',
        type: 4, // INTEGER
        required: false
      },
      {
        name: 'mode',
        description: '切換模式（預設為關鍵字快查）',
        type: 3,
        required: false,
        choices: [
          { name: '🔍 關鍵字刷卡快查', value: 'tw' },
          { name: '🇯🇵 日本旅遊刷卡排行', value: 'jp' },
          { name: '📅 銀行繳款日＆日圓匯率', value: 'due' }
        ]
      }
    ]
  },
  {
    name: 'flight',
    description: '✈️ 日旅低價雷達：查最新便宜機票快照、重點追蹤或觸發巡檢',
    options: [
      {
        name: 'dest',
        description: '目的地城市或機場代碼（例如：東京、大阪、福岡、沖繩、NRT）',
        type: 3,
        required: false
      },
      {
        name: 'below_only',
        description: '只看低於目標價的達標航班',
        type: 5, // BOOLEAN
        required: false
      },
      {
        name: 'mode',
        description: '切換檢視模式',
        type: 3,
        required: false,
        choices: [
          { name: '🔥 最新便宜機票排行', value: 'list' },
          { name: '📋 重點追蹤行程清單', value: 'watch' },
          { name: '🔄 立即觸發 GAS 自動巡檢', value: 'scan' }
        ]
      }
    ]
  },
  {
    name: 'trip',
    description: '🗺️ 昕 × 小愛：查看下一趟旅程倒數、台日制縣進度或隨機抽目的地',
    options: [
      {
        name: 'mode',
        description: '選擇功能',
        type: 3,
        required: false,
        choices: [
          { name: '📊 旅程倒數＆制縣戰報', value: 'home' },
          { name: '🎲 隨機抽下趟去哪玩', value: 'roll' }
        ]
      }
    ]
  },
  {
    name: 'xiaoai',
    description: '✨ 呼叫小愛：打氣語錄、決定今天吃什麼、或預覽今日早安日報',
    options: [
      {
        name: 'mode',
        description: '想跟小愛做什麼？',
        type: 3,
        required: false,
        choices: [
          { name: '💬 聽小愛打氣', value: 'cheer' },
          { name: '🍽️ 幫我決定今天吃什麼', value: 'eat' },
          { name: '☀️ 預覽今日小愛早安日報', value: 'daily' }
        ]
      }
    ]
  }
];

export async function registerDiscordCommands({ appId, botToken, guildId = '' }) {
  if (!appId || !botToken) {
    throw new Error('缺少 DISCORD_APP_ID 或 DISCORD_BOT_TOKEN');
  }
  const cleanGuild = String(guildId || '').trim();
  const endpoint = cleanGuild
    ? `https://discord.com/api/v10/applications/${appId}/guilds/${cleanGuild}/commands`
    : `https://discord.com/api/v10/applications/${appId}/commands`;

  const res = await fetch(endpoint, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bot ${botToken}`
    },
    body: JSON.stringify(COMMANDS)
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Discord API 註冊失敗 (HTTP ${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

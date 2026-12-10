import { ApplicationCommandOptionType } from 'discord.js';

/**
 * 小愛點歌機 — 全中文 Discord 斜線指令定義
 * 符合 Discord Unicode 指令命名規範（繁體中文無空白，全平台皆可直接使用）
 */
export const MUSIC_COMMANDS = [
  {
    name: '點歌',
    description: '🎵 點播歌曲或歌單（支援 YouTube、Spotify、B站 或直接輸入歌名）',
    options: [
      {
        name: '歌曲',
        description: '貼上網址（YT / Spotify / B站）或直接打歌名／歌手',
        type: ApplicationCommandOptionType.String,
        required: true
      }
    ]
  },
  {
    name: '搜尋',
    description: '🔍 搜尋歌曲並從 5 個候選版本中挑選播放（避免點錯翻唱或版本）',
    options: [
      {
        name: '關鍵字',
        description: '想找的歌名或歌手',
        type: ApplicationCommandOptionType.String,
        required: true
      }
    ]
  },
  {
    name: '歌單',
    description: '📋 查看目前正在播放與待播歌單',
    options: [
      {
        name: '頁數',
        description: '查看第幾頁（每頁 10 首）',
        type: ApplicationCommandOptionType.Integer,
        required: false,
        min_value: 1
      }
    ]
  },
  {
    name: '跳過',
    description: '⏭️ 跳過目前正在播放的歌曲'
  },
  {
    name: '暫停',
    description: '⏯️ 暫停或繼續播放目前歌曲'
  },
  {
    name: '循環',
    description: '🔁 設定循環播放模式（關閉／單曲循環／歌單循環）',
    options: [
      {
        name: '模式',
        description: '選擇循環模式',
        type: ApplicationCommandOptionType.String,
        required: true,
        choices: [
          { name: '❌ 關閉循環', value: 'off' },
          { name: '🔂 單曲循環', value: 'track' },
          { name: '🔁 整個歌單循環', value: 'queue' }
        ]
      }
    ]
  },
  {
    name: '自動接歌',
    description: '🤖 開關「自動接歌電台」（歌單播完時自動接 YouTube 相關推薦歌）',
    options: [
      {
        name: '狀態',
        description: '開啟或關閉（留空則自動切換）',
        type: ApplicationCommandOptionType.String,
        required: false,
        choices: [
          { name: '✅ 開啟自動接歌', value: 'on' },
          { name: '⛔ 關閉自動接歌', value: 'off' }
        ]
      }
    ]
  },
  {
    name: '音量',
    description: '🔊 調整小愛播放音量（0 ~ 150%，預設 80%）',
    options: [
      {
        name: '數值',
        description: '輸入 0 到 150 之間的整數',
        type: ApplicationCommandOptionType.Integer,
        required: true,
        min_value: 0,
        max_value: 150
      }
    ]
  },
  {
    name: '移除',
    description: '🗑️ 移除待播歌單中指定編號的歌曲',
    options: [
      {
        name: '編號',
        description: '請輸入 /歌單 裡看到的待播編號（1 以上）',
        type: ApplicationCommandOptionType.Integer,
        required: true,
        min_value: 1
      }
    ]
  },
  {
    name: '離開',
    description: '⏹️ 停止播放、清空歌單並讓小愛離開語音頻道'
  },
  {
    name: '進房語音',
    description: '🩷 開關小愛進入語音頻道時播放日文打招呼語音的彩蛋',
    options: [
      {
        name: '狀態',
        description: '開啟或關閉（留空則自動切換，各伺服器獨立記憶）',
        type: ApplicationCommandOptionType.String,
        required: false,
        choices: [
          { name: '🩷 開啟進房打招呼語音', value: 'on' },
          { name: '🔇 關閉（安靜進房直接播歌）', value: 'off' }
        ]
      }
    ]
  }
];

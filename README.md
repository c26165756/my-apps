# my-apps

個人與工作用的輕量 Web / PWA 與自動化小工具集合，透過 GitHub Pages 託管於 `https://c26165756.github.io/my-apps/`。

## ✨ 小愛空間（XiaoAi Web Suite）

> 網頁端可從統一入口 **`xiaoai-hub/`** 單頁切換所有小愛工具；各獨立網址維持不變，並全面支援 **`?embed=app`** 供 Android 桌寵（`c26165756/xiaoai-desktop-pet-android`）WebView 內嵌使用。詳見 [`xiaoai-hub/README.md`](./xiaoai-hub/README.md)。

| 資料夾 | 名稱 | 說明 |
|---|---|---|
| [`xiaoai-hub/`](./xiaoai-hub/) | **小愛空間 · 整合總控台** | 單一入口總控台（分頁快取不重載）＋共用 `embed.js` / `embed.css` |
| [`xiaoai/`](./xiaoai/) | **小愛的電子幽靈秘密基地** | 倒數、雲端便籤、打包／口袋清單、日旅速算／速查卡／點餐卡、小愛記憶與每週 AI 語錄＋共用素材 |
| [`twjp-map/`](./twjp-map/) | **昕 × 小愛・台日制縣地圖** | 日本 47 都道府縣＋台灣 22 縣市足跡、成就牆與星標 |
| [`flight/`](./flight/) | **日旅低價雷達 · 機票速查** | 台灣直飛日本 31 機場票價監控、即時查價與連假攻略 |
| [`card/`](./card/) | **刷哪張？3 秒快查** | 台灣／日本消費刷卡推薦、拆刷、帳務結算與智慧記帳 |
| [`gym/`](./gym/) | **健身戰情室 v2** | 本週課表、61 項器材多條件篩選快查、體重趨勢與桌寵連動休息計時器 |
| [`uma-cm/`](./uma-cm/) | **特雷森大賽備戰台** | 繁中服賽馬娘 CM／LoH 三層自動技能推薦、95 張主流 SSR 卡庫、pt 預算試算與 GAS 試算表雙向同步 |

## 🤖 小愛 Discord Bots（獨立維護）

| 資料夾 | 名稱 | 運行環境 |
|---|---|---|
| [`xiaoai-bot/`](./xiaoai-bot/) | **小愛個人管家 Discord Bot** | Cloudflare Workers（24H 雲端） |
| [`xiaoai-music/`](./xiaoai-music/) | **小愛點歌機 Discord 音樂機器人** | Windows 本機（Node.js + yt-dlp + FFmpeg） |

## 🧩 其他個人工具

- [`nature-atelier/`](./nature-atelier/) — 內恰的收藏室（Firebase 雲端圖庫＋全模型 Gemini AI 標籤分類＋純圖牆＋純欣賞縮放輪播）

## 🏭 廠務／工作系統

- [`calibration/`](./calibration/) — P-006 量規儀器校正管理系統
- [`receiving-v2/`](./receiving-v2/) — 進料驗收 V2（含舊版 `receiving/`、`receiving-prep/`、`receiving-qc/`）
- [`factory/`](./factory/) — 廠內工作記事與交接系統
- [`brix/`](./brix/) — 每日糖鹽度快記
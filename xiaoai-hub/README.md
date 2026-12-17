# ✨ 小愛空間 · 整合總控台（XiaoAi Hub）

單一網頁入口整合四個小愛相關網站，並將四個網頁改造成**可直接內嵌於 Android 桌寵（`c26165756/xiaoai-desktop-pet-android`）的內建功能模組**。

## 🌐 網址一覽（既有網址全數保留不變）

| 模組 | 網址 | 在桌寵中的定位 |
|---|---|---|
| **小愛空間（Live2D 整合總控台）** | `https://c26165756.github.io/my-apps/xiaoai-hub/` | 電腦／手機瀏覽器單一入口（內建 **🐾 小愛 Live2D 主頁**、桌寵雲端狀態同步、星海／夕陽全模組連動、支援 `Alt+1~5` 與分頁快取） |
| **小愛日常基地** | `https://c26165756.github.io/my-apps/xiaoai/` | 倒數（含已達成回憶）、雲端便籤、打包與口袋清單、日旅速算／速查卡／點餐卡／測驗、小愛記憶與每週 AI 語錄 |
| **台日制縣地圖** | `https://c26165756.github.io/my-apps/twjp-map/` | 日本 47 都道府縣＋台灣 22 縣市足跡、成就牆與星標 |
| **日旅低價雷達** | `https://c26165756.github.io/my-apps/flight/` | 31 機場低價快照、即時查價與連假攻略 |
| **刷哪張？3 秒快查** | `https://c26165756.github.io/my-apps/card/` | 台灣／日本信用卡回饋快查與帳務訂閱 |

### 總控台深連結（Deep-Link）
- 指定開啟模組：`xiaoai-hub/?app=home`（可選 `home` / `xiaoai` / `twjp-map` / `flight` / `card`）
- 指定場景配色：`xiaoai-hub/?app=home&scene=sunset`（或 `observatory`）
- 附帶子頁面參數：`xiaoai-hub/?app=flight&dest=NRT&tab=live`

---

## 📱 Android 桌寵 WebView 內嵌規格（`?embed=app&scene=...`）

當 `c26165756/xiaoai-desktop-pet-android` 使用 Android WebView 載入四個功能頁時，會自動帶入 `?embed=app` 與當前桌寵場景 `?scene=sunset` 或 `?scene=observatory`：

```text
https://c26165756.github.io/my-apps/xiaoai/?embed=app&scene=observatory
https://c26165756.github.io/my-apps/twjp-map/?embed=app&scene=observatory
https://c26165756.github.io/my-apps/flight/?embed=app&scene=observatory
https://c26165756.github.io/my-apps/card/?embed=app&scene=observatory
```

### 啟用 `?embed=app` 與 Base v2.1 後的整合調整
1. **基地瘦身與精準分工（4 分頁極簡資料中樞）**：
   - `xiaoai/` 移除番茄鐘、白噪音、傳送門、週期打卡（改由 Gemini 定期提醒）、大廳重複簡報與網頁浮動桌寵，專注於四大高頻工具：
     - **📋 日常**：重要倒數（含已達成回憶收摺）＋ **📌 雲端隨手便籤／跨裝置剪貼簿**（置頂、一鍵複製、網址直開）。
     - **🎒 清單**：可重置出行打包清單 ＋ 口袋清單（想吃／想買／待看／靈感、一鍵清除已完成）。
     - **🇯🇵 日旅**：**💴 日旅速算卡**（日幣↔台幣雙向換算、即時匯率、免稅 10% 與 ¥5,500 門檻、鞋號／服飾／氣溫穿衣速查）、**🪪 旅日／常用速查小卡**（飯店地址／航班會員、一鍵放大出示給司機櫃檯看）、**🗣️ 日旅點餐結帳卡**、**🔤 五十音與日旅單字速刷**。
     - **🧠 大腦**：小愛長期記憶庫 ＋ 桌寵雲端語錄 ＋ **每週 Gemini 整理指令複製** ＆ JSON 同步包匯入。
   - 在 `?embed=app` 下會自動隱藏底部網頁導覽列與重複抬頭列（統一由 Android 桌寵底部 5 鍵與頂部 Host 列負責）。
   - `twjp-map/` 保留右下角像素小愛對話元件原樣不動，隱藏重複的 PWA 安裝教學。
   - **重要**：`xiaoai/` 根目錄既有的 `.png` 與 `.ogg` 語音／立繪檔案全數保留，供 `twjp-map`、`flight`、`xiaoai-bot` 與 `xiaoai-music` 共用。
2. **雙場景視覺即時連動（`sunset` ↔ `observatory`）**：
   - **`sunset`（夕陽教室暖色系）**：`xiaoai/` 切換為暖米奶油（`cream`）、`twjp-map/` 為淺藍晴空（`sky`）、`flight/` 為溫暖淺色（`light`）、`card/` 套用深可可暖金漸層（保持暗底高對比）；Android WebView 頂部列亦同步改為桃奶油質感。
   - **`observatory`（星海觀測室深色系）**：`xiaoai/` 為賽博星夜（`cyber`）、`twjp-map/` 為星海夜間（`starry`）、`flight/` 為深夜（`dark`）、`card/` 為星夜深藍。
   - WebView 已開啟時，Android 端切換場景可直接呼叫 `window.XiaoaiEmbed.setScene(scene)` 或透過 `postMessage({ type: 'xiaoai:set_scene', scene })` 即時切換，無須整頁重載。
3. **跨模組摘要、語錄與長期記憶聯動**：
   - 四個模組同步後將摘要寫入 `localStorage['xiaoai_suite_brief_v1']`：包含 `xiaoai` 的 `upcomingTrip`、`notesCount`、`pocketCount`、`quotes`（字串陣列）與 `memories`（字串陣列），以及 `twjp-map` 的 `visitedCount` / `achievementsCount`。
   - Android 桌寵的「今日總覽」、氣泡語錄與 **Gemini AI 對話大腦** 會直接讀取基地雲端語錄與 `Memory` 長期記憶（最多取最新 10 條注入 system prompt）。
4. **跨模組暗號聯動**：
   - 任一模組成功解鎖 GAS 後會記住通行暗號；切到其他尚未解鎖的模組時會靜默嘗試驗證，驗證通過即自動進入。
5. **跨站連結不跳出 WebView**：
   - 例如在 `twjp-map/` 點「✈️ NRT 查機票」時，優先呼叫 `XiaoaiAndroid.openApp('flight', 'dest=NRT&tab=live')`，否則保留 `?embed=app&scene=...` 在同 WebView 內切換。

### 選用 Query 參數

| 參數 | 範例 | 說明 |
|---|---|---|
| `embed=app` | `?embed=app` | 啟用 Android WebView 內嵌模式（亦支援 `embed=webview` / `embed=android`） |
| `scene=sunset\|observatory` | `?embed=app&scene=sunset` | 同步桌寵「夕陽教室 / 星海觀測室」雙主題場景 |
| `hidePet=1` | `?embed=app&hidePet=1` | 明確隱藏 `twjp-map/` 右下角像素小愛元件 |
| `hideHeader=1` | `?embed=app&hideHeader=1` | 隱藏網頁頂部列（若由 App 原生接管） |
| `bottomInset=N` | `?embed=app&bottomInset=56` | 為網頁底部預留額外像素安全間距 |
| `topInset=N` | `?embed=app&topInset=24` | 為網頁頂部預留額外像素安全間距 |

---

## 🗄️ 試算表與 GAS v2.1 升級 ＆ 每週自動語錄（`xiaoai/gas/Code.gs`）

`xiaoai/index.html` 向下相容舊版 GAS（尚未升級時 `QuickNotes` / `TravelCards` 暫存於本機 `localStorage`）。升級至 v2.1 步驟：

1. 開啟原「小愛秘密基地資料庫」Google 試算表的 **擴充功能 → Apps Script**。
2. 將 [`xiaoai/gas/Code.gs`](../xiaoai/gas/Code.gs)（v2.1）完整貼上取代並**重新部署為新版本**（網頁應用程式 URL 不變）。
3. **開啟每週自動更新語錄**：在 Apps Script 上方函式下拉選 **`setupWeeklyTrigger`** 點一次「▶ 執行」（會自動註冊每週日 10:00 台灣時間執行 `weeklyAutoMaintenance()`，進行舊倒數歸檔、語錄去重與上限控制，並用 `GEMINI_API_KEY` 依最新 `Memory` 生成 5 句各時段新語錄）。
4. 進入秘密基地 **⚙️ 設定** 點擊 **「🔧 一鍵初始化／整理試算表」**，自動建立 `QuickNotes`、`TravelCards`、`Checklists`、`PocketList`，並可選擇將舊的 `Habits` / `Portals` 備份至 `_Archive` 後移除。

---

## 🔌 Android JS Bridge 串接合約

在 Android WebView 透過 `webView.addJavascriptInterface(bridge, "XiaoaiAndroid")` 注入後，四個網頁會自動識別並傳遞以下事件（JSON 字串）：

### 1. `XiaoaiAndroid.onWebEvent(jsonString)`
- `type: "xiaoai:ready"`：模組載入完成，附帶最新跨模組 `brief`。
- `type: "xiaoai:brief_updated"`：任一模組同步完成，更新 `localStorage` 摘要（`payload.all` 含四站完整摘要、`xiaoai.quotes` 語錄與 `xiaoai.memories` 長期記憶）。
- `type: "xiaoai:action"`：使用者完成關鍵操作，附帶建議表情 `mood` 與好感度建議值 `affectionDelta`：

| 來源模組 | `payload.action` | 建議 `mood` / `affectionDelta` | 附帶欄位 |
|---|---|---|---|
| `xiaoai` | `note_saved` | `happy` / `+1` | `title` |
| `xiaoai` | `travel_card_saved` | `happy` / `+1` | `title` |
| `xiaoai` | `checklist_completed` | `cheer` / `+2` | `title` |
| `xiaoai` | `pocket_added` | `happy` / `+1` | `title`, `category` |
| `xiaoai` | `memory_updated` | `happy` / `+1` | `category` |
| `xiaoai` | `kana_record` | `cheer` / `+2` | `best`, `streak`, `mode` |
| `xiaoai` | `quotes_synced` | — | `count`, `quotes[]`（雲端應援語錄清單） |
| `twjp-map` | `region_updated` | `happy` / `+2` | `code`, `name`, `level`, `wish` |
| `twjp-map` | `achievement_unlocked` | `cheer` / `+5` | `count`, `title`, `id` |
| `flight` | `deal_found` | `excited` / `+1` | `dealsCount`, `bestDeal` |
| `flight` | `live_search_done` | `happy` / `+1` | `origin`, `dest`, `mode` |
| `card` | `spend_updated` | `happy` / `+2` | `count` |
| `card` | `jpy_cash_updated` | `happy` / `+1` | `jpyCash`, `deducted` |

### 2. `XiaoaiAndroid.openApp(appId, queryString)`
- 跨站跳轉請求（例如從地圖切到機票分頁：`openApp("flight", "dest=NRT&tab=live")`）。

### 3. 主動讀取簡報與切換場景
- `webView.evaluateJavascript("window.getXiaoaiBrief()", callback)`：取得四站最新摘要、雲端語錄與長期記憶 JSON。
- `webView.evaluateJavascript("window.XiaoaiEmbed.setScene('sunset')", null)`：即時切換已開啟分頁的雙場景配色。


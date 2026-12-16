# ✨ 小愛空間 · 整合總控台（XiaoAi Hub）

單一網頁入口整合四個小愛相關網站，並將四個網頁改造成**可直接內嵌於 Android 桌寵（`c26165756/xiaoai-desktop-pet-android`）的內建功能模組**。

## 🌐 網址一覽（既有網址全數保留不變）

| 模組 | 網址 | 在桌寵中的定位 |
|---|---|---|
| **小愛空間（整合總控台）** | `https://c26165756.github.io/my-apps/xiaoai-hub/` | 電腦／手機瀏覽器單一入口（支援 `Alt+1~4`、分頁快取不重載） |
| **小愛日常工具** | `https://c26165756.github.io/my-apps/xiaoai/` | 今日簡報、重要倒數、週期打卡、番茄鐘專注、五十音假名 |
| **台日制縣地圖** | `https://c26165756.github.io/my-apps/twjp-map/` | 日本 47 都道府縣＋台灣 22 縣市足跡、成就牆與星標 |
| **日旅低價雷達** | `https://c26165756.github.io/my-apps/flight/` | 31 機場低價快照、即時查價與連假攻略 |
| **刷哪張？3 秒快查** | `https://c26165756.github.io/my-apps/card/` | 台灣／日本信用卡回饋快查與帳務訂閱 |

### 總控台深連結（Deep-Link）
- 指定開啟模組：`xiaoai-hub/?app=flight`（可選 `xiaoai` / `twjp-map` / `flight` / `card`）
- 附帶子頁面參數：`xiaoai-hub/?app=flight&dest=NRT&tab=live`

---

## 📱 Android 桌寵 WebView 內嵌規格（`?embed=app`）

當 `c26165756/xiaoai-desktop-pet-android` 使用 Android WebView 載入四個功能頁時，建議加上 `?embed=app`：

```text
https://c26165756.github.io/my-apps/xiaoai/?embed=app
https://c26165756.github.io/my-apps/twjp-map/?embed=app
https://c26165756.github.io/my-apps/flight/?embed=app
https://c26165756.github.io/my-apps/card/?embed=app
```

### 啟用 `?embed=app` 後的自動功能化調整
1. **去網站感與介面瘦身**：
   - 隱藏獨立瀏覽器專用的頂部「跨站快速切換列」。
   - 隱藏各站重複的品牌大標題與網站 Logo，保留純功能按鈕，讓搜尋框、倒數與地圖直接出現在第一屏。
   - 秘密基地（`xiaoai/`）轉為純實用工具面板：隱藏重複的網頁浮動桌寵 `#xiaoai-pet`、大廳像素小愛應援大卡與設定頁頭像去背工具（原試算表語錄自動匯出給桌寵使用；電腦獨立瀏覽器模式不受影響）。
   - `twjp-map/` 保留右下角像素小愛對話元件原樣不動，隱藏重複的 PWA 安裝教學。
2. **統一小愛星夜暗色視覺**：
   - `xiaoai/`（`cyber`）、`twjp-map/`（預設 `starry` 小愛星海）、`flight/`（預設 `dark` 星夜色盤）、`card/`（深色星光微調）在 `?embed=app` 下自動對齊深色系，切換分頁無亮暗割裂感。
3. **跨模組「小愛今日簡報」**：
   - 四個模組同步後會將摘要寫入共用 `localStorage['xiaoai_suite_brief_v1']`（含旅程倒數、低價機票達標數、近 3 天信用卡繳款、日幣現金、待打卡數、專注水晶與雲端語錄），在 `xiaoai/` 頂部呈現「✨ 小愛今日簡報」一鍵跳轉各模組。
4. **跨模組暗號聯動**：
   - 任一模組成功解鎖 GAS 後會記住通行暗號；切到其他尚未解鎖的模組時會靜默嘗試驗證，驗證通過即自動進入（若不同試算表使用不同暗號，則靜默退回原輸入框）。
5. **跨站連結不跳出 WebView**：
   - 例如在 `twjp-map/` 點「✈️ NRT 查機票」時，優先呼叫 `XiaoaiAndroid.openApp('flight', 'dest=NRT&tab=live')`，否則保留 `?embed=app` 在同 WebView 內切換。

### 選用 Query 參數

| 參數 | 範例 | 說明 |
|---|---|---|
| `embed=app` | `?embed=app` | 啟用 Android WebView 內嵌模式（亦支援 `embed=webview` / `embed=android`） |
| `hidePet=1` | `?embed=app&hidePet=1` | 明確隱藏 `twjp-map/` 右下角像素小愛元件 |
| `hideHeader=1` | `?embed=app&hideHeader=1` | 隱藏網頁頂部列（若由 App 原生接管） |
| `bottomInset=N` | `?embed=app&bottomInset=56` | 為網頁底部預留額外像素安全間距 |
| `topInset=N` | `?embed=app&topInset=24` | 為網頁頂部預留額外像素安全間距 |

---

## 🔌 Android JS Bridge 串接合約（給未來桌寵升級用）

在 Android WebView 透過 `webView.addJavascriptInterface(bridge, "XiaoaiAndroid")` 注入後，四個網頁會自動識別並傳遞以下事件（JSON 字串）：

### 1. `XiaoaiAndroid.onWebEvent(jsonString)`
- `type: "xiaoai:ready"`：模組載入完成，附帶最新跨模組 `brief`。
- `type: "xiaoai:brief_updated"`：任一模組同步完成，更新 `localStorage` 摘要（`payload.all` 含四站完整摘要與 `xiaoai.quotes` 雲端語錄）。
- `type: "xiaoai:action"`：使用者完成關鍵操作，附帶建議表情 `mood` 與好感度建議值 `affectionDelta`：

| 來源模組 | `payload.action` | 建議 `mood` / `affectionDelta` | 附帶欄位 |
|---|---|---|---|
| `xiaoai` | `habit_done` | `happy` / `+2` | `id`, `title` |
| `xiaoai` | `focus_complete` | `cheer` / `+5` | `crystals`, `minutes` |
| `xiaoai` | `kana_record` | `cheer` / `+2` | `best`, `streak` |
| `xiaoai` | `quotes_synced` | — | `count`, `quotes[]`（雲端應援語錄清單） |
| `twjp-map` | `region_updated` | `happy` / `+2` | `code`, `name`, `level`, `wish` |
| `twjp-map` | `achievement_unlocked` | `cheer` / `+5` | `count`, `title`, `id` |
| `flight` | `deal_found` | `excited` / `+1` | `dealsCount`, `bestDeal` |
| `flight` | `live_search_done` | `happy` / `+1` | `origin`, `dest`, `mode` |
| `card` | `spend_updated` | `happy` / `+2` | `count` |
| `card` | `jpy_cash_updated` | `happy` / `+1` | `jpyCash`, `deducted` |

### 2. `XiaoaiAndroid.openApp(appId, queryString)`
- 跨站跳轉請求（例如從地圖切到機票分頁：`openApp("flight", "dest=NRT&tab=live")`）。

### 3. 主動讀取簡報與語錄
- Android 端可隨時呼叫 `webView.evaluateJavascript("window.getXiaoaiBrief()", callback)` 取得四站最新摘要與雲端應援語錄 JSON。

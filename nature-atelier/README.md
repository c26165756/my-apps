# 內恰的收藏室 · 雲端 AI 版（Nature Atelier Cloud）

專為《賽馬娘 Pretty Derby》優秀素質（內恰 / Nice Nature）AI 生成圖打造的**純私人雲端圖庫**。  
全程 **零月費、免綁信用卡、無需後端伺服器**：

- **圖庫同步**：直接串接你自己的 **Google Drive**，手機與電腦即時共用原圖與標籤。
- **2,500+ 張流暢載入**：縮圖自動快取於瀏覽器 `IndexedDB` + 視窗捲動懶載入（IntersectionObserver）。
- **AI 自動看圖打標籤**：串接 **Gemini Vision API（免費額度）**，自動辨識角色、服裝、姿勢、場景、構圖，支援單張與批次佇列（每 5 張自動存檔，隨時可暫停）。
- **相容舊版**：完全保留原本 `nature-atelier.html` 的操作習慣與分卷 ZIP 備份還原格式。

---

## 一、如何免費上線（讓手機和電腦都能打開）

這是一個純靜態網頁專案，推薦用 **GitHub Pages** 或 **Cloudflare Pages** 免費託管：

### 方法 A：GitHub Pages（最簡單）
1. 在 GitHub 建立一個新 Repository（例如 `nature-atelier`），把本資料夾的所有檔案上傳進去。
2. 進入 Repository 的 **Settings → Pages**。
3. Source 選擇 `Deploy from a branch`，Branch 選 `main` / `/ (root)`，點 Save。
4. 等 1 分鐘後就會得到專屬網址：`https://你的帳號.github.io/nature-atelier/`。
5. 用手機打開這個網址，點瀏覽器選單「加入主畫面」，就能像 App 一樣使用！

---

## 二、取得 Google OAuth Client ID（約 5 分鐘，純私人使用）

1. 前往 [Google Cloud Console](https://console.cloud.google.com/)，建立新專案（例如 `nature-atelier`）。
2. 左側選單「**API 和服務 → 程式庫**」，搜尋並啟用 **Google Drive API**。
3. 前往「**OAuth 同意畫面**」：
   - 使用者類型選「**外部（External）**」，填寫應用程式名稱與你的 Email。
   - 發布狀態維持「**測試中（Testing）**」（免費、免送 Google 審核）。
   - 在「**測試使用者（Test users）**」把 **你自己的 Gmail** 加進去（只有名單裡的人能登入，天然純私人保護）。
4. 前往「**憑證 → 建立憑證 → OAuth 用戶端 ID**」：
   - 應用程式類型選「**網頁應用程式**」。
   - 在「**已授權的 JavaScript 來源**」填入你的網站網域（例如 `https://你的帳號.github.io`，注意結尾不要加 `/`）。
5. 複製產生的 **用戶端 ID（Client ID）**，打開網站點「⚙ 設定」貼上儲存即可！

---

## 三、取得免費 Gemini API Key（約 1 分鐘）

1. 前往 [Google AI Studio](https://aistudio.google.com/apikey)。
2. 點擊 **Create API key**，複製 `AIza...` 開頭的金鑰。
3. 打開網站點「⚙ 設定」，貼上 Gemini API Key 即可使用單張與批次 AI 自動分類。

---

## 四、把手機裡 2,500 張照片一次搬進來的最佳步驟

因為手機瀏覽器一次選取上千張檔案容易記憶體不足或鎖屏中斷，建議採用 **「Google 雲端硬碟 App 上傳 ＋ 網頁一鍵掃描」** 流程：

1. 先在網頁點「**連線 Google Drive**」，系統會在你的雲端硬碟自動建立 `內恰的收藏室` 資料夾（以及裡面的 `originals`、`thumbs` 子資料夾）。
2. 打開手機的 **Google 雲端硬碟 App**，進到 `內恰的收藏室 / originals`，直接從手機相簿把 2,500 張圖片分批上傳（原生 App 支援背景續傳，最穩定）。
3. 回到「內恰的收藏室」網頁，點「**☁ 掃描雲端新圖**」——系統會在幾秒內把所有新圖建立索引並歸入「**待分類**」，完全不需要重新下載原圖，也不會重複匯入。
4. 點「**✨ AI 批次分類**」，選擇「所有待分類圖片」，每次設定 50～150 張，讓 Gemini 自動幫你把服裝、姿勢、場景、構圖都標好（每 5 張自動存檔到雲端，隨時可停、下次從未分類的繼續）！

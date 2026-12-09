# ✨ 小愛個人管家 Discord Bot（Cloudflare Workers）

零主機成本、24 小時在線的專屬 Discord Bot，整合你現有的三大 App：
- 💳 `/card` — **刷哪張？3 秒快查**（同義詞比對、預估回饋、拆刷建議、日本刷卡排行、繳款日）
- ✈️ `/flight` — **日旅低價雷達**（便宜機票快照、重點追蹤清單、按鈕一鍵觸發 GAS 巡檢）
- 🗺️ `/trip` — **昕 × 小愛台日制縣地圖**（旅程倒數、台日探索進度、隨機抽下一趟日本目的地）
- ✨ `/xiaoai` — **小愛日常互動**（打氣語錄、決定今天吃什麼、預覽今日早安日報）
- ☀️ **每日 08:30 自動早安日報**（行程倒數＋低於目標價機票＋近 3 天信用卡扣款提醒）

---

## 🚀 上線四步驟（約 10～15 分鐘）

### 步驟 1：在 Discord Developer Portal 建立小愛 Bot（約 5 分鐘）
1. 打開 [Discord Developer Portal](https://discord.com/developers/applications) → 右上角 **New Application** → 取名「小愛管家」→ **Create**。
2. 在 **General Information** 頁面：
   - 換上小愛頭貼（可用 `xiaoai/xiaoai_happy.png`）。
   - 記下 **Application ID** 與 **Public Key**。
3. 左側點 **Bot** → 點 **Reset Token** → 記下這組 **Bot Token**（只會顯示一次，請妥善保存）。
4. 左側點 **OAuth2 → URL Generator**：
   - Scopes 勾選 `bot` 和 `applications.commands`。
   - Bot Permissions 勾選 `Send Messages` 和 `Embed Links`。
   - 複製最底下的網址打開，把小愛邀請進你的 Discord 伺服器！

---

### 步驟 2：免費部署到 Cloudflare Workers（免信用卡，約 5 分鐘）
1. 到 [Cloudflare Dashboard](https://dash.cloudflare.com/) 免費註冊/登入（可直接用 GitHub 登入）。
2. 在本機進入 `xiaoai-bot` 資料夾執行：
   ```bash
   npm install
   npx wrangler login
   npm run deploy
   ```
   > 也可以直接在 Cloudflare Dashboard → **Workers & Pages → Create → Import a repository**，選擇 `my-apps` 並將 Root directory 設為 `xiaoai-bot`，以後 `git push` 就會自動部署！
3. 部署成功後會拿到一個網址，例如：`https://xiaoai-bot.<你的帳號>.workers.dev`。

---

### 步驟 3：填入 Secrets 並綁定 Discord Endpoint
到 Cloudflare Dashboard → **Workers & Pages → `xiaoai-bot` → Settings → Variables and Secrets**，點 **Add** 新增以下 **Secret**（類型選 Secret 加密保存）：

| Secret 名稱 | 必填？ | 要填什麼 |
|---|---|---|
| `DISCORD_PUBLIC_KEY` | ✅ 必填 | 步驟 1 的 Public Key |
| `DISCORD_APP_ID` | ✅ 必填 | 步驟 1 的 Application ID |
| `DISCORD_BOT_TOKEN` | ✅ 必填 | 步驟 1 的 Bot Token |
| `CARD_ACCESS_KEY` | 選填 | `card` App 的 GAS 暗號（填了就能用 `/card`） |
| `FLIGHT_ACCESS_KEY` | 選填 | `flight` App 的 GAS 暗號（填了就能用 `/flight`） |
| `TWJP_ACCESS_KEY` | 選填 | `twjp-map` App 的 GAS 暗號（填了就能用 `/trip`） |
| `DAILY_CHANNEL_ID` | 選填 | 想收每日 08:30 早安日報的 Discord 頻道 ID（開啟 Discord 開發者模式 → 對頻道按右鍵「複製頻道 ID」） |

接著回到 **Discord Developer Portal → General Information**：
- 在 **Interactions Endpoint URL** 填入你的 Worker 網址（例如 `https://xiaoai-bot.<你的帳號>.workers.dev`）→ 按 **Save Changes**。
- 看到綠色勾勾就代表 Discord 與小愛連線成功啦！

---

### 步驟 4：註冊 Slash Commands（免開終端機，10 秒完成！）
1. 用瀏覽器打開你的 Worker 網址加上 `/setup`，例如：
   `https://xiaoai-bot.<你的帳號>.workers.dev/setup`
2. 頁面會幫你檢查所有 Secrets 是否已設好，貼上你的 **Discord Public Key**（可選填伺服器 ID 立即生效），按 **「✨ 一鍵註冊 Slash 指令」** 就完成了！

*(若偏好用本機終端機，也可以在 `xiaoai-bot` 資料夾執行：)*
```bash
DISCORD_APP_ID=你的AppID \
DISCORD_BOT_TOKEN=你的BotToken \
DISCORD_GUILD_ID=你的伺服器ID \
npm run register
```

現在回到 Discord 頻道輸入 `/` 就能看到 `/card`、`/flight`、`/trip`、`/xiaoai` 囉！🎉

---

## 🔥 加碼：開啟機票掃描「低價自動推播」（Webhook）
不需要 Cloudflare，只要 2 分鐘就能讓 `flight` 巡檢一掃到低於目標價的機票就自動推卡片進頻道：
1. 在 Discord 想收通知的頻道（例如 `#機票雷達`）點齒輪 → **整合 → Webhook → 新 Webhook** → 複製 Webhook 網址。
2. 打開你的 `flight` Google Apps Script → 把最新的 `flight/gas/Code.gs` 貼上存檔。
3. 到 Apps Script 左側 **專案設定 → 指令碼屬性** → 新增：
   - 屬性：`DISCORD_WEBHOOK_URL`
   - 值：貼上剛複製的 Webhook 網址
4. 在 Apps Script 上方函式選單選 `testDiscordWebhook` 按「執行」，Discord 頻道馬上就會收到小愛的測試推播卡片！

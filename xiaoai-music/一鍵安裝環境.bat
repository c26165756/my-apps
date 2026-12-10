@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================================
echo    小愛點歌機 (Windows) 一鍵安裝環境腳本
echo ========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [1/4] 找不到 Node.js，正在透過 winget 自動安裝 Node.js LTS...
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    echo.
    echo ✅ Node.js 安裝完成！請關閉本視窗，重新點兩下執行「一鍵安裝環境.bat」以完成後續步驟。
    pause
    exit /b 0
) else (
    for /f "tokens=*" %%v in ('node -v') do echo [1/4] 已偵測到 Node.js %%v
)

echo.
if not exist "bin" mkdir "bin"
if exist "bin\yt-dlp.exe" (
    echo [2/4] 已偵測到 bin\yt-dlp.exe，正在檢查更新...
    "bin\yt-dlp.exe" -U
) else (
    where yt-dlp >nul 2>nul
    if errorlevel 1 (
        echo [2/4] 正在自動下載最新版 yt-dlp.exe 到 bin 資料夾（免設定環境變數）...
        powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -Uri 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe' -OutFile 'bin\yt-dlp.exe'"
        if errorlevel 1 (
            echo ⚠️ 自動下載失敗，嘗試改用 winget 安裝 yt-dlp...
            winget install -e --id yt-dlp.yt-dlp --accept-package-agreements --accept-source-agreements
        )
    ) else (
        echo [2/4] 已偵測到系統 yt-dlp
    )
)

echo.
echo [3/4] 正在安裝 Discord 語音套件與內建 FFmpeg（第一次約需 1 分鐘）...
call npm install
if errorlevel 1 (
    echo ❌ npm install 失敗，請確認網路連線後重試。
    pause
    exit /b 1
)

if not exist "node_modules\ffmpeg-static\ffmpeg.exe" (
    if exist "node_modules\ffmpeg-static\install.js" (
        echo 🔄 正在下載內建 ffmpeg.exe...
        node "node_modules\ffmpeg-static\install.js"
    )
)
if not exist "node_modules\ffmpeg-static\ffmpeg.exe" (
    where ffmpeg >nul 2>nul
    if errorlevel 1 (
        echo 🔄 正在改用 winget 安裝系統 FFmpeg...
        winget install -e --id Gyan.FFmpeg --accept-package-agreements --accept-source-agreements
    )
)

echo.
if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo [4/4] 已建立 .env 設定檔！即將用記事本打開它...
    echo 👉 請把你的「小愛點歌機」Bot Token 貼到 DISCORD_BOT_TOKEN= 後面並存檔！
    start notepad ".env"
) else (
    echo [4/4] 已偵測到現有 .env 設定檔，略過覆蓋。
)

echo.
echo ========================================================
echo ✅ 安裝全部完成！
echo    填好 .env 裡的 DISCORD_BOT_TOKEN 存檔後，
echo    以後想聽歌只要點兩下「啟動小愛點歌機.bat」就可以囉！
echo ========================================================
pause

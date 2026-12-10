@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================================
echo    🔄 小愛點歌機 — 一鍵更新最新版
echo ========================================================
echo.

where git >nul 2>nul
if errorlevel 1 (
    echo ❌ 找不到 git，請先安裝 Git 或使用 git clone 下載專案。
    pause
    exit /b 1
)

git rev-parse --is-inside-work-tree >nul 2>nul
if errorlevel 1 (
    echo ❌ 目前這個資料夾不是用 git clone 下載的，無法使用一鍵更新！
    echo 👉 請改用 git clone https://github.com/c26165756/my-apps.git 後再試。
    pause
    exit /b 1
)

set "WAS_RUNNING=0"
set "STARTUP_LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\小愛點歌機.lnk"
if exist "data\bot.pid" set "WAS_RUNNING=1"
if exist "%STARTUP_LNK%" set "WAS_RUNNING=1"

if exist "data\bot.pid" (
    set /p BOT_PID=<"data\bot.pid"
    if not "%BOT_PID%"=="" (
        echo [1/4] 正在暫停背景運行的小愛點歌機 (PID %BOT_PID%)...
        taskkill /PID %BOT_PID% /T /F >nul 2>nul
    )
    del /f /q "data\bot.pid" >nul 2>nul
) else (
    echo [1/4] 未偵測到背景運行中的小愛（若有開黑視窗請先手動關閉）
)

echo.
echo [2/4] 正在從 GitHub 拉取最新程式碼 (git pull)...
pushd ".."
git pull --ff-only
if errorlevel 1 (
    popd
    echo ❌ git pull 失敗，請確認網路連線或沒有修改到追蹤中的檔案。
    pause
    exit /b 1
)
popd

echo.
echo [3/4] 正在檢查套件與 yt-dlp 更新...
call npm install --no-audit --no-fund
if exist "bin\yt-dlp.exe" (
    "bin\yt-dlp.exe" -U >nul 2>nul
)

echo.
if "%WAS_RUNNING%"=="1" (
    echo [4/4] 正在重新於背景啟動最新版小愛點歌機（無黑視窗）...
    start "" wscript.exe "%~dp0scripts\run-hidden.vbs"
    timeout /t 2 /nobreak >nul
    echo.
    echo ========================================================
    echo ✅ 更新完成！小愛點歌機已在背景重新上線囉！🎵
    echo ========================================================
) else (
    echo [4/4] 更新完成！
    echo 👉 隨時可點兩下「開啟開機自動啟動.bat」或「啟動小愛點歌機.bat」開播！
)

pause

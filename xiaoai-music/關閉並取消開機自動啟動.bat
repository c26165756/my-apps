@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================================
echo    ⏹️ 關閉背景小愛點歌機 ＆ 取消開機自動啟動
echo ========================================================
echo.

set "STARTUP_LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\小愛點歌機.lnk"
if exist "%STARTUP_LNK%" (
    del /f /q "%STARTUP_LNK%"
    echo ✅ 已移除 Windows 開機自動啟動捷徑。
) else (
    echo ℹ️ 目前未設定開機自動啟動。
)

if exist "data\bot.pid" (
    set /p BOT_PID=<"data\bot.pid"
    if not "%BOT_PID%"=="" (
        echo 🛑 正在結束背景運行的小愛點歌機 (PID %BOT_PID%)...
        taskkill /PID %BOT_PID% /T /F >nul 2>nul
    )
    del /f /q "data\bot.pid" >nul 2>nul
    echo ✅ 背景小愛點歌機已完全關閉！
) else (
    echo ℹ️ 目前沒有偵測到背景運行中的小愛點歌機。
)

echo.
echo 若以後想重新開啟，隨時再點兩下「開啟開機自動啟動.bat」就可以囉！
pause

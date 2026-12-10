@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================================
echo    🩷 設定「小愛點歌機」開機自動背景執行（無黑視窗）
echo ========================================================
echo.

if not exist "node_modules" (
    echo ⚠️ 尚未安裝套件，請先點兩下執行「一鍵安裝環境.bat」！
    pause
    exit /b 1
)

if not exist ".env" (
    echo ⚠️ 找不到 .env 設定檔，請先執行「一鍵安裝環境.bat」並填入 Bot Token！
    pause
    exit /b 1
)

set "BOT_ROOT=%~dp0"
set "VBS_PATH=%~dp0scripts\run-hidden.vbs"
set "STARTUP_LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\小愛點歌機.lnk"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut($env:STARTUP_LNK); $sc.TargetPath = 'wscript.exe'; $sc.Arguments = '\"' + $env:VBS_PATH + '\"'; $sc.WorkingDirectory = $env:BOT_ROOT; $sc.Description = '小愛點歌機背景自動啟動'; $sc.Save()"

if errorlevel 1 (
    echo ❌ 建立開機啟動捷徑失敗。
    pause
    exit /b 1
)

echo ✅ 已成功加入 Windows 開機自動啟動！
echo 🚀 正在幫你立刻於背景啟動小愛點歌機（不會跳出黑視窗）...
start "" wscript.exe "%VBS_PATH%"

timeout /t 2 /nobreak >nul
echo.
echo ========================================================
echo 🎉 完成！
echo    • 以後每次開機，小愛點歌機會自動在背景靜靜上線。
echo    • 隨時可以到 Discord 語音頻道直接輸入 /點歌！
echo    • 想查看紀錄可打開 data\bot.log
echo    • 想停止或取消開機自啟，點兩下「關閉並取消開機自動啟動.bat」即可。
echo ========================================================
pause

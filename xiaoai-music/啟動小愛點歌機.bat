@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 小愛點歌機 🎵

echo ========================================================
echo    🎵 正在啟動「小愛點歌機」Discord 音樂機器人...
echo ========================================================
echo.

if not exist "node_modules" (
    echo ⚠️ 尚未安裝套件，請先點兩下執行「一鍵安裝環境.bat」！
    pause
    exit /b 1
)

if exist "bin\yt-dlp.exe" (
    echo 🔄 正在快速檢查 yt-dlp 更新（防止 YouTube / B站改版）...
    "bin\yt-dlp.exe" -U >nul 2>nul
)

echo 🚀 正在連線至 Discord...（不想聽歌時直接關閉此視窗或按 Ctrl+C 即可）
echo.
node src/index.js

echo.
echo 小愛點歌機已停止運作。
pause

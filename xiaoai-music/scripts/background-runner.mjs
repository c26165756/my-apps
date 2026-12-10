import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const PID_FILE = path.join(DATA_DIR, 'bot.pid');
const LOG_FILE = path.join(DATA_DIR, 'bot.log');

fs.mkdirSync(DATA_DIR, { recursive: true });

function isPidAlive(pid) {
  if (!pid || Number.isNaN(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function appendLog(line) {
  const ts = new Date().toLocaleString('zh-TW', { hour12: false });
  try {
    fs.appendFileSync(LOG_FILE, `[${ts}] ${line}\n`, 'utf8');
  } catch {}
}

// 防止重複啟動：若已有背景實例在運行，直接退出
if (fs.existsSync(PID_FILE)) {
  const existingPid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
  if (existingPid !== process.pid && isPidAlive(existingPid)) {
    appendLog(`偵測到小愛點歌機已在背景運行 (PID ${existingPid})，略過重複啟動。`);
    process.exit(0);
  }
}

// 每次重新背景啟動時清空舊日誌，避免檔案無限變大
try {
  fs.writeFileSync(LOG_FILE, '', 'utf8');
} catch {}

fs.writeFileSync(PID_FILE, String(process.pid), 'utf8');
appendLog(`小愛點歌機背景守護程序啟動 (PID ${process.pid})`);

let botChild = null;
let stopping = false;

function cleanup() {
  stopping = true;
  if (botChild && !botChild.killed) {
    try { botChild.kill('SIGTERM'); } catch {}
  }
  try {
    if (fs.existsSync(PID_FILE) && Number(fs.readFileSync(PID_FILE, 'utf8').trim()) === process.pid) {
      fs.unlinkSync(PID_FILE);
    }
  } catch {}
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

// 靜默檢查 yt-dlp 更新（開機剛連網時若失敗會略過，不影響啟動）
const localYtDlp = path.join(ROOT_DIR, 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
if (fs.existsSync(localYtDlp)) {
  try {
    spawnSync(localYtDlp, ['-U'], { windowsHide: true, timeout: 15000, stdio: 'ignore' });
  } catch {}
}

function startBot() {
  if (stopping) return;
  appendLog('正在啟動小愛點歌機主程式...');

  botChild = spawn(process.execPath, [path.join(ROOT_DIR, 'src', 'index.js')], {
    cwd: ROOT_DIR,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  botChild.stdout.on('data', (chunk) => {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      if (line.trim()) appendLog(line);
    }
  });

  botChild.stderr.on('data', (chunk) => {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      if (line.trim()) appendLog(`[ERR] ${line}`);
    }
  });

  botChild.on('exit', (code) => {
    botChild = null;
    if (stopping) return;

    // 結束碼 2 代表設定檔錯誤（如未填 Token），停止重試
    if (code === 2) {
      appendLog('設定檔尚未完成（結束碼 2），停止自動重試。請檢查 .env 後重新啟動。');
      cleanup();
      return;
    }

    appendLog(`主程式意外結束 (code=${code})，10 秒後自動重新連線（開機 Wi-Fi 尚未就緒時屬正常現象）...`);
    setTimeout(startBot, 10000);
  });
}

startBot();

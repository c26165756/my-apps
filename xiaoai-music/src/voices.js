import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_VOICES_DIR = path.resolve(__dirname, '..', 'voices');
const SIBLING_XIAOAI_DIR = path.resolve(__dirname, '..', '..', 'xiaoai');

const PREFERRED_GREETING_FILES = [
  '爱弥斯-感知-ja.ogg',
  '爱弥斯-闲趣·一-ja.ogg',
  '爱弥斯-闲趣·二-ja.ogg',
  '爱弥斯-闲趣·三-ja.ogg',
  '爱弥斯-获得补给·一-ja.ogg',
  '爱弥斯-获得补给·二-ja.ogg',
  '爱弥斯-获得补给·三-ja.ogg',
  '爱弥斯-变奏技能·一-ja.ogg'
];

const AUDIO_EXT_RE = /\.(ogg|mp3|wav|m4a|opus)$/i;

/**
 * 搜尋可用的小愛進房打招呼語音檔：
 * 1. 優先讀取 xiaoai-music/voices/（方便自訂語音）
 * 2. 其次讀取同 repo 旁的 ../xiaoai/ 內建小愛語音檔
 */
export function listGreetingVoices() {
  const results = [];

  if (fs.existsSync(LOCAL_VOICES_DIR)) {
    for (const file of fs.readdirSync(LOCAL_VOICES_DIR)) {
      if (AUDIO_EXT_RE.test(file)) {
        results.push(path.join(LOCAL_VOICES_DIR, file));
      }
    }
  }
  if (results.length > 0) return results;

  if (fs.existsSync(SIBLING_XIAOAI_DIR)) {
    for (const name of PREFERRED_GREETING_FILES) {
      const full = path.join(SIBLING_XIAOAI_DIR, name);
      if (fs.existsSync(full)) results.push(full);
    }
    if (results.length === 0) {
      for (const file of fs.readdirSync(SIBLING_XIAOAI_DIR)) {
        if (/\.ogg$/i.test(file)) {
          results.push(path.join(SIBLING_XIAOAI_DIR, file));
        }
      }
    }
  }

  return results;
}

export function pickRandomGreetingVoice() {
  const files = listGreetingVoices();
  if (files.length === 0) return null;
  return files[Math.floor(Math.random() * files.length)];
}

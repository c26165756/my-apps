import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { MUSIC_COMMANDS } from '../src/commands.js';
import {
  detectSourceType,
  extractDirectStreamInfo,
  findDownloadedTempFile,
  formatDuration,
  formatFfmpegHeaders,
  getYtDlpCommonArgs,
  parseSpotifyUrl,
  sourceBadge
} from '../src/resolver.js';
import { listGreetingVoices, pickRandomGreetingVoice } from '../src/voices.js';

// Discord 官方斜線指令名稱驗證規則（支援 Unicode 繁體中文，1~32 字元，無空白/大寫）
const DISCORD_CMD_NAME_RE = /^[-_\p{L}\p{N}]{1,32}$/u;

test('All Traditional Chinese slash command names and option names match Discord Unicode regex', () => {
  assert.equal(MUSIC_COMMANDS.length, 11);
  const seen = new Set();

  for (const cmd of MUSIC_COMMANDS) {
    assert.match(cmd.name, DISCORD_CMD_NAME_RE, `Invalid command name: ${cmd.name}`);
    assert.equal(cmd.name, cmd.name.toLowerCase(), `Command name must be lowercase: ${cmd.name}`);
    assert.equal(seen.has(cmd.name), false, `Duplicate command: ${cmd.name}`);
    seen.add(cmd.name);

    for (const opt of cmd.options || []) {
      assert.match(opt.name, DISCORD_CMD_NAME_RE, `Invalid option name: ${opt.name}`);
    }
  }
});

test('detectSourceType and parseSpotifyUrl correctly classify YouTube, Bilibili, Spotify, and search queries', () => {
  assert.equal(detectSourceType('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'youtube');
  assert.equal(detectSourceType('https://youtu.be/dQw4w9WgXcQ'), 'youtube');
  assert.equal(detectSourceType('https://music.youtube.com/watch?v=dQw4w9WgXcQ'), 'youtube');

  assert.equal(detectSourceType('https://www.bilibili.com/video/BV1xx411c7mD'), 'bilibili');
  assert.equal(detectSourceType('https://b23.tv/abc1234'), 'bilibili');

  assert.equal(detectSourceType('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT'), 'spotify');
  assert.equal(detectSourceType('https://open.spotify.com/intl-zh/playlist/37i9dQZF1DXcBWIGoYBM5M?si=xyz'), 'spotify');
  assert.equal(detectSourceType('YOASOBI アイドル'), 'search');

  assert.deepEqual(
    parseSpotifyUrl('https://open.spotify.com/intl-zh/playlist/37i9dQZF1DXcBWIGoYBM5M?si=xyz'),
    { type: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' }
  );
  assert.deepEqual(
    parseSpotifyUrl('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT'),
    { type: 'track', id: '4cOdK2wGLETKBW3PvgPWqT' }
  );
});

test('extractDirectStreamInfo and formatFfmpegHeaders handle Bilibili DASH audio and Referer headers', () => {
  const biliInfo = {
    http_headers: { 'User-Agent': 'TestUA' },
    formats: [
      { url: 'https://cdn.bili.example/video.m4s', vcodec: 'avc1', acodec: 'none', tbr: 1500, ext: 'mp4' },
      { url: 'https://cdn.bili.example/audio_low.m4s', vcodec: 'none', acodec: 'mp4a.40.2', abr: 64, ext: 'm4a' },
      { url: 'https://cdn.bili.example/audio_hi.m4s', vcodec: 'none', acodec: 'mp4a.40.2', abr: 192, ext: 'm4a' }
    ]
  };
  const info = extractDirectStreamInfo(biliInfo);
  assert.equal(info.streamUrl, 'https://cdn.bili.example/audio_hi.m4s');
  assert.equal(info.ext, 'm4a');

  const hdr = formatFfmpegHeaders(info.headers, 'bilibili');
  assert.match(hdr, /Referer: https:\/\/www\.bilibili\.com\/\r\n/);
  assert.match(hdr, /User-Agent: TestUA\r\n/);
});

test('formatDuration and sourceBadge format cleanly', () => {
  assert.equal(formatDuration(0), '直播 / 未知');
  assert.equal(formatDuration(215), '3:35');
  assert.equal(formatDuration(3665), '1:01:05');
  assert.equal(sourceBadge('bilibili'), '📺 B站');
  assert.equal(sourceBadge('spotify'), '💚 Spotify');
});

test('listGreetingVoices finds Xiaoai .ogg greeting voice files from sibling ../xiaoai directory', () => {
  const voices = listGreetingVoices();
  assert.ok(voices.length > 0, 'Should detect at least one Xiaoai .ogg voice clip');
  const picked = pickRandomGreetingVoice();
  assert.ok(picked && picked.endsWith('.ogg'));
});

test('getYtDlpCommonArgs enables Node JS runtime and EJS remote components for YouTube', () => {
  const args = getYtDlpCommonArgs();
  const jsIdx = args.indexOf('--js-runtimes');
  assert.ok(jsIdx >= 0, 'Should pass --js-runtimes');
  assert.equal(args[jsIdx + 1], `node:${process.execPath}`);
  assert.ok(args.includes('ejs:github'), 'Should enable ejs:github remote component');
});

test('findDownloadedTempFile finds completed non-empty audio file and ignores .part files', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xiaoai-music-test-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'abc.webm.part'), 'partial');
    assert.equal(findDownloadedTempFile(tmpDir, 'abc'), null);

    fs.writeFileSync(path.join(tmpDir, 'abc.webm'), '');
    assert.equal(findDownloadedTempFile(tmpDir, 'abc'), null);

    fs.writeFileSync(path.join(tmpDir, 'abc.m4a'), 'audio-bytes');
    assert.equal(findDownloadedTempFile(tmpDir, 'abc'), path.join(tmpDir, 'abc.m4a'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

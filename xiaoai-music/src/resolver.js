import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_PLAYLIST_ITEMS = 50;

/**
 * 尋找 yt-dlp 執行檔：優先使用專案內 bin/yt-dlp.exe（Windows 免設 PATH），其次使用系統 PATH 中的 yt-dlp
 */
export function resolveYtDlpPath() {
  const localBin = path.resolve(__dirname, '..', 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  if (fs.existsSync(localBin)) return localBin;
  return 'yt-dlp';
}

export function formatDuration(seconds) {
  const s = Math.floor(Number(seconds) || 0);
  if (s <= 0) return '直播 / 未知';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function detectSourceType(input) {
  const s = String(input || '').trim();
  if (/^https?:\/\/(open\.)?spotify\.com\//i.test(s) || /^spotify:(track|album|playlist):/i.test(s)) {
    return 'spotify';
  }
  if (/^https?:\/\/((www|m)\.)?bilibili\.com\//i.test(s) || /^https?:\/\/b23\.tv\//i.test(s)) {
    return 'bilibili';
  }
  if (/^https?:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\//i.test(s)) {
    return 'youtube';
  }
  if (/^https?:\/\//i.test(s)) {
    return 'other';
  }
  return 'search';
}

export function sourceBadge(source) {
  switch (source) {
    case 'youtube': return '▶️ YouTube';
    case 'bilibili': return '📺 B站';
    case 'spotify': return '💚 Spotify';
    default: return '🎵 網路串流';
  }
}

export function runYtDlpJson(args, timeoutMs = 35000) {
  return new Promise((resolve, reject) => {
    const bin = resolveYtDlpPath();
    const child = spawn(bin, ['--no-warnings', '--encoding', 'utf-8', ...args], {
      windowsHide: true
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('yt-dlp 解析逾時，請稍後再試'));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`找不到 yt-dlp（${err.message}），請先執行「一鍵安裝環境.bat」`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        const cleanErr = stderr.trim().split('\n').slice(-2).join(' ') || `exit code ${code}`;
        reject(new Error(`無法解析這首歌曲：${cleanErr}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (err) {
        reject(new Error(`yt-dlp 回傳格式異常：${err.message}`));
      }
    });
  });
}

function normalizeYtDlpEntry(entry, { source = 'youtube', requestedBy = '' } = {}) {
  const id = entry.id || '';
  let url = entry.webpage_url || entry.url || '';
  if (url && !/^https?:\/\//i.test(url)) {
    if (source === 'youtube' && id) {
      url = `https://www.youtube.com/watch?v=${id}`;
    }
  }
  if (!url && id && source === 'youtube') {
    url = `https://www.youtube.com/watch?v=${id}`;
  }

  let detectedSource = source;
  if (/bilibili\.com|b23\.tv/i.test(url)) detectedSource = 'bilibili';
  else if (/youtube\.com|youtu\.be/i.test(url)) detectedSource = 'youtube';

  const thumb =
    entry.thumbnail ||
    (Array.isArray(entry.thumbnails) && entry.thumbnails.length > 0
      ? entry.thumbnails[entry.thumbnails.length - 1].url
      : null);

  return {
    id: id || url,
    title: entry.title || '未命名曲目',
    author: entry.uploader || entry.channel || entry.artist || '',
    url,
    duration: Number(entry.duration) || 0,
    thumbnail: thumb,
    source: detectedSource,
    requestedBy
  };
}

/**
 * 解析 Spotify URL（支援單曲、專輯、公開歌單；免 API Key 即可解析，若有設定 API Key 支援更完整的大歌單）
 */
export function parseSpotifyUrl(rawUrl) {
  const uriMatch = String(rawUrl).match(/^spotify:(track|album|playlist):([A-Za-z0-9]+)/i);
  if (uriMatch) return { type: uriMatch[1].toLowerCase(), id: uriMatch[2] };

  const urlMatch = String(rawUrl).match(/spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist)\/([A-Za-z0-9]+)/i);
  if (urlMatch) return { type: urlMatch[1].toLowerCase(), id: urlMatch[2] };
  return null;
}

async function fetchSpotifyToken() {
  const id = process.env.SPOTIFY_CLIENT_ID;
  const secret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !secret) return null;

  const auth = Buffer.from(`${id}:${secret}`).toString('base64');
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.access_token || null;
}

async function resolveSpotifyWithOfficialApi(parsed, token, requestedBy) {
  const headers = { Authorization: `Bearer ${token}` };

  if (parsed.type === 'track') {
    const res = await fetch(`https://api.spotify.com/v1/tracks/${parsed.id}`, { headers });
    if (!res.ok) throw new Error('Spotify API 讀取單曲失敗');
    const t = await res.json();
    const artist = (t.artists || []).map((a) => a.name).join(', ');
    return {
      playlistTitle: null,
      tracks: [{
        id: `sp_${t.id}`,
        title: artist ? `${t.name} - ${artist}` : t.name,
        author: artist,
        url: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
        searchQuery: `${t.name} ${artist} audio`,
        duration: Math.round((t.duration_ms || 0) / 1000),
        thumbnail: t.album?.images?.[0]?.url || null,
        source: 'spotify',
        needsYoutubeResolve: true,
        requestedBy
      }]
    };
  }

  const endpoint = parsed.type === 'album'
    ? `https://api.spotify.com/v1/albums/${parsed.id}`
    : `https://api.spotify.com/v1/playlists/${parsed.id}`;
  const res = await fetch(endpoint, { headers });
  if (!res.ok) throw new Error('Spotify API 讀取歌單失敗（請確認歌單為公開）');
  const data = await res.json();
  const cover = data.images?.[0]?.url || null;
  const rawItems = (data.tracks?.items || []).slice(0, MAX_PLAYLIST_ITEMS);

  const tracks = rawItems
    .map((item) => (parsed.type === 'playlist' ? item.track : item))
    .filter((t) => t && t.name)
    .map((t) => {
      const artist = (t.artists || []).map((a) => a.name).join(', ');
      return {
        id: `sp_${t.id || t.name}`,
        title: artist ? `${t.name} - ${artist}` : t.name,
        author: artist,
        url: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id || ''}`,
        searchQuery: `${t.name} ${artist} audio`,
        duration: Math.round((t.duration_ms || 0) / 1000),
        thumbnail: t.album?.images?.[0]?.url || cover,
        source: 'spotify',
        needsYoutubeResolve: true,
        requestedBy
      };
    });

  return { playlistTitle: data.name || 'Spotify 歌單', tracks };
}

async function resolveSpotifyNoApi(parsed, rawUrl, requestedBy) {
  // 1. 嘗試解析 Spotify Embed 內嵌的 __NEXT_DATA__ JSON（可抓單曲、專輯與公開歌單曲目）
  try {
    const embedUrl = `https://open.spotify.com/embed/${parsed.type}/${parsed.id}`;
    const res = await fetch(embedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36'
      }
    });
    if (res.ok) {
      const html = await res.text();
      const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
      if (match) {
        const nextData = JSON.parse(match[1]);
        const entity = nextData?.props?.pageProps?.state?.data?.entity;
        if (entity) {
          const cover = entity.visualIdentity?.image?.[0]?.url || entity.coverArt?.sources?.[0]?.url || null;
          if (parsed.type === 'track') {
            const artist = (entity.artists || []).map((a) => a.name).join(', ');
            const name = entity.name || entity.title || 'Spotify 單曲';
            return {
              playlistTitle: null,
              tracks: [{
                id: `sp_${parsed.id}`,
                title: artist ? `${name} - ${artist}` : name,
                author: artist,
                url: rawUrl,
                searchQuery: `${name} ${artist} audio`,
                duration: Math.round((entity.duration || 0) / 1000),
                thumbnail: cover,
                source: 'spotify',
                needsYoutubeResolve: true,
                requestedBy
              }]
            };
          }

          if (Array.isArray(entity.trackList) && entity.trackList.length > 0) {
            const tracks = entity.trackList.slice(0, MAX_PLAYLIST_ITEMS).map((t, idx) => {
              const artist = t.subtitle || '';
              const name = t.title || `曲目 ${idx + 1}`;
              return {
                id: `sp_${parsed.id}_${idx}`,
                title: artist ? `${name} - ${artist}` : name,
                author: artist,
                url: rawUrl,
                searchQuery: `${name} ${artist} audio`,
                duration: Math.round((t.duration || 0) / 1000),
                thumbnail: cover,
                source: 'spotify',
                needsYoutubeResolve: true,
                requestedBy
              };
            });
            return { playlistTitle: entity.name || entity.title || 'Spotify 歌單', tracks };
          }
        }
      }
    }
  } catch {
    // 繼續嘗試 oEmbed 保底
  }

  // 2. 保底：Spotify oEmbed（保證單曲幾乎 100% 能抓到標題）
  const oembedRes = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(rawUrl)}`);
  if (!oembedRes.ok) {
    throw new Error('無法讀取這個 Spotify 連結（請確認歌單不是私人狀態）');
  }
  const oembed = await oembedRes.json();
  const title = oembed.title || 'Spotify 曲目';
  return {
    playlistTitle: null,
    tracks: [{
      id: `sp_${parsed.id}`,
      title,
      author: oembed.author_name || '',
      url: rawUrl,
      searchQuery: `${title} audio`,
      duration: 0,
      thumbnail: oembed.thumbnail_url || null,
      source: 'spotify',
      needsYoutubeResolve: true,
      requestedBy
    }]
  };
}

export async function resolveSpotify(rawUrl, requestedBy) {
  const parsed = parseSpotifyUrl(rawUrl);
  if (!parsed) throw new Error('Spotify 網址格式不支援（請貼單曲、專輯或公開歌單連結）');

  const token = await fetchSpotifyToken();
  if (token) {
    try {
      return await resolveSpotifyWithOfficialApi(parsed, token, requestedBy);
    } catch {
      // 若 API 失敗則自動降級免金鑰解析
    }
  }
  return await resolveSpotifyNoApi(parsed, rawUrl, requestedBy);
}

/**
 * 搜尋前 N 首 YouTube 候選歌曲（用於 /搜尋 下拉選單）
 */
export async function searchYouTubeCandidates(keyword, limit = 5, requestedBy = '') {
  const data = await runYtDlpJson([
    '--flat-playlist',
    '--dump-single-json',
    `ytsearch${limit}:${keyword}`
  ]);
  const entries = Array.isArray(data.entries) ? data.entries : [data];
  return entries
    .filter(Boolean)
    .slice(0, limit)
    .map((e) => normalizeYtDlpEntry(e, { source: 'youtube', requestedBy }));
}

/**
 * 將任意輸入（YouTube / Spotify / B站 / 其他網址 / 歌名）解析成標準曲目清單
 */
export async function resolveQuery(input, requestedBy = '') {
  const q = String(input || '').trim();
  const sourceType = detectSourceType(q);

  if (sourceType === 'spotify') {
    return await resolveSpotify(q, requestedBy);
  }

  if (sourceType === 'search') {
    const candidates = await searchYouTubeCandidates(q, 1, requestedBy);
    if (candidates.length === 0) throw new Error(`找不到「${q}」相關的歌曲`);
    return { playlistTitle: null, tracks: [candidates[0]] };
  }

  // YouTube 播放清單判斷（純 /playlist 連結）
  const isExplicitPlaylist =
    (sourceType === 'youtube' && /[?&]list=/.test(q) && !/[?&]v=/.test(q) && !/youtu\.be\//.test(q)) ||
    sourceType === 'bilibili';

  const args = isExplicitPlaylist
    ? ['--flat-playlist', '--playlist-end', String(MAX_PLAYLIST_ITEMS), '--dump-single-json', q]
    : ['--no-playlist', '--dump-single-json', q];

  const data = await runYtDlpJson(args);

  if (Array.isArray(data.entries) && data.entries.length > 0) {
    const tracks = data.entries
      .filter(Boolean)
      .slice(0, MAX_PLAYLIST_ITEMS)
      .map((entry) => normalizeYtDlpEntry(entry, { source: sourceType, requestedBy }));
    return {
      playlistTitle: tracks.length > 1 ? (data.title || '播放清單') : null,
      tracks
    };
  }

  return {
    playlistTitle: null,
    tracks: [normalizeYtDlpEntry(data, { source: sourceType, requestedBy })]
  };
}

/**
 * 真正開始播放前，確保 Spotify 曲目已轉成可播放的 YouTube 網址
 */
export async function preparePlayableTrack(track) {
  if (!track.needsYoutubeResolve && track.playableUrl) return track;
  if (!track.needsYoutubeResolve) {
    return { ...track, playableUrl: track.url };
  }

  const hits = await searchYouTubeCandidates(track.searchQuery || track.title, 1, track.requestedBy);
  if (hits.length === 0) {
    throw new Error(`找不到「${track.title}」的對應音軌`);
  }
  const yt = hits[0];
  return {
    ...track,
    youtubeId: yt.id,
    playableUrl: yt.url,
    duration: track.duration || yt.duration,
    thumbnail: track.thumbnail || yt.thumbnail,
    needsYoutubeResolve: false
  };
}

/**
 * 自動接歌電台：依據上一首歌從 YouTube Radio Mix 抓取未重複的下一首推薦歌
 */
export async function findAutoplayNextTrack(lastTrack, playedIdsSet) {
  if (!lastTrack) return null;

  let seedId = lastTrack.youtubeId || (lastTrack.source === 'youtube' ? lastTrack.id : null);
  if (!seedId || !/^[A-Za-z0-9_-]{11}$/.test(String(seedId))) {
    // 若上一首是 B站 或其他來源，先用歌名找一首 YouTube 種子
    const hits = await searchYouTubeCandidates(lastTrack.title, 2, '🤖 小愛自動接歌');
    const candidate = hits.find((h) => !playedIdsSet.has(h.id)) || hits[0];
    if (!candidate) return null;
    seedId = candidate.id;
  }

  const mixUrl = `https://www.youtube.com/watch?v=${seedId}&list=RD${seedId}`;
  const data = await runYtDlpJson([
    '--flat-playlist',
    '--playlist-end', '15',
    '--dump-single-json',
    mixUrl
  ]);

  const entries = Array.isArray(data.entries) ? data.entries : [];
  for (const entry of entries) {
    if (!entry || !entry.id) continue;
    if (entry.id === seedId || playedIdsSet.has(entry.id)) continue;
    return normalizeYtDlpEntry(entry, {
      source: 'youtube',
      requestedBy: '🤖 小愛自動接歌'
    });
  }
  return null;
}

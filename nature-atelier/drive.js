'use strict';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
const SUPPORTED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const SESSION_KEY = 'nature-atelier-drive-session-v1';

let tokenClient = null;
let accessToken = null;
let tokenExpiresAt = 0;
let hasAuthorizedOnce = false;
let workspace = {
  rootId: null,
  rootName: '',
  originalsId: null,
  thumbsId: null,
  indexFileId: null,
  configFileId: null
};

function restoreSavedSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    hasAuthorizedOnce = Boolean(saved.hasAuthorizedOnce);
    if (saved.accessToken && Number(saved.tokenExpiresAt) > Date.now() + 30_000) {
      accessToken = saved.accessToken;
      tokenExpiresAt = Number(saved.tokenExpiresAt);
    }
  } catch {}
}

function persistSession() {
  try {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        accessToken,
        tokenExpiresAt,
        hasAuthorizedOnce
      })
    );
  } catch {}
}

function clearSavedToken() {
  accessToken = null;
  tokenExpiresAt = 0;
  persistSession();
}

restoreSavedSession();

export function isSignedIn() {
  return Boolean(accessToken && Date.now() < tokenExpiresAt - 30_000);
}

export function hasSavedValidToken() {
  return isSignedIn();
}

export function getWorkspaceInfo() {
  return { ...workspace };
}

export function signOut() {
  if (accessToken && window.google?.accounts?.oauth2) {
    try {
      window.google.accounts.oauth2.revoke(accessToken, () => {});
    } catch {}
  }
  clearSavedToken();
  workspace = { rootId: null, rootName: '', originalsId: null, thumbsId: null, indexFileId: null, configFileId: null };
}

function waitForGIS(timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const start = Date.now();
    const timer = setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(new Error('無法載入 Google 登入元件，請確認網路連線正常。'));
      }
    }, 150);
  });
}

function requestTokenOnce(clientId, prompt) {
  return new Promise((resolve, reject) => {
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error) {
          const err = new Error('Google 授權失敗：' + (resp.error_description || resp.error));
          err.oauthError = resp.error;
          reject(err);
          return;
        }
        accessToken = resp.access_token;
        tokenExpiresAt = Date.now() + (Number(resp.expires_in) || 3500) * 1000;
        hasAuthorizedOnce = true;
        persistSession();
        resolve(accessToken);
      },
      error_callback: (err) => {
        reject(new Error('登入視窗已關閉或遭到封鎖：' + (err?.type || 'unknown')));
      }
    });
    tokenClient.requestAccessToken({ prompt });
  });
}

export async function signIn(clientId, prompt = 'auto') {
  if (!clientId || !clientId.trim()) {
    throw new Error('請先在「雲端與 AI 設定」填入 Google OAuth Client ID。');
  }
  if (isSignedIn() && prompt !== 'consent') {
    return accessToken;
  }
  await waitForGIS();
  if (prompt === 'auto') {
    const initialPrompt = hasAuthorizedOnce ? '' : 'select_account';
    try {
      return await requestTokenOnce(clientId, initialPrompt);
    } catch (err) {
      if (initialPrompt === '' && ['consent_required', 'interaction_required', 'login_required'].includes(err?.oauthError)) {
        return await requestTokenOnce(clientId, 'select_account');
      }
      throw err;
    }
  }
  return requestTokenOnce(clientId, prompt);
}

async function ensureToken(clientId) {
  if (isSignedIn()) return accessToken;
  if (!clientId) throw new Error('尚未登入 Google Drive，請先連線。');
  return signIn(clientId, '');
}

async function driveFetch(url, options = {}, clientId = '') {
  const token = await ensureToken(clientId);
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    clearSavedToken();
    throw new Error('Google 登入憑證已過期，請重新點擊「連線 Google Drive」。');
  }
  if (!res.ok) {
    let msg = `Google Drive 錯誤 (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) msg += '：' + errJson.error.message;
    } catch {}
    throw new Error(msg);
  }
  return res;
}

function escapeQuery(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function parseFolderIdFromInput(input) {
  const s = String(input || '').trim();
  const match = s.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  // Typical Drive ID is 25+ URL-safe chars without spaces
  if (/^[a-zA-Z0-9_-]{20,}$/.test(s)) return s;
  return null;
}

async function findOrCreateFolder(name, parentId = null) {
  let q = `mimeType='application/vnd.google-apps.folder' and name='${escapeQuery(name)}' and trashed=false`;
  if (parentId) q += ` and '${parentId}' in parents`;
  const listRes = await driveFetch(
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5`
  );
  const data = await listRes.json();
  if (data.files && data.files.length > 0) {
    return data.files[0];
  }
  const meta = {
    name,
    mimeType: 'application/vnd.google-apps.folder'
  };
  if (parentId) meta.parents = [parentId];
  const createRes = await driveFetch(`${DRIVE_API}/files?fields=id,name`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(meta)
  });
  return createRes.json();
}

export async function ensureWorkspace(folderInput = '內恰的收藏室') {
  const directId = parseFolderIdFromInput(folderInput);
  let root;
  if (directId) {
    const res = await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(directId)}?fields=id,name,mimeType,trashed`);
    const info = await res.json();
    if (info.trashed || info.mimeType !== 'application/vnd.google-apps.folder') {
      throw new Error('指定的 Google Drive ID 不是有效的資料夾。');
    }
    root = { id: info.id, name: info.name };
  } else {
    root = await findOrCreateFolder(folderInput.trim() || '內恰的收藏室');
  }

  const [originals, thumbs] = await Promise.all([
    findOrCreateFolder('originals', root.id),
    findOrCreateFolder('thumbs', root.id)
  ]);

  const jsonQuery = `(name='index.json' or name='config.json') and '${root.id}' in parents and trashed=false`;
  const jsonRes = await driveFetch(
    `${DRIVE_API}/files?q=${encodeURIComponent(jsonQuery)}&fields=files(id,name,modifiedTime)&pageSize=10`
  );
  const jsonData = await jsonRes.json();
  const filesList = jsonData.files || [];
  const indexFileId = filesList.find((f) => f.name === 'index.json')?.id || null;
  const configFileId = filesList.find((f) => f.name === 'config.json')?.id || null;

  workspace = {
    rootId: root.id,
    rootName: root.name,
    originalsId: originals.id,
    thumbsId: thumbs.id,
    indexFileId,
    configFileId
  };
  return { ...workspace };
}

async function saveJsonFileInRoot(fileName, existingFileId, obj) {
  const payload = JSON.stringify(obj);
  if (existingFileId) {
    await driveFetch(`${UPLOAD_API}/files/${existingFileId}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: payload
    });
    return existingFileId;
  }

  const boundary = '-------natureAtelierBoundary' + Date.now() + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({
    name: fileName,
    parents: [workspace.rootId],
    mimeType: 'application/json'
  });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${payload}\r\n` +
    `--${boundary}--`;

  const res = await driveFetch(`${UPLOAD_API}/files?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body
  });
  const created = await res.json();
  return created.id;
}

export async function loadCloudIndex() {
  if (!workspace.rootId) throw new Error('尚未初始化雲端資料夾');
  if (!workspace.indexFileId) {
    return [];
  }
  const res = await driveFetch(`${DRIVE_API}/files/${workspace.indexFileId}?alt=media`);
  const text = await res.text();
  if (!text.trim()) return [];
  const parsed = JSON.parse(text);
  return Array.isArray(parsed.photos) ? parsed.photos : [];
}

export async function saveCloudIndex(photos) {
  if (!workspace.rootId) throw new Error('尚未初始化雲端資料夾');
  workspace.indexFileId = await saveJsonFileInRoot('index.json', workspace.indexFileId, {
    format: 'nature-atelier-cloud',
    version: 2,
    updatedAt: Date.now(),
    photos
  });
  return workspace.indexFileId;
}

export async function loadCloudConfig() {
  if (!workspace.rootId || !workspace.configFileId) return null;
  try {
    const res = await driveFetch(`${DRIVE_API}/files/${workspace.configFileId}?alt=media`);
    const text = await res.text();
    if (!text.trim()) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function saveCloudConfig(config) {
  if (!workspace.rootId) throw new Error('尚未初始化雲端資料夾');
  workspace.configFileId = await saveJsonFileInRoot('config.json', workspace.configFileId, {
    format: 'nature-atelier-config',
    version: 1,
    updatedAt: Date.now(),
    ...config
  });
  return workspace.configFileId;
}

async function uploadBlobToFolder(blob, name, parentId, mimeType) {
  const boundary = '-------natureAtelierFile' + Math.random().toString(36).slice(2);
  const metaPart = JSON.stringify({
    name,
    parents: [parentId],
    mimeType: mimeType || blob.type || 'application/octet-stream'
  });

  const multipartBody = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaPart}\r\n`,
    `--${boundary}\r\nContent-Type: ${mimeType || blob.type || 'application/octet-stream'}\r\n\r\n`,
    blob,
    `\r\n--${boundary}--`
  ]);

  const res = await driveFetch(
    `${UPLOAD_API}/files?uploadType=multipart&fields=id,name,size,md5Checksum,thumbnailLink`,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipartBody
    }
  );
  return res.json();
}

export async function uploadCloudPhoto(photoMeta, originalBlob, thumbBlob) {
  if (!workspace.originalsId || !workspace.thumbsId) {
    throw new Error('雲端資料夾尚未就緒');
  }
  const origUploaded = await uploadBlobToFolder(
    originalBlob,
    photoMeta.title || `${photoMeta.id.slice(0, 12)}.png`,
    workspace.originalsId,
    photoMeta.type || originalBlob.type
  );

  let thumbDriveId = null;
  if (thumbBlob) {
    const thumbUploaded = await uploadBlobToFolder(
      thumbBlob,
      `${photoMeta.id}.webp`,
      workspace.thumbsId,
      'image/webp'
    );
    thumbDriveId = thumbUploaded.id;
  }

  return {
    ...photoMeta,
    driveFileId: origUploaded.id,
    thumbDriveId,
    md5: origUploaded.md5Checksum || photoMeta.md5 || ''
  };
}

async function listImagesInParent(parentId, onPage) {
  const files = [];
  let pageToken = '';
  const q = `'${parentId}' in parents and trashed=false and mimeType contains 'image/'`;
  do {
    const url =
      `${DRIVE_API}/files?q=${encodeURIComponent(q)}` +
      `&fields=${encodeURIComponent('nextPageToken,files(id,name,mimeType,size,md5Checksum,createdTime,imageMediaMetadata,thumbnailLink)')}` +
      `&pageSize=200` +
      (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
    const res = await driveFetch(url);
    const data = await res.json();
    if (Array.isArray(data.files)) {
      for (const f of data.files) {
        if (SUPPORTED_MIMES.has(f.mimeType)) files.push(f);
      }
    }
    pageToken = data.nextPageToken || '';
    if (onPage) onPage(files.length);
  } while (pageToken);
  return files;
}

/**
 * Scans both `originals/` and the root workspace folder so users can bulk-upload
 * 2,500+ photos directly from the Google Drive mobile app and import them in seconds.
 */
export async function scanWorkspaceForNewImages(existingPhotos, onProgress) {
  if (!workspace.rootId || !workspace.originalsId) {
    throw new Error('請先連線 Google Drive');
  }

  const knownIds = new Set(existingPhotos.map((p) => p.driveFileId).filter(Boolean));
  const knownMd5 = new Set(existingPhotos.map((p) => p.md5).filter(Boolean));

  if (onProgress) onProgress('正在掃描 originals/ 資料夾…');
  const origFiles = await listImagesInParent(workspace.originalsId, (n) => {
    if (onProgress) onProgress(`正在掃描 originals/：已發現 ${n} 張圖片…`);
  });

  if (onProgress) onProgress('正在掃描主資料夾根目錄…');
  const rootFiles = await listImagesInParent(workspace.rootId, (n) => {
    if (onProgress) onProgress(`正在掃描主資料夾：已發現 ${n} 張圖片…`);
  });

  const allFiles = [...origFiles, ...rootFiles];
  const added = [];
  let skipped = 0;

  for (let i = 0; i < allFiles.length; i++) {
    const f = allFiles[i];
    if (knownIds.has(f.id) || (f.md5Checksum && knownMd5.has(f.md5Checksum))) {
      skipped++;
      continue;
    }
    knownIds.add(f.id);
    if (f.md5Checksum) knownMd5.add(f.md5Checksum);

    added.push({
      id: f.md5Checksum ? `md5_${f.md5Checksum}` : `drv_${f.id}`,
      driveFileId: f.id,
      thumbDriveId: null,
      md5: f.md5Checksum || '',
      title: String(f.name || '未命名圖片').slice(0, 120),
      tags: [],
      source: '其他',
      description: '',
      favorite: false,
      createdAt: f.createdTime ? Date.parse(f.createdTime) || Date.now() : Date.now() + i,
      width: Number(f.imageMediaMetadata?.width) || 0,
      height: Number(f.imageMediaMetadata?.height) || 0,
      size: Number(f.size) || 0,
      type: f.mimeType || 'image/jpeg'
    });
  }

  return { added, skipped, totalFound: allFiles.length };
}

export async function fetchDriveMediaBlob(fileId) {
  const res = await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`);
  return res.blob();
}

export async function fetchDriveThumbnailBlob(photo) {
  // 1. Prefer dedicated WebP thumbnail in thumbs/
  if (photo.thumbDriveId) {
    try {
      return await fetchDriveMediaBlob(photo.thumbDriveId);
    } catch {}
  }

  // 2. Ask Drive for a fresh thumbnailLink (fast, ~20KB, avoids downloading 5MB original!)
  if (photo.driveFileId) {
    try {
      const metaRes = await driveFetch(
        `${DRIVE_API}/files/${encodeURIComponent(photo.driveFileId)}?fields=thumbnailLink`
      );
      const meta = await metaRes.json();
      if (meta.thumbnailLink) {
        const sizedUrl = meta.thumbnailLink.replace(/=s\d+$/, '=s500');
        const imgRes = await fetch(sizedUrl);
        if (imgRes.ok) {
          return await imgRes.blob();
        }
      }
    } catch {}

    // 3. Fallback: download original
    return await fetchDriveMediaBlob(photo.driveFileId);
  }

  return null;
}

export async function trashDriveFile(fileId) {
  if (!fileId) return;
  await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true })
  });
}

'use strict';

/**
 * Computes a 64-bit horizontal difference hash (dHash) as a 16-char hex string.
 * Fast, lightweight, and invariant to minor brightness/compression differences.
 */
export async function computeDHashFromImage(image) {
  const c = document.createElement('canvas');
  c.width = 9;
  c.height = 8;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, 9, 8);
  const { data } = ctx.getImageData(0, 0, 9, 8);

  const gray = new Float32Array(72);
  for (let i = 0; i < 72; i++) {
    const o = i * 4;
    gray[i] = data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114;
  }

  let hex = '';
  let nibble = 0;
  let bitCount = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const left = gray[y * 9 + x];
      const right = gray[y * 9 + x + 1];
      nibble = (nibble << 1) | (left > right ? 1 : 0);
      bitCount++;
      if (bitCount === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bitCount = 0;
      }
    }
  }
  return hex;
}

export async function computeDHashFromBlob(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await computeDHashFromImage(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const POPCOUNT4 = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

export function hammingDistanceHex(a, b) {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    const x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    dist += POPCOUNT4[x];
  }
  return dist;
}

/**
 * Groups photos whose 64-bit dHash Hamming distance is <= maxDistance
 * using Union-Find connected components, sorted with highest-quality/favorited first.
 */
export function groupSimilarPhotos(photosWithHash, maxDistance = 10) {
  const items = photosWithHash.filter((p) => typeof p.dhash === 'string' && p.dhash.length === 16);
  const n = items.length;
  if (n < 2) return [];

  // Pre-parse each 16-char hex hash into two 32-bit unsigned ints for ultra-fast 2500x2500 scan (<50ms)
  const hi = new Uint32Array(n);
  const lo = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    hi[i] = parseInt(items[i].dhash.slice(0, 8), 16) >>> 0;
    lo[i] = parseInt(items[i].dhash.slice(8, 16), 16) >>> 0;
  }

  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;

  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const pop32 = (v) => {
    v = v - ((v >>> 1) & 0x55555555);
    v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
    return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  };

  const minDist = new Int32Array(n).fill(64);

  for (let i = 0; i < n; i++) {
    const ahi = hi[i];
    const alo = lo[i];
    for (let j = i + 1; j < n; j++) {
      const d = pop32(ahi ^ hi[j]) + pop32(alo ^ lo[j]);
      if (d <= maxDistance) {
        union(i, j);
        if (d < minDist[i]) minDist[i] = d;
        if (d < minDist[j]) minDist[j] = d;
      }
    }
  }

  const buckets = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!buckets.has(r)) buckets.set(r, []);
    buckets.get(r).push({ photo: items[i], bestDist: minDist[i] });
  }

  const scorePhoto = (p) => {
    const favScore = p.favorite ? 1e12 : 0;
    const pixels = (Number(p.width) || 0) * (Number(p.height) || 0);
    const tagScore = (p.tags?.length || 0) * 1e6;
    const sizeScore = Number(p.size) || 0;
    return favScore + pixels * 100 + tagScore + sizeScore * 0.01;
  };

  const groups = [];
  for (const members of buckets.values()) {
    if (members.length < 2) continue;
    members.sort((a, b) => scorePhoto(b.photo) - scorePhoto(a.photo));
    const bestSimilarity = Math.round(((64 - Math.min(...members.map((m) => m.bestDist))) / 64) * 100);
    groups.push({
      photos: members.map((m) => m.photo),
      similarityPct: bestSimilarity
    });
  }

  groups.sort((a, b) => b.similarityPct - a.similarityPct || b.photos.length - a.photos.length);
  return groups;
}

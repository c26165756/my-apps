import test from 'node:test';
import assert from 'node:assert/strict';

import { verifyDiscordSignature } from '../src/discord.js';
import { buildCardSearchReply, buildDueScheduleReply, rankCards } from '../src/commands/card.js';
import { buildFlightListReply, filterActiveSnapshots } from '../src/commands/flight.js';
import { buildRandomDestinationReply, buildTripReply, summarizeTripData } from '../src/commands/trip.js';
import { COMMANDS } from '../scripts/register.js';
import worker from '../src/index.js';
import { handleXiaoaiCommand } from '../src/commands/xiaoai.js';

function bytesToHex(buf) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

test('Ed25519 Discord signature verification succeeds for valid signature and rejects tampered body', async () => {
  const keyPair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const rawPub = await crypto.subtle.exportKey('raw', keyPair.publicKey);
  const publicKeyHex = bytesToHex(rawPub);

  const timestamp = '1733700000';
  const rawBody = JSON.stringify({ type: 1 });
  const msg = new TextEncoder().encode(timestamp + rawBody);
  const sig = await crypto.subtle.sign('Ed25519', keyPair.privateKey, msg);
  const signatureHex = bytesToHex(sig);

  const ok = await verifyDiscordSignature({ publicKeyHex, signatureHex, timestamp, rawBody });
  assert.equal(ok, true);

  const tampered = await verifyDiscordSignature({
    publicKeyHex,
    signatureHex,
    timestamp,
    rawBody: JSON.stringify({ type: 2 })
  });
  assert.equal(tampered, false);
});

test('/card matches synonyms, excludes full cards from top pick, and gives split advice', () => {
  const mockData = {
    jpyRate: 4.86,
    syncedAt: '2026/12/09 09:00',
    cards: [
      { name: '中信uniopen卡', bank: '中國信託', rateNum: 11, cap: 3570, spent: 4000, remaining: 0, quotaStatus: '已達上限', keywords: '7-11, 康是美', cardState: '使用中' },
      { name: '星展傳說對決聯名卡', bank: '星展銀行', rateNum: 10, cap: 5555, spent: 2555, remaining: 3000, quotaStatus: '額度內正常使用', keywords: '蝦皮@10, 外送@10, Google Play@10', cardState: '使用中' },
      { name: '永豐現金回饋JCB卡', bank: '永豐銀行', rateNum: 5, cap: 10000, spent: 0, remaining: 10000, quotaStatus: '未動用', keywords: '蝦皮@5, 網購@5', cardState: '使用中' }
    ],
    bankSchedules: [
      { bank: '永豐銀行', schedule: '每月 5~6日', dueDay: 5 },
      { bank: '星展銀行', schedule: '每月 24日前後', dueDay: 24 }
    ],
    subscriptions: [{ item: 'Spotify', monthlyEst: 168, isAnnual: false }]
  };

  const ranked = rankCards(mockData.cards, '蝦皮購物');
  assert.equal(ranked[0].card.name, '星展傳說對決聯名卡');
  assert.equal(ranked[0].effectiveRate, 10);

  const reply = buildCardSearchReply(mockData, { query: '蝦皮', amount: 5000 });
  assert.match(reply.embeds[0].description, /拆刷建議/);
  assert.equal(reply.embeds[0].fields.length, 2);

  const dueReply = buildDueScheduleReply(mockData, {}, new Date('2026-12-23T01:00:00Z'));
  assert.match(dueReply.embeds[0].description, /還有 1 天/);
});

test('/flight filters expired snapshots, deduplicates routes, and highlights below-target deals', () => {
  const now = new Date('2026-12-09T01:00:00Z');
  const snapshots = [
    { origin: 'TPE', dest: 'NRT', destName: '東京成田', depDate: '2026-12-01', retDate: '2026-12-05', price: 6000, netPrice: 6000, belowTarget: true },
    { origin: 'TPE', dest: 'NRT', destName: '東京成田', depDate: '2027-01-10', retDate: '2027-01-15', price: 8200, netPrice: 7900, target: 8500, belowTarget: true, airline: '台灣虎航' },
    { origin: 'TPE', dest: 'NRT', destName: '東京成田', depDate: '2027-01-10', retDate: '2027-01-15', price: 9100, netPrice: 9100, target: 8500, belowTarget: false, airline: '樂桃' },
    { origin: 'RMQ', dest: 'OKA', destName: '沖繩那霸', depDate: '2027-02-01', retDate: '2027-02-05', price: 5200, netPrice: 5200, target: 5500, belowTarget: true, airline: '虎航' }
  ];

  const active = filterActiveSnapshots(snapshots, { now });
  assert.equal(active.length, 2);
  assert.equal(active[0].dest, 'OKA');

  const reply = buildFlightListReply({ snapshots, syncedAt: '2026/12/09' }, { belowOnly: true, now });
  assert.match(reply.embeds[0].description, /2 筆/);
});

test('/trip summarizes regions, countdowns, and rolls unvisited Japan prefecture', () => {
  const now = new Date('2026-12-09T01:00:00Z');
  const mockData = {
    regions: {
      'tw-08': { level: 5, wish: false },
      'jp-40': { level: 4, wish: false },
      'jp-34': { level: 0, wish: true }
    },
    countdowns: [
      { id: '1', title: '廣島岡山獨旅', date: '2026-12-19', icon: '✈️', note: '尾道拉麵！' },
      { id: '2', title: '過去活動', date: '2026-11-01', icon: '🎤' }
    ]
  };

  const s = summarizeTripData(mockData, now);
  assert.equal(s.twVisited, 1);
  assert.equal(s.jpVisited, 1);
  assert.equal(s.upcoming.length, 1);
  assert.equal(s.upcoming[0].daysLeft, 10);

  const reply = buildTripReply(mockData, {}, now);
  assert.match(reply.embeds[0].description, /倒數 \*\*10 天\*\*/);

  const roll = buildRandomDestinationReply(mockData);
  assert.match(roll.embeds[0].title, /小愛旅行雷達鎖定/);
});

test('Slash commands manifest has 4 valid commands', () => {
  assert.equal(COMMANDS.length, 4);
  assert.deepEqual(COMMANDS.map((c) => c.name), ['card', 'flight', 'trip', 'xiaoai']);
});

test('Worker fetch handles GET health check, invalid signature 401, and signed PING->PONG', async () => {
  const getRes = await worker.fetch(new Request('https://example.workers.dev/'), {}, { waitUntil() {} });
  assert.equal(getRes.status, 200);
  assert.match(await getRes.text(), /Xiaoai Discord Bot/);

  const badRes = await worker.fetch(
    new Request('https://example.workers.dev/', { method: 'POST', body: '{}' }),
    { DISCORD_PUBLIC_KEY: '00'.repeat(32) },
    { waitUntil() {} }
  );
  assert.equal(badRes.status, 401);

  const keyPair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const publicKeyHex = bytesToHex(await crypto.subtle.exportKey('raw', keyPair.publicKey));
  const timestamp = '1733700001';
  const rawBody = JSON.stringify({ type: 1 });
  const sigHex = bytesToHex(await crypto.subtle.sign('Ed25519', keyPair.privateKey, new TextEncoder().encode(timestamp + rawBody)));

  const pingRes = await worker.fetch(
    new Request('https://example.workers.dev/', {
      method: 'POST',
      headers: {
        'x-signature-ed25519': sigHex,
        'x-signature-timestamp': timestamp
      },
      body: rawBody
    }),
    { DISCORD_PUBLIC_KEY: publicKeyHex },
    { waitUntil() {} }
  );
  assert.equal(pingRes.status, 200);
  assert.deepEqual(await pingRes.json(), { type: 1 });
});

test('/xiaoai returns cheer, eat, and daily digest embeds cleanly', async () => {
  const cheer = await handleXiaoaiCommand({ mode: 'cheer', env: {} });
  assert.match(cheer.embeds[0].title, /小愛/);

  const eat = await handleXiaoaiCommand({ mode: 'eat', env: {} });
  assert.match(eat.embeds[0].title, /今天吃/);

  const daily = await handleXiaoaiCommand({ mode: 'daily', env: {} });
  assert.match(daily.embeds[0].title, /早安/);
});

test('/setup renders HTML page and rejects wrong Public Key on POST', async () => {
  const htmlRes = await worker.fetch(new Request('https://example.workers.dev/setup'), {}, { waitUntil() {} });
  assert.equal(htmlRes.status, 200);
  assert.match(await htmlRes.text(), /一鍵註冊 Slash 指令/);

  const badPost = await worker.fetch(
    new Request('https://example.workers.dev/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'register', publicKey: 'wrong' })
    }),
    { DISCORD_PUBLIC_KEY: 'expected-key' },
    { waitUntil() {} }
  );
  assert.equal(badPost.status, 401);
});



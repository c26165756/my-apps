import { COLORS } from './config.js';
import {
  editOriginalResponse,
  getOption,
  INTERACTION_TYPE,
  jsonResponse,
  postChannelMessage,
  RESPONSE_TYPE,
  verifyDiscordSignature
} from './discord.js';
import { registerDiscordCommands } from './commands-manifest.js';
import { handleCardCommand } from './commands/card.js';
import { handleFlightCommand } from './commands/flight.js';
import { handleTripCommand } from './commands/trip.js';
import { handleXiaoaiCommand } from './commands/xiaoai.js';
import { buildDailyDigestPayload } from './daily.js';

function timingSafeEqualStr(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (!s1 || s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function renderSetupHtml(env) {
  const checks = [
    ['DISCORD_PUBLIC_KEY', Boolean(env.DISCORD_PUBLIC_KEY)],
    ['DISCORD_APP_ID', Boolean(env.DISCORD_APP_ID)],
    ['DISCORD_BOT_TOKEN', Boolean(env.DISCORD_BOT_TOKEN)],
    ['CARD_ACCESS_KEY', Boolean(env.CARD_ACCESS_KEY)],
    ['FLIGHT_ACCESS_KEY', Boolean(env.FLIGHT_ACCESS_KEY)],
    ['TWJP_ACCESS_KEY', Boolean(env.TWJP_ACCESS_KEY)],
    ['DAILY_CHANNEL_ID', Boolean(env.DAILY_CHANNEL_ID)]
  ];
  const rows = checks
    .map(([k, ok]) => `<li><code>${k}</code>：${ok ? '✅ 已設定' : '⬜ 未設定'}</li>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>小愛 Discord Bot 設定控制台</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif; background: #0f1226; color: #f3f6ff; max-width: 560px; margin: 32px auto; padding: 0 18px; line-height: 1.6; }
    .card { background: #191f3d; border: 1px solid #2f3a6e; border-radius: 16px; padding: 20px; margin-bottom: 16px; }
    h1 { font-size: 22px; margin: 0 0 8px; color: #ff7eb6; }
    h2 { font-size: 16px; margin: 0 0 10px; color: #7ce8ff; }
    ul { margin: 0; padding-left: 20px; font-size: 14px; }
    label { display: block; font-size: 13px; margin: 10px 0 4px; color: #b7c4ea; }
    input { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 10px; border: 1px solid #3c4a87; background: #0d1124; color: #fff; font-size: 14px; }
    .btns { display: flex; gap: 10px; margin-top: 14px; flex-wrap: wrap; }
    button { flex: 1; min-width: 160px; padding: 11px 14px; border: 0; border-radius: 10px; font-weight: 700; cursor: pointer; font-size: 14px; }
    .primary { background: linear-gradient(135deg, #ff7eb6, #7ce8ff); color: #0b0e1e; }
    .secondary { background: #2b3563; color: #f3f6ff; }
    pre { background: #0b0e1e; padding: 12px; border-radius: 10px; overflow-x: auto; font-size: 13px; white-space: pre-wrap; margin-top: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>✨ 小愛個人管家 Bot 控制台</h1>
    <p style="margin:0;color:#b7c4ea;font-size:14px;">免開終端機！在這裡可以直接一鍵把 <code>/card</code>、<code>/flight</code>、<code>/trip</code>、<code>/xiaoai</code> 註冊進你的 Discord 伺服器。</p>
  </div>
  <div class="card">
    <h2>1. Cloudflare Secrets 檢查</h2>
    <ul>${rows}</ul>
  </div>
  <div class="card">
    <h2>2. 一鍵註冊指令＆測試日報</h2>
    <label for="pk">驗證用：請貼上你的 Discord Public Key（防外人誤按）</label>
    <input id="pk" type="password" placeholder="貼上 Discord Developer Portal 的 Public Key" />
    <label for="gid">Discord 伺服器 ID（選填：填入會立刻生效；留空則全域註冊）</label>
    <input id="gid" type="text" placeholder="例如：123456789012345678（右鍵點伺服器圖示 → 複製伺服器 ID）" />
    <div class="btns">
      <button class="primary" onclick="run('register')">✨ 一鍵註冊 Slash 指令</button>
      <button class="secondary" onclick="run('test_daily')">☀️ 測試發送早安日報</button>
    </div>
    <pre id="out">準備就緒，填入 Public Key 後即可操作～</pre>
  </div>
  <script>
    async function run(action) {
      const out = document.getElementById('out');
      out.textContent = '⏳ 執行中，請稍候...';
      try {
        const res = await fetch('/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            publicKey: document.getElementById('pk').value.trim(),
            guildId: document.getElementById('gid').value.trim()
          })
        });
        const data = await res.json();
        out.textContent = JSON.stringify(data, null, 2);
      } catch (err) {
        out.textContent = '❌ 錯誤：' + err.message;
      }
    }
  </script>
</body>
</html>`;
}

async function handleSetupPost(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: '無效的 JSON 格式' }, 400);
  }

  if (!env.DISCORD_PUBLIC_KEY) {
    return jsonResponse({ ok: false, error: 'Cloudflare 尚未設定 DISCORD_PUBLIC_KEY Secret' }, 400);
  }
  if (!timingSafeEqualStr(body.publicKey, env.DISCORD_PUBLIC_KEY)) {
    return jsonResponse({ ok: false, error: 'Public Key 驗證失敗，請確認貼上的是正確的 Discord Public Key' }, 401);
  }

  try {
    if (body.action === 'register') {
      const registered = await registerDiscordCommands({
        appId: env.DISCORD_APP_ID,
        botToken: env.DISCORD_BOT_TOKEN,
        guildId: body.guildId || ''
      });
      return jsonResponse({
        ok: true,
        message: `✅ 成功註冊 ${registered.length} 個指令！現在可以去 Discord 輸入 / 試試看囉！`,
        commands: registered.map((c) => `/${c.name}`)
      });
    }

    if (body.action === 'test_daily') {
      if (!env.DISCORD_BOT_TOKEN || !env.DAILY_CHANNEL_ID) {
        return jsonResponse({
          ok: false,
          error: '請先在 Cloudflare Secrets 設定 DISCORD_BOT_TOKEN 與 DAILY_CHANNEL_ID'
        }, 400);
      }
      const payload = await buildDailyDigestPayload(env);
      await postChannelMessage(env.DISCORD_BOT_TOKEN, env.DAILY_CHANNEL_ID, payload);
      return jsonResponse({ ok: true, message: '☀️ 已成功發送測試早安日報到你的 Discord 頻道！' });
    }

    return jsonResponse({ ok: false, error: '未知操作：' + body.action }, 400);
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err?.message || err) }, 500);
  }
}

async function executeInteraction(interaction, env) {
  try {
    if (interaction.type === INTERACTION_TYPE.APPLICATION_COMMAND) {
      const name = interaction.data?.name;
      if (name === 'card') {
        return await handleCardCommand({
          query: getOption(interaction, 'query') || '',
          amount: Number(getOption(interaction, 'amount')) || 0,
          mode: getOption(interaction, 'mode') || 'tw',
          env
        });
      }
      if (name === 'flight') {
        return await handleFlightCommand({
          dest: getOption(interaction, 'dest') || '',
          belowOnly: Boolean(getOption(interaction, 'below_only')),
          mode: getOption(interaction, 'mode') || 'list',
          env
        });
      }
      if (name === 'trip') {
        return await handleTripCommand({
          mode: getOption(interaction, 'mode') || 'home',
          env
        });
      }
      if (name === 'xiaoai') {
        return await handleXiaoaiCommand({
          mode: getOption(interaction, 'mode') || 'cheer',
          env
        });
      }
      return { content: `小愛還沒學過 \`/${name}\` 這個指令喔～` };
    }

    if (interaction.type === INTERACTION_TYPE.MESSAGE_COMPONENT) {
      const customId = String(interaction.data?.custom_id || '');
      const [scope, action] = customId.split(':');
      if (scope === 'card') {
        return await handleCardCommand({ mode: action, env });
      }
      if (scope === 'flight') {
        if (action === 'below') return await handleFlightCommand({ belowOnly: true, env });
        return await handleFlightCommand({ mode: action, env });
      }
      if (scope === 'trip') {
        return await handleTripCommand({ mode: action, env });
      }
      if (scope === 'xiaoai') {
        return await handleXiaoaiCommand({ mode: action, env });
      }
    }

    return { content: '小愛收到一個未知的互動請求。' };
  } catch (err) {
    return {
      embeds: [{
        color: COLORS.RED,
        title: '⚠️ 小愛執行指令時遇到一點狀況',
        description: `\`\`\`\n${String(err?.message || err).slice(0, 600)}\n\`\`\``
      }]
    };
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 瀏覽器免終端機設定控制台 (/setup)
    if (url.pathname === '/setup') {
      if (request.method === 'GET') {
        return new Response(renderSetupHtml(env), {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }
      if (request.method === 'POST') {
        return await handleSetupPost(request, env);
      }
      return new Response('Method Not Allowed', { status: 405 });
    }

    if (request.method === 'GET') {
      return new Response('✨ Xiaoai Discord Bot is online! Visit /setup to register commands.', {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }

    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const signature = request.headers.get('x-signature-ed25519');
    const timestamp = request.headers.get('x-signature-timestamp');
    const rawBody = await request.text();

    const isValid = await verifyDiscordSignature({
      publicKeyHex: env.DISCORD_PUBLIC_KEY,
      signatureHex: signature,
      timestamp,
      rawBody
    });

    if (!isValid) {
      return new Response('Invalid request signature', { status: 401 });
    }

    let interaction;
    try {
      interaction = JSON.parse(rawBody);
    } catch {
      return new Response('Invalid JSON', { status: 400 });
    }

    // Discord 驗證 Endpoint 存活用的 PING
    if (interaction.type === INTERACTION_TYPE.PING) {
      return jsonResponse({ type: RESPONSE_TYPE.PONG });
    }

    // 使用 Deferred Response 立刻回應 Discord（<50ms，避免 GAS 冷啟動超過 3 秒限制）
    const appId = interaction.application_id || env.DISCORD_APP_ID;
    const token = interaction.token;

    if (interaction.type === INTERACTION_TYPE.APPLICATION_COMMAND) {
      ctx.waitUntil((async () => {
        const payload = await executeInteraction(interaction, env);
        await editOriginalResponse(appId, token, payload);
      })());
      return jsonResponse({ type: RESPONSE_TYPE.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE });
    }

    if (interaction.type === INTERACTION_TYPE.MESSAGE_COMPONENT) {
      ctx.waitUntil((async () => {
        const payload = await executeInteraction(interaction, env);
        await editOriginalResponse(appId, token, payload);
      })());
      return jsonResponse({ type: RESPONSE_TYPE.DEFERRED_UPDATE_MESSAGE });
    }

    return jsonResponse({ content: 'Unsupported interaction type' }, 400);
  },

  async scheduled(_event, env, ctx) {
    if (!env.DISCORD_BOT_TOKEN || !env.DAILY_CHANNEL_ID) {
      console.log('Skip daily digest: DISCORD_BOT_TOKEN or DAILY_CHANNEL_ID not configured.');
      return;
    }
    ctx.waitUntil((async () => {
      const payload = await buildDailyDigestPayload(env);
      await postChannelMessage(env.DISCORD_BOT_TOKEN, env.DAILY_CHANNEL_ID, payload);
    })());
  }
};

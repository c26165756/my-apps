export const INTERACTION_TYPE = {
  PING: 1,
  APPLICATION_COMMAND: 2,
  MESSAGE_COMPONENT: 3
};

export const RESPONSE_TYPE = {
  PONG: 1,
  CHANNEL_MESSAGE_WITH_SOURCE: 4,
  DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE: 5,
  DEFERRED_UPDATE_MESSAGE: 6,
  UPDATE_MESSAGE: 7
};

export const COMPONENT_TYPE = {
  ACTION_ROW: 1,
  BUTTON: 2
};

export const BUTTON_STYLE = {
  PRIMARY: 1,
  SECONDARY: 2,
  SUCCESS: 3,
  DANGER: 4,
  LINK: 5
};

export const MESSAGE_FLAGS = {
  EPHEMERAL: 1 << 6
};

export function hexToBytes(hex) {
  const clean = String(hex || '').trim();
  if (clean.length % 2 !== 0) throw new Error('Invalid hex length');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * 使用 Web Crypto API 驗證 Discord Interaction 的 Ed25519 簽章
 */
export async function verifyDiscordSignature({ publicKeyHex, signatureHex, timestamp, rawBody }) {
  if (!publicKeyHex || !signatureHex || !timestamp) return false;
  try {
    const keyBytes = hexToBytes(publicKeyHex);
    const sigBytes = hexToBytes(signatureHex);
    const msgBytes = new TextEncoder().encode(timestamp + rawBody);

    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyBytes,
      { name: 'Ed25519' },
      false,
      ['verify']
    );
    return await crypto.subtle.verify('Ed25519', cryptoKey, sigBytes, msgBytes);
  } catch {
    return false;
  }
}

export function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

export function button({ label, customId, style = BUTTON_STYLE.SECONDARY, url = null, emoji = null }) {
  const btn = {
    type: COMPONENT_TYPE.BUTTON,
    style: url ? BUTTON_STYLE.LINK : style,
    label
  };
  if (url) btn.url = url;
  else btn.custom_id = customId;
  if (emoji) btn.emoji = typeof emoji === 'string' ? { name: emoji } : emoji;
  return btn;
}

export function actionRow(components) {
  return {
    type: COMPONENT_TYPE.ACTION_ROW,
    components
  };
}

/** 更新 Deferred Interaction 回覆 */
export async function editOriginalResponse(appId, interactionToken, payload) {
  const url = `https://discord.com/api/v10/webhooks/${appId}/${interactionToken}/messages/@original`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const txt = await res.text();
    console.error('Discord editOriginalResponse failed:', res.status, txt);
  }
  return res;
}

/** 主動發送訊息到指定 Discord 頻道（用於每日早安日報） */
export async function postChannelMessage(botToken, channelId, payload) {
  const url = `https://discord.com/api/v10/channels/${channelId}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bot ${botToken}`
    },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Discord 發送頻道訊息失敗 (HTTP ${res.status}): ${txt}`);
  }
  return res.json();
}

export function getOption(interaction, name) {
  const opts = interaction?.data?.options || [];
  const found = opts.find((o) => o.name === name);
  return found ? found.value : undefined;
}

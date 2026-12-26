'use strict';

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const PRESET_GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite（推薦：極速省額度）', group: 'lite' },
  { id: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite（輕量穩定）', group: 'lite' },
  { id: 'gemini-2.0-flash-lite', label: 'gemini-2.0-flash-lite（超低價輕量）', group: 'lite' },
  { id: 'gemini-3.6-flash', label: 'gemini-3.6-flash（精準辨識細節）', group: 'flash' },
  { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash（進階 Flash）', group: 'flash' },
  { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash（標準 Flash）', group: 'flash' },
  { id: 'gemini-2.0-flash', label: 'gemini-2.0-flash（經典 Flash）', group: 'flash' },
  { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro（高精度 Pro）', group: 'pro' }
];

export function classifyModelGroup(id) {
  const m = String(id || '').toLowerCase();
  if (m.includes('flash-lite') || m.includes('lite')) return 'lite';
  if (m.includes('flash')) return 'flash';
  if (m.includes('pro')) return 'pro';
  return 'other';
}

// Official Gemini Developer API paid-tier pricing (USD per 1M tokens)
export function getModelPricing(model, nowMs = Date.now()) {
  const m = String(model || DEFAULT_GEMINI_MODEL).toLowerCase();
  const after2027 = nowMs >= Date.UTC(2027, 0, 1);

  if (m.includes('2.5-flash-lite')) {
    return { inputPer1M: 0.10, cachedInputPer1M: 0.01, outputPer1M: 0.40 };
  }
  if (m.includes('2.0-flash-lite')) {
    return { inputPer1M: 0.075, cachedInputPer1M: 0.0075, outputPer1M: 0.30 };
  }
  if (m.includes('2.5-flash')) {
    return { inputPer1M: 0.30, cachedInputPer1M: 0.03, outputPer1M: 2.50 };
  }
  if (m.includes('2.0-flash')) {
    return { inputPer1M: 0.10, cachedInputPer1M: 0.025, outputPer1M: 0.40 };
  }
  if (m.includes('3.1-flash-lite')) {
    return { inputPer1M: 0.25, cachedInputPer1M: 0.025, outputPer1M: 1.50 };
  }
  if (m.includes('3.5-flash-lite') || m.includes('flash-lite')) {
    return { inputPer1M: 0.30, cachedInputPer1M: 0.03, outputPer1M: 2.50 };
  }
  if (/3\.[678]-flash/.test(m)) {
    return after2027
      ? { inputPer1M: 1.50, cachedInputPer1M: 0.15, outputPer1M: 7.50 }
      : { inputPer1M: 0.75, cachedInputPer1M: 0.075, outputPer1M: 3.75 };
  }
  if (m.includes('3.5-flash')) {
    return { inputPer1M: 1.50, cachedInputPer1M: 0.15, outputPer1M: 9.00 };
  }
  if (m.includes('3-flash') || m.includes('3.0-flash')) {
    return { inputPer1M: 0.50, cachedInputPer1M: 0.05, outputPer1M: 3.00 };
  }
  if (m.includes('gemini-4')) {
    return { inputPer1M: 1.50, cachedInputPer1M: 0.15, outputPer1M: 7.50 };
  }
  if (m.includes('-pro')) {
    return { inputPer1M: 2.00, cachedInputPer1M: 0.20, outputPer1M: 12.00 };
  }
  return { inputPer1M: 0.30, cachedInputPer1M: 0.03, outputPer1M: 2.50 };
}

export function estimateUsageCost(model, usageMetadata, nowMs = Date.now()) {
  const u = usageMetadata && typeof usageMetadata === 'object' ? usageMetadata : {};
  const promptTokens = Math.max(0, Number(u.promptTokenCount) || 0);
  const cachedTokens = Math.min(promptTokens, Math.max(0, Number(u.cachedContentTokenCount) || 0));
  const uncachedInputTokens = Math.max(0, promptTokens - cachedTokens);
  const candidatesTokens = Math.max(0, Number(u.candidatesTokenCount) || 0);
  const thoughtsTokens = Math.max(0, Number(u.thoughtsTokenCount) || 0);
  // Google bills thinking tokens at the output token rate
  const outputTokens = candidatesTokens + thoughtsTokens;
  const totalTokens = Math.max(promptTokens + outputTokens, Number(u.totalTokenCount) || 0);

  const rate = getModelPricing(model, nowMs);
  const costUsd =
    (uncachedInputTokens * rate.inputPer1M +
      cachedTokens * rate.cachedInputPer1M +
      outputTokens * rate.outputPer1M) /
    1_000_000;

  return {
    model: String(model || DEFAULT_GEMINI_MODEL),
    promptTokens,
    cachedTokens,
    outputTokens,
    thoughtsTokens,
    totalTokens,
    costUsd
  };
}

export function estimatePerImageCostUsd(model, nowMs = Date.now()) {
  // Baseline for our system prompt + compact thumbnail (~1100 input, ~110 output tokens)
  return estimateUsageCost(
    model,
    { promptTokenCount: 1100, candidatesTokenCount: 90, thoughtsTokenCount: 20 },
    nowMs
  ).costUsd;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('無法讀取圖片內容'));
    reader.readAsDataURL(blob);
  });
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('已中止');
      err.aborted = true;
      return reject(err);
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error('已中止');
      err.aborted = true;
      reject(err);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function buildThinkingConfig(model) {
  const m = String(model || '').toLowerCase();
  if (/^gemini-(3\.5-flash-lite|3\.1-flash-lite|3\.6-flash|3\.5-flash|3-flash)/.test(m)) {
    return { thinkingLevel: 'minimal' };
  }
  if (/^gemini-(3\.8-flash|4-)/.test(m)) {
    return { thinkingLevel: 'low' };
  }
  return null;
}

function makeApiError(message, { status = 0, fatal = false } = {}) {
  const err = new Error(message);
  err.status = status;
  err.fatal = fatal;
  return err;
}

function isQuotaExhausted429(errText) {
  return /limit:\s*0|perday|daily|spend\s*cap|billing|quota\s*exceeded/i.test(String(errText || ''));
}

export async function fetchAvailableGeminiModels(apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) throw makeApiError('請先填入 Gemini API Key，才能載入可用模型。', { status: 401, fatal: true });

  const allModels = [];
  let pageToken = '';
  for (let page = 0; page < 5; page++) {
    const qs = new URLSearchParams({ pageSize: '100' });
    if (pageToken) qs.set('pageToken', pageToken);
    const res = await fetch(`${GEMINI_ENDPOINT}?${qs.toString()}`, {
      method: 'GET',
      headers: { 'x-goog-api-key': key }
    });
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        if (errJson?.error?.message) detail = String(errJson.error.message);
      } catch {}
      throw makeApiError(`無法取得模型清單 (${res.status})${detail ? '：' + detail : ''}`, { status: res.status, fatal: true });
    }
    const data = await res.json();
    if (Array.isArray(data?.models)) allModels.push(...data.models);
    pageToken = String(data?.nextPageToken || '').trim();
    if (!pageToken) break;
  }

  const seen = new Set();
  const filtered = [];
  for (const m of allModels) {
    const id = String(m.name || '').replace(/^models\//, '').trim();
    if (!id || seen.has(id)) continue;
    const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
    if (!id.startsWith('gemini-') || !methods.includes('generateContent')) continue;
    if (/embedding|aqa|tts|imagen|veo|native-audio|robotics|computer-use|deep-research|-image\b|image-generation/i.test(id)) continue;
    seen.add(id);
    const display = m.displayName && m.displayName.toLowerCase() !== id.toLowerCase()
      ? `${id}（${m.displayName}）`
      : id;
    filtered.push({
      id,
      label: display,
      group: classifyModelGroup(id)
    });
  }

  const groupRank = { lite: 1, flash: 2, pro: 3, other: 4 };
  filtered.sort((a, b) => (groupRank[a.group] || 4) - (groupRank[b.group] || 4) || b.id.localeCompare(a.id, undefined, { numeric: true }));
  return filtered;
}

export async function testGeminiConnection({ apiKey, model = DEFAULT_GEMINI_MODEL }) {
  const key = String(apiKey || '').trim();
  if (!key) throw makeApiError('請先填入 Gemini API Key。', { status: 401, fatal: true });

  const start = Date.now();
  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`;
  const generationConfig = { maxOutputTokens: 8, temperature: 0 };
  const thinkingConfig = buildThinkingConfig(model);
  if (thinkingConfig) generationConfig.thinkingConfig = thinkingConfig;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: '請只回覆 OK' }] }],
      generationConfig
    })
  });
  if (!res.ok) {
    let detail = '';
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) detail = String(errJson.error.message);
    } catch {}
    if (res.status === 404) {
      throw makeApiError(`找不到模型「${model}」(404)，請按「載入可用模型」或切換其他模型。`, { status: 404, fatal: true });
    }
    throw makeApiError(`連線失敗 (${res.status})${detail ? '：' + detail : ''}`, { status: res.status, fatal: true });
  }
  let usage = null;
  try {
    const data = await res.json();
    usage = estimateUsageCost(model, data?.usageMetadata);
  } catch {}
  return { ok: true, latencyMs: Date.now() - start, model, usage };
}

function buildPrompt(groups, customTags = [], allowNewTags = false) {
  const groupLines = Object.entries(groups)
    .map(([k, list]) => `- ${k}：${list.join('、')}`)
    .join('\n');
  const customLine =
    allowNewTags && customTags.length
      ? `- 使用者常用自訂標籤：${customTags.slice(0, 30).join('、')}`
      : '';

  const tagRule = allowNewTags
    ? '2. 優先從上述候選標籤中挑選精確字詞；若畫面有非常明顯的特色不在清單中，最多補充 1 個簡短繁體中文標籤（6 字以內）。'
    : '2. **嚴格限定只能從上述候選標籤中選擇精確字詞，絕對不要自創清單以外的新標籤！** 額外的服裝顏色、表情、配件等細節請寫在 description 裡即可（方便文字搜尋）。';

  return `你是一個專門整理《賽馬娘 Pretty Derby》二創與 AI 生成圖片的分類助手。這座圖庫主要收藏以下三位賽馬娘，請務必依照外型特徵仔細區分，切勿把其他角色一律誤判成內恰：

【主要角色辨識特徵】
1. 內恰（優秀素質 / Nice Nature / ナイスネイチャ）：
   - 髮色與髮型：紅棕色／橘栗色馬耳與蓬鬆中長髮、側馬尾或低雙馬尾，常戴綠色／紅綠配色髮飾或蝴蝶結（常飾於右耳側）。
   - 瞳色：琥珀色／金棕色／暖茶色眼睛。
   - 常見風格：綠白紅配色決勝服、溫柔或略帶害羞表情。
2. 杏目（Almond Eye / アーモンドアイ / 愛醬）：
   - 髮色與髮型：淺棕色／米棕色長髮，**內側帶有明顯的天藍色／水藍色內層挑染（sky blue inner hair）**，頭頂常戴白色大蝴蝶結，右側有小髮夾。
   - 瞳色：**亮眼的藍紫色漸層大眼，瞳孔內常帶有閃亮星芒／白色星形高光**。
   - 常見風格：粉藍、白、黑偶像風決勝服搭配腰間大紅蝴蝶結、優等生氣質。
3. 潘朵拉（Fusaichi Pandora / フサイチパンドラ / 伏賽奇潘朵拉）：
   - 髮色與髮型：**金色／淺金栗色華麗雙馬尾（twintails），瀏海正中央帶有一小縷白色挑染**；雙耳常戴**右紅左黃（或紅黃配色）耳罩／耳飾**。
   - 瞳色：**亮粉紅色／桃紅色（hot pink）**大眼。
   - 常見風格：白、粉紅、紅配色的甜美公主辣妹風（hime-kei）蕾絲蝴蝶結、自信活潑或俏皮吐舌表情。

請仔細觀察這張圖片，從以下候選標籤中選出「確實符合畫面內容」的標籤（可複選，寧缺勿濫，不要硬猜沒有出現的元素）：
${groupLines}
${customLine}

規則：
1. 角色請根據上述髮色、挑染、瞳色與耳飾特徵準確標記「內恰」、「杏目」、「潘朵拉」或候選清單中其他確實出現的角色（若同框出現多位角色，請同時標出所有出現的角色名稱，並加上「多人」；若不確定或非清單角色請勿硬猜）。
${tagRule}
3. 場景請務必區分室內與戶外（若背景有藍天、草地、跑道、賽場等戶外元素，切勿誤標「室內」）。
4. 同時用一句簡短的繁體中文（30 字以內）描述畫面（包含正確的角色名、顏色、表情、服裝、動作、場景），放入 description。
5. 請嚴格回傳 JSON，不要包含 Markdown 標記以外的多餘文字，格式如下：
{"tags": ["杏目", "禮服", "坐著"], "description": "杏目穿著白色禮服坐在沙發上微笑"}`;
}

export async function analyzeImageWithGemini({
  blob,
  apiKey,
  model = DEFAULT_GEMINI_MODEL,
  groups,
  customTags = [],
  allowNewTags = false,
  signal
}) {
  if (!apiKey || !apiKey.trim()) {
    throw makeApiError('請先在「雲端與 AI 設定」填入 Gemini API Key。', { status: 401, fatal: true });
  }

  const base64Data = await blobToBase64(blob);
  const mimeType = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/webp';
  const prompt = buildPrompt(groups, customTags, allowNewTags);
  const allowedStandardSet = new Set(Object.values(groups).flat());

  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`;
  const generationConfig = {
    responseMimeType: 'application/json'
  };
  const thinkingConfig = buildThinkingConfig(model);
  if (thinkingConfig) {
    generationConfig.thinkingConfig = thinkingConfig;
  }

  const body = {
    systemInstruction: {
      parts: [{ text: prompt }]
    },
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType, data: base64Data } },
          { text: '請依系統規則分析這張圖片，並只回傳 JSON。' }
        ]
      }
    ],
    generationConfig
  };

  let attempt = 0;
  const maxAttempts = 3;

  while (attempt < maxAttempts) {
    attempt++;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim()
      },
      body: JSON.stringify(body),
      signal
    });

    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        if (errJson?.error?.message) detail = String(errJson.error.message);
      } catch {}

      if (res.status === 429) {
        if (isQuotaExhausted429(detail)) {
          throw makeApiError(
            `Gemini API 額度或消費上限已滿 (429)：${detail || '請檢查 Google AI Studio 額度／月消費上限設定。'}`,
            { status: 429, fatal: true }
          );
        }
        if (attempt < maxAttempts) {
          await sleep(8000 * attempt, signal);
          continue;
        }
        throw makeApiError('Gemini API 請求過於頻繁 (429)，請稍後再試或關閉極速併發模式。', {
          status: 429,
          fatal: false
        });
      }

      if (res.status === 402) {
        throw makeApiError(
          `Gemini API 預付餘額不足 (402)：Prepay 帳戶餘額為 $0 時會暫停套用抵免額，請至 AI Studio Billing 確認。${detail ? '（' + detail + '）' : ''}`,
          { status: 402, fatal: true }
        );
      }

      if (res.status === 401 || res.status === 403) {
        throw makeApiError(
          `Gemini API 金鑰無效或權限遭拒 (${res.status})：請檢查 API Key、專案帳單綁定與網域限制。${detail ? '（' + detail + '）' : ''}`,
          { status: res.status, fatal: true }
        );
      }

      if (res.status === 404) {
        throw makeApiError(
          `找不到模型「${model}」(404)：請在設定改用 gemini-3.5-flash-lite 或 gemini-3.6-flash。${detail ? '（' + detail + '）' : ''}`,
          { status: 404, fatal: true }
        );
      }

      throw makeApiError(`Gemini API 錯誤 (${res.status})${detail ? '：' + detail : ''}`, {
        status: res.status,
        fatal: false
      });
    }

    const data = await res.json();
    const outParts = data?.candidates?.[0]?.content?.parts || [];
    const rawText = outParts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('\n')
      .trim();
    if (!rawText) {
      const reason = data?.candidates?.[0]?.finishReason || '無回應';
      throw new Error(`AI 未回傳結果（${reason}）`);
    }

    let parsed;
    try {
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error('AI 回傳格式無法解析：' + rawText.slice(0, 120));
    }

    let tags = Array.isArray(parsed.tags)
      ? [...new Set(parsed.tags.filter((t) => typeof t === 'string').map((t) => t.trim().slice(0, 30)).filter(Boolean))]
      : [];
    if (!allowNewTags) {
      tags = tags.filter((t) => allowedStandardSet.has(t));
    }
    const description = typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 300) : '';
    const usage = estimateUsageCost(model, data?.usageMetadata);

    return { tags, description, usage };
  }

  throw makeApiError('Gemini API 請求過於頻繁，請稍後再試或調大間隔秒數。', { status: 429, fatal: false });
}

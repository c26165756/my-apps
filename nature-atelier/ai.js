'use strict';

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildPrompt(groups, customTags = []) {
  const groupLines = Object.entries(groups)
    .map(([k, list]) => `- ${k}：${list.join('、')}`)
    .join('\n');
  const customLine = customTags.length
    ? `- 使用者常用自訂標籤：${customTags.slice(0, 40).join('、')}`
    : '';

  return `你是一個專門整理《賽馬娘 Pretty Derby》二創與 AI 生成圖片的分類助手，圖庫主角大多是「內恰」（優秀素質 / Nice Nature，特徵：紅棕色馬耳與蓬鬆雙馬尾/馬尾、綠白色或紅綠配色、溫柔或害羞表情）。

請仔細觀察這張圖片，從以下候選標籤中選出「確實符合畫面內容」的標籤（可複選，寧缺勿濫，不要硬猜沒有出現的元素）：
${groupLines}
${customLine}

規則：
1. 若畫面中是紅棕髮馬娘（優秀素質 / 內恰），角色請加上「內恰」。若出現兩位以上人物，加上「多人」。
2. 只能回傳上述候選標籤中的精確字詞；若畫面有非常明顯的特色不在清單中，最多補充 1~2 個簡短繁體中文標籤（6 字以內）。
3. 同時用一句簡短的繁體中文（30 字以內）描述畫面（服裝、動作、場景），放入 description。
4. 請嚴格回傳 JSON，不要包含 Markdown 標記以外的多餘文字，格式如下：
{"tags": ["內恰", "禮服", "坐著"], "description": "內恰穿著綠色禮服坐在沙發上微笑"}`;
}

export async function analyzeImageWithGemini({
  blob,
  apiKey,
  model = 'gemini-3.5-flash-lite',
  groups,
  customTags = []
}) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('請先在「雲端與 AI 設定」填入 Gemini API Key。');
  }

  const base64Data = await blobToBase64(blob);
  const mimeType = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/webp';
  const prompt = buildPrompt(groups, customTags);

  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
  const body = {
    contents: [
      {
        parts: [
          { text: prompt },
          { inlineData: { mimeType, data: base64Data } }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json'
    }
  };

  let attempt = 0;
  const maxAttempts = 3;

  while (attempt < maxAttempts) {
    attempt++;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (res.status === 429 && attempt < maxAttempts) {
      // Rate limited on Free Tier — wait and retry
      await sleep(8000 * attempt);
      continue;
    }

    if (!res.ok) {
      let errMsg = `Gemini API 錯誤 (${res.status})`;
      try {
        const errJson = await res.json();
        if (errJson?.error?.message) errMsg += '：' + errJson.error.message;
      } catch {}
      throw new Error(errMsg);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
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

    const tags = Array.isArray(parsed.tags)
      ? [...new Set(parsed.tags.filter((t) => typeof t === 'string').map((t) => t.trim().slice(0, 30)).filter(Boolean))]
      : [];
    const description = typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 300) : '';

    return { tags, description };
  }

  throw new Error('Gemini API 請求過於頻繁，請稍後再試或調大間隔秒數。');
}

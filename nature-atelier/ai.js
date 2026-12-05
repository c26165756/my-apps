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
  model = 'gemini-3.5-flash-lite',
  groups,
  customTags = [],
  allowNewTags = false
}) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('請先在「雲端與 AI 設定」填入 Gemini API Key。');
  }

  const base64Data = await blobToBase64(blob);
  const mimeType = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/webp';
  const prompt = buildPrompt(groups, customTags, allowNewTags);
  const allowedStandardSet = new Set(Object.values(groups).flat());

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

    let tags = Array.isArray(parsed.tags)
      ? [...new Set(parsed.tags.filter((t) => typeof t === 'string').map((t) => t.trim().slice(0, 30)).filter(Boolean))]
      : [];
    if (!allowNewTags) {
      tags = tags.filter((t) => allowedStandardSet.has(t));
    }
    const description = typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 300) : '';

    return { tags, description };
  }

  throw new Error('Gemini API 請求過於頻繁，請稍後再試或調大間隔秒數。');
}

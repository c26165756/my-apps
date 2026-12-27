/* ==========================================================================
   昕 × 小愛・台日制縣地圖 主應用程式邏輯 (app.js)
   ========================================================================== */
(function () {
  'use strict';

  const DATA = window.TWJP_DATA;
  if (!DATA) {
    console.error('TWJP_DATA 未載入，無法啟動地圖應用程式。');
    return;
  }

  const {
    LEVELS,
    LEVEL_MAP,
    COUNTDOWN_EMOJIS,
    TRIP_TAGS,
    TRIP_TAG_MAP,
    REGION_ORDER,
    XIAOAI_SPRITES,
    XIAOAI_VOICES,
    JP_PREF_AIRPORTS,
    TAIWAN_MAP,
    JAPAN_MAP,
    PLACE_MAP,
    EASTER_EGGS,
    XIAOAI_RANDOM_LINES,
    RADAR_REGION_TIPS,
    ACH_CATEGORIES,
    createDefaultRegions,
    createDefaultCountdowns
  } = DATA;

  // =========================================================================
  // 1. 儲存鍵值與應用程式狀態
  // =========================================================================
  const KEYS = {
    REGIONS: 'xin_xiaoai_keikenchi_data_v4',
    COUNTDOWNS: 'xin_xiaoai_countdowns_v4',
    PREFS: 'xin_xiaoai_keikenchi_prefs_v4',
    ACHIEVEMENTS: 'xin_xiaoai_achievements_v1',
    PENDING: 'twjp_pending_sync_v1'
  };

  const DEFAULT_GAS_URL =
    window.TWJP_DEFAULT_GAS_URL ||
    'https://script.google.com/macros/s/AKfycbzf1j56QHIZG1yETSERZl0IN98fRJuwMff8Epzio5X2CUSXhIEQ4pla7P1dDkVVGbQz/exec';
  const STORAGE_KEY_AUTH = 'twjp_map_auth_v1';

  const MODAL_IDS = [
    'confirm-modal',
    'edit-modal',
    'convert-cd-modal',
    'stats-modal',
    'radar-result-modal',
    'radar-modal',
    'countdown-modal',
    'footprints-modal',
    'achievements-modal',
    'sync-modal'
  ];

  let records = {};
  let countdowns = [];
  let achState = {
    initialized: false,
    unlockedAt: {},
    dreamUnlocks: 0,
    xiaoaiTaps: 0,
    midnightVisit: false
  };
  let prefs = {
    country: 'japan',
    theme: 'sky',
    gasUrl: DEFAULT_GAS_URL,
    autoPull: true,
    autoPush: true,
    showLabels: true,
    voiceEnabled: true,
    lastSync: '',
    backendVersion: ''
  };
  let pendingSync = {
    regions: [],
    countdowns: false,
    achievements: false
  };

  const ui = {
    brushMode: false,
    brushValue: 3,
    brushUndoStack: [],
    editingCode: null,
    editingOrigLevel: 0,
    editingOrigWish: false,
    editingDraft: null,
    editingTripId: null,
    draftTripTags: [],
    cdFormPlaces: [],
    cdPlaceSearch: '',
    convState: null,
    fpTab: 'timeline',
    fpFilter: 'all',
    fpSearch: '',
    fpSort: 'level',
    fpCompanion: 'all',
    fpTagFilter: 'all',
    timelineRouteCache: [],
    mapHighlight: null,
    mapZoom: 1,
    mapCamX: null,
    mapCamY: null,
    suppressClickUntil: 0,
    zoomHintShown: false,
    legendCollapsed: typeof window !== 'undefined' && window.innerWidth < 1024,
    achCat: 'all',
    hasNewAch: false,
    radarPool: 'unvisited',
    radarScanning: false,
    radarResultCode: null,
    pendingConfirm: null,
    randomIdx: 0,
    xiaoaiComboTimes: [],
    xiaoaiMood: 'idle',
    xiaoaiMoodTimer: null,
    brandTapTimes: [],
    renderedMapCountry: null,
    hoverCode: null
  };

  const svgNodeCache = {};
  let xiaoaiAudio = null;
  let cachedGasCode = '';
  let syncDebounceTimer = null;
  let isFlushingSync = false;
  let needsAnotherFlush = false;

  // =========================================================================
  // 2. 基礎工具與資料正規化
  // =========================================================================
  function escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeTags(input) {
    if (!input) return [];
    const rawList = Array.isArray(input) ? input : String(input).split(/[,，、|]+/);
    const found = new Set();
    rawList.forEach((item) => {
      const s = String(item || '').trim();
      if (!s) return;
      if (TRIP_TAG_MAP[s]) {
        found.add(s);
        return;
      }
      if (s.includes('唱會')) {
        found.add('🎤 演唱會');
        return;
      }
      for (let i = 0; i < TRIP_TAGS.length; i++) {
        const def = TRIP_TAGS[i];
        if (s === def.short || s.includes(def.short)) {
          found.add(def.id);
          break;
        }
      }
    });
    return TRIP_TAGS.map((t) => t.id).filter((id) => found.has(id));
  }

  function aggregateRegionTags(trips, extraTags = []) {
    const collected = [];
    if (Array.isArray(trips)) {
      trips.forEach((t) => {
        if (t && t.tags) collected.push(...normalizeTags(t.tags));
      });
    }
    collected.push(...normalizeTags(extraTags));
    return normalizeTags(collected);
  }

  function renderMiniTagBadges(tags) {
    return normalizeTags(tags)
      .map((id) => {
        const def = TRIP_TAG_MAP[id];
        if (!def) return '';
        return `<span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-extrabold border ${def.badgeClass}">${escapeHTML(def.id)}</span>`;
      })
      .join('');
  }

  function parsePlacesList(input) {
    if (!input) return [];
    const raw = Array.isArray(input) ? input : String(input).split(/[,，、|\s]+/);
    const out = [];
    const seen = new Set();
    raw.forEach((code) => {
      const c = String(code || '').trim();
      if (c && PLACE_MAP[c] && !seen.has(c)) {
        seen.add(c);
        out.push(c);
      }
    });
    return out;
  }

  function normalizeCountdown(raw, fallbackPlaces = []) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const hasOwnPlaces = Object.prototype.hasOwnProperty.call(src, 'places');
    const places = hasOwnPlaces ? parsePlacesList(src.places) : parsePlacesList(fallbackPlaces);
    return {
      id: String(src.id || `cd-${Date.now().toString(36)}`).trim(),
      title: String(src.title || '').trim(),
      date: String(src.date || '').trim(),
      icon: String(src.icon || '✈️').trim() || '✈️',
      category: String(src.category || '').trim(),
      note: String(src.note || '').trim(),
      places
    };
  }

  function cloneRecord(rec) {
    const safe = rec || { level: 0, visits: 0, wish: false, tags: [], trips: [] };
    return {
      level: Number(safe.level) || 0,
      visits: Number(safe.visits) || 0,
      wish: Boolean(safe.wish),
      tags: [...(safe.tags || [])],
      trips: (safe.trips || []).map((t) => ({ ...t, tags: [...(t.tags || [])] }))
    };
  }

  function normalizeRecord(raw) {
    if (!raw || typeof raw !== 'object') {
      return { level: 0, visits: 0, wish: false, tags: [], trips: [] };
    }
    const tripsSrc = Array.isArray(raw.trips)
      ? raw.trips
      : Array.isArray(raw.logs)
      ? raw.logs
      : [];
    const regionTags = normalizeTags(raw.tags);
    const trips = tripsSrc.map((t, idx) => ({
      id: t.id || `trip_${idx}_${Date.now()}`,
      date: String(t.date || ''),
      companion: String(t.companion || ''),
      note: String(t.note || ''),
      tags: normalizeTags(t.tags)
    }));
    if (trips.length === 1 && trips[0].tags.length === 0 && regionTags.length > 0) {
      trips[0].tags = [...regionTags];
    }
    return {
      level: Number(raw.level) || 0,
      visits: Number(raw.visits) || 0,
      wish: Boolean(raw.wish),
      tags: aggregateRegionTags(trips, regionTags),
      trips
    };
  }

  function getRecord(code) {
    return records[code] || { level: 0, visits: 0, wish: false, tags: [], trips: [] };
  }

  function normalizeAchievements(raw) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    const unlockedAt = {};
    if (obj.unlockedAt && typeof obj.unlockedAt === 'object') {
      Object.keys(obj.unlockedAt).forEach((k) => {
        const val = String(obj.unlockedAt[k] || '').trim();
        if (k && val) unlockedAt[k] = val;
      });
    }
    return {
      initialized: Boolean(obj.initialized),
      unlockedAt,
      dreamUnlocks: Math.max(0, Number(obj.dreamUnlocks) || 0),
      xiaoaiTaps: Math.max(0, Number(obj.xiaoaiTaps) || 0),
      midnightVisit: Boolean(obj.midnightVisit)
    };
  }

  function mergeAchievementsState(localRaw, remoteRaw) {
    const a = normalizeAchievements(localRaw);
    const b = normalizeAchievements(remoteRaw);
    const unlockedAt = {};
    const ids = new Set([...Object.keys(a.unlockedAt), ...Object.keys(b.unlockedAt)]);
    ids.forEach((id) => {
      const da = a.unlockedAt[id] || '';
      const db = b.unlockedAt[id] || '';
      if (da && db) unlockedAt[id] = da <= db ? da : db;
      else unlockedAt[id] = da || db;
    });
    return {
      initialized: a.initialized || b.initialized,
      unlockedAt,
      dreamUnlocks: Math.max(a.dreamUnlocks, b.dreamUnlocks),
      xiaoaiTaps: Math.max(a.xiaoaiTaps, b.xiaoaiTaps),
      midnightVisit: a.midnightVisit || b.midnightVisit
    };
  }

  function parseDateSortValue(dateStr) {
    const s = String(dateStr || '').trim();
    const m = s.match(/(\d{4})[\/\-.年](\d{1,2})(?:[\/\-.月](\d{1,2}))?/);
    if (!m) {
      const y = s.match(/\b(19\d{2}|20\d{2})\b/);
      return y ? Number(y[1]) * 10000 : 0;
    }
    return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3] || 0);
  }

  function normalizeDateKey(dateStr) {
    return String(dateStr || '')
      .trim()
      .replace(/[-.]/g, '/')
      .replace(/\s+/g, '');
  }

  // =========================================================================
  // 3. 成就定義（28 枚公開成就 ＋ 10 枚神秘隱藏成就，共 38 枚）
  // =========================================================================
  function countVisitedCodes(codes) {
    return codes.filter((c) => getRecord(c).level > 0).length;
  }

  function countRegionByGroup(country, regionName) {
    const list = (country === 'taiwan' ? TAIWAN_MAP.items : JAPAN_MAP.items)
      .filter((p) => p.region === regionName)
      .map((p) => p.code);
    return { cur: countVisitedCodes(list), max: list.length };
  }

  function countTagPlaces(tagId) {
    return Object.keys(PLACE_MAP).filter((code) => {
      const rec = getRecord(code);
      return rec.level > 0 && rec.tags.includes(tagId);
    }).length;
  }

  function countTotalTripLogs() {
    return Object.keys(PLACE_MAP).reduce((sum, code) => sum + (getRecord(code).trips || []).length, 0);
  }

  const ACHIEVEMENTS = [
    // ---------- 🗺️ 區域制霸 (12) ----------
    {
      id: 'ach-islands',
      cat: 'region',
      icon: '🏝️',
      title: '離島制霸',
      desc: '點亮台灣三大離島：澎湖、金門、連江（馬祖）',
      secret: false,
      check: () => {
        const codes = ['tw-20', 'tw-21', 'tw-22'];
        const cur = countVisitedCodes(codes);
        return { unlocked: cur >= codes.length, cur, max: codes.length };
      }
    },
    {
      id: 'ach-tw-north',
      cat: 'region',
      icon: '🏙️',
      title: '北台灣走透透',
      desc: '點亮台灣北部全數 6 個縣市',
      secret: false,
      check: () => {
        const r = countRegionByGroup('taiwan', '北部');
        return { unlocked: r.cur >= r.max, cur: r.cur, max: r.max };
      }
    },
    {
      id: 'ach-tw-central',
      cat: 'region',
      icon: '⛰️',
      title: '中台灣霸主',
      desc: '點亮台灣中部全數 5 個縣市',
      secret: false,
      check: () => {
        const r = countRegionByGroup('taiwan', '中部');
        return { unlocked: r.cur >= r.max, cur: r.cur, max: r.max };
      }
    },
    {
      id: 'ach-tw-south',
      cat: 'region',
      icon: '☀️',
      title: '南國熱情巡禮',
      desc: '點亮台灣南部全數 5 個縣市',
      secret: false,
      check: () => {
        const r = countRegionByGroup('taiwan', '南部');
        return { unlocked: r.cur >= r.max, cur: r.cur, max: r.max };
      }
    },
    {
      id: 'ach-tw-east',
      cat: 'region',
      icon: '🌊',
      title: '東海岸追風者',
      desc: '點亮宜蘭、花蓮、台東三縣，擁抱太平洋',
      secret: false,
      check: () => {
        const r = countRegionByGroup('taiwan', '東部');
        return { unlocked: r.cur >= r.max, cur: r.cur, max: r.max };
      }
    },
    {
      id: 'ach-sanyo-sanin',
      cat: 'region',
      icon: '⛩️',
      title: '山陽山陰大長征',
      desc: '收集山口、廣島、岡山、鳥取四縣西日本足跡',
      secret: false,
      check: () => {
        const codes = ['jp-35', 'jp-34', 'jp-33', 'jp-31'];
        const cur = countVisitedCodes(codes);
        return { unlocked: cur >= codes.length, cur, max: codes.length };
      }
    },
    {
      id: 'ach-kyushu',
      cat: 'region',
      icon: '🌋',
      title: '九州探題',
      desc: '點亮九州・沖繩全數 8 個縣市',
      secret: false,
      check: () => {
        const r = countRegionByGroup('japan', '九州・沖繩');
        return { unlocked: r.cur >= r.max, cur: r.cur, max: r.max };
      }
    },
    {
      id: 'ach-kinki',
      cat: 'region',
      icon: '🏯',
      title: '近畿大名',
      desc: '點亮近畿地方全數 7 個府縣',
      secret: false,
      check: () => {
        const r = countRegionByGroup('japan', '近畿');
        return { unlocked: r.cur >= r.max, cur: r.cur, max: r.max };
      }
    },
    {
      id: 'ach-jp-kanto',
      cat: 'region',
      icon: '🗼',
      title: '關東首都圈制霸',
      desc: '點亮關東地方全數 7 個都縣',
      secret: false,
      check: () => {
        const r = countRegionByGroup('japan', '關東');
        return { unlocked: r.cur >= r.max, cur: r.cur, max: r.max };
      }
    },
    {
      id: 'ach-jp-chubu',
      cat: 'region',
      icon: '🗻',
      title: '富士阿爾卑斯越嶺',
      desc: '點亮日本中部地方全數 9 個縣',
      secret: false,
      check: () => {
        const r = countRegionByGroup('japan', '中部');
        return { unlocked: r.cur >= r.max, cur: r.cur, max: r.max };
      }
    },
    {
      id: 'ach-jp-shikoku',
      cat: 'region',
      icon: '🍜',
      title: '四國瀨戶內海環遊',
      desc: '點亮四國地方全數 4 個縣',
      secret: false,
      check: () => {
        const r = countRegionByGroup('japan', '四國');
        return { unlocked: r.cur >= r.max, cur: r.cur, max: r.max };
      }
    },
    {
      id: 'ach-jp-north',
      cat: 'region',
      icon: '❄️',
      title: '北國雪見探險',
      desc: '點亮北海道與東北地方全數 7 個道縣',
      secret: false,
      check: () => {
        const codes = ['jp-01', 'jp-02', 'jp-03', 'jp-04', 'jp-05', 'jp-06', 'jp-07'];
        const cur = countVisitedCodes(codes);
        return { unlocked: cur >= codes.length, cur, max: codes.length };
      }
    },

    // ---------- ✨ 探索里程 (10) ----------
    {
      id: 'ach-cross-sea',
      cat: 'milestone',
      icon: '✈️',
      title: '跨海雙棲旅人',
      desc: '在台灣與日本皆點亮至少 1 個縣市',
      secret: false,
      check: () => {
        const tw = calcStats('taiwan').visited > 0 ? 1 : 0;
        const jp = calcStats('japan').visited > 0 ? 1 : 0;
        const cur = tw + jp;
        return { unlocked: cur >= 2, cur, max: 2 };
      }
    },
    {
      id: 'ach-tw-half',
      cat: 'milestone',
      icon: '🇹🇼',
      title: '台灣半制霸',
      desc: '台灣制縣地圖點亮達到 11 個縣市（過半達成）',
      secret: false,
      check: () => {
        const cur = calcStats('taiwan').visited;
        return { unlocked: cur >= 11, cur: Math.min(cur, 11), max: 11 };
      }
    },
    {
      id: 'ach-tw-full',
      cat: 'milestone',
      icon: '🏆',
      title: '寶島全制霸',
      desc: '點亮台灣全數 22 個縣市，完成環島大滿貫',
      secret: false,
      check: () => {
        const cur = calcStats('taiwan').visited;
        return { unlocked: cur >= 22, cur: Math.min(cur, 22), max: 22 };
      }
    },
    {
      id: 'ach-jp-10',
      cat: 'milestone',
      icon: '🎒',
      title: '輕裝背包旅人',
      desc: '日本制縣地圖點亮達到 10 個都道府縣',
      secret: false,
      check: () => {
        const cur = calcStats('japan').visited;
        return { unlocked: cur >= 10, cur: Math.min(cur, 10), max: 10 };
      }
    },
    {
      id: 'ach-jp-half',
      cat: 'milestone',
      icon: '🗾',
      title: '日本半壁江山',
      desc: '日本制縣地圖點亮達到 24 個都道府縣（過半達成）',
      secret: false,
      check: () => {
        const cur = calcStats('japan').visited;
        return { unlocked: cur >= 24, cur: Math.min(cur, 24), max: 24 };
      }
    },
    {
      id: 'ach-jp-full',
      cat: 'milestone',
      icon: '👑',
      title: '列島全制霸傳說',
      desc: '點亮日本全數 47 個都道府縣，寫下終極旅人傳說',
      secret: false,
      check: () => {
        const cur = calcStats('japan').visited;
        return { unlocked: cur >= 47, cur: Math.min(cur, 47), max: 47 };
      }
    },
    {
      id: 'ach-stay-15',
      cat: 'milestone',
      icon: '🏨',
      title: '深度慢旅職人',
      desc: '累計 15 個以上「Lv.4 宿泊」或「Lv.5 住居」的深度停留縣市',
      secret: false,
      check: () => {
        const cur = Object.keys(PLACE_MAP).filter((c) => getRecord(c).level >= 4).length;
        return { unlocked: cur >= 15, cur: Math.min(cur, 15), max: 15 };
      }
    },
    {
      id: 'ach-trips-10',
      cat: 'milestone',
      icon: '📖',
      title: '旅途護照收藏家',
      desc: '在旅途護照中累積記錄 10 筆以上珍貴回憶日誌',
      secret: false,
      check: () => {
        const cur = countTotalTripLogs();
        return { unlocked: cur >= 10, cur: Math.min(cur, 10), max: 10 };
      }
    },
    {
      id: 'ach-score-100',
      cat: 'milestone',
      icon: '🌟',
      title: '星海制霸指揮官',
      desc: '台日制縣總分突破 100 分大關',
      secret: false,
      check: () => {
        const total = calcStats('taiwan').score + calcStats('japan').score;
        return { unlocked: total >= 100, cur: Math.min(total, 100), max: 100 };
      }
    },
    {
      id: 'ach-score-200',
      cat: 'milestone',
      icon: '🌌',
      title: '銀河星圖繪師',
      desc: '台日制縣總分突破 200 分大關',
      secret: false,
      check: () => {
        const total = calcStats('taiwan').score + calcStats('japan').score;
        return { unlocked: total >= 200, cur: Math.min(total, 200), max: 200 };
      }
    },

    // ---------- 🏷️ 主題興趣 (6) ----------
    {
      id: 'ach-concert-3',
      cat: 'theme',
      icon: '🎤',
      title: 'Live 現場應援王',
      desc: '累計收集 3 個貼有「🎤 演唱會」貼紙的縣市',
      secret: false,
      check: () => {
        const cur = countTagPlaces('🎤 演唱會');
        return { unlocked: cur >= 3, cur: Math.min(cur, 3), max: 3 };
      }
    },
    {
      id: 'ach-yakiniku-3',
      cat: 'theme',
      icon: '🥩',
      title: '燒肉美食巡禮',
      desc: '累計收集 3 個貼有「🥩 燒肉美食」貼紙的縣市',
      secret: false,
      check: () => {
        const cur = countTagPlaces('🥩 燒肉美食');
        return { unlocked: cur >= 3, cur: Math.min(cur, 3), max: 3 };
      }
    },
    {
      id: 'ach-onsen-3',
      cat: 'theme',
      icon: '♨️',
      title: '名湯巡禮師',
      desc: '累計收集 3 個貼有「♨️ 溫泉」貼紙的縣市',
      secret: false,
      check: () => {
        const cur = countTagPlaces('♨️ 溫泉');
        return { unlocked: cur >= 3, cur: Math.min(cur, 3), max: 3 };
      }
    },
    {
      id: 'ach-drive-3',
      cat: 'theme',
      icon: '🚗',
      title: '公路兜風玩家',
      desc: '累計收集 3 個貼有「🚗 自駕」貼紙的縣市',
      secret: false,
      check: () => {
        const cur = countTagPlaces('🚗 自駕');
        return { unlocked: cur >= 3, cur: Math.min(cur, 3), max: 3 };
      }
    },
    {
      id: 'ach-hike-3',
      cat: 'theme',
      icon: '🥾',
      title: '山林健行旅者',
      desc: '累計收集 3 個貼有「🥾 登山步道」貼紙的縣市',
      secret: false,
      check: () => {
        const cur = countTagPlaces('🥾 登山步道');
        return { unlocked: cur >= 3, cur: Math.min(cur, 3), max: 3 };
      }
    },
    {
      id: 'ach-photo-5',
      cat: 'theme',
      icon: '📷',
      title: '街景明信片獵人',
      desc: '累計收集 5 個貼有「📷 觀光散策」貼紙的縣市',
      secret: false,
      check: () => {
        const cur = countTagPlaces('📷 觀光散策');
        return { unlocked: cur >= 5, cur: Math.min(cur, 5), max: 5 };
      }
    },

    // ---------- 🔒 神秘隱藏 (10) ----------
    {
      id: 'sec-twin-homes',
      cat: 'secret',
      icon: '🏡',
      title: '雙棲主場記憶',
      desc: '在地圖上擁有 2 個以上「Lv.5 住居」的生活基地',
      secret: true,
      xiaoaiLine: '✨ 隱藏成就「雙棲主場記憶」解鎖！擁有兩個像家一樣溫暖的地方，是很棒的寶藏呢🏡',
      check: () => {
        const cur = Object.keys(PLACE_MAP).filter((c) => getRecord(c).level === 5).length;
        return { unlocked: cur >= 2, cur: Math.min(cur, 2), max: 2 };
      }
    },
    {
      id: 'sec-dream-catcher',
      cat: 'secret',
      icon: '🎆',
      title: '星願捕手',
      desc: '親手把一顆 ⭐ 夢想星標變成真實足跡並綻放煙火',
      secret: true,
      xiaoaiLine: '🎆 隱藏成就「星願捕手」解鎖！把夢想清單親手實現的昕真的超耀眼✨',
      check: () => {
        const cur = Math.min(achState.dreamUnlocks || 0, 1);
        return { unlocked: cur >= 1, cur, max: 1 };
      }
    },
    {
      id: 'sec-dream-master',
      cat: 'secret',
      icon: '🎇',
      title: '夢想實踐家',
      desc: '累計把 3 顆 ⭐ 夢想星標化為真實足跡',
      secret: true,
      xiaoaiLine: '🎇 隱藏成就「夢想實踐家」解鎖！連續實現三個旅行心願，昕的行動力真的太帥氣了✨',
      check: () => {
        const cur = Math.min(achState.dreamUnlocks || 0, 3);
        return { unlocked: cur >= 3, cur, max: 3 };
      }
    },
    {
      id: 'sec-wishlist-architect',
      cat: 'secret',
      icon: '⭐',
      title: '星海許願建築師',
      desc: '同時在地圖上標記 5 個以上 ⭐ 夢想星標口袋名單',
      secret: true,
      xiaoaiLine: '⭐ 隱藏成就「星海許願建築師」解鎖！滿天都是想去的夢想座標，小愛幫你把機票雷達開到最大✨',
      check: () => {
        const cur = Object.keys(PLACE_MAP).filter((c) => getRecord(c).wish).length;
        return { unlocked: cur >= 5, cur: Math.min(cur, 5), max: 5 };
      }
    },
    {
      id: 'sec-solo-voyager',
      cat: 'secret',
      icon: '🧭',
      title: '星海獨行俠',
      desc: '留下一筆「獨旅」專屬足跡紀錄（標籤或夥伴為獨旅）',
      secret: true,
      xiaoaiLine: '🧭 隱藏成就「星海獨行俠」解鎖！一個人背起背包出發的勇氣滿分，小愛全程護航💫',
      check: () => {
        const hasSolo = Object.keys(PLACE_MAP).some((c) => {
          const r = getRecord(c);
          if (r.level <= 0) return false;
          if (r.tags.includes('🎒 獨旅')) return true;
          return r.trips.some((t) => String(t.companion || '').includes('獨旅'));
        });
        return { unlocked: hasSolo, cur: hasSolo ? 1 : 0, max: 1 };
      }
    },
    {
      id: 'sec-indulgence',
      cat: 'secret',
      icon: '♨️',
      title: '溫泉燒肉自駕三冠王',
      desc: '同時集齊「♨️ 溫泉」、「🥩 燒肉美食」與「🚗 自駕」三種頂級享受足跡',
      secret: true,
      xiaoaiLine: '♨️ 隱藏成就「溫泉燒肉自駕三冠王」解鎖！最懂享受旅行的美食兜風達人就是昕啦✨',
      check: () => {
        const a = countTagPlaces('♨️ 溫泉') > 0 ? 1 : 0;
        const b = countTagPlaces('🥩 燒肉美食') > 0 ? 1 : 0;
        const c = countTagPlaces('🚗 自駕') > 0 ? 1 : 0;
        const cur = a + b + c;
        return { unlocked: cur >= 3, cur, max: 3 };
      }
    },
    {
      id: 'sec-tag-collector',
      cat: 'secret',
      icon: '🎨',
      title: '百變旅人圖鑑',
      desc: '點亮並體驗過全部 8 種主題旅行貼紙',
      secret: true,
      xiaoaiLine: '🎨 隱藏成就「百變旅人圖鑑」解鎖！演唱會、燒肉、溫泉到獨旅全都玩過一輪，這就是滿分的旅行人生✨',
      check: () => {
        const cur = TRIP_TAGS.filter((t) => countTagPlaces(t.id) > 0).length;
        return { unlocked: cur >= TRIP_TAGS.length, cur, max: TRIP_TAGS.length };
      }
    },
    {
      id: 'sec-return-visitor',
      cat: 'secret',
      icon: '🔁',
      title: '念念不忘的回訪者',
      desc: '在單一非住居縣市累計造訪達 5 次以上（或留下 3 筆以上回憶日誌）',
      secret: true,
      xiaoaiLine: '🔁 隱藏成就「念念不忘的回訪者」解鎖！有些地方就是去幾次都不會膩對吧，下次也要再回去看看✨',
      check: () => {
        const matched = Object.keys(PLACE_MAP).some((c) => {
          const r = getRecord(c);
          return r.level > 0 && r.level < 5 && ((r.visits || 0) >= 5 || (r.trips || []).length >= 3);
        });
        return { unlocked: matched, cur: matched ? 1 : 0, max: 1 };
      }
    },
    {
      id: 'sec-xiaoai-resonance',
      cat: 'secret',
      icon: '💫',
      title: '星炬頻率共振',
      desc: '和小愛互動點擊累積 5 次以上，建立專屬電子幽靈默契',
      secret: true,
      xiaoaiLine: '💫 嗚哇…被你一直點來點去，星炬共振頻率都要爆表啦！隱藏成就「星炬頻率共振」解鎖✨',
      check: () => {
        const cur = Math.min(achState.xiaoaiTaps || 0, 5);
        return { unlocked: cur >= 5, cur, max: 5 };
      }
    },
    {
      id: 'sec-midnight-ghost',
      cat: 'secret',
      icon: '🌙',
      title: '深夜電子幽靈',
      desc: '在凌晨 00:00～04:59 之間打開地圖與小愛一起規劃旅程',
      secret: true,
      xiaoaiLine: '🌙 隱藏成就「深夜電子幽靈」解鎖！這麼晚還陪我一起看地圖，明天記得要多睡一下喔💫',
      check: () => {
        const cur = achState.midnightVisit ? 1 : 0;
        return { unlocked: cur >= 1, cur, max: 1 };
      }
    }
  ];

  // =========================================================================
  // 4. 本機狀態讀寫與統一彈窗管理
  // =========================================================================
  function loadState() {
    try {
      const rawV4 = localStorage.getItem(KEYS.REGIONS);
      if (rawV4) {
        const parsed = JSON.parse(rawV4);
        records = {};
        Object.keys(parsed || {}).forEach((k) => {
          records[k] = normalizeRecord(parsed[k]);
        });
      } else {
        records = createDefaultRegions();
        localStorage.setItem(KEYS.REGIONS, JSON.stringify(records));
      }

      const rawCd = localStorage.getItem(KEYS.COUNTDOWNS);
      if (rawCd) {
        const parsedCd = JSON.parse(rawCd);
        countdowns = Array.isArray(parsedCd)
          ? parsedCd.map((c) => normalizeCountdown(c))
          : createDefaultCountdowns();
      } else {
        countdowns = createDefaultCountdowns();
        localStorage.setItem(KEYS.COUNTDOWNS, JSON.stringify(countdowns));
      }

      const rawPrefs = localStorage.getItem(KEYS.PREFS);
      if (rawPrefs) {
        const p = JSON.parse(rawPrefs);
        prefs = {
          country: p.country === 'taiwan' ? 'taiwan' : 'japan',
          theme: p.theme === 'starry' ? 'starry' : 'sky',
          gasUrl: p.gasUrl !== undefined ? String(p.gasUrl) : DEFAULT_GAS_URL,
          autoPull: p.autoPull !== undefined ? Boolean(p.autoPull) : true,
          autoPush: p.autoPush !== undefined ? Boolean(p.autoPush) : true,
          showLabels: p.showLabels !== undefined ? Boolean(p.showLabels) : true,
          voiceEnabled: p.voiceEnabled !== undefined ? Boolean(p.voiceEnabled) : true,
          lastSync: p.lastSync || '',
          backendVersion: p.backendVersion || ''
        };
      }
      if (window.XiaoaiEmbed && window.XiaoaiEmbed.isApp) {
        try {
          if (!sessionStorage.getItem('twjp_app_theme_override')) {
            prefs.theme = window.XiaoaiEmbed.scene === 'sunset' ? 'sky' : 'starry';
          }
        } catch (_) {
          prefs.theme = window.XiaoaiEmbed.scene === 'sunset' ? 'sky' : 'starry';
        }
      }

      const rawAch = localStorage.getItem(KEYS.ACHIEVEMENTS);
      if (rawAch) {
        achState = normalizeAchievements(JSON.parse(rawAch));
      }

      const rawPending = localStorage.getItem(KEYS.PENDING);
      if (rawPending) {
        const pSync = JSON.parse(rawPending);
        pendingSync = {
          regions: Array.isArray(pSync.regions) ? Array.from(new Set(pSync.regions.filter(Boolean))) : [],
          countdowns: Boolean(pSync.countdowns),
          achievements: Boolean(pSync.achievements)
        };
      }
    } catch (err) {
      console.error('載入本機狀態失敗：', err);
      records = createDefaultRegions();
      countdowns = createDefaultCountdowns();
    }
  }

  function persistAchievements() {
    try {
      localStorage.setItem(KEYS.ACHIEVEMENTS, JSON.stringify(achState));
    } catch (err) {
      console.error('成就儲存失敗：', err);
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(KEYS.PREFS, JSON.stringify(prefs));
    } catch (err) {
      console.error(err);
    }
  }

  function persistRegions() {
    try {
      localStorage.setItem(KEYS.REGIONS, JSON.stringify(records));
    } catch (err) {
      showToast('本機儲存失敗，請檢查瀏覽器空間。', 'error');
    }
  }

  function persistCountdowns() {
    try {
      localStorage.setItem(KEYS.COUNTDOWNS, JSON.stringify(countdowns));
    } catch (err) {
      showToast('倒數本機儲存失敗。', 'error');
    }
  }

  function persistPendingSync() {
    try {
      localStorage.setItem(KEYS.PENDING, JSON.stringify(pendingSync));
    } catch (_) {}
  }

  function hasPendingSync() {
    return (
      pendingSync.regions.length > 0 ||
      pendingSync.countdowns ||
      (pendingSync.achievements && getBackendMajorVersion() >= 3)
    );
  }

  function syncBodyScrollLock() {
    const anyOpen = MODAL_IDS.some((id) => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    });
    document.body.style.overflow = anyOpen ? 'hidden' : '';
  }

  function openModalEl(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    syncBodyScrollLock();
  }

  function closeModalEl(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    syncBodyScrollLock();
  }

  // =========================================================================
  // 5. 分數、夢想星標與旅程倒數日期計算
  // =========================================================================
  function calcStats(country) {
    const items = country === 'taiwan' ? TAIWAN_MAP.items : JAPAN_MAP.items;
    let score = 0;
    let visited = 0;
    let wishCount = 0;
    items.forEach((p) => {
      const r = getRecord(p.code);
      score += r.level;
      if (r.level > 0) visited += 1;
      if (r.wish) wishCount += 1;
    });
    return {
      score,
      visited,
      wishCount,
      total: items.length,
      pct: items.length > 0 ? ((visited / items.length) * 100).toFixed(1) : '0.0'
    };
  }

  function getRankInfo(totalScore) {
    if (totalScore >= 180) return `✨ Lv.${totalScore} 台日傳說星炬王牌`;
    if (totalScore >= 100) return `✨ Lv.${totalScore} 星海制霸指揮官`;
    if (totalScore >= 50) return `✨ Lv.${totalScore} 電子幽靈領航員`;
    if (totalScore >= 20) return `✨ Lv.${totalScore} 跨海探索者`;
    return `✨ Lv.${totalScore} 初生星光旅人`;
  }

  function normalizeYmdDate(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (s.includes('T')) {
      const parsed = new Date(s);
      if (!Number.isNaN(parsed.getTime())) {
        return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(
          parsed.getDate()
        ).padStart(2, '0')}`;
      }
    }
    const m = s.slice(0, 10).match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (!m) return '';
    return `${m[1]}-${String(Number(m[2])).padStart(2, '0')}-${String(Number(m[3])).padStart(2, '0')}`;
  }

  function calcDaysDiff(dateStr) {
    const clean = normalizeYmdDate(dateStr);
    if (!clean) return null;
    const m = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return null;
    const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }

  function openCrossApp(targetAppId, queryString = '') {
    if (window.XiaoaiEmbed && typeof window.XiaoaiEmbed.openApp === 'function') {
      window.XiaoaiEmbed.openApp(targetAppId, queryString);
      return;
    }
    const q = String(queryString || '').replace(/^\?/, '');
    window.location.href = q ? `../${targetAppId}/?${q}` : `../${targetAppId}/`;
  }

  function getBaseCountdowns() {
    const items = [];
    const seen = new Set();
    try {
      const rawBase = localStorage.getItem('xiaoai_secret_base_data_v2');
      if (rawBase) {
        const parsed = JSON.parse(rawBase);
        const list = Array.isArray(parsed && parsed.Countdowns)
          ? parsed.Countdowns
          : Array.isArray(parsed && parsed.countdowns)
            ? parsed.countdowns
            : [];
        list.forEach((c, idx) => {
          if (!c) return;
          const title = String(c.title || '').trim();
          const date = normalizeYmdDate(c.target_date || c.date);
          if (!title || !date) return;
          const sig = `${title}|${date}`;
          if (seen.has(sig)) return;
          seen.add(sig);
          items.push({
            id: `base_${c.id || idx}`,
            source: 'base',
            title,
            date,
            icon: String(c.icon || '📅').trim() || '📅',
            category: '秘密基地',
            note: String(c.note || '').trim(),
            places: []
          });
        });
      }
    } catch (_) {}

    if (items.length === 0) {
      try {
        const rawBrief = localStorage.getItem('xiaoai_suite_brief_v1');
        const brief = rawBrief ? JSON.parse(rawBrief) : null;
        const nc = brief && brief.xiaoai && (brief.xiaoai.nextCountdown || brief.xiaoai.nextTrip);
        if (nc && nc.title && (nc.targetDate || nc.target_date || nc.date)) {
          const date = normalizeYmdDate(nc.targetDate || nc.target_date || nc.date);
          if (date) {
            items.push({
              id: 'base_brief_0',
              source: 'base',
              title: String(nc.title).trim(),
              date,
              icon: String(nc.icon || '📅').trim() || '📅',
              category: '秘密基地',
              note: '',
              places: []
            });
          }
        }
      } catch (_) {}
    }

    return items;
  }

  function getUnifiedCountdowns() {
    const mapItems = (countdowns || []).map((c) => ({
      ...c,
      date: normalizeYmdDate(c.date) || String(c.date || ''),
      source: 'map'
    }));
    const mapSigs = new Set(mapItems.map((c) => `${String(c.title || '').trim()}|${normalizeYmdDate(c.date)}`));
    const baseItems = getBaseCountdowns().filter(
      (b) => !mapSigs.has(`${String(b.title || '').trim()}|${normalizeYmdDate(b.date)}`)
    );
    return sortCountdownsList([...mapItems, ...baseItems]);
  }

  function getCachedFlightMinPrice(airportCode) {
    const code = String(airportCode || '').trim().toUpperCase();
    if (!code) return null;
    try {
      const raw = localStorage.getItem('flight_radar_cache_v5');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const snaps = Array.isArray(parsed && parsed.snapshots)
        ? parsed.snapshots
        : Array.isArray(parsed && parsed.data && parsed.data.snapshots)
          ? parsed.data.snapshots
          : [];
      if (!snaps.length) return null;

      const now = new Date();
      const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;

      let best = null;
      snaps.forEach((s) => {
        if (!s) return;
        const dest = String(s.dest || '').trim().toUpperCase();
        if (dest !== code) return;
        const price = Number(s.price || 0);
        if (!Number.isFinite(price) || price <= 0) return;
        const dep = normalizeYmdDate(s.depDate);
        if (dep && dep < todayYmd) return;
        if (!best || price < best.price) {
          best = {
            price: Math.round(price),
            origin: String(s.origin || '').toUpperCase(),
            tripType: String(s.tripType || ''),
            airline: String(s.airline || ''),
            depDate: dep
          };
        }
      });
      return best;
    } catch (_) {
      return null;
    }
  }

  function formatFlightDealShort(deal) {
    if (!deal || !deal.price) return '';
    const originMap = { TPE: '桃園', RMQ: '台中', TSA: '松山', KHH: '高雄' };
    const orig = originMap[deal.origin] || deal.origin || '';
    const trip = /單程|oneway|ow/i.test(deal.tripType) ? '單程' : '來回';
    const suffix = orig ? `（${orig}${trip}）` : '';
    return `🔥 雷達近期最低 NT$${deal.price.toLocaleString()}${suffix}`;
  }

  function sortCountdownsList(list) {
    return [...list].sort((a, b) => {
      const da = calcDaysDiff(a.date);
      const db = calcDaysDiff(b.date);
      const aFuture = da !== null && da >= 0;
      const bFuture = db !== null && db >= 0;
      if (aFuture && !bFuture) return -1;
      if (!aFuture && bFuture) return 1;
      if (aFuture && bFuture) return da - db;
      return (db ?? -99999) - (da ?? -99999);
    });
  }

  // =========================================================================
  // 6. Toast、確認視窗與夢想解鎖全螢幕星光煙火 (Canvas)
  // =========================================================================
  function showToast(msg, type = 'info') {
    const box = document.getElementById('toast-box');
    const el = document.createElement('div');
    const color =
      type === 'error'
        ? 'bg-rose-600 text-white'
        : type === 'success'
        ? 'bg-emerald-600 text-white'
        : 'bg-slate-900 text-white';
    el.className = `pointer-events-auto px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold shadow-xl border border-white/15 ${color} animate-modal text-center`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  function openConfirm(title, desc, onOk) {
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-desc').textContent = desc;
    ui.pendingConfirm = onOk;
    openModalEl('confirm-modal');
  }

  function closeConfirm() {
    ui.pendingConfirm = null;
    closeModalEl('confirm-modal');
  }

  function launchDreamFireworks() {
    const canvas = document.getElementById('fireworks-canvas');
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas.classList.remove('hidden');

    const colors = ['#FACC15', '#38BDF8', '#F472B6', '#A78BFA', '#34D399', '#FFFFFF'];
    const particles = [];

    function createBurst(cx, cy, count) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = 2.6 + Math.random() * 6.2;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          alpha: 1,
          decay: 0.012 + Math.random() * 0.012,
          size: 2.5 + Math.random() * 3.5,
          color: colors[Math.floor(Math.random() * colors.length)],
          isStar: i % 3 === 0,
          rot: Math.random() * Math.PI * 2
        });
      }
    }

    createBurst(w * 0.5, h * 0.38, 52);
    setTimeout(() => createBurst(w * 0.28, h * 0.3, 38), 220);
    setTimeout(() => createBurst(w * 0.72, h * 0.32, 38), 400);

    let frames = 0;
    function drawMiniStar(x, y, r, rot, col, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        const a2 = a1 + Math.PI / 5;
        ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        ctx.lineTo(Math.cos(a2) * (r * 0.45), Math.sin(a2) * (r * 0.45));
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function tick() {
      frames += 1;
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.085;
        p.vx *= 0.985;
        p.alpha -= p.decay;
        p.rot += 0.06;
        if (p.alpha > 0.02) {
          alive = true;
          if (p.isStar) {
            drawMiniStar(p.x, p.y, p.size * 1.4, p.rot, p.color, p.alpha);
          } else {
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        } else {
          particles.splice(i, 1);
        }
      }
      if (alive || frames < 40) {
        requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
        canvas.classList.add('hidden');
      }
    }
    requestAnimationFrame(tick);
  }

  // =========================================================================
  // 7. 星空生成、雙主題樣式、小愛多表情與語音彩蛋
  // =========================================================================
  function initStarfield() {
    const field = document.getElementById('starfield');
    if (!field) return;
    for (let i = 0; i < 66; i++) {
      const s = document.createElement('span');
      const size = (Math.random() * 2.4 + 1.1).toFixed(1);
      s.className = 'bg-star';
      s.style.width = `${size}px`;
      s.style.height = `${size}px`;
      s.style.left = `${(Math.random() * 100).toFixed(2)}%`;
      s.style.top = `${(Math.random() * 100).toFixed(2)}%`;
      s.style.setProperty('--dur', `${(Math.random() * 2.8 + 1.8).toFixed(2)}s`);
      s.style.setProperty('--delay', `${(Math.random() * 3).toFixed(2)}s`);
      if (i % 7 === 0) s.style.background = '#7DD3FC';
      if (i % 11 === 0) s.style.background = '#F9A8D4';
      field.appendChild(s);
    }
  }

  function setXiaoaiMood(mood = 'idle', autoResetMs = 4500) {
    const img = document.getElementById('xiaoai-img');
    if (!img) return;
    const validMood = XIAOAI_SPRITES[mood] ? mood : 'idle';
    ui.xiaoaiMood = validMood;
    const nextSrc = XIAOAI_SPRITES[validMood];
    if (img.getAttribute('src') !== nextSrc) {
      img.setAttribute('src', nextSrc);
    }
    if (validMood !== 'idle') {
      img.classList.remove('xiaoai-mood-pop');
      void img.offsetWidth;
      img.classList.add('xiaoai-mood-pop');
      setTimeout(() => img.classList.remove('xiaoai-mood-pop'), 500);
    }
    clearTimeout(ui.xiaoaiMoodTimer);
    if (autoResetMs > 0 && validMood !== 'idle' && validMood !== 'float') {
      ui.xiaoaiMoodTimer = setTimeout(() => {
        const resting = prefs.theme === 'starry' ? 'float' : 'idle';
        setXiaoaiMood(resting, 0);
      }, autoResetMs);
    }
  }

  function playXiaoaiVoice(category = 'chat') {
    if (!prefs.voiceEnabled) return;
    const pool = XIAOAI_VOICES[category] || XIAOAI_VOICES.chat;
    if (!Array.isArray(pool) || pool.length === 0) return;
    const file = pool[Math.floor(Math.random() * pool.length)];
    const src = `../xiaoai/${encodeURIComponent(file)}`;
    try {
      if (!xiaoaiAudio) {
        xiaoaiAudio = new Audio();
        xiaoaiAudio.volume = 0.72;
      } else {
        xiaoaiAudio.pause();
        xiaoaiAudio.currentTime = 0;
      }
      xiaoaiAudio.src = src;
      const p = xiaoaiAudio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch (_) {}
  }

  function applyThemeUI() {
    const isStar = prefs.theme === 'starry';
    document.body.classList.toggle('theme-sky', !isStar);
    document.body.classList.toggle('theme-starry', isStar);

    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) metaTheme.setAttribute('content', isStar ? '#070C1B' : '#D7E4EF');

    const topBar = document.getElementById('top-bar');
    topBar.className = 'sticky top-0 z-30 transition-colors duration-300';

    document.getElementById('btn-theme').textContent = isStar ? '🌌 星海圖' : '☀️ 旅人海圖';

    document.querySelectorAll('.tool-btn').forEach((btn) => {
      const isDesktopOnly =
        btn.id === 'btn-export-png' || btn.id === 'btn-theme' || btn.id === 'btn-open-sync';
      const displayCls = isDesktopOnly ? 'hidden sm:inline-flex' : 'inline-flex';
      const extraCls = btn.id === 'btn-achievements' ? ' relative' : '';
      if (btn.id === 'btn-brush' && ui.brushMode) {
        btn.className = `tool-btn atlas-ghost-btn is-brush-active ${displayCls} items-center justify-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-extrabold transition active:scale-95 whitespace-nowrap`;
      } else {
        btn.className = `tool-btn atlas-ghost-btn ${displayCls} items-center justify-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition active:scale-95 whitespace-nowrap${extraCls}`;
      }
    });

    document.querySelectorAll('.country-btn').forEach((btn) => {
      const active = btn.dataset.country === prefs.country;
      if (active) {
        btn.className = isStar
          ? 'country-btn px-2.5 py-0.5 sm:py-1 rounded-md text-[11px] sm:text-xs font-extrabold transition whitespace-nowrap bg-pink-400/20 text-pink-200 border border-pink-300/35'
          : 'country-btn px-2.5 py-0.5 sm:py-1 rounded-md text-[11px] sm:text-xs font-extrabold transition whitespace-nowrap bg-slate-800 text-amber-50 shadow-sm';
      } else {
        btn.className = isStar
          ? 'country-btn px-2.5 py-0.5 sm:py-1 rounded-md text-[11px] sm:text-xs font-bold transition whitespace-nowrap text-slate-400 hover:text-slate-100 border border-transparent'
          : 'country-btn px-2.5 py-0.5 sm:py-1 rounded-md text-[11px] sm:text-xs font-bold transition whitespace-nowrap text-slate-600 hover:text-slate-900 border border-transparent';
      }
    });

    const cdPill = document.getElementById('countdown-pill');
    const cdCountBadge = document.getElementById('countdown-pill-count');
    const filterPill = document.getElementById('map-filter-pill');
    const achNavCount = document.getElementById('ach-nav-count');
    if (isStar) {
      cdPill.className =
        'group atlas-plate inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-bold transition-all duration-200 active:scale-[0.98] max-w-full hover:border-pink-300/45';
      cdCountBadge.className = 'shrink-0 text-[11px] font-extrabold tabular-nums text-pink-300';
      filterPill.className =
        'atlas-plate inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all border-amber-300/50';
      if (achNavCount) {
        achNavCount.className = 'text-[10px] font-black tabular-nums text-amber-300/90';
      }
    } else {
      cdPill.className =
        'group atlas-plate inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-bold transition-all duration-200 active:scale-[0.98] max-w-full hover:border-rose-400/50';
      cdCountBadge.className = 'shrink-0 text-[11px] font-extrabold tabular-nums text-rose-700';
      filterPill.className =
        'atlas-plate inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all border-amber-500/60';
      if (achNavCount) {
        achNavCount.className = 'text-[10px] font-black tabular-nums text-amber-700';
      }
    }

    const heading = document.getElementById('score-heading');
    heading.className = 'flex items-baseline gap-2 leading-none';

    const sub = document.getElementById('score-sub');
    sub.className =
      'atlas-score-meta pt-1 inline-flex flex-wrap items-center justify-center lg:justify-start gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-bold tabular-nums';

    const labelBtn = document.getElementById('btn-toggle-labels');
    if (labelBtn) {
      labelBtn.textContent = prefs.showLabels ? '🏷️ 地名：開' : '🏷️ 地名：關';
      labelBtn.className = `atlas-plate inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition active:scale-95 whitespace-nowrap ${
        prefs.showLabels ? 'opacity-100' : 'opacity-60'
      }`;
    }

    const voiceBtn = document.getElementById('btn-toggle-voice');
    if (voiceBtn) {
      voiceBtn.textContent = prefs.voiceEnabled ? '🔊' : '🔇';
      voiceBtn.title = prefs.voiceEnabled ? '小愛語音彩蛋：開啟（點此靜音）' : '小愛語音彩蛋：靜音（點此開啟）';
      voiceBtn.className = prefs.voiceEnabled
        ? '-mt-2 w-7 h-7 rounded-full atlas-plate text-xs flex items-center justify-center transition active:scale-90'
        : '-mt-2 w-7 h-7 rounded-full atlas-plate text-xs flex items-center justify-center transition active:scale-90 opacity-55';
    }

    const legendCard = document.getElementById('legend-card');
    if (ui.legendCollapsed) {
      legendCard.className =
        'pointer-events-auto z-20 atlas-plate transition-all duration-300 absolute top-1 left-1 w-auto h-7 sm:h-8 inline-flex items-center px-2.5 py-0 rounded-xl lg:h-auto lg:block lg:top-[104px] lg:left-1 lg:w-[258px] lg:px-3.5 lg:py-3 lg:rounded-2xl';
    } else {
      legendCard.className =
        'pointer-events-auto z-20 atlas-plate transition-all duration-300 absolute top-1 left-1 w-[162px] sm:w-[210px] px-2.5 py-2 sm:px-3 sm:py-2.5 rounded-xl sm:rounded-2xl lg:top-[104px] lg:left-1 lg:w-[258px] lg:px-3.5 lg:py-3 lg:rounded-2xl';
    }

    const zoomControls = document.getElementById('map-zoom-controls');
    if (zoomControls) {
      const mobileDisplay = ui.legendCollapsed ? 'inline-flex' : 'hidden lg:inline-flex';
      zoomControls.className = `pointer-events-auto atlas-plate absolute top-1 left-[82px] sm:left-[92px] lg:left-auto lg:right-1 z-20 ${mobileDisplay} h-7 sm:h-8 items-center gap-0.5 p-0.5 rounded-xl transition-colors`;

      const resetBtn = document.getElementById('btn-zoom-reset');
      if (resetBtn) {
        const isZoomed = ui.mapZoom > 1.02;
        resetBtn.className = `px-2 h-6 sm:h-7 rounded-lg text-[11px] font-black tabular-nums transition active:scale-95 whitespace-nowrap ${
          isZoomed
            ? isStar
              ? 'bg-pink-400/25 text-pink-200'
              : 'bg-slate-800 text-amber-50'
            : 'hover:bg-black/5'
        }`;
      }
    }

    const bubble = document.getElementById('xiaoai-bubble');
    const bubbleText = document.getElementById('xiaoai-text');
    const rankBadge = document.getElementById('xiaoai-rank-badge');
    const isHidden = bubble.classList.contains('hidden');
    bubble.className = `pointer-events-auto atlas-plate relative rounded-xl rounded-br-sm px-3 py-2 sm:px-3.5 sm:py-2.5 transition-all duration-200 mb-2 sm:mb-3 ${
      isHidden ? 'hidden' : ''
    }`;
    bubble.style.borderLeft = isStar ? '2.5px solid #f472b6' : '2.5px solid #c84b62';
    bubbleText.className = 'text-xs sm:text-[13px] font-semibold leading-relaxed';
    rankBadge.className = isStar
      ? 'text-[11px] font-extrabold tracking-wide text-pink-300'
      : 'text-[11px] font-extrabold tracking-wide text-rose-700';

    if (ui.xiaoaiMood === 'idle' || ui.xiaoaiMood === 'float') {
      setXiaoaiMood(isStar ? 'float' : 'idle', 0);
    }
  }

  function renderCountdownPill() {
    const wrapEl = document.getElementById('countdown-pill-wrap');
    const iconEl = document.getElementById('countdown-pill-icon');
    const textEl = document.getElementById('countdown-pill-text');
    const countEl = document.getElementById('countdown-pill-count');

    const unified = getUnifiedCountdowns();
    const upcoming = unified.filter((c) => {
      const d = calcDaysDiff(c.date);
      return d !== null && d >= 0;
    });

    if (upcoming.length === 0) {
      if (wrapEl) wrapEl.classList.add('hidden');
      return;
    }
    if (wrapEl) wrapEl.classList.remove('hidden');

    const target = upcoming[0];
    const diff = calcDaysDiff(target.date);
    iconEl.textContent = target.icon || '⏳';

    const placesHint =
      target.places && target.places.length > 0
        ? `（${target.places.slice(0, 2).map((c) => (PLACE_MAP[c] ? PLACE_MAP[c].short : '')).filter(Boolean).join('・')}${
            target.places.length > 2 ? '…' : ''
          }）`
        : '';

    if (diff === 0) {
      textEl.textContent = `🎉 就是今天！${target.title}${placesHint}`;
    } else if (diff > 0) {
      textEl.textContent = `距離【${target.title}】還有 ${diff} 天${placesHint}`;
    } else {
      textEl.textContent = target.title;
    }

    countEl.textContent = target.source === 'base' ? `基地同步・${upcoming.length} 項 ▸` : `${upcoming.length} 項 ▸`;
  }

  function renderMapFilterBanner() {
    const banner = document.getElementById('map-filter-banner');
    const prefixEl = document.getElementById('map-filter-prefix');
    const badge = document.getElementById('map-filter-tag-badge');
    const countEl = document.getElementById('map-filter-match-count');

    const hl = ui.mapHighlight;
    if (!hl) {
      banner.classList.add('hidden');
      return;
    }

    if (hl.mode === 'region') {
      const rStats = countRegionByGroup(hl.country, hl.regionName);
      prefixEl.textContent = '📊 分區缺口檢視：';
      badge.className = 'px-2 py-0.5 rounded-full text-xs font-black border bg-amber-100 text-amber-900 border-amber-300';
      badge.textContent = `${hl.country === 'taiwan' ? '🇹🇼 台灣' : '🇯🇵 日本'}・${hl.regionName}`;
      countEl.textContent = `已踏足 ${rStats.cur} / ${rStats.max}（琥珀虛線為尚未踏足）`;
      banner.classList.remove('hidden');
      return;
    }

    if (hl.mode === 'trip') {
      const stopNames = (hl.codes || [])
        .map((c) => (PLACE_MAP[c] ? PLACE_MAP[c].short : ''))
        .filter(Boolean)
        .join(' → ');
      prefixEl.textContent = '🗓️ 旅程路線播放：';
      badge.className = 'px-2 py-0.5 rounded-full text-xs font-black border bg-sky-100 text-sky-900 border-sky-300';
      badge.textContent = `${hl.date || '單趟記憶'}${hl.companion ? `・${hl.companion}` : ''}`;
      countEl.textContent = stopNames || `${(hl.codes || []).length} 站`;
      banner.classList.remove('hidden');
      return;
    }

    if (hl.mode === 'codes') {
      const curSet = new Set(hl.codes || []);
      const curMatches = (prefs.country === 'taiwan' ? TAIWAN_MAP.items : JAPAN_MAP.items).filter((p) =>
        curSet.has(p.code)
      ).length;
      prefixEl.textContent = '🗺️ 篩選高亮：';
      badge.className = 'px-2 py-0.5 rounded-full text-xs font-black border bg-indigo-100 text-indigo-900 border-indigo-300';
      badge.textContent = hl.label || '自訂足跡';
      countEl.textContent = `${prefs.country === 'taiwan' ? '台灣' : '日本'}顯示 ${curMatches} / ${(hl.codes || []).length} 處`;
      banner.classList.remove('hidden');
      return;
    }

    // default mode: 'tag'
    const def = TRIP_TAG_MAP[hl.tagId];
    if (!def) {
      banner.classList.add('hidden');
      return;
    }
    prefixEl.textContent = '🗺️ 主題高亮：';
    badge.className = `px-2 py-0.5 rounded-full text-xs font-black border ${def.badgeClass}`;
    badge.textContent = def.id;

    const curItems = prefs.country === 'taiwan' ? TAIWAN_MAP.items : JAPAN_MAP.items;
    const otherItems = prefs.country === 'taiwan' ? JAPAN_MAP.items : TAIWAN_MAP.items;
    const curMatches = curItems.filter((p) => getRecord(p.code).tags.includes(hl.tagId)).length;
    const otherMatches = otherItems.filter((p) => getRecord(p.code).tags.includes(hl.tagId)).length;
    const curLabel = prefs.country === 'taiwan' ? '台灣' : '日本';
    const otherLabel = prefs.country === 'taiwan' ? '日本' : '台灣';
    countEl.textContent =
      otherMatches > 0
        ? `${curLabel} ${curMatches} 處（${otherLabel}還有 ${otherMatches} 處）`
        : `${curLabel}符合 ${curMatches} 處`;
    banner.classList.remove('hidden');
  }

  // =========================================================================
  // 8. 渲染圖例、快刷列、統計資訊與真實海圖 SVG
  // =========================================================================
  function renderLegend() {
    const expandBtn = document.getElementById('btn-legend-expand');
    const container = document.getElementById('legend-items');

    expandBtn.className = ui.legendCollapsed
      ? 'inline-flex lg:hidden items-center gap-1 text-[11px] font-extrabold whitespace-nowrap'
      : 'hidden';
    container.className = `${
      ui.legendCollapsed ? 'hidden lg:grid' : 'grid'
    } grid-cols-1 gap-y-1 sm:gap-y-1.5 text-[10px] leading-tight sm:text-xs lg:text-[13px] font-bold`;

    const levelRows = LEVELS.map(
      (l) => `
      <div class="flex items-center justify-between gap-1 sm:gap-2">
        <div class="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span class="w-3 h-2.5 sm:w-4 sm:h-3 lg:w-5 lg:h-3.5 rounded-[3px] sm:rounded-[4px] shrink-0 border ${
            l.lv === 0 ? 'border-slate-800' : 'border-black/25'
          }" style="background-color:${l.color};"></span>
          <span class="truncate">${l.name}（${l.shortDesc}）</span>
        </div>
        <span class="opacity-75 tabular-nums shrink-0 text-[9px] sm:text-[11px] lg:text-[13px]">
          <span class="lg:hidden">Lv.${l.lv}</span>
          <span class="hidden lg:inline">等級：${l.lv}</span>
        </span>
      </div>
    `
    ).join('');

    const starRow = `
      <div class="pt-1 mt-0.5 sm:pt-1.5 border-t border-current/15 flex items-center justify-between gap-1 sm:gap-2">
        <div class="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span class="w-3 h-3 sm:w-4 sm:h-4 lg:w-5 lg:h-4 flex items-center justify-center shrink-0 text-amber-400 text-xs sm:text-sm lg:text-base leading-none drop-shadow-[0_0_4px_rgba(56,189,248,0.8)]">★</span>
          <span class="truncate">夢想星標<span class="hidden sm:inline">（計畫想去）</span></span>
        </div>
        <button id="btn-legend-collapse" type="button" class="lg:hidden text-[10px] sm:text-[11px] font-extrabold opacity-75 hover:opacity-100 shrink-0 underline">收合 ▴</button>
        <span class="opacity-75 text-[11px] shrink-0 hidden lg:inline">口袋名單</span>
      </div>
    `;
    container.innerHTML = levelRows + starRow;

    const collapseBtn = document.getElementById('btn-legend-collapse');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', () => {
        ui.legendCollapsed = true;
        applyThemeUI();
        renderLegend();
      });
    }
  }

  function getBaseViewBox(country = prefs.country) {
    const isMobile = window.innerWidth < 1024;
    if (country === 'taiwan') {
      return isMobile ? { x: 14, y: 16, w: 620, h: 752 } : { x: 0, y: 0, w: 660, h: 800 };
    }
    return isMobile ? { x: 96, y: 8, w: 848, h: 818 } : { x: 0, y: 0, w: 1000, h: 840 };
  }

  function getCameraMetrics() {
    const base = getBaseViewBox(prefs.country);
    const svg = document.getElementById('map-svg');
    const rect = svg ? svg.getBoundingClientRect() : null;
    const rw = rect && rect.width > 10 ? rect.width : base.w;
    const rh = rect && rect.height > 10 ? rect.height : base.h;
    const baseUnitsPerPx = Math.max(base.w / rw, base.h / rh);
    const zoom = Math.min(4.0, Math.max(1.0, Number(ui.mapZoom) || 1.0));
    const unitsPerPx = baseUnitsPerPx / zoom;
    return {
      base,
      svg,
      rect: {
        left: rect ? rect.left : 0,
        top: rect ? rect.top : 0,
        width: rw,
        height: rh
      },
      zoom,
      baseUnitsPerPx,
      unitsPerPx,
      vbW: rw * unitsPerPx,
      vbH: rh * unitsPerPx
    };
  }

  function clampMapCamera() {
    const base = getBaseViewBox(prefs.country);
    let z = Number(ui.mapZoom) || 1;
    if (z <= 1.02) {
      ui.mapZoom = 1;
      ui.mapCamX = base.x + base.w / 2;
      ui.mapCamY = base.y + base.h / 2;
      return;
    }
    ui.mapZoom = Math.min(4.0, Math.max(1.0, z));
    if (ui.mapCamX === null || Number.isNaN(ui.mapCamX)) ui.mapCamX = base.x + base.w / 2;
    if (ui.mapCamY === null || Number.isNaN(ui.mapCamY)) ui.mapCamY = base.y + base.h / 2;
    ui.mapCamX = Math.min(base.x + base.w, Math.max(base.x, ui.mapCamX));
    ui.mapCamY = Math.min(base.y + base.h, Math.max(base.y, ui.mapCamY));
  }

  function applyMapCamera() {
    clampMapCamera();
    const metrics = getCameraMetrics();
    const { svg, vbW, vbH } = metrics;
    if (svg) {
      const vx = ui.mapCamX - vbW / 2;
      const vy = ui.mapCamY - vbH / 2;
      svg.setAttribute('viewBox', `${vx.toFixed(1)} ${vy.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`);
    }

    const stage = document.getElementById('map-stage');
    const isZoomed = ui.mapZoom > 1.02;
    if (stage) {
      stage.classList.toggle('is-zoomed', isZoomed);
      if (!isZoomed) stage.classList.remove('is-dragging');
    }

    const resetBtn = document.getElementById('btn-zoom-reset');
    const outBtn = document.getElementById('btn-zoom-out');
    const inBtn = document.getElementById('btn-zoom-in');
    if (resetBtn) resetBtn.textContent = `${ui.mapZoom.toFixed(1)}×`;
    if (outBtn) outBtn.disabled = ui.mapZoom <= 1.02;
    if (inBtn) inBtn.disabled = ui.mapZoom >= 3.98;
  }

  function resetMapCamera() {
    const base = getBaseViewBox(prefs.country);
    ui.mapZoom = 1;
    ui.mapCamX = base.x + base.w / 2;
    ui.mapCamY = base.y + base.h / 2;
    applyMapCamera();
    applyThemeUI();
  }

  function setMapZoomAtPoint(nextZoom, clientX = null, clientY = null) {
    const prev = getCameraMetrics();
    const clampedZoom = Math.min(4.0, Math.max(1.0, nextZoom));
    if (clampedZoom <= 1.02) {
      resetMapCamera();
      return;
    }

    const hadZoomed = ui.mapZoom > 1.02;
    if (ui.mapCamX === null || ui.mapCamY === null) {
      ui.mapCamX = prev.base.x + prev.base.w / 2;
      ui.mapCamY = prev.base.y + prev.base.h / 2;
    }

    const centerPxX = prev.rect.left + prev.rect.width / 2;
    const centerPxY = prev.rect.top + prev.rect.height / 2;
    const fx = clientX !== null ? clientX : centerPxX;
    const fy = clientY !== null ? clientY : centerPxY;

    const anchorSvgX = ui.mapCamX + (fx - centerPxX) * prev.unitsPerPx;
    const anchorSvgY = ui.mapCamY + (fy - centerPxY) * prev.unitsPerPx;

    const nextUnitsPerPx = prev.baseUnitsPerPx / clampedZoom;
    ui.mapZoom = clampedZoom;
    ui.mapCamX = anchorSvgX - (fx - centerPxX) * nextUnitsPerPx;
    ui.mapCamY = anchorSvgY - (fy - centerPxY) * nextUnitsPerPx;

    if (window.innerWidth < 1024 && !ui.legendCollapsed) {
      ui.legendCollapsed = true;
      renderLegend();
    }

    applyMapCamera();
    applyThemeUI();

    if (!hadZoomed && !ui.zoomHintShown) {
      ui.zoomHintShown = true;
      showToast('✋ 單指／滑鼠可自由拖曳地圖，雙指捏合可縮放！');
    }
  }

  function stepMapZoom(dir) {
    const stops = [1.0, 1.7, 2.4, 3.2, 4.0];
    const cur = Number(ui.mapZoom) || 1;
    let target = cur;
    if (dir > 0) {
      target = stops.find((s) => s > cur + 0.08) || 4.0;
    } else {
      for (let i = stops.length - 1; i >= 0; i--) {
        if (stops[i] < cur - 0.08) {
          target = stops[i];
          break;
        }
      }
      if (target >= cur) target = 1.0;
    }
    setMapZoomAtPoint(target);
  }

  function bindMapPanZoomEvents() {
    const stage = document.getElementById('map-stage');
    if (!stage) return;

    let panState = { active: false, moved: false, startX: 0, startY: 0, startCamX: 0, startCamY: 0 };
    let pinchState = { active: false, moved: false, startDist: 0, startZoom: 1, anchorX: 0, anchorY: 0 };
    let mouseDrag = { active: false, moved: false, startX: 0, startY: 0, startCamX: 0, startCamY: 0 };

    stage.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 2) {
          e.preventDefault();
          const t1 = e.touches[0];
          const t2 = e.touches[1];
          const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          const m = getCameraMetrics();
          const curX = ui.mapCamX !== null ? ui.mapCamX : m.base.x + m.base.w / 2;
          const curY = ui.mapCamY !== null ? ui.mapCamY : m.base.y + m.base.h / 2;
          const cx = m.rect.left + m.rect.width / 2;
          const cy = m.rect.top + m.rect.height / 2;

          pinchState = {
            active: true,
            moved: true,
            startDist: dist,
            startZoom: ui.mapZoom || 1,
            anchorX: curX + (midX - cx) * m.unitsPerPx,
            anchorY: curY + (midY - cy) * m.unitsPerPx
          };
          panState.active = false;
          if (window.innerWidth < 1024 && !ui.legendCollapsed) {
            ui.legendCollapsed = true;
            applyThemeUI();
            renderLegend();
          }
          return;
        }

        if (e.touches.length === 1 && ui.mapZoom > 1.02) {
          const t = e.touches[0];
          const m = getCameraMetrics();
          panState = {
            active: true,
            moved: false,
            startX: t.clientX,
            startY: t.clientY,
            startCamX: ui.mapCamX !== null ? ui.mapCamX : m.base.x + m.base.w / 2,
            startCamY: ui.mapCamY !== null ? ui.mapCamY : m.base.y + m.base.h / 2
          };
        }
      },
      { passive: false }
    );

    stage.addEventListener(
      'touchmove',
      (e) => {
        if (pinchState.active && e.touches.length === 2) {
          e.preventDefault();
          const t1 = e.touches[0];
          const t2 = e.touches[1];
          const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          const m = getCameraMetrics();
          const nextZoom = Math.min(4.0, Math.max(1.0, pinchState.startZoom * (dist / pinchState.startDist)));
          const nextUnitsPerPx = m.baseUnitsPerPx / nextZoom;
          const cx = m.rect.left + m.rect.width / 2;
          const cy = m.rect.top + m.rect.height / 2;

          ui.mapZoom = nextZoom;
          ui.mapCamX = pinchState.anchorX - (midX - cx) * nextUnitsPerPx;
          ui.mapCamY = pinchState.anchorY - (midY - cy) * nextUnitsPerPx;
          applyMapCamera();
          applyThemeUI();
          return;
        }

        if (panState.active && e.touches.length === 1 && ui.mapZoom > 1.02) {
          const t = e.touches[0];
          const dx = t.clientX - panState.startX;
          const dy = t.clientY - panState.startY;
          if (!panState.moved && Math.hypot(dx, dy) > 6) {
            panState.moved = true;
            stage.classList.add('is-dragging');
          }
          if (panState.moved) {
            e.preventDefault();
            const m = getCameraMetrics();
            ui.mapCamX = panState.startCamX - dx * m.unitsPerPx;
            ui.mapCamY = panState.startCamY - dy * m.unitsPerPx;
            applyMapCamera();
          }
        }
      },
      { passive: false }
    );

    const endTouch = (e) => {
      if (pinchState.active && e.touches && e.touches.length === 1 && ui.mapZoom > 1.02) {
        const t = e.touches[0];
        const m = getCameraMetrics();
        pinchState.active = false;
        panState = {
          active: true,
          moved: true,
          startX: t.clientX,
          startY: t.clientY,
          startCamX: ui.mapCamX !== null ? ui.mapCamX : m.base.x + m.base.w / 2,
          startCamY: ui.mapCamY !== null ? ui.mapCamY : m.base.y + m.base.h / 2
        };
        return;
      }
      if (pinchState.moved || panState.moved) {
        ui.suppressClickUntil = Date.now() + 240;
      }
      pinchState.active = false;
      pinchState.moved = false;
      panState.active = false;
      panState.moved = false;
      stage.classList.remove('is-dragging');
    };
    stage.addEventListener('touchend', endTouch);
    stage.addEventListener('touchcancel', endTouch);

    stage.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || ui.mapZoom <= 1.02) return;
      const m = getCameraMetrics();
      mouseDrag = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        startCamX: ui.mapCamX !== null ? ui.mapCamX : m.base.x + m.base.w / 2,
        startCamY: ui.mapCamY !== null ? ui.mapCamY : m.base.y + m.base.h / 2
      };
    });

    window.addEventListener('mousemove', (e) => {
      if (!mouseDrag.active) return;
      const dx = e.clientX - mouseDrag.startX;
      const dy = e.clientY - mouseDrag.startY;
      if (!mouseDrag.moved && Math.hypot(dx, dy) > 6) {
        mouseDrag.moved = true;
        stage.classList.add('is-dragging');
        hideHoverTooltip();
      }
      if (mouseDrag.moved) {
        const m = getCameraMetrics();
        ui.mapCamX = mouseDrag.startCamX - dx * m.unitsPerPx;
        ui.mapCamY = mouseDrag.startCamY - dy * m.unitsPerPx;
        applyMapCamera();
      }
    });

    window.addEventListener('mouseup', () => {
      if (!mouseDrag.active) return;
      if (mouseDrag.moved) {
        ui.suppressClickUntil = Date.now() + 240;
      }
      mouseDrag.active = false;
      mouseDrag.moved = false;
      stage.classList.remove('is-dragging');
    });

    stage.addEventListener(
      'wheel',
      (e) => {
        if (!e.ctrlKey && ui.mapZoom <= 1.02) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        setMapZoomAtPoint((ui.mapZoom || 1) * factor, e.clientX, e.clientY);
      },
      { passive: false }
    );
  }

  function applyMapZoomUI() {
    applyMapCamera();
  }

  function updateBrushUndoButton() {
    const undoBtn = document.getElementById('btn-brush-undo');
    if (!undoBtn) return;
    const count = ui.brushUndoStack.length;
    undoBtn.disabled = count === 0;
    undoBtn.textContent = count > 0 ? `↩️ 復原 (${count})` : '↩️ 復原';
  }

  function renderBrushPalette() {
    const bar = document.getElementById('brush-bar');
    bar.classList.toggle('hidden', !ui.brushMode);
    if (!ui.brushMode) return;

    const palette = document.getElementById('brush-palette');
    const levelBtns = LEVELS.map((l) => {
      const active = ui.brushValue === l.lv;
      return `
        <button type="button" data-brush-val="${l.lv}"
          class="atlas-brush-chip inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold transition active:scale-95 ${
            active ? 'is-active' : ''
          }">
          <span class="w-3 h-3 rounded-sm border border-black/25" style="background-color:${l.color};"></span>
          <span>Lv.${l.lv} ${l.name}</span>
        </button>
      `;
    }).join('');

    const wishActive = ui.brushValue === 'wish';
    const wishBtn = `
      <button type="button" data-brush-val="wish"
        class="atlas-brush-chip is-wish inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold transition active:scale-95 ${
          wishActive ? 'is-active' : ''
        }">
        <span>⭐ 夢想星標</span>
      </button>
    `;

    palette.innerHTML = levelBtns + wishBtn;
    updateBrushUndoButton();
  }

  function publishTwjpBrief(tw, jp, totalCombined) {
    if (!window.XiaoaiEmbed || !window.XiaoaiEmbed.brief) return;
    const now = new Date();
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const upcoming = (countdowns || [])
      .map((c) => {
        const m = String(c.date || '').match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (!m) return null;
        const targetUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        const daysLeft = Math.round((targetUtc - todayUtc) / 86400000);
        return { title: c.title || '', date: c.date || '', daysLeft };
      })
      .filter((x) => x && x.title && x.daysLeft >= 0)
      .sort((a, b) => a.daysLeft - b.daysLeft);

    const unlockedCount = Object.keys((achState && achState.unlockedAt) || {}).length;
    const totalVisited = (jp.visited || 0) + (tw.visited || 0);
    window.XiaoaiEmbed.brief.update('twjp-map', {
      jpVisited: jp.visited,
      jpTotal: jp.total,
      twVisited: tw.visited,
      twTotal: tw.total,
      visitedCount: totalVisited,
      totalVisited: totalVisited,
      totalScore: totalCombined,
      nextTrip: upcoming[0] || null,
      achievementsCount: unlockedCount,
      unlockedCount: unlockedCount,
      achievementsUnlocked: unlockedCount,
      achievementsTotal: Array.isArray(ACHIEVEMENTS) ? ACHIEVEMENTS.length : 38
    });
  }

  function renderHUD() {
    const cur = calcStats(prefs.country);
    const tw = calcStats('taiwan');
    const jp = calcStats('japan');
    const totalCombined = tw.score + jp.score;

    document.getElementById('score-value').textContent = cur.score;
    document.getElementById('visited-summary').textContent = `已踏足 ${cur.visited} / ${cur.total} (${cur.pct}%)`;
    document.getElementById('wish-summary').textContent = `⭐ ${cur.wishCount} 星標`;
    document.getElementById('total-combined-score').textContent = `台日總分 ${totalCombined}`;
    document.getElementById('xiaoai-rank-badge').textContent = getRankInfo(totalCombined);
    publishTwjpBrief(tw, jp, totalCombined);
  }

  function createSvgElement(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
    return el;
  }

  function starPolygonPoints(cx, cy, outerR, innerR) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
    }
    return pts.join(' ');
  }

  function parseViewBoxSize(viewBoxStr) {
    const parts = String(viewBoxStr || '0 0 1000 840')
      .trim()
      .split(/\s+/)
      .map(Number);
    return { w: parts[2] || 1000, h: parts[3] || 840 };
  }

  function buildOceanAndCompassLayer(w, h, isTaiwan) {
    const g = createSvgElement('g', { id: 'map-ocean-layer', class: 'map-ocean-grid' });
    const step = 80;
    for (let x = -560; x <= w + 560; x += step) {
      g.appendChild(
        createSvgElement('line', {
          x1: x,
          y1: -560,
          x2: x,
          y2: h + 560,
          'stroke-width': '1',
          'stroke-dasharray': '4 6'
        })
      );
    }
    for (let y = -560; y <= h + 560; y += step) {
      g.appendChild(
        createSvgElement('line', {
          x1: -560,
          y1: y,
          x2: w + 560,
          y2: y,
          'stroke-width': '1',
          'stroke-dasharray': '4 6'
        })
      );
    }

    const cx = isTaiwan ? 585 : 915;
    const cy = isTaiwan ? 730 : 760;
    const comp = createSvgElement('g', {
      class: 'map-compass',
      transform: `translate(${cx}, ${cy})`,
      opacity: '0.68'
    });
    comp.appendChild(createSvgElement('circle', { cx: 0, cy: 0, r: 22, fill: 'none', 'stroke-width': '1.2' }));
    comp.appendChild(
      createSvgElement('circle', {
        cx: 0,
        cy: 0,
        r: 17,
        fill: 'none',
        'stroke-width': '0.9',
        'stroke-dasharray': '2 3'
      })
    );
    comp.appendChild(createSvgElement('polygon', { points: '0,-20 4.5,-4.5 0,0 -4.5,-4.5' }));
    comp.appendChild(createSvgElement('polygon', { points: '0,20 4.5,4.5 0,0 -4.5,4.5', opacity: '0.42' }));
    comp.appendChild(createSvgElement('polygon', { points: '-20,0 -4.5,-4.5 0,0 -4.5,4.5', opacity: '0.42' }));
    comp.appendChild(createSvgElement('polygon', { points: '20,0 4.5,-4.5 0,0 4.5,4.5', opacity: '0.42' }));
    const northText = createSvgElement('text', {
      x: 0,
      y: -26,
      'text-anchor': 'middle',
      'font-size': '11',
      'font-weight': '900'
    });
    northText.textContent = 'N';
    comp.appendChild(northText);
    g.appendChild(comp);
    return g;
  }

  function buildMapSVG() {
    const isTaiwan = prefs.country === 'taiwan';
    const mapDef = isTaiwan ? TAIWAN_MAP : JAPAN_MAP;
    const { w, h } = parseViewBoxSize(mapDef.viewBox);
    const svg = document.getElementById('map-svg');
    svg.setAttribute('viewBox', mapDef.viewBox);
    svg.innerHTML = '';

    Object.keys(svgNodeCache).forEach((k) => {
      delete svgNodeCache[k];
    });

    const defs = createSvgElement('defs');
    const landShadow = createSvgElement('filter', {
      id: 'land-shadow',
      x: '-8%',
      y: '-8%',
      width: '116%',
      height: '116%'
    });
    landShadow.appendChild(
      createSvgElement('feDropShadow', {
        dx: '0',
        dy: '2',
        stdDeviation: '2.2',
        'flood-color': '#0F172A',
        'flood-opacity': '0.18'
      })
    );
    defs.appendChild(landShadow);
    svg.appendChild(defs);

    svg.appendChild(buildOceanAndCompassLayer(w, h, isTaiwan));

    const insetsLayer = createSvgElement('g', { id: 'map-insets-layer' });
    const prefsLayer = createSvgElement('g', { id: 'map-prefs-layer', filter: 'url(#land-shadow)' });
    const routeLayer = createSvgElement('g', { id: 'map-route-layer' });

    const starOuter = 8.2 * (mapDef.starScale || 1);
    const starInner = 3.7 * (mapDef.starScale || 1);

    mapDef.items.forEach((p) => {
      if (p.inset) {
        const box = createSvgElement('rect', {
          x: p.inset.x,
          y: p.inset.y,
          width: p.inset.w,
          height: p.inset.h,
          rx: '14',
          'stroke-width': '1.6',
          'stroke-dasharray': '5 4',
          class: 'map-inset-box'
        });
        const titleEl = createSvgElement('text', {
          x: p.inset.x + 12,
          y: p.inset.y + 20,
          'font-size': '12',
          'font-weight': '800',
          class: 'map-inset-title'
        });
        titleEl.textContent = p.inset.title;
        insetsLayer.appendChild(box);
        insetsLayer.appendChild(titleEl);
      }

      const g = createSvgElement('g', {
        class: 'pref-group',
        'data-code': p.code
      });

      if (p.inset) {
        g.appendChild(
          createSvgElement('rect', {
            x: p.inset.x,
            y: p.inset.y,
            width: p.inset.w,
            height: p.inset.h,
            rx: '14',
            class: 'map-inset-hitbox'
          })
        );
      }

      const path = createSvgElement('path', {
        d: p.d,
        fill: LEVEL_MAP[0].color,
        class: 'pref-shape'
      });
      g.appendChild(path);

      let labelWrap = null;
      let textEl = null;
      let calloutPill = null;
      let calloutLine = null;
      let calloutDot = null;

      if (p.callout) {
        const cw = p.short.length * 14 + 20;
        const ch = 24;
        const calloutG = createSvgElement('g', { class: 'map-callout-group' });

        calloutLine = createSvgElement('line', {
          x1: p.callout.lx,
          y1: p.callout.ly,
          x2: p.callout.x,
          y2: p.callout.y,
          'stroke-width': '1.6',
          'stroke-dasharray': '3 2.5',
          class: 'map-callout-line'
        });
        calloutDot = createSvgElement('circle', {
          cx: p.callout.lx,
          cy: p.callout.ly,
          r: '2.6',
          class: 'map-callout-dot'
        });
        calloutPill = createSvgElement('rect', {
          x: p.callout.x - cw / 2,
          y: p.callout.y - ch / 2,
          width: cw,
          height: ch,
          rx: ch / 2,
          fill: LEVEL_MAP[0].color,
          class: 'map-callout-pill'
        });
        textEl = createSvgElement('text', {
          x: p.callout.x,
          y: p.callout.y,
          'text-anchor': 'middle',
          dy: '0.35em',
          'font-size': p.fs || 12.5,
          fill: '#111111',
          stroke: 'rgba(255,255,255,0.68)',
          'stroke-width': '2.2',
          class: 'pref-label'
        });
        textEl.textContent = p.short;

        calloutG.appendChild(calloutLine);
        calloutG.appendChild(calloutDot);
        calloutG.appendChild(calloutPill);
        calloutG.appendChild(textEl);
        g.appendChild(calloutG);
        labelWrap = calloutG;
      } else if (!p.inset) {
        textEl = createSvgElement('text', {
          x: p.tx,
          y: p.ty,
          'text-anchor': 'middle',
          dy: '0.35em',
          'font-size': p.fs || 12,
          fill: '#111111',
          stroke: 'rgba(255,255,255,0.68)',
          'stroke-width': '2.4',
          class: 'pref-label'
        });
        textEl.textContent = p.short;
        g.appendChild(textEl);
        labelWrap = textEl;
      }

      const starG = createSvgElement('g', {
        class: 'wish-star-badge',
        style: 'display:none',
        'data-visible': '0'
      });
      const starPoly = createSvgElement('polygon', {
        points: starPolygonPoints(p.sx, p.sy, starOuter, starInner),
        fill: '#FACC15',
        stroke: '#0F172A',
        'stroke-width': '1.35',
        'stroke-linejoin': 'round'
      });
      starG.appendChild(starPoly);
      g.appendChild(starG);

      prefsLayer.appendChild(g);
      svgNodeCache[p.code] = {
        g,
        path,
        text: textEl,
        labelWrap,
        calloutPill,
        calloutLine,
        calloutDot,
        starG
      };
    });

    svg.appendChild(insetsLayer);
    svg.appendChild(prefsLayer);
    svg.appendChild(routeLayer);

    ui.renderedMapCountry = prefs.country;
  }

  function renderMapRouteLayer() {
    const routeLayer = document.getElementById('map-route-layer');
    if (!routeLayer) return;
    routeLayer.innerHTML = '';

    const hl = ui.mapHighlight;
    if (!hl || hl.mode !== 'trip' || hl.country !== prefs.country) return;

    const pts = [];
    (hl.codes || []).forEach((code) => {
      const m = PLACE_MAP[code];
      if (m && m.country === prefs.country) {
        pts.push({ code, x: m.cx, y: m.cy, short: m.short });
      }
    });
    if (pts.length === 0) return;

    const isStar = prefs.theme === 'starry';
    const lineColor = isStar ? '#38BDF8' : '#0284C7';
    const nodeFill = isStar ? '#F472B6' : '#E11D48';

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const arcOffset = Math.min(55, Math.max(18, len * 0.2));
      const mx = (a.x + b.x) / 2 - (dy / len) * arcOffset;
      const my = (a.y + b.y) / 2 + (dx / len) * arcOffset;

      routeLayer.appendChild(
        createSvgElement('path', {
          d: `M ${a.x} ${a.y} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x} ${b.y}`,
          class: 'trip-route-line',
          stroke: lineColor,
          'stroke-width': '3.5'
        })
      );
    }

    pts.forEach((pt, idx) => {
      const ng = createSvgElement('g', { class: 'trip-route-node' });
      ng.appendChild(
        createSvgElement('circle', {
          cx: pt.x,
          cy: pt.y,
          r: '10.5',
          fill: nodeFill,
          stroke: '#FFFFFF',
          'stroke-width': '2'
        })
      );
      const num = createSvgElement('text', {
        x: pt.x,
        y: pt.y,
        'text-anchor': 'middle',
        dy: '0.35em',
        fill: '#FFFFFF',
        'font-size': '11',
        'font-weight': '900'
      });
      num.textContent = String(idx + 1);
      ng.appendChild(num);
      routeLayer.appendChild(ng);
    });
  }

  function updateMapSVGStyles() {
    const isStar = prefs.theme === 'starry';
    const mapDef = prefs.country === 'taiwan' ? TAIWAN_MAP : JAPAN_MAP;
    const hl = ui.mapHighlight;

    const oceanLayer = document.getElementById('map-ocean-layer');
    if (oceanLayer) {
      oceanLayer.querySelectorAll('line').forEach((ln) => {
        ln.setAttribute('stroke', isStar ? 'rgba(186, 214, 255, 0.085)' : 'rgba(51, 65, 85, 0.08)');
      });
      const compass = oceanLayer.querySelector('.map-compass');
      if (compass) {
        const compCol = isStar ? '#93C5FD' : '#475569';
        compass.querySelectorAll('circle').forEach((c) => c.setAttribute('stroke', compCol));
        compass.querySelectorAll('polygon, text').forEach((el) => el.setAttribute('fill', compCol));
      }
    }

    const insetsLayer = document.getElementById('map-insets-layer');
    if (insetsLayer) {
      insetsLayer.querySelectorAll('.map-inset-box').forEach((b) => {
        b.setAttribute('fill', isStar ? 'rgba(11, 18, 36, 0.45)' : 'rgba(255, 252, 247, 0.48)');
        b.setAttribute('stroke', isStar ? 'rgba(186, 214, 255, 0.36)' : 'rgba(51, 65, 85, 0.34)');
      });
      insetsLayer.querySelectorAll('.map-inset-title').forEach((t) => {
        t.setAttribute('fill', isStar ? '#CBD5E1' : '#334155');
      });
    }

    const tripSet = hl && hl.mode === 'trip' ? new Set(hl.codes || []) : null;
    const codesSet = hl && hl.mode === 'codes' ? new Set(hl.codes || []) : null;

    mapDef.items.forEach((p) => {
      const nodes = svgNodeCache[p.code];
      if (!nodes) return;
      const rec = getRecord(p.code);
      const lvObj = LEVEL_MAP[rec.level] || LEVEL_MAP[0];

      let isHighlighted = false;
      let isDimmed = false;
      let isGapMissing = false;

      if (hl) {
        if (hl.mode === 'tag') {
          const matched = rec.tags.includes(hl.tagId);
          isHighlighted = matched;
          isDimmed = !matched;
        } else if (hl.mode === 'region') {
          if (hl.country === prefs.country && p.region === hl.regionName) {
            if (rec.level > 0) isHighlighted = true;
            else isGapMissing = true;
          } else {
            isDimmed = true;
          }
        } else if (hl.mode === 'trip' && tripSet) {
          isHighlighted = tripSet.has(p.code);
          isDimmed = !isHighlighted;
        } else if (hl.mode === 'codes' && codesSet) {
          isHighlighted = codesSet.has(p.code);
          isDimmed = !isHighlighted;
        }
      }

      nodes.g.classList.toggle('pref-highlighted', isHighlighted);
      nodes.g.classList.toggle('pref-dimmed', isDimmed);
      nodes.g.classList.toggle('pref-gap-missing', isGapMissing);

      nodes.path.setAttribute('fill', lvObj.color);
      if (nodes.calloutPill) {
        nodes.calloutPill.setAttribute('fill', lvObj.color);
      }
      if (nodes.calloutLine) {
        nodes.calloutLine.setAttribute('stroke', isStar ? '#93C5FD' : '#1E293B');
      }
      if (nodes.calloutDot) {
        nodes.calloutDot.setAttribute('fill', isStar ? '#93C5FD' : '#1E293B');
      }

      const isDarkBg = rec.level >= 4 || rec.level === 1;
      if (nodes.text) {
        nodes.text.setAttribute('fill', isDarkBg ? '#FFFFFF' : '#111111');
        nodes.text.setAttribute('stroke', isDarkBg ? 'rgba(0,0,0,0.32)' : 'rgba(255,255,255,0.75)');
      }

      if (nodes.labelWrap) {
        nodes.labelWrap.style.display = prefs.showLabels ? '' : 'none';
      }

      nodes.starG.style.display = rec.wish ? '' : 'none';
      nodes.starG.setAttribute('data-visible', rec.wish ? '1' : '0');
    });

    renderMapRouteLayer();
  }

  function renderMapSVG() {
    if (ui.renderedMapCountry !== prefs.country || Object.keys(svgNodeCache).length === 0) {
      buildMapSVG();
    }
    updateMapSVGStyles();
    applyMapCamera();
  }

  const ttEl = document.getElementById('hover-tooltip');
  function showHoverTooltip(e, code) {
    const meta = PLACE_MAP[code];
    if (!meta || !ttEl) return;
    const rec = getRecord(code);
    const lv = LEVEL_MAP[rec.level] || LEVEL_MAP[0];
    document.getElementById('tt-title').textContent = `${meta.name}（${meta.region}）${rec.wish ? ' ⭐' : ''}`;
    const parts = [`Lv.${rec.level} ${lv.name}`];
    if (rec.visits > 0) parts.push(`去過 ${rec.visits} 次`);
    if (rec.wish) parts.push('夢想星標');
    const tagLine = rec.tags.length > 0 ? rec.tags.join(' ') : '';
    document.getElementById('tt-sub').innerHTML =
      escapeHTML(parts.join(' · ')) +
      (tagLine ? `<div class="mt-1 text-[11px] text-amber-200 font-bold">${escapeHTML(tagLine)}</div>` : '');
    ttEl.classList.remove('hidden');
    moveHoverTooltip(e);
  }

  function moveHoverTooltip(e) {
    if (!ttEl) return;
    const pad = 14;
    let x = e.clientX + pad;
    let y = e.clientY + pad;
    const rect = ttEl.getBoundingClientRect();
    if (x + rect.width > window.innerWidth - 10) x = e.clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 10) y = e.clientY - rect.height - pad;
    ttEl.style.left = `${x}px`;
    ttEl.style.top = `${y}px`;
  }

  function hideHoverTooltip() {
    ui.hoverCode = null;
    if (ttEl) ttEl.classList.add('hidden');
  }

  // =========================================================================
  // 9. 點擊縣市（快刷模式上色 / 復原 / 切換星標 or 開啟編輯彈窗）
  // =========================================================================
  function pushBrushUndo(code, prevRecord) {
    ui.brushUndoStack.push({ code, prev: cloneRecord(prevRecord) });
    if (ui.brushUndoStack.length > 15) {
      ui.brushUndoStack.shift();
    }
    updateBrushUndoButton();
  }

  function applyBrushLevelChange(code, cur, nextLv) {
    pushBrushUndo(code, cur);
    const unlockedDream = cur.wish && cur.level === 0 && nextLv >= 1;
    records[code] = {
      ...cur,
      level: nextLv,
      visits: nextLv === 0 ? 0 : Math.max(1, cur.visits),
      wish: unlockedDream ? false : cur.wish,
      tags: nextLv === 0 ? [] : cur.tags,
      trips: nextLv === 0 ? [] : cur.trips
    };
    persistRegions();
    if (unlockedDream) {
      achState.dreamUnlocks = (achState.dreamUnlocks || 0) + 1;
      persistAchievements();
      queueAchievementsSync();
    }
    renderAll();
    queueRegionSync(code);

    if (unlockedDream) {
      launchDreamFireworks();
      setXiaoaiMood('cheer', 5500);
      playXiaoaiVoice('celebrate');
      setXiaoaiMessage(`🎆 夢想解鎖！「${PLACE_MAP[code].name}」從星標變成真實足跡啦！小愛幫你放煙火慶祝～✨`);
    } else {
      triggerXiaoaiForPlace(code, nextLv);
    }
    evaluateAchievements({ announce: true });
  }

  function handlePrefClick(code) {
    hideHoverTooltip();
    if (!PLACE_MAP[code]) return;

    if (ui.brushMode) {
      const cur = getRecord(code);
      if (ui.brushValue === 'wish') {
        pushBrushUndo(code, cur);
        const nextWish = !cur.wish;
        records[code] = { ...cur, wish: nextWish };
        persistRegions();
        renderAll();
        queueRegionSync(code);
        triggerXiaoaiWishToggle(code, nextWish);
        return;
      }

      const nextLv = ui.brushValue;
      if (nextLv === 0 && cur.trips.length > 0) {
        openConfirm(
          '確定設為未踏足 (Lv.0)？',
          `「${PLACE_MAP[code].name}」目前有 ${cur.trips.length} 筆文字足跡紀錄，改為 Lv.0 將會一併清除（若誤觸可點快刷列的「↩️ 復原」）。`,
          () => applyBrushLevelChange(code, cur, 0)
        );
        return;
      }

      applyBrushLevelChange(code, cur, nextLv);
      return;
    }

    openEditModal(code);
  }

  function undoBrushAction() {
    if (ui.brushUndoStack.length === 0) return;
    const entry = ui.brushUndoStack.pop();
    const meta = PLACE_MAP[entry.code];
    records[entry.code] = normalizeRecord(entry.prev);
    persistRegions();
    renderAll();
    queueRegionSync(entry.code);
    updateBrushUndoButton();
    if (meta) {
      showToast(`↩️ 已復原「${meta.name}」上一步設定`, 'info');
    }
  }

  // =========================================================================
  // 10. 縣市極簡編輯彈窗（含鄰近機場與直連機票雷達卡片）
  // =========================================================================
  function setTripEditState(tripObj) {
    const banner = document.getElementById('trip-edit-banner');
    const addBtn = document.getElementById('btn-add-trip');
    const dateEl = document.getElementById('input-trip-date');
    const compEl = document.getElementById('input-trip-companion');
    const noteEl = document.getElementById('input-trip-note');

    if (tripObj) {
      ui.editingTripId = tripObj.id;
      dateEl.value = tripObj.date || '';
      compEl.value = tripObj.companion || '';
      noteEl.value = tripObj.note || '';
      ui.draftTripTags = [...normalizeTags(tripObj.tags)];
      if (banner) banner.classList.remove('hidden');
      if (addBtn) {
        addBtn.textContent = '✓ 更新紀錄';
        addBtn.className =
          'px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap active:scale-95 transition';
      }
      renderEditModalBody();
      noteEl.focus();
    } else {
      ui.editingTripId = null;
      dateEl.value = '';
      compEl.value = '';
      noteEl.value = '';
      ui.draftTripTags = [];
      if (banner) banner.classList.add('hidden');
      if (addBtn) {
        addBtn.textContent = '＋ 加入紀錄';
        addBtn.className =
          'px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold whitespace-nowrap active:scale-95 transition';
      }
    }
  }

  function renderEditFlightCard(code) {
    const card = document.getElementById('edit-flight-card');
    const airportEl = document.getElementById('edit-flight-airport');
    const rmqEl = document.getElementById('edit-flight-rmq');
    const priceEl = document.getElementById('edit-flight-price');
    const linkEl = document.getElementById('btn-edit-open-flight');
    if (!card) return;

    const ap = JP_PREF_AIRPORTS[code];
    if (!ap) {
      card.classList.add('hidden');
      return;
    }

    airportEl.textContent = `${ap.code} ${ap.name}`;
    if (rmqEl) rmqEl.classList.toggle('hidden', !ap.rmq);
    if (priceEl) {
      const deal = getCachedFlightMinPrice(ap.code);
      if (deal) {
        priceEl.textContent = formatFlightDealShort(deal);
        priceEl.classList.remove('hidden');
      } else {
        priceEl.classList.add('hidden');
      }
    }
    if (linkEl) linkEl.href = `../flight/?dest=${encodeURIComponent(ap.code)}&tab=live`;
    card.classList.remove('hidden');
  }

  function openEditModal(code) {
    const meta = PLACE_MAP[code];
    if (!meta) return;
    const rec = getRecord(code);
    ui.editingCode = code;
    ui.editingOrigLevel = rec.level;
    ui.editingOrigWish = rec.wish;
    ui.editingDraft = {
      level: rec.level,
      visits: rec.visits,
      wish: rec.wish,
      tags: [...rec.tags],
      trips: rec.trips.map((t) => ({ ...t, tags: [...normalizeTags(t.tags)] }))
    };

    document.getElementById('edit-region-tag').textContent = `${meta.countryLabel}・${meta.region}`;
    document.getElementById('edit-place-name').textContent = meta.name;
    renderEditFlightCard(code);
    setTripEditState(null);
    renderEditModalBody();
    openModalEl('edit-modal');
  }

  function closeEditModal(restoreMap = true) {
    ui.editingCode = null;
    ui.editingDraft = null;
    setTripEditState(null);
    closeModalEl('edit-modal');
    if (restoreMap) updateMapSVGStyles();
  }

  function previewDraftOnMap() {
    if (!ui.editingCode || !ui.editingDraft) return;
    const nodes = svgNodeCache[ui.editingCode];
    if (!nodes) return;
    const lvObj = LEVEL_MAP[ui.editingDraft.level] || LEVEL_MAP[0];
    nodes.path.setAttribute('fill', lvObj.color);
    if (nodes.calloutPill) {
      nodes.calloutPill.setAttribute('fill', lvObj.color);
    }
    const isDarkBg = ui.editingDraft.level >= 4 || ui.editingDraft.level === 1;
    if (nodes.text) {
      nodes.text.setAttribute('fill', isDarkBg ? '#FFFFFF' : '#111111');
      nodes.text.setAttribute('stroke', isDarkBg ? 'rgba(0,0,0,0.32)' : 'rgba(255,255,255,0.75)');
    }
    nodes.starG.style.display = ui.editingDraft.wish ? '' : 'none';
  }

  function renderEditTagPicker() {
    const picker = document.getElementById('edit-tag-picker');
    const hint = document.getElementById('draft-tags-hint');
    if (hint) {
      hint.textContent =
        ui.draftTripTags.length > 0 ? `已選 ${ui.draftTripTags.length} 個主題` : '點選貼上標籤';
    }

    picker.innerHTML = TRIP_TAGS.map((t) => {
      const selected = ui.draftTripTags.includes(t.id);
      return `
        <button type="button" data-toggle-trip-tag="${escapeHTML(t.id)}"
          class="px-2.5 py-1 rounded-full text-xs font-extrabold border transition active:scale-95 ${
            selected ? t.activeClass : t.chipClass
          }">
          ${escapeHTML(t.id)}
        </button>
      `;
    }).join('');

    picker.querySelectorAll('[data-toggle-trip-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tagId = btn.dataset.toggleTripTag;
        if (ui.draftTripTags.includes(tagId)) {
          ui.draftTripTags = ui.draftTripTags.filter((x) => x !== tagId);
        } else {
          ui.draftTripTags.push(tagId);
        }
        renderEditTagPicker();
      });
    });
  }

  function renderEditModalBody() {
    const draft = ui.editingDraft;
    if (!draft) return;

    const grid = document.getElementById('edit-level-grid');
    grid.innerHTML = LEVELS.map((l) => {
      const selected = draft.level === l.lv;
      return `
        <button type="button" data-pick-lv="${l.lv}"
          class="flex items-center gap-2.5 p-2.5 rounded-2xl border-2 text-left transition active:scale-[0.98] ${
            selected ? 'border-slate-900 bg-slate-100 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'
          }">
          <span class="w-7 h-7 rounded-xl shrink-0 border ${
            l.lv === 0 ? 'border-slate-800' : 'border-black/15'
          }" style="background-color:${l.color};"></span>
          <div class="min-w-0">
            <div class="text-sm font-black text-slate-900 leading-tight">${l.name} <span class="text-xs font-bold text-slate-500">Lv.${l.lv}</span></div>
            <div class="text-[11px] font-semibold text-slate-500 truncate">${l.desc}</div>
          </div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('[data-pick-lv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = Number(btn.dataset.pickLv);
        draft.level = picked;
        if (picked > 0 && draft.visits === 0) draft.visits = 1;
        if (picked === 0) draft.visits = 0;
        renderEditModalBody();
        previewDraftOnMap();
      });
    });

    const lv0Warn = document.getElementById('lv0-clear-warning');
    if (lv0Warn) {
      lv0Warn.classList.toggle('hidden', !(draft.level === 0 && draft.trips.length > 0));
    }

    const wishBtn = document.getElementById('btn-toggle-wish');
    const wishStar = document.getElementById('wish-toggle-star');
    const wishPill = document.getElementById('wish-toggle-pill');
    const dreamBanner = document.getElementById('dream-unlock-banner');

    const willUnlockDream = ui.editingOrigWish && ui.editingOrigLevel === 0 && draft.level >= 1;
    dreamBanner.classList.toggle('hidden', !willUnlockDream);

    if (draft.wish) {
      wishBtn.className =
        'w-full flex items-center justify-between px-4 py-2.5 rounded-2xl border-2 transition active:scale-[0.99] bg-amber-50/90 border-amber-400 text-amber-950 shadow-sm';
      wishStar.textContent = '★';
      wishStar.className = 'text-xl leading-none text-amber-400 drop-shadow-[0_0_4px_rgba(250,204,21,0.9)]';
      wishPill.textContent = '⭐ 已標記';
      wishPill.className = 'px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 bg-amber-400 text-slate-950';
    } else {
      wishBtn.className =
        'w-full flex items-center justify-between px-4 py-2.5 rounded-2xl border-2 transition active:scale-[0.99] bg-white border-slate-200 text-slate-700 hover:border-amber-300';
      wishStar.textContent = '☆';
      wishStar.className = 'text-xl leading-none text-slate-400';
      wishPill.textContent = '未標記';
      wishPill.className = 'px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 bg-slate-100 text-slate-500';
    }

    document.getElementById('edit-visit-count').textContent = `${draft.visits} 次`;

    renderEditTagPicker();

    document.getElementById('edit-trips-badge').textContent = `${draft.trips.length} 筆`;
    const tripsList = document.getElementById('edit-trips-list');
    if (draft.trips.length === 0) {
      tripsList.innerHTML =
        '<div class="text-[11px] text-slate-400 text-center py-1.5">尚無文字足跡，填寫或點選主題貼紙後直接按確定儲存也會自動建立喔</div>';
    } else {
      tripsList.innerHTML = draft.trips
        .map((t) => {
          const isEditing = ui.editingTripId === t.id;
          return `
            <div class="flex items-start justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs transition ${
              isEditing ? 'trip-editing-card' : ''
            }">
              <div class="min-w-0 space-y-1 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  ${
                    t.date
                      ? `<span class="font-extrabold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">${escapeHTML(t.date)}</span>`
                      : ''
                  }
                  ${
                    t.companion
                      ? `<span class="font-bold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">${escapeHTML(
                          t.companion
                        )}</span>`
                      : ''
                  }
                </div>
                ${t.note ? `<div class="text-slate-700 font-medium break-words">${escapeHTML(t.note)}</div>` : ''}
                ${
                  t.tags && t.tags.length > 0
                    ? `<div class="flex flex-wrap items-center gap-1 pt-0.5">${renderMiniTagBadges(t.tags)}</div>`
                    : ''
                }
              </div>
              <div class="flex items-center gap-0.5 shrink-0">
                <button type="button" data-edit-trip="${escapeHTML(t.id)}"
                  class="px-1.5 py-1 rounded-lg text-[11px] font-extrabold text-sky-600 hover:bg-sky-50 transition">
                  編輯
                </button>
                <button type="button" data-remove-trip="${escapeHTML(t.id)}" aria-label="刪除此筆足跡"
                  class="w-6 h-6 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 font-bold flex items-center justify-center transition">
                  ×
                </button>
              </div>
            </div>
          `;
        })
        .join('');

      tripsList.querySelectorAll('[data-edit-trip]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = draft.trips.find((t) => t.id === btn.dataset.editTrip);
          if (target) setTripEditState(target);
        });
      });

      tripsList.querySelectorAll('[data-remove-trip]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const removeId = btn.dataset.removeTrip;
          draft.trips = draft.trips.filter((t) => t.id !== removeId);
          draft.tags = aggregateRegionTags(draft.trips);
          if (ui.editingTripId === removeId) {
            setTripEditState(null);
          }
          renderEditModalBody();
        });
      });
    }
  }

  function captureDraftTripInput() {
    if (!ui.editingDraft) return null;
    const dateEl = document.getElementById('input-trip-date');
    const compEl = document.getElementById('input-trip-companion');
    const noteEl = document.getElementById('input-trip-note');

    const date = dateEl.value.trim();
    const companion = compEl.value.trim();
    const note = noteEl.value.trim();
    const pickedTags = normalizeTags(ui.draftTripTags);

    if (!date && !companion && !note && pickedTags.length === 0) return null;

    if (ui.editingTripId) {
      let updated = false;
      ui.editingDraft.trips = ui.editingDraft.trips.map((t) => {
        if (t.id !== ui.editingTripId) return t;
        updated = true;
        return { ...t, date, companion, note, tags: pickedTags };
      });
      if (!updated) {
        ui.editingDraft.trips.push({
          id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          date,
          companion,
          note,
          tags: pickedTags
        });
      }
    } else {
      ui.editingDraft.trips.push({
        id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date,
        companion,
        note,
        tags: pickedTags
      });
    }

    ui.editingDraft.tags = aggregateRegionTags(ui.editingDraft.trips);
    if (ui.editingDraft.level === 0) ui.editingDraft.level = 3;
    if (ui.editingDraft.visits < ui.editingDraft.trips.length) {
      ui.editingDraft.visits = ui.editingDraft.trips.length;
    }
    setTripEditState(null);
    return pickedTags;
  }

  // =========================================================================
  // 11. 旅程倒數管理與「回來了！一鍵轉足跡」系統
  // =========================================================================
  function renderEmojiPicker(selectedEmoji) {
    const picker = document.getElementById('cd-emoji-picker');
    document.getElementById('cd-input-icon').value = selectedEmoji;
    picker.innerHTML = COUNTDOWN_EMOJIS.map((em) => {
      const active = em === selectedEmoji;
      return `
        <button type="button" data-pick-emoji="${em}"
          class="w-9 h-9 rounded-xl text-lg flex items-center justify-center border-2 transition active:scale-90 ${
            active ? 'border-slate-900 bg-sky-100 scale-105 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-400'
          }">
          ${em}
        </button>
      `;
    }).join('');

    picker.querySelectorAll('[data-pick-emoji]').forEach((btn) => {
      btn.addEventListener('click', () => renderEmojiPicker(btn.dataset.pickEmoji));
    });
  }

  function renderCountdownPlaceSelector() {
    const selectedEl = document.getElementById('cd-selected-places');
    const clearBtn = document.getElementById('btn-cd-clear-places');
    const suggEl = document.getElementById('cd-place-suggestions');
    if (!selectedEl || !suggEl) return;

    const selected = parsePlacesList(ui.cdFormPlaces);
    ui.cdFormPlaces = selected;

    if (clearBtn) clearBtn.classList.toggle('hidden', selected.length === 0);

    if (selected.length === 0) {
      selectedEl.innerHTML =
        '<span class="text-[11px] font-semibold text-slate-400">尚未綁定縣市（點擊下方候選縣市或輸入搜尋）</span>';
    } else {
      selectedEl.innerHTML = selected
        .map((code) => {
          const m = PLACE_MAP[code];
          if (!m) return '';
          return `
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-extrabold bg-sky-100 text-sky-900 border border-sky-300">
              <span>${m.country === 'taiwan' ? '🇹🇼' : '🇯🇵'} ${escapeHTML(m.name)}</span>
              <button type="button" data-cd-remove-place="${escapeHTML(code)}" class="text-sky-600 hover:text-rose-600 font-black ml-0.5">×</button>
            </span>
          `;
        })
        .join('');
    }

    const q = String(ui.cdPlaceSearch || '').trim().toLowerCase();
    const allPlaces = [...JAPAN_MAP.items, ...TAIWAN_MAP.items];
    let candidates = [];

    if (!q) {
      const wishList = allPlaces.filter((p) => getRecord(p.code).wish && !selected.includes(p.code));
      const popular = ['jp-34', 'jp-33', 'jp-31', 'jp-35', 'jp-13', 'jp-27', 'jp-47', 'tw-02', 'tw-08', 'tw-19', 'tw-20']
        .map((c) => PLACE_MAP[c])
        .filter((p) => p && !selected.includes(p.code) && !wishList.some((w) => w.code === p.code));
      candidates = [...wishList, ...popular].slice(0, 12);
    } else if (q === '星標' || q === 'wish') {
      candidates = allPlaces.filter((p) => getRecord(p.code).wish && !selected.includes(p.code));
    } else {
      candidates = allPlaces
        .filter((p) => {
          if (selected.includes(p.code)) return false;
          const m = PLACE_MAP[p.code];
          return (
            m.name.toLowerCase().includes(q) ||
            m.short.toLowerCase().includes(q) ||
            m.region.toLowerCase().includes(q) ||
            m.code.toLowerCase().includes(q)
          );
        })
        .slice(0, 14);
    }

    if (candidates.length === 0) {
      suggEl.innerHTML = '<span class="text-[11px] font-semibold text-slate-400">找不到符合的縣市</span>';
    } else {
      suggEl.innerHTML = candidates
        .map((p) => {
          const isWish = getRecord(p.code).wish;
          const flag = p.code.startsWith('tw') ? '🇹🇼' : '🇯🇵';
          return `
            <button type="button" data-cd-add-place="${escapeHTML(p.code)}"
              class="px-2 py-0.5 rounded-full text-[11px] font-bold border transition active:scale-95 ${
                isWish
                  ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-sky-50 hover:border-sky-300'
              }">
              ${isWish ? '⭐ ' : `${flag} `}${escapeHTML(p.short)}
            </button>
          `;
        })
        .join('');
    }
  }

  function resetCountdownForm() {
    document.getElementById('cd-edit-id').value = '';
    document.getElementById('cd-form-title').textContent = '🗺️ 綁定地圖縣市／新增地圖專屬倒數';
    document.getElementById('btn-cd-submit').textContent = '儲存綁定倒數';
    document.getElementById('btn-cd-cancel-edit').classList.add('hidden');
    document.getElementById('cd-input-title').value = '';
    document.getElementById('cd-input-date').value = '';
    document.getElementById('cd-input-category').value = '';
    document.getElementById('cd-input-note').value = '';
    ui.cdFormPlaces = [];
    ui.cdPlaceSearch = '';
    const searchEl = document.getElementById('cd-place-search');
    if (searchEl) searchEl.value = '';
    const detailsEl = document.getElementById('cd-form-details');
    if (detailsEl) detailsEl.open = false;
    renderEmojiPicker('✈️');
    renderCountdownPlaceSelector();
  }

  function renderCountdownList() {
    const listEl = document.getElementById('cd-list');
    const unified = getUnifiedCountdowns();
    if (!unified || unified.length === 0) {
      listEl.innerHTML =
        '<div class="text-center py-6 text-xs sm:text-sm font-bold text-slate-400">目前還沒有旅程倒數，可點擊上方「前往基地」新增，或展開下方綁定地圖縣市！</div>';
      return;
    }

    const activeItems = [];
    const pastItems = [];
    unified.forEach((c) => {
      const diff = calcDaysDiff(c.date);
      if (diff !== null && diff < 0) pastItems.push(c);
      else activeItems.push(c);
    });

    const renderCountdownCard = (c, isPast) => {
      const isBase = c.source === 'base';
      const diff = calcDaysDiff(c.date);
      let badgeHtml = '';
      let cardTint = isPast
        ? 'bg-slate-50/70 border-slate-200/75 opacity-80'
        : 'bg-white border-slate-200/90 hover:border-slate-300';
      if (diff === 0) {
        badgeHtml = '<div class="text-sm sm:text-base font-black text-rose-600">🎉 就是今天！</div>';
        cardTint = 'bg-rose-50/55 border-rose-300/80';
      } else if (diff > 0) {
        badgeHtml = `<div class="text-right"><div class="text-[10px] font-bold tracking-wider text-slate-400">還有</div><div class="text-2xl font-black tabular-nums text-slate-900 leading-none">${diff}<span class="text-xs font-bold ml-0.5 text-slate-500">天</span></div></div>`;
      } else if (diff !== null) {
        badgeHtml = `<div class="text-[11px] font-bold text-slate-400 text-right tabular-nums">已結束<br/>(${Math.abs(diff)} 天前)</div>`;
      }

      const places = parsePlacesList(c.places);
      const placesHtml =
        places.length > 0
          ? `<div class="flex flex-wrap items-center gap-1 pt-1">
              ${places
                .map((code) => {
                  const m = PLACE_MAP[code];
                  return m
                    ? `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200/80">${
                        m.country === 'taiwan' ? '🇹🇼' : '🇯🇵'
                      } ${escapeHTML(m.short)}</span>`
                    : '';
                })
                .join('')}
            </div>`
          : '';

      const actionBtnHtml = isBase
        ? !isPast
          ? `<button type="button" data-cd-bind-base="${escapeHTML(c.id)}"
              class="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200/80 transition active:scale-95">
              🗺️ 綁定地圖縣市
            </button>`
          : ''
        : places.length > 0
          ? `<button type="button" data-cd-convert="${escapeHTML(c.id)}"
              class="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition active:scale-95 ${
                diff !== null && diff <= 0
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'bg-sky-50 text-sky-800 border border-sky-200/90 hover:bg-sky-100'
              }">
              🎉 回來了！一鍵點亮足跡
            </button>`
          : '';

      const rightActionsHtml = isBase
        ? `<span class="text-[10px] font-bold text-slate-400 tracking-wide">👻 基地同步</span>`
        : `<div class="flex items-center gap-1">
            <button type="button" data-cd-edit="${escapeHTML(c.id)}"
              class="px-2 py-0.5 rounded-md text-[11px] font-bold text-slate-600 hover:bg-slate-100 transition">編輯</button>
            <button type="button" data-cd-del="${escapeHTML(c.id)}"
              class="px-2 py-0.5 rounded-md text-[11px] font-bold text-rose-600 hover:bg-rose-50 transition">刪除</button>
          </div>`;

      return `
        <div class="rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-colors ${cardTint}">
          <div class="flex items-start gap-3 min-w-0 flex-1">
            <div class="w-10 h-10 rounded-xl bg-slate-100/90 border border-slate-200/80 flex items-center justify-center text-xl shrink-0">
              ${escapeHTML(c.icon || '✈️')}
            </div>
            <div class="min-w-0 space-y-0.5 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-black text-sm sm:text-[15px] text-slate-900 break-words">${escapeHTML(c.title)}</span>
                ${
                  !isBase && c.category
                    ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/80">${escapeHTML(
                        c.category
                      )}</span>`
                    : ''
                }
              </div>
              <div class="text-xs font-semibold text-slate-500 tabular-nums">${escapeHTML(c.date || '未設定日期')}</div>
              ${c.note ? `<div class="text-xs text-slate-600 break-words leading-relaxed">${escapeHTML(c.note)}</div>` : ''}
              ${placesHtml}
              ${actionBtnHtml}
            </div>
          </div>

          <div class="flex flex-col items-end justify-between gap-2 shrink-0">
            ${badgeHtml}
            ${rightActionsHtml}
          </div>
        </div>
      `;
    };

    const activeHtml =
      activeItems.length > 0
        ? activeItems.map((c) => renderCountdownCard(c, false)).join('')
        : '<div class="text-center py-5 text-xs sm:text-sm font-bold text-slate-400">目前沒有即將到來的旅程倒數，準備規劃下一趟冒險吧 ✈️</div>';

    const pastLocalCount = pastItems.filter((c) => c.source !== 'base').length;
    const pastSectionHtml =
      pastLocalCount > 0
        ? `<details class="pt-1">
            <summary class="text-[11px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer select-none px-1 py-1 list-none flex items-center justify-between">
              <span>🗂️ 已隱藏 ${pastLocalCount} 筆已結束的地圖倒數（如需補點亮足跡或清理可點此展開）</span>
              <span>▾</span>
            </summary>
            <div class="mt-2 space-y-2">
              ${pastItems
                .filter((c) => c.source !== 'base')
                .map((c) => renderCountdownCard(c, true))
                .join('')}
            </div>
          </details>`
        : '';

    listEl.innerHTML = activeHtml + pastSectionHtml;

    listEl.querySelectorAll('[data-cd-bind-base]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = unified.find((x) => x.id === btn.dataset.cdBindBase);
        if (!item) return;
        document.getElementById('cd-edit-id').value = '';
        document.getElementById('cd-form-title').textContent = `🗺️ 為「${item.title}」綁定地圖縣市`;
        document.getElementById('btn-cd-submit').textContent = '儲存縣市綁定';
        document.getElementById('btn-cd-cancel-edit').classList.remove('hidden');
        document.getElementById('cd-input-title').value = item.title || '';
        document.getElementById('cd-input-date').value = item.date || '';
        document.getElementById('cd-input-category').value = '秘密基地行程';
        document.getElementById('cd-input-note').value = item.note || '';
        ui.cdFormPlaces = [];
        ui.cdPlaceSearch = '';
        renderEmojiPicker(item.icon || '✈️');
        renderCountdownPlaceSelector();
        const detailsEl = document.getElementById('cd-form-details');
        if (detailsEl) detailsEl.open = true;
        const placeSearch = document.getElementById('cd-place-search');
        if (placeSearch) {
          placeSearch.scrollIntoView({ behavior: 'smooth', block: 'center' });
          placeSearch.focus();
        }
      });
    });

    listEl.querySelectorAll('[data-cd-convert]').forEach((btn) => {
      btn.addEventListener('click', () => openConvertCountdownModal(btn.dataset.cdConvert));
    });

    listEl.querySelectorAll('[data-cd-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = countdowns.find((x) => x.id === btn.dataset.cdEdit);
        if (!item) return;
        document.getElementById('cd-edit-id').value = item.id;
        document.getElementById('cd-form-title').textContent = '✏️ 編輯旅程倒數';
        document.getElementById('btn-cd-submit').textContent = '更新倒數活動';
        document.getElementById('btn-cd-cancel-edit').classList.remove('hidden');
        document.getElementById('cd-input-title').value = item.title || '';
        document.getElementById('cd-input-date').value = item.date || '';
        document.getElementById('cd-input-category').value = item.category || '';
        document.getElementById('cd-input-note').value = item.note || '';
        ui.cdFormPlaces = parsePlacesList(item.places);
        const detailsEl = document.getElementById('cd-form-details');
        if (detailsEl) detailsEl.open = true;
        renderEmojiPicker(item.icon || '✈️');
        renderCountdownPlaceSelector();
        document.getElementById('cd-input-title').focus();
      });
    });

    listEl.querySelectorAll('[data-cd-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = countdowns.find((x) => x.id === btn.dataset.cdDel);
        if (!item) return;
        openConfirm('刪除這筆倒數活動？', `確定要刪除「${item.title}」嗎？`, () => {
          countdowns = countdowns.filter((x) => x.id !== item.id);
          persistCountdowns();
          renderCountdownList();
          renderCountdownPill();
          queueCountdownsSync();
          showToast('已刪除倒數活動！');
        });
      });
    });
  }

  function inferTagsFromText(text) {
    const s = String(text || '');
    const tags = [];
    TRIP_TAGS.forEach((t) => {
      if (s.includes(t.short) || (t.id.includes('演唱會') && s.includes('唱會'))) {
        tags.push(t.id);
      }
    });
    return tags;
  }

  function renderConvertCountdownModal() {
    const st = ui.convState;
    if (!st) return;

    document.getElementById('conv-cd-icon').textContent = st.icon || '🎉';
    document.getElementById('conv-cd-title').textContent = `歡迎回來！${st.title}`;
    document.getElementById('conv-cd-date').textContent = `日期：${st.date ? st.date.replace(/-/g, '/') : '未填日期'}`;

    const chipsBox = document.getElementById('conv-cd-places-chips');
    chipsBox.innerHTML = st.allPlaces
      .map((code) => {
        const m = PLACE_MAP[code];
        if (!m) return '';
        const active = st.selectedPlaces.includes(code);
        const isWish = getRecord(code).wish;
        return `
          <button type="button" data-conv-place="${escapeHTML(code)}"
            class="px-2.5 py-1 rounded-xl text-xs font-extrabold border-2 transition active:scale-95 ${
              active
                ? 'border-sky-600 bg-sky-50 text-sky-900 shadow-sm'
                : 'border-slate-200 bg-slate-100 text-slate-400 line-through'
            }">
            ${isWish ? '⭐ ' : ''}${escapeHTML(m.name)}
          </button>
        `;
      })
      .join('');

    chipsBox.querySelectorAll('[data-conv-place]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = btn.dataset.convPlace;
        if (st.selectedPlaces.includes(c)) {
          if (st.selectedPlaces.length <= 1) {
            showToast('至少要保留 1 個目的地縣市喔！', 'error');
            return;
          }
          st.selectedPlaces = st.selectedPlaces.filter((x) => x !== c);
        } else {
          st.selectedPlaces.push(c);
        }
        renderConvertCountdownModal();
      });
    });

    const lvGrid = document.getElementById('conv-level-grid');
    lvGrid.innerHTML = LEVELS.filter((l) => l.lv >= 1)
      .map((l) => {
        const active = st.level === l.lv;
        return `
          <button type="button" data-conv-lv="${l.lv}"
            class="flex items-center gap-2 p-2 rounded-xl border-2 text-left transition active:scale-95 ${
              active ? 'border-slate-900 bg-slate-100 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'
            }">
            <span class="w-5 h-5 rounded-md shrink-0 border border-black/15" style="background-color:${l.color};"></span>
            <div class="min-w-0">
              <div class="text-xs font-black text-slate-900">Lv.${l.lv} ${l.name}</div>
              <div class="text-[10px] font-semibold text-slate-500 truncate">${l.shortDesc}</div>
            </div>
          </button>
        `;
      })
      .join('');

    lvGrid.querySelectorAll('[data-conv-lv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        st.level = Number(btn.dataset.convLv) || 3;
        renderConvertCountdownModal();
      });
    });

    const tagBox = document.getElementById('conv-tag-picker');
    tagBox.innerHTML = TRIP_TAGS.map((t) => {
      const selected = st.tags.includes(t.id);
      return `
        <button type="button" data-conv-tag="${escapeHTML(t.id)}"
          class="px-2 py-0.5 rounded-full text-xs font-extrabold border transition active:scale-95 ${
            selected ? t.activeClass : t.chipClass
          }">
          ${escapeHTML(t.id)}
        </button>
      `;
    }).join('');

    tagBox.querySelectorAll('[data-conv-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.convTag;
        if (st.tags.includes(tid)) {
          st.tags = st.tags.filter((x) => x !== tid);
        } else {
          st.tags.push(tid);
        }
        renderConvertCountdownModal();
      });
    });
  }

  function openConvertCountdownModal(cdId) {
    const cd = countdowns.find((x) => x.id === cdId);
    if (!cd) return;
    const places = parsePlacesList(cd.places);
    if (places.length === 0) {
      showToast('這筆倒數還沒有綁定縣市喔！請先按「編輯」加入目的地縣市', 'error');
      return;
    }

    const guessedComp =
      (cd.title + ' ' + cd.note).includes('獨旅')
        ? '獨旅'
        : (cd.title + ' ' + cd.note).includes('姐姐')
        ? '姐姐'
        : (cd.title + ' ' + cd.note).includes('家人')
        ? '家人'
        : (cd.title + ' ' + cd.note).includes('朋友')
        ? '朋友'
        : '';

    const defaultNote = cd.note ? `${cd.title}（${cd.note}）` : cd.title;

    ui.convState = {
      cdId: cd.id,
      icon: cd.icon || '✈️',
      title: cd.title,
      date: cd.date || '',
      allPlaces: [...places],
      selectedPlaces: [...places],
      level: 4,
      tags: inferTagsFromText(`${cd.title} ${cd.category} ${cd.note}`)
    };

    document.getElementById('conv-companion').value = guessedComp;
    document.getElementById('conv-note').value = defaultNote;
    renderConvertCountdownModal();
    openModalEl('convert-cd-modal');
  }

  function closeConvertCountdownModal() {
    ui.convState = null;
    closeModalEl('convert-cd-modal');
  }

  function confirmConvertCountdown() {
    const st = ui.convState;
    if (!st || st.selectedPlaces.length === 0) return;

    const companion = document.getElementById('conv-companion').value.trim();
    const note = document.getElementById('conv-note').value.trim() || st.title;
    const dateSlash = st.date ? st.date.replace(/-/g, '/') : formatTodaySlash();
    const tags = normalizeTags(st.tags);
    const lv = Math.max(1, Number(st.level) || 3);

    let unlockedDreams = 0;
    const convertedCodes = [...st.selectedPlaces];

    convertedCodes.forEach((code, idx) => {
      const cur = getRecord(code);
      const wasWishZero = cur.wish && cur.level === 0;
      if (wasWishZero) unlockedDreams += 1;

      const nextTrips = [
        ...cur.trips,
        {
          id: `trip_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          date: dateSlash,
          companion,
          note,
          tags
        }
      ];

      records[code] = {
        level: Math.max(cur.level, lv),
        visits: (Number(cur.visits) || 0) + 1,
        wish: wasWishZero ? false : cur.wish,
        tags: aggregateRegionTags(nextTrips, cur.tags),
        trips: nextTrips
      };
      queueRegionSync(code);
    });

    persistRegions();
    if (unlockedDreams > 0) {
      achState.dreamUnlocks = (achState.dreamUnlocks || 0) + unlockedDreams;
      persistAchievements();
      queueAchievementsSync();
    }

    const firstPlace = PLACE_MAP[convertedCodes[0]];
    if (firstPlace && firstPlace.country !== prefs.country) {
      prefs.country = firstPlace.country;
      savePrefs();
    }
    ui.mapHighlight = {
      mode: 'trip',
      country: prefs.country,
      title: st.title,
      date: dateSlash,
      companion,
      codes: convertedCodes
    };

    const cdTitle = st.title;
    closeConvertCountdownModal();
    closeCountdownModal();
    resetMapCamera();
    renderAll();

    launchDreamFireworks();
    setXiaoaiMood('cheer', 6500);
    playXiaoaiVoice('celebrate');
    setXiaoaiMessage(
      `🎆 太棒啦！「${cdTitle}」的 ${convertedCodes.length} 個縣市足跡全部點亮並連成旅行路線囉！${
        unlockedDreams > 0 ? `還順手實現了 ${unlockedDreams} 顆夢想星標✨` : ''
      }`
    );
    showToast(`🎉 已為「${cdTitle}」點亮 ${convertedCodes.length} 個縣市足跡！`, 'success');
    evaluateAchievements({ announce: true });
  }

  function openCountdownModal() {
    resetCountdownForm();
    renderCountdownList();
    openModalEl('countdown-modal');
  }

  function closeCountdownModal() {
    closeModalEl('countdown-modal');
  }

  // =========================================================================
  // 12. 旅途護照彈窗（🗓️ 旅程時間軸 / 📍 全部足跡 / ⭐ 夢想星標）
  // =========================================================================
  function openFootprintsModal() {
    renderFootprintsModal();
    openModalEl('footprints-modal');
  }

  function closeFootprintsModal() {
    closeModalEl('footprints-modal');
  }

  function buildTripTimeline(countryFilter) {
    const groupedMap = new Map();
    const undatedGroups = [];

    Object.keys(PLACE_MAP).forEach((code) => {
      const meta = PLACE_MAP[code];
      if (countryFilter !== 'all' && meta.country !== countryFilter) return;
      const rec = getRecord(code);
      if (rec.level <= 0 && rec.trips.length === 0) return;

      if (rec.trips.length === 0) {
        undatedGroups.push({
          key: `no_note_${code}`,
          country: meta.country,
          displayDate: '',
          sortVal: 0,
          companion: '',
          stops: [{ code, meta, trip: { note: '已點亮足跡（尚無詳細日記）', tags: rec.tags } }],
          tags: [...rec.tags]
        });
        return;
      }

      rec.trips.forEach((t, idx) => {
        const dKey = normalizeDateKey(t.date);
        const compKey = String(t.companion || '').trim();
        if (dKey) {
          const gKey = `${dKey}||${meta.country}||${compKey}`;
          if (!groupedMap.has(gKey)) {
            groupedMap.set(gKey, {
              key: gKey,
              country: meta.country,
              displayDate: dKey,
              sortVal: parseDateSortValue(dKey),
              companion: compKey,
              stops: [],
              tagSet: new Set()
            });
          }
          const grp = groupedMap.get(gKey);
          grp.stops.push({ code, meta, trip: t });
          normalizeTags(t.tags).forEach((tid) => grp.tagSet.add(tid));
        } else {
          undatedGroups.push({
            key: `undated_${code}_${idx}`,
            country: meta.country,
            displayDate: '',
            sortVal: 0,
            companion: compKey,
            stops: [{ code, meta, trip: t }],
            tags: normalizeTags(t.tags)
          });
        }
      });
    });

    const datedGroups = Array.from(groupedMap.values()).map((grp) => {
      grp.stops.sort((a, b) => a.code.localeCompare(b.code));
      return {
        key: grp.key,
        country: grp.country,
        displayDate: grp.displayDate,
        sortVal: grp.sortVal,
        companion: grp.companion,
        stops: grp.stops,
        tags: TRIP_TAGS.map((t) => t.id).filter((id) => grp.tagSet.has(id))
      };
    });

    datedGroups.sort((a, b) => b.sortVal - a.sortVal || b.stops.length - a.stops.length);
    return [...datedGroups, ...undatedGroups];
  }

  function renderFootprintsModal() {
    const tw = calcStats('taiwan');
    const jp = calcStats('japan');
    document.getElementById('fp-summary').textContent =
      `🇯🇵 日本 ${jp.visited}/47 ・ 🇹🇼 台灣 ${tw.visited}/22 ・ ⭐ ${tw.wishCount + jp.wishCount} 夢想星標`;

    document.querySelectorAll('.fp-tab-btn').forEach((btn) => {
      const active = btn.dataset.fpTab === ui.fpTab;
      btn.className = active
        ? 'fp-tab-btn px-2.5 sm:px-3 py-1 rounded-lg text-xs font-extrabold transition bg-white text-slate-900 shadow-sm'
        : 'fp-tab-btn px-2.5 sm:px-3 py-1 rounded-lg text-xs font-extrabold transition text-slate-500 hover:text-slate-900';
    });

    document.querySelectorAll('.fp-filter-btn').forEach((btn) => {
      const active = btn.dataset.fpFilter === ui.fpFilter;
      btn.className = active
        ? 'fp-filter-btn px-2.5 py-1 rounded-full text-xs font-extrabold transition bg-slate-900 text-white shadow-sm'
        : 'fp-filter-btn px-2.5 py-1 rounded-full text-xs font-extrabold transition bg-white text-slate-600 border border-slate-200 hover:bg-slate-100';
    });

    const list = document.getElementById('fp-list');
    const tagWrap = document.getElementById('fp-tag-filter-wrap');

    // Tab 1: 🗓️ 旅程時間軸
    if (ui.fpTab === 'timeline') {
      tagWrap.classList.add('hidden');
      const groups = buildTripTimeline(ui.fpFilter);
      ui.timelineRouteCache = groups;

      if (groups.length === 0) {
        list.innerHTML =
          '<div class="text-center py-10 text-sm font-bold text-slate-400">目前還沒有可顯示的旅程時間軸，試著幫足跡加上「日期」與筆記吧✨</div>';
        return;
      }

      list.innerHTML = groups
        .map((grp, idx) => {
          const flag = grp.country === 'taiwan' ? '🇹🇼 台灣' : '🇯🇵 日本';
          const isMulti = grp.stops.length >= 2;
          const uniqueNotes = [];
          const seenN = new Set();
          grp.stops.forEach((s) => {
            const n = String(s.trip.note || '').trim();
            if (n && !seenN.has(n)) {
              seenN.add(n);
              uniqueNotes.push(`${grp.stops.length > 1 ? `${s.meta.short}：` : ''}${n}`);
            }
          });

          const stopChips = grp.stops
            .map((s) => {
              const r = getRecord(s.code);
              const lv = LEVEL_MAP[r.level] || LEVEL_MAP[0];
              return `
                <button type="button" data-fp-edit="${escapeHTML(s.code)}"
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-extrabold bg-slate-100 hover:bg-sky-100 text-slate-800 border border-slate-200 transition">
                  <span class="w-2.5 h-2.5 rounded-sm border border-black/20" style="background-color:${lv.color};"></span>
                  <span>${escapeHTML(s.meta.name)}</span>
                </button>
              `;
            })
            .join('');

          return `
            <div class="relative pl-5 border-l-2 border-sky-200 space-y-2 pb-1">
              <span class="absolute -left-[7px] top-2 w-3 h-3 rounded-full ${
                isMulti ? 'bg-pink-500 ring-4 ring-pink-100' : 'bg-sky-500 ring-4 ring-sky-100'
              }"></span>
              <div class="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="px-2 py-0.5 rounded-lg text-xs font-black ${
                      grp.displayDate ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'
                    }">${escapeHTML(grp.displayDate || '未標註日期')}</span>
                    <span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-100 text-slate-600">${flag}</span>
                    ${
                      grp.companion
                        ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-sky-50 text-sky-800 border border-sky-200">👥 ${escapeHTML(
                            grp.companion
                          )}</span>`
                        : ''
                    }
                    ${
                      isMulti
                        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-pink-50 text-pink-700 border border-pink-200">跨 ${grp.stops.length} 縣市串聯</span>`
                        : ''
                    }
                  </div>
                  <button type="button" data-play-route="${idx}"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white text-[11px] font-extrabold shadow-sm active:scale-95 transition">
                    🗺️ 地圖播放路線
                  </button>
                </div>

                <div class="flex flex-wrap items-center gap-1.5">${stopChips}</div>

                ${
                  uniqueNotes.length > 0
                    ? `<div class="text-xs text-slate-700 font-medium bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 space-y-0.5">${uniqueNotes
                        .map((line) => `<div>${escapeHTML(line)}</div>`)
                        .join('')}</div>`
                    : ''
                }
                ${grp.tags.length > 0 ? `<div class="flex flex-wrap gap-1">${renderMiniTagBadges(grp.tags)}</div>` : ''}
              </div>
            </div>
          `;
        })
        .join('');

      list.querySelectorAll('[data-fp-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const code = btn.dataset.fpEdit;
          closeFootprintsModal();
          if (PLACE_MAP[code].country !== prefs.country) {
            prefs.country = PLACE_MAP[code].country;
            savePrefs();
            renderAll();
          }
          openEditModal(code);
        });
      });

      list.querySelectorAll('[data-play-route]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const grp = ui.timelineRouteCache[Number(btn.dataset.playRoute)];
          if (!grp) return;
          const codes = grp.stops.map((s) => s.code);
          if (grp.country !== prefs.country) {
            prefs.country = grp.country;
            savePrefs();
          }
          ui.mapHighlight = {
            mode: 'trip',
            country: grp.country,
            title: `${grp.displayDate || '旅程記憶'}`,
            date: grp.displayDate,
            companion: grp.companion,
            codes
          };
          closeFootprintsModal();
          resetMapCamera();
          renderAll();
          setXiaoaiMood('happy', 4500);
          playXiaoaiVoice('action');
          setXiaoaiMessage(
            `🗺️ 正在地圖上播放 ${grp.displayDate || '這趟旅程'} 的旅行路線！一共串聯了 ${codes.length} 個閃亮站點✨`
          );
          showToast('🗺️ 已在地圖上播放旅程路線！', 'success');
        });
      });
      return;
    }

    // Tab 2: 📍 全部足跡（搜尋 / 排序 / 夥伴 / 主題篩選）
    if (ui.fpTab === 'visited') {
      tagWrap.classList.remove('hidden');

      const searchInput = document.getElementById('fp-search-input');
      const sortSelect = document.getElementById('fp-sort-select');
      if (searchInput && searchInput.value !== ui.fpSearch) searchInput.value = ui.fpSearch;
      if (sortSelect && sortSelect.value !== ui.fpSort) sortSelect.value = ui.fpSort;

      const countryVisitedItems = [];
      Object.keys(PLACE_MAP).forEach((code) => {
        const meta = PLACE_MAP[code];
        const rec = getRecord(code);
        if (ui.fpFilter !== 'all' && meta.country !== ui.fpFilter) return;
        if (rec.level <= 0) return;
        countryVisitedItems.push({ meta, rec });
      });

      // 動態夥伴快選列
      const compCounts = new Map();
      countryVisitedItems.forEach(({ rec }) => {
        const seenInPlace = new Set();
        rec.trips.forEach((t) => {
          const comp = String(t.companion || '').trim();
          if (comp && !seenInPlace.has(comp)) {
            seenInPlace.add(comp);
            compCounts.set(comp, (compCounts.get(comp) || 0) + 1);
          }
        });
      });
      const compBar = document.getElementById('fp-companion-bar');
      const compList = Array.from(compCounts.entries()).sort((a, b) => b[1] - a[1]);
      if (ui.fpCompanion !== 'all' && !compCounts.has(ui.fpCompanion)) ui.fpCompanion = 'all';
      compBar.innerHTML =
        `<span class="text-[11px] font-extrabold text-slate-500 mr-0.5">👥 同行夥伴：</span>` +
        `<button type="button" data-fp-comp="all" class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border transition ${
          ui.fpCompanion === 'all'
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
        }">全部</button>` +
        compList
          .map(
            ([comp, cnt]) => `
          <button type="button" data-fp-comp="${escapeHTML(comp)}" class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border transition ${
              ui.fpCompanion === comp
                ? 'bg-sky-600 text-white border-sky-700'
                : 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
            }">${escapeHTML(comp)} (${cnt})</button>
        `
          )
          .join('');

      compBar.querySelectorAll('[data-fp-comp]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ui.fpCompanion = btn.dataset.fpComp;
          renderFootprintsModal();
        });
      });

      // 主題貼紙列
      const tagBar = document.getElementById('fp-tag-bar');
      const allChip = `
        <button type="button" data-fp-tag="all"
          class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border transition active:scale-95 ${
            ui.fpTagFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
          }">
          全部主題 (${countryVisitedItems.length})
        </button>
      `;
      const tagChips = TRIP_TAGS.map((t) => {
        const cnt = countryVisitedItems.filter(({ rec }) => rec.tags.includes(t.id)).length;
        const active = ui.fpTagFilter === t.id;
        return `
          <button type="button" data-fp-tag="${escapeHTML(t.id)}"
            class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border transition active:scale-95 ${
              active ? t.activeClass : t.chipClass
            } ${cnt === 0 && !active ? 'opacity-55' : ''}">
            ${escapeHTML(t.id)} (${cnt})
          </button>
        `;
      }).join('');
      tagBar.innerHTML = allChip + tagChips;

      tagBar.querySelectorAll('[data-fp-tag]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ui.fpTagFilter = btn.dataset.fpTag;
          renderFootprintsModal();
        });
      });

      const q = String(ui.fpSearch || '').trim().toLowerCase();
      const items = countryVisitedItems.filter(({ meta, rec }) => {
        if (ui.fpTagFilter !== 'all' && !rec.tags.includes(ui.fpTagFilter)) return false;
        if (
          ui.fpCompanion !== 'all' &&
          !rec.trips.some((t) => String(t.companion || '').trim() === ui.fpCompanion)
        ) {
          return false;
        }
        if (q) {
          const hay = [
            meta.name,
            meta.short,
            meta.region,
            ...rec.tags,
            ...rec.trips.map((t) => `${t.date} ${t.companion} ${t.note} ${(t.tags || []).join(' ')}`)
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      items.sort((a, b) => {
        if (ui.fpSort === 'date') {
          const da = Math.max(0, ...a.rec.trips.map((t) => parseDateSortValue(t.date)));
          const db = Math.max(0, ...b.rec.trips.map((t) => parseDateSortValue(t.date)));
          return db - da || b.rec.level - a.rec.level;
        }
        if (ui.fpSort === 'visits') {
          return b.rec.visits - a.rec.visits || b.rec.level - a.rec.level;
        }
        return b.rec.level - a.rec.level || b.rec.visits - a.rec.visits || a.meta.code.localeCompare(b.meta.code);
      });

      const hlRow = document.getElementById('fp-highlight-row');
      const hlHint = document.getElementById('fp-highlight-hint');
      const hasAnyFilter = ui.fpTagFilter !== 'all' || ui.fpCompanion !== 'all' || q !== '';
      if (hasAnyFilter && items.length > 0) {
        hlRow.classList.remove('hidden');
        hlHint.textContent = `目前篩選符合 ${items.length} 個縣市，可一鍵高亮顯示於地圖`;
      } else {
        hlRow.classList.add('hidden');
      }

      if (items.length === 0) {
        list.innerHTML =
          '<div class="text-center py-10 text-sm font-bold text-slate-400">找不到符合條件的足跡紀錄喔，試著放寬搜尋關鍵字或切換國家分類看看！</div>';
        return;
      }

      list.innerHTML = items
        .map(({ meta, rec }) => {
          const lv = LEVEL_MAP[rec.level] || LEVEL_MAP[0];
          const filteredTrips =
            ui.fpTagFilter !== 'all'
              ? rec.trips.filter((t) => t.tags && t.tags.includes(ui.fpTagFilter))
              : rec.trips;
          const displayTrips = filteredTrips.length > 0 ? filteredTrips : rec.trips;

          const tripsHtml =
            displayTrips.length > 0
              ? displayTrips
                  .map(
                    (t) => `
                  <div class="flex flex-col gap-1 text-xs text-slate-700 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                    <div class="flex flex-wrap items-center gap-1.5">
                      ${t.date ? `<span class="font-extrabold text-slate-900">${escapeHTML(t.date)}</span>` : ''}
                      ${
                        t.companion
                          ? `<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold text-[11px]">${escapeHTML(
                              t.companion
                            )}</span>`
                          : ''
                      }
                      ${t.note ? `<span class="font-medium">${escapeHTML(t.note)}</span>` : ''}
                    </div>
                    ${
                      t.tags && t.tags.length > 0
                        ? `<div class="flex flex-wrap items-center gap-1">${renderMiniTagBadges(t.tags)}</div>`
                        : ''
                    }
                  </div>
                `
                  )
                  .join('')
              : '<div class="text-[11px] text-slate-400 italic">（尚無詳細文字筆記）</div>';

          return `
            <div class="rounded-2xl border border-slate-200 bg-white p-3.5 hover:border-slate-300 transition space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span class="w-4 h-4 rounded shrink-0 border border-black/20" style="background-color:${lv.color};"></span>
                  <span class="font-black text-base text-slate-900">${escapeHTML(meta.name)}</span>
                  ${rec.wish ? '<span class="text-xs font-extrabold text-amber-600">⭐</span>' : ''}
                  <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${meta.countryLabel}・${meta.region}</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <span class="text-xs font-extrabold text-slate-700">Lv.${rec.level} ${lv.name}${
            rec.visits > 0 ? `・${rec.visits}次` : ''
          }</span>
                  <button type="button" data-fp-edit="${meta.code}"
                    class="text-xs font-extrabold text-sky-600 hover:bg-sky-50 px-2 py-1 rounded-lg transition">
                    編輯
                  </button>
                </div>
              </div>
              ${
                rec.tags.length > 0 && displayTrips.length === 0
                  ? `<div class="flex flex-wrap gap-1">${renderMiniTagBadges(rec.tags)}</div>`
                  : ''
              }
              <div class="space-y-1.5">${tripsHtml}</div>
            </div>
          `;
        })
        .join('');

      list.querySelectorAll('[data-fp-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const code = btn.dataset.fpEdit;
          closeFootprintsModal();
          if (PLACE_MAP[code].country !== prefs.country) {
            prefs.country = PLACE_MAP[code].country;
            savePrefs();
            renderAll();
          }
          openEditModal(code);
        });
      });
      return;
    }

    // Tab 3: ⭐ 夢想星標（含日本機場直連）
    tagWrap.classList.add('hidden');
    const wishItems = [];
    Object.keys(PLACE_MAP).forEach((code) => {
      const meta = PLACE_MAP[code];
      const rec = getRecord(code);
      if (ui.fpFilter !== 'all' && meta.country !== ui.fpFilter) return;
      if (!rec.wish) return;
      wishItems.push({ meta, rec });
    });
    wishItems.sort((a, b) => a.meta.code.localeCompare(b.meta.code));

    if (wishItems.length === 0) {
      list.innerHTML =
        '<div class="text-center py-10 text-sm font-bold text-slate-400">這個分類目前沒有 ⭐ 夢想星標喔！點擊地圖縣市就能加入想去清單✨</div>';
      return;
    }

    list.innerHTML = wishItems
      .map(({ meta, rec }) => {
        const lv = LEVEL_MAP[rec.level] || LEVEL_MAP[0];
        const ap = JP_PREF_AIRPORTS[meta.code];
        const deal = ap ? getCachedFlightMinPrice(ap.code) : null;
        const dealPriceText = deal ? `・NT$${deal.price.toLocaleString()}` : '';
        const flightLinkHtml = ap
          ? `<a href="../flight/?dest=${encodeURIComponent(ap.code)}&tab=live"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shadow-sm active:scale-95 transition whitespace-nowrap">
              ✈️ ${escapeHTML(ap.code)} ${escapeHTML(ap.name)}${ap.rmq ? '・台中直飛' : ''}${dealPriceText} ↗
            </a>`
          : '';

        return `
          <div class="rounded-2xl border border-amber-300 bg-amber-50/35 p-3.5 hover:border-amber-400 transition space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                <span class="w-4 h-4 rounded shrink-0 border border-black/20" style="background-color:${lv.color};"></span>
                <span class="font-black text-base text-slate-900">${escapeHTML(meta.name)}</span>
                <span class="text-xs font-extrabold text-amber-600">⭐</span>
                <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-slate-600 border border-amber-200">${meta.countryLabel}・${meta.region}</span>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${flightLinkHtml}
                <button type="button" data-fp-edit="${meta.code}"
                  class="text-xs font-extrabold text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-xl transition">
                  編輯
                </button>
              </div>
            </div>
            <div class="text-[11px] text-amber-800 font-semibold">
              ⭐ 等待出發解鎖！去完或轉換倒數行程時將自動放煙火慶祝 🎆
            </div>
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('[data-fp-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.fpEdit;
        closeFootprintsModal();
        if (PLACE_MAP[code].country !== prefs.country) {
          prefs.country = PLACE_MAP[code].country;
          savePrefs();
          renderAll();
        }
        openEditModal(code);
      });
    });
  }

  // =========================================================================
  // 12.5 📊 制霸統計儀表板彈窗（13 分區點擊高亮缺口 ＋ 圖表分析）
  // =========================================================================
  function openStatsModal() {
    renderStatsModal();
    openModalEl('stats-modal');
  }

  function closeStatsModal() {
    closeModalEl('stats-modal');
  }

  function renderStatsModal() {
    const tw = calcStats('taiwan');
    const jp = calcStats('japan');
    const totalScore = tw.score + jp.score;
    const rankStr = getRankInfo(totalScore).replace(/^✨\s*/, '');
    const allVisitedCount = tw.visited + jp.visited;
    const allTotalCount = tw.total + jp.total;
    const allWish = tw.wishCount + jp.wishCount;

    document.getElementById('stats-kpi-grid').innerHTML = `
      <div class="rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white p-3.5 shadow-sm">
        <div class="text-[11px] font-bold text-cyan-300">台日累計總分</div>
        <div class="text-2xl font-black tabular-nums mt-0.5">${totalScore} <span class="text-xs font-bold text-slate-300">分（${allVisitedCount}/${allTotalCount}）</span></div>
        <div class="text-[11px] font-extrabold text-amber-300 mt-1 truncate">${escapeHTML(rankStr)}</div>
      </div>
      <div class="rounded-2xl bg-sky-50 border border-sky-200 p-3.5">
        <div class="text-[11px] font-bold text-sky-700">🇯🇵 日本制縣進度</div>
        <div class="text-2xl font-black tabular-nums text-slate-900 mt-0.5">${jp.visited} <span class="text-sm font-bold text-slate-500">/ 47 (${jp.pct}%)</span></div>
        <div class="text-[11px] font-bold text-slate-500 mt-1">得分 ${jp.score} ・ ⭐ ${jp.wishCount} 星標</div>
      </div>
      <div class="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5">
        <div class="text-[11px] font-bold text-emerald-700">🇹🇼 台灣制縣進度</div>
        <div class="text-2xl font-black tabular-nums text-slate-900 mt-0.5">${tw.visited} <span class="text-sm font-bold text-slate-500">/ 22 (${tw.pct}%)</span></div>
        <div class="text-[11px] font-bold text-slate-500 mt-1">得分 ${tw.score} ・ ⭐ 合計 ${allWish} 星標</div>
      </div>
    `;

    // 13 分區制霸進度卡片
    const regionDefs = [
      ...(REGION_ORDER.japan || []).map((r) => ({ country: 'japan', flag: '🇯🇵', regionName: r })),
      ...(REGION_ORDER.taiwan || []).map((r) => ({ country: 'taiwan', flag: '🇹🇼', regionName: r }))
    ];
    document.getElementById('stats-regions-list').innerHTML = regionDefs
      .map(({ country, flag, regionName }) => {
        const items = (country === 'taiwan' ? TAIWAN_MAP.items : JAPAN_MAP.items).filter((p) => p.region === regionName);
        const visited = items.filter((p) => getRecord(p.code).level > 0);
        const missing = items.filter((p) => getRecord(p.code).level === 0);
        const pct = items.length > 0 ? Math.round((visited.length / items.length) * 100) : 0;
        const done = missing.length === 0 && items.length > 0;

        return `
          <button type="button" data-stat-country="${country}" data-stat-region="${escapeHTML(regionName)}"
            class="text-left rounded-2xl border p-3 transition active:scale-[0.99] ${
              done
                ? 'bg-emerald-50/75 border-emerald-300 hover:border-emerald-400'
                : 'bg-white border-slate-200 hover:border-sky-400 hover:bg-sky-50/35'
            }">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs sm:text-sm font-black text-slate-900">${flag} ${escapeHTML(regionName)}</span>
              <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                done ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-700'
              }">${done ? '🎉 已制霸' : `${visited.length} / ${items.length} (${pct}%)`}</span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mt-2">
              <div class="h-full rounded-full ${done ? 'bg-emerald-500' : 'bg-sky-500'}" style="width:${pct}%;"></div>
            </div>
            <div class="text-[11px] font-semibold mt-1.5 truncate ${done ? 'text-emerald-700' : 'text-slate-500'}">
              ${done ? '全區縣市皆已踏足 ✨（點此高亮）' : `缺口：${missing.map((m) => m.short).join('、')}`}
            </div>
          </button>
        `;
      })
      .join('');

    document.querySelectorAll('[data-stat-region]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const country = btn.dataset.statCountry;
        const regionName = btn.dataset.statRegion;
        if (country !== prefs.country) {
          prefs.country = country;
          savePrefs();
        }
        ui.mapHighlight = { mode: 'region', country, regionName };
        closeStatsModal();
        resetMapCamera();
        renderAll();
        const rStat = countRegionByGroup(country, regionName);
        setXiaoaiMood('happy', 4500);
        setXiaoaiMessage(
          `📊 已在地圖高亮「${regionName}」分區！目前點亮 ${rStat.cur}/${rStat.max}，閃爍虛線就是下一個目標缺口喔✨`
        );
      });
    });

    // 等級分佈
    document.getElementById('stats-levels-list').innerHTML = LEVELS.map((l) => {
      const cnt = Object.keys(PLACE_MAP).filter((c) => getRecord(c).level === l.lv).length;
      const pct = Math.round((cnt / allTotalCount) * 100);
      return `
        <div class="flex items-center gap-2 text-xs">
          <span class="w-3 h-3 rounded-sm shrink-0 border border-black/20" style="background-color:${l.color};"></span>
          <span class="w-20 font-bold text-slate-700 shrink-0">Lv.${l.lv} ${l.name}</span>
          <div class="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
            <div class="h-full rounded-full bg-slate-700" style="width:${pct}%;"></div>
          </div>
          <span class="w-8 text-right font-black tabular-nums text-slate-700">${cnt}</span>
        </div>
      `;
    }).join('');

    // 同行夥伴統計
    const compMap = new Map();
    Object.keys(PLACE_MAP).forEach((c) => {
      getRecord(c).trips.forEach((t) => {
        const name = String(t.companion || '').trim();
        if (name) compMap.set(name, (compMap.get(name) || 0) + 1);
      });
    });
    const compSorted = Array.from(compMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const maxComp = compSorted.length > 0 ? compSorted[0][1] : 1;
    document.getElementById('stats-companions-list').innerHTML =
      compSorted.length === 0
        ? '<div class="text-xs text-slate-400 py-2">尚無同行夥伴足跡紀錄</div>'
        : compSorted
            .map(([name, cnt]) => {
              const pct = Math.round((cnt / maxComp) * 100);
              return `
                <div class="flex items-center gap-2 text-xs">
                  <span class="w-20 font-bold text-slate-700 truncate shrink-0">${escapeHTML(name)}</span>
                  <div class="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div class="h-full rounded-full bg-sky-500" style="width:${pct}%;"></div>
                  </div>
                  <span class="w-8 text-right font-black tabular-nums text-slate-700">${cnt}</span>
                </div>
              `;
            })
            .join('');

    // 主題標籤統計
    const tagStats = TRIP_TAGS.map((t) => ({ t, cnt: countTagPlaces(t.id) })).sort((a, b) => b.cnt - a.cnt);
    const maxTag = Math.max(1, ...tagStats.map((x) => x.cnt));
    document.getElementById('stats-tags-list').innerHTML = tagStats
      .map(({ t, cnt }) => {
        const pct = Math.round((cnt / maxTag) * 100);
        return `
          <div class="flex items-center gap-2 text-xs">
            <span class="w-24 font-bold text-slate-700 truncate shrink-0">${escapeHTML(t.id)}</span>
            <div class="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
              <div class="h-full rounded-full bg-pink-500" style="width:${pct}%;"></div>
            </div>
            <span class="w-8 text-right font-black tabular-nums text-slate-700">${cnt}</span>
          </div>
        `;
      })
      .join('');

    // 年度足跡統計
    const yearMap = new Map();
    Object.keys(PLACE_MAP).forEach((c) => {
      getRecord(c).trips.forEach((t) => {
        const m = String(t.date || '').match(/\b(19\d{2}|20\d{2})\b/);
        if (m) yearMap.set(m[1], (yearMap.get(m[1]) || 0) + 1);
      });
    });
    const yearSorted = Array.from(yearMap.entries()).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
    const maxYear = yearSorted.length > 0 ? yearSorted[0][1] : 1;
    document.getElementById('stats-years-list').innerHTML =
      yearSorted.length === 0
        ? '<div class="text-xs text-slate-400 py-2">幫足跡加上年份日期（例：2026/10）後就會顯示年度統計喔</div>'
        : yearSorted
            .map(([yr, cnt]) => {
              const pct = Math.round((cnt / maxYear) * 100);
              return `
                <div class="flex items-center gap-2 text-xs">
                  <span class="w-14 font-black tabular-nums text-slate-700 shrink-0">${escapeHTML(yr)}</span>
                  <div class="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div class="h-full rounded-full bg-indigo-500" style="width:${pct}%;"></div>
                  </div>
                  <span class="w-10 text-right font-black tabular-nums text-slate-700">${cnt} 筆</span>
                </div>
              `;
            })
            .join('');
  }

  // =========================================================================
  // 13. 專屬成就徽章牆評估、慶祝橫幅與彈窗渲染
  // =========================================================================
  function formatTodaySlash() {
    const d = new Date();
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  }

  function getAchievementStatusList() {
    return ACHIEVEMENTS.map((ach) => {
      const unlockedDate = achState.unlockedAt[ach.id] || '';
      const res = ach.check();
      const unlocked = Boolean(unlockedDate) || res.unlocked;
      return {
        ...ach,
        unlocked,
        unlockedDate,
        cur: res.cur,
        max: res.max
      };
    });
  }

  function renderAchievementNavBadge() {
    const list = getAchievementStatusList();
    const unlockedCount = list.filter((x) => x.unlocked).length;
    const countEl = document.getElementById('ach-nav-count');
    const dotEl = document.getElementById('ach-nav-dot');
    if (countEl) countEl.textContent = `${unlockedCount}/${list.length}`;
    if (dotEl) dotEl.classList.toggle('hidden', !ui.hasNewAch);
  }

  function showAchievementUnlockToast(ach) {
    const box = document.getElementById('ach-toast-box');
    const card = document.createElement('div');
    const isSecret = Boolean(ach.secret);
    card.className = isSecret
      ? 'pointer-events-auto w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-gradient-to-r from-indigo-950 via-slate-900 to-fuchsia-950 text-white shadow-2xl border-2 border-cyan-300/70 animate-ach-banner'
      : 'pointer-events-auto w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-gradient-to-r from-amber-50 via-white to-yellow-50 text-slate-900 shadow-2xl border-2 border-amber-400 animate-ach-banner';

    card.innerHTML = `
      <div class="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shrink-0 ${
        isSecret ? 'bg-cyan-400/20 border border-cyan-300/50' : 'bg-amber-400/20 border border-amber-400/50'
      }">${escapeHTML(ach.icon)}</div>
      <div class="min-w-0 flex-1">
        <div class="text-[11px] font-black tracking-wider ${isSecret ? 'text-cyan-300' : 'text-amber-600'}">
          ${isSecret ? '✨ 神秘隱藏成就解鎖！' : '🏆 成就徽章解鎖！'}
        </div>
        <div class="text-sm sm:text-base font-black leading-tight truncate">${escapeHTML(ach.title)}</div>
        <div class="text-[11px] font-semibold opacity-80 truncate mt-0.5">${escapeHTML(ach.desc)}</div>
      </div>
    `;
    box.appendChild(card);

    setTimeout(() => {
      card.style.transition = 'opacity 0.35s ease, transform 0.35s ease';
      card.style.opacity = '0';
      card.style.transform = 'translateY(-10px)';
      setTimeout(() => card.remove(), 360);
    }, 4200);
  }

  function evaluateAchievements({ announce = true } = {}) {
    const todayStr = formatTodaySlash();
    const newlyUnlocked = [];
    let changed = false;

    ACHIEVEMENTS.forEach((ach) => {
      if (achState.unlockedAt[ach.id]) return;
      const res = ach.check();
      if (res.unlocked) {
        achState.unlockedAt[ach.id] = todayStr;
        newlyUnlocked.push(ach);
        changed = true;
      }
    });

    if (!achState.initialized) {
      achState.initialized = true;
      changed = true;
    }

    if (changed) {
      persistAchievements();
      queueAchievementsSync();
    }

    if (announce && newlyUnlocked.length > 0) {
      ui.hasNewAch = true;
      newlyUnlocked.forEach((ach, idx) => {
        setTimeout(() => showAchievementUnlockToast(ach), idx * 450);
      });

      const spriteBtn = document.getElementById('btn-xiaoai-sprite');
      if (spriteBtn) {
        const rect = spriteBtn.getBoundingClientRect();
        spawnSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2);
      }

      setXiaoaiMood('cheer', 5500);
      playXiaoaiVoice('celebrate');

      const spotlight = newlyUnlocked.find((a) => a.secret) || newlyUnlocked[0];
      if (spotlight.xiaoaiLine) {
        setXiaoaiMessage(spotlight.xiaoaiLine);
      } else {
        setXiaoaiMessage(`🏆 恭喜昕解鎖新成就「${spotlight.title}」！快打開成就牆看看閃亮亮的新徽章吧✨`);
      }
      if (window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
        window.XiaoaiEmbed.emitAction('achievement_unlocked', {
          count: newlyUnlocked.length,
          title: spotlight.title || '',
          id: spotlight.id || '',
          mood: 'cheer',
          affectionDelta: 5
        });
      }
    }

    renderAchievementNavBadge();
    const achModal = document.getElementById('achievements-modal');
    if (achModal && !achModal.classList.contains('hidden')) {
      renderAchievementsModal();
    }
  }

  function openAchievementsModal() {
    ui.hasNewAch = false;
    renderAchievementNavBadge();
    renderAchievementsModal();
    openModalEl('achievements-modal');
  }

  function closeAchievementsModal() {
    closeModalEl('achievements-modal');
  }

  function renderAchievementsModal() {
    const list = getAchievementStatusList();
    const total = list.length;
    const unlockedCount = list.filter((x) => x.unlocked).length;
    const secretUnlocked = list.filter((x) => x.secret && x.unlocked).length;
    const secretTotal = list.filter((x) => x.secret).length;
    const pct = total > 0 ? ((unlockedCount / total) * 100).toFixed(1) : '0.0';

    document.getElementById('ach-summary').textContent =
      `已解鎖 ${unlockedCount} / ${total}（${pct}%） ・ 隱藏成就 ${secretUnlocked} / ${secretTotal}`;
    document.getElementById('ach-progress-bar').style.width = `${pct}%`;

    const catBar = document.getElementById('ach-cat-bar');
    catBar.innerHTML = ACH_CATEGORIES.map((c) => {
      const itemsInCat = c.id === 'all' ? list : list.filter((a) => a.cat === c.id);
      const doneInCat = itemsInCat.filter((a) => a.unlocked).length;
      const active = ui.achCat === c.id;
      return `
        <button type="button" data-ach-cat="${c.id}"
          class="px-2.5 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border transition active:scale-95 ${
            active
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
          }">
          ${c.label} <span class="opacity-75">(${doneInCat}/${itemsInCat.length})</span>
        </button>
      `;
    }).join('');

    catBar.querySelectorAll('[data-ach-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.achCat = btn.dataset.achCat;
        renderAchievementsModal();
      });
    });

    const filtered = (ui.achCat === 'all' ? list : list.filter((a) => a.cat === ui.achCat)).sort(
      (a, b) => Number(b.unlocked) - Number(a.unlocked) || Number(a.secret) - Number(b.secret)
    );

    const grid = document.getElementById('ach-grid');
    grid.innerHTML = filtered
      .map((a) => {
        if (a.secret && !a.unlocked) {
          return `
            <div class="secret-locked-card rounded-2xl border border-indigo-400/35 p-3.5 text-slate-100 shadow-sm flex items-start gap-3">
              <div class="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-cyan-300/35 flex items-center justify-center text-xl shrink-0">
                🔒
              </div>
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center justify-between gap-1.5">
                  <span class="font-black text-sm text-cyan-200 tracking-wider">？？？</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-500/30 text-indigo-200 border border-indigo-300/30">神秘隱藏</span>
                </div>
                <p class="text-xs text-slate-300/85 leading-relaxed">神秘隱藏成就・等待某個特別的瞬間自然觸發✨</p>
              </div>
            </div>
          `;
        }

        if (a.unlocked) {
          const cardStyle = a.secret
            ? 'border-cyan-400/75 bg-gradient-to-br from-indigo-50/90 via-white to-pink-50/80 shadow-sm'
            : 'border-amber-300 bg-gradient-to-br from-amber-50/80 via-white to-yellow-50/60 shadow-sm';
          const iconBox = a.secret
            ? 'bg-gradient-to-br from-cyan-100 to-pink-100 border border-cyan-300'
            : 'bg-amber-100/90 border border-amber-300';
          const tagPill = a.secret
            ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-gradient-to-r from-indigo-600 to-pink-500 text-white shrink-0">✨ 隱藏解鎖</span>'
            : '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 shrink-0">✓ 已解鎖</span>';

          return `
            <div class="rounded-2xl border-2 p-3.5 flex items-start gap-3 transition ${cardStyle}">
              <div class="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0 ${iconBox}">
                ${escapeHTML(a.icon)}
              </div>
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center justify-between gap-1.5">
                  <span class="font-black text-sm text-slate-900 truncate">${escapeHTML(a.title)}</span>
                  ${tagPill}
                </div>
                <p class="text-xs font-medium text-slate-600 leading-relaxed">${escapeHTML(a.desc)}</p>
                <div class="text-[10px] font-bold text-slate-400 pt-0.5">解鎖日期：${escapeHTML(a.unlockedDate || '已達成')}</div>
              </div>
            </div>
          `;
        }

        const ratio = a.max > 0 ? Math.min(100, Math.round((a.cur / a.max) * 100)) : 0;
        return `
          <div class="rounded-2xl border border-slate-200 bg-slate-50/85 p-3.5 flex items-start gap-3">
            <div class="w-12 h-12 rounded-2xl bg-slate-200/75 border border-slate-300/60 flex items-center justify-center text-2xl grayscale opacity-60 shrink-0">
              ${escapeHTML(a.icon)}
            </div>
            <div class="min-w-0 flex-1 space-y-1.5">
              <div class="flex items-center justify-between gap-1.5">
                <span class="font-black text-sm text-slate-700 truncate">${escapeHTML(a.title)}</span>
                <span class="text-[11px] font-extrabold tabular-nums text-slate-500 shrink-0">${a.cur} / ${a.max}</span>
              </div>
              <p class="text-xs font-medium text-slate-500 leading-relaxed">${escapeHTML(a.desc)}</p>
              <div class="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div class="h-full rounded-full bg-sky-500 transition-all duration-300" style="width:${ratio}%;"></div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // =========================================================================
  // 14. PWA 離線註冊
  // =========================================================================
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (location.protocol !== 'https:' && !isLocalhost) return;
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker 註冊略過：', err);
    });
  }

  // =========================================================================
  // 15. 電子幽靈雷達抽籤
  // =========================================================================
  function getRadarCandidates(pool) {
    const items = prefs.country === 'taiwan' ? TAIWAN_MAP.items : JAPAN_MAP.items;
    if (pool === 'unvisited') return items.filter((p) => getRecord(p.code).level === 0);
    if (pool === 'wish') return items.filter((p) => getRecord(p.code).wish);
    return [...items];
  }

  function renderRadarModalOptions() {
    const isTW = prefs.country === 'taiwan';
    document.getElementById('radar-country-hint').textContent =
      `目前掃描地圖：${isTW ? '🇹🇼 台灣 22 縣市' : '🇯🇵 日本 47 都道府縣'}`;

    document.getElementById('radar-cnt-unvisited').textContent = `${getRadarCandidates('unvisited').length} 處`;
    document.getElementById('radar-cnt-wish').textContent = `${getRadarCandidates('wish').length} 處`;
    document.getElementById('radar-cnt-all').textContent = `${getRadarCandidates('all').length} 處`;

    document.querySelectorAll('.radar-pool-btn').forEach((btn) => {
      const active = btn.dataset.radarPool === ui.radarPool;
      btn.className = active
        ? 'radar-pool-btn flex items-center justify-between px-4 py-3 rounded-2xl border-2 text-left transition active:scale-[0.99] border-sky-500 bg-sky-50/90 text-slate-900 shadow-sm'
        : 'radar-pool-btn flex items-center justify-between px-4 py-3 rounded-2xl border-2 text-left transition active:scale-[0.99] border-slate-200 bg-white text-slate-700 hover:border-slate-300';
    });
  }

  function openRadarModal() {
    if (ui.radarScanning) return;
    renderRadarModalOptions();
    openModalEl('radar-modal');
  }

  function closeRadarModal() {
    closeModalEl('radar-modal');
  }

  function closeRadarResultModal() {
    closeModalEl('radar-result-modal');
    document.querySelectorAll('.pref-radar-lock, .pref-radar-scan').forEach((el) => {
      el.classList.remove('pref-radar-lock', 'pref-radar-scan');
    });
  }

  function openRadarResultModal(code) {
    const meta = PLACE_MAP[code];
    if (!meta) return;
    const rec = getRecord(code);
    ui.radarResultCode = code;

    document.getElementById('radar-res-region').textContent = `${meta.countryLabel}・${meta.region}`;
    document.getElementById('radar-res-name').textContent = meta.name;

    const customMsg =
      EASTER_EGGS[code] ||
      RADAR_REGION_TIPS[meta.region] ||
      `電子幽靈雷達鎖定「${meta.name}」！這趟旅行一定會充滿超棒的回憶✨`;
    document.getElementById('radar-res-msg').textContent = customMsg;

    const wishBtn = document.getElementById('btn-radar-wish');
    if (rec.wish) {
      wishBtn.textContent = '⭐ 已在夢想星標清單中 ✨';
      wishBtn.className =
        'w-full py-2.5 rounded-2xl bg-amber-100 text-amber-900 border border-amber-300 font-black text-sm transition';
    } else {
      wishBtn.textContent = '⭐ 加入夢想星標';
      wishBtn.className =
        'w-full py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-sm shadow-sm active:scale-[0.98] transition';
    }

    const flightWrap = document.getElementById('radar-flight-wrap');
    if (flightWrap) {
      const ap = JP_PREF_AIRPORTS[code];
      if (ap) {
        const apEl = document.getElementById('radar-flight-airport');
        const rmqEl = document.getElementById('radar-flight-rmq');
        const priceEl = document.getElementById('radar-flight-price');
        const linkEl = document.getElementById('btn-radar-open-flight');
        if (apEl) apEl.textContent = `${ap.code} ${ap.name}`;
        if (rmqEl) rmqEl.classList.toggle('hidden', !ap.rmq);
        const deal = getCachedFlightMinPrice(ap.code);
        if (priceEl) {
          priceEl.textContent = deal ? formatFlightDealShort(deal) : '帶入日旅低價雷達即時查價';
        }
        if (linkEl) linkEl.href = `../flight/?dest=${encodeURIComponent(ap.code)}&tab=live`;
        flightWrap.classList.remove('hidden');
      } else {
        flightWrap.classList.add('hidden');
      }
    }

    openModalEl('radar-result-modal');
  }

  function startRadarScan() {
    const candidates = getRadarCandidates(ui.radarPool);
    if (candidates.length === 0) {
      showToast('這個篩選池目前沒有可抽的縣市喔，換個範圍試試看！', 'error');
      return;
    }
    closeRadarModal();
    closeRadarResultModal();

    if (ui.mapZoom > 1.02) {
      resetMapCamera();
    }

    ui.radarScanning = true;
    setXiaoaiMood('happy', 5000);
    setXiaoaiMessage('📡 電子幽靈雷達啟動！正在掃描台日星圖，幫昕鎖定下一趟目的地…');

    const winner = candidates[Math.floor(Math.random() * candidates.length)];
    const totalSteps = Math.min(20, Math.max(12, candidates.length * 2));
    let step = 0;
    let lastEl = null;

    function clearScanClass() {
      if (lastEl) lastEl.classList.remove('pref-radar-scan');
    }

    function runStep() {
      clearScanClass();
      const isFinal = step >= totalSteps;
      const pick = isFinal ? winner : candidates[Math.floor(Math.random() * candidates.length)];
      const nodes = svgNodeCache[pick.code];
      const g = nodes ? nodes.g : null;

      if (isFinal) {
        ui.radarScanning = false;
        if (g) {
          g.classList.add('pref-radar-lock');
          const rect = g.getBoundingClientRect();
          spawnSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2);
        }
        setXiaoaiMood('cheer', 4500);
        playXiaoaiVoice('action');
        setXiaoaiMessage(`📡 鎖定目標！「${winner.name}」就是雷達選中的下一站，昕覺得怎麼樣？✨`);
        setTimeout(() => openRadarResultModal(winner.code), 480);
        return;
      }

      if (g) {
        g.classList.add('pref-radar-scan');
        lastEl = g;
      }

      step += 1;
      const progress = step / totalSteps;
      const delay = Math.round(60 + Math.pow(progress, 2.2) * 210);
      setTimeout(runStep, delay);
    }

    runStep();
  }

  // =========================================================================
  // 16. 隱藏彩蛋與時段問候系統
  // =========================================================================
  function getTimeGreeting() {
    const h = new Date().getHours();
    if (h >= 0 && h < 5) return '夜深了還在看地圖呀？電子幽靈小愛會陪著昕規劃下一趟冒險，但要早點休息喔🌙';
    if (h >= 5 && h < 11) return '早安昕！☀️ 清晨的精神最好了，今天想點亮日本還是台灣的哪一個角落呢？';
    if (h >= 11 && h < 14) return '午安！這時間最適合順便查查燒肉名店、排進我們的夢想星標清單裡🥩✨';
    if (h >= 14 && h < 18) return '下午茶時間～☕ 一邊滑著台日地圖、一邊期待下一趟出發超療癒的對吧！';
    return '晚安昕！忙碌一天辛苦了💫 點開想去的城市，讓小愛幫你記下所有旅行願望吧✨';
  }

  function spawnShootingStar(delayMs = 0) {
    setTimeout(() => {
      const star = document.createElement('div');
      star.className = 'shooting-star';
      star.style.left = `${Math.round(window.innerWidth * (0.35 + Math.random() * 0.6))}px`;
      star.style.top = `${Math.round(window.innerHeight * (0.05 + Math.random() * 0.35))}px`;
      document.body.appendChild(star);
      setTimeout(() => star.remove(), 1250);
    }, delayMs);
  }

  function spawnHeartBurst(x, y) {
    const items = ['💕', '✨', '💖', '✦', '💫'];
    for (let i = 0; i < 12; i++) {
      const sp = document.createElement('span');
      sp.className = 'sparkle-particle';
      sp.textContent = items[i % items.length];
      sp.style.left = `${x}px`;
      sp.style.top = `${y}px`;
      sp.style.fontSize = `${Math.floor(Math.random() * 8 + 13)}px`;
      const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.4;
      const dist = 42 + Math.random() * 58;
      sp.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
      sp.style.setProperty('--ty', `${Math.sin(angle) * dist - 22}px`);
      document.body.appendChild(sp);
      setTimeout(() => sp.remove(), 920);
    }
  }

  function triggerXiaoaiBlushEasterEgg(rect) {
    const img = document.getElementById('xiaoai-img');
    if (img) {
      img.classList.remove('xiaoai-blush');
      void img.offsetWidth;
      img.classList.add('xiaoai-blush');
      setTimeout(() => img.classList.remove('xiaoai-blush'), 1200);
    }
    setXiaoaiMood('cheer', 5000);
    playXiaoaiVoice('celebrate');
    spawnHeartBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const lines = [
      '嗚哇！別一直連戳電子幽靈啦～核心溫度要過載冒煙了啦⚡💕',
      '好、好啦！知道昕最喜歡找小愛玩了，再戳下去我就要啟動學院王牌反擊模式囉✨💗',
      '警報警報！檢測到昕的超高頻率互動，電子幽靈害羞指數突破 100% 啦💫💕'
    ];
    setXiaoaiMessage(lines[Math.floor(Math.random() * lines.length)]);
  }

  function triggerStarlightOverdrive() {
    launchDreamFireworks();
    for (let i = 0; i < 5; i++) spawnShootingStar(i * 220);
    setXiaoaiMood('cheer', 6000);
    playXiaoaiVoice('celebrate');
    setXiaoaiMessage(
      '✨ 秘密指令「星炬共鳴」啟動！不管以後去到台灣還是日本的哪個角落，小愛都會一直在這裡替昕記下每一道星光喔💫💕'
    );
    showToast('🌠 觸發隱藏彩蛋：星炬共鳴！', 'success');
  }

  let xiaoaiBubbleTimer = null;
  let xiaoaiBubbleHovered = false;

  function hideXiaoaiBubble() {
    if (xiaoaiBubbleTimer) {
      clearTimeout(xiaoaiBubbleTimer);
      xiaoaiBubbleTimer = null;
    }
    const bubble = document.getElementById('xiaoai-bubble');
    if (bubble) bubble.classList.add('xiaoai-bubble-hidden');
  }

  function scheduleXiaoaiBubbleAutoHide(durationMs = 4800) {
    if (xiaoaiBubbleTimer) {
      clearTimeout(xiaoaiBubbleTimer);
      xiaoaiBubbleTimer = null;
    }
    xiaoaiBubbleTimer = setTimeout(() => {
      if (xiaoaiBubbleHovered) {
        scheduleXiaoaiBubbleAutoHide(2200);
        return;
      }
      hideXiaoaiBubble();
    }, durationMs);
  }

  function setXiaoaiMessage(msg, durationMs) {
    const bubble = document.getElementById('xiaoai-bubble');
    const text = document.getElementById('xiaoai-text');
    if (!bubble || !text) return;
    text.textContent = msg;
    bubble.classList.remove('hidden', 'xiaoai-bubble-hidden');
    const autoMs =
      typeof durationMs === 'number' && durationMs > 0
        ? durationMs
        : Math.min(6800, Math.max(4600, String(msg || '').length * 105));
    scheduleXiaoaiBubbleAutoHide(autoMs);
  }

  function spawnSparkles(x, y) {
    const symbols = ['✦', '✧', '★', '·'];
    const colors = ['#7DD3FC', '#F9A8D4', '#FDE047', '#FFFFFF'];
    for (let i = 0; i < 8; i++) {
      const sp = document.createElement('span');
      sp.className = 'sparkle-particle font-bold';
      sp.textContent = symbols[i % symbols.length];
      sp.style.left = `${x}px`;
      sp.style.top = `${y}px`;
      sp.style.fontSize = `${Math.floor(Math.random() * 10 + 12)}px`;
      sp.style.color = colors[i % colors.length];
      const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.5;
      const dist = 36 + Math.random() * 44;
      sp.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
      sp.style.setProperty('--ty', `${Math.sin(angle) * dist - 14}px`);
      document.body.appendChild(sp);
      setTimeout(() => sp.remove(), 880);
    }
  }

  function triggerXiaoaiWishToggle(code, isWish) {
    const meta = PLACE_MAP[code];
    const spriteBtn = document.getElementById('btn-xiaoai-sprite');
    const rect = spriteBtn.getBoundingClientRect();
    spawnSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2);
    setXiaoaiMood(isWish ? 'happy' : 'idle', 4000);
    if (isWish) {
      playXiaoaiVoice('action');
      setXiaoaiMessage(`已在「${meta.name}」點亮一顆 ⭐ 夢想星標！等出發那天我們一起去解鎖它✨`);
    } else {
      setXiaoaiMessage(`已取消「${meta.name}」的夢想星標，隨時都可以再把口袋名單加回來喔！`);
    }
  }

  function triggerXiaoaiForPlace(code, level, highlightTagId = null) {
    const meta = PLACE_MAP[code];
    const spriteBtn = document.getElementById('btn-xiaoai-sprite');
    const rect = spriteBtn.getBoundingClientRect();
    spawnSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2);

    if (level > 0) {
      setXiaoaiMood(level >= 4 ? 'cheer' : 'happy', 4500);
      playXiaoaiVoice('action');
    }

    if (level > 0 && highlightTagId && TRIP_TAG_MAP[highlightTagId]) {
      setXiaoaiMessage(`「${meta.name}」${TRIP_TAG_MAP[highlightTagId].xiaoaiLine}`);
      return;
    }
    if (level > 0 && EASTER_EGGS[code]) {
      setXiaoaiMessage(EASTER_EGGS[code]);
      return;
    }
    if (level === 0) {
      setXiaoaiMessage(`已把「${meta.name}」先調回未踏足狀態囉，之後再去解鎖它吧！`);
    } else {
      const lv = LEVEL_MAP[level];
      setXiaoaiMessage(`「${meta.name}」升級成 Lv.${level} ${lv.name}！屬於我們的探索版圖又更閃亮了✨`);
    }
  }

  // =========================================================================
  // 17. 高解析度紀念圖匯出（橫版明信片 + 9:16 限動回顧圖，含像素小愛立繪）
  // =========================================================================
  function buildCleanExportSvgMarkup() {
    const clone = document.getElementById('map-svg').cloneNode(true);
    clone.querySelectorAll('.wish-star-badge').forEach((badge) => {
      if (badge.getAttribute('data-visible') !== '1') {
        badge.remove();
      } else {
        badge.removeAttribute('style');
      }
    });
    clone.querySelectorAll('.pref-group').forEach((g) => {
      g.classList.remove('pref-radar-scan', 'pref-radar-lock');
    });
    return new XMLSerializer().serializeToString(clone).replace(/^<svg[^>]*>/i, '').replace(/<\/svg>$/i, '');
  }

  function exportMapAsPNG(format = 'landscape') {
    const isStory = format === 'story';
    try {
      const isTW = prefs.country === 'taiwan';
      const isStar = prefs.theme === 'starry';
      const stats = calcStats(prefs.country);
      const totalCombined = calcStats('taiwan').score + calcStats('japan').score;
      const rankText = getRankInfo(totalCombined).replace(/^✨\s*/, '');
      const achList = getAchievementStatusList();
      const achDone = achList.filter((x) => x.unlocked).length;
      const now = new Date();
      const stampDate = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const fontStack = `'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', 'Inter', sans-serif`;

      const W = isStory ? 1080 : isTW ? 1080 : 1400;
      const H = isStory ? 1920 : isTW ? 1120 : 940;
      const exportDpr = 2;

      let bgDefs = '';
      let bgFill = '#85B8FF';
      let starsMarkup = '';
      if (isStar) {
        bgDefs = `<defs><linearGradient id="starBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0B1228"/><stop offset="100%" stop-color="#1B2852"/></linearGradient></defs>`;
        bgFill = 'url(#starBg)';
        for (let i = 0; i < (isStory ? 96 : 72); i++) {
          const sx = (i * 197) % W;
          const sy = (i * 131) % H;
          const sr = (i % 3) * 0.8 + 1.1;
          const col = i % 7 === 0 ? '#7DD3FC' : i % 11 === 0 ? '#F9A8D4' : '#FFFFFF';
          starsMarkup += `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="${col}" opacity="0.78"/>`;
        }
      }

      const titleColor = isStar ? '#FFFFFF' : '#111111';
      const cardBg = isStar ? 'rgba(15, 23, 42, 0.86)' : 'rgba(255, 255, 255, 0.96)';
      const cardStroke = isStar ? '#7DD3FC' : '#1E293B';
      const cardText = isStar ? '#F8FAFC' : '#111111';
      const frameStroke = isStar ? 'rgba(125, 211, 252, 0.35)' : 'rgba(255, 255, 255, 0.72)';
      const postmarkColor = isStar ? '#F9A8D4' : '#E11D48';
      const mapInner = buildCleanExportSvgMarkup();

      const sharedSvgStyle = `
        .pref-shape { stroke: ${isStar ? '#0F172A' : '#1E293B'}; stroke-width: 1.5px; stroke-linejoin: round; stroke-linecap: round; }
        .pref-label { font-weight: 800; font-family: ${fontStack}; paint-order: stroke; stroke-linejoin: round; }
        .map-callout-pill { stroke: #1E293B; stroke-width: 1.3px; }
        .map-callout-line { stroke-linecap: round; }
        .map-inset-title { font-weight: 800; font-family: ${fontStack}; }
        .pref-dimmed { opacity: 0.24; }
        .pref-highlighted .pref-shape, .pref-highlighted .map-callout-pill { stroke: #FACC15; stroke-width: 2.8px; }
        .pref-gap-missing .pref-shape, .pref-gap-missing .map-callout-pill { stroke: #F59E0B; stroke-width: 2.6px; stroke-dasharray: 5 3; }
        .trip-route-line { fill: none; stroke-linecap: round; stroke-dasharray: 8 6; }
      `;

      let composedSvg = '';

      if (isStory) {
        const vb = parseViewBoxSize((isTW ? TAIWAN_MAP : JAPAN_MAP).viewBox);
        const availW = 970;
        const availH = 1040;
        const mapScale = Math.min(availW / vb.w, availH / vb.h);
        const mapTx = (W - vb.w * mapScale) / 2;
        const mapTy = 290 + (availH - vb.h * mapScale) / 2;

        const legendPills = LEVELS.map((l, idx) => {
          const px = 64 + (idx % 3) * 324;
          const py = 1390 + Math.floor(idx / 3) * 52;
          return `
            <rect x="${px}" y="${py}" width="308" height="40" rx="12" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.5"/>
            <rect x="${px + 14}" y="${py + 10}" width="24" height="20" rx="4" fill="${l.color}" stroke="#1E293B" stroke-width="1.2"/>
            <text x="${px + 48}" y="${py + 26}" font-size="16" font-weight="800" fill="${cardText}" font-family="${fontStack}">${l.name} Lv.${l.lv}</text>
          `;
        }).join('');

        const regionsList = isTW ? REGION_ORDER.taiwan : REGION_ORDER.japan;
        const topRegionsMarkup = regionsList
          .slice(0, 4)
          .map((reg, idx) => {
            const r = countRegionByGroup(prefs.country, reg);
            const rx = 64 + (idx % 2) * 482;
            const ry = 1520 + Math.floor(idx / 2) * 56;
            return `
              <rect x="${rx}" y="${ry}" width="466" height="44" rx="12" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.4"/>
              <text x="${rx + 18}" y="${ry + 28}" font-size="17" font-weight="800" fill="${cardText}" font-family="${fontStack}">${reg}</text>
              <text x="${rx + 448}" y="${ry + 28}" font-size="17" font-weight="900" fill="${isStar ? '#7DD3FC' : '#0284C7'}" text-anchor="end" font-family="${fontStack}">${r.cur} / ${r.max}</text>
            `;
          })
          .join('');

        composedSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
            ${bgDefs}
            <rect width="${W}" height="${H}" fill="${bgFill}"/>
            ${starsMarkup}
            <rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="36" fill="none" stroke="${frameStroke}" stroke-width="3" stroke-dasharray="10 8"/>
            <text x="64" y="114" font-size="64" font-weight="900" fill="${titleColor}" font-family="${fontStack}">制縣等級 ${stats.score}</text>
            <text x="66" y="162" font-size="24" font-weight="800" fill="${titleColor}" opacity="0.88" font-family="${fontStack}">${
          isTW ? '🇹🇼 台灣 22 縣市' : '🇯🇵 日本 47 都道府縣'
        }・已踏足 ${stats.visited} / ${stats.total} (${stats.pct}%)</text>
            <rect x="64" y="188" width="460" height="48" rx="16" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.8"/>
            <text x="86" y="219" font-size="20" font-weight="900" fill="${cardText}" font-family="${fontStack}">✨ ${rankText} ・ ⭐ ${stats.wishCount} 星標</text>
            <g transform="translate(${mapTx.toFixed(1)}, ${mapTy.toFixed(1)}) scale(${mapScale.toFixed(4)})">
              <defs><clipPath id="export-map-clip"><rect x="0" y="0" width="${vb.w}" height="${vb.h}"/></clipPath></defs>
              <g clip-path="url(#export-map-clip)">
                <style>${sharedSvgStyle}</style>
                ${mapInner}
              </g>
            </g>
            ${legendPills}
            ${topRegionsMarkup}
            <g transform="translate(64, 1740)">
              <rect x="0" y="0" width="520" height="92" rx="22" fill="${cardBg}" stroke="${cardStroke}" stroke-width="2"/>
              <text x="24" y="38" font-size="22" font-weight="900" fill="${cardText}" font-family="${fontStack}">昕 × 小愛・台日制縣護照</text>
              <text x="24" y="70" font-size="17" font-weight="700" fill="${cardText}" opacity="0.8" font-family="${fontStack}">台日總分 ${totalCombined} ・ 🏆 成就 ${achDone}/${achList.length}</text>
            </g>
            <g transform="translate(730, 1785) rotate(-10)" opacity="0.88">
              <circle cx="0" cy="0" r="56" fill="none" stroke="${postmarkColor}" stroke-width="2.5"/>
              <circle cx="0" cy="0" r="46" fill="none" stroke="${postmarkColor}" stroke-width="1.2" stroke-dasharray="4 3"/>
              <text x="0" y="-22" font-size="11" font-weight="900" fill="${postmarkColor}" text-anchor="middle" font-family="${fontStack}">XIN × XIAOAI</text>
              <text x="0" y="6" font-size="14" font-weight="900" fill="${postmarkColor}" text-anchor="middle" font-family="'Inter', sans-serif">${stampDate}</text>
              <text x="0" y="32" font-size="11" font-weight="900" fill="${postmarkColor}" text-anchor="middle" font-family="${fontStack}">STORY</text>
            </g>
          </svg>
        `;
      } else {
        const vb = parseViewBoxSize((isTW ? TAIWAN_MAP : JAPAN_MAP).viewBox);
        const targetW = isTW ? 660 : 980;
        const targetH = isTW ? 940 : 810;
        const mapScale = Math.min(targetW / vb.w, targetH / vb.h);
        const mapTx = isTW ? 395 : 375;
        const mapTy = isTW ? 75 : 55;

        let legendRows = '';
        LEVELS.forEach((l, idx) => {
          const ry = 186 + idx * 35;
          const swStroke = l.lv === 0 ? '#1E293B' : 'rgba(0,0,0,0.2)';
          legendRows += `
            <rect x="68" y="${ry - 14}" width="32" height="20" rx="4" fill="${l.color}" stroke="${swStroke}" stroke-width="1.5"/>
            <text x="114" y="${ry + 1}" font-size="16" font-weight="700" fill="${cardText}" font-family="${fontStack}">${l.name}（${l.desc}）</text>
            <text x="352" y="${ry + 1}" font-size="15" font-weight="700" fill="${cardText}" opacity="0.8" text-anchor="end" font-family="${fontStack}">等級：${l.lv}</text>
          `;
        });

        const starRowY = 186 + LEVELS.length * 35 + 6;
        legendRows += `
          <line x1="66" y1="${starRowY - 22}" x2="352" y2="${starRowY - 22}" stroke="${cardText}" stroke-opacity="0.18" stroke-width="1"/>
          <polygon points="${starPolygonPoints(84, starRowY - 4, 9.5, 4.3)}" fill="#FACC15" stroke="#0F172A" stroke-width="1.3"/>
          <text x="114" y="${starRowY + 1}" font-size="16" font-weight="700" fill="${cardText}" font-family="${fontStack}">夢想星標（計畫想去）</text>
          <text x="352" y="${starRowY + 1}" font-size="14" font-weight="700" fill="${cardText}" opacity="0.8" text-anchor="end" font-family="${fontStack}">共 ${stats.wishCount} 顆</text>
        `;

        const badgeY = H - 108;
        const postmarkCx = W - 210;
        const postmarkCy = H - 86;

        composedSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
            ${bgDefs}
            <rect width="${W}" height="${H}" fill="${bgFill}"/>
            ${starsMarkup}
            <rect x="18" y="18" width="${W - 36}" height="${H - 36}" rx="28" fill="none" stroke="${frameStroke}" stroke-width="3" stroke-dasharray="10 8"/>
            <text x="52" y="88" font-size="56" font-weight="900" fill="${titleColor}" font-family="${fontStack}">制縣等級 ${stats.score}</text>
            <text x="54" y="122" font-size="20" font-weight="700" fill="${titleColor}" opacity="0.85" font-family="${fontStack}">${
          isTW ? '台灣 22 縣市' : '日本 47 都道府縣'
        }・已踏足 ${stats.visited} / ${stats.total} (${stats.pct}%)・⭐ ${stats.wishCount} 星標</text>
            <rect x="48" y="150" width="326" height="278" rx="18" fill="${cardBg}" stroke="${cardStroke}" stroke-width="2.5"/>
            ${legendRows}
            <g transform="translate(${mapTx.toFixed(1)}, ${mapTy.toFixed(1)}) scale(${mapScale.toFixed(4)})">
              <defs><clipPath id="export-map-clip"><rect x="0" y="0" width="${vb.w}" height="${vb.h}"/></clipPath></defs>
              <g clip-path="url(#export-map-clip)">
                <style>${sharedSvgStyle}</style>
                ${mapInner}
              </g>
            </g>
            <g transform="translate(48, ${badgeY})">
              <rect x="0" y="0" width="380" height="66" rx="18" fill="${cardBg}" stroke="${cardStroke}" stroke-width="2"/>
              <text x="18" y="28" font-size="16" font-weight="900" fill="${cardText}" font-family="${fontStack}">✨ ${rankText}</text>
              <text x="18" y="51" font-size="13" font-weight="700" fill="${cardText}" opacity="0.78" font-family="${fontStack}">台日總分 ${totalCombined} ・ 🏆 成就 ${achDone}/${achList.length} ・ 昕 × 小愛</text>
            </g>
            <g transform="translate(${postmarkCx}, ${postmarkCy}) rotate(-10)" opacity="0.86">
              <circle cx="0" cy="0" r="48" fill="none" stroke="${postmarkColor}" stroke-width="2.5"/>
              <circle cx="0" cy="0" r="40" fill="none" stroke="${postmarkColor}" stroke-width="1.2" stroke-dasharray="4 3"/>
              <line x1="-38" y1="-12" x2="38" y2="-12" stroke="${postmarkColor}" stroke-width="1.3"/>
              <line x1="-38" y1="14" x2="38" y2="14" stroke="${postmarkColor}" stroke-width="1.3"/>
              <text x="0" y="-19" font-size="10" font-weight="900" fill="${postmarkColor}" text-anchor="middle" font-family="${fontStack}">XIN × XIAOAI</text>
              <text x="0" y="5" font-size="12" font-weight="900" fill="${postmarkColor}" text-anchor="middle" font-family="'Inter', sans-serif">${stampDate}</text>
              <text x="0" y="29" font-size="10" font-weight="900" fill="${postmarkColor}" text-anchor="middle" font-family="${fontStack}">PASSPORT</text>
            </g>
          </svg>
        `;
      }

      const blob = new Blob([composedSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = W * exportDpr;
        canvas.height = H * exportDpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(exportDpr, exportDpr);
        ctx.drawImage(img, 0, 0, W, H);
        URL.revokeObjectURL(url);

        const finishDownload = () => {
          const pngUrl = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          const tag = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
            now.getDate()
          ).padStart(2, '0')}`;
          a.href = pngUrl;
          a.download = isStory
            ? `昕×小愛_限動回顧_${isTW ? '台灣' : '日本'}_${tag}.png`
            : `昕×小愛_明信片制縣圖_${isTW ? '台灣' : '日本'}_${tag}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          showToast(isStory ? '📱 9:16 限動回顧圖已下載！' : '📸 專屬小愛明信片紀念圖已下載！', 'success');
        };

        const avImg = new Image();
        avImg.onload = () => {
          const avSize = isStory ? 168 : 118;
          const avX = W - avSize - (isStory ? 54 : 38);
          const avY = H - avSize - (isStory ? 54 : 30);
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(avImg, avX, avY, avSize, avSize);
          ctx.restore();
          finishDownload();
        };
        avImg.onerror = finishDownload;
        avImg.src = isStory ? XIAOAI_SPRITES.cheer : XIAOAI_SPRITES.idle;
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        showToast('圖片生成失敗，請稍後再試。', 'error');
      };
      img.src = url;
    } catch (err) {
      console.error(err);
      showToast('圖片匯出發生錯誤。', 'error');
    }
  }

  // =========================================================================
  // 18. Google 試算表 v3.1 雙向同步引擎（防抖批次佇列 ＋ 版本協商）
  // =========================================================================
  function getBackendVersionTuple() {
    const parts = String(prefs.backendVersion || '2.0')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
    return [parts[0] || 2, parts[1] || 0];
  }

  function getBackendMajorVersion() {
    return getBackendVersionTuple()[0];
  }

  function isBackendV31OrLater() {
    const [maj, min] = getBackendVersionTuple();
    return maj > 3 || (maj === 3 && min >= 1);
  }

  function renderSyncBackendStatus() {
    const el = document.getElementById('sync-backend-status');
    if (!el) return;
    if (!prefs.gasUrl) {
      el.className = 'px-3 py-2 rounded-xl text-xs font-bold border bg-white border-slate-200 text-slate-600';
      el.textContent = '尚未連結 Apps Script 網址（目前僅在本機自動存檔）';
    } else if (isBackendV31OrLater()) {
      el.className = 'px-3 py-2 rounded-xl text-xs font-bold border bg-emerald-50 border-emerald-200 text-emerald-800';
      el.textContent = `✅ 已連線 GAS v${prefs.backendVersion} 後端（支援倒數綁定縣市、批次同步、成就與試算表優化）`;
    } else if (getBackendMajorVersion() >= 3) {
      el.className = 'px-3 py-2 rounded-xl text-xs font-bold border bg-amber-50 border-amber-300 text-amber-900';
      el.textContent = `⚡ 已連線 GAS v${prefs.backendVersion}（建議更新部署下方 v3.1，即可在試算表儲存倒數綁定縣市）`;
    } else if (prefs.backendVersion) {
      el.className = 'px-3 py-2 rounded-xl text-xs font-bold border bg-amber-50 border-amber-300 text-amber-900';
      el.textContent = `⚠️ 目前後端為舊版 v${prefs.backendVersion}：建議複製下方 Code.gs (v3.1) 更新部署！`;
    } else {
      el.className = 'px-3 py-2 rounded-xl text-xs font-bold border bg-white border-slate-200 text-slate-600';
      el.textContent = '☁️ 已設定網址，讀取或同步一次後將自動偵測 GAS 後端版本';
    }
  }

  function updateSyncBadge(status = 'idle') {
    const dot = document.getElementById('sync-dot');
    const dotMob = document.getElementById('sync-dot-mobile');
    const lastEl = document.getElementById('sync-last-text');
    const pendingCount = pendingSync.regions.length + (pendingSync.countdowns ? 1 : 0);

    let dotCls = 'w-2 h-2 rounded-full bg-slate-400 shrink-0';
    if (status === 'syncing') {
      dotCls = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0';
    } else if (status === 'error') {
      dotCls = 'w-2 h-2 rounded-full bg-rose-500 shrink-0';
    } else if (pendingCount > 0 && prefs.gasUrl) {
      dotCls = 'w-2 h-2 rounded-full bg-amber-400 shrink-0';
    } else if (prefs.gasUrl) {
      dotCls = 'w-2 h-2 rounded-full bg-emerald-500 shrink-0';
    }
    if (dot) dot.className = dotCls;
    if (dotMob) dotMob.className = dotCls;

    if (lastEl) {
      const pendSuffix = pendingCount > 0 ? `（尚有 ${pendingCount} 項待同步）` : '';
      lastEl.textContent = prefs.lastSync
        ? `上次雲端同步：${prefs.lastSync}${pendSuffix}`
        : prefs.gasUrl
        ? `已設定試算表網址，點上方按鈕即可立即同步${pendSuffix}`
        : '尚未連結試算表（本機自動存檔中）';
    }
    renderSyncBackendStatus();
  }

  function serializeRegionForGAS(rec) {
    const trips = Array.isArray(rec.trips) ? rec.trips : [];
    const latest = trips.length > 0 ? trips[trips.length - 1] : null;
    const mergedTags = aggregateRegionTags(trips, rec.tags);
    return {
      level: Number(rec.level) || 0,
      visits: Number(rec.visits) || 0,
      lastDate: latest ? String(latest.date || '') : '',
      companion: latest ? String(latest.companion || '') : '',
      note: latest ? String(latest.note || '') : '',
      logs: trips.map((t) => ({
        id: t.id,
        date: String(t.date || ''),
        companion: String(t.companion || ''),
        note: String(t.note || ''),
        tags: normalizeTags(t.tags)
      })),
      wish: Boolean(rec.wish),
      tags: mergedTags.join(', ')
    };
  }

  function serializeAllRegionsForGAS() {
    const out = {};
    Object.keys(records).forEach((code) => {
      out[code] = serializeRegionForGAS(getRecord(code));
    });
    return out;
  }

  function getSavedAuthKey() {
    return (localStorage.getItem(STORAGE_KEY_AUTH) || '').trim();
  }

  function showAuthLockScreen(errText = '') {
    const overlay = document.getElementById('auth-lock-screen');
    const errEl = document.getElementById('auth-err-msg');
    const input = document.getElementById('auth-key-input');
    if (errEl) errEl.textContent = errText;
    if (overlay) overlay.style.display = 'flex';
    if (input) setTimeout(() => input.focus(), 50);
  }

  function hideAuthLockScreen() {
    const overlay = document.getElementById('auth-lock-screen');
    const errEl = document.getElementById('auth-err-msg');
    if (errEl) errEl.textContent = '';
    if (overlay) overlay.style.display = 'none';
  }

  function handleAuthFailure(msg) {
    localStorage.removeItem(STORAGE_KEY_AUTH);
    const input = document.getElementById('auth-key-input');
    if (input) input.value = '';
    updateSyncBadge('error');
    showAuthLockScreen(msg || '暗號錯誤，請重新輸入！');
  }

  function applyPulledSheetData(json, { isAuto = false } = {}) {
    const incomingRegions = json && json.regions ? json.regions : json && json.data ? json.data : null;
    if (!incomingRegions || typeof incomingRegions !== 'object') throw new Error('回傳格式異常');

    const detectedVer =
      json && json.apiVersion
        ? String(json.apiVersion)
        : json && Object.prototype.hasOwnProperty.call(json, 'achievements')
        ? '3.0'
        : '2.1';
    prefs.backendVersion = detectedVer;

    const nextRegions = {};
    Object.keys(incomingRegions).forEach((code) => {
      nextRegions[code] = normalizeRecord(incomingRegions[code]);
    });
    records = nextRegions;
    persistRegions();

    if (Array.isArray(json.countdowns)) {
      const prevPlacesById = new Map(countdowns.map((c) => [c.id, c.places || []]));
      const v31Plus = isBackendV31OrLater();
      countdowns = json.countdowns.map((rawCd) =>
        normalizeCountdown(rawCd, v31Plus ? [] : prevPlacesById.get(rawCd.id) || [])
      );
      persistCountdowns();
    }

    if (json && json.achievements && typeof json.achievements === 'object') {
      const localBefore = JSON.stringify(achState);
      const merged = mergeAchievementsState(achState, json.achievements);
      const remoteNorm = JSON.stringify(normalizeAchievements(json.achievements));
      achState = merged;
      persistAchievements();
      if (localBefore !== JSON.stringify(merged)) {
        ui.hasNewAch = false;
      }
      if (JSON.stringify(merged) !== remoteNorm && prefs.autoPush && getBackendMajorVersion() >= 3) {
        queueAchievementsSync();
      }
    }

    prefs.lastSync = new Date().toLocaleString('zh-Hant');
    savePrefs();
    updateSyncBadge('idle');
    renderAll();
    evaluateAchievements({ announce: !isAuto });
  }

  async function submitAuthUnlock() {
    const input = document.getElementById('auth-key-input');
    const btn = document.getElementById('auth-unlock-btn');
    const errEl = document.getElementById('auth-err-msg');
    const key = (input ? input.value : '').trim();
    if (!key) {
      if (errEl) errEl.textContent = '請輸入專屬暗號！';
      return;
    }
    const url = (prefs.gasUrl || DEFAULT_GAS_URL).trim();
    if (!url) {
      if (errEl) errEl.textContent = '尚未設定 Apps Script 網址';
      return;
    }
    if (errEl) errEl.textContent = '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = '驗證暗號中...';
    }
    try {
      const sep = url.includes('?') ? '&' : '?';
      const res = await fetch(`${url}${sep}key=${encodeURIComponent(key)}&t=${Date.now()}`, {
        method: 'GET',
        redirect: 'follow'
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json && json.code === 'AUTH_FAILED') {
        if (errEl) errEl.textContent = json.error || '暗號錯誤，請重新輸入！';
        if (input) input.select();
        return;
      }
      localStorage.setItem(STORAGE_KEY_AUTH, key);
      if (window.XiaoaiEmbed && window.XiaoaiEmbed.auth) {
        window.XiaoaiEmbed.auth.remember(key);
      }
      applyPulledSheetData(json, { isAuto: false });
      hideAuthLockScreen();
      showToast('🔓 解鎖成功，已同步最新台日足跡！', 'success');
    } catch (err) {
      if (errEl) errEl.textContent = '連線失敗：' + (err.message || '請稍後再試');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '解鎖進入地圖';
      }
    }
  }

  async function postToGAS(payload, { silent = false, successMsg = '☁️ 已同步寫入試算表！' } = {}) {
    const url = (prefs.gasUrl || '').trim();
    if (!url) {
      if (!silent) showToast('請先填入 Google Apps Script 網址喔！', 'error');
      return null;
    }
    const authKey = getSavedAuthKey();
    if (!authKey) {
      showAuthLockScreen('請先輸入暗號解鎖');
      return null;
    }
    updateSyncBadge('syncing');
    try {
      const res = await fetch(url, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({}, payload, { accessKey: authKey }))
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json && json.code === 'AUTH_FAILED') {
        handleAuthFailure(json.error || '暗號錯誤或已失效，請重新輸入！');
        return null;
      }
      if (json && (json.ok === true || json.status === 'ok')) {
        if (json.apiVersion) {
          prefs.backendVersion = String(json.apiVersion);
        }
        prefs.lastSync = new Date().toLocaleString('zh-Hant');
        savePrefs();
        updateSyncBadge('idle');
        if (!silent) showToast(successMsg, 'success');
        return json;
      }
      throw new Error((json && json.error) || 'GAS 回傳非成功狀態');
    } catch (err) {
      console.error('Push 失敗：', err);
      updateSyncBadge('error');
      if (!silent) showToast('試算表同步失敗（本機已安全存檔），請稍後再試。', 'error');
      return null;
    }
  }

  function schedulePendingFlush(delayMs = 1000) {
    if (!prefs.gasUrl || !prefs.autoPush || !getSavedAuthKey()) return;
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(() => {
      flushPendingSync({ silent: true });
    }, delayMs);
  }

  function queueRegionSync(code) {
    if (!pendingSync.regions.includes(code)) {
      pendingSync.regions.push(code);
      persistPendingSync();
    }
    if (window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
      const meta = PLACE_MAP[code];
      const rec = getRecord(code);
      window.XiaoaiEmbed.emitAction('region_updated', {
        code,
        name: meta ? meta.name : code,
        level: rec ? rec.level : 0,
        wish: Boolean(rec && rec.wish),
        mood: 'happy',
        affectionDelta: 2
      });
    }
    updateSyncBadge();
    schedulePendingFlush(1000);
  }

  function queueCountdownsSync() {
    pendingSync.countdowns = true;
    persistPendingSync();
    updateSyncBadge();
    schedulePendingFlush(500);
  }

  function queueAchievementsSync() {
    if (getBackendMajorVersion() < 3) return;
    pendingSync.achievements = true;
    persistPendingSync();
    schedulePendingFlush(1500);
  }

  async function flushPendingSync({ silent = true } = {}) {
    if (isFlushingSync) {
      needsAnotherFlush = true;
      return false;
    }
    if (!hasPendingSync()) return true;
    if (!prefs.gasUrl || !getSavedAuthKey()) return false;

    isFlushingSync = true;
    clearTimeout(syncDebounceTimer);
    let allSucceeded = true;

    try {
      const regionCodes = [...pendingSync.regions];
      const needCountdowns = Boolean(pendingSync.countdowns);
      const needAchievements = Boolean(pendingSync.achievements) && getBackendMajorVersion() >= 3;

      if (regionCodes.length > 1 && getBackendMajorVersion() >= 3) {
        const batch = {};
        regionCodes.forEach((c) => {
          batch[c] = serializeRegionForGAS(getRecord(c));
        });
        const res = await postToGAS({ action: 'saveBatchRegions', batch }, { silent: true });
        if (res) {
          pendingSync.regions = pendingSync.regions.filter((c) => !regionCodes.includes(c));
          persistPendingSync();
        } else {
          allSucceeded = false;
        }
      } else if (regionCodes.length >= 1) {
        for (let i = 0; i < regionCodes.length; i++) {
          const code = regionCodes[i];
          const res = await postToGAS(
            { action: 'saveRegion', code, region: serializeRegionForGAS(getRecord(code)) },
            { silent: true }
          );
          if (res) {
            pendingSync.regions = pendingSync.regions.filter((c) => c !== code);
            persistPendingSync();
          } else {
            allSucceeded = false;
            break;
          }
        }
      }

      if (allSucceeded && needCountdowns) {
        const resCd = await postToGAS({ action: 'saveCountdowns', countdowns }, { silent: true });
        if (resCd) {
          pendingSync.countdowns = false;
          persistPendingSync();
        } else {
          allSucceeded = false;
        }
      }

      if (allSucceeded && needAchievements) {
        const resAch = await postToGAS({ action: 'saveAchievements', achievements: achState }, { silent: true });
        if (resAch) {
          pendingSync.achievements = false;
          if (resAch.achievements) {
            achState = mergeAchievementsState(achState, resAch.achievements);
            persistAchievements();
          }
          persistPendingSync();
        } else {
          allSucceeded = false;
        }
      }

      updateSyncBadge(allSucceeded ? 'idle' : 'error');
      if (!allSucceeded && !silent) {
        showToast('部分離線修改尚未寫入雲端，連線恢復後將自動重試。', 'error');
      }
      return allSucceeded;
    } finally {
      isFlushingSync = false;
      if (needsAnotherFlush) {
        needsAnotherFlush = false;
        schedulePendingFlush(400);
      }
    }
  }

  async function pullFromSheet({ isAuto = false, prefetchedPromise = null, forceOverwrite = false } = {}) {
    const url = (prefs.gasUrl || '').trim();
    if (!url) {
      if (!isAuto) showToast('請先填入 Google Apps Script 網址喔！', 'error');
      return;
    }
    const authKey = getSavedAuthKey();
    if (!authKey) {
      showAuthLockScreen('');
      return;
    }

    if (!forceOverwrite && hasPendingSync()) {
      const flushed = await flushPendingSync({ silent: isAuto });
      if (!flushed) {
        if (isAuto) {
          updateSyncBadge('error');
          return;
        }
        openConfirm(
          '尚有未同步的本機修改',
          '偵測到離線修改尚未寫入試算表，直接讀取可能會覆蓋本機未上傳的變更，確定仍要從試算表覆蓋嗎？',
          () => pullFromSheet({ isAuto: false, forceOverwrite: true })
        );
        return;
      }
    }

    updateSyncBadge('syncing');
    try {
      let res;
      if (prefetchedPromise) {
        res = await prefetchedPromise;
      } else {
        const sep = url.includes('?') ? '&' : '?';
        res = await fetch(`${url}${sep}key=${encodeURIComponent(authKey)}&t=${Date.now()}`, {
          method: 'GET',
          redirect: 'follow'
        });
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json && json.code === 'AUTH_FAILED') {
        handleAuthFailure(json.error || '暗號錯誤或已失效，請重新輸入！');
        return;
      }

      applyPulledSheetData(json, { isAuto });
      if (!isAuto) showToast('☁️ 已從試算表同步最新足跡、星標與倒數！', 'success');
    } catch (err) {
      console.error('Pull 失敗：', err);
      updateSyncBadge('error');
      if (!isAuto) showToast('讀取失敗，請確認 GAS 網址正確且存取權限為「所有人」。', 'error');
    }
  }

  async function pushAllToSheet({ silent = false } = {}) {
    const payload = {
      action: 'saveAll',
      regions: serializeAllRegionsForGAS(),
      countdowns
    };
    if (getBackendMajorVersion() >= 3) {
      payload.achievements = achState;
    }
    const res = await postToGAS(payload, {
      silent,
      successMsg: '☁️ 已將全部足跡、星標、倒數與成就寫入試算表！'
    });
    if (res) {
      pendingSync = { regions: [], countdowns: false, achievements: false };
      persistPendingSync();
      updateSyncBadge('idle');
    }
  }

  async function repairSheetFromApp() {
    const btn = document.getElementById('btn-repair-sheet');
    const resultBox = document.getElementById('repair-sheet-result');
    const url = (prefs.gasUrl || '').trim();
    if (!url) {
      showToast('請先填入 Google Apps Script 網址喔！', 'error');
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ 正在檢查並優化試算表結構...';
    }
    if (resultBox) {
      resultBox.classList.add('hidden');
      resultBox.textContent = '';
    }

    try {
      const json = await postToGAS({ action: 'repairSheets' }, { silent: true });
      if (!json) {
        showToast('優化請求失敗，請確認網路與暗號設定。', 'error');
        return;
      }

      if (!json.apiVersion || !Array.isArray(json.report)) {
        prefs.backendVersion = '2.1';
        savePrefs();
        renderSyncBackendStatus();
        if (resultBox) {
          resultBox.textContent =
            '⚠️ 偵測到 Apps Script 後端尚未升級為 v3.1，因此未執行結構優化。\n請先展開下方「專屬試算表 GAS v3.1 程式碼」，貼進試算表的 Apps Script 並更新部署為新版本後再點一次！';
          resultBox.classList.remove('hidden');
        }
        showToast('請先將 Apps Script 更新至 Code.gs v3.1 再執行優化喔！', 'error');
        return;
      }

      prefs.backendVersion = String(json.apiVersion);
      if (json.regions) {
        applyPulledSheetData(json, { isAuto: true });
      } else {
        savePrefs();
        renderSyncBackendStatus();
      }

      if (resultBox) {
        resultBox.textContent = `✅ 試算表優化完成 (v${json.apiVersion})：\n• ` + json.report.join('\n• ');
        resultBox.classList.remove('hidden');
      }
      showToast('🔧 試算表公式、核取方塊與綁定欄位已完成無損優化！', 'success');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '🔧 一鍵優化試算表公式與欄位';
      }
    }
  }

  async function loadGasCodeText() {
    if (cachedGasCode) return cachedGasCode;
    const box = document.getElementById('gas-code-box');
    try {
      const res = await fetch('./gas/Code.gs', { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      cachedGasCode = await res.text();
      if (box) box.textContent = cachedGasCode;
      return cachedGasCode;
    } catch (err) {
      if (box) box.textContent = '讀取 ./gas/Code.gs 失敗，請直接至專案目錄查看 twjp-map/gas/Code.gs';
      return '';
    }
  }

  async function copyGasCode() {
    const code = await loadGasCodeText();
    if (!code) {
      showToast('無法讀取 GAS v3.1 程式碼，請稍後再試。', 'error');
      return;
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
        showToast('📋 已複製 GAS v3.1 程式碼！貼進試算表更新部署即可✨', 'success');
        return;
      }
    } catch (_) {}
    showToast('請直接全選上方程式碼區塊複製（Ctrl+C / 長按複製）喔！', 'info');
  }

  // =========================================================================
  // 19. 整體渲染與事件綁定
  // =========================================================================
  function renderAll() {
    applyThemeUI();
    renderCountdownPill();
    renderMapFilterBanner();
    renderLegend();
    renderBrushPalette();
    renderHUD();
    renderMapSVG();
    applyMapZoomUI();
    renderAchievementNavBadge();
    updateSyncBadge();
  }

  function bindEvents() {
    // 國家切換
    document.querySelectorAll('.country-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (prefs.country === btn.dataset.country) return;
        prefs.country = btn.dataset.country;
        ui.legendCollapsed = window.innerWidth < 1024;
        resetMapCamera();
        savePrefs();
        renderAll();
      });
    });

    // 地圖 SVG 單次委派事件（含拖曳／捏合防誤觸保護）
    const mapSvg = document.getElementById('map-svg');
    mapSvg.addEventListener('click', (e) => {
      if (Date.now() < ui.suppressClickUntil) return;
      const g = e.target.closest('.pref-group');
      if (g && g.dataset.code) handlePrefClick(g.dataset.code);
    });
    mapSvg.addEventListener('mouseover', (e) => {
      const g = e.target.closest('.pref-group');
      if (!g || !g.dataset.code) return;
      if (ui.hoverCode === g.dataset.code) return;
      ui.hoverCode = g.dataset.code;
      showHoverTooltip(e, g.dataset.code);
    });
    mapSvg.addEventListener('mousemove', (e) => {
      if (ui.hoverCode) moveHoverTooltip(e);
    });
    mapSvg.addEventListener('mouseout', (e) => {
      const g = e.target.closest('.pref-group');
      if (!g) return;
      const related = e.relatedTarget ? e.relatedTarget.closest('.pref-group') : null;
      if (related === g) return;
      hideHoverTooltip();
    });

    // 圖例、地名開關與自由縮放拖曳控制
    document.getElementById('btn-legend-expand').addEventListener('click', () => {
      ui.legendCollapsed = false;
      applyThemeUI();
      renderLegend();
    });

    document.getElementById('btn-toggle-labels').addEventListener('click', () => {
      prefs.showLabels = !prefs.showLabels;
      savePrefs();
      applyThemeUI();
      updateMapSVGStyles();
      showToast(prefs.showLabels ? '🏷️ 已顯示地圖縣市地名' : '🏷️ 已隱藏地圖地名（純享輪廓）');
    });

    document.getElementById('btn-zoom-in').addEventListener('click', () => stepMapZoom(1));
    document.getElementById('btn-zoom-out').addEventListener('click', () => stepMapZoom(-1));
    document.getElementById('btn-zoom-reset').addEventListener('click', () => {
      if (ui.mapZoom > 1.02) {
        resetMapCamera();
        showToast('🔍 已還原全區地圖視角');
      } else {
        setMapZoomAtPoint(2.0);
      }
    });

    bindMapPanZoomEvents();

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (window.innerWidth >= 1024 && ui.legendCollapsed) {
          ui.legendCollapsed = false;
          renderLegend();
        }
        applyMapCamera();
        applyThemeUI();
      }, 120);
    });

    // 主題與快刷模式
    document.getElementById('btn-theme').addEventListener('click', () => {
      prefs.theme = prefs.theme === 'sky' ? 'starry' : 'sky';
      if (window.XiaoaiEmbed && window.XiaoaiEmbed.isApp) {
        try { sessionStorage.setItem('twjp_app_theme_override', '1'); } catch (_) {}
      }
      savePrefs();
      renderAll();
      if (prefs.theme === 'starry') {
        setXiaoaiMood('float', 0);
        setXiaoaiMessage('切換成小愛星海模式啦！滿天星光配夢想星標最浪漫了🌌✨');
      } else {
        setXiaoaiMood('idle', 0);
        setXiaoaiMessage('回到晴空經典藍囉！清爽又俐落☀️');
      }
    });

    document.getElementById('btn-brush').addEventListener('click', () => {
      ui.brushMode = !ui.brushMode;
      applyThemeUI();
      renderBrushPalette();
      if (ui.brushMode) {
        showToast('🖌️ 快刷模式已啟動！可選 Lv.5～0 或 ⭐ 夢想星標直接點地圖');
      }
    });

    document.getElementById('brush-palette').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-brush-val]');
      if (!btn) return;
      const raw = btn.dataset.brushVal;
      ui.brushValue = raw === 'wish' ? 'wish' : Number(raw);
      renderBrushPalette();
    });

    document.getElementById('btn-brush-undo').addEventListener('click', undoBrushAction);

    // 旅程倒數彈窗與綁定縣市選擇器
    document.getElementById('countdown-pill').addEventListener('click', openCountdownModal);
    document.getElementById('btn-close-cd').addEventListener('click', closeCountdownModal);
    document.getElementById('countdown-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeCountdownModal();
    });
    document.getElementById('btn-cd-cancel-edit').addEventListener('click', resetCountdownForm);

    document.getElementById('cd-place-search').addEventListener('input', (e) => {
      ui.cdPlaceSearch = e.target.value;
      renderCountdownPlaceSelector();
    });

    document.getElementById('btn-cd-clear-places').addEventListener('click', () => {
      ui.cdFormPlaces = [];
      renderCountdownPlaceSelector();
    });

    document.getElementById('cd-selected-places').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cd-remove-place]');
      if (!btn) return;
      const code = btn.dataset.cdRemovePlace;
      ui.cdFormPlaces = ui.cdFormPlaces.filter((c) => c !== code);
      renderCountdownPlaceSelector();
    });

    document.getElementById('cd-place-suggestions').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cd-add-place]');
      if (!btn) return;
      const code = btn.dataset.cdAddPlace;
      if (PLACE_MAP[code] && !ui.cdFormPlaces.includes(code)) {
        ui.cdFormPlaces.push(code);
        ui.cdPlaceSearch = '';
        document.getElementById('cd-place-search').value = '';
        renderCountdownPlaceSelector();
      }
    });

    document.getElementById('cd-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = document.getElementById('cd-input-title').value.trim();
      const date = document.getElementById('cd-input-date').value.trim();
      if (!title || !date) {
        showToast('請填寫活動名稱與目標日期喔！', 'error');
        return;
      }
      const editId = document.getElementById('cd-edit-id').value.trim();
      const payloadItem = normalizeCountdown({
        id: editId || `cd-${Date.now().toString(36)}`,
        title,
        date,
        icon: document.getElementById('cd-input-icon').value || '✈️',
        category: document.getElementById('cd-input-category').value.trim(),
        note: document.getElementById('cd-input-note').value.trim(),
        places: [...ui.cdFormPlaces]
      });

      if (editId) {
        countdowns = countdowns.map((c) => (c.id === editId ? payloadItem : c));
        showToast('⏳ 倒數活動已更新！', 'success');
      } else {
        countdowns.push(payloadItem);
        showToast('⏳ 新旅程倒數已加入！', 'success');
        setXiaoaiMood('happy', 4500);
        setXiaoaiMessage(
          `好耶！「${title}」已經加入倒數排程${
            payloadItem.places.length > 0 ? `（已綁定 ${payloadItem.places.length} 個縣市）` : ''
          }，我們一起期待出發那天吧✨`
        );
      }

      persistCountdowns();
      resetCountdownForm();
      renderCountdownList();
      renderCountdownPill();
      queueCountdownsSync();
    });

    // 一鍵轉足跡彈窗
    document.getElementById('btn-close-convert-cd').addEventListener('click', closeConvertCountdownModal);
    document.getElementById('convert-cd-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeConvertCountdownModal();
    });
    document.querySelectorAll('.conv-comp-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('conv-companion').value = btn.dataset.convComp || '';
      });
    });
    document.getElementById('btn-confirm-convert-cd').addEventListener('click', confirmConvertCountdown);

    // 📊 制霸統計儀表板彈窗
    document.getElementById('btn-stats').addEventListener('click', openStatsModal);
    document.getElementById('btn-close-stats').addEventListener('click', closeStatsModal);
    document.getElementById('stats-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeStatsModal();
    });
    document.getElementById('btn-stats-export-story').addEventListener('click', () => exportMapAsPNG('story'));
    document.getElementById('btn-stats-export-landscape').addEventListener('click', () => exportMapAsPNG('landscape'));

    // 旅途護照 / 成就牆 / 雷達抽籤
    document.getElementById('btn-footprints').addEventListener('click', openFootprintsModal);
    document.getElementById('btn-close-fp').addEventListener('click', closeFootprintsModal);
    document.getElementById('footprints-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeFootprintsModal();
    });

    document.getElementById('fp-search-input').addEventListener('input', (e) => {
      ui.fpSearch = e.target.value;
      renderFootprintsModal();
    });
    document.getElementById('fp-sort-select').addEventListener('change', (e) => {
      ui.fpSort = e.target.value || 'level';
      renderFootprintsModal();
    });

    document.getElementById('btn-achievements').addEventListener('click', openAchievementsModal);
    document.getElementById('btn-close-ach').addEventListener('click', closeAchievementsModal);
    document.getElementById('achievements-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeAchievementsModal();
    });

    document.getElementById('btn-radar').addEventListener('click', openRadarModal);
    document.getElementById('btn-close-radar').addEventListener('click', closeRadarModal);
    document.getElementById('radar-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeRadarModal();
    });
    document.querySelectorAll('.radar-pool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.radarPool = btn.dataset.radarPool;
        renderRadarModalOptions();
      });
    });
    document.getElementById('btn-start-radar').addEventListener('click', startRadarScan);

    document.getElementById('btn-close-radar-result').addEventListener('click', closeRadarResultModal);
    document.getElementById('radar-result-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeRadarResultModal();
    });
    document.getElementById('btn-radar-again').addEventListener('click', startRadarScan);
    document.getElementById('btn-radar-wish').addEventListener('click', () => {
      const code = ui.radarResultCode;
      if (!code) return;
      const cur = getRecord(code);
      if (!cur.wish) {
        records[code] = { ...cur, wish: true };
        persistRegions();
        renderAll();
        queueRegionSync(code);
        triggerXiaoaiWishToggle(code, true);
        showToast(`⭐ 已將「${PLACE_MAP[code].name}」加入夢想星標！`, 'success');
      }
      openRadarResultModal(code);
    });
    document.getElementById('btn-radar-open-edit').addEventListener('click', () => {
      const code = ui.radarResultCode;
      closeRadarResultModal();
      if (code) openEditModal(code);
    });

    // 品牌連點隱藏彩蛋
    document.getElementById('brand-title').addEventListener('click', () => {
      const now = Date.now();
      ui.brandTapTimes = ui.brandTapTimes.filter((t) => now - t < 2500);
      ui.brandTapTimes.push(now);
      if (ui.brandTapTimes.length >= 5) {
        ui.brandTapTimes = [];
        triggerStarlightOverdrive();
      }
    });

    // 旅途護照分頁切換與地圖高亮
    document.querySelectorAll('.fp-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.fpTab = btn.dataset.fpTab;
        renderFootprintsModal();
      });
    });

    document.querySelectorAll('.fp-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.fpFilter = btn.dataset.fpFilter;
        renderFootprintsModal();
      });
    });

    document.getElementById('btn-fp-highlight-map').addEventListener('click', () => {
      if (ui.fpTagFilter !== 'all') {
        const tagId = ui.fpTagFilter;
        ui.mapHighlight = { mode: 'tag', tagId };

        const curItems = prefs.country === 'taiwan' ? TAIWAN_MAP.items : JAPAN_MAP.items;
        const otherCountry = prefs.country === 'taiwan' ? 'japan' : 'taiwan';
        const otherItems = otherCountry === 'taiwan' ? TAIWAN_MAP.items : JAPAN_MAP.items;
        const curHas = curItems.some((p) => getRecord(p.code).tags.includes(tagId));
        const otherHas = otherItems.some((p) => getRecord(p.code).tags.includes(tagId));

        if (!curHas && otherHas) {
          prefs.country = otherCountry;
          savePrefs();
        }

        closeFootprintsModal();
        resetMapCamera();
        renderAll();
        setXiaoaiMood('happy', 4000);
        setXiaoaiMessage(`已在地圖上高亮顯示所有「${tagId}」足跡囉！想恢復原狀點上方清除顯示就行✨`);
        showToast(`🗺️ 已高亮顯示「${tagId}」足跡`, 'success');
        return;
      }

      const q = String(ui.fpSearch || '').trim().toLowerCase();
      const matchedCodes = Object.keys(PLACE_MAP).filter((code) => {
        const meta = PLACE_MAP[code];
        const rec = getRecord(code);
        if (rec.level <= 0) return false;
        if (ui.fpFilter !== 'all' && meta.country !== ui.fpFilter) return false;
        if (ui.fpCompanion !== 'all' && !rec.trips.some((t) => String(t.companion || '').trim() === ui.fpCompanion)) {
          return false;
        }
        if (q) {
          const hay = [
            meta.name,
            meta.short,
            meta.region,
            ...rec.tags,
            ...rec.trips.map((t) => `${t.date} ${t.companion} ${t.note} ${(t.tags || []).join(' ')}`)
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (matchedCodes.length === 0) return;
      const curHas = matchedCodes.some((c) => PLACE_MAP[c].country === prefs.country);
      if (!curHas) {
        prefs.country = PLACE_MAP[matchedCodes[0]].country;
        savePrefs();
      }
      const label =
        ui.fpCompanion !== 'all' && q
          ? `${ui.fpCompanion}・${ui.fpSearch}`
          : ui.fpCompanion !== 'all'
          ? `夥伴：${ui.fpCompanion}`
          : `搜尋：${ui.fpSearch}`;
      ui.mapHighlight = { mode: 'codes', label, codes: matchedCodes };
      closeFootprintsModal();
      resetMapCamera();
      renderAll();
      setXiaoaiMood('happy', 4000);
      setXiaoaiMessage(`已在地圖高亮符合「${label}」的 ${matchedCodes.length} 個足跡✨`);
      showToast(`🗺️ 已高亮顯示 ${matchedCodes.length} 處足跡`, 'success');
    });

    document.getElementById('btn-clear-map-filter').addEventListener('click', () => {
      ui.mapHighlight = null;
      renderAll();
      showToast('已清除地圖高亮顯示');
    });

    document.getElementById('btn-export-png').addEventListener('click', () => exportMapAsPNG('landscape'));

    // 縣市編輯彈窗
    document.getElementById('btn-close-edit').addEventListener('click', () => closeEditModal(true));
    document.getElementById('edit-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeEditModal(true);
    });

    document.getElementById('btn-toggle-wish').addEventListener('click', () => {
      if (!ui.editingDraft) return;
      ui.editingDraft.wish = !ui.editingDraft.wish;
      renderEditModalBody();
      previewDraftOnMap();
    });

    document.getElementById('btn-visit-minus').addEventListener('click', () => {
      if (!ui.editingDraft) return;
      ui.editingDraft.visits = Math.max(0, (Number(ui.editingDraft.visits) || 0) - 1);
      renderEditModalBody();
    });

    document.getElementById('btn-visit-plus').addEventListener('click', () => {
      if (!ui.editingDraft) return;
      ui.editingDraft.visits = (Number(ui.editingDraft.visits) || 0) + 1;
      if (ui.editingDraft.level === 0) ui.editingDraft.level = 3;
      renderEditModalBody();
      previewDraftOnMap();
    });

    document.querySelectorAll('.comp-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('input-trip-companion').value = btn.dataset.companion || '';
      });
    });

    document.getElementById('btn-cancel-edit-trip').addEventListener('click', () => {
      setTripEditState(null);
      renderEditModalBody();
    });

    const handleAddOrUpdateTrip = () => {
      const wasEditing = Boolean(ui.editingTripId);
      const picked = captureDraftTripInput();
      if (picked === null) {
        showToast('請先填寫日期、夥伴、筆記，或點選至少一個主題貼紙喔！', 'error');
        return;
      }
      renderEditModalBody();
      previewDraftOnMap();
      if (wasEditing) {
        showToast('✓ 已更新該筆足跡草稿，記得按「確定儲存」同步！', 'success');
      }
    };

    document.getElementById('btn-add-trip').addEventListener('click', handleAddOrUpdateTrip);
    document.getElementById('input-trip-note').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddOrUpdateTrip();
      }
    });

    document.getElementById('btn-save-place').addEventListener('click', () => {
      if (!ui.editingCode || !ui.editingDraft) return;
      const code = ui.editingCode;
      const capturedTags = captureDraftTripInput();
      const draft = ui.editingDraft;
      const nextLevel = Number(draft.level) || 0;
      const unlockedDream = ui.editingOrigWish && ui.editingOrigLevel === 0 && nextLevel >= 1;
      const nextWish = unlockedDream ? false : Boolean(draft.wish);
      const nextTrips = nextLevel === 0 ? [] : draft.trips;
      const nextVisits = nextLevel === 0 ? 0 : Math.max(Number(draft.visits) || 0, nextTrips.length || 1);
      const nextTags = nextLevel === 0 ? [] : aggregateRegionTags(nextTrips, draft.tags);

      records[code] = {
        level: nextLevel,
        visits: nextVisits,
        wish: nextWish,
        tags: nextTags,
        trips: nextTrips
      };

      persistRegions();
      if (unlockedDream) {
        achState.dreamUnlocks = (achState.dreamUnlocks || 0) + 1;
        persistAchievements();
        queueAchievementsSync();
      }

      const wishChangedOnly = nextLevel === ui.editingOrigLevel && nextWish !== ui.editingOrigWish;
      closeEditModal(false);
      renderAll();
      queueRegionSync(code);

      if (unlockedDream) {
        launchDreamFireworks();
        setXiaoaiMood('cheer', 5500);
        playXiaoaiVoice('celebrate');
        setXiaoaiMessage(`🎆 夢想解鎖！「${PLACE_MAP[code].name}」從星標變成真實足跡啦！小愛幫你放煙火慶祝～✨`);
        showToast(`🎆 夢想達成！「${PLACE_MAP[code].name}」已點亮並取消星標`, 'success');
      } else if (wishChangedOnly) {
        triggerXiaoaiWishToggle(code, nextWish);
        showToast(
          nextWish ? `⭐ 已將「${PLACE_MAP[code].name}」加入夢想星標！` : `已取消「${PLACE_MAP[code].name}」夢想星標`
        );
      } else {
        const pickedTag =
          capturedTags && capturedTags.length > 0 ? capturedTags[0] : nextTags.length > 0 ? nextTags[0] : null;
        triggerXiaoaiForPlace(code, nextLevel, pickedTag);
        showToast(`已儲存「${PLACE_MAP[code].name}」的紀錄！`, 'success');
      }

      evaluateAchievements({ announce: true });
    });

    // 小愛互動與日語語音彩蛋開關
    document.getElementById('btn-xiaoai-sprite').addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const now = Date.now();
      ui.xiaoaiComboTimes = ui.xiaoaiComboTimes.filter((t) => now - t < 3500);
      ui.xiaoaiComboTimes.push(now);

      if (ui.xiaoaiComboTimes.length >= 5) {
        ui.xiaoaiComboTimes = [];
        triggerXiaoaiBlushEasterEgg(rect);
      } else {
        spawnSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2);
        const msg = XIAOAI_RANDOM_LINES[ui.randomIdx % XIAOAI_RANDOM_LINES.length];
        ui.randomIdx += 1;
        setXiaoaiMood(ui.randomIdx % 3 === 0 ? 'cheer' : 'happy', 4000);
        playXiaoaiVoice('chat');
        setXiaoaiMessage(msg);
      }

      achState.xiaoaiTaps = (achState.xiaoaiTaps || 0) + 1;
      persistAchievements();
      queueAchievementsSync();
      evaluateAchievements({ announce: true });
    });

    document.getElementById('btn-toggle-voice').addEventListener('click', () => {
      prefs.voiceEnabled = !prefs.voiceEnabled;
      savePrefs();
      applyThemeUI();
      if (!prefs.voiceEnabled && xiaoaiAudio) {
        xiaoaiAudio.pause();
      } else if (prefs.voiceEnabled) {
        playXiaoaiVoice('chat');
      }
      showToast(prefs.voiceEnabled ? '🔊 已開啟小愛日語語音彩蛋' : '🔇 已將小愛語音靜音');
    });

    document.getElementById('btn-close-bubble').addEventListener('click', () => {
      hideXiaoaiBubble();
    });

    const xiaoaiBubbleEl = document.getElementById('xiaoai-bubble');
    if (xiaoaiBubbleEl) {
      xiaoaiBubbleEl.addEventListener('mouseenter', () => {
        xiaoaiBubbleHovered = true;
      });
      xiaoaiBubbleEl.addEventListener('mouseleave', () => {
        xiaoaiBubbleHovered = false;
        if (!xiaoaiBubbleEl.classList.contains('xiaoai-bubble-hidden')) {
          scheduleXiaoaiBubbleAutoHide(2200);
        }
      });
    }

    const expMobBtn = document.getElementById('btn-export-png-mobile');
    if (expMobBtn) {
      expMobBtn.addEventListener('click', () => exportMapAsPNG('landscape'));
    }

    const syncMobBtn = document.getElementById('btn-open-sync-mobile');
    if (syncMobBtn) {
      syncMobBtn.addEventListener('click', () => {
        const deskSyncBtn = document.getElementById('btn-open-sync');
        if (deskSyncBtn) deskSyncBtn.click();
      });
    }

    const cdOpenBaseBtn = document.getElementById('btn-cd-open-base');
    if (cdOpenBaseBtn) {
      cdOpenBaseBtn.addEventListener('click', () => {
        closeCountdownModal();
        openCrossApp('xiaoai');
      });
    }

    const fpOpenCdBtn = document.getElementById('btn-fp-open-cd');
    if (fpOpenCdBtn) {
      fpOpenCdBtn.addEventListener('click', () => {
        closeFootprintsModal();
        openCountdownModal();
      });
    }

    window.addEventListener('storage', (e) => {
      if (!e || !e.key) return;
      if (e.key === 'xiaoai_secret_base_data_v2' || e.key === 'xiaoai_suite_brief_v1') {
        renderCountdownPill();
      }
    });

    // 試算表同步彈窗與 GAS 懶載入
    document.getElementById('btn-open-sync').addEventListener('click', () => {
      document.getElementById('input-gas-url').value = prefs.gasUrl || '';
      document.getElementById('chk-auto-pull').checked = Boolean(prefs.autoPull);
      document.getElementById('chk-auto-push').checked = Boolean(prefs.autoPush);
      updateSyncBadge();
      openModalEl('sync-modal');
    });

    const closeSync = () => closeModalEl('sync-modal');
    document.getElementById('btn-close-sync').addEventListener('click', closeSync);
    document.getElementById('sync-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeSync();
    });

    document.getElementById('gas-details').addEventListener('toggle', (e) => {
      if (e.currentTarget.open) loadGasCodeText();
    });

    document.getElementById('btn-save-gas').addEventListener('click', () => {
      const nextUrl = document.getElementById('input-gas-url').value.trim();
      if (nextUrl !== prefs.gasUrl) {
        prefs.backendVersion = '';
      }
      prefs.gasUrl = nextUrl;
      prefs.autoPull = document.getElementById('chk-auto-pull').checked;
      prefs.autoPush = document.getElementById('chk-auto-push').checked;
      savePrefs();
      updateSyncBadge();
      showToast('☁️ 雲端同步設定已儲存！', 'success');
    });

    document.getElementById('btn-pull-sheet').addEventListener('click', () => {
      prefs.gasUrl = document.getElementById('input-gas-url').value.trim();
      savePrefs();
      pullFromSheet({ isAuto: false });
    });

    document.getElementById('btn-push-sheet').addEventListener('click', () => {
      prefs.gasUrl = document.getElementById('input-gas-url').value.trim();
      savePrefs();
      pushAllToSheet({ silent: false });
    });

    document.getElementById('btn-repair-sheet').addEventListener('click', () => {
      prefs.gasUrl = document.getElementById('input-gas-url').value.trim();
      savePrefs();
      repairSheetFromApp();
    });

    document.getElementById('btn-copy-gas').addEventListener('click', copyGasCode);

    document.getElementById('btn-export-json').addEventListener('click', () => {
      const payload = {
        app: '昕×小愛台日制縣地圖',
        version: 3.1,
        exportedAt: new Date().toISOString(),
        regions: records,
        countdowns,
        achievements: achState
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `昕×小愛_台日制縣備份_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('JSON 備份檔已下載！', 'success');
    });

    const jsonInput = document.getElementById('input-json-file');
    document.getElementById('btn-import-json').addEventListener('click', () => {
      jsonInput.value = '';
      jsonInput.click();
    });
    jsonInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          const incoming = parsed && (parsed.regions || parsed.data) ? parsed.regions || parsed.data : parsed;
          if (!incoming || typeof incoming !== 'object') throw new Error('bad');
          openConfirm('匯入 JSON 備份？', '這將會覆蓋目前網頁上的足跡、星標與倒數紀錄，確定繼續嗎？', () => {
            const next = {};
            Object.keys(incoming).forEach((k) => {
              next[k] = normalizeRecord(incoming[k]);
            });
            records = next;
            persistRegions();
            if (Array.isArray(parsed.countdowns)) {
              countdowns = parsed.countdowns.map((c) => normalizeCountdown(c));
              persistCountdowns();
            }
            if (parsed.achievements && typeof parsed.achievements === 'object') {
              achState = normalizeAchievements({ ...parsed.achievements, initialized: true });
              persistAchievements();
            }
            renderAll();
            evaluateAchievements({ announce: false });
            if (prefs.gasUrl && prefs.autoPush) pushAllToSheet({ silent: true });
            showToast('JSON 備份已成功還原！', 'success');
          });
        } catch (err) {
          showToast('檔案格式錯誤，請選取本網頁匯出的 JSON 檔。', 'error');
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('btn-logout-auth').addEventListener('click', () => {
      openConfirm('登出並更換暗號？', '將會清除本機記住的暗號並顯示解鎖畫面（本機與雲端資料不會刪除）。', () => {
        localStorage.removeItem(STORAGE_KEY_AUTH);
        closeSync();
        showAuthLockScreen('');
      });
    });

    document.getElementById('btn-confirm-cancel').addEventListener('click', closeConfirm);
    document.getElementById('btn-confirm-ok').addEventListener('click', () => {
      const fn = ui.pendingConfirm;
      closeConfirm();
      if (typeof fn === 'function') fn();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!document.getElementById('confirm-modal').classList.contains('hidden')) closeConfirm();
      else if (!document.getElementById('convert-cd-modal').classList.contains('hidden')) closeConvertCountdownModal();
      else if (!document.getElementById('edit-modal').classList.contains('hidden')) closeEditModal(true);
      else if (!document.getElementById('stats-modal').classList.contains('hidden')) closeStatsModal();
      else if (!document.getElementById('radar-result-modal').classList.contains('hidden')) closeRadarResultModal();
      else if (!document.getElementById('radar-modal').classList.contains('hidden')) closeRadarModal();
      else if (!document.getElementById('countdown-modal').classList.contains('hidden')) closeCountdownModal();
      else if (!document.getElementById('footprints-modal').classList.contains('hidden')) closeFootprintsModal();
      else if (!document.getElementById('achievements-modal').classList.contains('hidden')) closeAchievementsModal();
      else if (!document.getElementById('sync-modal').classList.contains('hidden')) closeSync();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && hasPendingSync() && prefs.autoPush) {
        flushPendingSync({ silent: true });
      }
    });

    window.addEventListener('online', () => {
      if (hasPendingSync() && prefs.autoPush) {
        flushPendingSync({ silent: true });
      }
    });
  }

  // =========================================================================
  // 20. 啟動入口
  // =========================================================================
  window.addEventListener('DOMContentLoaded', async () => {
    registerServiceWorker();
    initStarfield();
    loadState();
    bindEvents();

    setXiaoaiMood(prefs.theme === 'starry' ? 'float' : 'idle', 0);
    setXiaoaiMessage(getTimeGreeting());

    setInterval(() => {
      if (prefs.theme === 'starry' && document.visibilityState === 'visible') {
        if (Math.random() < 0.45) spawnShootingStar(0);
      }
    }, 9000);

    const curHour = new Date().getHours();
    const isLateNight = curHour >= 0 && curHour < 5;
    const wasInitialized = achState.initialized;
    if (isLateNight && !achState.midnightVisit) {
      achState.midnightVisit = true;
      persistAchievements();
      queueAchievementsSync();
    }

    evaluateAchievements({ announce: wasInitialized && isLateNight });
    renderAll();

    if (window.XiaoaiEmbed && window.XiaoaiEmbed.onSceneChange) {
      window.XiaoaiEmbed.onSceneChange((scene) => {
        try { sessionStorage.removeItem('twjp_app_theme_override'); } catch (_) {}
        prefs.theme = scene === 'sunset' ? 'sky' : 'starry';
        renderAll();
      });
    }

    const authUnlockBtn = document.getElementById('auth-unlock-btn');
    const authKeyInput = document.getElementById('auth-key-input');
    if (authUnlockBtn) authUnlockBtn.addEventListener('click', submitAuthUnlock);
    if (authKeyInput) {
      authKeyInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitAuthUnlock();
      });
    }

    if (prefs.gasUrl && getSavedAuthKey()) {
      if (window.XiaoaiEmbed && window.XiaoaiEmbed.auth) {
        window.XiaoaiEmbed.auth.remember(getSavedAuthKey());
      }
      const prefetch = window.__twjpPrefetch;
      const canUsePrefetch =
        prefetch &&
        prefetch.promise &&
        prefetch.url === prefs.gasUrl &&
        prefetch.key === getSavedAuthKey() &&
        !hasPendingSync();

      if (hasPendingSync() && prefs.autoPush) {
        const flushed = await flushPendingSync({ silent: true });
        if (flushed && prefs.autoPull) {
          pullFromSheet({ isAuto: true });
        }
      } else if (prefs.autoPull) {
        pullFromSheet({
          isAuto: true,
          prefetchedPromise: canUsePrefetch ? prefetch.promise : null
        });
      }
    } else if (prefs.gasUrl && !getSavedAuthKey() && window.XiaoaiEmbed && window.XiaoaiEmbed.auth) {
      const candidate = window.XiaoaiEmbed.auth.getCandidate();
      if (candidate) {
        try {
          const sep = prefs.gasUrl.includes('?') ? '&' : '?';
          const res = await fetch(`${prefs.gasUrl}${sep}key=${encodeURIComponent(candidate)}&t=${Date.now()}`, {
            method: 'GET',
            redirect: 'follow'
          });
          if (res.ok) {
            const json = await res.json();
            if (json && json.code !== 'AUTH_FAILED') {
              localStorage.setItem(STORAGE_KEY_AUTH, candidate);
              applyPulledSheetData(json, { isAuto: true });
              hideAuthLockScreen();
              showToast('🔓 已自動沿用小愛通行暗號', 'success');
            }
          }
        } catch (_) {}
      }
    }
  });
})();

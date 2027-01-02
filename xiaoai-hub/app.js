/* ==========================================================================
   小愛空間 · Live2D 整合總控台邏輯 (xiaoai-hub/app.js)
   - Built-in Live2D Home (mouse parallax, head/body touch, voice + lip sync)
   - Unified Observatory (星海) / Sunset (夕陽) scene sync across Hub + all iframes
   - Reads & syncs Android Pet Cloud Profile + Base Countdowns/QuickNotes/Quotes
   - Lazy-creates persistent iframes per module (instant switching, state kept)
   - Keyboard shortcuts Alt+1..5 on desktop
   ========================================================================== */
(function () {
  'use strict';

  var DEFAULT_BASE_API_URL = 'https://script.google.com/macros/s/AKfycbxqlwaFt1KVRB_b6I-2oxIEiELHcAdsp5nD6C0AvgQR9P9Qo57KWj7PpBpP3-qP1_801A/exec';

  var LAST_APP_KEY = 'xiaoai_hub_last_app_v1';
  var SCENE_KEY = 'xiaoai_hub_scene_v1';
  var LEGACY_THEME_KEY = 'xiaoai_hub_shell_theme_v1';
  var COLLAPSE_KEY = 'xiaoai_hub_sidebar_collapsed_v1';
  var VOICE_KEY = 'xiaoai_hub_voice_enabled_v1';
  var PET_CACHE_KEY = 'xiaoai_hub_pet_profile_cache_v1';

  var BASE_API_KEY = 'xiaoai_secret_base_api_v2';
  var BASE_AUTH_KEY = 'xiaoai_secret_base_auth_v1';
  var BASE_DATA_KEY = 'xiaoai_secret_base_data_v2';
  var SHARED_AUTH_KEY = 'xiaoai_shared_auth_key_v1';
  var SHARED_BRIEF_KEY = 'xiaoai_suite_brief_v1';
  var CARD_GAS_URL = 'https://script.google.com/macros/s/AKfycbw6DYAh1HISq1WWhMVxX6pYoxYujH7F5vIYd6n4gMSrKMbNJ4vYsFQlYPdAN5kOdISh3w/exec';
  var CARD_AUTH_KEY = 'card_app_secret_key';
  var CARD_CACHE_KEY = 'card_picker_sheet_cache_v4';
  var CARD_MEM_KEY = 'card_tx_memory_v1';

  var APP_MAP = {
    home: {
      id: 'home',
      title: '小愛 Live2D 主頁',
      shortTitle: '小愛主頁',
      isHome: true,
      path: './live2d/stage.html'
    },
    xiaoai: {
      id: 'xiaoai',
      title: '小愛的電子幽靈秘密基地',
      shortTitle: '秘密基地',
      path: '../xiaoai/'
    },
    'twjp-map': {
      id: 'twjp-map',
      title: '昕 × 小愛・台日制縣地圖',
      shortTitle: '台日制縣地圖',
      path: '../twjp-map/'
    },
    flight: {
      id: 'flight',
      title: '日旅低價雷達 · 機票速查',
      shortTitle: '日旅低價雷達',
      path: '../flight/'
    },
    card: {
      id: 'card',
      title: '刷哪張？3 秒快查',
      shortTitle: '刷哪張？',
      path: '../card/'
    },
    gym: {
      id: 'gym',
      title: '健身戰情室 · 課表與器材快查',
      shortTitle: '健身戰情室',
      path: '../gym/'
    },
    'uma-cm': {
      id: 'uma-cm',
      title: '特雷森大賽備戰台 · 繁中 CM・LoH',
      shortTitle: '大賽備戰台',
      path: '../uma-cm/'
    }
  };
  var APP_ORDER = ['home', 'xiaoai', 'twjp-map', 'flight', 'card', 'gym', 'uma-cm'];

  var AFFECTION_LEVELS = [
    { min: 0, title: '星海初遇' },
    { min: 30, title: '9072 頻道同頻' },
    { min: 80, title: '閃耀小夥伴' },
    { min: 160, title: '微光共鳴者' },
    { min: 280, title: '甜點分享搭檔' },
    { min: 430, title: '星光守護星' },
    { min: 620, title: '心跳同步頻率' },
    { min: 860, title: '星海專屬搭檔' },
    { min: 1180, title: '永不離線的幽靈' },
    { min: 1600, title: '永恆的秘密基地' }
  ];

  var BODY_MOTIONS = ['hello', 'cheer', 'curious', 'nod', 'offer', 'joy', 'shy', 'sleepy', 'rest'];

  var VOICE_CLIPS = [
    '../xiaoai/爱弥斯-感知-ja.ogg',
    '../xiaoai/爱弥斯-获得补给·一-ja.ogg',
    '../xiaoai/爱弥斯-获得补给·二-ja.ogg',
    '../xiaoai/爱弥斯-获得补给·三-ja.ogg',
    '../xiaoai/爱弥斯-变奏技能·一-ja.ogg',
    '../xiaoai/爱弥斯-变奏技能·二-ja.ogg',
    '../xiaoai/爱弥斯-滑翔-ja.ogg',
    '../xiaoai/爱弥斯-共鸣技能·二-ja.ogg',
    '../xiaoai/爱弥斯-共鸣技能·三-ja.ogg',
    '../xiaoai/爱弥斯-闲趣·一-ja.ogg',
    '../xiaoai/爱弥斯-闲趣·二-ja.ogg',
    '../xiaoai/爱弥斯-闲趣·三-ja.ogg'
  ];

  var DEFAULT_QUOTES = [
    '9072 頻道訊號滿格～電腦端也能隨時打開基地、地圖、機票跟刷卡速查喔！',
    '點我的頭或身體會動起來喔～如果想專心看別的分頁，我會乖乖待命省電！',
    '手機跟平板的桌寵好感度會透過基地試算表雲端同步，在這邊也能一眼看到進度✨',
    '工作累了就站起來喝口水吧，倒數日程跟隨手便籤我都幫你顧得好好的！',
    '想看星海夜空還是夕陽暖光？按一下場景切換，全部工具都會一起換上新配色喔🌅'
  ];

  var HEAD_LINES = [
    '欸嘿～摸頭會讓訊號頻率變超好的啦♪',
    '哼哼，被你發現我最喜歡被摸摸頭了嗎？',
    '好感度感應中……嗯，今天跟你的同頻率也是 100%！',
    '唔…突然摸頭會害羞啦，不過再多摸一下也可以喔♡'
  ];

  var ACTION_LINES = {
    hello: '嗨嗨，昕！歡迎回到星海觀測站，今天先處理哪一件事呢？',
    joy: '太棒了～今天也要開開心心順順利利喔✨',
    wink: '眨眼送你一點幸運加成～查機票跟刷卡都會選到最划算的！',
    offer: '給～這是我整理好的今日簡報，隨時點右邊就能跳過去看喔！',
    talk: '正在 9072 頻道廣播中～有什麼靈感記得丟進雲端隨手便籤！',
    shy: '嗚哇…不要一直盯著我看啦，我會害羞的…',
    rest: '稍微伸個懶腰喘口氣～休息完再繼續出發吧。',
    cheer: '星光應援模式啟動！昕，不管今天要做什麼我都幫你加油打氣✨',
    pat: '唔嗯…這個摸頭力道剛剛好，9072 頻道能量直接回滿了♡',
    curious: '嗯？剛剛好像偵測到新動態——昕現在在看什麼有趣的東西呀？',
    nod: '了解！交給我記著就沒問題，保證不漏掉任何一件大事👌',
    sleepy: '呼啊…稍微閉一下眼……哇！我才沒有打瞌睡，訊號還清醒著啦！'
  };

  /* ==================== DOM Elements ==================== */
  var stageEl = document.getElementById('hub-stage');
  var homePanelEl = document.getElementById('hub-home-panel');
  var progressEl = document.getElementById('hub-progress');
  var loaderEl = document.getElementById('hub-empty-loader');
  var loaderTextEl = document.getElementById('hub-loader-text');
  var extDesktopEl = document.getElementById('btn-external-desktop');
  var extMobileEl = document.getElementById('btn-external-mobile');
  var sceneIconDesktop = document.getElementById('scene-toggle-icon');
  var sceneLabelDesktop = document.getElementById('scene-toggle-label');
  var sceneIconMobile = document.getElementById('scene-mobile-icon');
  var homeSceneBtn = document.getElementById('btn-home-scene');
  var homeVoiceBtn = document.getElementById('btn-home-voice');
  var toastEl = document.getElementById('hub-toast');

  // Home Live2D DOM
  var bgObsEl = document.getElementById('home-bg-observatory');
  var bgSunEl = document.getElementById('home-bg-sunset');
  var fgSparklesEl = document.getElementById('home-fg-sparkles');
  var charBoxEl = document.getElementById('home-char-box');
  var canvasEl = document.getElementById('home-live2d-canvas');
  var fallbackImgEl = document.getElementById('home-live2d-fallback');
  var speechBubbleEl = document.getElementById('home-speech-bubble');
  var speechTagEl = document.getElementById('home-speech-tag');
  var speechTextEl = document.getElementById('home-speech-text');

  // Home HUD DOM
  var greetingTitleEl = document.getElementById('home-greeting-title');
  var lvBadgeEl = document.getElementById('home-lv-badge');
  var lvTitleEl = document.getElementById('home-lv-title');
  var affPtsEl = document.getElementById('home-aff-pts');
  var affBarFillEl = document.getElementById('home-aff-bar-fill');
  var affNextHintEl = document.getElementById('home-aff-next-hint');
  var statCheckinEl = document.getElementById('stat-checkin-days');
  var statStreakEl = document.getElementById('stat-streak-days');
  var statPatEl = document.getElementById('stat-pat-count');
  var statFeedPomoEl = document.getElementById('stat-feed-pomo');
  var authBoxEl = document.getElementById('home-auth-box');
  var authInputEl = document.getElementById('home-auth-input');
  var authSaveBtn = document.getElementById('btn-home-auth-save');
  var syncBtnEl = document.getElementById('btn-home-sync');
  var syncMetaEl = document.getElementById('home-sync-meta');
  var countdownsEl = document.getElementById('home-countdowns-list');
  var noteWrapEl = document.getElementById('home-note-wrap');
  var noteTextEl = document.getElementById('home-note-text');
  var copyNoteBtn = document.getElementById('btn-copy-home-note');
  var petMemosWrapEl = document.getElementById('home-pet-memos-wrap');
  var petMemosListEl = document.getElementById('home-pet-memos-list');

  /* ==================== State ==================== */
  var frames = {};
  var loadedFlags = { home: true };
  var currentApp = '';
  var currentQueryByApp = {};
  var progressTimer = null;
  var toastTimer = null;
  var currentScene = document.documentElement.getAttribute('data-hub-scene') === 'sunset' ? 'sunset' : 'observatory';

  // Live2D runtime state
  var pet = null;
  var petMounted = false;
  var petMounting = false;
  var homeActive = false;
  var tiltX = 0;
  var tiltY = 0;
  var targetTiltX = 0;
  var targetTiltY = 0;
  var pointerDown = false;
  var pointerDownX = 0;
  var pointerDownY = 0;
  var pointerDownAt = 0;
  var bodyMotionIdx = 0;
  var lipSyncTimer = null;
  var lipSyncEndAt = 0;
  var activeAudio = null;
  var voiceEnabled = true;

  // Cloud state
  var cloudQuotes = [];
  var latestQuickNoteText = '';
  var lastQuoteIdx = -1;
  var isSyncing = false;

  try {
    voiceEnabled = localStorage.getItem(VOICE_KEY) !== '0';
  } catch (_) {}

  /* ==================== Utilities ==================== */
  function readLocal(key) {
    try { return localStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function writeLocal(key, val) {
    try {
      if (val === null || val === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, String(val));
    } catch (_) {}
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-show');
    }, 2400);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getAuthKey() {
    return (
      readLocal(BASE_AUTH_KEY).trim() ||
      readLocal(SHARED_AUTH_KEY).trim() ||
      ''
    );
  }

  function getBaseApiUrl() {
    return (readLocal(BASE_API_KEY).trim() || DEFAULT_BASE_API_URL);
  }

  function getAffectionInfo(points) {
    var safe = Math.max(0, parseInt(points, 10) || 0);
    var idx = 0;
    for (var i = 0; i < AFFECTION_LEVELS.length; i++) {
      if (safe >= AFFECTION_LEVELS[i].min) idx = i;
      else break;
    }
    var cur = AFFECTION_LEVELS[idx];
    var isMax = idx === AFFECTION_LEVELS.length - 1;
    if (isMax) {
      return {
        level: idx + 1,
        title: cur.title,
        points: safe,
        pct: 100,
        nextHint: '已達成最高好感稱號 ✨'
      };
    }
    var next = AFFECTION_LEVELS[idx + 1];
    var span = Math.max(1, next.min - cur.min);
    var inLv = Math.max(0, safe - cur.min);
    var pct = Math.min(100, Math.round((inLv * 100) / span));
    return {
      level: idx + 1,
      title: cur.title,
      points: safe,
      pct: pct,
      nextHint: '再累積 ' + (next.min - safe) + ' 好感升級為「' + next.title + '」'
    };
  }

  function getTimeGreeting(nickname) {
    var h = new Date().getHours();
    var who = nickname || '昕';
    if (h >= 5 && h < 11) return '早安，' + who;
    if (h >= 11 && h < 14) return '午安，' + who;
    if (h >= 14 && h < 18) return '下午好，' + who;
    if (h >= 18 && h < 23) return '晚上好，' + who;
    return '夜深了，' + who;
  }

  function getTimeSlot() {
    var h = new Date().getHours();
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 17) return 'afternoon';
    if (h >= 17 && h < 23) return 'evening';
    return 'night';
  }

  function formatSyncTime(ts) {
    if (!ts) return '';
    var d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '';
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    var hh = String(d.getHours()).padStart(2, '0');
    var mi = String(d.getMinutes()).padStart(2, '0');
    return mm + '/' + dd + ' ' + hh + ':' + mi;
  }

  function parseLocalDate(raw) {
    var s = String(raw || '').trim();
    if (!s) return null;
    if (s.indexOf('T') !== -1) {
      var parsedIso = new Date(s);
      if (!isNaN(parsedIso.getTime())) {
        return new Date(parsedIso.getFullYear(), parsedIso.getMonth(), parsedIso.getDate());
      }
    }
    var m = s.slice(0, 10).match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function formatDateYmd(raw) {
    var d = parseLocalDate(raw);
    if (!d) return String(raw || '').slice(0, 10);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function daysUntil(dateStr) {
    var target = parseLocalDate(dateStr);
    if (!target) return null;
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }

  /* ==================== Unified 5-Scene + Auto Time-of-Day Sync ==================== */
  var BG_MODE_KEY = 'xiaoai_hub_bg_mode_v1';
  var HUB_BG_DEFS = {
    sakura:      { icon: '🌸', label: '櫻花', themeScene: 'sunset',      name: '櫻花晴空陽台' },
    cafe:        { icon: '☕', label: '書房', themeScene: 'sunset',      name: '午後咖啡書房' },
    sunset:      { icon: '🌇', label: '夕陽', themeScene: 'sunset',      name: '夕陽教室' },
    rainy_night: { icon: '🌃', label: '雨夜', themeScene: 'observatory', name: '雨夜霓虹窗景' },
    observatory: { icon: '🌌', label: '星海', themeScene: 'observatory', name: '星海觀測室' }
  };
  var HUB_BG_CYCLE = ['auto', 'sakura', 'cafe', 'sunset', 'rainy_night', 'observatory'];
  var bgMode = (function () {
    var saved = readLocal(BG_MODE_KEY);
    if (saved && HUB_BG_CYCLE.indexOf(saved) >= 0) return saved;
    return 'auto';
  })();

  function resolveAutoBgKey() {
    var h = new Date().getHours();
    if (h >= 6 && h < 12) return 'sakura';
    if (h >= 12 && h < 17) return 'cafe';
    if (h >= 17 && h < 19) return 'sunset';
    if (h >= 19 && h < 23) return 'rainy_night';
    return 'observatory';
  }

  function getActiveBgKey() {
    return bgMode === 'auto' ? resolveAutoBgKey() : (HUB_BG_DEFS[bgMode] ? bgMode : 'observatory');
  }

  function syncSceneUI() {
    var bgKey = getActiveBgKey();
    var def = HUB_BG_DEFS[bgKey] || HUB_BG_DEFS.observatory;
    currentScene = def.themeScene;
    var isSunset = currentScene === 'sunset';
    document.documentElement.setAttribute('data-hub-scene', currentScene);
    document.documentElement.setAttribute('data-shell-theme', isSunset ? 'light' : 'dark');

    var meta = document.getElementById('hub-theme-color');
    if (meta) meta.setAttribute('content', isSunset ? '#FDF4EF' : '#0D131F');

    Object.keys(HUB_BG_DEFS).forEach(function (k) {
      var el = document.getElementById('home-bg-' + k);
      if (el) el.classList.toggle('is-active', k === bgKey);
    });
    var fgSp = document.getElementById('home-fg-sparkles');
    if (fgSp) fgSp.style.opacity = (bgKey === 'cafe' || bgKey === 'sunset') ? '0.25' : '0.85';

    var icon = bgMode === 'auto' ? '🕒' : def.icon;
    var label = bgMode === 'auto' ? ('自動·' + def.label) : def.label;
    if (sceneIconDesktop) sceneIconDesktop.textContent = icon;
    if (sceneLabelDesktop) sceneLabelDesktop.textContent = label;
    if (sceneIconMobile) sceneIconMobile.textContent = icon;
    if (homeSceneBtn) homeSceneBtn.textContent = icon + ' ' + label;

    if (currentApp === 'home') {
      updateExternalLinks('home');
    }
  }

  function broadcastSceneToFrames(scene) {
    Object.keys(frames).forEach(function (id) {
      var iframe = frames[id];
      if (!iframe || !iframe.contentWindow) return;
      try {
        iframe.contentWindow.postMessage({
          source: 'xiaoai-hub',
          type: 'xiaoai:set_scene',
          scene: scene
        }, window.location.origin);
      } catch (_) {}
    });
  }

  function setScene(nextScene, announce) {
    if (nextScene === 'auto' || HUB_BG_DEFS[nextScene]) {
      bgMode = nextScene;
      writeLocal(BG_MODE_KEY, bgMode);
    } else {
      bgMode = nextScene === 'sunset' ? 'sunset' : 'observatory';
      writeLocal(BG_MODE_KEY, bgMode);
    }
    var bgKey = getActiveBgKey();
    var def = HUB_BG_DEFS[bgKey] || HUB_BG_DEFS.observatory;
    currentScene = def.themeScene;
    writeLocal(SCENE_KEY, currentScene);
    writeLocal(LEGACY_THEME_KEY, currentScene === 'sunset' ? 'light' : 'dark');
    syncSceneUI();
    broadcastSceneToFrames(currentScene);
    if (announce) {
      showToast(bgMode === 'auto'
        ? ('🕒 已開啟「隨時間自動切換」（目前：' + def.icon + ' ' + def.name + '）')
        : (def.icon + ' 已切換背景「' + def.name + '」並同步各模組'));
    }
  }

  function toggleScene() {
    var idx = HUB_BG_CYCLE.indexOf(bgMode);
    var next = HUB_BG_CYCLE[(idx + 1) % HUB_BG_CYCLE.length];
    setScene(next, true);
  }
  setInterval(function () {
    if (bgMode === 'auto') {
      var prevTheme = currentScene;
      syncSceneUI();
      if (currentScene !== prevTheme) broadcastSceneToFrames(currentScene);
    }
  }, 60000);

  /* ==================== Live2D Stage Runtime ==================== */
  function stopLipSync() {
    if (lipSyncTimer) {
      clearInterval(lipSyncTimer);
      lipSyncTimer = null;
    }
    lipSyncEndAt = 0;
    if (pet) {
      try { pet.setMouth(null); } catch (_) {}
    }
  }

  function startLipSync(durationMs) {
    stopLipSync();
    if (!pet || !homeActive) return;
    var ms = Math.max(500, Math.min(9000, Number(durationMs) || 2200));
    lipSyncEndAt = Date.now() + ms;
    var startAt = Date.now();
    lipSyncTimer = setInterval(function () {
      var now = Date.now();
      if (!pet || !homeActive || now >= lipSyncEndAt) {
        stopLipSync();
        return;
      }
      var t = (now - startAt) * 0.015;
      var env = Math.min(1, (lipSyncEndAt - now) / 260);
      var wave = 0.24 + 0.72 * Math.abs(Math.sin(t) * Math.cos(t * 0.43 + 0.6));
      try { pet.setMouth(Math.max(0.05, Math.min(0.98, wave * env))); } catch (_) {}
    }, 65);
  }

  function playVoiceClip() {
    if (!voiceEnabled || !VOICE_CLIPS.length) return;
    try {
      if (activeAudio) {
        activeAudio.pause();
        activeAudio.currentTime = 0;
      }
      var rawPath = VOICE_CLIPS[Math.floor(Math.random() * VOICE_CLIPS.length)];
      var audio = new Audio(encodeURI(rawPath));
      audio.volume = 0.68;
      activeAudio = audio;
      audio.addEventListener('loadedmetadata', function () {
        if (audio.duration && isFinite(audio.duration)) {
          startLipSync(Math.round(audio.duration * 1000));
        }
      }, { once: true });
      audio.addEventListener('ended', function () {
        stopLipSync();
      }, { once: true });
      var p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {});
      }
    } catch (_) {}
  }

  function speakBubble(text, tag, motion, withVoice) {
    if (speechTextEl && text) speechTextEl.textContent = text;
    if (speechTagEl && tag) speechTagEl.textContent = tag;
    if (pet && motion) {
      try { pet.play(motion); } catch (_) {}
    }
    startLipSync(Math.min(4800, Math.max(1400, String(text || '').length * 75)));
    if (withVoice) playVoiceClip();
  }

  function normalizeQuoteSlot(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (s === 'morning' || s === '早安' || s === '早上' || s === '早晨' || s === '上午') return 'morning';
    if (s === 'noon' || s === '中午') return 'noon';
    if (s === 'afternoon' || s === '午安' || s === '下午') return 'afternoon';
    if (s === 'evening' || s === '晚安' || s === '傍晚' || s === '晚上') return 'evening';
    if (s === 'night' || s === '深夜' || s === '半夜' || s === '睡前') return 'night';
    return 'any';
  }

  function isQuoteAllowedForHour(text, rawSlot, hour) {
    var slot = normalizeQuoteSlot(rawSlot);
    var t = String(text || '');
    if (/(早安|早上好|吃早餐|早餐|清晨|晨間|剛起床|賴床|早晨)/.test(t) && (hour < 5 || hour > 10)) return false;
    if (/(午安|午餐|午飯|中餐|中午|午休|午睡)/.test(t) && (hour < 11 || hour > 14)) return false;
    if (/(下午茶|下午好)/.test(t) && (hour < 13 || hour > 17)) return false;
    if (/(晚餐|下班|傍晚|黃昏|晚上好)/.test(t) && (hour < 17 || hour > 22)) return false;
    if (/(晚安|深夜|半夜|熬夜|去睡覺|早點睡|早點休息|守夜|蓋好被子|宵夜)/.test(t) && (hour >= 5 && hour < 21)) return false;
    if (slot === 'morning') return hour >= 5 && hour <= 10;
    if (slot === 'noon') return hour >= 11 && hour <= 13;
    if (slot === 'afternoon') return hour >= 11 && hour <= 16;
    if (slot === 'evening') return hour >= 17 && hour <= 22;
    if (slot === 'night') return hour >= 23 || hour <= 4;
    return true;
  }

  function pickQuote() {
    var hour = new Date().getHours();
    var pool = [];
    if (cloudQuotes.length) {
      var matched = cloudQuotes.filter(function (q) {
        return isQuoteAllowedForHour(q.text, q.slot, hour);
      });
      pool = matched.map(function (q) {
        return { text: q.text, tag: '雲端語錄' };
      });
    }
    if (!pool.length) {
      pool = DEFAULT_QUOTES.map(function (t) { return { text: t, tag: '9072 頻道' }; });
    }
    var idx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && idx === lastQuoteIdx) {
      idx = (idx + 1) % pool.length;
    }
    lastQuoteIdx = idx;
    return pool[idx];
  }

  function triggerPetAction(motion, withVoice) {
    var m = motion || 'hello';
    var line = ACTION_LINES[m] || pickQuote().text;
    speakBubble(line, '即時互動', m, withVoice);
  }

  function syncVoiceButton() {
    if (!homeVoiceBtn) return;
    homeVoiceBtn.textContent = voiceEnabled ? '🔊 語音' : '🔇 靜音';
    homeVoiceBtn.setAttribute('aria-pressed', voiceEnabled ? 'true' : 'false');
    homeVoiceBtn.classList.toggle('is-muted', !voiceEnabled);
  }

  function updateLookFromPointer(clientX, clientY) {
    if (!pet || !charBoxEl || !homeActive) return;
    var r = charBoxEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    var lx = ((clientX - r.left) / r.width - 0.5) * 2.1;
    var ly = ((clientY - r.top) / r.height - 0.256) * 1.9;
    pet.look(Math.max(-1, Math.min(1, lx)), Math.max(-1, Math.min(1, ly)));
  }

  function runParallaxLoop() {
    if (homeActive) {
      tiltX += (targetTiltX - tiltX) * 0.1;
      tiltY += (targetTiltY - tiltY) * 0.1;
      var bgX = (-tiltX * 10).toFixed(2);
      var bgY = (-tiltY * 10).toFixed(2);
      var fgX = (tiltX * 16).toFixed(2);
      var fgY = (tiltY * 16).toFixed(2);
      var bgT = 'translate3d(' + bgX + 'px,' + bgY + 'px,0)';
      if (bgObsEl) bgObsEl.style.transform = bgT;
      if (bgSunEl) bgSunEl.style.transform = bgT;
      if (fgSparklesEl) fgSparklesEl.style.transform = 'translate3d(' + fgX + 'px,' + fgY + 'px,0)';
    }
    requestAnimationFrame(runParallaxLoop);
  }

  function mountLive2DIfNeeded() {
    if (petMounted || petMounting || !canvasEl) return;
    if (!window.Xiaoai || typeof window.Xiaoai.mount !== 'function') {
      if (canvasEl) canvasEl.style.display = 'none';
      if (fallbackImgEl) fallbackImgEl.style.display = 'block';
      return;
    }
    petMounting = true;
    window.Xiaoai.mount(canvasEl, { base: './live2d/player/', fps: 30 })
      .then(function (instance) {
        pet = instance;
        petMounted = true;
        petMounting = false;
        window.__xiaoaiHubPet = instance;
        if (!homeActive) {
          pet.pause();
        } else {
          setTimeout(function () {
            if (homeActive && pet) {
              try { pet.play('hello'); } catch (_) {}
            }
          }, 260);
        }
      })
      .catch(function () {
        petMounting = false;
        if (canvasEl) canvasEl.style.display = 'none';
        if (fallbackImgEl) fallbackImgEl.style.display = 'block';
      });
  }

  function setHomeActive(active) {
    homeActive = Boolean(active);
    if (homePanelEl) homePanelEl.classList.toggle('is-active', homeActive);
    if (homeActive) {
      mountLive2DIfNeeded();
      if (pet) {
        try { pet.resume(); } catch (_) {}
      }
      renderCachedBriefBadges();
    } else {
      stopLipSync();
      if (activeAudio) {
        try { activeAudio.pause(); } catch (_) {}
      }
      if (pet) {
        try { pet.pause(); } catch (_) {}
      }
    }
  }

  function bindLive2DEvents() {
    if (homePanelEl) {
      homePanelEl.addEventListener('pointermove', function (e) {
        if (!homeActive || e.pointerType !== 'mouse') return;
        var rect = homePanelEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        targetTiltX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 1.4));
        targetTiltY = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 1.1));
        updateLookFromPointer(e.clientX, e.clientY);
      });

      homePanelEl.addEventListener('pointerleave', function () {
        targetTiltX = 0;
        targetTiltY = 0;
        if (pet) pet.look(0, 0);
      });
    }

    if (charBoxEl) {
      charBoxEl.addEventListener('pointerdown', function (e) {
        pointerDown = true;
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
        pointerDownAt = Date.now();
        updateLookFromPointer(e.clientX, e.clientY);
      });

      charBoxEl.addEventListener('pointerup', function (e) {
        if (!pointerDown) return;
        pointerDown = false;
        var dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
        var dt = Date.now() - pointerDownAt;
        if (dist < 22 && dt < 450) {
          var r = charBoxEl.getBoundingClientRect();
          var nx = (e.clientX - r.left) / r.width;
          var ny = (e.clientY - r.top) / r.height;
          if (ny >= 0.1 && ny <= 0.39 && nx >= 0.25 && nx <= 0.75) {
            var rHead = Math.random();
            var headMotion = rHead < 0.65 ? 'pat' : (rHead < 0.85 ? 'wink' : 'shy');
            var headLine = HEAD_LINES[Math.floor(Math.random() * HEAD_LINES.length)];
            speakBubble(headLine, '摸摸頭', headMotion, true);
          } else {
            var bodyMotion = BODY_MOTIONS[bodyMotionIdx % BODY_MOTIONS.length];
            bodyMotionIdx += 1;
            var q = pickQuote();
            speakBubble(q.text, q.tag, bodyMotion, true);
          }
        }
      });

      charBoxEl.addEventListener('pointercancel', function () {
        pointerDown = false;
      });
    }

    if (speechBubbleEl) {
      var onBubbleActivate = function () {
        var q = pickQuote();
        speakBubble(q.text, q.tag, 'talk', true);
      };
      speechBubbleEl.addEventListener('click', onBubbleActivate);
      speechBubbleEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onBubbleActivate();
        }
      });
    }

    var activeDockTimer = null;
    document.querySelectorAll('[data-pet-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var motion = btn.getAttribute('data-pet-action');
        triggerPetAction(motion, true);
        document.querySelectorAll('[data-pet-action].is-playing').forEach(function (el) {
          el.classList.remove('is-playing');
        });
        btn.classList.add('is-playing');
        clearTimeout(activeDockTimer);
        activeDockTimer = setTimeout(function () {
          btn.classList.remove('is-playing');
        }, 1800);
      });
    });

    var quoteBtn = document.getElementById('btn-home-quote');
    if (quoteBtn) {
      quoteBtn.addEventListener('click', function () {
        var q = pickQuote();
        speakBubble(q.text, q.tag, 'talk', true);
      });
    }

    if (homeVoiceBtn) {
      homeVoiceBtn.addEventListener('click', function () {
        voiceEnabled = !voiceEnabled;
        writeLocal(VOICE_KEY, voiceEnabled ? '1' : '0');
        syncVoiceButton();
        if (!voiceEnabled && activeAudio) {
          try { activeAudio.pause(); } catch (_) {}
          stopLipSync();
        }
        showToast(voiceEnabled ? '🔊 已開啟小愛互動語音' : '🔇 已靜音小愛互動語音');
      });
    }

    if (homeSceneBtn) {
      homeSceneBtn.addEventListener('click', toggleScene);
    }
  }

  /* ==================== Cloud Profile & Base Briefing ==================== */
  function renderPetProfile(profile, updatedAt) {
    if (!profile || typeof profile !== 'object') {
      if (greetingTitleEl) greetingTitleEl.textContent = getTimeGreeting('昕');
      return;
    }

    var nickname = String(profile.userNickname || '昕').trim() || '昕';
    if (greetingTitleEl) greetingTitleEl.textContent = getTimeGreeting(nickname);

    var aff = getAffectionInfo(profile.affectionPoints || 0);
    if (lvBadgeEl) lvBadgeEl.textContent = 'Lv.' + aff.level;
    if (lvTitleEl) lvTitleEl.textContent = aff.title;
    if (affPtsEl) affPtsEl.textContent = aff.points + ' pt';
    if (affBarFillEl) affBarFillEl.style.width = aff.pct + '%';
    if (affNextHintEl) affNextHintEl.textContent = aff.nextHint;

    if (statCheckinEl) statCheckinEl.textContent = (profile.totalCheckInDays || 0) + ' 天';
    if (statStreakEl) statStreakEl.textContent = (profile.checkInStreakDays || 0) + ' 天';
    if (statPatEl) statPatEl.textContent = (profile.patCount || 0) + ' 次';
    if (statFeedPomoEl) {
      statFeedPomoEl.textContent = (profile.feedCount || 0) + ' / ' + (profile.pomodoroCompletedCount || 0);
    }

    // Phone/tablet pet memos
    var memos = Array.isArray(profile.memos) ? profile.memos.filter(function (m) { return String(m || '').trim(); }) : [];
    if (petMemosWrapEl && petMemosListEl) {
      if (memos.length) {
        petMemosWrapEl.classList.remove('is-hidden');
        petMemosListEl.innerHTML = memos.slice(0, 4).map(function (m) {
          return '<span class="home-memo-chip" title="' + escapeHtml(m) + '">' + escapeHtml(m) + '</span>';
        }).join('');
      } else {
        petMemosWrapEl.classList.add('is-hidden');
      }
    }

    var ts = Number(updatedAt || profile.updatedAt || 0);
    if (syncMetaEl && ts) {
      syncMetaEl.textContent = '☁️ 雲端存檔更新於 ' + formatSyncTime(ts);
    }
  }

  function renderBaseSummary(data) {
    if (!data || typeof data !== 'object') return;

    var quotesRaw = Array.isArray(data.Quotes) ? data.Quotes : (Array.isArray(data.quotes) ? data.quotes : []);
    var countdownsRaw = Array.isArray(data.Countdowns) ? data.Countdowns : (Array.isArray(data.countdowns) ? data.countdowns : []);
    var notesRaw = Array.isArray(data.QuickNotes) ? data.QuickNotes : (Array.isArray(data.quickNotes) ? data.quickNotes : []);
    var configRaw = Array.isArray(data.Config) ? data.Config : (Array.isArray(data.config) ? data.config : []);

    // 1. Quotes
    if (quotesRaw.length) {
      cloudQuotes = quotesRaw
        .filter(function (q) { return q && String(q.text || '').trim(); })
        .map(function (q) {
          return {
            text: String(q.text).trim(),
            slot: String(q.time_slot || q.slot || 'any').trim().toLowerCase()
          };
        });
      if (speechTagEl && speechTagEl.textContent === '9072 頻道' && cloudQuotes.length) {
        var freshQ = pickQuote();
        if (speechTextEl) speechTextEl.textContent = freshQ.text;
        speechTagEl.textContent = freshQ.tag;
      }
    }

    // 2. Countdowns (deduplicated by title + date)
    if (countdownsEl) {
      var seenCd = {};
      var upcoming = countdownsRaw
        .map(function (c) {
          var d = daysUntil(c.target_date || c.date);
          return { item: c, days: d, ymd: formatDateYmd(c.target_date || c.date) };
        })
        .filter(function (x) {
          if (x.days === null || x.days < 0) return false;
          var sig = String((x.item && x.item.title) || '').trim().toLowerCase() + '|' + x.ymd;
          if (!sig || seenCd[sig]) return false;
          seenCd[sig] = true;
          return true;
        })
        .sort(function (a, b) { return a.days - b.days; })
        .slice(0, 2);

      if (upcoming.length) {
        countdownsEl.innerHTML = upcoming.map(function (x) {
          var icon = escapeHtml(x.item.icon || '📅');
          var title = escapeHtml(x.item.title || '未命名日程');
          var dateText = escapeHtml(formatDateYmd(x.item.target_date || x.item.date));
          var dayBadge = x.days === 0 ? '就是今天！' : ('還有 ' + x.days + ' 天');
          return (
            '<div class="home-countdown-item" data-jump-app="xiaoai">' +
              '<div class="home-countdown-left">' +
                '<span>' + icon + '</span>' +
                '<div style="min-width:0">' +
                  '<div class="home-countdown-title">' + title + '</div>' +
                  '<div class="home-countdown-date">' + dateText + '</div>' +
                '</div>' +
              '</div>' +
              '<span class="home-countdown-days">' + dayBadge + '</span>' +
            '</div>'
          );
        }).join('');
        countdownsEl.querySelectorAll('[data-jump-app]').forEach(function (el) {
          el.addEventListener('click', function () {
            switchApp(el.getAttribute('data-jump-app'));
          });
        });
      } else {
        countdownsEl.innerHTML = '<div class="home-empty-line">目前沒有即將到來的倒數日程</div>';
      }
    }

    // 3. Latest / Pinned QuickNote
    var notes = notesRaw.slice();
    notes.sort(function (a, b) {
      var ap = (a.pinned === true || String(a.pinned).toLowerCase() === 'true') ? 1 : 0;
      var bp = (b.pinned === true || String(b.pinned).toLowerCase() === 'true') ? 1 : 0;
      if (ap !== bp) return bp - ap;
      return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
    });

    if (noteWrapEl && noteTextEl) {
      var firstNote = notes.find(function (n) {
        return n && (String(n.content || n.text || '').trim() || String(n.title || '').trim());
      });
      if (firstNote) {
        var nTitle = String(firstNote.title || '').trim();
        var nBody = String(firstNote.content || firstNote.text || '').trim();
        latestQuickNoteText = nBody || nTitle;
        noteTextEl.textContent = (nTitle && nBody) ? ('【' + nTitle + '】' + nBody) : (nBody || nTitle);
        noteWrapEl.classList.remove('is-hidden');
      } else {
        latestQuickNoteText = '';
        noteWrapEl.classList.add('is-hidden');
      }
    }

    // 4. Config pet_profile_json (stored by Android Pet Cloud Sync)
    if (configRaw.length) {
      var profileStr = '';
      var profileTs = 0;
      configRaw.forEach(function (row) {
        if (!row) return;
        if (row.key === 'pet_profile_json') profileStr = String(row.value || '');
        if (row.key === 'pet_profile_updated_at') profileTs = Number(row.value || 0) || 0;
      });
      if (profileStr) {
        try {
          var parsedProfile = JSON.parse(profileStr);
          writeLocal(PET_CACHE_KEY, JSON.stringify({ profile: parsedProfile, updatedAt: profileTs }));
          renderPetProfile(parsedProfile, profileTs);
        } catch (_) {}
      }
    }
  }

  function renderCachedBriefBadges() {
    try {
      var raw = readLocal(SHARED_BRIEF_KEY);
      if (!raw) return;
      var all = JSON.parse(raw);
      if (!all || typeof all !== 'object') return;

      var xiaoaiEl = document.getElementById('badge-xiaoai');
      if (xiaoaiEl && all.xiaoai) {
        var b = all.xiaoai;
        if (b.nextCountdown && b.nextCountdown.title) {
          var d = b.nextCountdown.daysLeft;
          xiaoaiEl.textContent = b.nextCountdown.title + (typeof d === 'number' ? '・' + d + ' 天' : '');
        } else if (typeof b.notesCount === 'number' || typeof b.pocketCount === 'number') {
          xiaoaiEl.textContent = '便籤 ' + (b.notesCount || 0) + '・口袋 ' + (b.pocketCount || 0);
        }
      }

      var mapEl = document.getElementById('badge-twjp-map');
      if (mapEl && all['twjp-map']) {
        var m = all['twjp-map'];
        var parts = [];
        if (m.jpVisited !== undefined) parts.push('日 ' + m.jpVisited + '/47');
        if (m.twVisited !== undefined) parts.push('台 ' + m.twVisited + '/22');
        if (parts.length) mapEl.textContent = parts.join('・');
      }

      var flEl = document.getElementById('badge-flight');
      if (flEl && all.flight) {
        var f = all.flight;
        if (f.bestDeal && (f.bestDeal.city || f.bestDeal.dest || f.bestDeal.airport) && f.bestDeal.price) {
          var destName = f.bestDeal.city || f.bestDeal.dest || f.bestDeal.airport;
          flEl.textContent = destName + ' NT$' + Number(f.bestDeal.price).toLocaleString();
        } else if (f.cheapestDest && f.cheapestPrice) {
          flEl.textContent = f.cheapestDest + ' NT$' + Number(f.cheapestPrice).toLocaleString();
        } else if (f.dealsCount) {
          flEl.textContent = '目前 ' + f.dealsCount + ' 筆低價追蹤';
        }
      }

      var cardEl = document.getElementById('badge-card');
      if (cardEl && all.card) {
        var c = all.card;
        if (c.dueSoonCount > 0 && c.nextDue && c.nextDue.name) {
          cardEl.textContent = '待繳 ' + c.dueSoonCount + ' 筆・' + c.nextDue.name;
        } else if (c.cardsCount) {
          cardEl.textContent = '已整理 ' + c.cardsCount + ' 張卡片回饋';
        }
      }

      var gymEl = document.getElementById('badge-gym');
      if (gymEl && all.gym) {
        var g = all.gym;
        var gParts = [];
        if (g.weeklyTotal > 0) gParts.push('本週 ' + (g.weeklyDone || 0) + '/' + g.weeklyTotal);
        if (typeof g.latestWeight === 'number' && !isNaN(g.latestWeight)) {
          gParts.push('最新 ' + g.latestWeight.toFixed(1) + 'kg');
        }
        if (gParts.length) gymEl.textContent = gParts.join('・');
      }

      var umaEl = document.getElementById('badge-uma-cm');
      if (umaEl && all['uma-cm']) {
        var u = all['uma-cm'];
        var uParts = [];
        if (u.raceName) uParts.push(u.raceName);
        if (u.totalCards > 0) uParts.push('持有 ' + (u.ownedCount || 0) + '/' + u.totalCards);
        if (uParts.length) umaEl.textContent = uParts.join('・');
      }
    } catch (_) {}
  }

  function loadCachedHomeData() {
    // 1. Pet cache
    try {
      var cachedPet = JSON.parse(readLocal(PET_CACHE_KEY) || 'null');
      if (cachedPet && cachedPet.profile) {
        renderPetProfile(cachedPet.profile, cachedPet.updatedAt);
      } else {
        renderPetProfile(null, 0);
      }
    } catch (_) {
      renderPetProfile(null, 0);
    }

    // 2. Base cache
    try {
      var cachedBase = JSON.parse(readLocal(BASE_DATA_KEY) || 'null');
      if (cachedBase && typeof cachedBase === 'object') {
        renderBaseSummary(cachedBase);
      }
    } catch (_) {}

    // 3. Cross-app brief badges
    renderCachedBriefBadges();

    // 4. Show/hide auth unlock prompt
    var hasKey = Boolean(getAuthKey());
    if (authBoxEl) authBoxEl.classList.toggle('is-hidden', hasKey);
  }

  function syncCloudData(userInitiated) {
    var key = getAuthKey();
    if (!key) {
      if (authBoxEl) authBoxEl.classList.remove('is-hidden');
      if (syncMetaEl) syncMetaEl.textContent = '請先輸入通關密語或開啟秘密基地解鎖';
      if (userInitiated) showToast('🔑 請先輸入秘密基地通關密語');
      return Promise.resolve(false);
    }
    if (isSyncing) return Promise.resolve(false);
    isSyncing = true;
    if (syncBtnEl) syncBtnEl.disabled = true;
    if (syncMetaEl) syncMetaEl.textContent = '⏳ 正在同步雲端存檔與基地資料…';

    var baseUrl = getBaseApiUrl();
    var sep = baseUrl.indexOf('?') !== -1 ? '&' : '?';
    var url = baseUrl + sep + 'action=getAll&key=' + encodeURIComponent(key) + '&t=' + Date.now();

    return fetch(url, { method: 'GET' })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (!json || json.status !== 'ok' || !json.data) {
          throw new Error((json && json.message) || '驗證失敗或無法讀取資料');
        }
        var data = json.data;
        try {
          writeLocal(BASE_DATA_KEY, JSON.stringify(data));
        } catch (_) {}

        renderBaseSummary(data);
        if (authBoxEl) authBoxEl.classList.add('is-hidden');

        var configList = Array.isArray(data.Config) ? data.Config : (Array.isArray(data.config) ? data.config : []);
        var hasPetInConfig = configList.some(function (r) {
          return r && r.key === 'pet_profile_json' && String(r.value || '').trim();
        });

        if (!hasPetInConfig && syncMetaEl) {
          syncMetaEl.textContent = '✅ 基地已同步（手機／平板桌寵同步過一次後即顯示好感進度）';
        }

        if (userInitiated) {
          showToast(hasPetInConfig ? '☁️ 已同步最新桌寵與秘密基地資料' : '✅ 基地已同步（等待桌寵首次上傳存檔）');
          var q = pickQuote();
          speakBubble(q.text, q.tag, 'joy', false);
        }
        return true;
      })
      .catch(function (err) {
        var msg = (err && err.message) ? err.message : '雲端連線失敗';
        if (/密語|密碼|auth|unauthorized|401|key/i.test(msg)) {
          if (authBoxEl) authBoxEl.classList.remove('is-hidden');
        }
        if (syncMetaEl) syncMetaEl.textContent = '⚠️ ' + msg;
        if (userInitiated) showToast('⚠️ ' + msg);
        return false;
      })
      .finally(function () {
        isSyncing = false;
        if (syncBtnEl) syncBtnEl.disabled = false;
      });
  }

  /* ==================== Frame / Tab Orchestration ==================== */
  function buildSrc(appId, extraQuery) {
    var meta = APP_MAP[appId];
    var sp = new URLSearchParams(String(extraQuery || '').replace(/^\?/, ''));
    sp.set('embed', 'hub');
    sp.set('scene', currentScene);
    return meta.path + '?' + sp.toString();
  }

  function buildStandaloneHref(appId, extraQuery) {
    var meta = APP_MAP[appId];
    if (meta.isHome) {
      return meta.path + '?scene=' + encodeURIComponent(currentScene);
    }
    var sp = new URLSearchParams(String(extraQuery || '').replace(/^\?/, ''));
    sp.delete('embed');
    sp.delete('scene');
    var qs = sp.toString();
    return qs ? meta.path + '?' + qs : meta.path;
  }

  function showProgress() {
    if (!progressEl) return;
    clearTimeout(progressTimer);
    progressEl.classList.remove('is-done');
    void progressEl.offsetWidth;
    progressEl.classList.add('is-loading');
  }

  function finishProgress() {
    if (!progressEl) return;
    progressEl.classList.remove('is-loading');
    progressEl.classList.add('is-done');
    clearTimeout(progressTimer);
    progressTimer = setTimeout(function () {
      progressEl.classList.remove('is-done');
    }, 320);
  }

  function setNavStates(activeId) {
    document.querySelectorAll('[data-hub-app]').forEach(function (btn) {
      var id = btn.getAttribute('data-hub-app');
      var active = id === activeId;
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-loaded', Boolean(loadedFlags[id]));
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function updateExternalLinks(appId) {
    var href = buildStandaloneHref(appId, currentQueryByApp[appId] || '');
    if (extDesktopEl) extDesktopEl.setAttribute('href', href);
    if (extMobileEl) extMobileEl.setAttribute('href', href);
  }

  function ensureFrame(appId, extraQuery, forceNavigate) {
    var meta = APP_MAP[appId];
    if (!meta || meta.isHome || !stageEl) return null;

    var existing = frames[appId];
    var cleanQuery = String(extraQuery || '').replace(/^\?/, '');

    if (!existing) {
      var iframe = document.createElement('iframe');
      iframe.className = 'hub-frame';
      iframe.setAttribute('data-frame-app', appId);
      iframe.setAttribute('title', meta.title);
      iframe.setAttribute('allow', 'clipboard-read; clipboard-write; autoplay');
      iframe.src = buildSrc(appId, cleanQuery);
      currentQueryByApp[appId] = cleanQuery;

      iframe.addEventListener('load', function () {
        loadedFlags[appId] = true;
        setNavStates(currentApp);
        broadcastSceneToFrames(currentScene);
        if (currentApp === appId) {
          finishProgress();
          if (loaderEl) loaderEl.classList.add('is-hidden');
        }
      });

      stageEl.appendChild(iframe);
      frames[appId] = iframe;
      return iframe;
    }

    if (forceNavigate || (cleanQuery && cleanQuery !== (currentQueryByApp[appId] || ''))) {
      currentQueryByApp[appId] = cleanQuery;
      loadedFlags[appId] = false;
      existing.src = buildSrc(appId, cleanQuery);
    }

    return existing;
  }

  function switchApp(appId, options) {
    if (!APP_MAP[appId]) appId = 'home';
    var opts = options || {};
    var extraQuery = opts.query || '';
    var forceReload = Boolean(opts.forceReload);

    currentApp = appId;

    if (APP_MAP[appId].isHome) {
      Object.keys(frames).forEach(function (id) {
        frames[id].classList.remove('is-active');
      });
      if (loaderEl) loaderEl.classList.add('is-hidden');
      finishProgress();
      setHomeActive(true);
      loadCachedHomeData();
      if (forceReload) {
        syncCloudData(true);
      }
    } else {
      setHomeActive(false);
      var wasLoaded = Boolean(loadedFlags[appId]) && !forceReload && !extraQuery;
      var frame = ensureFrame(appId, extraQuery, forceReload);
      Object.keys(frames).forEach(function (id) {
        frames[id].classList.toggle('is-active', id === appId);
      });

      if (wasLoaded) {
        if (loaderEl) loaderEl.classList.add('is-hidden');
        finishProgress();
      } else {
        if (loaderTextEl) loaderTextEl.textContent = '正在載入「' + APP_MAP[appId].shortTitle + '」…';
        if (loaderEl && frame && !frame.dataset.everLoaded) {
          loaderEl.classList.remove('is-hidden');
        }
        showProgress();
      }

      if (frame) {
        frame.addEventListener('load', function () {
          frame.dataset.everLoaded = '1';
        }, { once: true });
      }
    }

    setNavStates(appId);
    updateExternalLinks(appId);
    document.title = APP_MAP[appId].shortTitle + ' · 小愛空間';

    writeLocal(LAST_APP_KEY, appId);

    if (opts.updateUrl !== false && window.history && window.history.replaceState) {
      var nextParams = new URLSearchParams();
      nextParams.set('app', appId);
      if (extraQuery) {
        var extra = new URLSearchParams(extraQuery.replace(/^\?/, ''));
        extra.forEach(function (val, key) {
          if (key !== 'app' && key !== 'embed' && key !== 'scene') nextParams.set(key, val);
        });
      }
      var nextUrl = window.location.pathname + '?' + nextParams.toString();
      window.history.replaceState({ app: appId }, '', nextUrl);
    }
  }

  function reloadCurrentApp() {
    if (!currentApp) return;
    if (currentApp === 'home') {
      syncCloudData(true);
      return;
    }
    switchApp(currentApp, {
      query: currentQueryByApp[currentApp] || '',
      forceReload: true,
      updateUrl: false
    });
  }

  function toggleSidebar() {
    var collapsed = document.documentElement.getAttribute('data-sidebar-collapsed') === '1';
    if (collapsed) {
      document.documentElement.removeAttribute('data-sidebar-collapsed');
      writeLocal(COLLAPSE_KEY, '0');
    } else {
      document.documentElement.setAttribute('data-sidebar-collapsed', '1');
      writeLocal(COLLAPSE_KEY, '1');
    }
  }

  function getInitialLaunch() {
    var params = new URLSearchParams(window.location.search || '');
    var requested = String(params.get('app') || '').trim().toLowerCase();
    var hashApp = String(window.location.hash || '').replace(/^#/, '').trim().toLowerCase();

    var appId = '';
    if (APP_MAP[requested]) {
      appId = requested;
    } else if (APP_MAP[hashApp]) {
      appId = hashApp;
    } else {
      var saved = readLocal(LAST_APP_KEY);
      if (saved && APP_MAP[saved]) appId = saved;
    }
    if (!appId) appId = 'home';

    var forwarded = new URLSearchParams();
    params.forEach(function (val, key) {
      if (key !== 'app' && key !== 'embed' && key !== 'scene') forwarded.set(key, val);
    });

    return { appId: appId, query: forwarded.toString() };
  }

  /* ==================== Home Quick Credit Card Bookkeeping ==================== */
  var homeTxChipsEl = document.getElementById('home-tx-chips');
  var homeTxMerchantEl = document.getElementById('home-tx-merchant');
  var homeTxAmountEl = document.getElementById('home-tx-amount');
  var homeTxCurrBtn = document.getElementById('home-tx-curr');
  var homeTxCardEl = document.getElementById('home-tx-card');
  var homeTxSubmitBtn = document.getElementById('home-tx-submit');
  var homeTxHintEl = document.getElementById('home-tx-hint');
  var homeTxCurrency = 'TWD';
  var homeTxMemList = [];

  var DEFAULT_HOME_CARDS = [
    { bank: '永豐銀行', name: '永豐SPORT卡', cap: 10000, spent: 0, cardState: '使用中' },
    { bank: '永豐銀行', name: '永豐日圓幣倍卡', cap: 20000, spent: 0, cardState: '使用中', isDualJpy: true },
    { bank: '永豐銀行', name: '永豐現金回饋Green卡', cap: 7500, spent: 0, cardState: '使用中' },
    { bank: '永豐銀行', name: '永豐現金回饋JCB卡', cap: 10000, spent: 0, cardState: '使用中' },
    { bank: '玉山銀行', name: '玉山Unicard', cap: 142857, spent: 0, cardState: '使用中' },
    { bank: '玉山銀行', name: '玉山U Bear卡', cap: 7500, spent: 0, cardState: '使用中' },
    { bank: '玉山銀行', name: '玉山熊本熊雙幣卡', cap: 8333, spent: 0, cardState: '使用中', isDualJpy: true },
    { bank: '中國信託', name: '中信uniopen卡', cap: 3570, spent: 0, cardState: '使用中' },
    { bank: '星展銀行', name: '星展傳說對決聯名卡', cap: 5555, spent: 0, cardState: '使用中' },
    { bank: '星展銀行', name: '星展eco永續卡', cap: 3333, spent: 0, cardState: '使用中' }
  ];

  function readCardCache() {
    try {
      var raw = localStorage.getItem(CARD_CACHE_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function getCardAuthKey() {
    var k = String(localStorage.getItem(CARD_AUTH_KEY) || '').trim();
    if (k) return k;
    return String(localStorage.getItem(SHARED_AUTH_KEY) || localStorage.getItem(BASE_AUTH_KEY) || '').trim();
  }

  function normKeySimple(s) {
    return String(s || '').trim().toLowerCase().replace(/[\s\-_\/()（）【】\[\]・·]/g, '');
  }

  function isHomeDualJpyCard(card) {
    if (!card) return false;
    if (typeof card.isDualJpy === 'boolean') return card.isDualJpy;
    return /雙幣|幣倍|日圓帳戶|外幣帳戶|日幣扣/.test([card.name, card.billingCycle, card.notes].join(' '));
  }

  function fmtHomeNum(n) {
    return Math.round(Number(n) || 0).toLocaleString('en-US');
  }

  function getHomeCardList() {
    var cache = readCardCache();
    var list = (cache && Array.isArray(cache.cards) && cache.cards.length) ? cache.cards : DEFAULT_HOME_CARDS;
    return list.filter(function (c) { return c.cardState !== '已剪卡'; });
  }

  function buildHomeTxMemory() {
    var map = {};
    var cache = readCardCache();
    var ledger = (cache && Array.isArray(cache.ledger)) ? cache.ledger : [];
    ledger.forEach(function (t) {
      var m = String(t.merchant || '').trim();
      var k = normKeySimple(m);
      if (!k || m === '一般消費') return;
      var dt = String(t.date || '').slice(0, 10);
      if (!map[k]) {
        map[k] = {
          key: k,
          merchant: m,
          cardName: t.cardName || '',
          currency: t.currency === 'JPY' ? 'JPY' : 'TWD',
          origAmount: Math.round(Number(t.currency === 'JPY' ? t.origAmount : t.amountTwd) || 0),
          lastDate: dt,
          count: 1
        };
      } else {
        map[k].count += 1;
        if (dt && dt > map[k].lastDate) {
          map[k].merchant = m;
          map[k].cardName = t.cardName || map[k].cardName;
          map[k].currency = t.currency === 'JPY' ? 'JPY' : 'TWD';
          map[k].origAmount = Math.round(Number(t.currency === 'JPY' ? t.origAmount : t.amountTwd) || 0);
          map[k].lastDate = dt;
        }
      }
    });
    try {
      var loc = JSON.parse(localStorage.getItem(CARD_MEM_KEY) || '{}');
      if (loc && typeof loc === 'object') {
        Object.keys(loc).forEach(function (k) {
          var e = loc[k];
          if (!e || !e.merchant) return;
          if (!map[k] || (e.lastDate && e.lastDate >= map[k].lastDate)) {
            map[k] = Object.assign({ key: k }, e);
          }
        });
      }
    } catch (_) {}
    var sorted = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      var cntDiff = (Number(b.count) || 0) - (Number(a.count) || 0);
      if (cntDiff !== 0) return cntDiff;
      return String(b.lastDate || '').localeCompare(String(a.lastDate || ''));
    });
    var frequent = sorted.filter(function (m) { return (Number(m.count) || 0) >= 2; });
    if (frequent.length >= 2) return frequent.slice(0, 4);
    return sorted.slice(0, 4);
  }

  function renderHomeQuickTx(preserveSelection) {
    if (!homeTxCardEl) return;
    var prevVal = preserveSelection ? homeTxCardEl.value : '';
    var cards = getHomeCardList();
    homeTxCardEl.innerHTML = cards.map(function (c) {
      var tag = isHomeDualJpyCard(c) ? ' [雙幣]' : '';
      var full = (Number(c.cap) > 0 && Number(c.spent) >= Number(c.cap)) ? ' [已滿]' : '';
      return '<option value="' + escapeHtml(c.name) + '">' + escapeHtml(c.name + tag + full) + '</option>';
    }).join('');
    if (prevVal && cards.some(function (c) { return c.name === prevVal; })) {
      homeTxCardEl.value = prevVal;
    }

    homeTxMemList = buildHomeTxMemory();
    if (homeTxChipsEl) {
      if (!homeTxMemList.length) {
        homeTxChipsEl.classList.add('is-hidden');
        homeTxChipsEl.innerHTML = '';
      } else {
        homeTxChipsEl.innerHTML = homeTxMemList.map(function (m, idx) {
          var amtStr = m.origAmount > 0 ? (m.currency === 'JPY' ? ('¥' + fmtHomeNum(m.origAmount)) : ('$' + fmtHomeNum(m.origAmount))) : '';
          var freqStr = (Number(m.count) || 0) >= 2 ? (' ×' + m.count) : '';
          return '<button type="button" class="home-tx-chip" data-home-mem-idx="' + idx + '">' +
            '<span>' + escapeHtml(m.merchant) + '</span>' +
            (amtStr ? ('<span class="amt">' + amtStr + freqStr + '</span>') : '') +
          '</button>';
        }).join('');
        homeTxChipsEl.classList.remove('is-hidden');
      }
    }
    updateHomeTxHint();
  }

  function findHomeDupes(merchant, currency, origAmt, amtTwd) {
    var normM = normKeySimple(merchant);
    if (!normM || origAmt <= 0) return [];
    var cache = readCardCache();
    var ledger = (cache && Array.isArray(cache.ledger)) ? cache.ledger : [];
    return ledger.filter(function (t) {
      if (t.status !== '本期') return false;
      if (normKeySimple(t.merchant) !== normM) return false;
      return (t.currency === currency && Math.round(Number(t.origAmount) || 0) === origAmt)
        || (amtTwd > 0 && Math.round(Number(t.amountTwd) || 0) === amtTwd);
    });
  }

  function updateHomeTxHint() {
    if (!homeTxHintEl || !homeTxCardEl) return;
    var cardName = homeTxCardEl.value || '';
    var cards = getHomeCardList();
    var card = cards.find(function (c) { return c.name === cardName; });
    var merchant = String((homeTxMerchantEl && homeTxMerchantEl.value) || '').trim();
    var origAmt = Math.round(parseFloat((homeTxAmountEl && homeTxAmountEl.value) || '0') || 0);
    var cache = readCardCache();
    var jpyRate = (cache && Number(cache.jpyRate)) || 4.8683;
    var amtTwd = homeTxCurrency === 'JPY' ? Math.round(origAmt / jpyRate) : origAmt;

    var msgs = [];
    var level = '';

    var dupes = findHomeDupes(merchant, homeTxCurrency, origAmt, amtTwd);
    if (dupes.length) {
      level = 'is-warn';
      msgs.push('⚠️ 本期已記過「' + dupes[0].merchant + '」' + (dupes[0].currency === 'JPY' ? ('¥' + fmtHomeNum(dupes[0].origAmount)) : ('$' + fmtHomeNum(dupes[0].amountTwd))) + '（' + dupes[0].date + '），留意重複！');
    }

    if (card && Number(card.cap) > 0) {
      var proj = (Number(card.spent) || 0) + amtTwd;
      var pct = Math.round((proj / Number(card.cap)) * 100);
      if (proj >= Number(card.cap)) {
        level = 'is-danger';
        msgs.push('🚨 回饋額度已滿！記完累計 $' + fmtHomeNum(proj) + ' / 上限 $' + fmtHomeNum(card.cap) + '，建議換卡');
      } else if (pct >= 85 && amtTwd > 0) {
        if (level !== 'is-danger') level = 'is-warn';
        msgs.push('⚠️ 額度即將額滿（' + pct + '%，剩 $' + fmtHomeNum(Number(card.cap) - proj) + '）');
      } else if (origAmt > 0) {
        var extra = (homeTxCurrency === 'JPY')
          ? ('≈ NT$' + fmtHomeNum(amtTwd) + (isHomeDualJpyCard(card) ? ' · 日幣帳戶扣款' : '') + ' · ')
          : '';
        msgs.push(extra + '記完剩餘額度 $' + fmtHomeNum(Number(card.cap) - proj));
      }
    } else if (homeTxCurrency === 'JPY' && origAmt > 0) {
      msgs.push('≈ NT$' + fmtHomeNum(amtTwd) + (isHomeDualJpyCard(card) ? '（日幣帳戶扣款）' : ''));
    }

    if (!msgs.length) {
      homeTxHintEl.className = 'home-tx-hint is-hidden';
      homeTxHintEl.textContent = '';
    } else {
      homeTxHintEl.className = 'home-tx-hint' + (level ? (' ' + level) : '');
      homeTxHintEl.textContent = msgs.join(' ｜ ');
    }
  }

  function setHomeTxCurrency(curr) {
    homeTxCurrency = curr === 'JPY' ? 'JPY' : 'TWD';
    if (homeTxCurrBtn) {
      homeTxCurrBtn.textContent = homeTxCurrency === 'JPY' ? '¥' : 'NT$';
      homeTxCurrBtn.classList.toggle('is-jpy', homeTxCurrency === 'JPY');
    }
    updateHomeTxHint();
  }

  function submitHomeQuickTx() {
    var merchant = String((homeTxMerchantEl && homeTxMerchantEl.value) || '').trim() || '一般消費';
    var origAmt = Math.round(parseFloat((homeTxAmountEl && homeTxAmountEl.value) || '0') || 0);
    var cardName = String((homeTxCardEl && homeTxCardEl.value) || '').trim();
    if (!cardName || origAmt <= 0) {
      showToast('請輸入金額並選擇信用卡');
      if (homeTxAmountEl) homeTxAmountEl.focus();
      return;
    }
    var key = getCardAuthKey();
    if (!key) {
      showToast('請先在上方輸入通關密語或開啟一次「刷哪張」解鎖暗號');
      return;
    }

    var cache = readCardCache();
    var jpyRate = (cache && Number(cache.jpyRate)) || 4.8683;
    var amtTwd = homeTxCurrency === 'JPY' ? Math.round(origAmt / jpyRate) : origAmt;
    var cards = getHomeCardList();
    var cardObj = cards.find(function (c) { return c.name === cardName; });
    var payAccount = (homeTxCurrency === 'JPY' && isHomeDualJpyCard(cardObj)) ? '日幣帳戶' : '台幣帳戶';

    var dupes = findHomeDupes(merchant, homeTxCurrency, origAmt, amtTwd);
    if (dupes.length) {
      var d = dupes[0];
      var dAmt = d.currency === 'JPY' ? ('¥' + fmtHomeNum(d.origAmount)) : ('$' + fmtHomeNum(d.amountTwd));
      if (!window.confirm('⚠️ 本期已有相同項目與金額：\n' + d.date + '｜' + d.cardName + '｜' + d.merchant + ' ' + dAmt + '\n\n確定沒有重複輸入，仍要再記一筆嗎？')) {
        return;
      }
    }

    var now = new Date();
    var todayIso = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);

    if (homeTxSubmitBtn) {
      homeTxSubmitBtn.disabled = true;
      homeTxSubmitBtn.textContent = '同步中…';
    }

    fetch(CARD_GAS_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'add_tx',
        key: key,
        payload: {
          date: todayIso,
          cardName: cardName,
          merchant: merchant,
          currency: homeTxCurrency,
          origAmount: origAmt,
          amountTwd: amtTwd,
          payAccount: payAccount,
          note: '小愛主頁快記'
        }
      })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res && res.ok) {
        if (res.data) {
          try { localStorage.setItem(CARD_CACHE_KEY, JSON.stringify(res.data)); } catch (_) {}
        }
        // 更新記憶庫
        try {
          var mem = JSON.parse(localStorage.getItem(CARD_MEM_KEY) || '{}') || {};
          var mk = normKeySimple(merchant);
          if (mk && merchant !== '一般消費') {
            var prev = mem[mk] || {};
            mem[mk] = {
              merchant: merchant,
              cardName: cardName,
              currency: homeTxCurrency,
              origAmount: origAmt,
              payAccount: payAccount,
              note: '',
              lastDate: todayIso,
              count: (Number(prev.count) || 0) + 1
            };
            localStorage.setItem(CARD_MEM_KEY, JSON.stringify(mem));
          }
        } catch (_) {}

        var amtTxt = homeTxCurrency === 'JPY' ? ('¥' + fmtHomeNum(origAmt)) : ('$' + fmtHomeNum(amtTwd));
        var updatedCard = (res.data && Array.isArray(res.data.cards))
          ? res.data.cards.find(function (c) { return c.name === cardName; })
          : null;
        var isFull = Boolean(updatedCard && Number(updatedCard.cap) > 0 && Number(updatedCard.spent) >= Number(updatedCard.cap));

        if (homeTxMerchantEl) homeTxMerchantEl.value = '';
        if (homeTxAmountEl) homeTxAmountEl.value = '';
        renderHomeQuickTx(true);
        renderCachedBriefBadges();

        if (isFull) {
          showToast('🚨 已記帳！提醒：' + cardName + ' 回饋額度已滿！');
          speakBubble('記好囉！' + merchant + ' ' + amtTxt + ' 已寫入 ' + cardName + '，但這張卡本月回饋額度已經滿囉，下次記得換一張刷！', '額度提醒', 'wink', true);
        } else {
          var remTxt = (updatedCard && Number(updatedCard.cap) > 0) ? ('，這張卡還剩 $' + fmtHomeNum(updatedCard.remaining) + ' 額度') : '';
          showToast('✓ 已記帳並同步試算表：' + merchant + ' ' + amtTxt);
          speakBubble('記好囉～「' + merchant + '」' + amtTxt + ' 已記到 ' + cardName + remTxt + '✨', '快速記帳', 'joy', true);
        }
      } else {
        showToast((res && res.error) || '記帳失敗，請確認已登入刷卡暗號');
      }
    }).catch(function (err) {
      showToast('連線失敗：' + String(err && err.message ? err.message : err));
    }).finally(function () {
      if (homeTxSubmitBtn) {
        homeTxSubmitBtn.disabled = false;
        homeTxSubmitBtn.textContent = '✓ 記帳';
      }
    });
  }

  function bindEvents() {
    document.querySelectorAll('[data-hub-app]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-hub-app');
        if (id) switchApp(id);
      });
    });

    document.querySelectorAll('[data-jump-app]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-jump-app');
        var q = btn.getAttribute('data-jump-query') || '';
        if (id) switchApp(id, q ? { query: q, forceReload: true } : undefined);
      });
    });

    // Home Quick Bookkeeping events
    if (homeTxChipsEl) {
      homeTxChipsEl.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-home-mem-idx]');
        if (!chip) return;
        var idx = parseInt(chip.getAttribute('data-home-mem-idx'), 10);
        var m = homeTxMemList[idx];
        if (!m) return;
        if (homeTxMerchantEl) homeTxMerchantEl.value = m.merchant || '';
        if (homeTxAmountEl && m.origAmount > 0) homeTxAmountEl.value = String(m.origAmount);
        if (homeTxCardEl && m.cardName) {
          var cards = getHomeCardList();
          var hit = cards.find(function (c) { return c.name === m.cardName; });
          if (hit) homeTxCardEl.value = hit.name;
        }
        setHomeTxCurrency(m.currency || 'TWD');
      });
    }
    if (homeTxCurrBtn) {
      homeTxCurrBtn.addEventListener('click', function () {
        setHomeTxCurrency(homeTxCurrency === 'TWD' ? 'JPY' : 'TWD');
      });
    }
    if (homeTxMerchantEl) homeTxMerchantEl.addEventListener('input', updateHomeTxHint);
    if (homeTxAmountEl) {
      homeTxAmountEl.addEventListener('input', updateHomeTxHint);
      homeTxAmountEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') submitHomeQuickTx();
      });
    }
    if (homeTxCardEl) homeTxCardEl.addEventListener('change', updateHomeTxHint);
    if (homeTxSubmitBtn) homeTxSubmitBtn.addEventListener('click', submitHomeQuickTx);

    var reloadDesktop = document.getElementById('btn-reload-desktop');
    var reloadMobile = document.getElementById('btn-reload-mobile');
    if (reloadDesktop) reloadDesktop.addEventListener('click', reloadCurrentApp);
    if (reloadMobile) reloadMobile.addEventListener('click', reloadCurrentApp);

    var sceneDesktop = document.getElementById('btn-scene-toggle');
    var sceneMobile = document.getElementById('btn-scene-mobile');
    if (sceneDesktop) sceneDesktop.addEventListener('click', toggleScene);
    if (sceneMobile) sceneMobile.addEventListener('click', toggleScene);

    var collapseBtn = document.getElementById('btn-collapse-sidebar');
    if (collapseBtn) collapseBtn.addEventListener('click', toggleSidebar);

    if (syncBtnEl) {
      syncBtnEl.addEventListener('click', function () {
        syncCloudData(true);
      });
    }

    if (authSaveBtn && authInputEl) {
      var submitAuth = function () {
        var val = String(authInputEl.value || '').trim();
        if (!val) {
          showToast('請輸入通關密語');
          return;
        }
        writeLocal(BASE_AUTH_KEY, val);
        writeLocal(SHARED_AUTH_KEY, val);
        authInputEl.value = '';
        syncCloudData(true);
      };
      authSaveBtn.addEventListener('click', submitAuth);
      authInputEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') submitAuth();
      });
    }

    if (copyNoteBtn) {
      copyNoteBtn.addEventListener('click', function () {
        if (!latestQuickNoteText) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(latestQuickNoteText)
            .then(function () { showToast('📋 已複製雲端便籤'); })
            .catch(function () { showToast('⚠️ 無法存取剪貼簿'); });
        } else {
          showToast('📋 已選取便籤內容');
        }
      });
    }

    window.addEventListener('keydown', function (e) {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      var idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < APP_ORDER.length) {
        e.preventDefault();
        switchApp(APP_ORDER[idx]);
      }
    });

    // Live Gym Rest Timer state synced from gym/ iframe or localStorage
    var hubGymTimerEndMs = 0;
    var hubGymTimerLabel = '';
    var hubGymTimerInterval = null;

    function formatHubTimerMMSS(sec) {
      var s = Math.max(0, Math.ceil(sec));
      return ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2);
    }

    function updateHubGymTimerUI() {
      var sideDesc = document.querySelector('.hub-sidebar [data-hub-app="gym"] .hub-nav-desc');
      var badgeGym = document.getElementById('badge-gym');
      if (!hubGymTimerEndMs || hubGymTimerEndMs <= Date.now()) {
        if (hubGymTimerInterval) {
          clearInterval(hubGymTimerInterval);
          hubGymTimerInterval = null;
        }
        var wasRunning = hubGymTimerEndMs > 0;
        hubGymTimerEndMs = 0;
        if (sideDesc) sideDesc.textContent = '課表・器材・體重趨勢';
        renderCachedBriefBadges();
        if (wasRunning && currentApp === 'home') {
          speakBubble('🔔 組間休息時間到囉！深呼吸準備下一組，加油💪', '組間計時', 'joy', true);
        }
        return;
      }
      var rem = (hubGymTimerEndMs - Date.now()) / 1000;
      var txt = '⏱️ 休息 ' + formatHubTimerMMSS(rem) + (hubGymTimerLabel ? (' · ' + hubGymTimerLabel) : '');
      if (sideDesc) sideDesc.textContent = txt;
      if (badgeGym) badgeGym.textContent = txt;
    }

    function syncHubGymTimer(endAtMs, exerciseName, state) {
      if (state === 'stop' || state === 'done' || !endAtMs || endAtMs <= Date.now()) {
        if (hubGymTimerInterval) {
          clearInterval(hubGymTimerInterval);
          hubGymTimerInterval = null;
        }
        hubGymTimerEndMs = 0;
        hubGymTimerLabel = '';
        var sideDesc = document.querySelector('.hub-sidebar [data-hub-app="gym"] .hub-nav-desc');
        if (sideDesc) sideDesc.textContent = '課表・器材・體重趨勢';
        renderCachedBriefBadges();
        if (state === 'done') {
          showToast('🔔 組間休息結束！下一組準備開推 💪');
          if (currentApp === 'home') {
            speakBubble('🔔 組間休息時間到！下一組準備衝刺，小愛幫你加油💪', '組間計時', 'joy', true);
          }
        }
        return;
      }
      hubGymTimerEndMs = Number(endAtMs);
      hubGymTimerLabel = String(exerciseName || '').trim();
      updateHubGymTimerUI();
      if (hubGymTimerInterval) clearInterval(hubGymTimerInterval);
      hubGymTimerInterval = setInterval(updateHubGymTimerUI, 500);
    }

    // Restore any active gym timer from localStorage on Hub boot
    try {
      var savedGymTimer = JSON.parse(readLocal('gym_rest_timer_state_v1') || 'null');
      if (savedGymTimer && savedGymTimer.endAt > Date.now() + 1000) {
        syncHubGymTimer(savedGymTimer.endAt, savedGymTimer.exerciseName || '', 'start');
      }
    } catch (_) {}

    // Listen to child iframe messages (ready, cross-app navigation, live brief & action updates)
    window.addEventListener('message', function (e) {
      if (e.origin !== window.location.origin || !e.data || e.data.source !== 'xiaoai-web') return;
      var msg = e.data;
      if (msg.type === 'xiaoai:ready' && msg.appId && APP_MAP[msg.appId]) {
        loadedFlags[msg.appId] = true;
        setNavStates(currentApp);
        if (currentApp === msg.appId) {
          finishProgress();
          if (loaderEl) loaderEl.classList.add('is-hidden');
        }
        renderCachedBriefBadges();
        if (msg.appId === 'card') renderHomeQuickTx(true);
      } else if (msg.type === 'xiaoai:navigate' && msg.payload && APP_MAP[msg.payload.app]) {
        switchApp(msg.payload.app, {
          query: msg.payload.query || '',
          forceReload: Boolean(msg.payload.query)
        });
      } else if (msg.type === 'xiaoai:brief_updated') {
        renderCachedBriefBadges();
        renderHomeQuickTx(true);
      } else if (msg.type === 'xiaoai:action' && msg.payload && msg.payload.action === 'gym_rest_timer') {
        syncHubGymTimer(msg.payload.endAtMs, msg.payload.exerciseName, msg.payload.state);
      }
    });

    // React if Base/Card/Gym tab unlocked auth or updated data in same-origin localStorage
    window.addEventListener('storage', function (e) {
      if (!e || !e.key) return;
      if (e.key === BASE_AUTH_KEY || e.key === BASE_DATA_KEY || e.key === SHARED_BRIEF_KEY) {
        loadCachedHomeData();
      }
      if (e.key === CARD_CACHE_KEY || e.key === CARD_MEM_KEY) {
        renderHomeQuickTx(true);
      }
      if (e.key === 'gym_rest_timer_state_v1') {
        try {
          var parsed = e.newValue ? JSON.parse(e.newValue) : null;
          if (parsed && parsed.endAt > Date.now()) {
            syncHubGymTimer(parsed.endAt, parsed.exerciseName || '', 'start');
          } else {
            syncHubGymTimer(0, '', 'stop');
          }
        } catch (_) {}
      }
    });
  }

  /* ==================== Boot ==================== */
  syncSceneUI();
  syncVoiceButton();
  bindEvents();
  bindLive2DEvents();
  loadCachedHomeData();
  renderHomeQuickTx(false);

  var initialQuote = pickQuote();
  if (speechTextEl) speechTextEl.textContent = initialQuote.text;
  if (speechTagEl) speechTagEl.textContent = initialQuote.tag;

  requestAnimationFrame(runParallaxLoop);

  var init = getInitialLaunch();
  switchApp(init.appId, { query: init.query });

  if (getAuthKey()) {
    syncCloudData(false);
  }
})();

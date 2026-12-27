(function () {
  'use strict';

  const GAS_URL = window.FLIGHT_GAS_URL || '';
  const BASE_GAS_URL = 'https://script.google.com/macros/s/AKfycbxqlwaFt1KVRB_b6I-2oxIEiELHcAdsp5nD6C0AvgQR9P9Qo57KWj7PpBpP3-qP1_801A/exec';
  const CARD_GAS_URL = 'https://script.google.com/macros/s/AKfycbw6DYAh1HISq1WWhMVxX6pYoxYujH7F5vIYd6n4gMSrKMbNJ4vYsFQlYPdAN5kOdISh3w/exec';

  const KEY_APP = 'flight_app_key';
  const KEY_CACHE = 'flight_radar_cache_v5';
  const KEY_SETTINGS = 'flight_settings_v5';
  const KEY_RECENT = 'flight_recent_v5';
  const KEY_LIVE_FORM = 'flight_live_form_v5';
  const KEY_BASE_CACHE = 'xiaoai_secret_base_data_v2';
  const KEY_BASE_AUTH = 'xiaoai_secret_base_auth_v1';
  const KEY_MAP_REGIONS = 'xin_xiaoai_keikenchi_data_v4';
  const KEY_CARD_CACHE = 'card_picker_sheet_cache_v4';
  const KEY_CARD_FULL = 'card_picker_manual_full_v3';
  const KEY_CARD_AUTH = 'card_app_secret_key';

  const TWJP_PREF_AIRPORTS = {
    'jp-01': { code: 'CTS', pref: '北海道' }, 'jp-02': { code: 'AOJ', pref: '青森' },
    'jp-03': { code: 'HNA', pref: '岩手' },   'jp-04': { code: 'SDJ', pref: '宮城' },
    'jp-05': { code: 'AXT', pref: '秋田' },   'jp-06': { code: 'SDJ', pref: '山形' },
    'jp-07': { code: 'FKS', pref: '福島' },   'jp-08': { code: 'NRT', pref: '茨城' },
    'jp-09': { code: 'NRT', pref: '栃木' },   'jp-10': { code: 'HND', pref: '群馬' },
    'jp-11': { code: 'NRT', pref: '埼玉' },   'jp-12': { code: 'NRT', pref: '千葉' },
    'jp-13': { code: 'NRT', pref: '東京' },   'jp-14': { code: 'HND', pref: '神奈川' },
    'jp-15': { code: 'KIJ', pref: '新潟' },   'jp-16': { code: 'TOY', pref: '富山' },
    'jp-17': { code: 'KMQ', pref: '石川' },   'jp-18': { code: 'KMQ', pref: '福井' },
    'jp-19': { code: 'NRT', pref: '山梨' },   'jp-20': { code: 'NGO', pref: '長野' },
    'jp-21': { code: 'NGO', pref: '岐阜' },   'jp-22': { code: 'NGO', pref: '靜岡' },
    'jp-23': { code: 'NGO', pref: '愛知' },   'jp-24': { code: 'NGO', pref: '三重' },
    'jp-25': { code: 'KIX', pref: '滋賀' },   'jp-26': { code: 'KIX', pref: '京都' },
    'jp-27': { code: 'KIX', pref: '大阪' },   'jp-28': { code: 'UKB', pref: '兵庫' },
    'jp-29': { code: 'KIX', pref: '奈良' },   'jp-30': { code: 'KIX', pref: '和歌山' },
    'jp-31': { code: 'YGJ', pref: '鳥取' },   'jp-32': { code: 'YGJ', pref: '島根' },
    'jp-33': { code: 'OKJ', pref: '岡山' },   'jp-34': { code: 'HIJ', pref: '廣島' },
    'jp-35': { code: 'FUK', pref: '山口' },   'jp-36': { code: 'TAK', pref: '德島' },
    'jp-37': { code: 'TAK', pref: '香川' },   'jp-38': { code: 'MYJ', pref: '愛媛' },
    'jp-39': { code: 'KCZ', pref: '高知' },   'jp-40': { code: 'FUK', pref: '福岡' },
    'jp-41': { code: 'HSG', pref: '佐賀' },   'jp-42': { code: 'FUK', pref: '長崎' },
    'jp-43': { code: 'KMJ', pref: '熊本' },   'jp-44': { code: 'OIT', pref: '大分' },
    'jp-45': { code: 'KMI', pref: '宮崎' },   'jp-46': { code: 'KOJ', pref: '鹿兒島' },
    'jp-47': { code: 'OKA', pref: '沖繩' }
  };

  const TW_ORIGINS = [
    { code: 'TPE', name: '桃園機場', short: '桃園' },
    { code: 'RMQ', name: '台中清泉崗', short: '台中' },
    { code: 'TSA', name: '台北松山', short: '松山' },
    { code: 'KHH', name: '高雄小港', short: '高雄' }
  ];
  const TW_CODES = ['TPE', 'RMQ', 'TSA', 'KHH', 'TNN', 'HUN'];
  const RMQ_DIRECT_CODES = ['NRT', 'NGO', 'CTS', 'UKB', 'TAK', 'KMJ', 'OKA', 'SHI'];
  const LCC_RE = /tigerair|虎航|peach|樂桃|jetstar|捷星|scoot|酷航|airasia|亞航|vietjet|越捷|lion|獅航|zipair|spring|春秋|hk express|香港快運|jeju|濟州|t'way|德威|eastar|易斯達|cebu|宿霧|air busan|釜山航空|batik|峇迪/i;

  const FALLBACK_TARGETS = [
    { region: '關東', code: 'NRT', name: '東京成田', origins: '桃園、台中', targetRoundTrip: 8500, targetOneWay: 4500, enabled: true, cheapRange: '$7,800 ~ $9,800', flightTime: '約 3.2h' },
    { region: '關東', code: 'HND', name: '東京羽田', origins: '桃園、松山', targetRoundTrip: 11000, targetOneWay: 6000, enabled: true, cheapRange: '$9,800 ~ $12,500', flightTime: '約 3.0h' },
    { region: '沖繩', code: 'OKA', name: '沖繩那霸', origins: '桃園、台中', targetRoundTrip: 5500, targetOneWay: 2800, enabled: true, cheapRange: '$4,300 ~ $5,800', flightTime: '約 1.5h' },
    { region: '沖繩', code: 'SHI', name: '宮古島(下地島)', origins: '台中、松山', targetRoundTrip: 6500, targetOneWay: 3500, enabled: true, cheapRange: '$5,800 ~ $7,500', flightTime: '約 1.3h' },
    { region: '沖繩', code: 'ISG', name: '石垣島', origins: '桃園', targetRoundTrip: 6500, targetOneWay: 3500, enabled: false, cheapRange: '$5,800 ~ $7,500', flightTime: '約 1.0h' },
    { region: '關西', code: 'KIX', name: '大阪關西', origins: '桃園', targetRoundTrip: 8200, targetOneWay: 4300, enabled: true, cheapRange: '$7,200 ~ $9,000', flightTime: '約 2.5h' },
    { region: '關西', code: 'UKB', name: '神戶', origins: '桃園、台中', targetRoundTrip: 8500, targetOneWay: 4500, enabled: true, cheapRange: '$7,800 ~ $9,800', flightTime: '約 2.5h' },
    { region: '九州', code: 'FUK', name: '福岡', origins: '桃園', targetRoundTrip: 8000, targetOneWay: 4200, enabled: true, cheapRange: '$7,000 ~ $9,000', flightTime: '約 2.3h' },
    { region: '九州', code: 'KMJ', name: '熊本', origins: '桃園、台中', targetRoundTrip: 8000, targetOneWay: 4200, enabled: true, cheapRange: '$7,200 ~ $9,200', flightTime: '約 2.2h' },
    { region: '九州', code: 'KOJ', name: '鹿兒島', origins: '桃園', targetRoundTrip: 8500, targetOneWay: 4500, enabled: true, cheapRange: '$7,800 ~ $9,800', flightTime: '約 2.0h' },
    { region: '九州', code: 'HSG', name: '佐賀', origins: '桃園', targetRoundTrip: 7500, targetOneWay: 4000, enabled: false, cheapRange: '$6,500 ~ $8,500', flightTime: '約 2.3h' },
    { region: '九州', code: 'OIT', name: '大分', origins: '桃園', targetRoundTrip: 8000, targetOneWay: 4200, enabled: false, cheapRange: '$7,200 ~ $9,200', flightTime: '約 2.3h' },
    { region: '九州', code: 'KMI', name: '宮崎', origins: '桃園', targetRoundTrip: 8000, targetOneWay: 4200, enabled: false, cheapRange: '$7,200 ~ $9,200', flightTime: '約 2.1h' },
    { region: '九州', code: 'KKJ', name: '北九州', origins: '松山', targetRoundTrip: 8500, targetOneWay: 4500, enabled: false, cheapRange: '$7,800 ~ $9,800', flightTime: '約 2.3h' },
    { region: '中部', code: 'NGO', name: '名古屋', origins: '桃園、台中', targetRoundTrip: 7500, targetOneWay: 4000, enabled: true, cheapRange: '$6,800 ~ $8,800', flightTime: '約 2.7h' },
    { region: '中部', code: 'KMQ', name: '小松', origins: '桃園、松山', targetRoundTrip: 9000, targetOneWay: 4800, enabled: false, cheapRange: '$8,200 ~ $10,500', flightTime: '約 2.8h' },
    { region: '中部', code: 'TOY', name: '富山', origins: '松山', targetRoundTrip: 9500, targetOneWay: 5000, enabled: false, cheapRange: '$8,800 ~ $11,000', flightTime: '約 2.8h' },
    { region: '中部', code: 'KIJ', name: '新潟', origins: '桃園', targetRoundTrip: 9000, targetOneWay: 4800, enabled: false, cheapRange: '$8,200 ~ $10,500', flightTime: '約 3.3h' },
    { region: '北海道', code: 'CTS', name: '札幌新千歲', origins: '桃園、台中', targetRoundTrip: 11000, targetOneWay: 6000, enabled: true, cheapRange: '$9,500 ~ $12,500', flightTime: '約 3.8h' },
    { region: '北海道', code: 'HKD', name: '函館', origins: '桃園', targetRoundTrip: 10500, targetOneWay: 5500, enabled: false, cheapRange: '$9,200 ~ $12,000', flightTime: '約 3.7h' },
    { region: '東北', code: 'SDJ', name: '仙台', origins: '桃園', targetRoundTrip: 9000, targetOneWay: 4800, enabled: true, cheapRange: '$8,200 ~ $10,500', flightTime: '約 3.5h' },
    { region: '東北', code: 'AOJ', name: '青森', origins: '桃園', targetRoundTrip: 10500, targetOneWay: 5500, enabled: false, cheapRange: '$9,500 ~ $12,000', flightTime: '約 3.7h' },
    { region: '東北', code: 'AXT', name: '秋田', origins: '桃園', targetRoundTrip: 9500, targetOneWay: 5000, enabled: false, cheapRange: '$8,500 ~ $11,000', flightTime: '約 3.6h' },
    { region: '東北', code: 'HNA', name: '花卷', origins: '桃園', targetRoundTrip: 9500, targetOneWay: 5000, enabled: false, cheapRange: '$8,500 ~ $11,000', flightTime: '約 3.6h' },
    { region: '東北', code: 'FKS', name: '福島', origins: '桃園', targetRoundTrip: 9500, targetOneWay: 5000, enabled: false, cheapRange: '$8,500 ~ $11,000', flightTime: '約 3.4h' },
    { region: '四國', code: 'TAK', name: '高松', origins: '桃園、台中', targetRoundTrip: 8500, targetOneWay: 4500, enabled: true, cheapRange: '$7,500 ~ $9,500', flightTime: '約 2.5h' },
    { region: '四國', code: 'MYJ', name: '愛媛松山', origins: '松山', targetRoundTrip: 10000, targetOneWay: 5200, enabled: false, cheapRange: '$9,000 ~ $11,500', flightTime: '約 2.5h' },
    { region: '四國', code: 'KCZ', name: '高知', origins: '桃園', targetRoundTrip: 9000, targetOneWay: 4800, enabled: false, cheapRange: '$8,000 ~ $10,000', flightTime: '約 2.5h' },
    { region: '中國地方', code: 'OKJ', name: '岡山', origins: '桃園', targetRoundTrip: 7000, targetOneWay: 3000, enabled: true, cheapRange: '$7,000 ~ $9,000', flightTime: '約 2.5h' },
    { region: '中國地方', code: 'HIJ', name: '廣島', origins: '桃園', targetRoundTrip: 9000, targetOneWay: 4800, enabled: false, cheapRange: '$8,200 ~ $10,500', flightTime: '約 2.4h' },
    { region: '中國地方', code: 'YGJ', name: '米子', origins: '桃園', targetRoundTrip: 8500, targetOneWay: 4500, enabled: false, cheapRange: '$7,800 ~ $9,800', flightTime: '約 2.6h' }
  ];

  const BUILTIN_HOLIDAYS = [
    { name: '2026 行憲紀念日連假', start: '2026-12-25', end: '2026-12-27', days: '3 天', tag: '台灣連假', tip: '週五至週日 3 天連假，年末東京／大阪短天數偏高，週四前出發較省。' },
    { name: '日本年末年始旺季', start: '2026-12-28', end: '2027-01-04', days: '8 天', tag: '日本旺季', tip: '日本新年返鄉與跨年檔期，飯店與國內線雙漲，建議 1/4 後再出發。' },
    { name: '日本黃金週', start: '2027-04-29', end: '2027-05-05', days: '7 天', tag: '日本旺季', tip: '昭和之日～兒童節日本大型連休，觀光景點擁擠且機票住宿偏貴，建議避開。' },
    { name: '端午節', start: '2027-06-09', end: '2027-06-09', days: '1 天 (週三)', tag: '台灣連假', tip: '請 6/10～6/11 兩天可連休 5 天 (6/9～6/13)，梅雨季票價相對便宜。' },
    { name: '日本盂蘭盆節', start: '2027-08-13', end: '2027-08-16', days: '4 天', tag: '日本旺季', tip: '日本夏季返鄉高峰＋台灣暑假，沖繩與北海道機票為全年次高點。' },
    { name: '中秋節', start: '2027-09-15', end: '2027-09-15', days: '1 天 (週三)', tag: '台灣連假', tip: '請 9/16～9/17 兩天可連休 5 天 (9/15～9/19)，暑假後淡季好時機。' }
  ];

  const AIRLINE_LINKS = [
    { name: '台灣虎航', url: 'https://www.tigerairtw.com/zh-tw' },
    { name: '樂桃航空', url: 'https://www.flypeach.com/tw' },
    { name: '捷星航空', url: 'https://www.jetstar.com/tw/zh/home' },
    { name: '酷航 Scoot', url: 'https://www.flyscoot.com/zhtw' },
    { name: '星宇航空', url: 'https://www.starlux-airlines.com/zh-TW' },
    { name: '中華航空', url: 'https://www.china-airlines.com/tw/zh' },
    { name: '長榮航空', url: 'https://www.evaair.com/zh-tw/index.html' }
  ];

  const DEFAULT_SETTINGS = {
    cardRate: 6,
    cardName: '',
    bagMode: 'both',
    bagFeeLeg: 1100,
    includeTransfer: false,
    transferFeeRt: 1400,
    theme: 'auto'
  };

  const state = {
    tab: 'radar',
    manageSub: 'targets', // 'targets' | 'holidays'
    data: { watchlist: [], targets: [], snapshots: [], holidays: [], meta: null, syncedAt: '' },
    legacyBackend: false,
    legacyBannerDismissed: false,
    loading: false,
    settings: loadSettings(),
    recent: loadJson(KEY_RECENT, []),
    liveForm: loadLiveForm(),
    liveResult: null,
    liveSearching: false,
    watchPairIdx: {},
    watchOpen: {},     // { [idx]: 'backfill' | 'edit' | null }
    watchLive: {},     // { [idx]: { loading, res, error } }
    watchNewOpen: false,
    filterOpen: false,
    filters: {
      trip: 'all',
      origin: 'all',
      month: 'all',
      region: 'all',
      dest: 'all',
      carrier: 'all',
      belowOnly: false,
      wishOnly: false,
      showExpired: false,
      sort: 'net'
    },
    snapLimit: 30,
    holidayFilter: 'all',
    targetQuery: '',
    targetMode: 'enabled', // 'enabled' | 'rmq' | 'all'
    targetRegion: 'all',
    targetDraft: {},   // { [code]: { rt, ow, enabled } }
    targetSaving: false,
    cardSyncing: false,
    engineTestResult: null,
    serpAccountInfo: null
  };

  /* ==================== 工具函式 ==================== */

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed != null ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function loadSettings() {
    const s = Object.assign({}, DEFAULT_SETTINGS, loadJson(KEY_SETTINGS, {}));
    s.cardRate = Math.max(0, Math.min(30, Number(s.cardRate) || 0));
    s.bagFeeLeg = Math.max(0, Math.round(Number(s.bagFeeLeg) || 0));
    s.transferFeeRt = Math.max(0, Math.round(Number(s.transferFeeRt) || 0));
    if (['both', 'out', 'ret', 'none'].indexOf(s.bagMode) < 0) s.bagMode = 'both';
    if (['auto', 'light', 'dark'].indexOf(s.theme) < 0) s.theme = 'auto';
    return s;
  }

  function todayStr() {
    const now = new Date();
    return fmtDateObj(now);
  }

  function fmtDateObj(d) {
    const y = d.getFullYear();
    const m = ('0' + (d.getMonth() + 1)).slice(-2);
    const day = ('0' + d.getDate()).slice(-2);
    return y + '-' + m + '-' + day;
  }

  function parseDateIso(s) {
    const m = String(s || '').trim().match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (!m) return '';
    return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  }

  function addDays(iso, delta) {
    const clean = parseDateIso(iso) || todayStr();
    const parts = clean.split('-').map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + delta));
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
  }

  function daysBetween(a, b) {
    const ca = parseDateIso(a);
    const cb = parseDateIso(b);
    if (!ca || !cb) return 0;
    const ta = new Date(ca + 'T00:00:00Z').getTime();
    const tb = new Date(cb + 'T00:00:00Z').getTime();
    return Math.round((tb - ta) / 86400000);
  }

  function shortDate(iso) {
    const c = parseDateIso(iso);
    if (!c) return iso || '';
    const p = c.split('-');
    return Number(p[1]) + '/' + Number(p[2]);
  }

  function weekdayLabel(iso) {
    const c = parseDateIso(iso);
    if (!c) return '';
    const d = new Date(c + 'T00:00:00Z');
    return ['日', '一', '二', '三', '四', '五', '六'][d.getUTCDay()];
  }

  function fmtMoney(n) {
    return '$' + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function fmtMinutes(mins) {
    const m = Math.round(Number(mins) || 0);
    if (m <= 0) return '';
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return h ? (h + 'h' + (rem ? ' ' + rem + 'm' : '')) : (rem + 'm');
  }

  function parseCheckedTs(s) {
    const m = String(s || '').trim().match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/);
    if (!m) return 0;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0));
  }

  function getKey() {
    try {
      return String(window.localStorage.getItem(KEY_APP) || '').trim();
    } catch (_) {
      return '';
    }
  }

  function setKey(k) {
    try {
      if (k) window.localStorage.setItem(KEY_APP, String(k).trim());
      else window.localStorage.removeItem(KEY_APP);
    } catch (_) {}
  }

  function loadLiveForm() {
    const t = todayStr();
    const defDep = addDays(t, 30);
    const defRet = addDays(defDep, 7);
    const saved = loadJson(KEY_LIVE_FORM, null) || {};
    const dep = (saved.dep && parseDateIso(saved.dep) >= t) ? parseDateIso(saved.dep) : defDep;
    let ret = (saved.ret && parseDateIso(saved.ret) >= dep) ? parseDateIso(saved.ret) : addDays(dep, 7);
    if (!ret || ret < dep) ret = defRet;
    return {
      mode: ['openjaw', 'roundtrip', 'oneway'].indexOf(saved.mode) >= 0 ? saved.mode : 'openjaw',
      o1: String(saved.o1 || 'TPE').toUpperCase(),
      d1: String(saved.d1 || 'FUK').toUpperCase(),
      dep: dep,
      d2: String(saved.d2 || 'OKJ').toUpperCase(),
      o2: String(saved.o2 || 'TPE').toUpperCase(),
      ret: ret,
      nonstop: saved.nonstop !== false,
      engine: ['auto', 'serpapi', 'gemini'].indexOf(saved.engine) >= 0 ? saved.engine : 'auto'
    };
  }

  function saveLiveForm() {
    saveJson(KEY_LIVE_FORM, state.liveForm);
  }

  function applyTheme(forceScene) {
    const th = state.settings.theme || 'auto';
    const embed = window.XiaoaiEmbed;
    const isEmbedded = Boolean(embed && embed.isEmbedded);
    if (isEmbedded && (forceScene || th === 'auto')) {
      const sceneTheme = embed.scene === 'sunset' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', sceneTheme);
      return;
    }
    if (th === 'auto') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', th);
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = String(msg || '');
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('show');
    }, 2800);
  }

  /* ==================== 跨模組連動（刷哪張 / 台日地圖 / 秘密基地） ==================== */

  function openSuiteApp(appId, query) {
    if (window.XiaoaiEmbed && typeof window.XiaoaiEmbed.openApp === 'function') {
      window.XiaoaiEmbed.openApp(appId, query || '');
      return;
    }
    const qs = query ? ('?' + String(query).replace(/^\?/, '')) : '';
    window.location.href = '../' + encodeURIComponent(appId) + '/' + qs;
  }

  function normCardKey(name) {
    return String(name || '').replace(/[\s()（）【】·\-_]/g, '').toLowerCase();
  }

  function shortenCardName(name) {
    return String(name || '')
      .replace(/聯名卡$/, '卡')
      .replace(/雙幣卡$/, '雙幣')
      .replace(/現金回饋/, '')
      .replace(/\s*\(UP選\)/i, ' UP')
      .trim();
  }

  function extractKeywordRate(keywords, regex) {
    const parts = String(keywords || '').split(/[,，、\n]/);
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i].trim();
      if (!seg) continue;
      const m = seg.match(/^(.+?)@(\d+(?:\.\d+)?)$/);
      if (m && regex.test(m[1])) return Number(m[2]);
    }
    return 0;
  }

  function getManualFullCards() {
    const raw = loadJson(KEY_CARD_FULL, null);
    if (!raw || !Array.isArray(raw.cards)) return {};
    const curMonth = todayStr().slice(0, 7);
    if (raw.month && raw.month !== curMonth) return {};
    const map = {};
    raw.cards.forEach(function (k) { map[normCardKey(k)] = true; });
    return map;
  }

  function getSyncedCardOptions() {
    const cache = loadJson(KEY_CARD_CACHE, null);
    const fullMap = getManualFullCards();
    const fallback = [
      { name: '永豐日圓幣倍卡', shortName: '幣倍卡', rate: 6, remaining: null, isFull: false, hint: '預設 6%', priority: 10 },
      { name: '玉山Unicard (UP選)', shortName: 'Unicard淨', rate: 3, remaining: null, isFull: false, hint: '預設淨 3%', priority: 9 }
    ];
    if (!cache || (!Array.isArray(cache.cards) && !Array.isArray(cache.japanCards))) {
      return { synced: false, updatedAt: '', items: fallback };
    }

    const byKey = {};
    const order = [];
    const jpList = Array.isArray(cache.japanCards) ? cache.japanCards : [];
    const allList = Array.isArray(cache.cards) ? cache.cards : [];

    // 1. 先建 cards 主表查詢（含剩餘額度、關鍵字專屬回饋率）
    const cardMetaByKey = {};
    allList.forEach(function (c) {
      if (!c || !c.name) return;
      const st = String(c.cardState || '');
      if (/停用|已剪|剪卡/.test(st)) return;
      cardMetaByKey[normCardKey(c.name)] = c;
    });

    function upsert(entry) {
      const k = normCardKey(entry.name);
      if (!k || !(entry.rate > 0)) return;
      if (byKey[k]) {
        if (entry.priority > byKey[k].priority) byKey[k].priority = entry.priority;
        if (entry.remaining != null && byKey[k].remaining == null) byKey[k].remaining = entry.remaining;
        if (entry.isFull) byKey[k].isFull = true;
        return;
      }
      byKey[k] = entry;
      order.push(k);
    }

    // 2. 從主表抓有機票／海外／日本／網購屬性的卡
    allList.forEach(function (c) {
      if (!c || !c.name) return;
      const st = String(c.cardState || '');
      if (/停用|已剪|評估剪卡/.test(st)) return;
      const hay = [c.name, c.channels, c.keywords, c.notes, c.fallbackRole].join(' ');
      const isFlight = /機票|航空|海外旅遊|日本網購|海外消費|雙幣/.test(hay);
      const isOnline = /網購|日本/.test(hay);
      if (!isFlight && !isOnline) return;

      const kwFlight = extractKeywordRate(c.keywords, /機票|海外旅遊|日本網購|海外/);
      const kwOnline = extractKeywordRate(c.keywords, /網購|日本/);
      let rate = kwFlight || kwOnline || Number(c.rateNum) || 0;
      // 玉山 Unicard / 熊本熊等若無明確機票@率且屬於海外交易，優先採用淨回饋
      const jpMatch = jpList.find(function (j) {
        return normCardKey(j.name).indexOf(normCardKey(c.name)) >= 0 || normCardKey(c.name).indexOf(normCardKey(j.name)) >= 0;
      });
      if (!kwFlight && jpMatch && Number(jpMatch.netRate) > 0) {
        rate = Number(jpMatch.netRate);
      } else if (!kwFlight && /海外/.test(hay) && rate >= 3 && /Unicard/i.test(c.name)) {
        rate = Math.max(0, Number((rate - 1.5).toFixed(1)));
      }
      const rem = (c.remaining != null && isFinite(Number(c.remaining))) ? Number(c.remaining) : null;
      const isFull = Boolean(fullMap[normCardKey(c.name)] || /已滿|已達上限/.test(String(c.quotaStatus || '')) || (rem !== null && rem <= 0));
      upsert({
        name: c.name,
        shortName: shortenCardName(c.name),
        rate: Number(Number(rate).toFixed(1)),
        remaining: rem,
        isFull: isFull,
        hint: rem !== null ? (isFull ? '本月已滿' : ('餘 ' + fmtMoney(rem))) : (c.rateText || ''),
        priority: (kwFlight > 0 ? 30 : (isFlight ? 20 : 10)) - (isFull ? 15 : 0)
      });
    });

    // 3. 補上日本旅日排行卡（japanCards）
    jpList.forEach(function (j, idx) {
      if (!j || !j.name) return;
      const st = String(j.cardState || '');
      if (/停用|已剪/.test(st)) return;
      const baseMeta = Object.keys(cardMetaByKey).map(function (k) { return cardMetaByKey[k]; }).find(function (c) {
        return normCardKey(j.name).indexOf(normCardKey(c.name)) >= 0 || normCardKey(c.name).indexOf(normCardKey(j.name)) >= 0;
      });
      const rate = Number(j.netRate) || 0;
      if (rate <= 0) return;
      const rem = baseMeta && baseMeta.remaining != null ? Number(baseMeta.remaining) : null;
      const isFull = Boolean(fullMap[normCardKey(j.name)] || (baseMeta && (fullMap[normCardKey(baseMeta.name)] || /已滿|已達上限/.test(String(baseMeta.quotaStatus || '')) || (rem !== null && rem <= 0))));
      const isFlightScene = /機票|日航|飯店|日本網購/.test(String(j.scenes || '') + ' ' + String(j.desc || ''));
      upsert({
        name: baseMeta ? baseMeta.name : j.name,
        shortName: shortenCardName(baseMeta ? baseMeta.name : j.name),
        rate: Number(rate.toFixed(1)),
        remaining: rem,
        isFull: isFull,
        hint: rem !== null ? (isFull ? '本月已滿' : ('餘 ' + fmtMoney(rem))) : (j.netText || j.rateText || ''),
        priority: (isFlightScene ? 25 : (15 - Math.min(idx, 10))) - (isFull ? 15 : 0)
      });
    });

    const items = order.map(function (k) { return byKey[k]; }).sort(function (a, b) {
      if (a.isFull !== b.isFull) return a.isFull ? 1 : -1;
      if (b.priority !== a.priority) return b.priority - a.priority;
      return b.rate - a.rate;
    });

    return {
      synced: items.length > 0,
      updatedAt: cache.syncedAt || cache.sheetUpdatedAt || '',
      items: items.length ? items : fallback
    };
  }

  async function syncCardsFromCardApp() {
    if (state.cardSyncing) return;
    const key = String(window.localStorage.getItem(KEY_CARD_AUTH) || '').trim()
      || getKey()
      || (window.XiaoaiEmbed && window.XiaoaiEmbed.auth ? window.XiaoaiEmbed.auth.getCandidate() : '');
    if (!key) {
      showToast('請先到「刷哪張」解鎖或同步一次卡片資料');
      return;
    }
    state.cardSyncing = true;
    renderSettingsBody();
    try {
      const url = CARD_GAS_URL + '?action=data&key=' + encodeURIComponent(key) + '&t=' + Date.now();
      const resp = await fetch(url, { method: 'GET', redirect: 'follow' });
      const parsed = await parseResponseSafe(resp);
      const data = parsed.isJson ? parsed.data : null;
      if (data && Array.isArray(data.cards) && data.cards.length) {
        saveJson(KEY_CARD_CACHE, data);
        showToast('💳 已從「刷哪張」同步 ' + data.cards.length + ' 張卡片！');
      } else {
        showToast((data && data.error) || '無法從「刷哪張」讀取卡片，請先開啟刷哪張同步一次');
      }
    } catch (_) {
      showToast('同步刷哪張失敗，請稍後再試');
    } finally {
      state.cardSyncing = false;
      renderSettingsBody();
      renderCurrentTab();
    }
  }

  function getMapWishDestinations() {
    const regions = loadJson(KEY_MAP_REGIONS, null);
    if (!regions || typeof regions !== 'object') return { codes: [], items: [] };
    const byAirport = {};
    const order = [];
    Object.keys(regions).forEach(function (prefCode) {
      const rec = regions[prefCode];
      if (!rec || !rec.wish) return;
      const ap = TWJP_PREF_AIRPORTS[String(prefCode).toLowerCase()];
      if (!ap || !ap.code) return;
      if (!byAirport[ap.code]) {
        byAirport[ap.code] = {
          code: ap.code,
          airportName: getAirportName(ap.code),
          prefs: []
        };
        order.push(ap.code);
      }
      if (byAirport[ap.code].prefs.indexOf(ap.pref) < 0) {
        byAirport[ap.code].prefs.push(ap.pref);
      }
    });
    return {
      codes: order,
      items: order.map(function (c) { return byAirport[c]; })
    };
  }

  async function saveItemToBase(sheet, payload) {
    const today = todayStr();
    let localBase = loadJson(KEY_BASE_CACHE, null);
    if (!localBase || typeof localBase !== 'object') localBase = {};
    let obj = null;
    let isUpdate = false;

    if (sheet === 'Countdowns') {
      const title = String(payload.title || '').trim();
      const targetDate = parseDateIso(payload.target_date);
      if (!title || !targetDate) {
        showToast('缺少日期或標題，無法建立倒數');
        return false;
      }
      if (!Array.isArray(localBase.Countdowns)) localBase.Countdowns = [];
      const dup = localBase.Countdowns.find(function (c) {
        return String(c.title || '').trim().toLowerCase() === title.toLowerCase()
          && String(c.target_date || '').trim().slice(0, 10) === targetDate.slice(0, 10);
      });
      if (dup) {
        dup.note = payload.note || dup.note || '';
        dup.icon = payload.icon || dup.icon || '✈️';
        obj = dup;
        isUpdate = true;
      } else {
        obj = {
          id: 'cd_' + Date.now() + '_' + Math.floor(Math.random() * 999),
          title: title,
          target_date: targetDate,
          icon: payload.icon || '✈️',
          note: String(payload.note || '')
        };
        localBase.Countdowns.push(obj);
      }
      saveJson(KEY_BASE_CACHE, localBase);
    } else if (sheet === 'QuickNotes') {
      const content = String(payload.content || '').trim();
      if (!content) return false;
      if (!Array.isArray(localBase.QuickNotes)) localBase.QuickNotes = [];
      obj = {
        id: 'note_' + Date.now() + '_' + Math.floor(Math.random() * 999),
        title: String(payload.title || '機票雷達筆記').trim(),
        content: content,
        pinned: false,
        updated_at: today
      };
      localBase.QuickNotes.unshift(obj);
      saveJson(KEY_BASE_CACHE, localBase);
    } else {
      return false;
    }

    // 同步寫入基地 GAS（共用暗號免重輸）
    const baseKey = String(window.localStorage.getItem(KEY_BASE_AUTH) || '').trim()
      || getKey()
      || (window.XiaoaiEmbed && window.XiaoaiEmbed.auth ? window.XiaoaiEmbed.auth.getCandidate() : '');
    let cloudOk = false;
    if (baseKey) {
      try {
        const body = isUpdate
          ? { key: baseKey, action: 'update', sheet: sheet, id: obj.id, data: obj }
          : { key: baseKey, action: 'add', sheet: sheet, data: obj };
        const resp = await fetch(BASE_GAS_URL, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(body)
        });
        const parsed = await parseResponseSafe(resp);
        cloudOk = Boolean(parsed.isJson && parsed.data && (parsed.data.ok || parsed.data.status === 'success'));
      } catch (_) {}
    }

    if (window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
      window.XiaoaiEmbed.emitAction(sheet === 'Countdowns' ? 'countdown_added' : 'note_saved', {
        title: obj.title,
        mood: 'happy',
        affectionDelta: 1
      });
    }

    if (sheet === 'Countdowns') {
      showToast((isUpdate ? '📅 已更新基地倒數：' : '📅 已加入基地倒數：') + obj.title + (cloudOk ? '（已同步雲端）' : '（已存本機）'));
    } else {
      showToast('📌 已存到基地便籤' + (cloudOk ? '（已同步雲端）' : '（已存本機）'));
    }
    return true;
  }

  /* ==================== 資料正規化 ==================== */

  function getTargetsList() {
    return (state.data.targets && state.data.targets.length) ? state.data.targets : FALLBACK_TARGETS;
  }

  function getTargetMap() {
    const map = {};
    getTargetsList().forEach(function (t) { map[t.code] = t; });
    return map;
  }

  function getAirportName(code) {
    const c = String(code || '').toUpperCase();
    const tw = TW_ORIGINS.find(function (x) { return x.code === c; });
    if (tw) return tw.short;
    const t = getTargetMap()[c];
    return t ? t.name : c;
  }

  function normalizeData(raw) {
    const r = raw || {};
    const watchlist = Array.isArray(r.watchlist) ? r.watchlist.map(function (w) {
      return Object.assign({}, w, {
        targetMonth: String(w.targetMonth || '').slice(0, 7)
      });
    }) : [];
    const targets = Array.isArray(r.targets) ? r.targets : [];
    const snapshots = Array.isArray(r.snapshots) ? r.snapshots.map(function (s) {
      const carrier = s.carrierType || (LCC_RE.test(s.airline || '') ? '廉航' : '傳航');
      return Object.assign({}, s, {
        origin: String(s.origin || '').toUpperCase(),
        dest: String(s.dest || '').toUpperCase(),
        depDate: parseDateIso(s.depDate),
        retDate: parseDateIso(s.retDate),
        carrierType: carrier
      });
    }) : [];
    const holidays = Array.isArray(r.holidays) ? r.holidays.map(function (h) {
      const explicitRange = h.range || h.dateRange || h.period || h.dates || h.rangeText || '';
      const scanText = explicitRange || Object.keys(h).map(function (k) { return typeof h[k] === 'string' ? h[k] : ''; }).join(' ');
      const ds = String(scanText).match(/\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}/g) || [];
      return Object.assign({}, h, {
        name: h.name || h.title || h.holiday || '',
        range: String(explicitRange || '').trim(),
        start: h.start ? parseDateIso(h.start) : (ds[0] ? parseDateIso(ds[0]) : ''),
        end: h.end ? parseDateIso(h.end) : (ds[1] ? parseDateIso(ds[1]) : (ds[0] ? parseDateIso(ds[0]) : ''))
      });
    }) : [];
    return {
      watchlist: watchlist,
      targets: targets,
      snapshots: snapshots,
      holidays: holidays,
      meta: r.meta || null,
      syncedAt: r.syncedAt || r.updatedAt || todayStr()
    };
  }

  /* ==================== 實付成本模型 ==================== */

  function calcNetCost(opts) {
    const fare = Math.round(Number(opts.fare) || 0);
    if (fare <= 0) return { fare: 0, bag: 0, cashback: 0, transfer: 0, net: 0 };
    const cfg = state.settings;
    const isOneWay = opts.tripType === '單程';
    const isLcc = opts.carrierType === '廉航' || (opts.carrierType == null && LCC_RE.test(opts.airline || ''));

    let bag = 0;
    if (isLcc) {
      if (isOneWay) {
        bag = cfg.bagMode === 'none' ? 0 : cfg.bagFeeLeg;
      } else {
        if (cfg.bagMode === 'both') bag = cfg.bagFeeLeg * 2;
        else if (cfg.bagMode === 'out' || cfg.bagMode === 'ret') bag = cfg.bagFeeLeg;
      }
    }

    const subtotal = fare + bag;
    const cashback = Math.round(subtotal * (cfg.cardRate / 100));

    let transfer = 0;
    if (cfg.includeTransfer && cfg.transferFeeRt > 0) {
      const o1 = String(opts.origin1 || '').toUpperCase();
      const o2 = String(opts.origin2 || o1).toUpperCase();
      const half = Math.round(cfg.transferFeeRt / 2);
      if (isOneWay) {
        if (o1 && o1 !== 'RMQ') transfer = half;
      } else {
        if (o1 && o1 !== 'RMQ') transfer += half;
        if (o2 && o2 !== 'RMQ') transfer += half;
      }
    }

    return {
      fare: fare,
      bag: bag,
      cashback: cashback,
      transfer: transfer,
      net: Math.max(0, subtotal - cashback + transfer)
    };
  }

  function costModelSummary() {
    const c = state.settings;
    const cardLabel = c.cardName
      ? (shortenCardName(c.cardName) + ' ' + c.cardRate + '%')
      : ('刷卡 ' + c.cardRate + '%');
    const bagText = c.bagMode === 'none' ? '無行李'
      : c.bagMode === 'both' ? ('行李 +' + fmtMoney(c.bagFeeLeg * 2))
      : ('單段行李 +' + fmtMoney(c.bagFeeLeg));
    const txText = c.includeTransfer ? (' · 交通 +' + fmtMoney(c.transferFeeRt)) : '';
    return cardLabel + ' · ' + bagText + txText;
  }

  /* ==================== 連假與旺季指南 ==================== */

  function getAllHolidays() {
    const sheet = state.data.holidays || [];
    const list = sheet.map(function (h) {
      const isPeak = /黃金週|盂蘭盆|暑假|年末年始/.test((h.name || '') + (h.days || ''));
      const isSummer = /暑假/.test(h.name || '');
      return {
        name: h.name,
        start: h.start,
        end: h.end,
        range: h.range || (h.start ? (h.start.replace(/-/g, '/') + (h.end && h.end !== h.start ? ' ～ ' + h.end.replace(/-/g, '/') : '')) : ''),
        days: h.days || '',
        tag: isSummer ? '暑假' : (isPeak ? '日本旺季' : '台灣連假'),
        tip: h.tip || '',
        fromSheet: true
      };
    });

    BUILTIN_HOLIDAYS.forEach(function (b) {
      const nearStart = addDays(b.start, -5);
      const nearEnd = addDays(b.end || b.start, 5);
      const match = list.find(function (x) {
        if (!x.start || !b.start) return false;
        const xEnd = x.end || x.start;
        if (x.start > nearEnd || xEnd < nearStart) return false;
        const nameKey = b.name.replace(/2026 |日本|連假|旺季/g, '');
        return x.name.indexOf(nameKey) >= 0 || (x.start === b.start && xEnd === (b.end || b.start));
      });
      if (match) {
        let widened = false;
        if (b.start && (!match.start || b.start < match.start)) { match.start = b.start; widened = true; }
        if (b.end && (!match.end || b.end > match.end)) { match.end = b.end; widened = true; }
        if (widened && match.start) {
          match.range = match.start.replace(/-/g, '/') + (match.end && match.end !== match.start ? ' ～ ' + match.end.replace(/-/g, '/') : '');
        }
      } else {
        list.push({
          name: b.name,
          start: b.start,
          end: b.end,
          range: b.start.replace(/-/g, '/') + (b.end !== b.start ? ' ～ ' + b.end.replace(/-/g, '/') : ''),
          days: b.days,
          tag: b.tag,
          tip: b.tip,
          fromSheet: false
        });
      }
    });

    list.sort(function (a, b) {
      return (a.start || '9999').localeCompare(b.start || '9999');
    });
    return list;
  }

  function findOverlappingHolidays(dep, ret) {
    const d1 = parseDateIso(dep);
    if (!d1) return [];
    const d2 = parseDateIso(ret) || d1;
    const s = d1 <= d2 ? d1 : d2;
    const e = d2 >= d1 ? d2 : d1;
    return getAllHolidays().filter(function (h) {
      if (!h.start) return false;
      const hs = h.start;
      const he = h.end || h.start;
      return s <= he && e >= hs;
    });
  }

  /* ==================== 外部查票連結 ==================== */

  function buildExternalUrls(q) {
    const mode = q.mode || 'roundtrip';
    const o1 = String(q.o1 || 'TPE').toUpperCase();
    const d1 = String(q.d1 || 'NRT').toUpperCase();
    const dep = parseDateIso(q.dep);
    const d2 = String(q.d2 || d1).toUpperCase();
    const o2 = String(q.o2 || o1).toUpperCase();
    const ret = parseDateIso(q.ret);

    const skyFmt = function (iso) { return iso ? iso.replace(/-/g, '').slice(2) : ''; };

    let gfUrl = '';
    let skyUrl = '';
    let tripUrl = '';
    let gfOutUrl = '';
    let gfRetUrl = '';

    if (mode === 'oneway' || !ret) {
      gfUrl = 'https://www.google.com/travel/flights?hl=zh-TW&curr=TWD&q=' + encodeURIComponent('one way flights from ' + o1 + ' to ' + d1 + ' on ' + dep);
      skyUrl = 'https://www.skyscanner.com.tw/transport/flights/' + o1.toLowerCase() + '/' + d1.toLowerCase() + '/' + skyFmt(dep) + '/';
      tripUrl = 'https://tw.trip.com/flights/' + o1.toLowerCase() + '-to-' + d1.toLowerCase() + '/tickets-' + o1.toLowerCase() + '-' + d1.toLowerCase() + '?flighttype=s&ddate=' + dep;
    } else if (mode === 'openjaw' && (o1 !== o2 || d1 !== d2)) {
      gfUrl = 'https://www.google.com/travel/flights?hl=zh-TW&curr=TWD&q=' + encodeURIComponent('Flights from ' + o1 + ' to ' + d1 + ' on ' + dep + ' then from ' + d2 + ' to ' + o2 + ' on ' + ret);
      gfOutUrl = 'https://www.google.com/travel/flights?hl=zh-TW&curr=TWD&q=' + encodeURIComponent('one way flights from ' + o1 + ' to ' + d1 + ' on ' + dep);
      gfRetUrl = 'https://www.google.com/travel/flights?hl=zh-TW&curr=TWD&q=' + encodeURIComponent('one way flights from ' + d2 + ' to ' + o2 + ' on ' + ret);
      skyUrl = 'https://www.skyscanner.com.tw/transport/d/' + o1.toLowerCase() + '/' + dep + '/' + d1.toLowerCase() + '/' + d2.toLowerCase() + '/' + ret + '/' + o2.toLowerCase() + '/';
      tripUrl = 'https://tw.trip.com/flights/multi-city/';
    } else {
      gfUrl = 'https://www.google.com/travel/flights?hl=zh-TW&curr=TWD&q=' + encodeURIComponent('Flights from ' + o1 + ' to ' + d1 + ' departing ' + dep + ' returning ' + ret);
      skyUrl = 'https://www.skyscanner.com.tw/transport/flights/' + o1.toLowerCase() + '/' + d1.toLowerCase() + '/' + skyFmt(dep) + '/' + skyFmt(ret) + '/';
      tripUrl = 'https://tw.trip.com/flights/' + o1.toLowerCase() + '-to-' + d1.toLowerCase() + '/tickets-' + o1.toLowerCase() + '-' + d1.toLowerCase() + '?flighttype=d&ddate=' + dep + '&rdate=' + ret;
    }

    return { gfUrl: gfUrl, skyUrl: skyUrl, tripUrl: tripUrl, gfOutUrl: gfOutUrl, gfRetUrl: gfRetUrl };
  }

  /* ==================== 重點追蹤日期配對解析 ==================== */

  function parseRoute(routeStr) {
    const parts = String(routeStr || '').toUpperCase().split(/→|->|-|\s+/).filter(Boolean);
    return { o: parts[0] || '', d: parts[1] || '' };
  }

  function parseStayInfo(stayPattern) {
    const s = String(stayPattern || '');
    const mDays = s.match(/(\d+)\s*天/);
    const days = mDays ? Math.max(2, Math.min(30, Number(mDays[1]))) : 8;
    const dowMap = { '日': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6 };
    const mDow = s.match(/週([日一二三四五六])去/);
    const dow = mDow ? dowMap[mDow[1]] : 4;
    return { days: days, dow: dow };
  }

  function formatStayPattern(days, dow) {
    const d = Math.max(2, Math.min(30, Number(days) || 8));
    const names = ['日', '一', '二', '三', '四', '五', '六'];
    const wd = names[dow >= 0 && dow <= 6 ? dow : 4];
    const retWd = names[((dow >= 0 && dow <= 6 ? dow : 4) + (d - 1)) % 7];
    return d + '天' + (d - 1) + '晚 (週' + wd + '去/週' + retWd + '回)';
  }

  function getDatePairsForWatch(w) {
    const ym = String(w.targetMonth || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) return [];
    const y = Number(ym.slice(0, 4));
    const m = Number(ym.slice(5, 7));
    const info = parseStayInfo(w.stayPattern);
    const flex = /跨月/.test(w.flexNote || '');

    const startMonth = new Date(Date.UTC(y, m - 1, 1));
    const endMonth = new Date(Date.UTC(y, m, 0));
    const scanStart = flex ? new Date(startMonth.getTime() - 7 * 86400000) : startMonth;
    const scanEnd = flex ? new Date(endMonth.getTime() + 5 * 86400000) : endMonth;

    const pairs = [];
    for (let cur = new Date(scanStart.getTime()); cur <= scanEnd; cur = new Date(cur.getTime() + 86400000)) {
      if (cur.getUTCDay() !== info.dow) continue;
      const dep = cur.getUTCFullYear() + '-' + ('0' + (cur.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + cur.getUTCDate()).slice(-2);
      const ret = addDays(dep, info.days - 1);
      pairs.push({
        dep: dep,
        ret: ret,
        inMonth: dep.slice(0, 7) === ym,
        label: shortDate(dep) + ' → ' + shortDate(ret)
      });
    }
    return pairs;
  }

  function getDefaultWatchPairIndex(w, pairs) {
    if (!pairs.length) return 0;
    const m = String(w.bestDates || '').match(/\d{4}-\d{2}-\d{2}/);
    if (m) {
      const idx = pairs.findIndex(function (p) { return p.dep === m[0]; });
      if (idx >= 0) return idx;
    }
    const t = todayStr();
    const inMonthFuture = pairs.findIndex(function (p) { return p.inMonth && p.dep >= t; });
    if (inMonthFuture >= 0) return inMonthFuture;
    const anyFuture = pairs.findIndex(function (p) { return p.dep >= t; });
    return anyFuture >= 0 ? anyFuture : 0;
  }

  /* ==================== 快照分組與變動偵測 ==================== */

  function groupSnapshots(snapshots) {
    const today = todayStr();
    const map = {};
    const routeMin = {};

    (snapshots || []).forEach(function (s) {
      const rk = s.origin + '|' + s.dest + '|' + s.tripType;
      if (!routeMin[rk] || s.price < routeMin[rk]) {
        routeMin[rk] = s.price;
      }
      const gk = rk + '|' + s.depDate + '|' + (s.retDate || '');
      if (!map[gk]) map[gk] = [];
      map[gk].push(s);
    });

    const groups = [];
    Object.keys(map).forEach(function (gk) {
      const arr = map[gk].slice().sort(function (a, b) {
        return parseCheckedTs(a.checkedAt) - parseCheckedTs(b.checkedAt);
      });
      const latest = arr[arr.length - 1];
      const prev = arr.length >= 2 ? arr[arr.length - 2] : null;
      const rk = latest.origin + '|' + latest.dest + '|' + latest.tripType;
      const netObj = calcNetCost({
        fare: latest.price,
        tripType: latest.tripType,
        carrierType: latest.carrierType,
        airline: latest.airline,
        origin1: latest.origin,
        origin2: latest.origin
      });
      const expired = Boolean(latest.depDate && latest.depDate < today);
      groups.push({
        key: gk,
        latest: latest,
        history: arr,
        delta: prev ? (latest.price - prev.price) : 0,
        sparkPrices: arr.slice(-6).map(function (x) { return x.price; }),
        isRouteMin: latest.price <= (routeMin[rk] || latest.price),
        expired: expired,
        netObj: netObj,
        diffTarget: latest.target > 0 ? (latest.price - latest.target) : 0
      });
    });
    return groups;
  }

  function computeLatestChanges(snapshots) {
    const list = (snapshots || []).filter(function (s) { return s.price > 0 && parseCheckedTs(s.checkedAt) > 0; });
    if (!list.length) return [];

    let maxTs = 0;
    list.forEach(function (s) {
      const ts = parseCheckedTs(s.checkedAt);
      if (ts > maxTs) maxTs = ts;
    });
    const batchCutoff = maxTs - 12 * 3600 * 1000;

    const byRoute = {};
    list.forEach(function (s) {
      const rk = s.origin + '|' + s.dest + '|' + s.tripType;
      if (!byRoute[rk]) byRoute[rk] = [];
      byRoute[rk].push(s);
    });

    const changes = [];
    Object.keys(byRoute).forEach(function (rk) {
      const arr = byRoute[rk].slice().sort(function (a, b) {
        return parseCheckedTs(a.checkedAt) - parseCheckedTs(b.checkedAt);
      });
      const latestBatch = arr.filter(function (x) { return parseCheckedTs(x.checkedAt) >= batchCutoff; });
      const prior = arr.filter(function (x) { return parseCheckedTs(x.checkedAt) < batchCutoff; });
      if (!latestBatch.length || !prior.length) return;

      const currBest = latestBatch.slice().sort(function (a, b) { return a.price - b.price; })[0];
      let priorMin = Infinity;
      let prevBatchMaxTs = 0;
      prior.forEach(function (x) {
        if (x.price < priorMin) priorMin = x.price;
        const ts = parseCheckedTs(x.checkedAt);
        if (ts > prevBatchMaxTs) prevBatchMaxTs = ts;
      });
      const prevBatch = prior.filter(function (x) { return parseCheckedTs(x.checkedAt) >= prevBatchMaxTs - 12 * 3600 * 1000; });
      const prevBest = prevBatch.slice().sort(function (a, b) { return a.price - b.price; })[0];
      const delta = currBest.price - prevBest.price;
      const isNewLow = currBest.price < priorMin;
      if (delta === 0 && !isNewLow) return;

      changes.push({
        origin: currBest.origin,
        dest: currBest.dest,
        destName: currBest.destName || getAirportName(currBest.dest),
        tripType: currBest.tripType,
        depDate: currBest.depDate,
        retDate: currBest.retDate,
        price: currBest.price,
        delta: delta,
        isNewLow: isNewLow
      });
    });

    changes.sort(function (a, b) {
      if (a.isNewLow !== b.isNewLow) return a.isNewLow ? -1 : 1;
      if (a.delta !== b.delta) return a.delta - b.delta;
      return a.price - b.price;
    });
    return changes.slice(0, 6);
  }

  function renderSparkline(prices) {
    if (!prices || prices.length < 2) return '';
    const w = 52;
    const h = 18;
    const min = Math.min.apply(null, prices);
    const max = Math.max.apply(null, prices);
    const span = max - min || 1;
    const pts = prices.map(function (v, idx) {
      const x = 2 + (idx / (prices.length - 1)) * (w - 4);
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return x.toFixed(1) + ',' + y.toFixed(1);
    });
    const last = prices[prices.length - 1];
    const first = prices[0];
    const color = last < first ? 'var(--emerald)' : (last > first ? 'var(--crimson)' : 'var(--ink-muted)');
    const lastPt = pts[pts.length - 1].split(',');
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">'
      + '<polyline fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="' + pts.join(' ') + '"></polyline>'
      + '<circle cx="' + lastPt[0] + '" cy="' + lastPt[1] + '" r="2.2" fill="' + color + '"></circle>'
      + '</svg>';
  }

  /* ==================== API 連線 ==================== */

  function showLockScreen(errMsg) {
    const ls = document.getElementById('lockScreen');
    const errEl = document.getElementById('lockErrMsg');
    if (errEl) errEl.textContent = errMsg || '';
    if (ls) ls.classList.remove('hidden');
  }

  function hideLockScreen() {
    const ls = document.getElementById('lockScreen');
    if (ls) ls.classList.add('hidden');
  }

  function updateLegacyBanner() {
    const el = document.getElementById('legacyBanner');
    if (!el) return;
    if (state.legacyBackend && !state.legacyBannerDismissed) {
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }

  function updateHeaderStatus() {
    const sub = document.getElementById('syncStatusText');
    if (!sub) return;
    if (state.loading) {
      sub.textContent = 'TAIWAN → JAPAN · 同步試算表中...';
      return;
    }
    const modeTag = state.legacyBackend ? '舊版後端(唯讀)' : 'v' + ((state.data.meta && state.data.meta.apiVersion) || '5');
    const synced = state.data.syncedAt ? (' · 同步 ' + state.data.syncedAt) : '';
    sub.textContent = 'TAIWAN → JAPAN · ' + modeTag + synced;
  }

  function setSyncSpinning(on) {
    const btn = document.getElementById('syncBtn');
    if (!btn) return;
    btn.classList.toggle('spinning', Boolean(on));
    btn.disabled = Boolean(on);
  }

  async function parseResponseSafe(resp) {
    const text = await resp.text();
    try {
      return { isJson: true, data: JSON.parse(text) };
    } catch (_) {
      return { isJson: false, text: text };
    }
  }

  async function apiGet(action, params) {
    const qs = ['action=' + encodeURIComponent(action)];
    const key = getKey();
    if (key) qs.push('key=' + encodeURIComponent(key));
    Object.keys(params || {}).forEach(function (k) {
      if (params[k] != null && params[k] !== '') {
        qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
      }
    });
    qs.push('_ts=' + Date.now());
    const resp = await fetch(GAS_URL + '?' + qs.join('&'), { method: 'GET', redirect: 'follow' });
    const parsed = await parseResponseSafe(resp);
    if (!parsed.isJson) {
      return { ok: false, nonJson: true, error: '後端回應格式非 JSON（可能尚未部署新版 Code.gs 或存取權限設定有誤）' };
    }
    const data = parsed.data;
    if (data.authFailed) {
      showLockScreen(data.error || '暗號驗證失敗，請重新輸入');
    }
    return data;
  }

  async function apiPost(action, payload) {
    if (state.legacyBackend) {
      return { ok: false, error: '後端尚未更新至 v5，請先將 flight/gas/Code.gs 部署到 Apps Script。' };
    }
    try {
      const resp = await fetch(GAS_URL, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ key: getKey(), action: action, payload: payload || {} })
      });
      const parsed = await parseResponseSafe(resp);
      if (!parsed.isJson) {
        if (/<!DOCTYPE|<html/i.test(parsed.text || '')) {
          state.legacyBackend = true;
          updateLegacyBanner();
          updateHeaderStatus();
          return { ok: false, error: '後端尚未更新至 v5（仍為舊版 HTML 網頁），請先部署 flight/gas/Code.gs。' };
        }
        return { ok: false, error: '後端回應格式異常，請檢查 Apps Script 部署狀態。' };
      }
      const res = parsed.data;
      if (res.authFailed) {
        showLockScreen(res.error || '暗號錯誤，請重新輸入');
        return res;
      }
      if (res.data && res.data.ok) {
        state.data = normalizeData(res.data);
        if (res.meta) state.data.meta = res.meta;
        saveJson(KEY_CACHE, state.data);
        updateHeaderStatus();
      } else if (res.meta) {
        state.data.meta = res.meta;
      }
      return res;
    } catch (err) {
      return { ok: false, error: '網路連線失敗：' + String(err) };
    }
  }

  function publishFlightBrief(emitDeals) {
    if (!window.XiaoaiEmbed || !window.XiaoaiEmbed.brief) return;
    const list = (state.data && state.data.watchlist) || [];
    const deals = list
      .filter(function (w) {
        return w.status !== '暫停' && w.bestPrice > 0 && w.targetTotal > 0 && w.bestPrice <= w.targetTotal;
      })
      .sort(function (a, b) { return a.bestPrice - b.bestPrice; });

    const best = deals[0] ? {
      dest: deals[0].dest || deals[0].d1 || '',
      destName: deals[0].destName || deals[0].name || deals[0].dest || '',
      price: deals[0].bestPrice,
      target: deals[0].targetTotal,
      origin: deals[0].origin || deals[0].o1 || ''
    } : null;

    window.XiaoaiEmbed.brief.update('flight', {
      dealsCount: deals.length,
      watchCount: list.filter(function (w) { return w.status !== '暫停'; }).length,
      bestDeal: best
    });

    if (emitDeals && deals.length > 0 && best && window.XiaoaiEmbed.emitAction) {
      window.XiaoaiEmbed.emitAction('deal_found', {
        dealsCount: deals.length,
        bestDeal: best,
        mood: 'excited',
        affectionDelta: 1
      });
    }
  }

  async function refreshData(force, usePrefetch) {
    state.loading = true;
    setSyncSpinning(true);
    updateHeaderStatus();
    let sharedCandidateTried = false;
    try {
      let res = null;
      if (usePrefetch && window.__flightPrefetch) {
        const pf = window.__flightPrefetch;
        window.__flightPrefetch = null;
        try {
          const resp = await (pf.promise || pf);
          const parsed = await parseResponseSafe(resp);
          if (parsed.isJson) {
            res = parsed.data;
            if (pf.fromShared && pf.keyUsed) {
              sharedCandidateTried = true;
              if (res && res.ok) {
                setKey(pf.keyUsed);
                if (window.XiaoaiEmbed && window.XiaoaiEmbed.auth) {
                  window.XiaoaiEmbed.auth.remember(pf.keyUsed);
                }
                showToast('🔓 已自動沿用小愛通行暗號');
              } else if (res && res.authFailed) {
                showLockScreen('');
              }
            } else if (res.authFailed) {
              showLockScreen(res.error || '暗號驗證失敗');
            }
          }
        } catch (_) {}
      }
      if (!res) {
        if (!getKey() && window.XiaoaiEmbed && window.XiaoaiEmbed.auth) {
          const candidate = window.XiaoaiEmbed.auth.getCandidate();
          if (candidate) {
            sharedCandidateTried = true;
            setKey(candidate);
            const testRes = await apiGet('data', force ? { force: '1' } : {});
            if (testRes && testRes.ok) {
              res = testRes;
              showToast('🔓 已自動沿用小愛通行暗號');
            } else if (testRes && testRes.authFailed) {
              setKey('');
              res = testRes;
              showLockScreen('');
            } else {
              res = testRes;
            }
          }
        }
        if (!res) {
          res = await apiGet('data', force ? { force: '1' } : {});
        }
      }

      if (res && res.ok) {
        hideLockScreen();
        if (getKey() && window.XiaoaiEmbed && window.XiaoaiEmbed.auth) {
          window.XiaoaiEmbed.auth.remember(getKey());
        }
        state.legacyBackend = !res.apiVersion;
        state.data = normalizeData(res);
        saveJson(KEY_CACHE, state.data);
        updateLegacyBanner();
        publishFlightBrief(true);
        if (force) showToast('已與試算表完成同步');
      } else if (res && res.authFailed) {
        showLockScreen(sharedCandidateTried ? '' : (res.error || '請輸入專屬暗號'));
      } else if (res && res.error) {
        showToast(res.error);
      }
    } catch (err) {
      showToast('同步失敗：' + String(err));
    } finally {
      state.loading = false;
      setSyncSpinning(false);
      updateHeaderStatus();
      renderCurrentTab();
      renderStickySaveBar();
    }
  }

  /* ==================== 分頁切換 ==================== */

  function switchTab(tabName) {
    let target = tabName;
    if (tabName === 'targets') {
      target = 'manage';
      state.manageSub = 'targets';
    } else if (tabName === 'holidays') {
      target = 'manage';
      state.manageSub = 'holidays';
    }
    if (['radar', 'live', 'manage'].indexOf(target) < 0) return;
    state.tab = target;
    document.querySelectorAll('.tab-panel').forEach(function (el) {
      el.classList.toggle('hidden', el.id !== 'tab-' + target);
    });
    document.querySelectorAll('.nav-item').forEach(function (el) {
      el.classList.toggle('active', el.getAttribute('data-tab') === target);
    });
    renderCurrentTab();
    renderStickySaveBar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderCurrentTab() {
    if (state.tab === 'radar') renderRadarTab();
    else if (state.tab === 'live') renderLiveTab();
    else if (state.tab === 'manage') renderManageTab();
  }

  /* ==================== Tab 1: 雷達 ==================== */

  function renderRadarTab() {
    const el = document.getElementById('tab-radar');
    if (!el) return;

    const groups = groupSnapshots(state.data.snapshots);
    const activeGroups = groups.filter(function (g) { return !g.expired; });
    const expiredCount = groups.length - activeGroups.length;
    const rtActive = activeGroups.filter(function (g) { return g.latest.tripType === '來回'; });
    const belowCount = activeGroups.filter(function (g) { return g.latest.belowTarget; }).length;
    const lowestRt = rtActive.slice().sort(function (a, b) { return a.latest.price - b.latest.price; })[0];

    let maxCheckedTs = 0;
    let maxCheckedStr = '';
    (state.data.snapshots || []).forEach(function (s) {
      const ts = parseCheckedTs(s.checkedAt);
      if (ts > maxCheckedTs) { maxCheckedTs = ts; maxCheckedStr = s.checkedAt; }
    });
    const daysSinceCheck = maxCheckedTs ? Math.floor((Date.now() - maxCheckedTs) / 86400000) : 99;
    const ageLabel = !maxCheckedTs ? '尚未紀錄' : (daysSinceCheck <= 0 ? '今日更新' : (daysSinceCheck + ' 天前'));
    const activeWatchCount = (state.data.watchlist || []).filter(function (w) { return w.status !== '暫停'; }).length;
    const enabledAirports = (state.data.targets || []).filter(function (t) { return t.enabled; }).length;

    const heroArcSvg = '<svg class="dep-hero-arc" viewBox="0 0 240 140" fill="none" aria-hidden="true">'
      + '<path d="M12 124 Q 112 18, 224 44" stroke="currentColor" stroke-width="1.4" stroke-dasharray="4 5"/>'
      + '<circle cx="12" cy="124" r="3" fill="currentColor"/>'
      + '<circle cx="224" cy="44" r="3.5" fill="#f5bc52"/>'
      + '<circle cx="224" cy="44" r="10" stroke="#f5bc52" stroke-opacity="0.35" stroke-width="1"/>'
      + '</svg>';

    const spotlightHtml = lowestRt
      ? '<button type="button" class="dep-spotlight" data-act="filter-dest" data-dest="' + esc(lowestRt.latest.dest) + '" title="點擊篩選此航點">'
        + '<span class="dep-spot-kicker">LOWEST ROUND-TRIP · 全場最低來回</span>'
        + '<div class="dep-spot-row">'
        + '<span class="dep-spot-route mono">' + esc(lowestRt.latest.origin) + '<span class="dep-spot-plane">✈</span>' + esc(lowestRt.latest.dest) + '</span>'
        + '<span class="dep-spot-price mono">' + fmtMoney(lowestRt.latest.price) + '</span>'
        + '</div>'
        + '<div class="dep-spot-sub">'
        + esc((lowestRt.latest.destName || getAirportName(lowestRt.latest.dest)) + ' · ' + shortDate(lowestRt.latest.depDate) + (lowestRt.latest.retDate ? '–' + shortDate(lowestRt.latest.retDate) : '') + (lowestRt.latest.airline ? ' · ' + lowestRt.latest.airline : ''))
        + '</div></button>'
      : '<div class="dep-spotlight">'
        + '<span class="dep-spot-kicker">TERMINAL STANDBY · 雷達待機中</span>'
        + '<div class="dep-spot-row"><span class="dep-spot-route mono">TW<span class="dep-spot-plane">✈</span>JP</span></div>'
        + '<div class="dep-spot-sub">目前尚無有效來回快照，點擊「即時查價」開始搜尋</div>'
        + '</div>';

    const heroHtml = '<section class="dep-hero" aria-label="航廈低價出發總覽">'
      + heroArcSvg
      + '<div class="dep-ticker">'
      + '<span class="dep-ticker-left"><span class="live-dot' + (daysSinceCheck > 4 ? ' warn' : '') + '"></span><span class="mono">TW ✈ JP RADAR</span></span>'
      + '<span class="mono">' + esc(ageLabel + (maxCheckedStr ? ' · ' + maxCheckedStr.slice(5, 16) : '')) + '</span>'
      + '</div>'
      + '<div class="dep-main">'
      + spotlightHtml
      + '<div class="dep-stats">'
      + '<div class="dep-stat"><div class="dep-stat-label">達標航線</div><div class="dep-stat-val mono good">' + belowCount + '<small>/' + activeGroups.length + '</small></div><div class="dep-stat-sub">有效組合</div></div>'
      + '<div class="dep-stat"><div class="dep-stat-label">重點追蹤</div><div class="dep-stat-val mono gold">' + activeWatchCount + '<small>筆</small></div><div class="dep-stat-sub">開口/指定</div></div>'
      + '<div class="dep-stat"><div class="dep-stat-label">監控機場</div><div class="dep-stat-val mono">' + enabledAirports + '<small>站</small></div><div class="dep-stat-sub">日本直飛</div></div>'
      + '</div>'
      + '</div>'
      + '<div class="dep-cost-strip">'
      + '<button type="button" class="dep-cost-btn" data-act="open-settings">'
      + '<span>💳 實付試算：' + esc(costModelSummary()) + '</span>'
      + '<span class="dep-cost-edit">調整 ▾</span>'
      + '</button>'
      + '<button type="button" class="dep-card-link" data-act="open-card-app" title="跳轉刷哪張查看機票與海外回饋">刷哪張 ↗</button>'
      + '</div>'
      + '</section>';

    const changes = computeLatestChanges(state.data.snapshots);
    let changesHtml = '';
    if (changes.length) {
      changesHtml = '<div class="change-strip">'
        + '<div class="row-between"><div><div class="section-kicker mono">PRICE MOVEMENT</div><h2 class="section-title">最新票價異動</h2></div><span class="section-sub">點擊航點直接篩選</span></div>'
        + '<div class="change-list">'
        + changes.map(function (c) {
          const pillCls = c.isNewLow ? 'pill-green' : (c.delta < 0 ? 'pill-sky' : 'pill-red');
          const tag = c.isNewLow ? '破新低' : (c.delta < 0 ? ('↓ ' + fmtMoney(Math.abs(c.delta))) : ('↑ ' + fmtMoney(c.delta)));
          return '<button type="button" class="change-item" data-act="filter-dest" data-dest="' + esc(c.dest) + '">'
            + '<div style="min-width:0"><div class="change-route mono">' + esc(c.origin + '→' + c.dest) + ' <span style="font-family:inherit">' + esc(c.destName) + '</span></div>'
            + '<div class="change-date tabular">' + esc(c.tripType + ' · ' + shortDate(c.depDate) + (c.retDate ? '–' + shortDate(c.retDate) : '')) + '</div></div>'
            + '<div class="change-right"><div class="change-price mono">' + fmtMoney(c.price) + '</div>'
            + '<span class="pill ' + pillCls + '">' + esc(tag) + '</span></div>'
            + '</button>';
        }).join('')
        + '</div></div>';
    }

    const watchHtml = renderWatchlistSection();
    const snapHtml = renderSnapshotSection(groups, expiredCount);

    el.innerHTML = '<div class="stack">' + heroHtml + changesHtml + watchHtml + snapHtml + '</div>';
  }

  function renderWatchlistSection() {
    const list = state.data.watchlist || [];
    let html = '<div><div class="section-head" style="margin-bottom:10px">'
      + '<div><div class="section-kicker mono">PRIORITY WATCHLIST</div><h2 class="section-title">重點追蹤登機證</h2><div class="section-sub">指定月份・星期・開口雙程即時追蹤</div></div>'
      + '<button type="button" class="btn btn-soft btn-sm" data-act="toggle-new-watch">' + (state.watchNewOpen ? '收合' : '＋ 新增追蹤') + '</button>'
      + '</div>';

    if (state.watchNewOpen) {
      html += renderWatchForm(null, -1);
    }

    if (!list.length) {
      html += '<div class="empty-box">目前沒有重點追蹤項目，可點右上角「＋ 新增追蹤」。</div></div>';
      return html;
    }

    html += '<div class="card-grid-2">' + list.map(renderWatchCard).join('') + '</div></div>';
    return html;
  }

  function renderWatchCard(w, idx) {
    const out = parseRoute(w.outboundRoute);
    const ret = parseRoute(w.returnRoute);
    const pairs = getDatePairsForWatch(w);
    if (state.watchPairIdx[idx] == null) {
      state.watchPairIdx[idx] = getDefaultWatchPairIndex(w, pairs);
    }
    const selIdx = Math.min(state.watchPairIdx[idx] || 0, Math.max(0, pairs.length - 1));
    const pair = pairs[selIdx] || null;
    const dep = pair ? pair.dep : (w.targetMonth + '-01');
    const retDate = pair ? pair.ret : addDays(dep, parseStayInfo(w.stayPattern).days - 1);

    const isHit = w.bestPrice > 0 && w.targetTotal > 0 && w.bestPrice <= w.targetTotal;
    const isPaused = w.status === '暫停';
    const ratio = (w.bestPrice > 0 && w.targetTotal > 0) ? Math.min(100, Math.round((w.targetTotal / w.bestPrice) * 100)) : 0;
    const gap = (w.bestPrice > 0 && w.targetTotal > 0) ? (w.bestPrice - w.targetTotal) : 0;

    // 預估實付（針對重點追蹤組合：根據航空明細判斷廉航/傳航，與台中交通）
    const isLccGuess = LCC_RE.test(w.airlineDetail || '');
    const netEst = w.bestPrice > 0 ? calcNetCost({
      fare: w.bestPrice,
      tripType: '來回',
      carrierType: isLccGuess ? '廉航' : '傳航',
      origin1: out.o,
      origin2: ret.d || out.o
    }) : null;

    const urls = buildExternalUrls({
      mode: (out.o !== ret.d || out.d !== ret.o) ? 'openjaw' : 'roundtrip',
      o1: out.o || 'TPE',
      d1: out.d || 'FUK',
      dep: dep,
      d2: ret.o || out.d || 'OKJ',
      o2: ret.d || out.o || 'TPE',
      ret: retDate
    });

    const liveState = state.watchLive[idx];
    const openPanel = state.watchOpen[idx];

    let statusPill = '';
    if (isPaused) statusPill = '<span class="bp-stamp bp-stamp-muted">PAUSED · 已暫停</span>';
    else if (isHit) statusPill = '<span class="bp-stamp bp-stamp-hit">✓ TARGET HIT · 已達目標</span>';
    else if (w.bestPrice > 0) statusPill = '<span class="bp-stamp bp-stamp-warn">差 ' + fmtMoney(gap) + ' 達標</span>';
    else statusPill = '<span class="bp-stamp bp-stamp-muted">' + esc(w.bestPriceText || '尚未查價') + '</span>';

    const pairsHtml = pairs.length ? '<div class="watch-pair-strip">' + pairs.map(function (p, pi) {
      const hols = findOverlappingHolidays(p.dep, p.ret);
      const cls = 'pair-pill' + (pi === selIdx ? ' active' : '') + (hols.length ? ' holiday-warn' : '');
      const titleAttr = hols.length ? (' title="撞期：' + esc(hols.map(function (h) { return h.name; }).join('、')) + '"') : '';
      return '<button type="button" class="' + cls + '" data-act="watch-pair" data-wi="' + idx + '" data-pi="' + pi + '"' + titleAttr + '>'
        + esc(p.label) + (hols.length ? ' ⚠️' : '') + '</button>';
    }).join('') + '</div>' : '';

    let inlineLiveHtml = '';
    if (liveState) {
      if (liveState.loading) {
        inlineLiveHtml = '<div class="inline-result">⚡ 正在查詢 ' + esc(shortDate(dep) + ' → ' + shortDate(retDate)) + ' 即時組合票價...</div>';
      } else if (liveState.error) {
        inlineLiveHtml = '<div class="inline-result" style="color:var(--crimson)">查詢失敗：' + esc(liveState.error) + '</div>';
      } else if (liveState.res) {
        const lr = liveState.res;
        const legsTxt = (lr.legs || []).map(function (lg) {
          return lg.o + '→' + lg.d + '：' + (lg.cheapest ? (lg.cheapest.airline + ' ' + fmtMoney(lg.cheapest.price)) : '查無直飛票價');
        }).join(' ｜ ');
        const canUpdate = lr.total > 0;
        const bestDatesStr = dep + ' → ' + retDate;
        inlineLiveHtml = '<div class="inline-result">'
          + '<div class="row-between"><strong>' + (lr.engine === 'gemini' ? '🤖 Gemini 參考' : '✈️ Google Flights') + (lr.fromCache ? ' (快取)' : '') + '：' + (canUpdate ? fmtMoney(lr.total) : '不完整') + '</strong>'
          + (canUpdate ? '<button type="button" class="btn btn-primary btn-sm" data-act="apply-watch-live" data-wi="' + idx + '" data-price="' + lr.total + '" data-dates="' + esc(bestDatesStr) + '" data-detail="' + esc(lr.detail) + '">更新到此追蹤</button>' : '')
          + '</div>'
          + '<div style="margin-top:4px;color:var(--ink-sub)">' + esc(legsTxt) + '</div>'
          + '</div>';
      }
    }

    let subFormHtml = '';
    if (openPanel === 'backfill') {
      subFormHtml = '<form class="inline-form" data-act="submit-backfill" data-wi="' + idx + '">'
        + '<div class="field-grid collapse-xs">'
        + '<div><label class="field-label">最低組合總價 (TWD)</label><input class="input tabular" name="bestPrice" type="number" min="1" required value="' + esc(w.bestPrice > 0 ? w.bestPrice : '') + '"></div>'
        + '<div><label class="field-label">狀態</label><select class="select" name="status"><option' + (w.status === '追蹤中' ? ' selected' : '') + '>追蹤中</option><option' + (w.status === '已達標' ? ' selected' : '') + '>已達標</option><option' + (w.status === '暫停' ? ' selected' : '') + '>暫停</option></select></div>'
        + '</div>'
        + '<div style="margin-top:8px"><label class="field-label">日期組合說明</label><input class="input" name="bestDates" type="text" value="' + esc(pair ? (dep + ' → ' + retDate) : w.bestDates) + '"></div>'
        + '<div style="margin-top:8px"><label class="field-label">航空公司明細</label><input class="input" name="airlineDetail" type="text" placeholder="例：去:虎航$4,899 + 回:虎航$4,144" value="' + esc(w.airlineDetail) + '"></div>'
        + '<div class="row-wrap" style="margin-top:10px">'
        + '<button type="submit" class="btn btn-primary btn-sm">儲存回填</button>'
        + '<button type="button" class="btn btn-sm" data-act="watch-panel" data-wi="' + idx + '" data-panel="">取消</button>'
        + '</div></form>';
    } else if (openPanel === 'edit') {
      subFormHtml = renderWatchForm(w, idx);
    }

    return '<article class="watch-card' + (isHit ? ' hit' : '') + (isPaused ? ' paused' : '') + '">'
      + '<div class="bp-body">'
      + '<div class="watch-head">'
      + '<div style="min-width:0">' + statusPill + '<h3 class="watch-title">' + esc(w.name) + '</h3>'
      + '<div class="watch-routes">'
      + '<span class="watch-leg-tag mono">去 ' + esc(w.outboundRoute) + '</span>'
      + '<span class="watch-leg-tag mono">回 ' + esc(w.returnRoute) + '</span>'
      + (w.flexNote ? '<span class="pill pill-neutral">' + esc(w.flexNote) + '</span>' : '')
      + '</div>'
      + '</div>'
      + '<div class="watch-price-col">'
      + (w.bestPrice > 0
        ? ('<div class="watch-price mono">' + fmtMoney(w.bestPrice) + '</div>'
          + (netEst ? '<div class="watch-target-caption tabular">實付約 ' + fmtMoney(netEst.net) + '</div>' : ''))
        : '<div class="watch-price pending">' + esc(w.bestPriceText || '尚未查價') + '</div>')
      + '<div class="watch-target-caption tabular">目標 ' + fmtMoney(w.targetTotal) + '</div>'
      + '</div></div>'
      + (w.bestPrice > 0 && w.targetTotal > 0 ? '<div class="progress-track"><div class="progress-fill ' + (isHit ? 'hit' : 'over') + '" style="width:' + ratio + '%"></div></div>' : '')
      + '<div class="watch-meta">'
      + '<div>🗓 ' + esc(w.stayPattern) + (w.bestDates ? ' ｜ 目前最佳：' + esc(w.bestDates) : '') + '</div>'
      + (w.airlineDetail ? '<div>✈️ ' + esc(w.airlineDetail) + '</div>' : '')
      + (w.updatedAt ? '<div style="font-size:11px;color:var(--ink-muted)">更新：' + esc(w.updatedAt) + '</div>' : '')
      + '</div>'
      + pairsHtml
      + inlineLiveHtml
      + '</div>'
      + '<div class="bp-tear" aria-hidden="true"></div>'
      + '<div class="bp-stub">'
      + '<div class="watch-actions">'
      + '<button type="button" class="btn btn-primary btn-sm" data-act="watch-live" data-wi="' + idx + '" data-dep="' + esc(dep) + '" data-ret="' + esc(retDate) + '">⚡ 即時查此週</button>'
      + '<button type="button" class="btn btn-sm" data-act="watch-panel" data-wi="' + idx + '" data-panel="' + (openPanel === 'backfill' ? '' : 'backfill') + '">📝 回填</button>'
      + '<button type="button" class="btn btn-sm" data-act="watch-panel" data-wi="' + idx + '" data-panel="' + (openPanel === 'edit' ? '' : 'edit') + '">⚙ 細調</button>'
      + '</div>'
      + '<div class="watch-actions-links">'
      + '<div class="ext-link-group">'
      + '<a class="ext-link-pill" href="' + esc(urls.gfUrl) + '" target="_blank" rel="noopener noreferrer">GF ↗</a>'
      + '<a class="ext-link-pill" href="' + esc(urls.skyUrl) + '" target="_blank" rel="noopener noreferrer">Sky ↗</a>'
      + (urls.gfOutUrl ? '<a class="ext-link-pill" href="' + esc(urls.gfOutUrl) + '" target="_blank" rel="noopener noreferrer">去程</a>' : '')
      + (urls.gfRetUrl ? '<a class="ext-link-pill" href="' + esc(urls.gfRetUrl) + '" target="_blank" rel="noopener noreferrer">回程</a>' : '')
      + '</div>'
      + '<div class="quick-base-group">'
      + '<button type="button" class="ext-link-pill" data-act="watch-to-cd" data-wi="' + idx + '" data-dep="' + esc(dep) + '" data-ret="' + esc(retDate) + '" title="加入秘密基地倒數">📅 倒數</button>'
      + '<button type="button" class="ext-link-pill" data-act="watch-to-note" data-wi="' + idx + '" data-dep="' + esc(dep) + '" data-ret="' + esc(retDate) + '" title="存到秘密基地雲端便籤">📌 便籤</button>'
      + '</div></div>'
      + subFormHtml
      + '</div></article>';
  }

  function renderWatchForm(w, idx) {
    const isNew = !w;
    const info = isNew ? { days: 8, dow: 4 } : parseStayInfo(w.stayPattern);
    const dows = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
    return '<form class="inline-form" style="margin-bottom:10px" data-act="submit-watch" data-wi="' + idx + '">'
      + '<div style="font-size:13px;font-weight:800;margin-bottom:8px">' + (isNew ? '新增重點追蹤' : '細調追蹤條件') + '</div>'
      + '<div class="field-grid collapse-xs">'
      + '<div><label class="field-label">行程名稱</label><input class="input" name="name" required value="' + esc(isNew ? '' : w.name) + '" placeholder="例：2027年10月 關西賞楓"></div>'
      + '<div><label class="field-label">追蹤月份</label><input class="input" name="targetMonth" type="month" required value="' + esc(isNew ? todayStr().slice(0, 7) : w.targetMonth) + '"></div>'
      + '</div>'
      + '<div class="field-grid collapse-xs" style="margin-top:8px">'
      + '<div><label class="field-label">去程航線</label><input class="input" name="outboundRoute" required value="' + esc(isNew ? 'TPE→FUK' : w.outboundRoute) + '" placeholder="TPE→FUK"></div>'
      + '<div><label class="field-label">回程航線</label><input class="input" name="returnRoute" required value="' + esc(isNew ? 'OKJ→TPE' : w.returnRoute) + '" placeholder="OKJ→TPE"></div>'
      + '</div>'
      + '<div class="field-grid" style="margin-top:8px">'
      + '<div><label class="field-label">天數</label><input class="input tabular" name="days" type="number" min="2" max="30" value="' + info.days + '"></div>'
      + '<div><label class="field-label">出發星期</label><select class="select" name="dow">' + dows.map(function (lbl, i) {
        return '<option value="' + i + '"' + (info.dow === i ? ' selected' : '') + '>' + lbl + '出發</option>';
      }).join('') + '</select></div>'
      + '</div>'
      + '<div class="field-grid collapse-xs" style="margin-top:8px">'
      + '<div><label class="field-label">目標總價 (TWD)</label><input class="input tabular" name="targetTotal" type="number" min="1000" step="100" required value="' + (isNew ? 8500 : w.targetTotal) + '"></div>'
      + '<div><label class="field-label">跨月彈性</label><input class="input" name="flexNote" value="' + esc(isNew ? '可跨月' : w.flexNote) + '" placeholder="可跨月 / 限當月"></div>'
      + '</div>'
      + '<div style="margin-top:8px"><label class="field-label">狀態</label><select class="select" name="status">'
      + ['追蹤中', '已達標', '暫停'].map(function (st) {
        return '<option' + ((!isNew && w.status === st) || (isNew && st === '追蹤中') ? ' selected' : '') + '>' + st + '</option>';
      }).join('') + '</select></div>'
      + '<div class="row-between" style="margin-top:10px">'
      + '<div class="row-wrap"><button type="submit" class="btn btn-primary btn-sm">' + (isNew ? '建立追蹤' : '儲存修改') + '</button>'
      + '<button type="button" class="btn btn-sm" data-act="' + (isNew ? 'toggle-new-watch' : 'watch-panel') + '" data-wi="' + idx + '" data-panel="">取消</button></div>'
      + (!isNew ? '<button type="button" class="btn btn-danger btn-sm" data-act="delete-watch" data-wi="' + idx + '">刪除</button>' : '')
      + '</div></form>';
  }

  function renderSnapshotSection(groups, expiredCount) {
    const f = state.filters;
    const tMap = getTargetMap();
    const mapWish = getMapWishDestinations();
    const wishCodeSet = {};
    mapWish.codes.forEach(function (c) { wishCodeSet[c] = true; });
    if (f.wishOnly && !mapWish.codes.length) f.wishOnly = false;

    // 動態月份 & 區域選項
    const monthSet = {};
    const regionSet = {};
    groups.forEach(function (g) {
      if (g.latest.depDate) monthSet[g.latest.depDate.slice(0, 7)] = true;
      const t = tMap[g.latest.dest];
      if (t && t.region) regionSet[t.region] = true;
    });
    const months = Object.keys(monthSet).sort();
    const regions = Object.keys(regionSet);

    const filtered = groups.filter(function (g) {
      const s = g.latest;
      if (!f.showExpired && g.expired) return false;
      if (f.trip !== 'all' && s.tripType !== f.trip) return false;
      if (f.origin === 'TPE' && s.origin !== 'TPE') return false;
      if (f.origin === 'RMQ' && s.origin !== 'RMQ') return false;
      if (f.origin === 'other' && (s.origin === 'TPE' || s.origin === 'RMQ')) return false;
      if (f.month !== 'all' && (s.depDate || '').slice(0, 7) !== f.month) return false;
      if (f.dest !== 'all' && s.dest !== f.dest) return false;
      if (f.region !== 'all') {
        const t = tMap[s.dest];
        if (!t || t.region !== f.region) return false;
      }
      if (f.carrier !== 'all' && s.carrierType !== f.carrier) return false;
      if (f.belowOnly && !s.belowTarget) return false;
      if (f.wishOnly && !wishCodeSet[s.dest]) return false;
      return true;
    });

    filtered.sort(function (a, b) {
      if (f.sort === 'net') return a.netObj.net - b.netObj.net;
      if (f.sort === 'price') return a.latest.price - b.latest.price;
      if (f.sort === 'diff') return a.diffTarget - b.diffTarget;
      if (f.sort === 'dep') return (a.latest.depDate || '9999').localeCompare(b.latest.depDate || '9999');
      if (f.sort === 'checked') return parseCheckedTs(b.latest.checkedAt) - parseCheckedTs(a.latest.checkedAt);
      return 0;
    });

    const visible = filtered.slice(0, state.snapLimit);
    const remain = filtered.length - visible.length;

    let html = '<div id="snapSection"><div class="section-head" style="margin-bottom:10px">'
      + '<div><div class="section-kicker mono">FARE SNAPSHOTS</div><h2 class="section-title">低價快照登機證</h2><div class="section-sub">共 ' + filtered.length + ' 組不重複航線日期' + (f.dest !== 'all' ? (' · 已篩選 ' + esc(f.dest)) : '') + '</div></div>'
      + '<button type="button" class="btn btn-sm" data-act="toggle-filter">' + (state.filterOpen ? '收合篩選 ▲' : '篩選 / 排序 ▾') + '</button>'
      + '</div>';

    // 快速常用篩選條（始終顯示）
    html += '<div class="chip-row" style="margin-bottom:8px">'
      + chipBtn('trip', 'all', '全部', f.trip === 'all')
      + chipBtn('trip', '來回', '來回', f.trip === '來回')
      + chipBtn('trip', '單程', '單程', f.trip === '單程')
      + chipBtn('belowOnly', 'toggle', '只看達標', f.belowOnly)
      + (mapWish.codes.length ? chipBtn('wishOnly', 'toggle', '⭐ 地圖想去 (' + mapWish.codes.length + ')', f.wishOnly) : '')
      + chipBtn('origin', f.origin === 'RMQ' ? 'all' : 'RMQ', '台中出發', f.origin === 'RMQ')
      + (expiredCount > 0 ? chipBtn('showExpired', 'toggle', '含過期 (' + expiredCount + ')', f.showExpired) : '')
      + (f.dest !== 'all' ? '<button type="button" class="chip active" data-act="clear-dest">✕ ' + esc(f.dest) + '</button>' : '')
      + '</div>';

    if (state.filterOpen) {
      html += '<div class="filter-box" style="margin-bottom:10px"><div class="stack-sm">'
        + '<div class="field-grid collapse-xs">'
        + '<div><label class="field-label">排序方式</label><select class="select" data-act="set-filter" data-key="sort">'
        + opt('net', '實付最低（含行李／回饋／交通）', f.sort)
        + opt('price', '票面最低', f.sort)
        + opt('diff', '低於目標最多', f.sort)
        + opt('dep', '出發日最近', f.sort)
        + opt('checked', '最新查詢時間', f.sort)
        + '</select></div>'
        + '<div><label class="field-label">出發地</label><select class="select" data-act="set-filter" data-key="origin">'
        + opt('all', '全部出發地', f.origin)
        + opt('TPE', 'TPE 桃園', f.origin)
        + opt('RMQ', 'RMQ 台中', f.origin)
        + opt('other', '其他 (TSA/KHH)', f.origin)
        + '</select></div>'
        + '</div>'
        + '<div class="field-grid">'
        + '<div><label class="field-label">出發月份</label><select class="select" data-act="set-filter" data-key="month">'
        + opt('all', '全部月份', f.month)
        + months.map(function (m) { return opt(m, m, f.month); }).join('')
        + '</select></div>'
        + '<div><label class="field-label">區域</label><select class="select" data-act="set-filter" data-key="region">'
        + opt('all', '全部區域', f.region)
        + regions.map(function (rg) { return opt(rg, rg, f.region); }).join('')
        + '</select></div>'
        + '</div>'
        + '<div class="row-between"><div class="chip-wrap">'
        + chipBtn('carrier', 'all', '全部航空', f.carrier === 'all')
        + chipBtn('carrier', '廉航', '廉航', f.carrier === '廉航')
        + chipBtn('carrier', '傳航', '傳航', f.carrier === '傳航')
        + '</div><button type="button" class="btn btn-sm" data-act="reset-filters">重設</button></div>'
        + '</div></div>';
    }

    if (!visible.length) {
      html += '<div class="empty-box">目前篩選條件下沒有符合的低價快照，試試放寬篩選或到「即時查」搜尋新票價。</div></div>';
      return html;
    }

    html += '<div class="card-grid-2">' + visible.map(function (g) {
      return renderSnapshotCard(g, Boolean(wishCodeSet[g.latest.dest]));
    }).join('') + '</div>';
    if (remain > 0) {
      html += '<div style="margin-top:12px;text-align:center"><button type="button" class="btn btn-soft" data-act="more-snaps">顯示更多（還有 ' + remain + ' 筆）</button></div>';
    }
    html += '</div>';
    return html;
  }

  function renderSnapshotCard(g, isMapWish) {
    const s = g.latest;
    const net = g.netObj;
    const urls = buildExternalUrls({
      mode: s.tripType === '單程' ? 'oneway' : 'roundtrip',
      o1: s.origin,
      d1: s.dest,
      dep: s.depDate,
      ret: s.retDate
    });
    const hols = findOverlappingHolidays(s.depDate, s.retDate);
    const sortByPrice = state.filters.sort === 'price';
    const mainPrice = sortByPrice ? s.price : net.net;
    const subCaption = sortByPrice
      ? ('實付約 ' + fmtMoney(net.net))
      : ('票面 ' + fmtMoney(s.price) + (net.bag ? (' +行李 ' + fmtMoney(net.bag)) : '') + (net.cashback ? (' -回饋 ' + fmtMoney(net.cashback)) : '') + (net.transfer ? (' +交通 ' + fmtMoney(net.transfer)) : ''));

    let deltaPill = '';
    if (g.delta < 0) deltaPill = '<span class="pill pill-green">↓ ' + fmtMoney(Math.abs(g.delta)) + '</span>';
    else if (g.delta > 0) deltaPill = '<span class="pill pill-red">↑ ' + fmtMoney(g.delta) + '</span>';

    const dateStr = s.tripType === '單程'
      ? (shortDate(s.depDate) + ' (' + weekdayLabel(s.depDate) + ')')
      : (shortDate(s.depDate) + ' (' + weekdayLabel(s.depDate) + ') → ' + shortDate(s.retDate) + ' (' + weekdayLabel(s.retDate) + ')' + (s.stayDays ? ' · ' + s.stayDays + '天' : ''));

    const destTitle = s.destName || getAirportName(s.dest);
    const snapAttr = ' data-o="' + esc(s.origin) + '" data-d="' + esc(s.dest) + '" data-dn="' + esc(destTitle) + '" data-t="' + esc(s.tripType) + '" data-dep="' + esc(s.depDate) + '" data-ret="' + esc(s.retDate) + '" data-p="' + esc(s.price) + '" data-al="' + esc(s.airline || '') + '"';

    // 至多 1~2 枚高辨識登機印章，避免標籤牆雜訊
    let statusStamp = '';
    if (g.expired) {
      statusStamp = '<span class="bp-stamp bp-stamp-muted">已過出發日</span>';
    } else if (s.belowTarget) {
      statusStamp = '<span class="bp-stamp bp-stamp-hit">✓ 低於目標</span>';
    } else if (g.isRouteMin) {
      statusStamp = '<span class="bp-stamp bp-stamp-warn">航線最低</span>';
    }

    return '<article class="snap-card' + (s.belowTarget ? ' below' : '') + (g.expired ? ' expired' : '') + '">'
      + '<div class="bp-body">'
      + '<div class="snap-top">'
      + '<div class="bp-route-block">'
      + '<div class="bp-iata-arc">'
      + '<span class="bp-code mono">' + esc(s.origin) + '</span>'
      + '<span class="bp-arc-line" aria-hidden="true">✈</span>'
      + '<span class="bp-code mono">' + esc(s.dest) + '</span>'
      + '</div>'
      + '<div class="bp-city-line">'
      + '<span>' + esc(destTitle) + '</span>'
      + '<span style="opacity:.45">·</span>'
      + '<span>' + esc(s.tripType) + '</span>'
      + (isMapWish ? '<span class="bp-stamp bp-stamp-wish">★ 想去</span>' : '')
      + statusStamp
      + '</div>'
      + '</div>'
      + '<div class="snap-price-col">'
      + '<div class="snap-price-main mono">' + fmtMoney(mainPrice) + '</div>'
      + '<div class="snap-price-sub tabular">' + esc(subCaption) + '</div>'
      + (s.target > 0 ? '<div class="snap-price-sub tabular">目標 ' + fmtMoney(s.target) + '</div>' : '')
      + '</div></div>'
      + '<div class="snap-mid">'
      + '<span class="snap-dates tabular">' + esc(dateStr) + '</span>'
      + '<span class="snap-carrier-meta">' + esc(s.airline) + ' <span class="pill ' + (s.carrierType === '廉航' ? 'pill-amber' : 'pill-neutral') + '">' + esc(s.carrierType) + '</span></span>'
      + '</div>'
      + (hols.length ? '<div style="margin-top:6px"><span class="pill pill-amber">⚠️ 撞期：' + esc(hols.map(function (h) { return h.name; }).join('、')) + '</span></div>' : '')
      + '</div>'
      + '<div class="bp-tear" aria-hidden="true"></div>'
      + '<div class="bp-stub">'
      + '<div class="snap-foot">'
      + '<div class="sparkline-wrap">'
      + renderSparkline(g.sparkPrices)
      + deltaPill
      + '<span class="snap-checked tabular">' + esc(s.checkedAt ? s.checkedAt.slice(5, 16) : '-') + '</span>'
      + '</div>'
      + '<div class="row-wrap">'
      + (!g.expired ? '<button type="button" class="btn btn-soft btn-sm" data-act="recheck-snap"' + snapAttr + '>⚡ 重查</button>' : '')
      + '<a class="ext-link-pill" href="' + esc(urls.gfUrl) + '" target="_blank" rel="noopener noreferrer">GF ↗</a>'
      + '<a class="ext-link-pill" href="' + esc(urls.skyUrl) + '" target="_blank" rel="noopener noreferrer">Sky ↗</a>'
      + (!g.expired ? '<button type="button" class="ext-link-pill" data-act="snap-to-cd"' + snapAttr + ' title="加入秘密基地倒數">📅</button>' : '')
      + '<button type="button" class="ext-link-pill" data-act="snap-to-note"' + snapAttr + ' title="存到秘密基地雲端便籤">📌</button>'
      + '</div></div></div></article>';
  }

  function chipBtn(key, val, label, active) {
    return '<button type="button" class="chip' + (active ? ' active' : '') + '" data-act="chip-filter" data-key="' + esc(key) + '" data-val="' + esc(val) + '">' + esc(label) + '</button>';
  }

  function opt(val, label, cur) {
    return '<option value="' + esc(val) + '"' + (cur === val ? ' selected' : '') + '>' + esc(label) + '</option>';
  }

  /* ==================== Tab 2: 即時查價 ==================== */

  function renderLiveTab() {
    const el = document.getElementById('tab-live');
    if (!el) return;
    const f = state.liveForm;
    const isOneWay = f.mode === 'oneway';
    const isOpenJaw = f.mode === 'openjaw';
    const stayNights = (!isOneWay && f.dep && f.ret) ? daysBetween(f.dep, f.ret) : 0;

    // Presets: 先列重點追蹤、再列台日地圖想去星標、最後列常用組合
    const presets = [];
    (state.data.watchlist || []).forEach(function (w) {
      if (w.status === '暫停') return;
      const out = parseRoute(w.outboundRoute);
      const ret = parseRoute(w.returnRoute);
      if (!out.o || !out.d) return;
      const pairs = getDatePairsForWatch(w);
      const p = pairs[getDefaultWatchPairIndex(w, pairs)];
      presets.push({
        label: '★ ' + out.o + '→' + out.d + (ret.o ? '/' + ret.o + '→' + ret.d : ''),
        mode: (out.o !== ret.d || out.d !== ret.o) ? 'openjaw' : 'roundtrip',
        o1: out.o, d1: out.d, d2: ret.o || out.d, o2: ret.d || out.o,
        dep: p ? p.dep : f.dep,
        ret: p ? p.ret : f.ret
      });
    });
    const mapWish = getMapWishDestinations();
    mapWish.items.slice(0, 6).forEach(function (item) {
      const origin = RMQ_DIRECT_CODES.indexOf(item.code) >= 0 ? 'RMQ' : 'TPE';
      if (!presets.some(function (x) { return x.mode === 'roundtrip' && x.o1 === origin && x.d1 === item.code; })) {
        presets.push({
          label: '⭐ 想去·' + item.prefs.slice(0, 2).join('/') + ' (' + item.code + ')',
          mode: 'roundtrip',
          o1: origin, d1: item.code, d2: item.code, o2: origin
        });
      }
    });
    [
      { label: '福岡進・岡山回', mode: 'openjaw', o1: 'TPE', d1: 'FUK', d2: 'OKJ', o2: 'TPE' },
      { label: '台中→神戶/關西回', mode: 'openjaw', o1: 'RMQ', d1: 'UKB', d2: 'KIX', o2: 'TPE' },
      { label: '關西進・成田出', mode: 'openjaw', o1: 'TPE', d1: 'KIX', d2: 'NRT', o2: 'TPE' },
      { label: '札幌進・函館出', mode: 'openjaw', o1: 'TPE', d1: 'CTS', d2: 'HKD', o2: 'TPE' },
      { label: '台中→沖繩來回', mode: 'roundtrip', o1: 'RMQ', d1: 'OKA', d2: 'OKA', o2: 'RMQ' }
    ].forEach(function (d) {
      if (!presets.some(function (x) { return x.o1 === d.o1 && x.d1 === d.d1 && x.d2 === d.d2 && x.o2 === d.o2; })) {
        presets.push(d);
      }
    });

    const meta = state.data.meta || {};
    const quotaText = state.legacyBackend
      ? '尚未部署後端 v5（僅可使用外連網站或複製 Gemini 指令）'
      : ('SerpApi ' + (meta.hasSerp ? ((meta.serpUsed || 0) + '/' + (meta.serpLimit || 240)) : '未設金鑰')
        + ' ｜ Gemini ' + (meta.hasGemini ? ('今日 ' + (meta.geminiUsedToday || 0) + '/' + (meta.geminiLimit || 60)) : '未設金鑰'));

    let html = '<div class="stack">'
      + '<div class="panel">'
      + '<div class="segmented" style="margin-bottom:10px">'
      + '<button type="button" class="seg-btn' + (isOpenJaw ? ' active' : '') + '" data-act="live-mode" data-mode="openjaw">不同點進出 (開口)</button>'
      + '<button type="button" class="seg-btn' + (f.mode === 'roundtrip' ? ' active' : '') + '" data-act="live-mode" data-mode="roundtrip">來回</button>'
      + '<button type="button" class="seg-btn' + (isOneWay ? ' active' : '') + '" data-act="live-mode" data-mode="oneway">單程</button>'
      + '</div>'
      + '<div class="chip-row" style="margin-bottom:10px">' + presets.map(function (p, i) {
        return '<button type="button" class="chip" data-act="live-preset" data-pi="' + i + '">' + esc(p.label) + '</button>';
      }).join('') + '</div>';

    // 儲存 presets 供事件取用
    state._livePresets = presets;

    html += '<div class="route-row">'
      + '<div><label class="field-label">去程出發地</label><select class="select" data-act="live-input" data-k="o1">' + originOptionsHtml(f.o1) + '</select></div>'
      + '<button type="button" class="swap-btn" data-act="live-swap" title="對調航段">⇄</button>'
      + '<div><label class="field-label">去程目的地</label><select class="select" data-act="live-input" data-k="d1">' + destOptionsHtml(f.d1) + '</select></div>'
      + '</div>';

    if (isOpenJaw) {
      html += '<div class="route-row" style="margin-top:8px">'
        + '<div><label class="field-label">回程出發地 (日本)</label><select class="select" data-act="live-input" data-k="d2">' + destOptionsHtml(f.d2) + '</select></div>'
        + '<div style="width:38px;text-align:center;font-size:12px;color:var(--ink-muted);padding-bottom:10px">→</div>'
        + '<div><label class="field-label">回程返抵地 (台灣)</label><select class="select" data-act="live-input" data-k="o2">' + originOptionsHtml(f.o2) + '</select></div>'
        + '</div>';
    }

    html += '<div class="field-grid collapse-xs" style="margin-top:10px">'
      + '<div><label class="field-label">去程日期 <span id="depWdLabel" style="color:var(--primary)">(' + weekdayLabel(f.dep) + ')</span></label>'
      + '<input class="input tabular" type="date" min="' + todayStr() + '" value="' + esc(f.dep) + '" data-act="live-input" data-k="dep">'
      + '<div class="nudge-row">'
      + nudgeBtn('dep', -7, '-7天') + nudgeBtn('dep', -1, '-1天') + nudgeBtn('dep', 1, '+1天') + nudgeBtn('dep', 7, '+7天')
      + '</div></div>';

    if (!isOneWay) {
      html += '<div><label class="field-label">回程日期 <span id="retWdLabel" style="color:var(--primary)">(' + weekdayLabel(f.ret) + (stayNights > 0 ? ' · ' + stayNights + '晚' : '') + ')</span></label>'
        + '<input class="input tabular" type="date" min="' + esc(f.dep) + '" value="' + esc(f.ret) + '" data-act="live-input" data-k="ret">'
        + '<div class="chip-row" style="margin-top:5px">'
        + [3, 4, 5, 6, 7, 8, 9].map(function (n) {
          return '<button type="button" class="chip' + (stayNights === n ? ' active' : '') + '" style="padding:3px 9px;font-size:11px" data-act="live-nights" data-n="' + n + '">' + n + '晚</button>';
        }).join('')
        + '</div></div>';
    }
    html += '</div>';

    html += '<div id="liveHolidayHint" style="margin-top:10px">' + renderLiveHolidayHint() + '</div>';

    html += '<div class="field-grid" style="margin-top:10px">'
      + '<label class="row-wrap" style="font-size:12.5px;font-weight:700;cursor:pointer"><input type="checkbox" ' + (f.nonstop ? 'checked ' : '') + 'data-act="live-nonstop"> 只查直飛航班</label>'
      + '<div><select class="select" data-act="live-input" data-k="engine">'
      + opt('auto', '引擎：自動（SerpApi → Gemini）', f.engine)
      + opt('serpapi', '僅用 SerpApi（Google Flights）', f.engine)
      + opt('gemini', '僅用 Gemini 連網估價', f.engine)
      + '</select></div>'
      + '</div>';

    html += '<div style="margin-top:6px;font-size:11px;color:var(--ink-muted)">' + esc(quotaText) + '</div>'
      + '<div class="row-wrap" style="margin-top:10px">'
      + '<button type="button" class="btn btn-primary btn-lg" style="flex:1" data-act="run-live" ' + (state.liveSearching ? 'disabled' : '') + '>'
      + (state.liveSearching ? '正在即時查價中，請稍候...' : '⚡ 立即查價') + '</button>'
      + (state.liveResult && state.liveResult.fromCache ? '<button type="button" class="btn" data-act="run-live-force" ' + (state.liveSearching ? 'disabled' : '') + '>強制重查</button>' : '')
      + '</div></div>';

    if (state.liveResult) {
      html += renderLiveResultBox(state.liveResult);
    }

    html += '<div id="liveLinksBox">' + renderLiveExternalBox() + '</div>';

    if (state.recent && state.recent.length) {
      html += '<div class="panel"><div class="row-between" style="margin-bottom:8px"><h2 class="section-title">最近查詢</h2><button type="button" class="btn btn-sm" data-act="clear-recent">清除</button></div>'
        + '<div class="chip-wrap">' + state.recent.map(function (r, idx) {
          const desc = r.mode === 'oneway'
            ? (r.o1 + '→' + r.d1 + ' ' + shortDate(r.dep))
            : (r.mode === 'openjaw' ? (r.o1 + '→' + r.d1 + '/' + r.d2 + '→' + r.o2 + ' ' + shortDate(r.dep)) : (r.o1 + '↔' + r.d1 + ' ' + shortDate(r.dep) + '-' + shortDate(r.ret)));
          return '<button type="button" class="chip" data-act="use-recent" data-ri="' + idx + '">' + esc(desc) + '</button>';
        }).join('') + '</div></div>';
    }

    html += '</div>';
    el.innerHTML = html;
  }

  function originOptionsHtml(selected) {
    return TW_ORIGINS.map(function (o) {
      return '<option value="' + o.code + '"' + (o.code === selected ? ' selected' : '') + '>' + o.code + ' ' + esc(o.name) + '</option>';
    }).join('');
  }

  function destOptionsHtml(selected) {
    const groups = {};
    getTargetsList().forEach(function (t) {
      const rg = t.region || '其他';
      if (!groups[rg]) groups[rg] = [];
      groups[rg].push(t);
    });
    return Object.keys(groups).map(function (rg) {
      return '<optgroup label="' + esc(rg) + '">' + groups[rg].map(function (t) {
        const tc = RMQ_DIRECT_CODES.indexOf(t.code) >= 0 ? ' [台中直飛]' : '';
        return '<option value="' + esc(t.code) + '"' + (t.code === selected ? ' selected' : '') + '>' + esc(t.code + ' ' + t.name + tc) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }

  function nudgeBtn(k, d, label) {
    return '<button type="button" class="btn btn-sm" style="flex:1" data-act="live-nudge" data-k="' + k + '" data-d="' + d + '">' + label + '</button>';
  }

  function renderLiveHolidayHint() {
    const f = state.liveForm;
    const hols = findOverlappingHolidays(f.dep, f.mode === 'oneway' ? f.dep : f.ret);
    if (!hols.length) return '';
    return '<div class="pill pill-amber" style="white-space:normal;padding:6px 10px;border-radius:10px">'
      + '⚠️ 查詢日期撞期：' + esc(hols.map(function (h) { return h.name + ' (' + h.range + ')'; }).join('；'))
      + '</div>';
  }

  function renderLiveExternalBox() {
    const f = state.liveForm;
    const urls = buildExternalUrls(f);
    return '<div class="panel"><div class="section-head" style="margin-bottom:8px"><h2 class="section-title">外連比價 & 航司官網</h2><span class="section-sub">自動帶入上方航段日期</span></div>'
      + '<div class="chip-wrap" style="margin-bottom:10px">'
      + '<a class="btn btn-soft" href="' + esc(urls.gfUrl) + '" target="_blank" rel="noopener noreferrer">Google Flights ↗</a>'
      + (urls.gfOutUrl ? '<a class="btn btn-sm" href="' + esc(urls.gfOutUrl) + '" target="_blank" rel="noopener noreferrer">GF 去程 ↗</a>' : '')
      + (urls.gfRetUrl ? '<a class="btn btn-sm" href="' + esc(urls.gfRetUrl) + '" target="_blank" rel="noopener noreferrer">GF 回程 ↗</a>' : '')
      + '<a class="btn btn-soft" href="' + esc(urls.skyUrl) + '" target="_blank" rel="noopener noreferrer">Skyscanner ↗</a>'
      + '<a class="btn" href="' + esc(urls.tripUrl) + '" target="_blank" rel="noopener noreferrer">Trip.com ↗</a>'
      + '<button type="button" class="btn" data-act="copy-gemini-prompt">複製 Gemini 查價指令</button>'
      + '<a class="btn" href="https://gemini.google.com/" target="_blank" rel="noopener noreferrer">開 Gemini ↗</a>'
      + '</div>'
      + '<div class="chip-row">' + AIRLINE_LINKS.map(function (al) {
        return '<a class="chip" href="' + esc(al.url) + '" target="_blank" rel="noopener noreferrer">' + esc(al.name) + ' ↗</a>';
      }).join('') + '</div></div>';
  }

  function renderLiveResultBox(res) {
    if (!res.ok) {
      return '<div class="panel" style="border-color:var(--crimson)"><div style="font-weight:800;color:var(--crimson)">查價失敗</div><div style="font-size:13px;margin-top:4px">' + esc(res.error || '未知錯誤') + '</div></div>';
    }
    const q = res.query || state.liveForm;
    const tMap = getTargetMap();
    const tgt = tMap[q.d1];
    const targetAmt = q.mode === 'oneway' ? (tgt && tgt.targetOneWay) : (tgt && tgt.targetRoundTrip);

    const anyLcc = (res.legs || []).some(function (lg) { return lg.cheapest && lg.cheapest.carrierType === '廉航'; });
    const netSummary = res.total > 0 ? calcNetCost({
      fare: res.total,
      tripType: q.mode === 'oneway' ? '單程' : '來回',
      carrierType: anyLcc ? '廉航' : '傳航',
      origin1: q.o1,
      origin2: q.mode === 'openjaw' ? q.o2 : q.o1
    }) : null;

    let html = '<div class="stack-sm">';

    // 總覽卡片
    html += '<div class="panel">'
      + '<div class="row-between">'
      + '<div class="row-wrap">'
      + '<span class="pill ' + (res.engine === 'gemini' ? 'pill-amber' : 'pill-green') + '">' + (res.engine === 'gemini' ? ('🤖 Gemini 參考價' + (res.model ? ' · ' + esc(res.model) : '')) : '✈️ Google Flights 即時') + '</span>'
      + (res.fromCache ? '<span class="pill pill-neutral">快取</span>' : '')
      + (res.confidence ? '<span class="pill pill-sky">可信度 ' + esc(res.confidence) + '</span>' : '')
      + '</div>'
      + '<div class="tabular" style="font-size:20px;font-weight:800;color:var(--primary)">' + (res.total > 0 ? fmtMoney(res.total) : '查無完整報價') + '</div>'
      + '</div>';

    if (netSummary) {
      const diffTxt = targetAmt ? (res.total <= targetAmt ? ('低於 ' + q.d1 + ' 目標 ' + fmtMoney(targetAmt - res.total)) : ('高於目標 ' + fmtMoney(res.total - targetAmt))) : '';
      html += '<div style="margin-top:6px;font-size:12px;color:var(--ink-sub)">'
        + '預估實付 <strong>' + fmtMoney(netSummary.net) + '</strong>'
        + (netSummary.bag ? '（含廉航行李 ' + fmtMoney(netSummary.bag) + '）' : '')
        + (diffTxt ? ' ｜ ' + esc(diffTxt) : '')
        + '</div>';
    }
    if (res.note) {
      html += '<div style="margin-top:6px;font-size:12px;color:var(--ink-muted)">' + esc(res.note) + '</div>';
    }

    // 開口組合更新到重點追蹤 ＋ 一鍵存基地倒數／便籤
    html += '<div class="row-wrap" style="margin-top:10px">';
    if (q.mode === 'openjaw' && res.total > 0) {
      const wl = (state.data.watchlist || []);
      const matchIdx = wl.findIndex(function (w) {
        const o = parseRoute(w.outboundRoute);
        const r = parseRoute(w.returnRoute);
        return o.o === q.o1 && o.d === q.d1 && r.o === q.d2 && r.d === q.o2;
      });
      const bestDates = q.dep + ' → ' + q.ret;
      html += (matchIdx >= 0
        ? '<button type="button" class="btn btn-primary btn-sm" data-act="apply-watch-live" data-wi="' + matchIdx + '" data-price="' + res.total + '" data-dates="' + esc(bestDates) + '" data-detail="' + esc(res.detail) + '">更新到「' + esc(wl[matchIdx].name) + '」</button>'
        : '<button type="button" class="btn btn-soft btn-sm" data-act="create-watch-from-live" data-price="' + res.total + '" data-dates="' + esc(bestDates) + '" data-detail="' + esc(res.detail) + '">＋ 存成新的重點追蹤</button>');
    }
    html += '<button type="button" class="btn btn-sm" data-act="live-to-cd">📅 加基地倒數</button>'
      + '<button type="button" class="btn btn-sm" data-act="live-to-note">📌 存基地便籤</button>'
      + '</div>';
    html += '</div>';

    // 各航段卡片
    (res.legs || []).forEach(function (leg, li) {
      const canSaveSnap = TW_CODES.indexOf(leg.o) >= 0;
      html += '<div class="leg-card">'
        + '<div class="row-between" style="margin-bottom:6px">'
        + '<div><strong>' + esc(leg.label) + ' ' + esc(leg.o + ' → ' + leg.d) + '</strong> <span style="font-size:12px;color:var(--ink-muted)">' + esc(leg.date + (leg.retDate ? ' ～ ' + leg.retDate : '')) + '</span></div>'
        + (leg.gfUrl ? '<a class="btn btn-sm" href="' + esc(leg.gfUrl) + '" target="_blank" rel="noopener noreferrer">GF ↗</a>' : '')
        + '</div>';

      if (leg.insights && (leg.insights.lowest || (leg.insights.range && leg.insights.range.length === 2))) {
        const rg = leg.insights.range && leg.insights.range.length === 2 ? (fmtMoney(leg.insights.range[0]) + ' ～ ' + fmtMoney(leg.insights.range[1])) : '';
        html += '<div class="insight-bar"><span>價格水位：<strong>' + esc(leg.insights.level || '-') + '</strong></span>' + (rg ? '<span>一般區間：' + esc(rg) + '</span>' : '') + '</div>';
      }

      if (!leg.flights || !leg.flights.length) {
        html += '<div style="padding:10px 0;font-size:12.5px;color:var(--ink-muted)">未查到可顯示的直飛票價，請點擊下方 Google Flights 或改取消「只查直飛」。</div>';
      } else {
        html += leg.flights.map(function (fl, fi) {
          const tripType = leg.retDate ? '來回' : '單程';
          const flNet = fl.price > 0 ? calcNetCost({
            fare: fl.price, tripType: tripType, carrierType: fl.carrierType, airline: fl.airline, origin1: leg.o, origin2: leg.o
          }) : null;
          const timeLine = [fl.dep && fl.arr ? (fl.dep + ' → ' + fl.arr) : '', fmtMinutes(fl.duration), fl.stops > 0 ? ('轉機 ' + fl.stops + ' 次') : '直飛'].filter(Boolean).join(' · ');
          return '<div class="flight-item">'
            + '<div style="min-width:0">'
            + '<div class="flight-airline">'
            + (fl.logo ? '<img class="flight-logo" src="' + esc(fl.logo) + '" alt="">' : '')
            + '<span>' + esc(fl.airline || '未知航空') + '</span>'
            + (fl.flightNo ? '<span class="mono" style="font-size:11px;color:var(--ink-muted)">' + esc(fl.flightNo) + '</span>' : '')
            + '<span class="pill ' + (fl.carrierType === '廉航' ? 'pill-amber' : 'pill-neutral') + '">' + esc(fl.carrierType) + '</span>'
            + '</div>'
            + '<div class="flight-detail">' + esc(timeLine) + (flNet ? (' ｜ 實付約 ' + fmtMoney(flNet.net)) : '') + '</div>'
            + '</div>'
            + '<div class="flight-buy">'
            + '<div class="flight-price tabular">' + (fl.price > 0 ? fmtMoney(fl.price) : '無報價') + '</div>'
            + (canSaveSnap && fl.price > 0 ? '<button type="button" class="btn btn-soft btn-sm" data-act="save-live-snap" data-li="' + li + '" data-fi="' + fi + '">存入快照</button>' : '')
            + '</div></div>';
        }).join('');
      }
      html += '</div>';
    });

    if (res.sources && res.sources.length) {
      html += '<div class="panel"><div style="font-size:12px;font-weight:700;margin-bottom:6px">Gemini 參考來源</div><div class="chip-wrap">'
        + res.sources.map(function (s) {
          return '<a class="chip" href="' + esc(s.uri) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title || s.uri) + ' ↗</a>';
        }).join('') + '</div></div>';
    }

    html += '</div>';
    return html;
  }

  /* ==================== Tab 3: 目標價與連假 ==================== */

  function renderManageTab() {
    const el = document.getElementById('tab-manage');
    if (!el) return;
    const sub = state.manageSub === 'holidays' ? 'holidays' : 'targets';
    const listLen = getTargetsList().length;

    const switcherHtml = '<div class="segmented">'
      + '<button type="button" class="seg-btn' + (sub === 'targets' ? ' active' : '') + '" data-act="manage-sub" data-val="targets">🎯 目標價設定 (' + listLen + ')</button>'
      + '<button type="button" class="seg-btn' + (sub === 'holidays' ? ' active' : '') + '" data-act="manage-sub" data-val="holidays">📅 連假與日本旺季</button>'
      + '</div>';

    if (sub === 'holidays') {
      el.innerHTML = '<div class="stack">' + switcherHtml + buildHolidaysHtml() + '</div>';
    } else {
      el.innerHTML = '<div class="stack" id="targetsWrap">' + switcherHtml + buildTargetsShellHtml() + '</div>';
      renderTargetsListOnly();
    }
    renderStickySaveBar();
  }

  function buildHolidaysHtml() {
    const today = todayStr();
    const list = getAllHolidays().filter(function (h) {
      if (state.holidayFilter === 'upcoming') return (h.end || h.start || '9999') >= today;
      if (state.holidayFilter === 'tw') return h.tag === '台灣連假';
      if (state.holidayFilter === 'jp') return h.tag === '日本旺季' || h.tag === '暑假';
      return true;
    });

    let html = '<div class="section-head"><div><h2 class="section-title">連假與日本旺季避雷指南</h2><div class="section-sub">含 2026 年末、2027 台灣連假與日本黃金週／盂蘭盆節</div></div></div>'
      + '<div class="chip-row">'
      + holChip('all', '全部')
      + holChip('upcoming', '即將到來')
      + holChip('tw', '台灣連假')
      + holChip('jp', '日本旺季 / 暑假')
      + '</div>';

    if (!list.length) {
      html += '<div class="empty-box">目前篩選條件下沒有符合的檔期。</div>';
    } else {
      html += '<div class="card-grid-2">' + list.map(function (h) {
        const end = h.end || h.start;
        const past = Boolean(end && end < today);
        const ongoing = Boolean(h.start && end && h.start <= today && today <= end);
        const diff = h.start ? daysBetween(today, h.start) : 0;
        const cdText = !h.start ? '參考檔期' : (ongoing ? '進行中' : (past ? '已結束' : ('還有 ' + diff + ' 天')));
        const cdCls = !h.start ? 'pill-neutral' : (ongoing ? 'pill-red' : (past ? 'pill-neutral' : (diff <= 45 ? 'pill-amber' : 'pill-blue')));
        const tagCls = h.tag === '台灣連假' ? 'pill-sky' : 'pill-amber';
        return '<article class="holiday-card' + (past ? ' past' : '') + '">'
          + '<div class="row-between">'
          + '<div class="row-wrap"><span class="pill ' + tagCls + '">' + esc(h.tag) + '</span>'
          + (h.days ? '<span class="pill pill-neutral">' + esc(h.days) + '</span>' : '')
          + '</div>'
          + '<span class="pill ' + cdCls + '">' + esc(cdText) + '</span>'
          + '</div>'
          + '<div style="margin-top:6px;font-size:15px;font-weight:800">' + esc(h.name) + '</div>'
          + '<div class="tabular" style="font-size:12.5px;color:var(--primary);font-weight:700;margin-top:2px">' + esc(h.range) + '</div>'
          + (h.tip ? '<div class="holiday-tip">' + esc(h.tip) + '</div>' : '')
          + (!past && h.start ? '<div style="margin-top:9px"><button type="button" class="btn btn-soft btn-sm" data-act="use-holiday" data-start="' + esc(h.start) + '" data-end="' + esc(end) + '">用這段去查票 ⚡</button></div>' : '')
          + '</article>';
      }).join('') + '</div>';
    }
    return html;
  }

  function holChip(val, label) {
    return '<button type="button" class="chip' + (state.holidayFilter === val ? ' active' : '') + '" data-act="hol-filter" data-val="' + val + '">' + label + '</button>';
  }

  function buildTargetsShellHtml() {
    const list = getTargetsList();
    const regions = [];
    list.forEach(function (t) { if (t.region && regions.indexOf(t.region) < 0) regions.push(t.region); });

    return '<div id="targetsToolbar" class="stack-sm">'
      + '<div class="section-head"><div><h2 class="section-title">目標價設定 (' + list.length + ' 機場)</h2><div class="section-sub">調整後按下方「儲存變更」批次寫入試算表</div></div></div>'
      + '<input id="targetSearchInput" class="input" type="search" placeholder="搜尋機場代碼 / 名稱 / 航空（例：FUK、熊本、星宇）" value="' + esc(state.targetQuery) + '">'
      + '<div class="chip-row">'
      + '<button type="button" class="chip' + (state.targetMode === 'enabled' ? ' active' : '') + '" data-act="tgt-mode" data-val="enabled">已啟用監控</button>'
      + '<button type="button" class="chip' + (state.targetMode === 'rmq' ? ' active' : '') + '" data-act="tgt-mode" data-val="rmq">台中可直飛</button>'
      + '<button type="button" class="chip' + (state.targetMode === 'all' ? ' active' : '') + '" data-act="tgt-mode" data-val="all">全部機場</button>'
      + '</div>'
      + '<div class="chip-row">'
      + '<button type="button" class="chip' + (state.targetRegion === 'all' ? ' active' : '') + '" data-act="tgt-region" data-val="all">全部區域</button>'
      + regions.map(function (rg) {
        return '<button type="button" class="chip' + (state.targetRegion === rg ? ' active' : '') + '" data-act="tgt-region" data-val="' + esc(rg) + '">' + esc(rg) + '</button>';
      }).join('')
      + '</div>'
      + '</div>'
      + '<div id="targetsList" class="card-grid-2"></div>';
  }

  function effectiveTarget(t) {
    const d = state.targetDraft[t.code];
    return {
      rt: d && d.rt != null ? d.rt : t.targetRoundTrip,
      ow: d && d.ow != null ? d.ow : t.targetOneWay,
      enabled: d && typeof d.enabled === 'boolean' ? d.enabled : t.enabled
    };
  }

  function isTargetDirty(t) {
    const d = state.targetDraft[t.code];
    if (!d) return false;
    return d.rt !== t.targetRoundTrip || d.ow !== t.targetOneWay || d.enabled !== t.enabled;
  }

  function parseRangeLow(cheapRange) {
    const m = String(cheapRange || '').replace(/,/g, '').match(/(\d{3,6})/);
    return m ? Number(m[1]) : 0;
  }

  function renderTargetsListOnly() {
    const box = document.getElementById('targetsList');
    if (!box) return;
    const q = state.targetQuery.trim().toLowerCase();
    const today = todayStr();

    // 各目的地目前未過期快照最低來回
    const snapLowMap = {};
    (state.data.snapshots || []).forEach(function (s) {
      if (s.tripType !== '來回' || (s.depDate && s.depDate < today)) return;
      if (!snapLowMap[s.dest] || s.price < snapLowMap[s.dest]) snapLowMap[s.dest] = s.price;
    });

    const filtered = getTargetsList().filter(function (t) {
      const eff = effectiveTarget(t);
      if (state.targetMode === 'enabled' && !eff.enabled && !isTargetDirty(t)) return false;
      if (state.targetMode === 'rmq' && RMQ_DIRECT_CODES.indexOf(t.code) < 0 && (t.origins || '').indexOf('台中') < 0) return false;
      if (state.targetRegion !== 'all' && t.region !== state.targetRegion) return false;
      if (q) {
        const hay = [t.code, t.name, t.region, t.origins, t.airlines, t.note].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    if (!filtered.length) {
      box.innerHTML = '<div class="empty-box">找不到符合的機場設定。</div>';
      return;
    }

    box.innerHTML = filtered.map(function (t) {
      const eff = effectiveTarget(t);
      const dirty = isTargetDirty(t);
      const isRmq = RMQ_DIRECT_CODES.indexOf(t.code) >= 0;
      const rangeLow = parseRangeLow(t.cheapRange);
      const curSnapLow = snapLowMap[t.code] || 0;
      return '<article class="target-card' + (dirty ? ' dirty' : '') + '" data-tcode="' + esc(t.code) + '">'
        + '<div class="row-between">'
        + '<div class="row-wrap"><span class="pill pill-blue">' + esc(t.region) + '</span>'
        + '<strong class="mono">' + esc(t.code) + '</strong><strong>' + esc(t.name) + '</strong>'
        + (isRmq ? '<span class="pill pill-sky">台中直飛</span>' : '')
        + '</div>'
        + '<button type="button" class="chip' + (eff.enabled ? ' active' : '') + '" data-act="tgt-toggle" data-code="' + esc(t.code) + '">' + (eff.enabled ? '監控中' : '已停用') + '</button>'
        + '</div>'
        + '<div style="margin-top:5px;font-size:11.5px;color:var(--ink-muted)">出發地：' + esc(t.origins || '-') + (t.flightTime ? ' · ' + esc(t.flightTime) : '') + (t.cheapRange ? ' · 便宜區間 ' + esc(t.cheapRange) : '') + '</div>'
        + '<div style="margin-top:3px;font-size:11.5px;color:var(--ink-sub)">'
        + '歷史最低：<strong>' + (t.histLow > 0 ? fmtMoney(t.histLow) : '-') + '</strong>'
        + (curSnapLow > 0 ? (' ｜ 未過期最低：<strong>' + fmtMoney(curSnapLow) + '</strong>') : '')
        + (rangeLow > 0 ? (' <button type="button" class="btn btn-sm" style="margin-left:6px;padding:2px 8px" data-act="tgt-apply-low" data-code="' + esc(t.code) + '" data-val="' + rangeLow + '">套用區間下緣 ' + fmtMoney(rangeLow) + '</button>') : '')
        + '</div>'
        + '<div class="target-inputs">'
        + '<div><label class="field-label">目標來回價 (TWD)</label><div class="stepper">'
        + '<button type="button" class="stepper-btn" data-act="tgt-step" data-code="' + esc(t.code) + '" data-field="rt" data-delta="-500">-500</button>'
        + '<input class="input tabular" style="text-align:center" type="number" step="100" min="1000" value="' + esc(eff.rt) + '" data-act="tgt-input" data-code="' + esc(t.code) + '" data-field="rt">'
        + '<button type="button" class="stepper-btn" data-act="tgt-step" data-code="' + esc(t.code) + '" data-field="rt" data-delta="500">+500</button>'
        + '</div></div>'
        + '<div><label class="field-label">目標單程價 (TWD)</label><div class="stepper">'
        + '<button type="button" class="stepper-btn" data-act="tgt-step" data-code="' + esc(t.code) + '" data-field="ow" data-delta="-500">-500</button>'
        + '<input class="input tabular" style="text-align:center" type="number" step="100" min="500" value="' + esc(eff.ow) + '" data-act="tgt-input" data-code="' + esc(t.code) + '" data-field="ow">'
        + '<button type="button" class="stepper-btn" data-act="tgt-step" data-code="' + esc(t.code) + '" data-field="ow" data-delta="500">+500</button>'
        + '</div></div>'
        + '</div></article>';
    }).join('');
  }

  function updateTargetDraft(code, patch) {
    const t = getTargetMap()[code];
    if (!t) return;
    const prev = state.targetDraft[code] || { rt: t.targetRoundTrip, ow: t.targetOneWay, enabled: t.enabled };
    const next = Object.assign({}, prev, patch);
    if (next.rt === t.targetRoundTrip && next.ow === t.targetOneWay && next.enabled === t.enabled) {
      delete state.targetDraft[code];
    } else {
      state.targetDraft[code] = next;
    }
    const card = document.querySelector('.target-card[data-tcode="' + code + '"]');
    if (card) card.classList.toggle('dirty', isTargetDirty(t));
    renderStickySaveBar();
  }

  function renderStickySaveBar() {
    const bar = document.getElementById('stickySaveBar');
    if (!bar) return;
    const dirtyCodes = Object.keys(state.targetDraft);
    if (state.tab !== 'manage' || state.manageSub !== 'targets' || !dirtyCodes.length) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }
    bar.classList.remove('hidden');
    bar.innerHTML = '<div class="sticky-save-inner">'
      + '<span style="font-size:13px;font-weight:700">已修改 ' + dirtyCodes.length + ' 個機場</span>'
      + '<div class="row-wrap">'
      + '<button type="button" class="btn btn-sm" style="background:transparent;color:inherit;border-color:rgba(255,255,255,0.28)" data-act="tgt-discard">還原</button>'
      + '<button type="button" class="btn btn-primary btn-sm" data-act="tgt-save" ' + (state.targetSaving ? 'disabled' : '') + '>' + (state.targetSaving ? '儲存中...' : '儲存變更') + '</button>'
      + '</div></div>';
  }

  /* ==================== 設定彈窗 ==================== */

  function openSettingsModal() {
    renderSettingsBody();
    const modal = document.getElementById('settingsModal');
    if (modal) modal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    const modal = document.getElementById('settingsModal');
    if (modal) modal.classList.add('hidden');
  }

  function renderSettingsBody() {
    const body = document.getElementById('settingsBody');
    if (!body) return;
    const cfg = state.settings;
    const meta = state.data.meta || {};
    const keySet = Boolean(getKey());
    const cardInfo = getSyncedCardOptions();
    const isEmbedded = Boolean(window.XiaoaiEmbed && window.XiaoaiEmbed.isEmbedded);

    let html = '';

    // 1. 成本試算設定（連動刷哪張卡片）
    html += '<div class="modal-section">'
      + '<div class="row-between" style="margin-bottom:6px"><h3 class="modal-sec-title" style="margin:0">💳 實付成本模型</h3>'
      + '<div class="row-wrap" style="gap:5px">'
      + '<button type="button" class="btn btn-soft btn-sm" data-act="sync-card-app"' + (state.cardSyncing ? ' disabled' : '') + '>' + (state.cardSyncing ? '同步中...' : '🔄 同步刷哪張') + '</button>'
      + '<button type="button" class="btn btn-sm" data-act="open-card-app">刷哪張 ↗</button>'
      + '</div></div>'
      + '<div style="font-size:11.5px;color:var(--ink-muted);margin-bottom:8px">'
      + (cardInfo.synced
        ? ('已連動「刷哪張」你的持有卡片' + (cardInfo.updatedAt ? (' · 更新 ' + esc(cardInfo.updatedAt)) : '') + '，點選直接套用回饋比例：')
        : '尚未讀取到「刷哪張」本機快取，點右上角「🔄 同步刷哪張」即可匯入你的持有卡片與剩餘額度。')
      + '</div>'
      + '<div class="card-sync-grid">'
      + '<button type="button" class="card-sync-chip' + (cfg.cardRate === 0 && !cfg.cardName ? ' active' : '') + '" data-act="cfg-card" data-val="0" data-name="">'
      + '<span>不扣回饋</span><span class="card-chip-rate">0%</span></button>'
      + cardInfo.items.map(function (c) {
        const active = cfg.cardName ? (normCardKey(cfg.cardName) === normCardKey(c.name)) : (cfg.cardRate === c.rate && !c.isFull);
        return '<button type="button" class="card-sync-chip' + (active ? ' active' : '') + (c.isFull ? ' is-full' : '') + '" data-act="cfg-card" data-val="' + esc(c.rate) + '" data-name="' + esc(c.name) + '" title="' + esc(c.name + (c.hint ? ' · ' + c.hint : '')) + '">'
          + '<span>' + esc(c.shortName) + '</span>'
          + '<span class="card-chip-rate">' + esc(c.rate) + '%</span>'
          + (c.isFull ? '<span class="card-chip-badge">已滿</span>' : '')
          + '</button>';
      }).join('')
      + '</div>'
      + '<div class="row-wrap" style="margin-bottom:10px">'
      + '<span style="font-size:11.5px;color:var(--ink-sub);font-weight:700">自訂回饋 %：</span>'
      + '<input class="input tabular" style="width:88px;padding:5px 8px" type="number" step="0.5" min="0" max="30" value="' + esc(cfg.cardRate) + '" data-act="cfg-input" data-k="cardRate">'
      + (cfg.cardName ? '<span style="font-size:11.5px;color:var(--primary);font-weight:700">目前套用：' + esc(cfg.cardName) + '</span>' : '')
      + '</div>'
      + '<label class="field-label">廉航托運行李假設</label>'
      + '<div class="segmented" style="margin-bottom:8px">'
      + segBtn('cfg-bagMode', 'both', '來回都加', cfg.bagMode)
      + segBtn('cfg-bagMode', 'out', '僅去程', cfg.bagMode)
      + segBtn('cfg-bagMode', 'ret', '僅回程', cfg.bagMode)
      + segBtn('cfg-bagMode', 'none', '不加行李', cfg.bagMode)
      + '</div>'
      + '<div class="field-grid collapse-xs">'
      + '<div><label class="field-label">單段行李費 (TWD)</label><input class="input tabular" type="number" step="100" min="0" value="' + esc(cfg.bagFeeLeg) + '" data-act="cfg-input" data-k="bagFeeLeg"></div>'
      + '<div><label class="field-label">非台中出發來回交通費</label><input class="input tabular" type="number" step="100" min="0" value="' + esc(cfg.transferFeeRt) + '" data-act="cfg-input" data-k="transferFeeRt"></div>'
      + '</div>'
      + '<label class="row-wrap" style="margin-top:8px;font-size:12.5px;font-weight:700;cursor:pointer">'
      + '<input type="checkbox" ' + (cfg.includeTransfer ? 'checked ' : '') + 'data-act="cfg-transfer"> 加計台中往返桃園／北高高鐵接駁成本（RMQ 出發免加，單程折半）'
      + '</label>'
      + '</div>';

    // 2. 外觀主題
    html += '<div class="modal-section"><h3 class="modal-sec-title">🎨 外觀主題</h3>'
      + (isEmbedded ? '<div style="font-size:11.5px;color:var(--ink-muted);margin-bottom:6px">目前為小愛內嵌模式，選「跟隨場景」即可自動同步星空／夕陽配色。</div>' : '')
      + '<div class="segmented">'
      + segBtn('cfg-theme', 'auto', isEmbedded ? '跟隨場景' : '跟隨系統', cfg.theme)
      + segBtn('cfg-theme', 'light', '淺色', cfg.theme)
      + segBtn('cfg-theme', 'dark', '深色', cfg.theme)
      + '</div></div>';

    // 3. 查價引擎與額度
    html += '<div class="modal-section"><h3 class="modal-sec-title">⚡ 即時查價引擎 & 試算表維護</h3>'
      + '<div style="font-size:12px;color:var(--ink-sub);margin-bottom:8px">'
      + (state.legacyBackend
        ? '目前連線為舊版 v4（僅支援唯讀同步）。請部署 flight/gas/Code.gs v5.1 並設定 ACCESS_KEY。'
        : ('後端版本：v' + esc(meta.apiVersion || '5.1')
          + ' ｜ SerpApi：' + (meta.hasSerp ? ('已設定 (' + (meta.serpUsed || 0) + '/' + (meta.serpLimit || 240) + ')') : '未設定')
          + ' ｜ Gemini：' + (meta.hasGemini ? ('已設定 (今日 ' + (meta.geminiUsedToday || 0) + '/' + (meta.geminiLimit || 60) + ')') : '未設定')
          + (meta.repairedAt ? ('<br>公式修復記錄：' + esc(meta.repairedAt)) : '')
          + (meta.lastScan && meta.lastScan.at
            ? ('<br>上次自動巡檢：' + esc(meta.lastScan.at)
              + '（快照 +' + (meta.lastScan.snapAdded || 0) + ' 筆、追蹤更新 ' + (meta.lastScan.watchUpdated || 0) + ' 筆、耗 ' + (meta.lastScan.serpCalls || 0) + ' 次）')
            : '')))
      + '</div>'
      + '<div class="row-wrap">'
      + '<button type="button" class="btn btn-soft btn-sm" data-act="check-quota">查詢 SerpApi 餘額</button>'
      + '<button type="button" class="btn btn-soft btn-sm" data-act="test-engines">測試引擎連線</button>'
      + '<button type="button" class="btn btn-soft btn-sm" data-act="run-scheduled-scan"' + (state.legacyBackend ? ' disabled' : '') + '>立即自動巡檢</button>'
      + '<button type="button" class="btn btn-sm" data-act="repair-sheets">修復試算表公式</button>'
      + '<button type="button" class="btn btn-sm" data-act="clear-cache">清除本機快取</button>'
      + '</div>';

    if (state.serpAccountInfo) {
      const sa = state.serpAccountInfo;
      html += '<div class="inline-result">' + (sa.ok
        ? ('SerpApi 方案：' + esc(sa.plan) + ' ｜ 本月已用 ' + sa.thisMonthUsage + ' / ' + sa.searchesPerMonth + '（剩餘 ' + sa.left + ' 次）')
        : ('SerpApi 帳號查詢失敗：' + esc(sa.error))) + '</div>';
    }
    if (state.engineTestResult) {
      const tr = state.engineTestResult;
      html += '<div class="inline-result">'
        + (tr.gemini ? ('Gemini：' + (tr.gemini.ok ? ('正常 (' + esc(tr.gemini.model) + ')') : ('失敗 — ' + esc(tr.gemini.error)))) : 'Gemini：未設定 GEMINI_API_KEY')
        + '<br>'
        + (tr.serp ? ('SerpApi：' + (tr.serp.ok ? ('正常（剩餘 ' + tr.serp.left + ' 次）') : ('失敗 — ' + esc(tr.serp.error)))) : 'SerpApi：未設定 SERPAPI_KEY')
        + '</div>';
    }
    html += '</div>';

    // 4. 暗號連線
    html += '<div class="modal-section"><h3 class="modal-sec-title">🔐 專屬暗號 (ACCESS_KEY)</h3>'
      + '<div style="font-size:12px;color:var(--ink-muted);margin-bottom:6px">目前狀態：' + (keySet ? '已儲存本機暗號' : '尚未輸入暗號') + '</div>'
      + '<div class="row-wrap">'
      + '<input id="modalKeyInput" class="input" style="flex:1" type="password" placeholder="輸入新暗號以更新">'
      + '<button type="button" class="btn btn-primary btn-sm" data-act="save-modal-key">更新並同步</button>'
      + (keySet ? '<button type="button" class="btn btn-danger btn-sm" data-act="logout-key">登出</button>' : '')
      + '</div></div>';

    body.innerHTML = html;
  }

  function segBtn(act, val, label, cur) {
    return '<button type="button" class="seg-btn' + (cur === val ? ' active' : '') + '" data-act="' + act + '" data-val="' + esc(val) + '">' + esc(label) + '</button>';
  }

  /* ==================== 互動動作實作 ==================== */

  async function runLiveSearch(force) {
    if (state.liveSearching) return;
    const f = state.liveForm;
    if (!f.dep || f.dep < todayStr()) {
      showToast('去程日期不可早於今天');
      return;
    }
    if (f.mode !== 'oneway' && (!f.ret || f.ret < f.dep)) {
      showToast('回程日期不可早於去程');
      return;
    }

    // 儲存最近查詢（最多 8 筆）
    const sig = [f.mode, f.o1, f.d1, f.dep, f.d2, f.o2, f.ret].join('|');
    state.recent = [Object.assign({}, f)].concat((state.recent || []).filter(function (x) {
      return [x.mode, x.o1, x.d1, x.dep, x.d2, x.o2, x.ret].join('|') !== sig;
    })).slice(0, 8);
    saveJson(KEY_RECENT, state.recent);

    state.liveSearching = true;
    renderLiveTab();
    const res = await apiPost('live_search', Object.assign({}, f, { force: Boolean(force) }));
    state.liveSearching = false;
    state.liveResult = res;
    renderLiveTab();
    if (res && res.ok && window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
      window.XiaoaiEmbed.emitAction('live_search_done', {
        origin: f.o1,
        dest: f.d1,
        mode: f.mode,
        mood: 'happy',
        affectionDelta: 1
      });
    }
  }

  function copyGeminiPrompt() {
    const f = state.liveForm;
    const text = f.mode === 'oneway'
      ? ('請幫我查詢 ' + f.o1 + ' 到 ' + f.d1 + ' 單程 ' + f.dep + ' 直飛的目前最低台幣機票價格與航空公司。')
      : f.mode === 'openjaw'
        ? ('請幫我查詢不同點進出日本機票最低價（新台幣 TWD）：去程 ' + f.o1 + '→' + f.d1 + '（' + f.dep + '）、回程 ' + f.d2 + '→' + f.o2 + '（' + f.ret + '），各自列出直飛最便宜的航空公司與單程含稅價格。')
        : ('請幫我查詢 ' + f.o1 + ' 往返 ' + f.d1 + ' 來回（去 ' + f.dep + '、回 ' + f.ret + '）直飛目前最低台幣含稅票價與航空公司。');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast('已複製查價指令，可貼到 Gemini');
      }).catch(function () {
        showToast('請手動複製：' + text);
      });
    } else {
      showToast(text);
    }
  }

  /* ==================== 事件委派綁定 ==================== */

  function bindEvents() {
    // 鎖屏解鎖
    const lockBtn = document.getElementById('lockSubmitBtn');
    const lockIn = document.getElementById('lockKeyInput');
    const submitLock = function () {
      const val = String((lockIn && lockIn.value) || '').trim();
      if (!val) {
        const err = document.getElementById('lockErrMsg');
        if (err) err.textContent = '請輸入專屬暗號';
        return;
      }
      setKey(val);
      if (lockBtn) lockBtn.disabled = true;
      refreshData(true, false).finally(function () {
        if (lockBtn) lockBtn.disabled = false;
      });
    };
    if (lockBtn) lockBtn.addEventListener('click', submitLock);
    if (lockIn) lockIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') submitLock(); });

    // Header & Banner
    const syncBtn = document.getElementById('syncBtn');
    if (syncBtn) syncBtn.addEventListener('click', function () { refreshData(true, false); });
    const setBtn = document.getElementById('settingsBtn');
    if (setBtn) setBtn.addEventListener('click', openSettingsModal);
    const closeSetBtn = document.getElementById('closeSettingsBtn');
    if (closeSetBtn) closeSetBtn.addEventListener('click', closeSettingsModal);
    const modalBackdrop = document.getElementById('settingsModal');
    if (modalBackdrop) modalBackdrop.addEventListener('click', function (e) { if (e.target === modalBackdrop) closeSettingsModal(); });
    const closeLegacy = document.getElementById('closeLegacyBanner');
    if (closeLegacy) closeLegacy.addEventListener('click', function () { state.legacyBannerDismissed = true; updateLegacyBanner(); });

    // 底部導覽列
    document.querySelectorAll('.nav-item[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    // Tab 1: 雷達委派
    const radarEl = document.getElementById('tab-radar');
    if (radarEl) {
      radarEl.addEventListener('click', async function (e) {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-act');
        if (act === 'open-settings') { openSettingsModal(); return; }
        if (act === 'open-card-app') { openSuiteApp('card', ''); return; }
        if (act === 'toggle-new-watch') { state.watchNewOpen = !state.watchNewOpen; renderRadarTab(); return; }
        if (act === 'toggle-filter') { state.filterOpen = !state.filterOpen; renderRadarTab(); return; }
        if (act === 'more-snaps') { state.snapLimit += 30; renderRadarTab(); return; }
        if (act === 'filter-dest') {
          state.filters.dest = btn.getAttribute('data-dest') || 'all';
          state.snapLimit = 30;
          renderRadarTab();
          const sec = document.getElementById('snapSection');
          if (sec) sec.scrollIntoView({ behavior: 'smooth' });
          return;
        }
        if (act === 'clear-dest') { state.filters.dest = 'all'; renderRadarTab(); return; }
        if (act === 'reset-filters') {
          state.filters = { trip: 'all', origin: 'all', month: 'all', region: 'all', dest: 'all', carrier: 'all', belowOnly: false, wishOnly: false, showExpired: false, sort: 'net' };
          state.snapLimit = 30;
          renderRadarTab();
          return;
        }
        if (act === 'chip-filter') {
          const k = btn.getAttribute('data-key');
          const v = btn.getAttribute('data-val');
          if (v === 'toggle') state.filters[k] = !state.filters[k];
          else state.filters[k] = v;
          state.snapLimit = 30;
          renderRadarTab();
          return;
        }
        if (act === 'watch-pair') {
          const wi = Number(btn.getAttribute('data-wi'));
          const pi = Number(btn.getAttribute('data-pi'));
          state.watchPairIdx[wi] = pi;
          delete state.watchLive[wi];
          renderRadarTab();
          return;
        }
        if (act === 'watch-panel') {
          const wi = Number(btn.getAttribute('data-wi'));
          const panel = btn.getAttribute('data-panel') || null;
          state.watchOpen[wi] = panel;
          renderRadarTab();
          return;
        }
        if (act === 'watch-to-cd' || act === 'watch-to-note') {
          const wi = Number(btn.getAttribute('data-wi'));
          const w = (state.data.watchlist || [])[wi];
          if (!w) return;
          const dep = btn.getAttribute('data-dep') || (w.targetMonth + '-01');
          const retDate = btn.getAttribute('data-ret') || '';
          const summary = [
            '航線：去 ' + w.outboundRoute + ' / 回 ' + w.returnRoute,
            '日期：' + dep + (retDate ? ' → ' + retDate : ''),
            w.bestPrice > 0 ? ('目前最低：' + fmtMoney(w.bestPrice) + '（目標 ' + fmtMoney(w.targetTotal) + '）') : ('目標價：' + fmtMoney(w.targetTotal)),
            w.airlineDetail ? ('明細：' + w.airlineDetail) : ''
          ].filter(Boolean).join('\n');
          btn.disabled = true;
          if (act === 'watch-to-cd') {
            await saveItemToBase('Countdowns', {
              title: w.name,
              target_date: dep,
              icon: '✈️',
              note: w.outboundRoute + ' · ' + w.returnRoute + (w.bestPrice > 0 ? (' · ' + fmtMoney(w.bestPrice)) : '')
            });
          } else {
            await saveItemToBase('QuickNotes', {
              title: '✈️ ' + w.name,
              content: summary
            });
          }
          btn.disabled = false;
          return;
        }
        if (act === 'snap-to-cd' || act === 'snap-to-note') {
          const o = btn.getAttribute('data-o') || '';
          const d = btn.getAttribute('data-d') || '';
          const dn = btn.getAttribute('data-dn') || getAirportName(d);
          const t = btn.getAttribute('data-t') || '來回';
          const dep = btn.getAttribute('data-dep') || '';
          const retDate = btn.getAttribute('data-ret') || '';
          const price = Number(btn.getAttribute('data-p')) || 0;
          const al = btn.getAttribute('data-al') || '';
          btn.disabled = true;
          if (act === 'snap-to-cd') {
            await saveItemToBase('Countdowns', {
              title: dn + '之旅 (' + o + '→' + d + ')',
              target_date: dep,
              icon: '✈️',
              note: [t, dep + (retDate ? ' → ' + retDate : ''), al, price > 0 ? fmtMoney(price) : ''].filter(Boolean).join(' · ')
            });
          } else {
            await saveItemToBase('QuickNotes', {
              title: '✈️ ' + o + '→' + d + ' ' + dn + (price > 0 ? (' ' + fmtMoney(price)) : ''),
              content: [
                '航線：' + o + ' → ' + d + ' (' + dn + ' / ' + t + ')',
                '日期：' + dep + (retDate ? ' → ' + retDate : ''),
                al ? ('航空：' + al) : '',
                price > 0 ? ('票價：' + fmtMoney(price)) : ''
              ].filter(Boolean).join('\n')
            });
          }
          btn.disabled = false;
          return;
        }
        if (act === 'watch-live') {
          const wi = Number(btn.getAttribute('data-wi'));
          const w = (state.data.watchlist || [])[wi];
          if (!w) return;
          const out = parseRoute(w.outboundRoute);
          const ret = parseRoute(w.returnRoute);
          const dep = btn.getAttribute('data-dep');
          const retDate = btn.getAttribute('data-ret');
          state.watchLive[wi] = { loading: true };
          renderRadarTab();
          const res = await apiPost('live_search', {
            mode: (out.o !== ret.d || out.d !== ret.o) ? 'openjaw' : 'roundtrip',
            o1: out.o, d1: out.d, dep: dep, d2: ret.o || out.d, o2: ret.d || out.o, ret: retDate, nonstop: true, engine: 'auto'
          });
          state.watchLive[wi] = res.ok ? { res: res } : { error: res.error || '查無結果' };
          renderRadarTab();
          return;
        }
        if (act === 'apply-watch-live') {
          const wi = Number(btn.getAttribute('data-wi'));
          const w = (state.data.watchlist || [])[wi];
          if (!w) return;
          btn.disabled = true;
          const res = await apiPost('update_watch_best', {
            rowIndex: w.rowIndex,
            expectedName: w.name,
            bestPrice: Number(btn.getAttribute('data-price')),
            bestDates: btn.getAttribute('data-dates'),
            airlineDetail: btn.getAttribute('data-detail')
          });
          btn.disabled = false;
          showToast(res.ok ? (res.message || '已更新追蹤價格') : res.error);
          if (res.ok) renderRadarTab();
          return;
        }
        if (act === 'delete-watch') {
          const wi = Number(btn.getAttribute('data-wi'));
          const w = (state.data.watchlist || [])[wi];
          if (!w) return;
          if (!window.confirm('確定要刪除重點追蹤「' + w.name + '」嗎？')) return;
          btn.disabled = true;
          const res = await apiPost('delete_watch', { rowIndex: w.rowIndex, expectedName: w.name });
          showToast(res.ok ? res.message : res.error);
          if (res.ok) {
            state.watchOpen = {};
            state.watchLive = {};
            state.watchPairIdx = {};
            renderRadarTab();
          }
          return;
        }
        if (act === 'recheck-snap') {
          const t = btn.getAttribute('data-t');
          const dep = btn.getAttribute('data-dep');
          const ret = btn.getAttribute('data-ret');
          state.liveForm = Object.assign({}, state.liveForm, {
            mode: t === '單程' ? 'oneway' : 'roundtrip',
            o1: btn.getAttribute('data-o'),
            d1: btn.getAttribute('data-d'),
            dep: dep >= todayStr() ? dep : addDays(todayStr(), 14),
            d2: btn.getAttribute('data-d'),
            o2: btn.getAttribute('data-o'),
            ret: ret || addDays(dep, 5)
          });
          saveLiveForm();
          switchTab('live');
          runLiveSearch(false);
        }
      });

      radarEl.addEventListener('change', function (e) {
        const sel = e.target.closest('[data-act="set-filter"]');
        if (!sel) return;
        state.filters[sel.getAttribute('data-key')] = sel.value;
        state.snapLimit = 30;
        renderRadarTab();
      });

      radarEl.addEventListener('submit', async function (e) {
        const form = e.target.closest('form[data-act]');
        if (!form) return;
        e.preventDefault();
        const act = form.getAttribute('data-act');
        const wi = Number(form.getAttribute('data-wi'));
        const fd = new FormData(form);

        if (act === 'submit-backfill') {
          const w = (state.data.watchlist || [])[wi];
          if (!w) return;
          const res = await apiPost('update_watch_best', {
            rowIndex: w.rowIndex,
            expectedName: w.name,
            bestPrice: Number(fd.get('bestPrice')),
            bestDates: String(fd.get('bestDates') || ''),
            airlineDetail: String(fd.get('airlineDetail') || ''),
            status: String(fd.get('status') || '')
          });
          showToast(res.ok ? res.message : res.error);
          if (res.ok) { state.watchOpen[wi] = null; renderRadarTab(); }
        } else if (act === 'submit-watch') {
          const w = wi >= 0 ? (state.data.watchlist || [])[wi] : null;
          const payload = {
            rowIndex: w ? w.rowIndex : 0,
            expectedName: w ? w.name : '',
            name: String(fd.get('name') || ''),
            targetMonth: String(fd.get('targetMonth') || ''),
            flexNote: String(fd.get('flexNote') || ''),
            stayPattern: formatStayPattern(fd.get('days'), Number(fd.get('dow'))),
            outboundRoute: String(fd.get('outboundRoute') || ''),
            returnRoute: String(fd.get('returnRoute') || ''),
            targetTotal: Number(fd.get('targetTotal')),
            status: String(fd.get('status') || '追蹤中')
          };
          const res = await apiPost('save_watch', payload);
          showToast(res.ok ? res.message : res.error);
          if (res.ok) {
            if (w) state.watchOpen[wi] = null;
            else state.watchNewOpen = false;
            renderRadarTab();
          }
        }
      });
    }

    // Tab 2: 即時查委派
    const liveEl = document.getElementById('tab-live');
    if (liveEl) {
      liveEl.addEventListener('click', async function (e) {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-act');
        if (act === 'live-mode') {
          state.liveForm.mode = btn.getAttribute('data-mode');
          if (state.liveForm.mode === 'roundtrip') {
            state.liveForm.d2 = state.liveForm.d1;
            state.liveForm.o2 = state.liveForm.o1;
          }
          saveLiveForm();
          renderLiveTab();
          return;
        }
        if (act === 'live-preset') {
          const p = (state._livePresets || [])[Number(btn.getAttribute('data-pi'))];
          if (!p) return;
          state.liveForm = Object.assign({}, state.liveForm, {
            mode: p.mode, o1: p.o1, d1: p.d1, d2: p.d2, o2: p.o2,
            dep: p.dep && p.dep >= todayStr() ? p.dep : state.liveForm.dep,
            ret: p.ret && p.ret >= (p.dep || state.liveForm.dep) ? p.ret : state.liveForm.ret
          });
          saveLiveForm();
          renderLiveTab();
          return;
        }
        if (act === 'live-swap') {
          const f = state.liveForm;
          if (f.mode === 'openjaw') {
            const oldO1 = f.o1; const oldD1 = f.d1;
            f.o1 = f.o2; f.d1 = f.d2; f.o2 = oldO1; f.d2 = oldD1;
          } else {
            const o = f.o1; f.o1 = f.d1; f.d1 = o;
          }
          saveLiveForm();
          renderLiveTab();
          return;
        }
        if (act === 'live-nudge') {
          const k = btn.getAttribute('data-k');
          const d = Number(btn.getAttribute('data-d'));
          const next = addDays(state.liveForm[k], d);
          const today = todayStr();
          state.liveForm[k] = next < today ? today : next;
          if (k === 'dep' && state.liveForm.ret < state.liveForm.dep) {
            state.liveForm.ret = addDays(state.liveForm.dep, 5);
          }
          saveLiveForm();
          renderLiveTab();
          return;
        }
        if (act === 'live-nights') {
          const n = Number(btn.getAttribute('data-n'));
          state.liveForm.ret = addDays(state.liveForm.dep, n);
          saveLiveForm();
          renderLiveTab();
          return;
        }
        if (act === 'run-live') { runLiveSearch(false); return; }
        if (act === 'run-live-force') { runLiveSearch(true); return; }
        if (act === 'copy-gemini-prompt') { copyGeminiPrompt(); return; }
        if (act === 'clear-recent') { state.recent = []; saveJson(KEY_RECENT, []); renderLiveTab(); return; }
        if (act === 'use-recent') {
          const r = state.recent[Number(btn.getAttribute('data-ri'))];
          if (!r) return;
          const t = todayStr();
          state.liveForm = Object.assign({}, state.liveForm, r, {
            dep: r.dep >= t ? r.dep : addDays(t, 14),
            ret: r.ret >= (r.dep >= t ? r.dep : addDays(t, 14)) ? r.ret : addDays(t, 19)
          });
          saveLiveForm();
          renderLiveTab();
          return;
        }
        if (act === 'save-live-snap') {
          if (!state.liveResult || !state.liveResult.legs) return;
          const leg = state.liveResult.legs[Number(btn.getAttribute('data-li'))];
          const fl = leg && leg.flights && leg.flights[Number(btn.getAttribute('data-fi'))];
          if (!leg || !fl) return;
          btn.disabled = true;
          const res = await apiPost('save_snapshot', {
            origin: leg.o,
            dest: leg.d,
            destName: getAirportName(leg.d),
            tripType: leg.retDate ? '來回' : '單程',
            depDate: leg.date,
            retDate: leg.retDate || '',
            stops: fl.stops > 0 ? '轉機' : '直飛',
            airline: fl.airline,
            price: fl.price,
            carrierType: fl.carrierType,
            source: state.liveResult.engine === 'gemini' ? 'App Gemini 估價' : 'App Google Flights'
          });
          showToast(res.ok ? res.message : res.error);
          if (res.ok) btn.textContent = '已存入 ✓';
          else btn.disabled = false;
          return;
        }
        if (act === 'apply-watch-live') {
          const wi = Number(btn.getAttribute('data-wi'));
          const w = (state.data.watchlist || [])[wi];
          if (!w) return;
          btn.disabled = true;
          const res = await apiPost('update_watch_best', {
            rowIndex: w.rowIndex,
            expectedName: w.name,
            bestPrice: Number(btn.getAttribute('data-price')),
            bestDates: btn.getAttribute('data-dates'),
            airlineDetail: btn.getAttribute('data-detail')
          });
          showToast(res.ok ? res.message : res.error);
          if (res.ok) btn.textContent = '已更新追蹤 ✓';
          else btn.disabled = false;
          return;
        }
        if (act === 'create-watch-from-live') {
          const q = (state.liveResult && state.liveResult.query) || state.liveForm;
          const name = window.prompt('輸入新追蹤行程名稱', q.dep.slice(0, 7) + ' ' + getAirportName(q.d1) + '進・' + getAirportName(q.d2) + '回');
          if (!name) return;
          btn.disabled = true;
          const days = Math.max(2, daysBetween(q.dep, q.ret) + 1);
          const dow = new Date(q.dep + 'T00:00:00Z').getUTCDay();
          const res = await apiPost('save_watch', {
            name: name,
            targetMonth: q.dep.slice(0, 7),
            flexNote: '可跨月',
            stayPattern: formatStayPattern(days, dow),
            outboundRoute: q.o1 + '→' + q.d1,
            returnRoute: q.d2 + '→' + q.o2,
            targetTotal: Math.round(Number(btn.getAttribute('data-price')) || 8500),
            status: '追蹤中',
            bestPrice: Number(btn.getAttribute('data-price')),
            bestDates: btn.getAttribute('data-dates'),
            airlineDetail: btn.getAttribute('data-detail')
          });
          showToast(res.ok ? res.message : res.error);
          if (res.ok) btn.textContent = '已加入追蹤 ✓';
          else btn.disabled = false;
          return;
        }
        if (act === 'live-to-cd' || act === 'live-to-note') {
          const res = state.liveResult || {};
          const q = res.query || state.liveForm;
          const destName = getAirportName(q.d1);
          const routeStr = q.mode === 'openjaw'
            ? (q.o1 + '→' + q.d1 + ' / ' + q.d2 + '→' + q.o2)
            : (q.o1 + (q.mode === 'oneway' ? '→' : '↔') + q.d1);
          const dateStr = q.mode === 'oneway' ? q.dep : (q.dep + ' → ' + q.ret);
          btn.disabled = true;
          if (act === 'live-to-cd') {
            await saveItemToBase('Countdowns', {
              title: destName + '之旅 (' + q.o1 + '→' + q.d1 + ')',
              target_date: q.dep,
              icon: '✈️',
              note: [routeStr, dateStr, res.total > 0 ? fmtMoney(res.total) : ''].filter(Boolean).join(' · ')
            });
          } else {
            await saveItemToBase('QuickNotes', {
              title: '✈️ 即時查價 ' + routeStr + (res.total > 0 ? (' ' + fmtMoney(res.total)) : ''),
              content: [
                '航線：' + routeStr + ' (' + destName + ')',
                '日期：' + dateStr,
                res.total > 0 ? ('查價結果：' + fmtMoney(res.total)) : '',
                res.detail ? ('明細：' + res.detail) : ''
              ].filter(Boolean).join('\n')
            });
          }
          btn.disabled = false;
        }
      });

      liveEl.addEventListener('change', function (e) {
        const inp = e.target.closest('[data-act="live-input"], [data-act="live-nonstop"]');
        if (!inp) return;
        if (inp.getAttribute('data-act') === 'live-nonstop') {
          state.liveForm.nonstop = inp.checked;
        } else {
          const k = inp.getAttribute('data-k');
          state.liveForm[k] = inp.value;
          if (k === 'dep' && state.liveForm.ret < state.liveForm.dep) {
            state.liveForm.ret = addDays(state.liveForm.dep, 5);
            const retInp = liveEl.querySelector('[data-k="ret"]');
            if (retInp) { retInp.value = state.liveForm.ret; retInp.min = state.liveForm.dep; }
          }
        }
        saveLiveForm();
        const depLbl = document.getElementById('depWdLabel');
        if (depLbl) depLbl.textContent = '(' + weekdayLabel(state.liveForm.dep) + ')';
        const retLbl = document.getElementById('retWdLabel');
        if (retLbl) {
          const n = daysBetween(state.liveForm.dep, state.liveForm.ret);
          retLbl.textContent = '(' + weekdayLabel(state.liveForm.ret) + (n > 0 ? ' · ' + n + '晚' : '') + ')';
        }
        const hint = document.getElementById('liveHolidayHint');
        if (hint) hint.innerHTML = renderLiveHolidayHint();
        const links = document.getElementById('liveLinksBox');
        if (links) links.innerHTML = renderLiveExternalBox();
      });
    }

    // Tab 3: 目標價與連假（合併委派）
    const manageEl = document.getElementById('tab-manage');
    if (manageEl) {
      manageEl.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-act');
        if (act === 'manage-sub') {
          const v = btn.getAttribute('data-val');
          state.manageSub = v === 'holidays' ? 'holidays' : 'targets';
          renderManageTab();
          return;
        }
        if (act === 'hol-filter') {
          state.holidayFilter = btn.getAttribute('data-val');
          renderManageTab();
          return;
        }
        if (act === 'use-holiday') {
          const s = btn.getAttribute('data-start');
          const end = btn.getAttribute('data-end');
          const t = todayStr();
          const dep = s >= t ? s : t;
          const minRet = addDays(dep, 4);
          state.liveForm = Object.assign({}, state.liveForm, {
            mode: state.liveForm.mode === 'oneway' ? 'roundtrip' : state.liveForm.mode,
            dep: dep,
            ret: end && end > dep ? end : minRet
          });
          saveLiveForm();
          switchTab('live');
          return;
        }
        if (act === 'tgt-mode') { state.targetMode = btn.getAttribute('data-val'); renderManageTab(); return; }
        if (act === 'tgt-region') { state.targetRegion = btn.getAttribute('data-val'); renderManageTab(); return; }
        if (act === 'tgt-toggle') {
          const code = btn.getAttribute('data-code');
          const t = getTargetMap()[code];
          if (!t) return;
          const cur = effectiveTarget(t);
          updateTargetDraft(code, { enabled: !cur.enabled });
          renderTargetsListOnly();
          return;
        }
        if (act === 'tgt-step') {
          const code = btn.getAttribute('data-code');
          const field = btn.getAttribute('data-field');
          const delta = Number(btn.getAttribute('data-delta'));
          const t = getTargetMap()[code];
          if (!t) return;
          const cur = effectiveTarget(t);
          const minVal = field === 'ow' ? 500 : 1000;
          const next = Math.max(minVal, Math.round((cur[field] || 0) + delta));
          const patch = {};
          patch[field] = next;
          updateTargetDraft(code, patch);
          const inp = manageEl.querySelector('input[data-code="' + code + '"][data-field="' + field + '"]');
          if (inp) inp.value = String(next);
          return;
        }
        if (act === 'tgt-apply-low') {
          const code = btn.getAttribute('data-code');
          const val = Number(btn.getAttribute('data-val'));
          if (val <= 0) return;
          updateTargetDraft(code, { rt: val });
          const inp = manageEl.querySelector('input[data-code="' + code + '"][data-field="rt"]');
          if (inp) inp.value = String(val);
        }
      });

      manageEl.addEventListener('input', function (e) {
        if (e.target.id === 'targetSearchInput') {
          state.targetQuery = e.target.value;
          renderTargetsListOnly();
          return;
        }
        const inp = e.target.closest('[data-act="tgt-input"]');
        if (!inp) return;
        const code = inp.getAttribute('data-code');
        const field = inp.getAttribute('data-field');
        const val = Math.round(Number(inp.value) || 0);
        if (val <= 0) return;
        const patch = {};
        patch[field] = val;
        updateTargetDraft(code, patch);
      });
    }

    // Sticky Save Bar
    const saveBar = document.getElementById('stickySaveBar');
    if (saveBar) {
      saveBar.addEventListener('click', async function (e) {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-act');
        if (act === 'tgt-discard') {
          state.targetDraft = {};
          renderTargetsListOnly();
          renderStickySaveBar();
          return;
        }
        if (act === 'tgt-save') {
          const items = Object.keys(state.targetDraft).map(function (code) {
            const d = state.targetDraft[code];
            return { code: code, rt: d.rt, ow: d.ow, enabled: d.enabled };
          });
          if (!items.length || state.targetSaving) return;
          state.targetSaving = true;
          renderStickySaveBar();
          const res = await apiPost('save_targets', { items: items });
          state.targetSaving = false;
          showToast(res.ok ? res.message : res.error);
          if (res.ok) {
            state.targetDraft = {};
            renderManageTab();
          }
          renderStickySaveBar();
        }
      });
    }

    // Settings Modal
    const setBody = document.getElementById('settingsBody');
    if (setBody) {
      setBody.addEventListener('click', async function (e) {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-act');
        if (act === 'cfg-card') {
          state.settings.cardRate = Math.max(0, Math.min(30, Number(btn.getAttribute('data-val')) || 0));
          state.settings.cardName = String(btn.getAttribute('data-name') || '');
          saveJson(KEY_SETTINGS, state.settings);
          renderSettingsBody();
          renderCurrentTab();
          return;
        }
        if (act === 'cfg-rate') {
          state.settings.cardRate = Number(btn.getAttribute('data-val'));
          state.settings.cardName = '';
          saveJson(KEY_SETTINGS, state.settings);
          renderSettingsBody();
          renderCurrentTab();
          return;
        }
        if (act === 'sync-card-app') {
          syncCardsFromCardApp();
          return;
        }
        if (act === 'open-card-app') {
          closeSettingsModal();
          openSuiteApp('card', '');
          return;
        }
        if (act === 'cfg-bagMode') {
          state.settings.bagMode = btn.getAttribute('data-val');
          saveJson(KEY_SETTINGS, state.settings);
          renderSettingsBody();
          renderCurrentTab();
          return;
        }
        if (act === 'cfg-theme') {
          state.settings.theme = btn.getAttribute('data-val');
          saveJson(KEY_SETTINGS, state.settings);
          applyTheme();
          renderSettingsBody();
          return;
        }
        if (act === 'check-quota') {
          btn.disabled = true;
          const res = await apiGet('quota', {});
          btn.disabled = false;
          if (res && res.ok) {
            state.data.meta = res.meta;
            state.serpAccountInfo = res.serpAccount || { ok: false, error: '未設定 SERPAPI_KEY' };
            renderSettingsBody();
          } else {
            showToast((res && res.error) || '查詢失敗');
          }
          return;
        }
        if (act === 'test-engines') {
          btn.disabled = true;
          btn.textContent = '測試中...';
          const res = await apiPost('test_engines', {});
          if (res && res.ok) {
            state.engineTestResult = res;
            renderSettingsBody();
          } else {
            showToast((res && res.error) || '測試失敗');
            btn.disabled = false;
            btn.textContent = '測試引擎連線';
          }
          return;
        }
        if (act === 'run-scheduled-scan') {
          if (!window.confirm('立即執行完整自動巡檢（探索全日本直飛＋重點追蹤）約消耗 4～8 次 SerpApi 額度，確定現在執行？')) return;
          btn.disabled = true;
          btn.textContent = '巡檢中...';
          const res = await apiPost('run_scheduled_scan', {});
          showToast(res.ok ? (res.message || '自動巡檢完成') : (res.error || '自動巡檢失敗'));
          if (res.ok) {
            renderSettingsBody();
            renderCurrentTab();
          } else {
            btn.disabled = false;
            btn.textContent = '立即自動巡檢';
          }
          return;
        }
        if (act === 'repair-sheets') {
          btn.disabled = true;
          const res = await apiPost('repair_sheets', {});
          btn.disabled = false;
          showToast(res.ok ? ('已完成修復：' + (res.report || []).length + ' 項') : res.error);
          if (res.ok) { renderSettingsBody(); renderCurrentTab(); }
          return;
        }
        if (act === 'clear-cache') {
          try { window.localStorage.removeItem(KEY_CACHE); } catch (_) {}
          showToast('已清除本機快取，正在重新同步...');
          closeSettingsModal();
          refreshData(true, false);
          return;
        }
        if (act === 'save-modal-key') {
          const inp = document.getElementById('modalKeyInput');
          const v = String((inp && inp.value) || '').trim();
          if (!v) { showToast('請先輸入新暗號'); return; }
          setKey(v);
          closeSettingsModal();
          refreshData(true, false);
          return;
        }
        if (act === 'logout-key') {
          setKey('');
          closeSettingsModal();
          showLockScreen('已清除本機暗號，請重新登入');
        }
      });

      setBody.addEventListener('change', function (e) {
        const t = e.target;
        const act = t.getAttribute('data-act');
        if (act === 'cfg-transfer') {
          state.settings.includeTransfer = t.checked;
        } else if (act === 'cfg-input') {
          const k = t.getAttribute('data-k');
          state.settings[k] = Math.max(0, Number(t.value) || 0);
          if (k === 'cardRate') state.settings.cardName = '';
        } else {
          return;
        }
        saveJson(KEY_SETTINGS, state.settings);
        renderSettingsBody();
        renderCurrentTab();
      });
    }
  }

  /* ==================== 啟動 ==================== */

  function boot() {
    applyTheme();
    if (window.XiaoaiEmbed && window.XiaoaiEmbed.onSceneChange) {
      window.XiaoaiEmbed.onSceneChange(function () {
        state.settings.theme = 'auto';
        saveJson(KEY_SETTINGS, state.settings);
        applyTheme(true);
      });
    }
    bindEvents();

    const params = new URLSearchParams(window.location.search);
    if (params.get('reset') === '1') {
      try { window.localStorage.clear(); } catch (_) {}
      setKey('');
    }
    const destParam = String(params.get('dest') || '').trim().toUpperCase();
    const tabParam = String(params.get('tab') || '').trim().toLowerCase();
    const hasDestParam = /^[A-Z]{3}$/.test(destParam);
    if (hasDestParam) {
      const origin = RMQ_DIRECT_CODES.indexOf(destParam) >= 0 ? 'RMQ' : 'TPE';
      state.liveForm.mode = 'roundtrip';
      state.liveForm.d1 = destParam;
      state.liveForm.d2 = destParam;
      state.liveForm.o1 = origin;
      state.liveForm.o2 = origin;
      saveLiveForm();
    }

    const cached = loadJson(KEY_CACHE, null);
    if (cached && cached.watchlist) {
      state.data = normalizeData(cached);
      state.legacyBackend = !cached.meta || !cached.meta.apiVersion;
      updateLegacyBanner();
      updateHeaderStatus();
      renderCurrentTab();
    }

    if (['radar', 'live', 'manage', 'holidays', 'targets'].indexOf(tabParam) >= 0) {
      switchTab(tabParam);
    }
    if (hasDestParam) {
      showToast('已從台日制縣地圖帶入目的地：' + destParam);
    }

    refreshData(false, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

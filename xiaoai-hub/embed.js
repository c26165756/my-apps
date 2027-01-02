/* ==========================================================================
   XiaoAi Suite Shared Embed Runtime (xiaoai-hub/embed.js) v1.2
   - Detects ?embed=app (Android WebView), ?embed=hub (Web Hub iframe), or standalone
   - Detects & persists ?scene=sunset|observatory for live dual-theme sync
   - Persists ?embed=app in sessionStorage across in-WebView navigations
   - Provides cross-module Today Briefing store (localStorage + Android bridge)
   - Provides cross-module auth key sharing for silent one-time unlock
   - Emits standardized pet interaction events (habit, checklist, pocket, map, flight, card)
   - Injects a non-intrusive suite switcher ribbon in standalone mode ONLY
   ========================================================================== */
(function () {
  'use strict';

  var SESSION_MODE_KEY = 'xiaoai_embed_mode_v1';
  var SESSION_SCENE_KEY = 'xiaoai_embed_scene_v1';
  var SHARED_BRIEF_KEY = 'xiaoai_suite_brief_v1';
  var SHARED_AUTH_KEY = 'xiaoai_shared_auth_key_v1';
  var KNOWN_AUTH_KEYS = [
    SHARED_AUTH_KEY,
    'xiaoai_secret_base_auth_v1',
    'twjp_map_auth_v1',
    'flight_app_key',
    'card_app_secret_key',
    'gym_app_secret_key',
    'uma_cm_secret_key'
  ];

  var APPS = [
    { id: 'xiaoai',   icon: '👻', short: '基地', label: '秘密基地',   path: '../xiaoai/' },
    { id: 'twjp-map', icon: '🗺️', short: '地圖', label: '台日地圖',   path: '../twjp-map/' },
    { id: 'flight',   icon: '✈️', short: '機票', label: '機票雷達',   path: '../flight/' },
    { id: 'card',     icon: '💳', short: '刷卡', label: '刷哪張',     path: '../card/' },
    { id: 'gym',      icon: '💪', short: '健身', label: '健身戰情室', path: '../gym/' },
    { id: 'uma-cm',   icon: '🏇', short: '賽馬', label: '大賽備戰台', path: '../uma-cm/' }
  ];
  var APP_IDS = APPS.map(function (a) { return a.id; });

  function detectAppId() {
    var meta = document.querySelector('meta[name="xiaoai-app-id"]');
    if (meta && meta.content && APP_IDS.indexOf(meta.content) !== -1) {
      return meta.content;
    }
    var pathname = (window.location && window.location.pathname) || '';
    for (var i = 0; i < APP_IDS.length; i++) {
      var id = APP_IDS[i];
      if (pathname.indexOf('/' + id + '/') !== -1 || pathname.endsWith('/' + id)) {
        return id;
      }
    }
    return '';
  }

  function hasNativeBridge() {
    return Boolean(
      window.XiaoaiAndroid ||
      window.XiaoaiPetBridge ||
      window.AndroidBridge ||
      /XiaoaiPet/i.test((navigator && navigator.userAgent) || '')
    );
  }

  function readSession(key) {
    try { return window.sessionStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function writeSession(key, val) {
    try {
      if (val) window.sessionStorage.setItem(key, val);
      else window.sessionStorage.removeItem(key);
    } catch (_) {}
  }

  function readLocal(key) {
    try { return window.localStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function writeLocal(key, val) {
    try {
      if (val) window.localStorage.setItem(key, val);
      else window.localStorage.removeItem(key);
    } catch (_) {}
  }

  function normalizeScene(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (s === 'sunset' || s === 'cream' || s === 'light' || s === 'sky' || s === 'day') {
      return 'sunset';
    }
    if (s === 'observatory' || s === 'cyber' || s === 'dark' || s === 'starry' || s === 'night') {
      return 'observatory';
    }
    return '';
  }

  var params = new URLSearchParams((window.location && window.location.search) || '');
  var rawEmbed = String(params.get('embed') || '').trim().toLowerCase();
  var mode = 'standalone';

  if (rawEmbed === 'app' || rawEmbed === 'webview' || rawEmbed === 'android' || rawEmbed === '1' || rawEmbed === 'true') {
    mode = 'app';
    writeSession(SESSION_MODE_KEY, 'app');
  } else if (rawEmbed === 'hub') {
    mode = 'hub';
  } else if (rawEmbed === '0' || rawEmbed === 'false' || rawEmbed === 'standalone') {
    mode = 'standalone';
    writeSession(SESSION_MODE_KEY, '');
  } else if (hasNativeBridge() || readSession(SESSION_MODE_KEY) === 'app') {
    mode = 'app';
  } else {
    try {
      if (window.self !== window.top) mode = 'hub';
    } catch (_) {
      mode = 'hub';
    }
  }

  var appId = detectAppId();
  var isApp = mode === 'app';
  var isHub = mode === 'hub';
  var isEmbedded = isApp || isHub;
  var hidePetParam = params.get('hidePet') === '1' || params.get('hide_pet') === '1';
  var hidePet = hidePetParam || (isApp && appId === 'xiaoai');
  var hideHeader = params.get('hideHeader') === '1' || params.get('hide_header') === '1';

  var rawSceneParam = params.get('scene') || params.get('theme') || '';
  var scene = normalizeScene(rawSceneParam);
  if (scene) {
    if (isApp) writeSession(SESSION_SCENE_KEY, scene);
  } else if (isApp) {
    scene = normalizeScene(readSession(SESSION_SCENE_KEY));
  }

  var bottomInset = parseInt(params.get('bottomInset') || params.get('bottom_inset') || '0', 10);
  var topInset = parseInt(params.get('topInset') || params.get('top_inset') || '0', 10);
  if (!isFinite(bottomInset) || bottomInset < 0) bottomInset = 0;
  if (!isFinite(topInset) || topInset < 0) topInset = 0;

  var root = document.documentElement;
  if (root) {
    root.setAttribute('data-xiaoai-embed', mode);
    if (appId) root.setAttribute('data-xiaoai-app', appId);
    if (scene) root.setAttribute('data-xiaoai-scene', scene);
    if (hidePet) root.setAttribute('data-xiaoai-hide-pet', '1');
    if (hideHeader) root.setAttribute('data-xiaoai-hide-header', '1');
    if (topInset > 0) root.style.setProperty('--xiaoai-embed-top', topInset + 'px');
    if (bottomInset > 0) {
      root.style.setProperty('--xiaoai-embed-bottom', bottomInset + 'px');
      root.setAttribute('data-xiaoai-has-bottom-inset', '1');
    }
  }

  var hostListeners = [];
  var sceneListeners = [];

  function setScene(rawScene) {
    var normalized = normalizeScene(rawScene);
    if (!normalized) return '';
    scene = normalized;
    if (embedApi) embedApi.scene = normalized;
    if (root) root.setAttribute('data-xiaoai-scene', normalized);
    if (isApp) writeSession(SESSION_SCENE_KEY, normalized);
    for (var i = 0; i < sceneListeners.length; i++) {
      try { sceneListeners[i](normalized); } catch (_) {}
    }
    return normalized;
  }

  function resolveAppUrl(targetAppId, queryString) {
    var base = '../' + encodeURIComponent(targetAppId) + '/';
    var q = String(queryString || '').replace(/^\?/, '');
    var sp = new URLSearchParams(q);
    if (isApp) {
      if (!sp.has('embed')) sp.set('embed', 'app');
      if (scene && !sp.has('scene')) sp.set('scene', scene);
    } else if (isHub && !sp.has('embed')) {
      sp.set('embed', 'hub');
    }
    var qs = sp.toString();
    return qs ? base + '?' + qs : base;
  }

  function notify(eventName, payload) {
    var msg = {
      source: 'xiaoai-web',
      type: eventName,
      appId: appId,
      mode: mode,
      payload: payload || {},
      timestamp: Date.now()
    };

    try {
      if (window.XiaoaiAndroid && typeof window.XiaoaiAndroid.onWebEvent === 'function') {
        window.XiaoaiAndroid.onWebEvent(JSON.stringify(msg));
      } else if (window.XiaoaiPetBridge && typeof window.XiaoaiPetBridge.postMessage === 'function') {
        window.XiaoaiPetBridge.postMessage(JSON.stringify(msg));
      } else if (window.AndroidBridge && typeof window.AndroidBridge.postMessage === 'function') {
        window.AndroidBridge.postMessage(JSON.stringify(msg));
      }
    } catch (_) {}

    if (isHub && window.parent && window.parent !== window) {
      try {
        window.parent.postMessage(msg, window.location.origin);
      } catch (_) {}
    }
  }

  /* ==================== Cross-Module Auth Key Sharing ==================== */
  var authApi = {
    remember: function (key) {
      var clean = String(key || '').trim();
      if (!clean) return;
      writeLocal(SHARED_AUTH_KEY, clean);
    },
    getCandidate: function (ownKey) {
      if (ownKey && String(ownKey).trim()) return String(ownKey).trim();
      for (var i = 0; i < KNOWN_AUTH_KEYS.length; i++) {
        var val = String(readLocal(KNOWN_AUTH_KEYS[i]) || '').trim();
        if (val) return val;
      }
      return '';
    },
    clearShared: function () {
      writeLocal(SHARED_AUTH_KEY, '');
    }
  };

  /* ==================== Cross-Module Today Briefing Store ==================== */
  function loadBriefAll() {
    try {
      var raw = readLocal(SHARED_BRIEF_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  var briefApi = {
    getAll: loadBriefAll,
    get: function (moduleName) {
      var all = loadBriefAll();
      return all[moduleName] || null;
    },
    update: function (moduleName, data) {
      if (!moduleName || !data || typeof data !== 'object') return;
      var all = loadBriefAll();
      var prev = (all[moduleName] && typeof all[moduleName] === 'object') ? all[moduleName] : {};
      var merged = Object.assign({}, prev, data, { updatedAt: Date.now() });
      all[moduleName] = merged;
      try {
        writeLocal(SHARED_BRIEF_KEY, JSON.stringify(all));
      } catch (_) {}
      notify('xiaoai:brief_updated', { module: moduleName, summary: merged, all: all });
    }
  };

  /* ==================== Standardized Pet Action Events ==================== */
  function emitAction(action, detail) {
    if (!action) return;
    notify('xiaoai:action', Object.assign({
      action: action,
      module: appId
    }, detail || {}));
  }

  function openApp(targetAppId, queryString) {
    if (APP_IDS.indexOf(targetAppId) === -1) return false;
    var cleanQuery = String(queryString || '').replace(/^\?/, '');

    if (isHub && window.parent && window.parent !== window) {
      notify('xiaoai:navigate', { app: targetAppId, query: cleanQuery });
      return true;
    }

    if (isApp) {
      try {
        if (window.XiaoaiAndroid && typeof window.XiaoaiAndroid.openApp === 'function') {
          window.XiaoaiAndroid.openApp(targetAppId, cleanQuery);
          return true;
        }
      } catch (_) {}
      window.location.href = resolveAppUrl(targetAppId, cleanQuery);
      return true;
    }

    window.location.href = resolveAppUrl(targetAppId, cleanQuery);
    return true;
  }

  function parseXiaoaiLink(href) {
    if (!href) return null;
    try {
      var u = new URL(href, window.location.href);
      if (u.origin !== window.location.origin) return null;
      for (var i = 0; i < APP_IDS.length; i++) {
        var id = APP_IDS[i];
        var needle = '/' + id + '/';
        if (u.pathname.endsWith(needle) || u.pathname.endsWith('/' + id) || u.pathname.indexOf(needle + 'index.html') !== -1) {
          return { app: id, query: u.search.replace(/^\?/, '') };
        }
      }
    } catch (_) {}
    return null;
  }

  function injectStandaloneBar() {
    if (isEmbedded || !document.body || document.getElementById('xiaoai-suite-bar')) return;

    var bar = document.createElement('nav');
    bar.id = 'xiaoai-suite-bar';
    bar.setAttribute('aria-label', '小愛相關網站快速切換');

    var linksHtml = APPS.map(function (a) {
      var activeCls = a.id === appId ? ' is-active' : '';
      var ariaCur = a.id === appId ? ' aria-current="page"' : '';
      return '<a class="xsb-link' + activeCls + '" href="' + a.path + '" data-xiaoai-nav="' + a.id + '"' + ariaCur + '>' +
        '<span>' + a.icon + '</span><span>' + a.label + '</span>' +
      '</a>';
    }).join('');

    var hubHref = '../xiaoai-hub/' + (appId ? '?app=' + encodeURIComponent(appId) : '');
    bar.innerHTML =
      '<div class="xsb-inner">' +
        '<div class="xsb-links">' + linksHtml + '</div>' +
        '<a class="xsb-hub" href="' + hubHref + '" title="在單頁總控台開啟全部小愛工具">' +
          '<img class="xsb-avatar" src="../xiaoai/xiaoai_idle.png" alt="小愛" />' +
          '<span class="xsb-hub-text">整合總控台</span>' +
        '</a>' +
      '</div>';

    document.body.insertBefore(bar, document.body.firstChild);
  }

  function bindCrossAppLinks() {
    if (!isEmbedded) return;
    document.addEventListener('click', function (e) {
      var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!link) return;
      var parsed = parseXiaoaiLink(link.getAttribute('href'));
      if (!parsed) return;
      e.preventDefault();
      openApp(parsed.app, parsed.query);
    }, true);
  }

  window.addEventListener('message', function (e) {
    if (e.origin !== window.location.origin || !e.data || e.data.source !== 'xiaoai-hub') return;
    if (e.data.type === 'xiaoai:set_scene' && e.data.scene) {
      setScene(e.data.scene);
    }
    for (var i = 0; i < hostListeners.length; i++) {
      try { hostListeners[i](e.data); } catch (_) {}
    }
  });

  // Helper callable directly from Android WebView evaluateJavascript()
  window.getXiaoaiBrief = function () {
    return JSON.stringify(loadBriefAll());
  };

  var embedApi = {
    version: '1.2',
    mode: mode,
    scene: scene,
    isApp: isApp,
    isHub: isHub,
    isEmbedded: isEmbedded,
    isStandalone: !isEmbedded,
    appId: appId,
    hidePet: hidePet,
    hideHeader: hideHeader,
    apps: APPS,
    auth: authApi,
    brief: briefApi,
    notify: notify,
    emitAction: emitAction,
    openApp: openApp,
    resolveAppUrl: resolveAppUrl,
    setScene: setScene,
    onSceneChange: function (fn) {
      if (typeof fn === 'function') sceneListeners.push(fn);
    },
    onHostMessage: function (fn) {
      if (typeof fn === 'function') hostListeners.push(fn);
    }
  };
  window.XiaoaiEmbed = embedApi;

  function onReady() {
    injectStandaloneBar();
    bindCrossAppLinks();
    notify('xiaoai:ready', {
      title: document.title || appId,
      url: window.location.href,
      scene: scene,
      brief: loadBriefAll()
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady);
  } else {
    onReady();
  }
})();

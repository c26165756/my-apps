/* ==========================================================================
   小愛空間 · 整合總控台邏輯 (xiaoai-hub/app.js)
   - Lazy-creates persistent iframes per module (instant switching, state kept)
   - Syncs ?app=... URL parameter & remembers last active app
   - Handles cross-app navigation via postMessage (e.g. twjp-map -> flight?dest=NRT)
   - Keyboard shortcuts Alt+1..4 on desktop
   ========================================================================== */
(function () {
  'use strict';

  var LAST_APP_KEY = 'xiaoai_hub_last_app_v1';
  var THEME_KEY = 'xiaoai_hub_shell_theme_v1';
  var COLLAPSE_KEY = 'xiaoai_hub_sidebar_collapsed_v1';

  var APP_MAP = {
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
    }
  };
  var APP_ORDER = ['xiaoai', 'twjp-map', 'flight', 'card'];

  var stageEl = document.getElementById('hub-stage');
  var progressEl = document.getElementById('hub-progress');
  var loaderEl = document.getElementById('hub-empty-loader');
  var loaderTextEl = document.getElementById('hub-loader-text');
  var extDesktopEl = document.getElementById('btn-external-desktop');
  var extMobileEl = document.getElementById('btn-external-mobile');
  var themeIconEl = document.getElementById('theme-toggle-icon');

  var frames = {};
  var loadedFlags = {};
  var currentApp = '';
  var currentQueryByApp = {};
  var progressTimer = null;

  function buildSrc(appId, extraQuery) {
    var meta = APP_MAP[appId];
    var sp = new URLSearchParams(String(extraQuery || '').replace(/^\?/, ''));
    sp.set('embed', 'hub');
    return meta.path + '?' + sp.toString();
  }

  function buildStandaloneHref(appId, extraQuery) {
    var meta = APP_MAP[appId];
    var sp = new URLSearchParams(String(extraQuery || '').replace(/^\?/, ''));
    sp.delete('embed');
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
    if (!meta || !stageEl) return null;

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
    if (!APP_MAP[appId]) appId = 'xiaoai';
    var opts = options || {};
    var extraQuery = opts.query || '';
    var forceReload = Boolean(opts.forceReload);

    var wasLoaded = Boolean(loadedFlags[appId]) && !forceReload && !extraQuery;
    currentApp = appId;

    var frame = ensureFrame(appId, extraQuery, forceReload);
    Object.keys(frames).forEach(function (id) {
      frames[id].classList.toggle('is-active', id === appId);
    });

    if (wasLoaded) {
      if (loaderEl) loaderEl.classList.add('is-hidden');
      finishProgress();
    } else {
      if (loaderTextEl) loaderTextEl.textContent = '正在載入「' + APP_MAP[appId].shortTitle + '」…';
      if (loaderEl && !frames[appId].dataset.everLoaded) {
        loaderEl.classList.remove('is-hidden');
      }
      showProgress();
    }

    if (frame) {
      frame.addEventListener('load', function markEver() {
        frame.dataset.everLoaded = '1';
      }, { once: true });
    }

    setNavStates(appId);
    updateExternalLinks(appId);
    document.title = APP_MAP[appId].shortTitle + ' · 小愛空間';

    try {
      localStorage.setItem(LAST_APP_KEY, appId);
    } catch (_) {}

    if (opts.updateUrl !== false && window.history && window.history.replaceState) {
      var nextParams = new URLSearchParams();
      nextParams.set('app', appId);
      if (extraQuery) {
        var extra = new URLSearchParams(extraQuery.replace(/^\?/, ''));
        extra.forEach(function (val, key) {
          if (key !== 'app' && key !== 'embed') nextParams.set(key, val);
        });
      }
      var nextUrl = window.location.pathname + '?' + nextParams.toString();
      window.history.replaceState({ app: appId }, '', nextUrl);
    }
  }

  function reloadCurrentApp() {
    if (!currentApp) return;
    switchApp(currentApp, {
      query: currentQueryByApp[currentApp] || '',
      forceReload: true,
      updateUrl: false
    });
  }

  function syncThemeUI() {
    var theme = document.documentElement.getAttribute('data-shell-theme') === 'light' ? 'light' : 'dark';
    if (themeIconEl) themeIconEl.textContent = theme === 'light' ? '☀️' : '🌙';
    var meta = document.getElementById('hub-theme-color');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#F8FAFC' : '#0D131F');
  }

  function toggleTheme() {
    var cur = document.documentElement.getAttribute('data-shell-theme') === 'light' ? 'light' : 'dark';
    var next = cur === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-shell-theme', next);
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
    syncThemeUI();
  }

  function toggleSidebar() {
    var collapsed = document.documentElement.getAttribute('data-sidebar-collapsed') === '1';
    if (collapsed) {
      document.documentElement.removeAttribute('data-sidebar-collapsed');
      try { localStorage.setItem(COLLAPSE_KEY, '0'); } catch (_) {}
    } else {
      document.documentElement.setAttribute('data-sidebar-collapsed', '1');
      try { localStorage.setItem(COLLAPSE_KEY, '1'); } catch (_) {}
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
      try {
        var saved = localStorage.getItem(LAST_APP_KEY);
        if (saved && APP_MAP[saved]) appId = saved;
      } catch (_) {}
    }
    if (!appId) appId = 'xiaoai';

    var forwarded = new URLSearchParams();
    params.forEach(function (val, key) {
      if (key !== 'app' && key !== 'embed') forwarded.set(key, val);
    });

    return { appId: appId, query: forwarded.toString() };
  }

  function bindEvents() {
    document.querySelectorAll('[data-hub-app]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-hub-app');
        if (id) switchApp(id);
      });
    });

    var reloadDesktop = document.getElementById('btn-reload-desktop');
    var reloadMobile = document.getElementById('btn-reload-mobile');
    if (reloadDesktop) reloadDesktop.addEventListener('click', reloadCurrentApp);
    if (reloadMobile) reloadMobile.addEventListener('click', reloadCurrentApp);

    var themeBtn = document.getElementById('btn-theme-toggle');
    if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

    var collapseBtn = document.getElementById('btn-collapse-sidebar');
    if (collapseBtn) collapseBtn.addEventListener('click', toggleSidebar);

    window.addEventListener('keydown', function (e) {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      var idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < APP_ORDER.length) {
        e.preventDefault();
        switchApp(APP_ORDER[idx]);
      }
    });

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
      } else if (msg.type === 'xiaoai:navigate' && msg.payload && APP_MAP[msg.payload.app]) {
        switchApp(msg.payload.app, {
          query: msg.payload.query || '',
          forceReload: Boolean(msg.payload.query)
        });
      }
    });
  }

  syncThemeUI();
  bindEvents();
  var init = getInitialLaunch();
  switchApp(init.appId, { query: init.query });
})();

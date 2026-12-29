(function () {
  'use strict';

  const GAS_URL = window.GYM_GAS_URL || 'https://script.google.com/macros/s/AKfycbzvtAE0jkAakdVTNhJkA2vu00qd_wzLzg_fCQqteVAxjaL8YY6L4o2labSiQKBJK5ILag/exec';
  const STORAGE_KEY_SECRET = 'gym_app_secret_key';
  const STORAGE_KEY_CACHE = 'gym_sheet_cache_v2';

  const DAY_NAMES = ['', '週一', '週二', '週三', '週四', '週五', '週六', '週日'];

  const MACHINE_CATS = [
    { id: 'all', label: '全部' },
    { id: '1. 腿部與有氧', label: '🦵 腿部與有氧' },
    { id: '2. 核心訓練', label: '🔥 核心' },
    { id: '3. 胸部訓練', label: '💪 胸部' },
    { id: '4. 背部訓練', label: '🦅 背部' },
    { id: '5. 肩部與手臂', label: '🦾 肩部與手臂' }
  ];

  const DEFAULT_DATA = {
    apiVersion: '',
    version: '',
    syncedAt: '',
    sheetUpdatedAt: '',
    planMeta: {
      title: '本週專屬訓練計畫',
      focus: '登入並同步試算表後將顯示最新課表、61 項器材紀錄與體重趨勢。',
      cycleRange: '尚未同步'
    },
    planItems: [],
    machines: [],
    weights: [],
    weightStats: { latest: null, min: null, avg: null, count: 0, deltaPrev: null }
  };

  const STORAGE_KEY_TIMER = 'gym_rest_timer_state_v1';

  let appData = loadInitialData();
  let currentTab = 'plan';
  let activeDay = getTodayDayOfWeek();
  let selectedMachineCats = new Set();
  let selectedSubFilters = new Set();
  let machineSortMode = 'default';
  let expandedHistoryRows = new Set();
  let showAllWeights = false;
  let editingMachineRow = 0;
  let upgradeBannerDismissed = false;
  let toastTimer = null;

  // Rest timer state
  let restTotalSec = 0;
  let restRemainSec = 0;
  let restEndAt = 0;
  let restInterval = null;
  let restLabelText = '組間休息倒數';
  let restExerciseName = '';

  /* ==================== 工具函式 ==================== */

  function $(id) { return document.getElementById(id); }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function todayIso() {
    const d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function getTodayDayOfWeek() {
    const g = new Date().getDay();
    return g === 0 ? 7 : g; // 1=週一 .. 7=週日
  }

  function normName(s) {
    return String(s || '').toLowerCase()
      .replace(/\([^)]*\)|（[^）]*）/g, '')
      .replace(/[\s\-_\/・·🆕]/g, '')
      .replace(/灣舉/g, '彎舉');
  }

  function showToast(msg, ms) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, ms || 2600);
  }

  function getAuthKey() {
    try { return String(localStorage.getItem(STORAGE_KEY_SECRET) || '').trim(); } catch (_) { return ''; }
  }

  function setAuthKey(k) {
    try { localStorage.setItem(STORAGE_KEY_SECRET, String(k || '').trim()); } catch (_) {}
    if (window.XiaoaiEmbed && window.XiaoaiEmbed.auth && k) {
      window.XiaoaiEmbed.auth.remember(k);
    }
  }

  function clearAuthKey() {
    try { localStorage.removeItem(STORAGE_KEY_SECRET); } catch (_) {}
  }

  function loadInitialData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CACHE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return Object.assign({}, DEFAULT_DATA, parsed);
        }
      }
    } catch (_) {}
    return Object.assign({}, DEFAULT_DATA);
  }

  function saveDataCache(data) {
    try { localStorage.setItem(STORAGE_KEY_CACHE, JSON.stringify(data)); } catch (_) {}
  }

  function showLockScreen(errText) {
    const el = $('lockScreen');
    if (el) el.classList.remove('hidden');
    if ($('lockErrMsg')) $('lockErrMsg').textContent = errText || '';
    setTimeout(function () {
      if ($('lockKeyInput')) $('lockKeyInput').focus();
    }, 60);
  }

  function hideLockScreen() {
    const el = $('lockScreen');
    if (el) el.classList.add('hidden');
  }

  function showUpgradeBanner() {
    if (upgradeBannerDismissed) return;
    const el = $('gasUpgradeBanner');
    if (el) el.classList.remove('hidden');
  }

  /* ==================== API 連線 ==================== */

  async function parseApiResponse(rawRes) {
    const txt = await rawRes.text();
    const trimmed = String(txt || '').trim();
    if (!trimmed) throw new Error('伺服器回應為空');
    if (trimmed.charAt(0) === '<') {
      const err = new Error('後端仍為舊版 HTML 部署，請更新 gym/gas/Code.gs v2.0');
      err.code = 'GAS_LEGACY_HTML';
      throw err;
    }
    return JSON.parse(trimmed);
  }

  async function apiGet(action, params, overrideKey) {
    const key = overrideKey || getAuthKey();
    const qs = new URLSearchParams(Object.assign({ action: action, key: key, t: String(Date.now()) }, params || {}));
    const rawRes = await fetch(GAS_URL + '?' + qs.toString(), { method: 'GET', redirect: 'follow' });
    return parseApiResponse(rawRes);
  }

  async function apiPost(action, payload) {
    const key = getAuthKey();
    const rawRes = await fetch(GAS_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: action, key: key, payload: payload || {} })
    });
    return parseApiResponse(rawRes);
  }

  function publishGymBrief() {
    if (!window.XiaoaiEmbed || !window.XiaoaiEmbed.brief) return;
    const items = (appData.planItems || []).filter(function (x) { return x.status !== '休兵'; });
    const done = items.filter(function (x) { return x.status === '已完成' || x.status === '超標完成'; }).length;
    const todayItems = (appData.planItems || []).filter(function (x) { return x.dayOfWeek === getTodayDayOfWeek(); });
    const todayDone = todayItems.filter(function (x) { return x.status === '已完成' || x.status === '超標完成'; }).length;
    window.XiaoaiEmbed.brief.update('gym', {
      weeklyDone: done,
      weeklyTotal: items.length,
      todayDone: todayDone,
      todayTotal: todayItems.length,
      latestWeight: appData.weightStats ? appData.weightStats.latest : null,
      machinesCount: (appData.machines || []).length
    });
  }

  function applyFreshData(fresh) {
    if (!fresh || typeof fresh !== 'object') return;
    appData = Object.assign({}, DEFAULT_DATA, fresh);
    saveDataCache(appData);
    if ($('gasUpgradeBanner')) $('gasUpgradeBanner').classList.add('hidden');
    publishGymBrief();
    renderAllViews();
  }

  async function syncFromSheet(opts) {
    const o = opts || {};
    const key = o.overrideKey || getAuthKey();
    if (!key) return false;
    const icon = $('syncIcon');
    const txt = $('syncBtnText');
    if (icon) icon.classList.add('spinning');
    if (txt) txt.textContent = '同步中';

    try {
      let res = null;
      if (!o.force && !o.overrideKey && window.__gymPrefetch && window.__gymPrefetch.promise) {
        const p = window.__gymPrefetch.promise;
        window.__gymPrefetch = null;
        try {
          const rawRes = await p;
          if (rawRes && rawRes.ok) res = await parseApiResponse(rawRes);
        } catch (preErr) {
          if (preErr && preErr.code === 'GAS_LEGACY_HTML') throw preErr;
        }
      }
      if (!res) {
        const params = {};
        if (o.force) params.force = '1';
        else if (appData && appData.version) params.clientVersion = String(appData.version);
        res = await apiGet('init', params, key);
      }

      if (res && res.ok) {
        if (window.XiaoaiEmbed && window.XiaoaiEmbed.auth) {
          window.XiaoaiEmbed.auth.remember(key);
        }
        if (res.notModified) {
          appData.syncedAt = res.syncedAt || appData.syncedAt;
          saveDataCache(appData);
          updateSyncMeta();
          if (o.force) showToast('✓ 已是最新資料');
        } else {
          applyFreshData(res);
          if (o.force) showToast('✓ 已同步最新課表、器材與體重');
        }
        return true;
      } else if (res && res.authFailed) {
        clearAuthKey();
        showLockScreen(res.error || '暗號錯誤，請重新輸入！');
        return false;
      } else {
        showToast((res && res.error) || '同步失敗，已使用離線快取');
        return false;
      }
    } catch (err) {
      if (err && err.code === 'GAS_LEGACY_HTML') {
        showUpgradeBanner();
        showToast('請先將 gym/gas/Code.gs v2.0 部署到 Apps Script', 3800);
      } else {
        if (txt) txt.textContent = '離線';
        showToast('無法連線試算表，已使用本機快取');
      }
      return false;
    } finally {
      if (icon) icon.classList.remove('spinning');
      if (txt && txt.textContent === '同步中') txt.textContent = '同步';
    }
  }

  /* ==================== 組間休息計時器 ==================== */

  function playBeep() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      [0, 0.22].forEach(function (offset) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.18, ctx.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + offset);
        osc.stop(ctx.currentTime + offset + 0.19);
      });
    } catch (_) {}
    try {
      if (navigator.vibrate) navigator.vibrate([160, 80, 160]);
    } catch (_) {}
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return ('0' + m).slice(-2) + ':' + ('0' + r).slice(-2);
  }

  function saveTimerStorage() {
    try {
      if (restEndAt > Date.now()) {
        localStorage.setItem(STORAGE_KEY_TIMER, JSON.stringify({
          endAt: restEndAt,
          totalSec: restTotalSec,
          label: restLabelText,
          exerciseName: restExerciseName
        }));
      } else {
        localStorage.removeItem(STORAGE_KEY_TIMER);
      }
    } catch (_) {}
  }

  function emitRestTimerSync(state) {
    saveTimerStorage();
    if (window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
      const remSec = restEndAt > 0 ? Math.max(0, Math.ceil((restEndAt - Date.now()) / 1000)) : 0;
      window.XiaoaiEmbed.emitAction('gym_rest_timer', {
        state: state,
        seconds: remSec,
        totalSeconds: restTotalSec,
        endAtMs: restEndAt,
        label: restLabelText,
        exerciseName: restExerciseName,
        mood: state === 'done' ? 'cheer' : 'happy'
      });
    }
  }

  function updateRestTimerUI() {
    const bar = $('restTimerActive');
    if (!bar) return;
    if (!restEndAt) {
      bar.classList.add('hidden');
      return;
    }
    const rem = Math.max(0, (restEndAt - Date.now()) / 1000);
    restRemainSec = rem;
    $('timerLabel').textContent = restLabelText;
    $('timerDisplay').textContent = formatMMSS(rem);
    const pct = restTotalSec > 0 ? Math.max(0, Math.min(100, (rem / restTotalSec) * 100)) : 0;
    $('timerFill').style.width = pct.toFixed(1) + '%';
    bar.classList.remove('hidden');

    if (rem <= 0) {
      stopRestTimer(true);
      playBeep();
      showToast('⏱️ 休息結束！下一組衝刺 💪', 3600);
    }
  }

  function startRestTimer(seconds, label) {
    const sec = Math.max(10, parseInt(seconds, 10) || 90);
    restTotalSec = sec;
    restRemainSec = sec;
    restEndAt = Date.now() + sec * 1000;
    restExerciseName = String(label || '').trim();
    restLabelText = restExerciseName ? ('組間休息 · ' + restExerciseName) : '組間休息倒數';
    if (restInterval) clearInterval(restInterval);
    updateRestTimerUI();
    emitRestTimerSync('start');
    restInterval = setInterval(updateRestTimerUI, 250);
  }

  function addRestTime(deltaSec) {
    if (!restEndAt) return;
    restTotalSec += deltaSec;
    restEndAt += deltaSec * 1000;
    updateRestTimerUI();
    emitRestTimerSync('add');
  }

  function stopRestTimer(isDone) {
    if (restInterval) {
      clearInterval(restInterval);
      restInterval = null;
    }
    const hadTimer = restEndAt > 0;
    restEndAt = 0;
    restTotalSec = 0;
    restRemainSec = 0;
    if ($('restTimerActive')) $('restTimerActive').classList.add('hidden');
    if (hadTimer) {
      emitRestTimerSync(isDone === true ? 'done' : 'stop');
    } else {
      saveTimerStorage();
    }
  }

  function restorePersistedTimer() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_TIMER);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && saved.endAt > Date.now() + 1000) {
        restEndAt = Number(saved.endAt);
        restTotalSec = Math.max(10, Number(saved.totalSec) || 90);
        restExerciseName = String(saved.exerciseName || '');
        restLabelText = String(saved.label || '組間休息倒數');
        if (restInterval) clearInterval(restInterval);
        updateRestTimerUI();
        restInterval = setInterval(updateRestTimerUI, 250);
      } else {
        localStorage.removeItem(STORAGE_KEY_TIMER);
      }
    } catch (_) {}
  }

  window.__syncGymRestTimerFromNative = function (endAtMs, label) {
    const end = Number(endAtMs) || 0;
    const now = Date.now();
    if (end <= now + 500) {
      if (restInterval) {
        clearInterval(restInterval);
        restInterval = null;
      }
      restEndAt = 0;
      restTotalSec = 0;
      restRemainSec = 0;
      saveTimerStorage();
      if ($('restTimerActive')) $('restTimerActive').classList.add('hidden');
      return;
    }
    const remSec = Math.max(1, Math.ceil((end - now) / 1000));
    restEndAt = end;
    restTotalSec = Math.max(remSec, restTotalSec || remSec);
    restExerciseName = String(label || '').trim();
    restLabelText = restExerciseName ? ('組間休息 · ' + restExerciseName) : '組間休息倒數（桌寵同步）';
    saveTimerStorage();
    if (restInterval) clearInterval(restInterval);
    updateRestTimerUI();
    restInterval = setInterval(updateRestTimerUI, 250);
  };

  /* ==================== 分類配色與器材配對 ==================== */

  function getCategoryClass(cat) {
    const s = String(cat || '');
    if (s.indexOf('腿') >= 0 || s.indexOf('有氧') >= 0) return 'cat-legs';
    if (s.indexOf('胸') >= 0) return 'cat-chest';
    if (s.indexOf('背') >= 0) return 'cat-back';
    if (s.indexOf('肩') >= 0 || s.indexOf('手') >= 0) return 'cat-shoulder';
    if (s.indexOf('核心') >= 0) return 'cat-core';
    return 'cat-rest';
  }

  function getCategoryBadgeClass(cat) {
    const s = String(cat || '');
    if (s.indexOf('腿') >= 0 || s.indexOf('有氧') >= 0) return 'badge-emerald';
    if (s.indexOf('胸') >= 0) return 'badge-rose';
    if (s.indexOf('背') >= 0) return 'badge-sky';
    if (s.indexOf('肩') >= 0 || s.indexOf('手') >= 0) return 'badge-accent';
    if (s.indexOf('核心') >= 0) return 'badge-indigo';
    return 'badge-slate';
  }

  function mapPlanCatToMachineCat(planCat) {
    const s = String(planCat || '');
    if (s.indexOf('腿') >= 0 || s.indexOf('有氧') >= 0) return '1. 腿部與有氧';
    if (s.indexOf('核心') >= 0) return '2. 核心訓練';
    if (s.indexOf('胸') >= 0) return '3. 胸部訓練';
    if (s.indexOf('背') >= 0) return '4. 背部訓練';
    if (s.indexOf('肩') >= 0 || s.indexOf('手') >= 0) return '5. 肩部與手臂';
    return '';
  }

  function findMatchedMachine(exerciseName) {
    const target = normName(exerciseName);
    if (!target) return null;
    const list = appData.machines || [];
    let exact = list.find(function (m) { return normName(m.name) === target; });
    if (exact) return exact;
    return list.find(function (m) {
      const mn = normName(m.name);
      return mn && (mn.indexOf(target) >= 0 || target.indexOf(mn) >= 0);
    }) || null;
  }

  function parseHistoryEntries(notes) {
    const raw = String(notes || '').trim();
    if (!raw) return [];
    const parts = raw.split(/\s*\|\s*/).map(function (p) { return p.trim(); }).filter(Boolean);
    // 若多數帶日期 YYYY/MM/DD，讓最新日期排最上面
    const withDate = parts.map(function (p, idx) {
      const m = p.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
      const sortKey = m ? (m[1] + ('0' + m[2]).slice(-2) + ('0' + m[3]).slice(-2)) : '';
      return { text: p, sortKey: sortKey, idx: idx };
    });
    const hasDates = withDate.some(function (x) { return Boolean(x.sortKey); });
    if (hasDates) {
      withDate.sort(function (a, b) {
        if (a.sortKey && b.sortKey && a.sortKey !== b.sortKey) return b.sortKey.localeCompare(a.sortKey);
        if (a.sortKey && !b.sortKey) return -1;
        if (!a.sortKey && b.sortKey) return 1;
        return a.idx - b.idx;
      });
    }
    return withDate.map(function (x) { return x.text; });
  }

  /* ==================== Tab 1: 本週課表 ==================== */

  function fmtSetsText(v) {
    const s = String(v || '').trim();
    if (!s) return '';
    return /組$/.test(s) ? s : (s + ' 組');
  }

  function renderPlan() {
    const meta = appData.planMeta || DEFAULT_DATA.planMeta;
    const items = appData.planItems || [];

    const rawRange = String(meta.cycleRange || '本週課表').trim();
    const rangeMain = rawRange
      .replace(/\s*[（(][^）)]*[）)]\s*/g, '')
      .replace(/\s*~\s*/g, ' – ')
      .trim() || rawRange;
    const rawTitle = String(meta.title || '本週專屬訓練計畫').replace(/^🏋️\s*/, '').trim();
    let cleanTitle = rawTitle
      .replace(/^健身器材訓練計畫表\s*[|｜\-–—]\s*/, '')
      .replace(/\s*[（(]\s*\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}[^）)]*[）)]\s*$/, '')
      .trim();
    if (!cleanTitle) cleanTitle = '本週專屬課表';

    $('planRangeBadge').textContent = rangeMain;
    $('planTitleText').textContent = cleanTitle;
    $('planFocusText').textContent = meta.focus || '';

    const activeItems = items.filter(function (x) { return x.status !== '休兵' && x.category !== '身心充能'; });
    const doneCount = activeItems.filter(function (x) { return x.status === '已完成' || x.status === '超標完成'; }).length;
    const totalCount = activeItems.length;
    const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

    $('planPctVal').textContent = pct + '%';
    $('planPctSub').textContent = doneCount + ' / ' + totalCount + ' 動作完成';
    $('planProgressFill').style.width = pct + '%';

    // 整理每日清單
    const daysMap = {};
    items.forEach(function (it) {
      const d = it.dayOfWeek || 0;
      if (!daysMap[d]) daysMap[d] = { day: d, label: it.dayLabel || DAY_NAMES[d] || '其他', items: [] };
      daysMap[d].items.push(it);
    });

    const dayOrder = [1, 2, 3, 4, 5, 6, 7].filter(function (d) { return Boolean(daysMap[d]); });
    const todayDow = getTodayDayOfWeek();
    if (activeDay !== 0 && !daysMap[activeDay] && dayOrder.length) {
      activeDay = daysMap[todayDow] ? todayDow : dayOrder[0];
    }

    const pillsHtml = dayOrder.map(function (d) {
      const grp = daysMap[d];
      const dateMatch = grp.label.match(/\(([^)]+)\)/);
      const shortDate = dateMatch ? dateMatch[1] : '';
      const isRest = grp.items.every(function (x) { return x.status === '休兵' || x.category === '身心充能'; });
      const allDone = !isRest && grp.items.every(function (x) { return x.status === '已完成' || x.status === '超標完成'; });
      const isToday = d === todayDow;
      const subText = isRest ? '休兵' : (allDone ? '✓ 全完成' : (shortDate || (grp.items.length + ' 項')));
      return '<button type="button" class="day-pill' + (activeDay === d ? ' active' : '') + (allDone ? ' is-done' : '') + '" data-plan-day="' + d + '">' +
        '<span>' + DAY_NAMES[d] + (isToday ? '·今' : '') + '</span>' +
        '<span class="day-pill-sub tabular">' + esc(subText) + '</span>' +
      '</button>';
    }).join('') +
      '<button type="button" class="day-pill' + (activeDay === 0 ? ' active' : '') + '" data-plan-day="0">' +
        '<span>全部</span>' +
        '<span class="day-pill-sub tabular">' + items.length + ' 項</span>' +
      '</button>';
    $('planDayPills').innerHTML = pillsHtml;

    const visible = activeDay === 0 ? items : ((daysMap[activeDay] && daysMap[activeDay].items) || []);
    const activeGrp = daysMap[activeDay];
    $('planDayHeading').textContent = activeDay === 0
      ? '📅 本週全部課表'
      : ('📅 ' + (activeGrp ? activeGrp.label : DAY_NAMES[activeDay]) + (activeDay === todayDow ? '（今日課表）' : ''));
    $('planDayCount').textContent = visible.length + ' 個項目';

    const listEl = $('planList');
    if (!visible.length) {
      listEl.innerHTML = '<div class="empty-box">目前沒有課表資料，點右上角「同步」讀取試算表《本週課表》。</div>';
      return;
    }

    listEl.innerHTML = visible.map(function (it) {
      const catCls = getCategoryClass(it.category);
      const catBadgeCls = getCategoryBadgeClass(it.category);
      const isRest = it.status === '休兵' || it.category === '身心充能';
      const isDone = it.status === '已完成';
      const isExceeded = it.status === '超標完成';
      const isCompleted = isDone || isExceeded;

      const dayTag = activeDay === 0 && it.dayLabel
        ? '<span class="badge badge-slate">' + esc(it.dayLabel) + '</span>'
        : '';

      if (isRest) {
        return '' +
          '<article class="workout-row is-rest ' + catCls + '">' +
            '<div class="rest-icon-dot" aria-hidden="true">☕</div>' +
            '<div class="wr-main">' +
              '<div class="wr-meta-row">' + dayTag + '<span class="badge badge-indigo">休兵充能</span></div>' +
              '<h3 class="wr-title">' + esc(it.exercise) + '</h3>' +
              (it.focusNote ? '<div class="wr-note">' + esc(it.focusNote) + '</div>' : '') +
            '</div>' +
          '</article>';
      }

      const matched = findMatchedMachine(it.exercise);
      const prSets = matched ? fmtSetsText(matched.sets) : '';
      const prHint = matched
        ? ('<div class="wr-pr-hint mono">PR ' + esc(matched.weightText || '—') + (matched.weightNum ? 'kg' : '') +
           (prSets ? (' · ' + esc(prSets)) : '') +
           (matched.reps ? (' × ' + esc(matched.reps)) : '') +
           (matched.brand ? (' · ' + esc(matched.brand)) : '') + '</div>')
        : '';

      const nextCheckStatus = isCompleted ? '未開始' : '已完成';
      const checkBtnCls = isExceeded ? 'is-exceeded' : (isDone ? 'is-done' : '');
      const checkGlyph = isExceeded ? '🔥' : '✓';
      const statusPill = isExceeded
        ? '<span class="badge badge-accent">🔥 超標完成</span>'
        : (isDone ? '<span class="badge badge-emerald">✓ 已完成</span>' : '');

      const setsReps = [fmtSetsText(it.sets), it.reps ? esc(it.reps) : ''].filter(Boolean).join(' × ');
      const specParts = [];
      if (setsReps) specParts.push(setsReps);
      if (it.equipType) specParts.push(esc(it.equipType));
      const wtStr = String(it.targetWeight || '').trim();
      const wtRangeCls = wtStr.length > 4 ? ' is-range' : '';

      return '' +
        '<article class="workout-row ' + catCls + (isCompleted ? ' is-completed' : '') + '">' +
          '<button type="button" class="check-circle ' + checkBtnCls + '" data-plan-status="' + it.rowIndex + '" data-next-status="' + nextCheckStatus + '" aria-label="切換完成狀態">' + checkGlyph + '</button>' +
          '<div class="wr-main">' +
            '<div class="wr-meta-row">' + dayTag + '<span class="badge ' + catBadgeCls + '">' + esc(it.category || '訓練') + '</span>' + statusPill + '</div>' +
            '<h3 class="wr-title">' + esc(it.exercise) + '</h3>' +
            (specParts.length ? '<div class="wr-spec-line mono">' + specParts.join(' · ') + '</div>' : '') +
            prHint +
            (it.focusNote ? '<div class="wr-note">' + esc(it.focusNote) + '</div>' : '') +
          '</div>' +
          '<div class="wr-right">' +
            (wtStr
              ? '<div class="wr-weight-val"><span class="wr-weight-num display-num' + wtRangeCls + '">' + esc(wtStr) + '</span><span class="wr-weight-unit mono">kg</span></div>'
              : '') +
            '<div class="wr-actions">' +
              '<button type="button" class="icon-action-btn is-fire ' + (isExceeded ? 'active' : '') + '" data-plan-status="' + it.rowIndex + '" data-next-status="' + (isExceeded ? '已完成' : '超標完成') + '" title="標記超標完成">🔥</button>' +
              '<button type="button" class="icon-action-btn mono" data-start-rest="90" data-rest-name="' + esc(it.exercise) + '" title="啟動 90s 休息倒數">⏱️</button>' +
              '<button type="button" class="icon-action-btn" data-open-alt="' + it.rowIndex + '" title="客滿找替代器材">🔄</button>' +
            '</div>' +
          '</div>' +
        '</article>';
    }).join('');
  }

  async function updatePlanStatus(rowIndex, nextStatus) {
    const item = (appData.planItems || []).find(function (x) { return x.rowIndex === rowIndex; });
    if (!item) return;
    const prevStatus = item.status;
    item.status = nextStatus;
    renderPlan();

    try {
      const res = await apiPost('update_plan_status', { rowIndex: rowIndex, status: nextStatus });
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        showToast('✓ ' + (res.message || '已更新執行狀態'));
        if ((nextStatus === '已完成' || nextStatus === '超標完成') && window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
          window.XiaoaiEmbed.emitAction('gym_exercise_done', {
            exercise: item.exercise,
            exceeded: nextStatus === '超標完成',
            mood: 'happy',
            affectionDelta: nextStatus === '超標完成' ? 2 : 1
          });
        }
      } else {
        item.status = prevStatus;
        renderPlan();
        showToast((res && res.error) || '更新失敗（請確認已部署 Code.gs v2.0）', 3400);
      }
    } catch (err) {
      item.status = prevStatus;
      renderPlan();
      if (err && err.code === 'GAS_LEGACY_HTML') showUpgradeBanner();
      showToast('連線失敗：' + String(err && err.message ? err.message : err));
    }
  }

  /* ==================== 客滿找替代彈窗 (#altModal) ==================== */

  function openAltModal(planRowIndex) {
    const planItem = (appData.planItems || []).find(function (x) { return x.rowIndex === planRowIndex; });
    if (!planItem) return;
    const targetCat = mapPlanCatToMachineCat(planItem.category);
    const curNorm = normName(planItem.exercise);

    let alts = (appData.machines || []).filter(function (m) {
      if (normName(m.name) === curNorm) return false;
      if (targetCat && m.category === targetCat) return true;
      return false;
    });
    if (!alts.length) {
      alts = (appData.machines || []).slice(0, 10);
    }

    $('altModalTitle').textContent = '🔄 客滿替代器材：' + planItem.exercise;
    $('altModalSub').textContent = '同肌群分類「' + (targetCat || planItem.category) + '」歷史重量速查（共 ' + alts.length + ' 項）';

    const listEl = $('altModalList');
    listEl.innerHTML = alts.map(function (m) {
      const logs = parseHistoryEntries(m.notes);
      const latestLog = logs.length ? logs[0] : '';
      return '' +
        '<div class="alt-item">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<div style="min-width:0;">' +
              '<div style="font-size:13.5px;font-weight:800;color:var(--text-main);">' + esc(m.name) + '</div>' +
              '<div style="font-size:11px;color:var(--text-muted);">' + esc(m.equipType || '') + (m.brand ? (' · ' + esc(m.brand)) : '') + '</div>' +
            '</div>' +
            '<div class="tabular" style="text-align:right;flex-shrink:0;">' +
              '<div style="font-size:15px;font-weight:800;color:var(--accent-soft);">' + esc(m.weightText || '—') + (m.weightNum ? ' kg' : '') + '</div>' +
              '<div style="font-size:10.5px;color:var(--text-muted);">' + (m.sets ? (esc(m.sets) + '組') : '') + (m.reps ? (' × ' + esc(m.reps)) : '') + '</div>' +
            '</div>' +
          '</div>' +
          (latestLog ? '<div style="margin-top:6px;font-size:11px;color:var(--text-sub);line-height:1.45;">' + esc(latestLog) + '</div>' : '') +
        '</div>';
    }).join('');

    $('altModal').classList.remove('hidden');
  }

  function closeAltModal() {
    $('altModal').classList.add('hidden');
  }

  /* ==================== Tab 2: 器材快查 ==================== */

  function getLatestLogDateKey(notes) {
    const logs = parseHistoryEntries(notes);
    if (!logs.length) return '';
    const m = logs[0].match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    return m ? (m[1] + ('0' + m[2]).slice(-2) + ('0' + m[3]).slice(-2)) : '00000001';
  }

  function renderMachineCats() {
    const machines = appData.machines || [];
    const counts = { all: machines.length };
    machines.forEach(function (m) {
      counts[m.category] = (counts[m.category] || 0) + 1;
    });

    $('machineCatChips').innerHTML = MACHINE_CATS.map(function (c) {
      const cnt = counts[c.id] || 0;
      const isAct = c.id === 'all' ? selectedMachineCats.size === 0 : selectedMachineCats.has(c.id);
      return '<button type="button" data-mcat="' + esc(c.id) + '" class="chip-btn' + (isAct ? ' active' : '') + '">' +
        esc(c.label) + ' (' + cnt + ')' +
      '</button>';
    }).join('');
  }

  function renderMachineSubChips() {
    const box = $('machineSubChips');
    if (!box) return;
    const machines = appData.machines || [];
    const equipCounts = {};
    const brandCounts = {};
    let hasLogCnt = 0;

    machines.forEach(function (m) {
      const eq = String(m.equipType || '').trim();
      if (eq) equipCounts[eq] = (equipCounts[eq] || 0) + 1;
      const brRaw = String(m.brand || '').trim();
      if (brRaw) {
        const brKey = brRaw.toUpperCase();
        brandCounts[brKey] = (brandCounts[brKey] || 0) + 1;
      }
      if (parseHistoryEntries(m.notes).length > 0) hasLogCnt++;
    });

    const topEquips = Object.keys(equipCounts)
      .sort(function (a, b) { return equipCounts[b] - equipCounts[a]; })
      .slice(0, 6);
    const topBrands = Object.keys(brandCounts)
      .sort(function (a, b) { return brandCounts[b] - brandCounts[a]; })
      .slice(0, 4);

    const chips = [];
    topEquips.forEach(function (eq) {
      const token = 'equip:' + eq;
      chips.push({ token: token, label: eq + ' (' + equipCounts[eq] + ')' });
    });
    topBrands.forEach(function (br) {
      const token = 'brand:' + br;
      chips.push({ token: token, label: '🏷️ ' + br + ' (' + brandCounts[br] + ')' });
    });
    if (hasLogCnt > 0) {
      chips.push({ token: 'special:has_log', label: '🔥 有突破紀錄 (' + hasLogCnt + ')' });
    }

    box.innerHTML = chips.map(function (c) {
      const isAct = selectedSubFilters.has(c.token);
      return '<button type="button" data-msub="' + esc(c.token) + '" class="chip-btn chip-sub' + (isAct ? ' active' : '') + '">' +
        esc(c.label) +
      '</button>';
    }).join('');
  }

  function renderMachines() {
    renderMachineCats();
    renderMachineSubChips();
    const rawQ = String(($('machineSearchInput') && $('machineSearchInput').value) || '').trim().toLowerCase();
    const tokens = rawQ ? rawQ.split(/\s+/).filter(Boolean) : [];

    const selEquips = [];
    const selBrands = [];
    let requireLogs = false;
    selectedSubFilters.forEach(function (t) {
      if (t.indexOf('equip:') === 0) selEquips.push(t.slice(6));
      else if (t.indexOf('brand:') === 0) selBrands.push(t.slice(6));
      else if (t === 'special:has_log') requireLogs = true;
    });

    let list = (appData.machines || []).filter(function (m) {
      if (selectedMachineCats.size > 0 && !selectedMachineCats.has(m.category)) return false;
      if (selEquips.length > 0 && selEquips.indexOf(String(m.equipType || '').trim()) < 0) return false;
      if (selBrands.length > 0 && selBrands.indexOf(String(m.brand || '').trim().toUpperCase()) < 0) return false;
      if (requireLogs && parseHistoryEntries(m.notes).length === 0) return false;
      if (!tokens.length) return true;
      const hay = [m.name, m.category, m.equipType, m.brand, m.notes, m.weightText].join(' ').toLowerCase();
      return tokens.every(function (tk) { return hay.indexOf(tk) >= 0; });
    });

    if (machineSortMode === 'weight_desc') {
      list = list.slice().sort(function (a, b) {
        const wa = typeof a.weightNum === 'number' ? a.weightNum : -1;
        const wb = typeof b.weightNum === 'number' ? b.weightNum : -1;
        return wb - wa;
      });
    } else if (machineSortMode === 'recent_log') {
      list = list.slice().sort(function (a, b) {
        return getLatestLogDateKey(b.notes).localeCompare(getLatestLogDateKey(a.notes));
      });
    }

    const titleParts = [];
    if (selectedMachineCats.size > 0) {
      MACHINE_CATS.forEach(function (c) {
        if (selectedMachineCats.has(c.id)) titleParts.push(c.label);
      });
    }
    if (selEquips.length) titleParts.push(selEquips.join('／'));
    if (selBrands.length) titleParts.push(selBrands.join('／'));
    if (requireLogs) titleParts.push('有突破紀錄');
    if (rawQ) titleParts.push('「' + rawQ + '」');

    $('machineListTitle').textContent = titleParts.length
      ? ('🔍 ' + titleParts.join(' ＋ '))
      : '🏋️ 全部健身器材';
    $('machineListCount').textContent = '共 ' + list.length + ' 項';

    const box = $('machineList');
    if (!list.length) {
      box.innerHTML = '<div class="empty-box">' +
        ((appData.machines || []).length === 0 ? '尚無器材資料，請點右上角「同步」讀取試算表。' : '找不到同時符合這些篩選條件的器材，試著減少條件或按「重設」。') +
      '</div>';
      return;
    }

    box.innerHTML = list.map(function (m) {
      const catCls = getCategoryClass(m.category);
      const catBadgeCls = getCategoryBadgeClass(m.category);
      const logs = parseHistoryEntries(m.notes);
      const latestLog = logs.length ? logs[0] : '';
      const specText = [fmtSetsText(m.sets), m.reps ? ('× ' + m.reps) : ''].filter(Boolean).join(' ');

      return '' +
        '<article class="pr-row ' + catCls + '" data-open-machine="' + m.rowIndex + '">' +
          '<div class="pr-col-info">' +
            '<div class="badge-row">' +
              '<span class="badge ' + catBadgeCls + '">' + esc(m.category.replace(/^\d+\.\s*/, '')) + '</span>' +
              (m.equipType ? '<span class="badge badge-slate">' + esc(m.equipType) + '</span>' : '') +
              (m.brand ? '<span class="badge badge-accent">' + esc(m.brand) + '</span>' : '') +
              (logs.length ? '<span class="badge badge-emerald mono">📈 ' + logs.length + '</span>' : '') +
            '</div>' +
            '<h3 class="pr-name">' + esc(m.name) + '</h3>' +
            (latestLog ? '<div class="pr-log-preview">' + esc(latestLog) + '</div>' : '') +
          '</div>' +
          '<div class="pr-col-spec mono">' + esc(specText || '—') + '</div>' +
          '<div class="pr-col-weight">' +
            '<div class="pr-weight-big display-num">' + esc(m.weightText || '—') + (m.weightNum ? '<span class="wr-weight-unit">kg</span>' : '') + '</div>' +
            '<div class="pr-weight-sub mono">' + esc(specText || '點看詳情 ›') + '</div>' +
          '</div>' +
          '<div class="pr-col-acts">' +
            '<button type="button" class="icon-action-btn mono" data-start-rest="90" data-rest-name="' + esc(m.name) + '" title="90s 休息倒數">⏱️ 90s</button>' +
            '<button type="button" class="icon-action-btn" data-edit-machine="' + m.rowIndex + '" title="更新重量與 PR">✏️ 更新</button>' +
          '</div>' +
        '</article>';
    }).join('');
  }

  function openMachineDetailModal(rowIndex) {
    const m = (appData.machines || []).find(function (x) { return x.rowIndex === rowIndex; });
    const box = $('machineDetailContent');
    if (!m || !box) return;
    const catCls = getCategoryClass(m.category);
    const catBadgeCls = getCategoryBadgeClass(m.category);
    const logs = parseHistoryEntries(m.notes);

    const historyHtml = logs.length
      ? ('<div class="md-history-list">' + logs.map(function (line) {
          return '<div class="md-history-row">' + esc(line) + '</div>';
        }).join('') + '</div>')
      : '<div class="empty-box" style="padding:14px 10px;">目前尚未記錄突破筆記，點下方「✏️ 更新重量 / PR」即可追加至試算表。</div>';

    box.innerHTML = '' +
      '<div class="md-hero ' + catCls + '">' +
        '<div class="md-hero-top">' +
          '<div style="min-width:0;">' +
            '<div class="badge-row">' +
              '<span class="badge ' + catBadgeCls + '">' + esc(m.category.replace(/^\d+\.\s*/, '')) + '</span>' +
              (m.equipType ? '<span class="badge badge-slate">' + esc(m.equipType) + '</span>' : '') +
              (m.brand ? '<span class="badge badge-accent">' + esc(m.brand) + '</span>' : '') +
            '</div>' +
            '<h2 class="md-name">' + esc(m.name) + '</h2>' +
          '</div>' +
          '<button type="button" data-md-close class="modal-close" aria-label="關閉">✕</button>' +
        '</div>' +
        '<div class="md-stats-bar">' +
          '<div><div class="md-stat-lbl">目前重量</div><div class="md-stat-val mono is-accent">' + esc(m.weightText || '—') + (m.weightNum ? ' kg' : '') + '</div></div>' +
          '<div><div class="md-stat-lbl">組數</div><div class="md-stat-val mono">' + esc(m.sets || '—') + '</div></div>' +
          '<div><div class="md-stat-lbl">次數 / 時間</div><div class="md-stat-val mono" style="font-size:14px;">' + esc(m.reps || '—') + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="md-history-sec">' +
        '<div class="kicker-tag mono">PR &amp; PROGRESS TIMELINE (' + logs.length + ')</div>' +
        historyHtml +
      '</div>' +
      '<div class="md-actions-bar">' +
        '<button type="button" class="mini-btn" data-start-rest="90" data-rest-name="' + esc(m.name) + '">⏱️ 啟動 90s 計時</button>' +
        '<button type="button" class="mini-btn mini-btn-accent" data-edit-machine="' + m.rowIndex + '">✏️ 更新重量 / PR</button>' +
      '</div>';

    $('machineDetailModal').classList.remove('hidden');
  }

  function closeMachineDetailModal() {
    if ($('machineDetailModal')) $('machineDetailModal').classList.add('hidden');
  }

  function openMachineModal(rowIndex) {
    const m = (appData.machines || []).find(function (x) { return x.rowIndex === rowIndex; });
    if (!m) return;
    editingMachineRow = m.rowIndex;
    $('machineModalTitle').textContent = '✏️ 更新：' + m.name;
    $('machineModalSub').textContent = m.category + (m.equipType ? (' · ' + m.equipType) : '');
    $('mWeightInput').value = m.weightText || '';
    $('mSetsInput').value = m.sets || '';
    $('mRepsInput').value = m.reps || '';
    $('mBrandInput').value = m.brand || '';
    $('mLogInput').value = '';
    $('machineModal').classList.remove('hidden');
  }

  function closeMachineModal() {
    $('machineModal').classList.add('hidden');
    editingMachineRow = 0;
  }

  async function submitMachineModal() {
    if (!editingMachineRow) return;
    const btn = $('machineSaveBtn');
    btn.disabled = true;
    btn.textContent = '寫入試算表中...';
    try {
      const res = await apiPost('update_machine', {
        rowIndex: editingMachineRow,
        weightText: ($('mWeightInput').value || '').trim(),
        sets: ($('mSetsInput').value || '').trim(),
        reps: ($('mRepsInput').value || '').trim(),
        brand: ($('mBrandInput').value || '').trim(),
        appendLog: ($('mLogInput').value || '').trim()
      });
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        showToast('✓ ' + (res.message || '已更新器材重量'));
        if (window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
          window.XiaoaiEmbed.emitAction('gym_pr_updated', { mood: 'happy', affectionDelta: 2 });
        }
        closeMachineModal();
      } else {
        showToast((res && res.error) || '更新失敗（請確認已部署 Code.gs v2.0）', 3400);
      }
    } catch (err) {
      if (err && err.code === 'GAS_LEGACY_HTML') showUpgradeBanner();
      showToast('連線失敗：' + String(err && err.message ? err.message : err));
    } finally {
      btn.disabled = false;
      btn.textContent = '✓ 更新至試算表';
    }
  }

  /* ==================== Tab 3: 體重與趨勢圖 ==================== */

  function renderWeightSvgChart(weights) {
    const box = $('weightChartBox');
    const cap = $('weightChartCaption');
    if (!box) return;
    const slice = weights.slice(-30);
    if (slice.length < 2) {
      box.innerHTML = '<div style="height:150px;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--text-muted);">至少需要 2 筆體重紀錄才會繪製趨勢圖</div>';
      if (cap) cap.textContent = '';
      return;
    }

    const W = 420;
    const H = 158;
    const padL = 38;
    const padR = 16;
    const padT = 22;
    const padB = 24;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const kgs = slice.map(function (w) { return w.kg; });
    const rawMin = Math.min.apply(null, kgs);
    const rawMax = Math.max.apply(null, kgs);
    const minY = Math.floor((rawMin - 0.5) * 2) / 2;
    const maxY = Math.ceil((rawMax + 0.5) * 2) / 2;
    const spanY = Math.max(1, maxY - minY);

    const pts = slice.map(function (w, idx) {
      const x = padL + (slice.length === 1 ? innerW / 2 : (idx / (slice.length - 1)) * innerW);
      const y = padT + innerH - ((w.kg - minY) / spanY) * innerH;
      return { x: x, y: y, w: w };
    });

    const polyStr = pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
    const areaStr = pts[0].x.toFixed(1) + ',' + (padT + innerH) + ' ' + polyStr + ' ' + pts[pts.length - 1].x.toFixed(1) + ',' + (padT + innerH);

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark'
      || document.documentElement.getAttribute('data-xiaoai-scene') === 'observatory';
    const strokeCol = isDark ? '#C8FF2E' : '#F24C1E';
    const dotLastCol = isDark ? '#34D399' : '#0C9469';
    const dotStrokeCol = isDark ? '#111720' : '#FFFFFF';
    const gridCol = isDark ? 'rgba(242,246,250,0.10)' : 'rgba(17,22,28,0.09)';
    const tickCol = isDark ? '#7F8FA3' : '#687482';

    const midY = (minY + maxY) / 2;
    const gridVals = [maxY, midY, minY];
    const gridHtml = gridVals.map(function (val) {
      const y = padT + innerH - ((val - minY) / spanY) * innerH;
      return '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="' + gridCol + '" stroke-dasharray="3,3" />' +
             '<text x="' + (padL - 5) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" font-weight="700" fill="' + tickCol + '">' + val.toFixed(1) + '</text>';
    }).join('');

    const dotsHtml = pts.map(function (p, i) {
      const isLast = i === pts.length - 1;
      const r = isLast ? 4.6 : 2.6;
      const fill = isLast ? dotLastCol : strokeCol;
      return '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + r + '" fill="' + fill + '" stroke="' + dotStrokeCol + '" stroke-width="1.5">' +
               '<title>' + esc(p.w.date + ' ' + p.w.kg.toFixed(1) + 'kg') + '</title>' +
             '</circle>';
    }).join('');

    const lastPt = pts[pts.length - 1];
    const firstDate = slice[0].date.slice(5);
    const lastDate = slice[slice.length - 1].date.slice(5);

    box.innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-label="體重趨勢折線圖">' +
        '<defs>' +
          '<linearGradient id="wAreaGrad" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="' + strokeCol + '" stop-opacity="0.26" />' +
            '<stop offset="100%" stop-color="' + strokeCol + '" stop-opacity="0.01" />' +
          '</linearGradient>' +
        '</defs>' +
        gridHtml +
        '<polygon points="' + areaStr + '" fill="url(#wAreaGrad)" />' +
        '<polyline points="' + polyStr + '" fill="none" stroke="' + strokeCol + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />' +
        dotsHtml +
        '<text x="' + (W - padR).toFixed(1) + '" y="13" text-anchor="end" font-size="11" font-weight="800" fill="' + dotLastCol + '">最新 ' + lastPt.w.kg.toFixed(1) + ' kg</text>' +
        '<text x="' + padL + '" y="' + (H - 6) + '" font-size="10" font-weight="700" fill="' + tickCol + '">' + esc(firstDate) + '</text>' +
        '<text x="' + (W - padR) + '" y="' + (H - 6) + '" text-anchor="end" font-size="10" font-weight="700" fill="' + tickCol + '">' + esc(lastDate) + '</text>' +
      '</svg>';

    if (cap) {
      cap.innerHTML = '<span>MIN ' + rawMin.toFixed(1) + ' kg</span><span>MAX ' + rawMax.toFixed(1) + ' kg</span>';
    }
  }

  function renderWeight() {
    const weights = appData.weights || [];
    const st = appData.weightStats || {};

    $('statLatestKg').textContent = st.latest != null ? (Number(st.latest).toFixed(1) + ' kg') : '--';
    if (st.deltaPrev != null) {
      const sign = st.deltaPrev > 0 ? '+' : '';
      $('statLatestDelta').textContent = '較前次 ' + sign + st.deltaPrev.toFixed(1) + ' kg';
    } else {
      $('statLatestDelta').textContent = '最新體重';
    }
    $('statMinKg').textContent = st.min != null ? (Number(st.min).toFixed(1) + ' kg') : '--';
    $('statAvgKg').textContent = st.avg != null ? (Number(st.avg).toFixed(1) + ' kg') : '--';
    $('statDaysCnt').textContent = String(st.count || weights.length || 0);

    renderWeightSvgChart(weights);

    const rev = weights.slice().reverse();
    const shown = showAllWeights ? rev : rev.slice(0, 24);
    $('weightHistorySub').textContent = '共 ' + weights.length + ' 筆';

    const listEl = $('weightList');
    if (!shown.length) {
      listEl.innerHTML = '<div class="empty-box">尚無體重紀錄，點上方「＋ 記今日體重」開始追蹤！</div>';
      return;
    }

    let html = shown.map(function (w) {
      return '' +
        '<div class="wt-entry">' +
          '<div class="wt-top">' +
            '<div class="wt-date-group">' +
              '<span class="wt-date mono">' + esc(w.date) + '</span>' +
              (w.weekday ? '<span class="badge badge-slate">週' + esc(w.weekday) + '</span>' : '') +
              (w.period ? '<span class="badge badge-sky">' + esc(w.period) + '</span>' : '') +
            '</div>' +
            '<div class="wt-kg display-num">' + Number(w.kg).toFixed(1) + ' <span style="font-size:12px;font-style:normal;">kg</span></div>' +
          '</div>' +
          (w.note ? '<div class="wt-note">' + esc(w.note) + '</div>' : '') +
        '</div>';
    }).join('');

    if (!showAllWeights && rev.length > 24) {
      html += '<button type="button" id="showAllWeightsBtn" class="btn-ghost" style="margin-top:10px;padding:9px;width:100%;">顯示全部 ' + rev.length + ' 筆紀錄 ▾</button>';
    }
    listEl.innerHTML = html;
  }

  function openWeightModal() {
    $('wDateInput').value = todayIso();
    const latest = appData.weightStats && appData.weightStats.latest;
    $('wKgInput').value = latest != null ? Number(latest).toFixed(1) : '70.0';
    $('wPeriodInput').value = '飯後';
    $('wNoteInput').value = '';
    $('weightModal').classList.remove('hidden');
  }

  function closeWeightModal() {
    $('weightModal').classList.add('hidden');
  }

  async function submitWeightModal() {
    const kg = Math.round((parseFloat($('wKgInput').value) || 0) * 10) / 10;
    if (!(kg > 20 && kg < 250)) {
      showToast('請輸入合理的體重數字 (kg)');
      return;
    }
    const btn = $('weightSaveBtn');
    btn.disabled = true;
    btn.textContent = '寫入試算表中...';
    try {
      const res = await apiPost('add_weight', {
        date: $('wDateInput').value || todayIso(),
        kg: kg,
        period: $('wPeriodInput').value || '飯後',
        note: ($('wNoteInput').value || '').trim()
      });
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        showToast('✓ ' + (res.message || '已寫入體重紀錄'));
        if (window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
          window.XiaoaiEmbed.emitAction('gym_weight_logged', { kg: kg, mood: 'happy', affectionDelta: 1 });
        }
        closeWeightModal();
      } else {
        showToast((res && res.error) || '寫入失敗（請確認已部署 Code.gs v2.0）', 3400);
      }
    } catch (err) {
      if (err && err.code === 'GAS_LEGACY_HTML') showUpgradeBanner();
      showToast('連線失敗：' + String(err && err.message ? err.message : err));
    } finally {
      btn.disabled = false;
      btn.textContent = '✓ 寫入試算表（並同步更新儀表板）';
    }
  }

  /* ==================== 導覽與整體渲染 ==================== */

  function switchTab(tab) {
    if (['plan', 'machines', 'weight'].indexOf(tab) < 0) return;
    currentTab = tab;
    ['plan', 'machines', 'weight'].forEach(function (t) {
      const p = $('panel-' + t);
      if (p) p.classList.toggle('hidden', t !== tab);
    });
    document.querySelectorAll('.nav-btn[data-tab]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function updateSyncMeta() {
    const el = $('syncMeta');
    if (!el) return;
    const cnt = (appData.machines || []).length;
    const latestKg = appData.weightStats && appData.weightStats.latest != null
      ? (' · ' + Number(appData.weightStats.latest).toFixed(1) + 'kg')
      : '';
    if (appData.syncedAt) {
      el.textContent = cnt + ' 項器材' + latestKg + ' · 同步 ' + appData.syncedAt;
    } else {
      el.textContent = cnt + ' 項器材' + latestKg + ' · 尚未同步';
    }
  }

  function renderAllViews() {
    updateSyncMeta();
    renderPlan();
    renderMachines();
    renderWeight();
  }

  /* ==================== 事件綁定 ==================== */

  function bindEvents() {
    async function tryUnlock() {
      const k = ($('lockKeyInput').value || '').trim();
      if (!k) return;
      const btn = $('lockSubmitBtn');
      btn.disabled = true;
      btn.textContent = '驗證連線中...';
      $('lockErrMsg').textContent = '';
      setAuthKey(k);
      const ok = await syncFromSheet({ overrideKey: k, force: true });
      btn.disabled = false;
      btn.textContent = '進入戰情室';
      if (ok || getAuthKey()) hideLockScreen();
    }
    $('lockSubmitBtn').addEventListener('click', tryUnlock);
    $('lockKeyInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryUnlock(); });

    $('syncBtn').addEventListener('click', function () { syncFromSheet({ force: true }); });
    $('openWeightBtn').addEventListener('click', openWeightModal);
    $('weightAddMainBtn').addEventListener('click', openWeightModal);
    $('dismissUpgradeBtn').addEventListener('click', function () {
      upgradeBannerDismissed = true;
      $('gasUpgradeBanner').classList.add('hidden');
    });

    document.querySelectorAll('.nav-btn[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-tab')); });
    });

    // Rest timer controls
    $('timerPlusBtn').addEventListener('click', function () { addRestTime(30); });
    $('timerStopBtn').addEventListener('click', stopRestTimer);

    // Day picker & plan list delegated actions
    $('planDayPills').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-plan-day]');
      if (!btn) return;
      activeDay = parseInt(btn.getAttribute('data-plan-day'), 10) || 0;
      renderPlan();
    });

    document.querySelector('main').addEventListener('click', function (e) {
      const restBtn = e.target.closest('[data-start-rest]');
      if (restBtn) {
        startRestTimer(restBtn.getAttribute('data-start-rest'), restBtn.getAttribute('data-rest-name') || '');
        return;
      }
      const statusBtn = e.target.closest('[data-plan-status]');
      if (statusBtn) {
        updatePlanStatus(
          parseInt(statusBtn.getAttribute('data-plan-status'), 10),
          statusBtn.getAttribute('data-next-status') || '已完成'
        );
        return;
      }
      const altBtn = e.target.closest('[data-open-alt]');
      if (altBtn) {
        openAltModal(parseInt(altBtn.getAttribute('data-open-alt'), 10));
        return;
      }
      const histBtn = e.target.closest('[data-toggle-hist]');
      if (histBtn) {
        const r = parseInt(histBtn.getAttribute('data-toggle-hist'), 10);
        if (expandedHistoryRows.has(r)) expandedHistoryRows.delete(r);
        else expandedHistoryRows.add(r);
        renderMachines();
        return;
      }
      const editMBtn = e.target.closest('[data-edit-machine]');
      if (editMBtn) {
        openMachineModal(parseInt(editMBtn.getAttribute('data-edit-machine'), 10));
        return;
      }
      if (e.target && e.target.id === 'showAllWeightsBtn') {
        showAllWeights = true;
        renderWeight();
        return;
      }
      if (e.target.closest('button, a, input, select, textarea, label')) return;
      const openMRow = e.target.closest('[data-open-machine]');
      if (openMRow) {
        openMachineDetailModal(parseInt(openMRow.getAttribute('data-open-machine'), 10));
      }
    });

    // Machine Detail Bottom Sheet (#machineDetailModal)
    if ($('machineDetailModal')) {
      $('machineDetailModal').addEventListener('click', function (e) {
        if (e.target === this || e.target.closest('[data-md-close]')) {
          closeMachineDetailModal();
          return;
        }
        const restBtn = e.target.closest('[data-start-rest]');
        if (restBtn) {
          startRestTimer(restBtn.getAttribute('data-start-rest'), restBtn.getAttribute('data-rest-name') || '');
          closeMachineDetailModal();
          return;
        }
        const editBtn = e.target.closest('[data-edit-machine]');
        if (editBtn) {
          const r = parseInt(editBtn.getAttribute('data-edit-machine'), 10);
          closeMachineDetailModal();
          openMachineModal(r);
        }
      });
    }

    window.addEventListener('gym-theme-change', function () {
      renderWeightSvgChart(appData.weights || []);
    });

    // Machines search, sort, multi-select category & sub-filter chips
    $('machineSearchInput').addEventListener('input', renderMachines);
    if ($('machineSortSelect')) {
      $('machineSortSelect').addEventListener('change', function () {
        machineSortMode = this.value || 'default';
        renderMachines();
      });
    }
    $('clearMachineSearchBtn').addEventListener('click', function () {
      $('machineSearchInput').value = '';
      selectedMachineCats.clear();
      selectedSubFilters.clear();
      machineSortMode = 'default';
      if ($('machineSortSelect')) $('machineSortSelect').value = 'default';
      renderMachines();
    });
    $('machineCatChips').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-mcat]');
      if (!btn) return;
      const cat = btn.getAttribute('data-mcat') || 'all';
      if (cat === 'all') {
        selectedMachineCats.clear();
      } else if (selectedMachineCats.has(cat)) {
        selectedMachineCats.delete(cat);
      } else {
        selectedMachineCats.add(cat);
      }
      renderMachines();
    });
    if ($('machineSubChips')) {
      $('machineSubChips').addEventListener('click', function (e) {
        const btn = e.target.closest('[data-msub]');
        if (!btn) return;
        const tok = btn.getAttribute('data-msub') || '';
        if (!tok) return;
        if (selectedSubFilters.has(tok)) selectedSubFilters.delete(tok);
        else selectedSubFilters.add(tok);
        renderMachines();
      });
    }

    // Tools
    $('forceSyncBtn').addEventListener('click', function () { syncFromSheet({ force: true }); });
    $('logoutKeyBtn').addEventListener('click', function () {
      clearAuthKey();
      showLockScreen('已登出，請重新輸入存取暗號');
    });

    // Modals
    $('closeAltModalBtn').addEventListener('click', closeAltModal);
    $('altModal').addEventListener('click', function (e) { if (e.target === this) closeAltModal(); });

    $('closeMachineModalBtn').addEventListener('click', closeMachineModal);
    $('machineModal').addEventListener('click', function (e) { if (e.target === this) closeMachineModal(); });
    $('machineSaveBtn').addEventListener('click', submitMachineModal);

    $('closeWeightModalBtn').addEventListener('click', closeWeightModal);
    $('weightModal').addEventListener('click', function (e) { if (e.target === this) closeWeightModal(); });
    document.querySelectorAll('[data-w-delta]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const cur = parseFloat($('wKgInput').value) || 70.0;
        const delta = parseFloat(btn.getAttribute('data-w-delta')) || 0;
        $('wKgInput').value = Math.max(30, Math.round((cur + delta) * 10) / 10).toFixed(1);
      });
    });
    $('weightSaveBtn').addEventListener('click', submitWeightModal);
  }

  /* ==================== 啟動 ==================== */

  bindEvents();
  const bootParams = new URLSearchParams(location.search);
  const bootTab = (bootParams.get('tab') || '').trim();
  if (['plan', 'machines', 'weight'].indexOf(bootTab) >= 0) {
    switchTab(bootTab);
  }
  renderAllViews();
  restorePersistedTimer();

  if (bootParams.get('reset') === '1') {
    clearAuthKey();
    showLockScreen('請輸入新的專屬暗號');
  } else if (!getAuthKey()) {
    const sharedKey = (window.XiaoaiEmbed && window.XiaoaiEmbed.auth) ? window.XiaoaiEmbed.auth.getCandidate() : '';
    if (sharedKey) {
      apiGet('init', {}, sharedKey).then(function (res) {
        if (res && res.ok) {
          setAuthKey(sharedKey);
          hideLockScreen();
          applyFreshData(res);
          showToast('🔓 已自動沿用小愛通行暗號');
        } else {
          showLockScreen('');
        }
      }).catch(function (err) {
        if (err && err.code === 'GAS_LEGACY_HTML') {
          setAuthKey(sharedKey);
          hideLockScreen();
          showUpgradeBanner();
        } else {
          showLockScreen('');
        }
      });
    } else {
      showLockScreen('');
    }
  } else {
    if (window.XiaoaiEmbed && window.XiaoaiEmbed.auth) {
      window.XiaoaiEmbed.auth.remember(getAuthKey());
    }
    hideLockScreen();
    syncFromSheet();
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }
})();

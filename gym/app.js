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

  let appData = loadInitialData();
  let currentTab = 'plan';
  let activeDay = getTodayDayOfWeek();
  let activeMachineCat = 'all';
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
      stopRestTimer();
      playBeep();
      showToast('⏱️ 休息結束！下一組衝刺 💪', 3600);
    }
  }

  function startRestTimer(seconds, label) {
    const sec = Math.max(10, parseInt(seconds, 10) || 90);
    restTotalSec = sec;
    restRemainSec = sec;
    restEndAt = Date.now() + sec * 1000;
    restLabelText = label ? ('組間休息 · ' + label) : '組間休息倒數';
    if (restInterval) clearInterval(restInterval);
    updateRestTimerUI();
    restInterval = setInterval(updateRestTimerUI, 250);
  }

  function addRestTime(deltaSec) {
    if (!restEndAt) return;
    restTotalSec += deltaSec;
    restEndAt += deltaSec * 1000;
    updateRestTimerUI();
  }

  function stopRestTimer() {
    if (restInterval) {
      clearInterval(restInterval);
      restInterval = null;
    }
    restEndAt = 0;
    restTotalSec = 0;
    restRemainSec = 0;
    if ($('restTimerActive')) $('restTimerActive').classList.add('hidden');
  }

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

  function renderPlan() {
    const meta = appData.planMeta || DEFAULT_DATA.planMeta;
    const items = appData.planItems || [];

    $('planRangeBadge').textContent = meta.cycleRange || '本週課表';
    $('planTitleText').textContent = (meta.title || '本週專屬訓練計畫').replace(/^🏋️\s*/, '');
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

      const statusBadge = isExceeded
        ? '<span class="badge badge-accent">🔥 超標完成</span>'
        : (isDone
          ? '<span class="badge badge-emerald">✓ 已完成</span>'
          : (isRest ? '<span class="badge badge-indigo">☕ 休兵日</span>' : '<span class="badge badge-slate">未開始</span>'));

      const matched = isRest ? null : findMatchedMachine(it.exercise);
      const prHint = matched
        ? ('<div class="pr-inline-hint tabular">📌 器材表紀錄：' + esc(matched.weightText || '—') + (matched.weightNum ? ' kg' : '') +
           (matched.sets ? (' · ' + esc(matched.sets) + '組') : '') +
           (matched.reps ? (' × ' + esc(matched.reps)) : '') +
           (matched.brand ? (' · ' + esc(matched.brand)) : '') + '</div>')
        : '';

      const dayTag = activeDay === 0 && it.dayLabel
        ? '<span class="badge badge-slate">' + esc(it.dayLabel) + '</span>'
        : '';

      const actionsHtml = isRest ? '' : (
        '<div class="card-foot">' +
          '<div class="foot-group">' +
            (isCompleted
              ? '<button type="button" class="mini-btn" data-plan-status="' + it.rowIndex + '" data-next-status="未開始">↺ 改未開始</button>'
              : '<button type="button" class="mini-btn mini-btn-emerald" data-plan-status="' + it.rowIndex + '" data-next-status="已完成">✓ 完成</button>') +
            (!isExceeded
              ? '<button type="button" class="mini-btn mini-btn-accent" data-plan-status="' + it.rowIndex + '" data-next-status="超標完成">🔥 超標</button>'
              : '') +
          '</div>' +
          '<div class="foot-group">' +
            '<button type="button" class="mini-btn" data-open-alt="' + it.rowIndex + '">🔄 客滿找替代</button>' +
            '<button type="button" class="mini-btn tabular" data-start-rest="90" data-rest-name="' + esc(it.exercise) + '">⏱️ 90s</button>' +
          '</div>' +
        '</div>'
      );

      return '' +
        '<article class="gym-card ' + catCls + (isCompleted ? ' is-completed' : '') + '">' +
          '<div class="card-head">' +
            '<div style="min-width:0;">' +
              '<div class="badge-row">' + dayTag + '<span class="badge ' + catBadgeCls + '">' + esc(it.category || '訓練') + '</span>' + statusBadge + '</div>' +
              '<h3 class="card-title">' + esc(it.exercise) + '</h3>' +
              (it.equipType ? '<div class="card-sub">' + esc(it.equipType) + '</div>' : '') +
            '</div>' +
            (it.targetWeight && !isRest
              ? '<div class="weight-big tabular">' + esc(it.targetWeight) + '<small>建議重量 (Kg)</small></div>'
              : '') +
          '</div>' +
          (!isRest ? (
            '<div class="metrics-strip tabular">' +
              (it.sets ? '<span class="metric-pill"><span>組數</span>' + esc(it.sets) + '</span>' : '') +
              (it.reps ? '<span class="metric-pill"><span>次數</span>' + esc(it.reps) + '</span>' : '') +
            '</div>'
          ) : '') +
          prHint +
          (it.focusNote ? '<div class="focus-note">' + esc(it.focusNote) + '</div>' : '') +
          actionsHtml +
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

  function renderMachineCats() {
    const machines = appData.machines || [];
    const counts = { all: machines.length };
    machines.forEach(function (m) {
      counts[m.category] = (counts[m.category] || 0) + 1;
    });

    $('machineCatChips').innerHTML = MACHINE_CATS.map(function (c) {
      const cnt = counts[c.id] || 0;
      const isAct = activeMachineCat === c.id;
      return '<button type="button" data-mcat="' + esc(c.id) + '" class="chip-btn' + (isAct ? ' active' : '') + '">' +
        esc(c.label) + ' (' + cnt + ')' +
      '</button>';
    }).join('');
  }

  function renderMachines() {
    renderMachineCats();
    const q = String(($('machineSearchInput') && $('machineSearchInput').value) || '').trim().toLowerCase();
    const list = (appData.machines || []).filter(function (m) {
      if (activeMachineCat !== 'all' && m.category !== activeMachineCat) return false;
      if (!q) return true;
      const hay = [m.name, m.category, m.equipType, m.brand, m.notes, m.weightText].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });

    const catObj = MACHINE_CATS.find(function (c) { return c.id === activeMachineCat; });
    $('machineListTitle').textContent = q ? ('🔍 搜尋「' + q + '」結果') : ('🏋️ ' + (catObj ? catObj.label : '全部器材'));
    $('machineListCount').textContent = '共 ' + list.length + ' 項';

    const box = $('machineList');
    if (!list.length) {
      box.innerHTML = '<div class="empty-box">' +
        ((appData.machines || []).length === 0 ? '尚無器材資料，請點右上角「同步」讀取試算表。' : '找不到符合關鍵字的健身器材。') +
      '</div>';
      return;
    }

    box.innerHTML = list.map(function (m) {
      const catCls = getCategoryClass(m.category);
      const catBadgeCls = getCategoryBadgeClass(m.category);
      const logs = parseHistoryEntries(m.notes);
      const isExpanded = expandedHistoryRows.has(m.rowIndex);
      const shownLogs = isExpanded ? logs : logs.slice(0, 2);

      const historyHtml = shownLogs.length ? (
        '<div class="history-list">' +
          shownLogs.map(function (line) {
            return '<div class="history-item">' + esc(line) + '</div>';
          }).join('') +
        '</div>' +
        (logs.length > 2
          ? '<button type="button" class="mini-btn" style="margin-top:6px;" data-toggle-hist="' + m.rowIndex + '">' +
              (isExpanded ? '收合歷史紀錄 ▴' : ('展開全部 ' + logs.length + ' 筆突破紀錄 ▾')) +
            '</button>'
          : '')
      ) : '';

      return '' +
        '<article class="gym-card ' + catCls + '">' +
          '<div class="card-head">' +
            '<div style="min-width:0;">' +
              '<div class="badge-row">' +
                '<span class="badge ' + catBadgeCls + '">' + esc(m.category.replace(/^\d+\.\s*/, '')) + '</span>' +
                (m.equipType ? '<span class="badge badge-slate">' + esc(m.equipType) + '</span>' : '') +
                (m.brand ? '<span class="badge badge-accent">' + esc(m.brand) + '</span>' : '') +
              '</div>' +
              '<h3 class="card-title">' + esc(m.name) + '</h3>' +
            '</div>' +
            '<div class="weight-big tabular">' +
              esc(m.weightText || '—') + (m.weightNum ? ' kg' : '') +
              '<small>' + (m.sets ? (esc(m.sets) + ' 組') : '') + (m.reps ? (' · ' + esc(m.reps)) : '') + '</small>' +
            '</div>' +
          '</div>' +
          historyHtml +
          '<div class="card-foot">' +
            '<span style="font-size:10.5px;color:var(--text-muted);">列 #' + m.rowIndex + '</span>' +
            '<div class="foot-group">' +
              '<button type="button" class="mini-btn" data-start-rest="90" data-rest-name="' + esc(m.name) + '">⏱️ 90s</button>' +
              '<button type="button" class="mini-btn mini-btn-accent" data-edit-machine="' + m.rowIndex + '">✏️ 更新重量 / PR</button>' +
            '</div>' +
          '</div>' +
        '</article>';
    }).join('');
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

    const midY = (minY + maxY) / 2;
    const gridVals = [maxY, midY, minY];
    const gridHtml = gridVals.map(function (val) {
      const y = padT + innerH - ((val - minY) / spanY) * innerH;
      return '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="rgba(148,163,184,0.16)" stroke-dasharray="3,3" />' +
             '<text x="' + (padL - 5) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" fill="#94A3B8">' + val.toFixed(1) + '</text>';
    }).join('');

    const dotsHtml = pts.map(function (p, i) {
      const isLast = i === pts.length - 1;
      const r = isLast ? 4.2 : 2.3;
      const fill = isLast ? '#34D399' : '#F59E0B';
      return '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + r + '" fill="' + fill + '" stroke="#0B1020" stroke-width="1.2">' +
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
            '<stop offset="0%" stop-color="#F59E0B" stop-opacity="0.32" />' +
            '<stop offset="100%" stop-color="#F59E0B" stop-opacity="0.02" />' +
          '</linearGradient>' +
        '</defs>' +
        gridHtml +
        '<polygon points="' + areaStr + '" fill="url(#wAreaGrad)" />' +
        '<polyline points="' + polyStr + '" fill="none" stroke="#F59E0B" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />' +
        dotsHtml +
        '<text x="' + (W - padR).toFixed(1) + '" y="13" text-anchor="end" font-size="11" font-weight="700" fill="#6EE7B7">最新 ' + lastPt.w.kg.toFixed(1) + ' kg</text>' +
        '<text x="' + padL + '" y="' + (H - 6) + '" font-size="10" fill="#94A3B8">' + esc(firstDate) + '</text>' +
        '<text x="' + (W - padR) + '" y="' + (H - 6) + '" text-anchor="end" font-size="10" fill="#94A3B8">' + esc(lastDate) + '</text>' +
      '</svg>';

    if (cap) {
      cap.innerHTML = '<span>區間最低 ' + rawMin.toFixed(1) + ' kg</span><span>區間最高 ' + rawMax.toFixed(1) + ' kg</span>';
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
        '<div class="weight-card">' +
          '<div class="weight-card-top">' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
              '<strong class="tabular" style="font-size:13px;color:var(--text-main);">' + esc(w.date) + '</strong>' +
              (w.weekday ? '<span class="badge badge-slate">週' + esc(w.weekday) + '</span>' : '') +
              (w.period ? '<span class="badge badge-sky">' + esc(w.period) + '</span>' : '') +
            '</div>' +
            '<div class="weight-kg-val tabular">' + Number(w.kg).toFixed(1) + ' kg</div>' +
          '</div>' +
          (w.note ? '<div class="weight-note">' + esc(w.note) + '</div>' : '') +
        '</div>';
    }).join('');

    if (!showAllWeights && rev.length > 24) {
      html += '<button type="button" id="showAllWeightsBtn" class="btn-ghost" style="grid-column:1 / -1;">顯示全部 ' + rev.length + ' 筆紀錄 ▾</button>';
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
      }
    });

    // Machines search & category chips
    $('machineSearchInput').addEventListener('input', renderMachines);
    $('clearMachineSearchBtn').addEventListener('click', function () {
      $('machineSearchInput').value = '';
      activeMachineCat = 'all';
      renderMachines();
    });
    $('machineCatChips').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-mcat]');
      if (!btn) return;
      activeMachineCat = btn.getAttribute('data-mcat') || 'all';
      renderMachines();
    });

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

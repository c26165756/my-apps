/**
 * 儀器校正管理系統 — 稽核報表匯出模組 (PDF 列印 / ExcelJS XLSX / 精臣雲標籤批次檔)
 */
(function () {
  'use strict';

  const FORM_LABELS = {
    scale: '磅秤',
    scale_mixue: '磅秤-米血',
    thermometer: '溫度計',
    brix_salt: '糖鹽度計',
    hygrometer: '溫濕度計',
    weight: '砝碼',
    cooler: '冷卻機',
    cold_room: '冷凍藏庫',
    other: '其他儀器'
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDate(iso, mode) {
    if (!iso) return '';
    const s = String(iso).trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return s;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mode === 'ad') {
      return y + '/' + String(mo).padStart(2, '0') + '/' + String(d).padStart(2, '0');
    }
    return (y - 1911) + '/' + mo + '/' + d;
  }

  function formatPurchaseDate(raw) {
    if (!raw) return '';
    let s = String(raw).trim().replace(/\/+/g, '/');
    // 修正 Google Sheets 自動把民國 109/11/24 轉成 0109-11-24 或 0109/11/24
    const m0 = s.match(/^0(\d{2,3})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (m0) return Number(m0[1]) + '/' + Number(m0[2]) + '/' + Number(m0[3]);
    const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (mIso && Number(mIso[1]) >= 1912) {
      return (Number(mIso[1]) - 1911) + '/' + Number(mIso[2]) + '/' + Number(mIso[3]);
    }
    return s;
  }

  function formatNum(v) {
    if (v === null || v === undefined || v === '') return '';
    const n = Number(v);
    if (Number.isNaN(n)) return String(v);
    const r = Math.round(n * 100000) / 100000;
    return Object.is(r, -0) ? '0' : String(r);
  }

  function getPlantMeta(plant) {
    const cfg = window.CALIBRATION_CONFIG || {};
    const p = plant === '香山' ? '香山' : '注春';
    if (cfg.plants && cfg.plants[p]) return cfg.plants[p];
    if (p === '香山') {
      return { name: '香山', companyName: '香山有限公司', docCodeList: 'P-006-02-C', docCodeResume: 'P-006-03-C' };
    }
    return {
      name: '注春',
      companyName: cfg.companyName || '注春股份有限公司',
      docCodeList: cfg.docCodeList || 'P-006-02-B',
      docCodeResume: cfg.docCodeResume || 'P-006-03-B'
    };
  }

  function buildQrUrl(inst) {
    const cfg = window.CALIBRATION_CONFIG || {};
    const base = cfg.publicBaseUrl || (location.origin + location.pathname);
    const plantParam = inst.plant === '香山' ? '&plant=' + encodeURIComponent('香山') : '';
    return base.replace(/index\.html$/, '') + '?id=' + encodeURIComponent(inst.code) + plantParam;
  }

  function formatStampDate(iso, mode) {
    if (!iso) return '';
    const s = String(iso).trim();
    const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return formatDate(m[1], mode || 'roc');
    return s;
  }

  function renderSigHtml(name, signatures, includeSignatures, stampDate, mode, showDate) {
    if (!name || !includeSignatures) return '';
    const dateStr = (showDate && stampDate) ? formatStampDate(stampDate, mode) : '';
    const hasImg = Boolean(signatures && signatures[name]);
    if (hasImg) {
      if (dateStr) {
        return '<span class="sig-dated-wrap"><img class="sig-img-cell" src="' + signatures[name] + '" alt="' + esc(name) + '" /><span class="sig-date-text">' + esc(dateStr) + '</span></span>';
      }
      return '<img class="sig-img-cell" src="' + signatures[name] + '" alt="' + esc(name) + '" />';
    }
    if (dateStr) {
      return '<span class="sig-dated-wrap"><span class="sig-name-text">' + esc(name) + '</span><span class="sig-date-text">' + esc(dateStr) + '</span></span>';
    }
    return esc(name);
  }

  function renderFooterSupervisorHtml(supName, supDate, signatures, includeSignatures, mode, showDate) {
    if (!includeSignatures || !supName) {
      return '<span class="paper-footer-sig">主管：_____________________</span>';
    }
    return '<span class="paper-footer-sig"><span>主管：</span>' + renderSigHtml(supName, signatures, true, supDate, mode, showDate) + '</span>';
  }

  // ==================== HTML PDF 列印渲染 ====================

  function renderMetaBlockHtml(inst) {
    const prevNote = (inst.previousCodes && inst.previousCodes.length)
      ? ('（曾用編號：' + inst.previousCodes.join('、') + '）')
      : '';
    const noteText = [inst.note, prevNote].filter(Boolean).join(' ');
    return `
      <table class="paper-table paper-meta" style="margin-bottom: 6px;">
        <colgroup>
          <col style="width: 14%;" /><col style="width: 36%;" />
          <col style="width: 14%;" /><col style="width: 36%;" />
        </colgroup>
        <tr>
          <td class="meta-lbl">儀器編號：</td><td>${esc(inst.code)}</td>
          <td class="meta-lbl">使用地點：</td><td>${esc(inst.location || '-')}</td>
        </tr>
        <tr>
          <td class="meta-lbl">儀器名稱：</td><td>${esc(inst.name)}</td>
          <td class="meta-lbl">使用單位：</td><td>${esc(inst.department || '-')}</td>
        </tr>
        <tr>
          <td class="meta-lbl">廠牌及型號：</td><td>${esc(inst.brandModel || '-')}</td>
          <td class="meta-lbl">校驗週期：</td><td>${esc(inst.cycle || '-')}</td>
        </tr>
        <tr>
          <td class="meta-lbl">量測範圍：</td><td>${esc(inst.range || '-')}</td>
          <td class="meta-lbl">最小單位：</td><td>${esc(inst.minUnit || '-')}</td>
        </tr>
        <tr>
          <td class="meta-lbl">購置日期：</td><td>${esc(formatPurchaseDate(inst.purchaseDate) || '-')}</td>
          <td class="meta-lbl">使用狀況：</td><td>${esc(inst.status || '-')}</td>
        </tr>
        <tr>
          <td class="meta-lbl">允收範圍：</td><td>${esc(inst.toleranceText || '-')}</td>
          <td class="meta-lbl">備註：</td><td>${esc(noteText || '-')}</td>
        </tr>
      </table>`;
  }

  function renderResumeTableHtml(inst, records, signatures, opts) {
    const mode = opts.dateMode || 'roc';
    const incSig = opts.includeSignatures !== false;
    const showSupDate = opts.supervisorStampDate !== false;
    const ft = inst.formType;
    const sorted = records.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));

    if (ft === 'scale' || ft === 'scale_mixue') {
      let bodyRows = '';
      if (!sorted.length) {
        bodyRows = '<tr><td colspan="13" style="text-align:center;color:#64748b;padding:12px;">尚無校正紀錄</td></tr>';
      } else {
        sorted.forEach((rec, idx) => {
          const pts = (rec.points && rec.points.length) ? rec.points : [{ std: '', m1: '', m2: '', m3: '', diff: '', result: rec.result, unit: '' }];
          const rs = pts.length;
          const noteLines = [rec.reportNo ? ('報告編號：' + rec.reportNo) : '', rec.isRetest ? '【維修複校】' : '', rec.note].filter(Boolean).join(' ');
          pts.forEach((p, pi) => {
            const resCls = p.result === '不合格' ? 'result-fail-cell' : (p.result === '故障' ? 'result-fault-cell' : '');
            bodyRows += '<tr>';
            if (pi === 0) {
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${idx + 1}</td>`;
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${esc(formatDate(rec.date, mode))}</td>`;
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${esc((rec.calibrators || []).join('\n')).replace(/\n/g, '<br/>')}</td>`;
            }
            const u = p.unit ? (' ' + p.unit) : '';
            bodyRows += `<td style="text-align:right;">${esc(formatNum(p.std))}${esc(u)}</td>`;
            bodyRows += `<td style="text-align:right;">${esc(formatNum(p.m1))}</td>`;
            bodyRows += `<td style="text-align:right;">${esc(formatNum(p.m2))}</td>`;
            bodyRows += `<td style="text-align:right;">${esc(formatNum(p.m3))}</td>`;
            bodyRows += `<td style="text-align:right;">${esc(formatNum(p.diff))}</td>`;
            bodyRows += `<td style="text-align:center;" class="${resCls}">${esc(p.result || '')}</td>`;
            if (pi === 0) {
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${renderSigHtml(rec.confirmedBy, signatures, incSig, '', mode, false)}</td>`;
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${renderSigHtml(rec.approvedBy, signatures, incSig, rec.approvedAt || rec.date, mode, showSupDate)}</td>`;
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${esc(formatDate(rec.nextDate, mode))}</td>`;
              bodyRows += `<td rowspan="${rs}">${esc(noteLines)}</td>`;
            }
            bodyRows += '</tr>';
          });
        });
      }
      return `
        <table class="paper-table">
          <colgroup>
            <col style="width:4%"/><col style="width:8%"/><col style="width:8%"/>
            <col style="width:8%"/><col style="width:7%"/><col style="width:7%"/><col style="width:7%"/>
            <col style="width:7%"/><col style="width:7%"/><col style="width:8%"/><col style="width:8%"/>
            <col style="width:9%"/><col style="width:12%"/>
          </colgroup>
          <thead>
            <tr>
              <th>No</th><th>校驗<br/>日期</th><th>校驗者</th><th>標準值</th>
              <th>1.測定值</th><th>2.測定值</th><th>3.測定值</th><th>器差</th>
              <th>結果<br/>判定</th><th>確認者</th><th>主管</th><th>下次校驗<br/>日期</th><th>備註</th>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>`;
    }

    if (ft === 'cooler') {
      let bodyRows = '';
      if (!sorted.length) {
        bodyRows = '<tr><td colspan="12" style="text-align:center;color:#64748b;padding:12px;">尚無校正紀錄</td></tr>';
      } else {
        sorted.forEach((rec, idx) => {
          const pts = (rec.points && rec.points.length) ? rec.points : [];
          const rs = Math.max(pts.length, 1);
          const noteLines = [rec.isRetest ? '【維修複校】' : '', rec.note].filter(Boolean).join(' ');
          pts.forEach((p, pi) => {
            const resCls = p.result === '不合格' ? 'result-fail-cell' : (p.result === '故障' ? 'result-fault-cell' : '');
            bodyRows += '<tr>';
            if (pi === 0) {
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${idx + 1}</td>`;
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${esc(formatDate(rec.date, mode))}</td>`;
            }
            bodyRows += `<td style="text-align:center;">${esc(p.calibrator || (rec.calibrators || []).join('/'))}</td>`;
            bodyRows += `<td style="text-align:center;">${esc(p.probe || '-')}</td>`;
            bodyRows += `<td style="text-align:right;">${p.fault ? '×' : esc(formatNum(p.std))}</td>`;
            bodyRows += `<td style="text-align:right;">${p.fault ? '×' : esc(formatNum(p.meas))}</td>`;
            bodyRows += `<td style="text-align:right;">${p.fault ? '-' : esc(formatNum(p.diff))}</td>`;
            bodyRows += `<td style="text-align:center;" class="${resCls}">${esc(p.result || '')}</td>`;
            if (pi === 0) {
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${renderSigHtml(rec.confirmedBy, signatures, incSig, '', mode, false)}</td>`;
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${renderSigHtml(rec.approvedBy, signatures, incSig, rec.approvedAt || rec.date, mode, showSupDate)}</td>`;
              bodyRows += `<td rowspan="${rs}" style="text-align:center;">${esc(formatDate(rec.nextDate, mode))}</td>`;
              bodyRows += `<td rowspan="${rs}">${esc(noteLines)}</td>`;
            }
            bodyRows += '</tr>';
          });
        });
      }
      return `
        <table class="paper-table">
          <colgroup>
            <col style="width:4%"/><col style="width:9%"/><col style="width:8%"/><col style="width:6%"/>
            <col style="width:8%"/><col style="width:8%"/><col style="width:8%"/><col style="width:7%"/>
            <col style="width:9%"/><col style="width:9%"/><col style="width:9%"/><col style="width:15%"/>
          </colgroup>
          <thead>
            <tr>
              <th>No</th><th>校驗<br/>日期</th><th>校驗者</th><th>探針<br/>位置</th>
              <th>標準值<br/>(℃)</th><th>測定值<br/>(℃)</th><th>器差<br/>(℃)</th><th>結果<br/>判定</th>
              <th>確認者</th><th>主管</th><th>下次校驗<br/>日期</th><th>備註</th>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>`;
    }

    // 通用型：溫度計 / 糖鹽度計 / 溫濕度計 / 砝碼 / 冷凍藏庫
    const measHeader = ft === 'cold_room' ? '面板值(℃)' : '測定值';
    const stdHeader = ft === 'cold_room' ? '標準值(℃)' : '標準值';
    const diffHeader = ft === 'cold_room' ? '器差(℃)' : '器差';
    let bodyRows = '';
    if (!sorted.length) {
      bodyRows = '<tr><td colspan="12" style="text-align:center;color:#64748b;padding:12px;">尚無校正紀錄</td></tr>';
    } else {
      sorted.forEach((rec, idx) => {
        const pts = (rec.points && rec.points.length) ? rec.points : [{ label: '-', std: '', meas: '', diff: '', result: rec.result, unit: '' }];
        const rs = pts.length;
        const noteLines = [rec.reportNo ? ('報告編號：' + rec.reportNo) : '', rec.isRetest ? '【維修複校】' : '', rec.note].filter(Boolean).join(' ');
        pts.forEach((p, pi) => {
          const resCls = p.result === '不合格' ? 'result-fail-cell' : (p.result === '故障' ? 'result-fault-cell' : '');
          const unitStr = p.unit ? (' (' + p.unit + ')') : '';
          bodyRows += '<tr>';
          if (pi === 0) {
            bodyRows += `<td rowspan="${rs}" style="text-align:center;">${idx + 1}</td>`;
            bodyRows += `<td rowspan="${rs}" style="text-align:center;">${esc(formatDate(rec.date, mode))}</td>`;
            bodyRows += `<td rowspan="${rs}" style="text-align:center;">${esc((rec.calibrators || []).join('\n')).replace(/\n/g, '<br/>')}</td>`;
          }
          bodyRows += `<td style="text-align:center;">${esc((p.label || '') + unitStr)}</td>`;
          bodyRows += `<td style="text-align:right;">${esc(formatNum(p.std))}</td>`;
          bodyRows += `<td style="text-align:right;">${esc(formatNum(p.meas))}</td>`;
          bodyRows += `<td style="text-align:right;">${esc(formatNum(p.diff))}</td>`;
          bodyRows += `<td style="text-align:center;" class="${resCls}">${esc(p.result || '')}</td>`;
          if (pi === 0) {
            bodyRows += `<td rowspan="${rs}" style="text-align:center;">${renderSigHtml(rec.confirmedBy, signatures, incSig, '', mode, false)}</td>`;
            bodyRows += `<td rowspan="${rs}" style="text-align:center;">${renderSigHtml(rec.approvedBy, signatures, incSig, rec.approvedAt || rec.date, mode, showSupDate)}</td>`;
            bodyRows += `<td rowspan="${rs}" style="text-align:center;">${esc(formatDate(rec.nextDate, mode))}</td>`;
            bodyRows += `<td rowspan="${rs}">${esc(noteLines)}</td>`;
          }
          bodyRows += '</tr>';
        });
      });
    }
    return `
      <table class="paper-table">
        <colgroup>
          <col style="width:4%"/><col style="width:8%"/><col style="width:9%"/><col style="width:11%"/>
          <col style="width:8%"/><col style="width:8%"/><col style="width:7%"/><col style="width:7%"/>
          <col style="width:8%"/><col style="width:8%"/><col style="width:9%"/><col style="width:13%"/>
        </colgroup>
        <thead>
          <tr>
            <th>No</th><th>校驗<br/>日期</th><th>校驗者</th><th>測點 / 單位</th>
            <th>${stdHeader}</th><th>${measHeader}</th><th>${diffHeader}</th><th>結果<br/>判定</th>
            <th>確認者</th><th>主管</th><th>下次校驗<br/>日期</th><th>備註</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>`;
  }

  function renderResumePageHtml(inst, records, signatures, opts) {
    const o = opts || {};
    const pm = getPlantMeta(o.plant || inst.plant);
    const mode = o.dateMode || 'roc';
    const incSig = o.includeSignatures !== false;
    const showSupDate = o.supervisorStampDate !== false;
    const sorted = (records || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const latestApproved = sorted.slice().reverse().find(r => r.approvedBy);
    const supName = (latestApproved && latestApproved.approvedBy) || o.supervisorName || '';
    const supDate = (latestApproved && (latestApproved.approvedAt || latestApproved.date)) || o.printDate || new Date().toISOString().slice(0, 10);
    return `
      <section class="paper-sheet">
        <div class="paper-title-co">${esc(pm.companyName)}</div>
        <div class="paper-title-doc">量規儀器履歷表</div>
        ${renderMetaBlockHtml(inst)}
        ${renderResumeTableHtml(inst, records, signatures, o)}
        <div class="paper-footer">
          ${renderFooterSupervisorHtml(supName, supDate, signatures, incSig, mode, showSupDate)}
          <span>分類：${esc(FORM_LABELS[inst.formType] || inst.formType)}｜${esc(inst.scope || '驗證範圍內')}｜${esc(pm.docCodeResume)}</span>
        </div>
      </section>`;
  }

  function renderMasterListHtml(group, instruments, latestMap, signaturesOrOpts, maybeOpts) {
    const hasSigArg = maybeOpts !== undefined;
    const signatures = hasSigArg ? (signaturesOrOpts || {}) : {};
    const opts = hasSigArg ? (maybeOpts || {}) : (signaturesOrOpts || {});
    const pm = getPlantMeta(opts.plant || (instruments[0] && instruments[0].plant));
    const mode = opts.dateMode || 'roc';
    const incSig = opts.includeSignatures !== false;
    const showSupDate = opts.supervisorStampDate !== false;
    const supName = opts.supervisorName || '';
    const supDate = opts.printDate || new Date().toISOString().slice(0, 10);
    const title = group === 'equipment' ? '生產設備一覽表' : '量規儀器一覽表';
    const codeHeader = group === 'equipment' ? '生產設備編號' : '儀器編號';
    let rows = '';
    instruments.forEach(inst => {
      const lat = latestMap[inst.uid];
      const resText = inst.cycle === '免校' ? '免校' : (lat ? (lat.result === '合格' ? '校正合格' : lat.result) : '-');
      const resCls = lat && (lat.result === '不合格' || lat.result === '故障') ? 'result-fail-cell' : '';
      rows += `
        <tr>
          <td>${esc(inst.code)}</td>
          <td>${esc(inst.name)}</td>
          <td>${esc(inst.range || '')}</td>
          <td>${esc(inst.brandModel || '')}</td>
          <td style="text-align:center;">${esc(formatPurchaseDate(inst.purchaseDate))}</td>
          <td style="text-align:center;">${esc(inst.toleranceText || '')}</td>
          <td style="text-align:center;">${esc(inst.location || '')}</td>
          <td style="text-align:center;">${esc(inst.department || '')}</td>
          <td style="text-align:center;">${esc(inst.cycle || '')}</td>
          <td style="text-align:center;">${esc(inst.minUnit || '')}</td>
          <td style="text-align:center;">${esc(inst.status || '')}</td>
          <td style="text-align:center;">${lat ? esc(formatDate(lat.date, mode)) : ''}</td>
          <td style="text-align:center;">${lat && lat.nextDate ? esc(formatDate(lat.nextDate, mode)) : ''}</td>
          <td style="text-align:center;" class="${resCls}">${esc(resText)}</td>
          <td style="text-align:center;">${lat ? esc((lat.calibrators || []).join('/')) : ''}</td>
          <td>${esc(inst.note || '')}</td>
        </tr>`;
    });
    return `
      <section class="paper-sheet">
        <div class="paper-title-co">${esc(pm.companyName)}</div>
        <div class="paper-title-doc">${title}</div>
        <table class="paper-table">
          <thead>
            <tr>
              <th>${codeHeader}</th><th>儀器名稱</th><th>量測範圍</th><th>廠牌及型號</th>
              <th>購置日期</th><th>允收範圍</th><th>使用地點</th><th>使用單位</th>
              <th>校驗週期</th><th>最小單位</th><th>使用狀況</th>
              <th>最近校正日</th><th>下次校正日</th><th>校正結果</th><th>校正者</th><th>備註</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="16" style="text-align:center;">無資料</td></tr>'}</tbody>
        </table>
        <div class="paper-footer">
          ${renderFooterSupervisorHtml(supName, supDate, signatures, incSig, mode, showSupDate)}
          <span>共 ${instruments.length} 台｜${esc(pm.docCodeList)}</span>
        </div>
      </section>`;
  }

  // ==================== ExcelJS XLSX 正式匯出 ====================

  function applyThinBorder(cell) {
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } }
    };
  }

  async function downloadWorkbook(wb, filename) {
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 300);
  }

  function addSigImageToSheet(wb, ws, dataUrl, colIdx0, rowIdx0, size) {
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return;
    try {
      const ext = dataUrl.includes('image/jpeg') ? 'jpeg' : 'png';
      const imgId = wb.addImage({ base64: dataUrl, extension: ext });
      ws.addImage(imgId, {
        tl: { col: colIdx0 + 0.08, row: rowIdx0 + 0.08 },
        ext: size || { width: 64, height: 26 }
      });
    } catch (_) {}
  }

  /** 將主管電子簽章／印章與核准日期合成為單張 PNG，方便寫入 XLSX 儲存格 */
  function composeDatedSigDataUrl(baseDataUrl, dateText) {
    if (!baseDataUrl || !dateText || typeof document === 'undefined') return Promise.resolve(baseDataUrl);
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = 240, h = 128;
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          const ratio = Math.min((w - 8) / (img.width || w), 92 / (img.height || 92));
          const dw = (img.width || w) * ratio;
          const dh = (img.height || 92) * ratio;
          ctx.drawImage(img, (w - dw) / 2, (94 - dh) / 2, dw, dh);
          ctx.fillStyle = '#b91c1c';
          ctx.font = 'bold 26px "Microsoft JhengHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(dateText, w / 2, 112);
          resolve(c.toDataURL('image/png'));
        } catch (_) { resolve(baseDataUrl); }
      };
      img.onerror = () => resolve(baseDataUrl);
      img.src = baseDataUrl;
    });
  }

  async function exportAuditXlsx(params) {
    if (!window.ExcelJS) throw new Error('ExcelJS 套件尚未載入完成，請稍候再試');
    const { instruments, calibrationsByUid, latestMap, signatures, opts } = params;
    const o = opts || {};
    const pm = getPlantMeta(o.plant || (instruments[0] && instruments[0].plant));
    const mode = o.dateMode || 'roc';
    const incSig = o.includeSignatures !== false;
    const showSupDate = o.supervisorStampDate !== false;
    const defaultSupName = o.supervisorName || '';
    const printDateIso = o.printDate || new Date().toISOString().slice(0, 10);

    const datedSigCache = new Map();
    const getDatedSigImg = async (name, dateIso) => {
      if (!incSig || !name || !signatures || !signatures[name]) return '';
      const dateStr = (showSupDate && dateIso) ? formatStampDate(dateIso, mode) : '';
      if (!dateStr) return signatures[name];
      const key = name + '|' + dateStr;
      if (!datedSigCache.has(key)) {
        datedSigCache.set(key, await composeDatedSigDataUrl(signatures[name], dateStr));
      }
      return datedSigCache.get(key);
    };

    const wb = new window.ExcelJS.Workbook();
    wb.creator = pm.companyName;
    wb.created = new Date();

    const addMasterSheet = async (title, list) => {
      if (!list.length) return;
      const ws = wb.addWorksheet(title);
      ws.mergeCells('A1:P1');
      ws.getCell('A1').value = pm.companyName;
      ws.getCell('A1').font = { name: 'Microsoft JhengHei', size: 14, bold: true };
      ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

      ws.mergeCells('A2:P2');
      ws.getCell('A2').value = title;
      ws.getCell('A2').font = { name: 'Microsoft JhengHei', size: 12, bold: true };
      ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

      const headers = [
        title.includes('設備') ? '生產設備編號' : '儀器編號',
        '儀器名稱', '量測範圍', '廠牌及型號', '購置日期', '允收範圍',
        '使用地點', '使用單位', '校驗週期', '最小單位', '使用狀況',
        '校正日期', '下次校正日期', '校正結果', '校正者', '備註'
      ];
      const hRow = ws.addRow(headers);
      hRow.eachCell(cell => {
        cell.font = { name: 'Microsoft JhengHei', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pm.name === '香山' ? 'FFB45309' : 'FF0F766E' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        applyThinBorder(cell);
      });
      hRow.height = 24;

      list.forEach(inst => {
        const lat = latestMap[inst.uid];
        const res = inst.cycle === '免校' ? '免校' : (lat ? (lat.result === '合格' ? '校正合格' : lat.result) : '');
        const r = ws.addRow([
          inst.code, inst.name, inst.range, inst.brandModel, formatPurchaseDate(inst.purchaseDate), inst.toleranceText,
          inst.location, inst.department, inst.cycle, inst.minUnit, inst.status,
          lat ? formatDate(lat.date, mode) : '',
          lat && lat.nextDate ? formatDate(lat.nextDate, mode) : '',
          res,
          lat ? (lat.calibrators || []).join('/') : '',
          inst.note || ''
        ]);
        r.eachCell((cell, cIdx) => {
          cell.font = { name: 'Microsoft JhengHei', size: 10 };
          cell.alignment = { horizontal: [1, 2, 3, 4, 16].includes(cIdx) ? 'left' : 'center', vertical: 'middle', wrapText: true };
          if (cIdx === 14 && (res === '不合格' || res === '故障')) {
            cell.font = { name: 'Microsoft JhengHei', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
          }
          applyThinBorder(cell);
        });
      });

      const supImg = await getDatedSigImg(defaultSupName, printDateIso);
      const supDateText = (showSupDate && printDateIso) ? formatStampDate(printDateIso, mode) : '';
      const supFallback = (incSig && defaultSupName && !supImg)
        ? (defaultSupName + (supDateText ? ' (' + supDateText + ')' : ''))
        : '';
      const foot = ws.addRow(['主管：', supFallback, '', '', '', '', '', '', '', '', '', '', '', '', '', pm.docCodeList]);
      foot.height = 30;
      foot.getCell(1).font = { name: 'Microsoft JhengHei', size: 10, bold: true };
      foot.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
      foot.getCell(2).font = { name: 'Microsoft JhengHei', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
      foot.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
      foot.getCell(16).alignment = { horizontal: 'right', vertical: 'middle' };
      if (supImg) {
        addSigImageToSheet(wb, ws, supImg, 1, foot.number - 1, { width: 70, height: 34 });
      }

      ws.columns = [
        { width: 16 }, { width: 18 }, { width: 16 }, { width: 18 }, { width: 12 }, { width: 12 },
        { width: 12 }, { width: 10 }, { width: 8 }, { width: 10 }, { width: 10 },
        { width: 12 }, { width: 12 }, { width: 10 }, { width: 14 }, { width: 22 }
      ];
    };

    if (o.includeLists !== false) {
      await addMasterSheet('量規儀器一覽表', instruments.filter(i => i.masterGroup === 'instrument'));
      await addMasterSheet('生產設備一覽表', instruments.filter(i => i.masterGroup === 'equipment'));
    }

    if (o.includeResumes !== false) {
      const catOrder = ['scale', 'scale_mixue', 'thermometer', 'brix_salt', 'hygrometer', 'weight', 'cooler', 'cold_room', 'other'];
      for (const ft of catOrder) {
        const list = instruments.filter(i => i.formType === ft);
        if (!list.length) continue;
        const ws = wb.addWorksheet(FORM_LABELS[ft] || ft);
        const isScale = ft === 'scale' || ft === 'scale_mixue';
        const isCooler = ft === 'cooler';
        const colCount = isScale ? 13 : 12;
        const lastColLet = isScale ? 'M' : 'L';
        let rPtr = 1;

        for (const inst of list) {
          const recs = (calibrationsByUid[inst.uid] || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
          ws.mergeCells(`A${rPtr}:${lastColLet}${rPtr}`);
          ws.getCell(`A${rPtr}`).value = pm.companyName;
          ws.getCell(`A${rPtr}`).font = { name: 'Microsoft JhengHei', size: 13, bold: true };
          ws.getCell(`A${rPtr}`).alignment = { horizontal: 'center' };
          rPtr++;

          ws.mergeCells(`A${rPtr}:${lastColLet}${rPtr}`);
          ws.getCell(`A${rPtr}`).value = '量規儀器履歷表';
          ws.getCell(`A${rPtr}`).font = { name: 'Microsoft JhengHei', size: 11, bold: true };
          ws.getCell(`A${rPtr}`).alignment = { horizontal: 'center' };
          rPtr++;

          const prevNote = (inst.previousCodes && inst.previousCodes.length) ? ('（曾用編號：' + inst.previousCodes.join('、') + '）') : '';
          const metaPairs = [
            ['儀器編號：', inst.code, '使用地點：', inst.location || '-'],
            ['儀器名稱：', inst.name, '使用單位：', inst.department || '-'],
            ['廠牌及型號：', inst.brandModel || '-', '校驗週期：', inst.cycle || '-'],
            ['量測範圍：', inst.range || '-', '最小單位：', inst.minUnit || '-'],
            ['購置日期：', formatPurchaseDate(inst.purchaseDate) || '-', '使用狀況：', inst.status || '-'],
            ['允收範圍：', inst.toleranceText || '-', '備註：', [inst.note, prevNote].filter(Boolean).join(' ') || '-']
          ];
          metaPairs.forEach(mp => {
            ws.mergeCells(`A${rPtr}:B${rPtr}`);
            ws.mergeCells(`C${rPtr}:G${rPtr}`);
            ws.mergeCells(`H${rPtr}:I${rPtr}`);
            ws.mergeCells(`J${rPtr}:${lastColLet}${rPtr}`);
            ws.getCell(`A${rPtr}`).value = mp[0];
            ws.getCell(`C${rPtr}`).value = mp[1];
            ws.getCell(`H${rPtr}`).value = mp[2];
            ws.getCell(`J${rPtr}`).value = mp[3];
            for (let c = 1; c <= colCount; c++) {
              const cell = ws.getRow(rPtr).getCell(c);
              cell.font = { name: 'Microsoft JhengHei', size: 9.5, bold: (c === 1 || c === 8) };
              if (c === 1 || c === 8) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
              cell.alignment = { vertical: 'middle', wrapText: true };
              applyThinBorder(cell);
            }
            rPtr++;
          });

          const tHeaders = isScale
            ? ['No', '校驗日期', '校驗者', '標準值', '1.測定值', '2.測定值', '3.測定值', '器差', '結果判定', '確認者', '主管', '下次校驗日期', '備註']
            : isCooler
              ? ['No', '校驗日期', '校驗者', '探針位置', '標準值(℃)', '測定值(℃)', '器差(℃)', '結果判定', '確認者', '主管', '下次校驗日期', '備註']
              : ['No', '校驗日期', '校驗者', '測點/單位', '標準值', ft === 'cold_room' ? '面板值(℃)' : '測定值', '器差', '結果判定', '確認者', '主管', '下次校驗日期', '備註'];

          const hRow = ws.getRow(rPtr);
          tHeaders.forEach((h, i) => {
            const cell = hRow.getCell(i + 1);
            cell.value = h;
            cell.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
            cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            applyThinBorder(cell);
          });
          hRow.height = 24;
          rPtr++;

          if (!recs.length) {
            ws.mergeCells(`A${rPtr}:${lastColLet}${rPtr}`);
            ws.getCell(`A${rPtr}`).value = '尚無校正紀錄';
            ws.getCell(`A${rPtr}`).alignment = { horizontal: 'center' };
            applyThinBorder(ws.getCell(`A${rPtr}`));
            rPtr++;
          } else {
            for (let idx = 0; idx < recs.length; idx++) {
              const rec = recs[idx];
              const pts = (rec.points && rec.points.length) ? rec.points : [{ label: '-', std: '', meas: '', diff: '', result: rec.result }];
              const startR = rPtr;
              const noteTxt = [rec.reportNo ? ('報告編號：' + rec.reportNo) : '', rec.isRetest ? '【維修複校】' : '', rec.note].filter(Boolean).join(' ');
              const confCol = isScale ? 10 : 9;
              const apprCol = isScale ? 11 : 10;
              const apprDateIso = rec.approvedAt || rec.date || '';
              const apprDateStr = (showSupDate && apprDateIso) ? formatStampDate(apprDateIso, mode) : '';
              const apprText = rec.approvedBy ? (rec.approvedBy + (apprDateStr ? '\n' + apprDateStr : '')) : '';

              pts.forEach((p, pi) => {
                const row = ws.getRow(rPtr);
                row.height = (pts.length === 1 && showSupDate && rec.approvedBy) ? 30 : 22;
                let vals;
                if (isScale) {
                  vals = [
                    pi === 0 ? idx + 1 : '',
                    pi === 0 ? formatDate(rec.date, mode) : '',
                    pi === 0 ? (rec.calibrators || []).join('\n') : '',
                    formatNum(p.std) + (p.unit ? ' ' + p.unit : ''),
                    formatNum(p.m1), formatNum(p.m2), formatNum(p.m3),
                    formatNum(p.diff), p.result || '',
                    pi === 0 ? (incSig && !signatures[rec.confirmedBy] ? rec.confirmedBy : '') : '',
                    pi === 0 ? (incSig && !signatures[rec.approvedBy] ? apprText : '') : '',
                    pi === 0 ? formatDate(rec.nextDate, mode) : '',
                    pi === 0 ? noteTxt : ''
                  ];
                } else if (isCooler) {
                  vals = [
                    pi === 0 ? idx + 1 : '',
                    pi === 0 ? formatDate(rec.date, mode) : '',
                    p.calibrator || (rec.calibrators || []).join('/'),
                    p.probe || '',
                    p.fault ? '×' : formatNum(p.std),
                    p.fault ? '×' : formatNum(p.meas),
                    p.fault ? '-' : formatNum(p.diff),
                    p.result || '',
                    pi === 0 ? (incSig && !signatures[rec.confirmedBy] ? rec.confirmedBy : '') : '',
                    pi === 0 ? (incSig && !signatures[rec.approvedBy] ? apprText : '') : '',
                    pi === 0 ? formatDate(rec.nextDate, mode) : '',
                    pi === 0 ? noteTxt : ''
                  ];
                } else {
                  vals = [
                    pi === 0 ? idx + 1 : '',
                    pi === 0 ? formatDate(rec.date, mode) : '',
                    pi === 0 ? (rec.calibrators || []).join('\n') : '',
                    (p.label || '') + (p.unit ? ' (' + p.unit + ')' : ''),
                    formatNum(p.std), formatNum(p.meas), formatNum(p.diff),
                    p.result || '',
                    pi === 0 ? (incSig && !signatures[rec.confirmedBy] ? rec.confirmedBy : '') : '',
                    pi === 0 ? (incSig && !signatures[rec.approvedBy] ? apprText : '') : '',
                    pi === 0 ? formatDate(rec.nextDate, mode) : '',
                    pi === 0 ? noteTxt : ''
                  ];
                }
                vals.forEach((v, ci) => {
                  const cell = row.getCell(ci + 1);
                  cell.value = v;
                  cell.font = { name: 'Microsoft JhengHei', size: 9.5 };
                  cell.alignment = { horizontal: ci === colCount - 1 ? 'left' : 'center', vertical: 'middle', wrapText: true };
                  if (v === '不合格' || v === '故障') {
                    cell.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FFB91C1C' } };
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
                  }
                  applyThinBorder(cell);
                });
                rPtr++;
              });

              const endR = rPtr - 1;
              if (endR > startR) {
                const mergeCols = isCooler
                  ? ['A', 'B', 'I', 'J', 'K', 'L']
                  : (isScale ? ['A', 'B', 'C', 'J', 'K', 'L', 'M'] : ['A', 'B', 'C', 'I', 'J', 'K', 'L']);
                mergeCols.forEach(colL => {
                  try { ws.mergeCells(`${colL}${startR}:${colL}${endR}`); } catch (_) {}
                });
              }

              // 嵌入電子簽章圖（主管章可自動帶核准日期）
              if (incSig && signatures) {
                if (rec.confirmedBy && signatures[rec.confirmedBy]) {
                  addSigImageToSheet(wb, ws, signatures[rec.confirmedBy], confCol - 1, startR - 1, { width: 58, height: 22 });
                }
                if (rec.approvedBy && signatures[rec.approvedBy]) {
                  const apprImg = await getDatedSigImg(rec.approvedBy, apprDateIso);
                  addSigImageToSheet(wb, ws, apprImg, apprCol - 1, startR - 1, { width: 64, height: showSupDate ? 32 : 24 });
                }
              }
            }
          }

          // 履歷表左下角主管簽名 ＋ 右下角表單編號
          const latestApproved = recs.slice().reverse().find(r => r.approvedBy);
          const pageSupName = (latestApproved && latestApproved.approvedBy) || defaultSupName;
          const pageSupDate = (latestApproved && (latestApproved.approvedAt || latestApproved.date)) || printDateIso;
          const pageSupImg = await getDatedSigImg(pageSupName, pageSupDate);
          const pageSupDateStr = (showSupDate && pageSupDate) ? formatStampDate(pageSupDate, mode) : '';
          const footRow = ws.getRow(rPtr);
          footRow.height = 30;
          footRow.getCell(1).value = '主管：';
          footRow.getCell(1).font = { name: 'Microsoft JhengHei', size: 9.5, bold: true };
          footRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
          if (incSig && pageSupName && !pageSupImg) {
            footRow.getCell(2).value = pageSupName + (pageSupDateStr ? ' (' + pageSupDateStr + ')' : '');
            footRow.getCell(2).font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FFB91C1C' } };
            footRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
          } else if (pageSupImg) {
            addSigImageToSheet(wb, ws, pageSupImg, 1, rPtr - 1, { width: 70, height: 34 });
          }
          ws.getCell(`${lastColLet}${rPtr}`).value = pm.docCodeResume;
          ws.getCell(`${lastColLet}${rPtr}`).font = { name: 'Microsoft JhengHei', size: 9 };
          ws.getCell(`${lastColLet}${rPtr}`).alignment = { horizontal: 'right', vertical: 'middle' };
          rPtr += 2;
        }

        ws.columns = isScale
          ? [{ width: 6 }, { width: 11 }, { width: 12 }, { width: 11 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 9 }, { width: 9 }, { width: 11 }, { width: 11 }, { width: 12 }, { width: 20 }]
          : [{ width: 6 }, { width: 11 }, { width: 12 }, { width: 13 }, { width: 10 }, { width: 10 }, { width: 9 }, { width: 9 }, { width: 11 }, { width: 11 }, { width: 12 }, { width: 20 }];
      }
    }

    if (wb.worksheets.length === 0) {
      throw new Error('所選範圍沒有可匯出的資料');
    }
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const scopeTag = opts.scopeTag ? ('_' + opts.scopeTag) : '';
    await downloadWorkbook(wb, `P-006_${pm.name}_量規儀器校正報表${scopeTag}_${todayStr}.xlsx`);
  }

  // ==================== 精臣雲（NIIMBOT）批次標籤 XLSX 匯出 ====================

  async function exportNiimbotXlsx(instruments, latestMap, opts) {
    if (!window.ExcelJS) throw new Error('ExcelJS 套件尚未載入完成，請稍候再試');
    const pm = getPlantMeta((opts && opts.plant) || (instruments[0] && instruments[0].plant));
    const mode = opts.dateMode || 'roc';
    const sizeFilter = opts.sizeFilter || 'both'; // '50x30' | '30x20' | 'both'

    const bigList = instruments.filter(i => (i.labelSize || '50x30') === '50x30');
    const smallList = instruments.filter(i => i.labelSize === '30x20');

    const wb = new window.ExcelJS.Workbook();

    const buildRows = (list, includeQrCol) => {
      return list.map(inst => {
        const lat = latestMap[inst.uid];
        let title = '校正合格';
        if (inst.status === '暫停使用' || inst.status === '報廢' || inst.status === '已轉號') {
          title = inst.status;
        } else if (lat && (lat.result === '不合格' || lat.result === '故障')) {
          title = lat.result === '故障' ? '故障停用' : '校正不合格';
        }
        const row = [
          title,
          inst.name,
          inst.code,
          lat ? formatDate(lat.date, mode) : '',
          lat && lat.nextDate ? formatDate(lat.nextDate, mode) : '',
          lat ? (lat.calibrators || []).join('/') : '',
          inst.location || ''
        ];
        if (includeQrCol) {
          row.push(inst.useQr ? buildQrUrl(inst) : '');
        }
        return row;
      });
    };

    const addLabelSheet = (sheetName, list, includeQrCol) => {
      const ws = wb.addWorksheet(sheetName);
      const headers = ['狀態標題', '設備名稱', '設備編號', '校正日期', '下次校正日期', '校正者', '使用地點'];
      if (includeQrCol) headers.push('QR網址');
      const hRow = ws.addRow(headers);
      hRow.eachCell(cell => {
        cell.font = { name: 'Microsoft JhengHei', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pm.name === '香山' ? 'FFB45309' : 'FF0F766E' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        applyThinBorder(cell);
      });
      buildRows(list, includeQrCol).forEach(rVals => {
        const r = ws.addRow(rVals);
        r.eachCell(cell => {
          cell.font = { name: 'Microsoft JhengHei', size: 10 };
          cell.alignment = { vertical: 'middle' };
          applyThinBorder(cell);
        });
      });
      ws.columns = [
        { width: 12 }, { width: 24 }, { width: 18 }, { width: 14 }, { width: 14 }, { width: 16 }, { width: 14 },
        ...(includeQrCol ? [{ width: 48 }] : [])
      ];
    };

    if ((sizeFilter === 'both' || sizeFilter === '50x30') && bigList.length) {
      addLabelSheet('大標籤_50x30mm', bigList, true);
    }
    if ((sizeFilter === 'both' || sizeFilter === '30x20') && smallList.length) {
      addLabelSheet('小標籤_30x20mm', smallList, false);
    }
    if (wb.worksheets.length === 0) {
      throw new Error('所選尺寸沒有可匯出的儀器標籤');
    }
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = sizeFilter === '50x30' ? '_大標籤50x30mm' : (sizeFilter === '30x20' ? '_小標籤30x20mm' : '_大小標籤合輯');
    await downloadWorkbook(wb, `精臣雲批次標籤_${pm.name}${suffix}_${todayStr}.xlsx`);
  }

  window.CALIBRATION_EXPORT = {
    FORM_LABELS,
    getPlantMeta,
    formatDate,
    formatPurchaseDate,
    formatNum,
    buildQrUrl,
    renderResumePageHtml,
    renderMasterListHtml,
    exportAuditXlsx,
    exportNiimbotXlsx
  };
})();

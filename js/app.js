/* Survival Emulator UI — vanilla JS, no build step, no dependencies. */
(function () {
  'use strict';
  const LS_KEY = 'survival-emulator-v1';
  const C = window.SurvivalCalc;

  function personDefaults() {
    return { breakfastWork: 8, lunchWork: 25, dinnerWork: 15, transport: 6,
             breakfastWeekend: 12, lunchWeekend: 30, dinnerWeekend: 20, amusement: 40 };
  }
  function defaults() {
    return {
      version: 1,
      startYear: new Date().getFullYear(), currentAge: 30, endAge: 100,
      startSavings: 50000, interestRate: 3,
      monthlyIncome: 12000, incomeGrowth: 3,
      gender: 'male', statutoryAge: 60,
      workUntilAge: 60, pensionMonthly: 4000, pensionGrowth: 2,
      specialDeduction: 0, retireeMedicalRate: 0,
      workdaysPerWeek: 5, retiredUseWeekendPattern: true,
      social: { baseFloor: 4000, baseCeiling: 20000, pensionRate: 8, medicalRate: 2,
                medicalFixed: 3, unemploymentRate: 0.5, injuryRate: 0.2, maternityRate: 0.5,
                housingRate: 12, housingEnabled: true },
      self: personDefaults(),
      family: [Object.assign({ name: '家人' },
        { breakfastWork: 8, lunchWork: 20, dinnerWork: 12, transport: 0,
          breakfastWeekend: 10, lunchWeekend: 25, dinnerWeekend: 18, amusement: 0 })],
      others: [
        { name: '保险', amount: 500, freq: 'monthly', afterRetirement: true },
        { name: '房贷', amount: 3000, freq: 'monthly', afterRetirement: false }
      ]
    };
  }

  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return defaults();
      const saved = JSON.parse(raw);
      const d = defaults();
      return Object.assign(d, saved, {
        social: Object.assign(d.social, saved.social || {}),
        self: Object.assign(d.self, saved.self || {}),
        family: Array.isArray(saved.family) ? saved.family : d.family,
        others: Array.isArray(saved.others) ? saved.others : d.others
      });
    } catch (e) { return defaults(); }
  }
  function persist() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
    const el = document.getElementById('saveState');
    if (el) { el.textContent = '已自动保存'; }
  }
  function toast(msg) {
    const el = document.getElementById('saveState');
    if (!el) return;
    el.textContent = msg;
    setTimeout(() => { el.textContent = '已自动保存'; }, 2600);
  }

  function getPath(obj, path) {
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }
  function setPath(obj, path, value) {
    const keys = path.split('.');
    let o = obj;
    for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    o[keys[keys.length - 1]] = value;
  }

  function buildCalcConfig() {
    const s = state.social;
    return Object.assign({}, state, {
      social: {
        baseFloor: s.baseFloor, baseCeiling: s.baseCeiling,
        pensionRate: s.pensionRate / 100, medicalRate: s.medicalRate / 100,
        medicalFixed: s.medicalFixed,
        unemploymentRate: s.unemploymentRate / 100,
        injuryRate: s.injuryRate / 100, maternityRate: s.maternityRate / 100,
        housingRate: s.housingRate / 100, housingEnabled: s.housingEnabled
      }
    });
  }

  const fmt = n => '¥' + Math.round(n).toLocaleString('en-US');
  const fmtSigned = n => (n < 0 ? '−' : '') + fmt(Math.abs(n));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function applyStateToForm() {
    document.querySelectorAll('[data-bind]').forEach(el => {
      const v = getPath(state, el.dataset.bind);
      if (el.type === 'checkbox') el.checked = !!v;
      else el.value = (v === undefined || v === null) ? '' : v;
    });
    renderFamily();
    renderOthers();
  }

  const personFields = [
    ['工作日', [['breakfastWork', '早餐 (¥/天)'], ['lunchWork', '午餐 (¥/天)'],
                ['dinnerWork', '晚餐 (¥/天)'], ['transport', '交通费 (¥/工作日)']]],
    ['周末', [['breakfastWeekend', '早餐 (¥/天)'], ['lunchWeekend', '午餐 (¥/天)'],
              ['dinnerWeekend', '晚餐 (¥/天)'], ['amusement', '娱乐费 (¥/周末天)']]]
  ];
  function personFieldsHtml(p, attrPrefix) {
    return personFields.map(([title, fields]) =>
      '<div class="subhead">' + title + '</div><div class="grid2">' +
      fields.map(([k, label]) =>
        '<label>' + label + '<input type="number" min="0" step="1" data-' + attrPrefix +
        '="' + k + '" value="' + (p[k] || 0) + '"></label>').join('') + '</div>'
    ).join('');
  }

  function renderFamily() {
    const host = document.getElementById('familyList');
    host.innerHTML = state.family.map((p, i) =>
      '<div class="person" data-family-index="' + i + '">' +
      '<div class="person-head">' +
      '<input type="text" data-family-name value="' + esc(p.name || '') + '" placeholder="成员姓名" aria-label="家庭成员姓名">' +
      '<button type="button" class="btn" data-family-remove aria-label="删除该成员">删除</button></div>' +
      personFieldsHtml(p, 'family-field') + '</div>').join('');
  }
  function renderOthers() {
    const host = document.getElementById('otherList');
    host.innerHTML = state.others.map((o, i) =>
      '<div class="other-row" data-other-index="' + i + '">' +
      '<label>名称<input type="text" data-other-name value="' + esc(o.name || '') + '" placeholder="如 房租"></label>' +
      '<label>金额 (¥)<input type="number" min="0" step="1" data-other-amount value="' + (o.amount || 0) + '"></label>' +
      '<label class="freq-wrap">周期<select data-other-freq>' +
      '<option value="monthly"' + (o.freq !== 'yearly' ? ' selected' : '') + '>每月</option>' +
      '<option value="yearly"' + (o.freq === 'yearly' ? ' selected' : '') + '>每年</option></select></label>' +
      '<label class="check" title="退休后继续计入"><input type="checkbox" data-other-after' +
      (o.afterRetirement !== false ? ' checked' : '') + '> 退休后</label>' +
      '<button type="button" class="other-del" data-other-remove aria-label="删除该支出">×</button>' +
      '</div>').join('');
  }

  function recalc() {
    const { rows, summary } = C.simulate(buildCalcConfig());
    renderStats(rows, summary);
    renderTable(rows);
    drawChart(rows);
  }

  function renderStats(rows, s) {
    const host = document.getElementById('stats');
    if (!rows.length) { host.innerHTML = '<div class="stat"><div class="k">提示</div><div class="v">模拟到年龄需大于当前年龄</div></div>'; return; }
    const stat = (k, v, cls) => '<div class="stat"><div class="k">' + k + '</div><div class="v' + (cls ? ' ' + cls : '') + '">' + v + '</div></div>';
    host.innerHTML =
      stat('退休时余额', s.balanceAtRetirement == null ? '—' : fmt(s.balanceAtRetirement), s.balanceAtRetirement < 0 ? 'neg' : '') +
      stat('活到 ' + state.endAge + ' 岁余额', fmt(s.finalBalance), s.finalBalance < 0 ? 'neg' : '') +
      stat('累计利息', fmt(s.totalInterest)) +
      stat('累计支出', fmt(s.totalSpending)) +
      stat('累计净收入', fmt(s.totalNetIncome)) +
      stat('最高余额', fmt(s.peakBalance)) +
      stat('首次透支', s.firstNegativeAge == null ? '终身不透支' : '年满 ' + s.firstNegativeAge + ' 岁', s.firstNegativeAge == null ? '' : 'neg');
    const alertEl = document.getElementById('alert');
    if (s.firstNegativeAge != null) {
      alertEl.hidden = false;
      alertEl.className = 'alert bad';
      alertEl.textContent = '⚠ 年满 ' + s.firstNegativeAge + ' 岁时余额首次为负，储蓄耗尽。建议提高储蓄、降低开销或调整退休年龄后重新模拟。';
    } else {
      alertEl.hidden = false;
      alertEl.className = 'alert good';
      alertEl.textContent = '✓ 按当前配置，储蓄终身未透支。';
    }
    document.getElementById('tableSub').textContent = '共 ' + rows.length + ' 年 · ' + rows[0].year + ' – ' + rows[rows.length - 1].year;
  }

  function renderTable(rows) {
    const tbody = document.querySelector('#resultTable tbody');
    tbody.innerHTML = rows.map(r =>
      '<tr class="' + (r.phase === 'pension' ? 'retired' : r.phase === 'gap' ? 'gap' : '') + (r.closing < 0 ? ' neg' : '') + '">' +
      '<td>' + r.age + '</td><td>' + r.year + '</td><td>' + (r.phase === 'pension' ? '退休' : r.phase === 'gap' ? '空档' : '在职') + '</td>' +
      '<td class="num">' + fmt(r.grossMonthly) + '</td><td class="num">' + fmt(r.socialMonthly) + '</td>' +
      '<td class="num">' + fmt(r.taxMonthly) + '</td><td class="num">' + fmt(r.netMonthly) + '</td>' +
      '<td class="num">' + fmt(r.incomeYearly) + '</td><td class="num">' + fmt(r.interest) + '</td>' +
      '<td class="num">' + fmt(r.foodYearly) + '</td><td class="num">' + fmt(r.otherYearly) + '</td>' +
      '<td class="num">' + fmt(r.spendingYearly) + '</td><td class="num">' + fmtSigned(r.netFlow) + '</td>' +
      '<td class="num">' + fmt(r.closing) + '</td></tr>').join('');
  }

  function compactYuan(v) {
    const a = Math.abs(v);
    if (a >= 10000) return (v / 10000).toFixed(a >= 1000000 ? 0 : 1).replace(/\.0$/, '') + '万';
    return String(Math.round(v));
  }

  function drawChart(rows) {
    const canvas = document.getElementById('chart');
    if (!canvas || !rows.length) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const padL = 64, padR = 14, padT = 14, padB = 30;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    let min = Math.min(0, ...rows.map(r => r.closing));
    let max = Math.max(0, ...rows.map(r => r.closing));
    if (max === min) max = min + 1;
    const span = max - min;
    min -= span * 0.06; max += span * 0.06;
    const X = age => padL + (age - rows[0].age) / Math.max(1, rows[rows.length - 1].age - rows[0].age) * plotW;
    const Y = v => padT + (max - v) / (max - min) * plotH;

    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#5d6b66';
    for (let i = 0; i <= 4; i++) {
      const v = min + (max - min) * i / 4, y = Y(v);
      ctx.strokeStyle = '#e3e9e6'; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText('¥' + compactYuan(v), padL - 8, y + 4);
    }
    ctx.textAlign = 'center';
    rows.forEach((r, i) => { if (i % Math.ceil(rows.length / 8) === 0 || i === rows.length - 1) ctx.fillText(String(r.age), X(r.age), h - 10); });

    // zero line
    if (min < 0 && max > 0) {
      ctx.strokeStyle = '#b42318'; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(w - padR, Y(0)); ctx.stroke(); ctx.setLineDash([]);
    }
    // pension-start marker (statutory age), plus work-end marker when there's a gap
    const firstPen = rows.find(r => r.phase === 'pension');
    if (firstPen) {
      ctx.strokeStyle = '#b54708'; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(X(firstPen.age), padT); ctx.lineTo(X(firstPen.age), padT + plotH); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#b54708'; ctx.textAlign = 'left'; ctx.fillText('退休金 ' + firstPen.age + ' 岁', Math.min(X(firstPen.age) + 5, w - 100), padT + 14);
    }
    const firstGap = rows.find(r => r.phase === 'gap');
    if (firstGap) {
      ctx.strokeStyle = '#8a94ae'; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(X(firstGap.age), padT); ctx.lineTo(X(firstGap.age), padT + plotH); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#8a94ae'; ctx.textAlign = 'left'; ctx.fillText('停工 ' + firstGap.age + ' 岁', Math.min(X(firstGap.age) + 5, w - 90), padT + 30);
    }
    // area + line
    ctx.beginPath();
    rows.forEach((r, i) => { i ? ctx.lineTo(X(r.age), Y(r.closing)) : ctx.moveTo(X(r.age), Y(r.closing)); });
    ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.lineTo(X(rows[rows.length - 1].age), Y(min)); ctx.lineTo(X(rows[0].age), Y(min)); ctx.closePath();
    ctx.fillStyle = 'rgba(15,118,110,0.10)'; ctx.fill();
    const last = rows[rows.length - 1];
    ctx.fillStyle = '#0f766e'; ctx.beginPath(); ctx.arc(X(last.age), Y(last.closing), 4, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'right'; ctx.fillText('¥' + compactYuan(last.closing), w - padR - 2, Math.max(padT + 12, Y(last.closing) - 9));
  }

  // ---- events ----
  document.querySelectorAll('[data-bind]').forEach(el => {
    const handler = () => {
      setPath(state, el.dataset.bind, el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : Number(el.value));
      // Switching gender resets the statutory age to the gender default (editable afterwards).
      if (el.dataset.bind === 'gender') {
        state.statutoryAge = el.value === 'female' ? 55 : 60;
        const sa = document.querySelector('input[data-bind="statutoryAge"]');
        if (sa) sa.value = state.statutoryAge;
      }
      persist(); recalc();
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  });

  const familyList = document.getElementById('familyList');
  familyList.addEventListener('input', e => {
    const card = e.target.closest('[data-family-index]');
    if (!card) return;
    const p = state.family[Number(card.dataset.familyIndex)];
    if (e.target.hasAttribute('data-family-name')) p.name = e.target.value;
    else if (e.target.hasAttribute('data-family-field')) p[e.target.dataset.familyField] = Number(e.target.value);
    persist(); recalc();
  });
  familyList.addEventListener('click', e => {
    const btn = e.target.closest('[data-family-remove]');
    if (!btn) return;
    state.family.splice(Number(btn.closest('[data-family-index]').dataset.familyIndex), 1);
    persist(); renderFamily(); recalc();
  });
  document.getElementById('btnAddFamily').addEventListener('click', () => {
    state.family.push(Object.assign({ name: '新成员' }, personDefaults()));
    persist(); renderFamily(); recalc();
    const cards = familyList.querySelectorAll('.person');
    if (cards.length) cards[cards.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  const otherList = document.getElementById('otherList');
  otherList.addEventListener('input', e => {
    const row = e.target.closest('[data-other-index]');
    if (!row) return;
    const o = state.others[Number(row.dataset.otherIndex)];
    if (e.target.hasAttribute('data-other-name')) o.name = e.target.value;
    else if (e.target.hasAttribute('data-other-amount')) o.amount = Number(e.target.value);
    else if (e.target.hasAttribute('data-other-freq')) o.freq = e.target.value;
    else if (e.target.hasAttribute('data-other-after')) o.afterRetirement = e.target.checked;
    persist(); recalc();
  });
  otherList.addEventListener('click', e => {
    const btn = e.target.closest('[data-other-remove]');
    if (!btn) return;
    state.others.splice(Number(btn.closest('[data-other-index]').dataset.otherIndex), 1);
    persist(); renderOthers(); recalc();
  });
  document.getElementById('btnAddOther').addEventListener('click', () => {
    state.others.push({ name: '新支出', amount: 0, freq: 'monthly', afterRetirement: true });
    persist(); renderOthers(); recalc();
  });

  document.getElementById('btnExport').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'survival-emulator-config.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('配置已导出');
  });
  document.getElementById('fileImport').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed || typeof parsed !== 'object') throw new Error('not an object');
        // Base on defaults (NOT the current saved state) so fields missing from
        // an older export fall back to defaults instead of keeping current values.
        const d = defaults();
        state = Object.assign(d, parsed, {
          social: Object.assign(d.social, parsed.social || {}),
          self: Object.assign(d.self, parsed.self || {}),
          family: Array.isArray(parsed.family) ? parsed.family : d.family,
          others: Array.isArray(parsed.others) ? parsed.others : d.others
        });
        applyStateToForm(); persist(); recalc();
        toast('配置已导入');
      } catch (err) { toast('导入失败：不是有效的配置 JSON'); }
      e.target.value = '';
    };
    reader.readAsText(file);
  });
  document.getElementById('btnReset').addEventListener('click', () => {
    if (!confirm('恢复默认配置？当前配置将被覆盖。')) return;
    state = defaults();
    applyStateToForm(); persist(); recalc();
    toast('已恢复默认配置');
  });

  // ---- 牛马激励：工资实时计时 ----
  const NIMA_KEY = 'survival-emulator-nima-v1';
  let nimaTimer = null;
  function nimaDefaults() {
    return { salary: state.monthlyIncome || 0, workdays: 21, start: '09:00', end: '18:00', saturday: false, intervalMs: 1000 };
  }
  function loadNima() {
    try {
      const saved = JSON.parse(localStorage.getItem(NIMA_KEY));
      return Object.assign(nimaDefaults(), saved || {});
    } catch (e) { return nimaDefaults(); }
  }
  function readNimaInputs() {
    return {
      salary: Number(document.getElementById('nimaSalary').value) || 0,
      workdays: Math.max(1, Number(document.getElementById('nimaWorkdays').value) || 21),
      start: document.getElementById('nimaStart').value || '09:00',
      end: document.getElementById('nimaEnd').value || '18:00',
      saturday: document.getElementById('nimaSaturday').checked,
      intervalMs: Number(document.getElementById('nimaInterval').value) || 1000
    };
  }
  function saveNima() {
    try { localStorage.setItem(NIMA_KEY, JSON.stringify(readNimaInputs())); } catch (e) {}
  }
  function parseHM(v) { const [h, m] = String(v).split(':').map(Number); return (h || 0) * 3600 + (m || 0) * 60; }
  function fmtHMS(sec) {
    sec = Math.max(0, Math.floor(sec));
    const p = n => String(n).padStart(2, '0');
    return p(Math.floor(sec / 3600)) + ':' + p(Math.floor(sec % 3600 / 60)) + ':' + p(sec % 60);
  }
  function tickNima() {
    const cfg = readNimaInputs();
    const errEl = document.getElementById('nimaError');
    const startSec = parseHM(cfg.start), endSec = parseHM(cfg.end);
    const workSec = endSec - startSec;
    const daily = cfg.workdays > 0 ? cfg.salary / cfg.workdays : 0;
    const perSecond = workSec > 0 ? daily / workSec : 0;
    document.getElementById('nimaDaily').textContent = '¥' + daily.toFixed(2);
    document.getElementById('nimaPerSecond').textContent = '¥' + perSecond.toFixed(6) + ' / 秒';
    if (workSec <= 0) {
      errEl.hidden = false; errEl.textContent = '下班时间必须晚于上班时间。';
      document.getElementById('nimaEarned').textContent = '¥0.00';
      document.getElementById('nimaProgress').style.width = '0%';
      document.getElementById('nimaCountdown').textContent = '--:--:--';
      document.getElementById('nimaStatus').textContent = '时间设置无效';
      return;
    }
    errEl.hidden = true;
    const now = new Date();
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const day = now.getDay(); // 0=周日
    const workingToday = (day >= 1 && day <= 5) || (day === 6 && cfg.saturday);
    const statusEl = document.getElementById('nimaStatus');
    const labelEl = document.getElementById('nimaCountdownLabel');
    const cdEl = document.getElementById('nimaCountdown');
    const earnedEl = document.getElementById('nimaEarned');
    const barEl = document.getElementById('nimaProgress');
    if (!workingToday) {
      statusEl.textContent = '休息日'; labelEl.textContent = '今天休息';
      earnedEl.textContent = '¥0.00'; barEl.style.width = '0%'; cdEl.textContent = '--:--:--';
      return;
    }
    if (nowSec < startSec) {
      statusEl.textContent = '未开始上班'; labelEl.textContent = '还有多久上班';
      earnedEl.textContent = '¥0.00'; barEl.style.width = '0%'; cdEl.textContent = fmtHMS(startSec - nowSec);
    } else if (nowSec >= endSec) {
      statusEl.textContent = '已下班'; labelEl.textContent = '今日已完成';
      earnedEl.textContent = '¥' + daily.toFixed(2); barEl.style.width = '100%'; cdEl.textContent = '00:00:00';
    } else {
      const elapsed = nowSec - startSec;
      statusEl.textContent = '工作中'; labelEl.textContent = '还有多久下班';
      earnedEl.textContent = '¥' + (perSecond * elapsed).toFixed(2);
      barEl.style.width = (elapsed / workSec * 100) + '%';
      cdEl.textContent = fmtHMS(endSec - nowSec);
    }
  }
  function restartNimaTimer() {
    if (nimaTimer) clearInterval(nimaTimer);
    nimaTimer = setInterval(tickNima, readNimaInputs().intervalMs);
  }
  function openNima() {
    const cfg = loadNima();
    document.getElementById('nimaSalary').value = cfg.salary;
    document.getElementById('nimaWorkdays').value = cfg.workdays;
    document.getElementById('nimaStart').value = cfg.start;
    document.getElementById('nimaEnd').value = cfg.end;
    document.getElementById('nimaSaturday').checked = !!cfg.saturday;
    document.getElementById('nimaInterval').value = String(cfg.intervalMs);
    document.getElementById('nimaOverlay').hidden = false;
    tickNima(); restartNimaTimer();
  }
  function closeNima() {
    document.getElementById('nimaOverlay').hidden = true;
    if (nimaTimer) { clearInterval(nimaTimer); nimaTimer = null; }
  }
  document.getElementById('btnNima').addEventListener('click', openNima);
  document.getElementById('btnNimaClose').addEventListener('click', closeNima);
  document.getElementById('nimaOverlay').addEventListener('click', e => { if (e.target === e.currentTarget) closeNima(); });
  ['nimaSalary', 'nimaWorkdays', 'nimaStart', 'nimaEnd', 'nimaSaturday', 'nimaInterval'].forEach(id => {
    document.getElementById(id).addEventListener('input', () => { saveNima(); tickNima(); });
    document.getElementById(id).addEventListener('change', () => { saveNima(); if (id === 'nimaInterval') restartNimaTimer(); tickNima(); });
  });

  // ---- mobile config drawer ----
  const backdrop = document.getElementById('drawerBackdrop');
  function setDrawer(open) {
    document.body.classList.toggle('drawer-open', open);
    backdrop.hidden = !open;
    if (open) {
      const first = document.querySelector('.config input, .config select');
      if (first) first.focus({ preventScroll: true });
    }
  }
  document.getElementById('btnConfigToggle').addEventListener('click', () => setDrawer(true));
  document.getElementById('btnCloseConfig').addEventListener('click', () => setDrawer(false));
  backdrop.addEventListener('click', () => setDrawer(false));
  document.getElementById('btnDoneConfig').addEventListener('click', () => {
    setDrawer(false);
    document.querySelector('.results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setDrawer(false); });

  let resizeTimer;
  window.addEventListener('resize', () => {
    if (window.innerWidth > 1020) setDrawer(false);
    clearTimeout(resizeTimer); resizeTimer = setTimeout(recalc, 120);
  });

  applyStateToForm();
  recalc();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();

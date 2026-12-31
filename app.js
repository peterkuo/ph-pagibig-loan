'use strict';

const el = id => document.getElementById(id);
const stateKey = 'ph-pagibig-loan.state.v1';
const dialog = document.querySelector('dialog');
const toast = el('toast');
const toastText = el('toastText');
const undoBtn = el('undoBtn');

const DEFAULT_STATE = Object.freeze({
  schemaVersion: 1,
  mode: 'housing',
  loanCentavos: 250_000_000,
  termYears: 20,
  tierId: '3y',
  program: 'standard',
  customRatePct: 6.25,
  includeInsurance: false,
  showRepriceShock: false,
  postRepriceRatePct: 8.5,
  mp2Preset: 'monthly',
  mp2InitialCentavos: 10_000_000,
  mp2MonthlyCentavos: 500_000,
  mp2RatePct: 7.12,
  mp2Payout: 'compounded'
});

let state = loadState();
let activeMobileTab = 'inputs';
let housingScheduleView = 'tiers';
let lastUndoSnapshot = null;
let toastTimer = 0;

function showToast(message, options = {}) {
  if (!toast || !toastText) return;
  const durationMs = options.durationMs ?? 1800;
  clearTimeout(toastTimer);
  toastText.textContent = String(message ?? '');
  if (options.canUndo && undoBtn) {
    undoBtn.hidden = false;
    toast.classList.add('has-action');
  } else if (undoBtn) {
    undoBtn.hidden = true;
    toast.classList.remove('has-action');
  }
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show', 'has-action');
    if (undoBtn) undoBtn.hidden = true;
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

function loadState() {
  const fromHash = typeof location !== 'undefined' ? decodeShareHash(location.hash) : null;
  if (fromHash) return fromHash;
  try {
    const raw = localStorage.getItem(stateKey);
    if (!raw) return normalizeConfig(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return normalizeConfig(DEFAULT_STATE);
    return normalizeConfig(parsed);
  } catch {
    return normalizeConfig(DEFAULT_STATE);
  }
}

function saveState() {
  try {
    localStorage.setItem(stateKey, JSON.stringify({ ...state, schemaVersion: 1 }));
  } catch {
    // Ignore storage restrictions cleanly.
  }
}

function isPristineState() {
  return Object.keys(DEFAULT_STATE)
    .filter(k => k !== 'schemaVersion')
    .every(k => state[k] === DEFAULT_STATE[k]);
}

el('version').textContent = RELEASE;

function formatPhp(centavos) {
  const pesos = centavos / 100;
  return '₱' + pesos.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function formatPhpWhole(centavos) {
  const pesos = Math.round(centavos / 100);
  return '₱' + pesos.toLocaleString('en-PH');
}

function translate() {
  const t = messages.en;
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
  document.title = t.appTitle;
  el('appTitle').textContent = t.appTitle;
  el('help').setAttribute('aria-label', t.help);
  el('close').setAttribute('aria-label', t.close);

  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (Object.hasOwn(t, key)) node.textContent = t[key];
  }
  const moreApps = el('moreApps');
  if (moreApps) moreApps.setAttribute('aria-label', t.moreAppsAria);
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'ph-pagibig-loan', v: ver, lang: 'en' });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }

  // R130: Check LAW_META.reviewDue without locking out calculations
  const reviewBanner = el('lawReviewBanner');
  const reviewText = el('lawReviewText');
  if (reviewBanner && reviewText) {
    const due = isLawReviewDue(new Date());
    reviewBanner.hidden = !due;
    reviewText.textContent = t.lawReviewAlert.replaceAll('{due}', LAW_META.reviewDue);
  }

  render();
}

function setMobileTab(tabName) {
  activeMobileTab = ['inputs', 'results', 'schedule'].includes(tabName) ? tabName : 'inputs';
  for (const btn of document.querySelectorAll('[data-tab]')) {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === activeMobileTab));
  }
  for (const panel of document.querySelectorAll('[data-panel]')) {
    panel.classList.toggle('is-active', panel.dataset.panel === activeMobileTab);
  }
}

function renderScheduleTable(evalRes) {
  const t = messages.en;
  const thead = el('scheduleHead');
  const tbody = el('scheduleBody');
  const isHousing = evalRes.config.mode === 'housing';

  el('scheduleViewToggle').hidden = !isHousing;

  if (isHousing && housingScheduleView === 'tiers') {
    el('scheduleTitle').textContent = t.tierMatrixTitle;
    el('scheduleHint').textContent = t.tierMatrixHint;
    thead.innerHTML = '';
    const hr = document.createElement('tr');
    for (const h of [t.colTier, t.colRate, t.colMonthly, t.colInterest]) {
      const th = document.createElement('th');
      th.textContent = h;
      hr.append(th);
    }
    thead.append(hr);

    tbody.innerHTML = '';
    for (const row of evalRes.tierComparison) {
      const tr = document.createElement('tr');
      const isSelected = evalRes.config.program === 'standard' && row.tierId === evalRes.config.tierId;
      tr.className = 'is-clickable' + (isSelected ? ' is-active' : '');
      tr.tabIndex = 0;
      tr.setAttribute('role', 'button');
      tr.setAttribute('aria-label', `${row.label} ${row.ratePct}%`);
      const cells = [
        row.label,
        row.ratePct.toFixed(row.ratePct % 1 === 0.125 ? 3 : 2) + '%',
        formatPhp(row.monthlyTotalCentavos),
        formatPhpWhole(row.totalInterestCentavos)
      ];
      for (const c of cells) {
        const td = document.createElement('td');
        td.textContent = c;
        tr.append(td);
      }
      const pick = () => {
        state = normalizeConfig({ ...state, program: 'standard', tierId: row.tierId });
        saveState();
        render();
      };
      tr.onclick = pick;
      tr.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      };
      tbody.append(tr);
    }
    return;
  }

  if (isHousing) {
    el('scheduleTitle').textContent = `Yearly Amortization (${evalRes.housing.termYears} Yrs)`;
    el('scheduleHint').textContent = 'Shown in 5-year milestones + lock-in year.';
    thead.innerHTML = '';
    const hr = document.createElement('tr');
    for (const h of [t.colYear, 'Principal', 'Interest', 'Ending Bal.']) {
      const th = document.createElement('th');
      th.textContent = h;
      hr.append(th);
    }
    thead.append(hr);

    tbody.innerHTML = '';
    const rows = evalRes.housing.yearlyRows;
    const lockY = evalRes.housing.lockYears;
    const picked = rows.filter(r =>
      r.year === 1 || r.year === lockY || r.year % 5 === 0 || r.year === rows.length
    );
    for (const row of picked) {
      const tr = document.createElement('tr');
      if (row.year === lockY) tr.className = 'is-active';
      const cells = [
        'Yr ' + row.year + (row.year === lockY ? ' (Lock)' : ''),
        formatPhpWhole(row.principalCentavos),
        formatPhpWhole(row.interestCentavos),
        formatPhpWhole(row.endingBalanceCentavos)
      ];
      for (const c of cells) {
        const td = document.createElement('td');
        td.textContent = c;
        tr.append(td);
      }
      tbody.append(tr);
    }
    return;
  }

  // MP2 5-Year Schedule
  el('scheduleTitle').textContent = t.mp2TableTitle;
  el('scheduleHint').textContent = t.mp2TableHint;
  thead.innerHTML = '';
  const hr = document.createElement('tr');
  for (const h of [t.colYear, t.colDeposit, t.colDividend, t.colEnding]) {
    const th = document.createElement('th');
    th.textContent = h;
    hr.append(th);
  }
  thead.append(hr);

  tbody.innerHTML = '';
  for (const row of evalRes.mp2.rows) {
    const tr = document.createElement('tr');
    if (row.year === 5) tr.className = 'is-active';
    const cells = [
      'Year ' + row.year,
      formatPhpWhole(row.depositCentavos),
      formatPhp(row.dividendCentavos),
      formatPhp(row.endingValueCentavos)
    ];
    for (const c of cells) {
      const td = document.createElement('td');
      td.textContent = c;
      tr.append(td);
    }
    tbody.append(tr);
  }
}

function render() {
  const t = messages.en;
  const evalRes = evaluateCalculation(state);
  state = evalRes.config;
  const isMp2 = state.mode === 'mp2';

  // Mode buttons & input visibility
  el('modeHousing').setAttribute('aria-pressed', String(!isMp2));
  el('modeMp2').setAttribute('aria-pressed', String(isMp2));
  el('housingInputs').hidden = isMp2;
  el('mp2Inputs').hidden = !isMp2;

  // Sync Housing controls
  const loanInput = el('loanInput');
  if (document.activeElement !== loanInput) {
    loanInput.value = String(Math.round(state.loanCentavos / 100));
  }
  for (const btn of document.querySelectorAll('[data-term]')) {
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.term) === state.termYears));
  }
  for (const btn of document.querySelectorAll('[data-tier]')) {
    const pressed = state.program === 'standard' && btn.dataset.tier === state.tierId;
    btn.setAttribute('aria-pressed', String(pressed));
  }
  for (const btn of document.querySelectorAll('[data-program]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.program === state.program));
  }
  el('customRateWrap').hidden = state.program !== 'custom';
  const customRateInput = el('customRateInput');
  if (document.activeElement !== customRateInput) {
    customRateInput.value = String(state.customRatePct);
  }
  el('insToggle').setAttribute('aria-pressed', String(state.includeInsurance));
  el('shockToggle').setAttribute('aria-pressed', String(state.showRepriceShock));
  el('shockRateWrap').hidden = !state.showRepriceShock;
  const shockRateInput = el('shockRateInput');
  if (document.activeElement !== shockRateInput) {
    shockRateInput.value = String(state.postRepriceRatePct);
  }

  // Sync MP2 controls
  for (const btn of document.querySelectorAll('[data-mp2-preset]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.mp2Preset === state.mp2Preset));
  }
  el('mp2InitialWrap').hidden = state.mp2Preset === 'monthly';
  el('mp2MonthlyWrap').hidden = state.mp2Preset === 'lumpsum';

  const mp2InitInput = el('mp2InitialInput');
  if (document.activeElement !== mp2InitInput) {
    mp2InitInput.value = String(Math.round(state.mp2InitialCentavos / 100));
  }
  const mp2MonInput = el('mp2MonthlyInput');
  if (document.activeElement !== mp2MonInput) {
    mp2MonInput.value = String(Math.round(state.mp2MonthlyCentavos / 100));
  }
  const mp2RateInput = el('mp2RateInput');
  if (document.activeElement !== mp2RateInput) {
    mp2RateInput.value = String(state.mp2RatePct);
  }
  for (const btn of document.querySelectorAll('[data-mp2-rate]')) {
    btn.setAttribute('aria-pressed', String(Math.abs(Number(btn.dataset.mp2Rate) - state.mp2RatePct) < 0.001));
  }
  for (const btn of document.querySelectorAll('[data-payout]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.payout === state.mp2Payout));
  }

  for (const btn of document.querySelectorAll('[data-sview]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.sview === housingScheduleView));
  }

  // Hero & KPIs
  const insight = el('insightBanner');
  if (!isMp2) {
    const h = evalRes.housing;
    const rateStr = h.ratePct.toFixed(h.ratePct % 1 === 0.125 ? 3 : 2);
    const progLabel = h.program === 'standard'
      ? `${h.lockYears}-Yr Fixed`
      : h.program === 'ahp' ? 'AHP Socialized' : h.program === 'promo4ph' ? '4PH Promo' : 'Custom Rate';

    el('heroLabel').textContent = t.heroHousingLabel;
    el('statusPill').textContent = `${progLabel} · ${rateStr}% p.a.`;
    el('heroOutput').textContent = formatPhp(h.monthlyTotalCentavos);
    el('liveStripLabel').textContent = `${t.livePreviewPrefix} ${t.heroHousingLabel}`;
    el('liveStripVal').textContent = formatPhp(h.monthlyTotalCentavos) + '/mo';

    if (state.includeInsurance) {
      el('heroSub').textContent = t.heroHousingSubIns
        .replaceAll('{ins}', (h.insuranceMonthlyCentavos / 100).toFixed(2))
        .replaceAll('{pi}', (h.monthlyPiCentavos / 100).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    } else {
      el('heroSub').textContent = t.heroHousingSub
        .replaceAll('{years}', String(h.lockYears))
        .replaceAll('{rate}', rateStr);
    }

    el('bdLabel1').textContent = t.bdPrincipal;
    el('bdVal1').textContent = formatPhpWhole(h.loanCentavos);
    el('bdLabel2').textContent = t.bdTotalInterest;
    el('bdVal2').textContent = formatPhpWhole(h.totalInterestCentavos);
    el('bdLabel3').textContent = t.bdEndLockBalance.replaceAll('{years}', String(h.lockYears));
    el('bdVal3').textContent = formatPhpWhole(h.balanceAtRepriceCentavos);
    el('bdLabel4').textContent = t.bdRequiredGmi;
    el('bdVal4').textContent = formatPhpWhole(h.requiredGmiCentavos);

    if (state.showRepriceShock && h.lockYears < h.termYears) {
      const diff = h.postMonthlyTotalCentavos - h.monthlyTotalCentavos;
      const sign = diff >= 0 ? '+' : '−';
      insight.hidden = false;
      insight.textContent = t.shockSummary
        .replaceAll('{years}', String(h.lockYears))
        .replaceAll('{rate}', state.postRepriceRatePct.toFixed(2))
        .replaceAll('{after}', formatPhp(h.postMonthlyTotalCentavos))
        .replaceAll('{diff}', sign + formatPhp(Math.abs(diff)));
    } else {
      insight.hidden = true;
    }
  } else {
    const m = evalRes.mp2;
    const now = new Date();
    const maturity = computeMaturityUtc(now.getUTCFullYear(), now.getUTCMonth() + 1, 5);
    el('heroLabel').textContent = m.payout === 'compounded' ? t.heroMp2Label : t.heroMp2AnnualLabel;
    el('statusPill').textContent = `${m.payout === 'compounded' ? '5-Yr Compounded' : 'Annual Payout'} · ${m.ratePct.toFixed(2)}%`;
    el('heroOutput').textContent = formatPhp(m.totalValueCentavos);
    el('liveStripLabel').textContent = `${t.livePreviewPrefix} 5-Yr MP2`;
    el('liveStripVal').textContent = formatPhp(m.totalValueCentavos);
    el('heroSub').textContent = t.heroMp2Sub.replaceAll('{pct}', m.gainPct.toFixed(1));

    el('bdLabel1').textContent = t.bdMp2Principal;
    el('bdVal1').textContent = formatPhpWhole(m.totalPrincipalCentavos);
    el('bdLabel2').textContent = t.bdMp2Dividend;
    el('bdVal2').textContent = formatPhp(m.totalDividendCentavos);
    el('bdLabel3').textContent = t.bdMp2TaxSaved;
    el('bdVal3').textContent = formatPhp(m.bankTaxSavedCentavos);
    el('bdLabel4').textContent = t.bdMp2Maturity;
    el('bdVal4').textContent = maturity.iso;

    insight.hidden = true;
  }

  renderScheduleTable(evalRes);
}

// Navigation & Events
el('help').onclick = () => dialog.showModal();
el('mobileLiveStrip').onclick = () => setMobileTab('results');

for (const btn of document.querySelectorAll('[data-tab]')) {
  btn.onclick = () => setMobileTab(btn.dataset.tab);
}

for (const btn of document.querySelectorAll('[data-mode]')) {
  btn.onclick = () => {
    state = normalizeConfig({ ...state, mode: btn.dataset.mode });
    saveState();
    render();
  };
}

function updateLoanPesos(pesos) {
  state = normalizeConfig({ ...state, loanCentavos: Math.max(0, Math.round(pesos * 100)) });
  saveState();
  render();
}

el('loanDown').onclick = () => updateLoanPesos(Math.max(0, state.loanCentavos / 100 - 100_000));
el('loanUp').onclick = () => updateLoanPesos(state.loanCentavos / 100 + 100_000);
el('loanInput').oninput = () => {
  const raw = el('loanInput').value.trim();
  const n = raw === '' ? 0 : Number(raw);
  if (Number.isFinite(n) && n >= 0) updateLoanPesos(n);
};
el('loanInput').onblur = () => { el('loanInput').value = String(Math.round(state.loanCentavos / 100)); };

for (const btn of document.querySelectorAll('[data-loan-preset]')) {
  btn.onclick = () => updateLoanPesos(Number(btn.dataset.loanPreset));
}

for (const btn of document.querySelectorAll('[data-term]')) {
  btn.onclick = () => {
    state = normalizeConfig({ ...state, termYears: Number(btn.dataset.term) });
    saveState();
    render();
  };
}

for (const btn of document.querySelectorAll('[data-tier]')) {
  btn.onclick = () => {
    state = normalizeConfig({ ...state, program: 'standard', tierId: btn.dataset.tier });
    saveState();
    render();
  };
}

for (const btn of document.querySelectorAll('[data-program]')) {
  btn.onclick = () => {
    state = normalizeConfig({ ...state, program: btn.dataset.program });
    saveState();
    render();
  };
}

el('customRateInput').oninput = () => {
  const n = Number(el('customRateInput').value);
  if (Number.isFinite(n) && n > 0) {
    state = normalizeConfig({ ...state, customRatePct: n });
    saveState();
    render();
  }
};

el('insToggle').onclick = () => {
  state = normalizeConfig({ ...state, includeInsurance: !state.includeInsurance });
  saveState();
  render();
};

el('shockToggle').onclick = () => {
  state = normalizeConfig({ ...state, showRepriceShock: !state.showRepriceShock });
  saveState();
  render();
};

el('shockRateInput').oninput = () => {
  const n = Number(el('shockRateInput').value);
  if (Number.isFinite(n) && n > 0) {
    state = normalizeConfig({ ...state, postRepriceRatePct: n });
    saveState();
    render();
  }
};

for (const btn of document.querySelectorAll('[data-mp2-preset]')) {
  btn.onclick = () => {
    state = normalizeConfig({ ...state, mp2Preset: btn.dataset.mp2Preset });
    saveState();
    render();
  };
}

function updateMp2InitPesos(pesos) {
  state = normalizeConfig({ ...state, mp2InitialCentavos: Math.max(0, Math.round(pesos * 100)) });
  saveState();
  render();
}
el('mp2InitialDown').onclick = () => updateMp2InitPesos(Math.max(0, state.mp2InitialCentavos / 100 - 10_000));
el('mp2InitialUp').onclick = () => updateMp2InitPesos(state.mp2InitialCentavos / 100 + 10_000);
el('mp2InitialInput').oninput = () => {
  const raw = el('mp2InitialInput').value.trim();
  const n = raw === '' ? 0 : Number(raw);
  if (Number.isFinite(n) && n >= 0) updateMp2InitPesos(n);
};
for (const btn of document.querySelectorAll('[data-mp2-init]')) {
  btn.onclick = () => updateMp2InitPesos(Number(btn.dataset.mp2Init));
}

function updateMp2MonthlyPesos(pesos) {
  state = normalizeConfig({ ...state, mp2MonthlyCentavos: Math.max(0, Math.round(pesos * 100)) });
  saveState();
  render();
}
el('mp2MonthlyDown').onclick = () => updateMp2MonthlyPesos(Math.max(0, state.mp2MonthlyCentavos / 100 - 500));
el('mp2MonthlyUp').onclick = () => updateMp2MonthlyPesos(state.mp2MonthlyCentavos / 100 + 500);
el('mp2MonthlyInput').oninput = () => {
  const raw = el('mp2MonthlyInput').value.trim();
  const n = raw === '' ? 0 : Number(raw);
  if (Number.isFinite(n) && n >= 0) updateMp2MonthlyPesos(n);
};
for (const btn of document.querySelectorAll('[data-mp2-mon]')) {
  btn.onclick = () => updateMp2MonthlyPesos(Number(btn.dataset.mp2Mon));
}

for (const btn of document.querySelectorAll('[data-mp2-rate]')) {
  btn.onclick = () => {
    state = normalizeConfig({ ...state, mp2RatePct: Number(btn.dataset.mp2Rate) });
    saveState();
    render();
  };
}

el('mp2RateInput').oninput = () => {
  const n = Number(el('mp2RateInput').value);
  if (Number.isFinite(n) && n > 0) {
    state = normalizeConfig({ ...state, mp2RatePct: n });
    saveState();
    render();
  }
};

for (const btn of document.querySelectorAll('[data-payout]')) {
  btn.onclick = () => {
    state = normalizeConfig({ ...state, mp2Payout: btn.dataset.payout });
    saveState();
    render();
  };
}

for (const btn of document.querySelectorAll('[data-sview]')) {
  btn.onclick = () => {
    housingScheduleView = btn.dataset.sview === 'yearly' ? 'yearly' : 'tiers';
    renderScheduleTable(evaluateCalculation(state));
    for (const b of document.querySelectorAll('[data-sview]')) {
      b.setAttribute('aria-pressed', String(b.dataset.sview === housingScheduleView));
    }
  };
}

function buildSummaryText() {
  const evalRes = evaluateCalculation(state);
  if (state.mode === 'housing') {
    const h = evalRes.housing;
    return `PH Pag-IBIG Housing Loan\nLoan: ${formatPhpWhole(h.loanCentavos)} · Term: ${h.termYears} yrs · Rate: ${h.ratePct}% (${h.lockYears}-yr lock)\nMonthly Amortization: ${formatPhp(h.monthlyTotalCentavos)}\nTotal Interest: ${formatPhpWhole(h.totalInterestCentavos)} · Est. Min. GMI (35%): ${formatPhpWhole(h.requiredGmiCentavos)}`;
  }
  const m = evalRes.mp2;
  return `PH Pag-IBIG MP2 5-Year Savings (${m.payout})\nPrincipal: ${formatPhpWhole(m.totalPrincipalCentavos)} · Rate: ${m.ratePct.toFixed(2)}% p.a.\nTax-Free Dividends: ${formatPhp(m.totalDividendCentavos)}\nProjected 5-Yr Value: ${formatPhp(m.totalValueCentavos)} (Saves ${formatPhp(m.bankTaxSavedCentavos)} vs. 20% bank tax)`;
}

async function copyTextWithFallback(text, successMsg, failMsg) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
      return;
    } catch {}
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    showToast(ok ? successMsg : failMsg);
  } catch {
    showToast(failMsg);
  }
}

el('share').onclick = async () => {
  const t = messages.en;
  const hash = encodeShareHash(state);
  const base = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : '';
  const shareUrl = base ? base + hash : '';
  const summary = buildSummaryText();
  const payloadText = shareUrl ? `${summary}\n${shareUrl}` : summary;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(shareUrl
        ? { title: document.title, text: summary, url: shareUrl }
        : { title: document.title, text: summary });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  await copyTextWithFallback(payloadText, t.shareCopied, t.shareFailed);
};

el('copySummary').onclick = () => {
  const t = messages.en;
  copyTextWithFallback(buildSummaryText(), t.copied, t.copyFallback);
};

el('exportCsv').onclick = () => {
  const csv = buildScheduleCsv(evaluateCalculation(state));
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', state.mode === 'housing' ? 'pagibig-housing-schedule.csv' : 'pagibig-mp2-5yr.csv');
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(messages.en.csvExported);
};

el('printBtn').onclick = () => {
  window.print();
};

el('loadSampleBtn').onclick = () => {
  lastUndoSnapshot = { ...state };
  if (state.mode === 'housing') {
    state = normalizeConfig({
      ...state,
      loanCentavos: 350_000_000,
      termYears: 25,
      tierId: '5y',
      program: 'standard',
      includeInsurance: true,
      showRepriceShock: true,
      postRepriceRatePct: 8.5
    });
  } else {
    state = normalizeConfig({
      ...state,
      mp2Preset: 'hybrid',
      mp2InitialCentavos: 10_000_000,
      mp2MonthlyCentavos: 500_000,
      mp2RatePct: 7.12,
      mp2Payout: 'compounded'
    });
  }
  saveState();
  render();
  showToast(messages.en.sampleLoaded, { durationMs: 3800, canUndo: true });
};

el('resetBtn').onclick = () => {
  lastUndoSnapshot = { ...state };
  state = normalizeConfig(DEFAULT_STATE);
  saveState();
  render();
  showToast(messages.en.resetDone, { durationMs: 3800, canUndo: true });
};

undoBtn.onclick = () => {
  if (!lastUndoSnapshot) return;
  state = normalizeConfig(lastUndoSnapshot);
  lastUndoSnapshot = null;
  saveState();
  render();
  clearTimeout(toastTimer);
  toast.classList.remove('show', 'has-action');
  undoBtn.hidden = true;
  if (typeof toast.hidePopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
  }
};

document.addEventListener('keydown', event => {
  if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!dialog.open) {
      event.preventDefault();
      dialog.showModal();
    }
  }
});

window.addEventListener('error', () => {
  showToast('Unexpected error. Use Reset if display looks wrong.', { durationMs: 3000 });
});
window.addEventListener('unhandledrejection', () => {
  showToast('Unexpected error. Use Reset if display looks wrong.', { durationMs: 3000 });
});

translate();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();

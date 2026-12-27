'use strict';

// Philippines Pag-IBIG Fund (HDMF) Housing Loan Amortization & MP2 5-Year Tax-Free Dividend Engine.
// All monetary amounts are computed in integer centavos (1 PHP = 100 centavos) for zero rounding drift.
// Dates and maturity projections use Date.UTC() to avoid DST +/- 1 day shifts.

const LAW_META = Object.freeze({
  region: 'PH',
  taxYear: '2025-2026',
  effectiveFrom: '2025-07-01',
  reviewDue: '2027-03-31',
  authority: 'Pag-IBIG Fund (HDMF)',
  officialUrl: 'https://www.pagibigfund.gov.ph/'
});

const HOUSING_TIERS = Object.freeze([
  Object.freeze({ id: '1y', years: 1, ratePct: 5.75, label: '1-Yr Fixed' }),
  Object.freeze({ id: '3y', years: 3, ratePct: 6.25, label: '3-Yr Fixed' }),
  Object.freeze({ id: '5y', years: 5, ratePct: 6.5, label: '5-Yr Fixed' }),
  Object.freeze({ id: '10y', years: 10, ratePct: 7.125, label: '10-Yr Fixed' }),
  Object.freeze({ id: '15y', years: 15, ratePct: 7.75, label: '15-Yr Fixed' }),
  Object.freeze({ id: '20y', years: 20, ratePct: 8.5, label: '20-Yr Fixed' }),
  Object.freeze({ id: '25y', years: 25, ratePct: 9.125, label: '25-Yr Fixed' }),
  Object.freeze({ id: '30y', years: 30, ratePct: 9.75, label: '30-Yr Fixed' })
]);

const SPECIAL_PROGRAMS = Object.freeze({
  standard: Object.freeze({ id: 'standard', ratePct: null, label: 'Standard EUF' }),
  ahp: Object.freeze({ id: 'ahp', ratePct: 3.0, label: 'AHP Socialized (3.00%)' }),
  promo4ph: Object.freeze({ id: 'promo4ph', ratePct: 4.5, label: '4PH Promo (4.50%)' }),
  custom: Object.freeze({ id: 'custom', ratePct: null, label: 'Custom Rate' })
});

const MP2_HISTORY = Object.freeze([
  Object.freeze({ year: 2025, ratePct: 7.12, label: '2025 Actual (7.12%)' }),
  Object.freeze({ year: 2024, ratePct: 7.1, label: '2024 Actual (7.10%)' }),
  Object.freeze({ year: 2023, ratePct: 7.05, label: '2023 Actual (7.05%)' }),
  Object.freeze({ year: 2022, ratePct: 7.03, label: '2022 Actual (7.03%)' }),
  Object.freeze({ year: 2021, ratePct: 6.0, label: '2021 Actual (6.00%)' })
]);

const MP2_FIVE_YR_AVG_PCT = 6.86;
const MAX_LOAN_CENTAVOS = 1_000_000_000; // PHP 10,000,000 (Expanded ceiling)
const MAX_MP2_CENTAVOS = 10_000_000_000; // PHP 100,000,000
const MIN_LOAN_CENTAVOS = 0;
const HOUSING_TERMS = Object.freeze([5, 10, 15, 20, 25, 30]);
const BANK_FWT_RATE = 0.2;
const GMI_RATIO = 0.35;
const MRI_PER_1K_MONTHLY = 0.225;
const FIRE_PER_1K_MONTHLY = 0.15;

function parseIsoUtcDate(isoStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoStr || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  return Date.UTC(year, month, day);
}

function isLawReviewDue(referenceDate = new Date()) {
  const dueMs = parseIsoUtcDate(LAW_META.reviewDue);
  if (dueMs === null) return false;
  const d = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  if (Number.isNaN(d.getTime())) return false;
  const todayUtcMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return todayUtcMs > dueMs;
}

function computeMaturityUtc(startYear, startMonth1to12, yearsAhead) {
  const y = Math.trunc(Number(startYear) || 2026);
  const m = Math.min(12, Math.max(1, Math.trunc(Number(startMonth1to12) || 1))) - 1;
  const addY = Math.max(0, Math.trunc(Number(yearsAhead) || 0));
  const dt = new Date(Date.UTC(y + addY, m, 1));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    iso: dt.toISOString().slice(0, 7)
  };
}

function clampCentavos(val, fallback = 0, maxVal = MAX_LOAN_CENTAVOS) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(maxVal, Math.max(MIN_LOAN_CENTAVOS, Math.round(n)));
}

function clampRatePct(val, fallback = 6.25, min = 0, max = 30) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 1000) / 1000));
}

function getTierById(tierId) {
  return HOUSING_TIERS.find(t => t.id === tierId) || HOUSING_TIERS[1];
}

function normalizeConfig(input = {}) {
  const mode = input.mode === 'mp2' ? 'mp2' : 'housing';
  const loanCentavos = clampCentavos(input.loanCentavos, 250_000_000, MAX_LOAN_CENTAVOS);
  const termNum = Number(input.termYears);
  const termYears = HOUSING_TERMS.includes(termNum) ? termNum : 20;
  const tier = getTierById(input.tierId);
  const program = Object.hasOwn(SPECIAL_PROGRAMS, input.program) ? input.program : 'standard';
  const customRatePct = clampRatePct(input.customRatePct, tier.ratePct, 0.5, 25);
  const includeInsurance = Boolean(input.includeInsurance);
  const showRepriceShock = Boolean(input.showRepriceShock);
  const postRepriceRatePct = clampRatePct(input.postRepriceRatePct, 8.5, 0.5, 25);

  const mp2Preset = input.mp2Preset === 'lumpsum' ? 'lumpsum' : input.mp2Preset === 'hybrid' ? 'hybrid' : 'monthly';
  const mp2InitialCentavos = clampCentavos(input.mp2InitialCentavos, 0, MAX_MP2_CENTAVOS);
  const mp2MonthlyCentavos = clampCentavos(input.mp2MonthlyCentavos, 500_000, MAX_MP2_CENTAVOS);
  const mp2RatePct = clampRatePct(input.mp2RatePct, 7.12, 0.5, 20);
  const mp2Payout = input.mp2Payout === 'annual' ? 'annual' : 'compounded';

  return {
    mode,
    loanCentavos,
    termYears,
    tierId: tier.id,
    program,
    customRatePct,
    includeInsurance,
    showRepriceShock,
    postRepriceRatePct,
    mp2Preset,
    mp2InitialCentavos,
    mp2MonthlyCentavos,
    mp2RatePct,
    mp2Payout
  };
}

function monthlyPmtCentavos(principalCentavos, annualRatePct, months) {
  if (principalCentavos <= 0 || months <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r <= 0) return Math.round(principalCentavos / months);
  const factor = Math.pow(1 + r, months);
  return Math.round((principalCentavos * r * factor) / (factor - 1));
}

function simulateAmortization(principalCentavos, termYears, initialRatePct, lockMonths, postRatePct = null) {
  const totalMonths = termYears * 12;
  if (principalCentavos <= 0 || totalMonths <= 0) {
    return {
      initialMonthlyCentavos: 0,
      postMonthlyCentavos: 0,
      balanceAtRepriceCentavos: 0,
      totalInterestCentavos: 0,
      totalPaidCentavos: 0,
      yearlyRows: []
    };
  }

  let balance = principalCentavos;
  const initialMonthly = monthlyPmtCentavos(balance, initialRatePct, totalMonths);
  let activeMonthly = initialMonthly;
  let activeMonthlyRate = initialRatePct / 100 / 12;
  let postMonthly = initialMonthly;
  let balanceAtReprice = 0;

  let totalInterest = 0;
  let totalPrincipalPaid = 0;
  const yearlyRows = [];

  for (let y = 1; y <= termYears; y++) {
    let yearPrincipal = 0;
    let yearInterest = 0;
    for (let m = 1; m <= 12; m++) {
      const monthIndex = (y - 1) * 12 + m;
      if (postRatePct !== null && monthIndex === lockMonths + 1 && balance > 0) {
        const remainingMonths = totalMonths - lockMonths;
        activeMonthly = monthlyPmtCentavos(balance, postRatePct, remainingMonths);
        postMonthly = activeMonthly;
        activeMonthlyRate = postRatePct / 100 / 12;
      }
      if (balance <= 0) break;
      const interest = Math.round(balance * activeMonthlyRate);
      let principal = activeMonthly - interest;
      if (monthIndex === totalMonths || principal >= balance) {
        principal = balance;
      } else if (principal < 0) {
        principal = 0;
      }
      balance -= principal;
      yearPrincipal += principal;
      yearInterest += interest;
      totalPrincipalPaid += principal;
      totalInterest += interest;

      if (monthIndex === lockMonths) {
        balanceAtReprice = balance;
      }
    }
    yearlyRows.push({
      year: y,
      principalCentavos: yearPrincipal,
      interestCentavos: yearInterest,
      endingBalanceCentavos: balance
    });
  }

  if (lockMonths >= totalMonths) balanceAtReprice = 0;

  return {
    initialMonthlyCentavos: initialMonthly,
    postMonthlyCentavos: postRatePct !== null && lockMonths < totalMonths ? postMonthly : initialMonthly,
    balanceAtRepriceCentavos: balanceAtReprice,
    totalInterestCentavos: totalInterest,
    totalPaidCentavos: totalPrincipalPaid + totalInterest,
    yearlyRows
  };
}

function resolveEffectiveRatePct(cfg) {
  if (cfg.program === 'ahp') return SPECIAL_PROGRAMS.ahp.ratePct;
  if (cfg.program === 'promo4ph') return SPECIAL_PROGRAMS.promo4ph.ratePct;
  if (cfg.program === 'custom') return cfg.customRatePct;
  return getTierById(cfg.tierId).ratePct;
}

function calculateHousingLoan(input = {}) {
  const cfg = normalizeConfig(input);
  const tier = getTierById(cfg.tierId);
  const ratePct = resolveEffectiveRatePct(cfg);
  const effectiveLockYears = cfg.program === 'ahp' ? 5 : cfg.program === 'promo4ph' ? 3 : tier.years;
  const lockMonths = Math.min(cfg.termYears * 12, effectiveLockYears * 12);
  const postRate = cfg.showRepriceShock ? cfg.postRepriceRatePct : null;

  const sim = simulateAmortization(cfg.loanCentavos, cfg.termYears, ratePct, lockMonths, postRate);
  const loanThousands = cfg.loanCentavos / 100_000;
  const mriCentavos = cfg.includeInsurance ? Math.round(loanThousands * MRI_PER_1K_MONTHLY * 100) : 0;
  const fireCentavos = cfg.includeInsurance ? Math.round(loanThousands * FIRE_PER_1K_MONTHLY * 100) : 0;
  const insuranceMonthlyCentavos = mriCentavos + fireCentavos;
  const monthlyTotalCentavos = sim.initialMonthlyCentavos + insuranceMonthlyCentavos;
  const requiredGmiCentavos = monthlyTotalCentavos > 0 ? Math.round(monthlyTotalCentavos / GMI_RATIO) : 0;

  return {
    loanCentavos: cfg.loanCentavos,
    termYears: cfg.termYears,
    tierId: tier.id,
    lockYears: Math.min(cfg.termYears, effectiveLockYears),
    program: cfg.program,
    ratePct,
    monthlyPiCentavos: sim.initialMonthlyCentavos,
    mriCentavos,
    fireCentavos,
    insuranceMonthlyCentavos,
    monthlyTotalCentavos,
    postMonthlyPiCentavos: sim.postMonthlyCentavos,
    postMonthlyTotalCentavos: sim.postMonthlyCentavos + insuranceMonthlyCentavos,
    balanceAtRepriceCentavos: sim.balanceAtRepriceCentavos,
    totalInterestCentavos: sim.totalInterestCentavos,
    totalPaidCentavos: sim.totalPaidCentavos,
    requiredGmiCentavos,
    yearlyRows: sim.yearlyRows
  };
}

function compareHousingTiers(loanCentavosInput, termYearsInput, includeInsurance = false) {
  const loanCentavos = clampCentavos(loanCentavosInput, 250_000_000, MAX_LOAN_CENTAVOS);
  const termYears = HOUSING_TERMS.includes(Number(termYearsInput)) ? Number(termYearsInput) : 20;
  const insuranceCentavos = includeInsurance
    ? Math.round((loanCentavos / 100_000) * (MRI_PER_1K_MONTHLY + FIRE_PER_1K_MONTHLY) * 100)
    : 0;
  return HOUSING_TIERS.map(tier => {
    const lockMonths = Math.min(termYears * 12, tier.years * 12);
    const sim = simulateAmortization(loanCentavos, termYears, tier.ratePct, lockMonths, null);
    const monthlyWithIns = sim.initialMonthlyCentavos + insuranceCentavos;
    return {
      tierId: tier.id,
      years: tier.years,
      label: tier.label,
      ratePct: tier.ratePct,
      monthlyPiCentavos: sim.initialMonthlyCentavos,
      monthlyTotalCentavos: monthlyWithIns,
      totalInterestCentavos: sim.totalInterestCentavos,
      balanceAtRepriceCentavos: sim.balanceAtRepriceCentavos,
      requiredGmiCentavos: monthlyWithIns > 0 ? Math.round(monthlyWithIns / GMI_RATIO) : 0
    };
  });
}

function calculateMp2(input = {}) {
  const cfg = normalizeConfig(input);
  const initialCentavos = cfg.mp2Preset === 'monthly' ? 0 : cfg.mp2InitialCentavos;
  const monthlyCentavos = cfg.mp2Preset === 'lumpsum' ? 0 : cfg.mp2MonthlyCentavos;
  const rate = cfg.mp2RatePct / 100;
  const compounded = cfg.mp2Payout === 'compounded';

  let cumulativePrincipalCentavos = 0;
  let cumulativeDividendCentavos = 0;
  let runningBalanceCentavos = 0;
  const rows = [];

  for (let y = 1; y <= 5; y++) {
    const yearInitial = y === 1 ? initialCentavos : 0;
    const yearMonthlyTotal = monthlyCentavos * 12;
    const yearDepositCentavos = yearInitial + yearMonthlyTotal;
    const priorBaseCentavos = compounded ? runningBalanceCentavos : cumulativePrincipalCentavos;
    // Start-of-month remittance ADB: 12/12 + 11/12 + ... + 1/12 = 6.5 months weight.
    const newDepositAdbCentavos = yearInitial + monthlyCentavos * 6.5;
    const dividendCentavos = Math.round((priorBaseCentavos + newDepositAdbCentavos) * rate);

    cumulativePrincipalCentavos += yearDepositCentavos;
    cumulativeDividendCentavos += dividendCentavos;
    runningBalanceCentavos = compounded
      ? cumulativePrincipalCentavos + cumulativeDividendCentavos
      : cumulativePrincipalCentavos;

    rows.push({
      year: y,
      depositCentavos: yearDepositCentavos,
      cumulativePrincipalCentavos,
      dividendCentavos,
      cumulativeDividendCentavos,
      endingValueCentavos: cumulativePrincipalCentavos + cumulativeDividendCentavos
    });
  }

  const totalValueCentavos = cumulativePrincipalCentavos + cumulativeDividendCentavos;
  const bankTaxSavedCentavos = Math.round(cumulativeDividendCentavos * BANK_FWT_RATE);
  const gainPct = cumulativePrincipalCentavos > 0
    ? (cumulativeDividendCentavos / cumulativePrincipalCentavos) * 100
    : 0;

  return {
    preset: cfg.mp2Preset,
    payout: cfg.mp2Payout,
    ratePct: cfg.mp2RatePct,
    initialCentavos,
    monthlyCentavos,
    totalPrincipalCentavos: cumulativePrincipalCentavos,
    totalDividendCentavos: cumulativeDividendCentavos,
    totalValueCentavos,
    bankTaxSavedCentavos,
    gainPct,
    rows
  };
}

function evaluateCalculation(input = {}) {
  const cfg = normalizeConfig(input);
  return {
    config: cfg,
    housing: calculateHousingLoan(cfg),
    tierComparison: compareHousingTiers(cfg.loanCentavos, cfg.termYears, cfg.includeInsurance),
    mp2: calculateMp2(cfg)
  };
}

function escapeCsvCell(val) {
  const raw = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? "'" + raw : raw;
  return /[",\n\r]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
}

function buildScheduleCsv(evalRes) {
  const cfg = evalRes.config;
  const lines = [];
  if (cfg.mode === 'housing') {
    const h = evalRes.housing;
    lines.push([
      'Mode', 'Loan (PHP)', 'Term (Years)', 'Rate (%)', 'Monthly P&I (PHP)', 'Year',
      'Annual Principal (PHP)', 'Annual Interest (PHP)', 'Ending Balance (PHP)'
    ].map(escapeCsvCell).join(','));
    for (const row of h.yearlyRows) {
      lines.push([
        'Pag-IBIG Housing Loan',
        (h.loanCentavos / 100).toFixed(2),
        h.termYears,
        h.ratePct.toFixed(3),
        (h.monthlyPiCentavos / 100).toFixed(2),
        row.year,
        (row.principalCentavos / 100).toFixed(2),
        (row.interestCentavos / 100).toFixed(2),
        (row.endingBalanceCentavos / 100).toFixed(2)
      ].map(escapeCsvCell).join(','));
    }
  } else {
    const m = evalRes.mp2;
    lines.push([
      'Mode', 'Payout', 'Dividend Rate (%)', 'Year', 'Annual Deposit (PHP)',
      'Tax-Free Dividend (PHP)', 'Cumulative Principal (PHP)', 'Cumulative Total (PHP)'
    ].map(escapeCsvCell).join(','));
    for (const row of m.rows) {
      lines.push([
        'Pag-IBIG MP2 (5-Yr)',
        m.payout,
        m.ratePct.toFixed(2),
        row.year,
        (row.depositCentavos / 100).toFixed(2),
        (row.dividendCentavos / 100).toFixed(2),
        (row.cumulativePrincipalCentavos / 100).toFixed(2),
        (row.endingValueCentavos / 100).toFixed(2)
      ].map(escapeCsvCell).join(','));
    }
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function encodeShareHash(cfg) {
  const c = normalizeConfig(cfg);
  const p = new URLSearchParams();
  p.set('m', c.mode);
  if (c.mode === 'housing') {
    p.set('la', String(Math.round(c.loanCentavos / 100)));
    p.set('ty', String(c.termYears));
    p.set('tr', c.tierId);
    if (c.program !== 'standard') p.set('pg', c.program);
    if (c.program === 'custom') p.set('cr', String(c.customRatePct));
    if (c.includeInsurance) p.set('ins', '1');
    if (c.showRepriceShock) {
      p.set('rs', '1');
      p.set('pr', String(c.postRepriceRatePct));
    }
  } else {
    p.set('mp', c.mp2Preset);
    if (c.mp2InitialCentavos > 0) p.set('mi', String(Math.round(c.mp2InitialCentavos / 100)));
    if (c.mp2MonthlyCentavos > 0) p.set('mm', String(Math.round(c.mp2MonthlyCentavos / 100)));
    p.set('mr', String(c.mp2RatePct));
    p.set('po', c.mp2Payout);
  }
  return '#' + p.toString();
}

function decodeShareHash(hashStr) {
  const raw = String(hashStr || '').replace(/^#/, '').trim();
  if (!raw) return null;
  const p = new URLSearchParams(raw);
  const mode = p.get('m');
  if (mode !== 'housing' && mode !== 'mp2') return null;
  const patch = { mode };
  if (mode === 'housing') {
    if (p.has('la')) patch.loanCentavos = Number(p.get('la')) * 100;
    if (p.has('ty')) patch.termYears = Number(p.get('ty'));
    if (p.has('tr')) patch.tierId = p.get('tr');
    if (p.has('pg')) patch.program = p.get('pg');
    if (p.has('cr')) patch.customRatePct = Number(p.get('cr'));
    if (p.get('ins') === '1') patch.includeInsurance = true;
    if (p.get('rs') === '1') {
      patch.showRepriceShock = true;
      if (p.has('pr')) patch.postRepriceRatePct = Number(p.get('pr'));
    }
  } else {
    if (p.has('mp')) patch.mp2Preset = p.get('mp');
    if (p.has('mi')) patch.mp2InitialCentavos = Number(p.get('mi')) * 100;
    if (p.has('mm')) patch.mp2MonthlyCentavos = Number(p.get('mm')) * 100;
    if (p.has('mr')) patch.mp2RatePct = Number(p.get('mr'));
    if (p.has('po')) patch.mp2Payout = p.get('po');
  }
  return normalizeConfig(patch);
}

if (typeof module !== 'undefined') {
  module.exports = {
    LAW_META,
    HOUSING_TIERS,
    SPECIAL_PROGRAMS,
    MP2_HISTORY,
    MP2_FIVE_YR_AVG_PCT,
    HOUSING_TERMS,
    MAX_LOAN_CENTAVOS,
    MAX_MP2_CENTAVOS,
    isLawReviewDue,
    computeMaturityUtc,
    clampCentavos,
    clampRatePct,
    normalizeConfig,
    monthlyPmtCentavos,
    calculateHousingLoan,
    compareHousingTiers,
    calculateMp2,
    evaluateCalculation,
    escapeCsvCell,
    buildScheduleCsv,
    encodeShareHash,
    decodeShareHash
  };
}

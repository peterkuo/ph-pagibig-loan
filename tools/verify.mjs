import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { fixedHTML } from './history.mjs';
import { offlineHTML } from './offline.mjs';
import { isAllowedPreviewFile } from './preview.mjs';
import { validateDirectoryNames } from './directory-names.mjs';

const { APP_LANGS, messages, detectLanguage } = createRequire(import.meta.url)('../locales.js');
const calc = createRequire(import.meta.url)('../calc.js');
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');

test('manual update instructions require a visible update control', () => {
  const page = read('index.html');
  assert.match(page, /id="update"[^>]*hidden[^>]*>[^<]*<\/button>\s*<p data-text="browserUpdates"/);
  assert.match(read('style.css'), /#update\[hidden\]\s*\{\s*display:\s*none/);
  assert.match(page, /id="offline"[\s\S]*?<\/a>\s*<p data-text="downloadHelp"/);
  assert.doesNotMatch(read('offline.html'), /data-text="(?:updates|browserUpdates|downloadHelp)"/);
});

test('(A)-class PH-only single-en language, complete labels, R127 hidden #language, and data-region="PH"', () => {
  assert.deepEqual(APP_LANGS, ['en']);
  assert.deepEqual(Object.keys(messages), ['en']);
  const page = read('index.html');
  assert.match(page, /<html\b[^>]*\bdata-region="PH"/);
  assert.doesNotMatch(page, /<select\b[^>]*\bid="language"/);
  const t = messages.en;
  assert.equal(detectLanguage(['en']), 'en');
  for (const field of Object.keys(t)) assert.ok(t[field]?.trim(), 'en ' + field);
  for (const [, field] of page.matchAll(/data-text="([^"]+)"/g)) assert.ok(t[field], 'missing en key: ' + field);
  assert.equal(detectLanguage(['tl-PH', 'en-PH']), 'en');
  assert.equal(detectLanguage(['zh-TW', 'en']), 'en');
  assert.equal(detectLanguage([], 'fil'), 'en');
});

test('LAW_META constants and Date.UTC reviewDue / maturity checks (R130)', () => {
  assert.equal(calc.LAW_META.region, 'PH');
  assert.equal(calc.LAW_META.taxYear, '2025-2026');
  assert.ok(calc.LAW_META.effectiveFrom);
  assert.ok(calc.LAW_META.reviewDue);
  assert.ok(calc.LAW_META.authority.includes('Pag-IBIG'));
  assert.match(calc.LAW_META.officialUrl, /^https:\/\/www\.pagibigfund\.gov\.ph\//);

  assert.equal(calc.isLawReviewDue(new Date('2026-12-27T00:00:00Z')), false);
  assert.equal(calc.isLawReviewDue(new Date('2027-03-31T23:59:59Z')), false);
  assert.equal(calc.isLawReviewDue(new Date('2027-04-01T00:00:00Z')), true);

  const mat = calc.computeMaturityUtc(2026, 12, 5);
  assert.equal(mat.year, 2031);
  assert.equal(mat.month, 12);
  assert.equal(mat.iso, '2031-12');
});

test('Pag-IBIG Housing Loan amortization accuracy, repricing tiers, and zero-drift payoff', () => {
  // ₱2,500,000 loan, 20 years, 3-Yr Fixed (6.25% p.a.)
  const h = calc.calculateHousingLoan({
    mode: 'housing',
    loanCentavos: 250_000_000,
    termYears: 20,
    tierId: '3y',
    program: 'standard'
  });
  assert.equal(h.ratePct, 6.25);
  assert.equal(h.lockYears, 3);
  // P * r(1+r)^240 / ((1+r)^240 - 1) for 2.5M at 6.25% / 12 = 18,273.20 PHP (1,827,320 centavos)
  assert.ok(Math.abs(h.monthlyPiCentavos - 1_827_320) <= 5);
  assert.equal(h.yearlyRows.length, 20);
  assert.equal(h.yearlyRows.at(-1).endingBalanceCentavos, 0);
  const sumPrincipal = h.yearlyRows.reduce((s, r) => s + r.principalCentavos, 0);
  const sumInterest = h.yearlyRows.reduce((s, r) => s + r.interestCentavos, 0);
  assert.equal(sumPrincipal, 250_000_000);
  assert.equal(sumInterest, h.totalInterestCentavos);
  assert.equal(h.totalPaidCentavos, sumPrincipal + sumInterest);

  // Repricing tier comparison across all 8 EUF tiers
  const tiers = calc.compareHousingTiers(250_000_000, 20, false);
  assert.equal(tiers.length, 8);
  assert.equal(tiers[0].ratePct, 5.75);
  assert.equal(tiers[7].ratePct, 9.75);
  assert.ok(tiers[0].monthlyPiCentavos < tiers[1].monthlyPiCentavos);
  assert.ok(tiers[6].monthlyPiCentavos < tiers[7].monthlyPiCentavos);

  // Post-repricing shock simulation (6.25% -> 8.50% after year 3)
  const shock = calc.calculateHousingLoan({
    mode: 'housing',
    loanCentavos: 250_000_000,
    termYears: 20,
    tierId: '3y',
    showRepriceShock: true,
    postRepriceRatePct: 8.5
  });
  assert.ok(shock.postMonthlyPiCentavos > shock.monthlyPiCentavos);
  assert.equal(shock.yearlyRows.at(-1).endingBalanceCentavos, 0);

  // AHP 3.00% socialized & zero/negative boundaries
  const ahp = calc.calculateHousingLoan({ loanCentavos: 75_000_000, termYears: 30, program: 'ahp' });
  assert.equal(ahp.ratePct, 3.0);
  assert.equal(ahp.yearlyRows.at(-1).endingBalanceCentavos, 0);
  const zeroLoan = calc.calculateHousingLoan({ loanCentavos: 0, termYears: 20 });
  assert.equal(zeroLoan.monthlyTotalCentavos, 0);
  assert.equal(calc.clampCentavos(-500), 0);
  assert.equal(calc.clampCentavos(NaN, 123), 123);
});

test('Pag-IBIG MP2 5-year tax-free compounding & annual payout invariants', () => {
  // Lump-sum ₱100,000 for 5 years at 7.12% compounded
  const lump = calc.calculateMp2({
    mode: 'mp2',
    mp2Preset: 'lumpsum',
    mp2InitialCentavos: 10_000_000,
    mp2RatePct: 7.12,
    mp2Payout: 'compounded'
  });
  assert.equal(lump.totalPrincipalCentavos, 10_000_000);
  // 100,000 * (1.0712)^5 = 141,043.42 PHP (integer centavo annual rounding -> 14,104,340 centavos)
  assert.ok(Math.abs(lump.totalValueCentavos - 14_104_340) <= 5);
  assert.equal(lump.totalPrincipalCentavos + lump.totalDividendCentavos, lump.totalValueCentavos);

  // Annual payout mode on ₱100,000: 5 * 7,120 = 35,600 PHP dividends
  const annual = calc.calculateMp2({
    mode: 'mp2',
    mp2Preset: 'lumpsum',
    mp2InitialCentavos: 10_000_000,
    mp2RatePct: 7.12,
    mp2Payout: 'annual'
  });
  assert.equal(annual.totalDividendCentavos, 5 * 712_000);
  assert.equal(annual.totalPrincipalCentavos + annual.totalDividendCentavos, annual.totalValueCentavos);

  // Monthly ₱5,000 for 60 months = ₱300,000 principal, zero-drift sum
  const monthly = calc.calculateMp2({
    mode: 'mp2',
    mp2Preset: 'monthly',
    mp2MonthlyCentavos: 500_000,
    mp2RatePct: 7.12,
    mp2Payout: 'compounded'
  });
  assert.equal(monthly.totalPrincipalCentavos, 30_000_000);
  assert.equal(monthly.rows.length, 5);
  assert.equal(monthly.totalPrincipalCentavos + monthly.totalDividendCentavos, monthly.totalValueCentavos);
  assert.equal(monthly.bankTaxSavedCentavos, Math.round(monthly.totalDividendCentavos * 0.2));

  // Share hash roundtrip & CSV BOM + formula guard
  const cfg = calc.normalizeConfig({ mode: 'mp2', mp2Preset: 'hybrid', mp2InitialCentavos: 5_000_000, mp2MonthlyCentavos: 300_000 });
  const restored = calc.decodeShareHash(calc.encodeShareHash(cfg));
  assert.equal(restored.mode, 'mp2');
  assert.equal(restored.mp2InitialCentavos, 5_000_000);
  assert.equal(restored.mp2MonthlyCentavos, 300_000);
  assert.equal(calc.escapeCsvCell('=cmd|calc'), "'=cmd|calc");
  const csv = calc.buildScheduleCsv(calc.evaluateCalculation(cfg));
  assert.ok(csv.startsWith('\uFEFF'));
});

test('one portable file with same version, full license, and strict external whitelist', () => {
  const html = read('offline.html');
  assert.equal(html, offlineHTML(), 'Rebuild with node tools/offline.mjs');
  assert.ok(html.includes(read('LICENSE').trimEnd()));
  const release = read('version.js').trim().match(/^const RELEASE = '(v(?:\d{3}|[1-9]\d{3,}))';$/)?.[1];
  assert.ok(release, 'Unrecognized version.js');
  assert.ok(html.includes(read('version.js').trim()));
  const homeUrlRe = /^https:\/\/peterkuo\.github\.io\/webApps\/?$/;
  const feedbackUrlRe = /^https:\/\/peterkuo\.github\.io\/webApps\/feedback\/\?/;
  const staticHtml = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, m => m.slice(0, m.indexOf('>') + 1))
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const badRefs = [];
  for (const m of staticHtml.matchAll(/<([a-zA-Z][\w:-]*)\b([^>]*)>/g)) {
    const tag = m[1].toLowerCase();
    for (const am of m[2].matchAll(/\b(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi)) {
      const val = (am[2] ?? am[3] ?? am[4] ?? '').trim();
      if (!val || val.startsWith('#') || val.startsWith('data:') || val.startsWith('blob:')) continue;
      if (tag === 'a' && am[1].toLowerCase() === 'href' && (homeUrlRe.test(val) || feedbackUrlRe.test(val))) continue;
      badRefs.push(`${tag}[${am[1]}=${val}]`);
    }
  }
  assert.deepEqual(badRefs, [], 'Unexpected external/local href or src in offline.html');
  assert.doesNotMatch(staticHtml, /google-site-verification/i);
  assert.doesNotMatch(html, /goatcounter/i);
  assert.match(html, /id="moreApps" href="https:\/\/peterkuo\.github\.io\/webApps\/" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /id="feedback" href="https:\/\/peterkuo\.github\.io\/webApps\/feedback\/\?app=[^"&]+&amp;lang=en"/);
  const indexHtml = read('index.html');
  const fbVerMatch = /https:\/\/peterkuo\.github\.io\/webApps\/feedback\/\?[^"'<>]*?(?:\?|&amp;|&)v=(v\d{3,})/.exec(indexHtml);
  if (fbVerMatch) assert.equal(fbVerMatch[1], release, 'feedback ?v= must match version.js (R142)');
  assert.match(indexHtml, /<dialog\b[^>]*aria-labelledby="guide"[\s\S]*?id="moreApps"[\s\S]*?<\/dialog>/);
  assert.doesNotMatch(indexHtml.replace(/<dialog\b[\s\S]*?<\/dialog>/, ''), /id="moreApps"|https:\/\/peterkuo\.github\.io\/webApps\//);
  assert.doesNotMatch(read('style.css'), /@import\b|url\(/i);
  assert.match(indexHtml, /href="\.\/offline\.html" download=/);
});

test('keyboard shortcuts trigger the download link', () => {
  let keydown, calls = 0;
  runInNewContext(read('download.js'), { document: {
    addEventListener(type, fn) { if (type === 'keydown') keydown = fn; },
    getElementById(id) { assert.equal(id, 'offline'); return { click() { calls++; } }; }
  } });
  for (const [ctrlKey, metaKey] of [[false, true], [true, false], [false, false]]) {
    keydown({ ctrlKey, metaKey, key: 's', cancelable: true, preventDefault() {} });
  }
  assert.equal(calls, 2);
});

test('cache and home screen assets are local', () => {
  const files = new Set();
  const self = { registration: { scope: 'https://example.org/project/' }, addEventListener() {} };
  runInNewContext(read('sw.js') + '\nfor (const f of files) seen.add(f);',
    { self, seen: files, importScripts() {}, RELEASE: 'test' });
  for (const f of files) assert.ok(f.startsWith('./') && existsSync(f), f);
  for (const [, url] of read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) assert.ok(files.has(url), url);
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.scope, './');
  assert.equal(manifest.start_url, './');
  for (const icon of manifest.icons) assert.ok(files.has(icon.src), icon.src);
});

test('Help distinguishes browser and installed updates from fixed offline files', () => {
  const page = read('index.html');
  const file = read('offline.html');
  assert.match(page, /id="update".*data-text="checkUpdate"/);
  assert.match(page, /id="update"[\s\S]*?data-text="browserUpdates"[\s\S]*?id="offline"[\s\S]*?data-text="downloadHelp"/);
  assert.match(file, /data-text="fixedVersion"/);
  assert.doesNotMatch(file, /data-text="updates"|serviceWorker|location\.reload|id="offline"|id="update"|\bfetch\(/);
  for (const t of Object.values(messages)) {
    for (const key of ['checking', 'latest', 'updated', 'updateFailed', 'checkUpdate']) assert.ok(t[key]?.trim());
    assert.ok(t.updates.includes(t.checkUpdate) && t.downloadHelp.includes('HTML'));
    assert.ok(t.updates && t.browserUpdates && t.updates !== t.browserUpdates && t.fixedVersion.includes('HTML'));
  }
  assert.match(page, /<dialog\b(?:(?!<\/dialog>)[\s\S])*id="update"/);
});

test('a download keeps the blank HTML for the displayed release', async () => {
  const file = read('offline.html');
  for (const match of [true, false]) {
    const link = { href: './offline.html' };
    const urls = [];
    runInNewContext(read('version.js') + '\n' + read('download.js'), {
      document: { getElementById: () => link, addEventListener() {} },
      installedMode: true, window: { caches: {} }, navigator: { serviceWorker: { ready: Promise.resolve({ scope: 'https://example.org/app/' }) } },
      caches: { match: async (url, options) => {
        assert.equal(options.cacheName, 'webapp:https://example.org/app/:manual');
        return new Response(match ? file : file.replace(read('version.js').trim(), "const RELEASE = 'other';"));
      } },
      URL: { createObjectURL(blob) { urls.push(blob); return 'blob:snapshot'; } }
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(link.href, match ? 'blob:snapshot' : './offline.html');
    if (match) assert.equal(await urls[0].text(), file);
  }
});

test('opening and worker replacement keep the installed release until a manual request', async () => {
  const events = {}, calls = [], replies = [];
  let online = 2, installed = 2;
  const version = n => new Response("const RELEASE = 'v00" + n + "';");
  const cache = {
    match: async () => version(installed),
    addAll: async requests => {
      calls.push('install');
      assert.ok(requests.length > 5);
      if (online === 4) throw Error('incomplete download');
      installed = online;
    }
  };
  const self = { registration: { scope: 'https://example.org/app/' },
    addEventListener(type, fn) { events[type] = fn; }, skipWaiting() {}, clients: { claim() {} } };
  runInNewContext(read('sw.js'), { self, Request: class {},
    caches: { open: async () => cache, keys: async () => ['webapp:https://example.org/other/:manual'] },
    fetch: async url => { calls.push(url); return version(online); } });
  let ready;
  const event = { waitUntil(p) { ready = p; }, ports: [{ postMessage: n => replies.push(n) }] };
  for (const stage of ['install', 'activate']) {
    events[stage](event);
    await ready;
  }
  assert.deepEqual(calls, []);
  for (online of [2, 3, 4]) {
    events.message({ ...event, data: 'check-and-update' });
    await ready;
  }
  assert.deepEqual(calls, ['./version.js', './version.js', 'install', './version.js', 'install']);
  assert.deepEqual(replies, [2, 3, null]);
  assert.equal(installed, 3);
});

test('only a click checks for updates and work in progress prevents a reload', async () => {
  for (const busy of [false, true]) {
    let checks = 0, reloads = 0;
    const hint = { dataset: { text: 'browserUpdates' } };
    const elements = { update: {}, updateStatus: { dataset: {} }, language: { addEventListener() {} },
      trash: { disabled: !busy }, undo: { disabled: true } };
    const document = { documentElement: { lang: 'en' }, visibilityState: 'visible',
      getElementById: id => elements[id], querySelector: q => q === '[data-text="browserUpdates"]' ? hint : q === 'dialog' ? { open: true } : null };
    const active = { postMessage(message, [port]) {
      assert.equal(message, 'check-and-update');
      checks++;
      port.postMessage(10);
    } };
    const navigator = { standalone: true, serviceWorker: { controller: active, register: async () => ({}), ready: Promise.resolve({ active }) } };
    runInNewContext(read('site.js'), { document, navigator, messages, RELEASE: 'v009',
      isPristineState: () => !busy,
      matchLanguage: () => null, URLSearchParams, MessageChannel, setTimeout, clearTimeout,
      location: { protocol: 'https:', search: '', reload: () => reloads++ } });
    assert.equal(hint.dataset.text, 'updates');
    assert.equal(hint.textContent, messages.en.updates);
    assert.equal(checks, 0);
    await elements.update.onclick();
    assert.equal(checks, 1);
    assert.equal(reloads, busy ? 0 : 1);
    assert.equal(elements.updateStatus.textContent, messages.en.updated);
  }
});

test('reserve extra space below the top inset', () => {
  assert.match(read('index.html'), /viewport-fit=cover/);
  const css = read('style.css');
  assert.match(css, /calc\(env\(safe-area-inset-top,\s*0px\) \+ var\(--top-gap\)\)/);
  assert.match(css, /--top-gap:\s*[1-9]\d*px/);
});

test('localized public directory names cover all 18 languages', () => {
  const names = JSON.parse(read('tools/directory-names.json'));
  assert.deepEqual(Object.keys(names).sort(),
    'en zh-TW zh-CN ja ko es pt fr de it ru tr ar hi bn id vi th'.split(' ').sort());
  validateDirectoryNames(names, 'ph-pagibig-loan');
});

test('browser launches advance independently from installed windows, including offline retries', async () => {
  const scope = 'https://example.org/app/';
  const events = {}, state = { manual: 1, browser: 1 };
  let online = 2, checks = 0, broken = false;
  const version = n => new Response("const RELEASE = 'v00" + n + "';");
  const mode = key => key.split(':').at(-1);
  const caches = {
    open: async key => ({
      match: async () => version(state[mode(key)]),
      addAll: async () => { if (broken) throw Error('offline'); state[mode(key)] = online; }
    }),
    match: async (file, { cacheName }) => new Response('<head></head><script src="./app.js"></script>' + state[mode(cacheName)])
  };
  const self = { registration: { scope }, addEventListener(k, fn) { events[k] = fn; } };
  runInNewContext(read('sw.js'), { self, caches, Request: class {}, Response, URL, setTimeout, clearTimeout,
    fetch: async () => { checks++; return version(online); } });
  async function open(search) {
    let result;
    events.fetch({ request: { url: scope + search, mode: 'navigate', method: 'GET' }, respondWith(p) { result = p; } });
    return (await result).text();
  }
  assert.match(await open('?lang=ja'), /navigator.standalone/);
  assert.match(await open('?__launch=installed'), /__assets=installed.*1$/);
  assert.equal(checks, 0);
  assert.match(await open('?__launch=browser'), /__assets=browser.*2$/);
  assert.equal(checks, 1);
  online = 3; broken = true;
  assert.match(await open('?__launch=browser'), /__assets=browser.*2$/);
  assert.equal(checks, 2);
  broken = false;
  assert.match(await open('?__launch=installed'), /__assets=installed.*1$/);
  assert.equal(checks, 2);
  assert.match(await open('?__launch=browser'), /__assets=browser.*3$/);
  assert.deepEqual(state, { manual: 1, browser: 3 });
});

test('one public GoatCounter visit, isolated from private URLs and offline use', () => {
  const entry = 'https://peterkuo.github.io/ph-pagibig-loan/';
  const code = read('site.js').split('// Count public page visits only.')[1].split('// End page count.')[0];
  function simulate(url, online = true, frame = false) {
    const hits = [], handlers = new Set();
    const document = {
      visibilityState: 'hidden', title: 'private',
      addEventListener: (_, fn) => handlers.add(fn),
      removeEventListener: (_, fn) => handlers.delete(fn)
    };
    const self = {};
    runInNewContext(code.slice(code.indexOf('\n')), {
      location: new URL(url), navigator: { onLine: online }, window: { self, top: frame ? {} : self },
      document, fetch: (u, options) => { hits.push([new URL(u), options]); return Promise.reject(Error('blocked')); }
    });
    assert.equal(hits.length, 0);
    document.visibilityState = 'visible';
    for (let i = 0; i < 2; i++) for (const fn of handlers) fn();
    return hits;
  }
  for (const suffix of ['?lang=ja&room=private#private', 'index.html']) {
    const hits = simulate(entry + suffix);
    assert.equal(hits.length, 1);
    const [[u, options]] = hits;
    assert.equal(u.origin + u.pathname, 'https://taione.goatcounter.com/count');
    assert.deepEqual([...u.searchParams.keys()], ['p', 't', 'rnd']);
    assert.equal(u.searchParams.get('p'), '/ph-pagibig-loan/');
    assert.equal(u.searchParams.get('t'), 'ph-pagibig-loan');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'origin');
  }
  for (const addr of ['file:///ph-pagibig-loan/index.html', 'http://localhost/ph-pagibig-loan/',
    'https://example.org/ph-pagibig-loan/', entry + 'other.html', entry + 'offline.html', entry + 'nested/']) {
    assert.equal(simulate(addr).length, 0);
  }
  assert.equal(simulate(entry, false).length, 0);
  assert.equal(simulate(entry, true, true).length, 0);
});

test('history stays on demand, separate from offline files and automatic upgrades', () => {
  const page = read('index.html'), worker = read('sw.js');
  assert.match(page, /<dialog\b[^>]*aria-labelledby="guide"[\s\S]*?id="versions"[\s\S]*?<\/dialog>/);
  assert.match(page, /src="\.\/versions\.js"/);
  assert.ok(worker.includes("'./versions.js'"));
  assert.doesNotMatch(worker, /\.\/history\//);
  assert.doesNotMatch(read('offline.html'), /id="versions"|\.\/history\/|src="\.\/versions\.js"/);
  for (const t of Object.values(messages)) {
    for (const key of ['pastTitle', 'pastCurrent', 'pastHint', 'openPast', 'savePast', 'pastAll',
        'pastLoading', 'pastEmpty', 'pastUnavailable']) assert.ok(t[key]?.trim(), key);
  }
});

test('archive index is complete, newest first, with isolated, fixed, licensed copies', () => {
  const rows = JSON.parse(read('history/index.json'));
  const blocked = JSON.parse(read('tools/blocked-versions.json'));
  assert.ok(Array.isArray(rows) && Array.isArray(blocked));
  const files = ['index.json'];
  let previous = Infinity;
  for (const version of blocked) assert.match(version, /^v\d{3,}$/);
  for (const { version, date, commit } of rows) {
    assert.match(version, /^v\d{3,}$/);
    assert.ok(!blocked.includes(version), version + ' is blocked');
    assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(commit, /^[0-9a-f]{40}$/);
    const number = Number(version.slice(1));
    assert.ok(number > 0 && number < previous);
    previous = number;
    const file = version + '.html';
    files.push(file);
    const html = read('history/' + file);
    assert.ok(html.includes("const RELEASE = '" + version + "';"));
    assert.match(html, /Content-Security-Policy.*default-src 'none'/);
    assert.match(html, /MIT License/);
    assert.doesNotMatch(html, /serviceWorker|goatcounter|sessionStorage|\bfetch\s*\(/i);
    for (const call of html.matchAll(/(?:localStorage\.\w+|indexedDB\.open)\((.*)/g)) {
      assert.ok(call[1].startsWith("'archive:ph-pagibig-loan:" + version + ":' + "), file);
    }
  }
  assert.deepEqual(readdirSync('history').sort(), files.sort());
});

test('archive builder refuses networked, unlicensed or unsupported storage copies', () => {
  const html = read('offline.html'), license = read('LICENSE');
  const version = html.match(/const RELEASE = '(v\d+)';/)[1];
  assert.match(fixedHTML(html, version, license), /Content-Security-Policy/);
  assert.throws(() => fixedHTML(html.replace('</body>', '<script>fetch(url)</script></body>'), version, license));
  assert.throws(() => fixedHTML(html, version, ''));
  assert.throws(() => fixedHTML(html.replace('</body>', '<script>localStorage.clear()</script></body>'), version, license));
});

test('preview server allows every local asset referenced by index.html and sw.js', () => {
  const files = new Set();
  const self = { registration: { scope: 'https://example.org/project/' }, addEventListener() {} };
  runInNewContext(read('sw.js') + '\nfor (const f of files) seen.add(f);',
    { self, seen: files, importScripts() {}, RELEASE: 'test' });
  for (const [, url] of read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) files.add(url);
  for (const f of files) {
    if (f === './') continue;
    const rel = f.replace(/^\.\//, '');
    assert.ok(isAllowedPreviewFile(rel), 'preview.mjs must allow ' + rel);
  }
});

test('interactive controls with ids in index.html are wired in scripts', () => {
  const html = read('index.html');
  const scripts = readdirSync('.').filter(f => f.endsWith('.js') && f !== 'sw.js').map(read).join('\n');
  const dialogFormCloseIds = new Set(
    [...html.matchAll(/<form[^>]*method="dialog"[^>]*>[\s\S]*?<\/form>/gi)]
      .flatMap(m => [...m[0].matchAll(/<button\b[^>]*\bid="([^"]+)"/gi)].map(b => b[1]))
  );
  for (const [, tag, id] of html.matchAll(/<(button|select|input)\b[^>]*\bid="([^"]+)"/gi)) {
    if (dialogFormCloseIds.has(id)) continue;
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wired = new RegExp(`(['"\`#])${escaped}\\b`).test(scripts);
    assert.ok(wired, `Orphan <${tag} id="${id}"> in index.html is never referenced by any script`);
  }
});

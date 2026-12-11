#!/usr/bin/env node
/**
 * runtime-test.mjs — dubinski RUNTIME audit kalkulatora nad stvarnim dist/ buildom.
 *
 * Pokreće headless Chromium (puppeteer-core + /usr/bin/chromium) nad lokalno posluženim
 * dist/ folderom i izvršava STVARNI JS bundle iz dist/_astro/ nad stvarnim HTML-om.
 *
 * Provjerava:
 *  [A] DOM & bundle audit — svi getElementById/querySelector/data-* selektori iz
 *      Calculator.astro postoje u dist/index.html; script src postoji; bundle se učita bez 404.
 *  [B] 10 korisničkih scenarija (0 console.error, 0 uncaught exception, 0 failed request):
 *      inicijalno stanje, tabovi, kaskadni izbornici, predpopunjeni model, cliff slider,
 *      CA-iznimka / Kina-isključenje, lease proration, trade-in pravilo, provincija+godina,
 *      graf + tablica provincija, sticky bar.
 *
 * Exit 0 samo ako je sve prošlo.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
function findChromium() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/snap/bin/chromium',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}
const CHROMIUM = findChromium();

const results = [];
const errors = [];
function pass(name) { results.push(['PASS', name]); console.log(`  PASS ${name}`); }
function fail(name, detail = '') { results.push(['FAIL', name + (detail ? ` — ${detail}` : '')]); errors.push(name); console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`); }
function assert(cond, name, detail) { cond ? pass(name) : fail(name, detail); }

// ---------------------------------------------------------------- static server
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon' };
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(DIST, p);
      if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('nf'); return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

// ---------------------------------------------------------------- DOM static audit
function domAudit() {
  console.log('\n[A] DOM & bundle audit (selektori izvor ↔ dist/index.html)');
  const astro = fs.readFileSync(path.join(ROOT, 'src/components/Calculator.astro'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const eqHtml = fs.readFileSync(path.join(DIST, 'model/chevrolet/equinox-ev/index.html'), 'utf8');

  const ids = new Set();
  for (const m of astro.matchAll(/\$\('([^']+)'\)/g)) ids.add(m[1]);
  for (const m of astro.matchAll(/getElementById\('([^']+)'\)/g)) ids.add(m[1]);
  for (const m of fs.readFileSync(path.join(ROOT, 'src/components/Header.astro'), 'utf8').matchAll(/getElementById\('([^']+)'\)/g)) ids.add(m[1]);
  let missing = [...ids].filter((id) => !indexHtml.includes(`id="${id}"`));
  assert(missing.length === 0, `svi DOM id-jevi (${ids.size}) postoje u dist/index.html`, `missing: ${missing.join(',')}`);
  missing = [...ids].filter((id) => !eqHtml.includes(`id="${id}"`));
  assert(missing.length === 0, 'isti id-jevi postoje i na stranici modela (equinox-ev)', `missing: ${missing.join(',')}`);

  const dataAttrs = ['data-tl-bar', 'data-tl-value', 'data-prov-row', 'data-f'];
  const missData = dataAttrs.filter((d) => !indexHtml.includes(d));
  assert(missData.length === 0, 'data-* atributi (graf, tablica provincija) prisutni u dist HTML', missData.join(','));

  const privacyHtml = fs.readFileSync(path.join(DIST, 'privacy/index.html'), 'utf8');
  assert(privacyHtml.includes('data-email-b64'), 'privacy: data-email-b64 prisutan');

  // script bundle: postoji li src u HTML i fajl u dist/_astro?
  const srcs = [...indexHtml.matchAll(/<script type="module" src="([^"]+)"/g)].map((m) => m[1]);
  const missSrc = srcs.filter((s) => !fs.existsSync(path.join(DIST, s)));
  assert(srcs.length > 0 && missSrc.length === 0, `svi module script src-ovi postoje u dist/ (${srcs.length} bundleova)`, missSrc.join(','));
  const bundle = fs.readFileSync(path.join(DIST, srcs.find((s) => s.includes('Calculator'))), 'utf8');
  assert(bundle.includes('outTheDoorPrice') || bundle.includes('out-otd'), 'bundle sadrži logiku kalkulatora');
  assert(!/\bimport\s*\(/.test(bundle) && !/^\s*import\s/m.test(bundle), 'bundle je samostalni chunk (bez eksternih importa)');
}

// ---------------------------------------------------------------- helpers za browser
async function openPage(browser, base, urlPath) {
  const page = await browser.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedReqs = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('requestfailed', (req) => failedReqs.push(req.url()));
  page.on('response', (res) => { if (res.status() >= 400) failedReqs.push(`${res.status()} ${res.url()}`); });
  await page.goto(base + urlPath, { waitUntil: 'networkidle0', timeout: 30000 });
  await page.waitForSelector('#out-otd', { timeout: 10000 });
  await new Promise((r) => setTimeout(r, 150)); // pusti bundleu da se inicijalizira
  return { page, consoleErrors, pageErrors, failedReqs };
}

const txt = (page, sel) => page.$eval(sel, (el) => el.textContent.trim());
const hasClass = (page, sel, cls) => page.$eval(sel, (el, c) => el.classList.contains(c), cls);
const setSelect = (page, sel, value) => page.evaluate((s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, sel, value);
const setRadio = (page, name, value) => page.evaluate((n, v) => { const el = document.querySelector(`input[name="${n}"][value="${v}"]`); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); }, name, value);
const setRange = (page, sel, value) => page.evaluate((s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, sel, value);
const setNumber = (page, sel, value) => page.evaluate((s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, sel, value);
const setCheck = (page, sel, val) => page.evaluate((s, v) => { const el = document.querySelector(s); el.checked = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, sel, val);
const money = (s) => Number(s.replace(/[$,]/g, ''));
const moneyFr = (s) => Number(s.replace(/[ $]/g, ''));

// ---------------------------------------------------------------- main
async function main() {
  console.log('EVAP Calculator — RUNTIME audit (headless Chromium nad dist/)');
  if (!fs.existsSync(DIST)) { console.error('dist/ missing — build first'); process.exit(1); }
  domAudit();
  if (!CHROMIUM) {
    console.log('\n  WARN no Chromium/Chrome binary found — runtime browser scenariji PRESKOČENI (staticki DOM audit gore vrijedi)');
    const fails = results.filter(([s]) => s === 'FAIL').length;
    console.log(`\nRUNTIME AUDIT (static only): ${results.length - fails} PASS, ${fails} FAIL`);
    process.exit(fails ? 1 : 0);
  }
  console.log(`  browser: ${CHROMIUM}`);

  const { srv, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  try {
    // ---------- Scenario 1: inicijalno stanje na / ----------
    {
      console.log('\n[B1] Inicijalno stanje na /');
      const { page, consoleErrors, pageErrors, failedReqs } = await openPage(browser, base, '/');
      const otd = await txt(page, '#out-otd');
      const rebate = await txt(page, '#out-rebate');
      const tax = await txt(page, '#out-tax');
      assert(/^\$[\d,]+$/.test(otd) && money(otd) === 50472, 'SSR→klijent OTD iznos valjan', `${otd} (expected $50,472)`);
      assert(rebate === '$5,000', 'EVAP rebate inicijalno $5,000', rebate);
      assert(/^\$[\d,]+$/.test(tax), 'sales tax prikazan', tax);
      const bars = await page.$$eval('[data-tl-bar]', (els) => els.map((e) => e.style.height));
      assert(bars.length === 6 && bars.every((h) => h.endsWith('%')), 'vremenska crta ima 6 stupaca s visinama', JSON.stringify(bars));
      const rows = await page.$$eval('[data-prov-row]', (els) => els.map((e) => e.getAttribute('data-prov-row')));
      assert(rows.length === 13, 'tablica ima 13 provincija/teritorija', String(rows.length));
      const otds = await page.$$eval('[data-f="otd"]', (els) => els.map((e) => e.textContent.trim()));
      assert(otds.every((t) => /^\$[\d,]+$/.test(t) && money(t) > 1000), 'svi OTD iznosi u tablici valjani (bez $0/NaN)');
      const aside = await page.$eval('aside', (el) => el.textContent);
      assert(!/NaN|undefined/.test(aside), 'nema NaN/undefined u rezultatima');
      assert(consoleErrors.length === 0 && pageErrors.length === 0, '0 console.error / 0 uncaught exception', [...consoleErrors, ...pageErrors].join(' | '));
      assert(failedReqs.length === 0, '0 failed/404 requestova (bundle se učitao)', failedReqs.join(','));

      // ---------- Scenario 2: tabovi model ↔ custom ----------
      console.log('\n[B2] Prebacivanje tabova Model ↔ Custom');
      await setRadio(page, 'calc-mode', 'custom');
      assert(await hasClass(page, '#model-fields', 'hidden'), 'model-fields skriven u custom modu');
      assert(!(await hasClass(page, '#custom-fields', 'hidden')), 'custom-fields vidljiv u custom modu');
      const otdBefore = money(await txt(page, '#out-otd'));
      await setNumber(page, '#custom-msrp', '40000');
      await setSelect(page, '#custom-drivetrain', 'PHEV');
      const rebatePhev = await txt(page, '#out-rebate');
      assert(rebatePhev === '$2,500', 'custom PHEV 2027 → $2,500', rebatePhev);
      const otdAfter = money(await txt(page, '#out-otd'));
      assert(otdAfter !== otdBefore && otdAfter > 0, 'OTD se ažurira nakon promjene cijene/pogona', `${otdBefore} → ${otdAfter}`);
      await setRadio(page, 'calc-mode', 'model');
      assert(!(await hasClass(page, '#model-fields', 'hidden')), 'vraćanje na model tab prikazuje model-fields');
      assert(await hasClass(page, '#custom-fields', 'hidden'), 'custom-fields skriven nazad');

      // ---------- Scenario 3: kaskadni izbornici ----------
      console.log('\n[B3] Kaskadni izbornici make → model → trim');
      await setSelect(page, '#calc-model', 'tesla/model-y');
      const trimOpts = await page.$$eval('#calc-trim option', (els) => els.map((e) => e.textContent));
      assert(trimOpts.length === 3 && trimOpts[0].includes('RWD'), 'Model Y puni 3 trima (RWD...)', trimOpts.join('|'));
      assert((await txt(page, '#calc-msrp-ro')) === '$52,995', 'MSRP display = $52,995', await txt(page, '#calc-msrp-ro'));
      const otdY = money(await txt(page, '#out-otd'));
      await setSelect(page, '#calc-trim', '2');
      assert((await txt(page, '#calc-msrp-ro')) === '$69,990', 'trim Performance → MSRP $69,990', await txt(page, '#calc-msrp-ro'));
      assert((await txt(page, '#calc-country-ro')) === 'USA', 'zemlja = USA');
      const otdPerf = money(await txt(page, '#out-otd'));
      assert(otdPerf > otdY, 'OTD raste s skupljim trimom', `${otdY} → ${otdPerf}`);
      await setSelect(page, '#calc-model', 'hyundai/ioniq-5');
      const ioniqTrims = await page.$$eval('#calc-trim option', (els) => els.length);
      assert(ioniqTrims === 3, 'Ioniq 5 puni svoje trimove');

      // ---------- Scenario 5: cliff slider (nastavak na istoj stranici, model mode) ----------
      console.log('\n[B5] Cliff slider $50,000 (Ioniq 5 Preferred: 48,499+2,100=50,599)');
      await setSelect(page, '#calc-model', 'chevrolet/equinox-ev');
      await setSelect(page, '#calc-trim', '0');
      assert((await txt(page, '#out-rebate')) === '$5,000', 'Equinox LT (49,090) → $5,000');
      assert(await hasClass(page, '#cliff-alert', 'hidden'), 'nema cliff alerta ispod praga');
      await setRange(page, '#calc-options', '1000');
      assert((await txt(page, '#out-rebate')) === '$0', 'options $1,000 → FTV $50,090 → rebate $0', await txt(page, '#out-rebate'));
      assert(!(await hasClass(page, '#cliff-alert', 'hidden')), 'cliff alert VIDLJIV nakon prekoračenja');
      const cliffTxt = await txt(page, '#cliff-text');
      assert(cliffTxt.includes('$90') && cliffTxt.includes('$5,000'), 'cliff alert točan iznos ($90, $5,000)', cliffTxt);
      await setRange(page, '#calc-options', '0');
      assert((await txt(page, '#out-rebate')) === '$5,000', 'vraćanje ispod praga → rebate nazad $5,000');
      assert(await hasClass(page, '#cliff-alert', 'hidden'), 'cliff alert skriven nazad');

      // ---------- Scenario 6: CA iznimka + Kina ----------
      console.log('\n[B6] Kanadska iznimka i kinesko isključenje');
      await setSelect(page, '#calc-model', 'dodge/charger-daytona-ev');
      assert((await txt(page, '#out-rebate')) === '$5,000', 'Charger Daytona (57,090 > 50k, CA-built) → $5,000', await txt(page, '#out-rebate'));
      assert(await hasClass(page, '#cliff-alert', 'hidden'), 'nema cliff alerta za kanadski model');
      assert(await hasClass(page, '#out-reason', 'hidden'), 'nema poruke o nepodobnosti');
      await setSelect(page, '#calc-model', 'chrysler/pacifica-phev');
      assert((await txt(page, '#out-rebate')) === '$2,500', 'Pacifica PHEV (CA-built) → $2,500', await txt(page, '#out-rebate'));
      await setSelect(page, '#calc-model', 'byd/atto-3');
      assert((await txt(page, '#out-rebate')) === '$0', 'BYD Atto 3 (Kina, 47,090 < 50k) → $0', await txt(page, '#out-rebate'));
      assert(!(await hasClass(page, '#out-reason', 'hidden')), 'razlog nepodobnosti vidljiv');
      assert(/non-FTA/i.test(await txt(page, '#out-reason')), 'razlog: non-FTA assembly', await txt(page, '#out-reason'));

      // ---------- Scenario 7: lease proration ----------
      console.log('\n[B7] Lease proration 48/36/24');
      await setSelect(page, '#calc-model', 'chevrolet/equinox-ev');
      await setRadio(page, 'calc-purchase', 'lease');
      assert(!(await hasClass(page, '#lease-months-wrap', 'hidden')), 'lease term selektor vidljiv');
      await setSelect(page, '#calc-lease-months', '36');
      assert((await txt(page, '#out-rebate')) === '$3,750', '36 mj → 75% × $5,000 = $3,750', await txt(page, '#out-rebate'));
      await setSelect(page, '#calc-lease-months', '24');
      assert((await txt(page, '#out-rebate')) === '$2,500', '24 mj → 50% = $2,500', await txt(page, '#out-rebate'));
      await setSelect(page, '#calc-lease-months', '48');
      assert((await txt(page, '#out-rebate')) === '$5,000', '48 mj → 100% = $5,000');
      await setRadio(page, 'calc-purchase', 'cash');

      // ---------- Scenario 8: trade-in (porez da, prag ne) ----------
      console.log('\n[B8] Trade-in: porez da, $50k prag ne');
      await setRadio(page, 'calc-mode', 'custom');
      await setNumber(page, '#custom-msrp', '49905'); // +2095 freight = 52,000
      await setSelect(page, '#custom-drivetrain', 'BEV');
      await setSelect(page, '#calc-province', 'ON');
      const taxNoTI = money(await txt(page, '#out-tax'));
      assert(taxNoTI === 6760, 'bez trade-ina: 13% × 52,000 = $6,760', String(taxNoTI));
      assert((await txt(page, '#out-rebate')) === '$0', '52,000 > 50k → rebate $0');
      await setRange(page, '#calc-tradein', '10000');
      const taxTI = money(await txt(page, '#out-tax'));
      assert(taxTI === 5460, 's $10,000 trade-in: 13% × 42,000 = $5,460', String(taxTI));
      assert((await txt(page, '#out-rebate')) === '$0', 'trade-in NE vraća poticaj (prag gleda 52,000)', await txt(page, '#out-rebate'));
      await setRange(page, '#calc-tradein', '0');

      // ---------- Scenario 9: provincija + godina ----------
      console.log('\n[B9] Provincija (ON/AB/BC) i godina (2027/2028/2030)');
      await setRadio(page, 'calc-mode', 'model');
      await setSelect(page, '#calc-model', 'chevrolet/equinox-ev');
      await setSelect(page, '#calc-province', 'AB');
      assert(money(await txt(page, '#out-tax')) === 2455, 'AB: 5% × 49,090 = $2,455', await txt(page, '#out-tax'));
      await setSelect(page, '#calc-province', 'ON');
      assert(money(await txt(page, '#out-tax')) === 6382, 'ON: 13% × 49,090 = $6,382', await txt(page, '#out-tax'));
      // BC luksuzni PST: custom 56,000
      await setRadio(page, 'calc-mode', 'custom');
      await setNumber(page, '#custom-msrp', '53905');
      await setSelect(page, '#calc-province', 'BC');
      assert(money(await txt(page, '#out-tax')) === 7840, 'BC $56,000: 5% GST + 9% PST = $7,840', await txt(page, '#out-tax'));
      // godina
      await setRadio(page, 'calc-mode', 'model');
      await setSelect(page, '#calc-model', 'chevrolet/equinox-ev');
      await setSelect(page, '#calc-province', 'ON');
      await setSelect(page, '#calc-year', '2028');
      assert((await txt(page, '#out-rebate')) === '$3,000', '2028 BEV → $3,000', await txt(page, '#out-rebate'));
      const ring2028 = await page.$eval('[data-tl-bar="2028"]', (el) => el.className.includes('ring-2'));
      assert(ring2028, 'graf: stupac 2028 aktivan (ring)');
      await setSelect(page, '#calc-year', '2030');
      assert((await txt(page, '#out-rebate')) === '$2,000', '2030 BEV → $2,000', await txt(page, '#out-rebate'));
      await setSelect(page, '#calc-year', '2027');

      // ---------- Scenario 10: graf + tablica provincija ----------
      console.log('\n[B10] Dinamički graf i tablica provincija');
      // BEV 2031: base = 2000*0.85 = 1700; visina = (2000-1700)/(5000-1700) = 9.09%
      const h2031befor = parseFloat(await page.$eval('[data-tl-bar="2031"]', (el) => el.style.height));
      assert(Math.abs(h2031befor - 9.09) < 0.2, 'visina stupca 2031 po formuli (donja granica minVal×0.85)', String(h2031befor));
      const labelsBefor = await page.$$eval('[data-tl-value]', (els) => els.map((e) => e.textContent.trim()));
      await setSelect(page, '#calc-model', 'toyota/rav4-phev'); // PHEV
      const labelsAfter = await page.$$eval('[data-tl-value]', (els) => els.map((e) => e.textContent.trim()));
      assert(labelsAfter[0] === '$2,500' && labelsBefor[0] === '$5,000', 'graf labeli BEV→PHEV: $5,000→$2,500', `${labelsBefor[0]}→${labelsAfter[0]}`);
      assert(labelsAfter[5] === '$1,000' && labelsBefor[5] === '$2,000', 'graf labeli 2030–31: $2,000→$1,000', `${labelsBefor[5]}→${labelsAfter[5]}`);
      const h2031after = parseFloat(await page.$eval('[data-tl-bar="2031"]', (el) => el.style.height));
      assert(Math.abs(h2031after - 9.09) < 0.2, 'visina 2031 ostaje po formuli (PHEV skalirano 1:1)', String(h2031after));
      await setSelect(page, '#calc-province', 'AB');
      const firstRow = await page.$eval('[data-prov-row]', (el) => el.getAttribute('data-prov-row'));
      assert(firstRow === 'AB' || firstRow === 'YT', 'tablica provincija re-sortirana: najjeftinija prva (AB/YT)', firstRow);
      const allOtd = await page.$$eval('[data-f="otd"]', (els) => els.map((e) => e.textContent.trim()));
      assert(allOtd.length === 13 && allOtd.every((t) => /^\$[\d,]+$/.test(t)), 'svih 13 OTD ažurirano nakon promjene');

      // ---------- sticky bar ----------
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await new Promise((r) => setTimeout(r, 400));
      assert(!(await hasClass(page, '#sticky-bar', 'translate-y-full')), 'sticky bottom bar vidljiv nakon scrolla');
      const stickyOtd = await txt(page, '#sticky-otd');
      assert(/^\$[\d,]+$/.test(stickyOtd), 'sticky bar OTD valjan', stickyOtd);

      assert(consoleErrors.length === 0 && pageErrors.length === 0, '[/] 0 console.error / 0 uncaught exception', [...consoleErrors, ...pageErrors].join(' | '));
      assert(failedReqs.length === 0, '[/] 0 failed requestova', failedReqs.join(','));
      await page.close();
    }

    // ---------- Scenario 4: predpopunjena stranica modela ----------
    {
      console.log('\n[B4] Predpopunjena stranica /model/hyundai/ioniq-5/');
      const { page, consoleErrors, pageErrors, failedReqs } = await openPage(browser, base, '/model/hyundai/ioniq-5/');
      const modelVal = await page.$eval('#calc-model', (el) => el.value);
      assert(modelVal === 'hyundai/ioniq-5', 'kalkulator predodabran na Hyundai Ioniq 5', modelVal);
      assert((await txt(page, '#out-rebate')) === '$0', 'Ioniq 5 Preferred (50,599) → rebate $0', await txt(page, '#out-rebate'));
      assert(!(await hasClass(page, '#cliff-alert', 'hidden')), 'cliff alert vidljiv ($599)');
      assert((await txt(page, '#cliff-text')).includes('$599'), 'cliff točan: $599', await txt(page, '#cliff-text'));
      await setSelect(page, '#calc-trim', '1'); // Preferred Long Range
      assert((await txt(page, '#calc-msrp-ro')) === '$55,999', 'promjena trima radi na model page');
      await setSelect(page, '#calc-province', 'QC');
      assert(money(await txt(page, '#out-tax')) > 0, 'promjena provincije na QC radi');
      await setSelect(page, '#calc-model', 'kia/ev6');
      assert((await txt(page, '#calc-msrp-ro')) === '$49,995', 'prebacivanje na drugi model radi bez pucanja');
      assert(consoleErrors.length === 0 && pageErrors.length === 0, '[ioniq-5] 0 console.error / 0 uncaught exception', [...consoleErrors, ...pageErrors].join(' | '));
      assert(failedReqs.length === 0, '[ioniq-5] 0 failed requestova', failedReqs.join(','));
      await page.close();
    }
    // ---------- FR scenarios ----------
    {
      console.log('\n[FR1] /fr/ — zadana provincija QC, format « 5 000 $", tabovi, kaskada, FR cliff');
      const { page, consoleErrors, pageErrors, failedReqs } = await openPage(browser, base, '/fr/');
      const htmlLang = await page.$eval('html', (el) => el.getAttribute('lang'));
      assert(htmlLang === 'fr-CA', '<html lang="fr-CA"> na /fr/', String(htmlLang));
      const hreflangs = await page.$$eval('link[rel="alternate"]', (els) => els.map((e) => `${e.getAttribute('hreflang')}=${e.getAttribute('href')}`));
      assert(hreflangs.some((h) => h.startsWith('en-CA=https://evapcalculator.com/')) && hreflangs.some((h) => h.startsWith('fr-CA=https://evapcalculator.com/fr/')) && hreflangs.some((h) => h.startsWith('x-default=')), 'hreflang en-CA/fr-CA/x-default prisutni', hreflangs.join(' '));
      assert((await page.$eval('#calc-province', (el) => el.value)) === 'QC', 'zadana provincija na /fr/ je QC (Québec)', await page.$eval('#calc-province', (el) => el.value));
      const otd = await txt(page, '#out-otd');
      assert(/^\d{1,3}( \d{3})* \$$/.test(otd), 'OTD FR format (razmak prije $)', otd);
      assert(otd === '51 441 $', 'OTD Québec 2027 točan: 51 441 $', otd);
      assert((await txt(page, '#out-rebate')) === '5 000 $', 'rabais VZE: 5 000 $', await txt(page, '#out-rebate'));
      const tblText = await page.$eval('#province-tbody', (el) => el.textContent);
      assert(tblText.includes('Québec') && tblText.includes('Colombie-Britannique'), 'tablica 13 provincija na francuskom');
      // tabovi model ↔ custom
      await setRadio(page, 'calc-mode', 'custom');
      assert(await hasClass(page, '#model-fields', 'hidden'), 'FR: model-fields skriven u custom modu');
      await setNumber(page, '#custom-msrp', '40000');
      await setSelect(page, '#custom-drivetrain', 'PHEV');
      assert((await txt(page, '#out-rebate')) === '2 500 $', 'FR custom VHR 2027 → 2 500 $', await txt(page, '#out-rebate'));
      // kaskada
      await setRadio(page, 'calc-mode', 'model');
      await setSelect(page, '#calc-model', 'tesla/model-y');
      assert((await txt(page, '#calc-msrp-ro')) === '52 995 $', 'FR kaskada: Model Y PDSF 52 995 $', await txt(page, '#calc-msrp-ro'));
      // cliff slider FR
      await setSelect(page, '#calc-model', 'chevrolet/equinox-ev');
      await setRange(page, '#calc-options', '1000');
      assert((await txt(page, '#out-rebate')) === '0 $', 'FR cliff: +1 000 $ opcija → rabais 0 $', await txt(page, '#out-rebate'));
      const cliff = await txt(page, '#cliff-text');
      assert(cliff.includes('Dépasse le plafond de 50 000 $ de 90 $') && cliff.includes('5 000 $'), 'FR Cliff Alert poruka s iznosom', cliff);
      await setRange(page, '#calc-options', '0');
      assert((await txt(page, '#out-rebate')) === '5 000 $', 'FR: vraćanje ispod praga → 5 000 $');
      assert(consoleErrors.length === 0 && pageErrors.length === 0, '[/fr/] 0 console.error / 0 uncaught exception', [...consoleErrors, ...pageErrors].join(' | '));
      assert(failedReqs.length === 0, '[/fr/] 0 failed requestova', failedReqs.join(','));
      await page.close();
    }

    {
      console.log('\n[FR2] /fr/model/hyundai/ioniq-5/ — predpopunjeno FR stanje + FR cliff + Kina');
      const { page, consoleErrors, pageErrors, failedReqs } = await openPage(browser, base, '/fr/model/hyundai/ioniq-5/');
      assert((await page.$eval('#calc-model', (el) => el.value)) === 'hyundai/ioniq-5', 'FR model page: predodabran Hyundai Ioniq 5');
      assert((await txt(page, '#out-rebate')) === '0 $', 'FR Ioniq 5 Preferred (50 599 $) → 0 $', await txt(page, '#out-rebate'));
      const cliff = await txt(page, '#cliff-text');
      assert(cliff.includes('599 $'), 'FR cliff točan iznos: 599 $', cliff);
      await setSelect(page, '#calc-province', 'ON');
      assert(moneyFr(await txt(page, '#out-tax')) === 6578, 'FR promjena provincije na ON: TVH 13 % × 50 599 = 6 578 $', await txt(page, '#out-tax'));
      await setSelect(page, '#calc-model', 'byd/atto-3');
      const reason = await txt(page, '#out-reason');
      assert(/non visé par un ALE/i.test(reason), 'FR razlog nepodobnosti za Kinu', reason);
      assert(consoleErrors.length === 0 && pageErrors.length === 0, '[/fr/model] 0 console.error / 0 uncaught exception', [...consoleErrors, ...pageErrors].join(' | '));
      assert(failedReqs.length === 0, '[/fr/model] 0 failed requestova', failedReqs.join(','));
      await page.close();
    }
  } finally {
    await browser.close();
    srv.close();
  }

  const fails = results.filter(([s]) => s === 'FAIL').length;
  console.log('\n========================================');
  console.log(`RUNTIME AUDIT: ${results.length - fails} PASS, ${fails} FAIL`);
  if (fails) { for (const [, n] of results.filter(([s]) => s === 'FAIL')) console.log('  FAIL ' + n); }
  console.log('========================================');
  process.exit(fails ? 1 : 0);
}

main().catch((e) => { console.error('RUNTIME AUDIT CRASH:', e); process.exit(1); });

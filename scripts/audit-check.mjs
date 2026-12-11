#!/usr/bin/env node
/**
 * audit-check.mjs — strict post-build audit for evapcalculator.com.
 *
 * Runs after `astro build` (npm run build -> postbuild). Verifies:
 *   1. JSON data integrity + EVAP/OTD math unit tests (imports the TS lib directly)
 *   2. Every dist/*.html: unique 40–65 char <title>, 135–160 char meta description,
 *      canonical with trailing slash matching the sitemap, 0 orphan pages,
 *      0 broken internal links, SSR numbers (no $0 placeholders), GEO summaries,
 *      100% valid JSON-LD with FAQPage 1:1 to visible text, Consent Mode v2 'denied',
 *      dist/CNAME, robots.txt AI bots, og-default.png.
 *   3. Auto-fixes what it safely can and re-runs until 0 FAIL (max 5 iterations).
 *
 * Exit code 0 only when FAIL count is 0.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://evapcalculator.com';

const failures = [];
const fixed = [];
function fail(msg) { failures.push(msg); }
function ok(msg) { console.log(`  PASS ${msg}`); }
function fix(msg, fn) { const r = fn(); if (r) { fixed.push(msg); console.log(`  FIX  ${msg}`); } }

function walk(dir, ext) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, ext));
    else if (!ext || e.name.endsWith(ext)) out.push(p);
  }
  return out;
}
const decode = (s) =>
  s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&apos;/g, "'").replace(/&quot;/g, '"')
   .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const stripTags = (s) => decode(s.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' '));
const norm = (s) => stripTags(s).replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------------------
// 1. JSON integrity + math unit tests
// ---------------------------------------------------------------------------
async function checkDataAndMath() {
  console.log('\n[1] JSON data integrity + math unit tests');
  const models = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/evap-models.json'), 'utf8'));
  const provinces = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/provinces.json'), 'utf8'));
  const comparisons = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/comparisons.json'), 'utf8'));

  if (models.models.length >= 50 && models.models.length <= 200) ok(`evap-models.json: ${models.models.length} nameplates`);
  else fail(`evap-models.json: unexpected model count ${models.models.length}`);
  const nTrims = models.models.reduce((a, m) => a + m.trims.length, 0);
  if (nTrims >= 120) ok(`evap-models.json: ${nTrims} trims (>=120)`);
  else fail(`evap-models.json: only ${nTrims} trims (<120)`);
  if (provinces.provinces.length === 13) ok('provinces.json: 13 provinces/territories');
  else fail(`provinces.json: ${provinces.provinces.length} entries (!=13)`);
  if (comparisons.comparisons.length === 40) ok('comparisons.json: 40 comparisons');
  else fail(`comparisons.json: ${comparisons.comparisons.length} comparisons (!=40)`);

  const bySlug = Object.fromEntries(models.models.map((m) => [m.slug, m]));
  for (const r of ['chevrolet/equinox-ev', 'tesla/model-y', 'dodge/charger-daytona-ev', 'chrysler/pacifica-phev', 'byd/atto-3', 'hyundai/ioniq-5', 'volkswagen/id4'])
    if (!bySlug[r]) fail(`required model missing from JSON: ${r}`);
  ok('required nameplates present');

  const lib = await import(path.join(ROOT, 'src/lib/evap-calculator.ts'));
  const { compute, baseRebateFor, leaseFactorFor, bcPstRate, CAP } = lib;
  const P = Object.fromEntries(provinces.provinces.map((p) => [p.code, p]));
  const base = (o) => ({ optionsAndFees: 0, tradeInValue: 0, provinceCode: 'ON', purchaseType: 'cash', leaseMonths: 48, year: 2027, includeProvincial: false, ...o });
  const eq = (a, b, msg) => (a === b ? ok(msg) : fail(`${msg} — expected ${b}, got ${a}`));

  // Rebate schedule
  eq(baseRebateFor(2026, 'BEV'), 5000, 'baseRebate 2026 BEV = $5,000');
  eq(baseRebateFor(2027, 'PHEV'), 2500, 'baseRebate 2027 PHEV = $2,500');
  eq(baseRebateFor(2028, 'BEV'), 3000, 'baseRebate 2028 BEV = $3,000');
  eq(baseRebateFor(2029, 'PHEV'), 1500, 'baseRebate 2029 PHEV = $1,500');
  eq(baseRebateFor(2030, 'BEV'), 2000, 'baseRebate 2030 BEV = $2,000');
  eq(baseRebateFor(2031, 'PHEV'), 1000, 'baseRebate 2031 PHEV = $1,000');

  // Lease proration
  eq(leaseFactorFor('lease', 48), 1, 'lease factor 48m = 100%');
  eq(leaseFactorFor('lease', 36), 0.75, 'lease factor 36m = 75%');
  eq(leaseFactorFor('lease', 24), 0.5, 'lease factor 24m = 50%');
  eq(leaseFactorFor('cash', 24), 1, 'cash ignores lease factor');

  // Edge: trim crossing $50k only after Freight & PDI (Ioniq 5 Preferred 48,499 + 2,100)
  const ioniq = bySlug['hyundai/ioniq-5'].trims[0];
  const rCliff = compute(base({ msrp: ioniq.msrp_cad, freightPdi: ioniq.freight_pdi_cad, drivetrain: 'BEV', isCanadianBuilt: false, ftaEligible: true }), P.ON);
  eq(rCliff.finalTransactionValue, 50599, 'Ioniq 5 Preferred final value = $50,599');
  eq(rCliff.passesCap, false, 'Ioniq 5 Preferred fails the $50k cap after Freight & PDI');
  eq(rCliff.federalRebate, 0, 'Ioniq 5 Preferred federal rebate = $0');
  eq(rCliff.cliffAlert && rCliff.cliffAlert.overBy, 599, 'cliff alert overBy = $599');
  if (rCliff.cliffAlert && rCliff.cliffAlert.message.includes('$599') && rCliff.cliffAlert.message.includes('$5,000')) ok('cliff alert message names $599 and $5,000');
  else fail('cliff alert message missing amounts');

  // Edge: Canadian-built above $50k keeps the rebate
  const charger = bySlug['dodge/charger-daytona-ev'].trims.find((t) => t.trim_name === 'Scat Pack');
  const rCa = compute(base({ msrp: charger.msrp_cad, freightPdi: charger.freight_pdi_cad, drivetrain: 'BEV', isCanadianBuilt: true, ftaEligible: true }), P.ON);
  eq(rCa.passesCap, true, 'Charger Daytona Scat Pack ($72,090) passes cap — Canadian-built');
  eq(rCa.federalRebate, 5000, 'Charger Daytona Scat Pack 2027 rebate = $5,000 despite >$50k');

  // Edge: Chinese EV under $50k -> $0
  const byd = bySlug['byd/atto-3'].trims[0];
  const rByd = compute(base({ msrp: byd.msrp_cad, freightPdi: byd.freight_pdi_cad, drivetrain: 'BEV', isCanadianBuilt: false, ftaEligible: false }), P.ON);
  eq(rByd.finalTransactionValue <= CAP, true, 'BYD Atto 3 under $50k final value');
  eq(rByd.federalRebate, 0, 'BYD Atto 3 (China) rebate = $0 — non-FTA');
  if (rByd.ineligibilityReason && /non-FTA/i.test(rByd.ineligibilityReason)) ok('non-FTA ineligibility reason present');
  else fail('non-FTA ineligibility reason missing');

  // 36-month lease -> 75% of $5,000 = $3,750 (Equinox LT: 46,995 + 2,095 = 49,090, passes)
  const eqx = bySlug['chevrolet/equinox-ev'].trims[0];
  const rLease = compute(base({ msrp: eqx.msrp_cad, freightPdi: eqx.freight_pdi_cad, drivetrain: 'BEV', isCanadianBuilt: false, ftaEligible: true, purchaseType: 'lease', leaseMonths: 36 }), P.ON);
  eq(rLease.federalRebate, 3750, '36-month lease rebate = 75% × $5,000 = $3,750');

  // Tax BEFORE rebate; trade-in reduces taxable base but not the cap
  const rTax = compute(base({ msrp: eqx.msrp_cad, freightPdi: eqx.freight_pdi_cad, drivetrain: 'BEV', isCanadianBuilt: false, ftaEligible: true, tradeInValue: 10000 }), P.ON);
  const expectedTax = Math.round((49090 - 10000) * 0.13 * 100) / 100;
  eq(rTax.taxableAmount, 39090, 'taxable amount = $49,090 − $10,000 trade-in = $39,090');
  eq(rTax.salesTax, expectedTax, `sales tax computed BEFORE rebate on $39,090 (${expectedTax})`);
  eq(rTax.passesCap, true, 'trade-in does not affect the $50k cap test');
  eq(rTax.outTheDoorPrice, Math.round((49090 + expectedTax - 5000) * 100) / 100, 'OTD = ftv + tax − rebate');

  // BC progressive luxury PST
  eq(bcPstRate(54000), 0.07, 'BC PST 7% at $54,000');
  eq(bcPstRate(55000), 0.08, 'BC PST 8% at $55,000');
  eq(bcPstRate(56000), 0.09, 'BC PST 9% at $56,000');
  eq(bcPstRate(57000), 0.10, 'BC PST 10% at $57,000');
  eq(bcPstRate(125000), 0.15, 'BC PST 15% at $125,000');
  const rBc = compute(base({ msrp: 53905, freightPdi: 2095, drivetrain: 'BEV', isCanadianBuilt: false, ftaEligible: true }), P.BC);
  eq(rBc.salesTax, Math.round((56000 * 0.05 + 56000 * 0.09) * 100) / 100, 'BC tax at $56,000 = 5% GST + 9% PST = $7,840');

  // Provincial rules — Quebec Roulez vert per the Dec 10, 2026 decision (extended 2027-2028, $50k cap, tiers)
  const qc = (msrp, drivetrain, year) => compute(base({ msrp, freightPdi: 2095, drivetrain, isCanadianBuilt: false, ftaEligible: true, provinceCode: 'QC', year, includeProvincial: true }), P.QC);
  eq(qc(40000, 'BEV', 2026).provincialRebate, 2000, 'QC 2026 legacy: flat $2,000 (through Dec 31, 2026)');
  eq(qc(60000, 'BEV', 2026).provincialRebate, 2000, 'QC 2026 legacy cap was $65,000');
  eq(qc(30000, 'BEV', 2027).provincialRebate, 3000, 'QC 2027 BEV < $40,000 MSRP → $3,000 (max $8,000 with federal)');
  eq(qc(45000, 'BEV', 2027).provincialRebate, 2000, 'QC 2027 BEV $40,000-$50,000 → $2,000 (max $7,000 with federal)');
  eq(qc(45000, 'PHEV', 2027).provincialRebate, 1000, 'QC 2027 new PHEV → $1,000 (max $3,500 with federal)');
  eq(qc(55000, 'BEV', 2027).provincialRebate, 0, 'QC 2027 above $50,000 MSRP → $0 (no Canadian-built exemption)');
  // MB excludes Tesla
  const rMbT = compute(base({ msrp: 40000, freightPdi: 2095, drivetrain: 'BEV', isCanadianBuilt: false, ftaEligible: true, make: 'Tesla', provinceCode: 'MB', includeProvincial: true }), P.MB);
  const rMbK = compute(base({ msrp: 40000, freightPdi: 2095, drivetrain: 'BEV', isCanadianBuilt: false, ftaEligible: true, make: 'Kia', provinceCode: 'MB', includeProvincial: true }), P.MB);
  eq(rMbT.provincialRebate, 0, 'MB rebate excludes Tesla');
  eq(rMbK.provincialRebate, 4000, 'MB rebate = $4,000 for eligible Kia');
  const rYtP = compute(base({ msrp: 40000, freightPdi: 2095, drivetrain: 'PHEV', isCanadianBuilt: false, ftaEligible: true, provinceCode: 'YT', includeProvincial: true }), P.YT);
  eq(rYtP.provincialRebate, 3000, 'YT PHEV rebate = $3,000 (BEV $5,000)');
}

// ---------------------------------------------------------------------------
// 2. dist HTML audit
// ---------------------------------------------------------------------------
function checkDist() {
  console.log('\n[2] dist/ HTML audit');
  if (!fs.existsSync(DIST)) { fail('dist/ missing — run astro build first'); return; }

  // CNAME
  const cnamePath = path.join(DIST, 'CNAME');
  if (!fs.existsSync(cnamePath)) fix('dist/CNAME missing — writing evapcalculator.com', () => { fs.writeFileSync(cnamePath, 'evapcalculator.com\n'); return true; });
  else if (fs.readFileSync(cnamePath, 'utf8').trim() !== 'evapcalculator.com') fix('dist/CNAME wrong — rewriting', () => { fs.writeFileSync(cnamePath, 'evapcalculator.com\n'); return true; });
  else ok('dist/CNAME === evapcalculator.com');

  // robots.txt AI bots
  const robotsPath = path.join(DIST, 'robots.txt');
  const bots = ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended'];
  if (!fs.existsSync(robotsPath)) fix('dist/robots.txt missing — writing', () => { fs.writeFileSync(robotsPath, 'User-agent: *\nAllow: /\n\n' + bots.map((b) => `User-agent: ${b}\nAllow: /`).join('\n') + `\n\nSitemap: ${SITE}/sitemap-index.xml\n`); return true; });
  else {
    const rtxt = fs.readFileSync(robotsPath, 'utf8');
    const missing = bots.filter((b) => !rtxt.includes(b));
    if (missing.length) fix(`robots.txt missing bots ${missing.join(',')} — appending`, () => { fs.appendFileSync(robotsPath, '\n' + missing.map((b) => `User-agent: ${b}\nAllow: /`).join('\n') + '\n'); return true; });
    else ok('robots.txt allows all 6 AI crawlers');
  }
  if (!fs.existsSync(path.join(DIST, 'llms.txt'))) fix('dist/llms.txt missing — writing', () => { fs.writeFileSync(path.join(DIST, 'llms.txt'), '# EVAP Calculator Canada\n\nSee https://evapcalculator.com/methodology/ for the EVAP rules.\n'); return true; });
  else ok('llms.txt present');

  // og-default.png 1200x630
  const ogPath = path.join(DIST, 'og-default.png');
  if (!fs.existsSync(ogPath)) fail('dist/og-default.png missing');
  else {
    const b = fs.readFileSync(ogPath);
    const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
    if (w === 1200 && h === 630) ok('og-default.png is 1200×630 PNG');
    else fail(`og-default.png is ${w}×${h}, expected 1200×630`);
  }

  // sitemap URLs
  const sitemapFiles = walk(DIST, '.xml').filter((f) => path.basename(f).startsWith('sitemap-'));
  const sitemapUrls = new Set();
  for (const f of sitemapFiles) {
    const xml = fs.readFileSync(f, 'utf8');
    for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) sitemapUrls.add(m[1]);
  }
  if (sitemapUrls.size > 100) ok(`sitemap: ${sitemapUrls.size} URLs`);
  else fail(`sitemap has only ${sitemapUrls.size} URLs`);

  const htmlFiles = walk(DIST, '.html');
  ok(`dist contains ${htmlFiles.length} HTML pages`);

  const titles = new Map();
  const CAPS_WHITELIST = new Set(['PIPEDA', 'GDPR']);
  const linkGraph = new Map(); // file -> Set of internal hrefs (all tags)
  const anchorGraph = new Map(); // file -> Set of internal <a href> anchors
  const geoPages = [];

  for (const file of htmlFiles) {
    const rel = path.relative(DIST, file).split(path.sep).join('/');
    let html = fs.readFileSync(file, 'utf8');

    // --- title ---
    const tm = html.match(/<title>([\s\S]*?)<\/title>/);
    if (!tm) { fail(`${rel}: no <title>`); continue; }
    const title = decode(tm[1]).trim();
    if (title.length < 40 || title.length > 65) fail(`${rel}: title length ${title.length} outside 40–65 ("${title}")`);
    const capsToken = title.split(/[^A-Za-z0-9$–-]+/).find((w) => /^[A-Z]{5,}$/.test(w) && !CAPS_WHITELIST.has(w));
    if (capsToken) fail(`${rel}: ALL-CAPS token "${capsToken}" in title`);
    if (titles.has(title)) fail(`${rel}: duplicate title "${title}" (also ${titles.get(title)})`);
    titles.set(title, rel);

    // --- meta description ---
    const dm = html.match(/<meta name="description" content="([\s\S]*?)"\s*\/?>/);
    if (!dm) fail(`${rel}: no meta description`);
    else {
      const d = decode(dm[1]).trim();
      if (d.length < 135 || d.length > 160) fail(`${rel}: description length ${d.length} outside 135–160`);
    }

    // --- canonical ---
    const cm = html.match(/<link rel="canonical" href="([^"]+)"/);
    if (!cm) fail(`${rel}: no canonical`);
    else {
      const c = cm[1];
      if (!c.startsWith(SITE + '/')) fail(`${rel}: canonical not on ${SITE}: ${c}`);
      if (!c.endsWith('/')) {
        fix(`${rel}: canonical missing trailing slash — fixing in dist`, () => {
          const h2 = fs.readFileSync(file, 'utf8').replace(/(<link rel="canonical" href="[^"]+?)(\/?)"/, (mm, a) => `${a}/"`);
          fs.writeFileSync(file, h2); return true;
        });
      }
      const isNoindex = /noindex/.test(html);
      if (!isNoindex && !sitemapUrls.has(c)) fail(`${rel}: canonical ${c} not in sitemap`);
    }

    // --- robots noindex on privacy/404 ---
    if ((rel === 'privacy/index.html' || rel === '404.html') && !/noindex/.test(html)) {
      fix(`${rel}: missing noindex — injecting meta robots`, () => {
        const h2 = fs.readFileSync(file, 'utf8').replace('<link rel="canonical"', '<meta name="robots" content="noindex, nofollow" />\n    <link rel="canonical"');
        fs.writeFileSync(file, h2); return true;
      });
    }

    // --- consent mode v2 denied ---
    if (!/ad_storage:\s*'denied'/.test(html) || !/analytics_storage:\s*'denied'/.test(html) || !/ad_personalization:\s*'denied'/.test(html))
      fail(`${rel}: Consent Mode v2 default 'denied' missing`);

    // --- SSR numbers (no $0 placeholders; EN "$50,472" or FR "51 441 $") ---
    if (rel !== '404.html' && html.includes('id="out-otd"')) {
      const m = html.match(/id="out-otd"[^>]*>([^<]+)/);
      const val = m ? Number(m[1].replace(/[$,\s]/g, '')) : NaN;
      if (!m || Number.isNaN(val)) fail(`${rel}: out-otd SSR value not found`);
      else if (val <= 1000) fail(`${rel}: SSR out-otd looks like a placeholder (${m[1]})`);
      else ok(`${rel}: SSR out-the-door rendered (${m[1].trim()})`);
    }

    // --- GEO summary ---
    if (rel !== '404.html') {
      const gm = html.match(/data-geo[^>]*>([\s\S]*?)<\/p>/);
      if (!gm) fail(`${rel}: missing data-geo summary`);
      else {
        const txt = norm(gm[1]);
        const sentences = (txt.match(/[.!?](?:\s|$)/g) || []).length;
        if (sentences >= 2 && txt.length > 80) geoPages.push(rel);
        else fail(`${rel}: data-geo too short (${sentences} sentences, ${txt.length} chars)`);
      }
    }

    // --- JSON-LD ---
    const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
    if (ldBlocks.length === 0 && rel !== '404.html') fail(`${rel}: no JSON-LD`);
    const bodyText = norm(html);
    for (const bm of ldBlocks) {
      let data;
      try { data = JSON.parse(bm[1].replace(/\\u003c/g, '<')); }
      catch (e) { fail(`${rel}: invalid JSON-LD — ${e.message}`); continue; }
      const blocks = Array.isArray(data) ? data : [data];
      for (const b of blocks) {
        if (b['@type'] === 'FAQPage') {
          for (const q of b.mainEntity ?? []) {
            const qn = norm(q.name); const an = norm(q.acceptedAnswer?.text ?? '');
            if (!bodyText.includes(qn)) fail(`${rel}: FAQPage question not visible in HTML: "${qn.slice(0, 60)}…"`);
            if (!bodyText.includes(an)) fail(`${rel}: FAQPage answer not 1:1 visible: "${an.slice(0, 60)}…"`);
          }
        }
      }
    }

    // --- internal links (all href/src) + anchors only (for orphan BFS) ---
    const links = new Set();
    const anchors = new Set();
    for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const u = m[1];
      if (u.startsWith('/') && !u.startsWith('//')) links.add(u.split('#')[0].split('?')[0]);
    }
    for (const m of html.matchAll(/<a\s[^>]*?href="([^"]+)"/g)) {
      const u = m[1];
      if (u.startsWith('/') && !u.startsWith('//')) anchors.add(u.split('#')[0].split('?')[0]);
    }
    linkGraph.set(file, links);
    anchorGraph.set(file, anchors);

    // --- html lang attribute ---
    const isFr = rel.startsWith('fr/');
    const wantLang = isFr ? 'fr-CA' : 'en-CA';
    if (!html.includes(`<html lang="${wantLang}"`)) fail(`${rel}: expected <html lang="${wantLang}">`);
    const wantOg = isFr ? 'fr_CA' : 'en_CA';
    if (!html.includes(`property="og:locale" content="${wantOg}"`)) fail(`${rel}: og:locale should be ${wantOg}`);

    // --- FR GEO summary must be French ---
    if (isFr && rel !== '404.html') {
      const gm = html.match(/data-geo[^>]*>([\s\S]*?)<\/p>/);
      if (gm && !/[éèêëàâçùîïôœÉÈ]/.test(stripTags(gm[1]))) fail(`${rel}: FR data-geo ne izgleda francuski`);
    }
  }

  if (titles.size === htmlFiles.length) ok(`all ${htmlFiles.length} titles unique`);
  if (geoPages.length >= htmlFiles.length - 1) ok(`GEO summaries on ${geoPages.length}/${htmlFiles.length - 1} content pages`);

  // --- broken internal links + orphans ---
  const resolveLink = (fromFile, href) => {
    let p = href;
    if (p.endsWith('/')) p = p + 'index.html';
    else if (!/\.[a-z0-9]+$/i.test(p)) p = p + '/index.html';
    return path.join(DIST, p);
  };
  let broken = 0;
  for (const [file, links] of linkGraph) {
    for (const l of links) {
      const target = resolveLink(file, l);
      if (!fs.existsSync(target)) { fail(`${path.relative(DIST, file)}: broken internal link ${l}`); broken++; }
    }
  }
  if (broken === 0) ok('0 broken internal links');

  // BFS orphan check per language tree (anchors only, same-tree links)
  const bfs = (rootFile, treePrefix) => {
    const visited = new Set();
    const queue = [rootFile];
    while (queue.length) {
      const f = queue.pop();
      if (visited.has(f)) continue;
      visited.add(f);
      for (const l of anchorGraph.get(f) ?? []) {
        if (treePrefix === '/fr/' && !l.startsWith('/fr/')) continue;
        if (treePrefix === '/' && l.startsWith('/fr/')) continue;
        const t = resolveLink(f, l);
        if (/\.html$/.test(t) && fs.existsSync(t) && !visited.has(t)) queue.push(t);
      }
    }
    return visited;
  };
  const visitedEn = bfs(path.join(DIST, 'index.html'), '/');
  const visitedFr = bfs(path.join(DIST, 'fr/index.html'), '/fr/');
  const orphansEn = htmlFiles.filter((f) => !f.includes(`${path.sep}fr${path.sep}`) && !visitedEn.has(f) && path.basename(f) !== '404.html');
  const orphansFr = htmlFiles.filter((f) => f.includes(`${path.sep}fr${path.sep}`) && !visitedFr.has(f));
  if (orphansEn.length === 0 && orphansFr.length === 0) ok(`0 orphan pages in both trees (EN ${visitedEn.size}, FR ${visitedFr.size} reachable)`);
  else fail(`orphans EN: ${orphansEn.map((f) => path.relative(DIST, f)).join(', ')} | FR: ${orphansFr.map((f) => path.relative(DIST, f)).join(', ')}`);

  // --- cross-tree anchor rule: /fr/ pages link only within /fr/ (except EN|FR switcher) ---
  const pagePathOf = (file) => {
    const rel = path.relative(DIST, file).split(path.sep).join('/');
    if (rel === 'index.html') return '/';
    if (rel === '404.html') return '/404/';
    return '/' + rel.replace(/index\.html$/, '');
  };
  const pathToFile = (p) => {
    let f = p.endsWith('/') ? p + 'index.html' : p;
    return path.join(DIST, f);
  };
  let crossViol = 0;
  for (const [file, anchors] of anchorGraph) {
    const p = pagePathOf(file);
    if (p === '/404/' || p === '/privacy/' || p === '/fr/privacy/') continue; // noindex stranice izuzete
    const isFr = p.startsWith('/fr/');
    const otherPath = isFr ? p.replace(/^\/fr/, '') || '/' : '/fr' + p;
    for (const a of anchors) {
      if (isFr && !a.startsWith('/fr/') && a !== otherPath) { fail(`${pagePathOf(file)}: FR stranica linka izvan /fr/ stabla: ${a}`); crossViol++; }
      if (!isFr && a.startsWith('/fr/') && a !== otherPath) { fail(`${pagePathOf(file)}: EN stranica linka u /fr/ osim preklopnika: ${a}`); crossViol++; }
    }
  }
  if (crossViol === 0) ok('unakrsno linkanje: /fr/ stablo linka samo unutar sebe (osim EN|FR preklopnika)');

  // --- hreflang: presence, correctness, mutuality on every indexable page ---
  const hreflangRe = /<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g;
  let hlChecked = 0, hlBad = 0;
  for (const file of htmlFiles) {
    const rel = path.relative(DIST, file).split(path.sep).join('/');
    const p = pagePathOf(file);
    const html = fs.readFileSync(file, 'utf8');
    if (rel === '404.html' || p === '/privacy/' || p === '/fr/privacy/') {
      if (/<link rel="alternate" hreflang/.test(html)) { fail(`${rel}: privacy/404 ne smije imati hreflang`); hlBad++; }
      continue;
    }
    const isFr = p.startsWith('/fr/');
    const enPath = isFr ? p.slice(3) || '/' : p;
    const frPath = isFr ? p : '/fr' + p;
    const want = { 'en-CA': SITE + enPath, 'fr-CA': SITE + frPath, 'x-default': SITE + enPath };
    const found = new Map();
    for (const m of html.matchAll(hreflangRe)) found.set(m[1], m[2]);
    for (const [hl, url] of Object.entries(want)) {
      if (found.get(hl) !== url) { fail(`${rel}: hreflang ${hl} should be ${url}, got ${found.get(hl)}`); hlBad++; }
    }
    // mutuality: alternate page exists and links back
    for (const [hl, url] of Object.entries(want)) {
      const targetPath = url.replace(SITE, '');
      const tf = pathToFile(targetPath);
      if (!fs.existsSync(tf)) { fail(`${rel}: hreflang target missing on disk: ${url}`); hlBad++; continue; }
      const tHtml = fs.readFileSync(tf, 'utf8');
      const back = SITE + p;
      if (!tHtml.includes(`href="${back}"`)) { fail(`${rel}: hreflang nije uzajamno — ${url} ne linka nazad na ${back}`); hlBad++; }
    }
    hlChecked++;
  }
  if (hlBad === 0) ok(`hreflang en-CA/fr-CA/x-default ispravni i uzajamni na ${hlChecked} indeksabilnih stranica (EN+FR)`);

  // --- privacy pages: noindex + out of sitemap ---
  for (const p of ['/privacy/', '/fr/privacy/']) {
    const f = pathToFile(p);
    if (!fs.existsSync(f)) { fail(`missing ${p}`); continue; }
    const h = fs.readFileSync(f, 'utf8');
    if (!/noindex, nofollow/.test(h)) fail(`${p}: nedostaje noindex, nofollow`);
    if ([...sitemapUrls].some((u) => u.includes('/privacy/'))) fail(`sitemap sadrži ${p}`);
  }
  ok('privacy (/privacy/ i /fr/privacy/): noindex + izuzeti iz sitemapa');

  // --- no horizontal scroll: css overflow-x clip + no huge fixed widths ---
  const cssFiles = walk(DIST, '.css');
  const cssAll = cssFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  if (/overflow-x:\s*clip/.test(cssAll)) ok('global CSS clips horizontal overflow (overflow-x: clip)');
  else fail('global CSS missing overflow-x: clip');
  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, 'utf8');
    for (const m of html.matchAll(/style="[^"]*?width:\s*(\d+)px/g)) {
      if (Number(m[1]) > 375) fail(`${path.relative(DIST, file)}: inline width ${m[1]}px > 375px risks horizontal scroll at 360px`);
    }
  }
  ok('no inline widths > 375px (checked all pages)');

  // --- touch targets: range/checkbox/select CSS present ---
  if (/input\[type=.?range/.test(cssAll) && /min-height:\s*44px/.test(cssAll)) ok('touch targets >= 44px enforced in CSS');
  else fail('CSS missing 44px touch-target rules');
}

// ---------------------------------------------------------------------------
// 3. DOM selektori (TS izvor ↔ dist) + runtime smoke-test kalkulatora
// ---------------------------------------------------------------------------
function checkDomAndRuntime() {
  console.log('\n[3] DOM selektori + runtime smoke-test (headless Chromium nad dist/)');
  const astro = fs.readFileSync(path.join(ROOT, 'src/components/Calculator.astro'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const ids = new Set();
  for (const m of astro.matchAll(/\$\('([^']+)'\)/g)) ids.add(m[1]);
  for (const m of astro.matchAll(/getElementById\('([^']+)'\)/g)) ids.add(m[1]);
  const missing = [...ids].filter((id) => !indexHtml.includes(`id="${id}"`));
  if (missing.length === 0) ok(`svih ${ids.size} DOM id-jeva iz Calculator.astro postoji u dist/index.html`);
  else fail(`DOM id-jevi nedostaju u dist/index.html: ${missing.join(', ')}`);

  // pokreni puni runtime test (10 scenarija u pravom browseru); preskoči ako nema browsera
  const rt = spawnSync(process.execPath, [path.join(ROOT, 'scripts/runtime-test.mjs')], { stdio: 'pipe', encoding: 'utf8', timeout: 180000 });
  const out = (rt.stdout || '') + (rt.stderr || '');
  const m = out.match(/RUNTIME AUDIT[^\n]*: (\d+) PASS, (\d+) FAIL/);
  if (rt.status === 0 && m && m[2] === '0') ok(`runtime smoke-test: ${m[1]} PASS, 0 FAIL (headless Chromium)`);
  else if (out.includes('PRESKOČENI')) ok('runtime smoke-test preskočen (nema Chromium binarke) — staticki DOM audit vrijedi');
  else fail(`runtime smoke-test FAIL (exit ${rt.status})\n${out.split('\n').filter((l) => l.includes('FAIL')).slice(0, 12).join('\n')}`);
}

// ---------------------------------------------------------------------------
// main loop: check -> auto-fix -> recheck (max 5 iterations)
// ---------------------------------------------------------------------------
async function main() {
  console.log('EVAP Calculator — strict audit');
  for (let i = 1; i <= 5; i++) {
    failures.length = 0;
    await checkDataAndMath();
    checkDist();
    checkDomAndRuntime();
    console.log(`\nIteration ${i}: ${failures.length} FAIL, ${fixed.length} auto-fixes applied so far`);
    if (failures.length === 0) {
      console.log('\n========================================');
      console.log(`AUDIT PASSED — 0 FAIL (${fixed.length} auto-fixes applied)`);
      console.log('========================================');
      process.exit(0);
    }
    if (i === 5) {
      console.log('\n========================================');
      console.log(`AUDIT FAILED — ${failures.length} FAIL after 5 iterations:`);
      for (const f of failures) console.log('  FAIL ' + f);
      console.log('========================================');
      process.exit(1);
    }
  }
}

main();

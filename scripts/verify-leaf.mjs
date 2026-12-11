// Privremena provjera: render službenog lista (leaf-official.svg) vs. header logo
// u Chromiumu i usporedba alpha maski piksela — moraju biti identični (isti path).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const official = fs.readFileSync(path.join(ROOT, 'scripts/leaf-official.svg'), 'utf8');

const page = (inner) => `<!doctype html><html><body style="margin:0">${inner}</body></html>`;
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x').pathname;
  if (u === '/official') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(page(official.replace('width="630" height="655"', 'width="256" height="266"'))); return; }
  if (u === '/header') {
    const html = fs.readFileSync(path.join(ROOT, 'dist/index.html'), 'utf8');
    const m = html.match(/<header[\s\S]*?<\/header>/)[0];
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(page(`<div style="width:40px">${m.match(/<svg[\s\S]*?<\/svg>/)[0].replace('class="h-6 w-6"', 'width="256" height="266"')}</div>`));
    return;
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;

const { default: puppeteer } = await import('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

async function mask(url) {
  const p = await browser.newPage();
  await p.setViewport({ width: 300, height: 300 });
  await p.goto(url, { waitUntil: 'networkidle0' });
  const data = await p.evaluate(() => {
    const svg = document.querySelector('svg');
    const c = document.createElement('canvas');
    c.width = 256; c.height = 266;
    const ctx = c.getContext('2d');
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, 256, 266);
        const d = ctx.getImageData(0, 0, 256, 266).data;
        const mask = [];
        for (let i = 3; i < d.length; i += 4) mask.push(d[i] > 128 ? 1 : 0);
        resolve(mask);
      };
      img.src = 'data:image/svg+xml;base64,' + btoa(new XMLSerializer().serializeToString(svg));
    });
  });
  await p.close();
  return data;
}

const a = await mask(base + '/official');
const b = await mask(base + '/header');
let same = a.length === b.length, diff = 0;
if (same) { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++; }
console.log(`official pixels: ${a.length}, header pixels: ${b.length}, differing: ${diff}`);
console.log(same && diff === 0 ? 'LEAF MATCH: header logo je piksel-identičan službenom listu s kanadske zastave' : 'LEAF MISMATCH');
await browser.close();
srv.close();
process.exit(same && diff === 0 ? 0 : 1);

// Rasterizes public/icons/icon.svg into the PNG sizes the PWA manifest / iOS need,
// plus an Open Graph image. Run: node scripts/gen-icons.mjs
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const out = (f) => new URL(`../public/icons/${f}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, pad] of [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['apple-touch-icon.png', 180, 0],
  ['maskable-512.png', 512, 0.12],
]) {
  await page.setViewportSize({ width: size, height: size });
  const inner = Math.round(size * (1 - pad * 2));
  await page.setContent(
    `<html><body style="margin:0;background:#1b1b2f;display:grid;place-items:center;width:${size}px;height:${size}px">` +
      `<div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`,
  );
  await page.screenshot({ path: out(file), omitBackground: false });
}
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<html><body style="margin:0;width:1200px;height:630px;background:radial-gradient(circle at 30% 40%,#3d405b,#1b1b2f);display:flex;align-items:center;gap:48px;padding:0 80px;box-sizing:border-box;font-family:Arial Black,Arial,sans-serif;color:#fff">
<div style="width:360px;height:360px;flex-shrink:0">${svg.replace('<svg ', '<svg width="360" height="360" ')}</div>
<div><div style="font-size:84px;font-weight:900;line-height:1;color:#ffd60a;text-shadow:0 6px 0 #d1005a">Zombie Rush: 180</div>
<div style="font-size:44px;margin-top:18px">三分鐘殭屍生存戰</div>
<div style="font-size:30px;margin-top:22px;color:#c9c9e0">180 Seconds. Endless Zombies. One Survivor.</div></div></body></html>`);
await page.screenshot({ path: out('og-image.png') });
await browser.close();
console.log('icons generated');

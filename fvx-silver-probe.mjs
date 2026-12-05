// P5-8 修复验证：silver idx12 solo 帧抓取
// 用法: node fvx-silver-probe.mjs
import puppeteer from 'puppeteer';
import { writeFileSync, mkdirSync, existsSync } from 'fs';

const PORT = 5277;
const OUT_DIR = new URL('C:/Users/huanh/AppData/Local/Temp/fvx-p58/', import.meta.url).pathname.replace(/\//g, '\\');
mkdirSync(OUT_DIR, { recursive: true });

const browser = await puppeteer.launch({
  headless: 'new',
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
});

const page = await browser.newPage({ viewport: { width: 1080, height: 1080 } });

// silver preset URL（按 slug 或 presetId）
const url = `http://127.0.0.1:${PORT}/#preset=silver_shootingstar`;
console.log('open:', url);
await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
await page.waitForTimeout(3000);

// 等 canvas 出现 + 粒子开始渲染
await page.waitForSelector('canvas', { timeout: 10000 });
await page.waitForTimeout(2000);

// 渲染 30 帧稳定后截屏
await page.evaluate(() => {
  // 强制渲染
});
await page.waitForTimeout(1000);

// 截 8 帧（每隔 0.625s 一张）
for (let i = 0; i < 8; i++) {
  await page.screenshot({ path: `${OUT_DIR}\\silver-p58-${i}.png`, type: 'png' });
  console.log(`  frame ${i} saved`);
  await page.waitForTimeout(625);
}

await browser.close();
console.log('done');

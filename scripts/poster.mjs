/**
 * Photographs the landing scene for `public/poster*.webp`, the picture shown until the live scene is ready.
 * Run `npm run build && npm run preview` in one terminal and `npm run poster` in another.
 */
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const SHOTS = [
  { file: 'poster.webp', width: 1600, height: 1000 },
  { file: 'poster-portrait.webp', width: 720, height: 1440 },
];
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const { file, width, height } of SHOTS) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto('http://localhost:4173/diffhaven/');
  await page.waitForSelector('[data-scene=ready]');
  await page.evaluate(() => {
    for (const id of ['root', 'labels']) document.getElementById(id).style.display = 'none';
  });
  await page.waitForTimeout(2500);
  const png = (await page.screenshot()).toString('base64');
  const webp = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    canvas.getContext('2d')?.drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.82).split(',')[1];
  }, png);
  await writeFile(new URL(`../public/${file}`, import.meta.url), Buffer.from(webp, 'base64'));
}
await browser.close();

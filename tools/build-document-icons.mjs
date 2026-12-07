#!/usr/bin/env node
/**
 * Builds the icon of a Sketchdraw document (#322): a sheet of paper with a folded corner that carries the
 * mark of the app. The file managers show it for `.sketchdraw` files once the app is installed.
 *
 *   build/document.icns   macOS  – 16 … 1024 px
 *   build/document.ico    Windows – 16 … 256 px
 *
 * The mark is taken from `build/icons/1024x1024.png`, so run `python3 tools/build-app-icons.py` first when the
 * app icon changed, then `node tools/build-document-icons.mjs`, and commit the results. Drawing is done by the
 * Chromium of the UI tests (`npx playwright install chromium`); the icns container is written here, so the
 * script runs on every platform.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../', import.meta.url));
const mark = readFileSync(resolve(root, 'build/icons/1024x1024.png')).toString('base64');

/**
 * macOS: the entries of the container and the size each one holds, the same set as the app icon. The plain 16 and
 * 32 px entries (`icp4`, `icp5`) are left out: macOS does not read PNG data from them and scales the 2x entries down.
 */
const ICNS_ENTRIES = [['ic11', 32], ['ic12', 64], ['ic07', 128], ['ic13', 256], ['ic08', 256], ['ic14', 512], ['ic09', 512], ['ic10', 1024]];
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

/**
 * The drawing on a 1024 grid. The sheet stands on Apple's document proportions (about 4:5) with room for its
 * shadow; the mark is the coloured shape of the app icon without the white tile around it, which a mask fades
 * out, so it sits on the paper instead of in a box.
 */
function drawing(size) {
  // Small sizes get a stronger outline and a larger mark, so the sheet and the mark stay recognisable at 16 px.
  const small = size <= 32;
  const outline = small ? 0.34 : 0.16;
  const markSize = small ? 640 : 560;
  const markTop = small ? 262 : 300;
  return `<!doctype html><html><head><style>
    html, body { margin: 0; background: transparent; }
    svg { display: block; width: ${size}px; height: ${size}px; }
  </style></head><body>
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
    <defs>
      <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f1f2f6"/></linearGradient>
      <linearGradient id="flap" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7f8fb"/><stop offset="1" stop-color="#d9dbe4"/></linearGradient>
      <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#141826" flood-opacity=".26"/></filter>
      <filter id="lift" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="-6" dy="8" stdDeviation="10" flood-color="#141826" flood-opacity=".18"/></filter>
      <radialGradient id="fade"><stop offset=".76" stop-color="#fff"/><stop offset=".9" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <mask id="only-mark"><circle cx="512" cy="512" r="512" fill="url(#fade)"/></mask>
    </defs>
    <!-- The sheet: 664 × 840, the upper right corner folded over. -->
    <path d="M228 92 H656 L844 280 V884 a48 48 0 0 1 -48 48 H228 a48 48 0 0 1 -48 -48 V140 a48 48 0 0 1 48 -48 Z" fill="url(#paper)" stroke="#141826" stroke-opacity="${outline}" stroke-width="${small ? 20 : 6}" filter="url(#shadow)"/>
    <svg x="${512 - markSize / 2}" y="${markTop}" width="${markSize}" height="${markSize}" viewBox="0 0 1024 1024"><image href="data:image/png;base64,${mark}" width="1024" height="1024" mask="url(#only-mark)"/></svg>
    <path d="M656 92 L844 280 H704 a48 48 0 0 1 -48 -48 Z" fill="url(#flap)" stroke="#141826" stroke-opacity="${outline}" stroke-width="${small ? 16 : 5}" stroke-linejoin="round" filter="url(#lift)"/>
  </svg></body></html>`;
}

async function render(browser, size) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(drawing(size));
  await page.waitForFunction(() => { const image = document.querySelector('image'); return image && image.getBBox().width > 0; });
  const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  return png;
}

/** An icns container: a header and one PNG per entry. */
function icns(images) {
  const entries = ICNS_ENTRIES.map(([type, size]) => {
    const png = images.get(size);
    const head = Buffer.alloc(8);
    head.write(type, 0, 'latin1');
    head.writeUInt32BE(png.length + 8, 4);
    return Buffer.concat([head, png]);
  });
  const body = Buffer.concat(entries);
  const head = Buffer.alloc(8);
  head.write('icns', 0, 'latin1');
  head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
}

/** An ico container with PNG entries, as Windows Vista and later read it. */
function ico(images) {
  const head = Buffer.alloc(6 + ICO_SIZES.length * 16);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(ICO_SIZES.length, 4);
  let offset = head.length;
  ICO_SIZES.forEach((size, index) => {
    const png = images.get(size);
    const entry = 6 + index * 16;
    head[entry] = size === 256 ? 0 : size; head[entry + 1] = size === 256 ? 0 : size;
    head.writeUInt16LE(1, entry + 4); head.writeUInt16LE(32, entry + 6);
    head.writeUInt32LE(png.length, entry + 8); head.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...ICO_SIZES.map((size) => images.get(size))]);
}

const browser = await chromium.launch();
try {
  const images = new Map();
  for (const size of new Set([...ICNS_ENTRIES.map(([, size]) => size), ...ICO_SIZES])) images.set(size, await render(browser, size));
  writeFileSync(resolve(root, 'build/document.icns'), icns(images));
  writeFileSync(resolve(root, 'build/document.ico'), ico(images));
  console.log(`Wrote build/document.icns and build/document.ico (${[...images.keys()].sort((a, b) => a - b).join(', ')} px).`);
} finally {
  await browser.close();
}

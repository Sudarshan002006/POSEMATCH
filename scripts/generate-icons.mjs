/**
 * Renders the PoseMatch app icons (PNG) from the same design as public/icon.svg.
 *
 * The PNGs are committed in public/icons/, so you only need to run this after
 * changing the icon design:
 *
 *   node scripts/generate-icons.mjs
 *
 * It uses a local Chrome/Edge in headless mode to rasterise the SVGs at exact
 * pixel sizes (no extra npm packages needed). Set CHROME_PATH to override the
 * browser location.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'icons');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!CHROME) {
  console.error('No Chrome/Edge found. Set CHROME_PATH to your browser executable.');
  process.exit(1);
}

/** The four viewfinder corners + amber dot, drawn around (256, 256). */
const MOTIF = `
  <path d="M112 200v-32c0-30.9 25.1-56 56-56h32M312 112h32c30.9 0 56 25.1 56 56v32M400 312v32c0 30.9-25.1 56-56 56h-32M200 400h-32c-30.9 0-56-25.1-56-56v-32"
        fill="none" stroke="#f5f4f0" stroke-width="36" stroke-linecap="round"/>
  <circle cx="256" cy="256" r="58" fill="#ffb84d"/>`;

/** Rounded dark tile (same as public/icon.svg) — transparent corners. */
const roundedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="116" fill="#0b0b0e"/>${MOTIF}
</svg>`;

/**
 * Full-bleed square (no transparent corners) for maskable icons and iOS.
 * `scale` shrinks the motif so it stays inside the maskable safe zone.
 */
const fullBleedSvg = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#0b0b0e"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${MOTIF}</g>
</svg>`;

const TARGETS = [
  // Any-purpose icons (rounded tile, transparent corners).
  { file: 'icon-192.png', size: 192, svg: roundedSvg, transparent: true },
  { file: 'icon-512.png', size: 512, svg: roundedSvg, transparent: true },
  // Maskable icons (full-bleed square, motif kept inside the 80% safe circle).
  { file: 'icon-maskable-192.png', size: 192, svg: fullBleedSvg(0.8), transparent: false },
  { file: 'icon-maskable-512.png', size: 512, svg: fullBleedSvg(0.8), transparent: false },
  // iOS home-screen icon (180×180, full-bleed; iOS applies its own rounding).
  { file: 'apple-touch-icon.png', size: 180, svg: fullBleedSvg(0.88), transparent: false },
];

fs.mkdirSync(OUT_DIR, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-icons-'));
const PORT = 9371;
const chrome = spawn(CHROME, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  'about:blank',
], { stdio: 'ignore' });

let ws;
try {
  let page;
  for (let i = 0; i < 80 && !page; i++) {
    try {
      page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page');
    } catch {}
    if (!page) await sleep(150);
  }
  if (!page) throw new Error('Chrome debug endpoint never came up');

  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  };
  const send = (method, params = {}) => {
    const current = ++id;
    ws.send(JSON.stringify({ id: current, method, params }));
    return new Promise((resolve, reject) => {
      pending.set(current, (message) => (message.error ? reject(new Error(`${method}: ${message.error.message}`)) : resolve(message.result)));
    });
  };

  await send('Page.enable');

  for (const target of TARGETS) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: target.size,
      height: target.size,
      deviceScaleFactor: 1,
      mobile: false,
    });
    // The SVG's own width/height (512) is overridden so it fills exactly `size` CSS pixels.
    const html = `<!doctype html><html><head><style>html,body{margin:0;padding:0;background:transparent}svg{display:block;width:${target.size}px;height:${target.size}px}</style></head><body>${target.svg}</body></html>`;
    await send('Page.navigate', { url: `data:text/html;charset=utf-8,${encodeURIComponent(html)}` });
    await sleep(500);
    const shot = await send('Page.captureScreenshot', {
      format: 'png',
      omitBackground: target.transparent,
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: target.size, height: target.size, scale: 1 },
    });
    const png = Buffer.from(shot.data, 'base64');
    fs.writeFileSync(path.join(OUT_DIR, target.file), png);
    console.log(`wrote public/icons/${target.file}  ${target.size}×${target.size}  ${png.length}B`);
  }
} finally {
  try {
    ws?.close();
  } catch {}
  chrome.kill();
  await sleep(300);
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch {}
}

#!/usr/bin/env node
// Đo nền #180: thời gian từ lúc điều hướng tới lúc bộ lọc, ô tìm và ô chọn mùa của /doi-chuan/ và /doi-khac/ dùng được,
// trên bản build production (`pnpm run build` → `dist/`), dưới throttling mạng và CPU của Chrome DevTools Protocol.
//
//   pnpm run build
//   node scripts/perf/reference-interactivity-baseline.mjs                    # Slow 4G + CPU 4×, 15 lượt mỗi trang, mobile
//   node scripts/perf/reference-interactivity-baseline.mjs --runs 25 --cpu 6 --json /tmp/perf-180.json
//   node scripts/perf/reference-interactivity-baseline.mjs --network none --cpu 1 --device desktop   # không throttling
//
// Script tự phục vụ `dist/` bằng một static server trong tiến trình (không dùng `astro preview`, vốn không nén): file văn bản được
// nén brotli quality 1, mức cho kích thước khớp edge Cloudflare của tqccl.com trong vòng ~5% (xem tài liệu đo nền). Mỗi lượt là một
// browser context mới (cache HTTP lạnh, service worker bị chặn); host ngoài 127.0.0.1 bị chặn như playwright.config.mjs nên chỉ đo
// byte của chính site. Kết quả: bảng markdown ra stdout, `--json` ghi số liệu thô từng lượt.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { extname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { writeFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync, constants as zlibConstants } from 'node:zlib';
import { chromium, devices } from '@playwright/test';

/**
 * Hồ sơ mạng theo preset của Chrome DevTools (Lighthouse mobile): RTT 150 ms × 3,75, băng thông 1,6 Mbps / 750 kbps × 0,9.
 * Throttling của DevTools là theo request (cộng latency, chia băng thông), không phải mô phỏng gói tin.
 */
const NETWORK_PROFILES = Object.freeze({
  'slow-4g': { latency: 562.5, downloadThroughput: (1.6 * 1000 * 1000 / 8) * 0.9, uploadThroughput: (750 * 1000 / 8) * 0.9 },
  'fast-4g': { latency: 165, downloadThroughput: (9 * 1000 * 1000 / 8) * 0.9, uploadThroughput: (1.5 * 1000 * 1000 / 8) * 0.9 },
  none: null,
});
const DEVICES = Object.freeze({ mobile: devices['Pixel 7'], desktop: devices['Desktop Chrome'] });
const PAGE_SECTIONS = Object.freeze({ '/doi-chuan/': 'team-chuan', '/doi-khac/': 'team-khac' });
const REFERENCE_FILES = ['manifest.json', 'seasons.json', 'index.json', 'other-teams.json'];
const BROTLI_QUALITY = 1;
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.xml', '.txt', '.webmanifest']);
const CONTENT_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
});

/**
 * Mốc đo (ms từ `performance.timeOrigin`, tức lúc bắt đầu điều hướng), ghi lần đầu điều kiện đúng:
 * - `prerenderedList`: thẻ đội dựng sẵn đầu tiên đã có trong DOM (HTML đọc được trước boot).
 * - `search`: ô tìm của mục có mặt và không `disabled` (app.js đã thay thanh công cụ khoá bằng bản gắn sự kiện).
 * - `filter`: có chip lọc (`.fchip`) không `disabled` trong sidebar: chip chỉ xuất hiện sau `update()` với dữ liệu thật.
 * - `season`: (chỉ Đội chuẩn) ô chọn mùa không `disabled` và đã có option mùa ngoài "Tất cả".
 * - `more`: nút "Xem thêm" không `disabled` (nếu danh sách dài hơn một lượt).
 * - `boot`: `body[data-boot="ready"]` (cuối `main()` của js/app.js).
 * `interactive` = mốc muộn nhất trong các điều khiển bắt buộc của trang và `boot`.
 */
function instrumentPage() {
  const marks = {};
  const longTasks = [];
  window.__perf180 = { marks, longTasks };
  const section = () => document.body?.dataset.pageSection;
  const inSection = (selector) => document.querySelector(`#section-${section()} ${selector}`);
  const checks = {
    prerenderedList: () => Boolean(inSection('.reference-view [data-reference-key]')),
    search: () => { const node = inSection('.reference-search-input'); return Boolean(node) && !node.disabled; },
    filter: () => Boolean(inSection('aside.reference-filters .fchip:not([disabled])')),
    season: () => { const node = inSection('label.reference-season-field select'); return Boolean(node) && !node.disabled && node.options.length > 1; },
    more: () => Boolean(inSection('.reference-more button:not([disabled])')),
    boot: () => document.body?.dataset.boot === 'ready',
  };
  const pending = new Set(Object.keys(checks));
  const tick = () => {
    const now = performance.now();
    for (const key of pending) if (checks[key]()) { marks[key] = now; pending.delete(key); }
    if (!pending.size) observer.disconnect();
  };
  const observer = new MutationObserver(tick);
  observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'data-boot'] });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) if (entry.name === 'first-contentful-paint') marks.fcp = entry.startTime;
  }).observe({ type: 'paint', buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) longTasks.push([entry.startTime, entry.duration]);
  }).observe({ type: 'longtask', buffered: true });
}

const { values: args } = parseArgs({
  options: {
    dist: { type: 'string', default: 'dist' },
    runs: { type: 'string', default: '15' },
    warmup: { type: 'string', default: '1' },
    cpu: { type: 'string', default: '4' },
    network: { type: 'string', default: 'slow-4g' },
    device: { type: 'string', default: 'mobile' },
    pages: { type: 'string', default: Object.keys(PAGE_SECTIONS).join(',') },
    timeout: { type: 'string', default: '180000' },
    json: { type: 'string' },
  },
});
const runs = positiveInteger(args.runs, 'runs');
const warmup = Number.parseInt(args.warmup, 10);
const cpuRate = Number(args.cpu);
const timeout = positiveInteger(args.timeout, 'timeout');
if (!(cpuRate >= 1)) throw new Error(`--cpu phải ≥ 1: ${args.cpu}`);
if (!Number.isInteger(warmup) || warmup < 0) throw new Error(`--warmup phải là số nguyên ≥ 0: ${args.warmup}`);
if (!(args.network in NETWORK_PROFILES)) throw new Error(`--network: ${Object.keys(NETWORK_PROFILES).join(' | ')}`);
if (!(args.device in DEVICES)) throw new Error(`--device: ${Object.keys(DEVICES).join(' | ')}`);
const pages = args.pages.split(',').map((path) => path.trim()).filter(Boolean);
for (const path of pages) if (!(path in PAGE_SECTIONS)) throw new Error(`Trang không hỗ trợ: ${path}`);

function positiveInteger(value, name) {
  const number = Number.parseInt(value, 10);
  if (!Number.isInteger(number) || number < 1) throw new Error(`--${name} phải là số nguyên ≥ 1: ${value}`);
  return number;
}

const distRoot = resolve(args.dist);
const pin = JSON.parse(await readFile(join(distRoot, 'data/recommended/current.json'), 'utf8').catch(() => {
  throw new Error(`Không thấy ${join(distRoot, 'data/recommended/current.json')}: chạy \`pnpm run build\` trước.`);
}));

/** Static server cho `dist/`: `/x/` → `x/index.html`, nén brotli/gzip theo Accept-Encoding, bản nén nhớ trong RAM. */
function startServer(root) {
  const cache = new Map();
  const resolveFile = async (pathname) => {
    const relative = decodeURIComponent(pathname).replace(/^\/+/, '');
    let file = resolve(root, relative);
    if (file !== root && !file.startsWith(root + sep)) return null;
    const info = await stat(file).catch(() => null);
    if (info?.isDirectory()) file = join(file, 'index.html');
    else if (!info) return null;
    return (await stat(file).catch(() => null))?.isFile() ? file : null;
  };
  const body = async (file, encoding) => {
    const key = `${encoding}:${file}`;
    if (!cache.has(key)) {
      const raw = await readFile(file);
      cache.set(key, encoding === 'br'
        ? brotliCompressSync(raw, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY } })
        : encoding === 'gzip' ? gzipSync(raw) : raw);
    }
    return cache.get(key);
  };
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      let file = await resolveFile(url.pathname);
      let status = 200;
      if (!file) { status = 404; file = await resolveFile('/404.html'); }
      if (!file) { response.writeHead(404).end(); return; }
      const ext = extname(file);
      const accept = String(request.headers['accept-encoding'] || '');
      const encoding = !COMPRESSIBLE.has(ext) ? 'identity' : /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : 'identity';
      const payload = await body(file, encoding);
      response.writeHead(status, {
        'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream',
        'Content-Length': payload.length,
        'Cache-Control': 'public, max-age=0, must-revalidate',
        Vary: 'Accept-Encoding',
        ...(encoding === 'identity' ? {} : { 'Content-Encoding': encoding }),
      });
      response.end(request.method === 'HEAD' ? undefined : payload);
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

async function measureOnce(browser, origin, path) {
  const context = await browser.newContext({ ...DEVICES[args.device], serviceWorkers: 'block' });
  await context.addInitScript(instrumentPage);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  // Cache HTTP của context mới đã lạnh; tắt thêm để không có lượt nào dùng lại byte.
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const profile = NETWORK_PROFILES[args.network];
  if (profile) await cdp.send('Network.emulateNetworkConditions', { offline: false, ...profile });
  if (cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  const urls = new Map();
  const wire = new Map();
  cdp.on('Network.requestWillBeSent', ({ requestId, request }) => urls.set(requestId, request.url));
  cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => wire.set(requestId, encodedDataLength));
  const required = ['search', 'filter', 'boot', ...(PAGE_SECTIONS[path] === 'team-chuan' ? ['season'] : [])];
  try {
    await page.goto(`${origin}${path}`, { waitUntil: 'commit', timeout });
    await page.waitForFunction((keys) => keys.every((key) => key in (window.__perf180?.marks || {})), required, { timeout, polling: 100 });
    const sample = await page.evaluate((files) => {
      const resources = performance.getEntriesByType('resource')
        .filter((entry) => entry.name.includes('/data/recommended/'))
        .map((entry) => ({
          file: files.find((name) => entry.name.endsWith(`/${name}`)) || entry.name,
          start: entry.startTime, responseEnd: entry.responseEnd,
          transferSize: entry.transferSize, encodedBodySize: entry.encodedBodySize, decodedBodySize: entry.decodedBodySize,
        }));
      const [navigation] = performance.getEntriesByType('navigation');
      // Mọi request cùng origin (path không query): dựng chuỗi tải trước `manifest.json` để biết phần nào chặn tương tác.
      const requests = performance.getEntriesByType('resource')
        .filter((entry) => entry.name.startsWith(location.origin))
        .map((entry) => ({
          path: new URL(entry.name).pathname, start: entry.startTime, responseEnd: entry.responseEnd,
          transferSize: entry.transferSize, decodedBodySize: entry.decodedBodySize,
        }));
      return {
        marks: { ...window.__perf180.marks },
        longTasks: window.__perf180.longTasks,
        resources,
        requests,
        navigation: { responseEnd: navigation.responseEnd, domContentLoaded: navigation.domContentLoadedEventEnd },
      };
    }, REFERENCE_FILES);
    if (errors.length) throw new Error(`pageerror: ${errors.join(' | ')}`);
    const interactive = Math.max(...required.map((key) => sample.marks[key]));
    const blocking = sample.longTasks.filter(([start]) => start < interactive);
    const wireBytes = [...wire.entries()].reduce((sum, [id, bytes]) => sum + (urls.get(id)?.startsWith(origin) ? bytes : 0), 0);
    return {
      ...sample,
      interactive,
      longTaskMsBeforeInteractive: blocking.reduce((sum, [, duration]) => sum + duration, 0),
      longTaskCountBeforeInteractive: blocking.length,
      sameOriginWireBytes: wireBytes,
      requestedIndex: sample.resources.some((entry) => entry.file === 'index.json'),
    };
  } finally {
    await context.close();
  }
}

/** Phân vị nearest-rank (p50 = median kiểu nearest-rank khi n lẻ). */
function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
const ms = (value) => (value == null ? '–' : `${Math.round(value).toLocaleString('en-US')}`);
const bytes = (value) => (value == null ? '–' : value.toLocaleString('en-US'));

async function sizeTable() {
  const rows = [];
  for (const name of REFERENCE_FILES) {
    const raw = await readFile(join(distRoot, 'data/recommended', pin.generationId, name));
    rows.push({
      file: name,
      decoded: raw.length,
      br1: brotliCompressSync(raw, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY } }).length,
      gzip9: gzipSync(raw, { level: 9 }).length,
    });
  }
  return rows;
}

function gitCommit() {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return null; }
}

const server = await startServer(distRoot);
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'] });
const chromiumVersion = browser.version();
const results = {};
try {
  for (const path of pages) {
    for (let index = 0; index < warmup; index += 1) await measureOnce(browser, origin, path);
    results[path] = [];
    for (let index = 0; index < runs; index += 1) {
      const sample = await measureOnce(browser, origin, path);
      results[path].push(sample);
      process.stderr.write(`${path} lượt ${index + 1}/${runs}: interactive ${ms(sample.interactive)} ms\n`);
    }
  }
} finally {
  await browser.close();
  server.close();
}

const environment = {
  commit: gitCommit(), generationId: pin.generationId, chromium: chromiumVersion, node: process.version,
  network: args.network, networkProfile: NETWORK_PROFILES[args.network], cpuThrottlingRate: cpuRate, device: args.device,
  runs, warmup, encoding: `br quality ${BROTLI_QUALITY}`, measuredAt: new Date().toISOString(),
};
const sizes = await sizeTable();

const metricRows = [
  ['FCP', (sample) => sample.marks.fcp],
  ['Thẻ dựng sẵn có trong DOM', (sample) => sample.marks.prerenderedList],
  ['HTML responseEnd', (sample) => sample.navigation.responseEnd],
  ['manifest.json xong', (sample) => sample.resources.find((entry) => entry.file === 'manifest.json')?.responseEnd],
  ['seasons.json xong', (sample) => sample.resources.find((entry) => entry.file === 'seasons.json')?.responseEnd],
  ['index.json xong', (sample) => sample.resources.find((entry) => entry.file === 'index.json')?.responseEnd],
  ['other-teams.json xong', (sample) => sample.resources.find((entry) => entry.file === 'other-teams.json')?.responseEnd],
  ['Ô tìm dùng được', (sample) => sample.marks.search],
  ['Ô chọn mùa dùng được', (sample) => sample.marks.season],
  ['Bộ lọc (chip) dùng được', (sample) => sample.marks.filter],
  ['"Xem thêm" dùng được', (sample) => sample.marks.more],
  ['body[data-boot=ready]', (sample) => sample.marks.boot],
  ['**Tương tác đủ (max)**', (sample) => sample.interactive],
  ['Long task trước tương tác (tổng ms)', (sample) => sample.longTaskMsBeforeInteractive],
  ['Khoảng chờ: tương tác − thẻ dựng sẵn', (sample) => sample.interactive - sample.marks.prerenderedList],
];

/**
 * Chuỗi request cùng origin hoàn tất trước lúc tương tác đủ, theo median từng path: request ≥ 10 KB transfer liệt kê riêng, phần
 * còn lại gộp một dòng. Path có `generationId` rút gọn để bảng đọc được.
 */
function requestChainLines(samples) {
  const byPath = new Map();
  for (const sample of samples) {
    for (const request of sample.requests) {
      if (request.responseEnd > sample.interactive) continue;
      const list = byPath.get(request.path) || [];
      list.push(request);
      byPath.set(request.path, list);
    }
  }
  const rows = [...byPath].map(([path, list]) => ({
    path: path.replace(pin.generationId, '<gen>'),
    start: median(list.map((item) => item.start)),
    responseEnd: median(list.map((item) => item.responseEnd)),
    transferSize: median(list.map((item) => item.transferSize)),
    decodedBodySize: median(list.map((item) => item.decodedBodySize)),
  })).sort((a, b) => a.start - b.start);
  const large = rows.filter((row) => row.transferSize >= 10_000);
  const small = rows.filter((row) => row.transferSize < 10_000);
  return [
    'Request cùng origin xong trước lúc tương tác đủ (median theo path, ≥ 10 KB transfer):', '',
    '| Path | bắt đầu (ms) | xong (ms) | transfer (B) | decoded (B) |', '|---|---:|---:|---:|---:|',
    ...large.map((row) => `| \`${row.path}\` | ${ms(row.start)} | ${ms(row.responseEnd)} | ${bytes(row.transferSize)} | ${bytes(row.decodedBodySize)} |`),
    `| ${small.length} request nhỏ hơn (gộp) | ${ms(Math.min(...small.map((row) => row.start)))} | ${ms(Math.max(...small.map((row) => row.responseEnd)))} | `
      + `${bytes(small.reduce((sum, row) => sum + row.transferSize, 0))} | ${bytes(small.reduce((sum, row) => sum + row.decodedBodySize, 0))} |`,
  ];
}

const lines = [];
lines.push(`Môi trường: commit \`${environment.commit}\`, generation \`${pin.generationId.slice(0, 12)}…\`, Chromium ${environment.chromium}, `
  + `mạng ${args.network}${environment.networkProfile ? ` (latency ${environment.networkProfile.latency} ms, ↓ ${bytes(environment.networkProfile.downloadThroughput)} B/s, ↑ ${bytes(environment.networkProfile.uploadThroughput)} B/s)` : ''}, `
  + `CPU ${cpuRate}×, thiết bị ${args.device}, ${runs} lượt/trang (+${warmup} lượt khởi động bỏ đi), nén ${environment.encoding}.`);
for (const path of pages) {
  const samples = results[path];
  lines.push('', `### ${path} (ms từ lúc bắt đầu điều hướng, n=${samples.length})`, '', '| Mốc | median | p95 | min | max |', '|---|---:|---:|---:|---:|');
  for (const [label, read] of metricRows) {
    const values = samples.map(read).filter((value) => Number.isFinite(value));
    if (!values.length) { lines.push(`| ${label} | – | – | – | – |`); continue; }
    lines.push(`| ${label} | ${ms(median(values))} | ${ms(percentile(values, 95))} | ${ms(Math.min(...values))} | ${ms(Math.max(...values))} |`);
  }
  const wireBytes = samples.map((sample) => sample.sameOriginWireBytes);
  lines.push('', `Byte cùng origin qua mạng tới lúc tương tác đủ: median ${bytes(median(wireBytes))} B. `
    + `Trang có tải index.json: ${samples.every((sample) => sample.requestedIndex) ? 'có, mọi lượt' : samples.some((sample) => sample.requestedIndex) ? 'một số lượt' : 'không'}.`);
  lines.push('', ...requestChainLines(samples));
}
lines.push('', '### Kích thước file của generation (đo trên `dist/`, transfer đo trong trình duyệt)', '',
  '| File | decoded (B) | transfer trình duyệt median (B) | encodedBody median (B) | decodedBody trình duyệt (B) | br q1 (B) | gzip -9 (B) |',
  '|---|---:|---:|---:|---:|---:|---:|');
const allResources = Object.values(results).flat().flatMap((sample) => sample.resources);
for (const row of sizes) {
  const seen = allResources.filter((entry) => entry.file === row.file);
  const pick = (key) => (seen.length ? median(seen.map((entry) => entry[key])) : null);
  lines.push(`| ${row.file} | ${bytes(row.decoded)} | ${bytes(pick('transferSize'))} | ${bytes(pick('encodedBodySize'))} | ${bytes(pick('decodedBodySize'))} | ${bytes(row.br1)} | ${bytes(row.gzip9)} |`);
}
process.stdout.write(`${lines.join('\n')}\n`);
if (args.json) writeFileSync(args.json, `${JSON.stringify({ environment, sizes, results }, null, 2)}\n`);

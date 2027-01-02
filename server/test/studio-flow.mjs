#!/usr/bin/env node
// Drives the built prototype in headless Chrome through Mind Palace「创作资产」, laid out as on the main
// branch (merged 2026-12-25): describe and answer its guide card → the front view → 微调 and 重绘 of it →
// confirm the four views (one view on the main canvas, the four side by side behind a switch) → the switch of
// publishing and 完成 → reload → on to the workshop → My Assets. Every view of it is made by the API, one at a time (since 2026-12-24).
// Then what the work view can do: a reference, pausing, a change to one view, a view made again from the
// other views (the front too), a material preset, six views,
// a project of the old preview, and the failures of the studio (a view that fails, content blocked, the API
// not running, the page opened as a file).
// Then the workshop (the main branch's own, workshop_v2.html) takes what the studio hands over, and asks
// the 3D API (POST /api/gen3d) for the model: the service's progress, the model in the viewport, export,
// cancel, a failure, and a task of its welcome page made the same way. The steps after the model (拓扑规范,
// 8K 材质, 引擎输出) are the service's too (POST /api/gen3d/<step>), since 2026-12-25: one after the other
// in a run, again when a setting of theirs changes, a package on demand, and a step that fails half-way.
// The detail page of an asset in Mind Palace hands a four-view asset over to the same road: a creation of
// one's own, and one of the library (which the keywords alone would have made a precise structure, shown by
// the sample peach).
// Its other ways of making a model stay the main branch's simulation.
// The page is opened from another little web server, with the API address on the page URL.
// STATIC=api instead opens the page from the API server itself, at the machine's LAN address and
// without any parameter. API_PORT=5500 STATIC=api is exactly what server/README.md tells a user to do.
//
//   node server/test/studio-flow.mjs [--shots <dir>]
//
// CHROME=/path/to/chrome overrides the browser. Run build_merged_prototype.py first if the sources changed.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startMockGemini, TEST_KEY } from './mock-gemini.mjs';
import { readGlb } from '../glb.mjs';

const SERVER = fileURLToPath(new URL('../index.mjs', import.meta.url));
const ROOT = fileURLToPath(new URL('../../', import.meta.url)); // the repository, with a trailing slash
const PAGE = '/pbrmax-workshop-merged.html';
const FILE_PAGE = pathToFileURL(path.join(ROOT, PAGE)).href; // the same page opened directly, without a server
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const API_PORT = process.env.API_PORT || '0';
const STATIC = process.env.STATIC || 'node';
const DESCRIPTION = '宋代破损青瓷长颈瓶，瓶身带细密冰裂开片纹';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shotsDir = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;

async function startServer(env) {
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`server did not start\n${output}`)), 15000);
    child.stdout.on('data', () => {
      const match = output.match(/listening on port (\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(`http://127.0.0.1:${match[1]}`);
      }
    });
  });
  return { url, output: () => output, stop: () => child.kill() };
}

// A port that was in use a moment ago and is now closed.
async function freePort() {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// The machine's own address on the LAN, if it has one.
function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const alias of list || []) {
      if (alias.family === 'IPv4' && !alias.internal) return alias.address;
    }
  }
  return '';
}

// The smallest web server for the repository: a page that does not come from the API server itself.
async function startStaticServer(root) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.zip': 'application/zip' };
  const server = http.createServer((req, res) => {
    let file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (path.relative(root, file).startsWith('..') || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, stop: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }) };
}

async function startChrome() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pbrmax-chrome-'));
  const child = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let info = null;
  for (let attempt = 0; attempt < 150 && !info; attempt++) {
    try {
      info = fs.readFileSync(portFile, 'utf8').trim().split('\n');
    } catch {
      await sleep(100);
    }
  }
  if (!info) {
    child.kill();
    throw new Error(`Chrome did not start (is it installed at ${CHROME}?).`);
  }
  const socket = new WebSocket(`ws://127.0.0.1:${info[0]}${info[1]}`);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('cannot talk to Chrome over the DevTools protocol'));
  });
  let nextId = 0;
  const waiting = new Map();
  const pageErrors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id && waiting.has(message.id)) {
      const { resolve, reject } = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
      return;
    }
    // The workshop of the main branch (since 2026-12-25) starts loading the models of its welcome animation as soon
    // as it is entered, even when the welcome page is passed through on the way to the studio. A document that
    // is replaced while they are on their way says so, as errors, while it goes: they are not the page's.
    const heard = message.method === 'Runtime.exceptionThrown' ? (message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text)
      : (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') ? message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ') : null;
    if (heard !== null && !(leaving && /^(THREE\.GLTFLoader: Couldn't load texture|\[PBRMAX Hero Clay\] Failed to load)/.test(heard))) pageErrors.push(heard);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    waiting.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  return {
    send,
    pageErrors,
    async stop() {
      socket.close();
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill();
      await Promise.race([exited, sleep(3000)]); // it keeps writing to its profile until it is gone
      try {
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      } catch {}
    }
  };
}

if (!fs.existsSync(CHROME)) {
  console.error(`Chrome not found at ${CHROME}. Set CHROME=/path/to/chrome.`);
  process.exit(2);
}

const mock = await startMockGemini();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pbrmax-studio-flow-'));
let server;
let statics;
let chrome;
let sessionId;
let passed = 0;
let seenInStep = false; // false while the servers and the browser are still being started
let leaving = 0; // > 0 while a document is being replaced by a navigation

// Runs code inside the embedded page and returns its value.
const frame = (body) => chrome.send('Runtime.evaluate', { expression: `(() => { const f = document.getElementById('irise-prototype-frame'); const w = f && f.contentWindow, d = f && f.contentDocument; ${body} })()`, returnByValue: true, awaitPromise: true }, sessionId)
  .then(({ result, exceptionDetails }) => {
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  });
const type = (selector, value, event) => frame(`const el = d.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('not in the page: ' + ${JSON.stringify(selector)}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new w.Event(${JSON.stringify(event)}, { bubbles: true }));`);const text = (selector) => frame(`return d.querySelector(${JSON.stringify(selector)})?.textContent ?? null`);
// What the studio shows once its views are side by side (tileViews): the four views as a grid of cells (then
// six), one view being made at a time. The main branch keeps one view on the main canvas until then.
const inWork = `d.querySelector('#studio .s-main')`;
const frontShown = `d.querySelector('#studio .s-view img')?.getAttribute('src')?.includes('/generated/')`;
const cellsDone = (count) => `d.querySelectorAll('#studio .s-view .s-cell.is-done img').length === ${count}`;
const nothingBeingMade = `!d.querySelector('#studio .s-cell.is-gen, #studio .s-single-gen')`;
const failedNotice = `d.querySelector('#studio .s-notice.is-warn:not([hidden])')`;
const studioKey = `w.PBRMAX_STORE.scopedKey('pbrmax.atlas.studio.v2')`;
const flat = (selector) => frame(`return d.querySelector(${JSON.stringify(selector)})?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
const dock = () => frame(`const el = d.querySelector('#studio .s-footer-dock'); return { text: el.textContent.replace(/\\s+/g, ' ').trim(), buttons: [...el.querySelectorAll('button')].map((button) => button.textContent.replace(/\\s+/g, ' ').trim()) }`);
const cellSrcs = () => frame(`return [...d.querySelectorAll('#studio .s-view .s-cell.is-done img')].map((img) => img.getAttribute('src'))`);
const lastParts = () => mock.requests.at(-1).body.contents[0].parts;
const shapeOf = (parts) => parts.map((part) => (part.inlineData ? 'image' : 'text')).join(' + ');
const asBase64 = (urls) => Promise.all(urls.map((url) => fetch(url).then((response) => response.arrayBuffer()).then((buffer) => Buffer.from(buffer).toString('base64'))));
const openStudio = async () => {
  await frame(`d.getElementById('dock-a-create').click()`);
  await until(`d.querySelector('#studio.open .s-start-input')`, 'the studio to open at its start screen');
};
const backToStart = async () => {
  // The studio that opens after a creation was published is at its start screen already.
  if (await frame(`return Boolean(d.querySelector('#studio.open .s-start-input'))`)) return;
  await frame(`d.querySelector('#studio [data-do="new"]').click()`);
  await until(`d.querySelector('#studio.open .s-start-input')`, 'the start screen');
};
const startWith = async (description) => {
  await type('#studio .s-start-input', description, 'input');
  await frame(`d.querySelector('#studio .s-flow-pill').requestSubmit()`);
};
// The edit bar of the work view, for one view (the front alone is slot 0): what is typed is the change.
const editView = async (slot, note) => {
  await frame(`d.querySelector('#studio [data-do="editview:${slot}"]').click()`);
  await until(`!d.querySelector('#studio .s-under').hidden`, 'the edit bar');
  if (note) await type('#studio .s-work-pill input', note, 'input');
  await frame(`d.querySelector('#studio .s-work-pill').requestSubmit()`);
};
// Since the merge of 2026-12-25 the work view is the main branch's: after a project opens, or the four (then six)
// views are confirmed, one view is on the main canvas alone; the views side by side are behind the header's
//「平铺查看全部视角」switch.
const tiled = (count) => `d.querySelector('#studio .s-view.grid-${count}')`;
const tileViews = async (count = 4) => {
  if (!(await frame(`return Boolean(${tiled(count)})`))) {
    await until(`d.querySelector('#studio [data-do="four"]')?.getAttribute('aria-label') === '平铺查看全部视角'`, 'the switch to the views side by side');
    await frame(`d.querySelector('#studio [data-do="four"]').click()`);
  }
  await until(tiled(count), `the ${count} views side by side`);
};
const mainCanvas = async () => {
  if (await frame(`return Boolean(${tiled(4)}) || Boolean(${tiled(6)})`)) {
    await until(`d.querySelector('#studio [data-do="four"]')?.getAttribute('aria-label') === '切换至单图主画布'`, 'the switch back to the main canvas');
    await frame(`d.querySelector('#studio [data-do="four"]').click()`);
  }
  await until(`!d.querySelector('#studio .s-view.grid-4, #studio .s-view.grid-6')`, 'one view on the main canvas');
};
// Publishing is the main branch's way: the「发布到心灵宫殿」switch on, then「完成」.
const publish = async () => {
  const toggle = `d.querySelector('#studio [data-do="togglepub"]')`;
  await until(toggle, 'the switch of publishing');
  if ((await frame(`return ${toggle}.getAttribute('aria-checked')`)) !== 'true') await frame(`${toggle}.click()`);
  await frame(`d.querySelector('#studio [data-do="complete"]').click()`);
};
// A card of「我的项目」. As on the main branch the list has four to a page: the pages are turned from the first
// until the creation is there.
const projectCard = (title) => `[...d.querySelectorAll('#studio .s-proj-card[data-do^="openproj:"]')].find((c) => c.getAttribute('aria-label').includes(${JSON.stringify(title)}))`;
const findProject = async (title) => {
  const pager = (way) => `const b = d.querySelector('#studio .s-proj-nav[aria-label="${way}"]'); if (b && !b.disabled) { b.click(); return true; } return false;`;
  while (await frame(pager('上一页'))) await sleep(100);
  for (let page = 0; !(await frame(`return Boolean(${projectCard(title)})`)); page++) {
    if (page > 4 || !(await frame(pager('下一页')))) throw new Error(`「我的项目」does not list ${title}`);
    await sleep(100);
  }
};
async function until(body, label, timeout = 15000) {
  const started = Date.now();
  // While a page is still loading the embedded document may be missing altogether: that is "not yet".
  while (Date.now() - started < timeout) {
    try {
      if (await frame(`return Boolean(${body})`)) return;
    } catch {}
    await sleep(100);
  }
  throw new Error(`timed out waiting for: ${label}`);
}
// The same for something that happens on this side, such as a request reaching the fake gateway.
async function eventually(condition, label, timeout = 15000) {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > timeout) throw new Error(`timed out waiting for: ${label}`);
    await sleep(50);
  }
}
async function step(name, run) {
  seenInStep = true;
  try {
    await run();
    passed++;
    console.log(`ok    ${name}`);
  } catch (err) {
    console.log(`FAIL  ${name}`);
    console.log(`      ${String(err.message).split('\n').join('\n      ')}`);
    if (process.env.STACK) console.log(String(err.stack).split('\n').slice(0, 8).join('\n'));
    throw err;
  }
}
async function shot(name) {
  if (!shotsDir) return;
  const { data } = await chrome.send('Page.captureScreenshot', { format: 'png' }, sessionId);
  fs.writeFileSync(path.join(shotsDir, `${name}.png`), Buffer.from(data, 'base64'));
}

try {
  if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });
  mock.setMode('sample');
  // The stand-in model takes three seconds over its stages, so that waiting for it, and stopping it, can be tried.
  server = await startServer({ PORT: API_PORT, GEMINI_API_KEY: TEST_KEY, GEMINI_BASE_URL: mock.url, IMAGE_DIR: path.join(tmp, 'images'), GENCONCEPT_RATE_MAX: '1000', GEMINI_MODEL: 'gemini-3.1-flash-image-preview', LOG_DIR: '', MODEL3D_PLACEHOLDER_DELAY_MS: '3000', MODEL3D_STEP_DELAY_MS: '400' });
  // Either the API server provides the page itself (at its LAN address), or a separate web server does.
  const served = STATIC === 'api';
  const lan = served ? lanAddress() : '';
  statics = served ? null : await startStaticServer(ROOT);
  const pageOrigin = served ? (lan ? `http://${lan}:${new URL(server.url).port}` : server.url) : statics.url;
  const apiBase = served ? pageOrigin : server.url; // the API as the page sees it
  const pageUrl = (page, api) => (api ? `${page}?api=${encodeURIComponent(api)}#atlas` : `${page}#atlas`);
  chrome = await startChrome();
  const { targetId } = await chrome.send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await chrome.send('Target.attachToTarget', { targetId, flatten: true }));
  await chrome.send('Page.enable', {}, sessionId);
  await chrome.send('Runtime.enable', {}, sessionId);
  const open = async (url) => {
    // The document on screen goes on answering until the new one is there: mark it, so that it is not taken for the new one.
    await frame(`w.__staleDocument = true`).catch(() => {});
    leaving++;
    try {
      await chrome.send('Page.navigate', { url }, sessionId);
      await until(`!(w && w.__staleDocument) && d && d.getElementById('dock-a-create') && w.PBRMAX_GEN`, '心灵宫殿 to load', 30000);
    } finally {
      leaving--;
    }
  };
  // ---- Mind Palace「创作资产」, laid out as on the main branch: the front view, then the four views (then six).
  //      Since 2026-12-24 every view of it is made by the API (POST /api/genfour/step), one at a time; until then
  //      the trail only played a timer over the library's pictures. ----
  const ORDER = ['front', 'left', 'right', 'back'];
  const TITLE = '宋代破损青瓷长颈瓶'; // the description's first clause, as the creation is named
  let assetId;
  let assetViews;
  let modelUrl; // the model the 3D API made for the creation, as the workshop shows it

  await step(served && lan ? 'open 心灵宫殿 from the API server at its LAN address' : 'open 心灵宫殿 and reach the API', async () => {
    await open(pageUrl(pageOrigin + PAGE, served ? '' : server.url));
    // Served by the API, the page uses its own address; otherwise it uses the one on the URL.
    const expected = served ? pageOrigin : server.url;
    const base = await frame('return w.PBRMAX_GEN.baseUrl()');
    if (base !== expected) throw new Error(`API address is ${base}, expected ${expected}`);
  });

  await step('a project of the old preview is made by the API the first time a view of it is asked for', async () => {
    await openStudio();
    // What the main branch shipped: three projects whose views are a library item under a filter.
    const before = mock.requests.length;
    const opened = await frame(`const card = [...d.querySelectorAll('#studio .s-proj-card[data-do^="openproj:"]')].find((c) => c.getAttribute('aria-label').includes('松石绿陶瓷马克杯')); if (!card) return null; card.click(); return card.getAttribute('aria-label')`);
    if (!opened) throw new Error('the project of the old preview is not among「我的项目」');
    await until(`${inWork}`, 'the project to open');
    await tileViews();
    const preview = await frame(`return [...d.querySelectorAll('#studio .s-view .s-cell.is-done img')].map((img) => ({ src: img.getAttribute('src'), filter: img.style.filter }))`);
    if (preview.length !== 4 || !preview.every((img) => img.src.includes('assets/everyday-cutouts/mug/') && img.filter !== 'none')) throw new Error(`not a library item under a filter: ${JSON.stringify(preview)}`);
    // 重绘 of its front: the creation is made for real, from the library item as its shape reference and
    // with its material preset (which was the filter) asked for in the description. Every view is made again.
    await frame(`d.querySelector('#studio .s-view [data-do="retry:0"]').click()`);
    await until(`${cellsDone(4)} && ${nothingBeingMade} && d.querySelector('#studio .s-view .s-cell.is-done img')?.getAttribute('src')?.includes('/generated/')`, 'the four views made by the API', 30000);
    const run = mock.requests.slice(before);
    if (run.length !== 4) throw new Error(`requests for the four views: ${run.length}`);
    const parts = run[0].body.contents[0].parts;
    const shape = shapeOf(parts);
    if (parts.length !== 2 || parts[0].inlineData?.mimeType !== 'image/png') throw new Error(`expected the library picture and a text, got: ${shape}`);
    if (!parts[1].text.includes('松石绿陶瓷马克杯，通体改成松石绿的陶瓷釉面') || !parts[1].text.includes('SHAPE reference')) throw new Error(`the front of the old project was asked for with: ${parts[1].text.slice(0, 300)}`);
    const made = await frame(`return [...d.querySelectorAll('#studio .s-view .s-cell.is-done img')].map((img) => ({ src: img.getAttribute('src'), filter: img.style.filter }))`);
    if (!made.every((img, i) => img.src.startsWith(apiBase + '/generated/') && img.filter === 'none') || new Set(made.map((img) => img.src)).size !== 4) throw new Error(JSON.stringify(made));
    const kept = JSON.parse(await frame(`return localStorage.getItem(w.PBRMAX_STORE.scopedKey('pbrmax.atlas.studio.projects.v1'))`)).find((project) => project.pid === 'seed-mug');
    if (!kept || kept.stage !== 4 || kept.viewStates.join() !== 'done,done,done,done,idle,idle' || !kept.gen || kept.record.referenceViews.length !== 4) throw new Error(`the project as saved: ${JSON.stringify(kept).slice(0, 300)}`);
    await backToStart();
  });

  await step('the start screen is the main branch\'s: a description and creation conditions, and no choice of views', async () => {
    // The creation conditions are offered as on the main branch: a guide card asks for what the description
    // leaves open, one dimension at a time. (Until 2026-12-24: a grid with every option of every dimension.)
    const start = await frame(`return { chooser: d.querySelector('#studio .s-views'), trial: d.querySelector('#studio .s-test-btn'), hint: d.querySelector('#studio .s-mode-hint'), button: d.querySelector('#studio .s-generate').textContent.replace(/\\s+/g, ' '), matrix: d.querySelector('#studio .s-tag-matrix'), starters: d.querySelectorAll('#studio .s-ps-chip').length }`);
    // Until 2026-12-24 the branch had a row of six switches under the conditions, and a「测试一遍」button.
    if (start.chooser || start.trial || start.hint) throw new Error(`the view chooser or the trial run is still offered: ${JSON.stringify(start)}`);
    if (!start.button.includes('积分生成') || start.matrix || start.starters < 3) throw new Error(JSON.stringify(start));
    await type('#studio .s-start-input', DESCRIPTION, 'input');
    // A vessel: its material is asked for first, then its surface; a「风化」is not among what is offered for it.
    await until(`d.querySelector('#studio .s-guide-card [data-do="tag:material:ceramic"]')`, 'the guide to ask for the material');
    await frame(`d.querySelector('#studio .s-guide-card [data-do="tag:material:ceramic"]').click()`);
    await until(`d.querySelector('#studio .s-guide-card [data-do="tag:condition:glaze"]')`, 'the guide to ask for the surface');
    await frame(`d.querySelector('#studio .s-guide-card [data-do="tag:condition:glaze"]').click()`);
    const chosen = await frame(`return { chips: [...d.querySelectorAll('#studio .s-in-chip > span')].map((chip) => chip.textContent), asks: d.querySelector('#studio .s-guide-card .s-guide-q')?.textContent ?? null }`);
    // What was picked is a chip under the description, by the name the vocabulary gives it.
    if (chosen.chips.join('|') !== '陶瓷|釉面' || chosen.asks !== '器型与纹饰偏向哪种风格？') throw new Error(`creation conditions chosen: ${JSON.stringify(chosen)}`);
    await shot('01-start');
  });

  await step('generate: the front view is made by the API from the description and the conditions, and waits to be confirmed', async () => {
    const before = mock.requests.length;
    await frame(`d.querySelector('#studio .s-flow-pill').requestSubmit()`);
    await until(`${inWork} && ${frontShown} && ${nothingBeingMade}`, 'the front view in the work view', 30000);
    if (mock.requests.length !== before + 1) throw new Error(`requests for the front view: ${mock.requests.length - before}`);
    const parts = lastParts();
    if (parts.length !== 1 || !parts[0].text) throw new Error(`expected text only, got ${shapeOf(parts)}`);
    for (const expected of [DESCRIPTION, 'Material: ceramic, with a glaze layer', 'Condition: covered in a glassy glaze with subtle crackle', 'The following rules are mandatory', 'straight-on FRONT view', 'fully transparent']) {
      if (!parts[0].text.includes(expected)) throw new Error(`prompt is missing「${expected}」`);
    }
    if (parts[0].text.includes('Style:')) throw new Error('a style was sent although none was chosen');
    // The main branch's layout: no trail of stages under the picture; the filmstrip comes with the four views.
    const shown = await frame(`return { trail: d.querySelectorAll('#studio .s-tr-step').length, dock: d.querySelector('#studio .s-footer-dock').textContent.replace(/\\s+/g, ' ').trim(), angles: [...d.querySelectorAll('#studio .s-angle')].some((button) => !button.hidden), film: !d.querySelector('#studio .s-filmstrip').hidden, img: d.querySelector('#studio .s-view img').getAttribute('src') }`);
    if (shown.trail || shown.angles || shown.film) throw new Error(JSON.stringify(shown));
    for (const expected of ['微调', '确认，生成四视图']) if (!shown.dock.includes(expected)) throw new Error(`the dock is missing「${expected}」: ${shown.dock}`);
    if (!shown.img.startsWith(apiBase + '/generated/')) throw new Error(shown.img);
    // The saved creation holds the address, not the image, and says what the view was made from.
    const stored = await frame(`const raw = localStorage.getItem(${studioKey}); const data = JSON.parse(raw); return { size: raw.length, version: data.versions[0], record: data.generated[0] }`);
    const { version, record } = stored;
    if (!version.id.startsWith('gen-') || version.stage !== 1 || version.viewStates.join() !== 'done,idle,idle,idle,idle,idle' || version.gen.prompt !== DESCRIPTION || version.gen.tags.material !== 'ceramic' || version.gen.tags.condition !== 'glaze' || version.gen.refId !== null) throw new Error(JSON.stringify(version));
    if (record.title !== TITLE || record.referenceViews.length !== 1 || !record.referenceViews[0].startsWith(apiBase + '/generated/')) throw new Error(JSON.stringify(record));
    if (stored.size > 6000) throw new Error(`saved creation is ${stored.size} characters: it should hold addresses only`);
    await shot('02-front');
  });

  await step('微调 of the front: the front as it is with the change applied, as a second version of that view', async () => {
    const before = mock.requests.length;
    const first = await frame(`return d.querySelector('#studio .s-view img').getAttribute('src')`);
    await editView(0, '瓶身加一些金色纹路');
    await until(`d.querySelectorAll('#studio .s-ver-strip .s-ver-btn').length === 2 && ${frontShown} && ${nothingBeingMade}`, 'the second version of the front', 30000);
    if (mock.requests.length !== before + 1) throw new Error(`requests for the change: ${mock.requests.length - before}`);
    const parts = lastParts();
    if (parts.length !== 2 || parts[0].inlineData?.mimeType !== 'image/jpeg') throw new Error(`expected the front as it is and a text, got ${shapeOf(parts)}`);
    if (!parts[1].text.includes('You are given the CURRENT FRONT view of ONE object. Generate its NEW FRONT view: the CURRENT FRONT view with this change applied: 瓶身加一些金色纹路.')) throw new Error(`the change was asked for with: ${parts[1].text.slice(0, 400)}`);
    if (parts[1].text.includes('SHAPE reference')) throw new Error('a change to a view was asked for as if the object were new');
    const state = await frame(`return { now: d.querySelector('#studio .s-view img').getAttribute('src'), strip: [...d.querySelectorAll('#studio .s-ver-btn')].map((button) => button.title), notice: d.querySelector('#studio .s-notice').textContent, input: d.querySelector('#studio .s-work-pill input').value, quota: d.querySelector('#studio .s-work-pill .s-generate').textContent.replace(/\\s+/g, ' ') }`);
    if (state.now === first || !state.now.startsWith(apiBase + '/generated/')) throw new Error(`the front after the change: ${state.now}`);
    if (state.strip.join('|') !== 'V1 · 初始|V2 · 瓶身加一些金色纹路') throw new Error(`the versions of the front: ${state.strip.join('|')}`);
    if (state.notice !== '已生成 V2 · 瓶身加一些金色纹路（剩余 2 次免费微调）' || state.input !== '' || !state.quota.includes('剩 2 次免费')) throw new Error(JSON.stringify(state));
    // The strip goes back to the first picture of the front, and forward again.
    await frame(`d.querySelector('#studio .s-ver-strip [data-do="selectver:0:0"]').click()`);
    await until(`d.querySelector('#studio .s-view img').getAttribute('src') === ${JSON.stringify(first)}`, 'the first picture of the front again');
    await frame(`d.querySelector('#studio .s-ver-strip [data-do="selectver:0:1"]').click()`);
    await until(`d.querySelector('#studio .s-view img').getAttribute('src') === ${JSON.stringify(state.now)}`, 'the second picture again');
    await shot('03-front-edited');
  });

  await step('重绘 of the front with nothing typed: the front again from what it was made from, as a third version', async () => {
    const before = mock.requests.length;
    await editView(0, '');
    await until(`d.querySelectorAll('#studio .s-ver-strip .s-ver-btn').length === 3 && ${frontShown} && ${nothingBeingMade}`, 'the third version of the front', 30000);
    const parts = lastParts();
    if (parts.length !== 1 || !parts[0].text.includes(DESCRIPTION) || !parts[0].text.includes('Material: ceramic')) throw new Error(`重绘 was not asked for from the description and the conditions: ${shapeOf(parts)}`);
    // As on the main branch, a redraw out of the free ones: one of them is spent, and the notice says so.
    const notice = await text('#studio .s-notice');
    if (notice !== '已生成 V3 · 重绘 #2（剩余 1 次免费微调）') throw new Error(`notice is「${notice}」`);
  });

  await step('确认，生成四视图: the left, right and back views are made in turn, each from the views before it', async () => {
    const before = mock.requests.length;
    const front = await frame(`return d.querySelector('#studio .s-view img').getAttribute('src')`);
    mock.holdAfter(before); // the left view is kept waiting, so that the run can be looked at while it makes it
    await frame(`d.querySelector('#studio [data-do="stage:4"]').click()`);
    await tileViews();
    // One view at a time: while the left view is being made, the other two wait, and it can be paused.
    await until(`d.querySelector('#studio .s-cell.is-gen .s-cell-meta')?.textContent === '左侧'`, 'the left view to be the one being made');
    const waiting = await frame(`return { cells: [...d.querySelectorAll('#studio .s-view .s-cell')].map((cell) => cell.className.replace('s-cell ', '')), dock: d.querySelector('#studio .s-footer-dock').textContent.replace(/\\s+/g, ' ').trim() }`);
    if (waiting.cells.join('|') !== 'is-done|is-gen|is-wait|is-wait' || !waiting.dock.includes('正在生成 · 2/4 左侧')) throw new Error(JSON.stringify(waiting));
    mock.release();
    await until(`${cellsDone(4)} && ${nothingBeingMade}`, 'the four views', 30000);
    const run = mock.requests.slice(before);
    if (run.length !== 3) throw new Error(`requests for the three views: ${run.length}`);
    // Reference images sent at each step: the front; the front and the left; the front, the left and the right.
    const perStep = run.map((request) => request.body.contents[0].parts.filter((part) => part.inlineData).length);
    if (perStep.join() !== '1,2,3') throw new Error(`reference images per step: ${perStep.join()}`);
    const shown = await cellSrcs();
    if (shown.length !== 4 || new Set(shown).size !== 4 || shown[0] !== front || !shown.every((src) => src.startsWith(apiBase + '/generated/'))) throw new Error(JSON.stringify(shown));
    const asStored = await asBase64(shown);
    run.forEach((request, index) => {
      request.body.contents[0].parts.slice(0, index + 1).forEach((part, i) => {
        if (part.inlineData?.data !== asStored[i]) throw new Error(`step ${index} was built on a picture that is not the ${ORDER[i]} view on screen`);
      });
      const text = request.body.contents[0].parts.at(-1).text;
      if (text.includes(DESCRIPTION)) throw new Error(`the description was sent again for the ${ORDER[index + 1]} view`);
    });
    const dockText = await flat('#studio .s-footer-dock');
    if (!dockText.includes('去工坊创建 3D')) throw new Error(dockText);
    await shot('04-four-views');
    await mainCanvas();
    // One view on the main canvas, and the filmstrip under it: the four views, and the way to the six.
    const after = await frame(`return { onCanvas: d.querySelector('#studio .s-stage-caption')?.textContent.replace(/\\s+/g, ' ').trim(), film: [...d.querySelectorAll('#studio .s-filmstrip .s-film-item')].map((item) => item.getAttribute('aria-label') + ' ' + item.querySelector('.s-film-lbl').textContent), dock: d.querySelector('#studio .s-footer-dock').textContent.replace(/\\s+/g, ' ').trim() }`);
    if (after.onCanvas !== '01正面' || after.film.join(' | ') !== '切换至正面 正面 | 切换至左侧 左侧 | 切换至右侧 右侧 | 切换至背面 背面 | 补全六视图 顶底视图' || !after.dock.includes('去工坊创建 3D')) throw new Error(JSON.stringify(after));
    await shot('04-four-views-canvas');
    await tileViews();
    const saved = JSON.parse(await frame(`return localStorage.getItem(${studioKey})`));
    if (saved.versions[0].stage !== 4 || saved.versions[0].viewStates.join() !== 'done,done,done,done,idle,idle' || saved.generated[0].referenceViews.join() !== shown.join()) throw new Error('the saved creation does not have the four views');
  });

  await step('before publishing, the creation is not in the library yet', async () => {
    const mine = await frame(`return w.PBRMAX_STORE.list({ owner: 'me' }).filter((item) => item.title === ${JSON.stringify(TITLE)}).length`);
    if (mine !== 0) throw new Error(`the creation is in the library already: ${mine}`);
  });

  await step('发布到心灵宫殿: it becomes an asset with the addresses of its four views, and no filter over them', async () => {
    const before = mock.requests.length;
    await publish();
    await until(`!d.querySelector('#studio.open')`, 'the studio to close');
    if (mock.requests.length !== before) throw new Error('publishing called the API');
    const asset = await frame(`const mine = w.PBRMAX_STORE.list({ owner: 'me' }).filter((item) => item.title === ${JSON.stringify(TITLE)}); const a = mine[0]; return { count: mine.length, id: a.id, isPublic: a.isPublic, stage: a.stage, image: a.image, views: a.referenceViews, prompt: a.prompt, material: a.worldTags.material, condition: a.worldTags.condition, filter: a.finishFilter, materialName: a.scanMatName }`);
    assetId = asset.id;
    assetViews = asset.views;
    if (asset.count !== 1 || !asset.isPublic || asset.stage !== 'concept' || asset.prompt !== DESCRIPTION || asset.material !== 'ceramic' || asset.condition !== 'glaze' || asset.filter !== 'none') throw new Error(JSON.stringify(asset));
    if (asset.views.length !== 4 || new Set(asset.views).size !== 4 || !asset.views.every((src) => src.startsWith(apiBase + '/generated/')) || !asset.image.startsWith(apiBase + '/generated/')) throw new Error(JSON.stringify(asset.views));
    await until(`d.querySelector('#mp-masonry .pin[data-asset-id=${JSON.stringify(assetId)}]')`, 'the new pin in the feed');
    await shot('05-published');
  });

  await step('the detail view of the asset hands its four views to the workshop by name', async () => {
    await frame(`d.querySelector('#mp-masonry .pin[data-asset-id=${JSON.stringify(assetId)}]').click()`);
    await until(`d.querySelector('#mp-pin-view.open')`, 'the detail view of the asset');
    // What「去工坊创建 3D 资产」leaves for the workshop: read on its way to the storage, before the workshop takes it.
    const handed = await frame(`const proto = Object.getPrototypeOf(w.sessionStorage); const setItem = proto.setItem; let hand = null; proto.setItem = function (key, value) { if (String(key).indexOf('pbrmax.handoff.v1') !== -1) hand = JSON.parse(value); return setItem.call(this, key, value); }; d.querySelector('#mp-pv-ws').click(); proto.setItem = setItem; return hand`);
    if (!handed || handed.assetId !== assetId || handed.mode !== 'four_view' || handed.views?.front !== assetViews[0] || handed.views?.back !== assetViews[3] || handed.viewNames.join() !== ORDER.join() || !String(handed.image).startsWith(apiBase + '/generated/')) throw new Error(`the hand-off: ${JSON.stringify(handed).slice(0, 400)}`);
    // The description it was made from goes along.
    if (typeof handed.prompt !== 'string' || !handed.prompt) throw new Error(`the hand-off: ${JSON.stringify(handed).slice(0, 400)}`);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'generate'`, 'the workshop', 30000);
    // From the detail page too, a creation with its views by name is a model from pictures — whoever it looks
    // like: this vase, which the keywords would make a「精准结构」named after its material.
    await until(`d.getElementById('ws-studio') && !d.getElementById('ws-studio').classList.contains('hidden') && d.querySelector('#rt-timeline .tl-step-name')`, 'the studio of the workshop with the plan', 30000);
    const plan = await frame(`return { steps: [...d.querySelectorAll('#rt-timeline .tl-step-name')].map((el) => el.textContent), cta: d.getElementById('main-cta-txt').textContent, said: d.getElementById('ws-studio').innerText.includes('青绿釉陶瓷') }`);
    if (!plan.steps.includes('高精主体') || plan.steps.includes('器皿结构') || !plan.cta.startsWith('开始生成 · ⚡20') || plan.said) throw new Error(JSON.stringify(plan));
  });

  await step('after a reload the creation is still there, among「我的项目」', async () => {
    await open(pageUrl(pageOrigin + PAGE, served ? '' : server.url));
    await openStudio();
    await findProject(TITLE);
    // A card of the main branch's list: the front view, the name, and when it was touched (「已暂停」only while views wait).
    const card = await frame(`const card = ${projectCard(TITLE)}; const label = card.getAttribute('aria-label'); const sub = card.querySelector('.s-proj-sub')?.textContent; card.click(); return { label, sub }`);
    if (!card.label.includes('继续查看') || card.sub?.includes('已暂停')) throw new Error(JSON.stringify(card));
    await until(`${inWork}`, 'the saved creation to open');
    await tileViews();
    await until(`${cellsDone(4)} && ${nothingBeingMade}`, 'the four views of the saved creation', 15000);
    const srcs = await cellSrcs();
    const asset = await frame(`return w.PBRMAX_STORE.get(${JSON.stringify(assetId)}).referenceViews`);
    if (srcs.join() !== asset.join()) throw new Error(`the views after the reload: ${JSON.stringify(srcs)}`);
  });

  await step('去工坊创建 3D: the four views reach the workshop as a four-view input', async () => {
    await frame(`d.querySelector('#studio [data-do="send"]').click()`);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'generate'`, 'the workshop', 30000);
  });

  // ---- The workshop (the main branch's own, workshop_v2.html) takes over what Mind Palace hands it ----
  await step('the workshop opens with the four views, as one picture, and takes the hand-off', async () => {
    await until(`d.getElementById('ws-studio') && !d.getElementById('ws-studio').classList.contains('hidden')`, 'the studio of the workshop', 30000);
    const shown = await frame(`return { title: d.body.innerText.includes(${JSON.stringify(TITLE)}), sheet: Boolean(d.querySelector('img[src^="data:image/jpeg;base64,"]')), kept: sessionStorage.getItem(w.PBRMAX_STORE.scopedKey('pbrmax.handoff.v1')) }`);
    if (!shown.title || !shown.sheet) throw new Error(JSON.stringify(shown));
    // The hand-off is taken, not left for the next visit.
    if (shown.kept !== null) throw new Error('the hand-off is still in the storage after the workshop took it');
    await shot('04-workshop');
  });

  // ---- The workshop asks the 3D API for a model from what Mind Palace handed over (since 2026-12-24).
  //      A run whose「形态生成」step makes the whole object from a picture waits for the service's job, and shows
  //      the model it answers with. The other ways of the workshop (a scanned master made over, a precise
  //      structure, a structure with a generated part, the batch flow) have no counterpart in the API, and are
  //      timed as the main branch has them.
  await step('the studio makes the model through the 3D API: the views by name, the service’s progress, the model in the viewport', async () => {
    const before = server.output().length;
    const plan = await frame(`return { steps: [...d.querySelectorAll('#rt-timeline .tl-step-name')].map((el) => el.textContent), cta: d.getElementById('main-cta-txt').textContent }`);
    // A creation of Mind Palace is image to model whoever it looks like: a vase here, which the workshop's own
    // routing would make a precise structure, with nothing generated.
    if (!plan.steps.includes('高精主体') || plan.steps.includes('器皿结构') || !plan.cta.startsWith('开始生成')) throw new Error(JSON.stringify(plan));
    // Every word the overlay says is kept: a step of the stand-in is over in a moment, and its stage may be gone before it is looked for.
    await frame(`w.__labels = []; const label = d.getElementById('vp-gen-label'); new w.MutationObserver(() => w.__labels.push(label.textContent)).observe(label, { childList: true, characterData: true, subtree: true }); d.getElementById('btn-main-cta').click();`);
    const running = await frame(`return { overlay: d.getElementById('vp-gen-overlay').classList.contains('open'), label: d.getElementById('vp-gen-label').textContent, pill: d.getElementById('st-pill-txt').textContent, pause: d.getElementById('btn-gen-pause').classList.contains('hidden'), cancel: d.getElementById('btn-gen-cancel').offsetParent !== null }`);
    // A job on the service cannot be paused, only given up: there is no pause button while it is waited for.
    if (!running.overlay || running.label !== '形态生成 · 正在提交…' || !running.pill.startsWith('生成中') || !running.pause || !running.cancel) throw new Error(JSON.stringify(running));
    await eventually(() => /POST \/api\/gen3d .*views=\["front","left","right","back"\] images=0/.test(server.output().slice(before)), 'the 3D API to be asked for the model');
    await until(`/正在理解形状|正在搭建模型|正在铺上材质/.test(d.getElementById('vp-gen-label').textContent)`, 'the service to say how its job is');
    await until(`!d.getElementById('vp-gen-overlay').classList.contains('open') && d.getElementById('vp-canvas').hasAttribute('data-model') && d.querySelector('#rt-timeline .tl-result')`, 'the model in the viewport', 30000);
    // The steps after the model, in the order the graph has them, each on the file the one before gave back.
    const posts = server.output().slice(before).split('\n').filter((line) => /POST \/api\/gen3d\//.test(line));
    const modelOf = (line) => /model=(\S+)/.exec(line)?.[1];
    const done = await frame(`return { model: d.getElementById('vp-canvas').getAttribute('data-model'), pip: d.getElementById('pip-canvas').getAttribute('data-model'), pill: d.getElementById('st-pill-txt').textContent, result: d.querySelector('#rt-timeline .tl-result').textContent.replace(/\\s+/g, ' ').trim(), error: d.querySelector('#rt-timeline .tl-error')?.textContent ?? null }`);
    if (!done.model.startsWith(apiBase + '/generated/gen-') || done.pip !== done.model || !done.pill.startsWith('已是最新') || !done.result.includes('Tris') || !done.result.includes('占位模型') || !done.result.includes('拓扑') || !done.result.includes('UE5 资产包') || done.error) throw new Error(JSON.stringify(done));
    if (posts.length !== 3 || !/\/retopo .*topology=quad polyBudget=30000 texRes=4096/.test(posts[0]) || !/\/material .*material=sandstone moss=18 weathering=40 zone=top/.test(posts[1]) || !/\/export .*engine=ue5/.test(posts[2])) throw new Error(posts.join('\n'));
    // The topology step works on the model, the material on what it left, and the export on what the material left — which is the model in the viewport.
    if (modelOf(posts[0]) === modelOf(posts[1]) || modelOf(posts[1]) === modelOf(posts[2]) || !done.model.endsWith(modelOf(posts[2]))) throw new Error(posts.map(modelOf).join('\n') + '\n' + done.model);
    modelUrl = done.model;
    // The overlay followed the service's account of the steps, not a timer of the page's.
    const labels = await frame(`return w.__labels;`);
    if (!labels.some((text) => /拓扑规范 · 正在展开 UV|8K 材质 · 正在烤贴图|引擎输出 · 正在打包/.test(text)) || !labels.includes('形态生成 · 正在提交…') || !labels.some((text) => /^拓扑规范 · 正在提交…$/.test(text))) throw new Error(JSON.stringify(labels));
    // The file is the service's: a GLB.
    const file = await fetch(modelUrl);
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!file.ok || bytes.toString('latin1', 0, 4) !== 'glTF' || bytes.length < 200) throw new Error(`the model file: ${file.status}, ${bytes.length} bytes`);
    // That it is drawn: the viewport's own canvas is cleared once its frame is shown, so the same model is
    // drawn once more by the same viewer on a canvas kept for reading, and its pixels are counted.
    const painted = await frame(`return (async () => {
      const c = d.createElement('canvas'); c.width = 256; c.height = 256; c.style.cssText = 'position:fixed;left:-9999px;top:0;width:256px;height:256px'; d.body.appendChild(c);
      try {
        const loaded = await w.PBRMAX_MODEL.load(${JSON.stringify(modelUrl)});
        const v = w.PBRMAX_VIEWER.mount(c, { parts: loaded.parts, autoRotate: false, active: true, preserve: true });
        await new Promise((resolve) => setTimeout(resolve, 400));
        const g = c.getContext('webgl'), px = new Uint8Array(256 * 256 * 4);
        g.readPixels(0, 0, 256, 256, g.RGBA, g.UNSIGNED_BYTE, px);
        let n = 0, mid = 0;
        for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) if (px[(y * 256 + x) * 4 + 3] > 20) { n++; if (x > 64 && x < 192 && y > 64 && y < 192) mid++; }
        v.dispose();
        return { parts: loaded.parts.length, triangles: loaded.stats.triangles, painted: n, centred: mid };
      } finally { c.remove(); }
    })()`);
    // As large as a model should be (a twentieth of the frame at least, three quarters at most), and filling
    // the middle of the frame: not a corner, not nothing.
    if (painted.painted < 3277 || painted.painted > 49152 || painted.centred < 8192) throw new Error(`the model does not fill the frame as a model should: ${JSON.stringify(painted)}`);
    // It is the user's now: among「我的资产」, with the address of its file.
    const asset = await frame(`const a = w.PBRMAX_STORE.list({ owner: 'me' }).find((item) => item.title === ${JSON.stringify(TITLE)} && item.modelUrl); return a ? { modelUrl: a.modelUrl, format: a.modelFormat, stage: a.stage, source: a.source, faces: a.polyCount } : null`);
    if (!asset || asset.modelUrl !== modelUrl || asset.format !== 'GLB' || asset.stage !== 'ai3d' || asset.source !== 'ai' || !asset.faces.includes('Tris')) throw new Error(JSON.stringify(asset));
    await shot('05-workshop-model');
  });

  await step('the export menu says what is true of the model, and GLB is its own file', async () => {
    await frame(`d.getElementById('btn-export-toggle').click()`);
    await until(`d.getElementById('exp-menu').classList.contains('open')`, 'the export menu');
    const menu = await frame(`return { title: d.querySelector('#exp-menu .qa-title').textContent.replace(/\\s+/g, ' ').trim(), rows: [...d.querySelectorAll('#exp-menu .qa-row')].map((row) => row.textContent.replace(/\\s+/g, ' ').trim()) }`);
    // What the steps left: triangles (quads were asked for and are not made), a texture, the package of the last export.
    if (!menu.title.includes('生成接口') || !menu.rows[0].includes('Tris') || !menu.rows[1].includes('GLB') || !menu.rows[2].includes('三角面') || !menu.rows[2].includes('四边面未做') || !menu.rows[3].includes('带贴图') || !menu.rows[4].includes('UE5 资产包')) throw new Error(JSON.stringify(menu));
    // The link is made to be clicked at once: catch it instead of letting the browser download.
    const link = await frame(`const proto = d.createElement('a').constructor.prototype; const click = proto.click; let seen = null; proto.click = function () { seen = { href: this.href, download: this.download }; }; d.querySelector('#exp-menu [data-exp="GLB"]').click(); proto.click = click; return seen;`);
    if (!link || link.href !== modelUrl || !/\.glb$/.test(link.download)) throw new Error(JSON.stringify(link));
    await until(`[...d.querySelectorAll('#rt-timeline .tl-note')].some((el) => el.textContent.includes('已下载模型文件'))`, 'the download to be noted');
    // Another engine than the last run packaged for: the service makes that package now, and it is downloaded when it is there.
    const before = server.output().length;
    await frame(`d.getElementById('btn-export-toggle').click()`);
    await until(`d.getElementById('exp-menu').classList.contains('open')`, 'the export menu again');
    await frame(`const proto = d.createElement('a').constructor.prototype; w.__dlClick = proto.click; w.__dl = null; proto.click = function () { w.__dl = { href: this.href, download: this.download }; }; d.querySelector('#exp-menu [data-exp="Unity"]').click();`);
    await eventually(() => /POST \/api\/gen3d\/export .*engine=unity/.test(server.output().slice(before)), 'the Unity package to be asked for');
    await until(`[...d.querySelectorAll('#rt-timeline .tl-note')].some((el) => el.textContent.includes('已下载 Unity 资产包'))`, 'the package to be downloaded', 15000);
    const unity = await frame(`const proto = d.createElement('a').constructor.prototype; proto.click = w.__dlClick; return w.__dl;`);
    if (!unity || !unity.href.startsWith(apiBase + '/generated/gen-') || !unity.href.endsWith('.zip') || !unity.download.endsWith('.zip')) throw new Error(JSON.stringify(unity));
  });

  await step('a change to the material is made by the service: the material step and the export again, at 0 积分, and the model is not made again', async () => {
    const before = server.output().length;
    const versions = await frame(`return d.querySelectorAll('#ver-menu [data-rollback]').length`);
    await frame(`d.querySelector('#rt-timeline .tl-step:nth-child(4)').click()`);
    await until(`d.querySelector('#ws-studio .sw-btn[data-val="bronze"]')`, 'the swatches of the material step');
    await frame(`d.querySelector('#ws-studio .sw-btn[data-val="bronze"]').click()`);
    await until(`/拓扑规范|8K 材质|引擎输出/.test(d.getElementById('vp-gen-label').textContent)`, 'the run of the change to begin');
    await until(`!d.getElementById('vp-gen-overlay').classList.contains('open') && d.getElementById('st-pill-txt').textContent.startsWith('已是最新')`, 'the change to be made', 30000);
    const out = server.output().slice(before).split('\n').filter((line) => /POST \/api\/gen3d/.test(line));
    // The material again, and the export again for the engine the output step is set to; neither the model nor the topology.
    if (out.length !== 2 || !/\/material .*material=bronze/.test(out[0]) || !/\/export .*engine=ue5/.test(out[1])) throw new Error(out.join('\n'));
    const after = await frame(`return { model: d.getElementById('vp-canvas').getAttribute('data-model'), result: [...d.querySelectorAll('#rt-timeline .tl-result')].at(-1).textContent.replace(/\\\\s+/g, ' ').trim(), versions: d.querySelectorAll('#ver-menu [data-rollback]').length, rows: [...d.querySelectorAll('#exp-menu .qa-row')].map((row) => row.textContent.replace(/\\\\s+/g, ' ').trim()) };`);
    if (!after.model.startsWith(apiBase + '/generated/gen-') || after.model === modelUrl || !after.result.includes('氧化青铜') || !after.result.includes('0 积分') || after.versions !== versions + 1 || !after.rows[4].includes('UE5 资产包')) throw new Error(JSON.stringify(after));
    modelUrl = after.model;
    await shot('05b-workshop-material-again');
  });

  await step('a step after the model that fails: what the service finished is kept and shown, and going on makes the rest without the model again', async () => {
    const before = server.output().length;
    // The client is made to fail the material step once, as a service that cannot be reached would.
    await frame(`const real = w.PBRMAX_GEN.modelStep; w.__stepFails = 1; w.PBRMAX_GEN.modelStep = function (step, body, hooks) { if (step === 'material' && w.__stepFails > 0) { w.__stepFails -= 1; return Promise.reject(Object.assign(new Error('连不上生成接口（试出来的失败）'), { code: 'network' })); } return real(step, body, hooks); };`);
    await frame(`d.querySelector('#rt-timeline .tl-step:nth-child(2)').click()`);
    await until(`d.querySelector('#ws-studio [data-act="rerun"]')`, 'the「重跑此步」of the step');
    await frame(`d.querySelector('#ws-studio [data-act="rerun"]').click()`);
    await until(`d.querySelector('#rt-timeline .tl-error') && !d.getElementById('vp-gen-overlay').classList.contains('open')`, 'the failure to be said', 30000);
    const failed = await frame(`const errors = [...d.querySelectorAll('#rt-timeline .tl-error')]; return { error: errors.at(-1).textContent, pill: d.getElementById('st-pill-txt').textContent, cta: d.getElementById('main-cta-txt').textContent, model: d.getElementById('vp-canvas').getAttribute('data-model') };`);
    const out = server.output().slice(before).split('\n').filter((line) => /POST \/api\/gen3d/.test(line));
    // The model and the topology step were made and are kept — the model shown is the one the topology step left — the material failed in the client, and the export was not asked for.
    if (!failed.error.startsWith('8K 材质没有完成') || !failed.pill.includes('待更新') || !failed.cta.startsWith('更新 · 0 积分') || !failed.model || failed.model === modelUrl || out.length !== 2 || !/POST \/api\/gen3d /.test(out[0]) || !/\/retopo /.test(out[1])) throw new Error(JSON.stringify(failed) + '\n' + out.join('\n'));
    // The topology step's own file (it was given the model as it was generated, and left another): not that raw model.
    if (failed.model.endsWith(/model=(\S+)/.exec(out[1])[1])) throw new Error(failed.model + ' is the model as it was generated, not what the topology step left');
    const again = server.output().length;
    await frame(`d.getElementById('btn-main-cta').click()`);
    await until(`!d.getElementById('vp-gen-overlay').classList.contains('open') && d.getElementById('st-pill-txt').textContent.startsWith('已是最新')`, 'the rest to be made', 30000);
    const rest = server.output().slice(again).split('\n').filter((line) => /POST \/api\/gen3d/.test(line));
    // Going on makes the two that waited, and nothing else: neither the model nor the topology again.
    if (rest.length !== 2 || !/\/material /.test(rest[0]) || !/\/export /.test(rest[1])) throw new Error(rest.join('\n'));
    modelUrl = await frame(`return d.getElementById('vp-canvas').getAttribute('data-model')`);
    if (!modelUrl.startsWith(apiBase + '/generated/gen-')) throw new Error(modelUrl);
  });

  await step('「取消」while the model is being made gives the job up: the service stops it, and what was there stays', async () => {
    const before = server.output().length;
    // The「形态生成」step again, from its own panel: the steps after it are made again with it.
    await frame(`d.querySelector('#rt-timeline .tl-step:nth-child(2)').click()`);
    await until(`d.querySelector('#ws-studio [data-act="rerun"]')`, 'the「重跑此步」of the step');
    await frame(`d.querySelector('#ws-studio [data-act="rerun"]').click()`);
    await until(`d.getElementById('vp-gen-overlay').classList.contains('open')`, 'the run to begin');
    await until(`/正在理解形状|正在搭建模型|正在铺上材质/.test(d.getElementById('vp-gen-label').textContent)`, 'the service to be at work on the model');
    await frame(`d.getElementById('btn-gen-cancel').click()`);
    const stopped = await frame(`return { overlay: d.getElementById('vp-gen-overlay').classList.contains('open'), pause: d.getElementById('btn-gen-pause').classList.contains('hidden'), pill: d.getElementById('st-pill-txt').textContent, model: d.getElementById('vp-canvas').getAttribute('data-model') }`);
    if (stopped.overlay || stopped.pause || !stopped.pill.includes('待更新') || stopped.model !== modelUrl) throw new Error(JSON.stringify(stopped));
    await eventually(() => /499 JOB \/api\/gen3d\//.test(server.output().slice(before)), 'the service to stop the job');
    await sleep(1500); // long enough for a run that ignored the cancel to have come to its end
    if (await frame(`return d.getElementById('vp-gen-overlay').classList.contains('open')`)) throw new Error('the run went on after it was cancelled');
  });

  await step('a model that cannot be made: the reason stays in the timeline, and the steps wait to be run again', async () => {
    // Handed over with views the service does not have.
    await frame(`sessionStorage.setItem(w.PBRMAX_STORE.scopedKey('pbrmax.handoff.v1'), JSON.stringify({ from: 'atlas_studio', assetKind: 'four_view', title: '读不出参考的物体', image: '/generated/gen-not-there.png', views: { front: '/generated/gen-not-there.png', left: '/generated/gen-not-there.png' }, prompt: '一件测试物体' }))`);
    await chrome.send('Runtime.evaluate', { expression: `document.querySelector('.top-nav-item[data-nav="atlas"]').click()` }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'atlas' && d.getElementById('dock-a-create')`, '心灵宫殿');
    await chrome.send('Runtime.evaluate', { expression: `document.querySelector('.top-nav-item[data-nav="generate"]').click()` }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'generate' && d.getElementById('ws-studio') && !d.getElementById('ws-studio').classList.contains('hidden')`, 'the studio with what was handed over', 30000);
    await frame(`d.getElementById('btn-main-cta').click()`);
    await until(`d.querySelector('#rt-timeline .tl-error') && !d.getElementById('vp-gen-overlay').classList.contains('open')`, 'the failure to be said', 30000);
    const failed = await frame(`return { error: d.querySelector('#rt-timeline .tl-error').textContent, pill: d.getElementById('st-pill-txt').textContent, cta: d.getElementById('main-cta-txt').textContent, model: d.getElementById('vp-canvas').hasAttribute('data-model'), pause: d.getElementById('btn-gen-pause').classList.contains('hidden'), result: Boolean(d.querySelector('#rt-timeline .tl-result')) }`);
    if (!failed.error.includes('views.front') || !failed.pill.startsWith('方案就绪') || !failed.cta.startsWith('开始生成') || failed.model || failed.pause || failed.result) throw new Error(JSON.stringify(failed));
    await shot('06-workshop-failed');
  });

  await step('from the detail page of a four-view asset of the library,「去工坊创建 3D 资产」makes its model through the 3D API, not a sample mesh picked by a keyword', async () => {
    const summary = await frame(`return w.PBRMAX_STORE.get('landmark-pavilion').encyclopedia.summary;`);
    await chrome.send('Runtime.evaluate', { expression: `document.querySelector('.top-nav-item[data-nav="atlas"]').click()` }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'atlas' && d.querySelector('#mp-masonry .pin[data-asset-id="landmark-pavilion"]')`, '心灵宫殿 with the pavilion of the library', 30000);
    await frame(`d.querySelector('#mp-masonry .pin[data-asset-id="landmark-pavilion"]').click()`);
    await until(`d.querySelector('#mp-pin-view.open #mp-pv-ws')`, 'the detail page of the pavilion');
    const before = server.output().length;
    await frame(`d.querySelector('#mp-pv-ws').click()`);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'generate' && d.getElementById('ws-studio') && !d.getElementById('ws-studio').classList.contains('hidden') && d.querySelector('#rt-timeline .tl-step-name')`, 'the workshop with the pavilion', 30000);
    // The pavilion of the library is tagged 建筑、古风、石砖、釉面、木材、陶瓷. By keywords that is a「精准结构」named
    // after its material (青绿釉陶瓷), shown by the sample peach. With its four views by name it is a model from pictures.
    const plan = await frame(`return { steps: [...d.querySelectorAll('#rt-timeline .tl-step-name')].map((el) => el.textContent), cta: d.getElementById('main-cta-txt').textContent, said: d.getElementById('ws-studio').innerText.includes('青绿釉陶瓷') }`);
    if (!plan.steps.includes('高精主体') || plan.steps.includes('器皿结构') || !plan.cta.startsWith('开始生成 · ⚡20') || plan.said) throw new Error(JSON.stringify(plan));
    await frame(`d.getElementById('btn-main-cta').click()`);
    await eventually(() => /POST \/api\/gen3d .*views=\[\"front\",\"left\",\"right\",\"back\"\] images=0/.test(server.output().slice(before)), 'the 3D API to be asked for the pavilion from its four views');
    // What it was asked with: the four views of the library by name, and the library's own description of it.
    const asked = server.output().slice(before).split('\n').find((line) => /POST \/api\/gen3d /.test(line));
    if (!asked || !asked.includes(`prompt=${summary.slice(0, 12)}`)) throw new Error(String(asked));
    await until(`!d.getElementById('vp-gen-overlay').classList.contains('open') && d.getElementById('vp-canvas').hasAttribute('data-model') && d.querySelector('#rt-timeline .tl-result')`, 'the model in the viewport', 30000);
    const done = await frame(`return { pill: d.getElementById('st-pill-txt').textContent, result: d.querySelector('#rt-timeline .tl-result').textContent.replace(/\\s+/g, ' ').trim(), error: d.querySelector('#rt-timeline .tl-error')?.textContent ?? null, model: d.getElementById('vp-canvas').getAttribute('data-model') };`);
    if (!done.pill.startsWith('已是最新') || !done.result.includes('Tris') || !done.result.includes('UE5 资产包') || done.error || !done.model.startsWith(apiBase + '/generated/gen-')) throw new Error(JSON.stringify(done));
    // The model says what it was made of: the four views, and the description — written into the file by the stand-in, and kept by the steps after it.
    const { json } = readGlb(Buffer.from(await (await fetch(done.model)).arrayBuffer()));
    const kept = json.asset.extras.pbrmax;
    if (JSON.stringify(kept.views) !== JSON.stringify(ORDER) || kept.prompt !== summary || JSON.stringify(kept.steps) !== JSON.stringify(['retopo', 'material'])) throw new Error(JSON.stringify(kept));
    await shot('06b-workshop-library-pavilion');
  });

  await step('on the welcome page, a「形态生成」task with pictures is made by the service: the card follows it, and opening it shows the model', async () => {
    // The workshop's own front door, with nothing handed over. A picture is put in the way the main branch has
    // it: a card of the Mind Palace strip is pressed and let go where it is. (Until 2026-12-24: a「试试示例
    // 四视图」button, with four pictures.)
    await chrome.send('Runtime.evaluate', { expression: `document.querySelector('.top-nav-item[data-nav="atlas"]').click()` }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'atlas' && d.getElementById('dock-a-create')`, '心灵宫殿');
    await chrome.send('Runtime.evaluate', { expression: `document.querySelector('.top-nav-item[data-nav="generate"]').click()` }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'generate' && d.querySelector('#ws-welcome .mp-card[data-mp-id]')`, 'the welcome page of the workshop', 30000);
    await frame(`const card = d.querySelector('#ws-welcome .mp-card[data-mp-id]'); const r = card.getBoundingClientRect(); const at = { bubbles: true, cancelable: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; card.dispatchEvent(new w.PointerEvent('pointerdown', at)); w.dispatchEvent(new w.PointerEvent('pointerup', at));`);
    // The main branch's composer analyses first: the routes come after「分析需求」, and the button then confirms.
    // With something in the composer the button says the analysis is free; empty, it says so only.
    await until(`d.querySelector('#btn-wel-plan .cta-free-tag')`, 'the picture to be in the composer');
    await frame(`d.getElementById('btn-wel-plan').click()`);
    await until(`d.querySelector('.route-row[data-route="gen"]') && !d.getElementById('btn-wel-plan').disabled`, 'the routes to be worked out');
    if (!(await text('#wel-cta-txt')).includes('确认生成')) throw new Error(`the button after the analysis: ${await text('#wel-cta-txt')}`);
    await frame(`d.querySelector('.route-row[data-route="gen"]').click()`);
    await frame(`d.getElementById('btn-wel-plan').click()`);
    await until(`d.querySelector('#feed-grid .tk-card.running[data-tk-id]')`, 'the task in the feed');
    // While it runs, the card says what the service says of its job.
    await until(`/正在理解形状|正在搭建模型|正在铺上材质/.test(d.querySelector('#feed-grid .tk-card .tk-label')?.textContent || '')`, 'the card to follow the service');
    await until(`d.querySelector('#feed-grid .tk-card.done[data-tk-id]')`, 'the service to finish the model', 30000);
    const done = await frame(`const c = d.querySelector('#feed-grid .tk-card'); return { sub: c.querySelector('.tk-sub')?.textContent, fail: c.querySelector('.tk-fail')?.textContent ?? null }`);
    if (!done.sub.includes('生成接口出的模型') || done.fail) throw new Error(JSON.stringify(done));
    await frame(`d.querySelector('#feed-grid .tk-card.done[data-tk-id]').click()`);
    await until(`d.getElementById('ws-studio') && !d.getElementById('ws-studio').classList.contains('hidden') && d.getElementById('vp-canvas').hasAttribute('data-model') && d.querySelector('#rt-timeline .tl-result')`, 'the studio with the model of the task', 30000);
    const shown = await frame(`return { pill: d.getElementById('st-pill-txt').textContent, result: d.querySelector('#rt-timeline .tl-result').textContent.replace(/\\s+/g, ' ').trim(), model: d.getElementById('vp-canvas').getAttribute('data-model') }`);
    if (!shown.pill.startsWith('已是最新') || !shown.result.includes('Tris') || !shown.result.includes('GLB') || shown.result.includes('就绪') || !shown.model.startsWith(apiBase + '/generated/gen-')) throw new Error(JSON.stringify(shown));
    await shot('07-workshop-welcome-model');
  });

  await step('我的资产 lists it under「灵感」, where the main branch keeps the 2D creations', async () => {
    await chrome.send('Runtime.evaluate', { expression: `document.querySelector('.ud-item[data-nav="dashboard"]').click()` }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'dashboard' && d.querySelector('#ma-tabs [data-tab="concept"]')`, '我的资产', 30000);
    // The main branch's page opens on「市场作品」; the creations are under「灵感」(until 2026-12-24 the page opened on them).
    await frame(`d.querySelector('#ma-tabs [data-tab="concept"]').click()`);
    await until(`d.querySelector('#ma-tabs [data-tab="concept"].active') && d.body.innerText.includes(${JSON.stringify(TITLE)}) && d.querySelector('#ma-container img[src*="/generated/"]')`, '我的资产 to list the asset', 30000);
  });

  await step('the asset library shows its thumbnails', async () => {
    await chrome.send('Runtime.evaluate', { expression: `document.querySelector('.top-nav-item[data-nav="discover"]').click()` }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'discover' && d.querySelectorAll('#lib-grid img.c-still').length > 10`, 'the asset library grid', 30000);
    // The pictures are lazy, so cards out of view would never be asked for. Ask for all of them.
    await frame(`[...d.querySelectorAll('#lib-grid img.c-still')].forEach(img => { img.loading = 'eager'; })`);
    await until(`[...d.querySelectorAll('#lib-grid img.c-still')].every(img => img.complete)`, 'every thumbnail to finish loading', 30000);
    const state = await frame(`
      const images = [...d.querySelectorAll('#lib-grid img.c-still')];
      return {
        total: images.length,
        shown: images.filter(img => img.naturalWidth > 0).length,
        broken: images.filter(img => img.naturalWidth === 0).map(img => img.getAttribute('src')).slice(0, 5),
        folders: [...new Set(images.map(img => new URL(img.src).pathname.split('/')[1]))]
      }`);
    // A picture that finished loading without a size is one that failed.
    if (state.broken.length || state.shown !== state.total) throw new Error(`thumbnails: ${state.shown} of ${state.total} show; failed: ${JSON.stringify(state.broken)}`);
    if (state.folders.some((folder) => !['assets', 'pbrmax_asset_samples'].includes(folder))) throw new Error(`unexpected folders: ${state.folders}`);
    await shot('08-library');
  });
  const backToPalace = async () => {
    await chrome.send('Runtime.evaluate', { expression: `document.querySelector('.top-nav-item[data-nav="atlas"]').click()` }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'atlas' && d.getElementById('dock-a-create')`, '心灵宫殿');
    await openStudio();
  };
  // A library item as the reference of a start-screen creation: through the「+」menu, then an item of the picker.
  const pickReference = async () => {
    await frame(`d.querySelector('#studio [data-do="pick:0"]').click()`);
    await until(`d.querySelector('#studio .s-sub-wrap.open .s-pick')`, 'the library picker');
    await frame(`d.querySelector('#studio .s-sub-panel .s-pick').click()`);
    await until(`d.querySelector('#studio .s-ref-card .s-ref-status')`, 'the reference card under the description');
  };
  // A creation with its front view made, from a description.
  const frontOf = async (description) => {
    await backToStart();
    await startWith(description);
    await until(`${inWork} && ${frontShown} && ${nothingBeingMade}`, `the front view of「${description}」`, 30000);
  };
  // A creation of「我的项目」, opened from the start screen.
  const openProject = async (title) => {
    await backToStart();
    await findProject(title);
    await frame(`(${projectCard(title)}).click()`);
    await until(`${inWork}`, `the project ${title}`);
    await tileViews();
  };

  await step('a reference with a description: the reference goes along with the front view, for its shape, and lends no creation conditions', async () => {
    await backToPalace();
    await pickReference();
    // Conditions chosen show as chips under the description; the reference itself is the one with its picture.
    const inherited = await frame(`return [...d.querySelectorAll('#studio .s-in-chip:not(.is-ref) > span')].map((chip) => chip.textContent)`);
    if (inherited.length) throw new Error(`${inherited.length} creation conditions were taken over from the reference: ${inherited.join('|')}`);
    await type('#studio .s-start-input', '同样造型的青铜香炉', 'input');
    const before = mock.requests.length;
    await frame(`d.querySelector('#studio .s-flow-pill').requestSubmit()`);
    await until(`${inWork} && ${frontShown} && ${nothingBeingMade}`, 'the front made from the reference', 30000);
    if (mock.requests.length !== before + 1) throw new Error(`requests for the front view: ${mock.requests.length - before}`);
    const parts = lastParts();
    if (parts.length !== 2 || parts[0].inlineData?.mimeType !== 'image/png') throw new Error(`expected the library picture and a text, got: ${shapeOf(parts)}`);
    if (!parts[1].text.includes('同样造型的青铜香炉') || !parts[1].text.includes('SHAPE reference')) throw new Error('the description or the shape constraint is missing');
    if (parts[1].text.includes('\nMaterial: ') || parts[1].text.includes('\nCondition: ')) throw new Error('tags of the reference were sent as conditions');
    // The views after the front are built on the views before them, not on the description or the
    // reference: neither is sent again.
    await frame(`d.querySelector('#studio [data-do="stage:4"]').click()`);
    await tileViews();
    await until(`${cellsDone(4)} && ${nothingBeingMade}`, 'the four views made from the reference', 30000);
    if (mock.requests.length !== before + 4) throw new Error(`requests for the four views: ${mock.requests.length - before}`);
    const later = mock.requests.slice(before + 1, before + 4);
    if (later.some((request) => request.body.contents[0].parts.some((part) => part.text?.includes('同样造型的青铜香炉')))) throw new Error('the description was sent again for a view after the front');
    if (later[2].body.contents[0].parts.length !== 4) throw new Error(`the back view was asked for with: ${shapeOf(later[2].body.contents[0].parts)}`);
  });

  await step('a reference on its own: the front is made from the picture, and the creation is named after it', async () => {
    await backToStart();
    await pickReference();
    const reference = await frame(`return d.querySelector('#studio .s-ref-card .s-ref-status span')?.textContent.replace(/^参考图 · /, '')`);
    const before = mock.requests.length;
    await frame(`d.querySelector('#studio .s-flow-pill').requestSubmit()`);
    await until(`${inWork} && ${frontShown} && ${nothingBeingMade}`, 'the front made from the picture', 30000);
    const parts = lastParts();
    if (mock.requests.length !== before + 1 || parts.length !== 2 || parts[0].inlineData?.mimeType !== 'image/png') throw new Error(`expected the library picture and a text, got: ${shapeOf(parts)}`);
    if (parts[1].text.includes('\n\n\n同样造型') || parts[1].text.includes('SHAPE reference') === false) throw new Error(`the front of a reference on its own was asked for with: ${parts[1].text.slice(0, 300)}`);
    const record = JSON.parse(await frame(`return localStorage.getItem(${studioKey})`)).generated[0];
    if (record.title !== reference || record.prompt !== '' || record.referenceViews.length !== 1) throw new Error(JSON.stringify(record));
  });

  await step('pausing lets the view being made finish, and stops there; nothing is cut off, and going on makes the rest', async () => {
    await frontOf('锈蚀的蒸汽阀门');
    const before = mock.requests.length;
    const abortedBefore = mock.aborted;
    mock.holdAfter(before + 1); // the left view is answered at once; the right one is kept waiting
    await frame(`d.querySelector('#studio [data-do="stage:4"]').click()`);
    await tileViews();
    await eventually(() => mock.requests.length === before + 2, 'the right view to be asked for');
    await until(`d.querySelector('#studio .s-cell.is-gen .s-cell-meta')?.textContent === '右侧'`, 'the right view to be the one being made');
    await frame(`d.querySelector('#studio .s-footer-dock [data-do="pausegen"]').click()`);
    const holding = await frame(`return { dock: d.querySelector('#studio .s-footer-dock').textContent.replace(/\\s+/g, ' ').trim(), pause: Boolean(d.querySelector('#studio .s-footer-dock [data-do="pausegen"]')), cell: d.querySelector('#studio .s-cell.is-gen .s-cell-pause-btn')?.textContent, making: Boolean(d.querySelector('#studio .s-cell.is-gen')), notice: d.querySelector('#studio .s-notice').textContent }`);
    if (!holding.dock.includes('正在生成 · 3/4 右侧 · 这一张做完就停') || holding.pause || !holding.making || !holding.cell.includes('做完就停') || !holding.notice.includes('这一张做完就暂停')) throw new Error(JSON.stringify(holding));
    // The request for the view being made is still waiting at the gateway, and is not dropped.
    if (mock.aborted !== abortedBefore) throw new Error('the request for the view being made was cut off');
    await shot('06-pausing');
    mock.release();
    await until(`d.querySelector('#studio .s-footer-dock [data-do="resumegen"]')`, 'the run to stop once the view being made is there');
    await sleep(400); // long enough for a next view to have been asked for, if pausing were ignored
    if (mock.requests.length !== before + 2) throw new Error(`the back view was asked for although the run was paused: ${mock.requests.length - before - 2} more requests`);
    // Three of the four are there (the front, the left, and the right that was being made); the back waits.
    const paused = await frame(`return { dock: d.querySelector('#studio .s-footer-dock').textContent.replace(/\\s+/g, ' ').trim(), done: d.querySelectorAll('#studio .s-view .s-cell.is-done img').length, back: d.querySelector('#studio .s-view .s-cell:nth-child(4)')?.textContent.replace(/\\s+/g, ' ').trim() }`);
    if (!paused.dock.includes('已暂停 · 已保留 3/4 视图') || !paused.dock.includes('继续生成') || paused.done !== 3 || !paused.back?.includes('已暂停') || !paused.back.includes('继续生成')) throw new Error(JSON.stringify(paused));
    await frame(`d.querySelector('#studio .s-footer-dock [data-do="resumegen"]').click()`);
    await until(`${cellsDone(4)} && ${nothingBeingMade}`, 'the four views after going on', 30000);
    // Only the back view is made from here: the three that are there are not made again.
    if (mock.requests.length !== before + 3) throw new Error(`requests since going on: ${mock.requests.length - before - 2}`);
    const last = lastParts();
    if (last.filter((part) => part.inlineData).length !== 3) throw new Error(`the back view was asked for with: ${shapeOf(last)}`);
  });

  await step('closing the studio while a view is being made: that view is kept and saved, and the rest wait for「继续生成」', async () => {
    await frontOf('一尊青铜香炉');
    const before = mock.requests.length;
    const abortedBefore = mock.aborted;
    mock.holdAfter(before); // the left view, the first after the front, is kept waiting
    await frame(`d.querySelector('#studio [data-do="stage:4"]').click()`);
    await tileViews();
    await eventually(() => mock.requests.length === before + 1, 'the left view to be asked for');
    await until(`d.querySelector('#studio .s-cell.is-gen .s-cell-meta')?.textContent === '左侧'`, 'the left view to be the one being made');
    await frame(`d.querySelector('#studio [data-do="back"]').click()`);
    await until(`!d.querySelector('#studio.open')`, 'the studio to close');
    // The view being made is neither cut off nor thrown away.
    if (mock.aborted !== abortedBefore) throw new Error('the view being made was cut off when the studio was closed');
    mock.release();
    // Among the projects it ends with the front and the left view, the right and the back waiting.
    const saved = `const list = JSON.parse(localStorage.getItem(w.PBRMAX_STORE.scopedKey('pbrmax.atlas.studio.projects.v1')) || '[]'); const p = list.find((item) => (item.gen && item.gen.prompt) === '一尊青铜香炉'); return p ? p.viewStates.join() : ''`;
    let states = '';
    for (const started = Date.now(); !states.startsWith('done,done'); await sleep(100)) {
      if (Date.now() - started > 15000) throw new Error(`the project among「我的项目」: ${states}`);
      states = await frame(saved);
    }
    if (states !== 'done,done,pending,pending,idle,idle') throw new Error(`the project among「我的项目」: ${states}`);
    if (mock.requests.length !== before + 1) throw new Error(`views asked for after the studio was closed: ${mock.requests.length - before - 1}`);
    await openStudio();
    await openProject('青铜香炉');
    const kept = await frame(`return { done: d.querySelectorAll('#studio .s-view .s-cell.is-done img').length, dock: d.querySelector('#studio .s-footer-dock').textContent.replace(/\\s+/g, ' ').trim() }`);
    if (kept.done !== 2 || !kept.dock.includes('已暂停 · 已保留 2/4 视图') || !kept.dock.includes('继续生成')) throw new Error(JSON.stringify(kept));
    await frame(`d.querySelector('#studio .s-footer-dock [data-do="resumegen"]').click()`);
    await until(`${cellsDone(4)} && ${nothingBeingMade}`, 'the four views after going on', 30000);
    // Only the right and the back view are made from here.
    if (mock.requests.length !== before + 3) throw new Error(`requests since going on: ${mock.requests.length - before - 1}`);
    // Back to the steam valve, for the steps that follow.
    await openProject('锈蚀的蒸汽阀门');
    await until(`${cellsDone(4)} && ${nothingBeingMade} && !d.querySelector('#studio .s-footer-dock [data-do="resumegen"]')`, 'the steam valve with its four views');
  });

  await step('微调 of one of the four: that view alone, from the four as they are and the change', async () => {
    const before = mock.requests.length;
    const before4 = await cellSrcs();
    await frame(`d.querySelector('#studio .s-view [data-do="editview:2"]').click()`);
    await until(`!d.querySelector('#studio .s-under').hidden && d.querySelector('#studio .s-edit-chip')?.textContent.includes('右侧')`, 'the edit bar for the right view');
    await type('#studio .s-work-pill input', '手轮改成红色', 'input');
    await frame(`d.querySelector('#studio .s-work-pill').requestSubmit()`);
    await until(`${cellsDone(4)} && ${nothingBeingMade} && d.querySelector('#studio .s-view .s-cell:nth-child(3) .s-cell-badge')?.textContent === '已微调'`, 'the right view made anew', 30000);
    if (mock.requests.length !== before + 1) throw new Error(`requests for the change: ${mock.requests.length - before}`);
    const parts = lastParts();
    if (parts.length !== 5) throw new Error(`expected the four views as they are and a text, got ${shapeOf(parts)}`);
    const asStored = await asBase64(before4);
    parts.slice(0, 4).forEach((part, i) => {
      if (part.inlineData?.data !== asStored[i]) throw new Error(`the change was asked with a picture that is not the ${ORDER[i]} view as it is`);
    });
    const asked = parts[4].text;
    // The change is said once, before the view that is asked for.
    if (!asked.includes('Then the NEW views made so far, in order: none.') || !asked.includes('with this change applied: 手轮改成红色.') || !asked.includes('Generate the NEW RIGHT view: the CURRENT RIGHT view with the same change applied.')) throw new Error(`the change to one view was asked for with: ${asked.slice(0, 520)}`);
    const after = await cellSrcs();
    // Only the right view is another picture.
    if (after[2] === before4[2] || after.filter((src, i) => src !== before4[i]).length !== 1) throw new Error(JSON.stringify({ before4, after }));
    const state = await frame(`return { bar: d.querySelector('#studio .s-under').hidden, dock: d.querySelector('#studio .s-footer-dock').textContent.replace(/\\s+/g, ' ').trim(), notice: d.querySelector('#studio .s-notice').textContent }`);
    if (!state.bar || !state.dock.includes('去工坊创建 3D') || state.notice !== '已生成 V2 · 手轮改成红色（剩余 2 次免费微调）') throw new Error(JSON.stringify(state));
    await shot('07-one-view-edited');
  });

  await step('重绘 of one of the four: from every other view as it is now, the ones after it too, and not from its own picture', async () => {
    const before = mock.requests.length;
    const before4 = await cellSrcs();
    await frame(`d.querySelector('#studio .s-view [data-do="retry:1"]').click()`);
    await until(`${cellsDone(4)} && ${nothingBeingMade} && [...d.querySelectorAll('#studio .s-view .s-cell.is-done img')][1].getAttribute('src') !== ${JSON.stringify(before4[1])}`, 'the left view made again', 30000);
    const parts = lastParts();
    if (mock.requests.length !== before + 1 || parts.length !== 4) throw new Error(`expected the front, right and back views and a text, got ${shapeOf(parts)}`);
    // Every other view of the creation, in the order they are made, and not the left view itself.
    const asStored = await asBase64([before4[0], before4[2], before4[3]]);
    parts.slice(0, 3).forEach((part, i) => {
      if (part.inlineData?.data !== asStored[i]) throw new Error(`重绘 of the left view was asked with a picture that is not the ${['front', 'right', 'back'][i]} view as it is`);
    });
    const asked = parts[3].text;
    const expected = 'in order: the FRONT view, the view from 90 degrees to the RIGHT of the front, the view from directly behind. Generate the exact same subject seen from 90 degrees to the LEFT of the FRONT reference';
    if (!asked.includes(expected)) throw new Error(`重绘 of the left view was asked for with: ${asked.slice(0, 400)}`);
    if (asked.includes('CURRENT') || asked.includes('手轮改成红色') || asked.includes('锈蚀的蒸汽阀门')) throw new Error(`重绘 was asked for as a change: ${asked.slice(0, 300)}`);
    const after = await cellSrcs();
    if (after.filter((src, i) => src !== before4[i]).length !== 1 || after[1] === before4[1]) throw new Error(`more than the left view changed: ${JSON.stringify({ before4, after })}`);
    const badge = await frame(`return d.querySelector('#studio .s-view .s-cell:nth-child(2) .s-cell-badge')?.textContent`);
    if (badge !== '重绘 #1') throw new Error(`the badge of the left view: ${badge}`);
  });

  await step('重绘 of the front in a set: from the three other views, and not from its own picture or the description', async () => {
    const before = mock.requests.length;
    const before4 = await cellSrcs();
    await frame(`d.querySelector('#studio .s-view [data-do="retry:0"]').click()`);
    await until(`${cellsDone(4)} && ${nothingBeingMade} && [...d.querySelectorAll('#studio .s-view .s-cell.is-done img')][0].getAttribute('src') !== ${JSON.stringify(before4[0])}`, 'the front view made again', 30000);
    const parts = lastParts();
    if (mock.requests.length !== before + 1 || parts.length !== 4) throw new Error(`expected the left, right and back views and a text, got ${shapeOf(parts)}`);
    const asStored = await asBase64(before4.slice(1));
    parts.slice(0, 3).forEach((part, i) => {
      if (part.inlineData?.data !== asStored[i]) throw new Error(`重绘 of the front was asked with a picture that is not the ${['left', 'right', 'back'][i]} view as it is`);
    });
    const asked = parts[3].text;
    for (const expected of [
      'in order: the view from 90 degrees to the LEFT of the front, the view from 90 degrees to the RIGHT of the front, the view from directly behind. Generate the exact same subject seen from straight in front of the subject, so that its FRONT faces the camera',
      'Use a straight-on FRONT view',
      'The view from behind shows the opposite side of the subject'
    ]) {
      if (!asked.includes(expected)) throw new Error(`重绘 of the front was asked for with: ${asked.slice(0, 500)}`);
    }
    if (asked.includes('锈蚀的蒸汽阀门') || asked.includes('CURRENT') || asked.includes('SHAPE reference')) throw new Error(`重绘 of the front was asked for from the description or as a change: ${asked.slice(0, 300)}`);
    const after = await cellSrcs();
    if (after.filter((src, i) => src !== before4[i]).length !== 1 || after[0] === before4[0]) throw new Error(`more than the front view changed: ${JSON.stringify({ before4, after })}`);
  });

  await step('a material preset is a variant: the four views made again from the four as they are and the preset', async () => {
    const before = mock.requests.length;
    const before4 = await cellSrcs();
    await frame(`d.querySelector('#studio [data-do="pick:1"]').click()`);
    await until(`d.querySelector('#studio .s-sub-panel [data-do="finish:1"]')`, 'the material presets');
    await frame(`d.querySelector('#studio .s-sub-panel [data-do="finish:1"]').click()`);
    await tileViews(); // the new version opens on the main canvas
    await until(`d.querySelectorAll('#studio .s-history [data-do^="version:"]').length === 2 && ${cellsDone(4)} && ${nothingBeingMade}`, 'the second version with its four views', 30000);
    const variant = mock.requests.slice(before);
    if (variant.length !== 4) throw new Error(`requests for the variant: ${variant.length}`);
    // Every one is given the four views as they are; after the front also the new views made already.
    const expected = ['image + image + image + image + text', 'image + image + image + image + image + text', 'image + image + image + image + image + image + text', 'image + image + image + image + image + image + image + text'];
    if (variant.map((request) => shapeOf(request.body.contents[0].parts)).join(' | ') !== expected.join(' | ')) throw new Error(`requests of the variant: ${variant.map((request) => shapeOf(request.body.contents[0].parts)).join(' | ')}`);
    const asStored = await asBase64(before4);
    variant.forEach((request, index) => {
      request.body.contents[0].parts.slice(0, 4).forEach((part, i) => {
        if (part.inlineData?.data !== asStored[i]) throw new Error(`step ${index} of the variant starts with a picture that is not the ${ORDER[i]} view as it is`);
      });
      const text = request.body.contents[0].parts.at(-1).text;
      if (!text.includes('with this change applied: 通体改成松石绿的陶瓷釉面') || !text.includes('four CURRENT views')) throw new Error(`step ${index} of the variant was asked for with: ${text.slice(0, 200)}`);
      if (text.includes('SHAPE reference')) throw new Error('a variant is asked for as if the object were new');
    });
    const second = await cellSrcs();
    if (new Set([...before4, ...second]).size !== 8) throw new Error('the variant does not have four views of its own');
    const state = await frame(`return { chip: d.querySelector('#studio .s-chip-mat')?.textContent.trim(), filters: [...d.querySelectorAll('#studio .s-view .s-cell.is-done img')].map((img) => img.style.filter) }`);
    if (state.chip !== '松石绿' || !state.filters.every((filter) => filter === 'none')) throw new Error(JSON.stringify(state));
    // Back on the first version: its four views, as they were.
    await frame(`d.querySelector('#studio [data-do="version:0"]').click()`);
    await tileViews();
    await until(`[...d.querySelectorAll('#studio .s-view .s-cell.is-done img')][0].getAttribute('src') === ${JSON.stringify(before4[0])}`, 'the first version again');
    if ((await cellSrcs()).join() !== before4.join()) throw new Error('the first version changed');
  });

  await step('补全六视图: the top and the bottom are made from the front and the sides', async () => {
    const before = mock.requests.length;
    await mainCanvas();
    await until(`d.querySelector('#studio .s-filmstrip .s-film-add[data-do="stage:6"]')`, 'the way to the six views in the filmstrip');
    await frame(`d.querySelector('#studio .s-filmstrip .s-film-add[data-do="stage:6"]').click()`);
    await tileViews(6);
    await until(`${cellsDone(6)} && ${nothingBeingMade}`, 'the six views', 30000);
    const run = mock.requests.slice(before);
    const perStep = run.map((request) => request.body.contents[0].parts.filter((part) => part.inlineData).length);
    if (run.length !== 2 || perStep.join() !== '3,3') throw new Error(`requests for the top and the bottom: ${run.length}, reference images per step: ${perStep.join()}`);
    if (!run[0].body.contents[0].parts.at(-1).text.includes('TOP-DOWN view') || !run[1].body.contents[0].parts.at(-1).text.includes('the UNDERSIDE')) throw new Error('the top and the bottom were not asked for as such');
    const six = await cellSrcs();
    if (new Set(six).size !== 6 || !six.every((src) => src.startsWith(apiBase + '/generated/'))) throw new Error(JSON.stringify(six));
    await shot('08-six-views');
    await publish();
    await until(`!d.querySelector('#studio.open')`, 'the studio to close');
    const asset = await frame(`const a = w.PBRMAX_STORE.list({ owner: 'me' }).find((item) => item.title === '锈蚀的蒸汽阀门'); return { views: a.referenceViews, filter: a.finishFilter }`);
    if (asset.views.join() !== six.join() || asset.filter !== 'none') throw new Error(JSON.stringify(asset));
    // In the feed it is an asset with six views, and so in the detail view.
    await frame(`d.querySelector('#mp-masonry .pin[data-asset-id="' + w.PBRMAX_STORE.list({ owner: 'me' }).find((item) => item.title === '锈蚀的蒸汽阀门').id + '"]').click()`);
    await until(`d.querySelector('#mp-pin-view.open')`, 'the detail view');
    await frame(`d.getElementById('mp-pv-next').click()`);
    await frame(`d.querySelector('#mp-pv-back').click()`);
  });

  await step('when a view fails, the views made stay, the reason is shown, and going on makes the missing ones', async () => {
    await backToPalace();
    mock.setMode('sample');
    await frontOf('一盏黄铜煤油灯');
    // The front is there; the left view is turned away by the gateway's own error page.
    const failedAt = mock.requests.length;
    mock.setMode('html500');
    if (!(await frame(`return Boolean(d.querySelector('#studio [data-do="stage:4"]'))`))) throw new Error('no stage:4 button: '+await frame(`return JSON.stringify({ dock: d.querySelector('#studio .s-footer-dock')?.innerHTML.slice(0, 300), under: d.querySelector('#studio .s-under')?.hidden, work: Boolean(d.querySelector('#studio .s-work')), notice: d.querySelector('#studio .s-notice')?.textContent, trail: d.querySelector('#studio .s-trail')?.textContent.replace(/\\s+/g, ' ').slice(0, 200) })`));
    await frame(`d.querySelector('#studio [data-do="stage:4"]').click()`);
    await tileViews();
    await until(`d.querySelector('#studio .s-footer-dock [data-do="resumegen"]')`, 'the run to stop on the failed view');
    await sleep(300);
    const state = await frame(`return { dock: d.querySelector('#studio .s-footer-dock').textContent.replace(/\\s+/g, ' ').trim(), notice: d.querySelector('#studio .s-notice').textContent, warn: d.querySelector('#studio .s-notice').classList.contains('is-warn'), hidden: d.querySelector('#studio .s-notice').hidden, done: d.querySelectorAll('#studio .s-view .s-cell.is-done img').length, cells: [...d.querySelectorAll('#studio .s-view .s-cell')].map((cell) => cell.className.replace('s-cell ', '')) }`);
    // The run stops at the failed view: the right and back views are not asked for.
    if (mock.requests.length !== failedAt + 1) throw new Error(`requests since the failure: ${mock.requests.length - failedAt - 1}`);
    if (!state.notice.includes('中转站返回了 500') || !state.notice.includes('请求编号') || state.notice.includes('<html>')) throw new Error(`message is「${state.notice.slice(0, 200)}」`);
    // The view that failed waits, as one does after a pause, for「继续生成」; the ones behind it have not started.
    if (state.hidden || !state.warn || state.done !== 1 || state.cells.join('|') !== 'is-done|is-gen is-paused|is-wait|is-wait') throw new Error(JSON.stringify(state));
    if (!state.dock.includes('已暂停 · 已保留 1/4 视图') || !state.dock.includes('继续生成')) throw new Error(`the dock: ${state.dock}`);
    await shot('09-four-failed');
    // Going on asks for the three missing views only: the front is not made again.
    mock.setMode('sample');
    await frame(`d.querySelector('#studio .s-footer-dock [data-do="resumegen"]').click()`);
    await until(`${cellsDone(4)} && ${nothingBeingMade}`, 'the four views after going on', 30000);
    const perCall = mock.requests.slice(failedAt + 1).map((request) => request.body.contents[0].parts.filter((part) => part.inlineData).length);
    if (perCall.join() !== '1,2,3') throw new Error(`reference images per call since going on: ${perCall.join()}`);
  });

  await step('a 微调 that fails keeps the view as it was, and gives the free edit back', async () => {
    // In the work view of the brass kerosene lamp, with its four views.
    const before4 = await cellSrcs();
    const quota = await frame(`return d.querySelector('#studio .s-work-pill .s-generate').textContent.replace(/\\s+/g, ' ')`);
    if (!quota.includes('剩 3 次免费')) throw new Error(`the edits left before: ${quota}`);
    const before = mock.requests.length;
    mock.setMode('html500');
    await editView(1, '灯罩改成墨绿色');
    await until(`${failedNotice}?.textContent.includes('中转站返回了 500')`, 'the failure of the change to be reported');
    await until(`${cellsDone(4)} && ${nothingBeingMade}`, 'the four views as they were');
    if (mock.requests.length !== before + 1) throw new Error(`requests for the change: ${mock.requests.length - before}`);
    const state = await frame(`return { srcs: [...d.querySelectorAll('#studio .s-view .s-cell.is-done img')].map((img) => img.getAttribute('src')), dock: d.querySelector('#studio .s-footer-dock').textContent.replace(/\\s+/g, ' ').trim(), quota: d.querySelector('#studio .s-work-pill .s-generate').textContent.replace(/\\s+/g, ' ') }`);
    if (state.srcs.join() !== before4.join() || !state.dock.includes('去工坊创建 3D') || state.dock.includes('已暂停') || !state.quota.includes('剩 3 次免费')) throw new Error(JSON.stringify(state));
    mock.setMode('sample');
  });

  await step('content the model refuses: a readable message, and nothing is made until it is asked again', async () => {
    mock.setMode('blocked');
    await backToStart();
    const before = mock.requests.length;
    await startWith('随便一件东西');
    await until(failedNotice, 'the refusal to be reported');
    // The front alone is stopped in the middle of the view, as main shows a pause there (the dock stays empty).
    const state = await frame(`return { notice: d.querySelector('#studio .s-notice').textContent, dock: d.querySelector('#studio .s-footer-dock').textContent.replace(/\\s+/g, ' ').trim(), shown: d.querySelector('#studio .s-view img')?.getAttribute('src') ?? null, center: d.querySelector('#studio .s-single-gen[data-do="resumegen"]')?.textContent.replace(/\\s+/g, ' ').trim() ?? null }`);
    if (mock.requests.length !== before + 1) throw new Error('the run went on after the front view was refused');
    if (!state.notice.includes('内容安全') || state.dock || state.shown || !state.center?.includes('已暂停') || !state.center.includes('继续生成')) throw new Error(JSON.stringify(state));
    await shot('10-refused');
    // Going on asks again for the view; with the gateway answering, it is made.
    mock.setMode('sample');
    await frame(`d.querySelector('#studio .s-single-gen[data-do="resumegen"]').click()`);
    await until(frontShown, 'the front view after going on', 30000);
    if (mock.requests.length !== before + 2) throw new Error(`requests: ${mock.requests.length - before}`);
  });

  await step('the gateway turning a request away with its own 500 page: the message says what that means', async () => {
    // Seen for real on 2026-12-17: every request with a reference image, because of their size.
    mock.setMode('html500');
    await backToStart();
    await startWith('一盏台灯');
    await until(failedNotice, 'the failure to be reported');
    const message = await text('#studio .s-notice');
    // The reason used to be written here as "the gateway takes no body above 8 KB"; that was true of
    // one gateway only, so a 500 must not explain itself with it any more.
    if (!message.includes('中转站返回了 500') || !message.includes('请求编号') || message.includes('8 KB')) throw new Error(`message is「${message.slice(0, 160)}」`);
    // The description is still there to be changed, through「返回新建」.
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await until(`d.querySelector('#studio.open .s-start-input')`, 'the start screen');
    // What a user is told when the gateway cannot be reached at all.
    const unreachable = await frame(`return w.PBRMAX_GEN.describeError({ status: 502, message: 'Gemini network error [UND_ERR_CONNECT_TIMEOUT]', requestId: 'r9' })`);
    if (!unreachable.includes('连不上中转站') || !unreachable.includes('请求编号 r9') || unreachable.includes('UND_ERR')) throw new Error(unreachable);
    mock.setMode('sample');
  });

  await step('API not running: the message says how to start it', async () => {
    const closed = await freePort();
    await open(pageUrl(pageOrigin + PAGE, `http://127.0.0.1:${closed}`));
    await openStudio();
    await startWith('一盏台灯');
    await until(failedNotice, 'the failure to be reported');
    const message = await text('#studio .s-notice');
    if (!message.includes('连不上生成接口') || !message.includes('node index.mjs')) throw new Error(`message is「${message.slice(0, 160)}」`);
  });

  // Only meaningful when the page does not come from the API server: there, the page's own address has no API.
  if (!served) {
    await step('page from another server without ?api=: the message says what to add', async () => {
      await open(pageUrl(pageOrigin + PAGE, ''));
      await openStudio();
      await startWith('一盏台灯');
      await until(failedNotice, 'the failure to be reported');
      const message = await text('#studio .s-notice');
      if (!message.includes('?api=')) throw new Error(`message is「${message.slice(0, 160)}」`);
    });
  }

  // Opening the HTML file directly works for everything except reading another local file's pixels.
  await step('opened as a file: a description on its own still generates the front view', async () => {
    mock.setMode('sample'); // back to normal after the failures
    await open(pageUrl(FILE_PAGE, server.url));
    await openStudio();
    await startWith('一盏黄铜台灯');
    await until(`${inWork} && ${frontShown} && ${nothingBeingMade}`, 'the front view', 30000);
    const front = await frame(`return d.querySelector('#studio .s-view img')?.getAttribute('src')`);
    if (!front.startsWith(server.url + '/generated/')) throw new Error(`the front view does not come from the API given on the address: ${front}`);
  });

  await step('opened as a file: a library picture as reference is refused, and the message says why', async () => {
    await backToStart();
    await pickReference();
    await type('#studio .s-start-input', '同样造型的青铜香炉', 'input');
    await frame(`d.querySelector('#studio .s-flow-pill').requestSubmit()`);
    await until(failedNotice, 'the failure to be reported');
    const message = await text('#studio .s-notice');
    if (!message.includes('本地服务器')) throw new Error(`message is「${message.slice(0, 200)}」`);
    if (await frame(`return Boolean(d.querySelector('#studio .s-view img'))`)) throw new Error('a view was shown although the reference could not be read');
  });

  await step('no script error in the page during the flow', async () => {
    if (chrome.pageErrors.length) throw new Error(chrome.pageErrors.join('\n'));
  });
  console.log(`\n${passed} steps passed. Requests reached the fake gateway: ${mock.requests.length}.`);
} catch (err) {
  console.log(`\nstopped after ${passed} passing steps.`);
  // A failure before the first step is a setup problem: show it, there is no step line for it.
  if (passed === 0 && !seenInStep) console.log(`      ${String(err.message).split('\n').join('\n      ')}`);
  if (chrome?.pageErrors.length) console.log(`page errors seen:\n  ${chrome.pageErrors.join('\n  ')}`);
  process.exitCode = 1;
} finally {
  if (chrome) await chrome.stop();
  if (server) server.stop();
  if (statics) await statics.stop();
  await mock.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}

#!/usr/bin/env node
// Drives the built prototype in headless Chrome through Mind Palace「创作资产」:
// describe → generate → adjust → publish → reload → continue to the workshop → My Assets,
// then in the workshop: 生成 3D through the API, stopping it, and its failures,
// then the failures of the studio (content blocked, API unreachable) and what changes when the page is
// opened as a file.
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
    if (message.method === 'Runtime.exceptionThrown') pageErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      pageErrors.push(message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' '));
    }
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

// Runs code inside the embedded page and returns its value.
const frame = (body) => chrome.send('Runtime.evaluate', { expression: `(() => { const f = document.getElementById('irise-prototype-frame'); const w = f && f.contentWindow, d = f && f.contentDocument; ${body} })()`, returnByValue: true }, sessionId)
  .then(({ result, exceptionDetails }) => {
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  });
const type = (selector, value, event) => frame(`const el = d.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('not in the page: ' + ${JSON.stringify(selector)}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new w.Event(${JSON.stringify(event)}, { bubbles: true }));`);
const submit = () => frame(`d.querySelector('#studio .s-compose').requestSubmit()`);
const text = (selector) => frame(`return d.querySelector(${JSON.stringify(selector)})?.textContent ?? null`);
// The work view showing a generated image, and the buttons that turn or grid a creation with four views.
const inWorkView = () => `d.querySelector('#studio .s-main') && d.querySelector('#studio .s-view img')?.src.includes('/generated/')`;
const angleControlsShown = `d.querySelector('#studio .s-main') && [...d.querySelectorAll('#studio .s-angle,#studio .s-four-btn')].some(el => !el.hidden)`;
// A four-view run that failed says why in its panel, with the buttons to go on or to go back.
const failedInPanel = `d.querySelector('#studio .s-four-status.is-warn')`;
const panelButtons = () => frame(`return [...d.querySelectorAll('#studio .s-four-actions button')].map(button => button.textContent)`);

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
  server = await startServer({ PORT: API_PORT, GEMINI_API_KEY: TEST_KEY, GEMINI_BASE_URL: mock.url, IMAGE_DIR: path.join(tmp, 'images'), GENCONCEPT_RATE_MAX: '1000', GEMINI_MODEL: 'gemini-3.1-flash-image-preview', LOG_DIR: '', MODEL3D_PLACEHOLDER_DELAY_MS: '3000' });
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
    await chrome.send('Page.navigate', { url }, sessionId);
    await until(`d && d.getElementById('dock-a-create') && w.PBRMAX_GEN`, '心灵宫殿 to load', 30000);
  };

  await step(served && lan ? 'open 心灵宫殿 from the API server at its LAN address' : 'open 心灵宫殿 and reach the API', async () => {
    await open(pageUrl(pageOrigin + PAGE, served ? '' : server.url));
    // Served by the API, the page uses its own address; otherwise it uses the one on the URL.
    const expected = served ? pageOrigin : server.url;
    const base = await frame('return w.PBRMAX_GEN.baseUrl()');
    if (base !== expected) throw new Error(`API address is ${base}, expected ${expected}`);
  });

  await step('describe an object and choose creation conditions', async () => {
    await frame(`d.getElementById('dock-a-create').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the studio to open');
    // Four views are the one way of generating from the start screen: there is no switch to a single image.
    const start = await frame(`return { switch: d.querySelector('#studio .s-modes'), ways: d.querySelectorAll('#studio input[name="s-mode"]').length, button: d.querySelector('#studio .s-compose button[type="submit"]').textContent, hint: d.querySelector('#studio .s-mode-hint').textContent, trialDisabled: d.querySelector('#studio .s-test-btn').disabled, trialHidden: d.querySelector('#studio .s-test-btn').hidden }`);
    if (start.switch || start.ways || !start.button.includes('生成四视图') || !start.hint.includes('随时可以停')) throw new Error(JSON.stringify(start));
    // No four views were ever made here: the trial run is offered, but it has nothing to show.
    if (!start.trialDisabled || start.trialHidden || !start.hint.includes('真实生成过一次')) throw new Error(JSON.stringify(start));
    await type('#studio textarea', DESCRIPTION, 'input');
    await type('#studio select[data-dim="material"]', 'ceramic', 'change');
    await type('#studio select[data-dim="condition"]', 'weathered', 'change');
    await shot('01-start');
  });

  let assetId;
  await step('generate: four views come from the API and show in the studio', async () => {
    await submit();
    await until(`${inWorkView()} && ${angleControlsShown}`, 'the four views in the work view', 30000);
    const saved = await frame(`const record = JSON.parse(localStorage.getItem('pbrmax.atlas.studio.test.v1')).generated[0]; return { id: record.id, views: record.referenceViews }`);
    assetId = saved.id;
    const title = await text('#studio .s-target-title');
    if (title !== '宋代破损青瓷长颈瓶') throw new Error(`title is「${title}」`);
    if (saved.views.length !== 4 || new Set(saved.views).size !== 4 || !saved.views.every((src) => src.startsWith(apiBase + '/generated/'))) throw new Error(JSON.stringify(saved.views));
    const disabled = await frame(`return d.querySelector('#studio .s-compose button[type="submit"]').disabled`);
    if (disabled) throw new Error('the submit button is still disabled after generating');
    // What went to the API for the front view: the first of four requests, text only.
    const { body } = mock.requests.at(-4);
    const sent = body.contents[0].parts;
    if (sent.length !== 1 || !sent[0].text) throw new Error(`expected text only, got ${JSON.stringify(sent).slice(0, 120)}`);
    for (const expected of [DESCRIPTION, 'Material: ceramic, with a glaze layer', 'Condition: weathered, with erosion', 'The following rules are mandatory', 'straight-on FRONT view', 'fully transparent']) {
      if (!sent[0].text.includes(expected)) throw new Error(`prompt is missing「${expected}」`);
    }
    if (sent[0].text.includes('Style:')) throw new Error('a style was sent although none was chosen');
    // The saved creation holds the addresses, not the images.
    const stored = await frame(`return localStorage.getItem('pbrmax.atlas.studio.test.v1').length`);
    if (stored > 5000) throw new Error(`saved creation is ${stored} characters: it should hold addresses only`);
    await shot('02-generated');
  });

  await step('adjust: a variant is four new views, made from the four views as they are and the description', async () => {
    const before = mock.requests.length;
    await type('#studio .s-compose input', '瓶身加一些金色纹路', 'input');
    await submit();
    await until(`d.querySelector('#studio .s-four h2')?.textContent.includes('变体')`, 'the panel of the variant');
    await until(`${inWorkView()} && ${angleControlsShown} && d.querySelector('#studio .s-target-sub').textContent.startsWith('V2')`, 'the variant as the second version', 30000);
    // Four calls. Every one is given the four views as they are; after the front also the new views made
    // already. The description goes with every call.
    const variant = mock.requests.slice(before);
    const shape = variant.map((request) => request.body.contents[0].parts.map((part) => (part.inlineData ? 'image' : 'text')).join(' + '));
    const expected = ['image + image + image + image + text', 'image + image + image + image + image + text', 'image + image + image + image + image + image + text', 'image + image + image + image + image + image + image + text'];
    if (shape.join(' | ') !== expected.join(' | ')) throw new Error(`requests of the variant: ${shape.join(' | ')}`);
    for (const [index, request] of variant.entries()) {
      const text = request.body.contents[0].parts.at(-1).text;
      if (!text.includes('with this change applied: 瓶身加一些金色纹路.') || !text.includes('four CURRENT views')) throw new Error(`step ${index} of the variant was asked with: ${text.slice(0, 120)}`);
      if (text.includes('SHAPE reference')) throw new Error('a variant is asked for as if the object were new');
    }
    if (!variant[0].body.contents[0].parts.at(-1).text.includes('Generate its NEW FRONT view: the CURRENT FRONT view with this change applied: 瓶身加一些金色纹路.')) throw new Error('the front of the variant is not the current front with the change applied');
    if (!variant[3].body.contents[0].parts.at(-1).text.includes('Generate the NEW BACK view: the CURRENT BACK view with the same change applied.')) throw new Error('the back of the variant is not the current back with the change applied');
    // The views the service made are named by their address: the four of the first version, in their order.
    const stored = await frame(`const data = JSON.parse(localStorage.getItem('pbrmax.atlas.studio.test.v1')); const first = data.generated.find((record) => record.id === data.versions[0].id); const second = data.generated.find((record) => record.id === data.versions[1].id); return { parents: data.versions.map((version) => version.parent), first: first.referenceViews, second: { views: second.referenceViews, prompt: second.prompt, title: second.title, material: second.worldTags.material, condition: second.worldTags.condition, test: Boolean(second.test) } }`);
    // …and every step starts with exactly the four views of the first version, in their order. (What the
    // gateway is given is the service's own request, so this is compared picture by picture.)
    const asStored = await Promise.all(stored.first.map((url) => fetch(url).then((response) => response.arrayBuffer()).then((buffer) => Buffer.from(buffer).toString('base64'))));
    for (const [index, request] of variant.entries()) {
        request.body.contents[0].parts.slice(0, 4).forEach((part, i) => {
          if (part.inlineData?.data !== asStored[i]) throw new Error(`step ${index} of the variant starts with a picture that is not the ${['front', 'left', 'right', 'back'][i]} view of the first version`);
        });
      }
    // A second version under the first, that keeps the object's name and the creation's conditions.
    if (JSON.stringify(stored.parents) !== '[-1,0]') throw new Error(`parents of the versions: ${JSON.stringify(stored.parents)}`);
    if (stored.second.views.length !== 4 || new Set([...stored.first, ...stored.second.views]).size !== 8) throw new Error('the variant does not have four views of its own');
    const second = stored.second;
    if (second.title !== '宋代破损青瓷长颈瓶' || second.prompt !== '瓶身加一些金色纹路' || second.material !== 'ceramic' || second.condition !== 'weathered' || second.test) throw new Error(JSON.stringify(second));
    if ((await text('#studio .s-target-title')) !== '宋代破损青瓷长颈瓶') throw new Error('the variant changed the name of the object');
    await frame(`d.querySelector('#studio [data-do="version:0"]').click()`);
    await until(`d.querySelector('#studio .s-target-sub').textContent.startsWith('V1')`, 'to switch back to V1');
  });

  await step('before publishing, the image is not in the library yet', async () => {
    const stored = await frame(`return w.PBRMAX_STORE.get(${JSON.stringify(assetId)})`);
    if (stored !== null) throw new Error('the draft is already a library asset');
  });

  await step('publish to 心灵宫殿: it becomes an asset with the addresses of its four views', async () => {
    await frame(`d.querySelector('#studio [data-do="save"]').click()`);
    await until(`!d.querySelector('#studio.open') && d.querySelector('#mp-masonry .pin[data-asset-id=${JSON.stringify(assetId)}]')`, 'the new pin in the feed');
    const asset = await frame(`const a = w.PBRMAX_STORE.get(${JSON.stringify(assetId)}); return { isPublic: a.isPublic, stage: a.stage, image: a.image, views: a.referenceViews.length, distinct: new Set(a.referenceViews).size, prompt: a.prompt, gen: Boolean(a.gen), material: a.worldTags.material, condition: a.worldTags.condition }`);
    const expected = { isPublic: true, stage: 'concept', image: `${apiBase}/generated/`, views: 4, distinct: 4, prompt: DESCRIPTION, gen: true, material: 'ceramic', condition: 'weathered' };
    for (const [key, value] of Object.entries(expected)) {
      if (key === 'image' ? !asset.image.startsWith(value) : asset[key] !== value) throw new Error(`${key} is ${JSON.stringify(asset[key])}, expected ${JSON.stringify(value)}`);
    }
    await shot('03-published');
  });

  await step('the detail view lets it be turned, as an asset with four views', async () => {
    await frame(`d.querySelector('#mp-masonry .pin[data-asset-id=${JSON.stringify(assetId)}]').click()`);
    await until(`d.querySelector('#iv.open')`, 'the detail view');
    const shown = await frame(`return [...d.querySelectorAll('#iv .iv-angle,#iv .iv-direction')].some(el => getComputedStyle(el).display !== 'none')`);
    if (!shown) throw new Error('angle buttons are hidden for an asset with four views');
    await frame(`d.getElementById('iv-back').click()`);
  });

  await step('after a reload the creation is still there', async () => {
    await open(pageUrl(pageOrigin + PAGE, served ? '' : server.url));
    await frame(`d.getElementById('dock-a-create').click()`);
    await until(`d.querySelector('#studio.open [data-do="resume"]')`, '「继续上次创作」');
    await frame(`d.querySelector('#studio [data-do="resume"]').click()`);
    await until(`d.querySelector('#studio .s-view img')?.src.startsWith(${JSON.stringify(apiBase + '/generated/')})`, 'the saved image to come back');
  });

  await step('去工坊创建 3D: the four views reach the workshop as a four-view input', async () => {
    await frame(`d.querySelector('#studio [data-do="send"]').click()`);
    // The workshop reads the hand-off, drops it, and shows the four views as one picture.
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'generate' && d.querySelector('img[alt="正面 / 左侧 / 右侧 / 背面 (4-View)"]')`, 'the workshop to show the four views', 30000);
    await shot('04-workshop');
  });

  // ---- The workshop makes the 3D model through the API (since 2026-12-21; it was simulated before) ----
  const imagesDir = path.join(tmp, 'images');
  const modelsOnDisk = () => fs.readdirSync(imagesDir).filter((name) => name.endsWith('.glb')).length;
  // What the generate node says and offers.
  const generateNode = () => frame(`const button = [...d.querySelectorAll('[data-node-id="gen"] button')].find(b => /生成 3D ·|重新生成 ·|生成中…/.test(b.textContent)); if (!button) return null; const node = button.closest('[data-node-id]'); return { disabled: button.disabled, label: button.textContent.trim(), status: node.textContent.replace(/\s+/g, ' ').trim().slice(-60) }`);
  const clickGenerate = () => frame(`[...d.querySelectorAll('[data-node-id="gen"] button')].find(b => /生成 3D ·|重新生成 ·/.test(b.textContent)).click()`);
  const stopButton = `d.querySelector('[data-viewport-ui][type="button"]')?.textContent.includes('停止，不要这个模型了')`;
  const jobLines = () => server.output().split('\n').filter((line) => /JOB \/api\/gen3d\/m3d-/.test(line));
  const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  // Where a model's canvas has something drawn: read back in the frame after it was drawn (a WebGL
  // canvas keeps its picture only until the frame is over). Gives the share of pixels that are not
  // see-through, and where they lie: [left, top, right, bottom] as parts of the canvas, 0 to 1.
  const drawnOn = async (selector) => {
    // (The canvas's own size is kept in `cw` and `ch`: `w` is the page.)
    // The page's own requestAnimationFrame: the top window's callbacks run before the page's in every frame,
    // so a read taken from there comes before the viewer has drawn.
    await frame(`w.__drawn = null; w.requestAnimationFrame(function () { const c = d.querySelector(${JSON.stringify(selector)}); if (!c || c.getAttribute('data-model-ready') !== '1') { w.__drawn = false; return; } const gl = c.getContext('webgl'); const cw = c.width, ch = c.height, step = Math.max(1, Math.floor(cw / 90)); const px = new Uint8Array(4); let opaque = 0, samples = 0, left = 1, top = 1, right = 0, bottom = 0, brightest = 0; for (let y = step >> 1; y < ch; y += step) for (let x = step >> 1; x < cw; x += step) { gl.readPixels(x, ch - 1 - y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); samples++; if (px[3] < 40) continue; opaque++; brightest = Math.max(brightest, px[0], px[1], px[2]); left = Math.min(left, x / cw); right = Math.max(right, x / cw); top = Math.min(top, y / ch); bottom = Math.max(bottom, y / ch); } w.__drawn = { size: [cw, ch], share: opaque / samples, box: [left, top, right, bottom].map(function (v) { return +v.toFixed(2); }), brightest }; });`);
    await until(`w.__drawn !== null`, 'the pixels of the model to be read back', 5000);
    return frame(`return w.__drawn`);
  };
  // Opens the workshop with views handed over by Mind Palace, as the atlas page hands them over.
  const openWorkshopWith = async (api, prompt) => {
    // From the page's own address, so that the hand-off is left where the workshop reads it.
    await chrome.send('Page.navigate', { url: pageUrl(pageOrigin + PAGE, served ? '' : api) }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'atlas' && w.PBRMAX_STORE`, '心灵宫殿 to load', 30000);
    await frame(`localStorage.setItem('pbrmax.handoff.v1', JSON.stringify({ assetId: 'handoff-' + Date.now(), mode: 'four_view', from: 'atlas_studio', worldTags: {}, title: ${JSON.stringify(prompt)}, prompt: ${JSON.stringify(prompt)}, views: { front: '/assets/everyday-cutouts/mug/front.png', left: '/assets/everyday-cutouts/mug/left.png' }, viewNames: ['front', 'left'], image: 'data:image/png;base64,${PNG_1X1}', studioSheet: '', scanMatName: '原始外观', scanLightName: '正面、左侧' }))`);
    // …and on to the workshop by its place in the top bar, as a user goes there.
    await chrome.send('Runtime.evaluate', { expression: `document.querySelector('.top-nav-item[data-nav="generate"]').click()` }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'generate' && w.PBRMAX_GEN && w.PBRMAX_MODEL`, 'the workshop to load', 30000);
    await until(`d.querySelector('img[alt="正面 / 左侧 (2-View)"]')`, 'the workshop with the handed-over views', 30000);
  };

  await step('工坊生成 3D: the views go to the API by name, and the model it makes shows in the workshop', async () => {
    // The generate node offers a model from the pictures alone: no library asset has to be chosen.
    const offered = await generateNode();
    if (!offered || offered.disabled || !offered.label.includes('生成 3D ·')) throw new Error(JSON.stringify(offered));
    const filesBefore = modelsOnDisk();
    const jobsBefore = jobLines().length;
    // A download is a click on a link to the file: kept, not followed.
    await frame(`w.__downloads = []; w.HTMLAnchorElement.prototype.click = function () { w.__downloads.push({ href: this.href, download: this.download }); };`);
    await clickGenerate();

    // While it is being made: the node and the viewport say what the service says of it, and it can be stopped.
    await until(`d.querySelector('[data-node-id="gen"]').textContent.includes('正在')`, 'the node to say that a model is being made');
    const starting = await generateNode();
    // It cannot be started twice; the percentage is the service's, not a guess.
    if (!starting.disabled || !starting.label.includes('生成中…') || !starting.status.includes('正在')) throw new Error(JSON.stringify(starting));
    if (!(await frame(`return ${stopButton}`))) throw new Error('the model cannot be stopped while it is being made');
    // The service was asked with the four views by name and the description, and nothing else.
    const asked = server.output().split('\n').filter((line) => / 202 POST \/api\/gen3d /.test(line)).length;
    if (asked !== jobsBefore + 1) throw new Error(`requests to /api/gen3d: ${asked - jobsBefore}`);
    const request = server.output().split('\n').filter((line) => / 202 POST \/api\/gen3d /.test(line)).at(-1);
    for (const expected of ['route=gen3d', 'provider=placeholder', 'views=["front","left","right","back"]', 'images=0', 'prompt=宋代破损青瓷长颈瓶']) {
      if (!request.includes(expected)) throw new Error(`the request's log line is missing「${expected}」: ${request}`);
    }
    // The page asks the service how the job is, instead of guessing.
    await eventually(() => jobLines().length === jobsBefore + 1, 'the job to be over on the service', 20000);
    await until(`d.querySelector('canvas[data-model-stage][data-model-ready]')`, 'the model in the viewport', 30000);

    // The result: a model the service keeps, drawn in the viewport, listed on the node, and the user's.
    const done = await generateNode();
    if (done.disabled || !done.label.includes('重新生成 ·') || !done.status.includes('已完成 100%')) throw new Error(JSON.stringify(done));
    if (await frame(`return ${stopButton}`)) throw new Error('the stop button is still there');
    const stage = await frame(`const canvas = d.querySelector('canvas[data-model-stage]'); return { ready: canvas.getAttribute('data-model-ready'), error: canvas.getAttribute('data-model-error'), url: canvas.getAttribute('data-model-stage') }`);
    if (stage.error) throw new Error(`the model could not be read: ${stage.error}`);
    if (!stage.url.endsWith('.glb') || !stage.url.startsWith(apiBase + '/generated/')) throw new Error(JSON.stringify(stage));
    const job = jobLines().at(-1);
    if (!/ 200 JOB \/api\/gen3d\//.test(job) || !/modelBytes=\d+/.test(job) || !/vertices=\d+/.test(job)) throw new Error(job);
    if (modelsOnDisk() !== filesBefore + 1) throw new Error('the model is not on the service');
    const model = await fetch(stage.url);
    if (model.status !== 200 || model.headers.get('content-type') !== 'model/gltf-binary') throw new Error(`fetching the model: ${model.status} ${model.headers.get('content-type')}`);
    const mine = await frame(`return w.PBRMAX_STORE.list({ owner: 'me' }).filter(x => x.stage === 'ai3d' && x.modelUrl).map(x => ({ title: x.title, format: x.modelFormat, url: x.modelUrl }))`);
    if (mine.length !== 1 || mine[0].title !== '宋代破损青瓷长颈瓶' || mine[0].format !== 'GLB' || !mine[0].url.endsWith('.glb')) throw new Error(JSON.stringify(mine));
    // The output node shows it too, and the viewport says how many faces it has.
    await until(`d.querySelector('[data-node-id="output"] canvas[data-model-stage]')`, 'the model on the output node');
    const footer = await frame(`return d.querySelector('[aria-label="3D 视口"]').textContent.replace(/\\s+/g, ' ')`);
    if (!/\d+(\.\d+)?K 面/.test(footer)) throw new Error(`the viewport does not say how many faces the model has: ${footer.slice(-80)}`);
    // The picture grows into the model: wireframe, white model, then its surface.
    await until(`d.querySelector('canvas[data-model-stage][data-model-grown="1"]')`, 'the model to have grown into place', 15000);
    // It is drawn, not only mounted: where the picture is not see-through lies in the middle of the canvas, and
    // the output node's small copy has something on it too. (Checked by reading pixels back: nobody looks.)
    const drawn = await drawnOn('[aria-label="3D 视口"] canvas[data-model-stage]');
    if (!drawn) throw new Error('the model in the viewport was not drawn (is there WebGL?)');
    const [drawnLeft, drawnTop, drawnRight, drawnBottom] = drawn.box;
    // Nothing of it is cut off: it keeps clear of all four edges, however it is turned when this is read.
    if (drawn.share < 0.1 || drawnLeft < 0.12 || drawnRight > 0.88 || drawnTop < 0.04 || drawnBottom > 0.93 || Math.abs((drawnLeft + drawnRight) / 2 - 0.5) > 0.08 || drawn.brightest < 90) {
      throw new Error(`what is drawn in the viewport: ${JSON.stringify(drawn)}`);
    }
    const thumb = await drawnOn('[data-node-id="output"] canvas[data-model-stage]');
    if (!thumb || thumb.share < 0.12 || thumb.share > 0.85) throw new Error(`what is drawn on the output node: ${JSON.stringify(thumb)}`);
    console.log(`      model on the stage: ${Math.round(drawn.share * 100)}% of it, from x ${drawnLeft} to ${drawnRight}, y ${drawnTop} to ${drawnBottom}; brightest channel ${drawn.brightest}; on the output node ${Math.round(thumb.share * 100)}%`);
    await shot('13-workshop-model');

    // Downloading gets the file the service keeps, under the name of the result.
    await frame(`[...d.querySelectorAll('[data-node-id="output"] button')].find(b => /下载/.test(b.textContent)).click()`);
    const downloads = await frame(`return w.__downloads.slice()`);
    if (downloads.length !== 1 || !downloads[0].href.endsWith('.glb') || downloads[0].download !== '宋代破损青瓷长颈瓶.glb') throw new Error(JSON.stringify(downloads));

    // The result in full: what the model is, and no source asset to compare it with.
    await frame(`d.querySelector('[aria-label="打开生成结果全屏预览"]').click()`);
    await until(`d.querySelector('aside[aria-label="生成结果操作"]')`, 'the result in full', 10000);
    const aside = await frame(`return { text: d.querySelector('aside[aria-label="生成结果操作"]').textContent.replace(/\\s+/g, ' '), compare: d.querySelector('[aria-label="3D 视口"]').textContent.includes('对比对象'), stages: d.querySelectorAll('canvas[data-model-stage]').length }`);
    for (const expected of ['面数', 'GLB · ', '生成接口 · 占位模型']) {
      if (!aside.text.includes(expected)) throw new Error(`the side panel of the result is missing「${expected}」: ${aside.text.slice(0, 300)}`);
    }
    if (aside.compare) throw new Error('a model made from pictures offers to compare it with source assets it does not have');
    await shot('14-workshop-result');
    await frame(`d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await until(`!d.querySelector('aside[aria-label="生成结果操作"]')`, 'back to the canvas');
  });

  await step('工坊生成 3D: a model being made can be stopped, and the service stops making it', async () => {
    const filesBefore = modelsOnDisk();
    const jobsBefore = jobLines().length;
    await clickGenerate();
    await until(`d.querySelector('[data-node-id="gen"]').textContent.includes('正在')`, 'the node to say that a model is being made');
    await frame(`[...d.querySelectorAll('[data-viewport-ui][type="button"]')].find(b => b.textContent.includes('停止，不要这个模型了')).click()`);
    // Back to the model there was: nothing changed for the user, and nothing is still being made.
    const said = await text('.fixed.bottom-6');
    const after = await generateNode();
    if (after.disabled || !after.label.includes('重新生成 ·') || after.status.includes('正在')) throw new Error(JSON.stringify(after));
    if (await frame(`return ${stopButton}`)) throw new Error('the stop button is still there');
    if (!String(said).includes('已停止')) throw new Error(`stopping is not confirmed:「${said}」`);
    // The service is told too: the job ends as cancelled, and leaves no model.
    await eventually(() => jobLines().length === jobsBefore + 1, 'the cancelled job to be written down', 10000);
    if (!/ 499 JOB \/api\/gen3d\//.test(jobLines().at(-1))) throw new Error(jobLines().at(-1));
    await sleep(3600); // longer than the stand-in takes: it must not finish all the same
    if (modelsOnDisk() !== filesBefore) throw new Error('a model was made for a job that was stopped');
    const still = await generateNode();
    if (!still.label.includes('重新生成 ·') || still.status.includes('正在')) throw new Error(JSON.stringify(still));
  });

  await step('我的资产 lists it under 2D', async () => {
    await chrome.send('Runtime.evaluate', { expression: `document.querySelector('.ud-item[data-nav="dashboard"]').click()` }, sessionId);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'dashboard' && d.body.innerText.includes('宋代破损青瓷长颈瓶') && d.querySelector('img[src*="/generated/"]')`, '我的资产 to list the asset', 30000);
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
    await frame(`d.getElementById('dock-a-create').click()`);
    await until(`d.querySelector('#studio.open')`, 'the studio to open');
  };
  const pickReference = async () => {
    await until(`d.querySelector('#studio .s-pick-ref-btn')`, 'the start screen');
    await frame(`d.querySelector('#studio .s-pick-ref-btn').click()`);
    await until(`d.querySelector('#studio .s-sub-wrap.open .s-pick')`, 'the library picker');
    await frame(`d.querySelector('#studio .s-sub-panel .s-pick').click()`);
  };

  await step('a reference on its own is still the free library preview, and lends no creation conditions', async () => {
    await backToPalace();
    await pickReference();
    const inherited = await frame(`return [...d.querySelectorAll('#studio select[data-dim]')].filter(el => el.value).length`);
    if (inherited) throw new Error(`${inherited} creation conditions were taken over from the reference`);
    const before = mock.requests.length;
    await submit();
    await until(`d.querySelector('#studio .s-main') && d.querySelector('#studio .s-view img')?.src.includes('/assets/')`, 'the library preview');
    if (mock.requests.length !== before) throw new Error('the free preview called the API');
  });

  await step('a variant of a library asset: its four views go in as they are, with the description', async () => {
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    // A library item that has four views of its own, loaded as the free preview.
    await frame(`d.querySelector('#studio .s-pick-ref-btn').click()`);
    await until(`d.querySelector('#studio .s-sub-wrap.open .s-pick')`, 'the library picker');
    await frame(`[...d.querySelectorAll('#studio .s-sub-panel .s-pick')].find((button) => button.textContent.includes('复古便携相机')).click()`);
    await submit();
    await until(`d.querySelector('#studio .s-main') && d.querySelector('#studio .s-view img')?.src.includes('/assets/')`, 'the library preview');
    const before = mock.requests.length;
    await type('#studio .s-compose input', '改成青铜', 'input');
    await submit();
    await until(`${inWorkView()} && ${angleControlsShown} && d.querySelector('#studio .s-target-sub').textContent.startsWith('V2')`, 'the variant of the library asset', 30000);
    const variant = mock.requests.slice(before);
    if (variant.length !== 4) throw new Error(`requests for the variant: ${variant.length}`);
    // The library's pictures are not this service's, so each goes in as the image itself, with every step.
    for (const request of variant) {
      const pictures = request.body.contents[0].parts.slice(0, 4);
      if (pictures.length !== 4 || !pictures.every((part) => part.inlineData?.mimeType === 'image/png' && part.inlineData.data.length > 1000)) throw new Error(`the four views of the library as sent to step ${variant.indexOf(request)}: ${JSON.stringify(pictures.map((part) => part.inlineData?.mimeType || 'text'))}`);
      if (!request.body.contents[0].parts.at(-1).text.includes('with this change applied: 改成青铜.')) throw new Error('a step of the variant was asked for without the description');
    }
    const shown = await frame(`return { title: d.querySelector('#studio .s-target-title').textContent, versions: d.querySelectorAll('#studio .s-history [data-do^="version:"]').length }`);
    if (shown.title !== '复古便携相机' || shown.versions !== 2) throw new Error(JSON.stringify(shown));
  });

  await step('a reference with a description: the reference goes along with the front view, for its shape', async () => {
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await pickReference();
    await type('#studio textarea', '同样造型的青铜香炉', 'input');
    const before = mock.requests.length;
    await submit();
    await until(`${inWorkView()} && ${angleControlsShown}`, 'the four views made from the reference', 30000);
    if (mock.requests.length !== before + 4) throw new Error(`requests for the four views: ${mock.requests.length - before}`);
    const parts = mock.requests[before].body.contents[0].parts;
    const shape = parts.map((part) => (part.inlineData ? `image ${part.inlineData.mimeType}` : `text "${String(part.text).slice(0, 24)}…"`)).join(' + ');
    if (parts.length !== 2 || parts[0].inlineData?.mimeType !== 'image/png') throw new Error(`expected the library picture and a text, got: ${shape}`);
    if (!parts[1].text.includes('同样造型的青铜香炉') || !parts[1].text.includes('SHAPE reference')) throw new Error('the description or the shape constraint is missing');
    if (parts[1].text.includes('\nMaterial: ') || parts[1].text.includes('\nCondition: ')) throw new Error('tags of the reference were sent as conditions');
    // The views after the front are built on the views before them, not on the description or the
    // reference: neither is sent again. (Until 2026-12-18 the reference went with every view, and the
    // service turned the second one down.)
    const later = mock.requests.slice(before + 1, before + 4);
    if (later.some((request) => request.body.refs || request.body.refMode)) throw new Error('the reference picture was sent again for a view after the front');
    const last = later[2].body.contents[0].parts;
    if (last.length !== 4 || last.some((part) => part.text?.includes('同样造型的青铜香炉'))) throw new Error(`the back view was asked for with: ${JSON.stringify(last).slice(0, 160)}`);
  });

  await step('four views step by step: the front shows up at once, while the next view is being made', async () => {
    await backToPalace();
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    const wording = await frame(`return { hint: d.querySelector('#studio .s-mode-hint').textContent, button: d.querySelector('#studio .s-compose button[type="submit"]').textContent }`);
    if (!wording.hint.includes('随时可以停') || !wording.button.includes('生成四视图')) throw new Error(JSON.stringify(wording));
    // The model answers the front at once and then keeps the left view waiting.
    const before = mock.requests.length;
    mock.setMode('sample');
    mock.holdAfter(before + 1);
    await type('#studio textarea', '锈蚀的蒸汽阀门', 'input');
    await submit();
    await until(`d.querySelector('#studio .s-four-cell[data-view="front"] img')?.src.includes('/generated/')`, 'the front view in its cell');
    await eventually(() => mock.requests.length === before + 2, 'the left view to be asked for');
    const progress = await frame(`return { status: d.querySelector('#studio .s-four-status').textContent, cells: [...d.querySelectorAll('#studio .s-four-cell')].map(cell => cell.querySelector('span').textContent) }`);
    if (!progress.status.includes('已生成') || !progress.status.includes('左侧')) throw new Error(JSON.stringify(progress));
    if (progress.cells.join('|') !== '正面|左侧 · 生成中|右侧|背面') throw new Error(JSON.stringify(progress));
    // The front was asked for with the description, facing the camera.
    const front = mock.requests[before].body.contents[0].parts;
    if (front.length !== 1 || !front[0].text.includes('锈蚀的蒸汽阀门') || !front[0].text.includes('straight-on FRONT view')) throw new Error(JSON.stringify(front).slice(0, 300));
    // The grid takes the room there is (it used to be fixed at 215 × 180 pixels) and its cells are square.
    const cell = await frame(`const r = d.querySelector('#studio .s-four-cell').getBoundingClientRect(); return { w: r.width, h: r.height }`);
    if (cell.w < 285 || Math.abs(cell.w - cell.h) > 2) throw new Error(`a cell is ${cell.w} × ${cell.h}`);
    await shot('05-four-in-progress');

    // A view that is there can be enlarged while the next one is still being made.
    await frame(`d.querySelector('#studio .s-four-cell[data-view="front"]').click()`);
    await until(`d.querySelector('#studio .s-zoom:not([hidden]) img')?.naturalWidth > 0`, 'the enlarged view');
    const enlarged = await frame(`const big = d.querySelector('#studio .s-zoom img'); return { same: big.getAttribute('src') === d.querySelector('#studio .s-four-cell[data-view="front"] img').getAttribute('src'), w: big.getBoundingClientRect().width, caption: d.querySelector('#studio .s-zoom-cap').textContent }`);
    if (!enlarged.same || enlarged.w <= cell.w || enlarged.caption !== '正面') throw new Error(JSON.stringify(enlarged));

    // The mouse wheel zooms in further, around the pointer; scrolling back out stops at the view that fits.
    const wheel = (deltaY, x, y) => frame(`d.querySelector('#studio .s-zoom').dispatchEvent(new w.WheelEvent('wheel', { deltaY: ${deltaY}, clientX: ${x}, clientY: ${y}, bubbles: true, cancelable: true }))`);
    const zoomedView = () => frame(`const big = d.querySelector('#studio .s-zoom img'); const r = big.getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, read: d.querySelector('#studio .s-zoom-read').textContent, resetShown: !d.querySelector('#studio .s-zoom-reset').hidden }`);
    const fitted = await zoomedView();
    const pointer = { x: 700, y: Math.round(fitted.top + fitted.h * 0.25) };
    await wheel(-100, pointer.x, pointer.y);
    const zoomed = await zoomedView();
    if (zoomed.w < fitted.w * 1.25 || zoomed.read !== '128%' || !zoomed.resetShown) throw new Error(JSON.stringify({ fitted, zoomed }));
    const part = (pointer.y - zoomed.top) / zoomed.h;
    if (Math.abs(part - 0.25) > 0.01) throw new Error(`the point under the pointer moved: it was a quarter from the top, now ${part.toFixed(3)}`);
    await wheel(100, pointer.x, pointer.y);
    await wheel(100, pointer.x, pointer.y);
    const back = await zoomedView();
    if (back.w !== fitted.w || back.read !== '' || back.resetShown) throw new Error(`scrolling back out: ${JSON.stringify(back)}`);

    // A drag moves a view that is larger than the window, and the click that ends the drag closes nothing.
    await wheel(-100, pointer.x, pointer.y);
    const beforeDrag = await zoomedView();
    await frame(`const el = d.querySelector('#studio .s-zoom'); for (const [type, y] of [['pointerdown', 400], ['pointermove', 420], ['pointermove', 520], ['pointerup', 520]]) el.dispatchEvent(new w.PointerEvent(type, { clientX: 700, clientY: y, pointerId: 1, button: 0, bubbles: true })); el.click();`);
    const afterDrag = await zoomedView();
    if (afterDrag.top < beforeDrag.top + 5) throw new Error(`a drag downwards moved the view from ${beforeDrag.top} to ${afterDrag.top}`);
    if (await frame(`return d.querySelector('#studio .s-zoom').hidden`)) throw new Error('the click that ended a drag closed the enlarged view');

    // While zoomed in, a click on the picture itself does nothing; the button fits the view into the window again.
    await sleep(350);
    await frame(`d.querySelector('#studio .s-zoom img').click()`);
    if (await frame(`return d.querySelector('#studio .s-zoom').hidden`)) throw new Error('a click on the zoomed picture closed the enlarged view');
    await frame(`d.querySelector('#studio .s-zoom-reset').click()`);
    const fittedAgain = await zoomedView();
    if (fittedAgain.w !== fitted.w || fittedAgain.read !== '' || fittedAgain.resetShown) throw new Error(`after the button: ${JSON.stringify(fittedAgain)}`);

    await frame(`d.querySelector('#studio .s-zoom').click()`);
    await until(`d.querySelector('#studio .s-zoom').hidden`, 'the enlarged view to close');
    if (!(await frame(`return d.querySelector('#studio.open .s-four') !== null`))) throw new Error('closing the enlarged view closed the panel');
    // Escape closes the enlarged view first and leaves the panel as it was.
    await frame(`d.querySelector('#studio .s-four-cell[data-view="front"]').click()`);
    await until(`d.querySelector('#studio .s-zoom:not([hidden])')`, 'the enlarged view again');
    await frame(`d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await until(`d.querySelector('#studio .s-zoom').hidden`, 'Escape to close the enlarged view');
    if (!(await frame(`return d.querySelector('#studio.open .s-four') !== null`))) throw new Error('Escape with an enlarged view closed the panel');
    // A cell that has no view yet does not enlarge.
    await frame(`d.querySelector('#studio .s-four-cell[data-view="right"]').click()`);
    if (!(await frame(`return d.querySelector('#studio .s-zoom').hidden`))) throw new Error('an empty cell was enlarged');
  });

  await step('four views step by step: stopping keeps the view that was made', async () => {
    const abortedBefore = mock.aborted;
    await frame(`d.querySelector('#studio [data-do="stopfour"]').click()`);
    await until(`${inWorkView()} && d.querySelectorAll('#studio .s-history [data-do^="version:"]').length === 1`, 'the studio with the one view that was made');
    // Before the held request is let go: the service has to drop it on its own.
    await eventually(() => mock.aborted === abortedBefore + 1, 'the service dropping the request it was waiting for');
    mock.release();
    const state = await frame(`return { title: d.querySelector('#studio .s-target-title').textContent, sub: d.querySelector('#studio .s-target-sub').textContent, anglesShown: ${angleControlsShown} }`);
    if (state.title !== '锈蚀的蒸汽阀门' || !state.sub.includes('AI 生成') || state.anglesShown) throw new Error(JSON.stringify(state)); // one view: nothing to turn
    const message = await text('#studio .s-notice');
    if (!message.includes('已停止')) throw new Error(`message is「${message}」`);

    // That one view has no four views to go by: a variant of it is a new four-view run with that view as
    // its shape reference, as a reference is on the start screen.
    const before = mock.requests.length;
    await type('#studio .s-compose input', '再加一个压力表', 'input');
    await submit();
    await until(`${inWorkView()} && ${angleControlsShown} && d.querySelector('#studio .s-target-sub').textContent.startsWith('V2')`, 'the variant of a creation with one view', 30000);
    const run = mock.requests.slice(before);
    const pictures = run.map((request) => request.body.contents[0].parts.filter((part) => part.inlineData).length);
    if (pictures.join() !== '1,1,2,3') throw new Error(`pictures per request of the variant: ${pictures.join()}`);
    const front = run[0].body.contents[0].parts;
    if (front.length !== 2 || !front[1].text.includes('再加一个压力表') || !front[1].text.includes('SHAPE reference')) throw new Error('the front of the variant was not asked for with the one view as its shape reference');
    // The counts above say it already: with the four views of an earlier creation, every step would start with four more pictures.
  });

  await step('four views step by step: front, then left, right and back, each built on the views before', async () => {
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    const before = mock.requests.length;
    await type('#studio textarea', '胡桃木收音机', 'input');
    await submit();
    await until(`${inWorkView()} && d.querySelector('#studio .s-target-sub').textContent.includes('AI 生成')`, 'the four views');
    const shown = await frame(`return { angles: ${angleControlsShown}, pill: d.querySelector('#studio .s-angle-pill').textContent }`);
    if (!shown.angles || !shown.pill.includes('正面')) throw new Error(JSON.stringify(shown));
    await frame(`d.querySelector('#studio .s-angle-next').click()`);
    await until(`d.querySelector('#studio .s-angle-pill').textContent.includes('左侧')`, 'the left view when stepping');
    // The large view of the work view enlarges to the whole window too.
    await frame(`d.querySelector('#studio .s-view img').click()`);
    await until(`d.querySelector('#studio .s-zoom:not([hidden]) img')?.naturalWidth > 0`, 'the enlarged view of the work view');
    const enlarged = await frame(`const big = d.querySelector('#studio .s-zoom img'); return { same: big.getAttribute('src') === d.querySelector('#studio .s-view img').getAttribute('src'), caption: d.querySelector('#studio .s-zoom-cap').textContent }`);
    if (!enlarged.same || !enlarged.caption.includes('左侧')) throw new Error(JSON.stringify(enlarged));
    await frame(`d.querySelector('#studio .s-zoom').click()`);
    await until(`d.querySelector('#studio .s-zoom').hidden`, 'the enlarged view of the work view to close');
    await frame(`d.querySelector('#studio [data-do="four"]').click()`);
    await until(`d.querySelectorAll('#studio .s-view.four img').length === 4`, 'the four-view grid');
    // Reference images sent at each step: none, the front, front and left, front left and right.
    const perStep = mock.requests.slice(before).map((request) => request.body.contents[0].parts.filter((part) => part.inlineData).length);
    if (perStep.join() !== '0,1,2,3') throw new Error(`reference images per step: ${perStep}`);
    await shot('06-four-views');
  });

  await step('the four views publish as one asset with four views', async () => {
    await frame(`d.querySelector('#studio [data-do="save"]').click()`);
    await until(`!d.querySelector('#studio.open')`, 'the studio to close');
    const asset = await frame(`const a = w.PBRMAX_STORE.list({ owner: 'me' }).find(x => x.title === '胡桃木收音机'); return a && { views: a.referenceViews.length, distinct: new Set(a.referenceViews).size, public: a.isPublic }`);
    if (!asset || asset.views !== 4 || asset.distinct !== 4 || !asset.public) throw new Error(JSON.stringify(asset));
    // In the feed it is a four-view asset like those from the library, and so in the detail view.
    await frame(`d.querySelector('#mp-masonry .pin[data-asset-id="' + w.PBRMAX_STORE.list({ owner: 'me' }).find(x => x.title === '胡桃木收音机').id + '"]').click()`);
    await until(`d.querySelector('#iv.open')`, 'the detail view');
    const turned = await frame(`return [...d.querySelectorAll('#iv .iv-angle,#iv .iv-direction')].some(el => getComputedStyle(el).display !== 'none')`);
    if (!turned) throw new Error('the detail view hides the angle buttons of an asset with four views');
    await frame(`d.getElementById('iv-back').click()`);
  });

  await step('the workshop receives the four views as a four-view input', async () => {
    await backToPalace();
    await frame(`d.querySelector('#studio [data-do="resume"]').click()`);
    await until(`${angleControlsShown}`, 'the saved four views');
    await frame(`d.querySelector('#studio [data-do="send"]').click()`);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'generate' && d.querySelector('img[alt="正面 / 左侧 / 右侧 / 背面 (4-View)"]')`, 'the workshop to show the four views', 30000);
    await shot('07-workshop-four');
  });

  await step('测试一遍: the four views of an earlier run go through the flow again, and nothing reaches the API', async () => {
    // Back from the workshop the studio is at its start screen already.
    await backToPalace();
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    const before = mock.requests.length;
    // A trial run waits a minute between views, as a real run does. Here that wait is cut short, and counted.
    await frame(`w.__trialWaits = []; w.__setTimeout = w.setTimeout; w.setTimeout = function (fn, ms) { const rest = Array.prototype.slice.call(arguments, 2); if (ms === 60000) { w.__trialWaits.push(ms); ms = 80; } return w.__setTimeout.apply(w, [fn, ms, ...rest]); }`);
    // Offered now: an earlier run left four views to show again.
    const offered = await frame(`const button = d.querySelector('#studio .s-test-btn'); return { hidden: button.hidden, disabled: button.disabled, label: button.textContent, hint: d.querySelector('#studio .s-mode-hint').textContent, title: button.title }`);
    if (offered.hidden || offered.disabled || offered.label !== '测试一遍' || !offered.hint.includes('不调用接口') || !offered.hint.includes('一张间隔一分钟') || !offered.title.includes('胡桃木收音机')) throw new Error(JSON.stringify(offered));
    // Nothing is typed: the run goes by the description of those views.
    await frame(`d.querySelector('#studio .s-test-btn').click()`);
    await until(`d.querySelector('#studio .s-four h2')?.textContent.includes('测试')`, 'the panel of the trial run');
    await until(`${inWorkView()} && d.querySelector('#studio .s-target-sub').textContent.includes('测试 · 缓存视图')`, 'the four views of the trial run', 30000);
    const waits = await frame(`return w.__trialWaits.slice()`);
    if (waits.join() !== '60000,60000,60000,60000') throw new Error(`waits between the views of a trial run: ${waits.join() || 'none'}`);
    if (mock.requests.length !== before) throw new Error(`the trial run reached the API: ${mock.requests.length - before} requests`);
    await frame(`d.querySelector('#studio [data-do="four"]').click()`);
    await until(`d.querySelectorAll('#studio .s-view.four img').length === 4`, 'the four-view grid of the trial run');
    const replayed = await frame(`const earlier = w.PBRMAX_STORE.list({ owner: 'me' }).find(x => x.title === '胡桃木收音机'); return { title: d.querySelector('#studio .s-target-title').textContent, same: [...d.querySelectorAll('#studio .s-view.four img')].every((img, i) => img.getAttribute('src') === earlier.referenceViews[i]) }`);
    if (replayed.title !== '胡桃木收音机' || !replayed.same) throw new Error(JSON.stringify(replayed));

    // A trial run stops like a real one: the view that is already there is kept.
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    await frame(`w.__trialWaits = []`);
    await frame(`d.querySelector('#studio .s-test-btn').click()`);
    await until(`d.querySelector('#studio .s-four-cell[data-view="front"] img')`, 'the front view of the trial run');
    const waiting = await frame(`return { status: d.querySelector('#studio .s-four-status').textContent, next: d.querySelector('#studio .s-four-cell[data-view="left"]').classList.contains('is-now') }`);
    if (!waiting.status.includes('「正面」已显示，一分钟之后是「左侧」') || !waiting.next) throw new Error(JSON.stringify(waiting));
    await frame(`d.querySelector('#studio [data-do="stopfour"]').click()`);
    await until(`${inWorkView()} && d.querySelectorAll('#studio .s-history [data-do^="version:"]').length === 1`, 'the one view that the trial run showed before it was stopped');
    const cut = await frame(`return w.__trialWaits.slice()`);
    if (cut.length < 1 || cut.length > 2) throw new Error(`waits of the stopped trial run: ${cut.join() || 'none'}`);
    const kept = await frame(`return { sub: d.querySelector('#studio .s-target-sub').textContent, message: d.querySelector('#studio .s-notice').textContent }`);
    if (!kept.sub.includes('测试 · 缓存视图') || !kept.message.includes('已停止')) throw new Error(JSON.stringify(kept));
    if (mock.requests.length !== before) throw new Error(`the stopped trial run reached the API: ${mock.requests.length - before} requests`);
    await frame(`w.setTimeout = w.__setTimeout`);
    // Back to the start screen for what follows.
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
  });

  await step('four views are the one way of generating from the start screen, one view at a time', async () => {
    await backToPalace();
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    const offered = await frame(`return { switch: Boolean(d.querySelector('#studio .s-modes')), ways: d.querySelectorAll('#studio input[name="s-mode"]').length, button: d.querySelector('#studio .s-compose button[type="submit"]').textContent }`);
    if (offered.switch || offered.ways || !offered.button.includes('生成四视图')) throw new Error(`ways of generating offered: ${JSON.stringify(offered)}`);
    if (await frame(`return typeof w.PBRMAX_GEN.generateFourDirect !== 'undefined'`)) throw new Error('the page can still ask for all four views in one image');
  });

  // ---- Which views a set has is chosen on the start screen (since 2026-12-21): any of six, the front always ----
  const SIX = ['front', 'left', 'right', 'back', 'top', 'bottom'];
  const SIX_CN = ['正面', '左侧', '右侧', '背面', '顶部', '底部'];
  const FOUR_ON = 'front+left+right+back+top-bottom-';
  const SIX_ON = 'front+left+right+back+top+bottom+';
  // What the start screen offers: which views are chosen, and what it says about them.
  const chosen = () => frame(`const reset = d.querySelector('#studio .s-views-reset'); return {
      pressed: [...d.querySelectorAll('#studio .s-view-chip')].map(chip => chip.dataset.view + (chip.getAttribute('aria-pressed') === 'true' ? '+' : '-')).join(''),
      resetHidden: reset.hidden,
      button: d.querySelector('#studio .s-compose button[type="submit"]').textContent,
      hint: d.querySelector('#studio .s-mode-hint').textContent }`);
  const pick = (view) => frame(`d.querySelector('#studio .s-view-chip[data-view="${view}"]').click()`);
  const startScreen = async () => {
    await backToPalace();
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    await frame(`d.querySelector('#studio .s-views-reset').click()`);
  };

  await step('which views to generate is chosen on the start screen: four by default, six at most', async () => {
    await startScreen();
    const start = await chosen();
    if (start.pressed !== FOUR_ON || !start.resetHidden || !start.button.includes('生成四视图') || !start.hint.startsWith('正面、左侧、右侧、背面依次生成')) throw new Error(JSON.stringify(start));
    // The front is always made: every other view is built on it.
    await pick('front');
    if ((await chosen()).pressed !== FOUR_ON) throw new Error('the front can be switched off');
    const front = await frame(`const chip = d.querySelector('#studio .s-view-chip[data-view="front"]'); return { disabled: chip.getAttribute('aria-disabled'), why: chip.title }`);
    if (front.disabled !== 'true' || !front.why) throw new Error(JSON.stringify(front));

    await pick('top');
    const five = await chosen();
    if (five.pressed !== 'front+left+right+back+top+bottom-' || five.resetHidden || !five.button.includes('生成五视图') || !five.hint.startsWith('正面、左侧、右侧、背面、顶部依次生成')) throw new Error(JSON.stringify(five));
    await pick('bottom');
    const six = await chosen();
    if (six.pressed !== SIX_ON || !six.button.includes('生成六视图') || !six.hint.startsWith('正面、左侧、右侧、背面、顶部、底部依次生成')) throw new Error(JSON.stringify(six));
    // Any view but the front can be left out, in any combination; the button counts what is left.
    await pick('left');
    await pick('top');
    const rest = await chosen();
    if (rest.pressed !== 'front+left-right+back+top-bottom+' || !rest.button.includes('生成四视图') || !rest.hint.startsWith('正面、右侧、背面、底部依次生成')) throw new Error(JSON.stringify(rest));
    await frame(`d.querySelector('#studio .s-views-reset').click()`);
    const again = await chosen();
    if (again.pressed !== FOUR_ON || !again.resetHidden) throw new Error(JSON.stringify(again));
    await shot('09-view-chooser');
  });

  let sixId;
  await step('six views: front, left, right, back, top and bottom, each built on the views made before it', async () => {
    await pick('top');
    await pick('bottom');
    const before = mock.requests.length;
    await type('#studio textarea', '一只青花瓷鼓凳', 'input');
    await submit();
    // A cell for each of the six views: three columns and two rows.
    await until(`d.querySelectorAll('#studio .s-four-cell').length === 6`, 'the six cells');
    const panel = await frame(`const grid = d.querySelector('#studio .s-four-grid'); const r = d.querySelector('#studio .s-four-cell').getBoundingClientRect(); return {
        heading: d.querySelector('#studio .s-four h2').textContent, cols: grid.dataset.cols, rows: grid.dataset.rows,
        labels: [...d.querySelectorAll('#studio .s-four-cell span')].map(span => span.textContent), w: r.width, h: r.height }`);
    if (panel.heading !== '正在生成六视图' || panel.cols !== '3' || panel.rows !== '2') throw new Error(JSON.stringify(panel));
    // Each cell is named after its view, in the order they are made; the one being made says so.
    SIX_CN.forEach((name, i) => {
      if (panel.labels[i] !== name && panel.labels[i] !== `${name} · 生成中`) throw new Error(`cell ${i} says「${panel.labels[i]}」, after「${name}」`);
    });
    if (panel.w < 250 || Math.abs(panel.w - panel.h) > 4) throw new Error(`a cell is ${panel.w} × ${panel.h}`);
    await shot('10-six-in-progress');
    await until(`${inWorkView()} && ${angleControlsShown}`, 'the six views in the work view', 30000);

    // Six calls. The top and the bottom are built on the front and both sides, not on the back.
    if (mock.requests.length !== before + 6) throw new Error(`requests for the six views: ${mock.requests.length - before}`);
    const pictures = mock.requests.slice(before).map((request) => request.body.contents[0].parts.filter((part) => part.inlineData).length);
    if (pictures.join() !== '0,1,2,3,3,3') throw new Error(`reference images per step: ${pictures}`);
    const asked = (index) => mock.requests[before + index].body.contents[0].parts.at(-1).text;
    if (!asked(4).includes('90 degrees ABOVE the FRONT reference') || !asked(4).includes('BOTTOM edge of the picture')) throw new Error(`the top view was asked for with: ${asked(4).slice(0, 160)}`);
    if (!asked(5).includes('90 degrees BELOW the FRONT reference') || !asked(5).includes('TOP edge of the picture')) throw new Error(`the bottom view was asked for with: ${asked(5).slice(0, 160)}`);
    // The saved creation keeps what its views are called, and only their addresses.
    const saved = await frame(`const record = JSON.parse(localStorage.getItem('pbrmax.atlas.studio.test.v1')).generated[0]; return { id: record.id, views: record.referenceViews, names: record.viewNames, stored: localStorage.getItem('pbrmax.atlas.studio.test.v1').length }`);
    sixId = saved.id;
    if (saved.names.join() !== SIX.join() || saved.views.length !== 6 || new Set(saved.views).size !== 6 || !saved.views.every((src) => src.startsWith(apiBase + '/generated/'))) throw new Error(JSON.stringify(saved));
    if (saved.stored > 7000) throw new Error(`saved creation is ${saved.stored} characters: it should hold addresses only`);

    // The work view turns through six views, and grids them in three columns.
    const shown = await frame(`return { pill: d.querySelector('#studio .s-angle-pill').textContent, button: d.querySelector('#studio .s-four-btn').textContent }`);
    if (!shown.pill.includes('正面') || !shown.pill.includes('1/6') || !shown.button.includes('查看六视图')) throw new Error(JSON.stringify(shown));
    for (const [i, name] of SIX_CN.slice(1).entries()) {
      await frame(`d.querySelector('#studio .s-angle-next').click()`);
      await until(`d.querySelector('#studio .s-angle-pill').textContent.startsWith(${JSON.stringify(name)})`, `the ${name} view when stepping`);
      const pill = await text('#studio .s-angle-pill');
      if (!pill.includes(`${i + 2}/6`)) throw new Error(`the pill says「${pill}」at the ${name} view`);
    }
    await frame(`d.querySelector('#studio [data-do="four"]').click()`);
    await until(`d.querySelectorAll('#studio .s-view.four img').length === 6`, 'the grid of six views');
    const grid = await frame(`const view = d.querySelector('#studio .s-view.four'); return { cols: view.style.getPropertyValue('--view-cols'), rows: view.style.getPropertyValue('--view-rows'), labels: [...d.querySelectorAll('#studio .s-view.four button span')].map(span => span.textContent) }`);
    if (grid.cols !== '3' || grid.rows !== '2' || grid.labels.join('|') !== SIX_CN.join('|')) throw new Error(JSON.stringify(grid));
    // A view picked in the grid becomes the one shown.
    await frame(`d.querySelectorAll('#studio .s-view.four button')[4].click()`);
    await until(`d.querySelector('#studio .s-angle-pill').textContent.startsWith('顶部') && d.querySelector('#studio .s-view img')?.src.includes('/generated/')`, 'the top view picked in the grid');
    await shot('11-six-views');
  });

  await step('a variant of six views: six new views, each made from the six as they are and the description', async () => {
    const before = mock.requests.length;
    await type('#studio .s-compose input', '鼓凳加一圈铜箍', 'input');
    await submit();
    await until(`d.querySelector('#studio .s-four h2')?.textContent.includes('六视图变体')`, 'the panel of the variant');
    await until(`${inWorkView()} && ${angleControlsShown} && d.querySelector('#studio .s-target-sub').textContent.startsWith('V2')`, 'the variant as the second version', 30000);
    // Six calls. Every one starts with the six views as they are; after the front also the new views made
    // already that the view is built on.
    const variant = mock.requests.slice(before);
    const pictures = variant.map((request) => request.body.contents[0].parts.filter((part) => part.inlineData).length);
    if (pictures.join() !== '6,7,8,9,9,9') throw new Error(`reference images per step of the variant: ${pictures}`);
    for (const [index, request] of variant.entries()) {
      const text = request.body.contents[0].parts.at(-1).text;
      if (!text.includes('with this change applied: 鼓凳加一圈铜箍.') || !text.includes('six CURRENT views')) throw new Error(`step ${index} of the variant was asked with: ${text.slice(0, 120)}`);
    }
    if (!variant[0].body.contents[0].parts.at(-1).text.includes('Generate its NEW FRONT view: the CURRENT FRONT view with this change applied: 鼓凳加一圈铜箍.')) throw new Error('the front of the variant is not the current front with the change applied');
    if (!variant[5].body.contents[0].parts.at(-1).text.includes('Generate the NEW BOTTOM view: the CURRENT BOTTOM view with the same change applied.')) throw new Error('the bottom of the variant is not the current bottom with the change applied');
    const stored = await frame(`const data = JSON.parse(localStorage.getItem('pbrmax.atlas.studio.test.v1')); const second = data.generated.find((record) => record.id === data.versions[1].id); return { views: second.referenceViews.length, names: second.viewNames, title: second.title }`);
    if (stored.views !== 6 || stored.names.join() !== SIX.join() || stored.title !== '一只青花瓷鼓凳') throw new Error(JSON.stringify(stored));

    // The workshop gets all six by name, as one picture with them all.
    await frame(`d.querySelector('#studio [data-do="send"]').click()`);
    await until(`w.__IRISE_EXPORT_CURRENT_PAGE__ === 'generate' && d.querySelector('img[alt="正面 / 左侧 / 右侧 / 背面 / 顶部 / 底部 (6-View)"]')`, 'the workshop to show the six views', 30000);
    await shot('12-workshop-six');
  });

  await step('six views publish as one asset that turns through six views, in the feed and in the detail view', async () => {
    await backToPalace();
    await frame(`d.querySelector('#studio [data-do="resume"]').click()`);
    await until(`${angleControlsShown}`, 'the saved six views');
    // The version shown is the variant, the second one: that is what gets published.
    sixId = await frame(`const data = JSON.parse(localStorage.getItem('pbrmax.atlas.studio.test.v1')); return data.versions[data.index].id`);
    await frame(`d.querySelector('#studio [data-do="save"]').click()`);
    await until(`!d.querySelector('#studio.open') && d.querySelector('#mp-masonry .pin[data-asset-id=${JSON.stringify(sixId)}]')`, 'the new pin in the feed');
    const asset = await frame(`const a = w.PBRMAX_STORE.get(${JSON.stringify(sixId)}); return { views: a.referenceViews.length, distinct: new Set(a.referenceViews).size, names: a.viewNames }`);
    if (asset.views !== 6 || asset.distinct !== 6 || asset.names.join() !== SIX.join()) throw new Error(JSON.stringify(asset));
    await frame(`d.querySelector('#mp-masonry .pin[data-asset-id=${JSON.stringify(sixId)}]').click()`);
    await until(`d.querySelector('#iv.open')`, 'the detail view');
    for (const name of SIX_CN.slice(1).concat(['正面'])) {
      await frame(`d.getElementById('iv-next').click()`);
      await until(`d.querySelector('#iv .iv-direction').textContent === ${JSON.stringify(name)}`, `the ${name} view in the detail view`);
    }
    const shown = await frame(`return { alt: d.getElementById('iv-cutout-img')?.alt }`);
    if (shown.alt !== '一只青花瓷鼓凳 · 正面') throw new Error(JSON.stringify(shown));
    await frame(`d.getElementById('iv-back').click()`);
  });

  await step('a set of two views: the back is made from the front alone, and a variant of it from the two', async () => {
    await startScreen();
    await pick('left');
    await pick('right');
    const two = await chosen();
    if (two.pressed !== 'front+left-right-back+top-bottom-' || !two.button.includes('生成两视图') || !two.hint.startsWith('正面、背面依次生成')) throw new Error(JSON.stringify(two));
    const before = mock.requests.length;
    await type('#studio textarea', '一块刻字的石碑', 'input');
    await submit();
    await until(`d.querySelectorAll('#studio .s-four-cell').length === 2`, 'the two cells');
    // Two views sit in one row.
    const layout = await frame(`const grid = d.querySelector('#studio .s-four-grid'); return [grid.dataset.cols, grid.dataset.rows].join('x')`);
    if (layout !== '2x1') throw new Error(`the grid of two views is ${layout}`);
    await until(`${inWorkView()} && ${angleControlsShown}`, 'the two views in the work view', 30000);
    const run = mock.requests.slice(before);
    const pictures = run.map((request) => request.body.contents[0].parts.filter((part) => part.inlineData).length);
    if (run.length !== 2 || pictures.join() !== '0,1') throw new Error(`requests: ${run.length}, reference images per step: ${pictures}`);
    const back = run[1].body.contents[0].parts.at(-1).text;
    if (!back.includes('in order: the FRONT view. Generate the exact same subject seen from 180 degrees from the FRONT reference')) throw new Error(`the back view was asked for with: ${back.slice(0, 200)}`);
    const shown = await frame(`return { pill: d.querySelector('#studio .s-angle-pill').textContent, button: d.querySelector('#studio .s-four-btn').textContent }`);
    if (!shown.pill.includes('1/2') || !shown.button.includes('查看两视图')) throw new Error(JSON.stringify(shown));

    // A variant: two new views, each made from the two as they are and the description.
    const variantFrom = mock.requests.length;
    await type('#studio .s-compose input', '碑座换成莲花', 'input');
    await submit();
    await until(`${inWorkView()} && ${angleControlsShown} && d.querySelector('#studio .s-target-sub').textContent.startsWith('V2')`, 'the variant of the two views', 30000);
    const variant = mock.requests.slice(variantFrom);
    const counts = variant.map((request) => request.body.contents[0].parts.filter((part) => part.inlineData).length);
    if (counts.join() !== '2,3') throw new Error(`reference images per step of the variant: ${counts}`);
    const naming = ['You are given the two CURRENT views of ONE object, in order: the FRONT view, the BACK view.', 'First its two CURRENT views, in order: the FRONT view, the BACK view.'];
    for (const [index, request] of variant.entries()) {
      const text = request.body.contents[0].parts.at(-1).text;
      if (!text.includes(naming[index]) || !text.includes('with this change applied: 碑座换成莲花.')) throw new Error(`step ${index} of the variant was asked for with: ${text.slice(0, 160)}`);
    }
    if (!variant[1].body.contents[0].parts.at(-1).text.includes('Generate the NEW BACK view: the CURRENT BACK view with the same change applied.')) throw new Error('the back of the variant is not the current back with the change applied');

    // The trial run shows again what the latest run made, which is two views here: two views, two waits, no call.
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    await frame(`w.__trialWaits = []; w.__setTimeout = w.setTimeout; w.setTimeout = function (fn, ms) { const rest = Array.prototype.slice.call(arguments, 2); if (ms === 60000) { w.__trialWaits.push(ms); ms = 60; } return w.__setTimeout.apply(w, [fn, ms, ...rest]); }`);
    const offered = await frame(`const button = d.querySelector('#studio .s-test-btn'); return { title: button.title, hidden: button.hidden, disabled: button.disabled }`);
    if (offered.hidden || offered.disabled || !offered.title.includes('石碑')) throw new Error(JSON.stringify(offered));
    const sentBefore = mock.requests.length;
    await frame(`d.querySelector('#studio .s-test-btn').click()`);
    await until(`d.querySelector('#studio .s-four h2')?.textContent.includes('测试')`, 'the panel of the trial run');
    const cells = await frame(`return [...d.querySelectorAll('#studio .s-four-cell')].map(cell => cell.dataset.view)`);
    if (cells.join() !== 'front,back') throw new Error(`the trial run shows cells for: ${cells}`);
    await until(`${inWorkView()} && d.querySelector('#studio .s-target-sub').textContent.includes('测试 · 缓存视图')`, 'the two views of the trial run', 30000);
    const waits = await frame(`return w.__trialWaits.slice()`);
    if (waits.join() !== '60000,60000' || mock.requests.length !== sentBefore) throw new Error(`waits: ${waits.join() || 'none'}; requests: ${mock.requests.length - sentBefore}`);
    await frame(`w.setTimeout = w.__setTimeout`);
  });

  await step('six views: when the second view fails, the run offers to go on with the five that are missing', async () => {
    await startScreen();
    await pick('top');
    await pick('bottom');
    const before = mock.requests.length;
    mock.setMode('sample');
    mock.holdAfter(before + 1);
    await type('#studio textarea', '一只青铜香炉', 'input');
    await submit();
    await until(`d.querySelector('#studio .s-four-cell[data-view="front"] img')`, 'the front view in its cell');
    await eventually(() => mock.requests.length === before + 2, 'the left view to be asked for');
    mock.setMode('html500');
    mock.release();
    await until(failedInPanel, 'the failure in the panel');
    const buttons = await panelButtons();
    if (buttons.length !== 2 || !buttons[0].includes('剩下的 5 张') || !buttons[1].includes('保留已生成的')) throw new Error(JSON.stringify(buttons));
    // Keeping what is made: the front alone is a creation of one view.
    await frame(`d.querySelector('#studio [data-do="keepfour"]').click()`);
    await until(`${inWorkView()} && d.querySelectorAll('#studio .s-history [data-do^="version:"]').length === 1`, 'the one view that was made');
    const kept = await frame(`return { title: d.querySelector('#studio .s-target-title').textContent, angles: ${angleControlsShown} }`);
    if (kept.title !== '一只青铜香炉' || kept.angles) throw new Error(JSON.stringify(kept));
    mock.setMode('sample');
  });

  await step('the chosen views are remembered by the browser', async () => {
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    // Still six from the run before; the front alone makes one view and the button says so.
    const one = await chosen();
    if (one.pressed !== SIX_ON) throw new Error(JSON.stringify(one));
    await open(pageUrl(pageOrigin + PAGE, served ? '' : server.url));
    await frame(`d.getElementById('dock-a-create').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the studio to open');
    const kept = await chosen();
    if (kept.pressed !== SIX_ON || !kept.button.includes('生成六视图')) throw new Error(JSON.stringify(kept));
    // Left with the front only, the button does not count.
    for (const view of ['left', 'right', 'back', 'top', 'bottom']) await pick(view);
    const frontOnly = await chosen();
    if (frontOnly.pressed !== 'front+left-right-back-top-bottom-' || !frontOnly.button.includes('生成单张视图') || !frontOnly.hint.startsWith('正面依次生成')) throw new Error(JSON.stringify(frontOnly));
    await frame(`d.querySelector('#studio .s-views-reset').click()`);
  });

  await step('only the front: one view, in one cell as large as the panel allows', async () => {
    await startScreen();
    for (const view of ['left', 'right', 'back']) await pick(view);
    const before = mock.requests.length;
    mock.setMode('sample');
    await type('#studio textarea', '一只陶土小猪存钱罐', 'input');
    await submit();
    await until(`d.querySelector('#studio .s-four-cell[data-view="front"]')`, 'the one cell');
    const layout = await frame(`const grid = d.querySelector('#studio .s-four-grid'); const r = grid.querySelector('.s-four-cell').getBoundingClientRect(); return { cols: grid.dataset.cols, rows: grid.dataset.rows, cells: grid.children.length, w: r.width, h: r.height }`);
    if (layout.cols !== '1' || layout.rows !== '1' || layout.cells !== 1 || layout.w < 285 || Math.abs(layout.w - layout.h) > 2) throw new Error(JSON.stringify(layout));
    await until(`${inWorkView()} && d.querySelector('#studio .s-target-sub').textContent.includes('AI 生成')`, 'the one view', 30000);
    if (mock.requests.length !== before + 1) throw new Error(`requests for one view: ${mock.requests.length - before}`);
    // One view: nothing to turn, and no grid of views.
    if (await frame(`return ${angleControlsShown}`)) throw new Error('a creation with one view offers to turn it');
    const shown = await frame(`return { title: d.querySelector('#studio .s-target-title').textContent, versions: d.querySelectorAll('#studio .s-history [data-do^="version:"]').length }`);
    if (shown.title !== '一只陶土小猪存钱罐' || shown.versions !== 1) throw new Error(JSON.stringify(shown));
    // The front chip is on for good: it looks chosen, and says why.
    // A change asked for in the work view is a new run of one view, with this one as its shape reference.
    const variantFrom = mock.requests.length;
    await type('#studio .s-compose input', '戴一顶草帽', 'input');
    await submit();
    await until(`${inWorkView()} && d.querySelectorAll('#studio .s-history [data-do^="version:"]').length === 2 && !d.querySelector('#studio .s-four')`, 'the second version', 30000);
    const run = mock.requests.slice(variantFrom);
    const parts = run[0]?.body.contents[0].parts;
    if (run.length !== 1 || !parts || parts.length !== 2 || !parts[0].inlineData || !parts[1].text.includes('SHAPE reference')) throw new Error(`the new run was asked with: ${JSON.stringify(parts).slice(0, 200)}`);
    // Back to the four for what follows.
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    const front = await frame(`const chip = d.querySelector('#studio .s-view-chip[data-view="front"]'); return { pressed: chip.getAttribute('aria-pressed'), looksChosen: getComputedStyle(chip).backgroundColor, cursor: getComputedStyle(chip).cursor }`);
    if (front.pressed !== 'true' || front.cursor !== 'default' || front.looksChosen !== 'rgb(245, 245, 245)') throw new Error(JSON.stringify(front));
    await frame(`d.querySelector('#studio .s-views-reset').click()`);
  });

  await step('four views: when a view fails, the views made stay and the run goes on from there', async () => {
    // The front comes out; the left view is turned away by the gateway's own error page.
    const before = mock.requests.length;
    mock.setMode('sample');
    mock.holdAfter(before + 1);
    await type('#studio textarea', '一盏黄铜煤油灯', 'input');
    await submit();
    await until(`d.querySelector('#studio .s-four-cell[data-view="front"] img')`, 'the front view in its cell');
    await eventually(() => mock.requests.length === before + 2, 'the left view to be asked for');
    mock.setMode('html500');
    mock.release();
    await until(`d.querySelector('#studio .s-four-status.is-warn')?.textContent.includes('中转站返回了 500')`, 'the failure message in the panel');
    const panel = await frame(`return {
      status: d.querySelector('#studio .s-four-status').textContent,
      buttons: [...d.querySelectorAll('#studio .s-four-actions button')].map(button => button.textContent),
      front: Boolean(d.querySelector('#studio .s-four-cell[data-view="front"] img')),
      cells: [...d.querySelectorAll('#studio .s-four-cell')].map(cell => cell.className)
    }`);
    if (!panel.status.includes('请求编号')) throw new Error(`the message does not name the request: ${panel.status}`);
    if (panel.status.includes('<html>')) throw new Error('the error page itself is shown');
    if (panel.buttons.length !== 2 || !panel.buttons[0].includes('剩下的 3 张') || !panel.buttons[1].includes('保留已生成的')) throw new Error(JSON.stringify(panel.buttons));
    if (!panel.front || panel.cells[1].includes('is-done') || panel.cells[1].includes('is-now')) throw new Error(JSON.stringify(panel));
    await shot('07-four-failed');

    // Going on asks for the three missing views only: the front is not made again.
    mock.setMode('sample');
    const failedAt = mock.requests.length;
    await frame(`d.querySelector('#studio [data-do="retryfour"]').click()`);
    await until(`${inWorkView()} && ${angleControlsShown}`, 'the four views after going on');
    const perCall = mock.requests.slice(failedAt).map((request) => request.body.contents[0].parts.filter((part) => part.inlineData).length);
    if (perCall.join() !== '1,2,3') throw new Error(`reference images per call since going on: ${perCall}`);
  });

  await step('a variant that is stopped keeps the view that was made; one that fails on its front goes back to the work view', async () => {
    // In the work view of the brass kerosene lamp, with its four views.
    const abortedBefore = mock.aborted;
    const before = mock.requests.length;
    mock.setMode('sample');
    mock.holdAfter(before + 1);
    await type('#studio .s-compose input', '灯罩改成墨绿色', 'input');
    await submit();
    await until(`d.querySelector('#studio .s-four-cell[data-view="front"] img')`, 'the front of the variant');
    await eventually(() => mock.requests.length === before + 2, 'the left view of the variant to be asked for');
    await frame(`d.querySelector('#studio [data-do="stopfour"]').click()`);
    await eventually(() => mock.aborted === abortedBefore + 1, 'the service dropping the request it was waiting for');
    mock.release();
    await until(`${inWorkView()} && d.querySelectorAll('#studio .s-history [data-do^="version:"]').length === 2`, 'the front of the variant kept as a second version');
    const kept = await frame(`return { title: d.querySelector('#studio .s-target-title').textContent, sub: d.querySelector('#studio .s-target-sub').textContent, note: d.querySelector('#studio .s-history [aria-pressed="true"]').title, value: d.querySelector('#studio .s-compose input').value }`);
    if (kept.title !== '一盏黄铜煤油灯' || !kept.sub.startsWith('V2') || !kept.note.includes('灯罩改成墨绿色') || kept.value !== '') throw new Error(JSON.stringify(kept));

    // Back on the first version, the one with the four views. A variant that fails on its front offers to
    // go back, and back is the work view, with nothing changed.
    await frame(`d.querySelector('#studio [data-do="version:0"]').click()`);
    await until(`d.querySelector('#studio .s-target-sub').textContent.startsWith('V1')`, 'the first version');
    mock.setMode('html500');
    await type('#studio .s-compose input', '底座加一圈莲花', 'input');
    await submit();
    await until(failedInPanel, 'the failure in the panel of the variant');
    const buttons = await panelButtons();
    if (buttons.length !== 2 || !buttons[0].includes('剩下的 4 张') || buttons[1] !== '返回') throw new Error(JSON.stringify(buttons));
    await frame(`d.querySelector('#studio [data-do="backfour"]').click()`);
    await until(`${inWorkView()} && !d.querySelector('#studio .s-four')`, 'back in the work view');
    const back = await frame(`return { versions: d.querySelectorAll('#studio .s-history [data-do^="version:"]').length, sub: d.querySelector('#studio .s-target-sub').textContent }`);
    if (back.versions !== 2 || !back.sub.startsWith('V1')) throw new Error(JSON.stringify(back));
    mock.setMode('sample');
  });

  await step('content the model refuses: a readable message in the panel, and the description is there again', async () => {
    mock.setMode('blocked');
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    await type('#studio textarea', '随便一件东西', 'input');
    await submit();
    await until(failedInPanel, 'the refusal to be reported in the panel');
    const message = await text('#studio .s-four-status');
    if (!message.includes('内容安全')) throw new Error(`message is「${message.slice(0, 160)}」`);
    // No view was made: the whole run can be tried again, or it is back to the description.
    const buttons = await panelButtons();
    if (buttons.length !== 2 || !buttons[0].includes('剩下的 4 张') || !buttons[1].includes('返回修改描述')) throw new Error(JSON.stringify(buttons));
    // Back to the description, which is still there.
    await frame(`d.querySelector('#studio [data-do="backfour"]').click()`);
    await until(`d.querySelector('#studio.open textarea')?.value === '随便一件东西' && !d.querySelector('#studio .s-four')`, 'the start screen with the description');
  });

  await step('the gateway turning a request away with its own 500 page: the message says what that means', async () => {
    // Seen for real on 2026-12-17: every request with a reference image, because of their size.
    mock.setMode('html500');
    await backToPalace();
    await until(`d.querySelector('#studio.open textarea')`, 'the start screen');
    await type('#studio textarea', '一盏台灯', 'input');
    await submit();
    await until(failedInPanel, 'the failure message in the panel');
    const message = await text('#studio .s-four-status');
    // The reason used to be written here as "the gateway takes no body above 8 KB"; that was true of
    // one gateway only, so a 500 must not explain itself with it any more.
    if (!message.includes('中转站返回了 500') || !message.includes('请求编号') || message.includes('8 KB')) throw new Error(`message is「${message.slice(0, 160)}」`);
    const buttons = await frame(`return [...d.querySelectorAll('#studio .s-four-actions button')].map(button => button.textContent)`);
    if (buttons.length !== 2 || !buttons[0].includes('剩下的 4 张') || !buttons[1].includes('返回修改描述')) throw new Error(JSON.stringify(buttons));
    // Back to the description, which is still there.
    await frame(`d.querySelector('#studio [data-do="backfour"]').click()`);
    await until(`d.querySelector('#studio.open textarea')?.value === '一盏台灯' && !d.querySelector('#studio .s-four')`, 'the start screen with the description');
    // What a user is told when the gateway cannot be reached at all.
    const unreachable = await frame(`return w.PBRMAX_GEN.describeError({ status: 502, message: 'Gemini network error [UND_ERR_CONNECT_TIMEOUT]', requestId: 'r9' })`);
    if (!unreachable.includes('连不上中转站') || !unreachable.includes('请求编号 r9') || unreachable.includes('UND_ERR')) throw new Error(unreachable);
  });

  await step('API not running: the message says how to start it', async () => {
    const closed = await freePort();
    await open(pageUrl(pageOrigin + PAGE, `http://127.0.0.1:${closed}`));
    await frame(`d.getElementById('dock-a-create').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the studio to open');
    await type('#studio textarea', '一盏台灯', 'input');
    await submit();
    await until(failedInPanel, 'the message in the panel');
    const message = await text('#studio .s-four-status');
    if (!message.includes('连不上生成接口') || !message.includes('node index.mjs')) throw new Error(`message is「${message.slice(0, 160)}」`);
  });

  // Only meaningful when the page does not come from the API server: there, the page's own address has no API.
  if (!served) {
    await step('page from another server without ?api=: the message says what to add', async () => {
      await open(pageUrl(pageOrigin + PAGE, ''));
      await frame(`d.getElementById('dock-a-create').click()`);
      await until(`d.querySelector('#studio.open textarea')`, 'the studio to open');
      await type('#studio textarea', '一盏台灯', 'input');
      await submit();
      await until(failedInPanel, 'the message in the panel');
      const message = await text('#studio .s-four-status');
      if (!message.includes('?api=')) throw new Error(`message is「${message.slice(0, 160)}」`);
    });
  }

  // Opening the HTML file directly works for everything except reading another local file's pixels.
  await step('opened as a file: a description on its own still generates four views', async () => {
    mock.setMode('sample'); // back to normal after the refused content
    await open(pageUrl(FILE_PAGE, server.url));
    await frame(`d.getElementById('dock-a-create').click()`);
    await until(`d.querySelector('#studio.open textarea')`, 'the studio to open');
    await type('#studio textarea', '一盏黄铜台灯', 'input');
    await submit();
    await until(`${inWorkView()} && ${angleControlsShown}`, 'the four views', 30000);
    const front = await frame(`return d.querySelector('#studio .s-view img')?.src.startsWith(${JSON.stringify(server.url + '/generated/')})`);
    if (!front) throw new Error('the views do not come from the API given on the address');
  });

  await step('opened as a file: a library picture as reference is refused, and the message says why', async () => {
    await frame(`d.querySelector('#studio [data-do="new"]').click()`);
    await pickReference();
    await type('#studio textarea', '同样造型的青铜香炉', 'input');
    await submit();
    await until(failedInPanel, 'the message in the panel');
    const message = await text('#studio .s-four-status');
    if (!message.includes('本地服务器')) throw new Error(`message is「${message.slice(0, 160)}」`);
  });

  // Only meaningful when the page does not come from the API server: there the API is the page's own address.
  if (!served) {
    await step('工坊生成 3D with the API not running: the node says how to start it', async () => {
      const closed = await freePort();
      await openWorkshopWith(`http://127.0.0.1:${closed}`, '一只木碗');
      await clickGenerate();
      await until(`d.querySelector('[data-node-id="gen"]').textContent.includes('连不上生成接口')`, 'the node to say that the API is not running', 15000);
      const node = await generateNode();
      // Nothing is still being made, and the description is there to try again.
      if (node.disabled || !node.label.includes('生成 3D ·')) throw new Error(JSON.stringify(node));
      if (await frame(`return ${stopButton}`)) throw new Error('the stop button is still there');
    });

    await step('工坊生成 3D: a job that fails on the service says why, and names itself', async () => {
      // A service that gives the stand-in less time than it takes.
      const impatient = await startServer({ PORT: '0', GEMINI_API_KEY: TEST_KEY, GEMINI_BASE_URL: mock.url, IMAGE_DIR: path.join(tmp, 'impatient'), GENCONCEPT_RATE_MAX: '1000', LOG_DIR: '', MODEL3D_PLACEHOLDER_DELAY_MS: '3000', MODEL3D_TIMEOUT_MS: '400' });
      try {
        await openWorkshopWith(impatient.url, '一只木碗');
        await clickGenerate();
        await until(`/等了太久/.test(d.querySelector('[data-node-id="gen"]').textContent)`, 'the node to say that the service ran out of time', 15000);
        const node = await generateNode();
        if (node.disabled || !node.label.includes('生成 3D ·') || !/任务 [0-9a-f-]+/.test(node.status)) throw new Error(JSON.stringify(node));
        // The library pictures went in by address: the service reads them itself.
        const request = impatient.output().split('\n').filter((line) => / 202 POST \/api\/gen3d /.test(line)).at(-1);
        if (!request || !request.includes('views=["front","left"]') || !request.includes('prompt=一只木碗')) throw new Error(String(request));
        if (!/ 504 JOB \/api\/gen3d\//.test(impatient.output().split('\n').filter((line) => /JOB \/api\/gen3d\//.test(line)).at(-1))) throw new Error('the job is not written down as a timeout');
      } finally {
        impatient.stop();
      }
    });
  }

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

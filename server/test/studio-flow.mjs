#!/usr/bin/env node
// Drives the built prototype in headless Chrome through Mind Palace「创作资产」:
// describe → generate → adjust → publish → reload → continue to the workshop → My Assets,
// then the failures (content blocked, API unreachable) and what changes when the page is opened as a file.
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
  return { url, stop: () => child.kill() };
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
  server = await startServer({ PORT: API_PORT, GEMINI_API_KEY: TEST_KEY, GEMINI_BASE_URL: mock.url, IMAGE_DIR: path.join(tmp, 'images'), GENCONCEPT_RATE_MAX: '1000', GEMINI_MODEL: 'gemini-3.1-flash-image-preview', LOG_DIR: '' });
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

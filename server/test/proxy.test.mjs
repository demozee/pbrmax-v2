// End-to-end tests for the generation routes: the real server process against a fake gateway.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG_1X1, SAMPLE, startMockGemini, TEST_KEY } from './mock-gemini.mjs';
import { VIEW_STEPS } from '../prompt.mjs';

const SERVER = fileURLToPath(new URL('../index.mjs', import.meta.url));
const CONFIG = fileURLToPath(new URL('../prompt-config.json', import.meta.url));
const PNG = `data:image/png;base64,${PNG_1X1}`;
const SHIPPED_VERSION = JSON.parse(fs.readFileSync(CONFIG, 'utf8')).version;
const MiB = 1024 * 1024;

function startProxy(env) {
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  let exited = false;
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });
  child.on('exit', () => {
    exited = true;
  });
  const baseUrl = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`proxy did not start.\n${output}`)), 15000);
    child.stdout.on('data', () => {
      const match = output.match(/listening on port (\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(`http://127.0.0.1:${match[1]}`);
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`proxy exited with code ${code}.\n${output}`));
    });
  });
  return {
    baseUrl,
    output: () => output,
    async stop() {
      if (exited) return; // it is gone already (it may never have started)
      child.kill();
      await once(child, 'exit');
    }
  };
}

// Posts to a generation route and gives back the status and the parsed body.
async function post(baseUrl, body, { route = '/api/genconcept', signal } = {}) {
  const response = await fetch(`${baseUrl}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
    signal
  });
  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: response.status, json, headers: response.headers };
}

// Waits until `condition` holds; a test must not sit forever on something that never happens.
async function until(condition, label, timeout = 5000) {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > timeout) throw new Error(`timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

// Sends the path exactly as written, so "../" and "%2e" reach the server unnormalised.
function rawStatus(baseUrl, pathname) {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port: Number(new URL(baseUrl).port), path: pathname }, (response) => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    request.on('error', reject);
    request.end();
  });
}

let mock;
let tmp;
let configA;
let withKey; // normal setup: a high rate limit
let withoutKey; // no API key and a rate limit of 2
let shortTimeout; // 300 ms upstream timeout
let noGateway; // gateway address that nobody listens on
let unsavable; // an image directory that cannot be created
let images; // where the other instances keep generated images
let logs; // and their log files

before(async () => {
  mock = await startMockGemini();
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pbrmax-genconcept-'));
  configA = path.join(tmp, 'prompt-config.json');
  fs.copyFileSync(CONFIG, configA);
  images = path.join(tmp, 'images');
  logs = path.join(tmp, 'logs');
  const common = { PORT: '0', GEMINI_BASE_URL: mock.url, GEMINI_MODEL: 'gemini-3.1-flash-image-preview', IMAGE_DIR: images, LOG_DIR: logs };
  withKey = startProxy({
    ...common,
    GEMINI_API_KEY: TEST_KEY,
    PROMPT_CONFIG: configA,
    GENCONCEPT_RATE_MAX: '1000',
    GEMINI_TIMEOUT_MS: '180000'
  });
  withoutKey = startProxy({ ...common, GEMINI_API_KEY: '', PROMPT_CONFIG: CONFIG, GENCONCEPT_RATE_MAX: '2' });
  shortTimeout = startProxy({ ...common, GEMINI_API_KEY: TEST_KEY, PROMPT_CONFIG: CONFIG, GEMINI_TIMEOUT_MS: '300' });
  // A port that was in use a moment ago and is now closed.
  const closed = await new Promise((resolve) => {
    const probe = net.createServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(`http://127.0.0.1:${port}`));
    });
  });
  noGateway = startProxy({ ...common, GEMINI_BASE_URL: closed, GEMINI_API_KEY: TEST_KEY, PROMPT_CONFIG: CONFIG });
  // The parent of this directory is a regular file, so it can never be created.
  fs.writeFileSync(path.join(tmp, 'blocker'), '');
  unsavable = startProxy({ ...common, IMAGE_DIR: path.join(tmp, 'blocker', 'images'), GEMINI_API_KEY: TEST_KEY, PROMPT_CONFIG: CONFIG });
  await Promise.all([withKey.baseUrl, withoutKey.baseUrl, shortTimeout.baseUrl, noGateway.baseUrl, unsavable.baseUrl]);
});

after(async () => {
  await Promise.all([withKey.stop(), withoutKey.stop(), shortTimeout.stop(), noGateway.stop(), unsavable.stop()]);
  await mock.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('OPTIONS answers 204 and every response allows cross-origin requests', async () => {
  const base = await withKey.baseUrl;
  const preflight = await fetch(`${base}/api/genconcept`, { method: 'OPTIONS' });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), '*');

  const missing = await fetch(`${base}/api/nothing`, { method: 'POST', body: '{}' });
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'not found' });
  assert.equal(missing.headers.get('access-control-allow-origin'), '*');

  // A malformed path gets a 404 and does not take the server down.
  const raw = await new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port: Number(new URL(base).port), path: '//[?' }, resolve);
    request.on('error', reject);
    request.end();
  });
  assert.equal(raw.statusCode, 404);
  assert.equal((await fetch(`${base}/api/genconcept`, { method: 'OPTIONS' })).status, 204);
});

test('text and tags: calls the gateway directly and returns the image as a data URL', async () => {
  const { status, json } = await post(await withKey.baseUrl, {
    prompt: '宋代破损青瓷长颈瓶',
    tags: { category: 'daily', material: 'ceramic', condition: 'weathered', color: 'green' }
  });
  assert.equal(status, 200);
  assert.equal(json.image, `data:image/jpeg;base64,${PNG_1X1}`); // the type comes from the gateway
  assert.equal(json.prompt_version, SHIPPED_VERSION);
  assert.equal(json.usage.totalTokenCount, 1162);
  assert.equal(typeof json.latency_ms, 'number');
  assert.match(json.image_url, /^\/generated\/gen-[0-9a-f-]{36}\.jpg$/);

  const blocks = json.assembled_prompt.split('\n\n');
  assert.equal(blocks.length, 3);
  assert.ok(blocks[0].startsWith('The following rules are mandatory'));
  assert.equal(blocks[1], '宋代破损青瓷长颈瓶');
  assert.ok(blocks[2].includes('Material: ceramic, with a glaze layer'));
  assert.ok(blocks[2].includes('Condition: weathered, with erosion, pitting, fading and fine cracks.'));

  // What went to the gateway.
  const sent = mock.requests.at(-1);
  assert.equal(sent.url, '/v1beta/models/gemini-3.1-flash-image-preview:generateContent');
  assert.equal(sent.method, 'POST');
  assert.equal(sent.authorization, `Bearer ${TEST_KEY}`);
  assert.deepEqual(sent.body, {
    contents: [{ parts: [{ text: json.assembled_prompt }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1', imageSize: '1K' } }
  });
});

test('reference images go first as inlineData, and their constraints go into the prompt', async () => {
  const jpeg = 'data:image/jpeg;base64,/9j/AAA';
  const { status, json } = await post(await withKey.baseUrl, {
    prompt: '用同样的造型，换成青铜',
    refs: [PNG, jpeg],
    ref_mode: 'material',
    aspect_ratio: 'auto',
    image_size: '2K'
  });
  assert.equal(status, 200);
  const lastBlock = json.assembled_prompt.split('\n\n').at(-1);
  assert.equal(lastBlock.startsWith('Use the attached reference image(s) only as a MATERIAL reference'), true);

  const sent = mock.requests.at(-1).body;
  assert.deepEqual(sent.contents[0].parts.slice(0, 2), [
    { inlineData: { mimeType: 'image/png', data: PNG_1X1 } },
    { inlineData: { mimeType: 'image/jpeg', data: '/9j/AAA' } }
  ]);
  assert.equal(sent.contents[0].parts[2].text, json.assembled_prompt);
  // "auto" leaves aspectRatio out.
  assert.deepEqual(sent.generationConfig, { responseModalities: ['IMAGE'], imageConfig: { imageSize: '2K' } });
});

test('bad requests are rejected before anything reaches the gateway', async () => {
  const base = await withKey.baseUrl;
  const big = (miB) => `data:image/png;base64,${'A'.repeat(miB * MiB)}`;
  const cases = [
    ['{ not json', 400, 'invalid JSON body'],
    ['[1, 2]', 400, 'invalid request body (JSON object expected)'],
    [{}, 400, 'nothing to generate (need prompt, tags or refs)'],
    [{ prompt: 7 }, 400, 'prompt must be a string'],
    [{ prompt: 'x'.repeat(1025) }, 400, 'prompt too long (max 1024 characters)'],
    [{ tags: [] }, 400, 'tags must be an object'],
    [{ tags: { colr: 'red' } }, 400, 'unknown tag dimension: "colr"'],
    [{ tags: { material: 'clay' } }, 400, 'unknown tag material: "clay"'],
    [{ refs: [PNG], ref_mode: 'vibe' }, 400, 'invalid ref_mode (shape|material)'],
    [{ refs: 'nope' }, 400, 'refs must be an array of data URLs'],
    [{ refs: new Array(6).fill(PNG) }, 400, 'too many refs (max 5)'],
    [{ refs: [PNG, 'data:image/gif;base64,R0lG'] }, 400, 'refs[1]: invalid base64 image data (png, jpeg or webp)'],
    [{ refs: [big(10) + 'A'] }, 413, 'refs[0]: image too large (max ~7.5MB)'],
    [{ refs: [big(7), big(7), big(7)] }, 413, 'references too large (max ~20MB total)'],
    [{ prompt: '台灯', aspect_ratio: 'wide' }, 400, 'invalid aspect_ratio (auto or a:b)'],
    [{ prompt: '台灯', aspect_ratio: ['1:1'] }, 400, 'invalid aspect_ratio (auto or a:b)'],
    [{ prompt: '台灯', image_size: '8K' }, 400, 'invalid image_size (512|1K|2K|4K)'],
    [{ prompt: '台灯', image_size: ['1K'] }, 400, 'invalid image_size (512|1K|2K|4K)']
  ];
  const before = mock.requests.length;
  for (const [body, status, error] of cases) {
    const response = await post(base, body);
    assert.deepEqual(response.json, { error }, JSON.stringify(body).slice(0, 60));
    assert.equal(response.status, status, error);
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
  }
  assert.equal(mock.requests.length, before);
});

test('a body over 25 MB is answered with 413', async () => {
  const response = await post(await withKey.baseUrl, { prompt: 'x'.repeat(26 * MiB) });
  assert.equal(response.status, 413);
  assert.deepEqual(response.json, { error: 'payload too large' });
});

test('tags only, and a reference only, are both enough to generate', async () => {
  const base = await withKey.baseUrl;
  const tagsOnly = await post(base, { tags: { style: 'oriental', material: ['metal', 'wood'] } });
  assert.equal(tagsOnly.status, 200);
  const tagsBlock = tagsOnly.json.assembled_prompt.split('\n\n')[1];
  assert.ok(tagsBlock.includes('Style: traditional East Asian (Chinese) design.'));
  assert.ok(tagsBlock.includes('Material: metal, with physically correct reflectance, micro-scratches and machined or cast surface detail; wood, with visible grain, pores and fine tool marks.'));

  const refOnly = await post(base, { refs: [PNG] });
  assert.equal(refOnly.status, 200);
  // No description and no tags, so the reference is the subject: rules, then the shape
  // constraint (shape is the default ref_mode).
  const blocks = refOnly.json.assembled_prompt.split('\n\n');
  assert.equal(blocks.length, 2);
  assert.ok(blocks[0].startsWith('The following rules are mandatory'));
  assert.ok(blocks[1].startsWith('Use the attached reference image(s) only as a SHAPE reference'));
});

test('gateway failures', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok')); // restore even when an assertion fails

  mock.setMode('http500');
  const failed = await post(base, { prompt: '台灯' });
  assert.equal(failed.status, 502);
  assert.equal(failed.json.error, 'Gemini HTTP 500');
  // Addresses in the upstream answer are masked.
  assert.ok(failed.json.detail.includes('[url]') && failed.json.detail.includes('[host]'));
  assert.ok(!failed.json.detail.includes('relay.example.com') && !failed.json.detail.includes('10.0.0.8'));

  mock.setMode('noimage');
  const empty = await post(base, { prompt: '台灯' });
  assert.equal(empty.status, 502);
  assert.equal(empty.json.error, 'no image in response');
  // detail is the beginning of the upstream answer.
  assert.ok(empty.json.detail.startsWith('{"candidates"'));
  assert.ok(empty.json.detail.includes('I cannot create that.'));

  mock.setMode('blocked');
  const blocked = await post(base, { prompt: '台灯' });
  assert.equal(blocked.status, 422);
  assert.deepEqual(blocked.json, { error: 'blocked by safety filter', detail: 'PROHIBITED_CONTENT' });

  mock.setMode('hang');
  const slow = await post(await shortTimeout.baseUrl, { prompt: '台灯' });
  assert.equal(slow.status, 504);
  assert.equal(slow.json.error, 'Gemini timeout');

  const unreachable = await post(await noGateway.baseUrl, { prompt: '台灯' });
  assert.equal(unreachable.status, 502);
  assert.deepEqual(unreachable.json, { error: 'Gemini network error [ECONNREFUSED]' });
});

test('prompt config edits apply without a restart; a broken edit keeps the last valid version', async () => {
  const base = await withKey.baseUrl;
  const valid = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));

  fs.writeFileSync(configA, JSON.stringify({ ...valid, version: '2099-01-01.1', base_rules: { ...valid.base_rules, forbidden: `${valid.base_rules.forbidden} MARKER.` } }));
  const first = await post(base, { prompt: '台灯' });
  assert.equal(first.status, 200);
  assert.equal(first.json.prompt_version, '2099-01-01.1');
  assert.ok(first.json.assembled_prompt.includes('MARKER.'));

  fs.writeFileSync(configA, '{ not json');
  const second = await post(base, { prompt: '台灯' });
  assert.equal(second.status, 200);
  assert.equal(second.json.prompt_version, '2099-01-01.1');

  fs.writeFileSync(configA, JSON.stringify({ ...valid, version: '2099-01-02.1' }));
  const third = await post(base, { prompt: '台灯' });
  assert.equal(third.json.prompt_version, '2099-01-02.1');
  assert.ok(!third.json.assembled_prompt.includes('MARKER.'));
  assert.match(withKey.output(), /prompt-config reloaded: version 2099-01-01\.1/);
});

test('without GEMINI_API_KEY the answer is 500, after the rate limit', async () => {
  const base = await withoutKey.baseUrl;
  const first = await post(base, { prompt: '台灯' });
  assert.equal(first.status, 500);
  assert.deepEqual(first.json, { error: 'GEMINI_API_KEY not set' });

  const second = await post(base, { prompt: '台灯' });
  assert.equal(second.status, 500);

  const third = await post(base, { prompt: '台灯' });
  assert.equal(third.status, 429);
  assert.deepEqual(third.json, { error: 'too many generation requests — retry in ~2min' });
});

test('the gateway spelling the fields with underscores is understood all the same', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('snake');
  const { status, json } = await post(base, { prompt: '台灯' });
  assert.equal(status, 200);
  assert.equal(json.image, `data:image/png;base64,${PNG_1X1}`);
  assert.match(json.image_url, /^\/generated\/gen-[0-9a-f-]{36}\.png$/);
});

const STEP = { route: '/api/genfour/step' };

test('four views step by step: every view after the front is built on the views made before it', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('sample');
  const views = {};
  const run = async (body) => {
    const { status, json } = await post(base, body, STEP);
    assert.equal(status, 200, JSON.stringify(json).slice(0, 200));
    return json;
  };
  const fileOf = (view) => fs.readFileSync(path.join(images, path.basename(view.image_url)));

  views.front = await run({ step: 'front', prompt: '宋代破损青瓷长颈瓶', tags: { material: 'ceramic', condition: 'weathered' } });
  assert.equal(views.front.step, 'front');
  // The front of a turnaround faces the camera; it is not the three-quarter view of a concept image.
  assert.match(views.front.assembled_prompt, /straight-on FRONT view/);
  assert.ok(!views.front.assembled_prompt.includes('three-quarter'));
  assert.ok(views.front.assembled_prompt.includes('宋代破损青瓷长颈瓶'));
  assert.deepEqual(mock.requests.at(-1).body.contents[0].parts, [{ text: views.front.assembled_prompt }]);

  views.left = await run({ step: 'left', tags: { material: 'ceramic' }, views: { front: views.front.image_url } });
  let parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 2);
  assert.deepEqual(parts[0].inlineData, { mimeType: 'image/jpeg', data: fileOf(views.front).toString('base64') });
  assert.match(parts[1].text, /in order: the FRONT view\. Generate the exact same subject seen from 90 degrees to the LEFT of the FRONT reference/);
  assert.match(parts[1].text, /front of the subject points to the RIGHT edge/);
  assert.ok(!parts[1].text.includes('宋代破损青瓷长颈瓶'), 'the description is left out: the references define the subject');
  assert.ok(parts[1].text.includes('Material: ceramic, with a glaze layer'));
  assert.ok(parts[1].text.includes('fully transparent'), 'every view is a cut-out like the four views of the library');
  assert.ok(!parts[1].text.includes('#111111'), 'the dark backdrop is for concept images only');

  // The order in the request does not matter: references always go with the front first.
  views.right = await run({ step: 'right', views: { left: views.left.image_url, front: views.front.image_url } });
  parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 3);
  assert.ok(Buffer.from(parts[0].inlineData.data, 'base64').equals(fileOf(views.front)));
  assert.ok(Buffer.from(parts[1].inlineData.data, 'base64').equals(fileOf(views.left)));
  assert.match(parts[2].text, /in order: the FRONT view, the view from 90 degrees to the LEFT of the front\. /);
  assert.match(parts[2].text, /front of the subject points to the LEFT edge/);

  views.back = await run({ step: 'back', views: { front: views.front.image_url, left: views.left.image_url, right: views.right.image_url } });
  parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 4);
  assert.match(parts[3].text, /in order: the FRONT view, the view from 90 degrees to the LEFT of the front, the view from 90 degrees to the RIGHT of the front\. /);
  assert.match(parts[3].text, /BACK faces the camera/);
});

test('a variant: every step is given the four views as they are and the description of the change', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('sample');
  const post4 = async (body) => {
    const { status, json } = await post(base, body, STEP);
    assert.equal(status, 200, JSON.stringify(json).slice(0, 200));
    return json;
  };
  // The four views of the object as it is now: an earlier run.
  const now = {};
  now.front = await post4({ step: 'front', prompt: '一辆玩具卡车' });
  now.left = await post4({ step: 'left', views: { front: now.front.image_url } });
  now.right = await post4({ step: 'right', views: { front: now.front.image_url, left: now.left.image_url } });
  now.back = await post4({ step: 'back', views: { front: now.front.image_url, left: now.left.image_url, right: now.right.image_url } });
  const current = Object.fromEntries(Object.entries(now).map(([name, view]) => [name, view.image_url]));
  const bytes = (view) => fs.readFileSync(path.join(images, path.basename(view.image_url))).toString('base64');
  const order = ['front', 'left', 'right', 'back'];
  const prompt = '车斗改成绿色';

  // The new front: the four views as they are, then the instruction.
  const variant = { front: await post4({ step: 'front', prompt, base: current }) };
  let parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 5);
  order.forEach((name, i) => assert.deepEqual(parts[i].inlineData, { mimeType: 'image/jpeg', data: bytes(now[name]) }));
  assert.equal(parts[4].text, variant.front.assembled_prompt);
  assert.match(parts[4].text, /four CURRENT views of ONE object, in order: the FRONT view, the LEFT view, the RIGHT view, the BACK view/);
  assert.match(parts[4].text, /with this change applied: 车斗改成绿色\./);
  assert.match(parts[4].text, /straight-on FRONT view/);

  // A later view: the four views as they are, then the new views of the variant, then the instruction.
  variant.left = await post4({ step: 'left', prompt, base: current, views: { front: variant.front.image_url } });
  parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 6);
  order.forEach((name, i) => assert.deepEqual(parts[i].inlineData, { mimeType: 'image/jpeg', data: bytes(now[name]) }));
  assert.deepEqual(parts[4].inlineData, { mimeType: 'image/jpeg', data: bytes(variant.front) });
  assert.match(parts[5].text, /Then the NEW views made so far, in order: the NEW FRONT view\. The NEW FRONT view is the CURRENT FRONT view/);
  assert.match(parts[5].text, /Generate the NEW LEFT view: the CURRENT LEFT view with the same change applied\./);
  await post4({ step: 'right', prompt, base: current, views: { front: variant.front.image_url, left: variant.left.image_url } });
  parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 7);
  assert.match(parts[6].text, /in order: the NEW FRONT view, the NEW LEFT view\. /);

  // A picture of the library goes in as the image itself.
  const { status, json: fromLibrary } = await post(base, { step: 'front', prompt, base: Object.fromEntries(order.map((name) => [name, PNG])) }, STEP);
  assert.equal(status, 200, JSON.stringify(fromLibrary).slice(0, 200));
  assert.ok(mock.requests.at(-1).body.contents[0].parts.slice(0, 4).every((part) => part.inlineData?.mimeType === 'image/png'));

  // What is refused, before anything reaches the model.
  const before = mock.requests.length;
  const refused = async (body, error) => {
    const { status, json } = await post(base, body, STEP);
    assert.deepEqual(json, { error }, JSON.stringify(body));
    assert.equal(status, 400);
  };
  await refused({ step: 'front', base: current }, 'a variant needs a prompt: say what to change');
  await refused({ step: 'left', base: current, views: { front: variant.front.image_url } }, 'a variant needs a prompt: say what to change');
  await refused({ step: 'front', prompt, base: current, refs: [PNG] }, 'refs cannot go together with base: a variant is made from its views');
  await refused({ step: 'front', prompt, base: { front: current.front } }, 'base.left is needed: pass the address of a view this service generated, or the image as a data URL');
  await refused({ step: 'front', prompt, base: { ...current, back: '/assets/everyday-cutouts/camera/back.png' } }, 'base.back: invalid base64 image data (png, jpeg or webp)');
  await refused({ step: 'front', prompt, base: { ...current, back: `/generated/gen-${'0'.repeat(36)}.jpg` } }, 'base.back: not an image this service generated; pass the address of one, or the image as a data URL');
  await refused({ step: 'front', prompt, base: [PNG, PNG, PNG, PNG] }, 'base must be an object with a picture for each of front, left, right, back');
  assert.equal(mock.requests.length, before);
});

test('four views step by step: a step that cannot be built is refused before anything reaches the model', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('sample');
  const needed = 'view "front" is needed for step left: pass the address of a view this service generated';
  const never = `/generated/gen-${'0'.repeat(36)}.jpg`; // well formed, but never made
  const refused = async (body, error) => {
    const before = mock.requests.length;
    const { status, json } = await post(base, body, STEP);
    assert.deepEqual(json, { error }, JSON.stringify(body));
    assert.equal(status, 400);
    assert.equal(mock.requests.length, before, JSON.stringify(body));
  };

  await refused({ prompt: '台灯' }, 'invalid step (front|left|right|back|top|bottom)');
  await refused({ step: 'under', prompt: '台灯' }, 'invalid step (front|left|right|back|top|bottom)');
  // The top view is asked for without saying which views the run makes: then it is made from the default
  // four before it, none of which is there.
  await refused({ step: 'top', prompt: '台灯' }, 'view "front" is needed for step top: pass the address of a view this service generated');
  await refused({ step: 'front' }, 'nothing to generate (need prompt, tags or refs)');
  // Which views a run makes is said with "steps": a list of view names that has the front.
  await refused({ step: 'front', prompt: '台灯', steps: 'front' }, 'steps must be an array of view names');
  await refused({ step: 'front', prompt: '台灯', steps: ['front', 'side'] }, 'invalid step in steps (front|left|right|back|top|bottom)');
  await refused({ step: 'front', prompt: '台灯', steps: [7] }, 'invalid step in steps (front|left|right|back|top|bottom)');
  await refused({ step: 'front', prompt: '台灯', steps: ['left', 'back'] }, 'steps must include the front view: every other view is made from it');
  await refused({ step: 'front', prompt: '台灯', steps: [] }, 'steps must include the front view: every other view is made from it');
  await refused({ step: 'left', prompt: '台灯', views: { front: never }, steps: ['front', 'back'] }, 'step "left" is not one of the steps of this run (front, back)');
  await refused({ step: 'left' }, needed);
  await refused({ step: 'left', views: { front: 'data:image/png;base64,iVBORw0KGgo=' } }, needed);
  await refused({ step: 'left', views: { front: never } }, needed);
  await refused({ step: 'left', views: { front: 'http://127.0.0.1/assets/rock/Rock.jpg' } }, needed);

  const { json: front } = await post(base, { step: 'front', prompt: '台灯' }, STEP);
  await refused({ step: 'right', views: { front: front.image_url } }, 'view "left" is needed for step right: pass the address of a view this service generated');
  await refused({ step: 'left', views: { front: front.image_url }, refs: [PNG] }, 'refs are only used for the front view');
  await refused({ step: 'left', views: { front: front.image_url }, image_size: '8K' }, 'invalid image_size (512|1K|2K|4K)');
});

test('six views: the top and the bottom can be made too, each built on the views before it', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('sample');
  const steps = ['front', 'left', 'right', 'back', 'top', 'bottom'];
  const views = {};
  const run = async (body) => {
    const { status, json } = await post(base, { ...body, steps }, STEP);
    assert.equal(status, 200, JSON.stringify(json).slice(0, 200));
    return json;
  };
  const fileOf = (view) => fs.readFileSync(path.join(images, path.basename(view.image_url)));
  const earlier = () => Object.fromEntries(Object.entries(views).map(([name, view]) => [name, view.image_url]));

  views.front = await run({ step: 'front', prompt: '一辆红车头、蓝车斗的玩具卡车' });
  views.left = await run({ step: 'left', views: earlier() });
  views.right = await run({ step: 'right', views: earlier() });
  views.back = await run({ step: 'back', views: earlier() });
  // Parts per step, text included: the text, then one part more for each reference.
  assert.deepEqual(mock.requests.slice(-4).map((request) => request.body.contents[0].parts.length), [1, 2, 3, 4]);

  views.top = await run({ step: 'top', views: earlier() });
  let parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 4);
  // The back view is made but is not a reference for the top: the front, the left and the right are.
  assert.deepEqual(parts.slice(0, 3).map((part) => part.inlineData.data), [views.front, views.left, views.right].map((view) => fileOf(view).toString('base64')));
  assert.match(parts[3].text, /in order: the FRONT view, the view from 90 degrees to the LEFT of the front, the view from 90 degrees to the RIGHT of the front\. Generate the exact same subject seen from 90 degrees ABOVE the FRONT reference/);
  assert.match(parts[3].text, /front of the subject lies along the BOTTOM edge of the picture/);
  assert.match(parts[3].text, /fully transparent/, 'a cut-out like every other view');
  assert.equal(views.top.step, 'top');

  views.bottom = await run({ step: 'bottom', views: earlier() });
  parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 4);
  assert.match(parts[3].text, /seen from 90 degrees BELOW the FRONT reference/);
  assert.match(parts[3].text, /front of the subject lies along the TOP edge of the picture/);
});

test('a run makes only the views it names: a view is built on the views before it that the run makes', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('sample');
  const run = async (body) => {
    const { status, json } = await post(base, body, STEP);
    assert.equal(status, 200, JSON.stringify(json).slice(0, 200));
    return json;
  };
  const text = () => mock.requests.at(-1).body.contents[0].parts.at(-1).text;
  const pictures = () => mock.requests.at(-1).body.contents[0].parts.filter((part) => part.inlineData).length;

  // Front and back: the back is made from the front alone.
  const front = await run({ step: 'front', prompt: '一盏黄铜煤油灯', steps: ['front', 'back'] });
  await run({ step: 'back', views: { front: front.image_url }, steps: ['front', 'back'] });
  assert.equal(pictures(), 1);
  assert.match(text(), /in order: the FRONT view\. Generate the exact same subject seen from 180 degrees from the FRONT reference/);

  // Front and right: there is no left view to be the opposite of, and the prompt does not bring it up.
  const second = await run({ step: 'front', prompt: '一把木柄螺丝刀', steps: ['right', 'front'] }); // the order asked for does not matter
  await run({ step: 'right', views: { front: second.image_url }, steps: ['right', 'front'] });
  assert.equal(pictures(), 1);
  assert.match(text(), /points to the LEFT edge of the picture\./);
  assert.ok(!text().includes('opposite the LEFT view'), text());

  // Front and top: the top view is made from the front alone.
  const third = await run({ step: 'front', prompt: '一只陶土花盆', steps: ['front', 'top'] });
  await run({ step: 'top', views: { front: third.image_url }, steps: ['front', 'top'] });
  assert.equal(pictures(), 1);
  assert.match(text(), /in order: the FRONT view\. Generate the exact same subject seen from 90 degrees ABOVE the FRONT reference/);
  assert.ok(!text().includes('side references show how deep'), text());
  // A view is made in the order of making whatever order the caller writes: left comes before top.
  const mixed = await run({ step: 'front', prompt: '一只木碗', steps: ['top', 'front', 'left'] });
  await run({ step: 'left', views: { front: mixed.image_url }, steps: ['top', 'front', 'left'] });
  assert.equal(pictures(), 1);
  await run({ step: 'top', views: { front: mixed.image_url, left: mixed.image_url }, steps: ['top', 'front', 'left'] });
  assert.equal(pictures(), 2);
  assert.match(text(), /in order: the FRONT view, the view from 90 degrees to the LEFT of the front\. Generate/);

  // Asked for without "steps", the top view is a fifth view after the default four.
  const fourth = await run({ step: 'front', prompt: '一块手表' });
  const left = await run({ step: 'left', views: { front: fourth.image_url } });
  const right = await run({ step: 'right', views: { front: fourth.image_url, left: left.image_url } });
  await run({ step: 'top', views: { front: fourth.image_url, left: left.image_url, right: right.image_url } });
  assert.equal(pictures(), 3);
  assert.match(text(), /in order: the FRONT view, the view from 90 degrees to the LEFT of the front, the view from 90 degrees to the RIGHT of the front\. /);
});

test('a variant of a chosen set of views is made from exactly those views', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('sample');
  const run = async (body) => {
    const { status, json } = await post(base, body, STEP);
    assert.equal(status, 200, JSON.stringify(json).slice(0, 200));
    return json;
  };
  const prompt = '车斗改成绿色';
  // An object with all six views.
  const now = {};
  const six = ['front', 'left', 'right', 'back', 'top', 'bottom'];
  now.front = await run({ step: 'front', prompt: '一辆玩具卡车', steps: six });
  const refsOf = (steps, name) => Object.fromEntries(steps.slice(0, steps.indexOf(name)).filter((view) => view !== 'back').map((view) => [view, now[view].image_url]));
  for (const name of six.slice(1)) now[name] = await run({ step: name, steps: six, views: refsOf(six, name) });
  const current = Object.fromEntries(six.map((name) => [name, now[name].image_url]));
  const bytes = (view) => fs.readFileSync(path.join(images, path.basename(view.image_url))).toString('base64');

  // Every step starts with the six views as they are, and the front is asked for as "six".
  const variant = { front: await run({ step: 'front', prompt, base: current, steps: six }) };
  let parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 7);
  six.forEach((name, i) => assert.equal(parts[i].inlineData.data, bytes(now[name]), name));
  assert.match(parts[6].text, /You are given the six CURRENT views of ONE object, in order: the FRONT view, the LEFT view, the RIGHT view, the BACK view, the TOP view, the BOTTOM view\./);
  // A later view: the six as they are, then the new views made before it.
  variant.left = await run({ step: 'left', prompt, base: current, steps: six, views: { front: variant.front.image_url } });
  await run({ step: 'right', prompt, base: current, steps: six, views: { front: variant.front.image_url, left: variant.left.image_url } });
  parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 9);
  assert.match(parts[8].text, /First its six CURRENT views/);
  assert.match(parts[8].text, /Then the NEW views made so far, in order: the NEW FRONT view, the NEW LEFT view\./);

  // An object with two views: front and back.
  const two = ['front', 'back'];
  const pair = {};
  pair.front = await run({ step: 'front', prompt: '一只陶土花盆', steps: two });
  pair.back = await run({ step: 'back', steps: two, views: { front: pair.front.image_url } });
  const pairNow = { front: pair.front.image_url, back: pair.back.image_url };
  await run({ step: 'front', prompt, base: pairNow, steps: two });
  parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 3);
  assert.match(parts[2].text, /You are given the two CURRENT views of ONE object, in order: the FRONT view, the BACK view\./);
  await run({ step: 'back', prompt, base: pairNow, steps: two, views: { front: pair.front.image_url } });
  parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 4);
  assert.match(parts[3].text, /Generate the NEW BACK view: the CURRENT BACK view with the same change applied\./);

  // What is refused, before anything reaches the model.
  const before = mock.requests.length;
  const refused = async (body, error) => {
    const { status, json } = await post(base, body, STEP);
    assert.deepEqual(json, { error }, JSON.stringify(body));
    assert.equal(status, 400);
  };
  // The object must have the back view that the run makes again.
  await refused({ step: 'front', prompt, base: { front: current.front }, steps: two }, 'base.back is needed: pass the address of a view this service generated, or the image as a data URL');
  assert.equal(mock.requests.length, before);
});

test('a variant of one view alone, and one view of a set made anew on its own (the studio of Mind Palace)', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('sample');
  const run = async (body) => {
    const { status, json } = await post(base, body, STEP);
    assert.equal(status, 200, JSON.stringify(json).slice(0, 200));
    return json;
  };
  const prompt = '换成松石绿';
  const bytes = (view) => fs.readFileSync(path.join(images, path.basename(view.image_url))).toString('base64');

  // An object with its front only: the variant is that front with the change applied, asked for as one view.
  // (Until 2026-12-24 the service turned this down and said to start a new run with the picture as reference.)
  const now = { front: await run({ step: 'front', prompt: '一只陶土花盆' }) };
  await run({ step: 'front', prompt, base: { front: now.front.image_url }, steps: ['front'] });
  let parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 2);
  assert.deepEqual(parts[0].inlineData, { mimeType: 'image/jpeg', data: bytes(now.front) });
  assert.match(parts[1].text, /^The following rules are mandatory[\s\S]*You are given the CURRENT FRONT view of ONE object\. Generate its NEW FRONT view: the CURRENT FRONT view with this change applied: 换成松石绿\./);
  assert.ok(!parts[1].text.includes('CURRENT views'), 'one view is not asked for as several');

  // Four views: the back made anew on its own, from the four as they are and the change. No other new
  // view is named, and the prompt says so.
  now.left = await run({ step: 'left', views: { front: now.front.image_url } });
  now.right = await run({ step: 'right', views: { front: now.front.image_url, left: now.left.image_url } });
  now.back = await run({ step: 'back', views: { front: now.front.image_url, left: now.left.image_url, right: now.right.image_url } });
  const order = ['front', 'left', 'right', 'back'];
  const current = Object.fromEntries(order.map((name) => [name, now[name].image_url]));
  await run({ step: 'back', prompt, base: current });
  parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 5);
  order.forEach((name, i) => assert.deepEqual(parts[i].inlineData, { mimeType: 'image/jpeg', data: bytes(now[name]) }));
  assert.match(parts[4].text, /First its four CURRENT views, in order: the FRONT view, the LEFT view, the RIGHT view, the BACK view\. Then the NEW views made so far, in order: none\./);
  assert.match(parts[4].text, /Generate the NEW BACK view: the CURRENT BACK view with the same change applied\./);
  // Only the new views that are named are given: the front again would be a fifth picture.
  await run({ step: 'left', prompt, base: current, views: { front: current.front } });
  parts = mock.requests.at(-1).body.contents[0].parts;
  assert.equal(parts.length, 6);
  assert.match(parts[5].text, /Then the NEW views made so far, in order: the NEW FRONT view\./);

  // Of a run that is not a variant, every view a step is built on is still needed.
  const { status, json } = await post(base, { step: 'back', views: { front: current.front, left: current.left } }, STEP);
  assert.equal(status, 400);
  assert.deepEqual(json, { error: 'view "right" is needed for step back: pass the address of a view this service generated' });
});

test('a view made anew is built on every other view given, the front included', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('sample');
  const run = async (body) => {
    const { status, json } = await post(base, body, STEP);
    assert.equal(status, 200, JSON.stringify(json).slice(0, 200));
    return json;
  };
  const bytes = (view) => fs.readFileSync(path.join(images, path.basename(view.image_url))).toString('base64');
  const picture = (view) => ({ mimeType: 'image/jpeg', data: bytes(view) });
  const lastParts = () => mock.requests.at(-1).body.contents[0].parts;

  // An object with four views.
  const now = { front: await run({ step: 'front', prompt: '一把黄铜茶壶' }) };
  now.left = await run({ step: 'left', views: { front: now.front.image_url } });
  now.right = await run({ step: 'right', views: { front: now.front.image_url, left: now.left.image_url } });
  now.back = await run({ step: 'back', views: { front: now.front.image_url, left: now.left.image_url, right: now.right.image_url } });
  const current = Object.fromEntries(['front', 'left', 'right', 'back'].map((name) => [name, now[name].image_url]));

  // The back made anew: from the three others, and nothing of a description or a change.
  await run({ step: 'back', anew: true, views: { front: current.front, left: current.left, right: current.right } });
  let parts = lastParts();
  assert.equal(parts.length, 4);
  ['front', 'left', 'right'].forEach((name, i) => assert.deepEqual(parts[i].inlineData, picture(now[name]), name));
  assert.match(parts[3].text, /^You are a multi-view product photography synthesizer\. You are given reference images of ONE subject, in order: the FRONT view, the view from 90 degrees to the LEFT of the front, the view from 90 degrees to the RIGHT of the front\. Generate the exact same subject seen from 180 degrees from the FRONT reference/);
  assert.ok(!parts[3].text.includes('茶壶'), 'the description is left out');

  // The front made anew: from the three others, with the camera rule every front has.
  await run({ step: 'front', anew: true, views: { left: current.left, right: current.right, back: current.back } });
  parts = lastParts();
  assert.equal(parts.length, 4);
  ['left', 'right', 'back'].forEach((name, i) => assert.deepEqual(parts[i].inlineData, picture(now[name]), name));
  assert.match(parts[3].text, /in order: the view from 90 degrees to the LEFT of the front, the view from 90 degrees to the RIGHT of the front, the view from directly behind\. Generate the exact same subject seen from straight in front of the subject, so that its FRONT faces the camera/);
  assert.ok(parts[3].text.includes('Use a straight-on FRONT view'), 'the rule a front always has');
  assert.ok(!parts[3].text.includes('茶壶'), 'the description is left out');

  // The views go in the order they are made, whatever order the caller writes them in.
  await run({ step: 'left', anew: true, views: { back: current.back, front: current.front, right: current.right } });
  parts = lastParts();
  assert.deepEqual(parts.slice(0, 3).map((part) => part.inlineData), [picture(now.front), picture(now.right), picture(now.back)]);
  assert.match(parts[3].text, /in order: the FRONT view, the view from 90 degrees to the RIGHT of the front, the view from directly behind\. Generate the exact same subject seen from 90 degrees to the LEFT/);

  // "anew": false is the same as leaving it out: a step of a run is built on the views before it only.
  await run({ step: 'left', anew: false, views: { front: current.front, right: current.right } });
  assert.equal(lastParts().length, 2);

  // What is refused, before anything reaches the model.
  const before = mock.requests.length;
  const refused = async (body, error) => {
    const { status, json } = await post(base, body, STEP);
    assert.deepEqual(json, { error }, JSON.stringify(body));
    assert.equal(status, 400);
  };
  await refused({ step: 'back', anew: true, views: {} }, 'anew needs the other views of the object: pass their addresses in views (front, left, right)');
  await refused({ step: 'back' }, 'view "front" is needed for step back: pass the address of a view this service generated'); // for comparison: the same request without anew
  await refused({ step: 'back', anew: true, views: { back: current.back } }, 'anew: the back view is the one being made; give the other views, not it');
  await refused({ step: 'back', anew: true, views: { front: current.front, left: current.left, right: current.right }, prompt: '把手柄改长' }, 'anew takes no prompt: the other views say what the object is');
  await refused({ step: 'front', anew: true, views: { left: current.left }, refs: [PNG] }, 'anew cannot go together with refs: a view made anew is made from the other views');
  await refused({ step: 'front', anew: true, steps: ['front'], views: { left: current.left }, base: { front: current.front }, prompt: 'x' }, 'anew cannot go together with base: a view made anew is made from the other views, with nothing changed');
  await refused({ step: 'left', anew: true, views: { front: '/generated/gen-not-there.png', right: current.right } }, 'view "front" is needed for step left: pass the address of a view this service generated');
  await refused({ step: 'left', anew: true, views: { front: current.front }, tags: { material: 'gold' } }, 'unknown tag material: "gold"');
  await refused({ step: 'left', anew: 'yes', views: { front: current.front } }, 'anew must be true or false');
  // A view of a six-view run names the five others it could be made from.
  await refused({ step: 'top', steps: VIEW_STEPS, anew: true, views: {} }, 'anew needs the other views of the object: pass their addresses in views (front, left, right, back, bottom)');
  assert.equal(mock.requests.length, before);
  // Asked for without "steps", the top view is a fifth view after the default four, and the three it is given are enough.
  await run({ step: 'top', anew: true, views: { front: current.front, left: current.left, right: current.right } });
  assert.equal(lastParts().length, 4);
});

test('the log keeps every request, with what is worth knowing about it', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  const read = (name) => fs.readFileSync(path.join(logs, `${name}.log`), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const before = read('access').length;

  // A view that comes out, a view that cannot be built, and a gateway that turns a request away.
  mock.setMode('sample');
  const { json: front, headers } = await post(base, { step: 'front', prompt: '宋代破损青瓷长颈瓶', tags: { material: 'ceramic' } }, STEP);
  assert.equal(front.step, 'front');
  const refused = await post(base, { step: 'left' }, STEP);
  assert.equal(refused.status, 400);
  mock.setMode('html500');
  const turnedAway = await post(base, { step: 'left', views: { front: front.image_url } }, STEP);
  assert.equal(turnedAway.status, 502);
  // A caller that gives up before the answer.
  mock.setMode('hang');
  const sent = mock.requests.length;
  const caller = new AbortController();
  const pending = post(base, { step: 'left', views: { front: front.image_url } }, { route: STEP.route, signal: caller.signal });
  await until(() => mock.requests.length === sent + 1, 'the request reaching the model');
  caller.abort();
  await assert.rejects(pending);
  await until(() => read('access').length >= before + 4, 'the four lines');

  const access = read('access').slice(before, before + 4);
  for (const record of access) {
    assert.equal(record.level, 'info');
    assert.match(record.requestId, /^r[0-9a-z]+$/);
    assert.equal(typeof record.durationMs, 'number');
    assert.equal(record.ip, '127.0.0.1');
    assert.equal(record.route, 'genfour/step');
    assert.equal(record.message, 'POST /api/genfour/step');
  }
  // The answer names the request, so that a user can point at the line.
  assert.equal(access[0].requestId, headers.get('x-request-id'));
  assert.deepEqual(
    { status: access[0].status, step: access[0].step, prompt: access[0].prompt, tags: access[0].tags, imageBytes: access[0].imageBytes, inputTokens: access[0].inputTokens, saved: access[0].saved, upstreamStatus: access[0].upstreamStatus },
    { status: 200, step: 'front', prompt: '宋代破损青瓷长颈瓶', tags: { material: 'ceramic' }, imageBytes: fs.statSync(SAMPLE).size, inputTokens: 42, saved: true, upstreamStatus: 200 }
  );
  assert.equal(access[1].status, 400);
  assert.match(access[1].error, /view "front" is needed/);
  assert.equal(access[2].status, 502);
  assert.equal(access[2].error, 'Gemini HTTP 500');
  assert.match(access[2].detail, /openresty/);
  assert.equal(access[2].upstreamKind, 'http');
  assert.deepEqual([access[3].status, access[3].error, access[3].upstreamKind], [499, 'caller went away', 'caller']);

  // A page that is cut off half-way keeps the status it had, marked as cut; the address is still known.
  const cut = http.get(base + '/', (response) => response.destroy());
  await until(
    () => read('access').some((record) => record.aborted === true),
    'the cut-off page in the log'
  );
  const cutRecord = read('access').find((record) => record.aborted === true);
  assert.deepEqual([cutRecord.status, cutRecord.aborted, cutRecord.ip], [200, true, '127.0.0.1']);
  cut.destroy();

  // A gateway failure gets a line of its own in app.log, with what to do about it.
  const warnings = read('app').filter((record) => record.message === 'gateway did not answer');
  assert.equal(warnings.at(-1).requestId, access[2].requestId);
  assert.equal(warnings.at(-1).level, 'warn');
  assert.match(warnings.at(-1).hint, /detail/);
  assert.ok(read('app').some((record) => record.message.startsWith('listening on port')));

  // Nothing secret and nothing huge is written: not the key, not the bytes of a picture (the start
  // of a PNG and of a JPEG in base64 are distinctive), and no line that runs long.
  const everything = ['access', 'app'].map((name) => fs.readFileSync(path.join(logs, `${name}.log`), 'utf8')).join('\n');
  assert.ok(!everything.includes(TEST_KEY));
  assert.ok(!everything.includes('iVBORw0KGgo') && !everything.includes('/9j/4'), 'no picture data');
  assert.ok(everything.split('\n').every((line) => line.length < 4000), 'a log line is small');
});

test('a caller that gives up also stops the request to the model', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('hang');
  const before = mock.requests.length;
  const abortedBefore = mock.aborted;
  const caller = new AbortController();
  const pending = post(base, { prompt: '台灯' }, { signal: caller.signal });
  await until(() => mock.requests.length === before + 1, 'the request reaching the model');
  caller.abort(); // the page was closed, or "stop" was pressed
  await assert.rejects(pending);
  await until(() => mock.aborted === abortedBefore + 1, 'the service dropping its request');
});

test('the generated image is kept on the server and served under /generated/', async (t) => {
  const base = await withKey.baseUrl;
  t.after(() => mock.setMode('ok'));
  mock.setMode('sample'); // a life-size answer: a real 1024x1024 JPEG

  const { status, json } = await post(base, { prompt: '宋代破损青瓷长颈瓶' });
  assert.equal(status, 200);
  const bytes = fs.readFileSync(SAMPLE);
  assert.deepEqual(fs.readFileSync(path.join(images, path.basename(json.image_url))), bytes); // on disk, unchanged
  assert.ok(Buffer.from(json.image.split(',')[1], 'base64').equals(bytes)); // and the same image as a data URL

  const image = await fetch(base + json.image_url);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
  // The page draws these images onto a canvas, so they must be readable across origins.
  assert.equal(image.headers.get('access-control-allow-origin'), '*');
  assert.match(image.headers.get('cache-control'), /immutable/);
  assert.ok(Buffer.from(await image.arrayBuffer()).equals(bytes));
  assert.equal((await fetch(base + json.image_url, { method: 'HEAD' })).status, 200);

  // Nothing else is served from there.
  for (const pathname of [
    '/generated/',
    '/generated/gen-missing.jpg',
    '/generated/prompt-config.json',
    '/generated/..%2Fprompt-config.json',
    '/generated/gen-x.jpg%00.png',
    '/generated/GEN-X.JPG'
  ]) {
    assert.equal(await rawStatus(base, pathname), 404, pathname);
  }
});

test('the prototype page is served next to the API, and nothing else from the repository is', async () => {
  const base = await withKey.baseUrl;
  const ROOT = path.resolve(path.dirname(SERVER), '..');

  const page = await fetch(base + '/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /^text\/html/);
  assert.ok((await page.text()).includes('<title>PBRMAX'), 'what is served at / is not the prototype');
  assert.equal((await fetch(base + '/', { method: 'HEAD' })).status, 200);

  // Files come out unchanged, with their type.
  for (const [url, type] of [['/pbrmax_real_catalog.js', 'text/javascript'], ['/assets/pbrmax-logo.png', 'image/png'], ['/index.html', 'text/html']]) {
    const response = await fetch(base + url);
    assert.equal(response.status, 200, url);
    assert.ok(response.headers.get('content-type').startsWith(type), url);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(fs.readFileSync(path.join(ROOT, url.slice(1)))), url);
  }
  // The page asks for the catalog script with a version suffix.
  assert.equal((await fetch(base + '/pbrmax_real_catalog.js?v=2')).status, 200);

  // A file the browser already has is a 304.
  const asset = await fetch(base + '/assets/pbrmax-logo.png');
  const again = await fetch(base + '/assets/pbrmax-logo.png', { headers: { 'If-Modified-Since': asset.headers.get('last-modified') } });
  assert.equal(again.status, 304);

  // Settings, sources and version control stay private, and so does everything else under assets/.
  for (const pathname of [
    '/server/.env', '/.env', '/.env.example', '/.git/config',
    '/server/index.mjs', '/server/prompt-config.json', '/server/image-generation-api.md', '/image-generation-api.md',
    '/atlas_v2.html', '/pbrmax_gen.js', '/pbrmax_store.js', '/build_merged_prototype.py', '/PRD_v2.md', '/pbrmax_asset_samples/',
    '/assets/', '/assets', '/assets/missing.png', '/assets/nothing.json',
    '/assets/../server/.env', '/assets/%2e%2e/server/.env', '/assets/..%2fserver%2f.env', '/assets/%2e%2e%2fserver%2f.env',
    '/%2e%2e/server/.env',
    '/assets/rock/Rock.jpg%00.png', '/assets/rock/%00Rock.jpg', '/pbrmax_real_catalog.js%00.png',
    '/assets/%E0%A4%A', '/PBRMAX-WORKSHOP-MERGED.HTML'
  ]) {
    assert.equal(await rawStatus(base, pathname), 404, pathname);
  }
});

test('a gateway address that ends in /v1 (the one shown to OpenAI-style clients) is understood too', async (t) => {
  const relayStyle = startProxy({
    PORT: '0',
    GEMINI_BASE_URL: `${mock.url}/v1/`,
    GEMINI_MODEL: 'gemini-3.1-flash-image-preview',
    IMAGE_DIR: images,
    LOG_DIR: logs,
    GEMINI_API_KEY: TEST_KEY,
    PROMPT_CONFIG: CONFIG
  });
  t.after(() => relayStyle.stop());
  const { status } = await post(await relayStyle.baseUrl, { prompt: '台灯' });
  assert.equal(status, 200);
  // The Gemini-style path starts at the host root: nothing of the "/v1" is left in it.
  assert.equal(mock.requests.at(-1).url, '/v1beta/models/gemini-3.1-flash-image-preview:generateContent');
});

test('the thumbnails of the asset library are served: the sample folder, pictures only', async () => {
  const base = await withKey.baseUrl;
  const ROOT = path.resolve(path.dirname(SERVER), '..');
  // The catalog names every thumbnail the asset library shows; folder names are Chinese.
  const thumbnails = [...new Set(fs.readFileSync(path.join(ROOT, 'pbrmax_real_catalog.js'), 'utf8').match(/pbrmax_asset_samples\/images\/[^"]+/g))];
  assert.ok(thumbnails.length > 100, 'the catalog names the thumbnails');
  const address = (thumbnail) => `${base}/${thumbnail.split('/').map(encodeURIComponent).join('/')}`;
  // Every one of them can be fetched.
  let served = 0;
  for (const thumbnail of thumbnails) if ((await fetch(address(thumbnail), { method: 'HEAD' })).status === 200) served++;
  assert.equal(served, thumbnails.length);
  // And what comes back is the file itself.
  for (const thumbnail of [thumbnails[0], thumbnails[300], thumbnails.at(-1)]) {
    const response = await fetch(address(thumbnail));
    assert.match(response.headers.get('content-type'), /^image\//);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(fs.readFileSync(path.join(ROOT, thumbnail))), thumbnail);
  }

  // Only pictures, and only from inside the folder.
  for (const pathname of [
    '/pbrmax_asset_samples/', '/pbrmax_asset_samples/images/', '/pbrmax_asset_samples/README.md', '/pbrmax_asset_samples/index.html',
    '/pbrmax_asset_samples/../server/.env', '/pbrmax_asset_samples/..%2Fserver%2F.env', '/pbrmax_asset_samples/%2e%2e/server/.env'
  ]) {
    assert.equal(await rawStatus(base, pathname), 404, pathname);
  }
});

test('when the image cannot be saved, it still goes out as a data URL', async () => {
  const { status, json } = await post(await unsavable.baseUrl, { prompt: '台灯' });
  assert.equal(status, 200);
  assert.equal(json.image_url, null);
  assert.ok(json.image.startsWith('data:image/jpeg;base64,'));
  assert.match(unsavable.output(), /image not saved/);
});

test('the server refuses to start on an invalid prompt config', () => {
  const file = path.join(tmp, 'broken.json');
  fs.writeFileSync(file, JSON.stringify({ version: 'x', base_rules: {} }));
  const result = spawnSync(process.execPath, [SERVER], {
    env: { ...process.env, PORT: '0', GEMINI_API_KEY: TEST_KEY, GEMINI_BASE_URL: mock.url, PROMPT_CONFIG: file, IMAGE_DIR: images, LOG_DIR: logs },
    encoding: 'utf8'
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /base_rules\.subject must be a non-empty string/);
});

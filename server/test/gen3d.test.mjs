// End-to-end tests of the 3D route: POST /api/gen3d starts a job, GET /api/gen3d/<id> says how it is,
// DELETE /api/gen3d/<id> cancels it. The real server process, with the placeholder that stands in for
// the model (model3d.mjs): no model is called and nothing is paid for.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readGlb } from '../glb.mjs';
import { PNG_1X1, startMockGemini, TEST_KEY } from './mock-gemini.mjs';

const SERVER = fileURLToPath(new URL('../index.mjs', import.meta.url));
const ROOT = fileURLToPath(new URL('../../', import.meta.url)); // the repository, with a trailing slash
const CONFIG = fileURLToPath(new URL('../prompt-config.json', import.meta.url));
const PNG = `data:image/png;base64,${PNG_1X1}`;
const MODEL = { route: '/api/gen3d' };
const MiB = 1024 * 1024;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const MUG = (view) => `/assets/everyday-cutouts/mug/${view}.png`;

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
      await new Promise((resolve) => child.once('exit', resolve));
    }
  };
}
async function call(baseUrl, { route = '/api/gen3d', method = 'POST', body } = {}) {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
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
const post = (baseUrl, body, route = '/api/gen3d') => call(baseUrl, { route, body });
const ask = (baseUrl, id) => call(baseUrl, { route: `/api/gen3d/${id}`, method: 'GET' });
const cancel = (baseUrl, id) => call(baseUrl, { route: `/api/gen3d/${id}`, method: 'DELETE' });

// Asks how the job is until `until` holds for it, and gives back every answer it got on the way.
async function watched(baseUrl, id, until, timeout = 20000) {
  const answers = [];
  const started = Date.now();
  for (;;) {
    const { status, json } = await ask(baseUrl, id);
    assert.equal(status, 200, JSON.stringify(json));
    answers.push(json.job);
    if (until(json.job)) return answers;
    if (Date.now() - started > timeout) throw new Error(`the job never got past: ${JSON.stringify(answers.at(-1))}`);
    await sleep(40);
  }
}
// Asks how the job is until it is over.
const settled = (baseUrl, id) => watched(baseUrl, id, (job) => job.status !== 'running');
const lines = (dir, name) => fs.readFileSync(path.join(dir, `${name}.log`), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));

let mock;
let tmp;
let logs;
let normal; // takes half a second over its stages
let quick; // answers at once, and allows two 3D jobs a window
let slow; // never finishes in time: half a second is all it gets
let patient; // would take a while: for cancelling
let unsavable; // a model directory that cannot be created
let forgetful; // forgets jobs as soon as it may
const dirs = {};

before(async () => {
  mock = await startMockGemini();
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pbrmax-gen3d-'));
  logs = path.join(tmp, 'logs');
  fs.mkdirSync(logs);
  const dir = (name) => {
    dirs[name] = path.join(tmp, name);
    return dirs[name];
  };
  const common = { PORT: '0', GEMINI_BASE_URL: mock.url, GEMINI_API_KEY: TEST_KEY, PROMPT_CONFIG: CONFIG, LOG_DIR: logs, GENCONCEPT_RATE_MAX: '1000', GEN3D_RATE_MAX: '1000' };
  normal = startProxy({ ...common, IMAGE_DIR: dir('normal'), MODEL3D_PLACEHOLDER_DELAY_MS: '500' });
  quick = startProxy({ ...common, IMAGE_DIR: dir('quick'), MODEL3D_PLACEHOLDER_DELAY_MS: '0', GEN3D_RATE_MAX: '2' });
  slow = startProxy({ ...common, IMAGE_DIR: dir('slow'), MODEL3D_PLACEHOLDER_DELAY_MS: '20000', MODEL3D_TIMEOUT_MS: '500' });
  patient = startProxy({ ...common, IMAGE_DIR: dir('patient'), MODEL3D_PLACEHOLDER_DELAY_MS: '20000' });
  // The parent of this directory is a regular file, so it can never be created.
  fs.writeFileSync(path.join(tmp, 'blocker'), '');
  unsavable = startProxy({ ...common, IMAGE_DIR: path.join(tmp, 'blocker', 'models'), MODEL3D_PLACEHOLDER_DELAY_MS: '0' });
  forgetful = startProxy({ ...common, IMAGE_DIR: dir('forgetful'), MODEL3D_PLACEHOLDER_DELAY_MS: '0', GEN3D_KEEP_MS: '200', LOG_DIR: path.join(tmp, 'none') });
  await Promise.all([normal.baseUrl, quick.baseUrl, slow.baseUrl, patient.baseUrl, unsavable.baseUrl, forgetful.baseUrl]);
});

after(async () => {
  await Promise.all([normal.stop(), quick.stop(), slow.stop(), patient.stop(), unsavable.stop(), forgetful.stop()]);
  await mock.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('a prompt alone is enough: the job answers at once, says how it is, and ends in a model file', async () => {
  const base = await normal.baseUrl;
  const { status, json, headers } = await post(base, { prompt: '一块风化的岩石' });
  assert.equal(status, 202);
  assert.deepEqual(Object.keys(json), ['job']);
  const { job } = json;
  assert.match(job.id, /^m3d-[0-9a-f-]{36}$/);
  // It has begun by the time the answer goes out, so it may already be in its first stage.
  assert.equal(job.status, 'running');
  assert.ok(['queued', 'shape'].includes(job.stage) && job.progress <= 4, JSON.stringify(job));
  assert.deepEqual([job.provider, job.result, job.error], ['placeholder', null, null]);
  assert.equal(typeof job.created_at, 'number');
  // A model is asked for by its address on the server; the answer names the request, for its log line.
  assert.ok(headers.get('x-request-id'));

  // Asked again and again while it runs: it goes through its stages, and never back.
  const answers = await settled(base, job.id);
  assert.ok(answers.length > 2, `asked ${answers.length} times`);
  const stages = answers.map((answer) => answer.stage);
  assert.ok(stages.includes('shape'), `stages seen: ${stages}`);
  assert.ok(stages.includes('texture'), `stages seen: ${stages}`);
  answers.forEach((answer, index) => {
    if (index) assert.ok(answer.progress >= answers[index - 1].progress, 'progress went back');
    assert.equal(answer.id, job.id);
    assert.equal(Object.prototype.hasOwnProperty.call(answer, 'request'), false, 'what was sent for the model stays in the service');
  });
  const done = answers.at(-1);
  assert.deepEqual([done.status, done.stage, done.progress, done.error], ['done', 'done', 100, null]);
  const result = done.result;
  assert.match(result.model_url, /^\/generated\/gen-[0-9a-f-]{36}\.glb$/);
  assert.deepEqual([result.format, result.mime_type, result.provider, result.usage], ['glb', 'model/gltf-binary', 'placeholder', null]);
  assert.ok(result.bytes > 1000);
  assert.ok(result.stats.vertices > 1000 && result.stats.triangles === result.stats.vertices / 2);
  assert.deepEqual(result.stats.carved_from, ['front']);
  assert.deepEqual(result.notes, ['nothing to carve from: a rounded block stands in']);
  assert.ok(result.latency_ms >= 450, `latency ${result.latency_ms}`);
  // Asked once more it is still there, the same.
  assert.deepEqual((await ask(base, job.id)).json.job, done);

  // The file is on the server, and is what the page will show: a GLB that says where it came from.
  const file = fs.readFileSync(path.join(dirs.normal, path.basename(result.model_url)));
  assert.equal(file.length, result.bytes);
  const glb = readGlb(file);
  assert.equal(glb.json.asset.generator, 'PBRMAX placeholder');
  assert.deepEqual(glb.json.asset.extras.pbrmax, { provider: 'placeholder', views: ['front'], prompt: '一块风化的岩石' });

  const model = await fetch(base + result.model_url);
  assert.equal(model.status, 200);
  assert.equal(model.headers.get('content-type'), 'model/gltf-binary');
  // A model is a file to save, under the name it has on the server.
  assert.equal(model.headers.get('content-disposition'), `attachment; filename="${path.basename(result.model_url)}"`);
  assert.match(model.headers.get('cache-control'), /immutable/);
  assert.equal(model.headers.get('access-control-allow-origin'), '*');
  assert.ok(Buffer.from(await model.arrayBuffer()).equals(file));
  assert.equal((await fetch(base + result.model_url, { method: 'HEAD' })).status, 200);

  // The same words give the same stand-in, and other words another one.
  const again = (await settled(base, (await post(base, { prompt: '一块风化的岩石' })).json.job.id)).at(-1).result;
  assert.deepEqual(again.stats.size, result.stats.size);
  const other = (await settled(base, (await post(base, { prompt: '一盏台灯' })).json.job.id)).at(-1).result;
  assert.notDeepEqual(other.stats.size, result.stats.size);
});

test('views Mind Palace made go in by address, and the stand-in is carved out of them', async () => {
  const base = await normal.baseUrl;
  const make = async (body) => (await settled(base, (await post(base, body)).json.job.id)).at(-1).result;

  // The four views of a library asset: a mug is wider (it has a handle) than it is tall, and not as deep.
  const mug = await make({ views: { front: MUG('front'), left: MUG('left'), right: MUG('right'), back: MUG('back') } });
  assert.deepEqual(mug.stats.carved_from, ['front', 'left', 'right', 'back']);
  assert.deepEqual(mug.notes, []);
  assert.deepEqual(mug.stats.size.map((value) => +value.toFixed(2)), [1, 0.88, 0.74]);
  // The colour of the material is the colour of the mug's own pixels.
  const [r, g, b] = readGlb(fs.readFileSync(path.join(dirs.normal, path.basename(mug.model_url)))).json.materials[0].pbrMetallicRoughness.baseColorFactor;
  assert.ok(r < 0.5 && g < 0.5 && b < 0.5 && r >= g, `colour ${[r, g, b]}`);

  // A picture the image routes made is read by the service itself. (The fake gateway calls this one a
  // JPEG; it goes by what the bytes are.) It has nothing see-through, so a block stands in.
  const { json: made } = await post(base, { prompt: '一盏台灯' }, '/api/genconcept');
  assert.match(made.image_url, /\.jpg$/);
  const byAddress = await make({ views: { front: made.image_url } });
  assert.deepEqual(byAddress.stats.carved_from, ['front']);
  assert.deepEqual(byAddress.notes, ['nothing to carve from: a rounded block stands in']);
  const asIs = await make({ views: { front: PNG } });
  assert.deepEqual(asIs.stats.carved_from, ['front']);
  // A picture without a name, and the description, go along too.
  const loose = await make({ prompt: '一只木碗', images: [PNG], tags: { material: 'wood' } });
  assert.deepEqual(loose.stats.carved_from, ['front']);
  // The description is kept with the model, in its first 200 characters.
  assert.equal(readGlb(fs.readFileSync(path.join(dirs.normal, path.basename(loose.model_url)))).json.asset.extras.pbrmax.prompt, '一只木碗');
});

test('what cannot be used is refused before a job is started', async () => {
  const base = await normal.baseUrl;
  const big = (miB) => `data:image/png;base64,${'A'.repeat(miB * MiB)}`;
  const needed = 'is needed: pass the address of an image this service generated or of a picture of the library, or the image as a data URL';
  const library = 'not a picture of the library (png, jpeg or webp); pass the address of one, or the image as a data URL';
  const cases = [
    ['{ not json', 400, 'invalid JSON body'],
    ['[1]', 400, 'invalid request body (JSON object expected)'],
    [{}, 400, 'nothing to generate (need prompt, views or images)'],
    [{ prompt: 7 }, 400, 'prompt must be a string'],
    [{ prompt: 'x'.repeat(1025) }, 400, 'prompt too long (max 1024 characters)'],
    [{ tags: [] }, 400, 'tags must be an object'],
    [{ tags: { colr: 'red' } }, 400, 'unknown tag dimension: "colr"'],
    [{ views: [] }, 400, 'views must be an object with a picture for each view'],
    [{ views: { side: PNG } }, 400, 'unknown view "side": front, left, right, back, top, bottom'],
    [{ views: { front: 7 } }, 400, `views.front ${needed}`],
    [{ views: { front: 'data:image/gif;base64,R0lG' } }, 400, 'views.front: invalid picture (png, jpeg or webp as a data URL, the address of an image this service generated, or of a picture of the library)'],
    [{ views: { front: `/generated/gen-${'0'.repeat(36)}.png` } }, 400, 'views.front: not an image this service generated; pass the address of one, or the image as a data URL'],
    [{ views: { front: '/assets/missing.png' } }, 400, `views.front: ${library}`],
    [{ views: { front: '/assets/peach/peach_mesh.json' } }, 400, `views.front: ${library}`],
    [{ views: { front: '/assets/../server/.env' } }, 400, `views.front: ${library}`],
    [{ views: { front: '/server/.env' } }, 400, 'views.front: invalid picture (png, jpeg or webp as a data URL, the address of an image this service generated, or of a picture of the library)'],
    [{ images: 'nope' }, 400, 'images must be an array of pictures'],
    [{ images: new Array(6).fill(PNG) }, 400, 'too many images (max 5)'],
    [{ images: [PNG, 4] }, 400, `images[1] ${needed}`],
    [{ views: { front: big(10) + 'A' } }, 413, 'views.front: image too large (max ~7.5MB)'],
    [{ images: [big(7), big(7), big(7)] }, 413, 'the pictures are too large (max ~20MB total)'],
    [{ prompt: '台灯', format: 'fbx' }, 400, 'invalid format (glb)'],
    [{ prompt: '台灯', format: ['glb'] }, 400, 'invalid format (glb)']
  ];
  const started = () => normal.output().split('\n').filter((line) => / 202 POST \/api\/gen3d /.test(line)).length;
  const before = started();
  for (const [body, status, error] of cases) {
    const response = await post(base, body);
    assert.deepEqual(response.json, { error }, JSON.stringify(body).slice(0, 80));
    assert.equal(response.status, status, error);
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
  }
  assert.equal(started(), before, 'a refused request started a job');
  // The body itself has the limit every route has.
  const huge = await post(base, { prompt: 'x'.repeat(26 * MiB) });
  assert.equal(huge.status, 413);
  assert.deepEqual(huge.json, { error: 'payload too large' });
});

test('the 3D route has a rate limit of its own, and asking how a job is costs nothing', async () => {
  const base = await quick.baseUrl;
  const first = await post(base, { prompt: '一块石头' });
  const second = await post(base, { prompt: '另一块石头' });
  assert.deepEqual([first.status, second.status], [202, 202]);
  const third = await post(base, { prompt: '第三块石头' });
  assert.equal(third.status, 429);
  assert.deepEqual(third.json, { error: 'too many 3D requests — retry in ~10min' });
  // The image routes are not affected, and neither is a job already started.
  const image = await post(base, { prompt: '一盏台灯' }, '/api/genconcept');
  assert.equal(image.status, 200);
  assert.equal((await ask(base, first.json.job.id)).status, 200);
  assert.equal((await ask(base, second.json.job.id)).status, 200);
});

test('a job can be cancelled while the model is being made', async () => {
  const base = await patient.baseUrl;
  const { json: started } = await post(base, { prompt: '一座石桥' });
  // It is caught while it is being made, after it has left the queue.
  const answers = await watched(base, started.job.id, (job) => job.stage !== 'queued');
  assert.ok(answers.at(-1).progress < 100);
  const { status, json } = await cancel(base, started.job.id);
  assert.equal(status, 200);
  assert.deepEqual([json.job.status, json.job.stage, json.job.result], ['cancelled', 'cancelled', null]);
  assert.ok(json.job.progress < 100);
  // It stays that way, and nothing of it is kept.
  await sleep(300);
  assert.equal((await ask(base, started.job.id)).json.job.status, 'cancelled');
  assert.deepEqual(fs.readdirSync(dirs.patient), []);
  // Cancelling twice is harmless, and so is cancelling a job that is over.
  assert.equal((await cancel(base, started.job.id)).json.job.status, 'cancelled');
  // (A job of the service that answers quickly: this one would take a while.)
  const swift = await normal.baseUrl;
  const done = (await settled(swift, (await post(swift, { prompt: '一块石头' })).json.job.id)).at(-1);
  assert.equal((await cancel(swift, done.id)).json.job.status, 'done');
  // A job that was never started, or is forgotten, is not found.
  const unknown = `m3d-${'0'.repeat(36)}`;
  assert.deepEqual(await cancel(base, unknown), { status: 404, json: { error: 'no such job' }, headers: await cancel(base, unknown).then((again) => again.headers) });
  assert.equal((await ask(base, unknown)).status, 404);
});

test('a job that runs out of time fails, and says how long it waited', async () => {
  const base = await slow.baseUrl;
  const { json: started } = await post(base, { prompt: '一座石桥' });
  const done = (await settled(base, started.job.id)).at(-1);
  assert.equal(done.status, 'failed');
  assert.deepEqual([done.stage, done.result], ['failed', null]);
  assert.deepEqual(done.error, { error: 'model timeout', detail: 'no model within 500 ms' });
  assert.deepEqual(fs.readdirSync(dirs.slow), []);
});

test('when the model cannot be saved, the job fails instead of pointing at nothing', async () => {
  const base = await unsavable.baseUrl;
  const done = (await settled(base, (await post(base, { prompt: '一块石头' })).json.job.id)).at(-1);
  assert.equal(done.status, 'failed');
  assert.deepEqual(done.error, { error: 'model not saved' });
  assert.match(unsavable.output(), /model not saved/);
});

test('the log: the request has its line, the job one of its own when it is over, and asking how it is has none', async () => {
  const base = await normal.baseUrl;
  const accessBefore = lines(logs, 'access').length;
  const { json: started, headers } = await post(base, { prompt: '一只青花瓷鼓凳', views: { front: MUG('front') }, images: [PNG], tags: { material: 'ceramic' } });
  const done = (await settled(base, started.job.id)).at(-1);
  await sleep(30);
  const access = lines(logs, 'access').slice(accessBefore);

  // One line for the request that started the job, with what was asked for, named by the id of the
  // request as the caller got it.
  const requestLine = access.find((record) => record.job === started.job.id && record.message === 'POST /api/gen3d');
  assert.equal(requestLine.requestId, headers.get('x-request-id'));
  assert.equal(requestLine.message, 'POST /api/gen3d');
  assert.equal(requestLine.status, 202);
  assert.equal(requestLine.route, 'gen3d');
  assert.deepEqual(
    { job: requestLine.job, provider: requestLine.provider, views: requestLine.views, images: requestLine.images, prompt: requestLine.prompt, tags: requestLine.tags },
    { job: started.job.id, provider: 'placeholder', views: ['front'], images: 1, prompt: '一只青花瓷鼓凳', tags: { material: 'ceramic' } }
  );
  // Nothing while it ran; one line when it was over, with what came out and how long it took.
  const jobPath = `/api/gen3d/${started.job.id}`;
  assert.equal(access.filter((record) => record.message.includes(jobPath)).length, 1, 'asking how the job is was logged');
  const jobLine = access.find((record) => record.message === `JOB ${jobPath}`);
  assert.deepEqual(
    { status: jobLine.status, route: jobLine.route, job: jobLine.job, provider: jobLine.provider, ip: jobLine.ip, requestId: jobLine.requestId },
    { status: 200, route: 'gen3d', job: started.job.id, provider: 'placeholder', ip: '127.0.0.1', requestId: headers.get('x-request-id') }
  );
  assert.ok(jobLine.durationMs >= 450, `duration ${jobLine.durationMs}`);
  assert.deepEqual([jobLine.modelBytes, jobLine.vertices, jobLine.triangles], [done.result.bytes, done.result.stats.vertices, done.result.stats.triangles]);
  assert.equal(jobLine.error, undefined);

  // A job that failed or was cancelled ends in its line with why, as a request does.
  const failed = (await settled(await slow.baseUrl, (await post(await slow.baseUrl, { prompt: '一座石桥' })).json.job.id)).at(-1);
  const failedLine = lines(logs, 'access').find((record) => record.message === `JOB /api/gen3d/${failed.id}`);
  assert.deepEqual([failedLine.status, failedLine.upstreamKind, failedLine.error, failedLine.detail, failedLine.modelBytes], [504, 'timeout', 'model timeout', 'no model within 500 ms', undefined]);
  const patientBase = await patient.baseUrl;
  const cancelled = (await cancel(patientBase, (await post(patientBase, { prompt: '一座石桥' })).json.job.id)).json.job;
  await sleep(100);
  const cancelledLine = lines(logs, 'access').find((record) => record.message === `JOB /api/gen3d/${cancelled.id}`);
  assert.equal(cancelledLine.status, 499);
  // A failure of the model gets a line of its own with what to do about it, as on the image routes.
  const warning = lines(logs, 'app').filter((record) => record.message === '3d model not made').at(-1);
  assert.deepEqual([warning.job, warning.kind, warning.level], [failed.id, 'timeout', 'warn']);
  assert.match(warning.hint, /MODEL3D_TIMEOUT_MS/);
  assert.ok(lines(logs, 'app').some((record) => record.message.includes('3d model:') && record.message.includes('placeholder')));

  // Nothing secret and nothing huge: not the key, not the bytes of a picture.
  const everything = ['access', 'app'].map((name) => fs.readFileSync(path.join(logs, `${name}.log`), 'utf8')).join('\n');
  assert.ok(!everything.includes(TEST_KEY));
  assert.ok(!everything.includes(PNG_1X1), 'a picture was written to the log');
  assert.ok(!everything.includes(MUG('front')), 'the path of a picture is not worth a log line');
});

test('a job is forgotten a while after it is over; its model stays', async () => {
  const base = await forgetful.baseUrl;
  const done = (await settled(base, (await post(base, { prompt: '一块石头' })).json.job.id)).at(-1);
  assert.equal((await ask(base, done.id)).status, 200);
  await sleep(700);
  assert.equal((await ask(base, done.id)).status, 404);
  const model = await fetch(base + done.result.model_url);
  assert.equal(model.status, 200);
  assert.equal((await model.arrayBuffer()).byteLength, done.result.bytes);
});

test('a model the service does not have keeps it from starting, saying which it has', () => {
  const result = spawnSync(process.execPath, [SERVER], {
    env: { ...process.env, PORT: '0', GEMINI_API_KEY: TEST_KEY, GEMINI_BASE_URL: 'http://127.0.0.1:9', PROMPT_CONFIG: CONFIG, IMAGE_DIR: path.join(tmp, 'x'), LOG_DIR: '', MODEL3D_PROVIDER: 'some-model' },
    encoding: 'utf8'
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /unknown MODEL3D_PROVIDER "some-model": the service can make models with placeholder/);
});

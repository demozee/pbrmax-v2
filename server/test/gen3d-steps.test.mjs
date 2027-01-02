// End-to-end tests of the steps after the model: POST /api/gen3d/retopo, /api/gen3d/material and
// /api/gen3d/export start a job each on a model the service keeps, GET /api/gen3d/<id> says how it is,
// DELETE /api/gen3d/<id> cancels it. The real server process, with the stand-in (modelsteps.mjs) and the
// placeholder model: nothing is called and nothing is paid for.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readGlb } from '../glb.mjs';
import { unzip } from '../zip.mjs';

const SERVER = fileURLToPath(new URL('../index.mjs', import.meta.url));
const CONFIG = fileURLToPath(new URL('../prompt-config.json', import.meta.url));
const STEPS = ['/api/gen3d/retopo', '/api/gen3d/material', '/api/gen3d/export'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function startProxy(env) {
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    output += chunk;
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
      if (child.exitCode !== null) return;
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill();
      await exited;
    }
  };
}
async function call(baseUrl, { route, method = 'POST', body } = {}) {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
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
const post = (baseUrl, route, body) => call(baseUrl, { route, body });
const ask = (baseUrl, id) => call(baseUrl, { route: `/api/gen3d/${id}`, method: 'GET' });
// Asks how the job is until it is over, and gives back every answer it got on the way.
async function settled(baseUrl, id, timeout = 20000) {
  const answers = [];
  const started = Date.now();
  for (;;) {
    const { status, json } = await ask(baseUrl, id);
    assert.equal(status, 200, JSON.stringify(json));
    answers.push(json.job);
    if (json.job.status !== 'running') return answers;
    if (Date.now() - started > timeout) throw new Error(`the job never got past: ${JSON.stringify(answers.at(-1))}`);
    await sleep(30);
  }
}
const lines = (dir, name) => fs.readFileSync(path.join(dir, `${name}.log`), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));

let tmp;
let logs;
let quick; // the stand-in takes a moment, so that its stages can be seen; and it allows many requests a window
let patient; // a step takes a while: for cancelling
let strict; // three steps a minute, and no more
const dirs = {};

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pbrmax-gen3d-steps-'));
  logs = path.join(tmp, 'logs');
  fs.mkdirSync(logs);
  const dir = (name) => {
    dirs[name] = path.join(tmp, name);
    fs.mkdirSync(dirs[name]);
    return dirs[name];
  };
  const common = { PORT: '0', GEMINI_API_KEY: 'test-key', GEMINI_BASE_URL: 'http://127.0.0.1:9', PROMPT_CONFIG: CONFIG, LOG_DIR: logs, GEN3D_RATE_MAX: '1000', MODEL3D_PLACEHOLDER_DELAY_MS: '0' };
  quick = startProxy({ ...common, IMAGE_DIR: dir('quick'), MODEL3D_STEP_DELAY_MS: '150', GEN3D_STEP_RATE_MAX: '1000' });
  patient = startProxy({ ...common, IMAGE_DIR: dir('patient'), MODEL3D_STEP_DELAY_MS: '20000' });
  strict = startProxy({ ...common, IMAGE_DIR: dir('strict'), MODEL3D_STEP_DELAY_MS: '0', GEN3D_STEP_RATE_MAX: '3' });
  await Promise.all([quick.baseUrl, patient.baseUrl, strict.baseUrl]);
});

after(async () => {
  await Promise.all([quick.stop(), patient.stop(), strict.stop()]);
  fs.rmSync(tmp, { recursive: true, force: true });
});

// A model the service has just made.
async function aModel(baseUrl) {
  const started = await post(baseUrl, '/api/gen3d', { prompt: '一块风化的岩石' });
  assert.equal(started.status, 202, JSON.stringify(started.json));
  return (await settled(baseUrl, started.json.job.id)).at(-1).result;
}
const fileOf = (dir, url) => fs.readFileSync(path.join(dir, path.basename(url)));

test('the steps after the model: each is a job of its own kind, and ends in a file the service keeps', async () => {
  const base = await quick.baseUrl;
  // What the「高精主体」step asks of the model goes on to it: the placeholder writes it down, and says so.
  const model = await aModel(base);
  const generated = (await post(base, '/api/gen3d', { prompt: '一块风化的岩石', quality: 'refine', poly_target: 30000, seed: 7 })).json.job;
  const asked = (await settled(base, generated.id)).at(-1);
  assert.equal(asked.kind, 'generate');
  assert.match(asked.result.notes.at(-1), /poly_target 30000 was asked for; the placeholder made \d+ triangles by its grid, and does not follow it/);
  // It is written into the model: what the model is, and what was asked of it.
  const extras = (url) => readGlb(fileOf(dirs.quick, url)).json.asset.extras.pbrmax;
  assert.deepEqual(extras(asked.result.model_url), { ...extras(model.model_url), quality: 'refine', poly_target: 30000, seed: 7 });

  // 拓扑规范 on the model as it was generated.
  const started = await post(base, '/api/gen3d/retopo', { model: model.model_url, topology: 'quad', poly_budget: 1500, tex_res: 4096 });
  assert.equal(started.status, 202);
  assert.deepEqual(Object.keys(started.json), ['job']);
  const { job } = started.json;
  assert.deepEqual([job.id.slice(0, 4), job.kind, job.provider, job.status], ['m3d-', 'retopo', 'standin', 'running']);
  assert.ok(started.headers.get('x-request-id'));
  const answers = await settled(base, job.id);
  const stages = answers.map((answer) => answer.stage);
  assert.ok(stages.includes('retopo') && stages.includes('uv'), `stages seen: ${stages}`);
  answers.forEach((answer, index) => {
    if (index) assert.ok(answer.progress >= answers[index - 1].progress, 'progress went back');
    assert.equal(answer.kind, 'retopo');
    assert.equal(Object.prototype.hasOwnProperty.call(answer, 'request'), false, 'the file it was given stays in the service');
  });
  const retopo = answers.at(-1);
  assert.deepEqual([retopo.status, retopo.stage, retopo.progress, retopo.error], ['done', 'done', 100, null]);
  assert.equal(retopo.result.step, 'retopo');
  assert.match(retopo.result.model_url, /^\/generated\/gen-[0-9a-f-]{36}\.glb$/);
  assert.notEqual(retopo.result.model_url, model.model_url, 'another file, the model as it is now');
  assert.deepEqual([retopo.result.format, retopo.result.mime_type, retopo.result.provider], ['glb', 'model/gltf-binary', 'standin']);
  assert.ok(retopo.result.stats.triangles <= 1500 && retopo.result.stats.before.triangles > 1500);
  assert.ok(retopo.result.notes.some((note) => /quads were asked for and are not made/.test(note)));
  assert.equal(typeof retopo.result.latency_ms, 'number');
  const file = fileOf(dirs.quick, retopo.result.model_url);
  assert.equal(file.length, retopo.result.bytes);
  assert.equal(readGlb(file).json.asset.generator, 'PBRMAX stand-in');
  assert.deepEqual(readGlb(file).json.asset.extras.pbrmax.steps, ['retopo']);

  // 8K 材质 on what it left, given by its full address: the model has a picture now.
  const material = (await settled(base, (await post(base, '/api/gen3d/material', { model: base + retopo.result.model_url, material: 'bronze', moss: 60, weathering: 40, zone: 'top', tex_res: 4096 })).json.job.id)).at(-1);
  assert.deepEqual([material.kind, material.result.step, material.result.stats.textured, material.result.stats.material, material.result.stats.texture], ['material', 'material', true, 'bronze', [256, 256]]);
  assert.equal(readGlb(fileOf(dirs.quick, material.result.model_url)).json.images.length, 1);

  // 引擎输出 on what that left: a package by engine, or the model as it is for glb.
  for (const [engine, format, mime] of [['ue5', 'zip', 'application/zip'], ['unity', 'zip', 'application/zip'], ['blender', 'zip', 'application/zip'], ['glb', 'glb', 'model/gltf-binary']]) {
    const exported = (await settled(base, (await post(base, '/api/gen3d/export', { model: material.result.model_url, engine, name: '岩石' })).json.job.id)).at(-1);
    assert.equal(exported.status, 'done', JSON.stringify(exported.error));
    assert.equal(exported.kind, 'export');
    assert.equal(exported.result.step, 'export');
    assert.deepEqual([exported.result.engine, exported.result.format, exported.result.mime_type, exported.result.model_url], [engine, format, mime, material.result.model_url], 'the model it was made of');
    assert.match(exported.result.package_url, new RegExp(`^/generated/gen-[0-9a-f-]{36}\\.${format}$`));
    assert.ok(exported.result.files.length >= 1);
    // A package says that it is the stand-in's; the model as it is has nothing to say that of.
    assert.equal(exported.result.notes.some((note) => /stand-in/.test(note)), format === 'zip');
    const served = await fetch(base + exported.result.package_url);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('content-type'), mime);
    // A package is a file to save, under the name it has on the server.
    assert.equal(served.headers.get('content-disposition'), `attachment; filename="${path.basename(exported.result.package_url)}"`);
    const bytes = Buffer.from(await served.arrayBuffer());
    assert.equal(bytes.length, exported.result.bytes);
    if (format === 'zip') assert.deepEqual(unzip(bytes).map((entry) => entry.name), exported.result.files);
    else assert.ok(bytes.equals(fileOf(dirs.quick, material.result.model_url)), 'glb: the model as it is');
  }

  // The log: the request has its line, with what it asked for; the job one of its own when it is over.
  const mine = lines(logs, 'access').filter((line) => line.requestId === started.headers.get('x-request-id'));
  assert.equal(mine.length, 2);
  assert.deepEqual(mine.map((line) => line.message), ['POST /api/gen3d/retopo', `JOB /api/gen3d/${job.id}`]);
  assert.deepEqual([mine[0].status, mine[0].route, mine[0].model, mine[0].topology, mine[0].polyBudget, mine[0].texRes, mine[0].job], [202, 'gen3d/retopo', model.model_url, 'quad', 1500, 4096, job.id]);
  assert.deepEqual([mine[1].status, mine[1].kind, mine[1].route, mine[1].modelBytes], [200, 'retopo', 'gen3d/retopo', retopo.result.bytes]);
});

test('what cannot be used is refused before a job is started, always in the same order', async () => {
  const base = await quick.baseUrl;
  const model = await aModel(base);
  const before = lines(logs, 'access').length;
  const refuse = async (route, body, status, error) => {
    const answer = await post(base, route, body);
    assert.equal(answer.status, status, `${route}: ${JSON.stringify(answer.json)}`);
    if (error) assert.equal(answer.json.error, error);
    assert.deepEqual(Object.keys(answer.json), ['error']);
  };
  const needsModel = 'model is needed: the address a job answered for a model (model_url)';
  const notOurs = 'model must be the address of a GLB file this service made (/generated/gen-….glb)';
  const notThere = 'model is not a file this service has: it may have been removed, or made by another service';
  for (const route of STEPS) {
    await refuse(route, {}, 400, needsModel);
    await refuse(route, { model: '/etc/passwd' }, 400, notOurs);
    await refuse(route, { model: '/generated/gen-x.png' }, 400, notOurs);
    await refuse(route, { model: '/assets/rock/rock_mesh.json' }, 400, notOurs);
    await refuse(route, { model: '/generated/gen-not-there-at-all.glb' }, 400, notThere);
    await refuse(route, [], 400, 'invalid request body (JSON object expected)');
    await refuse(route, 'a model', 400);
  }
  await refuse('/api/gen3d/retopo', { model: model.model_url, topology: 'hex' }, 400, 'invalid topology (quad|tri)');
  await refuse('/api/gen3d/retopo', { model: model.model_url, topology: 'quad', poly_budget: 30000.5 }, 400, 'poly_budget must be a whole number from 12 to 2000000');
  await refuse('/api/gen3d/retopo', { model: model.model_url, topology: 'quad', poly_budget: 11 }, 400, 'poly_budget must be a whole number from 12 to 2000000');
  await refuse('/api/gen3d/retopo', { model: model.model_url, tex_res: '4K' }, 400, 'tex_res must be a whole number from 64 to 16384');
  await refuse('/api/gen3d/retopo', { model: model.model_url, topology: 'quad', tex_res: 16385, poly_budget: 'many' }, 400, 'tex_res must be a whole number from 64 to 16384'); // tex_res before poly_budget
  await refuse('/api/gen3d/material', { model: model.model_url, material: 'gold', moss: 200 }, 400, 'invalid material (marble|granite|bronze|moss|ceramic|sandstone)');
  await refuse('/api/gen3d/material', { model: model.model_url, moss: 200 }, 400, 'moss must be a whole number from 0 to 100');
  await refuse('/api/gen3d/material', { model: model.model_url, moss: 0, weathering: -1 }, 400, 'weathering must be a whole number from 0 to 100');
  await refuse('/api/gen3d/material', { model: model.model_url, zone: 'side' }, 400, 'invalid zone (top|all|bottom)');
  await refuse('/api/gen3d/export', { model: model.model_url, engine: 'fbx' }, 400, 'invalid engine (glb|ue5|unity|blender)');
  await refuse('/api/gen3d/export', { model: model.model_url, name: 5 }, 400, 'name must be a string');
  await refuse('/api/gen3d/export', { model: model.model_url, name: 'x'.repeat(81) }, 400, 'name too long (max 80 characters)');
  // What the generation takes on top is checked the same way.
  await refuse('/api/gen3d', { prompt: '一块岩石', quality: 'ultra' }, 400, 'invalid quality (standard|refine)');
  await refuse('/api/gen3d', { prompt: '一块岩石', poly_target: 5 }, 400, 'poly_target must be a whole number from 100 to 5000000');
  await refuse('/api/gen3d', { prompt: '一块岩石', seed: -1 }, 400, 'seed must be a whole number from 0 to 4294967295');
  // None of it started a job: the log has a line for each request, and no job's.
  const written = lines(logs, 'access').slice(before);
  assert.ok(written.length > 20);
  assert.equal(written.filter((line) => line.message.startsWith('JOB ')).length, 0);
});

test('a model file that is not a model makes the job fail, and it says so as the model\'s own fault', async () => {
  const base = await quick.baseUrl;
  const name = 'gen-not-a-model-at-all.glb';
  fs.writeFileSync(path.join(dirs.quick, name), 'glTF in name only: too short to be a file of one');
  for (const [route, input] of [['/api/gen3d/retopo', { topology: 'tri' }], ['/api/gen3d/material', { material: 'bronze' }], ['/api/gen3d/export', { engine: 'ue5' }]]) {
    const started = await post(base, route, { model: `/generated/${name}`, ...input });
    assert.equal(started.status, 202);
    const failed = (await settled(base, started.json.job.id)).at(-1);
    assert.deepEqual([failed.status, failed.stage, failed.progress], ['failed', 'failed', failed.progress]);
    assert.equal(failed.error.error, 'the model could not be read as triangles');
    assert.match(failed.error.detail, /^not a model this service reads: GLB version \d+: only 2 is read$/);
  }
  // The file is gone between the question and the job reading it: said the same way.
  const model = await aModel(base);
  fs.rmSync(path.join(dirs.quick, path.basename(model.model_url)));
  const started = await post(base, '/api/gen3d/retopo', { model: model.model_url, topology: 'tri' });
  assert.equal(started.status, 400);
  assert.equal(started.json.error, 'model is not a file this service has: it may have been removed, or made by another service');
});

test('a step can be cancelled while it is being made, and the steps have a rate limit of their own', async () => {
  // Cancelling: the service stops it, writes 499 as for a caller that walked away, and keeps no file.
  const base = await patient.baseUrl;
  const made = await aModel(base);
  const before = lines(logs, 'access').length;
  const { job } = (await post(base, '/api/gen3d/retopo', { model: made.model_url, topology: 'tri', poly_budget: 1000 })).json;
  await sleep(60);
  assert.equal(job.status, 'running');
  const cancelled = await call(base, { route: `/api/gen3d/${job.id}`, method: 'DELETE' });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.json.job.status, 'cancelled');
  assert.equal((await ask(base, job.id)).json.job.status, 'cancelled');
  // Asking for a job that was never made is not found.
  assert.equal((await ask(base, 'm3d-00000000-0000-0000-0000-000000000000')).status, 404);
  let jobLine;
  for (let i = 0; i < 50 && !jobLine; i++) {
    jobLine = lines(logs, 'access').slice(before).find((line) => line.message === `JOB /api/gen3d/${job.id}`);
    if (!jobLine) await sleep(40);
  }
  assert.deepEqual([jobLine.status, jobLine.kind, jobLine.route, jobLine.modelBytes], [499, 'retopo', 'gen3d/retopo', undefined]);
  assert.equal(fs.readdirSync(dirs.patient).length, 1, 'only the model the step was to work on');

  // The rate limit: three steps a minute.
  const strictBase = await strict.baseUrl;
  fs.copyFileSync(path.join(dirs.quick, 'gen-not-a-model-at-all.glb'), path.join(dirs.strict, 'gen-not-a-model-at-all.glb'));
  const answers = [];
  for (let i = 0; i < 4; i++) answers.push(await post(strictBase, '/api/gen3d/export', { model: '/generated/gen-not-a-model-at-all.glb', engine: 'glb' }));
  assert.deepEqual(answers.map((answer) => answer.status), [202, 202, 202, 429]);
  assert.match(answers[3].json.error, /^too many requests — retry in ~60s$/);
  // A bad request costs no slot.
  assert.equal((await post(strictBase, '/api/gen3d/export', { model: '/etc/passwd', engine: 'glb' })).status, 400);
  assert.equal((await post(strictBase, '/api/gen3d/export', { model: '/generated/gen-not-a-model-at-all.glb', engine: 'nope' })).status, 400);
});

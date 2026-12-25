// Tests of the two page-side scripts the workshop's 3D generation rests on: pbrmax_gen.js (the client
// of the API) and pbrmax_model.js (the reader of GLB models). They are run as the page runs them, in a
// context of their own, against a fake `fetch`; what they do in a real page is tried by studio-flow.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { readGlb } from '../glb.mjs';
import { standIn } from '../model3d.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)); // the repository, with a trailing slash
const API = 'http://127.0.0.1:5500';

// Runs a script of the pages as the page would, and gives back what it put on the window.
function run(file, { fetch, baseURI = `${API}/pbrmax-workshop-merged.html` } = {}) {
  let created = 0;
  const window = { location: { search: '', protocol: 'http:', origin: API } };
  const context = {
    window,
    document: { baseURI },
    fetch,
    URL: class extends URL {},
    URLSearchParams,
    TextDecoder,
    atob,
    Blob,
    setTimeout,
    clearTimeout,
    console
  };
  context.URL.createObjectURL = (blob) => {
    created += 1;
    return `blob:model-${created}/${blob.type}`;
  };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  return window;
}

// The page's script makes typed arrays of its own context; they are recognised by what they are.
const isA = (value, type) => Object.prototype.toString.call(value) === `[object ${type}]`;

// A GLB file put together by hand: the glTF JSON and a binary buffer.
function glb(json, bin = new Uint8Array(0)) {
  const text = Buffer.from(JSON.stringify(json));
  const pad = (length) => (4 - (length % 4)) % 4;
  const file = Buffer.alloc(12 + 8 + text.length + pad(text.length) + 8 + bin.length + pad(bin.length));
  file.write('glTF', 0, 'latin1');
  file.writeUInt32LE(2, 4);
  file.writeUInt32LE(file.length, 8);
  file.writeUInt32LE(text.length + pad(text.length), 12);
  file.write('JSON', 16, 'latin1');
  text.copy(file, 20);
  file.fill(0x20, 20 + text.length, 20 + text.length + pad(text.length));
  const binAt = 20 + text.length + pad(text.length);
  file.writeUInt32LE(bin.length + pad(bin.length), binAt);
  file.write('BIN\0', binAt + 4, 'latin1');
  Buffer.from(bin).copy(file, binAt + 8);
  return file;
}
const answering = (bytes) => async () => ({ ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });

test('pbrmax_model: the stand-in model of the service is read into parts the viewer draws', async () => {
  const picture = (view) => ({ view, mimeType: 'image/png', data: fs.readFileSync(fileURLToPath(new URL(`../../assets/everyday-cutouts/mug/${view}.png`, import.meta.url))).toString('base64') });
  const model = standIn({ pictures: ['front', 'left', 'right', 'back'].map(picture) });
  let asked = 0;
  const window = run(fileURLToPath(new URL('../../pbrmax_model.js', import.meta.url)), {
    fetch: async (url) => {
      asked += 1;
      assert.equal(url, `${API}/generated/gen-x.glb`);
      return answering(model.bytes)();
    }
  });
  const read = await window.PBRMAX_MODEL.load(`${API}/generated/gen-x.glb`);
  assert.equal(read.parts.length, 1);
  assert.deepEqual([read.stats.vertices, read.stats.triangles, read.stats.textured], [model.stats.vertices, model.stats.triangles, 0]);
  const [part] = read.parts;
  assert.equal(part.indices.length / 3, model.stats.triangles);
  assert.ok(isA(part.indices, 'Uint16Array'));
  assert.deepEqual([part.color.length, part.textured, part.albedo], [3, false, null]);
  // Its longest side is 1.6, and it is centred: the size the viewer is set up for. (At 1.9 the near
  // bottom corner of a block fell below the edge of the viewport's picture.)
  const size = [0, 1, 2].map((axis) => {
    const values = [];
    for (let at = axis; at < part.position.length; at += 3) values.push(part.position[at]);
    return [Math.min(...values), Math.max(...values)];
  });
  assert.ok(size.every(([low, high]) => Math.abs(high + low) < 1e-5), `not centred: ${JSON.stringify(size)}`);
  assert.ok(Math.abs(Math.max(...size.map(([low, high]) => high - low)) - 1.6) < 1e-5, `size ${JSON.stringify(size)}`);
  // A mug: wider than tall, not as deep as wide, as the service measured it.
  const along = size.map(([low, high]) => high - low);
  assert.ok(along[0] > along[1] && along[1] > along[2], `along the axes: ${along}`);
  // Every normal and tangent is a unit vector, at right angles to each other.
  for (let at = 0; at < part.normal.length; at += 3) {
    const n = part.normal.subarray(at, at + 3);
    const t = part.tan.subarray(at, at + 3);
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-4 && Math.abs(Math.hypot(...t) - 1) < 1e-4, `lengths at ${at}`);
    assert.ok(Math.abs(n[0] * t[0] + n[1] * t[1] + n[2] * t[2]) < 1e-4, `not at right angles at ${at}`);
  }
  // Asked for again, it is the same model: the file is read once.
  assert.equal(await window.PBRMAX_MODEL.load(`${API}/generated/gen-x.glb`), read);
  assert.equal(asked, 1);
});

test('pbrmax_model: nodes, materials, embedded pictures and sizes are read as glTF means them', async () => {
  // Two triangles in a mesh, under a node that moves it and a child that turns it over.
  const triangle = new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]); // in the y = 0 plane, facing -y as it is wound
  const second = new Float32Array([0, 0, 0, 0, 1, 0, 0, 0, 1]);
  const uvBytes = new Uint8Array([0, 0, 255, 128, 0, 255]); // whole numbers, read normalized: 0, 128/255, 1
  const indices = new Uint16Array([0, 1, 2]);
  const pixels = new Uint8Array([1, 2, 3, 4]); // not a real picture: the reader only passes it on
  const parts = [triangle, second, uvBytes, indices, pixels];
  const views = [];
  const bin = Buffer.concat(parts.map((part) => {
    const bytes = Buffer.from(part.buffer, part.byteOffset, part.byteLength);
    views.push({ buffer: 0, byteOffset: views.reduce((sum, view) => sum + view.byteLength, 0), byteLength: bytes.length });
    return bytes;
  }));
  const float = (view, count, type) => ({ bufferView: view, componentType: 5126, count, type });
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0, 3] }],
    nodes: [
      { translation: [10, 0, 0], children: [1] },
      { matrix: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], mesh: 0 }, // mirrored in x
      { mesh: 0 }, // not in the scene: not drawn
      { mesh: 0, rotation: [0, 0, 0.7071068, 0.7071068] } // turned a quarter about z
    ],
    meshes: [
      {
        primitives: [
          { attributes: { POSITION: 0, TEXCOORD_0: 2 }, indices: 3, material: 0 }, // no normals: they are worked out
          { attributes: { POSITION: 1 }, material: 1 }, // no indices: the corners are in order
          { attributes: { POSITION: 1 }, mode: 1 } // lines: not drawn
        ]
      }
    ],
    materials: [
      { pbrMetallicRoughness: { baseColorFactor: [0.5, 0, 1, 1], roughnessFactor: 0.2 } },
      { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }
    ],
    textures: [{ source: 0 }],
    images: [{ bufferView: 4, mimeType: 'image/png' }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [...views, { buffer: 0, byteOffset: bin.length, byteLength: 0 }],
    accessors: [float(0, 3, 'VEC3'), float(1, 3, 'VEC3'), { ...float(2, 3, 'VEC2'), componentType: 5121, normalized: true }, { bufferView: 3, componentType: 5123, count: 3, type: 'SCALAR' }]
  };
  const window = run(fileURLToPath(new URL('../../pbrmax_model.js', import.meta.url)), { fetch: answering(glb(json, bin)) });
  const read = await window.PBRMAX_MODEL.load(`${API}/generated/gen-y.glb`);
  // Two nodes in the scene carry the mesh, of two triangles each; the third node is in no scene.
  assert.equal(read.parts.length, 4);
  assert.deepEqual([read.stats.vertices, read.stats.triangles, read.stats.textured], [12, 4, 2]);
  assert.ok(read.parts.every((part) => isA(part.indices, 'Uint16Array') && part.indices.length === 3));
  // The mirrored, turned and moved copies are all in one model, scaled together to 1.6 on its longest side.
  const every = read.parts.flatMap((part) => Array.from(part.position));
  const extent = [0, 1, 2].map((axis) => Math.max(...every.filter((_, at) => at % 3 === axis)) - Math.min(...every.filter((_, at) => at % 3 === axis)));
  assert.ok(Math.abs(Math.max(...extent) - 1.6) < 1e-5, `extent ${extent}`);
  // Colour: linear in the file, as the viewer's shader takes it; roughness as the material says, or a default.
  const colored = read.parts[0];
  assert.ok(Math.abs(colored.color[0] - 0.735) < 0.01 && colored.color[1] === 0 && Math.abs(colored.color[2] - 1) < 1e-9, `colour ${colored.color}`);
  assert.deepEqual([colored.rough, colored.textured, colored.albedo], [0.2, false, null]);
  const textured = read.parts[1];
  assert.deepEqual([...textured.color], [1, 1, 1]); // a textured part is drawn in its picture: no tint
  assert.deepEqual([textured.rough, textured.textured], [0.7, true]);
  assert.equal(textured.albedo, 'blob:model-1/image/png');
  // Whole-number texture coordinates come out between 0 and 1.
  // (Its node mirrors, so the corners of each triangle have gone round the other way.)
  assert.ok([...colored.uv].every((value, at) => Math.abs(value - [0, 0, 0, 1, 1, 128 / 255][at]) < 1e-6), `texture coordinates ${JSON.stringify([...colored.uv].map((value) => +value.toFixed(4)))}, indices ${JSON.stringify([...colored.indices])}`);
  // Without normals of its own, a surface gets the direction of its face, turned with its node. The
  // triangle faces -y as it is wound, and still does under the node that mirrors it.
  assert.ok([...colored.normal.slice(0, 3)].every((value, at) => Math.abs(value - [0, -1, 0][at]) < 1e-6), String(colored.normal.slice(0, 3)));
  const turned = read.parts[2]; // node 3: the same triangle turned a quarter about z: -y becomes +x
  assert.ok([...turned.normal.slice(0, 3)].every((value, at) => Math.abs(value - [1, 0, 0][at]) < 1e-5), String(turned.normal.slice(0, 3)));
});

test('pbrmax_model: what is not a readable model is said, and asking again asks the file again', async () => {
  let answer = answering(Buffer.from('this is not a model at all'));
  const window = run(fileURLToPath(new URL('../../pbrmax_model.js', import.meta.url)), { fetch: async () => answer() });
  await assert.rejects(window.PBRMAX_MODEL.load(`${API}/generated/gen-z.glb`), /模型读不出来：不是 GLB 文件/);
  const version1 = Buffer.from(readable());
  version1.writeUInt32LE(1, 4);
  answer = answering(version1);
  await assert.rejects(window.PBRMAX_MODEL.load(`${API}/generated/gen-z.glb`), /模型读不出来：只支持 glTF 2\.0 的模型，这个是版本 1/);
  answer = async () => ({ ok: false, status: 404 });
  await assert.rejects(window.PBRMAX_MODEL.load(`${API}/generated/gen-z.glb`), /模型读不出来：取不到模型文件（HTTP 404）/);
  answer = answering(readable());
  const read = await window.PBRMAX_MODEL.load(`${API}/generated/gen-z.glb`); // the failure was not kept
  assert.equal(read.parts.length, 1);
});

// The smallest readable model: one triangle.
function readable() {
  const bin = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1]).buffer);
  return glb({
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0 }] }],
    materials: [{}],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 36 }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC3' }
    ]
  }, bin);
}

test('pbrmax_gen: a picture is sent by address when the service can read it itself', () => {
  const window = run(fileURLToPath(new URL('../../pbrmax_gen.js', import.meta.url)));
  const address = window.PBRMAX_GEN.pictureAddress;
  // What the service made, and the pictures of the library it serves.
  assert.equal(address('/generated/gen-1234.png'), '/generated/gen-1234.png');
  assert.equal(address(`${API}/generated/gen-1234.jpg`), '/generated/gen-1234.jpg');
  assert.equal(address('assets/everyday-cutouts/mug/front.png'), '/assets/everyday-cutouts/mug/front.png');
  assert.equal(address(`${API}/assets/peach/Peach.jpg?v=2`), '/assets/peach/Peach.jpg');
  assert.equal(address('http://elsewhere.test/assets/rock/Rock.jpg'), '/assets/rock/Rock.jpg');
  assert.equal(address('pbrmax_asset_samples/images/01_%E8%87%AA/01/a.png'), '/pbrmax_asset_samples/images/01_%E8%87%AA/01/a.png');
  // Nothing else of the repository is the service's to read.
  assert.equal(address(`${API}/pbrmax_real_catalog.js`), '');
  assert.equal(address('/generated/prompt-config.json'), '');
  assert.equal(address('/assets/peach/peach_mesh.json'), '');
  // What has to be sent as it is.
  assert.equal(address('data:image/png;base64,iVBORw0KGgo'), '');
  assert.equal(address('https://images.example.test/photos/14583331.jpeg'), '');
  assert.equal(address(''), '');
  assert.equal(address(null), '');
  // The page opened as a file: the library's pictures are the service's too.
  const file = run(fileURLToPath(new URL('../../pbrmax_gen.js', import.meta.url)), { baseURI: 'file:///Users/me/pbrmax-v2/pbrmax-workshop-merged.html' });
  assert.equal(file.PBRMAX_GEN.pictureAddress('file:///Users/me/pbrmax-v2/assets/everyday-cutouts/mug/left.png'), '/assets/everyday-cutouts/mug/left.png');
});

test('pbrmax_gen: a view made anew is asked for with the other views, and with no reference pictures of its own', async () => {
  const service = fakeService({ 'POST /api/genfour/step': { status: 200, json: { image: 'data:image/jpeg;base64,AA==', image_url: '/generated/gen-7778.jpg' } } });
  const window = run(fileURLToPath(new URL('../../pbrmax_gen.js', import.meta.url)), { fetch: service.fetch });
  const others = { left: '/generated/gen-1.jpg', right: '/generated/gen-2.jpg', back: '/generated/gen-3.jpg' };
  const steps = ['front', 'left', 'right', 'back'];
  const answer = await window.PBRMAX_GEN.generateFourStep({ step: 'front', steps, views: others, tags: { material: 'metal' }, refs: ['data:image/png;base64,AA=='], refMode: 'shape', anew: true });
  assert.equal(answer.image_url, `${API}/generated/gen-7778.jpg`);
  assert.deepEqual(service.calls, [{ route: 'POST /api/genfour/step', body: { prompt: '', tags: { material: 'metal' }, ref_mode: 'shape', step: 'front', steps, views: others, anew: true } }]);
  // Without it, the front is asked for as it always was: with its reference pictures, and without the other views.
  await window.PBRMAX_GEN.generateFourStep({ step: 'front', prompt: '一把茶壶', refs: ['data:image/png;base64,AA=='], refMode: 'shape' });
  assert.deepEqual(service.calls[1].body, { prompt: '一把茶壶', tags: {}, refs: ['data:image/png;base64,AA=='], ref_mode: 'shape', step: 'front', views: {} });
});

// A service that answers the 3D routes from a script: what each call gets and what it answers.
function fakeService(script) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const route = `${init.method || 'GET'} ${new URL(url).pathname}`;
    calls.push(Object.assign({ route }, init.body !== undefined ? { body: JSON.parse(init.body) } : {}, init.keepalive ? { keepalive: true } : {}));
    const next = script[route] || script.GET || (() => ({ status: 404, json: { error: 'no such job' } }));
    const answer = await (typeof next === 'function' ? next(calls) : next); // a function may take its time
    if (answer instanceof Error) throw answer;
    return { ok: answer.status < 400, status: answer.status, headers: { get: (name) => (name === 'x-request-id' ? 'r7' : null) }, json: async () => answer.json };
  };
  return { calls, fetch };
}
const job = (status, stage, progress, extra = {}) => ({ id: 'm3d-abc12345-6789-def0-1234-567890abcdef', status, stage, progress, provider: 'placeholder', result: null, error: null, ...extra });

test('pbrmax_gen: stopping while the job is still being started cancels it as soon as it has a name', async () => {
  // The page stops in the moment between asking for the model and being told which job it is. The
  // request that starts the job is not cut off (a job without a name could not be cancelled): the job
  // is cancelled the moment the answer names it, and never asked how it is.
  const controller = new AbortController();
  const name = 'm3d-abc12345-6789-def0-1234-567890abcdef';
  const service = fakeService({
    'POST /api/gen3d': async () => {
      controller.abort();
      return { status: 202, json: { job: job('running', 'queued', 0) } };
    },
    [`DELETE /api/gen3d/${name}`]: () => ({ status: 200, json: { job: job('cancelled', 'cancelled', 0) } })
  });
  const window = run(fileURLToPath(new URL('../../pbrmax_gen.js', import.meta.url)), { fetch: service.fetch });
  await assert.rejects(window.PBRMAX_GEN.generate3D({ prompt: '一座石桥' }, { signal: controller.signal, intervalMs: 1 }), (err) => err.name === 'AbortError');
  assert.deepEqual(service.calls.map((call) => call.route), ['POST /api/gen3d', `DELETE /api/gen3d/${name}`]);
  // Stopped before anything was asked for: nothing is.
  const early = new AbortController();
  early.abort();
  await assert.rejects(window.PBRMAX_GEN.generate3D({ prompt: '一座石桥' }, { signal: early.signal }), (err) => err.name === 'AbortError');
  assert.equal(service.calls.length, 2);
});

test('pbrmax_gen: a 3D model is asked for, waited for, and given back with what the service says about it', async () => {
  const polls = [job('running', 'shape', 12), job('running', 'shape', 12), job('running', 'texture', 60), job('done', 'done', 100, { result: { model_url: '/generated/gen-m.glb', format: 'glb' } })];
  const service = fakeService({
    'POST /api/gen3d': { status: 202, json: { job: job('running', 'queued', 0) } },
    'GET /api/gen3d/m3d-abc12345-6789-def0-1234-567890abcdef': () => ({ status: 200, json: { job: polls.shift() } })
  });
  const window = run(fileURLToPath(new URL('../../pbrmax_gen.js', import.meta.url)), { fetch: service.fetch });
  const heard = [];
  const result = await window.PBRMAX_GEN.generate3D(
    { prompt: '一只青花瓷鼓凳', tags: { material: 'ceramic' }, views: { front: '/generated/gen-1.png', left: '/assets/x/left.png' }, images: ['data:image/png;base64,AA'] },
    { intervalMs: 1, onStage: (state) => heard.push(`${state.stage}:${state.progress}`) }
  );
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { model_url: `${API}/generated/gen-m.glb`, format: 'glb' }); // the address, made full
  assert.deepEqual(service.calls[0], {
    route: 'POST /api/gen3d',
    body: { prompt: '一只青花瓷鼓凳', tags: { material: 'ceramic' }, views: { front: '/generated/gen-1.png', left: '/assets/x/left.png' }, images: ['data:image/png;base64,AA'] }
  });
  // Asked how it is until it is over; told of every change, and only of changes.
  assert.deepEqual(service.calls.slice(1).map((call) => call.route), ['GET /api/gen3d/m3d-abc12345-6789-def0-1234-567890abcdef', 'GET /api/gen3d/m3d-abc12345-6789-def0-1234-567890abcdef', 'GET /api/gen3d/m3d-abc12345-6789-def0-1234-567890abcdef', 'GET /api/gen3d/m3d-abc12345-6789-def0-1234-567890abcdef']);
  assert.deepEqual(heard, ['queued:0', 'shape:12', 'texture:60', 'done:100']);
});

test('pbrmax_gen: stopping while a model is being made cancels it, and a job that fails is said in so many words', async () => {
  // Stopped by the page after the first answer.
  const controller = new AbortController();
  const stopping = fakeService({ 'POST /api/gen3d': { status: 202, json: { job: job('running', 'queued', 0) } }, 'GET /api/gen3d/m3d-abc12345-6789-def0-1234-567890abcdef': { status: 200, json: { job: job('running', 'shape', 30) } }, 'DELETE /api/gen3d/m3d-abc12345-6789-def0-1234-567890abcdef': () => ({ status: 200, json: { job: job('cancelled', 'cancelled', 30) } }) });
  const stopped = run(fileURLToPath(new URL('../../pbrmax_gen.js', import.meta.url)), { fetch: async (url, init) => stopping.fetch(url, init).then((answer) => (controller.abort(), answer)) });
  await assert.rejects(
    stopped.PBRMAX_GEN.generate3D({ prompt: '一座石桥' }, { signal: controller.signal, intervalMs: 1 }),
    (err) => err.name === 'AbortError'
  );
  // The service is told to stop too, in a way that survives the page closing.
  assert.equal(stopping.calls.at(-1).route, 'DELETE /api/gen3d/m3d-abc12345-6789-def0-1234-567890abcdef');
  assert.equal(stopping.calls.at(-1).keepalive, true);

  // The job fails on the service's side: the error carries the job, and reads as one line for a user.
  const failed = fakeService({ 'POST /api/gen3d': { status: 202, json: { job: job('running', 'queued', 0) } }, 'GET /api/gen3d/m3d-abc12345-6789-def0-1234-567890abcdef': { status: 200, json: { job: job('failed', 'failed', 48, { error: { error: 'model timeout', detail: 'no model within 600000 ms' } }) } } });
  const failing = run(fileURLToPath(new URL('../../pbrmax_gen.js', import.meta.url)), { fetch: failed.fetch });
  const error = await failing.PBRMAX_GEN.generate3D({ prompt: '一座石桥' }, { intervalMs: 1 }).catch((err) => err);
  assert.deepEqual([error.message, error.status, error.job, error.cancelled], ['model timeout', 502, 'm3d-abc12345-6789-def0-1234-567890abcdef', false]);
  const line = failing.PBRMAX_GEN.describeError(error);
  // The job is named by the start of its id: enough to find it in the log.
  assert.equal(line, '等了太久，模型没有生成出来。请再试一次。（任务 abc12345-678）');

  const say = (err) => run(fileURLToPath(new URL('../../pbrmax_gen.js', import.meta.url))).PBRMAX_GEN.describeError(err);
  assert.equal(say({ message: 'model network error [ECONNREFUSED]', job: 'm3d-x' }), '连不上出模型的服务，模型没有生成。稍后再试；一直这样的话，是服务端到模型的网络不通。（任务 x）');
  assert.match(say({ message: 'model HTTP 503', job: 'm3d-abc' }), /^出模型的服务返回了错误，模型没有生成。.*（任务 abc）/);
  assert.match(say({ message: 'model not saved', job: 'm3d-abc' }), /^模型生成出来了，但服务端没有把它保存下来。/);
  assert.match(say({ message: 'stopped', cancelled: true, job: 'm3d-abc' }), /^已停止，模型没有生成。/);
  assert.match(say({ message: 'model gave no model', detail: 'a page of text', job: 'm3d-abc' }), /^模型没有生成出来：model gave no model（a page of text）（任务 abc）/);
  assert.match(say({ status: 404, message: 'no such job' }), /在服务端找不到了.*请重新生成。/);

  // The service itself not running is said as it is for the views.
  const away = run(fileURLToPath(new URL('../../pbrmax_gen.js', import.meta.url)), { fetch: async () => { throw new TypeError('fetch failed'); } });
  const unreachable = await away.PBRMAX_GEN.generate3D({ prompt: '一座石桥' }, { intervalMs: 1 }).catch((err) => err);
  assert.match(away.PBRMAX_GEN.describeError(unreachable), /连不上生成接口（http:\/\/127\.0\.0\.1:5500）。请先在 server 目录运行 node index\.mjs。/);
});

test('pbrmax_gen: a step after the model is asked for on its own route, waited for like a model, and given back with full addresses; one that fails names its step', async () => {
  const file = fileURLToPath(new URL('../../pbrmax_gen.js', import.meta.url));
  const name = 'm3d-abc12345-6789-def0-1234-567890abcdef';
  const asking = `GET /api/gen3d/${name}`;
  // An export: asked for once with what the page says, asked how it is until the package is there.
  const polls = [job('running', 'package', 10), job('running', 'package', 90), job('done', 'done', 100, { kind: 'export', result: { step: 'export', model_url: '/generated/gen-m.glb', package_url: '/generated/gen-p.zip', engine: 'unity', format: 'zip' } })];
  const service = fakeService({
    'POST /api/gen3d/export': { status: 202, json: { job: job('running', 'queued', 0, { kind: 'export' }) } },
    [asking]: () => ({ status: 200, json: { job: polls.shift() } })
  });
  const heard = [];
  const body = { model: '/generated/gen-m.glb', engine: 'unity', name: '一只青花瓷鼓凳' };
  const result = await run(file, { fetch: service.fetch }).PBRMAX_GEN.modelStep('export', body, { intervalMs: 1, onStage: (state) => heard.push(`${state.stage}:${state.progress}`) });
  assert.deepEqual(service.calls[0], { route: 'POST /api/gen3d/export', body }); // as the page gives it
  assert.deepEqual(service.calls.slice(1).map((call) => call.route), [asking, asking, asking]);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { step: 'export', model_url: `${API}/generated/gen-m.glb`, package_url: `${API}/generated/gen-p.zip`, engine: 'unity', format: 'zip' }); // both addresses, made full
  assert.deepEqual(heard, ['queued:0', 'package:10', 'package:90', 'done:100']);

  // A step the service does not have is not asked for at all.
  const untouched = fakeService({});
  await assert.rejects(run(file, { fetch: untouched.fetch }).PBRMAX_GEN.modelStep('texture', { model: '/generated/gen-m.glb' }), /unknown step "texture": retopo, material, export/);
  assert.deepEqual(untouched.calls, []);

  // A step's job that fails on the service's side: the error says whose job it was, and reads as one line —
  // the page names the step, so the client does not say a model was not made.
  const failing = fakeService({
    'POST /api/gen3d/material': { status: 202, json: { job: job('running', 'queued', 0, { kind: 'material' }) } },
    [asking]: { status: 200, json: { job: job('failed', 'failed', 48, { kind: 'material', error: { error: 'the model could not be read as triangles', detail: 'GLB version 7: only 2 is read' } }) } }
  });
  const client = run(file, { fetch: failing.fetch });
  const error = await client.PBRMAX_GEN.modelStep('material', { model: '/generated/gen-m.glb', material: 'bronze' }, { intervalMs: 1 }).catch((err) => err);
  assert.deepEqual([error.message, error.step, error.job, error.status, error.cancelled], ['the model could not be read as triangles', 'material', name, 502, false]);
  assert.equal(client.PBRMAX_GEN.describeError(error), 'the model could not be read as triangles（GLB version 7: only 2 is read）（任务 abc12345-678）');
  assert.equal(client.PBRMAX_GEN.describeError({ message: 'stopped', cancelled: true, step: 'retopo', job: name }), '已停止，这一步没有做。');

  // What the「高精主体」step asks of the model beyond the pictures goes on to it, under the service's names.
  const generating = fakeService({ 'POST /api/gen3d': { status: 202, json: { job: job('done', 'done', 100, { result: { model_url: '/generated/gen-m.glb' } }) } } });
  await run(file, { fetch: generating.fetch }).PBRMAX_GEN.generate3D({ prompt: '一座石桥', quality: 'refine', polyTarget: 30000, seed: 7 }, { intervalMs: 1 });
  assert.deepEqual(generating.calls[0].body, { prompt: '一座石桥', tags: {}, quality: 'refine', poly_target: 30000, seed: 7 });
});

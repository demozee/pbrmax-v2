// Unit tests of the placeholder behind POST /api/gen3d and of what it is built from: reading PNG
// pictures, carving a model out of their silhouettes, and writing it as a GLB file. No server needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { readGlb, writeGlb } from '../glb.mjs';
import { createModel3D, carve, meshOf, ModelError, silhouetteOf, standIn, wait } from '../model3d.mjs';
import { decodePng } from '../png.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)); // the repository, with a trailing slash

// Makes a PNG for the tests: 8-bit pixels, not interlaced, each row with the filter it is given.
// pixels: rows of [r, g, b, a]; colorType 6. With colorType 0, 2 or 4 the rows hold 1, 3 or 2 numbers.
function png(rows, { colorType = 6, filter = 0 } = {}) {
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  const width = rows[0].length / channels;
  const height = rows.length;
  // What the decoder has to take back off: filter, then the bytes of the row before it.
  const filtered = rows.map((row, y) => {
    const out = [filter];
    for (let x = 0; x < row.length; x++) {
      const a = x >= channels ? row[x - channels] : 0;
      const b = y > 0 ? rows[y - 1][x] : 0;
      const c = y > 0 && x >= channels ? rows[y - 1][x - channels] : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      const predictor = filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
      out.push((row[x] - predictor) & 255);
    }
    return Buffer.from(out);
  });
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    let crc = 0xffffffff;
    for (const byte of Buffer.concat([Buffer.from(type, 'latin1'), data])) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([length, Buffer.from(type, 'latin1'), data, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits per pixel
  header[9] = colorType;
  const table = colorType === 3 ? chunk('PLTE', Buffer.from([250, 10, 10, 10, 250, 10, 10, 10, 250])) : Buffer.alloc(0);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), table, chunk('IDAT', zlib.deflateSync(Buffer.concat(filtered))), chunk('IEND', Buffer.alloc(0))]);
}

// The same PNG with one kind of chunk left out.
function withoutChunk(file, type) {
  const kept = [file.subarray(0, 8)];
  for (let at = 8; at + 12 <= file.length; ) {
    const length = file.readUInt32BE(at);
    if (file.toString('latin1', at + 4, at + 8) !== type) kept.push(file.subarray(at, at + 12 + length));
    at += 12 + length;
  }
  return Buffer.concat(kept);
}

const RGBA = [
  [255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0],
  [1, 2, 3, 200, 250, 249, 248, 255, 100, 100, 100, 255]
];

test('a PNG is read into its pixels, whatever channel layout and row filter it uses', () => {
  for (const filter of [0, 1, 2, 3, 4]) {
    const image = decodePng(png(RGBA, { filter }));
    assert.deepEqual([image.width, image.height], [3, 2], `filter ${filter}`);
    assert.deepEqual([...image.data], RGBA.flat(), `filter ${filter}`);
    assert.equal(image.hasAlpha, true);
  }
  // The other layouts come out as RGBA too, with alpha 255 where the picture has none.
  const grey = decodePng(png([[10, 20, 30], [40, 50, 60]], { colorType: 0 }));
  assert.deepEqual([...grey.data.slice(0, 8)], [10, 10, 10, 255, 20, 20, 20, 255]);
  assert.equal(grey.hasAlpha, false);
  const rgb = decodePng(png([[10, 20, 30, 40, 50, 60]], { colorType: 2 }));
  assert.deepEqual([...rgb.data], [10, 20, 30, 255, 40, 50, 60, 255]);
  assert.equal(rgb.hasAlpha, false);
  const greyAlpha = decodePng(png([[10, 200, 20, 0]], { colorType: 4 }));
  assert.deepEqual([...greyAlpha.data], [10, 10, 10, 200, 20, 20, 20, 0]);
  const indexed = decodePng(png([[0, 2]], { colorType: 3 }));
  assert.deepEqual([...indexed.data], [250, 10, 10, 255, 10, 10, 250, 255]);
  assert.equal(indexed.hasAlpha, false);

  // What is refused, and why. A JPEG or a WebP is not a PNG at all.
  assert.throws(() => decodePng(fs.readFileSync(fileURLToPath(new URL('./samples/concept-sample.jpg', import.meta.url)))), /not a PNG/);
  assert.throws(() => decodePng(Buffer.from('RIFF....WEBPVP8 ')), /not a PNG/);
  assert.throws(() => decodePng(Buffer.alloc(3)), /not a PNG/);
  const sixteen = png(RGBA);
  sixteen[24] = 16; // the depth byte of IHDR
  assert.throws(() => decodePng(sixteen), /unsupported PNG: 16-bit pixels \(8-bit only\)/);
  const interlaced = png(RGBA);
  interlaced[28] = 1; // the interlace byte of IHDR
  assert.throws(() => decodePng(interlaced), /unsupported PNG: interlaced/);
  assert.throws(() => decodePng(withoutChunk(png([[0, 1]], { colorType: 3 }), 'PLTE')), /PNG has no palette/);
  const cut = png(RGBA);
  cut.writeUInt32BE(4, 33); // the IDAT chunk says it is shorter than it is
  assert.throws(() => decodePng(cut.subarray(0, 45)), /PNG is cut short/);
});

test("a PNG of the library comes out with the bounds the Mind Palace measured for it by hand", () => {
  // atlas_v2.html holds, for every four-view set of the library, where the picture stops being
  // transparent: [width, height, left, top, right, bottom] at alpha >= 48.
  const page = fs.readFileSync(fileURLToPath(new URL('../../atlas_v2.html', import.meta.url)), 'utf8');
  const builtIn = [...page.matchAll(/'(assets\/[^']+)': (\[\[[^\n]+\]\]),/g)];
  assert.ok(builtIn.length > 20, 'the page lists the bounds of the library');
  for (const [, folder, numbers] of builtIn.slice(0, 12)) {
    const views = JSON.parse(numbers);
    for (const [index, name] of ['front', 'left', 'right', 'back'].entries()) {
      const image = decodePng(fs.readFileSync(fileURLToPath(new URL(`../../${folder}/${name}.png`, import.meta.url))));
      const [width, height, left, top, right, bottom] = views[index];
      let l = Infinity;
      let t = Infinity;
      let r = -Infinity;
      let b = -Infinity;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (image.data[(y * width + x) * 4 + 3] < 48) continue;
          l = Math.min(l, x);
          t = Math.min(t, y);
          r = Math.max(r, x + 1);
          b = Math.max(b, y + 1);
        }
      }
      assert.deepEqual([image.width, image.height, l, t, r, b], views[index], `${folder}/${name}`);
    }
  }
});

// A disc of the given radius in a frame of `size` × `size` pixels, see-through around it.
function disc(size, radius, { opaque = false } = {}) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4;
      data.set([200, 150, 100, opaque || Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) < radius ? 255 : 0], at);
    }
  }
  return { width: size, height: size, data };
}

test('a picture is sampled into a silhouette, and told apart from a photograph', () => {
  const cut = silhouetteOf(disc(200, 80));
  assert.equal(cut.cutout, true);
  assert.ok(cut.covered > 0.5 && cut.covered < 0.52, `a disc of radius 80 covers ${cut.covered} of its frame`); // π·80² / 200² = 0.503
  // The middle of the frame is opaque, the corners are not, and the edge is half and half.
  assert.equal(cut.cover[40 * 80 + 40], 1);
  assert.equal(cut.cover[0], 0);
  assert.deepEqual(cut.color.map(Math.round), [200, 150, 100]);
  assert.deepEqual([cut.kw, cut.kh], [0.5, 0.5]);
  // A wide frame: its longer side spans the same two units, so one unit is less of its width than of its height.
  const wide = silhouetteOf({ width: 400, height: 200, data: new Uint8Array(400 * 200 * 4) });
  // One unit is half of the longer side: of 400 pixels, and of the 200 of its height.
  assert.deepEqual([wide.kw, wide.kh], [0.5, 1]);
  // A photograph fills its frame: nothing see-through says where the model ends.
  const photo = silhouetteOf(disc(200, 80, { opaque: true }));
  assert.equal(photo.cutout, false);
  assert.equal(photo.covered, 1);
  const empty = silhouetteOf({ width: 4, height: 4, data: new Uint8Array(64) });
  assert.equal(empty.cutout, false);
  assert.equal(empty.color, null);
});

// Checks of a mesh that every model has to pass: closed (every edge is walked once each way), facing
// out (its volume, counted the way glTF winds it, is positive), centred, and no longer than 1.
function assertSound(mesh, label) {
  assert.ok(mesh, `${label}: no mesh`);
  const { position, normal, uv, indices } = mesh;
  assert.equal(position.length / 3, normal.length / 3);
  assert.equal(position.length / 3 * 2, uv.length);
  const vertex = (at) => `${Math.round(position[at * 3] * 1e5)},${Math.round(position[at * 3 + 1] * 1e5)},${Math.round(position[at * 3 + 2] * 1e5)}`;
  const edges = new Map();
  for (let at = 0; at < indices.length; at += 3) {
    for (const side of [0, 1, 2]) {
      const a = vertex(indices[at + side]);
      const b = vertex(indices[at + ((side + 1) % 3)]);
      const key = a < b ? `${a}>${b}` : `${b}>${a}`;
      edges.set(key, (edges.get(key) || 0) + (a < b ? 1 : -1));
    }
  }
  assert.equal([...edges.values()].filter((balance) => balance !== 0).length, 0, `${label}: the mesh has an edge that is not shared by two faces, or two that run the same way`);
  const point = (at) => [position[at * 3], position[at * 3 + 1], position[at * 3 + 2]];
  let volume = 0;
  for (let at = 0; at < indices.length; at += 3) {
    const [A, B, C] = [point(indices[at]), point(indices[at + 1]), point(indices[at + 2])];
    volume += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
  }
  assert.ok(volume > 0, `${label}: the faces point inwards (volume ${volume})`);
  let low = [Infinity, Infinity, Infinity];
  let high = [-Infinity, -Infinity, -Infinity];
  for (let at = 0; at < position.length; at += 3) {
    for (const axis of [0, 1, 2]) {
      low[axis] = Math.min(low[axis], position[at + axis]);
      high[axis] = Math.max(high[axis], position[at + axis]);
    }
  }
  assert.ok(uv.every((value) => value >= 0 && value <= 1.001), `${label}: a texture coordinate lies outside the picture`);
  const size = high.map((value, axis) => value - low[axis]);
  assert.ok(Math.abs(Math.max(...size) - 1) < 1e-6, `${label}: the longest side is ${Math.max(...size)}`);
  low.forEach((value, axis) => assert.ok(Math.abs(value + high[axis]) < 1e-6, `${label}: not centred on axis ${axis}`));
  // Every face looks the way its corners say it does.
  for (let at = 0; at < indices.length; at += 3) {
    const [A, B, C] = [point(indices[at]), point(indices[at + 1]), point(indices[at + 2])];
    const u = B.map((value, axis) => value - A[axis]);
    const v = C.map((value, axis) => value - A[axis]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const n = normal.slice(indices[at] * 3, indices[at] * 3 + 3);
    const dot = cross.reduce((sum, value, axis) => sum + value * n[axis], 0);
    assert.ok(dot > 0, `${label}: a face is wound against its normal`);
  }
  return { volume, size };
}

test('a model is carved out of the silhouettes, closed, facing out, centred and a unit long at most', () => {
  // A cylinder: a disc from above, a rectangle from every side, 120 pixels across and the frame high.
  const sheets = { top: silhouetteOf(disc(160, 60)), front: silhouetteOf({ width: 160, height: 160, data: barrel(160, 60, 80) }) };
  sheets.left = sheets.front;
  sheets.right = sheets.front;
  sheets.back = sheets.front;
  const carved = carve(sheets);
  assert.deepEqual(carved.believed, ['front', 'left', 'right', 'back', 'top']);
  const mesh = meshOf(carved, sheets);
  const { volume, size } = assertSound(mesh, 'cylinder');
  assert.deepEqual(size.map((value) => +value.toFixed(2)), [0.75, 1, 0.75]);
  const fill = volume / (size[0] * size[1] * size[2]);
  assert.ok(fill > 0.7 && fill < 0.85, `a cylinder fills π/4 of its box; this fills ${fill.toFixed(2)}`);
  assert.ok(carved.count > 2000);

  // The front alone: no view shows how deep it is, so the depth is rounded off to its width at most.
  const front = carve({ front: sheets.front });
  assert.deepEqual(front.believed, ['front']);
  const frontSize = assertSound(meshOf(front, { front: sheets.front }), 'front only').size;
  assert.ok(frontSize[2] <= frontSize[0] + 0.03 && frontSize[2] > 0.8 * frontSize[0], `front only: ${frontSize}`);
  // From above and below only: the height is rounded off to its width at most.
  const flat = carve({ top: sheets.top, bottom: sheets.top });
  const flatSize = assertSound(meshOf(flat, { top: sheets.top }), 'top and bottom').size;
  assert.ok(flatSize[1] <= flatSize[0] + 0.03 && flatSize[1] > 0.8 * flatSize[0], `top and bottom only: ${flatSize}`);
  // One side only: the width is rounded off to its depth at most.
  const side = carve({ left: sheets.left });
  const sideSize = assertSound(meshOf(side, { left: sheets.left }), 'left only').size;
  assert.ok(sideSize[0] <= sideSize[2] + 0.03 && sideSize[0] > 0.8 * sideSize[2], `left only: ${sideSize}`);
  assert.equal(meshOf(carve({}), {}), null); // nothing to carve: no mesh

  // Views that disagree: the front shows a bar on the left of its picture, which is the +x side; the
  // back shows one on the left of its picture too, which from behind is the -x side. Both cannot be
  // true. A model is still made, from the view that matters most.
  const near = silhouetteOf({ width: 160, height: 160, data: barrel(160, 30, 50) });
  const far = silhouetteOf({ width: 160, height: 160, data: barrel(160, 30, 20) });
  assert.ok(near.cutout && far.cutout);
  const disagreeing = standIn({ pictures: [sheetPicture('front', near), sheetPicture('back', far)] });
  assert.deepEqual(disagreeing.notes, ['the views disagreed: made from front only']);
  assert.deepEqual(disagreeing.stats.carved_from, ['front']);
  // Views that agree say nothing.
  assert.deepEqual(standIn({ pictures: [sheetPicture('front', near), sheetPicture('left', near)] }).notes, []);
});

// A picture `size` × `size` in which the pixels inside a bar of the given half-width are opaque.
function barrel(size, half, across) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inside = x > across - half && x < across + half && y > size / 2 - half * 1.4 && y < size / 2 + half * 1.4;
      if (inside) data.set([120, 120, 120, 255], (y * size + x) * 4);
    }
  }
  return data;
}
// A sampled silhouette as the model gets a picture: only standIn reads pictures, so one is handed over as PNG.
function sheetPicture(view, sheet) {
  const size = 160;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      const opaque = sheet.cover[Math.floor((y / size) * sheet.cover.length ** 0.5) * 80 + Math.floor((x / size) * 80)] >= 0.5;
      row.push(...(opaque ? [120, 120, 120, 255] : [0, 0, 0, 0]));
    }
    rows.push(row);
  }
  return { view, mimeType: 'image/png', data: png(rows).toString('base64') };
}

test('the stand-in is made from what it is given, and says what it made of it', () => {
  const library = (view) => ({ view, mimeType: 'image/png', data: fs.readFileSync(fileURLToPath(new URL(`../../assets/everyday-cutouts/mug/${view}.png`, import.meta.url))).toString('base64') });
  const four = standIn({ pictures: ['front', 'left', 'right', 'back'].map(library) });
  assert.deepEqual(four.stats.carved_from, ['front', 'left', 'right', 'back']);
  assert.deepEqual(four.notes, []);
  // A mug is wider (with its handle) than it is tall, and not as deep as it is wide.
  assert.deepEqual(four.stats.size.map((value) => +value.toFixed(2)), [1, 0.88, 0.74]);
  assert.ok(four.stats.vertices > 2000 && four.stats.triangles === four.stats.vertices / 2);
  assert.equal(four.mimeType, 'model/gltf-binary');
  assert.equal(four.extension, 'glb');
  assert.equal(four.usage, null);
  // The same pictures give the same model.
  assert.ok(standIn({ pictures: ['front', 'left', 'right', 'back'].map(library) }).bytes.equals(four.bytes));

  // The file is a GLB that says what it is and where it came from.
  const { json, bin } = readGlb(four.bytes);
  assert.equal(json.asset.version, '2.0');
  assert.equal(json.asset.generator, 'PBRMAX placeholder');
  assert.deepEqual(json.asset.extras.pbrmax.views, ['front', 'left', 'right', 'back']);
  assert.equal(json.meshes.length, 1);
  const [primitive] = json.meshes[0].primitives;
  assert.deepEqual(Object.keys(primitive.attributes), ['POSITION', 'NORMAL', 'TEXCOORD_0']);
  assert.equal(primitive.mode, 4);
  assert.equal(json.buffers[0].byteLength, bin.length);
  const color = json.materials[0].pbrMetallicRoughness.baseColorFactor;
  assert.ok(color.every((value) => value >= 0 && value <= 1) && color[3] === 1, `colour ${color}`);

  // A picture that cannot be read is passed over, and that is said.
  const photograph = { view: 'front', mimeType: 'image/jpeg', data: fs.readFileSync(fileURLToPath(new URL('./samples/concept-sample.jpg', import.meta.url))).toString('base64') };
  const opaque = { view: 'front', mimeType: 'image/png', data: png([[10, 20, 30, 255, 10, 20, 30, 255], [10, 20, 30, 255, 10, 20, 30, 255]]).toString('base64') };
  const blind = standIn({ prompt: '一块风化的岩石', pictures: [photograph, opaque] });
  assert.deepEqual(blind.notes, ['1 of the pictures could not be read as a cut-out', 'nothing to carve from: a rounded block stands in']);
  assert.deepEqual(blind.stats.carved_from, ['front']);
  // Without a picture the words decide the shape: two descriptions give two blocks.
  const rock = standIn({ prompt: '一块风化的岩石' });
  const lamp = standIn({ prompt: '一盏台灯' });
  assert.deepEqual(rock.notes, ['nothing to carve from: a rounded block stands in']);
  assert.notDeepEqual(rock.stats.size.map((value) => +value.toFixed(3)), lamp.stats.size.map((value) => +value.toFixed(3)));
  assert.ok(!rock.bytes.equals(lamp.bytes));
  // A picture without a name that is a cut-out is taken for the front.
  assert.deepEqual(standIn({ pictures: [{ ...library('front'), view: null }] }).stats.carved_from, ['front']);
  // The colour is the colour of the model's own pixels.
  const red = standIn({ pictures: [{ view: 'front', mimeType: 'image/png', data: png([[255, 0, 0, 255, 0, 0, 0, 0], [255, 0, 0, 255, 0, 0, 0, 0]]).toString('base64') }] });
  const [r, g, b] = readGlb(red.bytes).json.materials[0].pbrMetallicRoughness.baseColorFactor;
  assert.ok(r > 0.9 && g < 0.05 && b < 0.05, `colour ${[r, g, b]}`);
});

test('the placeholder takes its time in stages, as a model would, and stops when it is told to', async () => {
  const seen = [];
  const model3d = createModel3D({ MODEL3D_PROVIDER: 'placeholder', MODEL3D_PLACEHOLDER_DELAY_MS: '200' });
  assert.deepEqual([model3d.name, model3d.formats], ['placeholder', ['glb']]);
  const started = Date.now();
  const output = await model3d.generate({ prompt: '一块石头', pictures: [], tags: [], format: 'glb' }, { report: (stage, progress) => seen.push([stage, progress]) });
  assert.ok(Date.now() - started >= 190, 'it did not take the time it was given');
  assert.deepEqual(seen.map(([stage]) => stage), ['shape', 'shape', 'texture', 'texture']);
  assert.deepEqual(seen.map(([, progress]) => progress), [4, 48, 74, 94]);
  assert.ok(output.bytes.length > 1000);

  // Without a delay it answers at once; with the signal aborted it stops where it is.
  assert.ok((await createModel3D({ MODEL3D_PLACEHOLDER_DELAY_MS: '0' }).generate({ pictures: [] }, { report() {} })).bytes.length > 0);
  const controller = new AbortController();
  const report = [];
  setTimeout(() => controller.abort(), 60);
  await assert.rejects(createModel3D({ MODEL3D_PLACEHOLDER_DELAY_MS: '400' }).generate({ pictures: [] }, { signal: controller.signal, report: (stage, progress) => report.push(progress) }), (err) => err instanceof ModelError && err.kind === 'caller');
  assert.ok(report.length < 4, 'it went on after it was stopped');
  await assert.rejects(wait(1000, controller.signal), (err) => err.kind === 'caller'); // already aborted
  await wait(5); // no signal: just a pause

  // A provider that is not there is refused, by name.
  assert.throws(() => createModel3D({ MODEL3D_PROVIDER: 'some-model' }), /unknown MODEL3D_PROVIDER "some-model": the service can make models with placeholder/);
});

test('a GLB file is written as every engine reads it, and read back', () => {
  const position = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]);
  const mesh = {
    position,
    normal: new Float32Array(12).fill(1),
    uv: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint16Array([0, 1, 2, 1, 3, 2]),
    material: { color: [0.5, 0.25, 0.75], roughness: 0.3, metallic: 0.1 },
    name: 'quad',
    extras: { why: 'test' }
  };
  const file = writeGlb(mesh);
  assert.equal(file.length % 4, 0);
  assert.equal(file.toString('latin1', 0, 4), 'glTF');
  assert.equal(file.readUInt32LE(4), 2);
  assert.equal(file.readUInt32LE(8), file.length);
  assert.equal(file.toString('latin1', 16, 20), 'JSON');
  assert.equal(file.toString('latin1', 20 + file.readUInt32LE(12) + 4, 20 + file.readUInt32LE(12) + 8), 'BIN\0');
  const { json, bin } = readGlb(file);
  assert.equal(json.asset.extras.why, 'test');
  assert.deepEqual(json.nodes, [{ mesh: 0, name: 'quad' }]);
  assert.deepEqual(json.materials[0].pbrMetallicRoughness, { baseColorFactor: [0.5, 0.25, 0.75, 1], metallicFactor: 0.1, roughnessFactor: 0.3 });
  assert.deepEqual(json.accessors[0].min, [0, 0, 0]);
  assert.deepEqual(json.accessors[0].max, [1, 1, 0]);
  assert.deepEqual(json.accessors.map((accessor) => [accessor.type, accessor.componentType, accessor.count]), [['VEC3', 5126, 4], ['VEC3', 5126, 4], ['VEC2', 5126, 4], ['SCALAR', 5123, 6]]);
  // What the accessors point at is the mesh, byte for byte.
  json.bufferViews.forEach((view, index) => {
    const part = mesh[['position', 'normal', 'uv', 'indices'][index]];
    const written = bin.subarray(view.byteOffset, view.byteOffset + view.byteLength);
    assert.ok(written.equals(Buffer.from(part.buffer, part.byteOffset, part.byteLength)), `bufferView ${index}`);
    // Each bufferView starts where its alignment wants it.
    assert.equal(view.byteOffset % (index === 3 ? 2 : 4), 0);
    assert.equal(view.target, index === 3 ? 34963 : 34962);
  });
  // Past 65,535 vertices the indices are 32-bit.
  const many = { ...mesh, position: new Float32Array(70000 * 3), normal: new Float32Array(70000 * 3), uv: new Float32Array(70000 * 2), indices: new Uint32Array([0, 1, 69999]) };
  assert.equal(readGlb(writeGlb(many)).json.accessors[3].componentType, 5125);
  // What is refused.
  assert.throws(() => writeGlb({ ...mesh, normal: new Float32Array(3) }), /a normal is needed for every vertex/);
  assert.throws(() => writeGlb({ ...mesh, uv: new Float32Array(3) }), /a texture coordinate is needed for every vertex/);
  assert.throws(() => writeGlb({ ...mesh, indices: new Uint16Array([0, 1]) }), /indices come in threes/);
  assert.throws(() => writeGlb({ ...mesh, indices: new Uint16Array([0, 1, 4]) }), /an index points past the last vertex/);
  assert.throws(() => readGlb(Buffer.from('glTF')), /not a GLB file/);
  assert.throws(() => readGlb(Buffer.concat([Buffer.from([0x67, 0x6c, 0x54, 0x46]), Buffer.alloc(16)])), /GLB version 0/);
});

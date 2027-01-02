// Tests of the steps after a model (modelsteps.mjs): the surface they work on (mesh.mjs), the files they
// give back, and the PNG and ZIP those are made of. The stand-in is what runs: no model is called.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModelSteps, MATERIALS } from '../modelsteps.mjs';
import { ModelError, standIn } from '../model3d.mjs';
import { readMesh, decimate, unwrap, bake, noise } from '../mesh.mjs';
import { readGlb } from '../glb.mjs';
import { encodePng, decodePng } from '../png.mjs';
import { zip, unzip } from '../zip.mjs';
import { crc32 } from '../crc32.mjs';

const quick = createModelSteps({ MODEL3D_STEP_DELAY_MS: '0' });
const run = (step, input) => quick.run(step, input, { signal: new AbortController().signal, report: () => {} });
const model = () => standIn({ prompt: 'a weathered rock', pictures: [] }).bytes;
const pictureOf = (bytes) => decodePng(readMesh(bytes).pictures[0].bytes);

// How green a patch of a picture is: its mean of green less red, 0..255 pixels.
function greenness(data, side, i0, i1, j0, j1) {
  let sum = 0;
  let count = 0;
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      sum += data[(j * side + i) * 4 + 1] - data[(j * side + i) * 4];
      count += 1;
    }
  }
  return sum / count;
}
test('PNG: a picture is written as it is given, and read back the same', () => {
  const side = 7;
  const pixels = new Uint8Array(side * side * 4);
  for (let i = 0; i < side * side; i++) {
    pixels[i * 4] = (i * 37) % 256;
    pixels[i * 4 + 1] = (i * 91) % 256;
    pixels[i * 4 + 2] = 255 - i;
    pixels[i * 4 + 3] = 255;
  }
  const png = encodePng(side, side, pixels);
  assert.ok(png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'a PNG signature');
  assert.deepEqual([...decodePng(png).data], [...pixels]);
  assert.throws(() => encodePng(3, 3, new Uint8Array(8)), /pixels do not match the size/);
});

test('ZIP: entries come out as they went in, a changed byte is caught, and a name that climbs out is refused', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926); // the checksum every implementation agrees on
  const file = zip([{ name: 'Content/rock/SM_rock.glb', bytes: Buffer.from('glTF-model') }, { name: '说明.txt', bytes: 'a model\n' }]);
  assert.equal(file.readUInt32LE(0), 0x04034b50); // a local file header, first thing
  const entries = unzip(file);
  assert.deepEqual(entries.map((entry) => entry.name), ['Content/rock/SM_rock.glb', '说明.txt']);
  assert.equal(Buffer.from(entries[0].bytes).toString(), 'glTF-model');
  assert.equal(Buffer.from(entries[1].bytes).toString(), 'a model\n');
  // The model's first byte is turned: the entry no longer matches its checksum.
  const changed = Buffer.from(file);
  changed[30 + Buffer.byteLength('Content/rock/SM_rock.glb')] ^= 1;
  assert.throws(() => unzip(changed), /does not match its checksum/);
  for (const name of ['../elsewhere/x.glb', '/rooted.glb', 'a\\b.glb']) assert.throws(() => zip([{ name, bytes: 'x' }]), /a plain relative path/, name);
  assert.deepEqual(unzip(zip([])), []);
  assert.throws(() => unzip(Buffer.from('nothing like a package, and too short to end like one')), /no end of the directory/);
});

test('mesh: a model is read as one surface, reduced to a face budget, laid out without overlap, and baked', () => {
  const bytes = model();
  const mesh = readMesh(bytes);
  assert.ok(mesh.indices.length / 3 > 2000, `${mesh.indices.length / 3} triangles`);
  assert.equal(mesh.indices.length / 3, mesh.position.length / 6); // the stand-in gives every face its own corners
  assert.equal(mesh.hadUv, true);
  assert.deepEqual([mesh.material.roughness, mesh.material.textured, mesh.materials, mesh.pictures.length], [0.62, false, 1, 0]);
  assert.deepEqual([mesh.history.provider, mesh.history.prompt], ['placeholder', 'a weathered rock']);
  assert.throws(() => readMesh(Buffer.from('not a model at all, but long enough to be looked at')), /not a model this service reads: not a GLB file/);

  // Reduced to a sixth: within the budget, and not far below it (the finest grid that gets there).
  const budget = mesh.indices.length / 6;
  const reduced = decimate(mesh, budget);
  assert.equal(reduced.from, mesh.indices.length / 3);
  assert.ok(reduced.to <= budget && reduced.to > budget / 2, `${reduced.to} triangles for a budget of ${budget}`);
  assert.ok(reduced.cell > 0);
  assert.equal(reduced.mesh.indices.length / 3, reduced.to);
  assert.deepEqual(decimate(mesh, reduced.from), { mesh, from: reduced.from, to: reduced.from, cell: 0 }); // within it already: kept as it is

  // Laid out: the same triangles, every coordinate in the picture, and those looking along one axis in
  // the column of that axis — the ones looking up in the top row, the ones looking down in the bottom.
  const laid = unwrap(reduced.mesh);
  assert.equal(laid.indices.length / 3, reduced.to);
  for (const value of laid.uv) assert.ok(value >= 0 && value <= 1, `uv ${value}`);
  // Where the triangles that face along an axis one way — it being the axis they face most, as the layout
  // sees it — lie in the picture: [u least, u greatest, v least, v greatest].
  const range = (axis, sign) => {
    const box = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < laid.indices.length; i += 3) {
      const p = (k) => laid.indices[i + k] * 3;
      const u = [0, 1, 2].map((k) => laid.position[p(1) + k] - laid.position[p(0) + k]);
      const v = [0, 1, 2].map((k) => laid.position[p(2) + k] - laid.position[p(0) + k]);
      const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (Math.abs(cross[axis]) < 1e-12 || Math.sign(cross[axis]) !== sign) continue;
      if (cross.some((value, k) => Math.abs(value) > Math.abs(cross[axis]) + 1e-12)) continue; // a slope: it belongs to the axis it faces most
      for (let k = 0; k < 3; k++) {
        const corner = laid.indices[i + k] * 2;
        box[0] = Math.min(box[0], laid.uv[corner]);
        box[1] = Math.max(box[1], laid.uv[corner]);
        box[2] = Math.min(box[2], laid.uv[corner + 1]);
        box[3] = Math.max(box[3], laid.uv[corner + 1]);
      }
    }
    return box;
  };
  const up = range(1, 1), down = range(1, -1), front = range(2, -1);
  // All three ways are there, in the column of their axis (x: the first, y: the middle, z: the last).
  assert.ok(Number.isFinite(up[0]) && Number.isFinite(down[0]) && Number.isFinite(front[0]), 'the block has a top, a bottom and a front');
  assert.ok(up[0] >= 1 / 3 && up[1] < 2 / 3 && down[0] >= 1 / 3 && down[1] < 2 / 3, `the y column: up ${up[0]}..${up[1]}, down ${down[0]}..${down[1]}`);
  assert.ok(front[0] >= 2 / 3 && front[1] <= 1, `the z column: ${front[0]}..${front[1]}`);
  // Looking up is the top row (v under a half), looking down the bottom row.
  assert.ok(up[2] >= 0 && up[3] < 0.5, `looking up: v ${up[2]}..${up[3]}`);
  assert.ok(down[2] >= 0.5 && down[3] <= 1, `looking down: v ${down[2]}..${down[3]}`);

  // Baked: the colour follows how much the surface faces up — red at the top of the atlas's y column, dark at its bottom.
  const side = 64;
  const pixels = bake(laid, side, side, ({ up, h }) => [128 + up * 127, h * 255, 0]);
  const mean = (i0, i1, j0, j1, channel) => {
    let sum = 0;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) sum += pixels[(j * side + i) * 4 + channel];
    return sum / ((i1 - i0) * (j1 - j0));
  };
  assert.ok(mean(26, 37, 6, 26, 0) > 240, `up ${mean(26, 37, 6, 26, 0)}`);
  assert.ok(mean(26, 37, 38, 58, 0) < 10, `down ${mean(26, 37, 38, 58, 0)}`);
  assert.equal(mean(0, 64, 0, 64, 3), 255); // nothing see-through
  assert.equal(noise(3.25, 7.5), noise(3.25, 7.5));
  for (const [x, y] of [[0, 0], [0.5, 0.5], [12.3, 45.6], [1000, 1000]]) assert.ok(noise(x, y) >= 0 && noise(x, y) <= 1);
});

test('retopo: the surface is reduced to the budget asked for, laid out anew, and quads are said not to be made', async () => {
  const bytes = model();
  const before = readMesh(bytes);
  const out = await run('retopo', { bytes, topology: 'quad', polyBudget: 1200, texRes: 4096 });
  assert.deepEqual([out.mimeType, out.extension], ['model/gltf-binary', 'glb']);
  const glb = readGlb(out.bytes);
  assert.equal(glb.json.asset.generator, 'PBRMAX stand-in');
  assert.deepEqual(glb.json.asset.extras.pbrmax, {
    provider: 'placeholder',
    views: ['front'],
    prompt: 'a weathered rock',
    steps: ['retopo'],
    topology: 'tri',
    asked_topology: 'quad',
    poly_budget: 1200,
    tex_res: 4096,
    uv: 'atlas'
  });
  assert.ok(glb.json.meshes[0].primitives[0].attributes.TEXCOORD_0 !== undefined);
  const after = readMesh(out.bytes);
  assert.ok(after.indices.length / 3 <= 1200, `${after.indices.length / 3} triangles`);
  assert.deepEqual([out.stats.before, out.stats.triangles, out.stats.vertices, out.stats.uv, out.stats.topology, out.stats.asked], [
    { vertices: before.position.length / 3, triangles: before.indices.length / 3 },
    after.indices.length / 3,
    after.position.length / 3,
    'atlas',
    'tri',
    { topology: 'quad', poly_budget: 1200, tex_res: 4096 }
  ]);
  assert.ok(out.stats.cell > 0);
  assert.match(out.notes.join('\n'), /reduced from \d+ to \d+ triangles, to stay within 1200/);
  assert.match(out.notes.join('\n'), /quads were asked for and are not made/);
  // No budget, and triangles: kept as it was, and nothing said of quads.
  const kept = await run('retopo', { bytes, topology: 'tri', polyBudget: 0, texRes: 0 });
  assert.equal(kept.stats.triangles, before.indices.length / 3);
  assert.equal(kept.stats.cell, 0);
  assert.match(kept.notes.join('\n'), /no face budget given/);
  assert.doesNotMatch(kept.notes.join('\n'), /quads/);
});

test('material: the material is written into the model with one colour picture, in which moss grows upwards and weathering darkens', async () => {
  const bytes = model();
  const plain = await run('material', { bytes, material: 'sandstone', moss: 0, weathering: 0, zone: 'all', texRes: 8192 });
  const glb = readGlb(plain.bytes);
  const pbr = glb.json.materials[0].pbrMetallicRoughness;
  assert.deepEqual([pbr.baseColorFactor, pbr.roughnessFactor, pbr.metallicFactor], [[1, 1, 1, 1], MATERIALS.sandstone.roughness, 0]);
  assert.ok(pbr.baseColorTexture, 'the colour is the picture');
  assert.deepEqual([glb.json.images.length, glb.json.images[0].mimeType, glb.json.textures.length, glb.json.samplers[0].wrapS], [1, 'image/png', 1, 33071]);
  const read = readMesh(plain.bytes);
  const picture = decodePng(read.pictures[0].bytes);
  assert.deepEqual([picture.width, picture.height], [256, 256]);
  // Nothing grown, nothing worn: every pixel is the material's own colour.
  let own = true;
  for (let at = 0; at < picture.data.length; at += 4) {
    if (picture.data[at] !== 200 || picture.data[at + 1] !== 146 || picture.data[at + 2] !== 104 || picture.data[at + 3] !== 255) own = false;
  }
  assert.ok(own);
  assert.deepEqual(
    { ...plain.stats, vertices: read.position.length / 3, triangles: read.indices.length / 3 },
    { vertices: read.position.length / 3, triangles: read.indices.length / 3, material: 'sandstone', moss: 0, weathering: 0, zone: 'all', textured: true, texture: [256, 256], tex_res: 8192 }
  );
  assert.equal(read.material.textured, true);
  assert.deepEqual(glb.json.asset.extras.pbrmax.steps, ['material']);
  assert.match(plain.notes.join('\n'), /砂岩, moss 0%, weathering 0%, all over/);
  assert.match(plain.notes.join('\n'), /the picture is 256 × 256: a stand-in for the 8192 px asked for/);

  // Moss on the top: green where the surface faces up (the top row of the atlas's middle column), not below it.
  const grown = await run('material', { bytes, material: 'sandstone', moss: 100, weathering: 100, zone: 'top', texRes: 0 });
  const tex = pictureOf(grown.bytes).data;
  const up = greenness(tex, 256, 100, 156, 20, 100);
  const down = greenness(tex, 256, 100, 156, 156, 236);
  assert.ok(up > down + 15, `looking up ${up.toFixed(1)}, looking down ${down.toFixed(1)}`);
  // Weathering darkens: the picture as a whole is darker than the unworn one.
  const mean = (data) => data.reduce((sum, value, at) => sum + (at % 4 === 3 ? 0 : value), 0) / (data.length * 3 / 4);
  assert.ok(mean(tex) < mean(picture.data) - 20, `${mean(tex).toFixed(1)} against ${mean(picture.data).toFixed(1)}`);
  // A material the step does not know: the first one is used, and it is said.
  const odd = await run('material', { bytes, material: 'gold', moss: 10, weathering: 0, zone: 'side', texRes: 0 });
  assert.equal(odd.stats.material, 'marble');
  assert.equal(odd.stats.zone, 'all');
  assert.match(odd.notes.join('\n'), /unknown material "gold": 大理石 was used/);
});

test('export: glb is the model as it is; an engine gets a package with the model, its picture, a manifest and a README', async () => {
  const bytes = model();
  const same = await run('export', { bytes, engine: 'glb', name: 'a rock' });
  assert.ok(same.bytes.equals(bytes));
  assert.deepEqual([same.extension, same.mimeType, same.files, same.stats], ['glb', 'model/gltf-binary', ['a_rock.glb'], { engine: 'glb', files: 1 }]);

  const textured = (await run('material', { bytes, material: 'bronze', moss: 20, weathering: 30, zone: 'all', texRes: 4096 })).bytes;
  const places = {
    ue5: ['Content/rock/SM_rock.glb', 'Content/rock/T_rock_Albedo.png', 'Content/rock/README.txt', 'Content/rock/manifest.json'],
    unity: ['Assets/rock/Model/rock.glb', 'Assets/rock/Textures/T_rock_Albedo.png', 'Assets/rock/README.txt', 'Assets/rock/manifest.json'],
    blender: ['rock.glb', 'textures/T_rock_Albedo.png', 'README.txt', 'manifest.json']
  };
  for (const [engine, names] of Object.entries(places)) {
    const out = await run('export', { bytes: textured, engine, name: 'rock' });
    assert.deepEqual([out.mimeType, out.extension], ['application/zip', 'zip'], engine);
    const entries = unzip(out.bytes);
    assert.deepEqual(entries.map((entry) => entry.name), names, engine);
    assert.ok(Buffer.from(entries[0].bytes).equals(textured), `${engine}: the model as it is`);
    assert.match(entries[2].bytes.toString(), /stand-in, not a \.(uasset|unitypackage|blend) yet/, engine);
    const manifest = JSON.parse(entries[3].bytes.toString());
    assert.deepEqual([manifest.format, manifest.engine, manifest.stand_in, manifest.up_axis, manifest.units, manifest.model.format, manifest.model.material, manifest.steps, manifest.textures.length], ['pbrmax.export/1', engine, true, 'y', 'meters', 'glb', 'bronze', ['material'], 1], engine);
    assert.ok(manifest.model.triangles > 0 && manifest.model.file === names[0]);
    assert.deepEqual(out.files, names);
    assert.deepEqual(out.stats, { engine, files: 4, textured: true });
  }
  // A model without a picture: no picture in the package. A name that is no name for a folder: one of its own.
  const bare = unzip((await run('export', { bytes, engine: 'ue5', name: '宋代破损青瓷长颈瓶' })).bytes);
  assert.equal(bare.length, 3);
  assert.match(bare[0].name, /^Content\/model_[0-9a-f]{6}\/SM_model_[0-9a-f]{6}\.glb$/);
  // An engine the step knows nothing of: refused, as the model's own answer.
  await assert.rejects(run('export', { bytes, engine: 'fbx', name: 'rock' }), (err) => err instanceof ModelError && err.kind === 'model' && /cannot package for "fbx"/.test(err.message));
});

test('a file that is not triangles is the model\'s own fault to tell of; an implementation that is not there stops the service', async () => {
  // Said as a model's answer (ModelError, kind model), in the reader's words.
  const refuse = (detail) => (err) => err instanceof ModelError && err.kind === 'model' && err.message === 'the model could not be read as triangles' && detail.test(err.detail);
  const bytes = Buffer.from('glTF, and a version that is not 2, which is longer than twenty characters');
  bytes.writeUInt32LE(7, 4);
  for (const [step, input] of [
    ['retopo', { topology: 'tri', polyBudget: 0, texRes: 0 }],
    ['material', { material: 'bronze', moss: 0, weathering: 0, zone: 'all', texRes: 0 }],
    ['export', { engine: 'ue5', name: 'x' }]
  ]) {
    await assert.rejects(run(step, { bytes, ...input }), refuse(/GLB version 7: only 2 is read/));
    await assert.rejects(run(step, { bytes: Buffer.alloc(40), ...input }), refuse(/not a GLB file/));
    await assert.rejects(run(step, { bytes: Buffer.from('short'), ...input }), refuse(/not a GLB file/));
  }
  assert.throws(() => createModelSteps({ MODEL3D_STEPS: 'nope' }), /unknown MODEL3D_STEPS "nope": the service finishes models with standin/);
  assert.deepEqual([quick.name, quick.engines, quick.materials], ['standin', ['glb', 'ue5', 'unity', 'blender'], Object.keys(MATERIALS)]);
});

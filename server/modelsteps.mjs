// The steps that finish a model once it is made: the workshop's 拓扑规范 (retopo), 8K 材质 (material)
// and 引擎输出 (export). Each takes the model as the service keeps it — a GLB file — and gives back a
// file: the model as it is after the step, or, for the export, the package an engine is given.
//
// WHAT RUNS NOW IS A STAND-IN (`standin`), as the placeholder behind /api/gen3d is one. It is there so
// that the whole road is real — the workshop asks, the service answers with a job, the job ends in a
// file, the page shows and downloads it — while what each step does is simple:
//   retopo    the surface is reduced to the face budget asked for (corners that lie close together and
//             face the same way are merged); texture coordinates are laid out in an atlas of six planar
//             projections that do not overlap. Quads are not made — a GLB file has triangles only — so
//            「四边面」is written down and nothing else.
//   material  the material asked for is written into the model, with one colour picture, 256 × 256, in
//             which weathering darkens and moss grows where the surface faces up (and high up, or low
//             down, as the zone says). The resolution asked for (2K/4K/8K) is written down, not made.
//   export    glb: the model as it is. ue5, unity, blender: a ZIP package with the model, its picture, a
//             manifest saying what there is, and a README saying how to import it. Nothing an engine
//             loads by itself (a .uasset, a .prefab, a .blend) is made.
//
// A real implementation goes in as another entry of IMPLEMENTATIONS, with the same shape:
//   engines      the engines the export can package for, by the names the route takes
//   materials    the materials the material step knows, by id
//   retopo(input, { signal, report }, { delayMs }) → Promise<{ bytes, mimeType, extension, stats, notes, files? }>
//   material(input, …), export(input, …)
//     input    { bytes: the GLB as it is, and the fields of the route: topology, polyBudget, texRes;
//               material, moss, weathering, zone; engine, name }
//     signal   aborted when the caller cancels the job or the job runs out of time: stop, and throw.
//     report(stage, progress)  tells the job how far it is — retopo: `retopo`, then `uv`; material:
//              `material`, then `texture`; export: `package` — 0 to 100.
//   It is chosen with MODEL3D_STEPS=<name>.
//   A failure is thrown as a ModelError, with a kind as the model behind /api/gen3d uses.
import { createHash } from 'node:crypto';
import { ModelError, wait } from './model3d.mjs';
import { writeGlb } from './glb.mjs';
import { encodePng } from './png.mjs';
import { readMesh, decimate, unwrap, bake, noise } from './mesh.mjs';
import { zip } from './zip.mjs';

// The materials of the workshop's palette, by id: their colour as a picture has it (sRGB, 0..255), how
// rough, and how metallic.
export const MATERIALS = {
  marble: { name: '大理石', color: [226, 222, 212], roughness: 0.32, metallic: 0 },
  granite: { name: '花岗岩', color: [132, 130, 126], roughness: 0.78, metallic: 0 },
  bronze: { name: '氧化青铜', color: [92, 138, 118], roughness: 0.48, metallic: 0.4 },
  moss: { name: '青苔石', color: [122, 150, 108], roughness: 0.82, metallic: 0 },
  ceramic: { name: '青绿釉', color: [150, 176, 158], roughness: 0.18, metallic: 0 },
  sandstone: { name: '砂岩', color: [200, 146, 104], roughness: 0.84, metallic: 0 }
};
const MOSS = [96, 122, 72]; // the colour moss has in the picture
const TOPOLOGIES = ['quad', 'tri'];
const ZONES = ['top', 'all', 'bottom'];
const SIDE = 256; // the side of the picture the stand-in makes, whatever resolution is asked for
const DEFAULT_LOOK = { color: [0.5, 0.48, 0.45], roughness: 0.7, metallic: 0 }; // for a model that says nothing of its material

// sRGB, as a picture has a colour → linear, as glTF wants the colour of a material.
const linear = (value) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const lookOf = (material) => ({ color: (material || DEFAULT_LOOK).color.map((value) => (value > 1 ? linear(value) : value)), roughness: material?.roughness ?? DEFAULT_LOOK.roughness, metallic: material?.metallic ?? DEFAULT_LOOK.metallic });
const count = (mesh) => ({ vertices: mesh.position.length / 3, triangles: mesh.indices.length / 3 });
// The model as the step reads it. A file that is not triangles is the model's fault to tell of, in
// the words of the reader, not a failure of the service.
function read(input) {
  try {
    return readMesh(input.bytes);
  } catch (err) {
    throw new ModelError('model', 'the model could not be read as triangles', err.message);
  }
}

// What a model says of itself after a step: what the steps before wrote, and this one.
const history = (source, step, more) => ({ ...source.history, steps: [...(source.history.steps || []), step], ...more });

async function retopo(input, { signal, report }, { delayMs }) {
  report('retopo', 6);
  await wait(delayMs * 0.15, signal);
  const source = read(input);
  const budget = input.polyBudget > 0 ? input.polyBudget : Infinity;
  const reduced = decimate(source, budget);
  report('retopo', 48);
  await wait(delayMs * 0.25, signal);
  const laid = unwrap(reduced.mesh);
  report('uv', 74);
  await wait(delayMs * 0.35, signal);
  const notes = [];
  if (budget === Infinity) notes.push('no face budget given: the surface was kept as it was');
  else if (reduced.to < reduced.from) notes.push(`reduced from ${reduced.from} to ${reduced.to} triangles, to stay within ${input.polyBudget}`);
  else notes.push(`${reduced.from} triangles: within the budget of ${input.polyBudget}, none reduced`);
  if (input.topology === 'quad') notes.push('quads were asked for and are not made: a GLB file has triangles only, and the stand-in does not retopologize');
  notes.push('texture coordinates were laid out anew, in six planar projections side by side');
  if (source.material?.textured) notes.push('a picture the model had no longer fits the new coordinates, and is dropped');
  if (source.materials > 1) notes.push(`${source.materials} materials were merged into one`);
  const bytes = writeGlb({
    name: 'retopo',
    generator: 'PBRMAX stand-in',
    ...laid,
    material: lookOf(source.material),
    extras: { pbrmax: history(source, 'retopo', { topology: 'tri', asked_topology: input.topology, poly_budget: budget === Infinity ? null : input.polyBudget, tex_res: input.texRes || null, uv: 'atlas' }) }
  });
  report('uv', 94);
  await wait(delayMs * 0.25, signal);
  return {
    bytes,
    mimeType: 'model/gltf-binary',
    extension: 'glb',
    stats: { ...count(laid), before: count(source), cell: reduced.cell, uv: 'atlas', topology: 'tri', asked: { topology: input.topology, poly_budget: budget === Infinity ? null : input.polyBudget, tex_res: input.texRes || null } },
    notes
  };
}

// The colour of a piece of the surface: the material, darkened where it is weathered, and grown over
// with moss where the surface faces up — and high up, or low down, as the zone says. `u` and `v` are
// where the piece lies in the picture; the noise there makes it uneven.
function surface(chosen, { moss, weathering, zone, up, h, u, v }) {
  const grain = noise(u * 48, v * 48) * 0.6 + noise(u * 160, v * 160) * 0.4;
  const worn = 1 - weathering * 0.5 * grain;
  const place = zone === 'top' ? h : zone === 'bottom' ? 1 - h : 1;
  const grows = moss * Math.max(0, Math.min(1, up * 0.7 + place * 0.3)) * (0.45 + 0.55 * noise(u * 23 + 7, v * 23 + 3));
  return [0, 1, 2].map((axis) => Math.round(chosen.color[axis] * worn * (1 - grows) + MOSS[axis] * grows));
}

async function material(input, { signal, report }, { delayMs }) {
  report('material', 8);
  await wait(delayMs * 0.15, signal);
  const source = read(input);
  const chosen = MATERIALS[input.material] || MATERIALS.marble;
  // The picture is this step's own, so the coordinates it is read through are too.
  const laid = unwrap(source);
  const look = { moss: input.moss / 100, weathering: input.weathering / 100, zone: ZONES.includes(input.zone) ? input.zone : 'all' };
  report('material', 52);
  await wait(delayMs * 0.25, signal);
  report('texture', 72);
  const picture = encodePng(SIDE, SIDE, bake(laid, SIDE, SIDE, (place) => surface(chosen, { ...look, ...place })));
  const bytes = writeGlb({
    name: 'material',
    generator: 'PBRMAX stand-in',
    ...laid,
    material: { color: [1, 1, 1], roughness: chosen.roughness, metallic: chosen.metallic },
    albedo: { bytes: picture, mimeType: 'image/png' },
    extras: { pbrmax: history(source, 'material', { material: input.material, moss: input.moss, weathering: input.weathering, zone: look.zone, tex_res: input.texRes || null, texture: [SIDE, SIDE] }) }
  });
  report('texture', 94);
  await wait(delayMs * 0.3, signal);
  const notes = [`${chosen.name}, moss ${input.moss}%, weathering ${input.weathering}%, ${look.zone === 'all' ? 'all over' : `on the ${look.zone}`}`, `the picture is ${SIDE} × ${SIDE}: a stand-in for the ${input.texRes ? input.texRes + ' px' : 'resolution'} asked for`];
  if (input.material && !MATERIALS[input.material]) notes.push(`unknown material "${input.material}": ${chosen.name} was used`);
  if (source.materials > 1) notes.push(`${source.materials} materials were merged into one`);
  return {
    bytes,
    mimeType: 'model/gltf-binary',
    extension: 'glb',
    stats: { ...count(laid), material: Object.keys(MATERIALS).find((id) => MATERIALS[id] === chosen), moss: input.moss, weathering: input.weathering, zone: look.zone, textured: true, texture: [SIDE, SIDE], tex_res: input.texRes || null },
    notes
  };
}

// What a package is called in its file names: the letters, digits, "_" and "-" of its name — no path
// separators, and nothing a engine's importer may not take. A name in another script (中文) has none of
// those: it is called a model, with a tag of its own so that two do not share a name.
function safe(name) {
  const text = String(name || '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  return text || `model_${createHash('sha1').update(String(name || '')).digest('hex').slice(0, 6)}`;
}
const LAYOUT = {
  // Where an engine's importers look, and what to tell the one who imports.
  ue5: { model: (n) => `Content/${n}/SM_${n}.glb`, picture: (n) => `Content/${n}/T_${n}_Albedo.png`, readme: (n) => `Content/${n}/README.txt`, manifest: (n) => `Content/${n}/manifest.json`,
    text: (n) => `UE5 package — a stand-in, not a .uasset yet.\n\nImport Content/${n}/SM_${n}.glb with the glTF importer (Epic's glTF Importer, or Interchange).\nThe colour picture is Content/${n}/T_${n}_Albedo.png; manifest.json says what the model has.\nUnits are meters, Y up (the importer turns it to Z up).` },
  unity: { model: (n) => `Assets/${n}/Model/${n}.glb`, picture: (n) => `Assets/${n}/Textures/T_${n}_Albedo.png`, readme: (n) => `Assets/${n}/README.txt`, manifest: (n) => `Assets/${n}/manifest.json`,
    text: (n) => `Unity package — a stand-in, not a .unitypackage yet.\n\nCopy Assets/${n}/ into the project's Assets folder and import Model/${n}.glb with a glTF importer (UnityGLTF or glTFast).\nThe colour picture is in Textures/. Units are meters, Y up.` },
  blender: { model: (n) => `${n}.glb`, picture: (n) => `textures/T_${n}_Albedo.png`, readme: () => 'README.txt', manifest: () => 'manifest.json',
    text: (n) => `Blender project — a stand-in, not a .blend yet.\n\nFile > Import > glTF 2.0, and choose ${n}.glb. The colour picture travels inside the file; a copy is in textures/.\nUnits are meters, Y up.` }
};

async function exportPackage(input, { signal, report }, { delayMs }) {
  report('package', 10);
  await wait(delayMs * 0.2, signal);
  const name = safe(input.name);
  const engine = input.engine;
  if (engine === 'glb') {
    report('package', 90);
    await wait(delayMs * 0.6, signal);
    return { bytes: input.bytes, mimeType: 'model/gltf-binary', extension: 'glb', stats: { engine, files: 1 }, notes: ['the model as it is: a GLB file, which every engine and the page read'], files: [`${name}.glb`] };
  }
  const layout = LAYOUT[engine];
  if (!layout) throw new ModelError('model', `cannot package for "${engine}"`, `the export step knows ${Object.keys(LAYOUT).join(', ')} and glb`);
  const source = read(input);
  const picture = source.pictures[0];
  const pictureType = (picture?.mimeType || 'image/png').split('/')[1].replace('jpeg', 'jpg');
  const files = [
    { name: layout.model(name), bytes: input.bytes },
    ...(picture ? [{ name: layout.picture(name).replace(/\.png$/, `.${pictureType}`), bytes: picture.bytes }] : []),
    { name: layout.readme(name), bytes: layout.text(name) + '\n' },
    {
      name: layout.manifest(name),
      bytes: `${JSON.stringify({
        format: 'pbrmax.export/1',
        engine,
        made_by: 'PBRMAX generation API',
        stand_in: true,
        model: { file: layout.model(name), format: 'glb', bytes: input.bytes.length, ...count(source), texture_coordinates: true, material: source.history.material || null },
        textures: picture ? [{ file: layout.picture(name).replace(/\.png$/, `.${pictureType}`), kind: 'albedo', mime_type: picture.mimeType }] : [],
        steps: source.history.steps || [],
        units: 'meters',
        up_axis: 'y',
        notes: source.history.topology === 'tri' ? ['triangles only'] : []
      }, null, 2)}\n`
    }
  ];
  const bytes = zip(files);
  report('package', 90);
  await wait(delayMs * 0.6, signal);
  return { bytes, mimeType: 'application/zip', extension: 'zip', stats: { engine, files: files.length, textured: Boolean(picture) }, notes: [`a ZIP package for ${engine.toUpperCase()}, made by the stand-in: nothing an engine loads by itself is in it yet`, ...files.map((file) => file.name)], files: files.map((file) => file.name) };
}

const standin = {
  engines: ['glb', 'ue5', 'unity', 'blender'],
  materials: Object.keys(MATERIALS),
  topologies: TOPOLOGIES,
  zones: ZONES,
  retopo,
  material,
  export: exportPackage
};

const IMPLEMENTATIONS = { standin };
const nonNegativeInt = (value, fallback) => {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : fallback;
};

// The steps the service is configured to use, and how much time each takes at least (so that waiting
// for one, and cancelling it, can be tried as with a model that takes minutes). Throws at start-up when
// the name is not one it has.
//   run(step, input, { signal, report }) → what the step gives back
export function createModelSteps(env = process.env) {
  const name = env.MODEL3D_STEPS || 'standin';
  const steps = IMPLEMENTATIONS[name];
  if (!steps) throw new Error(`unknown MODEL3D_STEPS "${name}": the service finishes models with ${Object.keys(IMPLEMENTATIONS).join(', ')}`);
  const delayMs = nonNegativeInt(env.MODEL3D_STEP_DELAY_MS, 1200);
  return {
    name,
    engines: steps.engines.slice(),
    materials: steps.materials.slice(),
    topologies: steps.topologies.slice(),
    zones: steps.zones.slice(),
    run: (step, input, context) => steps[step](input, context, { delayMs })
  };
}


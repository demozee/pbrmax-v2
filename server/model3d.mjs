// The 3D generation model behind POST /api/gen3d.
//
// WHICH MODEL THIS IS, IS STILL OPEN. What runs now is the placeholder (`placeholder`): a stand-in that
// carves a blocky model out of the silhouettes of the pictures it is given. It is there so that the whole
// road can be tried without a model: the workshop sends its views, the service answers with a job, the
// job ends in a GLB file, and the page shows and downloads that file. It is not a model, and what it
// makes does not look like one.
//
// A real model goes in as another entry of PROVIDERS, with the same shape:
//   formats:  the file extensions it can give, the first being the default
//   generate(input, { signal, report }) → Promise<{ bytes, mimeType, extension, stats, usage }>
//     input    { prompt, tags, pictures, format, quality, polyTarget, seed }
//              pictures: [{ view, mimeType, data }], `data` being the picture as base64. `view` is
//              front, left, right, back, top or bottom for a view Mind Palace named, and null for a
//              picture without a name. `prompt` and `tags` are as on the image routes. quality
//              ('standard' | 'refine'), polyTarget (triangles) and seed are what the workshop's「高精主体」
//              step asks for; 0 or null when nothing was asked.
//     signal   aborted when the caller cancels the job or the job runs out of time: stop, and throw.
//     report(stage, progress)  tells the job how far it is: stage `shape`, then `texture`; 0 to 100.
//     usage    what the model charged, passed on to the caller as it is (null when nothing is known).
//   It is chosen with MODEL3D_PROVIDER=<name>.
//   A failure is thrown as a ModelError, with a kind that says whose it is: `http` (the model's service
//   answered with an error of its own), `network` (it could not be reached), `timeout`, or `model` (it
//   answered, but not with a usable model).
import { createHash } from 'node:crypto';
import { writeGlb } from './glb.mjs';
import { decodePng, looksLikePng } from './png.mjs';

export const VIEWS = ['front', 'left', 'right', 'back', 'top', 'bottom']; // in the order they matter most

export class ModelError extends Error {
  constructor(kind, message, detail) {
    super(message);
    this.kind = kind;
    this.detail = detail;
  }
}

// A pause that ends at once when the signal is aborted.
export function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const stopped = () => reject(new ModelError('caller', 'stopped'));
    if (signal?.aborted) return stopped();
    const stop = () => {
      clearTimeout(timer);
      stopped();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

// ---------------------------------------------------------------------------------------------
// The placeholder
// ---------------------------------------------------------------------------------------------

const GRID = 40; // voxels along each side of the space the model is carved in
const SHEET = 80; // cells along each side of a sampled silhouette
const CUTOUT_BELOW = 0.6; // a picture that covers more of its frame than this is not a cut-out
const MIN_SOLID = 600; // below this many voxels the views disagree, and fewer of them are believed

// How each view looks at the model, the way a camera gets there from the front:
//   left / right   the camera slides to that side of the front picture; the front points to the other edge
//   back           the camera is behind; what lies on the left in front now lies on the right
//   top / bottom   the camera is straight above or below; the front stays at the bottom, resp. the top
// These are the conventions the view prompts of prompt-config.json ask the image model for.
//
// Every picture is read in its own pixels, all at one scale (the largest picture is 2 wide), so that a
// wide picture gives a wide model. The model sits in a box around the origin: +x is the side that lies
// on the LEFT of the front view (the convention of the library's own four-view sets), +y is up, and the
// front of the model faces -z.
const LOOK = {
  front: (sheet, x, y, z) => [0.5 - x * sheet.kw, 0.5 - y * sheet.kh],
  back: (sheet, x, y, z) => [0.5 + x * sheet.kw, 0.5 - y * sheet.kh],
  left: (sheet, x, y, z) => [0.5 - z * sheet.kw, 0.5 - y * sheet.kh],
  right: (sheet, x, y, z) => [0.5 + z * sheet.kw, 0.5 - y * sheet.kh],
  top: (sheet, x, y, z) => [0.5 - x * sheet.kw, 0.5 - z * sheet.kh],
  bottom: (sheet, x, y, z) => [0.5 - x * sheet.kw, 0.5 + z * sheet.kh]
};
// The axes of the box that each view's picture shows, from left to right and from top to bottom: the
// axis, and which way it runs. A picture's left is the +x side in the front view, and its -x side in
// the view from behind.
const PICTURE_AXES = { front: [[0, -1], [1, -1]], back: [[0, 1], [1, -1]], left: [[2, -1], [1, -1]], right: [[2, 1], [1, -1]], top: [[0, -1], [2, -1]], bottom: [[0, -1], [2, 1]] };
// Which views show how far the model reaches along each axis of the box.
const SHOWS = [
  ['front', 'back', 'top', 'bottom'], // x
  ['front', 'back', 'left', 'right'], // y
  ['left', 'right', 'top', 'bottom'] // z
];

const cell = (value) => Math.min(SHEET - 1, Math.max(0, Math.floor(value * SHEET)));

// One picture as the placeholder sees it:
//   { width, height, kw, kh (how far one unit of the box reaches across the picture, as a fraction of
//      its width, resp. its height: the largest picture is 2 units wide),
//     cover: Float32Array (how much of each cell of a SHEET × SHEET grid is opaque, 0..1),
//     covered: how much of the frame is opaque, 0..1, color: [r, g, b] of the opaque pixels, 0..255,
//     cutout: whether the frame shows where the model ends }
export function silhouetteOf(image) {
  const { width, height, data } = image;
  // Cells at the right and the bottom edge hold fewer picture pixels than the others.
  const columns = new Float32Array(SHEET);
  const rows = new Float32Array(SHEET);
  for (let x = 0; x < width; x++) columns[cell((x + 0.5) / width)] += 1;
  for (let y = 0; y < height; y++) rows[cell((y + 0.5) / height)] += 1;
  const cover = new Float32Array(SHEET * SHEET);
  let opaque = 0;
  let red = 0;
  let green = 0;
  let blue = 0;
  for (let y = 0; y < height; y++) {
    const row = cell((y + 0.5) / height);
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (data[at + 3] < 128) continue; // see-through: not part of the model
      cover[row * SHEET + cell((x + 0.5) / width)] += 1;
      opaque += 1;
      red += data[at];
      green += data[at + 1];
      blue += data[at + 2];
    }
  }
  for (let index = 0; index < cover.length; index++) cover[index] = Math.min(1, cover[index] / (rows[Math.floor(index / SHEET)] * columns[index % SHEET]));
  const covered = opaque / (width * height);
  // Read in its own pixels, so that a wide picture gives a wide model: the longer side of the frame
  // spans the same two units in every picture (the views are asked to keep the subject at the same
  // size and place in the frame).
  const largest = Math.max(width, height);
  return {
    width,
    height,
    kw: largest / (2 * width),
    kh: largest / (2 * height),
    cover,
    covered,
    color: opaque ? [red / opaque, green / opaque, blue / opaque] : null,
    // A picture with nothing see-through in it is a photograph of something, not a cut-out of it: its
    // frame does not show where the model ends.
    cutout: covered > 0 && covered < CUTOUT_BELOW
  };
}

// Whether a point of the box lies inside what a view shows of the model.
const inside = (sheet, view, x, y, z) => {
  const [u, v] = LOOK[view](sheet, x, y, z);
  return sheet.cover[cell(v) * SHEET + cell(u)] >= 0.5;
};

// Where a silhouette ends along an axis of the box, in units of the box: [least, greatest].
function extent(sheet, view, axis) {
  // Which way of the picture shows the axis: across, or down; and which way it runs.
  const across = Math.abs(PICTURE_AXES[view][0][0]) === axis;
  const sign = (across ? PICTURE_AXES[view][0] : PICTURE_AXES[view][1])[1];
  const k = across ? sheet.kw : sheet.kh;
  let least = Infinity;
  let greatest = -Infinity;
  for (let row = 0; row < SHEET; row++) {
    for (let column = 0; column < SHEET; column++) {
      if (sheet.cover[row * SHEET + column] < 0.5) continue;
      const value = (sign * (((across ? column : row) + 0.5) / SHEET - 0.5)) / k;
      least = Math.min(least, value);
      greatest = Math.max(greatest, value);
    }
  }
  return least === Infinity ? [-0.5 / k, 0.5 / k] : [least, greatest];
}

// Rounds an axis off where no view shows how far the model reaches along it: as far as a disc would
// reach that is as wide as the model is across, so no further than that.
function rounded(value, across, [least, greatest]) {
  const half = (greatest - least) / 2 || 1;
  return Math.abs(value) <= half * Math.sqrt(Math.max(0, 1 - ((across - (least + greatest) / 2) / half) ** 2));
}

// The voxels of the model: the part of the box that lies inside every silhouette believed.
//   → { solid: Uint8Array (nx × ny × nz), shape: [nx, ny, nz], step: [sx, sy, sz] (voxel size along each axis),
//       half: [hx, hy, hz] (half of the box along each axis), count, believed: [views] }
export function carve(sheets) {
  const believed = VIEWS.filter((view) => sheets[view]);
  // Where the silhouettes end along each axis, for rounding off: the range the first view showing the
  // axis has.
  const within = SHOWS.map((views, axis) => {
    const view = believed.find((name) => views.includes(name));
    return view ? extent(sheets[view], view, axis) : null;
  });
  // How far the box reaches along each axis: as far as the believed views show along it, in units of
  // the box. An axis no view shows gets the reach of the first axis one does, and is rounded off below.
  const reach = SHOWS.map((views, axis) => {
    const shown = believed.filter((view) => views.includes(view));
    if (!shown.length) return null;
    return Math.max(...shown.map((view) => (Math.abs(PICTURE_AXES[view][0][0]) === axis ? 1 / sheets[view].kw : 1 / sheets[view].kh))) / 2;
  });
  const first = reach.find((value) => value !== null);
  const half = reach.map((value) => value ?? first);
  // The same voxel size along every axis; the longest axis gets GRID of them.
  const longest = Math.max(...half);
  const shape = half.map((value) => Math.max(1, Math.ceil((value / longest) * GRID)));
  const step = half.map((value, axis) => (2 * value) / shape[axis]);
  const solid = new Uint8Array(shape[0] * shape[1] * shape[2]);
  let count = 0;
  for (let i = 0; i < shape[0]; i++) {
    const x = -half[0] + (i + 0.5) * step[0];
    for (let j = 0; j < shape[1]; j++) {
      const y = -half[1] + (j + 0.5) * step[1];
      for (let k = 0; k < shape[2]; k++) {
        const z = -half[2] + (k + 0.5) * step[2];
        let here = true;
        for (const view of believed) {
          if (!inside(sheets[view], view, x, y, z)) {
            here = false;
            break;
          }
        }
        // An axis no view shows is rounded off across an axis one does.
        if (here && !reach[0] && !rounded(x, reach[2] ? z : y, within[2] || within[1])) here = false;
        if (here && !reach[1] && !rounded(y, x, within[0])) here = false;
        if (here && !reach[2] && !rounded(z, x, within[0])) here = false;
        if (here) {
          solid[(i * shape[1] + j) * shape[2] + k] = 1;
          count += 1;
        }
      }
    }
  }
  return { solid, shape, step, half, count, believed };
}

// The silhouette of a shape to fall back on when nothing can be carved: a rounded block, a little wider
// or taller with the words of the description, so that two descriptions need not give the same.
function fallbackSheet(prompt = '') {
  const digest = createHash('sha256').update(prompt).digest();
  const wide = 0.62 + (digest[0] / 255) * 0.3; // in a frame that is 2 wide
  const tall = 0.7 + (digest[1] / 255) * 0.24;
  const cover = new Float32Array(SHEET * SHEET);
  for (let row = 0; row < SHEET; row++) {
    const y = ((row + 0.5) / SHEET) * 2 - 1;
    for (let column = 0; column < SHEET; column++) {
      const x = ((column + 0.5) / SHEET) * 2 - 1;
      // A superellipse: a rectangle with softly rounded corners.
      if (Math.abs(x / wide) ** 3.4 + Math.abs(y / tall) ** 3.4 <= 1) cover[row * SHEET + column] = 1;
    }
  }
  return { width: SHEET, height: SHEET, kw: 0.5, kh: 0.5, cover, covered: 0, color: null, cutout: true };
}

// Each face of the surface: which way it looks out, its four corners as offsets into the voxel (counter-
// clockwise as seen from outside, the winding glTF draws), and the view that looks at it.
const FACES = [
  { towards: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], view: 'left', plane: [2, 1] },
  { towards: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], view: 'right', plane: [2, 1] },
  { towards: [0, 1, 0], corners: [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]], view: 'top', plane: [0, 2] },
  { towards: [0, -1, 0], corners: [[1, 0, 1], [0, 0, 1], [0, 0, 0], [1, 0, 0]], view: 'bottom', plane: [0, 2] },
  { towards: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], view: 'back', plane: [0, 1] },
  { towards: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], view: 'front', plane: [0, 1] }
];

// The surface of the carved voxels as a mesh with one vertex per corner of every face:
//   { position, normal, uv, indices }
// The model is centred where the axes meet, and its longest side is 1.
export function meshOf(carved, sheets = {}) {
  const { solid, shape, step, half } = carved;
  const at = (i, j, k) => (i * shape[1] + j) * shape[2] + k;
  const filled = (i, j, k) => i >= 0 && i < shape[0] && j >= 0 && j < shape[1] && k >= 0 && k < shape[2] && solid[at(i, j, k)] === 1;
  const least = [Infinity, Infinity, Infinity];
  const greatest = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < shape[0]; i++) {
    for (let j = 0; j < shape[1]; j++) {
      for (let k = 0; k < shape[2]; k++) {
        if (!solid[at(i, j, k)]) continue;
        [i, j, k].forEach((value, axis) => {
          least[axis] = Math.min(least[axis], value);
          greatest[axis] = Math.max(greatest[axis], value + 1);
        });
      }
    }
  }
  if (least[0] === Infinity) return null;
  const scale = 1 / Math.max(...greatest.map((value, axis) => (value - least[axis]) * step[axis]));
  // Where the middle of the model lies in the box.
  const middle = least.map((value, axis) => -half[axis] + ((value + greatest[axis]) / 2) * step[axis]);
  const position = [];
  const normal = [];
  const uv = [];
  const indices = [];
  for (let i = 0; i < shape[0]; i++) {
    for (let j = 0; j < shape[1]; j++) {
      for (let k = 0; k < shape[2]; k++) {
        if (!solid[at(i, j, k)]) continue;
        for (const face of FACES) {
          const [di, dj, dk] = face.towards;
          if (filled(i + di, j + dj, k + dk)) continue; // another voxel continues the model here
          const first = position.length / 3;
          for (const [ci, cj, ck] of face.corners) {
            // Where the corner of the voxel lies in the box.
            const corner = [-half[0] + (i + ci) * step[0], -half[1] + (j + cj) * step[1], -half[2] + (k + ck) * step[2]];
            // How far the corner is from the middle of the model, so that the model ends up centred.
            corner.forEach((value, axis) => position.push((value - middle[axis]) * scale));
            normal.push(...face.towards);
            // Where the corner shows in the picture that looks at this face; without such a picture,
            // across the face itself.
            const sheet = sheets[face.view];
            const [u, v] = sheet ? LOOK[face.view](sheet, ...corner) : [(corner[face.plane[0]] / (2 * half[face.plane[0]])) + 0.5, 0.5 - corner[face.plane[1]] / (2 * half[face.plane[1]])];
            uv.push(u, v);
          }
          indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
      }
    }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), uv: new Float32Array(uv), indices: new Uint32Array(indices) };
}

// sRGB, as a picture has it → linear, as glTF wants the colour of a material.
const linear = (value) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

// Makes the stand-in model for `input` (see the top of this file): a GLB file, and what is known about it.
export function standIn(input) {
  // What each picture shows. A picture without a name that is a cut-out is taken for the front view.
  const sheets = {};
  const colors = [];
  const notes = [];
  let firstCutout = null;
  let unreadable = 0;
  for (const picture of input.pictures || []) {
    let seen = null;
    // Judged by what the bytes are, not by what they are called.
    const bytes = Buffer.from(picture.data || '', 'base64');
    if (looksLikePng(bytes)) {
      try {
        seen = silhouetteOf(decodePng(bytes));
      } catch {
        seen = null; // a PNG that cannot be read: 16-bit, interlaced, cut short
      }
    }
    if (!seen) {
      unreadable += 1;
      continue;
    }
    if (seen.color) colors.push(seen.color);
    if (!seen.cutout) continue;
    if (picture.view) sheets[picture.view] = seen;
    else firstCutout ||= seen;
  }
  if (!Object.keys(sheets).length && firstCutout) sheets.front = firstCutout;
  if (unreadable) notes.push(`${unreadable} of the pictures could not be read as a cut-out`);
  if (!Object.keys(sheets).length) {
    notes.push('nothing to carve from: a rounded block stands in');
    sheets.front = fallbackSheet(input.prompt || '');
  }

  // The views are believed together. When too little is left of the model they disagree, and the views
  // that matter least are dropped until enough is left.
  const every = Object.keys(sheets);
  let carved = carve(sheets);
  while (carved.count < MIN_SOLID && carved.believed.length > 1) {
    const fewer = {};
    for (const view of carved.believed.slice(0, -1)) fewer[view] = sheets[view];
    carved = carve(fewer);
  }
  if (carved.believed.length !== every.length) notes.push(`the views disagreed: made from ${carved.believed.join(', ')} only`);
  const mesh = meshOf(carved, sheets);
  const side = (axis) => {
    let low = Infinity;
    let high = -Infinity;
    for (let at = axis; at < mesh.position.length; at += 3) {
      low = Math.min(low, mesh.position[at]);
      high = Math.max(high, mesh.position[at]);
    }
    return high - low;
  };
  // The colour of its opaque pixels; a mid grey when no picture could be read.
  const average = colors.length ? [0, 1, 2].map((axis) => colors.reduce((sum, color) => sum + color[axis], 0) / colors.length) : [138, 134, 128];
  const bytes = writeGlb({
    name: 'stand-in',
    generator: 'PBRMAX placeholder',
    position: mesh.position,
    normal: mesh.normal,
    uv: mesh.uv,
    indices: mesh.indices,
    material: { color: average.map(linear), roughness: 0.62, metallic: 0 },
    extras: {
      pbrmax: {
        provider: 'placeholder',
        views: carved.believed,
        prompt: (input.prompt || '').slice(0, 200),
        // What the caller asked the model for beyond the pictures. The placeholder goes by its grid alone:
        // it writes them down, and says so.
        ...(input.quality ? { quality: input.quality } : {}),
        ...(input.polyTarget ? { poly_target: input.polyTarget } : {}),
        ...(input.seed ? { seed: input.seed } : {})
      }
    }
  });
  if (input.polyTarget) notes.push(`poly_target ${input.polyTarget} was asked for; the placeholder made ${mesh.indices.length / 3} triangles by its grid, and does not follow it`);
  return {
    bytes,
    mimeType: 'model/gltf-binary',
    extension: 'glb',
    stats: { vertices: mesh.position.length / 3, triangles: mesh.indices.length / 3, size: [side(0), side(1), side(2)], carved_from: carved.believed, voxels: carved.count },
    notes,
    usage: null
  };
}

const placeholder = {
  formats: ['glb'], // what it gives back, as file extensions; the first is the default
  async generate(input, { signal, report }, { delayMs }) {
    // It takes a moment at each stage, as a model would, so that waiting for it can be tried too.
    report('shape', 4);
    await wait(delayMs * 0.25, signal);
    report('shape', 48);
    await wait(delayMs * 0.25, signal);
    const model = standIn(input);
    report('texture', 74);
    await wait(delayMs * 0.3, signal);
    report('texture', 94);
    await wait(delayMs * 0.2, signal);
    return model;
  }
};

const PROVIDERS = { placeholder };
const nonNegativeInt = (value, fallback) => {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : fallback;
};

// The model the service is configured to use. Throws at start-up when the name is not one it has.
export function createModel3D(env = process.env) {
  const name = env.MODEL3D_PROVIDER || 'placeholder';
  const provider = PROVIDERS[name];
  if (!provider) throw new Error(`unknown MODEL3D_PROVIDER "${name}": the service can make models with ${Object.keys(PROVIDERS).join(', ')}`);
  return {
    name,
    formats: provider.formats.slice(),
    generate: (input, context) => provider.generate(input, context, { delayMs: nonNegativeInt(env.MODEL3D_PLACEHOLDER_DELAY_MS, 3000) })
  };
}

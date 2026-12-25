// A model as the steps that finish it work on one (modelsteps.mjs): one surface, read from a GLB file
// and written back as one. No dependency.
//
// What is read: triangle meshes with their positions, normals, texture coordinates and the colour of
// their material; the pictures kept in the file; nodes placed by translation, rotation, scale or matrix.
// Several meshes and materials are merged into one surface and one material. Not read, as the page's
// own reader leaves them out: animation, skinning, sparse accessors, pictures outside the file, and
// maps other than the colour picture.
import { readGlb } from './glb.mjs';

const COMPONENT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const HIGHEST = { 5121: 255, 5123: 65535, 5122: 32767 }; // what a normalized whole number counts as

// ---------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------

function readAccessor(json, bin, index) {
  const accessor = json.accessors?.[index];
  const view = accessor && json.bufferViews?.[accessor.bufferView];
  if (!accessor || accessor.sparse || !view) return null;
  const Type = COMPONENT[accessor.componentType];
  const width = WIDTH[accessor.type];
  if (!Type || !width) return null;
  const size = Type.BYTES_PER_ELEMENT;
  const stride = (view.byteStride || width * size) / size;
  const base = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const source = new Type(bin.buffer, bin.byteOffset + base, Math.floor((bin.byteLength - base) / size));
  const out = new Float32Array(accessor.count * width);
  const highest = accessor.normalized ? HIGHEST[accessor.componentType] || 0 : 0;
  for (let i = 0; i < out.length; i++) {
    const value = source[Math.floor(i / width) * stride + (i % width)];
    out[i] = highest ? value / highest : value;
  }
  return out;
}

// Column-major 4 × 4, as glTF writes it.
const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function multiply(a, b) {
  const out = new Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = sum;
    }
  }
  return out;
}
function placement(node) {
  if (node.matrix) return node.matrix.slice();
  const t = node.translation || [0, 0, 0];
  const q = node.rotation || [0, 0, 0, 1]; // (x, y, z, w)
  const s = node.scale || [1, 1, 1];
  const x = q[0], y = q[1], z = q[2], w = q[3];
  return [
    (1 - 2 * (y * y + z * z)) * s[0], (2 * (x * y + z * w)) * s[0], (2 * (x * z - y * w)) * s[0], 0,
    (2 * (x * y - z * w)) * s[1], (1 - 2 * (x * x + z * z)) * s[1], (2 * (y * z + x * w)) * s[1], 0,
    (2 * (x * z + y * w)) * s[2], (2 * (y * z - x * w)) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    t[0], t[1], t[2], 1
  ];
}
const third = (m) => [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
function mirrors(m) {
  const [a, b, c, d, e, f, g, h, i] = third(m);
  return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g) < 0;
}
// What turns normals with the model: the 3 × 3, inverted and transposed.
function forNormals(m) {
  const [a, b, c, d, e, f, g, h, i] = third(m);
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (!det) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const k = 1 / det;
  return [(e * i - f * h) * k, (f * g - d * i) * k, (d * h - e * g) * k, (c * h - b * i) * k, (a * i - c * g) * k, (b * g - a * h) * k, (b * f - c * e) * k, (c * d - a * f) * k, (a * e - b * d) * k];
}
const point = (out, at, m, from) => {
  const x = from[at], y = from[at + 1], z = from[at + 2];
  out[at] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[at + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[at + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
};
const direction = (out, at, m, from) => {
  const x = from[at], y = from[at + 1], z = from[at + 2];
  out[at] = m[0] * x + m[3] * y + m[6] * z;
  out[at + 1] = m[1] * x + m[4] * y + m[7] * z;
  out[at + 2] = m[2] * x + m[5] * y + m[8] * z;
};

// The least and the greatest corner on each axis.
export function bounds(position) {
  const least = [Infinity, Infinity, Infinity];
  const greatest = [-Infinity, -Infinity, -Infinity];
  for (let at = 0; at < position.length; at += 3) {
    for (let axis = 0; axis < 3; axis++) {
      least[axis] = Math.min(least[axis], position[at + axis]);
      greatest[axis] = Math.max(greatest[axis], position[at + axis]);
    }
  }
  return { least, greatest, size: greatest.map((value, axis) => value - least[axis]), middle: greatest.map((value, axis) => (value + least[axis]) / 2) };
}

// Normals for a surface that has none: every corner takes the direction of its triangle, added up over
// the triangles it is a corner of.
export function normalsOf(position, indices) {
  const out = new Float32Array(position.length);
  for (let at = 0; at < indices.length; at += 3) {
    const a = indices[at] * 3, b = indices[at + 1] * 3, c = indices[at + 2] * 3;
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (let corner = 0; corner < 3; corner++) {
      out[indices[at + corner] * 3] += nx;
      out[indices[at + corner] * 3 + 1] += ny;
      out[indices[at + corner] * 3 + 2] += nz;
    }
  }
  for (let at = 0; at < out.length; at += 3) {
    const length = Math.hypot(out[at], out[at + 1], out[at + 2]) || 1;
    out[at] /= length;
    out[at + 1] /= length;
    out[at + 2] /= length;
  }
  return out;
}

// readMesh(bytes) → {
//   position: Float32Array (x, y, z per corner), normal: Float32Array, uv: Float32Array (u, v per corner),
//   indices: Uint32Array (three per triangle), hadUv: whether every part had texture coordinates,
//   material: { color: [r, g, b] linear, roughness, metallic, textured } | null — that of the first part,
//   materials: how many materials the parts had, pictures: [{ mimeType, bytes }] kept in the file,
//   history: what earlier steps wrote down about the model (asset.extras.pbrmax)
// }
// Throws an Error whose message says what is wrong with the file.
export function readMesh(bytes) {
  let file;
  try {
    file = readGlb(bytes);
  } catch (err) {
    throw new Error(`not a model this service reads: ${err.message}`);
  }
  const { json, bin } = file;
  if (!json.meshes?.length || !json.accessors) throw new Error('the model has no mesh');
  const parts = [];
  const roots = json.scenes?.length ? json.scenes[json.scene || 0].nodes || [] : Object.keys(json.nodes || {});
  const walk = (index, parent) => {
    const node = json.nodes?.[index];
    if (!node) return;
    const matrix = multiply(parent, placement(node));
    if (node.mesh !== undefined) {
      const turn = forNormals(matrix);
      const flipped = mirrors(matrix);
      for (const primitive of json.meshes[node.mesh].primitives || []) {
        if ((primitive.mode !== undefined && primitive.mode !== 4) || primitive.attributes?.POSITION === undefined) continue; // triangles only
        const position = readAccessor(json, bin, primitive.attributes.POSITION);
        if (!position || position.length % 3) continue; // stored in a way that is not read
        let indices = readAccessor(json, bin, primitive.indices);
        let normal = readAccessor(json, bin, primitive.attributes.NORMAL);
        const uv = readAccessor(json, bin, primitive.attributes.TEXCOORD_0);
        if (position.length % 3 || (normal && normal.length !== position.length) || (uv && uv.length !== (position.length / 3) * 2)) continue;
        for (let at = 0; at < position.length; at += 3) point(position, at, matrix, position);
        if (!indices) {
          indices = new Float32Array(position.length / 3);
          indices.forEach((_, i) => { indices[i] = i; });
        }
        if (flipped) {
          for (let at = 0; at < indices.length; at += 3) {
            const second = indices[at + 1];
            indices[at + 1] = indices[at + 2]; // the other way round, so that the surface faces out again
            indices[at + 2] = second;
          }
        }
        if (!normal) normal = normalsOf(position, indices);
        else for (let at = 0; at < normal.length; at += 3) direction(normal, at, turn, normal);
        parts.push({ position, normal, uv, indices, material: json.materials?.[primitive.material] || null });
      }
    }
    (node.children || []).forEach((child) => walk(child, matrix));
  };
  roots.forEach((index) => walk(index, identity()));
  if (!parts.length) throw new Error('the model has no triangles');
  let vertices = 0;
  let corners = 0;
  for (const part of parts) {
    vertices += part.position.length / 3;
    corners += part.indices.length;
  }
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const uv = new Float32Array(vertices * 2);
  const indices = new Uint32Array(corners);
  let hadUv = true;
  let at = 0;
  let offset = 0;
  parts.forEach((part) => {
    position.set(part.position, offset * 3);
    normal.set(part.normal, offset * 3);
    if (part.uv) uv.set(part.uv, offset * 2);
    else hadUv = false;
    for (let i = 0; i < part.indices.length; i++) indices[at++] = part.indices[i] + offset;
    offset += part.position.length / 3;
  });
  // The material of the first part that has one stands for the whole.
  const first = parts.find((part) => part.material)?.material;
  const pbr = first?.pbrMetallicRoughness || {};
  const pictures = [];
  for (const image of json.images || []) {
    const view = image.bufferView === undefined ? undefined : json.bufferViews?.[image.bufferView];
    if (view) pictures.push({ mimeType: image.mimeType || 'image/png', bytes: Buffer.from(bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength)) });
  }
  return {
    position,
    normal,
    uv,
    indices,
    hadUv,
    material: first ? { color: (pbr.baseColorFactor || [1, 1, 1, 1]).slice(0, 3), roughness: pbr.roughnessFactor ?? 1, metallic: pbr.metallicFactor ?? 1, textured: Boolean(pbr.baseColorTexture) } : null,
    materials: new Set(parts.map((part) => part.material)).size,
    pictures,
    history: json.asset.extras?.pbrmax || {}
  };
}

// ---------------------------------------------------------------------------------------------
// Gathering corners: reducing a surface, and laying out texture coordinates
// ---------------------------------------------------------------------------------------------

// Corners that `keyOf(vertex, tag)` names the same become one corner, in the middle of them (position,
// normal and texture coordinates averaged — or, with `uvOf(vertex, tag)`, where that puts it). A triangle
// whose corners end up together is dropped. `tagOf(a, b, c)` tells the corners of a triangle something
// about their triangle. → { position, normal, uv, indices }
function gather(mesh, { keyOf, uvOf, tagOf }) {
  const groups = new Map(); // key → the corners gathered there
  const indices = [];
  const { position, normal, uv } = mesh;
  const corner = (vertex, tag) => {
    const key = keyOf(vertex, tag);
    let group = groups.get(key);
    if (!group) {
      group = { at: groups.size, count: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, u: 0, v: 0, place: null };
      groups.set(key, group);
    }
    const at = vertex * 3;
    group.count += 1;
    group.x += position[at];
    group.y += position[at + 1];
    group.z += position[at + 2];
    group.nx += normal[at];
    group.ny += normal[at + 1];
    group.nz += normal[at + 2];
    group.u += uv[vertex * 2];
    group.v += uv[vertex * 2 + 1];
    if (uvOf) group.place = uvOf(vertex, tag);
    return group.at;
  };
  for (let at = 0; at < mesh.indices.length; at += 3) {
    const a = mesh.indices[at], b = mesh.indices[at + 1], c = mesh.indices[at + 2];
    const tag = tagOf ? tagOf(a, b, c) : null;
    const first = corner(a, tag), second = corner(b, tag), third = corner(c, tag);
    if (first === second || second === third || first === third) continue; // fallen onto a line or a point
    indices.push(first, second, third);
  }
  const out = {
    position: new Float32Array(groups.size * 3),
    normal: new Float32Array(groups.size * 3),
    uv: new Float32Array(groups.size * 2),
    indices: new Uint32Array(indices)
  };
  for (const group of groups.values()) {
    const at = group.at;
    out.position[at * 3] = group.x / group.count;
    out.position[at * 3 + 1] = group.y / group.count;
    out.position[at * 3 + 2] = group.z / group.count;
    const length = Math.hypot(group.nx, group.ny, group.nz) || 1;
    out.normal[at * 3] = group.nx / length;
    out.normal[at * 3 + 1] = group.ny / length;
    out.normal[at * 3 + 2] = group.nz / length;
    out.uv[at * 2] = group.place ? group.place[0] : group.u / group.count;
    out.uv[at * 2 + 1] = group.place ? group.place[1] : group.v / group.count;
  }
  return out;
}

// Reduces the surface to at most `budget` triangles. Corners that lie in one cell of a grid, and face
// the same way, become one corner in the middle of the cell: a flat surface stays where it is with
// fewer triangles, and an edge stays sharp, since its corners face different ways. The finest grid
// that gets within the budget is found by halving the interval between one that does not and one that
// does. → { mesh, from, to, cell }  (`cell` 0 when nothing was reduced)
export function decimate(mesh, budget) {
  const from = mesh.indices.length / 3;
  if (from <= budget) return { mesh, from, to: from, cell: 0 };
  const { least, size } = bounds(mesh.position);
  const longest = Math.max(...size) || 1;
  const clustered = (cell) => {
    const columns = Math.ceil(longest / cell) + 1;
    return gather(mesh, {
      // The way a corner faces, coarsely: its normal rounded to halves, as a number 0..124.
      keyOf: (vertex) => {
        const at = vertex * 3;
        const column = (axis) => Math.min(columns - 1, Math.max(0, Math.floor((mesh.position[at + axis] - least[axis]) / cell)));
        const facing = (Math.round(mesh.normal[at] * 2) + 2) * 25 + (Math.round(mesh.normal[at + 1] * 2) + 2) * 5 + (Math.round(mesh.normal[at + 2] * 2) + 2);
        return ((column(0) * columns + column(1)) * columns + column(2)) * 125 + facing;
      }
    });
  };
  let fine = longest / 4096; // surely too fine to get there
  let coarse = longest; // surely coarse enough: a handful of cells
  const within = (cell) => clustered(cell).indices.length / 3 <= budget;
  if (!within(fine)) {
    for (let i = 0; i < 12; i++) {
      const middle = (fine + coarse) / 2;
      if (within(middle)) coarse = middle;
      else fine = middle;
    }
  }
  let out = clustered(coarse);
  while (out.indices.length / 3 > budget && coarse < longest * 4) {
    coarse *= 2; // surfaces are not obliged to shrink evenly: make sure of it
    out = clustered(coarse);
  }
  return { mesh: { ...mesh, ...out }, from, to: out.indices.length / 3, cell: coarse };
}

// Which axis a triangle faces most, and which way: [axis, sign].
function facing(mesh, a, b, c) {
  const p = mesh.position;
  const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
  const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
  const cross = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  let axis = 0;
  for (let i = 1; i < 3; i++) if (Math.abs(cross[i]) > Math.abs(cross[axis])) axis = i;
  return [axis, cross[axis] < 0 ? -1 : 1];
}
const SHOWN = [[2, 1], [0, 2], [0, 1]]; // for a face looked at along an axis: across the picture, and down it
const ATLAS_W = 1 / 3; // three columns, one per axis
const ATLAS_H = 1 / 2; // two rows: faces looking the positive way, and the negative

// Texture coordinates for a surface, laid out so that nothing overlaps: every triangle is projected
// along the axis it faces most, and the six projections each have a rectangle of a 3 × 2 atlas, where
// the projection is fitted in at one scale. Corners are split where the triangles around them are
// projected into different rectangles, as an unwrap splits them at seams. What it does not do, as a
// real unwrap would, is to tell apart two surfaces that lie behind each other in a projection.
// → { position, normal, uv, indices }
export function unwrap(mesh) {
  const { size, middle } = bounds(mesh.position);
  const quantum = (Math.max(...size) || 1) / 1e5;
  const scale = [0, 1, 2].map((axis) => {
    const [across, down] = SHOWN[axis];
    return Math.min(ATLAS_W / (size[across] || 1), ATLAS_H / (size[down] || 1)) * 0.94;
  });
  return gather(mesh, {
    tagOf: (a, b, c) => {
      const [axis, sign] = facing(mesh, a, b, c);
      return axis * 2 + (sign < 0 ? 1 : 0);
    },
    keyOf: (vertex, cell) => {
      const at = vertex * 3;
      return `${Math.round(mesh.position[at] / quantum)},${Math.round(mesh.position[at + 1] / quantum)},${Math.round(mesh.position[at + 2] / quantum)}|${cell}`;
    },
    uvOf: (vertex, cell) => {
      const axis = Math.floor(cell / 2);
      const [across, down] = SHOWN[axis];
      return [
        axis * ATLAS_W + ATLAS_W / 2 + (mesh.position[vertex * 3 + across] - middle[across]) * scale[axis],
        (cell % 2) * ATLAS_H + ATLAS_H / 2 - (mesh.position[vertex * 3 + down] - middle[down]) * scale[axis]
      ];
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Baking
// ---------------------------------------------------------------------------------------------

// Even noise, 0..1, that changes smoothly from place to place and repeats nowhere in particular.
function hash(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
export function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = smooth(x - ix), fy = smooth(y - iy);
  const low = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx;
  const high = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
  return low * (1 - fy) + high * fy;
}

// A colour picture of the surface, width × height RGBA (what encodePng takes): every triangle is drawn
// where its texture coordinates put it, and each texel is coloured by `shade({ up, h, u, v })` — how
// much the surface faces up there (−1..1), how high it is (0 at the bottom, 1 at the top), and where
// the texel lies in the picture. A texel no triangle covers gets `shade` of a vertical surface in the
// middle of the model, so that a seam samples something like its neighbours.
export function bake(mesh, width, height, shade) {
  const { position, normal, uv, indices } = mesh;
  const { least, size } = bounds(position);
  const height_ = size[1] || 1;
  const pixels = new Uint8Array(width * height * 4);
  const put = (texel, value) => {
    pixels[texel * 4] = Math.max(0, Math.min(255, value[0]));
    pixels[texel * 4 + 1] = Math.max(0, Math.min(255, value[1]));
    pixels[texel * 4 + 2] = Math.max(0, Math.min(255, value[2]));
    pixels[texel * 4 + 3] = 255;
  };
  const plain = shade({ up: 0, h: 0.5, u: 0.5, v: 0.5 });
  for (let texel = 0; texel < width * height; texel++) put(texel, plain);
  const at = (corner) => [
    uv[corner * 2] * width - 0.5, // the middle of texel (i, j) lies at (i, j) here
    uv[corner * 2 + 1] * height - 0.5,
    normal[corner * 3 + 1],
    (position[corner * 3 + 1] - least[1]) / height_
  ];
  const clampI = (value) => Math.max(0, Math.min(width - 1, Math.round(value)));
  const clampJ = (value) => Math.max(0, Math.min(height - 1, Math.round(value)));
  for (let i = 0; i < indices.length; i += 3) {
    const a = at(indices[i]), b = at(indices[i + 1]), c = at(indices[i + 2]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    const inside = (x, y) => [
      ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / area,
      ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / area
    ];
    const colour = (texel, w0, w1) => {
      const w2 = 1 - w0 - w1;
      put(texel, shade({ up: w0 * a[2] + w1 * b[2] + w2 * c[2], h: w0 * a[3] + w1 * b[3] + w2 * c[3], u: ((texel % width) + 0.5) / width, v: (Math.floor(texel / width) + 0.5) / height }));
    };
    const from = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
    const until = Math.min(width - 1, Math.floor(Math.max(a[0], b[0], c[0])));
    const down = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1])));
    const up = Math.min(height - 1, Math.floor(Math.max(a[1], b[1], c[1])));
    if (until < from || up < down || !area) {
      // Smaller than a texel, or edge-on to the picture: the one texel it lies in, as a whole.
      const texel = clampJ((a[1] + b[1] + c[1]) / 3) * width + clampI((a[0] + b[0] + c[0]) / 3);
      colour(texel, 1 / 3, 1 / 3);
      continue;
    }
    for (let j = down; j <= up; j++) {
      for (let i = from; i <= until; i++) {
        const [w0, w1] = inside(i, j);
        if (w0 < -0.02 || w1 < -0.02 || 1 - w0 - w1 < -0.02) continue;
        colour(j * width + i, w0, w1);
      }
    }
  }
  return pixels;
}

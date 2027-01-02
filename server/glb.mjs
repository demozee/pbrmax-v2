// Writes a mesh as a GLB file (binary glTF 2.0), with no dependency. Used by the placeholder behind
// the 3D route to hand over its stand-in model in the format every engine and the page's viewer read.
//
// One mesh, one material, triangles with positions, normals and texture coordinates, and — with
// `albedo` — one colour picture in the file that the material shows. The file is the usual two chunks:
// the glTF JSON, then the binary buffer that its accessors point into.
const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;
const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;
const TRIANGLES = 4;

const aligned = (length) => Math.ceil(length / 4) * 4;

function view(type, bytes) {
  return { type, bytes: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength) };
}

// writeGlb(mesh) → Buffer
//   mesh: {
//     name,
//     position: Float32Array (x, y, z per vertex), normal: Float32Array, uv: Float32Array (u, v per vertex),
//     indices: Uint16Array | Uint32Array (three per triangle),
//     material: { color: [r, g, b] linear 0..1, roughness, metallic },
//     albedo: { bytes: Buffer, mimeType } — a picture the material shows instead of its colour, kept in the file,
//     generator, extras
//   }
export function writeGlb(mesh) {
  const vertexCount = mesh.position.length / 3;
  if (mesh.normal.length !== vertexCount * 3) throw new Error('a normal is needed for every vertex');
  if (mesh.uv.length !== vertexCount * 2) throw new Error('a texture coordinate is needed for every vertex');
  if (mesh.indices.length % 3 !== 0) throw new Error('indices come in threes: one per corner of a triangle');
  const largest = mesh.indices.reduce((max, index) => (index > max ? index : max), 0);
  if (largest >= vertexCount) throw new Error('an index points past the last vertex');
  const indexType = vertexCount > 65535 ? UNSIGNED_INT : UNSIGNED_SHORT;
  const indices = indexType === UNSIGNED_INT ? new Uint32Array(mesh.indices) : new Uint16Array(mesh.indices);

  const parts = [view(FLOAT, mesh.position), view(FLOAT, mesh.normal), view(FLOAT, mesh.uv), view(indexType, indices)];
  const bufferViews = [];
  const accessors = [];
  let offset = 0;
  parts.forEach((part, index) => {
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: part.bytes.length, target: index === 3 ? ELEMENT_ARRAY_BUFFER : ARRAY_BUFFER });
    const isIndex = index === 3;
    const accessor = { bufferView: index, byteOffset: 0, componentType: part.type, count: isIndex ? indices.length : vertexCount, type: isIndex ? 'SCALAR' : index === 2 ? 'VEC2' : 'VEC3' };
    if (index === 0) {
      // Required for POSITION: the least and the greatest value on each axis.
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (let at = 0; at < mesh.position.length; at += 3) {
        for (let axis = 0; axis < 3; axis++) {
          min[axis] = Math.min(min[axis], mesh.position[at + axis]);
          max[axis] = Math.max(max[axis], mesh.position[at + axis]);
        }
      }
      accessor.min = min;
      accessor.max = max;
    }
    accessors.push(accessor);
    offset += aligned(part.bytes.length);
  });
  // The picture, after the accessors' data: an image of the file, which no accessor points into.
  const picture = mesh.albedo && mesh.albedo.bytes;
  if (picture) {
    if (!/^image\/(png|jpeg|webp)$/.test(mesh.albedo.mimeType || '')) throw new Error('an albedo picture is PNG, JPEG or WebP');
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: picture.length });
    parts.push(view(0, picture));
    offset += aligned(picture.length);
  }

  const { color = [1, 1, 1], roughness = 0.6, metallic = 0 } = mesh.material || {};
  const json = {
    asset: { version: '2.0', generator: mesh.generator || 'PBRMAX' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: mesh.name || 'model' }],
    meshes: [
      {
        name: mesh.name || 'model',
        primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0, mode: TRIANGLES }]
      }
    ],
    materials: [
      {
        name: 'surface',
        pbrMetallicRoughness: { baseColorFactor: [color[0], color[1], color[2], 1], metallicFactor: metallic, roughnessFactor: roughness }
      }
    ],
    buffers: [{ byteLength: offset }],
    bufferViews,
    accessors
  };
  if (picture) {
    json.images = [{ bufferView: bufferViews.length - 1, mimeType: mesh.albedo.mimeType }];
    json.textures = [{ sampler: 0, source: 0 }];
    json.samplers = [{ wrapS: 33071, wrapT: 33071 }]; // clamp to the edge: an atlas is not to be repeated
    json.materials[0].pbrMetallicRoughness.baseColorTexture = { index: 0 };
  }
  if (mesh.extras) json.asset.extras = mesh.extras;

  const text = Buffer.from(JSON.stringify(json), 'utf8');
  const padding = aligned(text.length) - text.length;
  const binLength = parts.reduce((sum, part) => sum + aligned(part.bytes.length), 0);
  const total = 12 + 8 + aligned(text.length) + 8 + binLength;
  const file = Buffer.alloc(total);
  file.writeUInt32LE(0x46546c67, 0); // "glTF"
  file.writeUInt32LE(2, 4);
  file.writeUInt32LE(total, 8);
  file.writeUInt32LE(aligned(text.length), 12);
  file.write('JSON', 16, 'latin1');
  text.copy(file, 20);
  file.fill(0x20, 20 + text.length, 20 + text.length + padding);
  let at = 20 + aligned(text.length);
  file.writeUInt32LE(binLength, at);
  at += 4;
  file.write('BIN\0', at, 'latin1');
  at += 4;
  for (const part of parts) {
    part.bytes.copy(file, at);
    at += aligned(part.bytes.length); // the padding stays zero
  }
  return file;
}

// readGlb(bytes) → { json, bin }: the two chunks of a GLB file. For tests and for looking at a file.
export function readGlb(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (buffer.length < 20 || buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB file');
  if (buffer.readUInt32LE(4) !== 2) throw new Error(`GLB version ${buffer.readUInt32LE(4)}: only 2 is read`);
  const chunks = {};
  let at = 12;
  while (at + 8 <= buffer.length) {
    const length = buffer.readUInt32LE(at);
    const type = buffer.toString('latin1', at + 4, at + 8);
    chunks[type] = buffer.subarray(at + 8, at + 8 + length);
    at += 8 + length;
  }
  if (!chunks.JSON) throw new Error('GLB has no JSON chunk');
  return { json: JSON.parse(chunks.JSON.toString('utf8')), bin: chunks['BIN\0'] ?? Buffer.alloc(0) };
}

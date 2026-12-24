/* PBRMAX model reader: turns a GLB file (binary glTF 2.0) into what the shared WebGL viewer can draw
   (PBRMAX_VIEWER.mountModel). The workshop shows the 3D model the generation API answers with, and
   nothing is loaded from elsewhere for it.

   What is read: triangle meshes, their positions, normals, texture coordinates and materials' colour
   and albedo texture (one embedded in the file, or a data URL); nodes placed by translation, rotation,
   scale or matrix. Not read: animation, skinning, sparse accessors, textures outside the file (such a
   part is drawn in the colour of its material), and other texture maps (roughness, normal, occlusion). */
(function () {
  if (window.PBRMAX_MODEL) return;

  var COMPONENT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  var WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  // The model's longest side is scaled to this, so that it fills most of the viewer's camera without
  // being cut off. The camera stands a little above and looks slightly down: the corner of a block that
  // comes nearest is drawn lowest, and at 1.9 it fell below the edge of the picture.
  var LONGEST_SIDE = 1.6;
  var CHUNK = 65535; // vertices per part at most: the viewer draws with 16-bit indices
  var HIGHEST = { 5121: 255, 5123: 65535 }; // what a normalized whole number counts as
  var cache = {}; // url → promise of the model

  function fail(message) {
    throw new Error('模型读不出来：' + message);
  }

  // The two chunks of a GLB file: the glTF JSON, and the binary buffer its accessors point into.
  function splitGlb(bytes) {
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 20 || view.getUint32(0, true) !== 0x46546c67) fail('不是 GLB 文件');
    var version = view.getUint32(4, true);
    if (version !== 2) fail('只支持 glTF 2.0 的模型，这个是版本 ' + version);
    var json = null;
    var bin = new Uint8Array(0);
    var at = 12;
    while (at + 8 <= bytes.length) {
      var length = view.getUint32(at, true);
      var type = view.getUint32(at + 4, true);
      var start = at + 8;
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder('utf-8').decode(bytes.subarray(start, start + length)));
      else if (type === 0x004e4942) bin = bytes.subarray(start, start + length);
      at = start + length;
    }
    if (!json) fail('文件里没有模型的描述');
    return { json: json, bin: bin };
  }

  // One accessor as plain numbers: `count` × `width` floats, whatever the file's numbers are stored as.
  function readAccessor(model, index) {
    var accessor = model.json.accessors[index];
    if (!accessor || accessor.bufferView === undefined || accessor.sparse) fail('模型的数据不全');
    var view = model.json.bufferViews[accessor.bufferView];
    var Type = COMPONENT[accessor.componentType];
    var width = WIDTH[accessor.type];
    if (!Type || !width || !view) fail('数字的格式读不了');
    var size = Type.BYTES_PER_ELEMENT;
    var stride = (view.byteStride || width * size) / size;
    var base = (view.byteOffset || 0) + (accessor.byteOffset || 0);
    var source = new Type(model.bin.buffer, model.bin.byteOffset + base, Math.floor((model.bin.byteLength - base) / size));
    var out = new Float32Array(accessor.count * width);
    var highest = accessor.normalized ? HIGHEST[accessor.componentType] || 0 : 0;
    for (var i = 0; i < accessor.count; i++) {
      for (var c = 0; c < width; c++) {
        var value = source[i * stride + c];
        out[i * width + c] = highest ? value / highest : value;
      }
    }
    return out;
  }

  // Column-major 4 × 4, as glTF and WebGL write it.
  function identity() {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
  function multiply(a, b) {
    // a × b: what b does happens first.
    var out = new Array(16);
    for (var column = 0; column < 4; column++) {
      for (var row = 0; row < 4; row++) {
        var sum = 0;
        for (var k = 0; k < 4; k++) sum += a[k * 4 + row] * b[column * 4 + k];
        out[column * 4 + row] = sum;
      }
    }
    return out;
  }
  function placement(node) {
    if (node.matrix) return node.matrix.slice();
    var t = node.translation || [0, 0, 0];
    var q = node.rotation || [0, 0, 0, 1]; // (x, y, z, w)
    var s = node.scale || [1, 1, 1];
    var x = q[0], y = q[1], z = q[2], w = q[3];
    return [
      (1 - 2 * (y * y + z * z)) * s[0], (2 * (x * y + z * w)) * s[0], (2 * (x * z - y * w)) * s[0], 0,
      (2 * (x * y - z * w)) * s[1], (1 - 2 * (x * x + z * z)) * s[1], (2 * (y * z + x * w)) * s[1], 0,
      (2 * (x * z + y * w)) * s[2], (2 * (y * z - x * w)) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
      t[0], t[1], t[2], 1
    ];
  }
  // Whether a placement mirrors: a mirrored surface keeps facing out only with its corners gone round
  // the other way.
  function mirrors(m) {
    var a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g) < 0;
  }
  // The upper left 3 × 3 of a 4 × 4, inverted and transposed: what turns normals with the model.
  function forNormals(m) {
    var a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
    var det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    if (!det) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    var k = 1 / det;
    return [
      (e * i - f * h) * k, (f * g - d * i) * k, (d * h - e * g) * k,
      (c * h - b * i) * k, (a * i - c * g) * k, (b * g - a * h) * k,
      (b * f - c * e) * k, (c * d - a * f) * k, (a * e - b * d) * k
    ];
  }
  function place(out, matrix, from) {
    for (var at = 0; at < out.length; at += 3) {
      var x = from[at], y = from[at + 1], z = from[at + 2];
      out[at] = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
      out[at + 1] = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
      out[at + 2] = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
    }
    return out;
  }
  function turn(out, normals, from) {
    for (var at = 0; at < out.length; at += 3) {
      var x = from[at], y = from[at + 1], z = from[at + 2];
      var nx = normals[0] * x + normals[3] * y + normals[6] * z;
      var ny = normals[1] * x + normals[4] * y + normals[7] * z;
      var nz = normals[2] * x + normals[5] * y + normals[8] * z;
      var length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      out[at] = nx / length;
      out[at + 1] = ny / length;
      out[at + 2] = nz / length;
    }
    return out;
  }
  // Normals for a surface that has none: every corner takes the direction of its triangle, added up over
  // the triangles it is a corner of.
  function normalsOf(position, indices) {
    var out = new Float32Array(position.length);
    for (var at = 0; at < indices.length; at += 3) {
      var a = indices[at] * 3, b = indices[at + 1] * 3, c = indices[at + 2] * 3;
      var ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
      var vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (var corner = 0; corner < 3; corner++) {
        var at3 = indices[at + corner] * 3;
        out[at3] += nx;
        out[at3 + 1] += ny;
        out[at3 + 2] += nz;
      }
    }
    return turn(out, [1, 0, 0, 0, 1, 0, 0, 0, 1], out);
  }
  // A tangent for every corner: across the surface, at right angles to its normal. (The viewer's shader
  // wants one; with no normal map drawn, any such vector gives the same lighting.)
  function tangentsOf(normal) {
    var out = new Float32Array(normal.length);
    for (var at = 0; at < normal.length; at += 3) {
      // normal × (0, 1, 0); where the normal is straight up or down, normal × (1, 0, 0).
      var upright = Math.abs(normal[at + 1]) > 0.99;
      var tx = upright ? 0 : normal[at + 2];
      var ty = upright ? normal[at + 2] : 0;
      var tz = upright ? -normal[at + 1] : -normal[at];
      var length = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      out[at] = tx / length;
      out[at + 1] = ty / length;
      out[at + 2] = tz / length;
    }
    return out;
  }
  function sequential(count) {
    var out = new Float32Array(count);
    for (var i = 0; i < count; i++) out[i] = i;
    return out;
  }

  // The bytes of an image the file carries: in the buffer, or as a data URL. One address per image.
  var imageAddresses = {};
  function imageOf(model, index) {
    var image = model.json.images && model.json.images[index];
    if (!image) return null;
    var key = index + '@' + model.id;
    if (Object.prototype.hasOwnProperty.call(imageAddresses, key)) return imageAddresses[key];
    var bytes = null;
    var mime = image.mimeType || 'image/png';
    if (image.bufferView !== undefined) {
      var view = model.json.bufferViews[image.bufferView];
      bytes = model.bin.slice(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
    } else if (/^data:[^,]*;base64,/i.test(image.uri || '')) {
      mime = image.uri.slice(5, image.uri.indexOf(';')) || mime;
      bytes = Uint8Array.from(atob(image.uri.slice(image.uri.indexOf(',') + 1)), function (ch) { return ch.charCodeAt(0); });
    } else {
      imageAddresses[key] = null; // a file of its own, outside the model: not fetched
      return null;
    }
    imageAddresses[key] = URL.createObjectURL(new Blob([bytes], { type: mime }));
    return imageAddresses[key];
  }
  // Linear, as glTF has a material's colour → what the viewer's shader takes (it converts back itself).
  function srgb(value) {
    var c = Math.min(1, Math.max(0, value || 0));
    if (c === 0 || c === 1) return c;
    return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  }

  // Every part of the model, in the file's own size and place:
  //   { position, normal, tan, uv, indices, color, rough, albedo, textured }
  function partsOf(bytes, id) {
    var model = { id: id };
    try {
      var file = splitGlb(bytes);
      model.json = file.json;
      model.bin = file.bin;
    } catch (err) {
      fail(String(err.message).replace(/^模型读不出来：/, '')); // said once
    }
    var json = model.json;
    if (!json.meshes || !json.meshes.length) fail('模型里没有网格');
    var parts = [];

    // The nodes of the scene the file names first, each with everything it carries below it.
    var roots = (json.scenes && json.scenes.length ? json.scenes[json.scene || 0].nodes : null) || Object.keys(json.nodes || {});
    function walk(index, parent) {
      var node = json.nodes[index];
      if (!node) return;
      var matrix = multiply(parent, placement(node));
      if (node.mesh !== undefined) {
        var normals = forNormals(matrix);
        var flipped = mirrors(matrix);
        (json.meshes[node.mesh].primitives || []).forEach(function (primitive) {
          if ((primitive.mode !== undefined && primitive.mode !== 4) || !primitive.attributes || primitive.attributes.POSITION === undefined) return; // triangles only
          var attributes = primitive.attributes;
          var position = readAccessor(model, attributes.POSITION);
          var uv = attributes.TEXCOORD_0 === undefined ? null : readAccessor(model, attributes.TEXCOORD_0);
          var indices = primitive.indices === undefined ? null : readAccessor(model, primitive.indices);
          var normal = attributes.NORMAL === undefined ? null : readAccessor(model, attributes.NORMAL);
          place(position, matrix, position.slice());
          if (!indices) indices = sequential(position.length / 3);
          if (flipped) {
            for (var at = 0; at < indices.length; at += 3) {
              var second = indices[at + 1];
              indices[at + 1] = indices[at + 2];
              indices[at + 2] = second;
            }
          }
          normal = normal ? turn(normal, normals, normal.slice()) : normalsOf(position, indices);
          // A part is drawn in the colour of its material, or in its albedo picture when it has one.
          var material = (json.materials && json.materials[primitive.material]) || {};
          var pbr = material.pbrMetallicRoughness || {};
          var factor = pbr.baseColorFactor || [1, 1, 1, 1];
          var textured = Boolean(pbr.baseColorTexture && json.textures && json.textures[pbr.baseColorTexture.index]);
          parts.push({
            position: position,
            normal: normal,
            tan: tangentsOf(normal),
            uv: uv,
            indices: indices,
            color: [srgb(factor[0]), srgb(factor[1]), srgb(factor[2])],
            rough: Math.min(1, Math.max(0.05, pbr.roughnessFactor === undefined ? 0.7 : pbr.roughnessFactor)),
            textured: textured,
            albedo: textured ? imageOf(model, json.textures[pbr.baseColorTexture.index].source) : null
          });
        });
      }
      (node.children || []).forEach(function (child) { walk(child, matrix); });
    }
    roots.forEach(function (index) { walk(index, identity()); });
    if (!parts.length) fail('模型里没有面');
    return parts;
  }

  // Centres the model where the axes meet, and scales its longest side to a known size.
  function fit(parts) {
    var low = [Infinity, Infinity, Infinity];
    var high = [-Infinity, -Infinity, -Infinity];
    parts.forEach(function (part) {
      for (var at = 0; at < part.position.length; at += 3) {
        for (var axis = 0; axis < 3; axis++) {
          low[axis] = Math.min(low[axis], part.position[at + axis]);
          high[axis] = Math.max(high[axis], part.position[at + axis]);
        }
      }
    });
    var middle = low.map(function (value, axis) { return (value + high[axis]) / 2; });
    var scale = LONGEST_SIDE / Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2], 1e-6);
    parts.forEach(function (part) {
      for (var at = 0; at < part.position.length; at += 3) {
        for (var axis = 0; axis < 3; axis++) part.position[at + axis] = (part.position[at + axis] - middle[axis]) * scale;
      }
    });
  }

  // Cuts a part where the viewer's 16-bit indices would end. A triangle is never cut in two.
  function cut(part) {
    var out = [];
    var position = [], normal = [], tan = [], uv = [], indices = [];
    var seen = new Map(); // vertex of the part → vertex of the piece
    var flush = function () {
      if (!indices.length) return;
      out.push({
        position: new Float32Array(position), normal: new Float32Array(normal), tan: new Float32Array(tan),
        uv: new Float32Array(uv), indices: new Uint16Array(indices),
        color: part.color, rough: part.rough, textured: part.textured, albedo: part.albedo
      });
      position = []; normal = []; tan = []; uv = []; indices = [];
      seen = new Map();
    };
    var corner = function (vertex) {
      var known = seen.get(vertex);
      if (known !== undefined) return known;
      var at = position.length / 3;
      position.push(part.position[vertex * 3], part.position[vertex * 3 + 1], part.position[vertex * 3 + 2]);
      normal.push(part.normal[vertex * 3], part.normal[vertex * 3 + 1], part.normal[vertex * 3 + 2]);
      tan.push(part.tan[vertex * 3], part.tan[vertex * 3 + 1], part.tan[vertex * 3 + 2]);
      uv.push(part.uv ? part.uv[vertex * 2] : 0, part.uv ? part.uv[vertex * 2 + 1] : 0);
      seen.set(vertex, at);
      return at;
    };
    for (var at = 0; at < part.indices.length; at += 3) {
      if (position.length / 3 + 3 > CHUNK) flush();
      indices.push(corner(part.indices[at]), corner(part.indices[at + 1]), corner(part.indices[at + 2]));
    }
    flush();
    return out;
  }

  // load(url) → Promise<{ url, parts, stats }>  (the same promise for the same address)
  //   parts: what PBRMAX_VIEWER.mountModel draws.
  //   stats: { vertices, triangles, parts, textured }
  function load(url) {
    if (cache[url]) return cache[url];
    cache[url] = fetch(url)
      .then(function (response) {
        if (!response.ok) fail('取不到模型文件（HTTP ' + response.status + '）');
        return response.arrayBuffer();
      })
      .then(function (buffer) {
        var whole = partsOf(new Uint8Array(buffer), url);
        fit(whole);
        var parts = [];
        whole.forEach(function (part) { parts.push.apply(parts, cut(part)); });
        var stats = { vertices: 0, triangles: 0, parts: parts.length, textured: parts.filter(function (part) { return part.textured; }).length };
        parts.forEach(function (part) {
          stats.vertices += part.position.length / 3;
          stats.triangles += part.indices.length / 3;
        });
        return { url: url, parts: parts, stats: stats };
      })
      .catch(function (err) {
        delete cache[url]; // a failure is not kept: asking again asks for the file again
        throw err;
      });
    return cache[url];
  }

  window.PBRMAX_MODEL = { load: load };
})();

import * as THREE from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

const cache = new Map();

/**
 * Loads a real local .glb file and segments its triangle geometry into N clean,
 * non-shared-vertex 3D parts so each part can be independently colored, hidden,
 * soloed, scaled, and smoothly exploded apart in 3D space without stretched seams.
 */
export async function loadGlbSegmentedMesh(url, opts = {}) {
  const partCount = Math.max(1, Math.min(6, Number(opts.partCount) || 4));
  const cuts = Array.isArray(opts.cuts) && opts.cuts.length === partCount - 1 ? opts.cuts : null;
  const cacheKey = `${url}|${partCount}|${cuts ? cuts.join(',') : 'auto'}`;
  if (!url.startsWith('blob:') && cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }

  const gltf = await new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });

  const root = gltf.scene;
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const targetSpan = 1.76;
  const scale = targetSpan / maxDim;
  const floorY = -0.94;
  const offX = -center.x * scale;
  const offY = floorY - box.min.y * scale;
  const offZ = -center.z * scale;
  const totalH = Math.max(0.01, size.y * scale);

  // Build exact world-Y cut planes so split seams are razor-sharp (zero jagged edges)
  const cutYs = [];
  if (partCount > 1) {
    for (let c = 0; c < partCount - 1; c++) {
      const r = cuts ? cuts[c] : (c + 1) / partCount;
      cutYs.push(floorY + r * totalH);
    }
  }

  function lerpV(a, b, t) {
    const nx = a.nx + (b.nx - a.nx) * t;
    const ny = a.ny + (b.ny - a.ny) * t;
    const nz = a.nz + (b.nz - a.nz) * t;
    const nl = Math.hypot(nx, ny, nz) || 1;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
      nx: nx / nl, ny: ny / nl, nz: nz / nl,
      u: a.u + (b.u - a.u) * t,
      v: a.v + (b.v - a.v) * t
    };
  }

  function splitTriByPlaneY(tri, cutY) {
    const d0 = tri[0].y - cutY, d1 = tri[1].y - cutY, d2 = tri[2].y - cutY;
    const eps = 1e-5;
    if ((d0 <= eps && d1 <= eps && d2 <= eps) || (d0 >= -eps && d1 >= -eps && d2 >= -eps)) {
      return [tri];
    }
    const above = [], below = [];
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3];
      const da = a.y - cutY, db = b.y - cutY;
      if (da >= 0) above.push(a); else below.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
        const t = da / (da - db);
        const mid = lerpV(a, b, t);
        above.push(mid);
        below.push(mid);
      }
    }
    const out = [];
    for (let i = 1; i + 1 < above.length; i++) out.push([above[0], above[i], above[i + 1]]);
    for (let i = 1; i + 1 < below.length; i++) out.push([below[0], below[i], below[i + 1]]);
    return out;
  }

  // Collect all triangles in normalized world space and clip cleanly across cut planes
  const rawTris = [];
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const nA = new THREE.Vector3(), nB = new THREE.Vector3(), nC = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  const normMat = new THREE.Matrix3();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const g = obj.geometry;
    const posAttr = g.attributes.position;
    if (!posAttr) return;
    if (!g.attributes.normal) g.computeVertexNormals();
    const normAttr = g.attributes.normal;
    const uvAttr = g.attributes.uv;
    const idxAttr = g.index;
    const mat = obj.matrixWorld;
    normMat.getNormalMatrix(mat);

    const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
    for (let t = 0; t < triCount; t++) {
      const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
      const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(posAttr, i0).applyMatrix4(mat);
      vB.fromBufferAttribute(posAttr, i1).applyMatrix4(mat);
      vC.fromBufferAttribute(posAttr, i2).applyMatrix4(mat);

      vA.set(vA.x * scale + offX, vA.y * scale + offY, vA.z * scale + offZ);
      vB.set(vB.x * scale + offX, vB.y * scale + offY, vB.z * scale + offZ);
      vC.set(vC.x * scale + offX, vC.y * scale + offY, vC.z * scale + offZ);

      if (normAttr) {
        nA.fromBufferAttribute(normAttr, i0).applyMatrix3(normMat).normalize();
        nB.fromBufferAttribute(normAttr, i1).applyMatrix3(normMat).normalize();
        nC.fromBufferAttribute(normAttr, i2).applyMatrix3(normMat).normalize();
      } else {
        e1.subVectors(vB, vA);
        e2.subVectors(vC, vA);
        fn.crossVectors(e1, e2).normalize();
        nA.copy(fn); nB.copy(fn); nC.copy(fn);
      }

      const u0 = uvAttr ? uvAttr.getX(i0) : (vA.x * 0.5 + 0.5);
      const v0 = uvAttr ? uvAttr.getY(i0) : (vA.y * 0.5 + 0.5);
      const u1 = uvAttr ? uvAttr.getX(i1) : (vB.x * 0.5 + 0.5);
      const v1 = uvAttr ? uvAttr.getY(i1) : (vB.y * 0.5 + 0.5);
      const u2 = uvAttr ? uvAttr.getX(i2) : (vC.x * 0.5 + 0.5);
      const v2 = uvAttr ? uvAttr.getY(i2) : (vC.y * 0.5 + 0.5);

      let pieces = [[
        { x: vA.x, y: vA.y, z: vA.z, nx: nA.x, ny: nA.y, nz: nA.z, u: u0, v: v0 },
        { x: vB.x, y: vB.y, z: vB.z, nx: nB.x, ny: nB.y, nz: nB.z, u: u1, v: v1 },
        { x: vC.x, y: vC.y, z: vC.z, nx: nC.x, ny: nC.y, nz: nC.z, u: u2, v: v2 }
      ]];
      for (let c = 0; c < cutYs.length; c++) {
        const next = [];
        const cyPlane = cutYs[c];
        for (let k = 0; k < pieces.length; k++) {
          const split = splitTriByPlaneY(pieces[k], cyPlane);
          for (let s = 0; s < split.length; s++) next.push(split[s]);
        }
        pieces = next;
      }

      for (let k = 0; k < pieces.length; k++) {
        const p0 = pieces[k][0], p1 = pieces[k][1], p2 = pieces[k][2];
        const cy = (p0.y + p1.y + p2.y) / 3;
        let pIdx = partCount - 1;
        for (let c = 0; c < cutYs.length; c++) {
          if (cy < cutYs[c]) { pIdx = c; break; }
        }
        rawTris.push({
          ax: p0.x, ay: p0.y, az: p0.z, bx: p1.x, by: p1.y, bz: p1.z, cx: p2.x, cy: p2.y, cz: p2.z,
          nax: p0.nx, nay: p0.ny, naz: p0.nz, nbx: p1.nx, nby: p1.ny, nbz: p1.nz, ncx: p2.nx, ncy: p2.ny, ncz: p2.nz,
          u0: p0.u, v0: p0.v, u1: p1.u, v1: p1.v, u2: p2.u, v2: p2.v,
          pIdx
        });
      }
    }
  });

  // Pack cleanly with dedicated vertices per part so 3D explode separates parts cleanly with zero stretching
  const nTris = rawTris.length;
  const nVerts = nTris * 3;
  const pos = new Float32Array(nVerts * 3);
  const norm = new Float32Array(nVerts * 3);
  const uv = new Float32Array(nVerts * 2);
  const tan = new Float32Array(nVerts * 3);
  const part = new Float32Array(nVerts);
  const idx = nVerts > 65535 ? new Uint32Array(nVerts) : new Uint16Array(nVerts);

  const partTriCounts = new Array(partCount).fill(0);
  const partYMin = new Array(partCount).fill(Infinity);
  const partYMax = new Array(partCount).fill(-Infinity);

  for (let t = 0; t < nTris; t++) {
    const tr = rawTris[t];
    partTriCounts[tr.pIdx]++;
    const minY = Math.min(tr.ay, tr.by, tr.cy);
    const maxY = Math.max(tr.ay, tr.by, tr.cy);
    if (minY < partYMin[tr.pIdx]) partYMin[tr.pIdx] = minY;
    if (maxY > partYMax[tr.pIdx]) partYMax[tr.pIdx] = maxY;

    const baseV = t * 3;
    const pOff = baseV * 3;
    pos[pOff] = tr.ax; pos[pOff + 1] = tr.ay; pos[pOff + 2] = tr.az;
    pos[pOff + 3] = tr.bx; pos[pOff + 4] = tr.by; pos[pOff + 5] = tr.bz;
    pos[pOff + 6] = tr.cx; pos[pOff + 7] = tr.cy; pos[pOff + 8] = tr.cz;

    norm[pOff] = tr.nax; norm[pOff + 1] = tr.nay; norm[pOff + 2] = tr.naz;
    norm[pOff + 3] = tr.nbx; norm[pOff + 4] = tr.nby; norm[pOff + 5] = tr.nbz;
    norm[pOff + 6] = tr.ncx; norm[pOff + 7] = tr.ncy; norm[pOff + 8] = tr.ncz;

    const uOff = baseV * 2;
    uv[uOff] = tr.u0; uv[uOff + 1] = tr.v0;
    uv[uOff + 2] = tr.u1; uv[uOff + 3] = tr.v1;
    uv[uOff + 4] = tr.u2; uv[uOff + 5] = tr.v2;

    // Approximate tangent along edge AB
    let tx = tr.bx - tr.ax, ty = tr.by - tr.ay, tz = tr.bz - tr.az;
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    tan[pOff] = tx; tan[pOff + 1] = ty; tan[pOff + 2] = tz;
    tan[pOff + 3] = tx; tan[pOff + 4] = ty; tan[pOff + 5] = tz;
    tan[pOff + 6] = tx; tan[pOff + 7] = ty; tan[pOff + 8] = tz;

    part[baseV] = tr.pIdx;
    part[baseV + 1] = tr.pIdx;
    part[baseV + 2] = tr.pIdx;

    idx[baseV] = baseV;
    idx[baseV + 1] = baseV + 1;
    idx[baseV + 2] = baseV + 2;
  }

  const result = {
    pos, norm, uv, tan, part, idx,
    triCount: nTris,
    partMeta: partTriCounts.map((tc, i) => ({
      index: i,
      tris: tc,
      centerY: isFinite(partYMin[i]) ? (partYMin[i] + partYMax[i]) * 0.5 : 0
    }))
  };

  if (!url.startsWith('blob:')) cache.set(cacheKey, result);
  return result;
}

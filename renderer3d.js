/**
 * PBRMAX Real-time WebGL 3D PBR Viewport (Zero external dependencies)
 * Supports procedural 3D morphing between Asset A & B geometries,
 * PBR material blending, HDRI presets, floor grid, wireframe, and
 * Albedo / Roughness / Normal / AO channel inspection.
 */
(function (global) {
  'use strict';

  const VS_MODEL = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec2 aUv;
    attribute float aAo;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying float vAo;

    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(mat3(uModel) * aNorm);
      vUv = aUv;
      vAo = aAo;
      gl_Position = uProj * uView * wp;
    }
  `;

  const FS_MODEL = `
    precision highp float;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying float vAo;

    uniform vec3 uCamPos;
    uniform int uChannel;   // 0=pbr, 1=albedo, 2=roughness, 3=normal, 4=ao
    uniform int uHdri;      // 0=studio, 1=outdoor, 2=night
    uniform int uWirePass;

    // Blended material uniforms
    uniform vec3 uColorA;
    uniform vec3 uAccentA;
    uniform vec3 uColorB;
    uniform vec3 uAccentB;
    uniform float uRoughA;
    uniform float uRoughB;
    uniform float uMossA;
    uniform float uMossB;
    uniform float uTexWeight; // 0..1 (amount of B texture)

    float hash(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }

    float noise(vec3 x) {
      vec3 i = floor(x);
      vec3 f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
            mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
            mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
        f.z
      );
    }

    float fbm(vec3 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.05 + vec3(13.1, 7.7, 3.3);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      if (uWirePass == 1) {
        gl_FragColor = vec4(0.78, 0.84, 0.95, 0.42);
        return;
      }

      vec3 p = vWorldPos * 2.6;
      float n1 = fbm(p);
      float n2 = fbm(p * 3.1 + vec3(4.2));
      float veins = smoothstep(0.46, 0.58, abs(sin(p.x * 3.5 + n1 * 5.0)));

      // Blend material properties
      vec3 baseA = mix(uColorA, uAccentA, veins * 0.55 + n2 * 0.25);
      vec3 baseB = mix(uColorB, uAccentB, smoothstep(0.35, 0.72, n1) * 0.65 + n2 * 0.2);

      // Moss / organic weathering mask on upward-facing crevices
      float upMask = smoothstep(0.15, 0.85, vNormal.y) * smoothstep(0.38, 0.68, n1);
      float mossAmt = mix(uMossA, uMossB, uTexWeight);
      vec3 mossCol = vec3(0.19, 0.28, 0.16) * (0.75 + 0.5 * n2);

      vec3 albedo = mix(baseA, baseB, uTexWeight);
      albedo = mix(albedo, mossCol, clamp(upMask * mossAmt * 1.15, 0.0, 0.88));

      // Micro-roughness
      float baseRough = mix(uRoughA, uRoughB, uTexWeight);
      float roughness = clamp(baseRough + (n2 - 0.5) * 0.28 + upMask * mossAmt * 0.25, 0.08, 0.96);

      // Perturbed normal (procedural bump)
      float eps = 0.04;
      float hC = fbm(p * 2.2);
      float hX = fbm((p + vec3(eps, 0.0, 0.0)) * 2.2);
      float hY = fbm((p + vec3(0.0, eps, 0.0)) * 2.2);
      float hZ = fbm((p + vec3(0.0, 0.0, eps)) * 2.2);
      vec3 grad = vec3(hX - hC, hY - hC, hZ - hC) / eps;
      vec3 N = normalize(vNormal - grad * (0.18 + roughness * 0.16));

      // AO combining geometry cavity + micro noise
      float ao = clamp(vAo * (0.78 + 0.28 * n1), 0.18, 1.0);

      // Channel views
      if (uChannel == 1) {
        gl_FragColor = vec4(albedo, 1.0);
        return;
      }
      if (uChannel == 2) {
        gl_FragColor = vec4(vec3(roughness), 1.0);
        return;
      }
      if (uChannel == 3) {
        gl_FragColor = vec4(N * 0.5 + 0.5, 1.0);
        return;
      }
      if (uChannel == 4) {
        gl_FragColor = vec4(vec3(ao), 1.0);
        return;
      }

      // Full PBR-inspired shading
      vec3 V = normalize(uCamPos - vWorldPos);

      vec3 keyDir, keyCol, fillDir, fillCol, ambSky, ambGround;
      if (uHdri == 0) {
        // Studio
        keyDir = normalize(vec3(2.2, 3.0, 2.4));
        keyCol = vec3(1.18, 1.12, 1.02);
        fillDir = normalize(vec3(-2.5, 1.0, -1.2));
        fillCol = vec3(0.38, 0.45, 0.58);
        ambSky = vec3(0.24, 0.24, 0.26);
        ambGround = vec3(0.09, 0.08, 0.08);
      } else if (uHdri == 1) {
        // Outdoor
        keyDir = normalize(vec3(3.0, 3.8, 1.5));
        keyCol = vec3(1.28, 1.22, 1.08);
        fillDir = normalize(vec3(-1.5, 2.0, -2.0));
        fillCol = vec3(0.45, 0.58, 0.78);
        ambSky = vec3(0.32, 0.39, 0.48);
        ambGround = vec3(0.14, 0.12, 0.10);
      } else {
        // Night
        keyDir = normalize(vec3(-1.6, 2.6, 2.0));
        keyCol = vec3(0.62, 0.74, 0.98);
        fillDir = normalize(vec3(2.2, 0.6, -1.6));
        fillCol = vec3(0.55, 0.42, 0.26);
        ambSky = vec3(0.11, 0.14, 0.22);
        ambGround = vec3(0.04, 0.04, 0.05);
      }

      // Diffuse
      float diff1 = max(dot(N, keyDir), 0.0);
      float diff2 = max(dot(N, fillDir), 0.0);

      // Specular (GGX-like exponent from roughness)
      float shininess = mix(140.0, 8.0, roughness * roughness);
      vec3 H1 = normalize(keyDir + V);
      vec3 H2 = normalize(fillDir + V);
      float spec1 = pow(max(dot(N, H1), 0.0), shininess) * mix(0.65, 0.06, roughness);
      float spec2 = pow(max(dot(N, H2), 0.0), shininess * 0.6) * mix(0.35, 0.04, roughness);

      // Fresnel rim
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6) * mix(0.42, 0.12, roughness);

      // Hemisphere ambient
      vec3 hemi = mix(ambGround, ambSky, N.y * 0.5 + 0.5);

      vec3 col = albedo * (hemi * ao + keyCol * diff1 + fillCol * diff2);
      col += keyCol * spec1 + fillCol * spec2;
      col += mix(ambSky, keyCol, 0.4) * fresnel * ao;

      // Filmic tone mapping + gamma
      col = col / (col + vec3(0.85));
      col = pow(max(col, 0.0), vec3(1.0 / 2.15));

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const VS_GRID = `
    attribute vec3 aPos;
    uniform mat4 uProj;
    uniform mat4 uView;
    varying vec3 vPos;
    void main() {
      vPos = aPos;
      gl_Position = uProj * uView * vec4(aPos, 1.0);
    }
  `;

  const FS_GRID = `
    precision mediump float;
    varying vec3 vPos;
    void main() {
      float d = length(vPos.xz);
      float alpha = smoothstep(4.6, 1.2, d) * 0.26;
      gl_FragColor = vec4(0.85, 0.87, 0.92, alpha);
    }
  `;

  // Minimal Mat4 helpers
  function mat4Perspective(fovy, aspect, near, far) {
    const f = 1.0 / Math.tan(fovy / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, (2 * far * near) * nf, 0
    ]);
  }

  function mat4LookAt(eye, center, up) {
    let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ]);
  }

  function mat4Identity() {
    return new Float32Array([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1
    ]);
  }

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader error:', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('Program error:', gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  /**
   * Procedural 3D architectural / natural stone shape functions
   * Each shape maps (u, v) in [0..1] to a displaced 3D point.
   */
  function evalShape(shapeType, u, v) {
    const theta = u * Math.PI * 2;
    const phi = v * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // Default rock sphere
    let x = sinP * cosT;
    let y = cosP;
    let z = sinP * sinT;
    let ao = 0.85;

    if (shapeType === 'column') {
      // Classical fluted architectural column base + plinth
      const h = (1 - v) * 2.1 - 1.05; // -1.05..1.05
      let r = 0.62;
      if (h < -0.68) {
        // Stepped square-ish plinth
        const sq = 1.0 / Math.max(Math.abs(cosT), Math.abs(sinT), 0.72);
        r = 0.72 * Math.min(sq, 1.24);
        ao = 0.72;
      } else if (h < -0.45) {
        // Torus molding
        const t = (h + 0.68) / 0.23;
        r = 0.76 + Math.sin(t * Math.PI) * 0.14;
        ao = 0.78 + Math.sin(t * Math.PI) * 0.15;
      } else if (h > 0.72) {
        // Capital flare
        const t = (h - 0.72) / 0.33;
        r = 0.60 + t * t * 0.26;
      } else {
        // Fluted shaft (12 flutes)
        const flute = Math.sin(theta * 12.0);
        r = 0.60 - 0.045 * (0.5 + 0.5 * flute);
        ao = 0.82 - 0.18 * (0.5 + 0.5 * flute);
      }
      // Close caps smoothly
      const cap = Math.sin(phi);
      const capScale = Math.min(1.0, cap * 4.2);
      x = r * capScale * cosT;
      z = r * capScale * sinT;
      y = h;
    } else if (shapeType === 'stoneBlock') {
      // Weathered carved ashlar / stone brick monolith
      const sq = 1.0 / Math.pow(Math.pow(Math.abs(cosT), 4.0) + Math.pow(Math.abs(sinT), 4.0), 0.25);
      const yClamp = Math.tanh(cosP * 2.2) * 0.92;
      const r = 0.78 * sq * Math.pow(sinP, 0.35);
      const chisel = Math.sin(theta * 6.0 + yClamp * 5.0) * 0.035 + Math.cos(yClamp * 11.0) * 0.02;
      x = (r + chisel) * cosT;
      z = (r + chisel) * sinT;
      y = yClamp;
      ao = 0.84 - Math.abs(chisel) * 3.0;
    } else if (shapeType === 'boulder') {
      // Natural organic weathered boulder
      const d1 = Math.sin(theta * 3.0 + phi * 2.0) * 0.13;
      const d2 = Math.cos(theta * 5.0 - phi * 4.0) * 0.07;
      const d3 = Math.sin(theta * 9.0 + phi * 7.0) * 0.03;
      const r = 0.92 + d1 + d2 + d3;
      x = r * sinP * cosT * 1.12;
      y = r * cosP * 0.82;
      z = r * sinP * sinT * 1.04;
      ao = 0.78 + (d1 + d2) * 0.8;
    } else if (shapeType === 'basalt') {
      // Hexagonal columnar basalt cluster
      const hex = 1.0 / Math.cos(((theta % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6);
      const h = (1 - v) * 2.0 - 1.0;
      const tier = Math.floor((theta + Math.PI) / (Math.PI / 3));
      const hOffset = ((tier % 3) - 1) * 0.12;
      const capScale = Math.min(1.0, sinP * 4.5);
      const r = 0.66 * Math.min(hex, 1.18) * capScale;
      x = r * cosT;
      z = r * sinT;
      y = h * 0.95 + hOffset * Math.min(1.0, Math.abs(h));
      ao = 0.80 - (hex - 1.0) * 0.5;
    } else if (shapeType === 'archRelief') {
      // Carved architectural relief / keystone
      const h = (1 - v) * 1.95 - 0.975;
      const taper = 0.68 + (h + 1.0) * 0.14;
      const relief = Math.cos(theta * 4.0) * Math.sin(phi * 5.0) * 0.075;
      const sq = 1.0 / Math.pow(Math.pow(Math.abs(cosT), 3.2) + Math.pow(Math.abs(sinT), 3.2), 0.31);
      const capScale = Math.min(1.0, sinP * 4.0);
      const r = (taper * sq + relief) * capScale;
      x = r * cosT * 0.92;
      z = r * sinT * 0.78;
      y = h;
      ao = 0.80 + relief * 1.6;
    }

    return [x, y, z, Math.max(0.35, Math.min(1.0, ao))];
  }

  class PBRViewport3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = canvas.getContext('webgl', { antialias: true, alpha: true });
      this.yaw = 0.55;
      this.pitch = 0.28;
      this.dist = 3.6;
      this.autoRotate = true;
      this.dragging = false;
      this.lastX = 0;
      this.lastY = 0;

      this.channel = 0; // 0=pbr, 1=albedo, 2=roughness, 3=normal, 4=ao
      this.hdri = 0;    // 0=studio, 1=outdoor, 2=night
      this.showGrid = true;
      this.wireframe = false;

      // Current blended asset state
      this.state = {
        shapeA: 'column',
        shapeB: 'stoneBlock',
        geoWeight: 0.65,   // 0..1 (amount of A vs B -> B factor = 1 - geoWeight)
        texWeight: 0.65,   // 0..1 (amount of B texture)
        colorA: [0.84, 0.81, 0.76],
        accentA: [0.58, 0.56, 0.54],
        roughA: 0.36,
        mossA: 0.05,
        colorB: [0.42, 0.44, 0.40],
        accentB: [0.24, 0.27, 0.23],
        roughB: 0.82,
        mossB: 0.78
      };

      if (this.gl) {
        this._initGL();
        this._bindEvents();
        this.rebuildMesh();
        this._loop();
      }
    }

    _initGL() {
      const gl = this.gl;
      this.progModel = createProgram(gl, VS_MODEL, FS_MODEL);
      this.progGrid = createProgram(gl, VS_GRID, FS_GRID);

      this.bufPos = gl.createBuffer();
      this.bufNorm = gl.createBuffer();
      this.bufUv = gl.createBuffer();
      this.bufAo = gl.createBuffer();
      this.bufIdx = gl.createBuffer();
      this.bufWireIdx = gl.createBuffer();

      // Build static floor grid
      const gridVerts = [];
      const N = 12;
      const step = 0.45;
      const y = -1.12;
      for (let i = -N; i <= N; i++) {
        gridVerts.push(i * step, y, -N * step, i * step, y, N * step);
        gridVerts.push(-N * step, y, i * step, N * step, y, i * step);
      }
      this.gridCount = gridVerts.length / 3;
      this.bufGrid = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufGrid);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gridVerts), gl.STATIC_DRAW);

      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }

    _bindEvents() {
      const c = this.canvas;
      c.addEventListener('pointerdown', (e) => {
        this.dragging = true;
        this.autoRotate = false;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        c.setPointerCapture(e.pointerId);
      });
      c.addEventListener('pointermove', (e) => {
        if (!this.dragging) return;
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.yaw += dx * 0.008;
        this.pitch = Math.max(-1.15, Math.min(1.15, this.pitch + dy * 0.008));
      });
      const stopDrag = () => { this.dragging = false; };
      c.addEventListener('pointerup', stopDrag);
      c.addEventListener('pointercancel', stopDrag);

      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.dist = Math.max(2.1, Math.min(6.2, this.dist + e.deltaY * 0.0025));
      }, { passive: false });

      c.addEventListener('dblclick', () => {
        this.yaw = 0.55;
        this.pitch = 0.28;
        this.dist = 3.6;
        this.autoRotate = true;
      });
    }

    updateRecipe(recipe) {
      Object.assign(this.state, recipe);
      this.rebuildMesh();
    }

    setChannel(name) {
      const map = { pbr: 0, albedo: 1, roughness: 2, normal: 3, ao: 4 };
      this.channel = map[name] ?? 0;
    }

    setHdri(name) {
      const map = { studio: 0, outdoor: 1, night: 2 };
      this.hdri = map[name] ?? 0;
    }

    rebuildMesh() {
      if (!this.gl) return;
      const segU = 56;
      const segV = 42;
      const vertCount = (segU + 1) * (segV + 1);
      const pos = new Float32Array(vertCount * 3);
      const norm = new Float32Array(vertCount * 3);
      const uv = new Float32Array(vertCount * 2);
      const aoArr = new Float32Array(vertCount);

      // Blend factor: geoWeight is weight of Asset A (0..1)
      const wA = this.state.geoWeight;
      const wB = 1.0 - wA;

      let ptr = 0;
      let uvPtr = 0;
      for (let iv = 0; iv <= segV; iv++) {
        const v = iv / segV;
        for (let iu = 0; iu <= segU; iu++) {
          const u = iu / segU;
          const pA = evalShape(this.state.shapeA, u, v);
          const pB = evalShape(this.state.shapeB, u, v);
          pos[ptr] = pA[0] * wA + pB[0] * wB;
          pos[ptr + 1] = pA[1] * wA + pB[1] * wB;
          pos[ptr + 2] = pA[2] * wA + pB[2] * wB;
          aoArr[iv * (segU + 1) + iu] = pA[3] * wA + pB[3] * wB;
          uv[uvPtr] = u;
          uv[uvPtr + 1] = v;
          ptr += 3;
          uvPtr += 2;
        }
      }

      // Triangles + wireframe indices
      const indices = [];
      const wireIdx = [];
      const row = segU + 1;
      for (let iv = 0; iv < segV; iv++) {
        for (let iu = 0; iu < segU; iu++) {
          const a = iv * row + iu;
          const b = a + 1;
          const c = a + row;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
          if (iu % 2 === 0 && iv % 2 === 0) {
            wireIdx.push(a, b, a, c);
          }
        }
      }

      // Compute smooth vertex normals
      for (let i = 0; i < indices.length; i += 3) {
        const i0 = indices[i] * 3;
        const i1 = indices[i + 1] * 3;
        const i2 = indices[i + 2] * 3;
        const ax = pos[i1] - pos[i0], ay = pos[i1 + 1] - pos[i0 + 1], az = pos[i1 + 2] - pos[i0 + 2];
        const bx = pos[i2] - pos[i0], by = pos[i2 + 1] - pos[i0 + 1], bz = pos[i2 + 2] - pos[i0 + 2];
        const nx = ay * bz - az * by;
        const ny = az * bx - ax * bz;
        const nz = ax * by - ay * bx;
        norm[i0] += nx; norm[i0 + 1] += ny; norm[i0 + 2] += nz;
        norm[i1] += nx; norm[i1 + 1] += ny; norm[i1 + 2] += nz;
        norm[i2] += nx; norm[i2 + 1] += ny; norm[i2 + 2] += nz;
      }
      for (let i = 0; i < norm.length; i += 3) {
        const l = Math.hypot(norm[i], norm[i + 1], norm[i + 2]) || 1;
        norm[i] /= l; norm[i + 1] /= l; norm[i + 2] /= l;
      }

      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufPos);
      gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufNorm);
      gl.bufferData(gl.ARRAY_BUFFER, norm, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufUv);
      gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufAo);
      gl.bufferData(gl.ARRAY_BUFFER, aoArr, gl.DYNAMIC_DRAW);

      this.indexCount = indices.length;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bufIdx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

      this.wireCount = wireIdx.length;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bufWireIdx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(wireIdx), gl.STATIC_DRAW);
    }

    _resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    _render() {
      const gl = this.gl;
      if (!gl) return;
      this._resize();
      if (this.canvas.width === 0 || this.canvas.height === 0) return;

      if (this.autoRotate) {
        this.yaw += 0.0045;
      }

      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const aspect = this.canvas.width / this.canvas.height;
      const proj = mat4Perspective(Math.PI / 4.2, aspect, 0.1, 40.0);
      const eye = [
        Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist,
        Math.sin(this.pitch) * this.dist + 0.15,
        Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist
      ];
      const view = mat4LookAt(eye, [0, -0.05, 0], [0, 1, 0]);
      const model = mat4Identity();

      // 1. Floor Grid
      if (this.showGrid) {
        gl.useProgram(this.progGrid);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.progGrid, 'uProj'), false, proj);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.progGrid, 'uView'), false, view);
        const loc = gl.getAttribLocation(this.progGrid, 'aPos');
        gl.bindBuffer(gl.ARRAY_BUFFER, this.bufGrid);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, this.gridCount);
      }

      // 2. Model
      gl.useProgram(this.progModel);
      const p = this.progModel;
      gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uProj'), false, proj);
      gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uView'), false, view);
      gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uModel'), false, model);
      gl.uniform3fv(gl.getUniformLocation(p, 'uCamPos'), eye);
      gl.uniform1i(gl.getUniformLocation(p, 'uChannel'), this.channel);
      gl.uniform1i(gl.getUniformLocation(p, 'uHdri'), this.hdri);
      gl.uniform3fv(gl.getUniformLocation(p, 'uColorA'), this.state.colorA);
      gl.uniform3fv(gl.getUniformLocation(p, 'uAccentA'), this.state.accentA);
      gl.uniform3fv(gl.getUniformLocation(p, 'uColorB'), this.state.colorB);
      gl.uniform3fv(gl.getUniformLocation(p, 'uAccentB'), this.state.accentB);
      gl.uniform1f(gl.getUniformLocation(p, 'uRoughA'), this.state.roughA);
      gl.uniform1f(gl.getUniformLocation(p, 'uRoughB'), this.state.roughB);
      gl.uniform1f(gl.getUniformLocation(p, 'uMossA'), this.state.mossA);
      gl.uniform1f(gl.getUniformLocation(p, 'uMossB'), this.state.mossB);
      gl.uniform1f(gl.getUniformLocation(p, 'uTexWeight'), this.state.texWeight);

      const bindAttr = (name, buf, size) => {
        const loc = gl.getAttribLocation(p, name);
        if (loc >= 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        }
      };
      bindAttr('aPos', this.bufPos, 3);
      bindAttr('aNorm', this.bufNorm, 3);
      bindAttr('aUv', this.bufUv, 2);
      bindAttr('aAo', this.bufAo, 1);

      gl.uniform1i(gl.getUniformLocation(p, 'uWirePass'), 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bufIdx);
      gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);

      if (this.wireframe) {
        gl.uniform1i(gl.getUniformLocation(p, 'uWirePass'), 1);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bufWireIdx);
        gl.drawElements(gl.LINES, this.wireCount, gl.UNSIGNED_SHORT, 0);
      }
    }

    _loop() {
      this._render();
      requestAnimationFrame(() => this._loop());
    }
  }

  global.PBRViewport3D = PBRViewport3D;
})(window);

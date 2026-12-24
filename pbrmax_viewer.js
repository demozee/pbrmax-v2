/* PBRMAX Reusable WebGL PBR Viewer (WP-30)
   Supports real scanned meshes + tinted procedural fallback, HDRI studio lighting,
   6 channel modes, wireframe, 5-second grow-into-3D animation, side-by-side scan compare,
   and a single shared offscreen WebGL context for zero-overhead card hover rotation. */
(function () {
  if (window.PBRMAX_VIEWER) return;

  var meshJsonCache = {};

  function fetchMeshJson(url) {
    if (!meshJsonCache[url]) {
      meshJsonCache[url] = fetch(url).then(function (r) { return r.json(); });
    }
    return meshJsonCache[url];
  }

  var VS = [
    'attribute vec3 aPos;',
    'attribute vec3 aNorm;',
    'attribute vec2 aUv;',
    'attribute vec3 aTan;',
    'uniform mat4 uProj, uView, uModel;',
    'uniform int uWireBias;',
    'varying vec3 vWorldPos, vNormal, vTan;',
    'varying vec2 vUv;',
    'varying float vScreenX, vLocalY;',
    'void main(){',
    '  vLocalY = aPos.y;',
    '  vec4 wp = uModel * vec4(aPos, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  mat3 nm = mat3(uModel);',
    '  vNormal = normalize(nm * aNorm);',
    '  vTan = normalize(nm * aTan);',
    '  vUv = aUv;',
    '  vec4 clip = uProj * uView * wp;',
    '  if(uWireBias==1) clip.z -= 0.0012 * clip.w;',
    '  vScreenX = clip.x / clip.w * 0.5 + 0.5;',
    '  gl_Position = clip;',
    '}'
  ].join('\n');

  var FS = [
    'precision highp float;',
    'varying vec3 vWorldPos, vNormal, vTan;',
    'varying vec2 vUv;',
    'varying float vScreenX, vLocalY;',
    'uniform vec3 uCamPos, uTint;',
    'uniform float uHasTex, uRoughOverride, uPaintY, uSplitX;',
    'uniform int uInspect, uWirePass, uClayPass, uClipSide;',
    'uniform sampler2D uAlbedo, uNormal, uRough, uAo;',
    'void main(){',
    '  if(uClipSide==1 && vScreenX > uSplitX) discard;',
    '  if(uClipSide==2 && vScreenX < uSplitX) discard;',
    '  if(uWirePass==1){ gl_FragColor=vec4(0.91,0.76,0.48,0.46); return; }',
    '  vec3 N0 = normalize(vNormal);',
    '  vec3 albSrgb = uHasTex > 0.5 ? texture2D(uAlbedo, vUv).rgb * uTint : uTint;',
    '  vec3 mapN = uHasTex > 0.5 ? texture2D(uNormal, vUv).rgb : vec3(0.5, 0.5, 1.0);',
    '  float rough = uRoughOverride > 0.0 ? uRoughOverride : (uHasTex > 0.5 ? clamp(texture2D(uRough, vUv).r, 0.08, 0.96) : 0.68);',
    '  float ao = uHasTex > 0.5 ? clamp(texture2D(uAo, vUv).r, 0.2, 1.0) : 0.9;',
    '  vec3 T = normalize(vTan - N0 * dot(vTan, N0));',
    '  vec3 B = cross(N0, T);',
    '  vec3 tsN = mapN * 2.0 - 1.0;',
    '  vec3 N = uHasTex > 0.5 ? normalize(T * tsN.x + B * tsN.y + N0 * tsN.z) : N0;',
    '  // Clay / Paint-sweep stage',
    '  bool isClay = (uClayPass == 1) || (uPaintY < 1.9 && vLocalY > uPaintY);',
    '  if(isClay){',
    '    albSrgb = vec3(0.56, 0.56, 0.58);',
    '    rough = 0.78;',
    '    N = N0;',
    '  }',
    '  vec3 alb = pow(max(albSrgb, vec3(0.001)), vec3(2.2));',
    '  vec3 V = normalize(uCamPos - vWorldPos);',
    '  vec3 R = reflect(-V, N);',
    '  float NdotV = max(dot(N, V), 0.0);',
    '  vec3 envSky = vec3(0.92, 0.94, 0.98);',
    '  vec3 envHorizon = vec3(0.68, 0.67, 0.65);',
    '  vec3 envGround = vec3(0.38, 0.36, 0.34);',
    '  vec3 envDiff = mix(envGround, envHorizon, smoothstep(-0.8, 0.1, N.y));',
    '  envDiff = mix(envDiff, envSky, smoothstep(0.0, 0.85, N.y));',
    '  vec3 L1 = normalize(vec3(1.8, 2.6, 2.6));',
    '  vec3 L2 = normalize(vec3(-2.4, 1.3, 1.8));',
    '  vec3 L3 = normalize(vec3(0.2, 2.4, -2.5));',
    '  vec3 L4 = normalize(vec3(-0.3, -1.8, 2.0));',
    '  float d1 = max(dot(N, L1), 0.0) * 0.78 + (dot(N, L1) * 0.5 + 0.5) * 0.22;',
    '  float d2 = max(dot(N, L2), 0.0) * 0.75 + (dot(N, L2) * 0.5 + 0.5) * 0.25;',
    '  float d3 = max(dot(N, L3), 0.0);',
    '  float d4 = max(dot(N, L4), 0.0);',
    '  float softAo = mix(0.28, 1.0, ao);',
    '  vec3 diffLight = envDiff * 0.52 * softAo + vec3(0.84,0.80,0.75)*d1*softAo + vec3(0.36,0.40,0.48)*d2*softAo + vec3(0.34,0.32,0.29)*d3*softAo + vec3(0.16,0.15,0.14)*d4*softAo;',
    '  float specPow = mix(96.0, 10.0, rough * rough);',
    '  float s1 = pow(max(dot(N, normalize(L1 + V)), 0.0), specPow) * mix(0.60, 0.06, rough);',
    '  float s2 = pow(max(dot(N, normalize(L2 + V)), 0.0), specPow * 0.55) * mix(0.30, 0.04, rough);',
    '  float rBox1 = pow(max(dot(R, L1), 0.0), mix(18.0, 2.5, rough));',
    '  vec3 envRefl = mix(envGround, envSky, R.y * 0.5 + 0.5) * 0.36 + vec3(0.95,0.93,0.90)*rBox1*0.38;',
    '  float fres = 0.04 + 0.96 * pow(1.0 - NdotV, 4.5);',
    '  vec3 specLight = (vec3(0.95,0.92,0.88)*s1 + vec3(0.60,0.66,0.76)*s2)*ao + envRefl*fres*mix(0.75,0.18,rough)*ao;',
    '  vec3 lit = (alb * diffLight + specLight) * 0.92;',
    '  vec3 pbr = pow(max((lit*(2.51*lit+0.03))/(lit*(2.43*lit+0.59)+0.14), 0.0), vec3(1.0/2.2));',
    '  vec3 outCol = pbr;',
    '  if(!isClay && uInspect==1) outCol = albSrgb;',
    '  else if(!isClay && uInspect==2) outCol = vec3(rough);',
    '  else if(!isClay && uInspect==3) outCol = mapN;',
    '  else if(!isClay && uInspect==4) outCol = vec3(ao);',
    '  if(uPaintY < 1.9 && abs(vLocalY - uPaintY) < 0.035) outCol = vec3(0.91, 0.76, 0.48);',
    '  gl_FragColor = vec4(outCol, 1.0);',
    '}'
  ].join('\n');

  function mkSh(gl, t, s) { var sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); return sh; }
  function mkPr(gl, vs, fs) { var p = gl.createProgram(); gl.attachShader(p, mkSh(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, mkSh(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); return p; }
  function persp(f, a, n, fa) { var t = 1 / Math.tan(f / 2), nf = 1 / (n - fa); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) * nf, -1, 0, 0, 2 * fa * n * nf, 0]); }
  function lookAt(e, c, u) {
    var zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    var xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  }

  function loadTex(gl, url, fallback) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(fallback));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (url) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        if (gl.isContextLost && gl.isContextLost()) return;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
      };
      img.src = url;
    }
    return tex;
  }

  function createGpuSlot(gl, cfg) {
    var slot = {
      cfg: cfg,
      ready: false,
      idxCount: 0,
      wireCount: 0,
      bPos: gl.createBuffer(),
      bNorm: gl.createBuffer(),
      bUv: gl.createBuffer(),
      bTan: gl.createBuffer(),
      bIdx: gl.createBuffer(),
      bWire: gl.createBuffer(),
      // Shown until the albedo picture has loaded: its own colour for a part of a model (mountModel).
      tAlb: loadTex(gl, cfg.albedo || null, cfg.fallback || [200, 195, 188, 255]),
      tNorm: loadTex(gl, cfg.normal || null, [128, 128, 255, 255]),
      tRough: loadTex(gl, cfg.roughness || null, [180, 180, 180, 255]),
      tAo: loadTex(gl, cfg.ao || null, [255, 255, 255, 255])
    };
    // A mesh of the repository is fetched; the parts of a generated model are already read (mountModel).
    (cfg.data ? Promise.resolve(cfg.data) : fetchMeshJson(cfg.url)).then(function (m) {
      if (gl.isContextLost && gl.isContextLost()) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.bPos); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.pos), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.bNorm); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.norm), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.bUv); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.uv), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.bTan); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.tan), gl.STATIC_DRAW);
      slot.idxCount = m.idx.length;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.idx), gl.STATIC_DRAW);
      var wi = [];
      var step = m.idx.length > 60000 ? 2 : 1;
      for (var i = 0; i < m.idx.length; i += 3 * step) {
        var a = m.idx[i], b = m.idx[i + 1], c = m.idx[i + 2];
        wi.push(a, b, b, c, c, a);
      }
      slot.wireCount = wi.length;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bWire); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(wi), gl.STATIC_DRAW);
      slot.ready = true;
    }).catch(function () {});
    return slot;
  }

  function mount(canvas, opts) {
    opts = opts || {};
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: !!opts.preserve });
    if (!gl) return null;
    var prog = mkPr(gl, VS, FS);
    var uCache = {}, aCache = {};
    function U(n) { if (!(n in uCache)) uCache[n] = gl.getUniformLocation(prog, n); return uCache[n]; }
    function A(n) { if (!(n in aCache)) aCache[n] = gl.getAttribLocation(prog, n); return aCache[n]; }
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // A model read by pbrmax_model.js in place of a mesh of the repository (opts.parts): any number of parts,
    // each in the colour of its material or in its albedo picture. They carry their own look, so the page's
    // tint and roughness do not reach them; everything else works as for a mesh (turning, channels, the wire).
    var parts = Array.isArray(opts.parts) ? opts.parts.map(function (part) {
      var tint = part.textured ? [1, 1, 1] : part.color.slice();
      var slot = createGpuSlot(gl, { data: { pos: part.position, norm: part.normal, uv: part.uv, tan: part.tan, idx: part.indices }, albedo: part.albedo || null, fallback: tint.concat([255]).map(function (value, at) { return at === 3 ? 255 : Math.round(value * 255); }) });
      slot.tint = tint;
      slot.rough = part.rough;
      return slot;
    }) : null;
    var mesh = opts.mesh || {};
    var primary = parts ? null : createGpuSlot(gl, opts.mesh);
    var refSlot = opts.compareMesh ? createGpuSlot(gl, opts.compareMesh) : null;

    var st = {
      yaw: opts.yaw !== undefined ? opts.yaw : 0.45,
      pitch: mesh.defaultPitch !== undefined ? mesh.defaultPitch : 0.14,
      autoRotate: opts.autoRotate !== false,
      channel: opts.channel || 0, // 0=final, 1=albedo, 2=rough, 3=normal, 4=ao
      wire: !!opts.wire,
      tint: mesh.tint ? mesh.tint.slice() : [1, 1, 1],
      roughOverride: mesh.albedo ? -1 : (mesh.rough || 0.68),
      phase: 'final', // 'wire' | 'clay' | 'paint' | 'final'
      paintY: 2.0,
      compare: false,
      splitX: 0.5,
      dragging: false,
      lx: 0, ly: 0,
      disposed: false,
      raf: 0,
      active: opts.active !== false
    };

    var onDown = function (e) {
      if (opts.interactive === false) return;
      st.dragging = true;
      st.lx = e.clientX; st.ly = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    };
    var onMove = function (e) {
      if (!st.dragging) return;
      st.yaw += (e.clientX - st.lx) * 0.009;
      st.pitch = Math.max(-1.05, Math.min(1.05, st.pitch + (e.clientY - st.ly) * 0.009));
      st.lx = e.clientX; st.ly = e.clientY;
    };
    var onUp = function () { st.dragging = false; };
    if (opts.interactive !== false) {
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
    }

    function drawSlot(slot, clipSide, tint, roughOv, forceWireOnly, clayPass, paintY) {
      if (!slot || !slot.ready) return;
      var sc = (slot.cfg.scale || 1.0) * (opts.scale || 1.0);
      var pitch = (clipSide === 2 && slot.cfg.defaultPitch !== undefined) ? slot.cfg.defaultPitch : st.pitch;
      var cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
      var model = new Float32Array([
        cy * sc, sx * sy * sc, cx * sy * sc, 0,
        0, cx * sc, -sx * sc, 0,
        -sy * sc, sx * cy * sc, cx * cy * sc, 0,
        0, 0, 0, 1
      ]);
      gl.uniformMatrix4fv(U('uModel'), false, model);
      gl.uniform3fv(U('uTint'), tint);
      gl.uniform1f(U('uHasTex'), slot.cfg.albedo ? 1.0 : 0.0);
      gl.uniform1f(U('uRoughOverride'), roughOv);
      gl.uniform1f(U('uPaintY'), paintY);
      gl.uniform1f(U('uSplitX'), st.splitX);
      gl.uniform1i(U('uInspect'), clipSide === 2 ? 0 : st.channel);
      gl.uniform1i(U('uClayPass'), clayPass ? 1 : 0);
      gl.uniform1i(U('uClipSide'), clipSide);

      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, slot.tAlb);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, slot.tNorm);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, slot.tRough);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, slot.tAo);
      gl.uniform1i(U('uAlbedo'), 0);
      gl.uniform1i(U('uNormal'), 1);
      gl.uniform1i(U('uRough'), 2);
      gl.uniform1i(U('uAo'), 3);

      var ba = function (n, b, sz) {
        var l = A(n);
        if (l >= 0) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, sz, gl.FLOAT, false, 0, 0); }
      };
      ba('aPos', slot.bPos, 3); ba('aNorm', slot.bNorm, 3); ba('aUv', slot.bUv, 2); ba('aTan', slot.bTan, 3);

      if (!forceWireOnly) {
        gl.uniform1i(U('uWireBias'), 0);
        gl.uniform1i(U('uWirePass'), 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bIdx);
        gl.drawElements(gl.TRIANGLES, slot.idxCount, gl.UNSIGNED_SHORT, 0);
      }
      if (forceWireOnly || st.wire) {
        gl.depthFunc(gl.LEQUAL);
        gl.uniform1i(U('uWireBias'), 1);
        gl.uniform1i(U('uWirePass'), 1);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bWire);
        gl.drawElements(gl.LINES, slot.wireCount, gl.UNSIGNED_SHORT, 0);
        gl.depthFunc(gl.LESS);
      }
    }

    function renderOnce() {
      var dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 2);
      var w = Math.max(1, Math.floor((canvas.clientWidth || canvas.width || 320) * dpr));
      var h = Math.max(1, Math.floor((canvas.clientHeight || canvas.height || 320) * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      if (st.autoRotate && !st.dragging) st.yaw += (opts.speed || 0.006);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog);
      var proj = persp(Math.PI / 4.4, w / h, 0.1, 40);
      var eye = [0, 0.28, opts.camZ || 3.25];
      var view = lookAt(eye, [0, -0.02, 0], [0, 1, 0]);
      gl.uniformMatrix4fv(U('uProj'), false, proj);
      gl.uniformMatrix4fv(U('uView'), false, view);
      gl.uniform3fv(U('uCamPos'), eye);

      if (st.compare && refSlot) {
        drawSlot(primary, 1, st.tint, st.roughOverride, false, false, 2.0);
        drawSlot(refSlot, 2, [1, 1, 1], -1, false, false, 2.0);
      } else {
        var wireOnly = st.phase === 'wire';
        var clayOnly = st.phase === 'clay';
        var py = st.phase === 'paint' ? st.paintY : 2.0;
        if (parts) parts.forEach(function (slot) { drawSlot(slot, 0, slot.tint, slot.rough, wireOnly, clayOnly, py); });
        else drawSlot(primary, 0, st.tint, st.roughOverride, wireOnly, clayOnly, py);
      }
    }

    function loop() {
      if (st.disposed) return;
      if (!st.active || document.hidden) { st.raf = 0; return; }
      renderOnce();
      st.raf = requestAnimationFrame(loop);
    }
    function wake() { if (!st.disposed && st.active && !document.hidden && !st.raf) st.raf = requestAnimationFrame(loop); }
    var onVis = function () { wake(); };
    document.addEventListener('visibilitychange', onVis);
    if (st.active) loop();

    return {
      setChannel: function (ch) { st.channel = ch; },
      setWire: function (w) { st.wire = !!w; },
      setTint: function (rgb, roughOv) {
        if (rgb) st.tint = rgb.slice();
        if (roughOv !== undefined) st.roughOverride = roughOv;
      },
      setProgress: function (phase, t) {
        st.phase = phase;
        if (phase === 'paint') st.paintY = -1.15 + Math.max(0, Math.min(1, t)) * 2.35;
        else st.paintY = 2.0;
      },
      setCompare: function (enabled, splitX, newRefMesh) {
        st.compare = !!enabled;
        if (splitX !== undefined) st.splitX = splitX;
        if (newRefMesh && (!refSlot || refSlot.cfg.url !== newRefMesh.url)) {
          refSlot = createGpuSlot(gl, newRefMesh);
        }
      },
      setSplitX: function (x) { st.splitX = x; },
      setView: function (yaw, pitch) {
        if (typeof yaw === 'number') st.yaw = yaw;
        if (typeof pitch === 'number') st.pitch = Math.max(-1.05, Math.min(1.05, pitch));
      },
      setActive: function (on) {
        st.active = !!on;
        if (st.active) wake();
        else if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
      },
      isActive: function () { return st.active; },
      dispose: function () {
        st.disposed = true;
        cancelAnimationFrame(st.raf);
        document.removeEventListener('visibilitychange', onVis);
        if (opts.interactive !== false) {
          canvas.removeEventListener('pointerdown', onDown);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerup', onUp);
          canvas.removeEventListener('pointercancel', onUp);
        }
      }
    };
  }

  /* Draws a model read by pbrmax_model.js: any number of parts, each in the colour of its material or in
     its albedo picture. Used by the workshop for the 3D model the generation API answers with.
       opts: { parts, yaw, autoRotate (off: the page turns the model itself), speed, interactive,
               channel, wire, scale, onReady }
       → { setYaw, setChannel, setWire, setProgress, dispose }, or null without WebGL. onReady() is called
         once the model has been drawn the first time. */
  function mountModel(canvas, opts) {
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true });
    if (!gl) return null;
    var prog = mkPr(gl, VS, FS);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    var st = { yaw: opts.yaw || 0, channel: opts.channel || 0, wire: !!opts.wire, phase: 'final', paintY: 2, disposed: false, raf: 0, told: false };
    var slots = (opts.parts || []).map(function (part) {
      var tint = part.textured ? [1, 1, 1] : part.color.slice();
      var slot = createGpuSlot(gl, { data: { pos: part.position, norm: part.normal, uv: part.uv, tan: part.tan, idx: part.indices }, albedo: part.albedo || null, fallback: tint.concat([255]).map(function (value, at) { return at === 3 ? 255 : Math.round(value * 255); }) });
      slot.tint = tint;
      slot.rough = part.rough;
      return slot;
    });
    var uniform = function (name) { return gl.getUniformLocation(prog, name); };
    var location = {};
    ['uProj', 'uView', 'uModel', 'uCamPos', 'uTint', 'uHasTex', 'uRoughOverride', 'uPaintY', 'uSplitX', 'uInspect', 'uClayPass', 'uClipSide', 'uWireBias', 'uWirePass', 'uAlbedo', 'uNormal', 'uRough', 'uAo'].forEach(function (name) { location[name] = uniform(name); });

    function draw() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.floor((canvas.clientWidth || canvas.width || 320) * dpr));
      var h = Math.max(1, Math.floor((canvas.clientHeight || canvas.height || 320) * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      if (st.autoRotate) st.yaw += (opts.speed || 0.006);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog);
      var proj = persp(Math.PI / 4.4, w / h, 0.1, 40);
      var eye = [0, 0.28, 3.25];
      gl.uniformMatrix4fv(location.uProj, false, proj);
      gl.uniformMatrix4fv(location.uView, false, lookAt(eye, [0, -0.02, 0], [0, 1, 0]));
      gl.uniform3fv(location.uCamPos, eye);
      gl.uniform1f(location.uSplitX, 0.5);
      gl.uniform1i(location.uInspect, st.channel);
      gl.uniform1i(location.uClipSide, 0);
      // Turned about its vertical axis only: the camera above looks a little down on it. The page turns
      // the model the other way round from the turntables, so its angle is not the turntables' angle.
      var sc = opts.scale || 1;
      var cy = Math.cos(st.yaw), sy = Math.sin(st.yaw);
      gl.uniformMatrix4fv(location.uModel, false, new Float32Array([cy * sc, 0, -sy * sc, 0, 0, sc, 0, 0, sy * sc, 0, cy * sc, 0, 0, 0, 0, 1]));
      gl.uniform1f(location.uPaintY, st.paintY);
      gl.uniform1i(location.uClayPass, st.phase === 'clay' ? 1 : 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null);
      var wireOnly = st.phase === 'wire';
      var all = true;
      slots.forEach(function (slot) {
        if (!slot.ready) { all = false; return; }
        gl.uniform3fv(location.uTint, slot.tint);
        gl.uniform1f(location.uHasTex, slot.cfg.albedo ? 1.0 : 0.0);
        gl.uniform1f(location.uRoughOverride, slot.rough);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, slot.tAlb);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, slot.tNorm);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, slot.tRough);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, slot.tAo);
        gl.uniform1i(location.uAlbedo, 0);
        gl.uniform1i(location.uNormal, 1);
        gl.uniform1i(location.uRough, 2);
        gl.uniform1i(location.uAo, 3);
        var ba = function (name, buffer, size) {
          var at = gl.getAttribLocation(prog, name);
          if (at >= 0) { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); }
        };
        ba('aPos', slot.bPos, 3); ba('aNorm', slot.bNorm, 3); ba('aUv', slot.bUv, 2); ba('aTan', slot.bTan, 3);
        if (!wireOnly) {
          gl.uniform1i(location.uWireBias, 0);
          gl.uniform1i(location.uWirePass, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bIdx);
          gl.drawElements(gl.TRIANGLES, slot.idxCount, gl.UNSIGNED_SHORT, 0);
        }
        if (wireOnly || st.wire) {
          gl.depthFunc(gl.LEQUAL);
          gl.uniform1i(location.uWireBias, 1);
          gl.uniform1i(location.uWirePass, 1);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bWire);
          gl.drawElements(gl.LINES, slot.wireCount, gl.UNSIGNED_SHORT, 0);
          gl.depthFunc(gl.LESS);
        }
      });
      if (all && !st.told && opts.onReady) { st.told = true; opts.onReady(); }
    }
    function loop() {
      if (st.disposed) return;
      draw();
      st.raf = requestAnimationFrame(loop);
    }
    loop();
    return {
      setYaw: function (radians) { st.yaw = radians || 0; },
      setChannel: function (ch) { st.channel = ch; },
      setWire: function (w) { st.wire = !!w; },
      setProgress: function (phase, t) {
        st.phase = phase;
        st.paintY = phase === 'paint' ? -1.15 + Math.max(0, Math.min(1, t)) * 2.35 : 2.0;
      },
      dispose: function () {
        st.disposed = true;
        cancelAnimationFrame(st.raf);
        slots.forEach(function (slot) { [slot.bPos, slot.bNorm, slot.bUv, slot.bTan, slot.bIdx, slot.bWire].forEach(function (buffer) { gl.deleteBuffer(buffer); }); [slot.tAlb, slot.tNorm, slot.tRough, slot.tAo].forEach(function (texture) { gl.deleteTexture(texture); }); });
      }
    };
  }

  /* Shared single-context hover previewer for waterfall cards (WP-31) */
  var hoverGL = null;
  var hoverCanvas = null;
  var hoverProg = null;
  var hoverSlots = {};
  var hoverActive = null; // { targetCanvas, meshCfg, yaw }
  var hoverRaf = 0;

  function ensureHoverGL() {
    if (hoverGL) return true;
    hoverCanvas = document.createElement('canvas');
    hoverCanvas.width = 360;
    hoverCanvas.height = 360;
    hoverGL = hoverCanvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true });
    if (!hoverGL) return false;
    hoverProg = mkPr(hoverGL, VS, FS);
    hoverGL.enable(hoverGL.DEPTH_TEST);
    hoverGL.enable(hoverGL.BLEND);
    hoverGL.blendFunc(hoverGL.SRC_ALPHA, hoverGL.ONE_MINUS_SRC_ALPHA);
    return true;
  }

  function hoverLoop() {
    if (!hoverActive) { hoverRaf = 0; return; }
    var key = (hoverActive.meshCfg.url || '') + '|' + (hoverActive.meshCfg.albedo || 'notex');
    var slot = hoverSlots[key];
    if (!slot) {
      slot = createGpuSlot(hoverGL, hoverActive.meshCfg);
      hoverSlots[key] = slot;
    }
    if (slot.ready) {
      var gl = hoverGL;
      hoverActive.yaw += 0.016;
      var w = hoverCanvas.width, h = hoverCanvas.height;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(hoverProg);
      var proj = persp(Math.PI / 4.4, 1, 0.1, 40);
      var eye = [0, 0.28, 3.15];
      var view = lookAt(eye, [0, -0.02, 0], [0, 1, 0]);
      gl.uniformMatrix4fv(gl.getUniformLocation(hoverProg, 'uProj'), false, proj);
      gl.uniformMatrix4fv(gl.getUniformLocation(hoverProg, 'uView'), false, view);
      gl.uniform3fv(gl.getUniformLocation(hoverProg, 'uCamPos'), eye);
      var sc = slot.cfg.scale || 1.0;
      var pitch = slot.cfg.defaultPitch !== undefined ? slot.cfg.defaultPitch : 0.16;
      var cy = Math.cos(hoverActive.yaw), sy = Math.sin(hoverActive.yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
      var model = new Float32Array([cy * sc, sx * sy * sc, cx * sy * sc, 0, 0, cx * sc, -sx * sc, 0, -sy * sc, sx * cy * sc, cx * cy * sc, 0, 0, 0, 0, 1]);
      gl.uniformMatrix4fv(gl.getUniformLocation(hoverProg, 'uModel'), false, model);
      gl.uniform3fv(gl.getUniformLocation(hoverProg, 'uTint'), hoverActive.meshCfg.tint || [1, 1, 1]);
      gl.uniform1f(gl.getUniformLocation(hoverProg, 'uHasTex'), slot.cfg.albedo ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(hoverProg, 'uRoughOverride'), slot.cfg.albedo ? -1.0 : (hoverActive.meshCfg.rough || 0.68));
      gl.uniform1f(gl.getUniformLocation(hoverProg, 'uPaintY'), 2.0);
      gl.uniform1f(gl.getUniformLocation(hoverProg, 'uSplitX'), 0.5);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uInspect'), 0);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uClayPass'), 0);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uClipSide'), 0);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uWireBias'), 0);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uWirePass'), 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, slot.tAlb);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, slot.tNorm);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, slot.tRough);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, slot.tAo);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uAlbedo'), 0);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uNormal'), 1);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uRough'), 2);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uAo'), 3);
      var ba = function (n, b, sz) {
        var l = gl.getAttribLocation(hoverProg, n);
        if (l >= 0) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, sz, gl.FLOAT, false, 0, 0); }
      };
      ba('aPos', slot.bPos, 3); ba('aNorm', slot.bNorm, 3); ba('aUv', slot.bUv, 2); ba('aTan', slot.bTan, 3);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bIdx);
      gl.drawElements(gl.TRIANGLES, slot.idxCount, gl.UNSIGNED_SHORT, 0);

      var tcv = hoverActive.targetCanvas;
      var ctx = tcv.getContext('2d');
      ctx.clearRect(0, 0, tcv.width, tcv.height);
      var sz = Math.min(tcv.width, tcv.height);
      ctx.drawImage(hoverCanvas, (tcv.width - sz) * 0.5, (tcv.height - sz) * 0.5, sz, sz);
    }
    hoverRaf = requestAnimationFrame(hoverLoop);
  }

  function startHover(targetCanvas, meshCfg) {
    if (!meshCfg || !meshCfg.url || !ensureHoverGL()) return;
    hoverActive = { targetCanvas: targetCanvas, meshCfg: meshCfg, yaw: 0.45 };
    if (!hoverRaf) hoverRaf = requestAnimationFrame(hoverLoop);
  }

  function stopHover(targetCanvas) {
    if (hoverActive && (!targetCanvas || hoverActive.targetCanvas === targetCanvas)) {
      hoverActive = null;
    }
  }

  window.PBRMAX_VIEWER = {
    mount: mount,
    mountModel: mountModel,
    startHover: startHover,
    stopHover: stopHover
  };
})();

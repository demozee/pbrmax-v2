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
    'precision highp float;',
    'precision highp int;',
    'attribute vec3 aPos;',
    'attribute vec3 aNorm;',
    'attribute vec2 aUv;',
    'attribute vec3 aTan;',
    'attribute float aPartId;',
    'uniform mat4 uProj, uView, uModel;',
    'uniform int uWireBias, uPartCount, uSelectedPart, uSoloPart;',
    'uniform float uExplode;',
    'uniform vec4 uPartT1[6];',
    'uniform vec4 uPartT2[6];',
    'varying vec3 vWorldPos, vNormal, vTan, vLocalPos;',
    'varying vec2 vUv;',
    'varying float vScreenX, vLocalY, vPartId;',
    'vec4 getPartT1(int i){',
    '  if(i==0) return uPartT1[0]; if(i==1) return uPartT1[1]; if(i==2) return uPartT1[2];',
    '  if(i==3) return uPartT1[3]; if(i==4) return uPartT1[4]; return uPartT1[5];',
    '}',
    'vec4 getPartT2(int i){',
    '  if(i==0) return uPartT2[0]; if(i==1) return uPartT2[1]; if(i==2) return uPartT2[2];',
    '  if(i==3) return uPartT2[3]; if(i==4) return uPartT2[4]; return uPartT2[5];',
    '}',
    'void main(){',
    '  vec3 p = aPos;',
    '  vec3 nL = aNorm;',
    '  vec3 tL = aTan;',
    '  float pidF = aPartId;',
    '  int pCnt = uPartCount > 1 ? uPartCount : 1;',
    '  int pIdx = pidF >= -0.5 ? int(floor(pidF + 0.5)) : 0;',
    '  if(pIdx < 0) pIdx = 0;',
    '  if(pIdx >= pCnt) pIdx = pCnt - 1;',
    '  vec4 pt1 = getPartT1(pIdx);',
    '  vec4 pt2 = getPartT2(pIdx);',
    '  float cy0 = pt2.w;',
    '  p.x *= pt1.x;',
    '  p.z *= pt1.z;',
    '  p.y = cy0 + (p.y - cy0) * pt1.y;',
    '  if(abs(pt1.w) > 0.0005){',
    '    float cr = cos(pt1.w), sr = sin(pt1.w);',
    '    p = vec3(p.x * cr - p.z * sr, p.y, p.x * sr + p.z * cr);',
    '    nL = vec3(nL.x * cr - nL.z * sr, nL.y, nL.x * sr + nL.z * cr);',
    '    tL = vec3(tL.x * cr - tL.z * sr, tL.y, tL.x * sr + tL.z * cr);',
    '  }',
    '  p += pt2.xyz;',
    '  if(uExplode > 0.001 && pCnt > 1 && uSoloPart == 0){',
    '    float midP = (float(pCnt) - 1.0) * 0.5;',
    '    float lift = (float(pIdx) - midP) * 0.34 * uExplode + 0.14 * uExplode;',
    '    p.y += lift;',
    '  }',
    '  if(uSoloPart > 0 && pIdx + 1 == uSoloPart){',
    '    p.y -= cy0 * 0.72;',
    '  }',
    '  vLocalPos = p;',
    '  vLocalY = p.y;',
    '  vPartId = aPartId;',
    '  vec4 wp = uModel * vec4(p, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  mat3 nm = mat3(uModel);',
    '  vNormal = normalize(nm * nL);',
    '  vTan = normalize(nm * tL);',
    '  vUv = aUv;',
    '  vec4 clip = uProj * uView * wp;',
    '  if(uWireBias==1) clip.z -= 0.0012 * clip.w;',
    '  vScreenX = clip.x / clip.w * 0.5 + 0.5;',
    '  gl_Position = clip;',
    '}'
  ].join('\n');

  var FS = [
    'precision highp float;',
    'precision highp int;',
    'varying vec3 vWorldPos, vNormal, vTan, vLocalPos;',
    'varying vec2 vUv;',
    'varying float vScreenX, vLocalY, vPartId;',
    'uniform vec3 uCamPos, uTint;',
    'uniform float uHasTex, uRoughOverride, uPaintY, uSplitX, uHiddenBits;',
    'uniform vec2 uWeathering;',
    'uniform int uInspect, uWirePass, uClayPass, uClipSide, uCompareMode, uLightMode, uPartPass, uPartCount, uSelectedPart, uSoloPart;',
    'uniform vec4 uPartMat[6];',
    'uniform float uPartTile[6];',
    'uniform sampler2D uAlbedo, uNormal, uRough, uAo;',
    'vec4 getPartMat(int i){',
    '  if(i==0) return uPartMat[0]; if(i==1) return uPartMat[1]; if(i==2) return uPartMat[2];',
    '  if(i==3) return uPartMat[3]; if(i==4) return uPartMat[4]; return uPartMat[5];',
    '}',
    'float getPartTile(int i){',
    '  if(i==0) return uPartTile[0]; if(i==1) return uPartTile[1]; if(i==2) return uPartTile[2];',
    '  if(i==3) return uPartTile[3]; if(i==4) return uPartTile[4]; return uPartTile[5];',
    '}',
    'vec3 partPalette(int idx){',
    '  if(idx == 0) return vec3(0.36, 0.56, 0.78);',
    '  if(idx == 1) return vec3(0.26, 0.70, 0.58);',
    '  if(idx == 2) return vec3(0.84, 0.58, 0.36);',
    '  if(idx == 3) return vec3(0.64, 0.50, 0.80);',
    '  if(idx == 4) return vec3(0.80, 0.46, 0.50);',
    '  return vec3(0.44, 0.72, 0.76);',
    '}',
    'void main(){',
    '  if(uClipSide==1 && vScreenX > uSplitX) discard;',
    '  if(uClipSide==2 && vScreenX < uSplitX) discard;',
    '  int pCnt0 = uPartCount > 1 ? uPartCount : 1;',
    '  int pIdx0 = 0;',
    '  if(vPartId >= -0.5){',
    '    pIdx0 = int(floor(vPartId + 0.5));',
    '    if(pIdx0 < 0) pIdx0 = 0;',
    '    if(pIdx0 >= pCnt0) pIdx0 = pCnt0 - 1;',
    '  }',
    '  if(uSoloPart > 0 && pIdx0 + 1 != uSoloPart) discard;',
    '  if(uHiddenBits > 0.5){',
    '    float bitVal = mod(floor(uHiddenBits / exp2(float(pIdx0)) + 0.001), 2.0);',
    '    if(bitVal > 0.5) discard;',
    '  }',
    '  if(uWirePass==1){ gl_FragColor=vec4(0.84,0.86,0.90,0.40); return; }',
    '  vec3 N0 = normalize(vNormal);',
    '  float pTile = max(0.25, getPartTile(pIdx0));',
    '  vec2 uvT = vUv * pTile;',
    '  vec4 pm = getPartMat(pIdx0);',
    '  vec3 effTint = pm.w >= 0.0 ? pm.rgb : uTint;',
    '  float effRoughOv = pm.w >= 0.0 ? pm.w : uRoughOverride;',
    '  vec3 albSrgb = uHasTex > 0.5 ? texture2D(uAlbedo, uvT).rgb * effTint : effTint;',
    '  vec3 mapN = uHasTex > 0.5 ? texture2D(uNormal, uvT).rgb : vec3(0.5, 0.5, 1.0);',
    '  float rough = effRoughOv > 0.0 ? effRoughOv : (uHasTex > 0.5 ? clamp(texture2D(uRough, uvT).r, 0.08, 0.96) : 0.68);',
    '  float ao = uHasTex > 0.5 ? clamp(texture2D(uAo, uvT).r, 0.2, 1.0) : 0.9;',
    '  vec3 T = normalize(vTan - N0 * dot(vTan, N0));',
    '  vec3 B = cross(N0, T);',
    '  vec3 tsN = mapN * 2.0 - 1.0;',
    '  vec3 N = uHasTex > 0.5 ? normalize(T * tsN.x + B * tsN.y + N0 * tsN.z) : N0;',
    '  int pCnt = uPartCount > 1 ? uPartCount : 1;',
    '  float ny = clamp((vLocalY + 0.92) / 1.84, 0.0, 0.999);',
    '  int pIdx = 0;',
    '  float seamDist = 1.0;',
    '  if(vPartId >= -0.5){',
    '    pIdx = int(floor(vPartId + 0.5));',
    '    if(pIdx >= pCnt) pIdx = pCnt - 1;',
    '    if(pIdx < 0) pIdx = 0;',
    '  } else if(pCnt <= 1){ pIdx = 0; }',
    '  else if(pCnt <= 4){',
    '    float band = ny * float(pCnt);',
    '    pIdx = int(floor(band));',
    '    float fr = fract(band);',
    '    seamDist = min(fr, 1.0 - fr);',
    '  } else {',
    '    float band = ny * 3.0;',
    '    int row = int(floor(band));',
    '    float side = vLocalPos.x >= 0.0 ? 1.0 : 0.0;',
    '    pIdx = row * 2 + int(side);',
    '    if(pIdx >= pCnt) pIdx = pCnt - 1;',
    '    float fr = fract(band);',
    '    seamDist = min(min(fr, 1.0 - fr), abs(vLocalPos.x) * 2.2);',
    '  }',
    '  // Clay / Paint-sweep / NaCo Semantic Part-ID / Compare stage',
    '  bool isAiCmp = (uClipSide == 2 && uCompareMode == 1);',
    '  bool isClay = (uClayPass == 1) || (uPaintY < 1.9 && vLocalY > uPaintY);',
    '  if(uPartPass == 1){',
    '    albSrgb = partPalette(pIdx);',
    '    if(seamDist < 0.032) albSrgb *= 0.42;',
    '    rough = 0.72;',
    '    N = N0;',
    '    isClay = true;',
    '  } else if(isClay){',
    '    albSrgb = vec3(0.56, 0.56, 0.58);',
    '    if(pCnt > 1 && seamDist < 0.022) albSrgb *= 0.76;',
    '    rough = 0.78;',
    '    N = N0;',
    '  } else if(isAiCmp){',
    '    vec2 uvCoarse = floor(vUv * 28.0) / 28.0;',
    '    vec3 muddyBase = uHasTex > 0.5 ? texture2D(uAlbedo, uvCoarse).rgb : vec3(0.58, 0.55, 0.52);',
    '    albSrgb = mix(muddyBase * mix(effTint, vec3(0.62, 0.59, 0.55), 0.45), vec3(0.45, 0.43, 0.41), 0.36);',
    '    float bakedDark = clamp(0.62 + 0.36 * dot(N0, normalize(vec3(-0.7, 0.55, -0.4))) - 0.24 * smoothstep(0.1, -0.7, vLocalY), 0.24, 1.08);',
    '    albSrgb *= bakedDark;',
    '    N = N0;',
    '    mapN = vec3(0.5, 0.5, 1.0);',
    '    rough = 0.64;',
    '    ao = 0.94;',
    '  } else {',
    '    if(uWeathering.x > 0.005){',
    '      float grain = dot(albSrgb, vec3(0.333));',
    '      float upMask = smoothstep(0.08, 0.68, N0.y * 0.62 + N.y * 0.38) * clamp(1.18 - ao * 0.45 + (0.5 - grain) * 0.35, 0.25, 1.15);',
    '      float mossAmt = clamp(uWeathering.x * upMask * 1.25, 0.0, 0.92);',
    '      vec3 mossCol = mix(vec3(0.16, 0.27, 0.13), vec3(0.29, 0.42, 0.21), clamp(grain * 1.3, 0.0, 1.0));',
    '      albSrgb = mix(albSrgb, mossCol, mossAmt);',
    '      rough = mix(rough, 0.88, mossAmt * 0.85);',
    '      N = normalize(mix(N, N0, mossAmt * 0.35));',
    '    }',
    '    if(uWeathering.y > 0.005){',
    '      float microDiff = length(N - N0);',
    '      float ridge = clamp(microDiff * 0.95 + (1.0 - max(dot(N0, normalize(uCamPos - vWorldPos)), 0.0)) * 0.32 + smoothstep(0.55, 0.96, ao) * 0.34, 0.0, 1.2);',
    '      float wearAmt = clamp(uWeathering.y * smoothstep(0.28, 0.85, ridge), 0.0, 0.82);',
    '      vec3 wearCol = min(vec3(0.96), albSrgb * 1.42 + vec3(0.14, 0.13, 0.11));',
    '      albSrgb = mix(albSrgb, wearCol, wearAmt);',
    '      rough = mix(rough, clamp(rough + 0.18, 0.22, 0.92), wearAmt * 0.7);',
    '    }',
    '  }',
    '  if(uSelectedPart > 0 && uClipSide != 2){',
    '    if(pIdx + 1 == uSelectedPart) albSrgb = min(vec3(1.0), albSrgb * 1.18 + vec3(0.04));',
    '    else albSrgb *= 0.46;',
    '  }',
    '  vec3 alb = pow(max(albSrgb, vec3(0.001)), vec3(2.2));',
    '  vec3 V = normalize(uCamPos - vWorldPos);',
    '  vec3 R = reflect(-V, N);',
    '  float NdotV = max(dot(N, V), 0.0);',
    '  vec3 envSky = uLightMode == 2 ? vec3(0.84, 0.93, 1.05) : (uLightMode == 1 ? vec3(0.42, 0.44, 0.48) : vec3(0.92, 0.94, 0.98));',
    '  vec3 envHorizon = uLightMode == 2 ? vec3(0.74, 0.76, 0.72) : (uLightMode == 1 ? vec3(0.24, 0.25, 0.27) : vec3(0.68, 0.67, 0.65));',
    '  vec3 envGround = uLightMode == 2 ? vec3(0.36, 0.38, 0.30) : (uLightMode == 1 ? vec3(0.12, 0.12, 0.14) : vec3(0.38, 0.36, 0.34));',
    '  vec3 envDiff = mix(envGround, envHorizon, smoothstep(-0.8, 0.1, N.y));',
    '  envDiff = mix(envDiff, envSky, smoothstep(0.0, 0.85, N.y));',
    '  vec3 L1 = uLightMode == 1 ? normalize(vec3(2.9, 1.9, 1.1)) : (uLightMode == 2 ? normalize(vec3(1.6, 3.4, 1.8)) : normalize(vec3(1.8, 2.6, 2.6)));',
    '  vec3 L2 = uLightMode == 1 ? normalize(vec3(-2.6, 0.8, -1.6)) : normalize(vec3(-2.4, 1.3, 1.8));',
    '  vec3 L3 = normalize(vec3(0.2, 2.4, -2.5));',
    '  vec3 L4 = normalize(vec3(-0.3, -1.8, 2.0));',
    '  float wrap1 = uLightMode == 1 ? 0.04 : 0.22;',
    '  float d1 = max(dot(N, L1), 0.0) * (1.0 - wrap1) + (dot(N, L1) * 0.5 + 0.5) * wrap1;',
    '  float d2 = max(dot(N, L2), 0.0) * 0.75 + (dot(N, L2) * 0.5 + 0.5) * 0.25;',
    '  float d3 = max(dot(N, L3), 0.0);',
    '  float d4 = max(dot(N, L4), 0.0);',
    '  float softAo = mix(0.28, 1.0, ao);',
    '  vec3 cKey = uLightMode == 1 ? vec3(1.26, 1.16, 1.02) : (uLightMode == 2 ? vec3(1.06, 0.99, 0.86) : vec3(0.84, 0.80, 0.75));',
    '  vec3 cFill = uLightMode == 1 ? vec3(0.18, 0.24, 0.34) : (uLightMode == 2 ? vec3(0.42, 0.50, 0.62) : vec3(0.36, 0.40, 0.48));',
    '  float envGain = uLightMode == 1 ? 0.26 : (uLightMode == 2 ? 0.64 : 0.52);',
    '  vec3 diffLight = envDiff * envGain * softAo + cKey*d1*softAo + cFill*d2*softAo + vec3(0.34,0.32,0.29)*d3*softAo + vec3(0.16,0.15,0.14)*d4*softAo;',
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

  function mkSh(gl, t, s) {
    var sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error('[PBRMAX_VIEWER shader]', gl.getShaderInfoLog(sh));
    return sh;
  }
  function mkPr(gl, vs, fs) {
    var p = gl.createProgram(); gl.attachShader(p, mkSh(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, mkSh(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error('[PBRMAX_VIEWER link]', gl.getProgramInfoLog(p));
    return p;
  }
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

  function createGpuSlot(gl, cfg, hasU32) {
    var slot = {
      cfg: cfg,
      ready: false,
      hasPartAttr: false,
      idxType: gl.UNSIGNED_SHORT,
      wireType: gl.UNSIGNED_SHORT,
      idxCount: 0,
      wireCount: 0,
      bPos: gl.createBuffer(),
      bNorm: gl.createBuffer(),
      bUv: gl.createBuffer(),
      bTan: gl.createBuffer(),
      bPart: gl.createBuffer(),
      bIdx: gl.createBuffer(),
      bWire: gl.createBuffer(),
      tAlb: loadTex(gl, cfg.albedo || null, [200, 195, 188, 255]),
      tNorm: loadTex(gl, cfg.normal || null, [128, 128, 255, 255]),
      tRough: loadTex(gl, cfg.roughness || null, [180, 180, 180, 255]),
      tAo: loadTex(gl, cfg.ao || null, [255, 255, 255, 255])
    };
    slot.upload = function (m) {
      if (!m || (gl.isContextLost && gl.isContextLost())) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.bPos); gl.bufferData(gl.ARRAY_BUFFER, m.pos instanceof Float32Array ? m.pos : new Float32Array(m.pos), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.bNorm); gl.bufferData(gl.ARRAY_BUFFER, m.norm instanceof Float32Array ? m.norm : new Float32Array(m.norm), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.bUv); gl.bufferData(gl.ARRAY_BUFFER, m.uv instanceof Float32Array ? m.uv : new Float32Array(m.uv), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.bTan); gl.bufferData(gl.ARRAY_BUFFER, m.tan instanceof Float32Array ? m.tan : new Float32Array(m.tan), gl.STATIC_DRAW);
      if (m.part && m.part.length) {
        gl.bindBuffer(gl.ARRAY_BUFFER, slot.bPart);
        gl.bufferData(gl.ARRAY_BUFFER, m.part instanceof Float32Array ? m.part : new Float32Array(m.part), gl.STATIC_DRAW);
        slot.hasPartAttr = true;
      } else {
        slot.hasPartAttr = false;
      }
      var useU32 = Boolean(hasU32 && (m.idx instanceof Uint32Array || (m.pos && m.pos.length / 3 > 65535)));
      slot.idxType = useU32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      slot.idxCount = m.idx.length;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bIdx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, useU32 ? (m.idx instanceof Uint32Array ? m.idx : new Uint32Array(m.idx)) : (m.idx instanceof Uint16Array ? m.idx : new Uint16Array(m.idx)), gl.STATIC_DRAW);
      var wi = [];
      var step = m.idx.length > 50000 ? 2 : 1;
      for (var i = 0; i < m.idx.length; i += 3 * step) {
        var a = m.idx[i], b = m.idx[i + 1], c = m.idx[i + 2];
        wi.push(a, b, b, c, c, a);
      }
      slot.wireType = useU32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      slot.wireCount = wi.length;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bWire);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, useU32 ? new Uint32Array(wi) : new Uint16Array(wi), gl.STATIC_DRAW);
      slot.ready = true;
    };
    if (cfg.meshData) {
      slot.upload(cfg.meshData);
    } else if (cfg.url) {
      fetchMeshJson(cfg.url).then(slot.upload).catch(function () {});
    }
    return slot;
  }

  function mount(canvas, opts) {
    opts = opts || {};
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: opts.preserve !== false });
    if (!gl) return null;
    var hasU32 = Boolean(gl.getExtension('OES_element_index_uint'));
    var prog = mkPr(gl, VS, FS);
    var uCache = {}, aCache = {};
    function U(n) { if (!(n in uCache)) uCache[n] = gl.getUniformLocation(prog, n); return uCache[n]; }
    function A(n) { if (!(n in aCache)) aCache[n] = gl.getAttribLocation(prog, n); return aCache[n]; }
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    var primary = createGpuSlot(gl, opts.mesh, hasU32);
    var refSlot = opts.compareMesh ? createGpuSlot(gl, opts.compareMesh, hasU32) : null;

    var st = {
      yaw: opts.yaw !== undefined ? opts.yaw : 0.45,
      pitch: opts.mesh.defaultPitch !== undefined ? opts.mesh.defaultPitch : 0.14,
      camZ: opts.camZ || 3.25,
      panX: opts.panX || 0,
      panY: opts.panY || 0,
      ortho: !!opts.ortho,
      navTool: opts.navTool || 'select', // 'select' | 'orbit' | 'pan'
      autoRotate: opts.autoRotate !== false,
      userInteracted: false,
      channel: opts.channel || 0, // 0=final, 1=albedo, 2=rough, 3=normal, 4=ao
      wire: !!opts.wire,
      tint: opts.mesh.tint ? opts.mesh.tint.slice() : [1, 1, 1],
      roughOverride: opts.mesh.albedo ? -1 : (opts.mesh.rough || 0.68),
      phase: 'final', // 'wire' | 'clay' | 'parts' | 'paint' | 'final'
      partPass: false,
      partCount: 4,
      selectedPart: 0,
      soloPart: 0,
      hiddenBits: 0,
      explode: 0,
      targetExplode: 0,
      partT1: new Float32Array([1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0]),
      partT2: new Float32Array([0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]),
      partMat: new Float32Array([1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1]),
      partTile: new Float32Array([1,1,1,1,1,1]),
      scaleVec: [1, 1, 1],
      paintY: 2.0,
      lightMode: 0, // 0=studio, 1=hard, 2=outdoor
      weathering: [0, 0], // [moss01, wear01]
      compare: false,
      compareMode: 1, // 0=clay, 1=ai_tex (ordinary AI texture), 2=parts
      splitX: 0.5,
      dragging: false,
      dragMode: 'orbit',
      lx: 0, ly: 0,
      disposed: false,
      raf: 0,
      active: opts.active !== false
    };

    var onCtxMenu = function (e) { e.preventDefault(); };
    var onDown = function (e) {
      if (opts.interactive === false) return;
      if (e.button === 1 || e.button === 2) e.preventDefault();
      st.dragging = true;
      st.userInteracted = true;
      st.dragMode = (e.button === 2 || e.shiftKey || st.navTool === 'pan') ? 'pan' : 'orbit';
      st.lx = e.clientX; st.ly = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    };
    var onMove = function (e) {
      if (!st.dragging) return;
      var dx = e.clientX - st.lx, dy = e.clientY - st.ly;
      if (st.dragMode === 'pan') {
        var ps = (st.camZ || 3.2) * 0.00145;
        st.panX = Math.max(-2.4, Math.min(2.4, st.panX - dx * ps));
        st.panY = Math.max(-1.6, Math.min(1.8, st.panY + dy * ps));
      } else {
        st.yaw += dx * 0.0085;
        st.pitch = Math.max(-1.45, Math.min(1.45, st.pitch + dy * 0.0085));
      }
      st.lx = e.clientX; st.ly = e.clientY;
    };
    var onUp = function () { st.dragging = false; };
    var onWheel = function (e) {
      if (!opts.wheelZoom) return;
      e.preventDefault();
      st.camZ = Math.max(1.5, Math.min(6.8, st.camZ + e.deltaY * 0.0028));
    };
    if (opts.interactive !== false) {
      canvas.addEventListener('contextmenu', onCtxMenu);
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      if (opts.wheelZoom) canvas.addEventListener('wheel', onWheel, { passive: false });
    }

    function drawSlot(slot, clipSide, tint, roughOv, forceWireOnly, clayPass, paintY) {
      if (!slot || !slot.ready) return;
      var sameMeshCmp = (clipSide === 2 && slot === primary);
      var sc = (slot.cfg.scale || 1.0) * (opts.scale || 1.0);
      var sx0 = sc * ((clipSide === 2 && !sameMeshCmp) ? 1 : st.scaleVec[0]);
      var sy0 = sc * ((clipSide === 2 && !sameMeshCmp) ? 1 : st.scaleVec[1]);
      var sz0 = sc * ((clipSide === 2 && !sameMeshCmp) ? 1 : st.scaleVec[2]);
      var pitch = (clipSide === 2 && !sameMeshCmp && slot.cfg.defaultPitch !== undefined) ? slot.cfg.defaultPitch : st.pitch;
      var cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
      var model = new Float32Array([
        cy * sx0, sx * sy * sx0, cx * sy * sx0, 0,
        0, cx * sy0, -sx * sy0, 0,
        -sy * sz0, sx * cy * sz0, cx * cy * sz0, 0,
        0, 0, 0, 1
      ]);
      gl.uniformMatrix4fv(U('uModel'), false, model);
      gl.uniform3fv(U('uTint'), tint);
      gl.uniform1f(U('uHasTex'), slot.cfg.albedo ? 1.0 : 0.0);
      gl.uniform1f(U('uRoughOverride'), roughOv);
      gl.uniform1f(U('uPaintY'), paintY);
      gl.uniform1f(U('uSplitX'), st.splitX);
      gl.uniform2f(U('uWeathering'), clipSide === 2 ? 0.0 : (st.weathering[0] || 0.0), clipSide === 2 ? 0.0 : (st.weathering[1] || 0.0));
      gl.uniform1i(U('uLightMode'), st.lightMode || 0);
      gl.uniform1i(U('uCompareMode'), st.compareMode);
      gl.uniform1i(U('uInspect'), clipSide === 2 ? 0 : st.channel);
      gl.uniform1i(U('uClayPass'), clayPass ? 1 : 0);
      var isPartPass = clipSide === 2 ? (sameMeshCmp && st.compareMode === 2) : (st.partPass || st.phase === 'parts');
      gl.uniform1i(U('uPartPass'), isPartPass ? 1 : 0);
      gl.uniform1i(U('uPartCount'), st.partCount || 4);
      gl.uniform1i(U('uSelectedPart'), clipSide === 2 ? 0 : (st.selectedPart || 0));
      gl.uniform1i(U('uSoloPart'), (clipSide === 2 && !sameMeshCmp) ? 0 : (st.soloPart || 0));
      gl.uniform1f(U('uHiddenBits'), (clipSide === 2 && !sameMeshCmp) ? 0.0 : (st.hiddenBits || 0.0));
      gl.uniform1f(U('uExplode'), (clipSide === 2 && !sameMeshCmp) ? 0.0 : (st.explode || 0.0));
      var idT1 = new Float32Array([1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0]);
      var idT2 = new Float32Array(24);
      gl.uniform4fv(U('uPartT1[0]'), (clipSide === 2 && !sameMeshCmp) ? idT1 : st.partT1);
      gl.uniform4fv(U('uPartT2[0]'), (clipSide === 2 && !sameMeshCmp) ? idT2 : st.partT2);
      var idPM = new Float32Array([1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1]);
      var idPT = new Float32Array([1,1,1,1,1,1]);
      gl.uniform4fv(U('uPartMat[0]'), (clipSide === 2 && (!sameMeshCmp || st.compareMode !== 1)) ? idPM : st.partMat);
      gl.uniform1fv(U('uPartTile[0]'), clipSide === 2 ? idPT : st.partTile);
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
      var lPart = A('aPartId');
      if (lPart >= 0) {
        if (slot.hasPartAttr) {
          gl.bindBuffer(gl.ARRAY_BUFFER, slot.bPart);
          gl.enableVertexAttribArray(lPart);
          gl.vertexAttribPointer(lPart, 1, gl.FLOAT, false, 0, 0);
        } else {
          gl.disableVertexAttribArray(lPart);
          gl.vertexAttrib1f(lPart, -1.0);
        }
      }

      if (!forceWireOnly) {
        gl.uniform1i(U('uWireBias'), 0);
        gl.uniform1i(U('uWirePass'), 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bIdx);
        gl.drawElements(gl.TRIANGLES, slot.idxCount, slot.idxType, 0);
      }
      if (forceWireOnly || st.wire) {
        gl.depthFunc(gl.LEQUAL);
        gl.uniform1i(U('uWireBias'), 1);
        gl.uniform1i(U('uWirePass'), 1);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bWire);
        gl.drawElements(gl.LINES, slot.wireCount, slot.wireType, 0);
        gl.depthFunc(gl.LESS);
      }
    }

    function renderOnce() {
      var dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 2);
      var w = Math.max(1, Math.floor((canvas.clientWidth || canvas.width || 320) * dpr));
      var h = Math.max(1, Math.floor((canvas.clientHeight || canvas.height || 320) * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      if (st.autoRotate && !st.dragging && !st.userInteracted) st.yaw += (opts.speed || 0.006);
      st.explode += (st.targetExplode - st.explode) * 0.14;
      if (Math.abs(st.targetExplode - st.explode) < 0.002) st.explode = st.targetExplode;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog);
      var fovRad = st.ortho ? (Math.PI / 15.0) : (Math.PI / 4.4);
      var effCamZ = st.camZ + st.explode * 0.62;
      var distZ = st.ortho ? (effCamZ * 3.45) : effCamZ;
      var proj = persp(fovRad, w / h, 0.1, 80);
      var eye = [st.panX, 0.28 + st.panY, distZ];
      var view = lookAt(eye, [st.panX, -0.02 + st.panY, 0], [0, 1, 0]);
      if (typeof opts.onRender === 'function') {
        opts.onRender(st.yaw, st.pitch, effCamZ, st.panX, st.panY, st.ortho);
      }
      gl.uniformMatrix4fv(U('uProj'), false, proj);
      gl.uniformMatrix4fv(U('uView'), false, view);
      gl.uniform3fv(U('uCamPos'), eye);

      if (st.compare) {
        var wireL = st.phase === 'wire';
        var clayL = st.phase === 'clay';
        drawSlot(primary, 1, st.tint, st.roughOverride, wireL, clayL, 2.0);
        var useDiffRef = (st.compareMode === 3 && refSlot && refSlot.ready);
        drawSlot(useDiffRef ? refSlot : primary, 2, useDiffRef ? [1, 1, 1] : st.tint, useDiffRef ? -1 : st.roughOverride, false, st.compareMode === 0, 2.0);
      } else {
        var wireOnly = st.phase === 'wire';
        var clayOnly = st.phase === 'clay';
        var py = st.phase === 'paint' ? st.paintY : 2.0;
        drawSlot(primary, 0, st.tint, st.roughOverride, wireOnly, clayOnly, py);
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
      setPartMode: function (on, partCount, selectedOneBased) {
        st.partPass = !!on;
        if (typeof partCount === 'number' && partCount >= 1) st.partCount = partCount;
        if (typeof selectedOneBased === 'number') st.selectedPart = selectedOneBased;
      },
      setExplode: function (v) { st.targetExplode = Math.max(0, Math.min(1, Number(v) || 0)); },
      setHiddenParts: function (bits) { st.hiddenBits = Number(bits) || 0; },
      setSoloPart: function (oneBased) { st.soloPart = Number(oneBased) || 0; },
      setPartTransforms: function (list) {
        var t1 = new Float32Array([1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0]);
        var t2 = new Float32Array(24);
        if (Array.isArray(list)) {
          for (var i = 0; i < Math.min(6, list.length); i++) {
            var it = list[i] || {};
            t1[i * 4]     = Number(it.sx) || 1;
            t1[i * 4 + 1] = Number(it.sy) || 1;
            t1[i * 4 + 2] = Number(it.sz) || (Number(it.sx) || 1);
            t1[i * 4 + 3] = Number(it.rotY) || 0;
            t2[i * 4]     = Number(it.offX) || 0;
            t2[i * 4 + 1] = Number(it.offY) || 0;
            t2[i * 4 + 2] = Number(it.offZ) || 0;
            t2[i * 4 + 3] = Number(it.centerY) || 0;
          }
        }
        st.partT1 = t1;
        st.partT2 = t2;
      },
      setPartMaterials: function (list) {
        var pm = new Float32Array([1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1]);
        var pt = new Float32Array([1,1,1,1,1,1]);
        if (Array.isArray(list)) {
          for (var i = 0; i < Math.min(6, list.length); i++) {
            var it = list[i];
            if (!it) continue;
            if (Array.isArray(it.tint) && it.tint.length >= 3) {
              pm[i * 4]     = it.tint[0];
              pm[i * 4 + 1] = it.tint[1];
              pm[i * 4 + 2] = it.tint[2];
              pm[i * 4 + 3] = typeof it.rough === 'number' ? it.rough : 0.55;
            }
            if (typeof it.tile === 'number' && it.tile > 0) pt[i] = it.tile;
          }
        }
        st.partMat = pm;
        st.partTile = pt;
      },
      setScale: function (sx, sy, sz) {
        st.scaleVec = [sx || 1, sy || 1, (sz !== undefined ? sz : (sx || 1))];
      },
      updateMeshData: function (m) {
        if (m && primary && primary.upload) primary.upload(m);
      },
      setProgress: function (phase, t) {
        st.phase = phase;
        if (phase === 'paint') st.paintY = -1.15 + Math.max(0, Math.min(1, t)) * 2.35;
        else st.paintY = 2.0;
      },
      setLightMode: function (m) {
        st.lightMode = m === 'hard' || m === 1 ? 1 : (m === 'outdoor' || m === 2 ? 2 : 0);
      },
      setWeathering: function (moss01, wear01) {
        st.weathering = [
          Math.max(0, Math.min(1, Number(moss01) || 0)),
          Math.max(0, Math.min(1, Number(wear01) || 0))
        ];
      },
      setCompare: function (enabled, splitX, cmpModeOrMesh) {
        st.compare = !!enabled;
        if (splitX !== undefined) st.splitX = splitX;
        if (typeof cmpModeOrMesh === 'number') {
          st.compareMode = cmpModeOrMesh;
        } else if (typeof cmpModeOrMesh === 'string') {
          st.compareMode = cmpModeOrMesh === 'clay' ? 0 : (cmpModeOrMesh === 'parts' ? 2 : 1);
        } else if (cmpModeOrMesh && cmpModeOrMesh.url) {
          if (!refSlot || refSlot.cfg.url !== cmpModeOrMesh.url) refSlot = createGpuSlot(gl, cmpModeOrMesh, hasU32);
          st.compareMode = 3;
        }
      },
      setSplitX: function (x) { st.splitX = x; },
      setView: function (yaw, pitch, camZ, panX, panY) {
        st.userInteracted = true;
        if (typeof yaw === 'number') st.yaw = yaw;
        if (typeof pitch === 'number') st.pitch = Math.max(-1.45, Math.min(1.45, pitch));
        if (typeof camZ === 'number') st.camZ = Math.max(1.5, Math.min(6.8, camZ));
        if (typeof panX === 'number') st.panX = Math.max(-2.4, Math.min(2.4, panX));
        if (typeof panY === 'number') st.panY = Math.max(-1.6, Math.min(1.8, panY));
      },
      setOrtho: function (on) { st.ortho = !!on; st.userInteracted = true; },
      setNavTool: function (tool) { st.navTool = tool === 'pan' ? 'pan' : (tool === 'orbit' ? 'orbit' : 'select'); },
      setAutoRotate: function (on) { st.autoRotate = !!on; if (on) st.userInteracted = false; },
      getCamera: function () { return { yaw: st.yaw, pitch: st.pitch, camZ: st.camZ, panX: st.panX, panY: st.panY, ortho: st.ortho }; },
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
          canvas.removeEventListener('contextmenu', onCtxMenu);
          canvas.removeEventListener('pointerdown', onDown);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerup', onUp);
          canvas.removeEventListener('pointercancel', onUp);
          if (opts.wheelZoom) canvas.removeEventListener('wheel', onWheel);
        }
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
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uCompareMode'), 0);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uLightMode'), 0);
      gl.uniform2f(gl.getUniformLocation(hoverProg, 'uWeathering'), 0.0, 0.0);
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
      var hlPart = gl.getAttribLocation(hoverProg, 'aPartId');
      if (hlPart >= 0) { gl.disableVertexAttribArray(hlPart); gl.vertexAttrib1f(hlPart, -1.0); }
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uPartPass'), 0);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uPartCount'), 1);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uSelectedPart'), 0);
      gl.uniform1i(gl.getUniformLocation(hoverProg, 'uSoloPart'), 0);
      gl.uniform1f(gl.getUniformLocation(hoverProg, 'uHiddenBits'), 0.0);
      gl.uniform1f(gl.getUniformLocation(hoverProg, 'uExplode'), 0.0);
      gl.uniform4fv(gl.getUniformLocation(hoverProg, 'uPartT1[0]'), new Float32Array([1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,0]));
      gl.uniform4fv(gl.getUniformLocation(hoverProg, 'uPartT2[0]'), new Float32Array(24));
      gl.uniform4fv(gl.getUniformLocation(hoverProg, 'uPartMat[0]'), new Float32Array([1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1, 1,1,1,-1]));
      gl.uniform1fv(gl.getUniformLocation(hoverProg, 'uPartTile[0]'), new Float32Array([1,1,1,1,1,1]));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.bIdx);
      gl.drawElements(gl.TRIANGLES, slot.idxCount, slot.idxType, 0);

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
    startHover: startHover,
    stopHover: stopHover
  };
})();

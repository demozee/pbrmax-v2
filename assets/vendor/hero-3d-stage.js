import * as THREE from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';

const MODEL_FILES = [
  // Inner sculptural hero gallery (0..9)
  { file: 'hero_01_stone_lantern.glb',    targetH: 5.10 },
  { file: 'hero_02_bronze_ding.glb',      targetH: 4.45 },
  { file: 'hero_03_scifi_lantern.glb',    targetH: 4.60 },
  { file: 'hero_04_carved_pillar.glb',    targetH: 5.35 },
  { file: 'hero_05_stone_lion.glb',       targetH: 4.75 },
  { file: 'hero_06_mecha_bust.glb',       targetH: 4.85 },
  { file: 'hero_07_vintage_camera.glb',   targetH: 4.35 },
  { file: 'hero_08_warrior_helmet.glb',   targetH: 4.75 },
  { file: 'hero_09_crystal_rock.glb',     targetH: 4.95 },
  { file: 'hero_10_armillary_sphere.glb', targetH: 5.10 },
  // Outer colossal megastructures & monumental vehicles (10..19) — spaciously placed in far corners
  { file: 'hero_11_temple_gate.glb',      targetH: 8.60 },
  { file: 'hero_12_gothic_spire.glb',     targetH: 9.60 },
  { file: 'hero_13_radar_array.glb',      targetH: 8.40 },
  { file: 'hero_14_giant_buddha.glb',     targetH: 8.80 },
  { file: 'hero_15_mars_rover.glb',       targetH: 5.20 },
  { file: 'hero_16_triumphal_arch.glb',   targetH: 8.40 },
  { file: 'hero_17_turbine_core.glb',     targetH: 6.80 },
  { file: 'hero_18_pagoda_tower.glb',     targetH: 9.80 },
  { file: 'hero_19_trex_skull.glb',       targetH: 6.40 },
  { file: 'hero_20_scifi_portal.glb',     targetH: 9.20 }
];

// Strictly 20 unique models spread generously across a 110-unit loop (22 units between same-side neighbors -> zero crowding)
const SLOTS = [
  // Inner gallery lane (10 sculptures, every 11 units alternating L/R)
  { idx:  5, x: -13.4, z:   9.0, s: 1.0, yaw:  0.32, outer: false },
  { idx:  4, x:  13.6, z:  20.0, s: 1.0, yaw: -0.34, outer: false },
  { idx:  9, x: -14.8, z:  31.0, s: 1.0, yaw:  0.25, outer: false },
  { idx:  8, x:  14.4, z:  42.0, s: 1.0, yaw: -0.28, outer: false },
  { idx:  6, x: -13.6, z:  53.0, s: 1.0, yaw:  0.38, outer: false },
  { idx:  7, x:  14.0, z:  64.0, s: 1.0, yaw: -0.30, outer: false },
  { idx:  0, x: -14.6, z:  75.0, s: 1.0, yaw:  0.26, outer: false },
  { idx:  1, x:  13.8, z:  86.0, s: 1.0, yaw: -0.32, outer: false },
  { idx:  3, x: -13.4, z:  97.0, s: 1.0, yaw:  0.34, outer: false },
  { idx:  2, x:  14.4, z: 108.0, s: 1.0, yaw: -0.22, outer: false },

  // Outer colossal corner mega-lane (10 monuments, offset +5.5 units & opposite side from inner neighbor -> zero visual overlap)
  { idx: 19, x:  27.0, z:  14.5, s: 1.0, yaw: -0.35, outer: true  }, // 科幻巨型星门环 (右外近)
  { idx: 17, x: -28.5, z:  25.5, s: 1.0, yaw:  0.28, outer: true  }, // 七层密檐宝塔 (左外中)
  { idx: 10, x:  31.5, z:  36.5, s: 1.0, yaw: -0.30, outer: true  }, // 东方古建重檐牌楼 (右外远)
  { idx: 11, x: -33.0, z:  47.5, s: 1.0, yaw:  0.22, outer: true  }, // 哥特式大教堂钟楼 (左外远)
  { idx: 13, x:  29.5, z:  58.5, s: 1.0, yaw: -0.25, outer: true  }, // 东方石窟大型坐佛
  { idx: 12, x: -28.0, z:  69.5, s: 1.0, yaw:  0.40, outer: true  }, // 科幻深空巨型雷达塔
  { idx: 16, x:  26.5, z:  80.5, s: 1.0, yaw: -0.38, outer: true  }, // 工业重型涡轮核心
  { idx: 15, x: -31.0, z:  91.5, s: 1.0, yaw:  0.30, outer: true  }, // 古罗马凯旋门
  { idx: 18, x:  27.5, z: 102.5, s: 1.0, yaw: -0.26, outer: true  }, // 博物馆暴龙头骨化石
  { idx: 14, x: -25.5, z:   3.5, s: 1.0, yaw:  0.42, outer: true  }  // 重型六轮星际装甲车
];

const MODEL_LOOP = 110;
const MODEL_SPEED = 1.25;

// Pure neutral monochrome dark clay shader (polygonOffset keeps crease wireframe razor-sharp with zero Z-fighting)
function createDarkClayMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    uniforms: {
      uFade: uniforms.uFade,
      uL1: { value: new THREE.Vector3(0.42, 0.78, 0.46).normalize() },
      uL2: { value: new THREE.Vector3(-0.62, 0.40, -0.67).normalize() }
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uFade;
      uniform vec3 uL1;
      uniform vec3 uL2;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec3 n = normalize(vNormalW);
        vec3 v = normalize(vViewDir);
        float ndotv = max(0.0, dot(n, v));
        float diff = max(0.0, dot(n, uL1));
        float backFill = max(0.0, dot(n, uL2)) * 0.55 + 0.45;
        float rim = pow(1.0 - ndotv, 2.2) * backFill;
        float hemi = 0.5 + 0.5 * n.y;
        float lum = 0.036 + hemi * 0.018 + diff * 0.095 + rim * 0.15;
        vec3 col = vec3(lum, lum, lum * 1.05);
        float vis = clamp(uFade, 0.0, 1.0);
        gl_FragColor = vec4(col * vis, smoothstep(0.0, 0.25, vis) * 0.97);
      }
    `
  });
}

function createUniformWireframeMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    wireframe: true,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uFade: uniforms.uFade
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying float vDepth;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vec4 mv = viewMatrix * worldPos;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uFade;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying float vDepth;
      void main() {
        float vis = clamp(uFade, 0.0, 1.0);
        float ndotv = max(0.0, dot(normalize(vNormalW), normalize(vViewDir)));
        // Gentle silhouette emphasis + depth anti-clump so all 10 models have 100% uniform fine wireframe
        float fresnel = 0.62 + 0.58 * pow(1.0 - ndotv, 1.35);
        float distAtten = mix(0.42, 1.05, smoothstep(36.0, 10.0, vDepth));
        float alpha = 0.044 * fresnel * distAtten * vis;
        gl_FragColor = vec4(0.92, 0.96, 1.0, alpha);
      }
    `
  });
}

export function createHero3DStage({ canvas, modelBaseUrl }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.5, 110);
  const camY = 7.4;
  const pitch = 0.36;
  camera.position.set(0, camY, 0);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(-pitch, 0, 0);

  const instances = [];
  let loadedCount = 0;
  let readySince = 0;
  let lastW = 0, lastH = 0, lastDpr = 0;

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  function buildClayWireframeTemplate(gltf, targetH, edgeAngle) {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const scale = targetH / Math.max(size.y, 0.001);
    const offset = new THREE.Vector3(-center.x * scale, -box.min.y * scale, -center.z * scale);

    // Extract clean shared mesh + architectural crease edge geometries (strips all color/PBR textures)
    const parts = [];
    root.traverse(function (obj) {
      if (obj.isMesh && obj.geometry) {
        const geo = obj.geometry;
        if (!geo.attributes.normal) geo.computeVertexNormals();
        // Discard any unused textures/materials from loaded GLB to save VRAM
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(function (m) {
            ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach(function (k) {
              if (m[k] && m[k].dispose) m[k].dispose();
            });
            if (m.dispose) m.dispose();
          });
        }
        // Reuse exact mesh geometry directly for uniform 3D topology wireframe across all models
        const m4 = obj.matrixWorld.clone();
        parts.push({ geo, matrix: m4 });
      }
    });

    return { parts, scale, offset };
  }

  function instantiateForModel(modelIdx, tmpl) {
    SLOTS.forEach(function (slot) {
      if (slot.idx !== modelIdx) return;
      const uniforms = { uFade: { value: 0.0 } };
      const clayMat = createDarkClayMaterial(uniforms);
      const wireMat = createUniformWireframeMaterial(uniforms);

      const group = new THREE.Group();
      const inner = new THREE.Group();
      inner.scale.setScalar(tmpl.scale);
      inner.position.copy(tmpl.offset);

      tmpl.parts.forEach(function (p) {
        const mesh = new THREE.Mesh(p.geo, clayMat);
        mesh.applyMatrix4(p.matrix);
        mesh.frustumCulled = false;
        inner.add(mesh);

        const wire = new THREE.Mesh(p.geo, wireMat);
        wire.applyMatrix4(p.matrix);
        wire.frustumCulled = false;
        inner.add(wire);
      });

      group.add(inner);
      group.scale.setScalar(slot.s);
      scene.add(group);
      instances.push({ slot, obj: group, uniforms });
    });
  }

  const base = modelBaseUrl.endsWith('/') ? modelBaseUrl : (modelBaseUrl + '/');
  MODEL_FILES.forEach(function (cfg, idx) {
    loader.load(
      base + cfg.file,
      function (gltf) {
        const tmpl = buildClayWireframeTemplate(gltf, cfg.targetH, cfg.edgeAngle);
        instantiateForModel(idx, tmpl);
        loadedCount++;
        if (loadedCount === 1) readySince = performance.now();
      },
      undefined,
      function (err) {
        console.warn('[PBRMAX Hero Clay] Failed to load', cfg.file, err);
      }
    );
  });

  function update(camZ, t, smoothP, modelVis, w, h, dpr) {
    if (!w || !h) return;
    const targetDpr = Math.min(2, dpr || 1);
    if (w !== lastW || h !== lastH || targetDpr !== lastDpr) {
      lastW = w; lastH = h; lastDpr = targetDpr;
      renderer.setPixelRatio(targetDpr);
      renderer.setSize(w, h, false);

      const focal = Math.max(w * 0.44, h * 0.90);
      camera.fov = 2 * Math.atan((h * 0.5) / focal) * (180 / Math.PI);
      camera.aspect = w / h;
      camera.setViewOffset(w, h, 0, Math.round(h * 0.12), w, h);
      camera.updateProjectionMatrix();
    }

    if (loadedCount === 0 || modelVis <= 0.01) {
      renderer.clear();
      return;
    }

    const bootFade = readySince ? Math.min(1, (performance.now() - readySince) / 550) : 0;
    const yDrop = -smoothP * 1.45;

    const travelZ = t * MODEL_SPEED;
    for (let i = 0; i < instances.length; i++) {
      const it = instances[i];
      const slot = it.slot;
      const dz = ((slot.z - travelZ) % MODEL_LOOP + MODEL_LOOP) % MODEL_LOOP;
      const farMax = slot.outer ? 50.0 : 42.0;
      const nearMin = slot.outer ? 9.5 : 6.8;

      if (dz <= nearMin || dz >= farMax) {
        it.obj.visible = false;
        continue;
      }

      const fadeIn  = Math.min(1, (farMax - dz) / (slot.outer ? 16.0 : 12.0));
      const fadeOut = Math.min(1, (dz - nearMin) / (slot.outer ? 5.5 : 4.2));
      const baseVis = slot.outer ? 0.68 : 0.90;
      const alpha = fadeIn * fadeOut * baseVis * modelVis * bootFade;

      if (alpha <= 0.015) {
        it.obj.visible = false;
        continue;
      }

      it.obj.visible = true;
      const xPush = (slot.x >= 0 ? 1 : -1) * smoothP * 2.8;
      it.obj.position.set(slot.x + xPush, yDrop, -dz);
      it.obj.rotation.y = slot.yaw + t * 0.055;
      it.uniforms.uFade.value = alpha;
    }

    renderer.render(scene, camera);
  }

  return {
    update,
    isReady: function () { return loadedCount > 0; },
    dispose: function () { renderer.dispose(); }
  };
}

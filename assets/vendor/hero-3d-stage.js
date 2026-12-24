import * as THREE from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';

const MODEL_FILES = [
  { file: 'hero_01_stone_lantern.glb',    targetH: 5.40, edgeAngle: 15 },
  { file: 'hero_02_bronze_ding.glb',      targetH: 4.65, edgeAngle: 15 },
  { file: 'hero_03_scifi_lantern.glb',    targetH: 4.80, edgeAngle: 14 },
  { file: 'hero_04_carved_pillar.glb',    targetH: 5.65, edgeAngle: 15 },
  { file: 'hero_05_stone_lion.glb',       targetH: 4.95, edgeAngle: 15 },
  { file: 'hero_06_mecha_bust.glb',       targetH: 5.10, edgeAngle: 14 },
  { file: 'hero_07_vintage_camera.glb',   targetH: 4.55, edgeAngle: 14 },
  { file: 'hero_08_warrior_helmet.glb',   targetH: 4.95, edgeAngle: 15 },
  { file: 'hero_09_crystal_rock.glb',     targetH: 5.20, edgeAngle: 15 },
  { file: 'hero_10_armillary_sphere.glb', targetH: 5.35, edgeAngle: 15 }
];

// Strictly 10 unique monumental sculptures (ZERO duplicates), staggered across a 60-unit gallery loop
const SLOTS = [
  { idx: 5, x: -13.8, z:  9.5, s: 1.0, yaw:  0.32 },
  { idx: 4, x:  14.2, z: 15.5, s: 1.0, yaw: -0.34 },
  { idx: 9, x: -16.0, z: 21.5, s: 1.0, yaw:  0.25 },
  { idx: 8, x:  15.6, z: 27.5, s: 1.0, yaw: -0.28 },
  { idx: 6, x: -14.2, z: 33.5, s: 1.0, yaw:  0.38 },
  { idx: 7, x:  14.6, z: 39.5, s: 1.0, yaw: -0.30 },
  { idx: 0, x: -15.6, z: 45.5, s: 1.0, yaw:  0.26 },
  { idx: 1, x:  14.4, z: 51.5, s: 1.0, yaw: -0.32 },
  { idx: 3, x: -14.0, z: 57.5, s: 1.0, yaw:  0.34 },
  { idx: 2, x:  15.2, z:  3.5, s: 1.0, yaw: -0.22 }
];

const MODEL_LOOP = 60;
const MODEL_SPEED = 1.15;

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

  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.5, 90);
  const camY = 4.85;
  const pitch = 0.27;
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

      const focal = Math.max(w * 0.44, h * 0.96);
      camera.fov = 2 * Math.atan((h * 0.5) / focal) * (180 / Math.PI);
      camera.aspect = w / h;
      camera.setViewOffset(w, h, 0, Math.round(h * 0.06), w, h);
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
      const farMax = 38.0, nearMin = 5.0;

      if (dz <= nearMin || dz >= farMax) {
        it.obj.visible = false;
        continue;
      }

      const fadeIn  = Math.min(1, (farMax - dz) / 10.5);
      const fadeOut = Math.min(1, (dz - nearMin) / 4.2);
      const alpha = fadeIn * fadeOut * 0.92 * modelVis * bootFade;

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

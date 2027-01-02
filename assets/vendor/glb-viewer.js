import * as THREE from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';
import { RoomEnvironment } from './RoomEnvironment.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';

const CLAY_MAT_BASE = { color: 0x70757e, roughness: 0.54, metalness: 0.12 };

function createStudioRenderer(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: Boolean(opts.preserveDrawingBuffer),
    powerPreference: 'high-performance'
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  return renderer;
}

export function mountGlbViewer(canvas, opts = {}) {
  if (!canvas || !opts.url) return null;

  const renderer = createStudioRenderer(canvas, opts);
  const scene = new THREE.Scene();

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 100);

  // Studio 3-point lighting rig
  const keyLight = new THREE.DirectionalLight(0xfffcf6, 1.45);
  keyLight.position.set(2.8, 4.2, 3.6);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xd8e6ff, 0.65);
  fillLight.position.set(-3.4, 2.0, 2.2);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xcfe8ff, 0.85);
  rimLight.position.set(-1.4, 3.2, -3.8);
  scene.add(rimLight);

  const hemiLight = new THREE.HemisphereLight(0xf2f4f8, 0x1e2026, 0.35);
  scene.add(hemiLight);

  const pivot = new THREE.Group();
  scene.add(pivot);

  let disposed = false;
  let rafId = 0;
  let curChannel = Number(opts.channel || 0);
  let curWire = Boolean(opts.wire);
  let curEnv = opts.env || 'studio';

  // Orbit state
  let yaw = typeof opts.initYaw === 'number' ? opts.initYaw : 0.45;
  let pitch = typeof opts.initPitch === 'number' ? opts.initPitch : 0.16;
  let targetYaw = yaw;
  let targetPitch = pitch;
  let dist = typeof opts.initDist === 'number' ? opts.initDist : 3.55;
  let targetDist = dist;
  let dragging = false;
  let userInteracted = false;
  let lastX = 0, lastY = 0;
  let loaded = false;

  const meshEntries = []; // { mesh, origMat, clayMat, aoMat, albedoMat, roughMat, normalMat, wireMat }

  function applyEnvPreset(mode) {
    curEnv = mode || 'studio';
    if (curEnv === 'outdoor') {
      keyLight.color.setHex(0xfff3de);
      keyLight.intensity = 1.85;
      fillLight.color.setHex(0xa8d4ff);
      fillLight.intensity = 0.85;
      rimLight.intensity = 0.75;
      hemiLight.intensity = 0.55;
      renderer.toneMappingExposure = 1.2;
    } else if (curEnv === 'night') {
      keyLight.color.setHex(0x8dbdff);
      keyLight.intensity = 1.05;
      fillLight.color.setHex(0x4b6a9c);
      fillLight.intensity = 0.5;
      rimLight.color.setHex(0x74e6c4);
      rimLight.intensity = 1.25;
      hemiLight.intensity = 0.18;
      renderer.toneMappingExposure = 0.92;
    } else {
      keyLight.color.setHex(0xfffcf6);
      keyLight.intensity = 1.45;
      fillLight.color.setHex(0xd8e6ff);
      fillLight.intensity = 0.65;
      rimLight.color.setHex(0xcfe8ff);
      rimLight.intensity = 0.85;
      hemiLight.intensity = 0.35;
      renderer.toneMappingExposure = 1.12;
    }
  }

  function syncMaterials() {
    for (let i = 0; i < meshEntries.length; i++) {
      const e = meshEntries[i];
      if (curWire) {
        e.mesh.material = e.wireMat;
      } else if (curChannel === 1) {
        e.mesh.material = e.albedoMat;
      } else if (curChannel === 2) {
        e.mesh.material = e.roughMat;
      } else if (curChannel === 3) {
        e.mesh.material = e.normalMat;
      } else if (curChannel === 4) {
        e.mesh.material = e.aoMat || e.clayMat;
      } else {
        e.mesh.material = e.origMat;
      }
    }
  }

  function buildMaterialSet(rawMat) {
    const hasTex = Boolean(rawMat && (rawMat.map || rawMat.normalMap || rawMat.roughnessMap || rawMat.metalnessMap));
    const origMat = hasTex ? rawMat : new THREE.MeshStandardMaterial({
      color: (rawMat && rawMat.color && rawMat.color.getHex() !== 0xffffff) ? rawMat.color.clone() : new THREE.Color(CLAY_MAT_BASE.color),
      roughness: CLAY_MAT_BASE.roughness,
      metalness: CLAY_MAT_BASE.metalness,
      envMapIntensity: 0.48
    });
    if (hasTex && origMat.envMapIntensity !== undefined) {
      origMat.envMapIntensity = 1.05;
    }
    const clayMat = new THREE.MeshStandardMaterial({
      color: 0xc2c6ce,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.65
    });
    const albedoMat = new THREE.MeshBasicMaterial({
      color: (origMat.map ? 0xffffff : (origMat.color ? origMat.color.clone() : 0xb8bcc4)),
      map: origMat.map || null
    });
    const makeChannelGrayMat = (tex, chan) => new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; void main(){ float v = texture2D(uMap, vUv).' + chan + '; gl_FragColor = vec4(vec3(v), 1.0); }'
    });
    const roughMat = origMat.roughnessMap
      ? makeChannelGrayMat(origMat.roughnessMap, 'g')
      : new THREE.MeshBasicMaterial({
          color: new THREE.Color().setScalar(origMat.roughness ?? 0.55)
        });
    const aoMat = origMat.aoMap ? makeChannelGrayMat(origMat.aoMap, 'r') : null;
    const normalMat = new THREE.MeshNormalMaterial({
      flatShading: false,
      normalMap: origMat.normalMap || null
    });
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x8de4c7,
      wireframe: true,
      transparent: true,
      opacity: 0.75
    });
    return { origMat, clayMat, aoMat, albedoMat, roughMat, normalMat, wireMat, ownedOrig: !hasTex };
  }

  function resize() {
    if (disposed) return;
    const parent = canvas.parentElement;
    const w = Math.max(1, (parent && parent.clientWidth) || canvas.clientWidth || 640);
    const h = Math.max(1, (parent && parent.clientHeight) || canvas.clientHeight || 520);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  loader.load(
    opts.url,
    (gltf) => {
      if (disposed) return;
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const scale = 1.65 / maxDim;
      root.scale.setScalar(scale);
      root.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

      root.traverse((obj) => {
        if (obj.isMesh && obj.geometry) {
          if (!obj.geometry.attributes.normal) obj.geometry.computeVertexNormals();
          const rawMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          const set = buildMaterialSet(rawMat);
          meshEntries.push({ mesh: obj, ...set });
        }
      });

      pivot.add(root);
      loaded = true;
      syncMaterials();
      applyEnvPreset(curEnv);
      if (typeof opts.onLoad === 'function') opts.onLoad({ size, tris: meshEntries.length });
    },
    undefined,
    (err) => {
      console.warn('[PBRMAX GLB Viewer] Load error:', opts.url, err);
      if (typeof opts.onError === 'function') opts.onError(err);
    }
  );

  // Pointer & wheel interaction
  let panX = 0, panY = 0, isPanning = false;
  function onDown(e) {
    if (e.button !== 0 && e.button !== 2) return;
    dragging = true;
    isPanning = e.button === 2 || e.shiftKey;
    userInteracted = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = isPanning ? 'move' : 'grabbing';
  }
  function onMove(e) {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (isPanning) {
      panX = Math.max(-1.6, Math.min(1.6, panX - dx * 0.0028 * dist));
      panY = Math.max(-1.6, Math.min(1.6, panY + dy * 0.0028 * dist));
      return;
    }
    targetYaw += dx * 0.009;
    targetPitch = Math.max(-1.15, Math.min(1.15, targetPitch + dy * 0.007));
  }
  function onUp(e) {
    if (!dragging) return;
    dragging = false;
    isPanning = false;
    canvas.releasePointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grab';
  }
  function onWheel(e) {
    e.preventDefault();
    userInteracted = true;
    targetDist = Math.max(1.75, Math.min(5.6, targetDist + e.deltaY * 0.0022));
  }
  function onDblClick() {
    targetYaw = typeof opts.initYaw === 'number' ? opts.initYaw : 0.45;
    targetPitch = typeof opts.initPitch === 'number' ? opts.initPitch : 0.16;
    targetDist = typeof opts.initDist === 'number' ? opts.initDist : 3.55;
    panX = 0; panY = 0;
  }

  canvas.style.cursor = 'grab';
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDblClick);

  const ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
  if (ro && canvas.parentElement) ro.observe(canvas.parentElement);
  resize();

  let lastTs = performance.now();
  function tick(ts) {
    if (disposed) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (loaded && !dragging && opts.autoRotate !== false && !userInteracted) {
      targetYaw += dt * 0.34;
    }

    const k = Math.min(1, dt * 10);
    yaw += (targetYaw - yaw) * k;
    pitch += (targetPitch - pitch) * k;
    dist += (targetDist - dist) * k;

    const cp = Math.cos(pitch);
    camera.position.set(
      Math.sin(yaw) * cp * dist + panX,
      Math.sin(pitch) * dist + 0.05 + panY,
      Math.cos(yaw) * cp * dist
    );
    camera.lookAt(panX, panY, 0);

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);

  return {
    setChannel(ch) {
      curChannel = Number(ch || 0);
      syncMaterials();
    },
    setWire(w) {
      curWire = Boolean(w);
      syncMaterials();
    },
    setEnv(mode) {
      applyEnvPreset(mode);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDblClick);
      meshEntries.forEach((e) => {
        if (e.mesh.geometry) e.mesh.geometry.dispose();
        [e.clayMat, e.aoMat, e.albedoMat, e.roughMat, e.normalMat, e.wireMat].forEach((m) => m && m.dispose());
        if (e.ownedOrig && e.origMat) e.origMat.dispose();
      });
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    }
  };
}

export function mountMaterialSphere(canvas, opts = {}) {
  if (!canvas || !opts.maps || !opts.maps.albedo) return null;

  const renderer = createStudioRenderer(canvas, opts);
  const scene = new THREE.Scene();

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 100);

  const keyLight = new THREE.DirectionalLight(0xfffcf6, 1.65);
  keyLight.position.set(2.8, 3.8, 3.4);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xd8e6ff, 0.65);
  fillLight.position.set(-3.2, 1.6, 2.2);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xcfe8ff, 0.95);
  rimLight.position.set(-1.5, 2.8, -3.6);
  scene.add(rimLight);

  const hemiLight = new THREE.HemisphereLight(0xf2f4f8, 0x1c1c1c, 0.38);
  scene.add(hemiLight);

  const texLoader = new THREE.TextureLoader();
  const loadedTex = [];
  let pending = 0;
  let disposed = false;
  let loaded = false;

  function loadTex(url, isColor) {
    if (!url) return null;
    pending++;
    const tex = texLoader.load(
      url,
      () => {
        pending--;
        if (!disposed && pending <= 0 && !loaded) {
          loaded = true;
          if (typeof opts.onLoad === 'function') opts.onLoad({ isMaterial: true });
        }
      },
      undefined,
      () => {
        pending--;
        if (!disposed && pending <= 0 && !loaded) {
          loaded = true;
          if (typeof opts.onLoad === 'function') opts.onLoad({ isMaterial: true });
        }
      }
    );
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeatX || 2, opts.repeatY || 1);
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    loadedTex.push(tex);
    return tex;
  }

  const albedoTex = loadTex(opts.maps.albedo, true);
  const normalTex = loadTex(opts.maps.normal, false);
  const roughTex = loadTex(opts.maps.roughness, false);
  const aoTex = loadTex(opts.maps.ao, false);
  const dispTex = loadTex(opts.maps.displacement || opts.maps.disp, false);

  const geom = new THREE.SphereGeometry(0.84, 128, 96);
  geom.setAttribute('uv2', new THREE.BufferAttribute(geom.attributes.uv.array, 2));

  const origMat = new THREE.MeshStandardMaterial({
    map: albedoTex,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: roughTex,
    roughness: 1.0,
    metalness: 0.0,
    aoMap: aoTex,
    aoMapIntensity: 0.85,
    displacementMap: dispTex,
    displacementScale: dispTex ? 0.048 : 0,
    displacementBias: dispTex ? -0.024 : 0,
    envMapIntensity: 0.95
  });
  const clayMat = new THREE.MeshStandardMaterial({
    color: 0xc2c6ce,
    roughness: 0.72,
    metalness: 0.02,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(1.0, 1.0),
    displacementMap: dispTex,
    displacementScale: dispTex ? 0.048 : 0,
    displacementBias: dispTex ? -0.024 : 0,
    envMapIntensity: 0.65
  });
  const albedoMat = new THREE.MeshBasicMaterial({ map: albedoTex });
  const roughMat = new THREE.MeshBasicMaterial({ map: roughTex || albedoTex });
  const normalMat = new THREE.MeshBasicMaterial({ map: normalTex || albedoTex });
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x8de4c7,
    wireframe: true,
    transparent: true,
    opacity: 0.65
  });

  const sphere = new THREE.Mesh(geom, origMat);
  scene.add(sphere);

  let rafId = 0;
  let curChannel = Number(opts.channel || 0);
  let curWire = Boolean(opts.wire);
  let curEnv = opts.env || 'studio';
  let yaw = typeof opts.initYaw === 'number' ? opts.initYaw : 0.35;
  let pitch = typeof opts.initPitch === 'number' ? opts.initPitch : 0.12;
  let targetYaw = yaw;
  let targetPitch = pitch;
  let dist = typeof opts.initDist === 'number' ? opts.initDist : 3.25;
  let targetDist = dist;
  let dragging = false;
  let userInteracted = false;
  let lastX = 0, lastY = 0;

  function applyEnvPreset(mode) {
    curEnv = mode || 'studio';
    if (curEnv === 'outdoor') {
      keyLight.color.setHex(0xfff3de); keyLight.intensity = 2.0;
      fillLight.color.setHex(0xa8d4ff); fillLight.intensity = 0.85;
      rimLight.intensity = 0.75; hemiLight.intensity = 0.55;
      renderer.toneMappingExposure = 1.18;
    } else if (curEnv === 'night') {
      keyLight.color.setHex(0x8dbdff); keyLight.intensity = 1.15;
      fillLight.color.setHex(0x4b6a9c); fillLight.intensity = 0.5;
      rimLight.color.setHex(0x74e6c4); rimLight.intensity = 1.3;
      hemiLight.intensity = 0.2; renderer.toneMappingExposure = 0.94;
    } else {
      keyLight.color.setHex(0xfffcf6); keyLight.intensity = 1.65;
      fillLight.color.setHex(0xd8e6ff); fillLight.intensity = 0.65;
      rimLight.color.setHex(0xcfe8ff); rimLight.intensity = 0.95;
      hemiLight.intensity = 0.38; renderer.toneMappingExposure = 1.12;
    }
  }

  function syncMaterials() {
    if (curWire) sphere.material = wireMat;
    else if (curChannel === 1) sphere.material = albedoMat;
    else if (curChannel === 2) sphere.material = roughMat;
    else if (curChannel === 3) sphere.material = normalMat;
    else if (curChannel === 4) sphere.material = clayMat;
    else sphere.material = origMat;
  }

  function resize() {
    if (disposed) return;
    const parent = canvas.parentElement;
    const w = Math.max(1, (parent && parent.clientWidth) || canvas.clientWidth || 640);
    const h = Math.max(1, (parent && parent.clientHeight) || canvas.clientHeight || 520);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function onDown(e) {
    if (e.button !== 0) return;
    dragging = true; userInteracted = true; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId); canvas.style.cursor = 'grabbing';
  }
  function onMove(e) {
    if (!dragging) return;
    const dx = e.clientX - lastX; const dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    targetYaw += dx * 0.009;
    targetPitch = Math.max(-1.15, Math.min(1.15, targetPitch + dy * 0.007));
  }
  function onUp(e) {
    if (!dragging) return;
    dragging = false; canvas.releasePointerCapture?.(e.pointerId); canvas.style.cursor = 'grab';
  }
  function onWheel(e) {
    e.preventDefault(); userInteracted = true;
    targetDist = Math.max(1.8, Math.min(5.2, targetDist + e.deltaY * 0.0022));
  }
  function onDblClick() {
    targetYaw = typeof opts.initYaw === 'number' ? opts.initYaw : 0.35;
    targetPitch = typeof opts.initPitch === 'number' ? opts.initPitch : 0.12;
    targetDist = typeof opts.initDist === 'number' ? opts.initDist : 3.25;
  }

  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDblClick);

  const ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
  if (ro && canvas.parentElement) ro.observe(canvas.parentElement);
  resize();
  syncMaterials();
  applyEnvPreset(curEnv);

  let lastTs = performance.now();
  function tick(ts) {
    if (disposed) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (loaded && !dragging && opts.autoRotate !== false && !userInteracted) {
      targetYaw += dt * 0.28;
    }
    const k = Math.min(1, dt * 10);
    yaw += (targetYaw - yaw) * k;
    pitch += (targetPitch - pitch) * k;
    dist += (targetDist - dist) * k;
    const cp = Math.cos(pitch);
    camera.position.set(Math.sin(yaw) * cp * dist, Math.sin(pitch) * dist, Math.cos(yaw) * cp * dist);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);

  return {
    setChannel(ch) { curChannel = Number(ch || 0); syncMaterials(); },
    setWire(w) { curWire = Boolean(w); syncMaterials(); },
    setEnv(mode) { applyEnvPreset(mode); },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDblClick);
      geom.dispose();
      [origMat, clayMat, albedoMat, roughMat, normalMat, wireMat].forEach((m) => m.dispose());
      loadedTex.forEach((t) => t.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    }
  };
}

window.PBRMAX_GLB_VIEWER = { mount: mountGlbViewer, mountMaterial: mountMaterialSphere };

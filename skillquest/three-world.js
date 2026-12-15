/**
 * SkillQuest — Three.js 3D Engine & WebGL Fallback Manager (three-world.js)
 * Loads Three.js r128 from cdnjs (global window.THREE, zero build step).
 * Features:
 *  1) Home Hero 3D floating fantasy island, glowing crystal, drifting clouds, particles & mouse/touch parallax
 *  2) World Map 3D low-poly skill-category islands & clickable hero pillars with orbit controls & hover tooltips
 *  3) Quest Launch 3D animations (Duo fly & spark burst, Party rotating triangle beams, Guild mentor orbit)
 *  4) Quest Completion 3D treasure chest opening with floating badge reveal (strictly non-monetary)
 *  5) Graceful 2D fallback when WebGL is unavailable + persisted "Reduce effects" toggle
 */

import { CATEGORY_META, SKILL_CATEGORIES, getLevelInfo } from "./data.js";

const REDUCE_EFFECTS_KEY = "skillquest_reduce_effects_v1";

/** Safely obtain global THREE from cdnjs script */
function getTHREE() {
  return /** @type {any} */ (window).THREE || null;
}

/* ==========================================================================
   Reduce Effects & WebGL Capability Detection
   ========================================================================== */

let _reduceEffects = loadReduceEffectsInitial();
const _reduceListeners = new Set();
let _webglStatusCache = null;

function loadReduceEffectsInitial() {
  try {
    const saved = localStorage.getItem(REDUCE_EFFECTS_KEY);
    if (saved === "true") return true;
    if (saved === "false") return false;
  } catch {
    // ignore storage errors
  }
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

export function getReduceEffects() {
  return _reduceEffects;
}

export function setReduceEffects(enabled) {
  _reduceEffects = Boolean(enabled);
  try {
    localStorage.setItem(REDUCE_EFFECTS_KEY, _reduceEffects ? "true" : "false");
  } catch {
    // ignore
  }
  syncReduceEffectsDom();
  _reduceListeners.forEach((fn) => {
    try {
      fn(_reduceEffects);
    } catch {
      // ignore
    }
  });
}

export function syncReduceEffectsDom() {
  document.body.classList.toggle("reduce-effects", _reduceEffects);
  document.querySelectorAll("[data-reduce-effects-toggle]").forEach((el) => {
    if (el instanceof HTMLInputElement) {
      el.checked = _reduceEffects;
    } else if (el instanceof HTMLButtonElement) {
      el.setAttribute("aria-pressed", String(_reduceEffects));
      el.classList.toggle("is-active", _reduceEffects);
    }
  });
}

export function onReduceEffectsChange(listener) {
  _reduceListeners.add(listener);
  return () => _reduceListeners.delete(listener);
}

export function detectWebGL() {
  if (_webglStatusCache) return _webglStatusCache;
  const THREE = getTHREE();
  if (!THREE) {
    _webglStatusCache = { available: false, isSoftware: false };
    return _webglStatusCache;
  }

  try {
    const testCanvas = document.createElement("canvas");
    const gl =
      testCanvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      testCanvas.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
      testCanvas.getContext("experimental-webgl");

    if (!gl) {
      _webglStatusCache = { available: false, isSoftware: false };
      return _webglStatusCache;
    }

    let rendererName = "";
    try {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        rendererName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
      }
    } catch {
      // ignore
    }

    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);
    _webglStatusCache = { available: true, isSoftware };
    return _webglStatusCache;
  } catch {
    _webglStatusCache = { available: false, isSoftware: false };
    return _webglStatusCache;
  }
}

/* ==========================================================================
   Three.js Helper Utilities (Color Space, Renderer, Disposal, Geometry)
   ========================================================================== */

function configureRenderer(renderer, container, { alpha = true, maxDpr = 2 } = {}) {
  const THREE = getTHREE();
  const dprCap = _reduceEffects ? 1 : Math.min(maxDpr, window.devicePixelRatio || 1);
  renderer.setPixelRatio(dprCap);
  const w = Math.max(100, container.clientWidth || 640);
  const h = Math.max(100, container.clientHeight || 400);
  renderer.setSize(w, h, false);

  if ("outputColorSpace" in renderer && THREE?.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  } else if ("outputEncoding" in renderer && THREE?.sRGBEncoding) {
    renderer.outputEncoding = THREE.sRGBEncoding;
  }
  if (THREE?.ACESFilmicToneMapping) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
  }
  if (alpha) {
    renderer.setClearColor(0x000000, 0);
  }
}

function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m && m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

function getHeroPrimaryCategory(hero) {
  const cat = hero?.offeredSkills?.[0]?.category;
  return SKILL_CATEGORIES.includes(cat) ? cat : "Other";
}

function hexToNumber(hexStr, fallback = 0xfbbf24) {
  if (!hexStr || typeof hexStr !== "string") return fallback;
  const parsed = Number.parseInt(hexStr.replace("#", ""), 16);
  return Number.isNaN(parsed) ? fallback : parsed;
}

/**
 * Create a composite 5-part low-poly RPG Hero Figure (never a bare primitive).
 */
function createProceduralHeroFigure(mainColorHex = 0x10b981, accentColorHex = 0xfbbf24, scale = 1) {
  const THREE = getTHREE();
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: mainColorHex,
    roughness: 0.45,
    metalness: 0.15,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColorHex,
    emissive: accentColorHex,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.4,
    flatShading: true,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    roughness: 0.55,
    flatShading: true,
  });

  // 1. Stone pedestal base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 6), trimMat);
  base.position.y = 0.07;
  group.add(base);

  // 2. Cloak / Torso cone
  const torso = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.72, 6), bodyMat);
  torso.position.y = 0.48;
  group.add(torso);

  // 3. Pauldron / Shoulder collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.055, 5, 8), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.72;
  group.add(collar);

  // 4. Head (faceted icosahedron)
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), skinMat);
  head.position.y = 0.94;
  group.add(head);

  // 5. Floating Class Crest Gem above head
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), trimMat);
  crest.position.y = 1.24;
  crest.userData.isCrest = true;
  group.add(crest);

  group.scale.setScalar(scale);
  return group;
}

/**
 * Create a composite low-poly cloud from 4 overlapping icosahedron puffs.
 */
function createLowPolyCloud(scale = 1) {
  const THREE = getTHREE();
  const cloud = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x3b2a6e,
    emissiveIntensity: 0.25,
    roughness: 0.85,
    flatShading: true,
    transparent: true,
    opacity: 0.88,
  });

  const puffs = [
    { x: 0, y: 0, z: 0, r: 0.52 },
    { x: -0.45, y: -0.08, z: 0.08, r: 0.38 },
    { x: 0.48, y: -0.05, z: -0.06, r: 0.42 },
    { x: 0.15, y: 0.2, z: 0.12, r: 0.34 },
  ];

  for (const p of puffs) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(p.r, 0), mat);
    mesh.position.set(p.x, p.y, p.z);
    cloud.add(mesh);
  }
  cloud.scale.setScalar(scale);
  return cloud;
}

/**
 * Create starfield / drifting dust particle system.
 */
function createSparkParticles(count, spreadX, spreadY, spreadZ, colorHexes = [0xfbbf24, 0x34d399, 0xa78bfa]) {
  const THREE = getTHREE();
  const actualCount = _reduceEffects ? Math.max(12, Math.floor(count * 0.28)) : count;
  const positions = new Float32Array(actualCount * 3);
  const colors = new Float32Array(actualCount * 3);
  const speeds = new Float32Array(actualCount);
  const c = new THREE.Color();

  for (let i = 0; i < actualCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spreadX;
    positions[i * 3 + 1] = (Math.random() - 0.5) * spreadY;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spreadZ;
    speeds[i] = 0.25 + Math.random() * 0.55;

    c.setHex(colorHexes[i % colorHexes.length]);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.11,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geom, mat);
  points.userData.speeds = speeds;
  points.userData.spreadY = spreadY;
  return points;
}

/* ==========================================================================
   1) HOME HERO 3D SCENE: Floating Fantasy Island + Crystal + Clouds + Parallax
   ========================================================================== */

let _homeController = null;

export function setHomeHero3DActive(isActive) {
  if (!_homeController) return;
  _homeController.setPaused(!isActive);
}

export function mountHomeIslandScene(containerEl) {
  if (!containerEl) return null;

  const THREE = getTHREE();
  const glInfo = detectWebGL();
  const fallbackEl = containerEl.parentElement?.querySelector(".artwork-fallback-2d");

  if (!THREE || !glInfo.available) {
    containerEl.hidden = true;
    if (fallbackEl instanceof HTMLElement) fallbackEl.hidden = false;
    return null;
  }

  if (_homeController) {
    _homeController.destroy();
    _homeController = null;
  }

  containerEl.hidden = false;
  if (fallbackEl instanceof HTMLElement) fallbackEl.hidden = true;
  containerEl.innerHTML = "";

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x110926, 0.042);

  const width = Math.max(240, containerEl.clientWidth || 480);
  const height = Math.max(240, containerEl.clientHeight || 320);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
  const baseCamPos = new THREE.Vector3(0, 2.35, 8.2);
  camera.position.copy(baseCamPos);
  camera.lookAt(0, 0.45, 0);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !_reduceEffects, alpha: true, powerPreference: "high-performance" });
  } catch {
    containerEl.hidden = true;
    if (fallbackEl instanceof HTMLElement) fallbackEl.hidden = false;
    return null;
  }

  configureRenderer(renderer, containerEl, { alpha: true, maxDpr: 2 });
  renderer.domElement.className = "three-canvas";
  containerEl.appendChild(renderer.domElement);

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0xc4b5fd, 0x1b113a, 1.05);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfef3c7, 1.45);
  keyLight.position.set(5, 8, 6);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x34d399, 0.85);
  rimLight.position.set(-6, 3, -5);
  scene.add(rimLight);

  const crystalLight = new THREE.PointLight(0x34d399, 1.8, 7);
  crystalLight.position.set(0, 1.8, 0);
  scene.add(crystalLight);

  // Floating Fantasy Island Group
  const islandGroup = new THREE.Group();
  scene.add(islandGroup);

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a6e,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true,
  });
  const darkRockMat = new THREE.MeshStandardMaterial({
    color: 0x241748,
    roughness: 0.92,
    flatShading: true,
  });
  const turfMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x064e3b,
    emissiveIntensity: 0.28,
    roughness: 0.72,
    flatShading: true,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.6,
    flatShading: true,
  });

  // Main rocky underside cone
  const islandCone = new THREE.Mesh(new THREE.ConeGeometry(2.35, 2.55, 7), rockMat);
  islandCone.rotation.x = Math.PI;
  islandCone.position.y = -1.25;
  islandGroup.add(islandCone);

  // Secondary lower rock spire
  const underSpire = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.75, 5), darkRockMat);
  underSpire.rotation.x = Math.PI;
  underSpire.position.set(0.35, -2.05, -0.2);
  islandGroup.add(underSpire);

  // Grassy/emerald plateau cap
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.42, 0.34, 7), turfMat);
  topCap.position.y = 0.08;
  islandGroup.add(topCap);

  // Upper tiered stone dais
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.28, 0.24, 6), darkRockMat);
  dais.position.y = 0.34;
  islandGroup.add(dais);

  // 4 Rune Pillars around the crystal
  const pillarPositions = [
    [1.38, 0.52, 0.45],
    [-1.35, 0.52, 0.55],
    [0.55, 0.52, -1.45],
    [-0.95, 0.52, -1.15],
  ];
  pillarPositions.forEach(([px, py, pz]) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.76, 5), darkRockMat);
    pillar.position.set(px, py, pz);
    islandGroup.add(pillar);

    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), goldMat);
    cap.position.set(px, py + 0.48, pz);
    islandGroup.add(cap);
  });

  // 3 Stylized low-poly cypress trees
  const treePositions = [
    [-1.55, 0.25, -0.35, 1.0],
    [1.55, 0.25, -0.55, 0.85],
    [0.85, 0.25, 1.25, 0.92],
  ];
  treePositions.forEach(([tx, ty, tz, s]) => {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.09, 0.4, 5),
      new THREE.MeshStandardMaterial({ color: 0x78350f, flatShading: true })
    );
    trunk.position.y = 0.2;
    tree.add(trunk);
    const leaves = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.82, 6),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.25, flatShading: true })
    );
    leaves.position.y = 0.68;
    tree.add(leaves);
    tree.position.set(tx, ty, tz);
    tree.scale.setScalar(s);
    islandGroup.add(tree);
  });

  // 2 Tiny orbiting floating satellite rocks
  const miniRocks = [];
  [
    { r: 2.95, y: -0.55, speed: 0.35, angle: 0.6, s: 0.38 },
    { r: 2.75, y: 0.35, speed: -0.28, angle: 3.4, s: 0.3 },
  ].forEach((cfg) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(cfg.s, 0), rockMat);
    rock.userData.orbit = cfg;
    scene.add(rock);
    miniRocks.push(rock);
  });

  // Glowing Central Crystal + Orbiting Rune Ring
  const crystalGroup = new THREE.Group();
  crystalGroup.position.set(0, 1.55, 0);
  islandGroup.add(crystalGroup);

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.95,
    roughness: 0.15,
    metalness: 0.25,
    flatShading: true,
    transparent: true,
    opacity: 0.92,
  });
  const mainCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), crystalMat);
  mainCrystal.scale.set(0.82, 1.38, 0.82);
  crystalGroup.add(mainCrystal);

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.035, 6, 28), goldMat);
  haloRing.rotation.x = Math.PI / 2.6;
  crystalGroup.add(haloRing);

  // Drifting Low-Poly Clouds
  const clouds = [];
  const cloudConfigs = [
    { x: -3.2, y: 1.9, z: -1.8, s: 0.85, speed: 0.28 },
    { x: 2.6, y: 2.25, z: -2.4, s: 0.72, speed: 0.22 },
    { x: -1.4, y: -1.5, z: 1.5, s: 0.55, speed: 0.32 },
    { x: 3.4, y: 0.35, z: 0.8, s: 0.62, speed: 0.19 },
  ];
  cloudConfigs.forEach((cfg) => {
    const c = createLowPolyCloud(cfg.s);
    c.position.set(cfg.x, cfg.y, cfg.z);
    c.userData.drift = cfg;
    scene.add(c);
    clouds.push(c);
  });

  // Floating Particles
  let particles = createSparkParticles(90, 9.5, 6.2, 6.5);
  scene.add(particles);

  // Mouse / Touch Parallax
  let targetParallaxX = 0;
  let targetParallaxY = 0;
  let curParallaxX = 0;
  let curParallaxY = 0;

  const panelEl = containerEl.closest(".hero-artwork-panel") || containerEl;
  const onPointerMove = (e) => {
    if (_reduceEffects) {
      targetParallaxX = 0;
      targetParallaxY = 0;
      return;
    }
    const rect = panelEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    targetParallaxX = Math.max(-1, Math.min(1, nx)) * 0.75;
    targetParallaxY = Math.max(-1, Math.min(1, ny)) * -0.45;
  };
  const onPointerLeave = () => {
    targetParallaxX = 0;
    targetParallaxY = 0;
  };
  panelEl.addEventListener("pointermove", onPointerMove);
  panelEl.addEventListener("pointerleave", onPointerLeave);

  // Resize Handling
  const handleResize = () => {
    const w = Math.max(200, containerEl.clientWidth || 480);
    const h = Math.max(200, containerEl.clientHeight || 320);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(_reduceEffects ? 1 : Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
  };
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(handleResize) : null;
  if (ro) ro.observe(containerEl);
  window.addEventListener("resize", handleResize);

  // Context Loss Fallback
  const onContextLost = (ev) => {
    ev.preventDefault();
    containerEl.hidden = true;
    if (fallbackEl instanceof HTMLElement) fallbackEl.hidden = false;
    setPaused(true);
  };
  renderer.domElement.addEventListener("webglcontextlost", onContextLost);

  // Animation Loop
  const clock = new THREE.Clock();
  let rafId = 0;
  let paused = false;
  let elapsedTotal = 0;

  function tick() {
    if (paused) return;
    rafId = window.requestAnimationFrame(tick);

    const dt = Math.min(clock.getDelta(), 0.1);
    const speedMult = _reduceEffects ? 0.35 : 1;
    elapsedTotal += dt * speedMult;

    // Island gentle levitation + rotation
    islandGroup.position.y = Math.sin(elapsedTotal * 1.15) * 0.14;
    islandGroup.rotation.y = Math.sin(elapsedTotal * 0.25) * 0.18 + elapsedTotal * 0.08;

    // Crystal hover & spin
    crystalGroup.position.y = 1.55 + Math.sin(elapsedTotal * 2.1) * 0.12;
    mainCrystal.rotation.y = elapsedTotal * 0.85;
    haloRing.rotation.z = elapsedTotal * 0.65;
    haloRing.rotation.y = Math.sin(elapsedTotal * 0.9) * 0.25;
    crystalLight.intensity = 1.55 + Math.sin(elapsedTotal * 3.0) * 0.35;

    // Orbiting mini rocks
    for (const rock of miniRocks) {
      const o = rock.userData.orbit;
      const a = o.angle + elapsedTotal * o.speed;
      rock.position.set(
        Math.cos(a) * o.r,
        o.y + Math.sin(elapsedTotal * 1.4 + o.angle) * 0.15,
        Math.sin(a) * o.r
      );
      rock.rotation.y += dt * 0.5 * speedMult;
    }

    // Drifting clouds
    for (const c of clouds) {
      const cfg = c.userData.drift;
      c.position.x += dt * cfg.speed * speedMult;
      if (c.position.x > 5.2) c.position.x = -5.2;
    }

    // Floating particles
    if (particles && particles.geometry.attributes.position) {
      const posAttr = particles.geometry.attributes.position;
      const speeds = particles.userData.speeds;
      const halfY = particles.userData.spreadY * 0.5;
      for (let i = 0; i < posAttr.count; i++) {
        let py = posAttr.getY(i) + dt * speeds[i] * speedMult;
        if (py > halfY) py = -halfY;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }

    // Subtle damped camera parallax
    curParallaxX += (targetParallaxX - curParallaxX) * Math.min(1, dt * 6);
    curParallaxY += (targetParallaxY - curParallaxY) * Math.min(1, dt * 6);
    camera.position.x = baseCamPos.x + curParallaxX;
    camera.position.y = baseCamPos.y + curParallaxY;
    camera.lookAt(0, 0.45, 0);

    renderer.render(scene, camera);
  }

  function setPaused(nextPaused) {
    if (paused === nextPaused) return;
    paused = nextPaused;
    if (paused) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    } else {
      clock.getDelta();
      rafId = window.requestAnimationFrame(tick);
    }
  }

  const unsubReduce = onReduceEffectsChange((reduced) => {
    renderer.setPixelRatio(reduced ? 1 : Math.min(2, window.devicePixelRatio || 1));
    scene.remove(particles);
    disposeObject3D(particles);
    particles = createSparkParticles(90, 9.5, 6.2, 6.5);
    scene.add(particles);
  });

  function destroy() {
    setPaused(true);
    unsubReduce();
    panelEl.removeEventListener("pointermove", onPointerMove);
    panelEl.removeEventListener("pointerleave", onPointerLeave);
    window.removeEventListener("resize", handleResize);
    if (ro) ro.disconnect();
    renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
    disposeObject3D(scene);
    renderer.dispose();
    containerEl.innerHTML = "";
  }

  rafId = window.requestAnimationFrame(tick);
  _homeController = { setPaused, destroy };
  return _homeController;
}

/* ==========================================================================
   2) WORLD MAP 3D SCENE: Low-Poly Region Islands + Hero Pillars + Orbit Controls
   ========================================================================== */

let _mapController = null;

export function setWorldMap3DActive(isActive) {
  if (!_mapController) return;
  _mapController.setPaused(!isActive);
}

export function mountWorldMapScene(
  containerEl,
  { heroes = [], selectedCategory = "Programming", onHoverHero, onSelectHero, onSelectCategory, onWebGLUnavailable } = {}
) {
  if (!containerEl) return null;

  const THREE = getTHREE();
  const glInfo = detectWebGL();
  if (!THREE || !glInfo.available) {
    if (onWebGLUnavailable) onWebGLUnavailable();
    return null;
  }

  if (_mapController) {
    _mapController.destroy();
    _mapController = null;
  }

  containerEl.innerHTML = "";

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0c061d, 0.024);

  const width = Math.max(300, containerEl.clientWidth || 720);
  const height = Math.max(320, containerEl.clientHeight || 480);

  const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !_reduceEffects, alpha: true, powerPreference: "high-performance" });
  } catch {
    if (onWebGLUnavailable) onWebGLUnavailable();
    return null;
  }

  configureRenderer(renderer, containerEl, { alpha: true, maxDpr: 2 });
  renderer.domElement.className = "three-canvas map-3d-canvas";
  containerEl.appendChild(renderer.domElement);

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0xd8b4fe, 0x160c2e, 1.1);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xfef3c7, 1.35);
  dirLight.position.set(10, 16, 10);
  scene.add(dirLight);

  const rimLight = new THREE.DirectionalLight(0x10b981, 0.75);
  rimLight.position.set(-12, 5, -9);
  scene.add(rimLight);

  // Group Heroes by Primary Skill Category
  const grouped = new Map();
  SKILL_CATEGORIES.forEach((cat) => grouped.set(cat, []));
  heroes.forEach((h) => {
    const cat = getHeroPrimaryCategory(h);
    grouped.get(cat).push(h);
  });

  // Central Guild Hub Island
  const hubGroup = new THREE.Group();
  const hubBase = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 2.3, 8),
    new THREE.MeshStandardMaterial({ color: 0x241748, roughness: 0.9, flatShading: true })
  );
  hubBase.rotation.x = Math.PI;
  hubBase.position.y = -1.15;
  hubGroup.add(hubBase);

  const hubTop = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.25, 0.35, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b2a6e, roughness: 0.75, flatShading: true })
  );
  hubGroup.add(hubTop);

  const hubBeacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.68, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      flatShading: true,
    })
  );
  hubBeacon.position.y = 1.25;
  hubGroup.add(hubBeacon);
  scene.add(hubGroup);

  // Create 7 Skill Category Region Islands arranged in a scenic archipelago ring
  const interactiveHeroMeshes = [];
  const interactiveRegionMeshes = [];
  const heroGroupEntries = [];
  const regionIslandMap = new Map();
  const ringRadius = 9.2;

  SKILL_CATEGORIES.forEach((category, idx) => {
    const angle = (idx / SKILL_CATEGORIES.length) * Math.PI * 2 - Math.PI / 2;
    const rx = Math.cos(angle) * ringRadius;
    const rz = Math.sin(angle) * ringRadius;
    const ry = Math.sin(idx * 1.7) * 0.42;

    const meta = CATEGORY_META[category] || { color: "#a78bfa", short: category };
    const catColor = hexToNumber(meta.color, 0xa78bfa);

    const regionGroup = new THREE.Group();
    regionGroup.position.set(rx, ry, rz);
    scene.add(regionGroup);
    regionIslandMap.set(category, regionGroup);

    const catHeroes = grouped.get(category) || [];
    const islandRadius = Math.max(2.35, 1.95 + Math.min(catHeroes.length, 5) * 0.28);

    const underRock = new THREE.Mesh(
      new THREE.ConeGeometry(islandRadius, 2.2, 7),
      new THREE.MeshStandardMaterial({ color: 0x221544, roughness: 0.9, flatShading: true })
    );
    underRock.rotation.x = Math.PI;
    underRock.position.y = -1.1;
    regionGroup.add(underRock);

    const plateau = new THREE.Mesh(
      new THREE.CylinderGeometry(islandRadius * 0.94, islandRadius, 0.34, 7),
      new THREE.MeshStandardMaterial({
        color: 0x2e1f5e,
        emissive: catColor,
        emissiveIntensity: category === selectedCategory ? 0.35 : 0.14,
        roughness: 0.72,
        flatShading: true,
      })
    );
    plateau.userData = { kind: "region", category };
    regionGroup.add(plateau);
    interactiveRegionMeshes.push(plateau);

    // Glowing Region Ring Trim
    const ringTrim = new THREE.Mesh(
      new THREE.TorusGeometry(islandRadius * 0.96, 0.055, 5, 24),
      new THREE.MeshStandardMaterial({
        color: catColor,
        emissive: catColor,
        emissiveIntensity: 0.65,
      })
    );
    ringTrim.rotation.x = Math.PI / 2;
    ringTrim.position.y = 0.17;
    regionGroup.add(ringTrim);

    // Ley-line energy bridge from Central Hub to Region Island
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.1, 0),
      new THREE.Vector3(rx * 0.5, Math.max(0.4, ry * 0.5 + 0.55), rz * 0.5),
      new THREE.Vector3(rx, ry + 0.12, rz),
    ]);
    const bridge = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 14, 0.04, 5, false),
      new THREE.MeshBasicMaterial({
        color: catColor,
        transparent: true,
        opacity: 0.45,
      })
    );
    scene.add(bridge);

    // Stationed Heroes as Glowing Pillars + Procedural Avatars
    catHeroes.forEach((hero, hIdx) => {
      const levelInfo = getLevelInfo(hero.xp);
      const count = catHeroes.length;
      const hAngle = count === 1 ? 0 : (hIdx / count) * Math.PI * 2;
      const hDist = count === 1 ? 0 : Math.min(islandRadius * 0.56, 0.95 + count * 0.16);
      const hx = Math.cos(hAngle) * hDist;
      const hz = Math.sin(hAngle) * hDist;

      const heroNode = new THREE.Group();
      heroNode.position.set(hx, 0.18, hz);
      regionGroup.add(heroNode);

      const pillarHeight = 0.55 + Math.min(levelInfo.level, 8) * 0.14;
      const pillarMat = new THREE.MeshStandardMaterial({
        color: catColor,
        emissive: catColor,
        emissiveIntensity: 0.48,
        roughness: 0.35,
        metalness: 0.25,
        flatShading: true,
      });
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.32, pillarHeight, 6),
        pillarMat
      );
      pillar.position.y = pillarHeight * 0.5;
      pillar.userData = { kind: "hero", hero, category, pillarMat };
      heroNode.add(pillar);
      interactiveHeroMeshes.push(pillar);

      const figure = createProceduralHeroFigure(catColor, 0xfbbf24, 0.56);
      figure.position.y = pillarHeight;
      figure.traverse((child) => {
        if (child.isMesh) {
          child.userData = { kind: "hero", hero, category, pillarMat };
          interactiveHeroMeshes.push(child);
        }
      });
      heroNode.add(figure);

      heroGroupEntries.push({
        hero,
        category,
        heroNode,
        figure,
        pillarMat,
        baseIntensity: 0.48,
      });
    });
  });

  // Ambient World Particles & Clouds
  let worldParticles = createSparkParticles(130, 28, 12, 28);
  scene.add(worldParticles);

  const mapClouds = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = createLowPolyCloud(0.9 + (i % 2) * 0.35);
    c.position.set(Math.cos(a) * 14.5, 2.4 + (i % 3) * 0.9, Math.sin(a) * 14.5);
    c.userData.angle = a;
    c.userData.radius = 14.5;
    scene.add(c);
    mapClouds.push(c);
  }

  // Smooth Spherical Orbit Controller (Drag to Rotate, Scroll to Zoom, Touch Drag)
  const orbitTarget = new THREE.Vector3(0, 0.6, 0);
  const desiredTarget = new THREE.Vector3(0, 0.6, 0);
  let sphericalRadius = 21.5;
  let desiredRadius = 21.5;
  let theta = 0.45;
  let desiredTheta = 0.45;
  let phi = 1.02;
  let desiredPhi = 1.02;

  let isDragging = false;
  let dragDistance = 0;
  let lastX = 0;
  let lastY = 0;

  const dom = renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hoveredHeroId = null;

  function focusCategory(cat) {
    const island = regionIslandMap.get(cat);
    if (!island) {
      desiredTarget.set(0, 0.6, 0);
      desiredRadius = 21.5;
      return;
    }
    desiredTarget.set(island.position.x * 0.55, island.position.y + 0.6, island.position.z * 0.55);
    desiredRadius = 15.5;
  }

  function resetCamera() {
    desiredTarget.set(0, 0.6, 0);
    desiredRadius = 21.5;
    desiredTheta = 0.45;
    desiredPhi = 1.02;
  }

  const updatePointerNdc = (clientX, clientY) => {
    const rect = dom.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  };

  const onPointerDown = (e) => {
    isDragging = true;
    dragDistance = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    dom.style.cursor = "grabbing";
  };

  const onPointerMove = (e) => {
    updatePointerNdc(e.clientX, e.clientY);

    if (isDragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      dragDistance += Math.abs(dx) + Math.abs(dy);
      lastX = e.clientX;
      lastY = e.clientY;

      desiredTheta -= dx * 0.0075;
      desiredPhi = Math.max(0.38, Math.min(1.38, desiredPhi - dy * 0.0065));
      return;
    }

    // Hover raycast
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(interactiveHeroMeshes, false);
    if (hits.length > 0) {
      const hitData = hits[0].object.userData;
      const hero = hitData?.hero;
      if (hero) {
        hoveredHeroId = hero.id;
        dom.style.cursor = "pointer";
        const rect = dom.getBoundingClientRect();
        if (onHoverHero) {
          onHoverHero(hero, hitData.category, e.clientX - rect.left, e.clientY - rect.top);
        }
        return;
      }
    }

    if (hoveredHeroId !== null) {
      hoveredHeroId = null;
      dom.style.cursor = "grab";
      if (onHoverHero) onHoverHero(null);
    }
  };

  const onPointerUp = (e) => {
    const wasClick = isDragging && dragDistance < 6;
    isDragging = false;
    dom.style.cursor = hoveredHeroId ? "pointer" : "grab";

    if (!wasClick) return;

    updatePointerNdc(e.clientX, e.clientY);
    raycaster.setFromCamera(pointer, camera);

    const heroHits = raycaster.intersectObjects(interactiveHeroMeshes, false);
    if (heroHits.length > 0 && heroHits[0].object.userData?.hero) {
      const { hero, category } = heroHits[0].object.userData;
      if (onSelectCategory) onSelectCategory(category);
      if (onSelectHero) onSelectHero(hero);
      return;
    }

    const regionHits = raycaster.intersectObjects(interactiveRegionMeshes, false);
    if (regionHits.length > 0 && regionHits[0].object.userData?.category) {
      const cat = regionHits[0].object.userData.category;
      focusCategory(cat);
      if (onSelectCategory) onSelectCategory(cat);
    }
  };

  const onPointerLeave = () => {
    isDragging = false;
    hoveredHeroId = null;
    dom.style.cursor = "grab";
    if (onHoverHero) onHoverHero(null);
  };

  const onWheel = (e) => {
    e.preventDefault();
    desiredRadius = Math.max(8.5, Math.min(32, desiredRadius + e.deltaY * 0.015));
  };

  dom.style.cursor = "grab";
  dom.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  dom.addEventListener("pointerleave", onPointerLeave);
  dom.addEventListener("wheel", onWheel, { passive: false });

  // Resize Handling
  const handleResize = () => {
    const w = Math.max(240, containerEl.clientWidth || 720);
    const h = Math.max(280, containerEl.clientHeight || 480);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(_reduceEffects ? 1 : Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
  };
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(handleResize) : null;
  if (ro) ro.observe(containerEl);
  window.addEventListener("resize", handleResize);

  const onContextLost = (ev) => {
    ev.preventDefault();
    setPaused(true);
    if (onWebGLUnavailable) onWebGLUnavailable();
  };
  dom.addEventListener("webglcontextlost", onContextLost);

  // Animation Loop
  const clock = new THREE.Clock();
  let rafId = 0;
  let paused = false;
  let elapsed = 0;

  function tick() {
    if (paused) return;
    rafId = window.requestAnimationFrame(tick);

    const dt = Math.min(clock.getDelta(), 0.1);
    const speedMult = _reduceEffects ? 0.35 : 1;
    elapsed += dt * speedMult;

    // Smooth camera orbit damping
    const damp = Math.min(1, dt * 8);
    theta += (desiredTheta - theta) * damp;
    phi += (desiredPhi - phi) * damp;
    sphericalRadius += (desiredRadius - sphericalRadius) * damp;
    orbitTarget.lerp(desiredTarget, damp);

    camera.position.set(
      orbitTarget.x + sphericalRadius * Math.sin(phi) * Math.sin(theta),
      orbitTarget.y + sphericalRadius * Math.cos(phi),
      orbitTarget.z + sphericalRadius * Math.sin(phi) * Math.cos(theta)
    );
    camera.lookAt(orbitTarget);

    // Hub crystal rotation
    hubBeacon.rotation.y = elapsed * 0.9;
    hubBeacon.position.y = 1.25 + Math.sin(elapsed * 2) * 0.12;

    // Hero hover highlight & subtle crest bob
    for (const entry of heroGroupEntries) {
      const isHovered = hoveredHeroId === entry.hero.id;
      const targetScale = isHovered ? 1.18 : 1;
      entry.figure.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale).multiplyScalar(0.56), Math.min(1, dt * 10));
      entry.pillarMat.emissiveIntensity = isHovered ? 1.2 : entry.baseIntensity;
      entry.figure.rotation.y += dt * (isHovered ? 1.8 : 0.45) * speedMult;
    }

    // Drift clouds gently
    for (const c of mapClouds) {
      c.userData.angle += dt * 0.045 * speedMult;
      c.position.x = Math.cos(c.userData.angle) * c.userData.radius;
      c.position.z = Math.sin(c.userData.angle) * c.userData.radius;
    }

    // Ambient particles
    if (worldParticles && worldParticles.geometry.attributes.position) {
      const posAttr = worldParticles.geometry.attributes.position;
      const speeds = worldParticles.userData.speeds;
      const halfY = worldParticles.userData.spreadY * 0.5;
      for (let i = 0; i < posAttr.count; i++) {
        let py = posAttr.getY(i) + dt * speeds[i] * speedMult;
        if (py > halfY) py = -halfY;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }

    renderer.render(scene, camera);
  }

  function setPaused(nextPaused) {
    if (paused === nextPaused) return;
    paused = nextPaused;
    if (paused) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    } else {
      clock.getDelta();
      rafId = window.requestAnimationFrame(tick);
    }
  }

  const unsubReduce = onReduceEffectsChange((reduced) => {
    renderer.setPixelRatio(reduced ? 1 : Math.min(2, window.devicePixelRatio || 1));
    scene.remove(worldParticles);
    disposeObject3D(worldParticles);
    worldParticles = createSparkParticles(130, 28, 12, 28);
    scene.add(worldParticles);
  });

  function destroy() {
    setPaused(true);
    unsubReduce();
    dom.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    dom.removeEventListener("pointerleave", onPointerLeave);
    dom.removeEventListener("wheel", onWheel);
    window.removeEventListener("resize", handleResize);
    if (ro) ro.disconnect();
    dom.removeEventListener("webglcontextlost", onContextLost);
    disposeObject3D(scene);
    renderer.dispose();
    containerEl.innerHTML = "";
  }

  function nudgeCamera(dTheta = 0, dPhi = 0, dRadius = 0) {
    desiredTheta += dTheta;
    desiredPhi = Math.max(0.38, Math.min(1.38, desiredPhi + dPhi));
    desiredRadius = Math.max(8.5, Math.min(32, desiredRadius + dRadius));
  }

  rafId = window.requestAnimationFrame(tick);
  _mapController = { setPaused, focusCategory, resetCamera, nudgeCamera, destroy };
  return _mapController;
}

export function focusWorldMapCategory(category) {
  if (_mapController) _mapController.focusCategory(category);
}

export function resetWorldMapCamera() {
  if (_mapController) _mapController.resetCamera();
}

export function nudgeWorldMapCamera(dTheta = 0, dPhi = 0, dRadius = 0) {
  if (_mapController) _mapController.nudgeCamera(dTheta, dPhi, dRadius);
}

/* ==========================================================================
   3) QUEST LAUNCH 3D ANIMATIONS (Duo / Party / Guild)
   ========================================================================== */

let _questAnimActiveCleanup = null;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function playQuestLaunch3D({ mode = "duo", title = "Quest Launched", participants = [], onDone } = {}) {
  if (_questAnimActiveCleanup) {
    _questAnimActiveCleanup();
    _questAnimActiveCleanup = null;
  }

  const root = document.getElementById("quest-3d-root");
  if (!root) {
    if (onDone) onDone();
    return;
  }

  const THREE = getTHREE();
  const glInfo = detectWebGL();

  const modeLabel =
    mode === "party"
      ? "Party Quest · 3-Hero Ring"
      : mode === "guild"
        ? "Guild Class · Mentor Circle"
        : "Duo Quest · 1v1 Convergence";

  const subCopy =
    mode === "party"
      ? "Three heroes link into a rotating energy triangle!"
      : mode === "guild"
        ? "Mentor ascends the rune dais as guild learners gather in orbit!"
        : "Two heroes converge across campus in a burst of arcane sparks!";

  root.innerHTML = `
    <div class="celebration-overlay quest-3d-overlay" role="dialog" aria-modal="true" aria-labelledby="quest-3d-title">
      <div class="celebration-card quest-3d-card glass-panel">
        <span class="pixel-badge ${mode === "party" ? "badge-gold" : mode === "guild" ? "badge-purple" : "badge-emerald"}">${escapeHtml(modeLabel)}</span>
        <h2 id="quest-3d-title" class="celebration-title">${escapeHtml(title)}</h2>
        <div id="quest-3d-canvas-stage" class="quest-3d-canvas-stage">
          <div class="quest-3d-fallback-2d" hidden>
            <div class="quest-2d-avatars">
              ${participants.slice(0, 5).map((p) => `<span class="quest-2d-chip">${escapeHtml(p.avatar || "🛡️")} ${escapeHtml((p.name || "Hero").split(" ")[0])}</span>`).join("")}
            </div>
          </div>
        </div>
        <p class="muted-meta" style="margin:10px 0 0;">${escapeHtml(subCopy)}</p>
        <div style="margin-top:14px; display:flex; justify-content:center; gap:10px;">
          <button type="button" class="btn btn-gold btn-sm" id="quest-3d-continue-btn">Continue to Quest Log</button>
        </div>
      </div>
    </div>
  `;

  const stageEl = document.getElementById("quest-3d-canvas-stage");
  const fallback2d = stageEl?.querySelector(".quest-3d-fallback-2d");
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let rafId = 0;
  let autoTimer = 0;
  let renderer = null;
  let scene = null;

  const onEscapeKey = (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      finish();
    }
  };
  document.addEventListener("keydown", onEscapeKey);

  const finish = () => {
    document.removeEventListener("keydown", onEscapeKey);
    window.clearTimeout(autoTimer);
    window.cancelAnimationFrame(rafId);
    if (scene) disposeObject3D(scene);
    if (renderer) renderer.dispose();
    root.innerHTML = "";
    _questAnimActiveCleanup = null;
    if (previousFocus && document.contains(previousFocus)) {
      previousFocus.focus();
    }
    if (onDone) onDone();
  };

  _questAnimActiveCleanup = () => {
    document.removeEventListener("keydown", onEscapeKey);
    window.clearTimeout(autoTimer);
    window.cancelAnimationFrame(rafId);
    if (scene) disposeObject3D(scene);
    if (renderer) renderer.dispose();
    root.innerHTML = "";
  };

  const continueBtn = document.getElementById("quest-3d-continue-btn");
  continueBtn?.addEventListener("click", finish);
  continueBtn?.focus();
  root.querySelector(".quest-3d-overlay")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) finish();
  });

  // Graceful 2D fallback if WebGL is unavailable
  if (!THREE || !glInfo.available || !stageEl) {
    if (fallback2d instanceof HTMLElement) fallback2d.hidden = false;
    autoTimer = window.setTimeout(finish, _reduceEffects ? 1300 : 2100);
    return;
  }

  scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, stageEl.clientWidth / Math.max(1, stageEl.clientHeight), 0.1, 60);
  camera.position.set(0, 2.7, 7.2);
  camera.lookAt(0, 0.5, 0);

  try {
    renderer = new THREE.WebGLRenderer({ antialias: !_reduceEffects, alpha: true });
  } catch {
    if (fallback2d instanceof HTMLElement) fallback2d.hidden = false;
    autoTimer = window.setTimeout(finish, 1800);
    return;
  }

  configureRenderer(renderer, stageEl, { alpha: true, maxDpr: 2 });
  renderer.domElement.className = "three-canvas";
  stageEl.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xc4b5fd, 0x110926, 1.1));
  const keyLight = new THREE.DirectionalLight(0xfef3c7, 1.4);
  keyLight.position.set(4, 7, 5);
  scene.add(keyLight);

  const floorDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.6, 0.18, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e1342, roughness: 0.75, flatShading: true })
  );
  floorDisc.position.y = -0.1;
  scene.add(floorDisc);

  const clock = new THREE.Clock();
  let t = 0;

  // Mode-specific 3D choreography
  let updateScene = () => {};

  if (mode === "duo") {
    const heroA = createProceduralHeroFigure(0x10b981, 0xfbbf24, 0.95);
    const heroB = createProceduralHeroFigure(0xa78bfa, 0x34d399, 0.95);
    heroA.position.set(-3.2, 0.15, 0);
    heroB.position.set(3.2, 0.15, 0);
    scene.add(heroA, heroB);

    // Radial spark burst particles
    const burstCount = _reduceEffects ? 28 : 90;
    const pos = new Float32Array(burstCount * 3);
    const vels = [];
    const col = new Float32Array(burstCount * 3);
    const tmpCol = new THREE.Color();
    for (let i = 0; i < burstCount; i++) {
      pos[i * 3] = 0;
      pos[i * 3 + 1] = 0.7;
      pos[i * 3 + 2] = 0;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const spd = 1.6 + Math.random() * 2.8;
      vels.push(new THREE.Vector3(Math.sin(phi) * Math.cos(theta) * spd, Math.cos(phi) * spd * 0.7 + 0.8, Math.sin(phi) * Math.sin(theta) * spd));
      tmpCol.setHex(i % 2 === 0 ? 0xfbbf24 : 0x34d399);
      col[i * 3] = tmpCol.r;
      col[i * 3 + 1] = tmpCol.g;
      col[i * 3 + 2] = tmpCol.b;
    }
    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    burstGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const burstMat = new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending });
    const burstPts = new THREE.Points(burstGeo, burstMat);
    scene.add(burstPts);

    const ringShock = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.04, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0 })
    );
    ringShock.rotation.x = Math.PI / 2;
    ringShock.position.y = 0.55;
    scene.add(ringShock);

    updateScene = (dt, elapsed) => {
      const flyProgress = Math.min(1, elapsed / 1.05);
      const ease = 1 - Math.pow(1 - flyProgress, 3);
      const sep = 3.1 * (1 - ease) + 0.65 * ease;
      const arcY = Math.sin(flyProgress * Math.PI) * 1.15;

      heroA.position.set(-sep, 0.1 + arcY, 0);
      heroB.position.set(sep, 0.1 + arcY, 0);
      heroA.rotation.y = Math.PI / 2 + elapsed * 1.2;
      heroB.rotation.y = -Math.PI / 2 - elapsed * 1.2;

      if (elapsed >= 0.95) {
        const bt = elapsed - 0.95;
        burstMat.opacity = Math.max(0, 1 - bt * 0.65);
        const attr = burstGeo.attributes.position;
        for (let i = 0; i < burstCount; i++) {
          attr.setXYZ(
            i,
            vels[i].x * bt,
            0.7 + vels[i].y * bt - 0.9 * bt * bt,
            vels[i].z * bt
          );
        }
        attr.needsUpdate = true;

        ringShock.material.opacity = Math.max(0, 0.95 - bt * 0.75);
        ringShock.scale.setScalar(1 + bt * 4.5);
      }
    };
  } else if (mode === "party") {
    const colors = [0x10b981, 0xfbbf24, 0xa78bfa];
    const triGroup = new THREE.Group();
    scene.add(triGroup);

    const triRadius = 2.05;
    const pts = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * triRadius;
      const pz = Math.sin(a) * triRadius;
      pts.push(new THREE.Vector3(px, 0.75, pz));

      const avatar = createProceduralHeroFigure(colors[i], 0xfbbf24, 0.9);
      avatar.position.set(px, 0.05, pz);
      avatar.lookAt(0, 0.05, 0);
      triGroup.add(avatar);
    }

    // 3 Glowing Energy Beams forming the rotating triangle
    const beams = [];
    for (let i = 0; i < 3; i++) {
      const start = pts[i];
      const end = pts[(i + 1) % 3];
      const curve = new THREE.CatmullRomCurve3([
        start,
        new THREE.Vector3((start.x + end.x) * 0.5, 1.15, (start.z + end.z) * 0.5),
        end,
      ]);
      const beamMat = new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.9 });
      const beam = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.055, 6, false), beamMat);
      triGroup.add(beam);
      beams.push(beamMat);
    }

    const centerGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x10b981, emissiveIntensity: 0.9, flatShading: true })
    );
    centerGem.position.y = 1.1;
    triGroup.add(centerGem);

    updateScene = (dt, elapsed) => {
      const appear = Math.min(1, elapsed / 0.7);
      triGroup.scale.setScalar(0.35 + 0.65 * appear);
      triGroup.rotation.y = elapsed * (_reduceEffects ? 0.5 : 1.1);
      centerGem.rotation.y = -elapsed * 1.8;
      beams.forEach((bm, idx) => {
        bm.opacity = 0.55 + Math.sin(elapsed * 5 + idx * 2) * 0.35;
      });
    };
  } else {
    // GUILD CLASS: Teacher on glowing platform + learners circling
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.35, 0.45, 8),
      new THREE.MeshStandardMaterial({
        color: 0x3b2a6e,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.55,
        flatShading: true,
      })
    );
    platform.position.y = 0.22;
    scene.add(platform);

    const runeRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.045, 6, 36),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.7 })
    );
    runeRing.rotation.x = Math.PI / 2;
    runeRing.position.y = 0.08;
    scene.add(runeRing);

    const teacher = createProceduralHeroFigure(0xfbbf24, 0x34d399, 1.12);
    teacher.position.y = 0.45;
    scene.add(teacher);

    const learnerCount = Math.max(3, Math.min(5, participants.length > 1 ? participants.length - 1 : 4));
    const orbitGroup = new THREE.Group();
    scene.add(orbitGroup);

    const learnerColors = [0x10b981, 0xa78bfa, 0x38bdf8, 0xf472b6, 0x34d399];
    for (let i = 0; i < learnerCount; i++) {
      const a = (i / learnerCount) * Math.PI * 2;
      const learner = createProceduralHeroFigure(learnerColors[i % learnerColors.length], 0xfbbf24, 0.72);
      learner.position.set(Math.cos(a) * 2.35, 0.08, Math.sin(a) * 2.35);
      learner.lookAt(0, 0.08, 0);
      orbitGroup.add(learner);
    }

    updateScene = (dt, elapsed) => {
      teacher.rotation.y = Math.sin(elapsed * 1.4) * 0.45;
      orbitGroup.rotation.y = elapsed * (_reduceEffects ? 0.45 : 0.95);
      runeRing.rotation.z = elapsed * 0.4;
    };
  }

  function animate() {
    rafId = window.requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.1);
    t += dt;
    updateScene(dt, t);
    renderer.render(scene, camera);
  }
  rafId = window.requestAnimationFrame(animate);

  autoTimer = window.setTimeout(finish, _reduceEffects ? 2000 : 3200);
}

/* ==========================================================================
   4) QUEST COMPLETION 3D TREASURE CHEST OPENING + FLOATING BADGE REVEAL
   ========================================================================== */

export function mountTreasureChest3D(containerEl, { hasNewBadge = true } = {}) {
  if (!containerEl) return null;

  const THREE = getTHREE();
  const glInfo = detectWebGL();
  const fallbackEl = containerEl.parentElement?.querySelector(".chest-2d-fallback");

  if (!THREE || !glInfo.available) {
    containerEl.hidden = true;
    if (fallbackEl instanceof HTMLElement) fallbackEl.hidden = false;
    return null;
  }

  containerEl.hidden = false;
  if (fallbackEl instanceof HTMLElement) fallbackEl.hidden = true;
  containerEl.innerHTML = "";

  const scene = new THREE.Scene();
  const w = Math.max(220, containerEl.clientWidth || 360);
  const h = Math.max(180, containerEl.clientHeight || 220);

  const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 50);
  camera.position.set(0, 2.35, 5.1);
  camera.lookAt(0, 0.85, 0);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !_reduceEffects, alpha: true });
  } catch {
    containerEl.hidden = true;
    if (fallbackEl instanceof HTMLElement) fallbackEl.hidden = false;
    return null;
  }

  configureRenderer(renderer, containerEl, { alpha: true, maxDpr: 2 });
  renderer.domElement.className = "three-canvas";
  containerEl.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xd8b4fe, 0x130b24, 1.05));
  const keyLight = new THREE.DirectionalLight(0xfef3c7, 1.4);
  keyLight.position.set(3.5, 6, 4.5);
  scene.add(keyLight);

  const chestGlow = new THREE.PointLight(0x34d399, 0.5, 6);
  chestGlow.position.set(0, 0.9, 0.2);
  scene.add(chestGlow);

  // Composite Treasure Chest (Base, Gold Trim, Hinged Vaulted Lid, Clasp)
  const chestGroup = new THREE.Group();
  scene.add(chestGroup);

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5b21b6,
    roughness: 0.65,
    metalness: 0.15,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0x92400e,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.65,
    flatShading: true,
  });
  const emeraldCoreMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.0,
    roughness: 0.2,
    flatShading: true,
  });

  // Chest Base Box
  const baseBox = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.85, 1.15), woodMat);
  baseBox.position.y = 0.42;
  chestGroup.add(baseBox);

  // Brass corner trim strips
  const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.14, 1.22), trimMat);
  baseTrim.position.y = 0.78;
  chestGroup.add(baseTrim);

  // Glowing arcane interior bed
  const innerGlow = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 0.9), emeraldCoreMat);
  innerGlow.position.y = 0.82;
  chestGroup.add(innerGlow);

  // Hinged Lid Pivot at back edge (z = -0.57, y = 0.85)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.85, -0.57);
  chestGroup.add(lidPivot);

  const lidBody = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.45, 1.18), woodMat);
  lidBody.position.set(0, 0.22, 0.57);
  lidPivot.add(lidBody);

  const lidTop = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.78, 6, 1, false, 0, Math.PI), woodMat);
  lidTop.rotation.z = Math.PI / 2;
  lidTop.position.set(0, 0.44, 0.57);
  lidPivot.add(lidTop);

  const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), trimMat);
  clasp.position.set(0, 0.08, 1.17);
  lidPivot.add(clasp);

  // Rising Volumetric Light Cone
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const lightBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.45, 2.2, 12, 1, true), beamMat);
  lightBeam.position.set(0, 1.7, 0);
  chestGroup.add(lightBeam);

  // Floating Badge Medallion (strictly non-monetary badge crest, never coins!)
  const badgeGroup = new THREE.Group();
  badgeGroup.position.set(0, 0.75, 0);
  badgeGroup.scale.setScalar(0.01);
  chestGroup.add(badgeGroup);

  const medalDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.58, 0.12, 8),
    new THREE.MeshStandardMaterial({
      color: hasNewBadge ? 0xfbbf24 : 0x34d399,
      emissive: hasNewBadge ? 0xd97706 : 0x059669,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.55,
      flatShading: true,
    })
  );
  medalDisc.rotation.x = Math.PI / 2;
  badgeGroup.add(medalDisc);

  const medalStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), emeraldCoreMat);
  medalStar.position.z = 0.09;
  badgeGroup.add(medalStar);

  const medalHalo = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.04, 5, 24), trimMat);
  badgeGroup.add(medalHalo);

  // Rising non-monetary sparks
  let chestSparks = createSparkParticles(48, 2.6, 2.6, 2.0, [0x34d399, 0xfbbf24, 0xa78bfa]);
  chestSparks.position.y = 1.6;
  scene.add(chestSparks);

  const clock = new THREE.Clock();
  let rafId = 0;
  let elapsed = 0;
  let destroyed = false;

  function tick() {
    if (destroyed) return;
    rafId = window.requestAnimationFrame(tick);

    const dt = Math.min(clock.getDelta(), 0.1);
    elapsed += dt;

    // Lid swings open over first 0.75s
    const openT = Math.min(1, elapsed / 0.75);
    const openEase = 1 - Math.pow(1 - openT, 3);
    lidPivot.rotation.x = -openEase * 1.48;
    chestGroup.rotation.y = Math.sin(elapsed * 0.65) * 0.22;

    // Glow & light beam surge
    chestGlow.intensity = 0.5 + openEase * 2.4;
    beamMat.opacity = openEase * 0.22;

    // Floating Badge Reveal rises after 0.25s
    const revealT = Math.max(0, Math.min(1, (elapsed - 0.25) / 0.85));
    const revealEase = 1 - Math.pow(1 - revealT, 3);
    badgeGroup.position.y = 0.75 + revealEase * 1.25 + Math.sin(elapsed * 2.4) * 0.08 * revealEase;
    badgeGroup.scale.setScalar(Math.max(0.01, revealEase));
    badgeGroup.rotation.y = elapsed * (_reduceEffects ? 0.6 : 1.35);
    medalHalo.rotation.z = -elapsed * 0.8;

    // Rising sparks
    if (chestSparks.geometry.attributes.position) {
      const posAttr = chestSparks.geometry.attributes.position;
      const speeds = chestSparks.userData.speeds;
      for (let i = 0; i < posAttr.count; i++) {
        let py = posAttr.getY(i) + dt * speeds[i] * (_reduceEffects ? 0.45 : 1.1);
        if (py > 1.3) py = -1.1;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }

    renderer.render(scene, camera);
  }

  rafId = window.requestAnimationFrame(tick);

  return function cleanupChest3D() {
    destroyed = true;
    window.cancelAnimationFrame(rafId);
    disposeObject3D(scene);
    renderer.dispose();
    containerEl.innerHTML = "";
  };
}

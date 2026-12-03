import * as THREE from 'three';
import { createTimestep } from './engine/loop.js';
import { createPointerGuard, createDragStream, observeResize, createKeyAxis } from './engine/input.js';
import { createPinchZoom } from './engine/gestures.js';
import { haptic, HAPTICS } from './engine/haptics.js';
import { createPostChain } from './engine/post.js';
import { createStorage } from './engine/storage.js';
import { createArchive } from './engine/archive.js';
import { withStockLock, createStockSync, sameStockMap } from './engine/tabSync.js';
import { createStore } from './engine/store.js';
import { createCameraRig } from './engine/cameraRig.js';
import { createPlayer, PLAYER } from './engine/player.js';
import { buildNavGrid, findPath } from './engine/nav.js';
import { createPerfGovernor } from './engine/perfGovernor.js';
import { detectDeviceProfile, fovForViewport, basePixelRatioFor, shadowSizeForTier } from './engine/device.js';
import { locateSku } from './engine/locator.js';
import { createDebugProbe } from './engine/debugProbe.js';
import { createTelemetry } from './engine/telemetry.js';
import { createInpMonitor } from './engine/inp.js';
import { registerServiceWork, PWA } from './engine/pwa.js';
import { createPeerFeed } from './engine/presenceFeed.js';
import { addSample, trimBuffer, sampleAt } from './engine/avatar.js';
import { buildPeer } from './world/peer.js';
import { createTour } from './engine/tour.js';
import { createBell } from './engine/audio.js';
import { getSku, getVariant, initialStockMap, seedStockMap } from './commerce/catalog.js';
import { addToCart, setCartQty, removeFromCart, cartCount, cartSubtotal, checkoutCart, restoreCart } from './commerce/cart.js';
import { availableFor, switchVariant } from './commerce/cartDepth.js';
import { formatRupees } from './commerce/pricing.js';
import { newBillId, buildBill, renderBill } from './commerce/bill.js';
import { initialMovements, restockMovement, saleMovements, sanitizeMovements } from './commerce/ledger.js';
import { OBSTACLES, SHELL, LANDING_ORBIT, ENTER_POSITION, CAMERA_PRESETS, STREET, PLAYER_RADIUS } from './world/layout.js';
import { makeArt, makeTexture, makeBump, drawBrick, drawBrickBump, drawBrickRoughness, drawCobble, drawCobbleBump, drawCobbleRoughness } from './world/art.js';
import { buildTheme } from './world/theme.js';
import { buildArchitecture } from './world/architecture.js';
import { buildCulture } from './world/culture.js';
import { buildAripana } from './world/mandala.js';
import { buildAtmosphere } from './world/atmosphere.js';
import { buildProps, buildStringLights } from './world/props.js';
import { buildProducts } from './world/products.js';
import { createProductAssetFactory } from './world/productAssets.js';
import { heroSkuIds } from './world/assetContract.js';
import { buildShelfTags } from './world/shelfTags.js';
import { applyFixtureStyle } from './world/fixtures.js';
import { fixtureTokensFor, styleFromParam } from './world/fixtureStyles.js';
import { buildNpcs, npcName } from './world/npc.js';
import { buildFacades } from './world/facades.js';
import { placedGeometry, mergedParts, addMergedMesh } from './world/merge.js';
import { drawLabelCell, labelSeedFor, mulberry32, LABELS } from './world/labels.js';
import { createDpad, createKeyboardControl, dragOrbit, clampOrbitRadius, DPAD, directionVector, MOVE_LABELS } from './ui/dpad.js';
import { createLandingOverlay } from './ui/landing.js';
import { createToast } from './ui/toast.js';
import { createHud } from './ui/hud.js';
import { createDebugHud } from './ui/debugHud.js';
import { createCatalogDrawer } from './ui/catalogDrawer.js';
import { createStockRoom, STOCK_ROOM } from './ui/stockRoom.js';
import { createInspector } from './ui/inspector.js';
import { createHoverTip, tipLines } from './ui/hoverTip.js';
import { createReticle, reticleHitStable, RETICLE } from './ui/reticle.js';
import { createBottomSheet } from './ui/bottomSheet.js';
import { createPresetBar } from './ui/presetBar.js';
import { createJoystick } from './ui/joystick.js';
import { renderFallbackCatalog } from './ui/fallback.js';
import { normalizeLang, nextLangMode } from './ui/lang.js';

function supportsWebGL2() {
  const probe = document.createElement('canvas');
  return Boolean(probe.getContext('webgl2'));
}

function showFallback() {
  const fallback = document.getElementById('webgl-fallback');
  if (!fallback) return;
  try {
    const persisted = /** @type {{ stockMap?: unknown }} */ (createStorage().load());
    renderFallbackCatalog(fallback, { stockMap: seedStockMap(persisted?.stockMap) });
  } catch {
    renderFallbackCatalog(fallback, { stockMap: initialStockMap() });
  }
  fallback.hidden = false;
}

/** @param {THREE.Scene} scene @param {THREE.WebGLRenderer} renderer */
function buildShell(scene, renderer) {
  const brickMap = makeTexture(makeArt(256, 256, drawBrick), renderer);
  const brickBump = makeBump(makeArt(256, 256, drawBrickBump));
  const brickRoughness = makeBump(makeArt(256, 256, drawBrickRoughness));
  const brickMaterial = new THREE.MeshStandardMaterial({
    map: brickMap,
    bumpMap: brickBump,
    bumpScale: 0.45,
    roughnessMap: brickRoughness,
    roughness: 1.0,
    metalness: 0,
  });

  const cobbleMap = makeTexture(makeArt(512, 512, drawCobble), renderer);
  const cobbleBump = makeBump(makeArt(512, 512, drawCobbleBump));
  const cobbleRoughness = makeBump(makeArt(512, 512, drawCobbleRoughness));
  const cobbleMaterial = new THREE.MeshStandardMaterial({
    map: cobbleMap,
    bumpMap: cobbleBump,
    bumpScale: 0.5,
    roughnessMap: cobbleRoughness,
    roughness: 1.0,
    metalness: 0,
  });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), cobbleMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x5b4028, roughness: 0.85 });
  const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 0.9 });

  /** @type {THREE.BufferGeometry[]} */
  const brickParts = [];
  /** @type {THREE.BufferGeometry[]} */
  const woodParts = [];
  /** @type {THREE.BufferGeometry[]} */
  const stoneParts = [];
  for (const box of OBSTACLES) {
    const width = box.maxX - box.minX;
    const depth = box.maxZ - box.minZ;
    const isWall = box.name.includes('Wall');
    const height = isWall ? SHELL.wallHeight : SHELL.propHeight;
    const centerX = (box.minX + box.maxX) / 2;
    const centerZ = (box.minZ + box.maxZ) / 2;
    const parts = isWall ? brickParts : box.name === 'Corner Pillar' ? stoneParts : woodParts;
    parts.push(
      placedGeometry(new THREE.BoxGeometry(width, height, depth), {
        position: [centerX, height / 2, centerZ],
      }),
    );
  }
  addMergedMesh(scene, mergedParts(brickParts), brickMaterial, { name: 'shell-brick' });
  addMergedMesh(scene, mergedParts(woodParts), woodMaterial, { name: 'shell-wood' });
  addMergedMesh(scene, mergedParts(stoneParts), stoneMaterial, { name: 'shell-stone' });

  cobbleMap.repeat.set(8, 8);
}

/**
 * @param {string} name
 * @returns {string}
 */
function greetingFor(name) {
  return name ? `नमस्ते, ${name}! पसलमा स्वागत छ।` : 'नमस्ते! पसलमा स्वागत छ।';
}

const PICK = {
  maxDistance: 4,
  tapDistance: 24,
  inspectReach: 2.2,
  standOffset: 0.9,
  occlusionSlack: 0.05,
};
const COARSE_TRAVEL_PX = 12;

function boot() {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('scene'));
  const body = document.body;
  const telemetry = createTelemetry(window);
  telemetry.install();
  const inp = createInpMonitor(window);
  inp.install();
  const deviceProfile = detectDeviceProfile(navigator, window.matchMedia.bind(window), {
    width: window.innerWidth,
    height: window.innerHeight,
  });
  const coarsePointer = deviceProfile.pointer === 'coarse';
  const basePixelRatio = basePixelRatioFor(window.devicePixelRatio, deviceProfile.lowEnd);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(basePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  /** @type {{ current: ((timeMs: number) => void) | null }} */
  const frameRef = { current: null };
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    mountPost();
    if (frameRef.current) renderer.setAnimationLoop(frameRef.current);
  });

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
  const applyProjection = (/** @type {number} */ width, /** @type {number} */ height) => {
    camera.aspect = width / height;
    camera.fov = fovForViewport(deviceProfile.deviceClass, camera.aspect);
    camera.updateProjectionMatrix();
  };
  applyProjection(window.innerWidth, window.innerHeight);
  const probe = createDebugProbe({ renderer, scene, camera, search: window.location.search });
  if (probe) {
    const handle = /** @type {any} */ (window).__sagarmatha;
    if (handle) {
      handle.telemetry = telemetry;
      handle.inp = inp;
    }
  }

  const theme = buildTheme(scene, renderer);
  buildShell(scene, renderer);
  buildArchitecture(scene, renderer);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const facades = buildFacades(scene, renderer, { reducedMotion });
  const culture = buildCulture(scene, renderer, { reducedMotion });
  buildAripana(scene, renderer);
  const atmosphere = buildAtmosphere(scene, renderer, { reducedMotion });
  buildProps(scene, renderer);
  const stringLights = buildStringLights(scene, renderer, { reducedMotion });
  const products = buildProducts(scene, renderer, { heroSkuIds: new Set(heroSkuIds()) });
  const productAssets = createProductAssetFactory();
  productAssets
    .load()
    .then(() => {
      products.applyHeroAssets(productAssets);
    })
    .catch(() => {});
  const shelfTags = buildShelfTags(scene, renderer);
  const npcs = buildNpcs(scene, renderer);

  let activeStyle = styleFromParam(new URLSearchParams(window.location.search).get('style'));
  /** @type {{ dispose: () => void } | null} */
  let fixtureHandle = null;
  /** @param {import('./world/fixtureStyles.js').FixtureStyleName} name */
  const applyStyle = (name) => {
    const tokens = fixtureTokensFor(name);
    if (fixtureHandle) fixtureHandle.dispose();
    fixtureHandle = applyFixtureStyle(scene, tokens);
    theme.setStyleLighting(tokens.light);
    shelfTags.restyle(tokens.tag);
  };

  const navGrid = buildNavGrid(OBSTACLES, STREET, { radius: PLAYER_RADIUS });
  const peer = buildPeer(scene, renderer);
  const peerFeed = createPeerFeed({ path: { from: [-4, 2.4], to: [6, 2.4], period: 20, phase: 0 }, seed: 7 });
  /** @type {import('./engine/avatar.js').AvatarSample[]} */
  const peerBuffer = [];
  const governor = createPerfGovernor();

  /** @type {ReturnType<typeof createPostChain>} */
  let postChain = null;
  /** @type {import('./world/layout.js').MoodName} */
  let activeMood = 'day';
  const mountPost = () => {
    if (postChain) postChain.dispose();
    postChain = createPostChain(renderer, scene, camera, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
    if (postChain) postChain.setMoodBloom(activeMood);
  };
  mountPost();

  const storage = createStorage();
  const archive = createArchive();
  const persisted = /** @type {{ visitorName: string, stockMap: Record<string, number>, cartArr: Array<{ id: string, vIdx: number, qty: number }>, lang?: string }} */ (storage.load());
  const stockMap = seedStockMap(persisted.stockMap);
  /** @type {import('./commerce/ledger.js').Movement[]} */
  const emptyMovements = [];
  /** @type {import('./commerce/bill.js').Bill[]} */
  const emptyBills = [];
  const store = createStore({
    mode: 'landing',
    visitorName: typeof persisted.visitorName === 'string' ? persisted.visitorName : '',
    stockMap,
    cartLines: restoreCart(persisted.cartArr, stockMap),
    fixtureStyle: styleFromParam(new URLSearchParams(window.location.search).get('style')),
    device: deviceProfile,
    movements: emptyMovements,
    bills: emptyBills,
    lang: normalizeLang(persisted.lang),
  });

  /** @returns {Record<string, number>} freshly seeded stock from shared localStorage */
  const freshStockMap = () => {
    const persistedState = /** @type {{ stockMap: Record<string, number> }} */ (storage.load());
    return seedStockMap(persistedState.stockMap);
  };

  const applyRemoteStock = (/** @type {Record<string, number>} */ raw) => {
    const next = seedStockMap(raw);
    if (sameStockMap(store.get().stockMap, next)) return;
    store.set({ stockMap: next });
    drawer.refresh();
    stockRoom.refresh();
  };
  const stockSync = createStockSync({ onRemoteStock: (raw) => applyRemoteStock(raw) });
  store.subscribe((current) => {
    body.dataset.mode = current.mode;
  });
  body.dataset.device = deviceProfile.deviceClass;
  body.dataset.pointer = deviceProfile.pointer;
  store.subscribe((current) => {
    storage.save({
      visitorName: current.visitorName,
      stockMap: current.stockMap,
      cartArr: current.cartLines,
      lang: current.lang,
    });
  });
  body.dataset.lang = store.get().lang;
  store.subscribe((current) => {
    body.dataset.lang = current.lang;
  });
  store.subscribe((current) => {
    products.setStock(current.stockMap);
    shelfTags.setStock(current.stockMap);
  });
  store.subscribe((current) => {
    if (current.fixtureStyle !== activeStyle) {
      activeStyle = current.fixtureStyle;
      applyStyle(activeStyle);
    }
  });
  products.setStock(store.get().stockMap);
  shelfTags.setStock(store.get().stockMap);
  applyStyle(activeStyle);
  if (probe) {
    const handle = /** @type {any} */ (window).__sagarmatha;
    if (handle) {
      handle.setFixtureStyle = (/** @type {string} */ name) => store.set({ fixtureStyle: styleFromParam(name) });
    }
  }
  body.dataset.mode = store.get().mode;
  body.dataset.audio = 'idle';

  void (async () => {
    try {
      const persistedMovements = await archive.listMovements(1);
      if (persistedMovements.length === 0) {
        await archive.appendMovements(initialMovements(stockMap, Date.now()));
      }
      const [archivedMovements, archivedBills] = await Promise.all([
        archive.listMovements(STOCK_ROOM.historyLimit),
        archive.listBills(STOCK_ROOM.billLimit),
      ]);
      store.set({
        movements: sanitizeMovements(archivedMovements).slice(0, STOCK_ROOM.historyLimit),
        bills: archivedBills.slice(0, STOCK_ROOM.billLimit),
      });
    } catch {
      /* archive unavailable — stock room starts empty this session */
    }
  })();

  const bell = createBell();
  const rig = createCameraRig({
    camera,
    landingOrbit: LANDING_ORBIT,
    enterPosition: ENTER_POSITION,
    reducedMotion,
  });

  const guard = createPointerGuard(canvas, { maxTravelPx: coarsePointer ? COARSE_TRAVEL_PX : undefined });

  const highlight = new THREE.BoxHelper(products.proxies[0], 0xfbbf24);
  highlight.visible = false;
  scene.add(highlight);

  const locatorBeacon = new THREE.Group();
  locatorBeacon.name = 'shelf-locator-beacon';
  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.34, 32),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
  beaconRing.rotation.x = -Math.PI / 2;
  const beaconBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 1.7, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.4, depthWrite: false }),
  );
  beaconBeam.position.y = 0.85;
  locatorBeacon.add(beaconRing, beaconBeam);
  locatorBeacon.visible = false;
  scene.add(locatorBeacon);
  let beaconUntil = 0;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const lookDir = new THREE.Vector3();
  const scratchVec = new THREE.Vector3();
  const occluderBoxes = OBSTACLES.map((box) => {
    const height = box.name.includes('Wall') ? SHELL.wallHeight : SHELL.propHeight;
    return new THREE.Box3(
      new THREE.Vector3(box.minX, 0, box.minZ),
      new THREE.Vector3(box.maxX, height, box.maxZ),
    );
  });
  const pointerClient = { x: 0, y: 0 };
  let pointerDirty = false;
  let hoveredProductId = /** @type {string | null} */ (null);
  let hoveredNpcId = /** @type {string | null} */ (null);
  let player = /** @type {ReturnType<typeof createPlayer> | null} */ (null);
  let disposeExploreControls = /** @type {(() => void) | null} */ (null);
  let canvasPointerDown = false;
  let reticleHadHit = false;
  let hitDirX = 0;
  let hitDirZ = 0;
  let lastHoverCamX = Number.NaN;
  let lastHoverCamY = Number.NaN;
  let lastHoverCamZ = Number.NaN;
  let lastHoverDirX = Number.NaN;
  let lastHoverDirZ = Number.NaN;
  let wasWalking = false;

  const hoverTip = createHoverTip(body);
  const reticle = createReticle(body);
  const bottomSheet = createBottomSheet(body);
  const tour = createTour(CAMERA_PRESETS.map((preset) => preset.name));

  const clearHover = () => {
    hoveredProductId = null;
    hoveredNpcId = null;
    highlight.visible = false;
    hoverTip.hide();
    bottomSheet.hide();
    reticle.setHit(false);
    reticleHadHit = false;
  };

  const proxyFor = (/** @type {string} */ id) => {
    const proxy = products.proxies.find((entry) => entry.userData.product === id);
    return proxy ?? null;
  };

  /**
   * True when an obstacle box crosses the current ray closer than the pick hit,
   * so extended-range taps cannot resolve through gondolas or walls.
   * @param {number} hitDistance
   */
  function sightlineBlocked(hitDistance) {
    for (const box of occluderBoxes) {
      const point = raycaster.ray.intersectBox(box, scratchVec);
      if (point && point.distanceTo(raycaster.ray.origin) < hitDistance - PICK.occlusionSlack) return true;
    }
    return false;
  }

  /** @param {number} [maxDistance] @returns {{ type: 'product' | 'npc', id: string } | null} */
  function pickRay(maxDistance = PICK.maxDistance) {
    raycaster.far = maxDistance;
    const productHit = raycaster.intersectObjects(products.proxies, false)[0];
    if (productHit) {
      if (maxDistance > PICK.maxDistance && sightlineBlocked(productHit.distance)) return null;
      return { type: 'product', id: /** @type {string} */ (productHit.object.userData.product) };
    }
    const npcHit = raycaster.intersectObjects(npcs.npcs.map((npc) => npc.proxy), false)[0];
    if (npcHit) {
      if (maxDistance > PICK.maxDistance && sightlineBlocked(npcHit.distance)) return null;
      return { type: 'npc', id: /** @type {string} */ (npcHit.object.userData.npcId) };
    }
    return null;
  }

  /** @param {number} clientX @param {number} clientY @param {number} [maxDistance] @returns {{ type: 'product' | 'npc', id: string } | null} */
  function pickAt(clientX, clientY, maxDistance = PICK.maxDistance) {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointerNdc, camera);
    return pickRay(maxDistance);
  }

  /** @returns {{ type: 'product' | 'npc', id: string } | null} */
  function pickCenter() {
    pointerNdc.set(0, 0);
    raycaster.setFromCamera(pointerNdc, camera);
    return pickRay();
  }

  const turnDegSince = (/** @type {number} */ dirX, /** @type {number} */ dirZ) =>
    Math.hypot(lookDir.x - dirX, lookDir.z - dirZ) * (180 / Math.PI);

  /**
   * @param {{ titleNp: string, titleEn: string, price: string, stock: string }} lines
   * @param {boolean} useCenter
   * @param {boolean} cameraMoved
   */
  const showLines = (lines, useCenter, cameraMoved) => {
    if (coarsePointer) {
      hoverTip.hide();
      if (useCenter && !cameraMoved) bottomSheet.show(lines);
      else bottomSheet.hide();
      return;
    }
    hoverTip.show(
      lines,
      useCenter ? window.innerWidth / 2 : pointerClient.x,
      useCenter ? window.innerHeight / 2 : pointerClient.y,
    );
  };

  /** @param {boolean} cameraMoved */
  function applyHover(cameraMoved) {
    if (store.get().mode !== 'explore' || inspector) {
      clearHover();
      reticle.setVisible(false);
      return;
    }
    const useCenter = coarsePointer || canvasPointerDown;
    reticle.setVisible(useCenter);
    hoverTip.setAnchor(useCenter ? 'center' : 'pointer');
    camera.getWorldDirection(lookDir);
    const hit = useCenter ? pickCenter() : pickAt(pointerClient.x, pointerClient.y);
    if (useCenter) {
      if (!hit) {
        if (reticleHitStable(reticleHadHit, false, turnDegSince(hitDirX, hitDirZ))) {
          reticle.setHit(true);
          return;
        }
        reticleHadHit = false;
        reticle.setHit(false);
        clearHover();
        return;
      }
      reticleHadHit = true;
      hitDirX = lookDir.x;
      hitDirZ = lookDir.z;
      reticle.setHit(true);
    } else if (!hit) {
      clearHover();
      return;
    }
    if (hit.type === 'npc') {
      hoveredProductId = null;
      hoveredNpcId = hit.id;
      highlight.visible = false;
      showLines(
        { titleNp: npcName(hit.id).nameNp, titleEn: hit.id === 'pasale-dai' ? 'Shopkeeper' : 'Neighbor', price: '', stock: coarsePointer ? 'ट्याप गर्नुहोस् · Tap to greet' : 'क्लिक गर्नुहोस् · Click to greet' },
        useCenter,
        cameraMoved,
      );
      return;
    }
    const sku = getSku(hit.id);
    const stock = store.get().stockMap[hit.id] ?? 0;
    const proxy = proxyFor(hit.id);
    if (proxy) {
      highlight.setFromObject(proxy);
      highlight.visible = true;
    }
    hoveredProductId = hit.id;
    hoveredNpcId = null;
    showLines(tipLines(sku, stock, formatRupees(getVariant(hit.id, 0).price)), useCenter, cameraMoved);
  }

  const onPointerMove = (/** @type {PointerEvent} */ event) => {
    pointerClient.x = event.clientX;
    pointerClient.y = event.clientY;
    pointerDirty = true;
  };
  canvas.addEventListener('pointermove', onPointerMove);

  store.subscribe(() => {
    if (store.get().mode === 'explore') pointerDirty = true;
  });

  const stopTour = () => {
    if (tour.isActive()) {
      tour.stop();
      presetBar.setTourActive(false);
    }
  };

  /** @param {import('./world/layout.js').MoodName} mood */
  function applyMood(mood) {
    activeMood = mood;
    theme.setMood(mood);
    facades.setMood(mood);
    stringLights.setMood(mood);
    if (postChain) postChain.setMoodBloom(mood);
  }

  /** @param {string} name */
  function beginFlight(name) {
    const preset = CAMERA_PRESETS.find((entry) => entry.name === name);
    if (!preset) return;
    if (store.get().mode !== 'explore') return;
    applyMood(preset.mood ?? 'day');
    store.set({ mode: 'transition' });
    if (player) player.clearPath();
    const origin = /** @type {[number, number, number]} */ ([camera.position.x, camera.position.y, camera.position.z]);
    rig.beginTransition(
      preset.position,
      preset.lookAt,
      {
        position: origin,
        lookAt: player ? player.lookAtPoint() : [...preset.lookAt],
      },
    );
  }

  /** @param {string} name */
  function flyToPreset(name) {
    stopTour();
    beginFlight(name);
  }

  /** @param {[number, number, number]} position @param {[number, number, number]} lookAt */
  function flyToPosition(position, lookAt) {
    stopTour();
    if (store.get().mode !== 'explore') return;
    theme.setMood('day');
    store.set({ mode: 'transition' });
    if (player) player.clearPath();
    const origin = /** @type {[number, number, number]} */ ([camera.position.x, camera.position.y, camera.position.z]);
    rig.beginTransition(position, lookAt, {
      position: origin,
      lookAt: player ? player.lookAtPoint() : [...lookAt],
    });
  }
  if (probe) {
    const handle = /** @type {any} */ (window).__sagarmatha;
    if (handle) handle.flyTo = flyToPosition;
  }

  function toggleTour() {
    if (tour.isActive()) {
      stopTour();
      return;
    }
    if (store.get().mode !== 'explore') return;
    if (player) player.clearPath();
    tour.start();
    presetBar.setTourActive(true);
  }

  const presetBar = createPresetBar(body, {
    presets: CAMERA_PRESETS,
    onPreset: flyToPreset,
    onTourToggle: toggleTour,
  });

  function resyncPlayerFromCamera() {
    camera.getWorldDirection(lookDir);
    const pose = /** @type {[number, number, number]} */ ([camera.position.x, camera.position.y, camera.position.z]);
    const yaw = Math.atan2(lookDir.x, lookDir.z);
    if (!player) {
      player = createPlayer({
        position: pose,
        yaw,
        boxes: OBSTACLES,
        street: STREET,
        reducedMotion,
      });
      disposeExploreControls = attachExploreControls();
      return;
    }
    player.syncFrom(pose, yaw);
  }

  function attachExploreControls() {
    const movementKeys = createKeyAxis(window, {
      onChange: (axes) => {
        if (store.get().mode !== 'explore' || !player) return;
        stopTour();
        player.setMoveInput(axes.forward, axes.strafe);
        player.setTurnInput(axes.turn);
      },
    });
    const exploreDrag = createDragStream(canvas, {
      onDrag: (dx) => {
        if (!player || pinch.isPinching()) return;
        stopTour();
        if (store.get().mode !== 'explore') return;
        player.stepTurn(-dx * PLAYER.dragYawPerPixel);
      },
    });
    const exploreDpad = coarsePointer
      ? createDpad(
          body,
          {
            onDirection: (direction) => {
              if (store.get().mode !== 'explore' || !player) return;
              stopTour();
              if (direction === 'up') player.stepForward(PLAYER.stepDistance);
              else if (direction === 'down') player.stepForward(-PLAYER.stepDistance);
              else if (direction === 'left') player.stepTurn(-PLAYER.stepTurn);
              else player.stepTurn(PLAYER.stepTurn);
            },
          },
          { labels: MOVE_LABELS, groupLabel: 'हिँड्ने नियन्त्रण · Movement' },
        )
      : null;
    const onInspectKey = (/** @type {KeyboardEvent} */ event) => {
      if (event.key !== 'e' && event.key !== 'E') return;
      if (store.get().mode !== 'explore' || inspector || !hoveredProductId) return;
      openInspector(getSku(hoveredProductId), 0);
      hoverTip.hide();
    };
    document.addEventListener('keydown', onInspectKey);
    const exploreJoystick = coarsePointer
      ? createJoystick(body, {
          onChange: (forward, strafe) => {
            if (store.get().mode !== 'explore' || !player) return;
            stopTour();
            player.setMoveInput(forward, strafe);
          },
        })
      : null;
    return () => {
      movementKeys.dispose();
      exploreDrag.dispose();
      if (exploreDpad) exploreDpad.dispose();
      if (exploreJoystick) exploreJoystick.dispose();
      document.removeEventListener('keydown', onInspectKey);
    };
  }

  const npcGreeting = (/** @type {string} */ id) => {
    const name = store.get().visitorName;
    const who = npcName(id).nameNp;
    return name ? `${who}: नमस्ते ${name}! के चाहियो?` : `${who}: नमस्ते! के चाहियो?`;
  };

  /** @param {number} clientX @param {number} clientY @returns {[number, number] | null} */
  function groundPointAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.far = Number.POSITIVE_INFINITY;
    raycaster.setFromCamera(pointerNdc, camera);
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const point = new THREE.Vector3();
    const groundHit = raycaster.ray.intersectPlane(groundPlane, point);
    return groundHit ? [point.x, point.z] : null;
  }

  /** @param {THREE.Object3D} proxy @returns {[number, number]} */
  const standPoint = (proxy) => {
    if (!player) return [proxy.position.x, proxy.position.z];
    const dx = player.getX() - proxy.position.x;
    const dz = player.getZ() - proxy.position.z;
    const len = Math.hypot(dx, dz) || 1;
    return [proxy.position.x + (dx / len) * PICK.standOffset, proxy.position.z + (dz / len) * PICK.standOffset];
  };

  canvas.addEventListener('click', (event) => {
    if (!guard.wasClick(/** @type {PointerEvent} */ (event))) return;
    if (store.get().mode !== 'explore' || inspector) return;
    const hit = pickAt(event.clientX, event.clientY, coarsePointer ? PICK.tapDistance : PICK.maxDistance);
    if (!hit) {
      if (!player) return;
      const target = groundPointAt(event.clientX, event.clientY);
      if (!target) return;
      stopTour();
      hoverTip.hide();
      bottomSheet.hide();
      const path = findPath(navGrid, [player.getX(), player.getZ()], target);
      if (path) player.setPath(path);
      return;
    }
    if (hit.type === 'npc') {
      createToast(body, npcGreeting(hit.id));
      return;
    }
    stopTour();
    hoverTip.hide();
    bottomSheet.hide();
    const proxy = proxyFor(hit.id);
    if (coarsePointer && player && proxy) {
      const dist = Math.hypot(proxy.position.x - player.getX(), proxy.position.z - player.getZ());
      if (dist > PICK.inspectReach) {
        const path = findPath(navGrid, [player.getX(), player.getZ()], standPoint(proxy));
        if (path) {
          player.setPath(path, () => {
            pointerDirty = true;
            openInspector(getSku(hit.id), 0);
          });
          return;
        }
      }
    }
    openInspector(getSku(hit.id), 0);
  });

  const onCanvasDown = () => {
    if (store.get().mode === 'explore') canvasPointerDown = true;
    pointerDirty = true;
  };
  const onCanvasUp = () => {
    canvasPointerDown = false;
    pointerDirty = true;
  };
  canvas.addEventListener('pointerdown', onCanvasDown);
  window.addEventListener('pointerup', onCanvasUp);
  window.addEventListener('pointercancel', onCanvasUp);

  const applyDirection = (/** @type {import('./ui/dpad.js').Direction} */ direction) => {
    if (rig.getMode() !== 'orbit') return;
    const vector = directionVector(direction);
    const orbit = rig.getOrbit();
    rig.setOrbit({
      angle: orbit.angle + vector.x * DPAD.stepAngle,
      radius: clampOrbitRadius(orbit.radius + vector.z * DPAD.stepZoom),
    });
  };
  const pinch = createPinchZoom(canvas, {
    getRadius: () => rig.getOrbit().radius,
    onZoom: (radius) => {
      if (rig.getMode() !== 'orbit') return;
      const orbit = rig.getOrbit();
      rig.setOrbit({ angle: orbit.angle, radius: clampOrbitRadius(radius) });
    },
  });
  const dpad = coarsePointer ? createDpad(body, { onDirection: applyDirection }) : null;
  const keyboard = createKeyboardControl(window, { onDirection: applyDirection });
  const drag = createDragStream(canvas, {
    onDrag: (dx, dy) => {
      if (pinch.isPinching() || rig.getMode() !== 'orbit') return;
      rig.setOrbit(dragOrbit(rig.getOrbit(), dx, dy));
    },
  });

  /**
   * @param {string} name
   * @param {string | null} preset
   */
  function enterPasal(name, preset) {
    if (store.get().mode !== 'landing') return;
    const presetEntry = preset
      ? CAMERA_PRESETS.find((entry) => entry.name === preset)
      : undefined;
    const target = presetEntry?.position ?? ENTER_POSITION;
    applyMood(presetEntry?.mood ?? 'day');
    store.set({ mode: 'transition', visitorName: name });
    if (dpad) dpad.dispose();
    keyboard.dispose();
    drag.dispose();
    rig.beginTransition(/** @type {[number, number, number]} */ (target), presetEntry?.lookAt);
    void bell.play().then((audioState) => {
      body.dataset.audio = audioState;
    });
    createToast(body, greetingFor(name));
  }

  void registerServiceWork(navigator, window.isSecureContext === true, {
    onUpdate: () => createToast(body, PWA.updateToast, { durationMs: 8000 }),
  });

  const landing = createLandingOverlay(body, {
    initialName: store.get().visitorName,
    onEnter: ({ name, preset }) => enterPasal(name, preset),
  });

  const thumbUrls = new Map();
  const imageFor = (/** @type {string} */ skuId) => {
    let url = thumbUrls.get(skuId);
    if (url === undefined) {
      const sku = getSku(skuId);
      const size = LABELS.thumbSize;
      url = makeArt(size, size, (ctx, w, h) => drawLabelCell(ctx, { x: 0, y: 0, w, h }, sku, mulberry32(labelSeedFor(sku)))).toDataURL();
      thumbUrls.set(skuId, url);
    }
    return url;
  };

  /** @type {ReturnType<typeof createInspector> | null} */
  let inspector = null;
  const closeInspector = () => {
    if (inspector) {
      inspector.dispose();
      inspector = null;
    }
  };
  const runLocate = (/** @type {import('./commerce/catalog.js').Sku} */ sku) => {
    closeInspector();
    const origin = player
      ? [player.getX(), player.getZ()]
      : [camera.position.x, camera.position.z];
    const located = locateSku(sku.id, origin[0], origin[1]);
    locatorBeacon.position.set(located.spot[0], located.spot[1] + 0.03, located.spot[2]);
    locatorBeacon.visible = true;
    beaconUntil = performance.now() + 6000;
    createToast(body, `${sku.nameNp} → ${located.zoneNp} · ${located.distanceM} m · ${located.directionNp} (${located.directionEn})`);
    const proxy = proxyFor(sku.id);
    if (player && proxy) {
      const path = findPath(navGrid, [player.getX(), player.getZ()], standPoint(proxy));
      if (path) player.setPath(path);
    }
  };

  const openInspector = (/** @type {import('./commerce/catalog.js').Sku} */ sku, /** @type {number} */ vIdx) => {
    closeInspector();
    let committed = 0;
    for (const line of store.get().cartLines) {
      if (line.id === sku.id) committed += line.qty;
    }
    inspector = createInspector(body, {
      sku,
      vIdx,
      available: availableFor(store.get().cartLines, store.get().stockMap, sku.id),
      inJhola: committed,
      image: imageFor(sku.id),
      onClose: closeInspector,
      onAdd: (target, targetVIdx, qty) => runAdd(target.id, targetVIdx, qty),
      onLocate: runLocate,
    });
  };

  const runAdd = (/** @type {string} */ id, /** @type {number} */ vIdx, /** @type {number} */ qty) => {
    const result = addToCart(store.get().cartLines, store.get().stockMap, id, vIdx, qty);
    if (!result.ok) {
      createToast(body, 'स्टक सकियो · Out of stock');
      return false;
    }
    store.set({ cartLines: result.lines });
    haptic(navigator, HAPTICS.tick);
    return true;
  };

  const runDecrement = (/** @type {string} */ id, /** @type {number} */ vIdx) => {
    const line = store.get().cartLines.find((entry) => entry.id === id && entry.vIdx === vIdx);
    if (!line) return;
    const result = setCartQty(store.get().cartLines, store.get().stockMap, id, vIdx, line.qty - 1);
    if (result.ok) store.set({ cartLines: result.lines });
  };

  const runRemove = (/** @type {string} */ id, /** @type {number} */ vIdx) => {
    if (!store.get().cartLines.some((entry) => entry.id === id && entry.vIdx === vIdx)) return;
    store.set({ cartLines: removeFromCart(store.get().cartLines, id, vIdx) });
  };

  const runSwitchVariant = (/** @type {string} */ id, /** @type {number} */ fromVIdx, /** @type {number} */ toVIdx) => {
    if (fromVIdx === toVIdx) return;
    const result = switchVariant(store.get().cartLines, store.get().stockMap, id, fromVIdx, toVIdx);
    if (result.ok) store.set({ cartLines: result.lines });
  };

  /** @type {ReturnType<typeof renderBill> | null} */
  let bill = null;
  const runCheckout = (/** @type {boolean} */ qrUsed, /** @type {string} */ promoText) => {
    void runLockedCheckout(qrUsed, promoText);
  };

  const runLockedCheckout = async (/** @type {boolean} */ qrUsed, /** @type {string} */ promoText) => {
    const promos = promoText.split(/[\s,]+/).map((code) => code.trim().toUpperCase()).filter(Boolean);
    const result = await withStockLock(() => {
      const shelf = freshStockMap();
      const state = store.get();
      const outcome = checkoutCart(state.cartLines, shelf, { qrUsed, promos });
      if (!outcome.ok) return outcome;
      /** @type {Record<string, number>} */
      const nextStockMap = { ...shelf };
      for (const [id, delta] of Object.entries(outcome.stockDelta)) {
        nextStockMap[id] = Math.max(0, (nextStockMap[id] ?? 0) + delta);
      }
      store.set({ cartLines: outcome.lines, stockMap: nextStockMap });
      return outcome;
    });
    if (!result.ok) {
      createToast(body, result.reason === 'oversell' ? 'स्टक सकियो · Out of stock' : 'झोला खाली छ · Jhola is empty');
      return;
    }
    stockSync.publish(store.get().stockMap);
    haptic(navigator, HAPTICS.confirm);
    const billData = buildBill(result.pricedLines, result.summary, {
      orderId: newBillId(),
      dateIso: new Date().toISOString(),
      visitorName: store.get().visitorName,
    });
    const movements = saleMovements(result.stockDelta, Date.now());
    store.set({
      movements: [...movements, ...store.get().movements].slice(0, STOCK_ROOM.historyLimit),
      bills: [billData, ...store.get().bills].slice(0, STOCK_ROOM.billLimit),
    });
    void archive.appendMovements(movements);
    void archive.archiveBill(billData);
    if (bill) bill.dispose();
    bill = renderBill(body, billData, {
      onClose: () => {
        if (bill) {
          bill.dispose();
          bill = null;
        }
      },
    });
  };

  const runRestock = (/** @type {string} */ id, /** @type {number} */ qty) => withStockLock(() => {
    const shelf = freshStockMap();
    const current = shelf[id] ?? 0;
    if (!Number.isInteger(qty) || qty < 1 || current + qty > STOCK_ROOM.restockMax) return false;
    const movement = restockMovement(id, qty, Date.now());
    store.set({
      stockMap: { ...shelf, [id]: current + qty },
      movements: [movement, ...store.get().movements].slice(0, STOCK_ROOM.historyLimit),
    });
    void archive.appendMovements([movement]);
    return true;
  }).then((ok) => {
    if (ok) {
      stockSync.publish(store.get().stockMap);
      haptic(navigator, HAPTICS.tick);
    }
    return ok;
  });

  const hudHost = document.getElementById('hud');
  const runLangToggle = () => {
    store.set({ lang: nextLangMode(store.get().lang) });
  };

  const hud = createHud(/** @type {HTMLElement} */ (hudHost), {
    onCartClick: () => drawer.open(),
    onStockClick: () => stockRoom.open(),
    onLangClick: runLangToggle,
  });
  const debugHud = probe
    ? createDebugHud(/** @type {HTMLElement} */ (hudHost), {
        initialDpr: basePixelRatio,
        getStats: () => /** @type {NonNullable<typeof probe>} */ (probe).stats(),
        getInp: () => inp.worstMs(),
        getErrorCount: () => telemetry.size(),
      })
    : null;
  const drawer = createCatalogDrawer(body, {
    getLines: () => store.get().cartLines,
    availableOf: (id) => availableFor(store.get().cartLines, store.get().stockMap, id),
    imageFor,
    onAdd: runAdd,
    onDecrement: runDecrement,
    onRemove: runRemove,
    onSwitchVariant: runSwitchVariant,
    onInspect: openInspector,
    onCheckout: runCheckout,
  });
  const stockRoom = createStockRoom(body, {
    stockOf: (id) => store.get().stockMap[id] ?? 0,
    onRestock: runRestock,
    getMovements: () => store.get().movements,
    getBills: () => store.get().bills,
    onOpenBill: (/** @type {import('./commerce/bill.js').Bill} */ archived) => {
      if (bill) bill.dispose();
      bill = renderBill(body, archived, {
        onClose: () => {
          if (bill) {
            bill.dispose();
            bill = null;
          }
        },
      });
    },
  });
  store.subscribe((current) => {
    hud.setCart(cartCount(current.cartLines), cartSubtotal(current.cartLines));
    hud.setLang(current.lang);
  });
  hud.setCart(cartCount(store.get().cartLines), cartSubtotal(store.get().cartLines));
  hud.setLang(store.get().lang);

  const releaseControls = () => {
    if (dpad) dpad.dispose();
    keyboard.dispose();
    drag.dispose();
    guard.dispose();
    landing.dispose();
    bell.dispose();
    theme.dispose();
    hud.dispose();
    drawer.dispose();
    stockRoom.dispose();
    stockSync.dispose();
    archive.dispose();
    closeInspector();
    if (bill) bill.dispose();
    if (postChain) postChain.dispose();
    if (disposeExploreControls) disposeExploreControls();
    hoverTip.dispose();
    reticle.dispose();
    bottomSheet.dispose();
    pinch.dispose();
    canvas.removeEventListener('pointerdown', onCanvasDown);
    window.removeEventListener('pointerup', onCanvasUp);
    window.removeEventListener('pointercancel', onCanvasUp);
    presetBar.dispose();
    products.dispose();
    productAssets.dispose();
    shelfTags.dispose();
    if (fixtureHandle) fixtureHandle.dispose();
    npcs.dispose();
    peer.dispose();
    scene.remove(highlight);
    highlight.dispose();
    scene.remove(locatorBeacon);
    beaconRing.geometry.dispose();
    /** @type {THREE.MeshBasicMaterial} */ (beaconRing.material).dispose();
    beaconBeam.geometry.dispose();
    /** @type {THREE.MeshBasicMaterial} */ (beaconBeam.material).dispose();
    if (probe) probe.dispose();
    if (debugHud) debugHud.dispose();
    inp.uninstall();
    telemetry.uninstall();
    disconnectResize();
    canvas.removeEventListener('pointermove', onPointerMove);
  };
  window.addEventListener('pagehide', releaseControls, { once: true });

  const disconnectResize = observeResize(canvas, ({ width, height }) => {
    if (width <= 0 || height <= 0) return;
    renderer.setSize(width, height, false);
    applyProjection(width, height);
    if (postChain) postChain.setSize(width, height);
  });

  let lastCamX = Number.NaN;
  let lastCamY = Number.NaN;
  let lastCamZ = Number.NaN;
  function publishCamera() {
    const { x, y, z } = camera.position;
    if (x === lastCamX && y === lastCamY && z === lastCamZ) return;
    lastCamX = x;
    lastCamY = y;
    lastCamZ = z;
    body.dataset.camX = x.toFixed(3);
    body.dataset.camY = y.toFixed(3);
    body.dataset.camZ = z.toFixed(3);
  }

  /** @param {number} fixedDelta */
  function update(fixedDelta) {
    if (!Number.isFinite(fixedDelta)) return;
    rig.update(fixedDelta);
    if (store.get().mode === 'transition' && rig.getMode() === 'settled') {
      rig.render();
      store.set({ mode: 'explore' });
      resyncPlayerFromCamera();
      pointerDirty = true;
    }
    if (player && store.get().mode === 'explore') {
      player.update(fixedDelta);
      const next = tour.update(fixedDelta, rig.getMode() === 'settled');
      if (next) beginFlight(next);
      const walking = player.hasPath();
      if (wasWalking && !walking) pointerDirty = true;
      wasWalking = walking;
    }
  }

  /** @param {number} timeMs */
  function render(timeMs) {
    if (debugHud) debugHud.update(timeMs);
    if (probe) probe.beginFrame();
    if (locatorBeacon.visible) {
      if (timeMs > beaconUntil) {
        locatorBeacon.visible = false;
      } else {
        const pulse = 1 + 0.1 * Math.sin(timeMs * 0.006);
        beaconRing.scale.setScalar(pulse);
      }
    }
    governor.observeFrame(timeMs);
    const tierStep = governor.update(timeMs);
    if (tierStep >= 0) {
      renderer.setPixelRatio(basePixelRatio * governor.dpr());
      theme.setShadowMapSize(shadowSizeForTier(governor.tier()));
      mountPost();
    }
    if (store.get().mode === 'explore') {
      for (const packet of peerFeed.poll(timeMs)) addSample(peerBuffer, packet);
      trimBuffer(peerBuffer, timeMs);
      const peerPose = sampleAt(peerBuffer, timeMs);
      if (peerPose) {
        peer.apply(peerPose);
        body.dataset.peerX = peerPose.x.toFixed(3);
        body.dataset.peerZ = peerPose.z.toFixed(3);
      } else {
        peer.setVisible(false);
      }
    } else {
      peer.setVisible(false);
    }
    culture.update(timeMs / 1000);
    facades.update(timeMs / 1000);
    stringLights.update(timeMs / 1000);
    atmosphere.update(timeMs / 1000);
    npcs.update(timeMs / 1000);
    if (player && store.get().mode === 'explore') player.apply(camera);
    else rig.render();
    if (rig.getMode() !== 'orbit') publishCamera();
    if (store.get().mode === 'explore') {
      camera.getWorldDirection(lookDir);
      const moved = Math.abs(camera.position.x - lastHoverCamX) > RETICLE.cameraMoveEpsilon
        || Math.abs(camera.position.y - lastHoverCamY) > RETICLE.cameraMoveEpsilon
        || Math.abs(camera.position.z - lastHoverCamZ) > RETICLE.cameraMoveEpsilon
        || turnDegSince(lastHoverDirX, lastHoverDirZ) > RETICLE.cameraTurnDegEpsilon;
      if (pointerDirty || moved) {
        pointerDirty = false;
        applyHover(moved);
        lastHoverCamX = camera.position.x;
        lastHoverCamY = camera.position.y;
        lastHoverCamZ = camera.position.z;
        lastHoverDirX = lookDir.x;
        lastHoverDirZ = lookDir.z;
      } else if (hoverTip.isVisible()) {
        hoverTip.move(pointerClient.x, pointerClient.y);
      }
    } else if (hoverTip.isVisible() || reticle.isVisible() || bottomSheet.isOpen()) {
      clearHover();
      reticle.setVisible(false);
    }
    if (postChain) postChain.render();
    else renderer.render(scene, camera);
  }

  const frame = createTimestep({ update, render });
  frameRef.current = frame;
  renderer.setAnimationLoop(frame);
}

if (supportsWebGL2()) {
  boot();
} else {
  showFallback();
}

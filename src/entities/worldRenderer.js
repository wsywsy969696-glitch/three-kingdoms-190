import * as THREE from 'three';
import {
  createArcherGeometry,
  createCavalryGeometry,
  createInfantryGeometry,
  createMiniOfficerGeometry,
  mergeColoredParts,
} from './geometry.js';
import { FACTIONS, TERRAIN_META } from '../data/chinaData.js';
import { getMapWorldBounds, HEX_RADIUS, hexKey, hexToWorld, worldToHex } from '../engine/hexMath.js';

const WHITE = new THREE.Color(0xffffff);
const COL_REACH = new THREE.Color(0x3be09a);
const COL_ATTACK = new THREE.Color(0xf05246);
const COL_SELECT = new THREE.Color(0xffe073);
const COL_PATH = new THREE.Color(0xffbe4a);

function createMiniMountainGeo() {
  return mergeColoredParts([
    { geo: new THREE.ConeGeometry(1.75, 2.9, 6), color: 0x767568, pos: [0, 1.4, 0], rot: [0, 0.3, 0] },
    { geo: new THREE.ConeGeometry(1.18, 2.05, 5), color: 0x898676, pos: [-0.95, 0.96, 0.52], rot: [0, 0.9, 0.1] },
    { geo: new THREE.ConeGeometry(1.02, 1.75, 5), color: 0x6c6d63, pos: [0.88, 0.84, -0.45], rot: [0, 1.6, -0.08] },
    { geo: new THREE.ConeGeometry(0.65, 0.82, 6), color: 0xdad5c7, pos: [0, 2.52, 0], rot: [0, 0.3, 0] },
  ]);
}

function createMiniForestGeo() {
  return mergeColoredParts([
    { geo: new THREE.ConeGeometry(0.62, 1.25, 5), color: 0x3b633c, pos: [-0.62, 0.72, 0.35] },
    { geo: new THREE.ConeGeometry(0.58, 1.38, 5), color: 0x4d7a45, pos: [0.55, 0.78, -0.3] },
    { geo: new THREE.ConeGeometry(0.68, 1.52, 5), color: 0x325735, pos: [0.0, 0.84, 0.25] },
    { geo: new THREE.ConeGeometry(0.52, 1.05, 5), color: 0x5c8c4c, pos: [-0.35, 0.62, -0.6] },
  ]);
}

function createMiniCityGeo(isCapital) {
  const s = isCapital ? 1.2 : 0.98;
  const parts = [
    // Square Han rammed-earth city walls
    { geo: new THREE.BoxGeometry(2.75 * s, 0.85 * s, 2.75 * s), color: 0x9b8e7a, pos: [0, 0.42 * s, 0] },
    { geo: new THREE.BoxGeometry(2.15 * s, 0.52 * s, 2.15 * s), color: 0xcbb692, pos: [0, 0.78 * s, 0] },
    // Central keep & warm Han tiled roof with golden finial
    { geo: new THREE.BoxGeometry(1.15 * s, 0.56 * s, 1.15 * s), color: 0x8f2d24, pos: [0, 1.18 * s, 0] },
    { geo: new THREE.ConeGeometry(1.22 * s, 0.82 * s, 4), color: isCapital ? 0xd9a742 : 0x5c6670, pos: [0, 1.72 * s, 0], rot: [0, Math.PI / 4, 0] },
    { geo: new THREE.BoxGeometry(0.28 * s, 0.24 * s, 0.28 * s), color: 0xf2cb6b, pos: [0, 2.12 * s, 0] },
    // 4 Corner turrets with slate caps
    { geo: new THREE.BoxGeometry(0.52 * s, 1.18 * s, 0.52 * s), color: 0x837766, pos: [-1.2 * s, 0.59 * s, -1.2 * s] },
    { geo: new THREE.BoxGeometry(0.52 * s, 1.18 * s, 0.52 * s), color: 0x837766, pos: [1.2 * s, 0.59 * s, -1.2 * s] },
    { geo: new THREE.BoxGeometry(0.52 * s, 1.18 * s, 0.52 * s), color: 0x837766, pos: [-1.2 * s, 0.59 * s, 1.2 * s] },
    { geo: new THREE.BoxGeometry(0.52 * s, 1.18 * s, 0.52 * s), color: 0x837766, pos: [1.2 * s, 0.59 * s, 1.2 * s] },
  ];
  if (isCapital) {
    parts.push(
      { geo: new THREE.BoxGeometry(1.65 * s, 0.65 * s, 1.65 * s), color: 0xa62f26, pos: [0, 1.28 * s, 0] },
      { geo: new THREE.ConeGeometry(1.6 * s, 0.92 * s, 4), color: 0xe3b149, pos: [0, 1.98 * s, 0], rot: [0, Math.PI / 4, 0] },
      { geo: new THREE.SphereGeometry(0.22 * s, 6, 5), color: 0xffe084, pos: [0, 2.48 * s, 0], keepNormals: true },
    );
  }
  return mergeColoredParts(parts);
}

function createMiniPassGeo() {
  return mergeColoredParts([
    { geo: new THREE.BoxGeometry(3.5, 1.1, 1.45), color: 0x7e776a, pos: [0, 0.55, 0] },
    { geo: new THREE.BoxGeometry(0.95, 1.5, 1.7), color: 0x676156, pos: [-1.45, 0.75, 0] },
    { geo: new THREE.BoxGeometry(0.95, 1.5, 1.7), color: 0x676156, pos: [1.45, 0.75, 0] },
    { geo: new THREE.BoxGeometry(1.4, 0.8, 1.0), color: 0x8f2c24, pos: [0, 1.38, 0] },
    { geo: new THREE.ConeGeometry(1.25, 0.75, 4), color: 0x33373b, pos: [0, 2.05, 0], rot: [0, Math.PI / 4, 0] },
  ]);
}

function initColors(mesh, count, defaultCol = WHITE) {
  for (let i = 0; i < count; i++) mesh.setColorAt(i, defaultCol);
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

export function createWorldRenderer(worldSim, sharedEnvMap) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfd6cb);
  scene.fog = new THREE.FogExp2(0xd5d2c1, 0.0042);
  if (sharedEnvMap) {
    scene.environment = sharedEnvMap;
    scene.environmentIntensity = 0.72;
  }

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / Math.max(1, window.innerHeight), 1.0, 360);

  // Warm ink-wash 3-point lighting
  const hemi = new THREE.HemisphereLight(0xfff1d4, 0x5c6b52, 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff0d2, 1.55);
  sun.position.set(45, 88, 52);
  sun.castShadow = false; // Keep grand map ultra fast on mobile GPUs
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x9ec0d4, 0.55);
  rim.position.set(-55, 42, -62);
  scene.add(rim);

  const grid = worldSim.grid;
  const bounds = getMapWorldBounds();

  // 1) Surrounding sea & river bed plane (1 draw call)
  const seaPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 260),
    new THREE.MeshStandardMaterial({
      color: 0x3a6f82,
      roughness: 0.58,
      metalness: 0.14,
    }),
  );
  seaPlane.rotation.x = -Math.PI / 2;
  seaPlane.position.set((bounds.minX + bounds.maxX) * 0.5, 0.06, (bounds.minZ + bounds.maxZ) * 0.5);
  scene.add(seaPlane);

  // 2) Instanced 1008 Hex Grid Tiles (1 draw call — gaps expose crisp ink grid lines!)
  const hexGeo = new THREE.CylinderGeometry(HEX_RADIUS * 0.955, HEX_RADIUS * 0.985, 1.0, 6);
  const hexMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.05,
  });
  const hexMesh = new THREE.InstancedMesh(hexGeo, hexMat, grid.cells.length);
  hexMesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const mountainPositions = [];
  const forestPositions = [];

  for (let i = 0; i < grid.cells.length; i++) {
    const cell = grid.cells[i];
    const wp = hexToWorld(cell.col, cell.row);
    const meta = TERRAIN_META[cell.terrain] || TERRAIN_META.plain;
    const h = meta.elev;
    dummy.position.set(wp.x, h * 0.5, wp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    hexMesh.setMatrixAt(i, dummy.matrix);

    // Subtle organic tint variation across plains/forests/deserts
    const noise = ((cell.col * 29 + cell.row * 17) % 11) / 11;
    tmpColor.setHex(meta.color);
    if (cell.terrain === 'plain' || cell.terrain === 'forest' || cell.terrain === 'desert') {
      tmpColor.offsetHSL(0, 0, (noise - 0.5) * 0.045);
    }
    hexMesh.setColorAt(i, tmpColor);

    if (cell.terrain === 'mountain') mountainPositions.push({ x: wp.x, y: h, z: wp.z, s: 0.9 + noise * 0.35, r: noise * 6.28 });
    else if (cell.terrain === 'forest') forestPositions.push({ x: wp.x, y: h, z: wp.z, s: 0.85 + noise * 0.25, r: noise * 6.28 });
  }
  hexMesh.instanceMatrix.needsUpdate = true;
  if (hexMesh.instanceColor) hexMesh.instanceColor.needsUpdate = true;
  scene.add(hexMesh);

  // 3) Ink-wash Mountains (1 draw call)
  const mountainMesh = new THREE.InstancedMesh(
    createMiniMountainGeo(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.04 }),
    Math.max(1, mountainPositions.length),
  );
  mountainMesh.frustumCulled = false;
  mountainPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.08, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.set(p.s, p.s * 1.15, p.s);
    dummy.updateMatrix();
    mountainMesh.setMatrixAt(idx, dummy.matrix);
    mountainMesh.setColorAt(idx, WHITE);
  });
  mountainMesh.count = mountainPositions.length;
  mountainMesh.instanceMatrix.needsUpdate = true;
  if (mountainMesh.instanceColor) mountainMesh.instanceColor.needsUpdate = true;
  scene.add(mountainMesh);

  // 4) Pine Forest Clusters (1 draw call)
  const forestMesh = new THREE.InstancedMesh(
    createMiniForestGeo(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 }),
    Math.max(1, forestPositions.length),
  );
  forestMesh.frustumCulled = false;
  forestPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.05, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.set(p.s, p.s, p.s);
    dummy.updateMatrix();
    forestMesh.setMatrixAt(idx, dummy.matrix);
    forestMesh.setColorAt(idx, WHITE);
  });
  forestMesh.count = forestPositions.length;
  forestMesh.instanceMatrix.needsUpdate = true;
  if (forestMesh.instanceColor) forestMesh.instanceColor.needsUpdate = true;
  scene.add(forestMesh);

  // 5) 42 Cities + 3 Passes split into 3 merged pools (normal, capital/major, pass)
  const normalCities = worldSim.settlements.filter((s) => s.size === 'normal');
  const capitalCities = worldSim.settlements.filter((s) => s.size === 'capital' || s.size === 'major');
  const passList = worldSim.settlements.filter((s) => s.size === 'pass');

  const buildCityMesh = (geo, list) => {
    const m = new THREE.InstancedMesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.2 }),
      Math.max(1, list.length),
    );
    m.frustumCulled = false;
    list.forEach((s, idx) => {
      const wp = hexToWorld(s.col, s.row);
      const cell = grid.cellMap.get(hexKey(s.col, s.row));
      dummy.position.set(wp.x, cell?.elev ?? 0.55, wp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(idx, dummy.matrix);
      m.setColorAt(idx, WHITE);
    });
    m.count = list.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    scene.add(m);
    return m;
  };
  buildCityMesh(createMiniCityGeo(false), normalCities);
  buildCityMesh(createMiniCityGeo(true), capitalCities);
  buildCityMesh(createMiniPassGeo(), passList);

  // 6) Dynamic Faction Ownership Base Rings & City Banner Flags (2 draw calls for all 45!)
  const totalS = worldSim.settlements.length;
  const ringGeo = new THREE.RingGeometry(HEX_RADIUS * 0.72, HEX_RADIUS * 0.92, 6);
  ringGeo.rotateX(-Math.PI / 2);
  ringGeo.rotateY(Math.PI / 6);
  const cityRingMesh = new THREE.InstancedMesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    totalS,
  );
  cityRingMesh.frustumCulled = false;
  initColors(cityRingMesh, totalS);
  scene.add(cityRingMesh);

  const flagGeo = new THREE.BoxGeometry(1.15, 0.82, 0.08);
  const cityFlagMesh = new THREE.InstancedMesh(
    flagGeo,
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    totalS,
  );
  cityFlagMesh.frustumCulled = false;
  initColors(cityFlagMesh, totalS);
  scene.add(cityFlagMesh);

  // 7) Highlight Hex Rings (emerald reachable, crimson attackable, gold selection/path)
  const MAX_HL = 180;
  const hlGeo = new THREE.RingGeometry(HEX_RADIUS * 0.62, HEX_RADIUS * 0.9, 6);
  hlGeo.rotateX(-Math.PI / 2);
  hlGeo.rotateY(Math.PI / 6);
  const hlMesh = new THREE.InstancedMesh(
    hlGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    MAX_HL,
  );
  hlMesh.frustumCulled = false;
  initColors(hlMesh, MAX_HL);
  scene.add(hlMesh);

  // 8) 3D Army Sandbox Pieces (reusing our sculpted cavalry/infantry/archer geometries!)
  const MAX_ARMIES = 32;
  const armyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 });
  const armyPools = {
    Cavalry: new THREE.InstancedMesh(createCavalryGeometry(true), armyMat, MAX_ARMIES),
    Infantry: new THREE.InstancedMesh(createInfantryGeometry(true), armyMat, MAX_ARMIES),
    Archer: new THREE.InstancedMesh(createArcherGeometry(true), armyMat, MAX_ARMIES),
  };
  Object.values(armyPools).forEach((m) => {
    m.frustumCulled = false;
    initColors(m, MAX_ARMIES);
    scene.add(m);
  });

  const armyBaseMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1.18, 1.32, 0.22, 16),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 }),
    MAX_ARMIES,
  );
  armyBaseMesh.frustumCulled = false;
  initColors(armyBaseMesh, MAX_ARMIES);
  scene.add(armyBaseMesh);

  // Bespoke 3D officer miniatures (reusing cached BufferGeometry per officerKey, 1 draw call per active hero army!)
  const officerMiniMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.28 });
  const officerMiniMeshes = new Map();
  function getOrCreateOfficerMini(armyId, officerKey) {
    const existing = officerMiniMeshes.get(armyId);
    if (existing && existing.officerKey === officerKey) return existing.mesh;
    if (existing) {
      scene.remove(existing.mesh);
      officerMiniMeshes.delete(armyId);
    }
    const geo = createMiniOfficerGeometry(officerKey);
    const mesh = new THREE.Mesh(geo, officerMiniMat);
    mesh.scale.set(0.95, 0.95, 0.95);
    scene.add(mesh);
    officerMiniMeshes.set(armyId, { mesh, officerKey });
    return mesh;
  }

  // Spy network floating violet-gold indicator rings over infiltrated cities (1 draw call)
  const MAX_SPY_MARKERS = 16;
  const spyRingGeo = new THREE.TorusGeometry(HEX_RADIUS * 0.62, 0.085, 6, 20);
  spyRingGeo.rotateX(Math.PI / 2);
  const spyMarkerMesh = new THREE.InstancedMesh(
    spyRingGeo,
    new THREE.MeshBasicMaterial({ color: 0xd98cff, transparent: true, opacity: 0.88, depthWrite: false }),
    MAX_SPY_MARKERS,
  );
  spyMarkerMesh.frustumCulled = false;
  initColors(spyMarkerMesh, MAX_SPY_MARKERS);
  scene.add(spyMarkerMesh);

  // Raycasting helper
  const raycaster = new THREE.Raycaster();
  const ndcVec = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.45);
  const hitPt = new THREE.Vector3();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  return {
    scene,
    camera,
    pickHexFromNDC(ndcX, ndcY) {
      ndcVec.set(ndcX, ndcY);
      raycaster.setFromCamera(ndcVec, camera);
      const hits = raycaster.intersectObject(hexMesh, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const cell = grid.cells[hits[0].instanceId];
        if (cell) return { col: cell.col, row: cell.row };
      }
      if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
        const off = worldToHex(hitPt.x, hitPt.z);
        if (grid.cellMap.has(hexKey(off.col, off.row))) return off;
      }
      return null;
    },
    sync(sim, time) {
      // Update 45 settlement faction rings & flags
      let spyIdx = 0;
      for (let i = 0; i < sim.settlements.length; i++) {
        const s = sim.settlements[i];
        const wp = hexToWorld(s.col, s.row);
        const cell = grid.cellMap.get(hexKey(s.col, s.row));
        const elev = cell?.elev ?? 0.55;
        const colHex = (FACTIONS[s.faction] || FACTIONS.neutral).hex;

        dummy.position.set(wp.x, elev + 0.08, wp.z);
        dummy.rotation.set(0, 0, 0);
        const pulse = sim.selectedCityId === s.id ? 1.05 + Math.sin(time * 5.2) * 0.06 : 1.0;
        dummy.scale.set(pulse, 1, pulse);
        dummy.updateMatrix();
        cityRingMesh.setMatrixAt(i, dummy.matrix);
        cityRingMesh.setColorAt(i, tmpColor.setHex(colHex));

        const flagH = s.size === 'capital' || s.size === 'major' ? 3.2 : s.size === 'pass' ? 2.9 : 2.35;
        dummy.position.set(wp.x + 0.58, elev + flagH, wp.z);
        dummy.rotation.set(0, Math.sin(time * 3.4 + i) * 0.16, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cityFlagMesh.setMatrixAt(i, dummy.matrix);
        cityFlagMesh.setColorAt(i, tmpColor.setHex(colHex));

        if (sim.getSpyAtCity?.(s.id) && spyIdx < MAX_SPY_MARKERS) {
          const spPulse = 0.94 + Math.sin(time * 3.8 + spyIdx) * 0.08;
          dummy.position.set(wp.x, elev + 1.85 + Math.sin(time * 2.6 + spyIdx) * 0.18, wp.z);
          dummy.rotation.set(0, time * 0.8 + spyIdx, 0);
          dummy.scale.set(spPulse, 1, spPulse);
          dummy.updateMatrix();
          spyMarkerMesh.setMatrixAt(spyIdx++, dummy.matrix);
        }
      }
      cityRingMesh.instanceMatrix.needsUpdate = true;
      if (cityRingMesh.instanceColor) cityRingMesh.instanceColor.needsUpdate = true;
      cityFlagMesh.instanceMatrix.needsUpdate = true;
      if (cityFlagMesh.instanceColor) cityFlagMesh.instanceColor.needsUpdate = true;

      spyMarkerMesh.count = spyIdx;
      for (let i = spyIdx; i < MAX_SPY_MARKERS; i++) spyMarkerMesh.setMatrixAt(i, zeroMat);
      spyMarkerMesh.instanceMatrix.needsUpdate = true;

      // Update highlight hex rings
      let hlIdx = 0;
      const pulseReach = 0.88 + Math.sin(time * 4.5) * 0.06;
      for (const node of sim.reachableData.reachable.values()) {
        if (hlIdx >= MAX_HL) break;
        const wp = hexToWorld(node.col, node.row);
        const cell = grid.cellMap.get(hexKey(node.col, node.row));
        dummy.position.set(wp.x, (cell?.elev ?? 0.45) + 0.11, wp.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(pulseReach, 1, pulseReach);
        dummy.updateMatrix();
        hlMesh.setMatrixAt(hlIdx, dummy.matrix);
        hlMesh.setColorAt(hlIdx, COL_REACH);
        hlIdx++;
      }
      const pulseAtk = 0.94 + Math.sin(time * 7.5) * 0.06;
      for (const node of sim.reachableData.attackable.values()) {
        if (hlIdx >= MAX_HL) break;
        const wp = hexToWorld(node.col, node.row);
        const cell = grid.cellMap.get(hexKey(node.col, node.row));
        dummy.position.set(wp.x, (cell?.elev ?? 0.5) + 0.15, wp.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(pulseAtk, 1, pulseAtk);
        dummy.updateMatrix();
        hlMesh.setMatrixAt(hlIdx, dummy.matrix);
        hlMesh.setColorAt(hlIdx, COL_ATTACK);
        hlIdx++;
      }
      for (const pt of sim.previewPath) {
        if (hlIdx >= MAX_HL) break;
        const wp = hexToWorld(pt.col, pt.row);
        const cell = grid.cellMap.get(hexKey(pt.col, pt.row));
        dummy.position.set(wp.x, (cell?.elev ?? 0.45) + 0.17, wp.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.68, 1, 0.68);
        dummy.updateMatrix();
        hlMesh.setMatrixAt(hlIdx, dummy.matrix);
        hlMesh.setColorAt(hlIdx, COL_PATH);
        hlIdx++;
      }
      if (sim.selectedHex && hlIdx < MAX_HL) {
        const wp = hexToWorld(sim.selectedHex.col, sim.selectedHex.row);
        const cell = grid.cellMap.get(hexKey(sim.selectedHex.col, sim.selectedHex.row));
        const sc = 0.98 + Math.sin(time * 5.2) * 0.05;
        dummy.position.set(wp.x, (cell?.elev ?? 0.45) + 0.2, wp.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(sc, 1, sc);
        dummy.updateMatrix();
        hlMesh.setMatrixAt(hlIdx, dummy.matrix);
        hlMesh.setColorAt(hlIdx, COL_SELECT);
        hlIdx++;
      }
      hlMesh.count = hlIdx;
      for (let i = hlIdx; i < MAX_HL; i++) hlMesh.setMatrixAt(i, zeroMat);
      hlMesh.instanceMatrix.needsUpdate = true;
      if (hlMesh.instanceColor) hlMesh.instanceColor.needsUpdate = true;

      // Update 3D army tokens (bespoke sculpted officer miniatures for named generals!)
      const counts = { Cavalry: 0, Infantry: 0, Archer: 0 };
      const activeIds = new Set();
      let baseIdx = 0;
      for (const a of sim.armies) {
        if (a.troops <= 0 || baseIdx >= MAX_ARMIES) continue;
        activeIds.add(a.id);
        const cell = grid.cellMap.get(hexKey(a.col, a.row));
        const elev = cell?.elev ?? 0.45;
        const moving = !!a.moveTo;
        const bob = moving ? Math.abs(Math.sin(a.bobPhase)) * 0.42 : Math.sin(time * 2.5 + a.id) * 0.06;
        const facCol = (FACTIONS[a.faction] || FACTIONS.neutral).hex;

        // Base plinth ring tinted by faction (or pulsing magenta if confused by 离间敌军)
        dummy.position.set(a.visualX, elev + 0.14, a.visualZ);
        dummy.rotation.set(0, 0, 0);
        const selScale = sim.selectedArmyId === a.id ? 1.16 : 1.0;
        dummy.scale.set(selScale, 1, selScale);
        dummy.updateMatrix();
        armyBaseMesh.setMatrixAt(baseIdx, dummy.matrix);
        armyBaseMesh.setColorAt(
          baseIdx,
          tmpColor.setHex(a.confusedTurns > 0 ? 0xf06292 : facCol),
        );
        baseIdx++;

        if (a.officerKey && OFFICERS_HAS_MODEL(a.officerKey)) {
          const mini = getOrCreateOfficerMini(a.id, a.officerKey);
          mini.visible = true;
          const sway = a.confusedTurns > 0 ? Math.sin(time * 7 + a.id) * 0.4 : 0;
          mini.position.set(a.visualX, elev + 0.22 + bob, a.visualZ);
          mini.rotation.set(0, a.yaw + sway, 0);
        } else {
          const pool = armyPools[a.unitType] || armyPools.Cavalry;
          const idx = counts[a.unitType] ?? 0;
          dummy.position.set(a.visualX, elev + 0.25 + bob, a.visualZ);
          dummy.rotation.set(0, a.yaw, 0);
          dummy.scale.set(1.08, 1.08, 1.08);
          dummy.updateMatrix();
          pool.setMatrixAt(idx, dummy.matrix);
          pool.setColorAt(idx, a.faction === 'liuBei' ? WHITE : tmpColor.setHex(facCol).lerp(WHITE, 0.35));
          counts[a.unitType] = idx + 1;
        }
      }
      // Hide/cleanup removed armies' bespoke meshes
      officerMiniMeshes.forEach((entry, aid) => {
        if (!activeIds.has(aid)) {
          scene.remove(entry.mesh);
          officerMiniMeshes.delete(aid);
        }
      });

      armyBaseMesh.count = baseIdx;
      for (let i = baseIdx; i < MAX_ARMIES; i++) armyBaseMesh.setMatrixAt(i, zeroMat);
      armyBaseMesh.instanceMatrix.needsUpdate = true;
      if (armyBaseMesh.instanceColor) armyBaseMesh.instanceColor.needsUpdate = true;

      Object.entries(armyPools).forEach(([k, mesh]) => {
        const used = counts[k] || 0;
        mesh.count = used;
        for (let i = used; i < MAX_ARMIES; i++) mesh.setMatrixAt(i, zeroMat);
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });
    },
  };
}

function OFFICERS_HAS_MODEL(key) {
  return !!key;
}

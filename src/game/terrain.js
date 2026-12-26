import * as THREE from 'three';
import { COLORS, WORLD } from './config.js';
import { mergeColoredParts, createFlutteringFlag } from './geometry.js';

export function roadCenterX(z) {
  return Math.sin(z * 0.055) * 5.2;
}

export function creekCenterZ(x) {
  return -22.5 + Math.sin(x * 0.075) * 3.2;
}

export function getRoadDistance(x, z) {
  if (z < -42) return Math.abs(x);
  return Math.abs(x - roadCenterX(z));
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getTerrainHeight(x, z) {
  let h = Math.sin(x * 0.065) * Math.cos(z * 0.058) * 0.35;

  const sideDist = Math.abs(x);
  if (sideDist > 34) {
    const t = smoothstep(34, 72, sideDist);
    h += t * t * (7.6 + Math.sin(z * 0.11 + x * 0.05) * 3.0);
  }

  if (z < -48) {
    const t = smoothstep(-48, -76, z);
    h += t * (7.2 + Math.cos(x * 0.09) * 2.4);
  }

  if (z > 50) {
    const t = smoothstep(50, 76, z);
    h += t * (4.4 + Math.sin(x * 0.08) * 1.4);
  }

  const fortPlateau = 1.0 - smoothstep(-32, -24, z);
  h += fortPlateau * 1.25 * (1.0 - smoothstep(26, 48, Math.abs(x)));

  const campDist = Math.hypot(x - WORLD.campPos.x, z - WORLD.campPos.z);
  h += (1.0 - smoothstep(4, 15, campDist)) * 0.65;

  const flagDist = Math.hypot(x - WORLD.flagPos.x, z - WORLD.flagPos.z);
  h += (1.0 - smoothstep(5, 13, flagDist)) * 0.95;

  const rd = getRoadDistance(x, z);
  if (rd < 5.5 && z > -42 && z < 44) {
    const roadFlat = 1.0 - smoothstep(2.0, 5.5, rd);
    const targetH = fortPlateau * 1.25 * (1.0 - smoothstep(26, 48, Math.abs(x)));
    h = h * (1 - roadFlat * 0.68) + targetH * (roadFlat * 0.68);
  }

  // Carve shallow scenic creek across the midfield valley except beneath the dirt road ford
  const cz = creekCenterZ(x);
  const creekDist = Math.abs(z - cz);
  if (creekDist < 4.6 && Math.abs(x) < 48) {
    const bank = 1.0 - smoothstep(1.6, 4.6, creekDist);
    const bridgeKeep = rd < 4.2 ? 0.18 : 1.0;
    h -= bank * 0.52 * bridgeKeep;
  }

  return h;
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Bakes a lightweight warm golden-hour environment map once at startup for PBR IBL.
 */
export function createWarmSkyEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const domeGeo = new THREE.SphereGeometry(40, 16, 12);
  const pos = domeGeo.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color(0x4c7ca3);
  const horizon = new THREE.Color(0xf5cfa0);
  const ground = new THREE.Color(0x5f683d);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 40;
    if (y >= 0) tmp.copy(horizon).lerp(zenith, Math.pow(y, 0.55));
    else tmp.copy(horizon).lerp(ground, Math.min(1, -y * 2.5));
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  // Warm sun highlight lobe in environment map
  const sunGeo = new THREE.SphereGeometry(6, 12, 8);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffe4aa });
  const sunOrb = new THREE.Mesh(sunGeo, sunMat);
  sunOrb.position.set(-18, 16, -24);
  envScene.add(sunOrb);

  const rt = pmrem.fromScene(envScene, 0.04);
  domeGeo.dispose();
  domeMat.dispose();
  sunGeo.dispose();
  sunMat.dispose();
  pmrem.dispose();
  return rt.texture;
}

function createSkyDome() {
  const geo = new THREE.SphereGeometry(150, 24, 14);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color(0x46769e);
  const midSky = new THREE.Color(0x8fa9b8);
  const horizon = new THREE.Color(0xf2d1a0);
  const sunsetGlow = new THREE.Color(0xffb56b);
  const ground = new THREE.Color(0xcab289);
  const tmp = new THREE.Color();
  const sunDir = new THREE.Vector3(-56, 56, -112).normalize();
  const vDir = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    vDir.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const y = vDir.y;
    if (y >= 0) {
      if (y < 0.25) {
        tmp.copy(horizon).lerp(midSky, y / 0.25);
      } else {
        tmp.copy(midSky).lerp(zenith, Math.pow((y - 0.25) / 0.75, 0.78));
      }
      const sunDot = Math.max(0, vDir.dot(sunDir));
      tmp.lerp(sunsetGlow, Math.pow(sunDot, 4.0) * 0.58);
    } else {
      tmp.copy(horizon).lerp(ground, Math.min(1, -y * 3));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  return new THREE.Mesh(geo, mat);
}

function createTerrainMesh() {
  const size = WORLD.terrainSize;
  const segs = 96;
  const raw = new THREE.PlaneGeometry(size, size, segs, segs);
  raw.rotateX(-Math.PI / 2);

  const rawPos = raw.getAttribute('position');
  for (let i = 0; i < rawPos.count; i++) {
    const x = rawPos.getX(i);
    const z = rawPos.getZ(i);
    rawPos.setY(i, getTerrainHeight(x, z));
  }

  const geo = raw.toNonIndexed();
  raw.dispose();
  geo.computeVertexNormals();

  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);

  const grassA = new THREE.Color(0x6a8745);
  const grassB = new THREE.Color(0x526d37);
  const grassSun = new THREE.Color(0x839c52);
  const dirt = new THREE.Color(0xc5a26d);
  const dirtRut = new THREE.Color(0x947247);
  const bankSand = new THREE.Color(0xb99e6e);
  const rock = new THREE.Color(0x8b816b);
  const moss = new THREE.Color(0x606e44);
  const tmp = new THREE.Color();

  for (let f = 0; f < pos.count; f += 3) {
    const cx = (pos.getX(f) + pos.getX(f + 1) + pos.getX(f + 2)) / 3;
    const cy = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3;
    const cz = (pos.getZ(f) + pos.getZ(f + 1) + pos.getZ(f + 2)) / 3;
    const ny = (norm.getY(f) + norm.getY(f + 1) + norm.getY(f + 2)) / 3;

    const rd = getRoadDistance(cx, cz);
    const creekDist = Math.abs(cz - creekCenterZ(cx));
    const fortYard = Math.abs(cx) < 25 && cz < -29 && cz > -54;
    const flagYard = Math.hypot(cx - WORLD.flagPos.x, cz - WORLD.flagPos.z) < 9.2;
    const campYard = Math.hypot(cx - WORLD.campPos.x, cz - WORLD.campPos.z) < 10.5;
    const noise = Math.sin(cx * 0.27 + cz * 0.19) * 0.5 + 0.5;
    const fine = Math.sin(cx * 0.71 - cz * 0.53) * 0.5 + 0.5;

    if (creekDist < 3.8 && Math.abs(cx) < 48 && rd >= 3.8) {
      tmp.copy(bankSand).lerp(dirtRut, (1.0 - creekDist / 3.8) * 0.45);
    } else if (rd < 3.4 && cz > -44 && cz < 45) {
      // Subtle wheel-rut shoulders along dirt road
      const rut = Math.abs(rd - 1.55) < 0.5 ? 0.36 : 0.0;
      tmp.copy(dirt).lerp(dirtRut, noise * 0.26 + rut);
    } else if (rd < 5.4 && cz > -44 && cz < 45) {
      tmp.copy(dirtRut).lerp(grassSun, (rd - 3.4) / 2.0);
    } else if (fortYard || flagYard || campYard) {
      tmp.copy(dirtRut).lerp(bankSand, 0.3 + noise * 0.28);
    } else if (ny < 0.87 || cy > 4.9) {
      tmp.copy(rock).lerp(moss, Math.max(0, Math.min(1, (ny - 0.7) * 2.1)));
    } else {
      tmp.copy(grassA).lerp(grassB, noise * 0.7);
      if (fine > 0.62) tmp.lerp(grassSun, 0.42);
      if (cy > 2.2) tmp.lerp(grassSun, Math.min(0.35, (cy - 2.2) * 0.12));
    }

    const triShade = 0.94 + ((f * 13) % 11) * 0.011;
    for (let k = 0; k < 3; k++) {
      colors[(f + k) * 3] = Math.min(1, tmp.r * triShade);
      colors[(f + k) * 3 + 1] = Math.min(1, tmp.g * triShade);
      colors[(f + k) * 3 + 2] = Math.min(1, tmp.b * triShade);
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.94,
    metalness: 0.0,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

function createCreekWater() {
  const segX = 48;
  const segZ = 6;
  const geo = new THREE.PlaneGeometry(96, 6.2, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  const baseY = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const localZ = pos.getZ(i);
    const wz = creekCenterZ(x) + localZ;
    pos.setZ(i, wz);
    const wy = -0.05;
    pos.setY(i, wy);
    baseY[i] = wy;
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0x4b8ea3,
    roughness: 0.16,
    metalness: 0.36,
    transparent: true,
    opacity: 0.78,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return { mesh, baseY };
}

function createGrassTuftGeometry() {
  return mergeColoredParts([
    { geo: new THREE.ConeGeometry(0.22, 0.95, 4), color: 0x5c7d3c, pos: [-0.22, 0.42, 0.08], rot: [0.16, 0.2, 0.26] },
    { geo: new THREE.ConeGeometry(0.2, 1.08, 4), color: 0x8ea354, pos: [0.04, 0.48, -0.06], rot: [-0.14, 0.6, -0.1] },
    { geo: new THREE.ConeGeometry(0.18, 0.85, 4), color: 0x739149, pos: [0.24, 0.38, 0.12], rot: [0.22, 1.1, -0.25] },
  ]);
}

function createCloudGeometry() {
  return mergeColoredParts([
    { geo: new THREE.DodecahedronGeometry(3.2, 0), color: 0xfff6e8, pos: [0, 0, 0], scale: [1.5, 0.6, 1.0] },
    { geo: new THREE.DodecahedronGeometry(2.6, 0), color: 0xffefd6, pos: [-3.4, -0.4, 0.6], scale: [1.2, 0.55, 0.9] },
    { geo: new THREE.DodecahedronGeometry(2.7, 0), color: 0xffe9c8, pos: [3.2, -0.5, -0.4], scale: [1.3, 0.55, 0.95] },
    { geo: new THREE.DodecahedronGeometry(2.1, 0), color: 0xffffff, pos: [0.8, 0.9, 0.5], scale: [1.1, 0.55, 0.85] },
  ]);
}

function createTreeGeometry() {
  return mergeColoredParts([
    { geo: new THREE.CylinderGeometry(0.24, 0.38, 1.8, 5), color: COLORS.wood, pos: [0, 0.9, 0] },
    { geo: new THREE.ConeGeometry(1.8, 2.8, 6), color: COLORS.pineC, pos: [0, 2.6, 0] },
    { geo: new THREE.ConeGeometry(1.42, 2.45, 6), color: COLORS.pineA, pos: [0, 4.05, 0], rot: [0, 0.5, 0] },
    { geo: new THREE.ConeGeometry(0.95, 1.95, 5), color: COLORS.pineB, pos: [0, 5.25, 0], rot: [0, 1.1, 0] },
  ]);
}

function createBarricadeGeometry() {
  return mergeColoredParts([
    { geo: new THREE.BoxGeometry(3.2, 0.24, 0.24), color: COLORS.wood, pos: [0, 0.65, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 4), color: COLORS.woodLight, pos: [-1.15, 0.78, 0.18], rot: [0.58, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 4), color: COLORS.woodLight, pos: [-1.15, 0.78, -0.18], rot: [-0.58, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 4), color: COLORS.woodLight, pos: [0, 0.78, 0.18], rot: [0.58, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 4), color: COLORS.woodLight, pos: [0, 0.78, -0.18], rot: [-0.58, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 4), color: COLORS.woodLight, pos: [1.15, 0.78, 0.18], rot: [0.58, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 4), color: COLORS.woodLight, pos: [1.15, 0.78, -0.18], rot: [-0.58, 0, 0] },
  ]);
}

function createTentParts(x, z, rotY, roofHex, trimHex) {
  const y = getTerrainHeight(x, z);
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const tx = (lx, lz) => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
  const [bx, bz] = tx(0, 0);
  const [dx, dz] = tx(0, 2.1);
  return [
    { geo: new THREE.BoxGeometry(5.6, 2.1, 4.2), color: 0xddd2b6, pos: [bx, y + 1.0, bz], rot: [0, rotY, 0] },
    { geo: new THREE.ConeGeometry(4.2, 2.2, 4), color: roofHex, pos: [bx, y + 3.05, bz], rot: [0, rotY + Math.PI / 4, 0], scale: [1.05, 1, 0.85] },
    { geo: new THREE.BoxGeometry(5.8, 0.25, 4.4), color: trimHex, pos: [bx, y + 2.02, bz], rot: [0, rotY, 0] },
    { geo: new THREE.BoxGeometry(1.4, 1.6, 0.22), color: 0x2c2420, pos: [dx, y + 0.8, dz], rot: [0, rotY, 0] },
  ];
}

function createBrazierParts(x, z, yBase) {
  return [
    { geo: new THREE.CylinderGeometry(0.55, 0.42, 0.25, 6), color: COLORS.stone, pos: [x, yBase + 0.12, z] },
    { geo: new THREE.CylinderGeometry(0.14, 0.18, 1.15, 5), color: 0x2c2725, pos: [x, yBase + 0.72, z] },
    { geo: new THREE.CylinderGeometry(0.62, 0.34, 0.42, 6), color: 0x2a2320, pos: [x, yBase + 1.38, z] },
    { geo: new THREE.CylinderGeometry(0.46, 0.46, 0.12, 6), color: 0x5c2015, pos: [x, yBase + 1.54, z] },
  ];
}

export function createEnvironment(scene, flagsOut) {
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  scene.fog = new THREE.Fog(0xdec7a1, 78, 168);
  envGroup.add(createSkyDome());

  // Glowing sunset sun disc + halo in northwest sky
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(7.2, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff3cf, fog: false, depthWrite: false }),
  );
  sunDisc.position.set(-56, 56, -112);
  sunDisc.lookAt(0, 0, 0);
  envGroup.add(sunDisc);

  const sunHalo = new THREE.Mesh(
    new THREE.CircleGeometry(14.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xffc67a, transparent: true, opacity: 0.26, fog: false, depthWrite: false }),
  );
  sunHalo.position.set(-56.5, 56, -113);
  sunHalo.lookAt(0, 0, 0);
  envGroup.add(sunHalo);

  // Golden-hour 3-point stylized lighting (hemisphere + crisp sun + warm sunset rim)
  const hemi = new THREE.HemisphereLight(0xffe8c2, 0x55643d, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffeed0, 1.75);
  sun.position.set(42, 68, 34);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -54;
  sun.shadow.camera.right = 54;
  sun.shadow.camera.top = 54;
  sun.shadow.camera.bottom = -54;
  sun.shadow.camera.near = 15;
  sun.shadow.camera.far = 175;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 2.4;
  scene.add(sun);

  const rimLight = new THREE.DirectionalLight(0xffad5c, 0.62);
  rimLight.position.set(-42, 32, -52);
  rimLight.castShadow = false;
  scene.add(rimLight);

  // High-res faceted PBR terrain (1 draw call)
  envGroup.add(createTerrainMesh());

  // Glistening shallow creek water ribbon (1 draw call)
  const creek = createCreekWater();
  envGroup.add(creek.mesh);

  // Drifting stylized low-poly clouds (1 draw call)
  const rng = seededRandom(19002);
  const cloudData = [];
  const cloudCount = 10;
  for (let i = 0; i < cloudCount; i++) {
    cloudData.push({
      x: (rng() - 0.5) * 165,
      y: 34 + rng() * 13,
      z: -80 + rng() * 140,
      s: 0.78 + rng() * 0.75,
      speed: 1.0 + rng() * 1.4,
    });
  }
  const cloudMesh = new THREE.InstancedMesh(
    createCloudGeometry(),
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.82, fog: false }),
    cloudCount,
  );
  cloudMesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  cloudData.forEach((c, i) => {
    dummy.position.set(c.x, c.y, c.z);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.set(c.s, c.s, c.s);
    dummy.updateMatrix();
    cloudMesh.setMatrixAt(i, dummy.matrix);
    cloudMesh.setColorAt(i, tint.setRGB(1, 0.98, 0.94));
  });
  cloudMesh.instanceMatrix.needsUpdate = true;
  if (cloudMesh.instanceColor) cloudMesh.instanceColor.needsUpdate = true;
  envGroup.add(cloudMesh);

  // Instanced grass tufts & golden meadow accents (1 draw call, toggled off in Low tier)
  const grassGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.88,
    metalness: 0.0,
  });
  const grassMax = 280;
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassMax);
  grassMesh.castShadow = false;
  grassMesh.receiveShadow = true;
  let placedGrass = 0;
  for (let attempt = 0; attempt < 950 && placedGrass < grassMax; attempt++) {
    const x = (rng() - 0.5) * 108;
    const z = (rng() - 0.5) * 108;
    if (getRoadDistance(x, z) < 4.5) continue;
    if (Math.abs(z - creekCenterZ(x)) < 3.9) continue;
    if (Math.abs(x) < 25 && z < -28 && z > -54) continue;
    if (Math.hypot(x - WORLD.flagPos.x, z - WORLD.flagPos.z) < 9.5) continue;
    if (Math.hypot(x - WORLD.campPos.x, z - WORLD.campPos.z) < 10.5) continue;
    const s = 0.72 + rng() * 0.68;
    dummy.position.set(x, getTerrainHeight(x, z) - 0.06, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.85 + rng() * 0.35), s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(placedGrass, dummy.matrix);
    // Occasional golden wildflower/wheat tuft tint
    if (rng() < 0.22) tint.setHex(0xead287);
    else tint.setRGB(0.92 + rng() * 0.16, 0.96 + rng() * 0.12, 0.88 + rng() * 0.12);
    grassMesh.setColorAt(placedGrass, tint);
    placedGrass++;
  }
  grassMesh.count = placedGrass;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  envGroup.add(grassMesh);

  // Instanced cypress/pine trees with subtle autumn-pine / emerald variety (1 draw call)
  const treeGeo = createTreeGeometry();
  const treeMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.88,
    metalness: 0.02,
  });
  const treePositions = [];
  for (let attempt = 0; attempt < 460 && treePositions.length < 74; attempt++) {
    const x = (rng() - 0.5) * 144;
    const z = (rng() - 0.5) * 144;
    const rd = getRoadDistance(x, z);
    const inFort = Math.abs(x) < 28 && z < -25 && z > -55;
    const inFlag = Math.hypot(x - WORLD.flagPos.x, z - WORLD.flagPos.z) < 12;
    const inCamp = Math.hypot(x - WORLD.campPos.x, z - WORLD.campPos.z) < 14;
    const inCenterLane = Math.abs(x) < 28 && z > -24 && z < 34;
    if (rd < 9 || inFort || inFlag || inCamp || inCenterLane || Math.abs(z - creekCenterZ(x)) < 3.6) continue;
    let tooClose = false;
    for (let j = 0; j < treePositions.length; j++) {
      if (Math.hypot(x - treePositions[j].x, z - treePositions[j].z) < 4.6) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    treePositions.push({ x, z, s: 0.78 + rng() * 0.58, r: rng() * Math.PI * 2 });
  }
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, treePositions.length);
  trees.castShadow = true;
  trees.receiveShadow = true;
  treePositions.forEach((p, idx) => {
    dummy.position.set(p.x, getTerrainHeight(p.x, p.z) - 0.1, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.set(p.s, p.s * (0.9 + rng() * 0.28), p.s);
    dummy.updateMatrix();
    trees.setMatrixAt(idx, dummy.matrix);
    // Warm golden-olive or deep emerald pine variation
    const pick = rng();
    if (pick < 0.22) tint.setRGB(1.16, 0.98, 0.72);
    else if (pick < 0.55) tint.setRGB(0.92, 1.04, 0.92);
    else tint.setRGB(0.84, 0.95, 0.86);
    trees.setColorAt(idx, tint);
  });
  trees.instanceMatrix.needsUpdate = true;
  if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
  envGroup.add(trees);

  // Instanced low-poly rocks (1 draw call)
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x8f8878,
    flatShading: true,
    roughness: 0.92,
    metalness: 0.04,
  });
  const rockCount = 38;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  let placedRocks = 0;
  for (let attempt = 0; attempt < 280 && placedRocks < rockCount; attempt++) {
    const x = (rng() - 0.5) * 128;
    const z = (rng() - 0.5) * 128;
    if (getRoadDistance(x, z) < 6.5) continue;
    if (Math.abs(x) < 23 && z < -27 && z > -50) continue;
    if (Math.hypot(x - WORLD.flagPos.x, z - WORLD.flagPos.z) < 9.5) continue;
    if (Math.hypot(x - WORLD.campPos.x, z - WORLD.campPos.z) < 11) continue;
    if (Math.abs(x) < 18 && z > -18 && z < 28) continue;
    const sx = 0.75 + rng() * 1.45;
    const sy = 0.45 + rng() * 0.85;
    const sz = 0.75 + rng() * 1.35;
    dummy.position.set(x, getTerrainHeight(x, z) + sy * 0.35 - 0.2, z);
    dummy.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(placedRocks, dummy.matrix);
    const tone = 0.84 + rng() * 0.28;
    tint.setRGB(tone, tone * 0.98, tone * 0.94);
    rocks.setColorAt(placedRocks, tint);
    placedRocks++;
  }
  rocks.count = placedRocks;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  envGroup.add(rocks);

  // Instanced wooden barricades / 拒马 (1 draw call)
  const barLayout = [
    { x: -16, z: -4, r: 0.22 },
    { x: -12.6, z: -5, r: 0.2 },
    { x: 11.5, z: -13.5, r: -0.18 },
    { x: 15, z: -14.2, r: -0.12 },
    { x: 18.4, z: -15, r: -0.05 },
    { x: -10.5, z: -20, r: 0.1 },
    { x: -14, z: -21, r: 0.25 },
    { x: 9.2, z: -25, r: -0.2 },
    { x: 13.0, z: -25.8, r: -0.15 },
    { x: -20, z: -28, r: 0.65 },
    { x: -17, z: 10, r: 0.18 },
    { x: 16.5, z: 8, r: -0.25 },
    { x: 20, z: 6.5, r: -0.35 },
    { x: -8.5, z: 36, r: 0.15 },
    { x: 8.5, z: 36, r: -0.15 },
  ];
  const barGeo = createBarricadeGeometry();
  const barMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.85,
    metalness: 0.05,
  });
  const barricades = new THREE.InstancedMesh(barGeo, barMat, barLayout.length);
  barricades.castShadow = true;
  barricades.receiveShadow = true;
  barLayout.forEach((b, i) => {
    dummy.position.set(b.x, getTerrainHeight(b.x, b.z) - 0.08, b.z);
    dummy.rotation.set(0, b.r, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    barricades.setMatrixAt(i, dummy.matrix);
    barricades.setColorAt(i, tint.setRGB(1, 1, 1));
  });
  barricades.instanceMatrix.needsUpdate = true;
  if (barricades.instanceColor) barricades.instanceColor.needsUpdate = true;
  envGroup.add(barricades);

  // Liu Bei's Southern Camp + Creek Wooden Ford Bridge + Camp Braziers (merged into 1 draw call)
  const campParts = [
    ...createTentParts(-7.5, 45.5, 0.22, COLORS.allyJade, COLORS.allyGold),
    ...createTentParts(7.8, 45.2, -0.2, COLORS.allyJade, COLORS.allyGold),
  ];

  // Stylized wooden plank ford bridge across creek along road
  const bridgeZ = creekCenterZ(-4.5);
  const bridgeX = roadCenterX(bridgeZ);
  const bridgeY = getTerrainHeight(bridgeX, bridgeZ) + 0.08;
  for (let i = -3; i <= 3; i++) {
    const pz = bridgeZ + i * 0.95;
    campParts.push({
      geo: new THREE.BoxGeometry(7.6, 0.2, 0.72),
      color: i % 2 === 0 ? COLORS.woodLight : 0x7e5836,
      pos: [roadCenterX(pz), bridgeY, pz],
    });
  }
  // Low timber side posts marking the ford
  [-3.85, 3.85].forEach((side) => {
    [-2.8, 0, 2.8].forEach((dz) => {
      const pz = bridgeZ + dz;
      const px = roadCenterX(pz) + side;
      campParts.push({ geo: new THREE.CylinderGeometry(0.14, 0.16, 1.3, 5), color: COLORS.wood, pos: [px, bridgeY + 0.52, pz] });
      campParts.push({ geo: new THREE.SphereGeometry(0.16, 5, 4), color: COLORS.allyGold, pos: [px, bridgeY + 1.22, pz] });
    });
  });

  // Rear camp palisades
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const fx = -13 + (i < 0 ? i : 20 + i) * 1.4;
    const fz = 42.5;
    const fy = getTerrainHeight(fx, fz);
    campParts.push({ geo: new THREE.CylinderGeometry(0.18, 0.24, 2.5, 5), color: COLORS.wood, pos: [fx, fy + 1.2, fz] });
    campParts.push({ geo: new THREE.ConeGeometry(0.22, 0.55, 5), color: COLORS.woodLight, pos: [fx, fy + 2.7, fz] });
  }

  // Two camp banner poles
  [
    { x: -4.2, z: 39.2, char: '刘' },
    { x: 4.2, z: 39.2, char: '汉' },
  ].forEach((p) => {
    const py = getTerrainHeight(p.x, p.z);
    campParts.push({ geo: new THREE.CylinderGeometry(0.12, 0.16, 7.6, 5), color: COLORS.wood, pos: [p.x, py + 3.8, p.z] });
    campParts.push({ geo: new THREE.SphereGeometry(0.26, 6, 5), color: COLORS.allyGold, pos: [p.x, py + 7.7, p.z] });
    const flag = createFlutteringFlag(p.char, '#1b7a57', '#e2b659', 2.4, 3.0);
    flag.mesh.position.set(p.x, py + 6.0, p.z);
    envGroup.add(flag.mesh);
    flagsOut.push(flag);
  });

  // Two iron tripod camp braziers
  const campFlamePositions = [];
  [
    { x: -5.5, z: 38.5 },
    { x: 5.5, z: 38.5 },
  ].forEach((b) => {
    const by = getTerrainHeight(b.x, b.z);
    campParts.push(...createBrazierParts(b.x, b.z, by));
    campFlamePositions.push({ x: b.x, y: by + 1.92, z: b.z });
  });

  const campMesh = new THREE.Mesh(
    mergeColoredParts(campParts),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.84,
      metalness: 0.08,
    }),
  );
  campMesh.castShadow = true;
  campMesh.receiveShadow = true;
  envGroup.add(campMesh);

  let creekWaveTimer = 0;
  return {
    group: envGroup,
    sun,
    rimLight,
    hemi,
    grassMesh,
    cloudMesh,
    campFlamePositions,
    update(dt, time) {
      // Drift stylized low-poly clouds slowly eastward
      for (let i = 0; i < cloudCount; i++) {
        const c = cloudData[i];
        c.x += c.speed * dt;
        if (c.x > 90) c.x = -90;
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, i * 0.9, 0);
        dummy.scale.set(c.s, c.s, c.s);
        dummy.updateMatrix();
        cloudMesh.setMatrixAt(i, dummy.matrix);
      }
      cloudMesh.instanceMatrix.needsUpdate = true;

      // Gentle creek shimmer (~20fps vertex wave update for low CPU cost)
      creekWaveTimer += dt;
      if (creekWaveTimer > 0.05) {
        creekWaveTimer = 0;
        const pos = creek.mesh.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          pos.setY(i, creek.baseY[i] + Math.sin(time * 2.8 + x * 0.45 + z * 0.6) * 0.05);
        }
        pos.needsUpdate = true;
      }
    },
  };
}

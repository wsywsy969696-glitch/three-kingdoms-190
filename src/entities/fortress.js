import * as THREE from 'three';
import { COLORS, WORLD } from '../data/index.js';
import { mergeColoredParts, createFlutteringFlag, createPlaqueTexture } from './geometry.js';
import { createMasonryTextures, createWoodTextures } from '../engine/textures.js';
import { getTerrainHeight } from '../engine/terrain.js';

function createUpturnedRoofParts(cx, y, cz, width, depth, height, color = COLORS.roofTile) {
  const parts = [
    // Main sweeping hipped roof
    { geo: new THREE.ConeGeometry(Math.max(width, depth) * 0.72, height, 4), color, pos: [cx, y + height * 0.5, cz], rot: [0, Math.PI / 4, 0], scale: [width / Math.max(width, depth), 1, depth / Math.max(width, depth)] },
    // Ridge beam + upturned golden brass chiwen finials (鸱吻)
    { geo: new THREE.BoxGeometry(width * 0.48, 0.36, 0.48), color: COLORS.enemyBrass, pos: [cx, y + height - 0.08, cz] },
    { geo: new THREE.ConeGeometry(0.24, 0.65, 4), color: COLORS.allyGold, pos: [cx - width * 0.25, y + height + 0.16, cz], rot: [0, 0, 0.35] },
    { geo: new THREE.ConeGeometry(0.24, 0.65, 4), color: COLORS.allyGold, pos: [cx + width * 0.25, y + height + 0.16, cz], rot: [0, 0, -0.35] },
  ];
  // 4 upturned corner eaves (飞檐)
  const corners = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  corners.forEach(([sx, sz]) => {
    parts.push({
      geo: new THREE.ConeGeometry(0.56, 1.4, 4),
      color,
      pos: [cx + sx * width * 0.49, y + 0.32, cz + sz * depth * 0.49],
      rot: [-sz * 0.78, 0, -sx * 0.78],
    });
  });
  return parts;
}

function createTowerParts(cx, cz, baseY, masonryOut, woodOut, lanternPositions) {
  masonryOut.push(
    { geo: new THREE.BoxGeometry(7.0, 3.2, 7.0), color: COLORS.stone, pos: [cx, baseY + 1.6, cz] },
    { geo: new THREE.BoxGeometry(6.2, 6.0, 6.2), color: COLORS.rammedEarth, pos: [cx, baseY + 5.8, cz] },
    // Corner ashlar stone pilasters
    { geo: new THREE.BoxGeometry(1.1, 9.0, 1.1), color: COLORS.stoneLight, pos: [cx - 2.9, baseY + 4.5, cz + 2.9] },
    { geo: new THREE.BoxGeometry(1.1, 9.0, 1.1), color: COLORS.stoneLight, pos: [cx + 2.9, baseY + 4.5, cz + 2.9] },
  );

  woodOut.push(
    // Timber balcony deck + carved railings
    { geo: new THREE.BoxGeometry(7.5, 0.72, 7.5), color: COLORS.wood, pos: [cx, baseY + 9.0, cz] },
    { geo: new THREE.BoxGeometry(7.5, 0.85, 0.24), color: 0x5c261d, pos: [cx, baseY + 9.7, cz + 3.55] },
    { geo: new THREE.BoxGeometry(7.5, 0.85, 0.24), color: 0x5c261d, pos: [cx, baseY + 9.7, cz - 3.55] },
    { geo: new THREE.BoxGeometry(0.24, 0.85, 7.1), color: 0x5c261d, pos: [cx - 3.55, baseY + 9.7, cz] },
    { geo: new THREE.BoxGeometry(0.24, 0.85, 7.1), color: 0x5c261d, pos: [cx + 3.55, baseY + 9.7, cz] },
    // Four lacquered crimson pillars + pavilion walls
    { geo: new THREE.BoxGeometry(0.55, 3.2, 0.55), color: COLORS.enemyCrimson, pos: [cx - 2.6, baseY + 10.9, cz - 2.6] },
    { geo: new THREE.BoxGeometry(0.55, 3.2, 0.55), color: COLORS.enemyCrimson, pos: [cx + 2.6, baseY + 10.9, cz - 2.6] },
    { geo: new THREE.BoxGeometry(0.55, 3.2, 0.55), color: COLORS.enemyCrimson, pos: [cx - 2.6, baseY + 10.9, cz + 2.6] },
    { geo: new THREE.BoxGeometry(0.55, 3.2, 0.55), color: COLORS.enemyCrimson, pos: [cx + 2.6, baseY + 10.9, cz + 2.6] },
    { geo: new THREE.BoxGeometry(4.5, 2.7, 4.5), color: 0x4f362d, pos: [cx, baseY + 10.7, cz] },
    // Double-eave upturned Han roof
    ...createUpturnedRoofParts(cx, baseY + 12.1, cz, 8.8, 8.8, 3.3),
  );

  // Hanging corner battle lanterns under balcony front eaves
  lanternPositions.push(
    { x: cx - 3.1, y: baseY + 11.4, z: cz + 3.55 },
    { x: cx + 3.1, y: baseY + 11.4, z: cz + 3.55 },
  );
}

function createBrazierParts(x, yBase, z) {
  return [
    { geo: new THREE.CylinderGeometry(0.55, 0.42, 0.24, 6), color: COLORS.stone, pos: [x, yBase + 0.12, z] },
    { geo: new THREE.CylinderGeometry(0.14, 0.18, 1.15, 6), color: 0x2c2725, pos: [x, yBase + 0.72, z] },
    { geo: new THREE.CylinderGeometry(0.62, 0.34, 0.42, 6), color: 0x2a2320, pos: [x, yBase + 1.38, z] },
    { geo: new THREE.CylinderGeometry(0.46, 0.46, 0.12, 6), color: 0x6e2315, pos: [x, yBase + 1.54, z] },
  ];
}

function createGateDoorMesh(isLeft, woodBump) {
  const dir = isLeft ? 1 : -1;
  const parts = [
    { geo: new THREE.BoxGeometry(4.35, 5.4, 0.74), color: 0x5d251d, pos: [dir * 2.18, 2.7, 0] },
    { geo: new THREE.BoxGeometry(4.42, 0.48, 0.88), color: 0x2a211d, pos: [dir * 2.18, 1.1, 0] },
    { geo: new THREE.BoxGeometry(4.42, 0.48, 0.88), color: 0x2a211d, pos: [dir * 2.18, 2.7, 0] },
    { geo: new THREE.BoxGeometry(4.42, 0.48, 0.88), color: 0x2a211d, pos: [dir * 2.18, 4.3, 0] },
    // Metallic bronze gate ring & bosses
    { geo: new THREE.CylinderGeometry(0.32, 0.32, 0.14, 8), color: COLORS.enemyBrass, pos: [dir * 3.45, 2.55, 0.44], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.SphereGeometry(0.16, 6, 5), color: COLORS.allyGold, pos: [dir * 1.0, 3.55, 0.43], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.16, 6, 5), color: COLORS.allyGold, pos: [dir * 2.2, 3.55, 0.43], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.16, 6, 5), color: COLORS.allyGold, pos: [dir * 3.3, 3.55, 0.43], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.16, 6, 5), color: COLORS.allyGold, pos: [dir * 1.0, 1.9, 0.43], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.16, 6, 5), color: COLORS.allyGold, pos: [dir * 2.2, 1.9, 0.43], keepNormals: true },
  ];
  const mesh = new THREE.Mesh(
    mergeColoredParts(parts),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: woodBump,
      bumpScale: 0.18,
      roughness: 0.45,
      metalness: 0.34,
    }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createGateCrackOverlay(isLeft, stage) {
  const dir = isLeft ? 1 : -1;
  const parts =
    stage === 1
      ? [
          { geo: new THREE.BoxGeometry(0.24, 2.0, 0.94), color: 0x201510, pos: [dir * 1.9, 2.3, 0.08], rot: [0, 0, dir * 0.28] },
          { geo: new THREE.BoxGeometry(0.22, 1.4, 0.92), color: 0x201510, pos: [dir * 3.1, 3.6, 0.08], rot: [0, 0, -dir * 0.34] },
          { geo: new THREE.BoxGeometry(1.1, 0.2, 0.94), color: 0x9c7248, pos: [dir * 2.5, 1.75, 0.14], rot: [0.1, 0, dir * 0.18] },
        ]
      : [
          { geo: new THREE.BoxGeometry(0.42, 3.2, 1.0), color: 0x160d09, pos: [dir * 2.5, 2.6, 0.1], rot: [0, 0, dir * 0.22] },
          { geo: new THREE.BoxGeometry(1.4, 0.26, 1.0), color: 0x180f0a, pos: [dir * 1.5, 3.1, 0.1], rot: [0, 0, -dir * 0.4] },
          { geo: new THREE.BoxGeometry(0.2, 1.6, 0.24), color: 0xae7f4f, pos: [dir * 3.3, 2.0, 0.58], rot: [0.22, 0, dir * 0.42] },
          { geo: new THREE.BoxGeometry(0.18, 1.2, 0.2), color: 0xff7b28, pos: [dir * 2.45, 2.25, 0.56], rot: [0, 0, -dir * 0.12] },
        ];
  const mesh = new THREE.Mesh(
    mergeColoredParts(parts),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.1,
    }),
  );
  mesh.visible = false;
  return mesh;
}

export function createFortress(scene, flagsOut, extraFlamePositions = []) {
  const group = new THREE.Group();
  scene.add(group);

  const masonryTex = createMasonryTextures();
  const woodTex = createWoodTextures();

  const wallZ = WORLD.wallZ;
  const gateY = getTerrainHeight(0, wallZ);
  const masonryParts = [];
  const woodParts = [];
  const lanternPositions = [];

  const leftW = 15.5;
  const leftCx = -12.25;
  const rightW = 19.5;
  const rightCx = 14.25;

  // Stone & rammed-earth masonry walls
  masonryParts.push(
    { geo: new THREE.BoxGeometry(leftW, 2.4, 5.2), color: COLORS.stone, pos: [leftCx, gateY + 1.0, wallZ] },
    { geo: new THREE.BoxGeometry(leftW, 5.2, 4.4), color: COLORS.rammedEarth, pos: [leftCx, gateY + 4.7, wallZ] },
    { geo: new THREE.BoxGeometry(rightW, 2.4, 5.2), color: COLORS.stone, pos: [rightCx, gateY + 1.0, wallZ] },
    { geo: new THREE.BoxGeometry(rightW, 5.2, 4.4), color: COLORS.rammedEarth, pos: [rightCx, gateY + 4.7, wallZ] },
    { geo: new THREE.BoxGeometry(10.6, 2.4, 5.0), color: COLORS.rammedEarthDark, pos: [0, gateY + 6.6, wallZ] },
    { geo: new THREE.BoxGeometry(1.7, 6.4, 5.7), color: COLORS.stoneLight, pos: [-5.1, gateY + 3.0, wallZ] },
    { geo: new THREE.BoxGeometry(1.7, 6.4, 5.7), color: COLORS.stoneLight, pos: [5.1, gateY + 3.0, wallZ] },
  );

  // Timber gate lintel & sweeping upturned gatehouse pavilion
  woodParts.push(
    { geo: new THREE.BoxGeometry(11.0, 0.56, 5.6), color: COLORS.wood, pos: [0, gateY + 5.5, wallZ] },
    { geo: new THREE.BoxGeometry(9.0, 2.2, 4.0), color: COLORS.enemyCrimson, pos: [0, gateY + 8.8, wallZ] },
    ...createUpturnedRoofParts(0, gateY + 9.8, wallZ, 11.4, 6.8, 2.8),
  );
  lanternPositions.push(
    { x: -4.2, y: gateY + 8.6, z: wallZ + 2.75 },
    { x: 4.2, y: gateY + 8.6, z: wallZ + 2.75 },
  );

  // Battlements / Crenellations + painted rampart shields
  for (let x = -18.5; x <= 22.5; x += 2.6) {
    if (Math.abs(x) < 4.6) continue;
    masonryParts.push({ geo: new THREE.BoxGeometry(1.5, 1.35, 0.85), color: COLORS.rammedEarthDark, pos: [x, gateY + 7.9, wallZ + 1.85] });
    woodParts.push({ geo: new THREE.BoxGeometry(1.08, 1.18, 0.14), color: COLORS.enemyCrimson, pos: [x + 0.05, gateY + 7.85, wallZ + 2.34] });
    woodParts.push({ geo: new THREE.CylinderGeometry(0.18, 0.18, 0.18, 6), color: COLORS.enemyBrass, pos: [x + 0.05, gateY + 7.85, wallZ + 2.36], rot: [Math.PI / 2, 0, 0] });
  }

  // Flanking watchtowers with upturned eaves
  const leftTowerY = getTerrainHeight(-19.5, wallZ + 0.5);
  const rightTowerY = getTerrainHeight(21.5, wallZ + 0.5);
  createTowerParts(-19.5, wallZ + 0.5, leftTowerY, masonryParts, woodParts, lanternPositions);
  createTowerParts(21.5, wallZ + 0.5, rightTowerY, masonryParts, woodParts, lanternPositions);

  // Braziers (2 flanking gate + 2 watchtower balconies)
  const flamePositions = [...extraFlamePositions];
  [
    { x: -6.4, y: getTerrainHeight(-6.4, wallZ + 3.2), z: wallZ + 3.2 },
    { x: 6.4, y: getTerrainHeight(6.4, wallZ + 3.2), z: wallZ + 3.2 },
    { x: -19.5, y: leftTowerY + 9.35, z: wallZ + 3.55 },
    { x: 21.5, y: rightTowerY + 9.35, z: wallZ + 3.55 },
  ].forEach((b) => {
    woodParts.push(...createBrazierParts(b.x, b.y, b.z));
    flamePositions.push({ x: b.x, y: b.y + 1.94, z: b.z });
  });

  // Enemy camp tents behind wall
  [
    { x: -10, z: -51, r: 0.15 },
    { x: 9, z: -52, r: -0.18 },
    { x: 0, z: -55, r: 0 },
  ].forEach((t) => {
    const ty = getTerrainHeight(t.x, t.z);
    woodParts.push(
      { geo: new THREE.BoxGeometry(5.6, 2.2, 4.4), color: 0x3f2e2b, pos: [t.x, ty + 1.1, t.z], rot: [0, t.r, 0] },
      { geo: new THREE.ConeGeometry(4.4, 2.3, 4), color: COLORS.enemyCrimson, pos: [t.x, ty + 3.2, t.z], rot: [0, t.r + Math.PI / 4, 0], scale: [1.05, 1, 0.85] },
    );
  });

  // Outpost Flag Dais & Palisade (relocated between (-30,-34) in siege and (0,-30) in field battles)
  const fx = WORLD.flagPos.x;
  const fz = WORLD.flagPos.z;
  const fy = getTerrainHeight(fx, fz);
  const outpostGroup = new THREE.Group();
  group.add(outpostGroup);
  const outpostMasonry = [{ geo: new THREE.CylinderGeometry(2.8, 3.4, 0.6, 8), color: COLORS.stone, pos: [fx, fy + 0.15, fz] }];
  const outpostWood = [
    { geo: new THREE.CylinderGeometry(0.16, 0.22, 10.6, 6), color: COLORS.wood, pos: [fx, fy + 5.2, fz] },
    { geo: new THREE.SphereGeometry(0.32, 7, 5), color: COLORS.enemyBrass, pos: [fx, fy + 10.6, fz] },
  ];
  for (let i = 0; i < 9; i++) {
    const angle = -Math.PI * 0.1 + (i / 8) * Math.PI * 0.9;
    const px = fx + Math.cos(angle) * 6.4;
    const pz = fz - Math.sin(angle) * 6.4;
    const py = getTerrainHeight(px, pz);
    outpostWood.push(
      { geo: new THREE.CylinderGeometry(0.24, 0.3, 3.2, 6), color: COLORS.wood, pos: [px, py + 1.4, pz] },
      { geo: new THREE.ConeGeometry(0.26, 0.65, 6), color: COLORS.woodLight, pos: [px, py + 3.3, pz] },
    );
  }
  const outpostMesh = new THREE.Mesh(
    mergeColoredParts([...outpostMasonry, ...outpostWood]),
    new THREE.MeshStandardMaterial({ vertexColors: true, bumpMap: woodTex.bumpMap, bumpScale: 0.14, roughness: 0.72, metalness: 0.12 }),
  );
  outpostMesh.castShadow = true;
  outpostMesh.receiveShadow = true;
  outpostGroup.add(outpostMesh);

  // Allied Drum Platform (军乐台) — visible in ALL 5 battle terrains!
  const dx = WORLD.drumPos.x;
  const dz = WORLD.drumPos.z;
  const dy = getTerrainHeight(dx, dz);
  const drumGroup = new THREE.Group();
  group.add(drumGroup);
  const drumParts = [
    { geo: new THREE.CylinderGeometry(3.1, 3.6, 0.72, 8), color: COLORS.stoneLight, pos: [dx, dy + 0.32, dz] },
    { geo: new THREE.CylinderGeometry(2.5, 2.7, 0.36, 8), color: COLORS.stone, pos: [dx, dy + 0.82, dz] },
    { geo: new THREE.BoxGeometry(0.28, 3.4, 0.28), color: COLORS.allyJade, pos: [dx - 1.85, dy + 2.6, dz - 1.85] },
    { geo: new THREE.BoxGeometry(0.28, 3.4, 0.28), color: COLORS.allyJade, pos: [dx + 1.85, dy + 2.6, dz - 1.85] },
    { geo: new THREE.BoxGeometry(0.28, 3.4, 0.28), color: COLORS.allyJade, pos: [dx - 1.85, dy + 2.6, dz + 1.85] },
    { geo: new THREE.BoxGeometry(0.28, 3.4, 0.28), color: COLORS.allyJade, pos: [dx + 1.85, dy + 2.6, dz + 1.85] },
    { geo: new THREE.BoxGeometry(1.7, 0.28, 0.9), color: COLORS.wood, pos: [dx, dy + 1.2, dz] },
    { geo: new THREE.CylinderGeometry(0.92, 0.92, 1.15, 10), color: 0xa42c24, pos: [dx, dy + 2.05, dz], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.84, 0.84, 1.2, 10), color: 0xf0dfc0, pos: [dx, dy + 2.05, dz], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.98, 0.98, 0.14, 10), color: COLORS.allyGold, pos: [dx, dy + 2.05, dz + 0.45], rot: [Math.PI / 2, 0, 0] },
    ...createUpturnedRoofParts(dx, dy + 4.25, dz, 5.2, 5.2, 1.85, 0x2f433c),
    { geo: new THREE.CylinderGeometry(0.08, 0.1, 3.4, 6), color: COLORS.wood, pos: [dx + 2.4, dy + 2.4, dz + 1.2] },
  ];
  const drumMesh = new THREE.Mesh(
    mergeColoredParts(drumParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, bumpMap: woodTex.bumpMap, bumpScale: 0.14, roughness: 0.65, metalness: 0.16 }),
  );
  drumMesh.castShadow = true;
  drumMesh.receiveShadow = true;
  drumGroup.add(drumMesh);

  const drumFlag = createFlutteringFlag('鼓', '#1b825c', '#ecc871', 1.45, 1.8);
  drumFlag.mesh.position.set(dx + 2.4, dy + 3.1, dz + 1.2);
  drumGroup.add(drumFlag.mesh);
  flagsOut.push(drumFlag);

  // Siege-only subgroup (wall, watchtowers, gate doors, plaque, lanterns, torches)
  const siegeGroup = new THREE.Group();
  group.add(siegeGroup);

  // Fortress top banner poles
  [
    { x: -19.5, y: leftTowerY + 15.2, z: wallZ + 0.5, char: '董' },
    { x: 21.5, y: rightTowerY + 15.2, z: wallZ + 0.5, char: '凉' },
  ].forEach((b) => {
    woodParts.push({ geo: new THREE.CylinderGeometry(0.1, 0.12, 3.6, 6), color: COLORS.wood, pos: [b.x, b.y + 1.6, b.z] });
    const flag = createFlutteringFlag(b.char, '#9d2827', '#c98e42', 2.6, 3.2);
    flag.mesh.position.set(b.x, b.y + 2.0, b.z);
    siegeGroup.add(flag.mesh);
    flagsOut.push(flag);
  });

  // 1) Textured Han Masonry Mesh (siege wall)
  const masonryMesh = new THREE.Mesh(
    mergeColoredParts(masonryParts),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: masonryTex.map,
      bumpMap: masonryTex.bumpMap,
      bumpScale: 0.24,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  masonryMesh.castShadow = true;
  masonryMesh.receiveShadow = true;
  siegeGroup.add(masonryMesh);

  // 2) Textured Timber & Slate Roof Mesh (siege wall)
  const woodMesh = new THREE.Mesh(
    mergeColoredParts(woodParts),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.16,
      roughness: 0.6,
      metalness: 0.18,
    }),
  );
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;
  siegeGroup.add(woodMesh);

  // Allied Drum Platform morale recovery aura ring
  const drumAuraMat = new THREE.MeshBasicMaterial({
    color: 0x62f2ba,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const drumAuraRing = new THREE.Mesh(new THREE.RingGeometry(WORLD.drumRadius - 0.35, WORLD.drumRadius, 40), drumAuraMat);
  drumAuraRing.rotation.x = -Math.PI / 2;
  drumAuraRing.position.set(dx, dy + 0.15, dz);
  drumGroup.add(drumAuraRing);

  // Hanging inscribed gate plaque (supports switching between 汜水前垒 / 虎牢雄关 / custom city names)
  const plaqueTextures = {
    sishui: createPlaqueTexture('汜水前垒', '#691b18', '#e5ba5c', '#fff2cc'),
    hulao: createPlaqueTexture('虎牢雄关', '#3c1317', '#f0c665', '#fff4d4'),
  };
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueTextures.sishui,
    roughness: 0.42,
    metalness: 0.36,
  });
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.15, 0.28), plaqueMat);
  plaque.position.set(0, gateY + 6.75, wallZ + 2.65);
  siegeGroup.add(plaque);

  // 6 HDR Emissive Battle Lanterns (战灯) blooming under eaves
  const lanterns = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.68, 7),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.72, 0.25), toneMapped: false }),
    lanternPositions.length,
  );
  lanterns.frustumCulled = false;
  const lDummy = new THREE.Object3D();
  lanternPositions.forEach((p, i) => {
    lDummy.position.set(p.x, p.y, p.z);
    lDummy.updateMatrix();
    lanterns.setMatrixAt(i, lDummy.matrix);
  });
  lanterns.instanceMatrix.needsUpdate = true;
  siegeGroup.add(lanterns);

  // Shared HDR emissive flickering flames InstancedMesh (4 fortress + 2 camp braziers)
  const flameGeo = new THREE.OctahedronGeometry(0.42, 0);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const flames = new THREE.InstancedMesh(flameGeo, flameMat, flamePositions.length);
  flames.frustumCulled = false;
  const fDummy = new THREE.Object3D();
  const fColor = new THREE.Color();
  flamePositions.forEach((p, i) => {
    fDummy.position.set(p.x, p.y, p.z);
    fDummy.scale.set(1, 1.4, 1);
    fDummy.updateMatrix();
    flames.setMatrixAt(i, fDummy.matrix);
    if (i % 2 === 0) fColor.setRGB(2.4, 1.35, 0.35);
    else fColor.setRGB(2.2, 0.85, 0.2);
    flames.setColorAt(i, fColor);
  });
  flames.instanceMatrix.needsUpdate = true;
  if (flames.instanceColor) flames.instanceColor.needsUpdate = true;
  siegeGroup.add(flames);

  const gateTorchLight = new THREE.PointLight(0xff933b, 3.2, 28, 1.5);
  gateTorchLight.position.set(0, gateY + 4.4, wallZ + 4.5);
  siegeGroup.add(gateTorchLight);

  // Hinged breakable gate doors + staged damage overlays
  const leftGatePivot = new THREE.Group();
  leftGatePivot.position.set(-4.35, gateY, wallZ + 0.4);
  leftGatePivot.add(createGateDoorMesh(true, woodTex.bumpMap));
  const leftCrack1 = createGateCrackOverlay(true, 1);
  const leftCrack2 = createGateCrackOverlay(true, 2);
  leftGatePivot.add(leftCrack1, leftCrack2);
  siegeGroup.add(leftGatePivot);

  const rightGatePivot = new THREE.Group();
  rightGatePivot.position.set(4.35, gateY, wallZ + 0.4);
  rightGatePivot.add(createGateDoorMesh(false, woodTex.bumpMap));
  const rightCrack1 = createGateCrackOverlay(false, 1);
  const rightCrack2 = createGateCrackOverlay(false, 2);
  rightGatePivot.add(rightCrack1, rightCrack2);
  siegeGroup.add(rightGatePivot);

  // Outpost command flag animated banners (inside movable outpostGroup)
  const outpostEnemyFlag = createFlutteringFlag('董', '#a32928', '#d4a351', 3.4, 4.0);
  outpostEnemyFlag.mesh.position.set(fx, fy + 8.3, fz);
  outpostGroup.add(outpostEnemyFlag.mesh);
  flagsOut.push(outpostEnemyFlag);

  const outpostAllyFlag = createFlutteringFlag('刘', '#1d865f', '#e7be62', 3.4, 4.0);
  outpostAllyFlag.mesh.position.set(fx, fy + 2.6, fz);
  outpostAllyFlag.mesh.visible = false;
  outpostGroup.add(outpostAllyFlag.mesh);
  flagsOut.push(outpostAllyFlag);

  // Ground capture ring + vertical light pillar aura
  const ringMat = new THREE.MeshBasicMaterial({
    color: COLORS.enemyCrimsonLight,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const captureRing = new THREE.Mesh(new THREE.RingGeometry(WORLD.flagRadius - 0.55, WORLD.flagRadius, 36), ringMat);
  captureRing.rotation.x = -Math.PI / 2;
  captureRing.position.set(fx, fy + 0.14, fz);
  outpostGroup.add(captureRing);

  const fillMat = new THREE.MeshBasicMaterial({
    color: COLORS.allyJadeLight,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const captureFill = new THREE.Mesh(new THREE.CircleGeometry(WORLD.flagRadius - 0.55, 36), fillMat);
  captureFill.rotation.x = -Math.PI / 2;
  captureFill.position.set(fx, fy + 0.12, fz);
  captureFill.scale.set(0.01, 0.01, 1);
  outpostGroup.add(captureFill);

  const pillarMat = new THREE.MeshBasicMaterial({
    color: 0x52f0b5,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const capturePillar = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.8, 16, 16, 1, true), pillarMat);
  capturePillar.position.set(fx, fy + 8.0, fz);
  outpostGroup.add(capturePillar);

  let gateShake = 0;
  let gateOpenAngle = 0;
  let gateBroken = false;
  let prevGateRatio = 1.0;
  let torchEnabled = true;

  return {
    group,
    gatePos: new THREE.Vector3(0, gateY + 3.0, wallZ),
    flagPos: new THREE.Vector3(fx, fy + 8.5, fz),
    setBattleMode(battleType = 'siege') {
      const isSiege = battleType === 'siege';
      siegeGroup.visible = isSiege;
      gateTorchLight.visible = isSiege && torchEnabled;
      // Translate outpost flag cleanly from (-30, -34) to (0, -30) in field battles!
      if (isSiege) {
        outpostGroup.position.set(0, 0, 0);
        this.flagPos.set(fx, fy + 8.5, fz);
      } else {
        const ny = getTerrainHeight(0, -30);
        outpostGroup.position.set(-fx, ny - fy, -30 - fz);
        this.flagPos.set(0, ny + 8.5, -30);
      }
    },
    setTorchLight(enabled) {
      torchEnabled = !!enabled;
      gateTorchLight.visible = siegeGroup.visible && torchEnabled;
    },
    setStagePlaque(stageId) {
      const tex = plaqueTextures[stageId] || plaqueTextures.sishui;
      if (plaqueMat.map !== tex) {
        plaqueMat.map = tex;
        plaqueMat.needsUpdate = true;
      }
    },
    setCustomPlaque(text, bgHex = '#5e1a18') {
      const cacheKey = `custom:${text}`;
      if (!plaqueTextures[cacheKey]) {
        plaqueTextures[cacheKey] = createPlaqueTexture(text, bgHex, '#f0c665', '#fff4d4');
      }
      const tex = plaqueTextures[cacheKey];
      if (plaqueMat.map !== tex) {
        plaqueMat.map = tex;
        plaqueMat.needsUpdate = true;
      }
    },
    updateDrumAura(time, allyNearDrum) {
      const pulse = 0.5 + 0.5 * Math.sin(time * (allyNearDrum ? 5.2 : 2.2));
      drumAuraMat.color.setHex(allyNearDrum ? 0xecc871 : 0x62f2ba);
      drumAuraMat.opacity = allyNearDrum ? 0.46 + pulse * 0.24 : 0.2 + pulse * 0.12;
      const sc = allyNearDrum ? 0.98 + pulse * 0.04 : 1.0;
      drumAuraRing.scale.set(sc, sc, 1);
    },
    update(dt, time, gateHpRatio, flagCaptureRatio, isContested, allyDominant) {
      for (let i = 0; i < flamePositions.length; i++) {
        const p = flamePositions[i];
        const flicker = 0.85 + Math.sin(time * 11 + i * 2.1) * 0.18 + Math.cos(time * 17 + i) * 0.1;
        fDummy.position.set(p.x + Math.sin(time * 8 + i) * 0.04, p.y + (flicker - 1) * 0.22, p.z);
        fDummy.rotation.set(0, time * 2.4 + i, Math.sin(time * 9 + i) * 0.15);
        fDummy.scale.set(0.85 * flicker, 1.48 * flicker, 0.85 * flicker);
        fDummy.updateMatrix();
        flames.setMatrixAt(i, fDummy.matrix);
      }
      flames.instanceMatrix.needsUpdate = true;

      if (torchEnabled) {
        gateTorchLight.intensity = 2.8 + Math.sin(time * 9.5) * 0.5 + Math.cos(time * 16.0) * 0.2;
      }

      if (gateHpRatio < prevGateRatio - 0.0001) gateShake = 0.28;
      prevGateRatio = gateHpRatio;

      const stage1 = gateHpRatio <= 0.65;
      const stage2 = gateHpRatio <= 0.3;
      leftCrack1.visible = stage1;
      rightCrack1.visible = stage1;
      leftCrack2.visible = stage2;
      rightCrack2.visible = stage2;

      if (gateHpRatio <= 0) gateBroken = true;

      if (gateBroken) {
        gateOpenAngle = Math.min(1.62, gateOpenAngle + dt * 3.8);
        leftGatePivot.rotation.y = gateOpenAngle;
        rightGatePivot.rotation.y = -gateOpenAngle;
        leftGatePivot.rotation.z = 0.1;
        rightGatePivot.rotation.z = -0.1;
      } else {
        let shakeOffset = 0;
        if (gateShake > 0) {
          gateShake = Math.max(0, gateShake - dt);
          shakeOffset = Math.sin(time * 55) * gateShake * 0.65;
        }
        const tilt = stage2 ? 0.11 : stage1 ? 0.045 : 0;
        leftGatePivot.rotation.y = shakeOffset;
        rightGatePivot.rotation.y = -shakeOffset;
        leftGatePivot.rotation.z = -tilt;
        rightGatePivot.rotation.z = tilt;
      }

      if (flagCaptureRatio < 0.5) {
        const t = flagCaptureRatio * 2;
        outpostEnemyFlag.mesh.visible = true;
        outpostAllyFlag.mesh.visible = false;
        outpostEnemyFlag.mesh.position.y = fy + 8.3 - t * 5.6;
      } else {
        const t = (flagCaptureRatio - 0.5) * 2;
        outpostEnemyFlag.mesh.visible = false;
        outpostAllyFlag.mesh.visible = true;
        outpostAllyFlag.mesh.position.y = fy + 2.7 + t * 5.6;
      }

      if (isContested) {
        ringMat.color.setHex(COLORS.allyGold);
        pillarMat.color.setHex(COLORS.allyGold);
      } else if (allyDominant || flagCaptureRatio > 0.5) {
        ringMat.color.setHex(COLORS.allyJadeLight);
        pillarMat.color.setHex(0x52f0b5);
      } else {
        ringMat.color.setHex(COLORS.enemyCrimsonLight);
      }
      ringMat.opacity = 0.6 + Math.sin(time * 3.6) * 0.14;
      pillarMat.opacity = flagCaptureRatio > 0.03 ? Math.min(0.28, flagCaptureRatio * 0.3) : 0;

      const s = Math.max(0.01, flagCaptureRatio);
      captureFill.scale.set(s, s, 1);
      captureFill.visible = flagCaptureRatio > 0.01;
    },
    triggerGateBreak() {
      gateBroken = true;
      gateShake = 0.4;
      leftCrack1.visible = true;
      rightCrack1.visible = true;
      leftCrack2.visible = true;
      rightCrack2.visible = true;
    },
    reset() {
      gateBroken = false;
      gateOpenAngle = 0;
      gateShake = 0;
      prevGateRatio = 1.0;
      leftCrack1.visible = false;
      rightCrack1.visible = false;
      leftCrack2.visible = false;
      rightCrack2.visible = false;
      leftGatePivot.rotation.set(0, 0, 0);
      rightGatePivot.rotation.set(0, 0, 0);
      outpostEnemyFlag.mesh.visible = true;
      outpostEnemyFlag.mesh.position.y = fy + 8.3;
      outpostAllyFlag.mesh.visible = false;
      outpostAllyFlag.mesh.position.y = fy + 2.6;
      captureFill.scale.set(0.01, 0.01, 1);
      captureFill.visible = false;
      pillarMat.opacity = 0;
    },
  };
}

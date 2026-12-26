import * as THREE from 'three';
import { COLORS, WORLD } from './config.js';
import { mergeColoredParts, createFlutteringFlag, createPlaqueTexture } from './geometry.js';
import { getTerrainHeight } from './terrain.js';

function createTowerParts(cx, cz, baseY) {
  return [
    { geo: new THREE.BoxGeometry(6.8, 3.0, 6.8), color: COLORS.stone, pos: [cx, baseY + 1.5, cz] },
    { geo: new THREE.BoxGeometry(6.1, 6.2, 6.1), color: COLORS.rammedEarth, pos: [cx, baseY + 5.8, cz] },
    { geo: new THREE.BoxGeometry(7.2, 0.7, 7.2), color: COLORS.wood, pos: [cx, baseY + 9.0, cz] },
    { geo: new THREE.BoxGeometry(0.55, 3.2, 0.55), color: COLORS.enemyCrimson, pos: [cx - 2.6, baseY + 10.9, cz - 2.6] },
    { geo: new THREE.BoxGeometry(0.55, 3.2, 0.55), color: COLORS.enemyCrimson, pos: [cx + 2.6, baseY + 10.9, cz - 2.6] },
    { geo: new THREE.BoxGeometry(0.55, 3.2, 0.55), color: COLORS.enemyCrimson, pos: [cx - 2.6, baseY + 10.9, cz + 2.6] },
    { geo: new THREE.BoxGeometry(0.55, 3.2, 0.55), color: COLORS.enemyCrimson, pos: [cx + 2.6, baseY + 10.9, cz + 2.6] },
    { geo: new THREE.BoxGeometry(4.4, 2.7, 4.4), color: COLORS.rammedEarthDark, pos: [cx, baseY + 10.7, cz] },
    { geo: new THREE.ConeGeometry(6.2, 3.0, 4), color: COLORS.roofTile, pos: [cx, baseY + 13.7, cz], rot: [0, Math.PI / 4, 0] },
    { geo: new THREE.BoxGeometry(2.6, 0.55, 0.65), color: COLORS.enemyBrass, pos: [cx, baseY + 15.1, cz] },
  ];
}

function createBrazierParts(x, yBase, z) {
  return [
    { geo: new THREE.CylinderGeometry(0.55, 0.42, 0.24, 6), color: COLORS.stone, pos: [x, yBase + 0.12, z] },
    { geo: new THREE.CylinderGeometry(0.14, 0.18, 1.15, 5), color: 0x2c2725, pos: [x, yBase + 0.72, z] },
    { geo: new THREE.CylinderGeometry(0.62, 0.34, 0.42, 6), color: 0x2a2320, pos: [x, yBase + 1.38, z] },
    { geo: new THREE.CylinderGeometry(0.46, 0.46, 0.12, 6), color: 0x5c2015, pos: [x, yBase + 1.54, z] },
  ];
}

function createGateDoorMesh(isLeft) {
  const dir = isLeft ? 1 : -1;
  const parts = [
    { geo: new THREE.BoxGeometry(4.35, 5.4, 0.72), color: 0x5c241e, pos: [dir * 2.18, 2.7, 0] },
    { geo: new THREE.BoxGeometry(4.42, 0.48, 0.86), color: 0x2c2420, pos: [dir * 2.18, 1.1, 0] },
    { geo: new THREE.BoxGeometry(4.42, 0.48, 0.86), color: 0x2c2420, pos: [dir * 2.18, 2.7, 0] },
    { geo: new THREE.BoxGeometry(4.42, 0.48, 0.86), color: 0x2c2420, pos: [dir * 2.18, 4.3, 0] },
    // Bronze gate ring & bosses
    { geo: new THREE.BoxGeometry(0.48, 0.48, 0.98), color: COLORS.enemyBrass, pos: [dir * 3.45, 2.55, 0] },
    { geo: new THREE.BoxGeometry(0.28, 0.28, 0.94), color: COLORS.enemyBrass, pos: [dir * 1.1, 3.55, 0] },
    { geo: new THREE.BoxGeometry(0.28, 0.28, 0.94), color: COLORS.enemyBrass, pos: [dir * 2.4, 3.55, 0] },
    { geo: new THREE.BoxGeometry(0.28, 0.28, 0.94), color: COLORS.enemyBrass, pos: [dir * 1.1, 1.9, 0] },
    { geo: new THREE.BoxGeometry(0.28, 0.28, 0.94), color: COLORS.enemyBrass, pos: [dir * 2.4, 1.9, 0] },
  ];
  const mesh = new THREE.Mesh(
    mergeColoredParts(parts),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.55,
      metalness: 0.26,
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
          { geo: new THREE.BoxGeometry(0.24, 2.0, 0.92), color: 0x201510, pos: [dir * 1.9, 2.3, 0.08], rot: [0, 0, dir * 0.28] },
          { geo: new THREE.BoxGeometry(0.22, 1.4, 0.9), color: 0x201510, pos: [dir * 3.1, 3.6, 0.08], rot: [0, 0, -dir * 0.34] },
          { geo: new THREE.BoxGeometry(1.1, 0.2, 0.92), color: 0x9c7248, pos: [dir * 2.5, 1.75, 0.14], rot: [0.1, 0, dir * 0.18] },
        ]
      : [
          { geo: new THREE.BoxGeometry(0.42, 3.2, 0.98), color: 0x160d09, pos: [dir * 2.5, 2.6, 0.1], rot: [0, 0, dir * 0.22] },
          { geo: new THREE.BoxGeometry(1.4, 0.26, 0.98), color: 0x180f0a, pos: [dir * 1.5, 3.1, 0.1], rot: [0, 0, -dir * 0.4] },
          { geo: new THREE.BoxGeometry(0.2, 1.6, 0.24), color: 0xae7f4f, pos: [dir * 3.3, 2.0, 0.56], rot: [0.22, 0, dir * 0.42] },
          { geo: new THREE.BoxGeometry(0.18, 1.2, 0.2), color: 0xe67c33, pos: [dir * 2.45, 2.25, 0.54], rot: [0, 0, -dir * 0.12] },
        ];
  const mesh = new THREE.Mesh(
    mergeColoredParts(parts),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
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

  const wallZ = WORLD.wallZ;
  const gateY = getTerrainHeight(0, wallZ);
  const parts = [];

  const leftW = 15.5;
  const leftCx = -12.25;
  const rightW = 19.5;
  const rightCx = 14.25;

  parts.push(
    { geo: new THREE.BoxGeometry(leftW, 2.4, 5.2), color: COLORS.stone, pos: [leftCx, gateY + 1.0, wallZ] },
    { geo: new THREE.BoxGeometry(leftW, 5.2, 4.4), color: COLORS.rammedEarth, pos: [leftCx, gateY + 4.7, wallZ] },
    { geo: new THREE.BoxGeometry(rightW, 2.4, 5.2), color: COLORS.stone, pos: [rightCx, gateY + 1.0, wallZ] },
    { geo: new THREE.BoxGeometry(rightW, 5.2, 4.4), color: COLORS.rammedEarth, pos: [rightCx, gateY + 4.7, wallZ] },
    // Gate arch header & side buttresses
    { geo: new THREE.BoxGeometry(10.6, 2.4, 5.0), color: COLORS.rammedEarthDark, pos: [0, gateY + 6.6, wallZ] },
    { geo: new THREE.BoxGeometry(10.8, 0.5, 5.4), color: COLORS.wood, pos: [0, gateY + 5.5, wallZ] },
    { geo: new THREE.BoxGeometry(1.6, 6.2, 5.6), color: COLORS.stoneLight, pos: [-5.1, gateY + 2.9, wallZ] },
    { geo: new THREE.BoxGeometry(1.6, 6.2, 5.6), color: COLORS.stoneLight, pos: [5.1, gateY + 2.9, wallZ] },
    // Gatehouse roof above lintel
    { geo: new THREE.BoxGeometry(8.8, 2.1, 3.8), color: COLORS.enemyCrimson, pos: [0, gateY + 8.8, wallZ] },
    { geo: new THREE.ConeGeometry(7.2, 2.4, 4), color: COLORS.roofTile, pos: [0, gateY + 10.9, wallZ], rot: [0, Math.PI / 4, 0], scale: [1.1, 1, 0.65] },
    { geo: new THREE.BoxGeometry(3.2, 0.48, 0.62), color: COLORS.enemyBrass, pos: [0, gateY + 12.0, wallZ] },
  );

  // Battlements / Crenellations (垛口) + wooden rampart shields
  for (let x = -18.5; x <= 22.5; x += 2.6) {
    if (Math.abs(x) < 4.6) continue;
    parts.push({ geo: new THREE.BoxGeometry(1.5, 1.35, 0.8), color: COLORS.rammedEarthDark, pos: [x, gateY + 7.9, wallZ + 1.85] });
    // Painted shield propped along outer wall rim
    parts.push({ geo: new THREE.BoxGeometry(1.05, 1.15, 0.14), color: COLORS.enemyCrimson, pos: [x + 0.05, gateY + 7.85, wallZ + 2.34] });
    parts.push({ geo: new THREE.BoxGeometry(0.28, 0.28, 0.18), color: COLORS.enemyBrass, pos: [x + 0.05, gateY + 7.85, wallZ + 2.36] });
  }

  // Flanking Watchtowers (箭楼)
  const leftTowerY = getTerrainHeight(-19.5, wallZ + 0.5);
  const rightTowerY = getTerrainHeight(21.5, wallZ + 0.5);
  parts.push(...createTowerParts(-19.5, wallZ + 0.5, leftTowerY));
  parts.push(...createTowerParts(21.5, wallZ + 0.5, rightTowerY));

  // Four iron tripod braziers (2 flanking gate + 2 on watchtower balconies)
  const flamePositions = [...extraFlamePositions];
  const fortBraziers = [
    { x: -6.4, y: getTerrainHeight(-6.4, wallZ + 3.2), z: wallZ + 3.2 },
    { x: 6.4, y: getTerrainHeight(6.4, wallZ + 3.2), z: wallZ + 3.2 },
    { x: -19.5, y: leftTowerY + 9.35, z: wallZ + 3.55 },
    { x: 21.5, y: rightTowerY + 9.35, z: wallZ + 3.55 },
  ];
  fortBraziers.forEach((b) => {
    parts.push(...createBrazierParts(b.x, b.y, b.z));
    flamePositions.push({ x: b.x, y: b.y + 1.92, z: b.z });
  });

  // Enemy camp tents behind the wall for visual depth
  [
    { x: -10, z: -51, r: 0.15 },
    { x: 9, z: -52, r: -0.18 },
    { x: 0, z: -55, r: 0 },
  ].forEach((t) => {
    const ty = getTerrainHeight(t.x, t.z);
    parts.push(
      { geo: new THREE.BoxGeometry(5.6, 2.2, 4.4), color: 0x3f2e2b, pos: [t.x, ty + 1.1, t.z], rot: [0, t.r, 0] },
      { geo: new THREE.ConeGeometry(4.4, 2.3, 4), color: COLORS.enemyCrimson, pos: [t.x, ty + 3.2, t.z], rot: [0, t.r + Math.PI / 4, 0], scale: [1.05, 1, 0.85] },
    );
  });

  // Western Outpost Flag Palisade & Stone Dais at (-30, -34)
  const fx = WORLD.flagPos.x;
  const fz = WORLD.flagPos.z;
  const fy = getTerrainHeight(fx, fz);
  parts.push(
    { geo: new THREE.CylinderGeometry(2.8, 3.3, 0.55, 8), color: COLORS.stone, pos: [fx, fy + 0.15, fz] },
    { geo: new THREE.CylinderGeometry(0.16, 0.22, 10.6, 6), color: COLORS.wood, pos: [fx, fy + 5.2, fz] },
    { geo: new THREE.SphereGeometry(0.32, 6, 5), color: COLORS.enemyBrass, pos: [fx, fy + 10.6, fz] },
  );

  for (let i = 0; i < 9; i++) {
    const angle = -Math.PI * 0.1 + (i / 8) * Math.PI * 0.9;
    const px = fx + Math.cos(angle) * 6.4;
    const pz = fz - Math.sin(angle) * 6.4;
    const py = getTerrainHeight(px, pz);
    parts.push(
      { geo: new THREE.CylinderGeometry(0.24, 0.3, 3.2, 5), color: COLORS.wood, pos: [px, py + 1.4, pz] },
      { geo: new THREE.ConeGeometry(0.26, 0.65, 5), color: COLORS.woodLight, pos: [px, py + 3.3, pz] },
    );
  }

  // Fortress top banner poles
  [
    { x: -19.5, y: leftTowerY + 15.2, z: wallZ + 0.5, char: '董' },
    { x: 21.5, y: rightTowerY + 15.2, z: wallZ + 0.5, char: '凉' },
  ].forEach((b) => {
    parts.push({ geo: new THREE.CylinderGeometry(0.1, 0.12, 3.6, 5), color: COLORS.wood, pos: [b.x, b.y + 1.6, b.z] });
    const flag = createFlutteringFlag(b.char, '#9d2827', '#c98e42', 2.6, 3.2);
    flag.mesh.position.set(b.x, b.y + 2.0, b.z);
    group.add(flag.mesh);
    flagsOut.push(flag);
  });

  const fortStaticMesh = new THREE.Mesh(
    mergeColoredParts(parts),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.84,
      metalness: 0.08,
    }),
  );
  fortStaticMesh.castShadow = true;
  fortStaticMesh.receiveShadow = true;
  group.add(fortStaticMesh);

  // Hanging inscribed gate plaque: 虎牢前垒
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.05, 0.28),
    new THREE.MeshStandardMaterial({
      map: createPlaqueTexture('虎牢前垒', '#691b18', '#e5ba5c', '#fff2cc'),
      roughness: 0.48,
      metalness: 0.28,
    }),
  );
  plaque.position.set(0, gateY + 6.75, wallZ + 2.62);
  group.add(plaque);

  // Shared flickering flames InstancedMesh (4 fortress + 2 camp braziers)
  const flameGeo = new THREE.OctahedronGeometry(0.42, 0);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa838 });
  const flames = new THREE.InstancedMesh(flameGeo, flameMat, flamePositions.length);
  flames.frustumCulled = false;
  const fDummy = new THREE.Object3D();
  const fColor = new THREE.Color();
  flamePositions.forEach((p, i) => {
    fDummy.position.set(p.x, p.y, p.z);
    fDummy.scale.set(1, 1.4, 1);
    fDummy.updateMatrix();
    flames.setMatrixAt(i, fDummy.matrix);
    flames.setColorAt(i, fColor.setHex(i % 2 === 0 ? 0xffaa36 : 0xff7724));
  });
  flames.instanceMatrix.needsUpdate = true;
  if (flames.instanceColor) flames.instanceColor.needsUpdate = true;
  group.add(flames);

  // Warm flickering torch PointLight near the fortress gate (disabled in Low quality mode)
  const gateTorchLight = new THREE.PointLight(0xff933b, 3.0, 26, 1.6);
  gateTorchLight.position.set(0, gateY + 4.4, wallZ + 4.5);
  group.add(gateTorchLight);

  // Hinged breakable gate doors + staged damage overlays
  const leftGatePivot = new THREE.Group();
  leftGatePivot.position.set(-4.35, gateY, wallZ + 0.4);
  leftGatePivot.add(createGateDoorMesh(true));
  const leftCrack1 = createGateCrackOverlay(true, 1);
  const leftCrack2 = createGateCrackOverlay(true, 2);
  leftGatePivot.add(leftCrack1, leftCrack2);
  group.add(leftGatePivot);

  const rightGatePivot = new THREE.Group();
  rightGatePivot.position.set(4.35, gateY, wallZ + 0.4);
  rightGatePivot.add(createGateDoorMesh(false));
  const rightCrack1 = createGateCrackOverlay(false, 1);
  const rightCrack2 = createGateCrackOverlay(false, 2);
  rightGatePivot.add(rightCrack1, rightCrack2);
  group.add(rightGatePivot);

  // Outpost command flag animated banners: crimson 董 slides down, jade 刘 hoists up
  const outpostEnemyFlag = createFlutteringFlag('董', '#a32928', '#d4a351', 3.4, 4.0);
  outpostEnemyFlag.mesh.position.set(fx, fy + 8.3, fz);
  group.add(outpostEnemyFlag.mesh);
  flagsOut.push(outpostEnemyFlag);

  const outpostAllyFlag = createFlutteringFlag('刘', '#1d865f', '#e7be62', 3.4, 4.0);
  outpostAllyFlag.mesh.position.set(fx, fy + 2.6, fz);
  outpostAllyFlag.mesh.visible = false;
  group.add(outpostAllyFlag.mesh);
  flagsOut.push(outpostAllyFlag);

  // Ground capture ring around outpost flag
  const ringMat = new THREE.MeshBasicMaterial({
    color: COLORS.enemyCrimsonLight,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const captureRing = new THREE.Mesh(new THREE.RingGeometry(WORLD.flagRadius - 0.55, WORLD.flagRadius, 36), ringMat);
  captureRing.rotation.x = -Math.PI / 2;
  captureRing.position.set(fx, fy + 0.14, fz);
  group.add(captureRing);

  const fillMat = new THREE.MeshBasicMaterial({
    color: COLORS.allyJadeLight,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const captureFill = new THREE.Mesh(new THREE.CircleGeometry(WORLD.flagRadius - 0.55, 36), fillMat);
  captureFill.rotation.x = -Math.PI / 2;
  captureFill.position.set(fx, fy + 0.12, fz);
  captureFill.scale.set(0.01, 0.01, 1);
  group.add(captureFill);

  let gateShake = 0;
  let gateOpenAngle = 0;
  let gateBroken = false;
  let prevGateRatio = 1.0;
  let torchEnabled = true;

  return {
    group,
    gatePos: new THREE.Vector3(0, gateY + 3.0, wallZ),
    flagPos: new THREE.Vector3(fx, fy + 8.5, fz),
    setTorchLight(enabled) {
      torchEnabled = !!enabled;
      gateTorchLight.visible = torchEnabled;
    },
    update(dt, time, gateHpRatio, flagCaptureRatio, isContested, allyDominant) {
      // Animate flickering brazier flames
      for (let i = 0; i < flamePositions.length; i++) {
        const p = flamePositions[i];
        const flicker = 0.85 + Math.sin(time * 11 + i * 2.1) * 0.18 + Math.cos(time * 17 + i) * 0.1;
        fDummy.position.set(p.x + Math.sin(time * 8 + i) * 0.04, p.y + (flicker - 1) * 0.22, p.z);
        fDummy.rotation.set(0, time * 2.4 + i, Math.sin(time * 9 + i) * 0.15);
        fDummy.scale.set(0.85 * flicker, 1.45 * flicker, 0.85 * flicker);
        fDummy.updateMatrix();
        flames.setMatrixAt(i, fDummy.matrix);
      }
      flames.instanceMatrix.needsUpdate = true;

      if (torchEnabled) {
        gateTorchLight.intensity = 2.6 + Math.sin(time * 9.5) * 0.45 + Math.cos(time * 16.0) * 0.2;
      }

      if (gateHpRatio < prevGateRatio - 0.0001) {
        gateShake = 0.28;
      }
      prevGateRatio = gateHpRatio;

      const stage1 = gateHpRatio <= 0.65;
      const stage2 = gateHpRatio <= 0.3;
      leftCrack1.visible = stage1;
      rightCrack1.visible = stage1;
      leftCrack2.visible = stage2;
      rightCrack2.visible = stage2;

      if (gateHpRatio <= 0) {
        gateBroken = true;
      }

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
      } else if (allyDominant || flagCaptureRatio > 0.5) {
        ringMat.color.setHex(COLORS.allyJadeLight);
      } else {
        ringMat.color.setHex(COLORS.enemyCrimsonLight);
      }
      ringMat.opacity = 0.58 + Math.sin(time * 3.6) * 0.14;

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
    },
  };
}

import * as THREE from 'three';
import { COLORS } from './config.js';

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

/**
 * Merges multiple colored primitive parts into one non-indexed, flat-shaded
 * vertex-colored BufferGeometry to minimize draw calls.
 */
export function mergeColoredParts(parts) {
  let totalVertices = 0;
  const prepared = [];

  for (const part of parts) {
    const src = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    const p = part.pos ?? [0, 0, 0];
    const r = part.rot ?? [0, 0, 0];
    const s = part.scale ?? [1, 1, 1];
    _pos.set(p[0], p[1], p[2]);
    _euler.set(r[0], r[1], r[2], 'YXZ');
    _quat.setFromEuler(_euler);
    _scale.set(s[0], s[1], s[2]);
    _mat4.compose(_pos, _quat, _scale);
    src.applyMatrix4(_mat4);
    src.computeVertexNormals();

    const posAttr = src.getAttribute('position');
    totalVertices += posAttr.count;
    prepared.push({ geo: src, color: part.color, count: posAttr.count });
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const colors = new Float32Array(totalVertices * 3);

  let offset = 0;
  for (const item of prepared) {
    const posAttr = item.geo.getAttribute('position');
    const normAttr = item.geo.getAttribute('normal');
    _color.setHex(item.color);

    positions.set(posAttr.array, offset * 3);
    normals.set(normAttr.array, offset * 3);

    for (let i = 0; i < item.count; i++) {
      const idx = (offset + i) * 3;
      // Slight deterministic brightness micro-variation per face makes low-poly silhouettes crisp
      const shade = 0.94 + ((Math.floor(i / 3) * 37) % 13) * 0.01;
      colors[idx] = Math.min(1, _color.r * shade);
      colors[idx + 1] = Math.min(1, _color.g * shade);
      colors[idx + 2] = Math.min(1, _color.b * shade);
    }

    offset += item.count;
    item.geo.dispose();
  }

  // Caller owns the source part geometries if reused, otherwise dispose those passed here
  for (const part of parts) {
    part.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

export function createInfantryGeometry(isAlly) {
  const main = isAlly ? COLORS.allyJade : COLORS.enemyCrimson;
  const trim = isAlly ? COLORS.allyGold : COLORS.enemyBrass;
  const dark = isAlly ? COLORS.allyDark : COLORS.enemyDark;

  return mergeColoredParts([
    // Boots / legs
    { geo: new THREE.BoxGeometry(0.22, 0.48, 0.24), color: dark, pos: [-0.14, 0.24, 0] },
    { geo: new THREE.BoxGeometry(0.22, 0.48, 0.24), color: dark, pos: [0.14, 0.24, 0] },
    // Armored tunic skirt + torso
    { geo: new THREE.CylinderGeometry(0.28, 0.38, 0.44, 6), color: main, pos: [0, 0.62, 0] },
    { geo: new THREE.BoxGeometry(0.56, 0.62, 0.36), color: main, pos: [0, 1.05, 0] },
    // Shoulder plates / belt
    { geo: new THREE.BoxGeometry(0.66, 0.14, 0.38), color: trim, pos: [0, 0.84, 0] },
    { geo: new THREE.BoxGeometry(0.22, 0.2, 0.38), color: COLORS.iron, pos: [-0.34, 1.24, 0] },
    { geo: new THREE.BoxGeometry(0.22, 0.2, 0.38), color: COLORS.iron, pos: [0.34, 1.24, 0] },
    // Head
    { geo: new THREE.BoxGeometry(0.32, 0.32, 0.32), color: COLORS.skin, pos: [0, 1.54, 0] },
    // Conical Han helmet + tassel
    { geo: new THREE.ConeGeometry(0.28, 0.28, 6), color: isAlly ? COLORS.ironLight : COLORS.iron, pos: [0, 1.78, 0] },
    { geo: new THREE.ConeGeometry(0.08, 0.24, 5), color: main, pos: [0, 1.98, 0] },
    // Shield on left arm (+X is left when facing +Z? Right-handed: facing +Z, +X is left!)
    { geo: new THREE.BoxGeometry(0.12, 0.82, 0.56), color: main, pos: [0.44, 0.96, 0.2], rot: [0, 0.25, 0] },
    { geo: new THREE.BoxGeometry(0.14, 0.88, 0.14), color: trim, pos: [0.46, 0.96, 0.21], rot: [0, 0.25, 0] },
    // Spear held forward-up on right arm
    { geo: new THREE.CylinderGeometry(0.032, 0.04, 2.25, 5), color: COLORS.wood, pos: [-0.4, 1.28, 0.36], rot: [0.42, 0, -0.05] },
    { geo: new THREE.ConeGeometry(0.085, 0.34, 4), color: COLORS.ironLight, pos: [-0.46, 2.34, 0.84], rot: [0.42, 0, -0.05] },
    { geo: new THREE.BoxGeometry(0.16, 0.14, 0.05), color: main, pos: [-0.45, 2.06, 0.72], rot: [0.42, 0, -0.05] },
  ]);
}

export function createArcherGeometry(isAlly) {
  const main = isAlly ? COLORS.allyJadeLight : COLORS.enemyCrimsonLight;
  const trim = isAlly ? COLORS.allyGold : COLORS.enemyBrass;
  const dark = isAlly ? COLORS.allyDark : COLORS.enemyDark;

  return mergeColoredParts([
    // Legs
    { geo: new THREE.BoxGeometry(0.19, 0.46, 0.21), color: dark, pos: [-0.12, 0.23, 0] },
    { geo: new THREE.BoxGeometry(0.19, 0.46, 0.21), color: dark, pos: [0.12, 0.23, 0] },
    // Lighter cloth tunic
    { geo: new THREE.CylinderGeometry(0.24, 0.32, 0.42, 6), color: dark, pos: [0, 0.62, 0] },
    { geo: new THREE.BoxGeometry(0.46, 0.56, 0.3), color: main, pos: [0, 1.02, 0] },
    { geo: new THREE.BoxGeometry(0.5, 0.1, 0.33), color: trim, pos: [0, 0.8, 0] },
    // Head + cloth cap/headband
    { geo: new THREE.BoxGeometry(0.3, 0.3, 0.3), color: COLORS.skin, pos: [0, 1.48, 0] },
    { geo: new THREE.CylinderGeometry(0.22, 0.24, 0.16, 6), color: main, pos: [0, 1.66, -0.01] },
    { geo: new THREE.BoxGeometry(0.14, 0.14, 0.16), color: trim, pos: [0, 1.78, -0.04] },
    // Quiver on back
    { geo: new THREE.CylinderGeometry(0.1, 0.08, 0.56, 5), color: COLORS.woodLight, pos: [0.12, 1.18, -0.22], rot: [0.18, 0, -0.22] },
    { geo: new THREE.ConeGeometry(0.08, 0.14, 4), color: 0xe6e0d2, pos: [0.18, 1.48, -0.17], rot: [0.18, 0, -0.22] },
    // Curved bow held forward
    { geo: new THREE.BoxGeometry(0.07, 0.58, 0.07), color: COLORS.wood, pos: [0.18, 1.08, 0.44], rot: [0.0, 0, 0] },
    { geo: new THREE.BoxGeometry(0.06, 0.42, 0.06), color: COLORS.woodLight, pos: [0.18, 1.5, 0.33], rot: [-0.62, 0, 0] },
    { geo: new THREE.BoxGeometry(0.06, 0.42, 0.06), color: COLORS.woodLight, pos: [0.18, 0.66, 0.33], rot: [0.62, 0, 0] },
    // Bowstring edge
    { geo: new THREE.BoxGeometry(0.02, 1.06, 0.02), color: 0xeadfc8, pos: [0.18, 1.08, 0.18] },
  ]);
}

function buildHorseParts(coatHex, bardingHex, trimHex, scale = 1.0) {
  return [
    // 4 legs
    { geo: new THREE.BoxGeometry(0.2 * scale, 0.78 * scale, 0.2 * scale), color: coatHex, pos: [-0.26 * scale, 0.39 * scale, 0.62 * scale] },
    { geo: new THREE.BoxGeometry(0.2 * scale, 0.78 * scale, 0.2 * scale), color: coatHex, pos: [0.26 * scale, 0.39 * scale, 0.62 * scale] },
    { geo: new THREE.BoxGeometry(0.22 * scale, 0.78 * scale, 0.22 * scale), color: coatHex, pos: [-0.26 * scale, 0.39 * scale, -0.62 * scale] },
    { geo: new THREE.BoxGeometry(0.22 * scale, 0.78 * scale, 0.22 * scale), color: coatHex, pos: [0.26 * scale, 0.39 * scale, -0.62 * scale] },
    // Barrel torso + saddle cloth
    { geo: new THREE.BoxGeometry(0.76 * scale, 0.72 * scale, 1.72 * scale), color: coatHex, pos: [0, 1.06 * scale, 0] },
    { geo: new THREE.BoxGeometry(0.84 * scale, 0.42 * scale, 0.96 * scale), color: bardingHex, pos: [0, 1.18 * scale, -0.04 * scale] },
    { geo: new THREE.BoxGeometry(0.86 * scale, 0.1 * scale, 0.98 * scale), color: trimHex, pos: [0, 0.96 * scale, -0.04 * scale] },
    // Neck + head + mane + tail
    { geo: new THREE.BoxGeometry(0.42 * scale, 0.78 * scale, 0.48 * scale), color: coatHex, pos: [0, 1.62 * scale, 0.78 * scale], rot: [0.46, 0, 0] },
    { geo: new THREE.BoxGeometry(0.36 * scale, 0.36 * scale, 0.72 * scale), color: coatHex, pos: [0, 1.9 * scale, 1.16 * scale], rot: [0.34, 0, 0] },
    { geo: new THREE.BoxGeometry(0.14 * scale, 0.62 * scale, 0.2 * scale), color: 0x2c2420, pos: [0, 1.74 * scale, 0.56 * scale], rot: [0.46, 0, 0] },
    { geo: new THREE.ConeGeometry(0.16 * scale, 0.72 * scale, 5), color: 0x2c2420, pos: [0, 0.96 * scale, -0.98 * scale], rot: [-0.45, 0, 0] },
  ];
}

export function createCavalryGeometry(isAlly) {
  const main = isAlly ? COLORS.allyJade : COLORS.enemyCrimson;
  const trim = isAlly ? COLORS.allyGold : COLORS.enemyBrass;
  const horseCoat = isAlly ? 0x9c6b43 : 0x3f3632;

  return mergeColoredParts([
    ...buildHorseParts(horseCoat, main, trim, 1.0),
    // Rider body
    { geo: new THREE.BoxGeometry(0.52, 0.6, 0.36), color: main, pos: [0, 1.76, -0.05] },
    { geo: new THREE.BoxGeometry(0.6, 0.14, 0.38), color: trim, pos: [0, 1.54, -0.05] },
    { geo: new THREE.BoxGeometry(0.32, 0.32, 0.32), color: COLORS.skin, pos: [0, 2.22, -0.02] },
    { geo: new THREE.ConeGeometry(0.28, 0.3, 6), color: COLORS.ironLight, pos: [0, 2.48, -0.02] },
    { geo: new THREE.ConeGeometry(0.09, 0.28, 5), color: main, pos: [0, 2.7, -0.02] },
    // Long cavalry lance tilted forward
    { geo: new THREE.CylinderGeometry(0.036, 0.048, 3.1, 5), color: COLORS.wood, pos: [-0.48, 1.88, 0.92], rot: [1.18, 0, -0.04] },
    { geo: new THREE.ConeGeometry(0.095, 0.42, 4), color: COLORS.ironLight, pos: [-0.52, 2.48, 2.42], rot: [1.18, 0, -0.04] },
  ]);
}

export function createHeroGeometry(isAlly) {
  const main = isAlly ? COLORS.allyJade : COLORS.enemyCrimson;
  const trim = isAlly ? COLORS.allyGold : COLORS.enemyBrass;
  const horseCoat = isAlly ? 0xeae5d8 : 0x2b2321;

  const parts = [
    ...buildHorseParts(horseCoat, main, trim, 1.24),
    // Armored chest barding plate on horse front
    { geo: new THREE.BoxGeometry(0.98, 0.46, 0.26), color: trim, pos: [0, 1.48, 1.12] },
    // Larger Hero rider
    { geo: new THREE.BoxGeometry(0.68, 0.78, 0.46), color: main, pos: [0, 2.18, -0.04] },
    { geo: new THREE.BoxGeometry(0.84, 0.18, 0.5), color: trim, pos: [0, 2.52, -0.04] },
    { geo: new THREE.BoxGeometry(0.8, 0.16, 0.48), color: trim, pos: [0, 1.88, -0.04] },
    // Flowing cape
    { geo: new THREE.BoxGeometry(0.64, 0.98, 0.12), color: isAlly ? 0x16684b : 0x6f1a1a, pos: [0, 2.02, -0.38], rot: [0.28, 0, 0] },
    // Head + crown / horned helmet
    { geo: new THREE.BoxGeometry(0.4, 0.4, 0.4), color: COLORS.skin, pos: [0, 2.78, 0.0] },
  ];

  if (isAlly) {
    // Liu Bei: golden Han crown + twin swords (双股剑)
    parts.push(
      { geo: new THREE.CylinderGeometry(0.28, 0.3, 0.26, 6), color: trim, pos: [0, 3.08, 0] },
      { geo: new THREE.BoxGeometry(0.16, 0.22, 0.16), color: COLORS.allyJadeLight, pos: [0, 3.24, 0.02] },
      { geo: new THREE.ConeGeometry(0.1, 0.4, 5), color: COLORS.allyGold, pos: [0, 3.44, -0.06], rot: [-0.45, 0, 0] },
      // Twin blades
      { geo: new THREE.BoxGeometry(0.08, 1.38, 0.12), color: 0xe2e8ed, pos: [-0.54, 2.54, 0.58], rot: [0.92, -0.18, 0] },
      { geo: new THREE.BoxGeometry(0.22, 0.08, 0.22), color: trim, pos: [-0.54, 2.16, 0.08], rot: [0.92, -0.18, 0] },
      { geo: new THREE.BoxGeometry(0.08, 1.38, 0.12), color: 0xe2e8ed, pos: [0.54, 2.54, 0.58], rot: [0.92, 0.18, 0] },
      { geo: new THREE.BoxGeometry(0.22, 0.08, 0.22), color: trim, pos: [0.54, 2.16, 0.08], rot: [0.92, 0.18, 0] },
    );
  } else {
    // Enemy Xiliang Commander: horned iron helmet + long halberd
    parts.push(
      { geo: new THREE.ConeGeometry(0.36, 0.38, 6), color: COLORS.iron, pos: [0, 3.12, 0] },
      { geo: new THREE.ConeGeometry(0.09, 0.56, 4), color: trim, pos: [-0.28, 3.22, 0.04], rot: [0, 0, 0.55] },
      { geo: new THREE.ConeGeometry(0.09, 0.56, 4), color: trim, pos: [0.28, 3.22, 0.04], rot: [0, 0, -0.55] },
      { geo: new THREE.CylinderGeometry(0.05, 0.06, 3.8, 5), color: 0x3b2a22, pos: [-0.62, 2.38, 0.95], rot: [1.05, 0, 0] },
      { geo: new THREE.BoxGeometry(0.1, 0.65, 0.45), color: COLORS.ironLight, pos: [-0.62, 3.18, 2.48], rot: [1.05, 0, 0] },
      { geo: new THREE.ConeGeometry(0.14, 0.56, 4), color: COLORS.ironLight, pos: [-0.62, 3.38, 2.86], rot: [1.05, 0, 0] },
    );
  }

  return mergeColoredParts(parts);
}

export function createGuanYuGeometry() {
  const robe = 0x196e4f;
  const trim = COLORS.allyGold;
  const redHare = 0x8f2c22;

  return mergeColoredParts([
    ...buildHorseParts(redHare, robe, trim, 1.22),
    // Horse chest gold armor
    { geo: new THREE.BoxGeometry(0.96, 0.44, 0.25), color: trim, pos: [0, 1.46, 1.1] },
    // Tall heroic torso + emerald robe + shoulder guards
    { geo: new THREE.BoxGeometry(0.7, 0.82, 0.48), color: robe, pos: [0, 2.2, -0.04] },
    { geo: new THREE.BoxGeometry(0.88, 0.19, 0.52), color: trim, pos: [0, 2.54, -0.04] },
    { geo: new THREE.BoxGeometry(0.82, 0.16, 0.48), color: trim, pos: [0, 1.88, -0.04] },
    // Flowing green cloak
    { geo: new THREE.BoxGeometry(0.68, 1.04, 0.12), color: 0x12513a, pos: [0, 2.02, -0.39], rot: [0.28, 0, 0] },
    // Ruddy face + scholar-general green cap
    { geo: new THREE.BoxGeometry(0.4, 0.42, 0.4), color: 0xc96550, pos: [0, 2.8, 0] },
    { geo: new THREE.CylinderGeometry(0.27, 0.29, 0.26, 6), color: robe, pos: [0, 3.1, 0] },
    { geo: new THREE.BoxGeometry(0.56, 0.08, 0.34), color: trim, pos: [0, 3.04, 0] },
    // Iconic long dark beard
    { geo: new THREE.BoxGeometry(0.28, 0.62, 0.16), color: 0x1b1918, pos: [0, 2.42, 0.24], rot: [-0.08, 0, 0] },
    // Green Dragon Crescent Blade (青龙偃月刀)
    { geo: new THREE.CylinderGeometry(0.05, 0.06, 4.15, 6), color: 0x3f2d21, pos: [-0.66, 2.34, 0.96], rot: [1.02, 0, -0.04] },
    { geo: new THREE.BoxGeometry(0.11, 0.32, 0.36), color: trim, pos: [-0.71, 2.98, 2.22], rot: [1.02, 0, -0.04] },
    { geo: new THREE.BoxGeometry(0.08, 1.18, 0.42), color: 0x99d6c0, pos: [-0.73, 3.36, 2.82], rot: [1.02, 0, -0.04] },
    { geo: new THREE.ConeGeometry(0.2, 0.56, 4), color: 0xcff5e6, pos: [-0.75, 3.68, 3.4], rot: [1.02, 0, -0.04] },
  ]);
}

export function createZhangFeiGeometry() {
  const armor = 0x2d2a28;
  const trim = 0xc9923d;
  const crimson = 0x8d2d28;
  const blackSteed = 0x222020;

  return mergeColoredParts([
    ...buildHorseParts(blackSteed, armor, trim, 1.22),
    // Horse chest bronze plate
    { geo: new THREE.BoxGeometry(0.98, 0.46, 0.26), color: trim, pos: [0, 1.46, 1.1] },
    // Broad armored torso + crimson sash
    { geo: new THREE.BoxGeometry(0.76, 0.8, 0.52), color: armor, pos: [0, 2.18, -0.04] },
    { geo: new THREE.BoxGeometry(0.94, 0.2, 0.54), color: trim, pos: [0, 2.52, -0.04] },
    { geo: new THREE.BoxGeometry(0.84, 0.18, 0.52), color: crimson, pos: [0, 1.86, -0.04] },
    // Flowing dark-crimson cloak
    { geo: new THREE.BoxGeometry(0.72, 1.0, 0.12), color: crimson, pos: [0, 2.0, -0.4], rot: [0.3, 0, 0] },
    // Dark fierce face + iron headband + bristling beard
    { geo: new THREE.BoxGeometry(0.42, 0.42, 0.42), color: 0x9c7258, pos: [0, 2.8, 0] },
    { geo: new THREE.CylinderGeometry(0.29, 0.31, 0.24, 6), color: COLORS.iron, pos: [0, 3.1, 0] },
    { geo: new THREE.BoxGeometry(0.58, 0.1, 0.36), color: trim, pos: [0, 3.04, 0] },
    { geo: new THREE.BoxGeometry(0.38, 0.42, 0.2), color: 0x1a1716, pos: [0, 2.5, 0.22], rot: [-0.14, 0, 0] },
    // Serpent Spear (丈八蛇矛)
    { geo: new THREE.CylinderGeometry(0.052, 0.064, 4.3, 6), color: 0x3b2a22, pos: [-0.68, 2.38, 0.98], rot: [1.08, 0, -0.03] },
    { geo: new THREE.BoxGeometry(0.14, 0.28, 0.22), color: trim, pos: [-0.71, 2.82, 2.3], rot: [1.08, 0, -0.03] },
    { geo: new THREE.BoxGeometry(0.09, 0.48, 0.18), color: COLORS.ironLight, pos: [-0.72, 2.94, 2.66], rot: [1.08, 0.25, -0.18] },
    { geo: new THREE.BoxGeometry(0.09, 0.48, 0.18), color: COLORS.ironLight, pos: [-0.72, 3.06, 3.02], rot: [1.08, -0.25, 0.18] },
    { geo: new THREE.ConeGeometry(0.12, 0.62, 4), color: 0xd9e1e8, pos: [-0.73, 3.22, 3.42], rot: [1.08, 0, -0.03] },
  ]);
}

export function createArrowGeometry() {
  return mergeColoredParts([
    { geo: new THREE.BoxGeometry(0.065, 0.065, 1.48), color: 0xa67746, pos: [0, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 0.32, 4), color: 0xd9e1e8, pos: [0, 0, 0.86], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.BoxGeometry(0.28, 0.045, 0.32), color: 0xfff2cc, pos: [0, 0, -0.64] },
  ]);
}

export function createBannerTexture(char, bgHex, borderHex, textHex = '#fff2d0') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  // Rich fabric base + top-to-bottom lighting gradient
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 320);

  const grad = ctx.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, 'rgba(255, 240, 200, 0.16)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(18, 12, 8, 0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 320);

  // Subtle horizontal woven linen stripes
  ctx.fillStyle = 'rgba(255, 245, 220, 0.04)';
  for (let y = 0; y < 320; y += 8) {
    ctx.fillRect(0, y, 256, 2);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
  for (let y = 4; y < 320; y += 8) {
    ctx.fillRect(0, y, 256, 2);
  }

  // Ornate double-gold Han frame
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 18;
  ctx.strokeRect(16, 16, 224, 288);

  ctx.lineWidth = 4;
  ctx.strokeRect(38, 38, 180, 244);

  // Corner fretwork brackets
  const corners = [
    [38, 38, 1, 1],
    [218, 38, -1, 1],
    [38, 282, 1, -1],
    [218, 282, -1, -1],
  ];
  ctx.lineWidth = 6;
  corners.forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * 26);
    ctx.lineTo(cx + dx * 26, cy + dy * 26);
    ctx.lineTo(cx + dx * 26, cy);
    ctx.stroke();
  });

  // Crisp serif calligraphy with drop shadow
  ctx.font = 'bold 148px "Noto Serif SC", "Songti SC", "STSong", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(15, 10, 6, 0.42)';
  ctx.fillText(char, 132, 170);
  ctx.fillStyle = textHex;
  ctx.fillText(char, 128, 166);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createPlaqueTexture(text, bgHex = '#691b18', borderHex = '#e5ba5c', textHex = '#fff2cc') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 96);

  const grad = ctx.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, 'rgba(255, 225, 165, 0.16)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 96);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 224, 64);

  ctx.font = 'bold 46px "Noto Serif SC", "Songti SC", "STSong", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(18, 8, 4, 0.52)';
  ctx.fillText(text, 130, 52);
  ctx.fillStyle = textHex;
  ctx.fillText(text, 128, 49);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(20, 14, 8, 0.72)');
  grad.addColorStop(0.55, 'rgba(20, 14, 8, 0.34)');
  grad.addColorStop(1, 'rgba(20, 14, 8, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export function createFlutteringFlag(char, bgHex, borderHex, width = 2.6, height = 3.4, textHex = '#fff2d0') {
  const geo = new THREE.PlaneGeometry(width, height, 6, 2);
  // Shift geometry so left edge (x = 0) attaches directly to the flagpole
  geo.translate(width * 0.5, 0, 0);
  const posAttr = geo.getAttribute('position');
  const baseZ = new Float32Array(posAttr.count);
  const uWeights = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    baseZ[i] = posAttr.getZ(i);
    uWeights[i] = posAttr.getX(i) / width;
  }

  const mat = new THREE.MeshStandardMaterial({
    map: createBannerTexture(char, bgHex, borderHex, textHex),
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.05,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  return {
    mesh,
    baseZ,
    uWeights,
    phase: Math.random() * Math.PI * 2,
    width,
  };
}

export function updateFlutteringFlags(flags, time) {
  for (let f = 0; f < flags.length; f++) {
    const flag = flags[f];
    const pos = flag.mesh.geometry.getAttribute('position');
    const arr = pos.array;
    const { baseZ, uWeights, phase } = flag;
    for (let i = 0; i < pos.count; i++) {
      const u = uWeights[i];
      arr[i * 3 + 2] = baseZ[i] + Math.sin(time * 5.2 - u * 4.5 + phase) * 0.3 * u;
    }
    pos.needsUpdate = true;
  }
}

import * as THREE from 'three';
import { COLORS, OFFICERS } from '../data/index.js';

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

/**
 * Merges multiple colored primitive parts into one non-indexed,
 * vertex-colored BufferGeometry with optional smooth normals per part.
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
    if (!part.keepNormals || !src.getAttribute('normal')) {
      src.computeVertexNormals();
    }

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
      const shade = 0.96 + ((Math.floor(i / 3) * 29) % 9) * 0.009;
      colors[idx] = Math.min(1, _color.r * shade);
      colors[idx + 1] = Math.min(1, _color.g * shade);
      colors[idx + 2] = Math.min(1, _color.b * shade);
    }

    offset += item.count;
    item.geo.dispose();
  }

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
  const armor = isAlly ? 0x5c686d : 0x4b423f;

  return mergeColoredParts([
    // Sculpted boots & greaves
    { geo: new THREE.CylinderGeometry(0.095, 0.11, 0.48, 6), color: dark, pos: [-0.14, 0.24, 0], keepNormals: true },
    { geo: new THREE.CylinderGeometry(0.095, 0.11, 0.48, 6), color: dark, pos: [0.14, 0.24, 0], keepNormals: true },
    // Layered lamellar waist skirt (扎甲裙摆)
    { geo: new THREE.CylinderGeometry(0.28, 0.4, 0.46, 8), color: main, pos: [0, 0.62, 0] },
    // Tapered chest breastplate + belt trim
    { geo: new THREE.CylinderGeometry(0.29, 0.26, 0.62, 8), color: armor, pos: [0, 1.06, 0], scale: [1.05, 1, 0.72] },
    { geo: new THREE.CylinderGeometry(0.29, 0.3, 0.13, 8), color: trim, pos: [0, 0.84, 0], scale: [1.05, 1, 0.76] },
    // Rounded pauldrons & armored forearms
    { geo: new THREE.SphereGeometry(0.16, 6, 5), color: main, pos: [-0.34, 1.24, 0], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.16, 6, 5), color: main, pos: [0.34, 1.24, 0], keepNormals: true },
    // Rounded head (smooth normals)
    { geo: new THREE.IcosahedronGeometry(0.185, 1), color: COLORS.skin, pos: [0, 1.54, 0], keepNormals: true },
    // Domed Han iron helmet + brim + curved neck guard + angled plume
    { geo: new THREE.SphereGeometry(0.215, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), color: isAlly ? COLORS.ironLight : COLORS.iron, pos: [0, 1.61, 0], keepNormals: true },
    { geo: new THREE.CylinderGeometry(0.22, 0.29, 0.16, 8, 1, true, Math.PI * 0.55, Math.PI * 0.9), color: dark, pos: [0, 1.52, -0.02] },
    { geo: new THREE.CylinderGeometry(0.03, 0.03, 0.18, 5), color: trim, pos: [0, 1.84, 0] },
    { geo: new THREE.ConeGeometry(0.075, 0.32, 5), color: main, pos: [0, 1.94, -0.08], rot: [-0.48, 0, 0] },
    // Beveled hexagonal Han shield with embossed bronze rim & boss
    { geo: new THREE.CylinderGeometry(0.42, 0.36, 0.09, 6), color: main, pos: [0.44, 0.98, 0.2], rot: [0.08, 0.3, Math.PI / 2], scale: [1.15, 1, 0.85] },
    { geo: new THREE.CylinderGeometry(0.14, 0.18, 0.11, 6), color: trim, pos: [0.47, 0.98, 0.21], rot: [0.08, 0.3, Math.PI / 2] },
    // Spear with metallic leaf blade & crimson/jade tassel
    { geo: new THREE.CylinderGeometry(0.03, 0.04, 2.35, 6), color: COLORS.wood, pos: [-0.4, 1.32, 0.36], rot: [0.42, 0, -0.05] },
    { geo: new THREE.ConeGeometry(0.08, 0.38, 4), color: 0xe3e9ee, pos: [-0.46, 2.42, 0.88], rot: [0.42, 0, -0.05] },
    { geo: new THREE.ConeGeometry(0.08, 0.24, 5), color: main, pos: [-0.45, 2.1, 0.72], rot: [2.9, 0, -0.05] },
  ]);
}

export function createArcherGeometry(isAlly) {
  const main = isAlly ? COLORS.allyJadeLight : COLORS.enemyCrimsonLight;
  const trim = isAlly ? COLORS.allyGold : COLORS.enemyBrass;
  const dark = isAlly ? COLORS.allyDark : COLORS.enemyDark;

  return mergeColoredParts([
    // Agile boots
    { geo: new THREE.CylinderGeometry(0.08, 0.095, 0.46, 6), color: dark, pos: [-0.12, 0.23, 0], keepNormals: true },
    { geo: new THREE.CylinderGeometry(0.08, 0.095, 0.46, 6), color: dark, pos: [0.12, 0.23, 0], keepNormals: true },
    // Flowing cloth tunic skirt & chest sash
    { geo: new THREE.CylinderGeometry(0.24, 0.34, 0.44, 7), color: dark, pos: [0, 0.62, 0] },
    { geo: new THREE.CylinderGeometry(0.24, 0.22, 0.56, 7), color: main, pos: [0, 1.02, 0], scale: [1.02, 1, 0.72] },
    { geo: new THREE.CylinderGeometry(0.24, 0.25, 0.1, 7), color: trim, pos: [0, 0.8, 0], scale: [1.04, 1, 0.76] },
    // Rounded head + traditional topknot cap
    { geo: new THREE.IcosahedronGeometry(0.17, 1), color: COLORS.skin, pos: [0, 1.48, 0], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.195, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56), color: main, pos: [0, 1.56, 0], keepNormals: true },
    { geo: new THREE.BoxGeometry(0.1, 0.14, 0.14), color: trim, pos: [0, 1.78, -0.05] },
    // Quiver with feathered shafts
    { geo: new THREE.CylinderGeometry(0.095, 0.075, 0.58, 6), color: COLORS.woodLight, pos: [0.14, 1.18, -0.22], rot: [0.18, 0, -0.22] },
    { geo: new THREE.ConeGeometry(0.075, 0.16, 4), color: 0xfff0cc, pos: [0.2, 1.5, -0.17], rot: [0.18, 0, -0.22] },
    // Curved composite bow + string
    { geo: new THREE.BoxGeometry(0.06, 0.54, 0.07), color: 0x5c381f, pos: [0.2, 1.08, 0.44] },
    { geo: new THREE.CylinderGeometry(0.028, 0.032, 0.44, 5), color: 0x8d5b34, pos: [0.2, 1.5, 0.34], rot: [-0.58, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.028, 0.032, 0.44, 5), color: 0x8d5b34, pos: [0.2, 0.66, 0.34], rot: [0.58, 0, 0] },
    { geo: new THREE.BoxGeometry(0.018, 1.08, 0.018), color: 0xf4ecd6, pos: [0.2, 1.08, 0.19] },
  ]);
}

function buildHorseParts(coatHex, bardingHex, trimHex, scale = 1.0) {
  const hoof = 0x26201c;
  const mane = 0x2b211c;
  const matte = [
    // Tapered muscular legs + hooves
    { geo: new THREE.CylinderGeometry(0.115 * scale, 0.075 * scale, 0.72 * scale, 6), color: coatHex, pos: [-0.26 * scale, 0.42 * scale, 0.62 * scale], keepNormals: true },
    { geo: new THREE.CylinderGeometry(0.115 * scale, 0.075 * scale, 0.72 * scale, 6), color: coatHex, pos: [0.26 * scale, 0.42 * scale, 0.62 * scale], keepNormals: true },
    { geo: new THREE.CylinderGeometry(0.135 * scale, 0.08 * scale, 0.74 * scale, 6), color: coatHex, pos: [-0.26 * scale, 0.43 * scale, -0.62 * scale], keepNormals: true },
    { geo: new THREE.CylinderGeometry(0.135 * scale, 0.08 * scale, 0.74 * scale, 6), color: coatHex, pos: [0.26 * scale, 0.43 * scale, -0.62 * scale], keepNormals: true },
    { geo: new THREE.CylinderGeometry(0.08 * scale, 0.095 * scale, 0.14 * scale, 6), color: hoof, pos: [-0.26 * scale, 0.07 * scale, 0.62 * scale] },
    { geo: new THREE.CylinderGeometry(0.08 * scale, 0.095 * scale, 0.14 * scale, 6), color: hoof, pos: [0.26 * scale, 0.07 * scale, 0.62 * scale] },
    { geo: new THREE.CylinderGeometry(0.085 * scale, 0.1 * scale, 0.14 * scale, 6), color: hoof, pos: [-0.26 * scale, 0.07 * scale, -0.62 * scale] },
    { geo: new THREE.CylinderGeometry(0.085 * scale, 0.1 * scale, 0.14 * scale, 6), color: hoof, pos: [0.26 * scale, 0.07 * scale, -0.62 * scale] },
    // Rounded barrel torso, chest & haunches
    { geo: new THREE.CylinderGeometry(0.38 * scale, 0.36 * scale, 1.56 * scale, 8), color: coatHex, pos: [0, 1.06 * scale, 0], rot: [Math.PI / 2, 0, 0], scale: [1.0, 1.0, 1.06], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.41 * scale, 8, 6), color: coatHex, pos: [0, 1.06 * scale, 0.64 * scale], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.42 * scale, 8, 6), color: coatHex, pos: [0, 1.09 * scale, -0.64 * scale], keepNormals: true },
    // Embroidered cloth saddle barding
    { geo: new THREE.BoxGeometry(0.84 * scale, 0.44 * scale, 0.96 * scale), color: bardingHex, pos: [0, 1.18 * scale, -0.02 * scale] },
    // Arched muscular neck + tapered head + muzzle + ears
    { geo: new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 0.88 * scale, 7), color: coatHex, pos: [0, 1.62 * scale, 0.78 * scale], rot: [0.46, 0, 0], keepNormals: true },
    { geo: new THREE.CylinderGeometry(0.12 * scale, 0.19 * scale, 0.76 * scale, 7), color: coatHex, pos: [0, 1.92 * scale, 1.2 * scale], rot: [1.88, 0, 0], keepNormals: true },
    { geo: new THREE.ConeGeometry(0.065 * scale, 0.2 * scale, 4), color: coatHex, pos: [-0.11 * scale, 2.18 * scale, 0.98 * scale], rot: [0.22, 0, 0.18] },
    { geo: new THREE.ConeGeometry(0.065 * scale, 0.2 * scale, 4), color: coatHex, pos: [0.11 * scale, 2.18 * scale, 0.98 * scale], rot: [0.22, 0, -0.18] },
    // Flowing multi-segment mane & tail
    { geo: new THREE.BoxGeometry(0.1 * scale, 0.72 * scale, 0.18 * scale), color: mane, pos: [0, 1.72 * scale, 0.56 * scale], rot: [0.48, 0, 0] },
    { geo: new THREE.ConeGeometry(0.15 * scale, 0.88 * scale, 6), color: mane, pos: [0, 0.92 * scale, -1.04 * scale], rot: [-0.42, 0, 0] },
  ];

  const metal = [
    // Gilded barding border & breast strap
    { geo: new THREE.BoxGeometry(0.87 * scale, 0.1 * scale, 0.99 * scale), color: trimHex, pos: [0, 0.96 * scale, -0.02 * scale] },
    { geo: new THREE.BoxGeometry(0.76 * scale, 0.14 * scale, 0.18 * scale), color: trimHex, pos: [0, 1.26 * scale, 0.96 * scale] },
  ];

  return { matte, metal };
}

export function createCavalryGeometry(isAlly) {
  const main = isAlly ? COLORS.allyJade : COLORS.enemyCrimson;
  const trim = isAlly ? COLORS.allyGold : COLORS.enemyBrass;
  const horseCoat = isAlly ? 0x9c6840 : 0x3b312d;
  const horse = buildHorseParts(horseCoat, main, trim, 1.0);

  return mergeColoredParts([
    ...horse.matte,
    ...horse.metal,
    // Sculpted armored rider
    { geo: new THREE.CylinderGeometry(0.26, 0.24, 0.6, 8), color: main, pos: [0, 1.78, -0.05], scale: [1.05, 1, 0.72] },
    { geo: new THREE.CylinderGeometry(0.28, 0.29, 0.12, 8), color: trim, pos: [0, 1.54, -0.05], scale: [1.05, 1, 0.76] },
    { geo: new THREE.SphereGeometry(0.15, 6, 5), color: COLORS.ironLight, pos: [-0.32, 1.98, -0.05], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.15, 6, 5), color: COLORS.ironLight, pos: [0.32, 1.98, -0.05], keepNormals: true },
    { geo: new THREE.IcosahedronGeometry(0.17, 1), color: COLORS.skin, pos: [0, 2.24, -0.02], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), color: isAlly ? COLORS.ironLight : COLORS.iron, pos: [0, 2.31, -0.02], keepNormals: true },
    { geo: new THREE.ConeGeometry(0.08, 0.34, 5), color: main, pos: [0, 2.6, -0.1], rot: [-0.45, 0, 0] },
    // Long cavalry lance with pennon
    { geo: new THREE.CylinderGeometry(0.034, 0.046, 3.25, 6), color: COLORS.wood, pos: [-0.48, 1.9, 0.96], rot: [1.18, 0, -0.04] },
    { geo: new THREE.ConeGeometry(0.095, 0.48, 4), color: 0xe6edf2, pos: [-0.52, 2.54, 2.54], rot: [1.18, 0, -0.04] },
    { geo: new THREE.BoxGeometry(0.04, 0.22, 0.36), color: main, pos: [-0.51, 2.4, 2.18], rot: [1.18, 0, -0.04] },
  ]);
}

/**
 * Dual-material heroic mounted commander builder (matte silk/horse + gleaming PBR metal).
 */
export function createHeroParts(isAlly) {
  const main = isAlly ? COLORS.allyJade : COLORS.enemyCrimson;
  const trim = isAlly ? COLORS.allyGold : COLORS.enemyBrass;
  const horseCoat = isAlly ? 0xf2ece0 : 0x29211f;
  const horse = buildHorseParts(horseCoat, main, trim, 1.26);

  const matte = [
    ...horse.matte,
    // Tunic & flowing silk cape
    { geo: new THREE.CylinderGeometry(0.35, 0.32, 0.8, 8), color: main, pos: [0, 2.22, -0.04], scale: [1.06, 1, 0.72] },
    { geo: new THREE.BoxGeometry(0.68, 1.12, 0.1), color: isAlly ? 0x16684b : 0x6f1a1a, pos: [0, 2.02, -0.42], rot: [0.32, 0, 0] },
    { geo: new THREE.IcosahedronGeometry(0.21, 1), color: COLORS.skin, pos: [0, 2.82, 0.0], keepNormals: true },
  ];

  const metal = [
    ...horse.metal,
    // Armored horse chest plate & chamfered face chanfron
    { geo: new THREE.BoxGeometry(1.04, 0.48, 0.26), color: trim, pos: [0, 1.5, 1.18] },
    { geo: new THREE.BoxGeometry(0.24, 0.56, 0.08), color: trim, pos: [0, 2.08, 1.38], rot: [1.88, 0, 0] },
    // Gilded waist belt & sculpted pauldrons
    { geo: new THREE.CylinderGeometry(0.38, 0.39, 0.18, 8), color: trim, pos: [0, 1.88, -0.04], scale: [1.08, 1, 0.76] },
    { geo: new THREE.SphereGeometry(0.22, 7, 6), color: trim, pos: [-0.44, 2.5, -0.04], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.22, 7, 6), color: trim, pos: [0.44, 2.5, -0.04], keepNormals: true },
  ];

  if (isAlly) {
    // Liu Bei: golden Han crown + twin swords (双股剑)
    metal.push(
      { geo: new THREE.CylinderGeometry(0.26, 0.29, 0.28, 7), color: trim, pos: [0, 3.12, 0] },
      { geo: new THREE.BoxGeometry(0.16, 0.22, 0.16), color: COLORS.allyJadeLight, pos: [0, 3.28, 0.02] },
      { geo: new THREE.ConeGeometry(0.1, 0.42, 5), color: COLORS.allyGold, pos: [0, 3.48, -0.06], rot: [-0.45, 0, 0] },
      { geo: new THREE.BoxGeometry(0.08, 1.52, 0.13), color: 0xecf2f7, pos: [-0.56, 2.6, 0.62], rot: [0.92, -0.18, 0] },
      { geo: new THREE.BoxGeometry(0.24, 0.09, 0.24), color: trim, pos: [-0.56, 2.18, 0.08], rot: [0.92, -0.18, 0] },
      { geo: new THREE.BoxGeometry(0.08, 1.52, 0.13), color: 0xecf2f7, pos: [0.56, 2.6, 0.62], rot: [0.92, 0.18, 0] },
      { geo: new THREE.BoxGeometry(0.24, 0.09, 0.24), color: trim, pos: [0.56, 2.18, 0.08], rot: [0.92, 0.18, 0] },
    );
  } else {
    // Enemy Xiliang Commander: horned iron helmet + gleaming halberd
    matte.push(
      { geo: new THREE.CylinderGeometry(0.052, 0.064, 3.85, 6), color: 0x3b2a22, pos: [-0.62, 2.4, 0.96], rot: [1.05, 0, 0] },
    );
    metal.push(
      { geo: new THREE.SphereGeometry(0.24, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65), color: COLORS.iron, pos: [0, 2.94, 0], keepNormals: true },
      { geo: new THREE.ConeGeometry(0.095, 0.62, 5), color: trim, pos: [-0.28, 3.24, 0.04], rot: [0, 0, 0.55] },
      { geo: new THREE.ConeGeometry(0.095, 0.62, 5), color: trim, pos: [0.28, 3.24, 0.04], rot: [0, 0, -0.55] },
      { geo: new THREE.BoxGeometry(0.11, 0.72, 0.46), color: 0xdce4eb, pos: [-0.62, 3.2, 2.52], rot: [1.05, 0, 0] },
      { geo: new THREE.ConeGeometry(0.15, 0.6, 4), color: 0xeaf0f5, pos: [-0.62, 3.42, 2.92], rot: [1.05, 0, 0] },
    );
  }

  return { matteGeo: mergeColoredParts(matte), metalGeo: mergeColoredParts(metal) };
}

export function createGuanYuParts() {
  const robe = 0x196e4f;
  const trim = COLORS.allyGold;
  const redHare = 0x8f2c22;
  const horse = buildHorseParts(redHare, robe, trim, 1.24);

  const matte = [
    ...horse.matte,
    { geo: new THREE.CylinderGeometry(0.36, 0.34, 0.84, 8), color: robe, pos: [0, 2.24, -0.04], scale: [1.08, 1, 0.74] },
    { geo: new THREE.BoxGeometry(0.72, 1.18, 0.1), color: 0x12513a, pos: [0, 2.02, -0.43], rot: [0.3, 0, 0] },
    { geo: new THREE.IcosahedronGeometry(0.21, 1), color: 0xc96550, pos: [0, 2.84, 0], keepNormals: true },
    { geo: new THREE.CylinderGeometry(0.25, 0.28, 0.28, 7), color: robe, pos: [0, 3.14, 0] },
    // Iconic long flowing beard
    { geo: new THREE.ConeGeometry(0.16, 0.78, 5), color: 0x1b1918, pos: [0, 2.38, 0.25], rot: [3.08, 0, 0] },
    // Shaft + crimson tassel of Green Dragon Crescent Blade
    { geo: new THREE.CylinderGeometry(0.052, 0.062, 4.25, 6), color: 0x3f2d21, pos: [-0.66, 2.36, 0.98], rot: [1.02, 0, -0.04] },
    { geo: new THREE.ConeGeometry(0.1, 0.32, 5), color: 0xc22f27, pos: [-0.7, 2.82, 2.08], rot: [2.6, 0, 0] },
  ];

  const metal = [
    ...horse.metal,
    { geo: new THREE.BoxGeometry(1.02, 0.46, 0.26), color: trim, pos: [0, 1.48, 1.16] },
    { geo: new THREE.CylinderGeometry(0.39, 0.4, 0.18, 8), color: trim, pos: [0, 1.9, -0.04], scale: [1.08, 1, 0.76] },
    { geo: new THREE.SphereGeometry(0.24, 7, 6), color: trim, pos: [-0.46, 2.54, -0.04], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.24, 7, 6), color: trim, pos: [0.46, 2.54, -0.04], keepNormals: true },
    { geo: new THREE.BoxGeometry(0.58, 0.09, 0.35), color: trim, pos: [0, 3.06, 0] },
    // Gleaming Green Dragon Crescent Blade (青龙偃月刀)
    { geo: new THREE.BoxGeometry(0.12, 0.34, 0.38), color: trim, pos: [-0.71, 3.0, 2.26], rot: [1.02, 0, -0.04] },
    { geo: new THREE.BoxGeometry(0.08, 1.24, 0.44), color: 0x9fe6cc, pos: [-0.73, 3.38, 2.88], rot: [1.02, 0, -0.04] },
    { geo: new THREE.ConeGeometry(0.21, 0.6, 4), color: 0xdffef1, pos: [-0.75, 3.72, 3.48], rot: [1.02, 0, -0.04] },
  ];

  return { matteGeo: mergeColoredParts(matte), metalGeo: mergeColoredParts(metal) };
}

export function createZhangFeiParts() {
  const armor = 0x2d2a28;
  const trim = 0xc9923d;
  const crimson = 0x8d2d28;
  const blackSteed = 0x222020;
  const horse = buildHorseParts(blackSteed, armor, trim, 1.24);

  const matte = [
    ...horse.matte,
    { geo: new THREE.CylinderGeometry(0.39, 0.36, 0.82, 8), color: armor, pos: [0, 2.22, -0.04], scale: [1.1, 1, 0.76] },
    { geo: new THREE.BoxGeometry(0.76, 1.12, 0.1), color: crimson, pos: [0, 2.0, -0.44], rot: [0.3, 0, 0] },
    { geo: new THREE.IcosahedronGeometry(0.22, 1), color: 0x9c7258, pos: [0, 2.84, 0], keepNormals: true },
    // Fierce bristling beard
    { geo: new THREE.BoxGeometry(0.38, 0.44, 0.2), color: 0x1a1716, pos: [0, 2.52, 0.22], rot: [-0.14, 0, 0] },
    // Shaft of Serpent Spear
    { geo: new THREE.CylinderGeometry(0.054, 0.066, 4.35, 6), color: 0x3b2a22, pos: [-0.68, 2.4, 0.98], rot: [1.08, 0, -0.03] },
  ];

  const metal = [
    ...horse.metal,
    { geo: new THREE.BoxGeometry(1.04, 0.48, 0.26), color: trim, pos: [0, 1.48, 1.16] },
    { geo: new THREE.CylinderGeometry(0.41, 0.42, 0.2, 8), color: trim, pos: [0, 1.88, -0.04], scale: [1.1, 1, 0.78] },
    { geo: new THREE.SphereGeometry(0.25, 7, 6), color: trim, pos: [-0.48, 2.52, -0.04], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.25, 7, 6), color: trim, pos: [0.48, 2.52, -0.04], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.24, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.6), color: COLORS.iron, pos: [0, 2.94, 0], keepNormals: true },
    { geo: new THREE.BoxGeometry(0.58, 0.1, 0.36), color: trim, pos: [0, 3.06, 0] },
    // Serpent Spear (丈八蛇矛) undulating blade
    { geo: new THREE.BoxGeometry(0.14, 0.3, 0.24), color: trim, pos: [-0.71, 2.84, 2.34], rot: [1.08, 0, -0.03] },
    { geo: new THREE.BoxGeometry(0.095, 0.5, 0.18), color: 0xdce4eb, pos: [-0.72, 2.96, 2.7], rot: [1.08, 0.28, -0.18] },
    { geo: new THREE.BoxGeometry(0.095, 0.5, 0.18), color: 0xdce4eb, pos: [-0.72, 3.08, 3.06], rot: [1.08, -0.28, 0.18] },
    { geo: new THREE.ConeGeometry(0.13, 0.66, 4), color: 0xeef5fb, pos: [-0.73, 3.26, 3.48], rot: [1.08, 0, -0.03] },
  ];

  return { matteGeo: mergeColoredParts(matte), metalGeo: mergeColoredParts(metal) };
}

export function createLuBuParts() {
  const armor = 0x261c22;
  const crimson = 0x991f24;
  const trim = 0xe8bc5a;
  const redHare = 0x96251c;
  const horse = buildHorseParts(redHare, armor, trim, 1.3);

  const matte = [
    ...horse.matte,
    // Broad heroic torso & billowing crimson mantle
    { geo: new THREE.CylinderGeometry(0.4, 0.37, 0.88, 8), color: armor, pos: [0, 2.34, -0.04], scale: [1.1, 1, 0.76] },
    { geo: new THREE.BoxGeometry(0.84, 1.32, 0.11), color: crimson, pos: [0, 2.1, -0.46], rot: [0.34, 0, 0] },
    { geo: new THREE.IcosahedronGeometry(0.22, 1), color: COLORS.skin, pos: [0, 2.98, 0], keepNormals: true },
    // Dark lacquered shaft & crimson tassel of Sky Piercer Halberd (方天画戟)
    { geo: new THREE.CylinderGeometry(0.056, 0.068, 4.6, 6), color: 0x2a1f1b, pos: [-0.72, 2.46, 1.05], rot: [1.04, 0, -0.04] },
    { geo: new THREE.ConeGeometry(0.11, 0.36, 5), color: crimson, pos: [-0.77, 2.94, 2.28], rot: [2.6, 0, 0] },
  ];

  const metal = [
    ...horse.metal,
    // Heavy gilded warhorse armor & chanfron
    { geo: new THREE.BoxGeometry(1.1, 0.52, 0.28), color: trim, pos: [0, 1.56, 1.24] },
    { geo: new THREE.BoxGeometry(0.28, 0.62, 0.09), color: trim, pos: [0, 2.16, 1.44], rot: [1.88, 0, 0] },
    // Gilded waist belt & flared beast pauldrons
    { geo: new THREE.CylinderGeometry(0.42, 0.43, 0.2, 8), color: trim, pos: [0, 1.98, -0.04], scale: [1.1, 1, 0.78] },
    { geo: new THREE.SphereGeometry(0.28, 7, 6), color: trim, pos: [-0.52, 2.66, -0.04], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.28, 7, 6), color: trim, pos: [0.52, 2.66, -0.04], keepNormals: true },
    { geo: new THREE.ConeGeometry(0.12, 0.34, 4), color: trim, pos: [-0.7, 2.86, -0.04], rot: [0, 0, 1.05] },
    { geo: new THREE.ConeGeometry(0.12, 0.34, 4), color: trim, pos: [0.7, 2.86, -0.04], rot: [0, 0, -1.05] },
    // Purple-gold crown (三叉束发紫金冠)
    { geo: new THREE.CylinderGeometry(0.25, 0.28, 0.32, 7), color: trim, pos: [0, 3.26, 0] },
    { geo: new THREE.ConeGeometry(0.08, 0.46, 4), color: crimson, pos: [0, 3.55, 0.02] },
    // Iconic soaring twin golden pheasant plumes (双雉鸡翎)
    { geo: new THREE.BoxGeometry(0.055, 1.05, 0.09), color: 0xf4cf6b, pos: [-0.2, 3.74, -0.34], rot: [-0.58, 0.14, 0.22] },
    { geo: new THREE.BoxGeometry(0.045, 0.95, 0.075), color: 0xffe49c, pos: [-0.34, 4.18, -1.05], rot: [-1.18, 0.16, 0.28] },
    { geo: new THREE.BoxGeometry(0.055, 1.05, 0.09), color: 0xf4cf6b, pos: [0.2, 3.74, -0.34], rot: [-0.58, -0.14, -0.22] },
    { geo: new THREE.BoxGeometry(0.045, 0.95, 0.075), color: 0xffe49c, pos: [0.34, 4.18, -1.05], rot: [-1.18, -0.16, -0.28] },
    // Double crescent Sky Piercer Halberd head (方天画戟双月牙刃)
    { geo: new THREE.BoxGeometry(0.14, 0.38, 0.32), color: trim, pos: [-0.79, 3.12, 2.52], rot: [1.04, 0, -0.04] },
    { geo: new THREE.BoxGeometry(0.08, 0.96, 0.42), color: 0xdce6ef, pos: [-0.95, 3.44, 2.86], rot: [1.04, 0, 0.28] },
    { geo: new THREE.BoxGeometry(0.08, 0.96, 0.42), color: 0xdce6ef, pos: [-0.63, 3.44, 2.86], rot: [1.04, 0, -0.28] },
    { geo: new THREE.ConeGeometry(0.15, 0.92, 4), color: 0xf2f8ff, pos: [-0.81, 3.78, 3.55], rot: [1.04, 0, -0.04] },
  ];

  return { matteGeo: mergeColoredParts(matte), metalGeo: mergeColoredParts(metal) };
}

function mergeTwoColoredGeometries(geoA, geoB) {
  const posA = geoA.getAttribute('position');
  const normA = geoA.getAttribute('normal');
  const colA = geoA.getAttribute('color');
  const posB = geoB.getAttribute('position');
  const normB = geoB.getAttribute('normal');
  const colB = geoB.getAttribute('color');
  const total = posA.count + posB.count;

  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  positions.set(posA.array, 0);
  positions.set(posB.array, posA.count * 3);
  normals.set(normA.array, 0);
  normals.set(normB.array, posA.count * 3);
  colors.set(colA.array, 0);
  colors.set(colB.array, posA.count * 3);

  geoA.dispose();
  geoB.dispose();
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Bespoke dual-material sculptor covering all 17 named Three Kingdoms officers.
 */
export function createOfficerParts(officerKey) {
  if (officerKey === 'liuBei') return createHeroParts(true);
  if (officerKey === 'guanYu') return createGuanYuParts();
  if (officerKey === 'zhangFei') return createZhangFeiParts();
  if (officerKey === 'luBu') return createLuBuParts();
  if (officerKey === 'huaXiong') return createHeroParts(false);

  const info = OFFICERS[officerKey];
  if (!info || !info.model) return createHeroParts(true);
  const m = info.model;
  const s = m.scale || 1.24;
  const horse = buildHorseParts(m.horseHex, m.robeHex, m.trimHex, s);

  const matte = [
    ...horse.matte,
    // Sculpted robe/tunic & billowing cape
    { geo: new THREE.CylinderGeometry(0.36, 0.34, 0.84, 8), color: m.robeHex, pos: [0, 2.24, -0.04], scale: [1.06, 1, 0.74] },
    { geo: new THREE.BoxGeometry(0.72, 1.18, 0.1), color: m.capeHex, pos: [0, 2.02, -0.43], rot: [0.32, 0, 0] },
    { geo: new THREE.IcosahedronGeometry(0.21, 1), color: m.skinHex, pos: [0, 2.84, 0], keepNormals: true },
  ];
  const metal = [
    ...horse.metal,
    { geo: new THREE.BoxGeometry(1.02, 0.46, 0.25), color: m.trimHex, pos: [0, 1.48, 1.16 * (s / 1.24)] },
    { geo: new THREE.CylinderGeometry(0.39, 0.4, 0.18, 8), color: m.trimHex, pos: [0, 1.9, -0.04], scale: [1.08, 1, 0.76] },
    { geo: new THREE.SphereGeometry(0.23, 7, 6), color: m.armorHex, pos: [-0.45, 2.52, -0.04], keepNormals: true },
    { geo: new THREE.SphereGeometry(0.23, 7, 6), color: m.armorHex, pos: [0.45, 2.52, -0.04], keepNormals: true },
  ];

  // Eyepatch accent (夏侯惇)
  if (m.eyepatch) {
    matte.push(
      { geo: new THREE.BoxGeometry(0.14, 0.08, 0.12), color: 0x161414, pos: [-0.08, 2.87, 0.19] },
      { geo: new THREE.BoxGeometry(0.42, 0.04, 0.04), color: 0x161414, pos: [0, 2.88, 0.18], rot: [0, 0, 0.18] },
    );
  }

  // Distinct facial hair
  if (m.beard === 'longBlack') {
    matte.push({ geo: new THREE.ConeGeometry(0.15, 0.72, 5), color: 0x1b1918, pos: [0, 2.38, 0.24], rot: [3.08, 0, 0] });
  } else if (m.beard === 'longWhite') {
    matte.push({ geo: new THREE.ConeGeometry(0.15, 0.68, 5), color: 0xedeae4, pos: [0, 2.42, 0.24], rot: [3.08, 0, 0] });
  } else if (m.beard === 'shortWhite') {
    matte.push({ geo: new THREE.ConeGeometry(0.1, 0.34, 5), color: 0xf4f0e8, pos: [0, 2.58, 0.22], rot: [3.08, 0, 0] });
  } else if (m.beard === 'shortBlack' || m.beard === 'neat') {
    matte.push({ geo: new THREE.ConeGeometry(0.095, 0.34, 5), color: 0x211d1a, pos: [0, 2.58, 0.22], rot: [3.08, 0, 0] });
  } else if (m.beard === 'bristling') {
    matte.push({ geo: new THREE.BoxGeometry(0.36, 0.4, 0.18), color: 0x1a1716, pos: [0, 2.54, 0.21], rot: [-0.14, 0, 0] });
  }

  // Distinct Headwear silhouettes
  switch (m.headwear) {
    case 'plumeHelm':
      metal.push(
        { geo: new THREE.SphereGeometry(0.23, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.64), color: 0xe6eff7, pos: [0, 2.94, 0], keepNormals: true },
        { geo: new THREE.CylinderGeometry(0.05, 0.06, 0.28, 6), color: m.trimHex, pos: [0, 3.22, 0] },
      );
      matte.push(
        { geo: new THREE.ConeGeometry(0.12, 0.62, 6), color: 0x3b8bc4, pos: [0, 3.36, -0.22], rot: [-0.75, 0, 0] },
        { geo: new THREE.ConeGeometry(0.09, 0.48, 5), color: 0xf0f6ff, pos: [0, 3.45, -0.1], rot: [-0.45, 0, 0] },
      );
      break;
    case 'whitePlumeHelm':
      metal.push({ geo: new THREE.SphereGeometry(0.23, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.64), color: 0xc8d2d0, pos: [0, 2.94, 0], keepNormals: true });
      matte.push(
        { geo: new THREE.ConeGeometry(0.14, 0.66, 6), color: 0xfafcf8, pos: [0, 3.36, -0.16], rot: [-0.55, 0, 0] },
        { geo: new THREE.ConeGeometry(0.09, 0.44, 5), color: 0x2f7d5c, pos: [0, 3.28, -0.08], rot: [-0.35, 0, 0] },
      );
      break;
    case 'wolfHelm':
      metal.push(
        { geo: new THREE.SphereGeometry(0.24, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.66), color: 0x362a2e, pos: [0, 2.94, 0], keepNormals: true },
        { geo: new THREE.ConeGeometry(0.08, 0.56, 4), color: m.trimHex, pos: [-0.26, 3.22, 0.04], rot: [0, 0, 0.62] },
        { geo: new THREE.ConeGeometry(0.08, 0.56, 4), color: m.trimHex, pos: [0.26, 3.22, 0.04], rot: [0, 0, -0.62] },
      );
      matte.push({ geo: new THREE.ConeGeometry(0.1, 0.52, 5), color: 0xa62626, pos: [0, 3.32, -0.16], rot: [-0.62, 0, 0] });
      break;
    case 'scholarCrown':
      matte.push(
        { geo: new THREE.CylinderGeometry(0.2, 0.25, 0.42, 7), color: 0x224163, pos: [0, 3.16, 0] },
        { geo: new THREE.BoxGeometry(0.06, 0.56, 0.08), color: 0xdcc488, pos: [0, 3.04, -0.26], rot: [0.35, 0, 0] },
      );
      metal.push({ geo: new THREE.CylinderGeometry(0.22, 0.22, 0.09, 7), color: m.trimHex, pos: [0, 3.06, 0] });
      break;
    case 'confucianHat':
      matte.push(
        { geo: new THREE.BoxGeometry(0.42, 0.34, 0.4), color: 0x356155, pos: [0, 3.14, 0] },
        { geo: new THREE.BoxGeometry(0.48, 0.07, 0.46), color: m.trimHex, pos: [0, 3.0, 0] },
      );
      break;
    case 'officialCap':
      matte.push({ geo: new THREE.CylinderGeometry(0.24, 0.26, 0.34, 8), color: 0x2c241d, pos: [0, 3.12, 0] });
      metal.push(
        { geo: new THREE.BoxGeometry(0.68, 0.08, 0.14), color: m.trimHex, pos: [0, 3.14, 0] },
        { geo: new THREE.BoxGeometry(0.18, 0.18, 0.18), color: 0xffe48c, pos: [0, 3.34, 0.02] },
      );
      break;
    case 'coronet':
      metal.push(
        { geo: new THREE.CylinderGeometry(0.2, 0.24, 0.26, 7), color: m.trimHex, pos: [0, 3.1, 0] },
        { geo: new THREE.BoxGeometry(0.06, 0.38, 0.06), color: 0xf5d678, pos: [0, 3.26, -0.02] },
      );
      matte.push({ geo: new THREE.ConeGeometry(0.08, 0.36, 5), color: 0xc2462b, pos: [0, 3.28, -0.18], rot: [-0.7, 0, 0] });
      break;
    case 'whiteBrows':
      matte.push(
        { geo: new THREE.CylinderGeometry(0.2, 0.24, 0.38, 7), color: 0x4d6b7a, pos: [0, 3.14, 0] },
        // Signature white eyebrows (白眉)!
        { geo: new THREE.BoxGeometry(0.14, 0.055, 0.08), color: 0xffffff, pos: [-0.08, 2.91, 0.2], rot: [0, 0, 0.18] },
        { geo: new THREE.BoxGeometry(0.14, 0.055, 0.08), color: 0xffffff, pos: [0.08, 2.91, 0.2], rot: [0, 0, -0.18] },
      );
      metal.push({ geo: new THREE.CylinderGeometry(0.22, 0.22, 0.08, 7), color: m.trimHex, pos: [0, 3.04, 0] });
      break;
    case 'eyepatch':
      metal.push(
        { geo: new THREE.SphereGeometry(0.23, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.64), color: 0x3b444f, pos: [0, 2.94, 0], keepNormals: true },
        { geo: new THREE.ConeGeometry(0.075, 0.44, 4), color: 0x9eb8d9, pos: [0, 3.26, -0.06], rot: [-0.38, 0, 0] },
      );
      break;
    case 'hornedGoldHelm':
      metal.push(
        { geo: new THREE.SphereGeometry(0.24, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.66), color: 0xd9a838, pos: [0, 2.94, 0], keepNormals: true },
        { geo: new THREE.ConeGeometry(0.085, 0.58, 4), color: 0xffe48c, pos: [-0.26, 3.22, 0.04], rot: [0, 0, 0.55] },
        { geo: new THREE.ConeGeometry(0.085, 0.58, 4), color: 0xffe48c, pos: [0.26, 3.22, 0.04], rot: [0, 0, -0.55] },
      );
      matte.push({ geo: new THREE.ConeGeometry(0.095, 0.44, 5), color: 0x9e2422, pos: [0, 3.3, -0.14], rot: [-0.55, 0, 0] });
      break;
    case 'redTurban':
      matte.push(
        { geo: new THREE.CylinderGeometry(0.225, 0.235, 0.14, 8), color: 0xc92c24, pos: [0, 2.97, 0] },
        { geo: new THREE.BoxGeometry(0.14, 0.62, 0.06), color: 0xd6362c, pos: [-0.08, 2.86, -0.34], rot: [0.68, 0.1, 0.12] },
        { geo: new THREE.BoxGeometry(0.12, 0.56, 0.06), color: 0xc22a20, pos: [0.09, 2.88, -0.34], rot: [0.68, -0.1, -0.1] },
      );
      break;
    case 'veteranHelm':
      metal.push(
        { geo: new THREE.SphereGeometry(0.235, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.64), color: 0x5c808f, pos: [0, 2.94, 0], keepNormals: true },
        { geo: new THREE.CylinderGeometry(0.24, 0.25, 0.08, 8), color: m.trimHex, pos: [0, 2.96, 0] },
      );
      matte.push({ geo: new THREE.ConeGeometry(0.1, 0.46, 5), color: 0xf4eee0, pos: [0, 3.3, -0.15], rot: [-0.6, 0, 0] });
      break;
    default:
      metal.push({ geo: new THREE.CylinderGeometry(0.23, 0.26, 0.26, 7), color: m.trimHex, pos: [0, 3.1, 0] });
  }

  // Distinct Weapon silhouettes
  switch (m.weapon) {
    case 'dragonLance':
      matte.push(
        { geo: new THREE.CylinderGeometry(0.044, 0.056, 4.45, 6), color: 0xc8d8e6, pos: [-0.62, 2.34, 1.0], rot: [1.14, 0, -0.03] },
        { geo: new THREE.ConeGeometry(0.11, 0.34, 5), color: 0x3b8bc4, pos: [-0.66, 2.82, 2.68], rot: [2.75, 0, 0] },
      );
      metal.push({ geo: new THREE.ConeGeometry(0.13, 0.92, 4), color: 0xf0f8ff, pos: [-0.68, 3.04, 3.34], rot: [1.14, 0, -0.03] });
      break;
    case 'heavySaber':
      matte.push({ geo: new THREE.CylinderGeometry(0.05, 0.06, 2.9, 6), color: 0x36241d, pos: [-0.62, 2.26, 0.72], rot: [0.96, 0, -0.04] });
      metal.push(
        { geo: new THREE.BoxGeometry(0.11, 1.38, 0.44), color: 0xd0d8de, pos: [-0.65, 2.98, 2.02], rot: [0.96, 0, -0.04] },
        { geo: new THREE.BoxGeometry(0.16, 0.26, 0.32), color: m.trimHex, pos: [-0.63, 2.48, 1.34], rot: [0.96, 0, -0.04] },
      );
      break;
    case 'shieldSpear':
      matte.push({ geo: new THREE.CylinderGeometry(0.046, 0.055, 4.15, 6), color: 0x5c422c, pos: [-0.6, 2.32, 0.94], rot: [1.1, 0, -0.03] });
      metal.push(
        { geo: new THREE.ConeGeometry(0.12, 0.78, 4), color: 0xf2f7f5, pos: [-0.64, 2.96, 2.92], rot: [1.1, 0, -0.03] },
        { geo: new THREE.CylinderGeometry(0.62, 0.56, 0.12, 8), color: 0x2a6e54, pos: [0.58, 2.18, 0.36], rot: [0.1, 0.25, Math.PI / 2] },
        { geo: new THREE.CylinderGeometry(0.24, 0.28, 0.14, 8), color: m.trimHex, pos: [0.62, 2.18, 0.38], rot: [0.1, 0.25, Math.PI / 2] },
      );
      break;
    case 'swordFan':
      // Feather fan (right hand) + scholar sword (left hip)
      matte.push(
        { geo: new THREE.ConeGeometry(0.38, 0.72, 6), color: 0xf8fbff, pos: [0.56, 2.52, 0.58], rot: [0.52, 0.12, -0.18], scale: [1.0, 1.0, 0.22] },
        { geo: new THREE.CylinderGeometry(0.03, 0.035, 0.72, 5), color: 0x3b2d22, pos: [0.52, 2.15, 0.34], rot: [0.52, 0, -0.18] },
      );
      metal.push(
        { geo: new THREE.BoxGeometry(0.08, 1.48, 0.13), color: 0xe6eff5, pos: [-0.54, 2.48, 0.52], rot: [0.92, -0.16, 0] },
        { geo: new THREE.BoxGeometry(0.22, 0.09, 0.22), color: m.trimHex, pos: [-0.54, 2.08, 0.0], rot: [0.92, -0.16, 0] },
      );
      break;
    case 'scrollFan':
      matte.push(
        { geo: new THREE.CylinderGeometry(0.08, 0.08, 0.72, 6), color: 0xe8d08e, pos: [-0.5, 2.38, 0.44], rot: [0.7, 0, 0] },
        { geo: new THREE.ConeGeometry(0.34, 0.64, 6), color: 0xebd088, pos: [0.54, 2.48, 0.52], rot: [0.55, 0.1, -0.15], scale: [1, 1, 0.22] },
      );
      break;
    case 'jadeTablet':
      metal.push(
        { geo: new THREE.BoxGeometry(0.14, 0.92, 0.28), color: 0x9ef0d2, pos: [0.52, 2.48, 0.56], rot: [0.22, 0, -0.12] },
        { geo: new THREE.BoxGeometry(0.18, 0.12, 0.32), color: m.trimHex, pos: [0.52, 2.08, 0.48] },
      );
      break;
    case 'ringFan':
      matte.push(
        { geo: new THREE.ConeGeometry(0.36, 0.68, 6), color: 0xf4a259, pos: [0.55, 2.5, 0.54], rot: [0.5, 0.12, -0.16], scale: [1, 1, 0.22] },
        { geo: new THREE.CylinderGeometry(0.035, 0.04, 1.55, 5), color: 0x7a4224, pos: [-0.52, 2.44, 0.46], rot: [0.75, 0, 0] },
      );
      metal.push({ geo: new THREE.ConeGeometry(0.1, 0.28, 4), color: 0xffe48c, pos: [-0.52, 2.98, 1.0], rot: [0.75, 0, 0] });
      break;
    case 'whiteFan':
      matte.push(
        { geo: new THREE.ConeGeometry(0.46, 0.88, 7), color: 0xffffff, pos: [0.56, 2.58, 0.56], rot: [0.46, 0.14, -0.16], scale: [1, 1, 0.22] },
        { geo: new THREE.CylinderGeometry(0.03, 0.035, 0.72, 5), color: 0xd9b86c, pos: [0.52, 2.12, 0.32], rot: [0.46, 0, -0.16] },
      );
      break;
    case 'wolfSpear':
      matte.push({ geo: new THREE.CylinderGeometry(0.052, 0.064, 4.35, 6), color: 0x2c282a, pos: [-0.66, 2.38, 0.98], rot: [1.06, 0, -0.04] });
      metal.push(
        { geo: new THREE.BoxGeometry(0.16, 0.34, 0.32), color: 0xbecad6, pos: [-0.69, 2.94, 2.45], rot: [1.06, 0, -0.04] },
        { geo: new THREE.ConeGeometry(0.14, 0.88, 4), color: 0xe6eff5, pos: [-0.71, 3.24, 3.12], rot: [1.06, 0, -0.04] },
      );
      break;
    case 'goldBlade':
      matte.push({ geo: new THREE.CylinderGeometry(0.052, 0.062, 4.05, 6), color: 0x42301f, pos: [-0.66, 2.34, 0.96], rot: [1.02, 0, -0.04] });
      metal.push(
        { geo: new THREE.BoxGeometry(0.1, 1.32, 0.48), color: 0xf7d87c, pos: [-0.7, 3.18, 2.66], rot: [1.02, 0, -0.04] },
        { geo: new THREE.ConeGeometry(0.2, 0.62, 4), color: 0xfff3c4, pos: [-0.72, 3.6, 3.28], rot: [1.02, 0, -0.04] },
      );
      break;
    case 'gudingBlade':
      metal.push(
        { geo: new THREE.BoxGeometry(0.09, 1.62, 0.24), color: 0xe8eff2, pos: [-0.58, 2.62, 0.72], rot: [0.88, -0.14, 0] },
        { geo: new THREE.BoxGeometry(0.26, 0.14, 0.28), color: m.trimHex, pos: [-0.58, 2.14, 0.1], rot: [0.88, -0.14, 0] },
      );
      break;
    case 'greatBow':
      // Oversized gilded Han composite warbow + quiver
      matte.push(
        { geo: new THREE.BoxGeometry(0.09, 0.96, 0.11), color: 0x5c361d, pos: [0.56, 2.34, 0.62], rot: [0.1, 0, 0] },
        { geo: new THREE.CylinderGeometry(0.16, 0.12, 0.88, 6), color: 0x6b472a, pos: [0.24, 2.38, -0.44], rot: [0.22, 0, -0.25] },
      );
      metal.push(
        { geo: new THREE.CylinderGeometry(0.045, 0.055, 0.86, 6), color: m.trimHex, pos: [0.56, 3.06, 0.44], rot: [-0.62, 0, 0] },
        { geo: new THREE.CylinderGeometry(0.045, 0.055, 0.86, 6), color: m.trimHex, pos: [0.56, 1.62, 0.44], rot: [0.62, 0, 0] },
        { geo: new THREE.BoxGeometry(0.03, 1.85, 0.03), color: 0xfff3d1, pos: [0.56, 2.34, 0.14] },
      );
      break;
    default:
      metal.push({ geo: new THREE.BoxGeometry(0.09, 1.45, 0.14), color: 0xeaf0f5, pos: [-0.56, 2.58, 0.6], rot: [0.95, 0, 0] });
  }

  return { matteGeo: mergeColoredParts(matte), metalGeo: mergeColoredParts(metal) };
}

const miniOfficerGeoCache = new Map();
export function createMiniOfficerGeometry(officerKey) {
  if (miniOfficerGeoCache.has(officerKey)) return miniOfficerGeoCache.get(officerKey);
  const parts = createOfficerParts(officerKey);
  const merged = mergeTwoColoredGeometries(parts.matteGeo, parts.metalGeo);
  miniOfficerGeoCache.set(officerKey, merged);
  return merged;
}

export function createFireOrbGeometry() {
  return mergeColoredParts([
    // Stone base ring
    { geo: new THREE.CylinderGeometry(0.95, 1.12, 0.26, 8), color: COLORS.stone, pos: [0, 0.13, 0] },
    // Crimson lacquered oil cask / San11 fire orb barrel
    { geo: new THREE.CylinderGeometry(0.78, 0.72, 1.24, 8), color: 0xb83024, pos: [0, 0.88, 0] },
    { geo: new THREE.SphereGeometry(0.72, 8, 6), color: 0xc93a28, pos: [0, 1.38, 0], scale: [1, 0.72, 1], keepNormals: true },
    // Iron hoop bands
    { geo: new THREE.CylinderGeometry(0.81, 0.81, 0.12, 8), color: 0x262220, pos: [0, 0.56, 0] },
    { geo: new THREE.CylinderGeometry(0.82, 0.82, 0.12, 8), color: 0x262220, pos: [0, 1.16, 0] },
    // Stacked firewood sticks & glowing amber fuse top
    { geo: new THREE.ConeGeometry(0.24, 0.65, 5), color: 0xffa638, pos: [0, 1.98, 0] },
  ]);
}

export function createArrowGeometry() {
  return mergeColoredParts([
    { geo: new THREE.BoxGeometry(0.06, 0.06, 1.56), color: 0xb08048, pos: [0, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 0.34, 4), color: 0xe6edf4, pos: [0, 0, 0.9], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.BoxGeometry(0.3, 0.045, 0.36), color: 0xfff5d6, pos: [0, 0, -0.68] },
  ]);
}

export function createBannerTexture(char, bgHex, borderHex, textHex = '#fff2d0') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 320);

  const grad = ctx.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, 'rgba(255, 240, 200, 0.16)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(18, 12, 8, 0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 320);

  ctx.fillStyle = 'rgba(255, 245, 220, 0.04)';
  for (let y = 0; y < 320; y += 8) ctx.fillRect(0, y, 256, 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
  for (let y = 4; y < 320; y += 8) ctx.fillRect(0, y, 256, 2);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 18;
  ctx.strokeRect(16, 16, 224, 288);
  ctx.lineWidth = 4;
  ctx.strokeRect(38, 38, 180, 244);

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
  const geo = new THREE.PlaneGeometry(width, height, 8, 2);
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
      arr[i * 3 + 2] = baseZ[i] + Math.sin(time * 5.2 - u * 4.5 + phase) * 0.32 * u;
    }
    pos.needsUpdate = true;
  }
}

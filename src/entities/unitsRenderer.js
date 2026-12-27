import * as THREE from 'three';
import { COLORS, FORMATIONS, OFFICERS } from '../data/index.js';
import {
  createInfantryGeometry,
  createArcherGeometry,
  createCavalryGeometry,
  createOfficerParts,
  createFireOrbGeometry,
  createArrowGeometry,
  createFlutteringFlag,
  createContactShadowTexture,
} from './geometry.js';
import { createArmorBumpTexture } from '../engine/textures.js';
import { getTerrainHeight } from '../engine/terrain.js';

const WHITE = new THREE.Color(0xffffff);
const FLASH_ALLY = new THREE.Color(0xffd280);
const FLASH_ENEMY = new THREE.Color(0xff8e75);
const HEAL_TINT = new THREE.Color(0x9dffcf);
const STUN_TINT = new THREE.Color(0xeadb70);
const CONFUSE_TINT = new THREE.Color(0x9a88ff);
const DISCORD_TINT = new THREE.Color(0xf06292);
const SHIELD_TINT = new THREE.Color(0x88e5ff);
const BURN_TINT = new THREE.Color(0xff9955);
const FIRE_ARROW_COLOR = new THREE.Color(2.0, 0.85, 0.25);

const MAX_ARROWS = 160;
const MAX_PARTICLES_LIMIT = 260;
const MAX_SHADOWS = 160;
const MAX_FIRE_ORBS = 4;
const MAX_FIRE_ZONES = 4;
const FLAMES_PER_ZONE = 12;
const MAX_FIRE_FLAMES = MAX_FIRE_ZONES * FLAMES_PER_ZONE;

function makeUnitPool(geo, maxCount, armorBump) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: armorBump,
    bumpScale: 0.07,
    roughness: 0.48,
    metalness: 0.28,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  for (let i = 0; i < maxCount; i++) {
    mesh.setColorAt(i, WHITE);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

function makeDualHeroGroup(parts, char, bgHex, borderHex, flagsOut, armorBump) {
  const g = new THREE.Group();

  const matteMesh = new THREE.Mesh(
    parts.matteGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: armorBump,
      bumpScale: 0.05,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  matteMesh.castShadow = true;
  g.add(matteMesh);

  const metalMesh = new THREE.Mesh(
    parts.metalGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: armorBump,
      bumpScale: 0.04,
      roughness: 0.24,
      metalness: 0.78,
    }),
  );
  metalMesh.castShadow = true;
  g.add(metalMesh);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.065, 3.65, 6),
    new THREE.MeshStandardMaterial({ color: COLORS.wood, roughness: 0.85, metalness: 0.05 }),
  );
  pole.position.set(0.35, 3.22, -0.58);
  g.add(pole);

  const flag = createFlutteringFlag(char, bgHex, borderHex, 1.28, 1.54);
  flag.mesh.position.set(0.35, 4.28, -0.58);
  flag.mesh.rotation.y = Math.PI * 0.5;
  g.add(flag.mesh);
  flagsOut.push(flag);
  return g;
}

export function createUnitsRenderer(scene, flagsOut) {
  const group = new THREE.Group();
  scene.add(group);

  const armorBump = createArmorBumpTexture();
  let maxParticles = MAX_PARTICLES_LIMIT;

  // Sized safely to hold Stage 2 + Mi Zhu infantry bonus + Ambush spawn troops
  const pools = {
    allyInfantry: makeUnitPool(createInfantryGeometry(true), 44, armorBump),
    allyArcher: makeUnitPool(createArcherGeometry(true), 20, armorBump),
    allyCavalry: makeUnitPool(createCavalryGeometry(true), 16, armorBump),
    enemyInfantry: makeUnitPool(createInfantryGeometry(false), 42, armorBump),
    enemyArcher: makeUnitPool(createArcherGeometry(false), 24, armorBump),
    enemyCavalry: makeUnitPool(createCavalryGeometry(false), 18, armorBump),
  };
  Object.values(pools).forEach((m) => group.add(m));

  // Lazy cache of bespoke dual-material officer models (17 named heroes)
  const heroGroups = new Map();
  function getOrCreateHeroGroup(slotKey, officerKey) {
    if (heroGroups.has(slotKey)) return heroGroups.get(slotKey);
    const info = OFFICERS[officerKey] || OFFICERS.liuBei;
    const m = info.model || { bannerBg: '#1b825c', bannerBorder: '#e5ba5c' };
    const hg = makeDualHeroGroup(
      createOfficerParts(officerKey),
      info.char,
      m.bannerBg,
      m.bannerBorder,
      flagsOut,
      armorBump,
    );
    hg.visible = false;
    group.add(hg);
    heroGroups.set(slotKey, hg);
    return hg;
  }
  // Pre-warm starting heroes so title frame renders instantly
  getOrCreateHeroGroup('ally:army:liuBei', 'liuBei');
  getOrCreateHeroGroup('enemy:gateGuard:huaXiong', 'huaXiong');

  // San11 Battlefield Fire Orbs (火球陷阱, 1 InstancedMesh)
  const fireOrbMesh = new THREE.InstancedMesh(
    createFireOrbGeometry(),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.25,
    }),
    MAX_FIRE_ORBS,
  );
  fireOrbMesh.frustumCulled = false;
  fireOrbMesh.castShadow = true;
  for (let i = 0; i < MAX_FIRE_ORBS; i++) fireOrbMesh.setColorAt(i, WHITE);
  if (fireOrbMesh.instanceColor) fireOrbMesh.instanceColor.needsUpdate = true;
  group.add(fireOrbMesh);

  // 3D Burning Fire Zone HDR flames (1 InstancedMesh, triggers selective Bloom!)
  const fireFlameMesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.68, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    MAX_FIRE_FLAMES,
  );
  fireFlameMesh.frustumCulled = false;
  for (let i = 0; i < MAX_FIRE_FLAMES; i++) fireFlameMesh.setColorAt(i, WHITE);
  if (fireFlameMesh.instanceColor) fireFlameMesh.instanceColor.needsUpdate = true;
  group.add(fireFlameMesh);

  // Reusable ground scorching rings for active FireZones
  const fireZoneDiscs = [];
  for (let i = 0; i < MAX_FIRE_ZONES; i++) {
    const discMat = new THREE.MeshBasicMaterial({
      color: 0xd84614,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 28), discMat);
    disc.rotation.x = -Math.PI / 2;
    disc.visible = false;
    group.add(disc);
    fireZoneDiscs.push({ mesh: disc, mat: discMat });
  }

  // Soft ground contact blob shadows
  const shadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_SHADOWS);
  shadowMesh.frustumCulled = false;
  group.add(shadowMesh);

  // Flying arrows InstancedMesh (supports normal & glowing fire arrows)
  const arrowMesh = new THREE.InstancedMesh(
    createArrowGeometry(),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.35,
    }),
    MAX_ARROWS,
  );
  arrowMesh.frustumCulled = false;
  for (let i = 0; i < MAX_ARROWS; i++) arrowMesh.setColorAt(i, WHITE);
  if (arrowMesh.instanceColor) arrowMesh.instanceColor.needsUpdate = true;
  group.add(arrowMesh);

  // Particles InstancedMesh
  const particleMesh = new THREE.InstancedMesh(
    new THREE.TetrahedronGeometry(0.36, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    MAX_PARTICLES_LIMIT,
  );
  particleMesh.frustumCulled = false;
  for (let i = 0; i < MAX_PARTICLES_LIMIT; i++) particleMesh.setColorAt(i, WHITE);
  if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
  group.add(particleMesh);

  // HDR hero weapon slash crescent arc FX (blooms vividly!)
  const slashMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x9efce0).multiplyScalar(1.6),
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const slashArc = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 3.6, 18, 1, -0.95, 1.9),
    slashMat,
  );
  slashArc.rotation.x = -Math.PI / 2;
  group.add(slashArc);

  let slashTimer = 0;
  let slashDuration = 0.34;
  let slashScaleBase = 1.0;

  // Ground Tactical Indicators
  const heroRingMat = new THREE.MeshBasicMaterial({
    color: COLORS.allyGold,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const heroRing = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.92, 32), heroRingMat);
  heroRing.rotation.x = -Math.PI / 2;
  group.add(heroRing);

  const headingArrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 0.9, 3),
    new THREE.MeshBasicMaterial({ color: COLORS.allyGold, transparent: true, opacity: 0.88 }),
  );
  headingArrow.rotation.x = Math.PI / 2;
  group.add(headingArrow);

  const formPulseMat = new THREE.MeshBasicMaterial({
    color: COLORS.allyJadeLight,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const formPulseRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.25, 36), formPulseMat);
  formPulseRing.rotation.x = -Math.PI / 2;
  group.add(formPulseRing);

  const skillRingMat = new THREE.MeshBasicMaterial({
    color: COLORS.enemyCrimsonLight,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const skillRing = new THREE.Mesh(new THREE.RingGeometry(2.2, 3.0, 40), skillRingMat);
  skillRing.rotation.x = -Math.PI / 2;
  group.add(skillRing);

  const focusReticleMat = new THREE.MeshBasicMaterial({
    color: 0xf4a846,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const focusReticle = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.85, 24), focusReticleMat);
  focusReticle.rotation.x = -Math.PI / 2;
  group.add(focusReticle);

  const dummy = new THREE.Object3D();
  const arrowLook = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  function syncHeroMesh(heroGroup, unit, time, bobAmp) {
    if (unit && unit.alive) {
      const hy = getTerrainHeight(unit.x, unit.z);
      const bob = unit.speedNow > 0.4 ? Math.abs(Math.sin(unit.animPhase)) * bobAmp : Math.sin(time * 2.2 + unit.id) * 0.04;
      const shakeX = unit.stunTimer > 0 || unit.confuseTimer > 0 ? Math.sin(time * 36 + unit.id) * 0.14 : 0;
      const swayYaw = unit.confuseTimer > 0 ? Math.sin(time * 6 + unit.id) * 0.45 : 0;
      heroGroup.visible = true;
      heroGroup.position.set(unit.x + shakeX, hy + bob, unit.z);
      heroGroup.rotation.set(unit.attackLunge * 0.22, unit.yaw + swayYaw, 0);
    } else {
      heroGroup.visible = false;
    }
  }

  return {
    group,
    setMaxParticles(n) {
      maxParticles = Math.max(20, Math.min(MAX_PARTICLES_LIMIT, n));
    },
    triggerSlash({ x, z, yaw, color = 0x9efce0, scale = 1.0 }) {
      slashArc.position.set(x, getTerrainHeight(x, z) + 1.48, z);
      slashArc.rotation.set(-Math.PI / 2, 0, -yaw + Math.PI * 0.5);
      slashMat.color.setHex(color).multiplyScalar(1.55);
      slashScaleBase = scale;
      slashDuration = 0.34;
      slashTimer = slashDuration;
    },
    sync(sim, time, dt = 0.016) {
      const formColor = FORMATIONS[sim.formation].hex;
      const counters = {
        allyInfantry: 0,
        allyArcher: 0,
        allyCavalry: 0,
        enemyInfantry: 0,
        enemyArcher: 0,
        enemyCavalry: 0,
      };
      let shadowIdx = 0;

      for (let i = 0; i < sim.units.length; i++) {
        const u = sim.units[i];
        if (!u.alive) continue;

        if (!u.elevOffset && shadowIdx < MAX_SHADOWS) {
          const s = u.isHero ? 1.88 : u.type === 'Cavalry' ? 1.48 : 0.94;
          dummy.position.set(u.x, getTerrainHeight(u.x, u.z) + 0.06, u.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(s, 1, s * (u.type === 'Cavalry' || u.isHero ? 1.25 : 1.0));
          dummy.updateMatrix();
          shadowMesh.setMatrixAt(shadowIdx++, dummy.matrix);
        }

        if (u.isHero) continue;

        const key = (u.team === 'ally' ? 'ally' : 'enemy') + u.type;
        const idx = counters[key];
        const mesh = pools[key];
        if (!mesh || idx >= mesh.instanceMatrix.count) continue;
        counters[key] = idx + 1;

        const isMoving = u.speedNow > 0.4;
        const bob = isMoving ? Math.abs(Math.sin(u.animPhase)) * (u.type === 'Cavalry' ? 0.28 : 0.18) : Math.sin(time * 2.2 + u.id) * 0.03;
        const pitchTilt = u.attackLunge > 0 ? u.attackLunge * 0.24 : isMoving ? (u.type === 'Cavalry' ? 0.08 : 0.05) : 0;
        const dizzy = u.stunTimer > 0 || u.confuseTimer > 0;
        const wobble = dizzy ? Math.sin(time * 32 + u.id) * 0.13 : 0;
        const y = getTerrainHeight(u.x, u.z) + (u.elevOffset || 0) + bob;

        dummy.position.set(u.x + wobble, y, u.z);
        dummy.rotation.set(
          pitchTilt,
          u.yaw + (u.confuseTimer > 0 ? Math.sin(time * 7 + u.id) * 0.55 : 0),
          isMoving ? Math.sin(u.animPhase) * 0.05 : dizzy ? Math.sin(time * 24 + u.id) * 0.14 : 0,
        );
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);

        if (u.hitFlash > 0) {
          mesh.setColorAt(idx, u.team === 'ally' ? FLASH_ALLY : FLASH_ENEMY);
        } else if (u.discordTimer > 0) {
          mesh.setColorAt(idx, DISCORD_TINT);
        } else if (u.confuseTimer > 0) {
          mesh.setColorAt(idx, CONFUSE_TINT);
        } else if (u.stunTimer > 0) {
          mesh.setColorAt(idx, STUN_TINT);
        } else if (u.burnTimer > 0) {
          mesh.setColorAt(idx, BURN_TINT);
        } else if (u.team === 'ally' && (u.shieldTimer > 0 || sim.allyShieldTimer > 0)) {
          mesh.setColorAt(idx, SHIELD_TINT);
        } else if (u.team === 'ally' && sim.rallyTimer > 0) {
          mesh.setColorAt(idx, HEAL_TINT);
        } else {
          mesh.setColorAt(idx, WHITE);
        }
      }

      shadowMesh.count = shadowIdx;
      for (let i = shadowIdx; i < MAX_SHADOWS; i++) shadowMesh.setMatrixAt(i, zeroMat);
      shadowMesh.instanceMatrix.needsUpdate = true;

      Object.entries(pools).forEach(([key, mesh]) => {
        const used = counters[key];
        mesh.count = used;
        for (let i = used; i < mesh.instanceMatrix.count; i++) mesh.setMatrixAt(i, zeroMat);
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });

      heroGroups.forEach((hg) => {
        hg.visible = false;
      });
      const activeHeroes = [sim.allyHero, sim.companionA || sim.guanYu, sim.companionB || sim.zhangFei, sim.enemyHero];
      for (const hUnit of activeHeroes) {
        if (!hUnit || !hUnit.alive) continue;
        const hKey = hUnit.heroKey || (hUnit.team === 'ally' ? 'liuBei' : 'huaXiong');
        const slotKey = `${hUnit.team}:${hUnit.squad || 'army'}:${hKey}`;
        const hg = getOrCreateHeroGroup(slotKey, hKey);
        syncHeroMesh(hg, hUnit, time, hUnit.team === 'ally' ? 0.3 : 0.28);
      }

      // Sync battlefield Fire Orbs
      let orbIdx = 0;
      const orbs = sim.fireOrbs || [];
      for (let i = 0; i < orbs.length && orbIdx < MAX_FIRE_ORBS; i++) {
        const orb = orbs[i];
        if (!orb.alive) continue;
        const oy = getTerrainHeight(orb.x, orb.z);
        const pulse = 1.0 + Math.sin(time * 5.0 + i * 1.4) * 0.05;
        dummy.position.set(orb.x, oy, orb.z);
        dummy.rotation.set(0, time * 0.25 + i, 0);
        dummy.scale.set(pulse, pulse, pulse);
        dummy.updateMatrix();
        fireOrbMesh.setMatrixAt(orbIdx, dummy.matrix);
        tmpColor.setRGB(1.0 + Math.sin(time * 7 + i) * 0.14, 0.96, 0.92);
        fireOrbMesh.setColorAt(orbIdx, tmpColor);
        orbIdx++;
      }
      fireOrbMesh.count = orbIdx;
      for (let i = orbIdx; i < MAX_FIRE_ORBS; i++) fireOrbMesh.setMatrixAt(i, zeroMat);
      fireOrbMesh.instanceMatrix.needsUpdate = true;
      if (fireOrbMesh.instanceColor) fireOrbMesh.instanceColor.needsUpdate = true;

      // Sync active Fire Zones (3D HDR flames + additive ground ring)
      let flameIdx = 0;
      const zones = sim.fireZones || [];
      for (let zIdx = 0; zIdx < MAX_FIRE_ZONES; zIdx++) {
        const discObj = fireZoneDiscs[zIdx];
        if (zIdx < zones.length) {
          const fz = zones[zIdx];
          const fade = Math.min(1, fz.life / 1.2);
          const zy = getTerrainHeight(fz.x, fz.z);
          discObj.mesh.visible = true;
          discObj.mesh.position.set(fz.x, zy + 0.16, fz.z);
          discObj.mesh.scale.set(fz.radius, fz.radius, 1);
          discObj.mat.opacity = (0.24 + Math.sin(time * 8 + zIdx) * 0.06) * fade;

          for (let k = 0; k < FLAMES_PER_ZONE && flameIdx < MAX_FIRE_FLAMES; k++) {
            const ang = (k / FLAMES_PER_ZONE) * Math.PI * 2 + zIdx * 0.6;
            const rad = (k % 3 === 0 ? 0.24 : k % 3 === 1 ? 0.56 : 0.84) * fz.radius;
            const fx = fz.x + Math.cos(ang) * rad;
            const fzPos = fz.z + Math.sin(ang) * rad;
            const flick = 0.72 + Math.sin(time * 12 + flameIdx * 1.9) * 0.3;
            dummy.position.set(fx, getTerrainHeight(fx, fzPos) + 0.55 * flick * fade, fzPos);
            dummy.rotation.set(0, time * 2.5 + k, Math.sin(time * 10 + k) * 0.18);
            const sz = (k % 3 === 0 ? 1.15 : 0.85) * flick * fade;
            dummy.scale.set(sz * 0.85, sz * 1.6, sz * 0.85);
            dummy.updateMatrix();
            fireFlameMesh.setMatrixAt(flameIdx, dummy.matrix);
            if (k % 2 === 0) tmpColor.setRGB(2.05, 0.52, 0.06);
            else tmpColor.setRGB(2.3, 0.88, 0.12);
            fireFlameMesh.setColorAt(flameIdx, tmpColor);
            flameIdx++;
          }
        } else {
          discObj.mesh.visible = false;
        }
      }
      fireFlameMesh.count = flameIdx;
      for (let i = flameIdx; i < MAX_FIRE_FLAMES; i++) fireFlameMesh.setMatrixAt(i, zeroMat);
      fireFlameMesh.instanceMatrix.needsUpdate = true;
      if (fireFlameMesh.instanceColor) fireFlameMesh.instanceColor.needsUpdate = true;

      if (slashTimer > 0) {
        slashTimer = Math.max(0, slashTimer - dt);
        const p = 1.0 - slashTimer / slashDuration;
        const sc = slashScaleBase * (0.85 + p * 0.72);
        slashArc.scale.set(sc, sc, 1);
        slashMat.opacity = (1.0 - p) * 0.9;
      } else {
        slashMat.opacity = 0;
      }

      if (sim.allyHero && sim.allyHero.alive) {
        const h = sim.allyHero;
        const hy = getTerrainHeight(h.x, h.z);
        heroRing.visible = true;
        heroRing.position.set(h.x, hy + 0.14, h.z);
        heroRingMat.color.setHex(sim.chargeTimer > 0 ? 0xf27d3b : formColor);

        headingArrow.visible = true;
        headingArrow.position.set(
          h.x + Math.sin(h.yaw) * 2.25,
          hy + 0.22,
          h.z + Math.cos(h.yaw) * 2.25,
        );
        headingArrow.rotation.set(Math.PI / 2, 0, -h.yaw);
        headingArrow.material.color.setHex(sim.chargeTimer > 0 ? 0xf27d3b : COLORS.allyGold);

        if (sim.formationPulse > 0) {
          const p = 1.0 - sim.formationPulse / 0.7;
          const sc = 1.0 + p * 3.8;
          formPulseRing.position.set(h.x, hy + 0.18, h.z);
          formPulseRing.scale.set(sc, sc, 1);
          formPulseMat.color.setHex(formColor).multiplyScalar(1.35);
          formPulseMat.opacity = (1.0 - p) * 0.85;
        } else {
          formPulseMat.opacity = 0;
        }
      } else {
        heroRing.visible = false;
        headingArrow.visible = false;
      }

      if (sim.skillPulse > 0) {
        const p = 1.0 - sim.skillPulse / 0.85;
        const px = sim.skillPulsePos?.x ?? sim.allyHero?.x ?? 0;
        const pz = sim.skillPulsePos?.z ?? sim.allyHero?.z ?? 0;
        const py = getTerrainHeight(px, pz);
        const expand =
          sim.skillPulseType === 'zhangfei' || sim.skillPulseType === 'fire' || sim.skillPulseType === 'discord'
            ? 6.8
            : sim.skillPulseType === 'confuse' || sim.skillPulseType === 'ambush'
              ? 6.2
              : sim.skillPulseType === 'guanyu'
                ? 5.8
                : 5.2;
        const sc = 1.0 + p * expand;
        skillRing.position.set(px, py + 0.24, pz);
        skillRing.scale.set(sc, sc, 1);
        const ringColor =
          sim.skillPulseColor != null
            ? sim.skillPulseColor
            : sim.skillPulseType === 'rally'
              ? COLORS.allyJadeLight
              : sim.skillPulseType === 'guanyu'
                ? 0x4ef5b5
                : sim.skillPulseType === 'zhangfei' || sim.skillPulseType === 'tactic'
                  ? 0xf5b342
                  : sim.skillPulseType === 'fire'
                    ? 0xff5b24
                    : sim.skillPulseType === 'confuse'
                      ? 0x8b74ff
                      : sim.skillPulseType === 'discord'
                        ? 0xe04884
                        : sim.skillPulseType === 'ambush'
                          ? 0x44d9a6
                          : 0xf06d38;
        skillRingMat.color.setHex(ringColor).multiplyScalar(1.5);
        skillRingMat.opacity = (1.0 - p) * 0.9;
      } else {
        skillRingMat.opacity = 0;
      }

      if (sim.chargeTimer > 0 && sim.focusTarget) {
        const ft = sim.focusTarget;
        const fy = getTerrainHeight(ft.x, ft.z);
        focusReticle.position.set(ft.x, fy + 0.2, ft.z);
        const sc = 1.0 + Math.sin(time * 9) * 0.14;
        focusReticle.scale.set(sc, sc, 1);
        focusReticleMat.opacity = 0.82;
      } else {
        focusReticleMat.opacity = 0;
      }

      const arrowCount = Math.min(sim.arrows.length, MAX_ARROWS);
      arrowMesh.count = arrowCount;
      for (let i = 0; i < arrowCount; i++) {
        const a = sim.arrows[i];
        dummy.position.set(a.x, a.y, a.z);
        arrowLook.set(a.x + a.vx, a.y + a.vy, a.z + a.vz);
        dummy.lookAt(arrowLook);
        dummy.scale.set(a.isFire ? 1.25 : 1, a.isFire ? 1.25 : 1, a.isFire ? 1.2 : 1);
        dummy.updateMatrix();
        arrowMesh.setMatrixAt(i, dummy.matrix);
        arrowMesh.setColorAt(i, a.isFire ? FIRE_ARROW_COLOR : WHITE);
      }
      for (let i = arrowCount; i < MAX_ARROWS; i++) arrowMesh.setMatrixAt(i, zeroMat);
      arrowMesh.instanceMatrix.needsUpdate = true;
      if (arrowMesh.instanceColor) arrowMesh.instanceColor.needsUpdate = true;

      const partCount = Math.min(sim.particles.length, maxParticles);
      particleMesh.count = partCount;
      for (let i = 0; i < partCount; i++) {
        const p = sim.particles[i];
        const ratio = Math.max(0.01, p.life / p.maxLife);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(time * 3 + i, time * 2.2 + i, 0);
        const sc = p.size * ratio;
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        particleMesh.setMatrixAt(i, dummy.matrix);
        tmpColor.setHex(p.color);
        if (
          p.color === 0xffae3d ||
          p.color === 0xff7728 ||
          p.color === 0xff4b1f ||
          p.color === 0x4ef5b5 ||
          p.color === 0xf5b342 ||
          p.color === 0x9a88ff
        ) {
          tmpColor.multiplyScalar(1.45);
        }
        particleMesh.setColorAt(i, tmpColor);
      }
      for (let i = partCount; i < MAX_PARTICLES_LIMIT; i++) particleMesh.setMatrixAt(i, zeroMat);
      particleMesh.instanceMatrix.needsUpdate = true;
      if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
    },
  };
}

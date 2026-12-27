import { getWillMult, OFFICERS, WORLD } from '../data/index.js';
import { getTerrainHeight } from '../engine/terrain.js';

export function findNearestUnit(sim, x, z, targetTeam, maxDist = Infinity, preferredType = null) {
  let best = null;
  let bestD2 = maxDist * maxDist;
  let prefBest = null;
  let prefD2 = maxDist * maxDist;

  for (let i = 0; i < sim.units.length; i++) {
    const u = sim.units[i];
    if (!u.alive || u.team !== targetTeam) continue;
    const dx = u.x - x;
    const dz = u.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = u;
    }
    if (preferredType && u.type === preferredType && d2 < prefD2) {
      prefD2 = d2;
      prefBest = u;
    }
  }
  return prefBest || best;
}

export function updateEnemyAI(sim, dt) {
  const hero = sim.allyHero;
  if (!hero) return;

  const willMult = getWillMult(sim.enemyWill);
  const atkScale = willMult.atk;
  const spdScale = willMult.spd;

  // Trigger eastern Xiliang cavalry ambush when Liu Bei presses north or vanguard takes damage
  if (!sim.cavalryTriggered) {
    let vanguardHit = false;
    for (let i = 0; i < sim.units.length; i++) {
      const u = sim.units[i];
      if (u.team === 'enemy' && u.squad === 'vanguard' && u.hp < u.maxHp) {
        vanguardHit = true;
        break;
      }
    }
    if (hero.z < 20 || vanguardHit) {
      sim.cavalryTriggered = true;
      sim.emit('toast', { text: '西凉铁骑自东翼突袭！护住弓兵！', tone: 'warn' });
      sim.emit('horn', {});
    }
  }

  // Trigger gate sally (or northern army advance in field battles)
  if (!sim.gateAlerted && ((sim.battleTerrain === 'siege' && sim.gateHp < sim.gateMaxHp) || hero.z < -22)) {
    sim.gateAlerted = true;
    const bossName = sim.mapBattle?.bossName || (sim.stage?.bossKey === 'luBu' ? '吕布' : '华雄');
    sim.emit('toast', {
      text: sim.battleTerrain === 'siege' ? `${bossName}率城门守军迎击！` : `${bossName}率北阵亲兵迎击！`,
      tone: 'warn',
    });
  }

  for (let i = 0; i < sim.units.length; i++) {
    const u = sim.units[i];
    if (!u.alive || u.team !== 'enemy') continue;

    // Discord (内讧): enemy turns against nearest fellow enemy unit!
    if (u.discordTimer > 0 && !u.immobile) {
      let target = null;
      let bestD = 16;
      for (let j = 0; j < sim.units.length; j++) {
        const other = sim.units[j];
        if (other === u || !other.alive || other.team !== 'enemy' || other.immobile) continue;
        const d = Math.hypot(other.x - u.x, other.z - u.z);
        if (d < bestD) {
          bestD = d;
          target = other;
        }
      }
      if (target) {
        const dx = target.x - u.x;
        const dz = target.z - u.z;
        u.yaw = Math.atan2(dx, dz);
        if (u.type === 'Archer') {
          if (bestD <= u.range && u.atkTimer <= 0) {
            sim.fireArrow(u, target.x, target.z, u.atk * 0.9, false, 'ally');
            u.atkTimer = u.atkCd * 1.05;
            u.attackLunge = 0.55;
          } else if (bestD > u.range * 0.9) {
            sim.steerUnitToward(u, target.x, target.z, dt, 0.78);
          }
        } else if (bestD <= u.range) {
          if (u.atkTimer <= 0) {
            sim.performMeleeHit(u, target, u.atk * 0.92);
            u.atkTimer = u.atkCd * 1.05;
            u.attackLunge = 1.0;
          }
        } else {
          sim.steerUnitToward(u, target.x, target.z, dt, 0.92);
        }
      } else {
        u.speedNow *= 0.5;
      }
      continue;
    }

    // Stunned (Zhang Fei roar / square spiral) or Confused (扰乱 stratagem) enemies cannot act
    if (u.stunTimer > 0 || u.confuseTimer > 0) {
      u.speedNow *= 0.5;
      continue;
    }

    // Rampart & watchtower archers: stationary elevated volley fire
    if (u.squad === 'wallArchers') {
      const target = findNearestUnit(sim, u.x, u.z, 'ally', u.range, 'Archer');
      if (target) {
        const dx = target.x - u.x;
        const dz = target.z - u.z;
        u.yaw = Math.atan2(dx, dz);
        if (u.atkTimer <= 0) {
          if (!sim.wallArchersAlerted) {
            sim.wallArchersAlerted = true;
            sim.emit('toast', { text: '城楼箭雨压制！切方圆阵抵挡', tone: 'warn' });
          }
          sim.fireArrow(u, target.x, target.z, u.atk * atkScale, false);
          u.atkTimer = u.atkCd * (0.88 + Math.random() * 0.28);
          u.attackLunge = 0.55;
        }
      }
      u.speedNow = 0;
      continue;
    }

    let engageDist = 16;
    let holdHome = true;

    if (u.squad === 'vanguard') {
      engageDist = hero.z < 24 ? 46 : 16;
      holdHome = hero.z >= 24;
    } else if (u.squad === 'archers') {
      engageDist = 23;
      holdHome = true;
    } else if (u.squad === 'cavalry') {
      engageDist = sim.cavalryTriggered ? 68 : 14;
      holdHome = !sim.cavalryTriggered;
    } else if (u.squad === 'gateGuard') {
      engageDist = u.isHero && (u.heroKey === 'luBu' || u.heroKey === 'huangZhong') ? 34 : sim.gateAlerted ? 24 : 14;
      holdHome = true;
    } else if (u.squad === 'flagGuard') {
      engageDist = 19;
      holdHome = true;
    }

    // Bespoke enemy boss active skills when fighting at adequate morale
    if (u.isHero && sim.enemyWill >= 35) {
      u.specialCd = (u.specialCd ?? 5.5) - dt;
      if (u.specialCd <= 0) {
        const hk = u.heroKey;
        const bossInfo = OFFICERS[hk] || OFFICERS.huaXiong;
        if (hk === 'huangZhong') {
          const aim = findNearestUnit(sim, u.x, u.z, 'ally', 26);
          if (aim) {
            u.specialCd = 7.5;
            u.yaw = Math.atan2(aim.x - u.x, aim.z - u.z);
            for (let k = -1; k <= 1; k++) {
              sim.fireArrow(u, aim.x + k * 2.4, aim.z + (Math.random() - 0.5) * 1.6, u.atk * 1.25 * atkScale, true);
            }
            sim.emit('cutin', {
              officerId: hk,
              char: bossInfo.char,
              name: bossInfo.name,
              skill: bossInfo.activeSkill?.name || '百步穿杨',
              quote: bossInfo.critQuote,
              tone: 'enemy',
            });
          }
        } else {
          const closeAlly = findNearestUnit(sim, u.x, u.z, 'ally', 7.8);
          if (closeAlly) {
            u.specialCd = hk === 'luBu' ? 7.2 : 8.2;
            const radius = hk === 'luBu' ? 8.0 : 6.8;
            const mult = hk === 'luBu' ? 1.38 : 1.18;
            for (let j = 0; j < sim.units.length; j++) {
              const ally = sim.units[j];
              if (!ally.alive || ally.team !== 'ally') continue;
              if (Math.hypot(ally.x - u.x, ally.z - u.z) <= radius) {
                sim.applyDamage(ally, u.atk * mult * atkScale, false, 'Hero');
                if (hk === 'sunJian' && ally.alive) ally.burnTimer = 2.0;
              }
            }
            sim.changeWill('ally', hk === 'yanLiang' ? -9 : -6);
            const fxCol = bossInfo.activeSkill?.colorHex || 0xff5a3a;
            sim.spawnBurst(u.x, getTerrainHeight(u.x, u.z) + 1.6, u.z, 18, fxCol, 6.2);
            sim.emit('heroSlash', { x: u.x, z: u.z, yaw: u.yaw, color: fxCol, scale: 2.15 });
            sim.emit('cutin', {
              officerId: hk,
              char: bossInfo.char,
              name: bossInfo.name,
              skill: bossInfo.activeSkill?.name || bossInfo.skillName,
              quote: bossInfo.critQuote,
              tone: 'enemy',
            });
          }
        }
      }
    }

    // Xiliang cavalry hunts allied archers (骑克弓) when triggered
    const preferred = u.squad === 'cavalry' && sim.cavalryTriggered ? 'Archer' : null;
    const nearest = preferred
      ? findNearestUnit(sim, u.x, u.z, 'ally', 26, 'Archer') || findNearestUnit(sim, u.x, u.z, 'ally', engageDist)
      : findNearestUnit(sim, u.x, u.z, 'ally', engageDist);

    if (nearest) {
      const dx = nearest.x - u.x;
      const dz = nearest.z - u.z;
      const dist = Math.hypot(dx, dz) || 0.001;

      if (u.type === 'Archer') {
        u.yaw = Math.atan2(dx, dz);
        if (dist < 8.5) {
          sim.steerUnitToward(u, u.x - (dx / dist) * 6, Math.max(WORLD.wallZ + 4, u.z - (dz / dist) * 6), dt, 0.8 * spdScale);
        } else if (dist > u.range * 0.92) {
          sim.steerUnitToward(u, nearest.x, nearest.z, dt, 0.85 * spdScale);
        }
        if (dist <= u.range && u.atkTimer <= 0) {
          sim.fireArrow(u, nearest.x, nearest.z, u.atk * atkScale, false);
          u.atkTimer = u.atkCd * (0.9 + Math.random() * 0.25);
          u.attackLunge = 0.6;
        }
      } else {
        if (dist <= u.range) {
          u.yaw = Math.atan2(dx, dz);
          if (u.atkTimer <= 0) {
            sim.performMeleeHit(u, nearest, u.atk * atkScale);
            u.atkTimer = u.atkCd * (0.92 + Math.random() * 0.18);
            u.attackLunge = 1.0;
          }
        } else {
          const mult = (u.squad === 'cavalry' && sim.cavalryTriggered ? 1.15 : 1.0) * spdScale;
          sim.steerUnitToward(u, nearest.x, nearest.z, dt, mult);
        }
      }
    } else if (holdHome) {
      const distHome = Math.hypot(u.homeX - u.x, u.homeZ - u.z);
      if (distHome > 1.2) {
        sim.steerUnitToward(u, u.homeX, u.homeZ, dt, 0.78 * spdScale);
      } else {
        u.speedNow *= 0.7;
      }
    }
  }
}

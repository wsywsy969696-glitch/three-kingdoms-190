import { WORLD } from './config.js';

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

  // Trigger gate sally if gate is hit or player nears fortress
  if (!sim.gateAlerted && (sim.gateHp < WORLD.gateMaxHp || hero.z < -22)) {
    sim.gateAlerted = true;
    sim.emit('toast', { text: '城门守军迎击！', tone: 'warn' });
  }

  for (let i = 0; i < sim.units.length; i++) {
    const u = sim.units[i];
    if (!u.alive || u.team !== 'enemy') continue;

    // Stunned enemies (Zhang Fei's roar) cannot move or attack
    if (u.stunTimer > 0) {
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
            sim.emit('toast', { text: '城楼箭雨压制！可切方圆阵抵挡', tone: 'warn' });
          }
          sim.fireArrow(u, target.x, target.z, u.atk);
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
      engageDist = sim.gateAlerted ? 24 : 14;
      holdHome = true;
    } else if (u.squad === 'flagGuard') {
      engageDist = 19;
      holdHome = true;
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
          sim.steerUnitToward(u, u.x - (dx / dist) * 6, Math.max(WORLD.wallZ + 4, u.z - (dz / dist) * 6), dt, 0.8);
        } else if (dist > u.range * 0.92) {
          sim.steerUnitToward(u, nearest.x, nearest.z, dt, 0.85);
        }
        if (dist <= u.range && u.atkTimer <= 0) {
          sim.fireArrow(u, nearest.x, nearest.z, u.atk);
          u.atkTimer = u.atkCd * (0.9 + Math.random() * 0.25);
          u.attackLunge = 0.6;
        }
      } else {
        if (dist <= u.range) {
          u.yaw = Math.atan2(dx, dz);
          if (u.atkTimer <= 0) {
            sim.performMeleeHit(u, nearest, u.atk);
            u.atkTimer = u.atkCd * (0.92 + Math.random() * 0.18);
            u.attackLunge = 1.0;
          }
        } else {
          const mult = u.squad === 'cavalry' && sim.cavalryTriggered ? 1.15 : 1.0;
          sim.steerUnitToward(u, nearest.x, nearest.z, dt, mult);
        }
      }
    } else if (holdHome) {
      const distHome = Math.hypot(u.homeX - u.x, u.homeZ - u.z);
      if (distHome > 1.2) {
        sim.steerUnitToward(u, u.homeX, u.homeZ, dt, 0.78);
      } else {
        u.speedNow *= 0.7;
      }
    }
  }
}

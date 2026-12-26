import { BROTHER_SKILLS, FORMATIONS, getCounterInfo, SKILLS, UNIT_STATS, WORLD } from './config.js';
import { getTerrainHeight } from './terrain.js';
import { findNearestUnit, updateEnemyAI } from './ai.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Computes formation slot offset in local space where +Z is heading forward.
 */
function computeFormationOffset(formationId, type, idx, count) {
  if (formationId === 'snake') {
    if (type === 'Cavalry') {
      const col = idx % 2 === 0 ? -1.4 : 1.4;
      const row = Math.floor(idx / 2);
      return { x: col, z: 3.4 - row * 2.1 };
    }
    if (type === 'Infantry') {
      const col = idx % 2 === 0 ? -1.15 : 1.15;
      const row = Math.floor(idx / 2);
      return { x: col, z: -2.0 - row * 1.45 };
    }
    const col = idx % 2 === 0 ? -1.2 : 1.2;
    const row = Math.floor(idx / 2);
    return { x: col, z: -11.4 - row * 1.45 };
  }

  if (formationId === 'square') {
    if (type === 'Infantry') {
      const a = (idx / count) * Math.PI * 2;
      return { x: Math.sin(a) * 7.6, z: Math.cos(a) * 7.2 };
    }
    if (type === 'Cavalry') {
      const a = (idx / count) * Math.PI * 2 + Math.PI / count;
      return { x: Math.sin(a) * 5.2, z: Math.cos(a) * 5.0 };
    }
    const a = (idx / count) * Math.PI * 2;
    return { x: Math.sin(a) * 3.0, z: Math.cos(a) * 2.8 };
  }

  // Wedge (锋矢阵)
  if (type === 'Cavalry') {
    const rank = Math.floor(idx / 2) + 1;
    const side = idx % 2 === 0 ? -1 : 1;
    return { x: side * (1.1 + rank * 0.95), z: 3.6 - rank * 1.55 };
  }
  if (type === 'Infantry') {
    const rank = Math.floor(idx / 2);
    const side = idx % 2 === 0 ? -1 : 1;
    const wing = (rank % 6) + 1;
    const rowOffset = Math.floor(rank / 6) * 2.0;
    return { x: side * (1.0 + wing * 1.45), z: 0.4 - wing * 1.55 - rowOffset };
  }
  const cols = 4;
  const col = (idx % cols) - (cols - 1) / 2;
  const row = Math.floor(idx / cols);
  return { x: col * 1.65, z: -4.8 - row * 1.55 };
}

export function createSimulation(onEvent = () => {}) {
  let lastCounterToast = 0;

  const sim = {
    phase: 'title', // 'title' | 'playing' | 'victory' | 'defeat'
    time: 0,
    elapsed: 0,
    units: [],
    allyHero: null,
    guanYu: null,
    zhangFei: null,
    enemyHero: null,
    arrows: [],
    particles: [],
    maxParticles: 180,

    formation: 'wedge',
    headingYaw: Math.PI,
    formationPulse: 0,
    formationTime: { snake: 0, square: 0, wedge: 0 },

    gateHp: WORLD.gateMaxHp,
    gateMaxHp: WORLD.gateMaxHp,
    gateStageWarned: 0,
    smokeTimer: 0,
    flagCapture: 0,
    flagContested: false,
    flagAllyDom: false,

    chargeTimer: 0,
    chargeCooldown: 0,
    rallyTimer: 0,
    rallyCooldown: 0,
    guanYuUsed: false,
    zhangFeiUsed: false,
    skillPulse: 0,
    skillPulseType: 'charge',
    skillPulsePos: { x: 0, z: 0 },
    focusTarget: null,

    cavalryTriggered: false,
    gateAlerted: false,
    wallArchersAlerted: false,
    counterHits: 0,

    allyStartCount: 0,
    allyAliveCount: 0,
    enemyStartCount: 0,
    enemyAliveCount: 0,
    victoryType: null,

    emit(type, payload) {
      onEvent(type, payload);
    },

    spawnUnit(opts) {
      const stats = UNIT_STATS[opts.statKey];
      const u = {
        id: this.units.length,
        team: opts.team,
        type: opts.type,
        isHero: opts.isHero || false,
        heroKey: opts.heroKey || null,
        squad: opts.squad || 'army',
        immobile: opts.immobile || false,
        elevOffset: opts.elevOffset || 0,
        slotIndex: opts.slotIndex ?? 0,
        slotCount: opts.slotCount ?? 1,
        x: opts.x,
        z: opts.z,
        homeX: opts.x,
        homeZ: opts.z,
        yaw: opts.team === 'ally' ? Math.PI : 0,
        hp: stats.hp,
        maxHp: stats.hp,
        atk: stats.atk,
        def: stats.def,
        speed: stats.speed,
        range: stats.range,
        atkCd: stats.atkCd,
        radius: stats.radius,
        atkTimer: Math.random() * 0.4,
        hitFlash: 0,
        stunTimer: 0,
        attackLunge: 0,
        animPhase: Math.random() * Math.PI * 2,
        speedNow: 0,
        alive: true,
      };
      this.units.push(u);
      return u;
    },

    reset(startPlaying = false) {
      this.units = [];
      this.arrows = [];
      this.particles = [];
      this.elapsed = 0;
      this.formation = 'wedge';
      this.headingYaw = Math.PI;
      this.formationPulse = 0;
      this.formationTime = { snake: 0, square: 0, wedge: 0 };

      this.guanYu = null;
      this.zhangFei = null;
      this.guanYuUsed = false;
      this.zhangFeiUsed = false;

      this.gateHp = WORLD.gateMaxHp;
      this.gateStageWarned = 0;
      this.smokeTimer = 0;
      this.flagCapture = 0;
      this.flagContested = false;
      this.flagAllyDom = false;

      this.chargeTimer = 0;
      this.chargeCooldown = 0;
      this.rallyTimer = 0;
      this.rallyCooldown = 0;
      this.skillPulse = 0;
      this.skillPulsePos = { x: 0, z: 27 };
      this.focusTarget = null;

      this.cavalryTriggered = false;
      this.gateAlerted = false;
      this.wallArchersAlerted = false;
      this.counterHits = 0;
      this.victoryType = null;
      lastCounterToast = 0;

      // Spawn Liu Bei & army at southern camp
      const startX = 0;
      const startZ = 27;
      this.allyHero = this.spawnUnit({
        team: 'ally',
        type: 'Hero',
        statKey: 'allyHero',
        isHero: true,
        heroKey: 'liuBei',
        x: startX,
        z: startZ,
      });

      const cos = Math.cos(this.headingYaw);
      const sin = Math.sin(this.headingYaw);
      const spawnAllyGroup = (type, statKey) => {
        const count = UNIT_STATS[statKey].count;
        for (let i = 0; i < count; i++) {
          const off = computeFormationOffset(this.formation, type, i, count);
          const wx = startX + off.x * cos + off.z * sin;
          const wz = startZ - off.x * sin + off.z * cos;
          this.spawnUnit({
            team: 'ally',
            type,
            statKey,
            slotIndex: i,
            slotCount: count,
            x: wx,
            z: wz,
          });
        }
      };
      spawnAllyGroup('Infantry', 'allyInfantry');
      spawnAllyGroup('Archer', 'allyArcher');
      spawnAllyGroup('Cavalry', 'allyCavalry');

      // Enemy 1: Vanguard Infantry (14)
      for (let i = 0; i < 14; i++) {
        const col = (i % 7) - 3;
        const row = Math.floor(i / 7);
        this.spawnUnit({
          team: 'enemy',
          type: 'Infantry',
          statKey: 'enemyInfantry',
          squad: 'vanguard',
          x: col * 2.25 + 1.0,
          z: 5.0 - row * 2.1,
        });
      }

      // Enemy 2: Garrison Archers (14)
      for (let i = 0; i < UNIT_STATS.enemyArcher.count; i++) {
        const col = (i % 7) - 3;
        const row = Math.floor(i / 7);
        this.spawnUnit({
          team: 'enemy',
          type: 'Archer',
          statKey: 'enemyArcher',
          squad: 'archers',
          x: 6.5 + col * 2.1,
          z: -16.5 - row * 2.0,
        });
      }

      // Enemy 3: Flanking Xiliang Cavalry (12) on eastern hill flank
      for (let i = 0; i < UNIT_STATS.enemyCavalry.count; i++) {
        const col = (i % 2) - 0.5;
        const row = Math.floor(i / 2);
        this.spawnUnit({
          team: 'enemy',
          type: 'Cavalry',
          statKey: 'enemyCavalry',
          squad: 'cavalry',
          x: 25 + col * 2.8,
          z: -4 - row * 2.5,
        });
      }

      // Enemy 4: Gate Guard Infantry (12) + Enemy Commander (西凉督尉)
      this.enemyHero = this.spawnUnit({
        team: 'enemy',
        type: 'Hero',
        statKey: 'enemyHero',
        isHero: true,
        squad: 'gateGuard',
        x: 0,
        z: -34.2,
      });
      for (let i = 0; i < 12; i++) {
        const col = (i % 6) - 2.5;
        const row = Math.floor(i / 6);
        this.spawnUnit({
          team: 'enemy',
          type: 'Infantry',
          statKey: 'enemyInfantry',
          squad: 'gateGuard',
          x: col * 2.3,
          z: -36.5 + row * 2.1,
        });
      }

      // Enemy 5: Western Outpost Flag Guard Infantry (8)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        this.spawnUnit({
          team: 'enemy',
          type: 'Infantry',
          statKey: 'enemyInfantry',
          squad: 'flagGuard',
          x: WORLD.flagPos.x + Math.sin(a) * 4.0,
          z: WORLD.flagPos.z + Math.cos(a) * 4.0,
        });
      }

      // Enemy 6: Elevated Rampart & Watchtower Wall Archers (6)
      const wallSpots = [
        { x: -14, z: -40.8, elev: 7.4 },
        { x: -9, z: -40.8, elev: 7.4 },
        { x: 9, z: -40.8, elev: 7.4 },
        { x: 14, z: -40.8, elev: 7.4 },
        { x: -19.5, z: -39.6, elev: 9.4 },
        { x: 21.5, z: -39.6, elev: 9.4 },
      ];
      wallSpots.forEach((p) => {
        this.spawnUnit({
          team: 'enemy',
          type: 'Archer',
          statKey: 'wallArcher',
          squad: 'wallArchers',
          immobile: true,
          elevOffset: p.elev,
          x: p.x,
          z: p.z,
        });
      });

      this.recountUnits();
      this.allyStartCount = this.allyAliveCount;
      this.enemyStartCount = this.enemyAliveCount;
      this.phase = startPlaying ? 'playing' : 'title';
      if (startPlaying) {
        this.emit('start', {});
        this.emit('toast', { text: '破城门或夺敌旗即可获胜 · 可召关张驰援！', tone: 'info' });
      }
    },

    recountUnits() {
      let a = 0;
      let e = 0;
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive) continue;
        if (u.team === 'ally') a++;
        else e++;
      }
      this.allyAliveCount = a;
      this.enemyAliveCount = e;
    },

    setFormation(id) {
      if (!FORMATIONS[id] || this.formation === id) return;
      this.formation = id;
      this.formationPulse = 0.7;
      this.emit('formation', { formation: FORMATIONS[id] });
      this.emit('toast', { text: `变阵：${FORMATIONS[id].name}（${FORMATIONS[id].desc}）`, tone: 'jade' });
    },

    triggerCharge() {
      if (this.phase !== 'playing' || this.chargeCooldown > 0 || !this.allyHero?.alive) return false;
      this.chargeTimer = SKILLS.charge.duration;
      this.chargeCooldown = SKILLS.charge.cooldown;
      this.skillPulse = 0.85;
      this.skillPulseType = 'charge';
      this.skillPulsePos = { x: this.allyHero.x, z: this.allyHero.z };
      this.pickFocusTarget();
      this.spawnBurst(this.allyHero.x, getTerrainHeight(this.allyHero.x, this.allyHero.z) + 1.0, this.allyHero.z, 18, 0xf2a144, 6.5);
      this.emit('charge', {});
      this.emit('toast', { text: '全军集火冲锋！', tone: 'warn' });
      return true;
    },

    triggerRally() {
      if (this.phase !== 'playing' || this.rallyCooldown > 0 || !this.allyHero?.alive) return false;
      this.rallyTimer = SKILLS.rally.duration;
      this.rallyCooldown = SKILLS.rally.cooldown;
      this.skillPulse = 0.85;
      this.skillPulseType = 'rally';
      this.skillPulsePos = { x: this.allyHero.x, z: this.allyHero.z };

      const hx = this.allyHero.x;
      const hz = this.allyHero.z;
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive || u.immobile) continue;
        if (u.team === 'ally') {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * SKILLS.rally.healRatio);
          if (Math.random() < 0.45) {
            this.spawnBurst(u.x, getTerrainHeight(u.x, u.z) + 1.4, u.z, 2, 0x74f5be, 2.2);
          }
        } else {
          const dx = u.x - hx;
          const dz = u.z - hz;
          const d = Math.hypot(dx, dz);
          if (d > 0.01 && d < SKILLS.rally.knockbackRadius) {
            const push = (1 - d / SKILLS.rally.knockbackRadius) * 4.2;
            u.x += (dx / d) * push;
            u.z += (dz / d) * push;
            u.hitFlash = 0.16;
          }
        }
      }
      this.spawnBurst(hx, getTerrainHeight(hx, hz) + 1.6, hz, 22, 0x7df7c5, 6.0);
      this.emit('floatText', { x: hx, y: getTerrainHeight(hx, hz) + 4.0, z: hz, text: '仁德回春', kind: 'heal' });
      this.emit('rally', {});
      this.emit('toast', { text: '仁德号令：士气恢复，全军回血！', tone: 'jade' });
      return true;
    },

    summonGuanYu() {
      if (this.phase !== 'playing' || this.guanYuUsed || !this.allyHero?.alive) return false;
      this.guanYuUsed = true;

      const hx = this.allyHero.x;
      const hz = this.allyHero.z;
      const targetEnemy = findNearestUnit(this, hx, hz, 'enemy', 22);
      const sx = hx + Math.sin(this.headingYaw) * 3.8 + 2.4;
      const sz = hz + Math.cos(this.headingYaw) * 3.8;
      const cleaveX = targetEnemy ? (sx * 0.45 + targetEnemy.x * 0.55) : sx;
      const cleaveZ = targetEnemy ? (sz * 0.45 + targetEnemy.z * 0.55) : sz;

      this.guanYu = this.spawnUnit({
        team: 'ally',
        type: 'Hero',
        statKey: 'guanYu',
        isHero: true,
        heroKey: 'guanYu',
        squad: 'brother',
        x: sx,
        z: sz,
      });
      this.guanYu.yaw = this.headingYaw;
      this.guanYu.attackLunge = 1.0;

      // Update ally start/alive denominator? Keep startCount including reinforcements fairly by incrementing startCount
      this.allyStartCount += 1;

      this.skillPulse = 0.85;
      this.skillPulseType = 'guanyu';
      this.skillPulsePos = { x: cleaveX, z: cleaveZ };

      const cfg = BROTHER_SKILLS.guanYu;
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive || u.team !== 'enemy' || u.immobile) continue;
        const d = Math.hypot(u.x - cleaveX, u.z - cleaveZ);
        if (d <= cfg.cleaveRadius) {
          this.applyDamage(u, u.isHero ? cfg.bossBonus : cfg.cleaveDmg, false);
        }
      }
      if (this.gateHp > 0 && Math.hypot(cleaveX - WORLD.gateHitPos.x, cleaveZ - WORLD.gateHitPos.z) < 12.5) {
        this.damageGate(cfg.bossBonus);
      }

      const py = getTerrainHeight(cleaveX, cleaveZ);
      this.spawnBurst(cleaveX, py + 1.8, cleaveZ, 26, 0x4ef5b5, 7.2);
      this.emit('heroSlash', { x: cleaveX, z: cleaveZ, yaw: this.headingYaw, color: 0x62ffd0, scale: 2.35 });
      this.emit('floatText', { x: sx, y: getTerrainHeight(sx, sz) + 4.4, z: sz, text: '云长斩将!', kind: 'hero' });
      this.emit('guanyu', {});
      this.emit('toast', { text: '关羽纵赤兔驰援，青龙偃月斩敌！', tone: 'jade' });
      this.recountUnits();
      return true;
    },

    summonZhangFei() {
      if (this.phase !== 'playing' || this.zhangFeiUsed || !this.allyHero?.alive) return false;
      this.zhangFeiUsed = true;

      const hx = this.allyHero.x;
      const hz = this.allyHero.z;
      const sx = hx + Math.sin(this.headingYaw) * 3.8 - 2.4;
      const sz = hz + Math.cos(this.headingYaw) * 3.8;

      this.zhangFei = this.spawnUnit({
        team: 'ally',
        type: 'Hero',
        statKey: 'zhangFei',
        isHero: true,
        heroKey: 'zhangFei',
        squad: 'brother',
        x: sx,
        z: sz,
      });
      this.zhangFei.yaw = this.headingYaw;
      this.zhangFei.attackLunge = 1.0;

      this.allyStartCount += 1;

      this.skillPulse = 0.85;
      this.skillPulseType = 'zhangfei';
      this.skillPulsePos = { x: sx, z: sz };

      const cfg = BROTHER_SKILLS.zhangFei;
      let stunned = 0;
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive || u.team !== 'enemy' || u.immobile) continue;
        const dx = u.x - sx;
        const dz = u.z - sz;
        const d = Math.hypot(dx, dz);
        if (d <= cfg.roarRadius) {
          this.applyDamage(u, cfg.roarDmg, false);
          if (u.alive) {
            u.stunTimer = Math.max(u.stunTimer, cfg.stunDuration);
            if (d > 0.01) {
              const push = (1 - d / cfg.roarRadius) * cfg.knockback;
              u.x += (dx / d) * push;
              u.z += (dz / d) * push;
            }
            stunned++;
          }
        }
      }
      if (this.gateHp > 0 && Math.hypot(sx - WORLD.gateHitPos.x, sz - WORLD.gateHitPos.z) < 14) {
        this.damageGate(110);
      }

      this.spawnBurst(sx, getTerrainHeight(sx, sz) + 1.8, sz, 28, 0xf5b342, 7.6);
      this.emit('heroSlash', { x: sx, z: sz, yaw: this.headingYaw, color: 0xffc65a, scale: 2.55 });
      this.emit('floatText', { x: sx, y: getTerrainHeight(sx, sz) + 4.4, z: sz, text: stunned > 0 ? `翼德咆哮 · 震慑${stunned}!` : '翼德咆哮!', kind: 'hero' });
      this.emit('zhangfei', {});
      this.emit('toast', { text: '张飞一声怒喝，震慑周遭敌军！', tone: 'warn' });
      this.recountUnits();
      return true;
    },

    pickFocusTarget() {
      const hx = this.allyHero.x;
      const hz = this.allyHero.z;
      const gateDist = Math.hypot(hx - WORLD.gateHitPos.x, hz - WORLD.gateHitPos.z);
      const nearestEnemy = findNearestUnit(this, hx, hz, 'enemy', 36);

      if (this.gateHp > 0 && gateDist < 28 && (!nearestEnemy || gateDist < 16 || this.enemyAliveCount <= 12)) {
        this.focusTarget = { kind: 'gate', x: WORLD.gateHitPos.x, z: WORLD.gateHitPos.z };
      } else if (nearestEnemy) {
        this.focusTarget = { kind: 'unit', unit: nearestEnemy, x: nearestEnemy.x, z: nearestEnemy.z };
      } else if (this.gateHp > 0) {
        this.focusTarget = { kind: 'gate', x: WORLD.gateHitPos.x, z: WORLD.gateHitPos.z };
      } else {
        this.focusTarget = null;
      }
    },

    steerUnitToward(u, tx, tz, dt, speedMult = 1.0) {
      if (u.immobile) return;
      const dx = tx - u.x;
      const dz = tz - u.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.08) {
        u.speedNow *= 0.6;
        return;
      }
      const move = Math.min(dist, u.speed * speedMult * dt);
      u.x += (dx / dist) * move;
      u.z += (dz / dist) * move;
      u.yaw = Math.atan2(dx, dz);
      u.speedNow = u.speed * speedMult;
      u.animPhase += dt * (u.type === 'Cavalry' || u.isHero ? 12 : 9.5);
    },

    applyDamage(target, rawDmg, isArrow = false, attackerType = null) {
      if (!target.alive) return;
      const counter = attackerType ? getCounterInfo(attackerType, target.type) : { mult: 1.0, label: null };
      let def = target.def;
      if (target.team === 'ally') {
        const f = FORMATIONS[this.formation];
        def *= f.defMult * (isArrow ? f.arrowDefMult : 1.0);
        if (this.rallyTimer > 0) def *= SKILLS.rally.defMult;
      }
      const finalDmg = Math.max(2, (rawDmg * counter.mult) / def);
      target.hp -= finalDmg;
      target.hitFlash = 0.14;

      if (counter.mult > 1.0 && this.time - lastCounterToast > 0.28) {
        lastCounterToast = this.time;
        if (attackerType) {
          this.counterHits++;
        }
        this.emit('floatText', {
          x: target.x,
          y: getTerrainHeight(target.x, target.z) + (target.elevOffset || 0) + 2.4,
          z: target.z,
          text: counter.label,
          kind: 'counter',
        });
      }

      if (target.hp <= 0) {
        target.hp = 0;
        target.alive = false;
        const color = target.team === 'ally' ? 0x35ab7f : 0xc9423a;
        this.spawnBurst(
          target.x,
          getTerrainHeight(target.x, target.z) + (target.elevOffset || 0) + 1.1,
          target.z,
          target.isHero ? 18 : 6,
          color,
          target.isHero ? 5.8 : 3.2,
        );
        if (target.isHero && target.team === 'enemy') {
          this.emit('toast', { text: '击斩敌将「西凉督尉」！', tone: 'jade' });
        }
      }
    },

    performMeleeHit(attacker, target, dmg) {
      this.applyDamage(target, dmg, false, attacker.type);
      const y = getTerrainHeight(target.x, target.z) + (target.elevOffset || 0) + 1.2;
      this.spawnBurst((attacker.x + target.x) * 0.5, y, (attacker.z + target.z) * 0.5, 3, 0xf2d179, 2.8);
      if (attacker.isHero && attacker.team === 'ally') {
        const col = attacker.heroKey === 'guanYu' ? 0x62ffd0 : attacker.heroKey === 'zhangFei' ? 0xffc65a : 0xffe69c;
        this.emit('heroSlash', { x: attacker.x, z: attacker.z, yaw: attacker.yaw, color: col, scale: 1.05 });
      }
      if (attacker.team === 'ally' || target.isHero) {
        this.emit('clash', {});
      }
    },

    damageGate(amount) {
      if (this.gateHp <= 0 || this.phase !== 'playing') return;
      this.gateHp = Math.max(0, this.gateHp - amount);
      const ratio = this.gateHp / this.gateMaxHp;
      const gy = getTerrainHeight(0, WORLD.wallZ) + 2.4;

      if (this.gateStageWarned < 1 && ratio <= 0.65 && ratio > 0) {
        this.gateStageWarned = 1;
        this.spawnBurst(0, gy + 0.8, WORLD.wallZ + 1.2, 14, 0x8f643e, 5.2);
        this.emit('toast', { text: '城门木梁龟裂！', tone: 'warn' });
      } else if (this.gateStageWarned < 2 && ratio <= 0.3 && ratio > 0) {
        this.gateStageWarned = 2;
        this.spawnBurst(0, gy + 1.0, WORLD.wallZ + 1.2, 20, 0xb5a68e, 6.2);
        this.emit('toast', { text: '城门摇摇欲坠！', tone: 'warn' });
      }

      this.spawnBurst((Math.random() - 0.5) * 6, gy, WORLD.wallZ + 1.2, 4, 0x8f643e, 4.0);
      this.emit('gateHit', {});
      if (this.gateHp <= 0) {
        this.spawnBurst(0, gy + 1.0, WORLD.wallZ + 1.0, 28, 0xb69567, 7.5);
        this.victoryType = 'gate';
        this.phase = 'victory';
        this.emit('victory', { type: 'gate' });
      }
    },

    fireArrow(shooter, tx, tz, dmg) {
      if (this.arrows.length >= 140) return;
      const sx = shooter.x;
      const sy = getTerrainHeight(sx, shooter.z) + (shooter.elevOffset || 0) + 1.6;
      const sz = shooter.z;
      const ty = getTerrainHeight(tx, tz) + 1.1;
      const dx = tx - sx;
      const dz = tz - sz;
      const dist = Math.hypot(dx, dz);
      const speed = 26;
      const flight = clamp(dist / speed, 0.25, 1.35);
      const gravity = 19.6;

      this.arrows.push({
        x: sx,
        y: sy,
        z: sz,
        vx: dx / flight,
        vy: (ty - sy + 0.5 * gravity * flight * flight) / flight,
        vz: dz / flight,
        team: shooter.team,
        shooterType: shooter.type,
        dmg,
        life: flight + 0.35,
        targetGate: shooter.team === 'ally' && Math.hypot(tx - WORLD.gateHitPos.x, tz - WORLD.gateHitPos.z) < 5.2,
      });
      this.emit('bow', {});
    },

    spawnBurst(x, y, z, count, color, speed) {
      for (let i = 0; i < count; i++) {
        while (this.particles.length >= this.maxParticles) this.particles.shift();
        const a = Math.random() * Math.PI * 2;
        const sp = (0.35 + Math.random() * 0.65) * speed;
        this.particles.push({
          x,
          y,
          z,
          vx: Math.cos(a) * sp,
          vy: (0.4 + Math.random() * 0.9) * speed * 0.7,
          vz: Math.sin(a) * sp,
          color,
          size: 0.7 + Math.random() * 0.8,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
        });
      }
    },

    resolveCollisions(u) {
      if (u.immobile) return;
      u.x = clamp(u.x, -WORLD.playHalfX, WORLD.playHalfX);
      u.z = clamp(u.z, -WORLD.playHalfZ + 4, WORLD.playHalfZ - 4);

      const inWallSpan = u.x > WORLD.wallLeftX - 3.6 && u.x < WORLD.wallRightX + 3.6;
      const inGateGap = Math.abs(u.x) < WORLD.gateHalfWidth - 0.5;
      if (inWallSpan && !(inGateGap && this.gateHp <= 0)) {
        const minZ = WORLD.wallZ + 3.2;
        if (u.z < minZ && u.z > WORLD.wallZ - 3.0) {
          u.z = u.z >= WORLD.wallZ ? minZ : WORLD.wallZ - 3.0;
        }
      }
    },

    updateBrotherAI(brother, hero, dt, atkMult, atkCdMult, speedMult, form, chargeActive) {
      if (!brother || !brother.alive) return;
      const prefer = brother.heroKey === 'guanYu' ? 'Hero' : null;
      const searchR = chargeActive ? 44 : 24;
      const tgt =
        (brother.heroKey === 'guanYu' && this.enemyHero?.alive && Math.hypot(this.enemyHero.x - brother.x, this.enemyHero.z - brother.z) < 34
          ? this.enemyHero
          : null) ||
        findNearestUnit(this, brother.x, brother.z, 'enemy', searchR, prefer);

      const gateDist = Math.hypot(brother.x - WORLD.gateHitPos.x, brother.z - WORLD.gateHitPos.z);
      if (tgt && Math.hypot(tgt.x - hero.x, tgt.z - hero.z) < 34) {
        const d = Math.hypot(tgt.x - brother.x, tgt.z - brother.z);
        if (d <= brother.range) {
          brother.yaw = Math.atan2(tgt.x - brother.x, tgt.z - brother.z);
          if (brother.atkTimer <= 0) {
            this.performMeleeHit(brother, tgt, brother.atk * atkMult);
            brother.atkTimer = brother.atkCd * atkCdMult;
            brother.attackLunge = 1.0;
          }
        } else {
          this.steerUnitToward(brother, tgt.x, tgt.z, dt, speedMult * 1.12);
        }
      } else if (this.gateHp > 0 && (gateDist < 20 || chargeActive)) {
        if (gateDist <= 6.0) {
          brother.yaw = Math.atan2(WORLD.gateHitPos.x - brother.x, WORLD.gateHitPos.z - brother.z);
          if (brother.atkTimer <= 0) {
            this.damageGate(brother.atk * atkMult * form.gateBonus * 1.4);
            brother.atkTimer = brother.atkCd * atkCdMult;
            brother.attackLunge = 1.0;
          }
        } else {
          this.steerUnitToward(brother, WORLD.gateHitPos.x + (brother.heroKey === 'guanYu' ? 2.2 : -2.2), WORLD.gateHitPos.z + 1.2, dt, speedMult * 1.1);
        }
      } else {
        // Escort flanks near Liu Bei
        const offX = brother.heroKey === 'guanYu' ? 3.2 : -3.2;
        const tx = hero.x + Math.sin(this.headingYaw) * 2.2 + Math.cos(this.headingYaw) * offX;
        const tz = hero.z + Math.cos(this.headingYaw) * 2.2 - Math.sin(this.headingYaw) * offX;
        if (Math.hypot(tx - brother.x, tz - brother.z) > 1.4) {
          this.steerUnitToward(brother, tx, tz, dt, speedMult * 1.1);
        } else {
          brother.speedNow *= 0.65;
          brother.yaw = this.headingYaw;
        }
      }
    },

    step(dt, moveWorldX, moveWorldZ, moveMag) {
      this.time += dt;
      if (this.phase !== 'playing') {
        for (let i = 0; i < this.units.length; i++) {
          const u = this.units[i];
          if (u.alive) u.speedNow = 0;
        }
        return;
      }

      this.elapsed += dt;
      this.formationTime[this.formation] = (this.formationTime[this.formation] || 0) + dt;
      if (this.formationPulse > 0) this.formationPulse = Math.max(0, this.formationPulse - dt);
      if (this.skillPulse > 0) this.skillPulse = Math.max(0, this.skillPulse - dt);
      if (this.chargeTimer > 0) this.chargeTimer = Math.max(0, this.chargeTimer - dt);
      if (this.chargeCooldown > 0) this.chargeCooldown = Math.max(0, this.chargeCooldown - dt);
      if (this.rallyTimer > 0) this.rallyTimer = Math.max(0, this.rallyTimer - dt);
      if (this.rallyCooldown > 0) this.rallyCooldown = Math.max(0, this.rallyCooldown - dt);

      // Periodic smoke dust when gate is critically damaged
      if (this.gateHp > 0 && this.gateHp / this.gateMaxHp < 0.35) {
        this.smokeTimer -= dt;
        if (this.smokeTimer <= 0) {
          this.smokeTimer = 0.38;
          this.spawnBurst((Math.random() - 0.5) * 6.5, getTerrainHeight(0, WORLD.wallZ) + 2.8, WORLD.wallZ + 1.0, 2, 0x9b8f7e, 2.2);
        }
      }

      // Subtle rising warm embers from the fortress gate braziers
      this.emberTimer = (this.emberTimer || 0) - dt;
      if (this.emberTimer <= 0) {
        this.emberTimer = 0.44;
        const bx = Math.random() < 0.5 ? -6.4 : 6.4;
        const bz = WORLD.wallZ + 3.2;
        const by = getTerrainHeight(bx, bz) + 2.05;
        this.spawnBurst(bx, by, bz, 1, Math.random() < 0.5 ? 0xffae3d : 0xff7728, 2.3);
      }

      // Hoof / marching dust puffs behind galloping cavalry & charging Liu Bei
      this.dustTimer = (this.dustTimer || 0) - dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.14;
        for (let i = 0; i < this.units.length; i++) {
          const u = this.units[i];
          if (!u.alive || (u.type !== 'Cavalry' && !u.isHero)) continue;
          if (u.speedNow > 6.5 && Math.random() < (u.isHero ? 0.55 : 0.22)) {
            this.spawnBurst(
              u.x - Math.sin(u.yaw) * 0.9,
              getTerrainHeight(u.x, u.z) + 0.22,
              u.z - Math.cos(u.yaw) * 0.9,
              1,
              0xc9b086,
              1.6,
            );
          }
        }
      }

      const form = FORMATIONS[this.formation];
      const chargeActive = this.chargeTimer > 0;
      const rallyActive = this.rallyTimer > 0;
      const atkMult = form.atkMult * (chargeActive ? SKILLS.charge.atkMult : 1.0);
      const speedMult = form.speedMult * (chargeActive ? SKILLS.charge.speedMult : 1.0);
      const atkCdMult = rallyActive ? 1.0 / SKILLS.rally.atkSpeedMult : 1.0;

      if (chargeActive) {
        if (this.focusTarget?.kind === 'unit' && this.focusTarget.unit.alive) {
          this.focusTarget.x = this.focusTarget.unit.x;
          this.focusTarget.z = this.focusTarget.unit.z;
        } else {
          this.pickFocusTarget();
        }
      }

      // Tick unit timers globally
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive) continue;
        if (u.atkTimer > 0) u.atkTimer -= dt;
        if (u.hitFlash > 0) u.hitFlash -= dt;
        if (u.stunTimer > 0) u.stunTimer = Math.max(0, u.stunTimer - dt);
        if (u.attackLunge > 0) u.attackLunge = Math.max(0, u.attackLunge - dt * 5);
      }

      // 1) Update Liu Bei hero movement & auto-attack
      const hero = this.allyHero;
      if (hero && hero.alive) {
        if (moveMag > 0.08) {
          const hs = hero.speed * speedMult * Math.min(1, moveMag);
          hero.x += moveWorldX * hs * dt;
          hero.z += moveWorldZ * hs * dt;
          const desiredYaw = Math.atan2(moveWorldX, moveWorldZ);
          let diff = desiredYaw - hero.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          hero.yaw += diff * Math.min(1, dt * 10);
          this.headingYaw = hero.yaw;
          hero.speedNow = hs;
          hero.animPhase += dt * 11.5;
        } else {
          hero.speedNow *= 0.72;
        }

        const nearE = findNearestUnit(this, hero.x, hero.z, 'enemy', hero.range + 0.5);
        if (nearE && hero.atkTimer <= 0) {
          this.performMeleeHit(hero, nearE, hero.atk * atkMult);
          hero.atkTimer = hero.atkCd * atkCdMult;
          hero.attackLunge = 1.0;
        } else if (this.gateHp > 0 && Math.hypot(hero.x - WORLD.gateHitPos.x, hero.z - WORLD.gateHitPos.z) < 6.0 && hero.atkTimer <= 0) {
          this.damageGate(hero.atk * atkMult * form.gateBonus * (chargeActive ? SKILLS.charge.gateBonus : 1.0) * 1.45);
          hero.atkTimer = hero.atkCd * atkCdMult;
          hero.attackLunge = 1.0;
        }
      }

      // 1b) Update summoned brother heroes
      if (hero && hero.alive) {
        this.updateBrotherAI(this.guanYu, hero, dt, atkMult, atkCdMult, speedMult, form, chargeActive);
        this.updateBrotherAI(this.zhangFei, hero, dt, atkMult, atkCdMult, speedMult, form, chargeActive);
      }

      // 2) Update Allied soldiers following formation slots or charging target
      const cos = Math.cos(this.headingYaw);
      const sin = Math.sin(this.headingYaw);
      const playerMoving = moveMag > 0.25;

      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive || u.team !== 'ally' || u.isHero) continue;

        const off = computeFormationOffset(this.formation, u.type, u.slotIndex, u.slotCount);
        const slotX = hero.x + off.x * cos + off.z * sin;
        const slotZ = hero.z - off.x * sin + off.z * cos;
        const distSlot = Math.hypot(slotX - u.x, slotZ - u.z);

        const aggroDist = chargeActive ? 42 : playerMoving ? 5.2 : 14.0;
        const nearestEnemy = findNearestUnit(this, u.x, u.z, 'enemy', aggroDist);
        const gateDist = Math.hypot(u.x - WORLD.gateHitPos.x, u.z - WORLD.gateHitPos.z);

        if (chargeActive && this.focusTarget) {
          if (u.type === 'Archer') {
            const tx = this.focusTarget.x;
            const tz = this.focusTarget.z;
            const d = Math.hypot(tx - u.x, tz - u.z);
            u.yaw = Math.atan2(tx - u.x, tz - u.z);
            if (d > u.range * 0.9) this.steerUnitToward(u, tx, tz, dt, speedMult);
            if (d <= u.range && u.atkTimer <= 0) {
              this.fireArrow(u, tx, tz, u.atk * atkMult);
              u.atkTimer = u.atkCd * atkCdMult;
              u.attackLunge = 0.6;
            }
          } else {
            const tgt = this.focusTarget.kind === 'unit' && this.focusTarget.unit.alive ? this.focusTarget.unit : nearestEnemy;
            if (tgt && !tgt.immobile) {
              const d = Math.hypot(tgt.x - u.x, tgt.z - u.z);
              if (d <= u.range) {
                u.yaw = Math.atan2(tgt.x - u.x, tgt.z - u.z);
                if (u.atkTimer <= 0) {
                  this.performMeleeHit(u, tgt, u.atk * atkMult);
                  u.atkTimer = u.atkCd * atkCdMult;
                  u.attackLunge = 1.0;
                }
              } else {
                this.steerUnitToward(u, tgt.x, tgt.z, dt, speedMult * 1.15);
              }
            } else if (this.gateHp > 0) {
              if (gateDist <= 5.8) {
                u.yaw = Math.atan2(WORLD.gateHitPos.x - u.x, WORLD.gateHitPos.z - u.z);
                if (u.atkTimer <= 0) {
                  this.damageGate(u.atk * atkMult * form.gateBonus * SKILLS.charge.gateBonus);
                  u.atkTimer = u.atkCd * atkCdMult;
                  u.attackLunge = 1.0;
                }
              } else {
                this.steerUnitToward(u, WORLD.gateHitPos.x + ((u.slotIndex % 5) - 2) * 1.2, WORLD.gateHitPos.z + 1.0, dt, speedMult * 1.15);
              }
            }
          }
          continue;
        }

        if (u.type === 'Archer') {
          const target = findNearestUnit(this, u.x, u.z, 'enemy', u.range, 'Infantry');
          if (target && u.atkTimer <= 0 && (!playerMoving || distSlot < 5)) {
            u.yaw = Math.atan2(target.x - u.x, target.z - u.z);
            this.fireArrow(u, target.x, target.z, u.atk * atkMult);
            u.atkTimer = u.atkCd * atkCdMult;
            u.attackLunge = 0.55;
          } else if (!target && this.gateHp > 0 && gateDist <= u.range && u.atkTimer <= 0 && !playerMoving) {
            u.yaw = Math.atan2(WORLD.gateHitPos.x - u.x, WORLD.gateHitPos.z - u.z);
            this.fireArrow(u, WORLD.gateHitPos.x, WORLD.gateHitPos.z, u.atk * atkMult * 0.85);
            u.atkTimer = u.atkCd * atkCdMult;
            u.attackLunge = 0.55;
          }
          if (distSlot > 1.35) {
            this.steerUnitToward(u, slotX, slotZ, dt, speedMult * (distSlot > 10 ? 1.28 : 1.06));
          } else {
            u.speedNow *= 0.65;
            if (!target) u.yaw = this.headingYaw;
          }
        } else {
          if (nearestEnemy && !nearestEnemy.immobile && !(playerMoving && distSlot > 10.5)) {
            const d = Math.hypot(nearestEnemy.x - u.x, nearestEnemy.z - u.z);
            if (d <= u.range) {
              u.yaw = Math.atan2(nearestEnemy.x - u.x, nearestEnemy.z - u.z);
              if (u.atkTimer <= 0) {
                this.performMeleeHit(u, nearestEnemy, u.atk * atkMult);
                u.atkTimer = u.atkCd * atkCdMult;
                u.attackLunge = 1.0;
              }
            } else {
              this.steerUnitToward(u, nearestEnemy.x, nearestEnemy.z, dt, speedMult);
            }
          } else if (this.gateHp > 0 && gateDist < (playerMoving ? 7.0 : 14.5)) {
            if (gateDist <= 5.8) {
              u.yaw = Math.atan2(WORLD.gateHitPos.x - u.x, WORLD.gateHitPos.z - u.z);
              if (u.atkTimer <= 0) {
                this.damageGate(u.atk * atkMult * form.gateBonus);
                u.atkTimer = u.atkCd * atkCdMult;
                u.attackLunge = 1.0;
              }
            } else {
              this.steerUnitToward(u, WORLD.gateHitPos.x + ((u.slotIndex % 5) - 2) * 1.15, WORLD.gateHitPos.z + 1.0, dt, speedMult);
            }
          } else if (distSlot > 0.9) {
            this.steerUnitToward(u, slotX, slotZ, dt, speedMult * (distSlot > 9 ? 1.32 : 1.05));
          } else {
            u.speedNow *= 0.6;
            u.yaw = this.headingYaw;
          }
        }
      }

      // 3) Update Enemy AI squads
      updateEnemyAI(this, dt);

      // 4) Spatial hash crowd separation (skips immobile wall archers)
      const cellSize = 3.0;
      const grid = new Map();
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive || u.immobile) continue;
        const cx = Math.floor(u.x / cellSize);
        const cz = Math.floor(u.z / cellSize);
        const key = `${cx},${cz}`;
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(u);
      }

      for (let i = 0; i < this.units.length; i++) {
        const a = this.units[i];
        if (!a.alive || a.immobile) continue;
        const cx = Math.floor(a.x / cellSize);
        const cz = Math.floor(a.z / cellSize);
        for (let ox = -1; ox <= 1; ox++) {
          for (let oz = -1; oz <= 1; oz++) {
            const bucket = grid.get(`${cx + ox},${cz + oz}`);
            if (!bucket) continue;
            for (let j = 0; j < bucket.length; j++) {
              const b = bucket[j];
              if (b.id <= a.id) continue;
              const dx = b.x - a.x;
              const dz = b.z - a.z;
              const minDist = a.radius + b.radius + 0.14;
              const d2 = dx * dx + dz * dz;
              if (d2 > 0.0001 && d2 < minDist * minDist) {
                const d = Math.sqrt(d2);
                const push = (minDist - d) * 0.42;
                const nx = dx / d;
                const nz = dz / d;
                const wa = a.isHero ? 0.2 : 0.5;
                const wb = b.isHero ? 0.2 : 0.5;
                a.x -= nx * push * wa;
                a.z -= nz * push * wa;
                b.x += nx * push * wb;
                b.z += nz * push * wb;
              }
            }
          }
        }
        this.resolveCollisions(a);
      }

      // 5) Update parabolic arrows
      for (let i = this.arrows.length - 1; i >= 0; i--) {
        const a = this.arrows[i];
        a.life -= dt;
        a.vy -= 19.6 * dt;
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        a.z += a.vz * dt;

        let remove = a.life <= 0 || a.y <= getTerrainHeight(a.x, a.z);
        if (!remove && a.targetGate && this.gateHp > 0 && Math.hypot(a.x - WORLD.gateHitPos.x, a.z - WORLD.gateHitPos.z) < 4.4 && a.z <= WORLD.wallZ + 2.8) {
          this.damageGate(a.dmg * 0.72);
          remove = true;
        }
        if (!remove) {
          const hitTeam = a.team === 'ally' ? 'enemy' : 'ally';
          for (let j = 0; j < this.units.length; j++) {
            const u = this.units[j];
            if (!u.alive || u.team !== hitTeam) continue;
            const unitY = getTerrainHeight(u.x, u.z) + (u.elevOffset || 0) + 1.2;
            if (Math.hypot(u.x - a.x, u.z - a.z) < u.radius + 0.58 && Math.abs(a.y - unitY) < 2.2) {
              this.applyDamage(u, a.dmg, true, a.shooterType);
              remove = true;
              break;
            }
          }
        }
        if (remove) this.arrows.splice(i, 1);
      }

      // 6) Update low-poly particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy -= 11.5 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const ground = getTerrainHeight(p.x, p.z) + 0.1;
        if (p.y < ground) {
          p.y = ground;
          p.vy *= -0.25;
        }
      }

      // 7) Outpost flag capture logic
      let allyPower = 0;
      let enemyPower = 0;
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive || u.immobile) continue;
        if (Math.hypot(u.x - WORLD.flagPos.x, u.z - WORLD.flagPos.z) <= WORLD.flagRadius) {
          const w = u.isHero ? 3 : 1;
          if (u.team === 'ally') allyPower += w;
          else enemyPower += w;
        }
      }
      this.flagContested = allyPower > 0 && enemyPower > 0;
      this.flagAllyDom = allyPower > enemyPower;

      if (allyPower > enemyPower) {
        this.flagCapture = Math.min(1.0, this.flagCapture + dt * (0.15 + Math.min(0.14, (allyPower - enemyPower) * 0.02)));
        if (this.flagCapture >= 1.0 && this.phase === 'playing') {
          this.victoryType = 'flag';
          this.phase = 'victory';
          this.spawnBurst(WORLD.flagPos.x, getTerrainHeight(WORLD.flagPos.x, WORLD.flagPos.z) + 4, WORLD.flagPos.z, 26, 0x35ab7f, 6.8);
          this.emit('victory', { type: 'flag' });
        }
      } else if (enemyPower > allyPower && this.flagCapture > 0) {
        this.flagCapture = Math.max(0, this.flagCapture - dt * 0.08);
      }

      // 8) Recount armies & check defeat
      this.recountUnits();
      if (this.phase === 'playing' && (!hero.alive || this.allyAliveCount === 0)) {
        this.victoryType = 'defeat';
        this.phase = 'defeat';
        this.emit('defeat', {});
      }
    },
  };

  sim.reset(false);
  return sim;
}

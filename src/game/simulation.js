import {
  BATTLE_TERRAINS,
  BROTHER_SKILLS,
  FORMATIONS,
  getCounterInfo,
  getWillMult,
  OFFICERS,
  SKILLS,
  STAGES,
  STRATAGEMS,
  STRATEGISTS,
  UNIT_STATS,
  WORLD,
} from './config.js';
import { creekCenterZ, getRoadDistance, getTerrainHeight } from './terrain.js';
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
  let lastCutinTime = -10;

  const sim = {
    phase: 'title', // 'title' | 'playing' | 'victory' | 'defeat'
    paused: false,
    time: 0,
    elapsed: 0,

    stageIndex: 0,
    stage: STAGES[0],
    strategistId: 'jianYong',
    strategist: STRATEGISTS.jianYong,
    battleTerrain: 'siege',
    terrainRule: BATTLE_TERRAINS.siege,
    getActiveFlagPos() {
      return this.terrainRule?.flagPos || WORLD.flagPos;
    },

    units: [],
    allyHero: null,
    guanYu: null,
    zhangFei: null,
    enemyHero: null,
    arrows: [],
    particles: [],
    maxParticles: 180,

    // San11 battlefield tactical props
    fireOrbs: [],
    fireZones: [],
    allyNearDrum: false,
    duelAvailable: false,
    duelDone: false,
    duelWon: false,
    duelCamTarget: null,

    formation: 'wedge',
    headingYaw: Math.PI,
    formationPulse: 0,
    formationTime: { snake: 0, square: 0, wedge: 0 },

    allyWill: 100,
    enemyWill: 80,

    gateHp: WORLD.gateMaxHp,
    gateMaxHp: WORLD.gateMaxHp,
    gateStageWarned: 0,
    smokeTimer: 0,
    flagCapture: 0,
    flagContested: false,
    flagAllyDom: false,
    flagSupplyCut: false,

    chargeTimer: 0,
    chargeCooldown: 0,
    rallyTimer: 0,
    rallyCooldown: 0,
    fireCooldown: 0,
    confuseCooldown: 0,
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
    critCount: 0,
    stratagemCount: 0,
    fireChainCount: 0,

    allyStartCount: 0,
    allyAliveCount: 0,
    enemyStartCount: 0,
    enemyAliveCount: 0,
    victoryType: null,

    emit(type, payload) {
      if (type === 'cutin') {
        // Keep cut-ins crisp and never spammed back-to-back during melee
        const force = payload?.force;
        if (!force && this.time - lastCutinTime < 2.2) return;
        lastCutinTime = this.time;
      }
      onEvent(type, payload);
    },

    changeWill(team, delta) {
      if (team === 'ally') {
        this.allyWill = clamp(this.allyWill + delta, 0, 100);
      } else {
        this.enemyWill = clamp(this.enemyWill + delta, 0, 100);
      }
    },

    getWillCost(baseCost) {
      return Math.round(baseCost * (this.strategist?.willCostMult ?? 1.0));
    },

    spawnUnit(opts) {
      const stats = UNIT_STATS[opts.statKey];
      const hpMult = opts.hpMult ?? 1.0;
      const atkMult = opts.atkMult ?? 1.0;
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
        hp: Math.round(stats.hp * hpMult),
        maxHp: Math.round(stats.hp * hpMult),
        atk: stats.atk * atkMult,
        def: stats.def,
        speed: stats.speed,
        range: opts.type === 'Archer' && !opts.immobile
          ? stats.range * (this.terrainRule?.archRangeMult ?? 1.0)
          : stats.range,
        atkCd: stats.atkCd,
        radius: stats.radius,
        atkTimer: Math.random() * 0.4,
        hitFlash: 0,
        stunTimer: 0,
        confuseTimer: 0,
        burnTimer: 0,
        attackLunge: 0,
        animPhase: Math.random() * Math.PI * 2,
        speedNow: 0,
        specialCd: 4.5,
        alive: true,
      };
      this.units.push(u);
      return u;
    },

    reset(startPlaying = false, opts = {}) {
      if (typeof opts.stageIndex === 'number' && STAGES[opts.stageIndex]) {
        this.stageIndex = opts.stageIndex;
      }
      if (opts.strategistId && STRATEGISTS[opts.strategistId]) {
        this.strategistId = opts.strategistId;
      }
      this.stage = STAGES[this.stageIndex];
      this.strategist = STRATEGISTS[this.strategistId];
      this.mapBattle = opts.mapBattle || null;
      const tId = opts.mapBattle?.battleTerrain || opts.battleTerrain || 'siege';
      this.battleTerrain = BATTLE_TERRAINS[tId] ? tId : 'siege';
      this.terrainRule = BATTLE_TERRAINS[this.battleTerrain];

      this.paused = false;
      this.units = [];
      this.arrows = [];
      this.particles = [];
      this.fireZones = [];
      this.fireOrbs = (
        this.battleTerrain === 'forest'
          ? [...WORLD.fireOrbs, { x: -11.5, z: -2.5 }]
          : WORLD.fireOrbs
      ).map((o, idx) => ({ id: idx, x: o.x, z: o.z, alive: true }));

      this.elapsed = 0;
      this.formation = 'wedge';
      this.headingYaw = Math.PI;
      this.formationPulse = 0;
      this.formationTime = { snake: 0, square: 0, wedge: 0 };

      this.guanYu = null;
      this.zhangFei = null;
      this.guanYuUsed = false;
      this.zhangFeiUsed = false;

      this.allyWill = this.strategist.initialWill;
      this.enemyWill = this.stage.initialEnemyWill;
      this.allyNearDrum = false;
      this.duelAvailable = false;
      this.duelDone = false;
      this.duelWon = false;
      this.duelCamTarget = null;

      const isSiege = this.battleTerrain === 'siege';
      const customGate = !isSiege
        ? 0
        : this.mapBattle
          ? Math.max(1250, Math.min(2800, Math.round(this.mapBattle.enemyTroops * 0.28)))
          : this.stage.gateMaxHp;
      this.gateHp = customGate;
      this.gateMaxHp = customGate;
      this.gateStageWarned = 0;
      this.smokeTimer = 0;
      this.flagCapture = 0;
      this.flagContested = false;
      this.flagAllyDom = false;
      this.flagSupplyCut = false;

      this.chargeTimer = 0;
      this.chargeCooldown = 0;
      this.rallyTimer = 0;
      this.rallyCooldown = 0;
      this.fireCooldown = 0;
      this.confuseCooldown = 0;
      this.skillPulse = 0;
      this.skillPulsePos = { x: 0, z: 27 };
      this.focusTarget = null;

      this.cavalryTriggered = false;
      this.gateAlerted = false;
      this.wallArchersAlerted = false;
      this.counterHits = 0;
      this.critCount = 0;
      this.stratagemCount = 0;
      this.fireChainCount = 0;
      this.victoryType = null;
      lastCounterToast = 0;
      lastCutinTime = -10;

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
      const spawnAllyGroup = (type, statKey, bonusCount = 0) => {
        const count = UNIT_STATS[statKey].count + bonusCount;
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
      spawnAllyGroup('Infantry', 'allyInfantry', this.strategist.infantryBonus || 0);
      spawnAllyGroup('Archer', 'allyArcher', 0);
      spawnAllyGroup('Cavalry', 'allyCavalry', 0);

      const eHp = this.stage.enemyHpMult;
      const eAtk = this.stage.enemyAtkMult;

      // Enemy 1: Vanguard Infantry
      const vanguardCount = Math.max(12, Math.floor(this.stage.enemyInfantry * 0.42));
      for (let i = 0; i < vanguardCount; i++) {
        const col = (i % 7) - 3;
        const row = Math.floor(i / 7);
        this.spawnUnit({
          team: 'enemy',
          type: 'Infantry',
          statKey: 'enemyInfantry',
          squad: 'vanguard',
          hpMult: eHp,
          atkMult: eAtk,
          x: col * 2.25 + 1.0,
          z: 5.0 - row * 2.1,
        });
      }

      // Enemy 2: Garrison Archers
      for (let i = 0; i < this.stage.enemyArcher; i++) {
        const col = (i % 7) - 3;
        const row = Math.floor(i / 7);
        this.spawnUnit({
          team: 'enemy',
          type: 'Archer',
          statKey: 'enemyArcher',
          squad: 'archers',
          hpMult: eHp,
          atkMult: eAtk,
          x: 6.5 + col * 2.1,
          z: -16.5 - row * 2.0,
        });
      }

      // Enemy 3: Flanking Xiliang Cavalry
      for (let i = 0; i < this.stage.enemyCavalry; i++) {
        const col = (i % 2) - 0.5;
        const row = Math.floor(i / 2);
        this.spawnUnit({
          team: 'enemy',
          type: 'Cavalry',
          statKey: 'enemyCavalry',
          squad: 'cavalry',
          hpMult: eHp,
          atkMult: eAtk,
          x: 25 + col * 2.8,
          z: -4 - row * 2.5,
        });
      }

      // Enemy 4: Gate Guard Infantry + Enemy General (华雄 / 吕布)
      const isLuBu = this.stage.bossKey === 'luBu';
      this.enemyHero = this.spawnUnit({
        team: 'enemy',
        type: 'Hero',
        statKey: isLuBu ? 'luBu' : 'enemyHero',
        isHero: true,
        heroKey: this.stage.bossKey,
        squad: 'gateGuard',
        hpMult: 1.0,
        atkMult: 1.0,
        x: 0,
        z: -34.2,
      });

      const remainingInf = Math.max(8, this.stage.enemyInfantry - vanguardCount - 8);
      for (let i = 0; i < remainingInf; i++) {
        const col = (i % 6) - 2.5;
        const row = Math.floor(i / 6);
        this.spawnUnit({
          team: 'enemy',
          type: 'Infantry',
          statKey: 'enemyInfantry',
          squad: 'gateGuard',
          hpMult: eHp,
          atkMult: eAtk,
          x: col * 2.3,
          z: -36.5 + row * 2.1,
        });
      }

      // Flag Guard Infantry (western outpost in siege, northern camp banner in field battles)
      const activeFlag = this.getActiveFlagPos();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        this.spawnUnit({
          team: 'enemy',
          type: 'Infantry',
          statKey: 'enemyInfantry',
          squad: 'flagGuard',
          hpMult: eHp,
          atkMult: eAtk,
          x: activeFlag.x + Math.sin(a) * 4.0,
          z: activeFlag.z + Math.cos(a) * 4.0,
        });
      }

      // Elevated Rampart & Watchtower Wall Archers (siege only!)
      if (this.battleTerrain === 'siege') {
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
            hpMult: eHp,
            atkMult: eAtk,
            x: p.x,
            z: p.z,
          });
        });
      }

      this.recountUnits();
      this.allyStartCount = this.allyAliveCount;
      this.enemyStartCount = this.enemyAliveCount;
      this.phase = startPlaying ? 'playing' : 'title';
      if (startPlaying) {
        this.emit('start', {});
        this.emit('toast', {
          text: `${this.stage.name} · 巧用火球、战法与单挑克敌！`,
          tone: 'info',
        });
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
      this.emit('toast', {
        text: `变阵：${FORMATIONS[id].name}（战法：${FORMATIONS[id].tacticName}）`,
        tone: 'jade',
      });
    },

    // Formation-linked San11 Tactic (骑兵突击 / 火矢齐射 / 螺旋突刺)
    triggerCharge() {
      if (this.phase !== 'playing' || this.paused || this.chargeCooldown > 0 || !this.allyHero?.alive) return false;
      const cost = this.getWillCost(SKILLS.charge.willCost);
      if (this.allyWill < cost) {
        this.emit('toast', { text: `气力不足（需 ${cost} 气 · 可靠军乐台或仁德回气）`, tone: 'warn' });
        return false;
      }

      this.changeWill('ally', -cost);
      this.chargeCooldown = SKILLS.charge.cooldown;
      this.skillPulse = 0.85;
      this.skillPulsePos = { x: this.allyHero.x, z: this.allyHero.z };

      const form = FORMATIONS[this.formation];
      const hx = this.allyHero.x;
      const hz = this.allyHero.z;

      if (this.formation === 'snake') {
        // 长蛇阵 -> 火矢齐射: All allied archers launch fire arrows toward nearest threat/fire orb/gate
        this.chargeTimer = 3.8;
        this.skillPulseType = 'fire';
        let shotCount = 0;
        const orbTarget = this.fireOrbs.find((o) => o.alive && Math.hypot(o.x - hx, o.z - hz) < 28);
        const enemyTarget = findNearestUnit(this, hx, hz, 'enemy', 30);
        const fallbackX = orbTarget ? orbTarget.x : enemyTarget ? enemyTarget.x : WORLD.gateHitPos.x;
        const fallbackZ = orbTarget ? orbTarget.z : enemyTarget ? enemyTarget.z : WORLD.gateHitPos.z;
        for (let i = 0; i < this.units.length; i++) {
          const u = this.units[i];
          if (!u.alive || u.team !== 'ally' || u.type !== 'Archer') continue;
          const t = orbTarget || findNearestUnit(this, u.x, u.z, 'enemy', 30);
          const tx = t ? t.x + (Math.random() - 0.5) * 2.2 : fallbackX + (Math.random() - 0.5) * 3.2;
          const tz = t ? t.z + (Math.random() - 0.5) * 2.2 : fallbackZ + (Math.random() - 0.5) * 3.2;
          this.fireArrow(u, tx, tz, u.atk * 1.45, true);
          u.attackLunge = 0.7;
          shotCount++;
        }
        // Liu Bei fires a lead fire arrow too for reliable spectacle
        this.fireArrow(this.allyHero, fallbackX, fallbackZ, this.allyHero.atk * 1.25, true);
        this.spawnBurst(hx, getTerrainHeight(hx, hz) + 1.4, hz, 16, 0xff7728, 5.5);
        this.emit('fire', {});
        this.emit('cutin', {
          officerId: 'liuBei',
          char: '刘',
          name: '刘备',
          skill: `战法 · ${form.tacticName}`,
          quote: shotCount > 0 ? `火箭齐发（${shotCount}箭），焚敌破关！` : '长蛇火箭，引燃敌阵！',
          tone: 'fire',
          force: true,
        });
        this.emit('toast', { text: '长蛇战法：全军火矢齐射！', tone: 'warn' });
        return true;
      }

      if (this.formation === 'square') {
        // 方圆阵 -> 螺旋突刺: Circular knockback + stun + enemy morale drain
        this.chargeTimer = 4.2;
        this.skillPulseType = 'tactic';
        let stunned = 0;
        for (let i = 0; i < this.units.length; i++) {
          const u = this.units[i];
          if (!u.alive || u.team !== 'enemy' || u.immobile) continue;
          const dx = u.x - hx;
          const dz = u.z - hz;
          const d = Math.hypot(dx, dz);
          if (d <= 11.5) {
            this.applyDamage(u, 48, false, 'Infantry');
            if (u.alive) {
              u.stunTimer = Math.max(u.stunTimer, 2.6);
              if (d > 0.01) {
                const push = (1 - d / 11.5) * 5.2;
                u.x += (dx / d) * push;
                u.z += (dz / d) * push;
              }
              stunned++;
            }
          }
        }
        this.changeWill('enemy', -12);
        this.spawnBurst(hx, getTerrainHeight(hx, hz) + 1.2, hz, 24, 0x6ab4f5, 6.8);
        this.emit('heroSlash', { x: hx, z: hz, yaw: this.headingYaw, color: 0x80d4ff, scale: 2.3 });
        this.emit('charge', {});
        this.emit('cutin', {
          officerId: 'liuBei',
          char: '刘',
          name: '刘备',
          skill: `战法 · ${form.tacticName}`,
          quote: stunned > 0 ? `方圆螺旋击退敌军 ${stunned} 人！` : '铁壁枪阵，稳若磐石！',
          tone: 'ally',
          force: true,
        });
        this.emit('toast', { text: '方圆战法：枪阵螺旋突刺！', tone: 'jade' });
        return true;
      }

      // 锋矢阵 -> 骑兵突击 (charge)
      this.chargeTimer = SKILLS.charge.duration;
      this.skillPulseType = 'charge';
      this.pickFocusTarget();
      this.spawnBurst(hx, getTerrainHeight(hx, hz) + 1.0, hz, 18, 0xf2a144, 6.5);
      this.emit('heroSlash', { x: hx, z: hz, yaw: this.headingYaw, color: 0xffc65a, scale: 1.9 });
      this.emit('charge', {});
      this.emit('cutin', {
        officerId: 'liuBei',
        char: '刘',
        name: '刘备',
        skill: `战法 · ${form.tacticName}`,
        quote: '锋矢突击，全军集火冲锋！',
        tone: 'ally',
      });
      this.emit('toast', { text: '锋矢战法：全军集火突击！', tone: 'warn' });
      return true;
    },

    // San11 Stratagem: 火计 (Fire Plot + Fire Orb chain detonation)
    triggerFirePlot() {
      if (this.phase !== 'playing' || this.paused || this.fireCooldown > 0 || !this.allyHero?.alive) return false;
      const cost = this.getWillCost(STRATAGEMS.fire.willCost);
      if (this.allyWill < cost) {
        this.emit('toast', { text: `火计需 ${cost} 气力！`, tone: 'warn' });
        return false;
      }

      this.changeWill('ally', -cost);
      this.fireCooldown = STRATAGEMS.fire.cooldown;
      this.stratagemCount++;

      const hx = this.allyHero.x;
      const hz = this.allyHero.z;
      const radius = STRATAGEMS.fire.radius * (this.strategist.plotRadiusMult || 1.0);

      // Smart target: prefer nearby unexploded fire orb, else nearest enemy, else gate
      let bestOrb = null;
      let bestOrbD = 26;
      for (const orb of this.fireOrbs) {
        if (!orb.alive) continue;
        const d = Math.hypot(orb.x - hx, orb.z - hz);
        if (d < bestOrbD) {
          bestOrbD = d;
          bestOrb = orb;
        }
      }

      let tx = hx + Math.sin(this.headingYaw) * 11;
      let tz = hz + Math.cos(this.headingYaw) * 11;
      if (bestOrb) {
        tx = bestOrb.x;
        tz = bestOrb.z;
      } else {
        const tgt = findNearestUnit(this, hx, hz, 'enemy', 28);
        if (tgt) {
          tx = tgt.x;
          tz = tgt.z;
        } else if (this.gateHp > 0 && Math.hypot(hx - WORLD.gateHitPos.x, hz - WORLD.gateHitPos.z) < 28) {
          tx = WORLD.gateHitPos.x;
          tz = WORLD.gateHitPos.z;
        }
      }

      this.spawnFireZone(tx, tz, radius, STRATAGEMS.fire.duration);
      this.skillPulse = 0.85;
      this.skillPulseType = 'fire';
      this.skillPulsePos = { x: tx, z: tz };
      this.changeWill('enemy', -STRATAGEMS.fire.willDrain);

      // Direct ignition burst & check orb detonation
      let chained = false;
      for (const orb of this.fireOrbs) {
        if (orb.alive && Math.hypot(orb.x - tx, orb.z - tz) <= radius + 1.5) {
          this.detonateFireOrb(orb);
          chained = true;
        }
      }

      this.spawnBurst(tx, getTerrainHeight(tx, tz) + 1.8, tz, 26, 0xff7728, 7.6);
      this.emit('fire', {});
      this.emit('floatText', {
        x: tx,
        y: getTerrainHeight(tx, tz) + 4.2,
        z: tz,
        text: chained ? '火球连锁!' : '烈焰火计!',
        kind: 'fire',
      });
      this.emit('cutin', {
        officerId: 'liuBei',
        char: this.strategist.char,
        name: this.strategist.name,
        skill: chained ? '计略 · 火球连锁' : '计略 · 火计大成',
        quote: chained ? '业火连环引爆，敌军阵脚大乱！' : '烈火燎原，焚其营垒！',
        tone: 'fire',
        force: true,
      });
      this.emit('toast', { text: chained ? '火计引爆火球连锁燃爆！' : '火计施展：烈焰焚烧敌阵！', tone: 'warn' });
      return true;
    },

    spawnFireZone(x, z, radius, duration) {
      if (this.fireZones.length >= 4) this.fireZones.shift();
      this.fireZones.push({
        x: clamp(x, -WORLD.playHalfX + 4, WORLD.playHalfX - 4),
        z: clamp(z, WORLD.wallZ + 0.5, WORLD.playHalfZ - 4),
        radius,
        life: duration,
        maxLife: duration,
        tickTimer: 0.2,
      });
    },

    detonateFireOrb(orb) {
      if (!orb || !orb.alive) return;
      orb.alive = false;
      this.fireChainCount++;
      this.spawnFireZone(orb.x, orb.z, 9.8, 7.5);
      const oy = getTerrainHeight(orb.x, orb.z);
      this.spawnBurst(orb.x, oy + 2.0, orb.z, 34, 0xff4b1f, 9.0);
      this.spawnBurst(orb.x, oy + 1.4, orb.z, 18, 0xffae3d, 6.5);
      this.changeWill('enemy', -12);

      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive || u.team !== 'enemy' || u.immobile) continue;
        if (Math.hypot(u.x - orb.x, u.z - orb.z) <= 10.0) {
          this.applyDamage(u, u.isHero ? 140 : 115, false, null);
          if (u.alive) u.burnTimer = 4.0;
        }
      }
      if (this.gateHp > 0 && Math.hypot(orb.x - WORLD.gateHitPos.x, orb.z - WORLD.gateHitPos.z) < 16) {
        this.damageGate(220 * (this.strategist.siegeBonusMult || 1.0));
      }

      // Classic San11 chain reaction to nearby orbs
      for (const other of this.fireOrbs) {
        if (other.alive && Math.hypot(other.x - orb.x, other.z - orb.z) <= 15.5) {
          this.detonateFireOrb(other);
        }
      }
    },

    // San11 Stratagem: 扰乱 (Confuse — intelligence checked AoE disable)
    triggerConfusePlot() {
      if (this.phase !== 'playing' || this.paused || this.confuseCooldown > 0 || !this.allyHero?.alive) return false;
      const cost = this.getWillCost(STRATAGEMS.confuse.willCost);
      if (this.allyWill < cost) {
        this.emit('toast', { text: `扰乱需 ${cost} 气力！`, tone: 'warn' });
        return false;
      }

      this.changeWill('ally', -cost);
      this.confuseCooldown = STRATAGEMS.confuse.cooldown;
      this.stratagemCount++;

      const hx = this.allyHero.x;
      const hz = this.allyHero.z;
      const radius = STRATAGEMS.confuse.radius * (this.strategist.plotRadiusMult || 1.0);
      const tgt = findNearestUnit(this, hx, hz, 'enemy', 28);
      const cx = tgt ? tgt.x : hx + Math.sin(this.headingYaw) * 10;
      const cz = tgt ? tgt.z : hz + Math.cos(this.headingYaw) * 10;

      const allyInt = Math.max(OFFICERS.liuBei.int, this.strategist.int);
      const enemyInt = OFFICERS[this.stage.bossKey]?.int ?? 54;
      const baseChance = clamp(0.66 + (allyInt - enemyInt) * 0.008 + (this.strategist.plotSuccessBonus || 0), 0.55, 0.96);
      const dur = STRATAGEMS.confuse.duration + (this.strategist.confuseBonusSec || 0);

      let affected = 0;
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive || u.team !== 'enemy') continue;
        if (Math.hypot(u.x - cx, u.z - cz) <= radius) {
          if (Math.random() < baseChance || u.isHero) {
            u.confuseTimer = Math.max(u.confuseTimer, u.isHero ? dur * 0.72 : dur);
            affected++;
          }
        }
      }

      this.changeWill('enemy', -STRATAGEMS.confuse.willDrain);
      this.skillPulse = 0.85;
      this.skillPulseType = 'confuse';
      this.skillPulsePos = { x: cx, z: cz };
      this.spawnBurst(cx, getTerrainHeight(cx, cz) + 2.0, cz, 22, 0x9a88ff, 5.8);
      this.emit('confuse', {});
      this.emit('floatText', {
        x: cx,
        y: getTerrainHeight(cx, cz) + 4.2,
        z: cz,
        text: affected > 0 ? `扰乱 · 混乱${affected}!` : '扰乱!',
        kind: 'confuse',
      });
      this.emit('cutin', {
        officerId: 'liuBei',
        char: this.strategist.char,
        name: this.strategist.name,
        skill: '计略 · 扰乱',
        quote: affected > 0 ? `巧施疑兵，${affected}队敌军陷入混乱！` : '虚张声势，扰其军心！',
        tone: 'confuse',
        force: true,
      });
      this.emit('toast', { text: `扰乱成功：${affected} 名敌军陷入混乱！`, tone: 'info' });
      return true;
    },

    triggerRally() {
      if (this.phase !== 'playing' || this.paused || this.rallyCooldown > 0 || !this.allyHero?.alive) return false;
      this.rallyTimer = SKILLS.rally.duration;
      this.rallyCooldown = SKILLS.rally.cooldown;
      this.skillPulse = 0.85;
      this.skillPulseType = 'rally';
      this.skillPulsePos = { x: this.allyHero.x, z: this.allyHero.z };

      this.changeWill('ally', SKILLS.rally.willGain);
      const healRatio = SKILLS.rally.healRatio * (this.strategist.healBonusMult || 1.0);
      const hx = this.allyHero.x;
      const hz = this.allyHero.z;
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive || u.immobile) continue;
        if (u.team === 'ally') {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * healRatio);
          u.stunTimer = 0;
          u.confuseTimer = 0;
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
      this.emit('floatText', { x: hx, y: getTerrainHeight(hx, hz) + 4.0, z: hz, text: '仁德回气 +30', kind: 'heal' });
      this.emit('rally', {});
      this.emit('toast', { text: '仁德鼓舞：气力 +30，全军回血驱散异常！', tone: 'jade' });
      return true;
    },

    summonGuanYu() {
      if (this.phase !== 'playing' || this.paused || this.guanYuUsed || !this.allyHero?.alive) return false;
      this.guanYuUsed = true;

      const hx = this.allyHero.x;
      const hz = this.allyHero.z;
      const targetEnemy = findNearestUnit(this, hx, hz, 'enemy', 22);
      const sx = hx + Math.sin(this.headingYaw) * 3.8 + 2.4;
      const sz = hz + Math.cos(this.headingYaw) * 3.8;
      const cleaveX = targetEnemy ? sx * 0.45 + targetEnemy.x * 0.55 : sx;
      const cleaveZ = targetEnemy ? sz * 0.45 + targetEnemy.z * 0.55 : sz;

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

      this.allyStartCount += 1;
      this.changeWill('ally', 10);
      this.changeWill('enemy', -8);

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
        this.damageGate(cfg.bossBonus * (this.strategist.siegeBonusMult || 1.0));
      }

      const py = getTerrainHeight(cleaveX, cleaveZ);
      this.spawnBurst(cleaveX, py + 1.8, cleaveZ, 26, 0x4ef5b5, 7.2);
      this.emit('heroSlash', { x: cleaveX, z: cleaveZ, yaw: this.headingYaw, color: 0x62ffd0, scale: 2.35 });
      this.emit('floatText', { x: sx, y: getTerrainHeight(sx, sz) + 4.4, z: sz, text: '神将斩!', kind: 'hero' });
      this.emit('cutin', {
        officerId: 'guanYu',
        char: '关',
        name: '关羽',
        skill: '特技 · 神将',
        quote: OFFICERS.guanYu.critQuote,
        tone: 'ally',
        force: true,
      });
      this.emit('guanyu', {});
      this.emit('toast', { text: '关羽驰援登场：神将青龙斩敌！', tone: 'jade' });
      this.recountUnits();
      return true;
    },

    summonZhangFei() {
      if (this.phase !== 'playing' || this.paused || this.zhangFeiUsed || !this.allyHero?.alive) return false;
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
      this.changeWill('ally', 10);
      this.changeWill('enemy', -BROTHER_SKILLS.zhangFei.willDrain);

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
        this.damageGate(110 * (this.strategist.siegeBonusMult || 1.0));
      }

      this.spawnBurst(sx, getTerrainHeight(sx, sz) + 1.8, sz, 28, 0xf5b342, 7.6);
      this.emit('heroSlash', { x: sx, z: sz, yaw: this.headingYaw, color: 0xffc65a, scale: 2.55 });
      this.emit('floatText', {
        x: sx,
        y: getTerrainHeight(sx, sz) + 4.4,
        z: sz,
        text: stunned > 0 ? `威风震慑${stunned}!` : '威风怒喝!',
        kind: 'hero',
      });
      this.emit('cutin', {
        officerId: 'zhangFei',
        char: '张',
        name: '张飞',
        skill: '特技 · 斗神威风',
        quote: OFFICERS.zhangFei.critQuote,
        tone: 'ally',
        force: true,
      });
      this.emit('zhangfei', {});
      this.emit('toast', { text: `张飞威风怒喝，敌军气力 -${cfg.willDrain}！`, tone: 'warn' });
      this.recountUnits();
      return true;
    },

    resolveDuelResult(result, fighterKey) {
      this.duelDone = true;
      this.duelAvailable = false;
      this.duelCamTarget = null;
      const bossName = OFFICERS[this.stage.bossKey].name;
      const allyName = OFFICERS[fighterKey]?.name || '刘备';

      if (result === 'allyWin') {
        this.duelWon = true;
        this.changeWill('ally', 100);
        this.changeWill('enemy', -35);
        if (this.enemyHero?.alive) {
          if (this.stage.bossKey === 'huaXiong') {
            this.enemyHero.hp = 0;
            this.enemyHero.alive = false;
            this.spawnBurst(this.enemyHero.x, getTerrainHeight(this.enemyHero.x, this.enemyHero.z) + 1.8, this.enemyHero.z, 30, 0xc9423a, 7.4);
          } else {
            // Lu Bu retreats wounded or loses huge HP so siege stays thrilling
            this.enemyHero.hp = Math.max(0, this.enemyHero.hp - this.enemyHero.maxHp * 0.62);
            this.enemyHero.stunTimer = 4.0;
            this.enemyHero.hitFlash = 0.5;
            if (this.enemyHero.hp <= 0) this.enemyHero.alive = false;
          }
        }
        this.emit('cutin', {
          officerId: fighterKey,
          char: OFFICERS[fighterKey]?.char || '刘',
          name: allyName,
          skill: this.stage.bossKey === 'huaXiong' ? '温酒斩华雄' : '三英破吕布',
          quote: this.stage.bossKey === 'huaXiong' ? `单挑斩落${bossName}，全军士气大振！` : `单挑重创${bossName}，敌军气力崩摧！`,
          tone: 'ally',
          force: true,
        });
        this.emit('toast', { text: `单挑大胜！我军气力拉满100，敌军气力 -35！`, tone: 'jade' });
        this.emit('victoryChime', {});
      } else if (result === 'enemyWin') {
        this.changeWill('ally', -18);
        this.changeWill('enemy', 15);
        const fighterUnit = fighterKey === 'guanYu' ? this.guanYu : fighterKey === 'zhangFei' ? this.zhangFei : this.allyHero;
        if (fighterUnit?.alive) {
          fighterUnit.hp = Math.max(Math.round(fighterUnit.maxHp * 0.3), fighterUnit.hp - Math.round(fighterUnit.maxHp * 0.35));
        }
        this.emit('toast', { text: `${allyName}单挑失利，我军士气受损 -18`, tone: 'warn' });
      } else {
        this.emit('toast', { text: '鸣金收兵，继续率军攻关！', tone: 'info' });
      }
      this.recountUnits();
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
      // Terrain speed rules (creek/river wading in ford slows non-LiuBei units; forest slows cavalry!)
      let terrainMult = 1.0;
      const riverBand = this.battleTerrain === 'ford' ? 6.8 : 2.8;
      if (u.heroKey !== 'liuBei' && this.battleTerrain !== 'desert' && this.battleTerrain !== 'plain') {
        if (Math.abs(u.z - creekCenterZ(u.x)) < riverBand && getRoadDistance(u.x, u.z) > 3.6) {
          terrainMult *= 0.76;
        }
      }
      if (u.type === 'Cavalry') terrainMult *= this.terrainRule?.cavSpeedMult ?? 1.0;
      const move = Math.min(dist, u.speed * speedMult * terrainMult * dt);
      u.x += (dx / dist) * move;
      u.z += (dz / dist) * move;
      u.yaw = Math.atan2(dx, dz);
      u.speedNow = u.speed * speedMult * terrainMult;
      u.animPhase += dt * (u.type === 'Cavalry' || u.isHero ? 12 : 9.5);
    },

    applyDamage(target, rawDmg, isArrow = false, attackerType = null, isCrit = false) {
      if (!target.alive) return;
      const counter = attackerType ? getCounterInfo(attackerType, target.type) : { mult: 1.0, label: null };
      let def = target.def;
      if (target.type === 'Infantry' || target.type === 'Archer') {
        def *= this.terrainRule?.infDefMult ?? 1.0;
      }
      const willDef = getWillMult(target.team === 'ally' ? this.allyWill : this.enemyWill).def;
      def *= willDef;
      if (target.confuseTimer > 0) def *= 0.8;
      if (target.team === 'ally') {
        const f = FORMATIONS[this.formation];
        def *= f.defMult * (isArrow ? f.arrowDefMult : 1.0);
        if (this.rallyTimer > 0) def *= SKILLS.rally.defMult;
      }
      let atkTerrainMult = 1.0;
      if (attackerType === 'Cavalry') atkTerrainMult = this.terrainRule?.cavAtkMult ?? 1.0;
      else if (attackerType === 'Archer') atkTerrainMult = this.terrainRule?.archAtkMult ?? 1.0;
      const finalDmg = Math.max(2, (rawDmg * counter.mult * atkTerrainMult) / def);
      target.hp -= finalDmg;
      target.hitFlash = 0.14;

      if (!isCrit && counter.mult > 1.0 && this.time - lastCounterToast > 0.28) {
        lastCounterToast = this.time;
        if (attackerType) this.counterHits++;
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
          target.isHero ? 20 : 6,
          color,
          target.isHero ? 5.8 : 3.2,
        );
        if (target.isHero && target.team === 'enemy') {
          const bossName = OFFICERS[this.stage.bossKey].name;
          this.changeWill('enemy', -25);
          this.changeWill('ally', 18);
          this.emit('toast', { text: `击斩敌将「${bossName}」！敌军气力大挫！`, tone: 'jade' });
        }
      }
    },

    performMeleeHit(attacker, target, dmg) {
      let finalDmg = dmg;
      let isCrit = false;

      if (attacker.isHero) {
        const hk = attacker.heroKey;
        const targetWar = target.isHero ? OFFICERS[target.heroKey]?.war ?? 70 : 50;
        if (hk === 'guanYu' && (targetWar < 97 || Math.random() < 0.42)) {
          isCrit = true;
          finalDmg *= 1.55;
          this.critCount++;
          this.changeWill('enemy', -4);
          this.changeWill('ally', 3);
          this.emit('crit', {});
          this.emit('floatText', { x: target.x, y: getTerrainHeight(target.x, target.z) + 3.0, z: target.z, text: '神将暴击!', kind: 'hero' });
          this.emit('cutin', {
            officerId: 'guanYu',
            char: '关',
            name: '关羽',
            skill: '神将暴击',
            quote: OFFICERS.guanYu.critQuote,
            tone: 'ally',
          });
        } else if (hk === 'zhangFei') {
          this.changeWill('enemy', -3);
          if (Math.random() < 0.55) {
            isCrit = true;
            finalDmg *= 1.45;
            this.critCount++;
            this.emit('crit', {});
            this.emit('floatText', { x: target.x, y: getTerrainHeight(target.x, target.z) + 3.0, z: target.z, text: '斗神暴击!', kind: 'hero' });
            this.emit('cutin', {
              officerId: 'zhangFei',
              char: '张',
              name: '张飞',
              skill: '斗神 · 威风',
              quote: OFFICERS.zhangFei.critQuote,
              tone: 'ally',
            });
          }
        } else if (hk === 'luBu' && Math.random() < 0.55) {
          isCrit = true;
          finalDmg *= 1.5;
          this.changeWill('ally', -3);
          this.emit('crit', {});
          this.emit('floatText', { x: target.x, y: getTerrainHeight(target.x, target.z) + 3.0, z: target.z, text: '飞将暴击!', kind: 'fire' });
        } else if (hk === 'huaXiong') {
          this.changeWill('ally', -2);
          const dx = target.x - attacker.x;
          const dz = target.z - attacker.z;
          const d = Math.hypot(dx, dz) || 1;
          if (!target.immobile) {
            target.x += (dx / d) * 0.9;
            target.z += (dz / d) * 0.9;
          }
        }
      }

      this.applyDamage(target, finalDmg, false, attacker.type, isCrit);
      const y = getTerrainHeight(target.x, target.z) + (target.elevOffset || 0) + 1.2;
      this.spawnBurst((attacker.x + target.x) * 0.5, y, (attacker.z + target.z) * 0.5, isCrit ? 7 : 3, isCrit ? 0xffe69c : 0xf2d179, isCrit ? 4.2 : 2.8);
      if (attacker.isHero && attacker.team === 'ally') {
        const col = attacker.heroKey === 'guanYu' ? 0x62ffd0 : attacker.heroKey === 'zhangFei' ? 0xffc65a : 0xffe69c;
        this.emit('heroSlash', { x: attacker.x, z: attacker.z, yaw: attacker.yaw, color: col, scale: isCrit ? 1.55 : 1.05 });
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
        this.emit('toast', { text: '城门木梁龟裂！火计可加速焚毁', tone: 'warn' });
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

    fireArrow(shooter, tx, tz, dmg, isFire = false) {
      if (this.arrows.length >= 160) return;
      const sx = shooter.x;
      const sy = getTerrainHeight(sx, shooter.z) + (shooter.elevOffset || 0) + 1.6;
      const sz = shooter.z;
      const ty = getTerrainHeight(tx, tz) + 1.1;
      const dx = tx - sx;
      const dz = tz - sz;
      const dist = Math.hypot(dx, dz);
      const speed = isFire ? 28 : 26;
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
        isFire,
        life: flight + 0.35,
        targetGate: shooter.team === 'ally' && Math.hypot(tx - WORLD.gateHitPos.x, tz - WORLD.gateHitPos.z) < 5.5,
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

      if (this.battleTerrain === 'siege') {
        const inWallSpan = u.x > WORLD.wallLeftX - 3.6 && u.x < WORLD.wallRightX + 3.6;
        const inGateGap = Math.abs(u.x) < WORLD.gateHalfWidth - 0.5;
        if (inWallSpan && !(inGateGap && this.gateHp <= 0)) {
          const minZ = WORLD.wallZ + 3.2;
          if (u.z < minZ && u.z > WORLD.wallZ - 3.0) {
            u.z = u.z >= WORLD.wallZ ? minZ : WORLD.wallZ - 3.0;
          }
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
          : null) || findNearestUnit(this, brother.x, brother.z, 'enemy', searchR, prefer);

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
            this.damageGate(brother.atk * atkMult * form.gateBonus * (this.strategist.siegeBonusMult || 1.0) * 1.4);
            brother.atkTimer = brother.atkCd * atkCdMult;
            brother.attackLunge = 1.0;
          }
        } else {
          this.steerUnitToward(
            brother,
            WORLD.gateHitPos.x + (brother.heroKey === 'guanYu' ? 2.2 : -2.2),
            WORLD.gateHitPos.z + 1.2,
            dt,
            speedMult * 1.1,
          );
        }
      } else {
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
      if (this.phase !== 'playing' || this.paused) {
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
      if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      if (this.confuseCooldown > 0) this.confuseCooldown = Math.max(0, this.confuseCooldown - dt);

      // Base allied morale recovery + Drum Platform (军乐台) aura
      const hero = this.allyHero;
      this.allyNearDrum = false;
      if (hero?.alive) {
        const distDrum = Math.hypot(hero.x - WORLD.drumPos.x, hero.z - WORLD.drumPos.z);
        this.allyNearDrum = distDrum <= WORLD.drumRadius;
      }
      const drumRate = this.allyNearDrum ? 6.0 * (this.strategist.drumGainMult || 1.0) : 0;
      this.changeWill('ally', (2.2 + drumRate) * dt);
      if (this.allyNearDrum && hero?.alive && hero.hp < hero.maxHp) {
        hero.hp = Math.min(hero.maxHp, hero.hp + 9 * dt);
      }

      // Check Officer Duel trigger proximity
      if (!this.duelDone && this.enemyHero?.alive) {
        const eh = this.enemyHero;
        let minD = Infinity;
        for (const cand of [this.allyHero, this.guanYu, this.zhangFei]) {
          if (cand?.alive) {
            minD = Math.min(minD, Math.hypot(cand.x - eh.x, cand.z - eh.z));
          }
        }
        if (minD < 14) this.duelAvailable = true;
        else if (minD > 20) this.duelAvailable = false;
      } else {
        this.duelAvailable = false;
      }

      // Update active burning Fire Zones
      for (let i = this.fireZones.length - 1; i >= 0; i--) {
        const fz = this.fireZones[i];
        fz.life -= dt;
        if (fz.life <= 0) {
          this.fireZones.splice(i, 1);
          continue;
        }
        fz.tickTimer -= dt;
        if (fz.tickTimer <= 0) {
          fz.tickTimer = 0.55;
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * fz.radius * 0.75;
          const fx = fz.x + Math.cos(a) * r;
          const fzP = fz.z + Math.sin(a) * r;
          this.spawnBurst(fx, getTerrainHeight(fx, fzP) + 0.8, fzP, 2, 0xff7728, 3.2);

          for (let j = 0; j < this.units.length; j++) {
            const u = this.units[j];
            if (!u.alive || u.team !== 'enemy' || u.immobile) continue;
            if (Math.hypot(u.x - fz.x, u.z - fz.z) <= fz.radius) {
              this.applyDamage(u, STRATAGEMS.fire.dps * 0.55 * (this.terrainRule?.fireMult ?? 1.0), false, null);
              if (u.alive) u.burnTimer = 1.6;
            }
          }
          if (this.gateHp > 0 && Math.hypot(fz.x - WORLD.gateHitPos.x, fz.z - WORLD.gateHitPos.z) <= fz.radius + 3.2) {
            this.damageGate(STRATAGEMS.fire.gateDps * 0.55 * (this.strategist.siegeBonusMult || 1.0));
          }
        }
      }

      // Periodic smoke dust when gate is critically damaged
      if (this.gateHp > 0 && this.gateHp / this.gateMaxHp < 0.35) {
        this.smokeTimer -= dt;
        if (this.smokeTimer <= 0) {
          this.smokeTimer = 0.38;
          this.spawnBurst((Math.random() - 0.5) * 6.5, getTerrainHeight(0, WORLD.wallZ) + 2.8, WORLD.wallZ + 1.0, 2, 0x9b8f7e, 2.2);
        }
      }

      // Subtle rising warm embers from fortress braziers
      this.emberTimer = (this.emberTimer || 0) - dt;
      if (this.emberTimer <= 0) {
        this.emberTimer = 0.44;
        const bx = Math.random() < 0.5 ? -6.4 : 6.4;
        const bz = WORLD.wallZ + 3.2;
        const by = getTerrainHeight(bx, bz) + 2.05;
        this.spawnBurst(bx, by, bz, 1, Math.random() < 0.5 ? 0xffae3d : 0xff7728, 2.3);
      }

      // Hoof dust puffs behind galloping cavalry & heroes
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
      const willMult = getWillMult(this.allyWill);
      const chargeActive = this.chargeTimer > 0 && this.formation === 'wedge';
      const rallyActive = this.rallyTimer > 0;
      const atkMult = form.atkMult * willMult.atk * (chargeActive ? SKILLS.charge.atkMult : 1.0);
      const speedMult = form.speedMult * willMult.spd * (chargeActive ? SKILLS.charge.speedMult : 1.0);
      const atkCdMult = rallyActive ? 1.0 / SKILLS.rally.atkSpeedMult : 1.0;
      const siegeMult = this.strategist.siegeBonusMult || 1.0;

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
        if (u.confuseTimer > 0) u.confuseTimer = Math.max(0, u.confuseTimer - dt);
        if (u.burnTimer > 0) u.burnTimer = Math.max(0, u.burnTimer - dt);
        if (u.attackLunge > 0) u.attackLunge = Math.max(0, u.attackLunge - dt * 5);
      }

      // 1) Update Liu Bei hero movement & auto-attack (遁走 ignores creek slow!)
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
          this.damageGate(hero.atk * atkMult * form.gateBonus * siegeMult * (chargeActive ? SKILLS.charge.gateBonus : 1.0) * 1.45);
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
              this.fireArrow(u, tx, tz, u.atk * atkMult, false);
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
                  this.damageGate(u.atk * atkMult * form.gateBonus * siegeMult * SKILLS.charge.gateBonus);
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
            this.fireArrow(u, target.x, target.z, u.atk * atkMult, this.formation === 'snake' && this.chargeTimer > 0);
            u.atkTimer = u.atkCd * atkCdMult;
            u.attackLunge = 0.55;
          } else if (!target && this.gateHp > 0 && gateDist <= u.range && u.atkTimer <= 0 && !playerMoving) {
            u.yaw = Math.atan2(WORLD.gateHitPos.x - u.x, WORLD.gateHitPos.z - u.z);
            this.fireArrow(u, WORLD.gateHitPos.x, WORLD.gateHitPos.z, u.atk * atkMult * 0.85, this.formation === 'snake' && this.chargeTimer > 0);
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
                this.damageGate(u.atk * atkMult * form.gateBonus * siegeMult);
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

      // 4) Spatial hash crowd separation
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

      // 5) Update parabolic arrows (fire arrows can ignite Fire Orbs & burn the gate!)
      for (let i = this.arrows.length - 1; i >= 0; i--) {
        const a = this.arrows[i];
        a.life -= dt;
        a.vy -= 19.6 * dt;
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        a.z += a.vz * dt;

        let remove = a.life <= 0 || a.y <= getTerrainHeight(a.x, a.z);
        if (a.isFire) {
          for (const orb of this.fireOrbs) {
            if (orb.alive && Math.hypot(orb.x - a.x, orb.z - a.z) < 4.2 && a.y < getTerrainHeight(orb.x, orb.z) + 4.5) {
              this.detonateFireOrb(orb);
              this.emit('fire', {});
              this.emit('toast', { text: '火矢引爆火球！连锁燃爆敌军！', tone: 'warn' });
              remove = true;
              break;
            }
          }
        }
        if (!remove && a.targetGate && this.gateHp > 0 && Math.hypot(a.x - WORLD.gateHitPos.x, a.z - WORLD.gateHitPos.z) < 4.4 && a.z <= WORLD.wallZ + 2.8) {
          this.damageGate(a.dmg * (a.isFire ? 1.25 : 0.72) * siegeMult);
          if (a.isFire) this.spawnFireZone(WORLD.gateHitPos.x, WORLD.gateHitPos.z + 1.0, 5.2, 4.0);
          remove = true;
        }
        if (!remove) {
          const hitTeam = a.team === 'ally' ? 'enemy' : 'ally';
          for (let j = 0; j < this.units.length; j++) {
            const u = this.units[j];
            if (!u.alive || u.team !== hitTeam) continue;
            const unitY = getTerrainHeight(u.x, u.z) + (u.elevOffset || 0) + 1.2;
            if (Math.hypot(u.x - a.x, u.z - a.z) < u.radius + 0.58 && Math.abs(a.y - unitY) < 2.2) {
              this.applyDamage(u, a.dmg * (a.isFire ? 1.28 : 1.0), true, a.shooterType);
              if (a.isFire && u.alive) u.burnTimer = 2.0;
              remove = true;
              break;
            }
          }
        }
        if (remove) this.arrows.splice(i, 1);
      }

      // 6) Update particles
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

      // 7) Outpost flag capture logic (western outpost in siege, northern camp in field battles)
      const activeFlag = this.getActiveFlagPos();
      let allyPower = 0;
      let enemyPower = 0;
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (!u.alive || u.immobile) continue;
        if (Math.hypot(u.x - activeFlag.x, u.z - activeFlag.z) <= WORLD.flagRadius) {
          const w = u.isHero ? 3 : 1;
          if (u.team === 'ally') allyPower += w;
          else enemyPower += w;
        }
      }
      this.flagContested = allyPower > 0 && enemyPower > 0;
      this.flagAllyDom = allyPower > enemyPower;

      if (allyPower > enemyPower) {
        this.flagCapture = Math.min(1.0, this.flagCapture + dt * (0.15 + Math.min(0.14, (allyPower - enemyPower) * 0.02)));
        if (!this.flagSupplyCut && this.flagCapture >= 0.5) {
          this.flagSupplyCut = true;
          this.changeWill('enemy', -25);
          this.changeWill('ally', 18);
          this.emit('cutin', {
            officerId: 'liuBei',
            char: '刘',
            name: '刘备',
            skill: '断粮袭营',
            quote: '已袭夺敌军大旗半数，敌军气力大减 -25！',
            tone: 'ally',
            force: true,
          });
          this.emit('toast', { text: '断粮袭营！敌军气力 -25！', tone: 'jade' });
        }
        if (this.flagCapture >= 1.0 && this.phase === 'playing') {
          this.victoryType = 'flag';
          this.phase = 'victory';
          this.spawnBurst(activeFlag.x, getTerrainHeight(activeFlag.x, activeFlag.z) + 4, activeFlag.z, 26, 0x35ab7f, 6.8);
          this.emit('victory', { type: 'flag' });
        }
      } else if (enemyPower > allyPower && this.flagCapture > 0) {
        this.flagCapture = Math.max(0, this.flagCapture - dt * 0.08);
      }

      // Desert sandstorm drains morale gradually on both sides
      if (this.terrainRule?.willDrainPerSec > 0) {
        this.changeWill('ally', -this.terrainRule.willDrainPerSec * dt);
        this.changeWill('enemy', -this.terrainRule.willDrainPerSec * 0.8 * dt);
      }

      // 8) Recount armies & check victory (field battle annihilation) / defeat
      this.recountUnits();
      if (
        this.phase === 'playing' &&
        this.battleTerrain !== 'siege' &&
        (this.enemyAliveCount === 0 || (!this.enemyHero?.alive && this.enemyAliveCount <= 3))
      ) {
        this.victoryType = 'flag';
        this.phase = 'victory';
        this.emit('victory', { type: 'field' });
      }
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

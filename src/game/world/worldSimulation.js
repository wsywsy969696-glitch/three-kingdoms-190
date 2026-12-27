import { ALL_SETTLEMENTS, FACTIONS, generateChinaGrid, TERRAIN_META } from './chinaData.js';
import {
  computeReachableHexes,
  getHexNeighbors,
  hexDistance,
  hexKey,
  hexToWorld,
  reconstructPath,
} from './hexMath.js';

const UNIT_TYPES = {
  Cavalry: { name: '骑兵', maxMp: 5.2, atk: 1.18, def: 0.95 },
  Infantry: { name: '枪兵', maxMp: 4.0, atk: 1.0, def: 1.18 },
  Archer: { name: '弓兵', maxMp: 3.8, atk: 1.08, def: 0.88 },
};

export const CITY_FACILITIES = [
  { id: 'market', name: '市场', maxLv: 3, baseCost: 280, desc: '每级每旬产金 +110' },
  { id: 'farm', name: '农场', maxLv: 3, baseCost: 260, desc: '每级每旬产粮 +420' },
  { id: 'barracks', name: '兵舍', maxLv: 3, baseCost: 300, desc: '征兵+600 · 回城伤兵恢复+8%' },
  { id: 'smithy', name: '锻冶厂', maxLv: 3, baseCost: 320, desc: '出征枪/弓战力 +12%/级' },
  { id: 'stable', name: '厩舍', maxLv: 3, baseCost: 320, desc: '骑兵战力+12% · 行动力+0.5/级' },
  { id: 'walls', name: '城防工坊', maxLv: 3, baseCost: 280, desc: '城防上限+400 · 自动修防' },
];

export const CORE_OFFICERS = {
  liuBei: { key: 'liuBei', name: '刘备', char: '刘', war: 74, lead: 78, int: 76, pol: 82, cha: 99, skill: '仁德' },
  guanYu: { key: 'guanYu', name: '关羽', char: '关', war: 97, lead: 95, int: 75, pol: 62, cha: 93, skill: '神将' },
  zhangFei: { key: 'zhangFei', name: '张飞', char: '张', war: 98, lead: 85, int: 30, pol: 22, cha: 45, skill: '斗神' },
  jianYong: { key: 'jianYong', name: '简雍', char: '简', war: 42, lead: 62, int: 72, pol: 68, cha: 76, skill: '鼓舞' },
  miZhu: { key: 'miZhu', name: '糜竺', char: '糜', war: 36, lead: 58, int: 78, pol: 88, cha: 74, skill: '补给' },
};

export const WANDERING_OFFICERS = [
  { key: 'zhaoYun', name: '赵云', char: '赵', war: 96, lead: 91, int: 76, pol: 65, cha: 81, skill: '洞察' },
  { key: 'xuShu', name: '徐庶', char: '徐', war: 64, lead: 84, int: 93, pol: 80, cha: 82, skill: '军师' },
  { key: 'sunQian', name: '孙乾', char: '孙', war: 36, lead: 52, int: 76, pol: 82, cha: 84, skill: '连环' },
  { key: 'chenDao', name: '陈到', char: '陈', war: 82, lead: 80, int: 65, pol: 52, cha: 70, skill: '白毦' },
  { key: 'maLiang', name: '马良', char: '良', war: 34, lead: 46, int: 87, pol: 89, cha: 85, skill: '白眉' },
  { key: 'weiYan', name: '魏延', char: '魏', war: 92, lead: 85, int: 69, pol: 49, cha: 45, skill: '奇袭' },
];

const ALL_OFFICER_MAP = {
  ...CORE_OFFICERS,
  ...Object.fromEntries(WANDERING_OFFICERS.map((o) => [o.key, o])),
};

const DEKAD_NAMES = ['上旬', '中旬', '下旬'];

export function formatTurnDate(turn) {
  const idx = Math.max(0, turn - 1);
  const dekad = idx % 3;
  const totalMonths = Math.floor(idx / 3);
  const month = (totalMonths % 12) + 1;
  const year = 190 + Math.floor(totalMonths / 12);
  return `${year}年${month}月${DEKAD_NAMES[dekad]}`;
}

export function mapHexToBattleTerrain(terrain) {
  if (terrain === 'forest') return 'forest';
  if (terrain === 'ford' || terrain === 'water') return 'ford';
  if (terrain === 'desert') return 'desert';
  return 'plain';
}

export function createWorldSimulation(onEvent = () => {}) {
  let nextArmyId = 1;

  const sim = {
    grid: generateChinaGrid(),
    turn: 1,
    factions: {},
    settlements: [],
    settlementMap: new Map(),
    armies: [],
    wanderingPool: [],
    chronicle: [],
    floatEvents: [],

    selectedHex: null,
    selectedArmyId: null,
    selectedCityId: null,
    reachableData: { reachable: new Map(), attackable: new Map() },
    previewPath: [],
    pendingEngage: null, // { kind: 'city'|'army', armyId, cityId?, targetArmyId?, terrain }
    campaignWon: false,
    busy: false,

    emit(type, payload = {}) {
      onEvent(type, payload);
    },

    addChronicle(text) {
      this.chronicle.unshift({ turn: this.turn, text });
      if (this.chronicle.length > 16) this.chronicle.length = 16;
      this.emit('chronicle', { text, date: formatTurnDate(this.turn) });
    },

    spawnFloat(col, row, text, color = '#ffe28c') {
      const wp = hexToWorld(col, row);
      this.floatEvents.push({ x: wp.x, z: wp.z, text, color, life: 1.4, maxLife: 1.4 });
    },

    getSettlement(id) {
      return this.settlementMap.get(id) || null;
    },

    getArmy(id) {
      return this.armies.find((a) => a.id === id && a.troops > 0) || null;
    },

    getArmyAt(col, row) {
      return this.armies.find((a) => a.troops > 0 && a.col === col && a.row === row) || null;
    },

    getSettlementAt(col, row) {
      const id = this.grid.settlementsByKey.get(hexKey(col, row));
      return id ? this.getSettlement(id) : null;
    },

    getFaction(id) {
      return this.factions[id] || FACTIONS.neutral;
    },

    getCityIncomePreview(city) {
      const f = city.facilities || {};
      const orderMult = 0.65 + (city.order ?? 85) / 280;
      const gold = Math.round((45 + city.commerce * 1.4 + (f.market || 0) * 110) * orderMult);
      const food = Math.round((160 + city.farm * 4.5 + (f.farm || 0) * 420) * orderMult);
      return { gold, food };
    },

    getFacilityUpgradeCost(city, facId) {
      const def = CITY_FACILITIES.find((d) => d.id === facId);
      if (!def) return 9999;
      const curLv = city.facilities?.[facId] || 0;
      let cost = def.baseCost * (curLv + 1);
      // High-politics stationed officer grants 15% discount (名臣监造)
      if ((city.officers || []).some((o) => o.pol >= 80)) {
        cost = Math.round(cost * 0.85);
      }
      return cost;
    },

    getPlayerTotals() {
      let cities = 0;
      let totalTroops = 0;
      for (const s of this.settlements) {
        if (s.faction === 'liuBei') {
          if (s.size !== 'pass') cities++;
          totalTroops += s.troops;
        }
      }
      for (const a of this.armies) {
        if (a.faction === 'liuBei' && a.troops > 0) totalTroops += a.troops;
      }
      const f = this.factions.liuBei;
      return {
        cities,
        totalCities: 42,
        gold: f?.gold ?? 0,
        food: f?.food ?? 0,
        troops: totalTroops,
      };
    },

    getStationedOfficers(cityId) {
      const city = this.getSettlement(cityId);
      return city ? city.officers || [] : [];
    },

    getNearbyAllyCity(armyId) {
      const army = this.getArmy(armyId);
      if (!army || army.faction !== 'liuBei') return null;
      return (
        this.settlements.find((s) => s.faction === 'liuBei' && hexDistance(army, s) === 0) ||
        this.settlements.find((s) => s.faction === 'liuBei' && hexDistance(army, s) === 1) ||
        null
      );
    },

    spawnArmy({ faction, officerKey = null, officerName, char, unitType = 'Cavalry', troops = 5000, col, row, war = 75, lead = 75, int = 60, pol = 50, cha = 60, mpBonus = 0, atkBonus = 1.0 }) {
      const ut = UNIT_TYPES[unitType] || UNIT_TYPES.Cavalry;
      const wp = hexToWorld(col, row);
      const maxMp = ut.maxMp + mpBonus;
      const army = {
        id: nextArmyId++,
        faction,
        officerKey,
        officerName,
        char: char || FACTIONS[faction]?.char || '军',
        unitType,
        troops,
        maxTroops: troops,
        will: 100,
        mp: maxMp,
        maxMp,
        war,
        lead,
        int,
        pol,
        cha,
        atkBonus,
        col,
        row,
        visualX: wp.x,
        visualZ: wp.z,
        yaw: Math.PI,
        moveQueue: [],
        moveProgress: 0,
        moveFrom: null,
        moveTo: null,
        bobPhase: Math.random() * Math.PI * 2,
        afterMoveCallback: null,
      };
      this.armies.push(army);
      return army;
    },

    reset() {
      nextArmyId = 1;
      this.turn = 1;
      this.factions = {};
      for (const [id, f] of Object.entries(FACTIONS)) {
        this.factions[id] = {
          ...f,
          gold: id === 'liuBei' ? 2400 : id === 'dongZhuo' ? 4000 : 1800,
          food: id === 'liuBei' ? 12000 : id === 'dongZhuo' ? 24000 : 10000,
        };
      }

      this.wanderingPool = WANDERING_OFFICERS.map((o) => ({ ...o, stamina: 100 }));

      this.settlements = ALL_SETTLEMENTS.map((s) => {
        const isPingyuan = s.id === 'pingyuan';
        return {
          ...s,
          maxDefense: s.defense,
          will: s.faction === 'dongZhuo' ? 88 : 80,
          order: isPingyuan ? 88 : 80,
          facilities: isPingyuan
            ? { market: 1, farm: 1, barracks: 1, smithy: 0, stable: 1, walls: 0 }
            : { market: s.size === 'capital' ? 2 : 1, farm: 1, barracks: 1, smithy: 0, stable: 0, walls: 0 },
          officers: isPingyuan
            ? [
                { ...CORE_OFFICERS.guanYu, stamina: 100 },
                { ...CORE_OFFICERS.zhangFei, stamina: 100 },
                { ...CORE_OFFICERS.jianYong, stamina: 100 },
                { ...CORE_OFFICERS.miZhu, stamina: 100 },
              ]
            : [],
        };
      });
      this.settlementMap = new Map();
      for (const s of this.settlements) {
        this.settlementMap.set(s.id, s);
      }

      this.armies = [];
      this.chronicle = [];
      this.floatEvents = [];
      this.campaignWon = false;
      this.busy = false;
      this.pendingEngage = null;
      this.previewPath = [];

      // Player starting field army next to Pingyuan (can either march out OR recall into Pingyuan immediately!)
      const liuArmy = this.spawnArmy({
        faction: 'liuBei',
        officerKey: 'liuBei',
        officerName: '刘备',
        char: '刘',
        unitType: 'Cavalry',
        troops: 6000,
        col: 24,
        row: 9,
        war: 74,
        lead: 78,
        int: 76,
        pol: 82,
        cha: 99,
      });

      // Iconic AD 190 rival field armies across varied terrains (plain/forest/ford/desert!)
      this.spawnArmy({ faction: 'dongZhuo', officerKey: 'huaXiong', officerName: '华雄', char: '华', unitType: 'Cavalry', troops: 5500, col: 20, row: 12, war: 92, lead: 86 });
      this.spawnArmy({ faction: 'dongZhuo', officerKey: 'luBu', officerName: '吕布', char: '吕', unitType: 'Cavalry', troops: 7200, col: 18, row: 12, war: 100, lead: 90 });
      this.spawnArmy({ faction: 'caoCao', officerName: '夏侯惇', char: '曹', unitType: 'Cavalry', troops: 5200, col: 21, row: 12, war: 90, lead: 84 });
      this.spawnArmy({ faction: 'yuanShao', officerName: '颜良', char: '袁', unitType: 'Infantry', troops: 6200, col: 25, row: 8, war: 93, lead: 86 });
      this.spawnArmy({ faction: 'sunJian', officerName: '孙坚', char: '孙', unitType: 'Infantry', troops: 5800, col: 20, row: 23, war: 91, lead: 92 });
      this.spawnArmy({ faction: 'liuBiao', officerName: '黄忠', char: '表', unitType: 'Archer', troops: 5000, col: 17, row: 17, war: 93, lead: 86 });
      this.spawnArmy({ faction: 'gongsunZan', officerName: '赵云', char: '公', unitType: 'Cavalry', troops: 5200, col: 24, row: 6, war: 96, lead: 91 });

      this.selectedArmyId = liuArmy.id;
      this.selectedCityId = null;
      this.selectedHex = { col: liuArmy.col, row: liuArmy.row };
      this.recomputeReachable();
      this.addChronicle('初平元年1月上旬：可指挥刘备军出征遇敌触发多地形3D战斗，或点击回城休整/建设平原内政！');
    },

    recomputeReachable() {
      const army = this.getArmy(this.selectedArmyId);
      if (!army || army.faction !== 'liuBei' || army.mp < 0.75) {
        this.reachableData = { reachable: new Map(), attackable: new Map() };
        return;
      }

      const blockedSet = new Set();
      const enemyMap = new Map();

      for (const other of this.armies) {
        if (other.troops <= 0 || other.id === army.id) continue;
        const k = hexKey(other.col, other.row);
        if (other.faction === 'liuBei') blockedSet.add(k);
        else enemyMap.set(k, { kind: 'army', id: other.id });
      }

      for (const s of this.settlements) {
        if (s.faction === 'liuBei' || s.faction === 'neutral') continue;
        const k = hexKey(s.col, s.row);
        if (!enemyMap.has(k)) enemyMap.set(k, { kind: 'city', id: s.id });
      }

      this.reachableData = computeReachableHexes(this.grid, army.col, army.row, army.mp, blockedSet, enemyMap);
    },

    selectHex(col, row) {
      if (this.busy) return;
      const k = hexKey(col, row);
      const cell = this.grid.cellMap.get(k);
      if (!cell) return;

      const selectedArmy = this.getArmy(this.selectedArmyId);

      // 1) Attackable enemy army or enemy city
      if (selectedArmy && selectedArmy.faction === 'liuBei') {
        const atkNode = this.reachableData.attackable.get(k);
        if (atkNode) {
          const path = reconstructPath(
            this.reachableData.reachable,
            atkNode.fromCol,
            atkNode.fromRow,
            selectedArmy.col,
            selectedArmy.row,
          );
          const targetArmy = this.getArmyAt(col, row);
          const targetCity = this.getSettlementAt(col, row);

          const after = () => {
            if (targetArmy && targetArmy.faction !== 'liuBei') {
              const tCell = this.grid.cellMap.get(hexKey(targetArmy.col, targetArmy.row));
              const battleTerrain = mapHexToBattleTerrain(tCell?.terrain);
              this.selectedArmyId = selectedArmy.id;
              this.selectedHex = { col: targetArmy.col, row: targetArmy.row };
              this.pendingEngage = {
                kind: 'army',
                armyId: selectedArmy.id,
                targetArmyId: targetArmy.id,
                terrain: battleTerrain,
              };
              this.emit('fieldEngagePrompt', { army: selectedArmy, enemyArmy: targetArmy, terrain: battleTerrain });
              this.emit('stateChange', {});
            } else if (targetCity && targetCity.faction !== 'liuBei') {
              this.selectedCityId = targetCity.id;
              this.selectedHex = { col: targetCity.col, row: targetCity.row };
              this.pendingEngage = { kind: 'city', armyId: selectedArmy.id, cityId: targetCity.id, terrain: 'siege' };
              this.emit('cityEngagePrompt', { army: selectedArmy, settlement: targetCity });
              this.emit('stateChange', {});
            }
          };

          if (path.length > 0) this.moveArmyAlongPath(selectedArmy, path, after);
          else after();
          return;
        }

        // 2) Green reachable movement hex
        const moveNode = this.reachableData.reachable.get(k);
        if (moveNode) {
          const path = reconstructPath(this.reachableData.reachable, col, row, selectedArmy.col, selectedArmy.row);
          if (path.length > 0) {
            this.moveArmyAlongPath(selectedArmy, path, () => {
              this.selectedHex = { col: selectedArmy.col, row: selectedArmy.row };
              this.recomputeReachable();
              this.emit('stateChange', {});
            });
            return;
          }
        }
      }

      // 3) Select army / city / terrain hex
      this.pendingEngage = null;
      this.selectedHex = { col, row };
      const armyHere = this.getArmyAt(col, row);
      const cityHere = this.getSettlementAt(col, row);

      if (armyHere) {
        this.selectedArmyId = armyHere.id;
        this.selectedCityId = cityHere ? cityHere.id : null;
      } else if (cityHere) {
        this.selectedArmyId = null;
        this.selectedCityId = cityHere.id;
      } else {
        this.selectedArmyId = null;
        this.selectedCityId = null;
      }

      this.recomputeReachable();
      this.emit('select', { col, row, army: armyHere, city: cityHere });
      this.emit('stateChange', {});
    },

    moveArmyAlongPath(army, path, onDone = null) {
      if (!path || path.length === 0) {
        onDone?.();
        return;
      }
      this.busy = true;
      this.previewPath = path;
      army.moveQueue = [...path];
      army.moveProgress = 0;
      army.moveFrom = { col: army.col, row: army.row };
      army.moveTo = army.moveQueue.shift();
      army.afterMoveCallback = onDone;
      this.emit('march', {});
    },

    captureSettlement(city, factionId, captureMsg = null) {
      const prev = city.faction;
      city.faction = factionId;
      city.defense = Math.max(Math.round(city.maxDefense * 0.55), 800);
      city.troops = Math.max(city.troops, 1600);
      city.order = Math.max(55, city.order - 15);
      const fName = FACTIONS[factionId]?.name || factionId;
      const msg = captureMsg || `${fName}占领了${city.province}要地【${city.name}】！`;
      this.addChronicle(msg);
      this.spawnFloat(city.col, city.row, `占领 ${city.name}!`, factionId === 'liuBei' ? '#6af7be' : '#ff9a73');

      if (factionId === 'liuBei' && !this.campaignWon) {
        const totals = this.getPlayerTotals();
        if (city.id === 'luoyang' || totals.cities >= 6) {
          this.campaignWon = true;
          this.emit('campaignVictory', {
            reason: city.id === 'luoyang' ? '光复东都洛阳，兴复汉室！' : '雄踞九州六城，霸业已成！',
            cities: totals.cities,
          });
        }
      }
      if (prev === 'liuBei' && this.getPlayerTotals().cities === 0) {
        this.addChronicle('刘备军失尽城池，亟需反攻！');
      }
    },

    resolveFieldSkirmish(attacker, defender) {
      if (!attacker || !defender) return;
      const utA = UNIT_TYPES[attacker.unitType] || UNIT_TYPES.Infantry;
      const utD = UNIT_TYPES[defender.unitType] || UNIT_TYPES.Infantry;
      let counterMult = 1.0;
      if (
        (attacker.unitType === 'Cavalry' && defender.unitType === 'Archer') ||
        (attacker.unitType === 'Archer' && defender.unitType === 'Infantry') ||
        (attacker.unitType === 'Infantry' && defender.unitType === 'Cavalry')
      ) {
        counterMult = 1.3;
      }

      const defCell = this.grid.cellMap.get(hexKey(defender.col, defender.row));
      const terrainBonus = 1 + (TERRAIN_META[defCell?.terrain]?.defBonus || 0);

      const dmgToDef = Math.round(
        Math.max(450, (attacker.troops * 0.28 + attacker.war * 14) * utA.atk * (attacker.atkBonus || 1) * counterMult / (utD.def * terrainBonus)),
      );
      const dmgToAtk = Math.round(
        Math.max(250, (defender.troops * 0.2 + defender.war * 10) * utD.atk / utA.def),
      );

      defender.troops = Math.max(0, defender.troops - dmgToDef);
      attacker.troops = Math.max(0, attacker.troops - dmgToAtk);
      attacker.mp = Math.max(0, attacker.mp - 1.5);
      defender.will = Math.max(10, defender.will - 12);

      this.spawnFloat(defender.col, defender.row, `-${dmgToDef}`, '#ff946b');
      this.spawnFloat(attacker.col, attacker.row, `-${dmgToAtk}`, '#ffe082');
      this.emit('clash', {});

      if (defender.troops <= 0) {
        this.addChronicle(`${attacker.officerName}在野战中击溃${defender.officerName}军！`);
        this.factions[attacker.faction].gold += 220;
        this.factions[attacker.faction].food += 800;
        attacker.will = Math.min(100, attacker.will + 10);
      } else {
        this.addChronicle(`${attacker.officerName}与${defender.officerName}激战，敌损${dmgToDef}兵。`);
      }

      if (attacker.troops <= 0 && attacker.id === this.selectedArmyId) {
        this.selectedArmyId = null;
      }
      this.pendingEngage = null;
      this.armies = this.armies.filter((a) => a.troops > 0);
      this.recomputeReachable();
      this.emit('stateChange', {});
    },

    sandboxAttackCity(armyId, cityId) {
      const army = this.getArmy(armyId);
      const city = this.getSettlement(cityId);
      if (!army || !city || city.faction === army.faction) return false;
      if (hexDistance(army, city) > 1) {
        this.emit('toast', { text: '请先将部队移动至该城相邻六角格！', tone: 'warn' });
        return false;
      }

      const siegeDmg = Math.round(480 + army.troops * 0.14);
      const troopDmg = Math.round(Math.max(500, army.troops * 0.34 + army.lead * 12));
      const counterLoss = Math.round(Math.max(220, city.troops * 0.14));

      city.defense = Math.max(0, city.defense - siegeDmg);
      city.troops = Math.max(0, city.troops - troopDmg);
      army.troops = Math.max(100, army.troops - counterLoss);
      army.mp = 0;

      this.spawnFloat(city.col, city.row, `城防-${siegeDmg} 兵-${troopDmg}`, '#ff946b');
      this.spawnFloat(army.col, army.row, `-${counterLoss}`, '#ffe082');
      this.emit('gateHit', {});

      if (city.troops <= 0 || city.defense <= 0) {
        this.factions[army.faction].gold += 550;
        this.factions[army.faction].food += 2200;
        this.captureSettlement(city, army.faction, `${army.officerName}率军攻破【${city.name}】，缴获大批金粮！`);
        this.pendingEngage = null;
        this.emit('victoryChime', {});
      } else {
        this.addChronicle(`${army.officerName}强攻【${city.name}】，城防剩余${city.defense}、守兵${city.troops}。`);
      }

      this.recomputeReachable();
      this.emit('stateChange', {});
      return true;
    },

    // ---------- Recall Officer & Troops back into Friendly City ----------
    garrisonArmyToCity(armyId, cityId) {
      const army = this.getArmy(armyId);
      const city = this.getSettlement(cityId);
      if (!army || !city || army.faction !== 'liuBei' || city.faction !== 'liuBei') return false;
      if (hexDistance(army, city) > 1) {
        this.emit('toast', { text: '请先靠近我方城池后再回城休整！', tone: 'warn' });
        return false;
      }

      const barracksLv = city.facilities?.barracks || 0;
      const wounded = Math.max(0, (army.maxTroops || army.troops) - army.troops);
      const healed = Math.round(wounded * (0.12 + barracksLv * 0.08));
      const returnTroops = army.troops + healed;

      city.troops = Math.min(25000, city.troops + returnTroops);
      city.will = Math.min(100, Math.max(city.will, Math.round((city.will + army.will) * 0.55)));

      // Return officer cleanly to the city's stationed roster
      if (army.officerKey) {
        const exists = (city.officers || []).some((o) => o.key === army.officerKey);
        if (!exists) {
          const base = ALL_OFFICER_MAP[army.officerKey] || {
            key: army.officerKey,
            name: army.officerName,
            char: army.char,
            war: army.war,
            lead: army.lead,
            int: army.int || 60,
            pol: army.pol || 50,
            cha: army.cha || 60,
            skill: '统御',
          };
          city.officers.push({ ...base, stamina: 100 });
        }
      }

      this.armies = this.armies.filter((a) => a.id !== army.id);
      this.pendingEngage = null;
      this.selectedArmyId = null;
      this.selectedCityId = city.id;
      this.selectedHex = { col: city.col, row: city.row };
      this.recomputeReachable();

      const msg = healed > 0
        ? `${army.officerName}率部回【${city.name}】休整，归队${army.troops}并恢复伤兵${healed}！`
        : `${army.officerName}率部回【${city.name}】休整，可随时更换兵种重出征！`;
      this.addChronicle(msg);
      this.spawnFloat(city.col, city.row, `回城 +${returnTroops}`, '#7ff2c2');
      this.emit('rally', {});
      this.emit('stateChange', {});
      return true;
    },

    dispatchArmy(cityId, { officerKey, unitType = 'Cavalry', troops = 3000 }) {
      const city = this.getSettlement(cityId);
      if (!city || city.faction !== 'liuBei') return null;
      const sendTroops = Math.min(troops, city.troops - 500);
      if (sendTroops < 800) {
        this.emit('toast', { text: '城内可用兵力不足（需至少留守500）！', tone: 'warn' });
        return null;
      }

      const neighbors = getHexNeighbors(city.col, city.row);
      const freeSpot = neighbors.find((nb) => {
        const cell = this.grid.cellMap.get(hexKey(nb.col, nb.row));
        return cell && cell.passable && !this.getArmyAt(nb.col, nb.row) && !this.getSettlementAt(nb.col, nb.row);
      });
      if (!freeSpot) {
        this.emit('toast', { text: '城池四周已被部队占满，请先挪动部队！', tone: 'warn' });
        return null;
      }

      const roster = city.officers || [];
      let offIdx = officerKey ? roster.findIndex((o) => o.key === officerKey) : -1;
      let off;
      if (offIdx >= 0) {
        off = roster.splice(offIdx, 1)[0];
      } else {
        off = { key: null, name: '义军偏将', char: '刘', war: 70, lead: 68, int: 58, pol: 48, cha: 56 };
      }

      const stableLv = city.facilities?.stable || 0;
      const smithyLv = city.facilities?.smithy || 0;
      const mpBonus = unitType === 'Cavalry' ? stableLv * 0.5 : 0;
      const atkBonus = 1.0 + (unitType === 'Cavalry' ? stableLv * 0.12 : smithyLv * 0.12);

      city.troops -= sendTroops;
      this.factions.liuBei.food = Math.max(0, this.factions.liuBei.food - Math.round(sendTroops * 0.25));

      const army = this.spawnArmy({
        faction: 'liuBei',
        officerKey: off.key,
        officerName: off.name,
        char: off.char,
        unitType,
        troops: sendTroops,
        col: freeSpot.col,
        row: freeSpot.row,
        war: off.war,
        lead: off.lead,
        int: off.int,
        pol: off.pol,
        cha: off.cha,
        mpBonus,
        atkBonus,
      });
      army.will = city.will || 90;

      this.selectedArmyId = army.id;
      this.selectedCityId = null;
      this.selectedHex = { col: army.col, row: army.row };
      this.recomputeReachable();
      const buffNote = atkBonus > 1.01 ? `（设施强化+${Math.round((atkBonus - 1) * 100)}%）` : '';
      this.addChronicle(`${off.name}率${UNIT_TYPES[unitType].name}${sendTroops}人自【${city.name}】出征！${buffNote}`);
      this.emit('drum', {});
      this.emit('stateChange', {});
      return army;
    },

    // ---------- San11 Domestic Governance APIs ----------
    upgradeFacility(cityId, facId) {
      const city = this.getSettlement(cityId);
      const def = CITY_FACILITIES.find((d) => d.id === facId);
      const f = this.factions.liuBei;
      if (!city || city.faction !== 'liuBei' || !def) return false;
      const curLv = city.facilities?.[facId] || 0;
      if (curLv >= def.maxLv) {
        this.emit('toast', { text: `${def.name}已达满级 Lv.${def.maxLv}！`, tone: 'info' });
        return false;
      }
      const cost = this.getFacilityUpgradeCost(city, facId);
      if (f.gold < cost) {
        this.emit('toast', { text: `金库不足（升级${def.name}需 ${cost} 金）！`, tone: 'warn' });
        return false;
      }
      f.gold -= cost;
      city.facilities[facId] = curLv + 1;
      if (facId === 'walls') {
        city.maxDefense += 400;
        city.defense = Math.min(city.maxDefense, city.defense + 400);
      } else if (facId === 'market') {
        city.commerce = Math.min(180, city.commerce + 18);
      } else if (facId === 'farm') {
        city.farm = Math.min(180, city.farm + 18);
      }
      this.spawnFloat(city.col, city.row, `${def.name} Lv.${curLv + 1}`, '#ffe17a');
      this.addChronicle(`【${city.name}】扩建${def.name}至 Lv.${curLv + 1}！`);
      this.emit('rally', {});
      this.emit('stateChange', {});
      return true;
    },

    patrolCity(cityId) {
      const city = this.getSettlement(cityId);
      const f = this.factions.liuBei;
      if (!city || city.faction !== 'liuBei') return false;
      if (f.gold < 120) {
        this.emit('toast', { text: '金库不足（巡查需 120 金）！', tone: 'warn' });
        return false;
      }
      f.gold -= 120;
      city.order = Math.min(100, (city.order ?? 80) + 22);
      let bonus = '';
      if (city.order >= 92 && Math.random() < 0.55) {
        f.food += 600;
        bonus = '，百姓感念献粮600';
      }
      this.spawnFloat(city.col, city.row, `治安 ${city.order}`, '#7ff2c2');
      this.addChronicle(`【${city.name}】巡查安民，治安升至 ${city.order}${bonus}。`);
      this.emit('rally', {});
      this.emit('stateChange', {});
      return true;
    },

    searchTalent(cityId) {
      const city = this.getSettlement(cityId);
      const f = this.factions.liuBei;
      if (!city || city.faction !== 'liuBei') return false;
      if (f.gold < 180) {
        this.emit('toast', { text: '金库不足（搜索招贤需 180 金）！', tone: 'warn' });
        return false;
      }
      f.gold -= 180;
      if (this.wanderingPool.length > 0) {
        const picked = this.wanderingPool.shift();
        city.officers.push({ ...picked, stamina: 100 });
        this.spawnFloat(city.col, city.row, `登庸 ${picked.name}!`, '#ffe27a');
        this.addChronicle(`【${city.name}】访得在野名将【${picked.name}（武${picked.war}/智${picked.int}）】倾心来投！`);
        this.emit('victoryChime', {});
      } else {
        f.gold += 360;
        f.food += 1200;
        this.spawnFloat(city.col, city.row, '豪绅献金360/粮1200', '#ffe27a');
        this.addChronicle(`【${city.name}】探访地方豪绅，获赠金 360、粮 1200！`);
        this.emit('rally', {});
      }
      this.emit('stateChange', {});
      return true;
    },

    tradeResources(cityId, mode = 'buyFood') {
      const city = this.getSettlement(cityId);
      const f = this.factions.liuBei;
      if (!city || city.faction !== 'liuBei') return false;
      if (mode === 'buyFood') {
        if (f.gold < 200) {
          this.emit('toast', { text: '金库不足（买粮需 200 金）！', tone: 'warn' });
          return false;
        }
        f.gold -= 200;
        f.food += 1400;
        this.spawnFloat(city.col, city.row, '粮草 +1400', '#8ef5c4');
        this.addChronicle(`【${city.name}】以金 200 购入军粮 1400。`);
      } else {
        if (f.food < 1400) {
          this.emit('toast', { text: '粮仓不足（卖粮需 1400 粮）！', tone: 'warn' });
          return false;
        }
        f.food -= 1400;
        f.gold += 180;
        this.spawnFloat(city.col, city.row, '金库 +180', '#ffe17a');
        this.addChronicle(`【${city.name}】售出余粮 1400，换得军资 180 金。`);
      }
      this.emit('drum', {});
      this.emit('stateChange', {});
      return true;
    },

    recruitCity(cityId) {
      const city = this.getSettlement(cityId);
      const f = this.factions.liuBei;
      if (!city || city.faction !== 'liuBei') return false;
      if (f.gold < 350) {
        this.emit('toast', { text: '金库不足（征兵需 350 金）！', tone: 'warn' });
        return false;
      }
      f.gold -= 350;
      const barracksLv = city.facilities?.barracks || 0;
      const hasLiu = (city.officers || []).some((o) => o.key === 'liuBei');
      const gain = Math.round((1500 + barracksLv * 600) * (hasLiu ? 1.2 : 1.0));
      city.troops = Math.min(25000, city.troops + gain);
      city.order = Math.max(30, (city.order ?? 80) - 6);
      city.will = Math.max(60, city.will - 5);
      this.spawnFloat(city.col, city.row, `征兵 +${gain}`, '#6ef5bf');
      this.addChronicle(`【${city.name}】招募义勇，增兵 ${gain}（治安 ${city.order}）。`);
      this.emit('drum', {});
      this.emit('stateChange', {});
      return true;
    },

    developCity(cityId) {
      const city = this.getSettlement(cityId);
      const f = this.factions.liuBei;
      if (!city || city.faction !== 'liuBei') return false;
      if (f.gold < 300) {
        this.emit('toast', { text: '金库不足（开发需 300 金）！', tone: 'warn' });
        return false;
      }
      f.gold -= 300;
      city.commerce = Math.min(180, city.commerce + 25);
      city.farm = Math.min(180, city.farm + 25);
      this.spawnFloat(city.col, city.row, '商农 +25', '#ffe17a');
      this.addChronicle(`【${city.name}】兴修商农，商业 ${city.commerce} / 农业 ${city.farm}。`);
      this.emit('rally', {});
      this.emit('stateChange', {});
      return true;
    },

    drillCity(cityId) {
      const city = this.getSettlement(cityId);
      const f = this.factions.liuBei;
      if (!city || city.faction !== 'liuBei') return false;
      if (f.gold < 150) {
        this.emit('toast', { text: '金库不足（治军需 150 金）！', tone: 'warn' });
        return false;
      }
      f.gold -= 150;
      city.will = 100;
      city.defense = Math.min(city.maxDefense, city.defense + 300);
      this.spawnFloat(city.col, city.row, '士气100 城防+300', '#96ffd6');
      this.addChronicle(`【${city.name}】整肃军纪，士气恢复 100、城防 +300。`);
      this.emit('rally', {});
      this.emit('stateChange', {});
      return true;
    },

    restArmy(armyId) {
      const army = this.getArmy(armyId);
      if (!army || army.faction !== 'liuBei') return false;
      army.will = Math.min(100, army.will + 18);
      army.mp = 0;
      this.spawnFloat(army.col, army.row, '气力 +18', '#96ffd6');
      this.emit('rally', {});
      this.recomputeReachable();
      this.emit('stateChange', {});
      return true;
    },

    // ---------- 3D Battle Context Builders (Siege + 4 Field Terrains!) ----------
    build3DBattleContext(armyId, cityId) {
      const army = this.getArmy(armyId);
      const city = this.getSettlement(cityId);
      if (!army || !city) return null;
      const isLuBu = city.bossKey === 'luBu' || city.id === 'luoyang';
      const isHuaXiong = city.bossKey === 'huaXiong' || city.id === 'hulao';
      return {
        kind: 'city',
        battleTerrain: 'siege',
        cityId: city.id,
        cityName: city.name,
        plaque: city.size === 'pass' ? `${city.name}` : `${city.name}雄关`,
        bossKey: isLuBu ? 'luBu' : 'huaXiong',
        bossName: city.bossName || (isLuBu ? '吕布' : '华雄'),
        bossChar: isLuBu ? '吕' : isHuaXiong ? '华' : this.getFaction(city.faction).char,
        factionName: this.getFaction(city.faction).name,
        allyArmyId: army.id,
        allyUnitType: army.unitType,
        allyTroops: army.troops,
        enemyTroops: city.troops,
        stageIndex: isLuBu ? 1 : 0,
      };
    },

    build3DFieldBattleContext(armyId, targetArmyId) {
      const army = this.getArmy(armyId);
      const enemy = this.getArmy(targetArmyId);
      if (!army || !enemy) return null;
      const tCell = this.grid.cellMap.get(hexKey(enemy.col, enemy.row));
      const battleTerrain = mapHexToBattleTerrain(tCell?.terrain);
      const tName = { plain: '平原', forest: '密林', ford: '渡口', desert: '戈壁' }[battleTerrain] || '平原';
      const isLuBu = enemy.officerKey === 'luBu';
      return {
        kind: 'army',
        battleTerrain,
        terrainName: tName,
        cityId: null,
        cityName: `${tName}遭遇战`,
        plaque: `${tName}战场`,
        bossKey: isLuBu ? 'luBu' : 'huaXiong',
        bossName: enemy.officerName,
        bossChar: enemy.char,
        factionName: this.getFaction(enemy.faction).name,
        allyArmyId: army.id,
        targetArmyId: enemy.id,
        allyUnitType: army.unitType,
        allyTroops: army.troops,
        enemyTroops: enemy.troops,
        stageIndex: isLuBu ? 1 : 0,
      };
    },

    apply3DBattleResult(ctx, victory, allySurviveRatio = 0.7) {
      if (!ctx) return;
      const army = this.getArmy(ctx.allyArmyId);

      if (ctx.kind === 'army') {
        const enemy = this.getArmy(ctx.targetArmyId);
        if (victory) {
          this.factions.liuBei.gold += 380;
          this.factions.liuBei.food += 1400;
          if (enemy) enemy.troops = 0;
          this.armies = this.armies.filter((a) => a.troops > 0);
          if (army) {
            army.troops = Math.max(1000, Math.round(army.troops * Math.max(0.5, allySurviveRatio)));
            army.will = 100;
            army.mp = Math.max(1.2, army.mp - 1.5);
          }
          this.addChronicle(`亲率3D${ctx.terrainName}战击溃${ctx.bossName}军！获金 380、粮 1400！`);
        } else if (army) {
          army.troops = Math.max(600, Math.round(army.troops * Math.max(0.42, allySurviveRatio)));
          army.mp = 0;
          this.addChronicle(`${ctx.terrainName}遭遇战暂退，整备再战。`);
        }
      } else {
        const city = this.getSettlement(ctx.cityId);
        if (victory && city) {
          this.factions.liuBei.gold += 680;
          this.factions.liuBei.food += 2800;
          if (army) {
            army.troops = Math.max(1200, Math.round(army.troops * Math.max(0.45, allySurviveRatio)));
            army.will = 100;
            army.mp = 0;
          }
          this.captureSettlement(city, 'liuBei', `亲率大军攻破【${city.name}】！缴获金 680、粮 2800！`);
        } else if (army) {
          army.troops = Math.max(800, Math.round(army.troops * Math.max(0.4, allySurviveRatio)));
          army.mp = 0;
          this.addChronicle(`攻打【${city?.name || ''}】暂告失利，收兵整顿。`);
        }
      }

      this.pendingEngage = null;
      this.recomputeReachable();
      this.emit('stateChange', {});
    },

    endTurn() {
      if (this.busy) return;
      this.turn += 1;
      this.pendingEngage = null;

      // 1) Facility & order-scaled income per city + auto repair/recruit
      for (const s of this.settlements) {
        if (s.faction === 'neutral') continue;
        const f = this.factions[s.faction];
        if (!f) continue;
        const inc = this.getCityIncomePreview(s);
        f.gold += inc.gold;
        f.food += inc.food;
        const barracksLv = s.facilities?.barracks || 0;
        const wallsLv = s.facilities?.walls || 0;
        s.troops = Math.min(s.size === 'capital' ? 22000 : 18000, s.troops + 120 + barracksLv * 110);
        if (wallsLv > 0) s.defense = Math.min(s.maxDefense, s.defense + wallsLv * 200);
        for (const o of s.officers || []) o.stamina = 100;
      }

      // 2) Restore MP for all armies
      for (const a of this.armies) {
        if (a.troops <= 0) continue;
        a.mp = a.maxMp;
        a.will = Math.min(100, a.will + 4);
      }

      // 3) Lightweight active warlord AI
      const aiEvents = [];
      const activeFactions = ['dongZhuo', 'caoCao', 'yuanShao', 'sunJian', 'liuBiao', 'gongsunZan'];
      for (const fId of activeFactions) {
        const aiArmies = this.armies.filter((a) => a.faction === fId && a.troops > 0);
        for (const a of aiArmies) {
          if (Math.random() > 0.55) continue;
          const nbs = getHexNeighbors(a.col, a.row);
          const neutCityNb = nbs.find((nb) => {
            const c = this.getSettlementAt(nb.col, nb.row);
            return c && c.faction === 'neutral';
          });
          if (neutCityNb) {
            const c = this.getSettlementAt(neutCityNb.col, neutCityNb.row);
            a.col = neutCityNb.col;
            a.row = neutCityNb.row;
            const wp = hexToWorld(a.col, a.row);
            a.visualX = wp.x;
            a.visualZ = wp.z;
            this.captureSettlement(c, fId, `${FACTIONS[fId].name}军乘虚占领【${c.name}】！`);
            aiEvents.push(`${FACTIONS[fId].name}夺${c.name}`);
            continue;
          }
          const candidates = nbs.filter((nb) => {
            const cell = this.grid.cellMap.get(hexKey(nb.col, nb.row));
            return cell && cell.passable && !this.getArmyAt(nb.col, nb.row) && !this.getSettlementAt(nb.col, nb.row);
          });
          if (candidates.length > 0) {
            const pick = candidates[Math.floor(Math.random() * candidates.length)];
            const prevW = hexToWorld(a.col, a.row);
            a.col = pick.col;
            a.row = pick.row;
            const wp = hexToWorld(pick.col, pick.row);
            a.yaw = Math.atan2(wp.x - prevW.x, wp.z - prevW.z);
            a.visualX = wp.x;
            a.visualZ = wp.z;
          }
        }
      }

      const dateStr = formatTurnDate(this.turn);
      const summary = aiEvents.length > 0 ? `${dateStr} · 钱粮已收，${aiEvents.slice(0, 2).join('、')}。` : `${dateStr} · 诸城按设施结算钱粮，三军行动力回满！`;
      this.addChronicle(summary);
      this.emit('drum', {});
      this.recomputeReachable();
      this.emit('turnEnd', { turn: this.turn, date: dateStr });
      this.emit('stateChange', {});
    },

    step(dt) {
      for (let i = this.floatEvents.length - 1; i >= 0; i--) {
        this.floatEvents[i].life -= dt;
        if (this.floatEvents[i].life <= 0) this.floatEvents.splice(i, 1);
      }

      let anyMoving = false;
      for (const a of this.armies) {
        if (a.troops <= 0 || !a.moveTo) continue;
        anyMoving = true;
        a.bobPhase += dt * 14;
        a.moveProgress += dt * 4.4;
        const pFrom = hexToWorld(a.moveFrom.col, a.moveFrom.row);
        const pTo = hexToWorld(a.moveTo.col, a.moveTo.row);
        const t = Math.min(1, a.moveProgress);
        a.visualX = pFrom.x + (pTo.x - pFrom.x) * t;
        a.visualZ = pFrom.z + (pTo.z - pFrom.z) * t;
        a.yaw = Math.atan2(pTo.x - pFrom.x, pTo.z - pFrom.z);

        if (a.moveProgress >= 1) {
          const cell = this.grid.cellMap.get(hexKey(a.moveTo.col, a.moveTo.row));
          a.col = a.moveTo.col;
          a.row = a.moveTo.row;
          a.mp = Math.max(0, a.mp - (cell?.cost ?? 1));
          a.visualX = pTo.x;
          a.visualZ = pTo.z;

          const cityHere = this.getSettlementAt(a.col, a.row);
          if (cityHere && cityHere.faction === 'neutral') {
            this.captureSettlement(cityHere, a.faction);
            this.factions[a.faction].gold += 260;
            this.factions[a.faction].food += 1000;
          }

          if (a.moveQueue.length > 0) {
            a.moveFrom = { col: a.col, row: a.row };
            a.moveTo = a.moveQueue.shift();
            a.moveProgress = 0;
          } else {
            const cb = a.afterMoveCallback;
            a.moveTo = null;
            a.moveFrom = null;
            a.afterMoveCallback = null;
            this.previewPath = [];
            this.busy = false;
            cb?.();
          }
        }
      }
      if (!anyMoving && this.busy) {
        this.busy = false;
      }
    },
  };

  sim.reset();
  return sim;
}

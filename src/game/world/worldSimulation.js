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

const OFFICER_POOL = [
  { key: 'liuBei', name: '刘备', char: '刘', war: 74, lead: 78 },
  { key: 'guanYu', name: '关羽', char: '关', war: 97, lead: 95 },
  { key: 'zhangFei', name: '张飞', char: '张', war: 98, lead: 85 },
  { key: 'jianYong', name: '简雍', char: '简', war: 42, lead: 62 },
  { key: 'miZhu', name: '糜竺', char: '糜', war: 36, lead: 58 },
];

const DEKAD_NAMES = ['上旬', '中旬', '下旬'];

export function formatTurnDate(turn) {
  const idx = Math.max(0, turn - 1);
  const dekad = idx % 3;
  const totalMonths = Math.floor(idx / 3);
  const month = (totalMonths % 12) + 1;
  const year = 190 + Math.floor(totalMonths / 12);
  return `${year}年${month}月${DEKAD_NAMES[dekad]}`;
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
    chronicle: [],
    floatEvents: [],

    selectedHex: null,
    selectedArmyId: null,
    selectedCityId: null,
    reachableData: { reachable: new Map(), attackable: new Map() },
    previewPath: [],
    pendingEngage: null, // { armyId, cityId } after moving adjacent to an enemy city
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

    spawnArmy({ faction, officerKey = null, officerName, char, unitType = 'Cavalry', troops = 5000, col, row, war = 75, lead = 75 }) {
      const ut = UNIT_TYPES[unitType] || UNIT_TYPES.Cavalry;
      const wp = hexToWorld(col, row);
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
        mp: ut.maxMp,
        maxMp: ut.maxMp,
        war,
        lead,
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
          gold: id === 'liuBei' ? 2200 : id === 'dongZhuo' ? 4000 : 1800,
          food: id === 'liuBei' ? 12000 : id === 'dongZhuo' ? 24000 : 10000,
        };
      }

      this.settlements = ALL_SETTLEMENTS.map((s) => ({
        ...s,
        maxDefense: s.defense,
        will: s.faction === 'dongZhuo' ? 88 : 80,
      }));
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

      // Player starting field army next to Pingyuan (ready to march immediately!)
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
      });

      // Iconic AD 190 rival field armies patrolling around the grand map
      this.spawnArmy({ faction: 'dongZhuo', officerKey: 'huaXiong', officerName: '华雄', char: '华', unitType: 'Cavalry', troops: 5500, col: 20, row: 12, war: 92, lead: 86 });
      this.spawnArmy({ faction: 'dongZhuo', officerKey: 'luBu', officerName: '吕布', char: '吕', unitType: 'Cavalry', troops: 7200, col: 18, row: 12, war: 100, lead: 90 });
      this.spawnArmy({ faction: 'caoCao', officerName: '夏侯惇', char: '曹', unitType: 'Cavalry', troops: 5200, col: 21, row: 12, war: 90, lead: 84 });
      this.spawnArmy({ faction: 'yuanShao', officerName: '颜良', char: '袁', unitType: 'Infantry', troops: 6200, col: 25, row: 8, war: 93, lead: 86 });
      this.spawnArmy({ faction: 'sunJian', officerName: '孙坚', char: '孙', unitType: 'Infantry', troops: 5800, col: 20, row: 23, war: 91, lead: 92 });
      this.spawnArmy({ faction: 'liuBiao', officerName: '黄忠', char: '表', unitType: 'Archer', troops: 5000, col: 17, row: 17, war: 93, lead: 86 });
      this.spawnArmy({ faction: 'gongsunZan', officerName: '赵云', char: '公', unitType: 'Cavalry', troops: 5200, col: 24, row: 6, war: 96, lead: 91 });

      // Select Liu Bei army right at startup so reachable hexes illuminate immediately!
      this.selectedArmyId = liuArmy.id;
      this.selectedCityId = null;
      this.selectedHex = { col: liuArmy.col, row: liuArmy.row };
      this.recomputeReachable();
      this.addChronicle('初平元年1月上旬：反董讨逆起兵，请点击翠绿六角格率刘备军出征！');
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

    getDeployedOfficerKeys() {
      const set = new Set();
      for (const a of this.armies) {
        if (a.faction === 'liuBei' && a.troops > 0 && a.officerKey) set.add(a.officerKey);
      }
      return set;
    },

    getAvailableOfficers() {
      const deployed = this.getDeployedOfficerKeys();
      return OFFICER_POOL.filter((o) => !deployed.has(o.key));
    },

    selectHex(col, row) {
      if (this.busy) return;
      const k = hexKey(col, row);
      const cell = this.grid.cellMap.get(k);
      if (!cell) return;

      const selectedArmy = this.getArmy(this.selectedArmyId);

      // 1) If player army selected and tapped an attackable enemy/city tile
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
              this.resolveFieldSkirmish(selectedArmy, targetArmy);
              this.recomputeReachable();
              this.emit('stateChange', {});
            } else if (targetCity && targetCity.faction !== 'liuBei') {
              this.selectedCityId = targetCity.id;
              this.selectedHex = { col: targetCity.col, row: targetCity.row };
              this.pendingEngage = { armyId: selectedArmy.id, cityId: targetCity.id };
              this.emit('cityEngagePrompt', { army: selectedArmy, settlement: targetCity });
              this.emit('stateChange', {});
            }
          };

          if (path.length > 0) {
            this.moveArmyAlongPath(selectedArmy, path, after);
          } else {
            after();
          }
          return;
        }

        // 2) If player tapped a green reachable movement hex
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

      // 3) Otherwise select the army or settlement on that hex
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
        Math.max(450, (attacker.troops * 0.28 + attacker.war * 14) * utA.atk * counterMult / (utD.def * terrainBonus)),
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
      this.armies = this.armies.filter((a) => a.troops > 0);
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

    dispatchArmy(cityId, { officerKey, unitType = 'Cavalry', troops = 3000 }) {
      const city = this.getSettlement(cityId);
      if (!city || city.faction !== 'liuBei') return null;
      const sendTroops = Math.min(troops, city.troops - 500);
      if (sendTroops < 800) {
        this.emit('toast', { text: '城内可用兵力不足（需至少留守500）！', tone: 'warn' });
        return null;
      }

      // Find free passable adjacent hex around city
      const neighbors = getHexNeighbors(city.col, city.row);
      const freeSpot = neighbors.find((nb) => {
        const cell = this.grid.cellMap.get(hexKey(nb.col, nb.row));
        return cell && cell.passable && !this.getArmyAt(nb.col, nb.row) && !this.getSettlementAt(nb.col, nb.row);
      });
      if (!freeSpot) {
        this.emit('toast', { text: '城池四周已被部队占满，请先挪动部队！', tone: 'warn' });
        return null;
      }

      const off = OFFICER_POOL.find((o) => o.key === officerKey) || { key: null, name: '义军偏将', char: '刘', war: 70, lead: 68 };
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
      });

      this.selectedArmyId = army.id;
      this.selectedCityId = null;
      this.selectedHex = { col: army.col, row: army.row };
      this.recomputeReachable();
      this.addChronicle(`${off.name}率${UNIT_TYPES[unitType].name}${sendTroops}人自【${city.name}】出征！`);
      this.emit('drum', {});
      this.emit('stateChange', {});
      return army;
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
      city.troops += 1800;
      city.will = Math.max(60, city.will - 5);
      this.spawnFloat(city.col, city.row, '征兵 +1800', '#6ef5bf');
      this.addChronicle(`【${city.name}】招募义勇，增兵 1800。`);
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
      city.commerce = Math.min(150, city.commerce + 25);
      city.farm = Math.min(150, city.farm + 25);
      this.spawnFloat(city.col, city.row, '内政 +25', '#ffe17a');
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

    build3DBattleContext(armyId, cityId) {
      const army = this.getArmy(armyId);
      const city = this.getSettlement(cityId);
      if (!army || !city) return null;
      const isLuBu = city.bossKey === 'luBu' || city.id === 'luoyang';
      const isHuaXiong = city.bossKey === 'huaXiong' || city.id === 'hulao';
      return {
        cityId: city.id,
        cityName: city.name,
        plaque: city.size === 'pass' ? `${city.name}` : `${city.name}雄关`,
        bossKey: isLuBu ? 'luBu' : 'huaXiong',
        bossName: city.bossName || (isLuBu ? '吕布' : '华雄'),
        bossChar: isLuBu ? '吕' : isHuaXiong ? '华' : this.getFaction(city.faction).char,
        factionName: this.getFaction(city.faction).name,
        allyArmyId: army.id,
        allyTroops: army.troops,
        enemyTroops: city.troops,
        stageIndex: isLuBu ? 1 : 0,
      };
    },

    apply3DBattleResult(ctx, victory, allySurviveRatio = 0.7) {
      if (!ctx) return;
      const city = this.getSettlement(ctx.cityId);
      const army = this.getArmy(ctx.allyArmyId);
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
      this.pendingEngage = null;
      this.recomputeReachable();
      this.emit('stateChange', {});
    },

    endTurn() {
      if (this.busy) return;
      this.turn += 1;
      this.pendingEngage = null;

      // 1) Income settlement per faction
      for (const s of this.settlements) {
        if (s.faction === 'neutral') continue;
        const f = this.factions[s.faction];
        if (!f) continue;
        f.gold += Math.round(45 + s.commerce * 2.4);
        f.food += Math.round(180 + s.farm * 8.5);
        s.troops = Math.min(s.size === 'capital' ? 18000 : 12000, s.troops + 120);
      }

      // 2) Restore MP for all armies
      for (const a of this.armies) {
        if (a.troops <= 0) continue;
        a.mp = a.maxMp;
        a.will = Math.min(100, a.will + 4);
      }

      // 3) Lightweight active warlord AI (Dong Zhuo, Cao Cao, Yuan Shao, Sun Jian, Liu Biao)
      const aiEvents = [];
      const activeFactions = ['dongZhuo', 'caoCao', 'yuanShao', 'sunJian', 'liuBiao', 'gongsunZan'];
      for (const fId of activeFactions) {
        const aiArmies = this.armies.filter((a) => a.faction === fId && a.troops > 0);
        for (const a of aiArmies) {
          if (Math.random() > 0.55) continue;
          const nbs = getHexNeighbors(a.col, a.row);
          // Prefer stepping into adjacent neutral city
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
          // Otherwise patrol toward a neighboring passable road/plain tile without clumping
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
      const summary = aiEvents.length > 0 ? `${dateStr} · 钱粮已收，${aiEvents.slice(0, 2).join('、')}。` : `${dateStr} · 诸城钱粮已入库，三军行动力回满！`;
      this.addChronicle(summary);
      this.emit('drum', {});
      this.recomputeReachable();
      this.emit('turnEnd', { turn: this.turn, date: dateStr });
      this.emit('stateChange', {});
    },

    step(dt) {
      // Advance float text popups
      for (let i = this.floatEvents.length - 1; i >= 0; i--) {
        this.floatEvents[i].life -= dt;
        if (this.floatEvents[i].life <= 0) this.floatEvents.splice(i, 1);
      }

      // Smoothly step moving armies along hex paths
      let anyMoving = false;
      for (const a of this.armies) {
        if (a.troops <= 0 || !a.moveTo) continue;
        anyMoving = true;
        a.bobPhase += dt * 14;
        a.moveProgress += dt * 4.4; // ~0.23s per hex — snappy and juicy!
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

          // Auto-occupy neutral empty city when stepped onto!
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

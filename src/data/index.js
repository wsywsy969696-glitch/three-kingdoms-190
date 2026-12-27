import unitsData from './units.json';
import officersData from './officers.json';
import formationsData from './formations.json';
import stagesData from './stages.json';

function parseHexString(val) {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val)) {
    return parseInt(val.slice(1), 16);
  }
  return val;
}

function normalizeHexFields(val) {
  if (Array.isArray(val)) return val.map((item) => normalizeHexFields(item));
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (typeof v === 'string' && (k === 'hex' || k.endsWith('Hex'))) {
        out[k] = parseHexString(v);
      } else {
        out[k] = normalizeHexFields(v);
      }
    }
    return out;
  }
  return val;
}

function normalizeColorMap(map) {
  const out = {};
  for (const [k, v] of Object.entries(map)) {
    out[k] = parseHexString(v);
  }
  return out;
}

// World & Palette (from stages.json)
export const WORLD = stagesData.WORLD;
export const COLORS = normalizeColorMap(stagesData.COLORS);

// Formations (from formations.json)
export const FORMATIONS = normalizeHexFields(formationsData.FORMATIONS);
export const FORMATION_ORDER = formationsData.FORMATION_ORDER;

// Officers & Strategists (from officers.json)
export const OFFICERS = normalizeHexFields(officersData.OFFICERS);
export const PLAYABLE_HERO_ORDER = officersData.PLAYABLE_HERO_ORDER;
const OFFICER_NAME_TO_KEY = officersData.OFFICER_NAME_TO_KEY;

export function resolveOfficerKeyByName(name) {
  return OFFICER_NAME_TO_KEY[name] || 'huaXiong';
}

export const STRATEGISTS = officersData.STRATEGISTS;
export const STRATEGIST_ORDER = officersData.STRATEGIST_ORDER;

// Stages, Terrains, Stratagems & Espionage (from stages.json)
export const STAGES = stagesData.STAGES;
export const STRATAGEMS = stagesData.STRATAGEMS;
export const STRATEGIC_SCHEMES = stagesData.STRATEGIC_SCHEMES;
export const SPY_CONFIG = stagesData.SPY_CONFIG;
export const BATTLE_TERRAINS = stagesData.BATTLE_TERRAINS;
export const BATTLE_TERRAIN_ORDER = stagesData.BATTLE_TERRAIN_ORDER;

// Units, Counters & Skills (from units.json)
export const COUNTER_MATRIX = unitsData.COUNTER_MATRIX;
export const UNIT_STATS = unitsData.UNIT_STATS;
export const SKILLS = unitsData.SKILLS;
export const BROTHER_SKILLS = unitsData.BROTHER_SKILLS;

export function getCounterInfo(attackerType, targetType) {
  return COUNTER_MATRIX[attackerType]?.[targetType] ?? { mult: 1.0, label: null };
}

export function getWillMult(will) {
  if (will >= 70) return { atk: 1.12, def: 1.08, spd: 1.04, state: '高昂' };
  if (will >= 30) return { atk: 1.0, def: 1.0, spd: 1.0, state: '正常' };
  if (will >= 10) return { atk: 0.78, def: 0.82, spd: 0.85, state: '动摇' };
  return { atk: 0.65, def: 0.72, spd: 0.78, state: '溃乱' };
}

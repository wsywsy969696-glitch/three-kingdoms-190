import * as THREE from 'three';
import './style.css';
import {
  BATTLE_TERRAINS,
  FORMATIONS,
  OFFICERS,
  SKILLS,
  STAGES,
  STRATAGEMS,
  STRATEGISTS,
  WORLD,
} from './data/index.js';
import { TERRAIN_META } from './data/chinaData.js';
import { hexDistance, hexKey, hexToWorld } from './engine/hexMath.js';
import { createEngineRenderer } from './engine/renderer.js';
import { createEnvironment, getTerrainHeight } from './engine/terrain.js';
import { createPostPipeline } from './engine/postprocessing.js';
import { createFortress } from './entities/fortress.js';
import { createUnitsRenderer } from './entities/unitsRenderer.js';
import { createWorldRenderer } from './entities/worldRenderer.js';
import { updateFlutteringFlags } from './entities/geometry.js';
import { createSimulation } from './systems/simulation.js';
import { createControls } from './systems/controls.js';
import { createWorldSimulation, formatTurnDate } from './systems/worldSimulation.js';
import { createWorldControls } from './systems/worldControls.js';
import { createAudio } from './audio/audioManager.js';
import { createMinimap } from './ui/minimap.js';
import { createChinaMinimap } from './ui/chinaMinimap.js';
import { createSettingsModal } from './ui/settingsModal.js';
import { createBattleUi } from './ui/battleUi.js';
import { createMapModals } from './ui/mapModals.js';

// ---------- DOM References (Battle & Shared) ----------
const canvas = document.getElementById('game-canvas');
const topHud = document.getElementById('top-hud');
const worldLabelsEl = document.getElementById('world-labels');
const floatTextsContainer = document.getElementById('float-texts');
const minimapWrap = document.getElementById('minimap-wrap');
const minimapCanvas = document.getElementById('tactical-minimap');
const touchControls = document.getElementById('touch-controls');
const overlayStart = document.getElementById('overlay-start');
const rotateHint = document.getElementById('rotate-hint');

const allyCountEl = document.getElementById('ally-count');
const allyBarFill = document.getElementById('ally-bar-fill');
const allyWillText = document.getElementById('ally-will-text');
const allyWillFill = document.getElementById('ally-will-fill');
const enemyCountEl = document.getElementById('enemy-count');
const enemyBarFill = document.getElementById('enemy-bar-fill');
const enemyWillText = document.getElementById('enemy-will-text');
const enemyWillFill = document.getElementById('enemy-will-fill');
const enemyCrestEl = document.getElementById('enemy-crest');
const allyCrestEl = document.getElementById('ally-crest');
const formationBadge = document.getElementById('formation-badge');
const formationBadgeText = document.getElementById('formation-badge-text');
const pillTerrain = document.getElementById('pill-terrain');
const pillGate = document.getElementById('pill-gate');
const gatePctEl = document.getElementById('gate-pct');
const flagPctEl = document.getElementById('flag-pct');

const btnBackMap = document.getElementById('btn-back-map');
const btnSettings = document.getElementById('btn-settings');
const btnMute = document.getElementById('btn-mute');
const btnResetQuick = document.getElementById('btn-reset-quick');
const btnEnterMap = document.getElementById('btn-enter-map');
const btnStart = document.getElementById('btn-start');
const btnOpenSettings = document.getElementById('btn-open-settings');
const btnReplay = document.getElementById('btn-replay');
const btnNextStage = document.getElementById('btn-next-stage');
const btnResultBackMap = document.getElementById('btn-result-back-map');
const btnDismissRotate = document.getElementById('btn-dismiss-rotate');
const btnCameraFocus = document.getElementById('btn-camera-focus');
const focusLabel = document.getElementById('focus-label');

const heroDescEl = document.getElementById('hero-desc');
const heroChips = Array.from(document.querySelectorAll('#hero-picker .pick-chip'));
const terrainDescEl = document.getElementById('terrain-desc');
const terrainChips = Array.from(document.querySelectorAll('#terrain-picker .pick-chip'));
const strategistDescEl = document.getElementById('strategist-desc');
const stageChips = Array.from(document.querySelectorAll('#stage-picker .pick-chip'));
const stratChips = Array.from(document.querySelectorAll('#strategist-picker .pick-chip'));

const btnDuelTrigger = document.getElementById('btn-duel-trigger');
const btnGuanYu = document.getElementById('btn-summon-guanyu');
const nameBtnCompA = document.getElementById('name-btn-compA');
const tagBtnGuanYu = document.getElementById('tag-btn-guanyu');
const btnZhangFei = document.getElementById('btn-summon-zhangfei');
const nameBtnCompB = document.getElementById('name-btn-compB');
const tagBtnZhangFei = document.getElementById('tag-btn-zhangfei');

const btnPlotFire = document.getElementById('btn-plot-fire');
const costFireEl = document.getElementById('cost-fire');
const maskFire = document.getElementById('mask-fire');
const cdFire = document.getElementById('cd-fire');
const btnPlotConfuse = document.getElementById('btn-plot-confuse');
const costConfuseEl = document.getElementById('cost-confuse');
const maskConfuse = document.getElementById('mask-confuse');
const cdConfuse = document.getElementById('cd-confuse');
const btnPlotDiscord = document.getElementById('btn-plot-discord');
const costDiscordEl = document.getElementById('cost-discord');
const maskDiscord = document.getElementById('mask-discord');
const cdDiscord = document.getElementById('cd-discord');
const btnPlotAmbush = document.getElementById('btn-plot-ambush');
const costAmbushEl = document.getElementById('cost-ambush');
const maskAmbush = document.getElementById('mask-ambush');
const cdAmbush = document.getElementById('cd-ambush');

const btnCharge = document.getElementById('btn-skill-charge');
const labelTacticEl = document.getElementById('label-tactic');
const costChargeEl = document.getElementById('cost-charge');
const cdCharge = document.getElementById('cd-charge');
const maskCharge = document.getElementById('mask-charge');
const btnRally = document.getElementById('btn-skill-rally');
const labelHeroSkill = document.getElementById('label-hero-skill');
const subHeroSkill = document.getElementById('sub-hero-skill');
const cdRally = document.getElementById('cd-rally');
const maskRally = document.getElementById('mask-rally');

const formButtons = {
  snake: document.getElementById('btn-form-snake'),
  square: document.getElementById('btn-form-square'),
  wedge: document.getElementById('btn-form-wedge'),
};

const worldTags = {
  liu: { el: document.getElementById('tag-liu'), name: document.getElementById('tag-liu-name'), hp: document.getElementById('tag-liu-hp') },
  guanyu: { el: document.getElementById('tag-guanyu'), name: document.getElementById('tag-guanyu-name'), hp: document.getElementById('tag-guanyu-hp') },
  zhangfei: { el: document.getElementById('tag-zhangfei'), name: document.getElementById('tag-zhangfei-name'), hp: document.getElementById('tag-zhangfei-hp') },
  gate: { el: document.getElementById('tag-gate'), hp: document.getElementById('tag-gate-hp') },
  flag: { el: document.getElementById('tag-flag'), fill: document.getElementById('tag-flag-fill'), text: document.getElementById('tag-flag-text') },
  drum: { el: document.getElementById('tag-drum') },
  enemyHero: { el: document.getElementById('tag-enemy-hero'), name: document.getElementById('tag-enemy-name'), hp: document.getElementById('tag-enemy-hp') },
};

// ---------- DOM References (Grand Map) ----------
const mapUi = document.getElementById('map-ui');
const mapTopHud = document.getElementById('map-top-hud');
const mapCityLabelsEl = document.getElementById('map-city-labels');
const mapFloatTextsEl = document.getElementById('map-float-texts');
const mapDateEl = document.getElementById('map-date');
const mapCitiesEl = document.getElementById('map-cities');
const mapGoldEl = document.getElementById('map-gold');
const mapFoodEl = document.getElementById('map-food');
const mapTroopsEl = document.getElementById('map-troops');
const mapChronicleEl = document.getElementById('map-chronicle');
const chinaMinimapCanvas = document.getElementById('china-minimap');
const mapCardDot = document.getElementById('map-card-dot');
const mapCardTitle = document.getElementById('map-card-title');
const mapCardSub = document.getElementById('map-card-sub');
const mapCardStats = document.getElementById('map-card-stats');
const mapCardActions = document.getElementById('map-card-actions');

const btnMapScheme = document.getElementById('btn-map-scheme');
const btnMapSpy = document.getElementById('btn-map-spy');
const btnMapHome = document.getElementById('btn-map-home');
const btnMapOverview = document.getElementById('btn-map-overview');
const btnMapQuick3d = document.getElementById('btn-map-quick3d');
const btnMapSettings = document.getElementById('btn-map-settings');
const btnMapMute = document.getElementById('btn-map-mute');
const btnMapMenu = document.getElementById('btn-map-menu');
const btnEndTurn = document.getElementById('btn-end-turn');

const mapVictoryModal = document.getElementById('map-victory-modal');
const mapVictoryReason = document.getElementById('map-victory-reason');
const btnMapContinue = document.getElementById('btn-map-continue');
const btnMapRestart = document.getElementById('btn-map-restart');

// ---------- App State ----------
let appMode = 'title'; // 'title' | 'map' | 'battle'
let activeMapBattleCtx = null;
let launchedFromMap = false;
let selectedHeroKey = 'liuBei';
let selectedStageIdx = 0;
let selectedStratId = 'jianYong';
let selectedTerrain = 'siege';
let smoothFps = 60;
let globalTime = 0;

function haptic(pattern) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Ignore unsupported devices
  }
}

// ---------- Core Engine & 3D Battle Scene ----------
const engineRenderer = createEngineRenderer(canvas);
const { renderer, sharedEnvMap } = engineRenderer;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfd0b2);
scene.environment = sharedEnvMap;
scene.environmentIntensity = 0.85;

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.8, 220);

const flutteringFlags = [];
const env = createEnvironment(scene, flutteringFlags);
const fortress = createFortress(scene, flutteringFlags, env.campFlamePositions);
const unitsRenderer = createUnitsRenderer(scene, flutteringFlags);
const postPipeline = createPostPipeline(renderer, scene, camera);
const audio = createAudio();

// Forward declarations for cross-module callbacks
let battleUi;
let mapModals;
let controls;
let worldRenderer;
let settingsModal;

// ---------- Tactical 3D Battle Simulation ----------
const sim = createSimulation((type, payload) => {
  switch (type) {
    case 'start':
      audio.playDrum();
      haptic(20);
      break;
    case 'formation':
      audio.playDrum();
      haptic(12);
      updateFormationUI(payload.formation.id);
      break;
    case 'charge':
      audio.playHorn();
      haptic([22, 22, 28]);
      controls?.addShake(0.24);
      break;
    case 'fire':
      audio.playFire();
      haptic([28, 16, 36]);
      controls?.addShake(0.36);
      break;
    case 'confuse':
      audio.playConfuse();
      haptic([18, 20, 18]);
      break;
    case 'drum':
      audio.playDrum();
      haptic([24, 18, 30]);
      controls?.addShake(0.28);
      break;
    case 'crit':
      audio.playCrit();
      controls?.addShake(0.16);
      break;
    case 'rally':
      audio.playRally();
      haptic([22, 22, 28]);
      break;
    case 'guanyu':
      audio.playGuanYu();
      haptic([30, 18, 46]);
      controls?.addShake(0.38);
      syncBrotherButtons();
      break;
    case 'zhangfei':
      audio.playZhangFei();
      haptic([36, 20, 50]);
      controls?.addShake(0.52);
      syncBrotherButtons();
      break;
    case 'heroSlash':
      unitsRenderer.triggerSlash(payload);
      break;
    case 'clash':
      audio.playClash();
      break;
    case 'bow':
      audio.playBow();
      break;
    case 'gateHit':
      audio.playGateHit();
      break;
    case 'horn':
      audio.playHorn();
      break;
    case 'victoryChime':
      audio.playVictory();
      break;
    case 'cutin':
      battleUi?.showCutin(payload);
      break;
    case 'floatText':
      battleUi?.spawnFloatText(payload.x, payload.y, payload.z, payload.text, payload.kind);
      break;
    case 'toast':
      battleUi?.showToast(payload.text, payload.tone);
      break;
    case 'victory':
      if (payload.type === 'gate') {
        fortress.triggerGateBreak();
        controls?.addShake(0.75);
      }
      audio.playVictory();
      haptic([40, 28, 60]);
      battleUi?.showSettlement(sim);
      break;
    case 'defeat':
      audio.playDefeat();
      battleUi?.showSettlement(sim);
      break;
  }
});

// ---------- Grand Map Systems ----------
const worldSim = createWorldSimulation((type, payload) => {
  if (type === 'chronicle') {
    mapChronicleEl.textContent = payload.text;
  } else if (type === 'toast') {
    battleUi?.showToast(payload.text, payload.tone);
  } else if (type === 'march' || type === 'drum') {
    audio.playDrum();
  } else if (type === 'rally') {
    audio.playRally();
  } else if (type === 'clash') {
    audio.playClash();
  } else if (type === 'gateHit') {
    audio.playGateHit();
  } else if (type === 'victoryChime') {
    audio.playVictory();
  } else if (type === 'scheme') {
    audio.playScheme();
  } else if (type === 'spy') {
    audio.playSpy();
  } else if (type === 'fieldEngagePrompt') {
    const tName = BATTLE_TERRAINS[payload.terrain]?.short || '平原';
    battleUi?.showToast(`遭遇敌军【${payload.enemyArmy.officerName}】，可选「亲率3D${tName}战」或「沙盘交锋」！`, 'warn');
  } else if (type === 'cityEngagePrompt') {
    battleUi?.showToast(`大军已抵【${payload.settlement.name}】城下，请选择「亲率3D攻城」或「沙盘强攻」！`, 'warn');
  } else if (type === 'campaignVictory') {
    audio.playVictory();
    mapVictoryReason.textContent = payload.reason;
    mapVictoryModal.classList.remove('hidden');
  } else if (type === 'stateChange') {
    syncMapUI(true);
    mapModals?.refreshOpen();
  }
});

worldRenderer = createWorldRenderer(worldSim, sharedEnvMap);

const worldControls = createWorldControls({
  canvas,
  camera: worldRenderer.camera,
  isActive: () =>
    appMode === 'map' &&
    !mapModals?.hasOpenModal() &&
    !settingsModal?.isOpen() &&
    mapVictoryModal.classList.contains('hidden'),
  onTapNDC: (ndcX, ndcY) => {
    audio.unlock();
    const hit = worldRenderer.pickHexFromNDC(ndcX, ndcY);
    if (hit) {
      haptic(10);
      worldSim.selectHex(hit.col, hit.row);
      syncMapUI(true);
    }
  },
  onEndTurnKey: () => {
    if (appMode === 'map') {
      audio.unlock();
      worldSim.endTurn();
      syncMapUI(true);
    }
  },
});

const chinaMinimap = createChinaMinimap({
  canvas: chinaMinimapCanvas,
  onJumpWorld: (wx, wz) => {
    audio.unlock();
    worldControls.panTo(wx, wz);
  },
});

// ---------- Modular UI Controllers ----------
function syncMuteButtons() {
  const muted = audio.isMuted();
  btnMute.classList.toggle('muted', muted);
  btnMapMute.classList.toggle('muted', muted);
}

function getRenderTargets() {
  return { env, scene, fortress, sim, unitsRenderer, postPipeline, worldRenderer };
}

function syncQualityTelemetry(res) {
  topHud.setAttribute('data-quality', res.quality);
  topHud.setAttribute('data-dpr', res.effectiveDpr.toFixed(2));
  mapTopHud.setAttribute('data-quality', res.quality);
  mapTopHud.setAttribute('data-dpr', res.effectiveDpr.toFixed(2));
}

settingsModal = createSettingsModal({
  onChange: (next) => {
    const res = engineRenderer.applyQuality(next.quality, next.dprCap, getRenderTargets());
    syncQualityTelemetry(res);
    audio.setEnabled(next.sfxEnabled);
    syncMuteButtons();
  },
  getPerfInfo: () => ({
    width: window.innerWidth,
    height: window.innerHeight,
    effectiveDpr: engineRenderer.getEffectiveDpr(),
    fps: Math.round(smoothFps),
    drawCalls: appMode === 'map' ? renderer.info.render.calls : postPipeline.getSceneDrawCalls(),
  }),
  onVisibilityChange: (open) => {
    if (appMode === 'battle' && sim.phase === 'playing') {
      if (open) sim.paused = true;
      else if (!battleUi?.isModalOpen()) sim.paused = false;
    }
  },
});

// Apply initial persisted settings (defaults: quality 'hd', dprCap 1.5, sfxEnabled true)
{
  const initSettings = settingsModal.getSettings();
  const res = engineRenderer.applyQuality(initSettings.quality, initSettings.dprCap, getRenderTargets());
  syncQualityTelemetry(res);
  audio.setEnabled(initSettings.sfxEnabled);
  syncMuteButtons();
}

battleUi = createBattleUi({
  sim,
  camera,
  audio,
  haptic,
  getActiveMapBattleCtx: () => activeMapBattleCtx,
  syncHUD: (f) => syncHUD(f),
});

mapModals = createMapModals({
  worldSim,
  worldControls,
  audio,
  haptic,
  onSyncMapUI: (f) => syncMapUI(f),
});

// ---------- Map Labels & Floats ----------
const cityTagNodes = worldSim.settlements.map((s) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `map-city-tag${s.size === 'capital' ? ' capital' : ''}`;
  const badge = document.createElement('span');
  badge.className = 'fac-badge';
  const name = document.createElement('span');
  name.className = 'c-name';
  name.textContent = s.name;
  const troops = document.createElement('span');
  troops.className = 'c-troops';
  const spyBadge = document.createElement('span');
  spyBadge.className = 'spy-badge hidden';
  el.append(badge, name, troops, spyBadge);
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.unlock();
    if (appMode !== 'map') return;
    worldSim.selectHex(s.col, s.row);
    syncMapUI(true);
  });
  mapCityLabelsEl.appendChild(el);
  return { settlement: s, el, badge, troops, spyBadge };
});

const armyTagPool = [];
for (let i = 0; i < 24; i++) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'map-army-tag';
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    const aid = Number(el.dataset.armyId);
    const army = worldSim.getArmy(aid);
    if (army && appMode === 'map') {
      worldSim.selectHex(army.col, army.row);
      syncMapUI(true);
    }
  });
  mapCityLabelsEl.appendChild(el);
  armyTagPool.push(el);
}

const mapFloatPool = [];
for (let i = 0; i < 10; i++) {
  const el = document.createElement('div');
  el.className = 'map-float-pop';
  mapFloatTextsEl.appendChild(el);
  mapFloatPool.push(el);
}

// ---------- Mode Switching ----------
function enterMapMode() {
  audio.unlock();
  battleUi.resetModeState();
  battleUi.hideCutin();
  sim.paused = false;
  appMode = 'map';

  overlayStart.classList.add('hidden');
  mapModals.closeAll();
  settingsModal.close();
  topHud.classList.add('hidden');
  worldLabelsEl.classList.add('hidden');
  floatTextsContainer.classList.add('hidden');
  touchControls.classList.add('hidden');
  minimapWrap.classList.add('hidden');
  rotateHint.classList.add('hidden');

  mapUi.classList.remove('hidden');
  handleResize();
  syncMapUI(true);
  chinaMinimap.draw(worldSim, worldControls.getFocusWorld(), true);
}

function enterBattleMode(stageIdx, mapBattleCtx = null, fromMap = false, terrainOverride = null) {
  audio.unlock();
  battleUi.resetModeState();
  activeMapBattleCtx = mapBattleCtx;
  launchedFromMap = !!(fromMap || mapBattleCtx);
  if (typeof stageIdx === 'number') selectedStageIdx = stageIdx;
  const bt = mapBattleCtx?.battleTerrain || terrainOverride || selectedTerrain || 'siege';
  const heroKey = mapBattleCtx?.allyOfficerKey || selectedHeroKey || 'liuBei';
  appMode = 'battle';

  mapUi.classList.add('hidden');
  mapModals.closeAll();
  settingsModal.close();
  mapVictoryModal.classList.add('hidden');
  overlayStart.classList.add('hidden');

  topHud.classList.remove('hidden');
  worldLabelsEl.classList.remove('hidden');
  floatTextsContainer.classList.remove('hidden');
  touchControls.classList.remove('hidden');
  minimapWrap.classList.remove('hidden');
  rotateHint.classList.remove('hidden');
  btnBackMap.classList.toggle('hidden', !launchedFromMap);

  battleUi.clearFloatTexts();
  sim.reset(true, {
    stageIndex: selectedStageIdx,
    strategistId: selectedStratId,
    mapBattle: mapBattleCtx,
    battleTerrain: bt,
    allyHeroKey: heroKey,
  });
  env.applyBattleTerrain(scene, sim.battleTerrain);
  fortress.setBattleMode(sim.battleTerrain);
  fortress.reset();
  syncStageIdentity();
  if (mapBattleCtx) {
    if (sim.battleTerrain === 'siege') fortress.setCustomPlaque(mapBattleCtx.plaque);
    enemyCrestEl.textContent = mapBattleCtx.bossChar;
    worldTags.enemyHero.name.textContent = mapBattleCtx.bossName;
    if (mapBattleCtx.intelBonusNote) {
      setTimeout(() => battleUi.showToast(`谍报/计策生效：${mapBattleCtx.intelBonusNote}！`, 'jade'), 450);
    }
  }

  const tMeta = BATTLE_TERRAINS[sim.battleTerrain] || BATTLE_TERRAINS.siege;
  pillGate.classList.toggle('hidden', sim.battleTerrain !== 'siege');
  pillTerrain.textContent = tMeta.badgeText;
  topHud.setAttribute('data-terrain', sim.battleTerrain);
  lastHud.flagText = '';

  handleResize();
  controls.resetCamera();
  updateFormationUI(sim.formation);
  syncBrotherButtons();
  syncHUD(true);
  minimap.draw(sim, controls.getFocusWorldPos(), true);
}

function returnFromBattleToMap(applyOutcome = false) {
  if (applyOutcome && activeMapBattleCtx) {
    const victory = sim.victoryType === 'gate' || sim.victoryType === 'flag';
    const ratio = sim.allyAliveCount / Math.max(1, sim.allyStartCount);
    worldSim.apply3DBattleResult(activeMapBattleCtx, victory, ratio);
  }
  activeMapBattleCtx = null;
  launchedFromMap = false;
  enterMapMode();
}

// ---------- Grand Map UI Sync ----------
function addActionBtn(label, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `map-act-btn${cls ? ' ' + cls : ''}`;
  b.textContent = label;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.unlock();
    onClick();
  });
  mapCardActions.appendChild(b);
}

let mapTelemetryAt = 0;
let lastMapUiKey = '';
function syncMapUI(force = false) {
  const totals = worldSim.getPlayerTotals();
  const selArmy = worldSim.getArmy(worldSim.selectedArmyId);
  const selCity = worldSim.getSettlement(worldSim.selectedCityId);
  const pending = worldSim.pendingEngage;
  const nearCityForSel = selArmy ? worldSim.getNearbyAllyCity(selArmy.id) : null;

  const uiKey = [
    worldSim.turn,
    totals.cities,
    totals.gold,
    totals.food,
    totals.troops,
    worldSim.availableSpies,
    worldSim.spies.map((s) => `${s.cityId}:${s.level}:${s.cover}`).join(','),
    worldSim.schemesDone,
    selArmy
      ? `A${selArmy.id}:${selArmy.col},${selArmy.row}:${selArmy.troops}:${selArmy.mp.toFixed(1)}:${selArmy.confusedTurns || 0}:${nearCityForSel?.id || ''}`
      : '',
    selCity
      ? `C${selCity.id}:${selCity.faction}:${selCity.troops}:${selCity.defense}:${selCity.order ?? 80}:${(selCity.officers || []).length}:${Object.values(selCity.facilities || {}).join(',')}:${selCity.enemySpyPresent ? 1 : 0}:${selCity.sabotagedTurns || 0}:${selCity.gateOpenedTurns || 0}:${selCity.rumorTurns || 0}`
      : '',
    pending ? `P${pending.kind || 'city'}:${pending.armyId}-${pending.cityId || pending.targetArmyId || ''}:${pending.terrain || ''}` : '',
    worldSim.selectedHex ? `${worldSim.selectedHex.col},${worldSim.selectedHex.row}` : '',
  ].join('|');

  if (force || uiKey !== lastMapUiKey) {
    lastMapUiKey = uiKey;
    mapDateEl.textContent = formatTurnDate(worldSim.turn);
    mapCitiesEl.textContent = `${totals.cities}/${totals.totalCities}`;
    mapGoldEl.textContent = String(totals.gold);
    mapFoodEl.textContent = String(totals.food);
    mapTroopsEl.textContent = String(totals.troops);

    mapCardActions.innerHTML = '';

    if (pending) {
      if (pending.kind === 'army') {
        const pa = worldSim.getArmy(pending.armyId);
        const enemy = worldSim.getArmy(pending.targetArmyId);
        if (pa && enemy) {
          const tId = pending.terrain || 'plain';
          const tName = BATTLE_TERRAINS[tId]?.short || '平原';
          mapCardDot.style.background = worldSim.getFaction(enemy.faction).color;
          mapCardTitle.textContent = `野战遭遇 · ${enemy.officerName}军`;
          mapCardSub.textContent = BATTLE_TERRAINS[tId]?.badgeText || '平原野战';
          mapCardStats.textContent = `我军 ${pa.troops} vs 敌军 ${enemy.troops} · 地形【${tName}】`;
          addActionBtn(`⚔ 亲率3D${tName}战`, 'danger', () => {
            const ctx = worldSim.build3DFieldBattleContext(pa.id, enemy.id);
            if (ctx) enterBattleMode(ctx.stageIndex, ctx, true, ctx.battleTerrain);
          });
          addActionBtn('沙盘快速交锋', 'primary', () => {
            worldSim.resolveFieldSkirmish(pa, enemy);
            syncMapUI(true);
          });
        }
      } else {
        const pa = worldSim.getArmy(pending.armyId);
        const pc = worldSim.getSettlement(pending.cityId);
        if (pa && pc) {
          mapCardDot.style.background = worldSim.getFaction(pc.faction).color;
          mapCardTitle.textContent = `兵临城下 · ${pc.name}`;
          mapCardSub.textContent = `${worldSim.getFaction(pc.faction).name} · 守将 ${pc.bossName}`;
          mapCardStats.textContent = `我军 ${pa.troops} vs 守军 ${pc.troops} · 城防 ${pc.defense}`;
          addActionBtn('亲率3D攻城', 'danger', () => {
            const ctx = worldSim.build3DBattleContext(pa.id, pc.id);
            if (ctx) enterBattleMode(ctx.stageIndex, ctx, true, 'siege');
          });
          addActionBtn('沙盘强攻', 'primary', () => {
            worldSim.sandboxAttackCity(pa.id, pc.id);
            syncMapUI(true);
          });
        }
      }
    } else if (selArmy) {
      const fac = worldSim.getFaction(selArmy.faction);
      const uName = selArmy.unitType === 'Cavalry' ? '骑兵' : selArmy.unitType === 'Archer' ? '弓兵' : '枪兵';
      mapCardDot.style.background = fac.color;
      mapCardTitle.textContent = `${selArmy.officerName}军 · ${uName}`;
      mapCardSub.textContent = `${fac.name} (${selArmy.col},${selArmy.row})`;
      const confNote = selArmy.confusedTurns > 0 ? ` · 混乱停滞(${selArmy.confusedTurns}旬)` : '';
      mapCardStats.textContent = `兵 ${selArmy.troops} · 气 ${selArmy.will} · 行动力 ${selArmy.mp.toFixed(1)}/${selArmy.maxMp.toFixed(1)}${confNote}`;
      if (selArmy.faction === 'liuBei') {
        if (nearCityForSel) {
          addActionBtn(`回城休整(${nearCityForSel.name})`, 'primary', () => {
            worldSim.garrisonArmyToCity(selArmy.id, nearCityForSel.id);
          });
        }
        addActionBtn('驻扎回气', '', () => worldSim.restArmy(selArmy.id));
        const adjEnemyCity = worldSim.settlements.find(
          (c) => c.faction !== 'liuBei' && c.faction !== 'neutral' && hexDistance(selArmy, c) === 1,
        );
        if (adjEnemyCity) {
          addActionBtn(`攻打${adjEnemyCity.name}`, 'danger', () => {
            worldSim.pendingEngage = { kind: 'city', armyId: selArmy.id, cityId: adjEnemyCity.id, terrain: 'siege' };
            syncMapUI(true);
          });
        }
        const adjEnemyArmy = worldSim.armies.find(
          (e) => e.faction !== 'liuBei' && e.troops > 0 && hexDistance(selArmy, e) === 1,
        );
        if (adjEnemyArmy) {
          const eCell = worldSim.grid.cellMap.get(hexKey(adjEnemyArmy.col, adjEnemyArmy.row));
          const bt =
            eCell?.terrain === 'forest'
              ? 'forest'
              : eCell?.terrain === 'ford' || eCell?.terrain === 'water'
                ? 'ford'
                : eCell?.terrain === 'desert'
                  ? 'desert'
                  : 'plain';
          const tName = BATTLE_TERRAINS[bt]?.short || '平原';
          addActionBtn(`${tName}战${adjEnemyArmy.officerName}`, 'danger', () => {
            worldSim.pendingEngage = { kind: 'army', armyId: selArmy.id, targetArmyId: adjEnemyArmy.id, terrain: bt };
            syncMapUI(true);
          });
        }
      } else {
        addActionBtn('施展计策', 'primary', () => mapModals.openSchemeModal('army', selArmy.id));
      }
    } else if (selCity) {
      const fac = worldSim.getFaction(selCity.faction);
      mapCardDot.style.background = fac.color;
      mapCardTitle.textContent = `${selCity.name}（${selCity.province}）`;
      mapCardSub.textContent = `${fac.name} · 守将 ${selCity.bossName}`;
      if (selCity.faction === 'liuBei') {
        const offCount = (selCity.officers || []).length;
        const spyAlert = selCity.enemySpyPresent ? ' · ⚠疑有敌细作' : '';
        mapCardStats.textContent = `兵 ${selCity.troops} · 防 ${selCity.defense}/${selCity.maxDefense} · 治安 ${selCity.order ?? 80} · 驻将 ${offCount}${spyAlert}`;
        addActionBtn('内政建设', 'primary', () => mapModals.openCityModal(selCity));
        addActionBtn('出征', '', () => mapModals.openDispatchModal(selCity));
        addActionBtn('征兵', '', () => worldSim.recruitCity(selCity.id));
        addActionBtn('招贤', '', () => worldSim.searchTalent(selCity.id));
        if (selCity.enemySpyPresent) {
          addActionBtn('反间清查!', 'danger', () => worldSim.counterEspionage(selCity.id));
        }
      } else {
        const intelLv = worldSim.getCityIntelLevel(selCity.id);
        const spy = worldSim.getSpyAtCity(selCity.id);
        if (selCity.faction !== 'neutral' && intelLv === 0) {
          const approx = Math.max(1000, Math.round(selCity.troops / 1000) * 1000);
          mapCardStats.textContent = `约 ~${approx} 兵 · 缺谍报（派细作侦察虚实）`;
        } else {
          const tags = [];
          if (intelLv > 0) tags.push(`谍Lv.${intelLv}`);
          if (selCity.gateOpenedTurns > 0) tags.push('内应破门');
          if (selCity.sabotagedTurns > 0) tags.push('破坏中');
          if (selCity.rumorTurns > 0) tags.push('流言动摇');
          const tagSuffix = tags.length > 0 ? ` · ${tags.join('/')}` : '';
          mapCardStats.textContent = `兵 ${selCity.troops} · 防 ${selCity.defense}/${selCity.maxDefense} · 商 ${selCity.commerce} / 农 ${selCity.farm}${tagSuffix}`;
        }
        if (selCity.faction !== 'neutral') {
          const adjAlly = worldSim.armies.find((a) => a.faction === 'liuBei' && a.troops > 0 && hexDistance(a, selCity) === 1);
          if (adjAlly) {
            addActionBtn('亲率3D攻城', 'danger', () => {
              const ctx = worldSim.build3DBattleContext(adjAlly.id, selCity.id);
              if (ctx) enterBattleMode(ctx.stageIndex, ctx, true, 'siege');
            });
            addActionBtn('沙盘强攻', 'primary', () => {
              worldSim.sandboxAttackCity(adjAlly.id, selCity.id);
              syncMapUI(true);
            });
          } else {
            addActionBtn('演武攻打此城', 'danger', () => {
              const fakeArmy = worldSim.armies.find((a) => a.faction === 'liuBei') || { id: -1, troops: 6000 };
              const bossKey = selCity.bossKey || (selCity.id === 'luoyang' ? 'luBu' : 'huaXiong');
              const gateHpMult =
                selCity.gateOpenedTurns > 0 ? 0.52 : intelLv >= 3 ? 0.7 : selCity.sabotagedTurns > 0 ? 0.85 : 1.0;
              const enemyWillPenalty = (selCity.rumorTurns > 0 ? 18 : 0) + (intelLv >= 2 ? 10 : 0);
              const notes = [];
              if (selCity.gateOpenedTurns > 0) notes.push('内应破门(城门减半)');
              else if (intelLv >= 3) notes.push('深层细作(城门-30%)');
              if (enemyWillPenalty > 0) notes.push(`敌气-${enemyWillPenalty}`);
              const ctx = {
                kind: 'city',
                battleTerrain: 'siege',
                cityId: selCity.id,
                cityName: selCity.name,
                plaque: selCity.size === 'pass' ? selCity.name : `${selCity.name}雄关`,
                allyOfficerKey: selectedHeroKey || 'liuBei',
                bossKey,
                bossName: selCity.bossName,
                bossChar: OFFICERS[bossKey]?.char || fac.char,
                factionName: fac.name,
                allyArmyId: fakeArmy.id,
                allyTroops: fakeArmy.troops,
                enemyTroops: selCity.troops,
                gateHpMult,
                enemyWillPenalty,
                intelBonusNote: notes.join(' · '),
                stageIndex: bossKey === 'luBu' || selCity.id === 'luoyang' ? 1 : 0,
              };
              enterBattleMode(ctx.stageIndex, ctx, true, 'siege');
            });
          }
          addActionBtn(spy ? `细作(Lv.${spy.level})` : '细作潜伏', '', () => mapModals.openSpyModal(selCity.id));
          addActionBtn('施展计策', 'primary', () => mapModals.openSchemeModal('city', selCity.id));
        }
      }
    } else if (worldSim.selectedHex) {
      const cell = worldSim.grid.cellMap.get(hexKey(worldSim.selectedHex.col, worldSim.selectedHex.row));
      const meta = TERRAIN_META[cell?.terrain] || TERRAIN_META.plain;
      mapCardDot.style.background = '#c9b182';
      mapCardTitle.textContent = `${meta.name}`;
      mapCardSub.textContent = `坐标 (${worldSim.selectedHex.col},${worldSim.selectedHex.row})`;
      mapCardStats.textContent = cell?.passable
        ? `移动消耗 ${meta.cost} · 防御加成 +${Math.round(meta.defBonus * 100)}%`
        : '险峻不可通行';
    }
  }

  const now = performance.now();
  if (force || now - mapTelemetryAt > 400) {
    mapTelemetryAt = now;
    const focusCity =
      (selCity && selCity.faction === 'liuBei' ? selCity : null) || worldSim.getSettlement('pingyuan');
    mapTopHud.setAttribute('data-drawcalls', String(renderer.info.render.calls));
    mapTopHud.setAttribute('data-turn', String(worldSim.turn));
    mapTopHud.setAttribute('data-cities', String(totals.cities));
    mapTopHud.setAttribute('data-armies', String(worldSim.armies.length));
    mapTopHud.setAttribute('data-order', String(focusCity?.order ?? 0));
    mapTopHud.setAttribute('data-officers', String((focusCity?.officers || []).length));
    mapTopHud.setAttribute('data-spies', String(worldSim.spies.length));
    mapTopHud.setAttribute('data-schemes', String(worldSim.schemesDone));
    mapTopHud.setAttribute('data-quality', engineRenderer.getQuality());
    mapTopHud.setAttribute('data-dpr', engineRenderer.getEffectiveDpr().toFixed(2));
    mapTopHud.setAttribute(
      'data-selected-hex',
      worldSim.selectedHex ? `${worldSim.selectedHex.col},${worldSim.selectedHex.row}` : '',
    );
    if (settingsModal.isOpen()) settingsModal.refreshPerf();
  }
}

const mapProj = new THREE.Vector3();
function updateMapLabels() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const camDist = worldControls.getFocusWorld().dist;
  const showTroops = camDist < 68;
  const placed = [];

  const sorted = [...cityTagNodes].sort((a, b) => {
    const score = (n) =>
      (worldSim.selectedCityId === n.settlement.id ? 100 : 0) +
      (n.settlement.faction === 'liuBei' ? 60 : 0) +
      (n.settlement.size === 'capital' ? 40 : n.settlement.size === 'pass' ? 30 : 10);
    return score(b) - score(a);
  });

  for (const node of sorted) {
    const s = node.settlement;
    const wp = hexToWorld(s.col, s.row);
    const cell = worldSim.grid.cellMap.get(hexKey(s.col, s.row));
    const y = (cell?.elev ?? 0.55) + (s.size === 'capital' ? 4.2 : 3.3);
    mapProj.set(wp.x, y, wp.z).project(worldRenderer.camera);
    if (mapProj.z < -1 || mapProj.z > 1) {
      node.el.style.transform = 'translate(-9999px, -9999px)';
      continue;
    }
    const sx = (mapProj.x * 0.5 + 0.5) * w;
    const sy = (-mapProj.y * 0.5 + 0.5) * h;
    if (sx < 18 || sx > w - 18 || sy < 72 || sy > h - 98) {
      node.el.style.transform = 'translate(-9999px, -9999px)';
      continue;
    }

    const minDx = showTroops ? 58 : 42;
    const minDy = 18;
    let collide = false;
    for (const p of placed) {
      if (Math.abs(sx - p.x) < minDx && Math.abs(sy - p.y) < minDy) {
        collide = true;
        break;
      }
    }
    if (collide) {
      node.el.style.transform = 'translate(-9999px, -9999px)';
      continue;
    }
    placed.push({ x: sx, y: sy });

    const fac = worldSim.getFaction(s.faction);
    const spy = worldSim.getSpyAtCity(s.id);
    const isFogged = s.faction !== 'liuBei' && s.faction !== 'neutral' && !spy;
    node.badge.textContent = fac.char;
    node.badge.style.background = fac.color;
    node.troops.textContent = showTroops
      ? isFogged
        ? `~${Math.max(1, Math.round(s.troops / 1000))}k`
        : `${Math.round(s.troops / 100) * 100}`
      : '';
    if (spy) {
      node.spyBadge.textContent = `谍${spy.level}`;
      node.spyBadge.classList.remove('hidden');
    } else {
      node.spyBadge.classList.add('hidden');
    }
    node.el.classList.toggle('selected', worldSim.selectedCityId === s.id);
    node.el.style.transform = `translate3d(${(sx - node.el.offsetWidth * 0.5).toFixed(1)}px, ${(sy - node.el.offsetHeight * 0.5).toFixed(1)}px, 0)`;
  }

  for (let i = 0; i < armyTagPool.length; i++) {
    const el = armyTagPool[i];
    const a = worldSim.armies[i];
    if (!a || a.troops <= 0) {
      el.style.transform = 'translate(-9999px, -9999px)';
      continue;
    }
    mapProj.set(a.visualX, 4.3, a.visualZ).project(worldRenderer.camera);
    if (mapProj.z < -1 || mapProj.z > 1) {
      el.style.transform = 'translate(-9999px, -9999px)';
      continue;
    }
    const sx = (mapProj.x * 0.5 + 0.5) * w;
    let sy = (-mapProj.y * 0.5 + 0.5) * h;
    if (sx < 14 || sx > w - 14 || sy < 70 || sy > h - 96) {
      el.style.transform = 'translate(-9999px, -9999px)';
      continue;
    }
    for (const p of placed) {
      if (Math.abs(sx - p.x) < 62 && Math.abs(sy - p.y) < 18) {
        sy = p.y - 20 >= 72 ? p.y - 20 : p.y + 20;
      }
    }
    placed.push({ x: sx, y: sy });
    el.dataset.armyId = String(a.id);
    el.className = `map-army-tag${a.faction === 'liuBei' ? '' : ' enemy'}${a.confusedTurns > 0 ? ' confused' : ''}`;
    el.textContent = `${a.officerName} ${a.troops}${a.confusedTurns > 0 ? ' (乱)' : ''}`;
    el.style.transform = `translate3d(${(sx - el.offsetWidth * 0.5).toFixed(1)}px, ${(sy - el.offsetHeight * 0.5).toFixed(1)}px, 0)`;
  }

  for (let i = 0; i < mapFloatPool.length; i++) {
    const el = mapFloatPool[i];
    const fe = worldSim.floatEvents[i];
    if (!fe) {
      el.style.transform = 'translate(-9999px, -9999px)';
      continue;
    }
    const p = 1 - fe.life / fe.maxLife;
    mapProj.set(fe.x, 3.2 + p * 3.5, fe.z).project(worldRenderer.camera);
    if (mapProj.z < -1 || mapProj.z > 1) {
      el.style.transform = 'translate(-9999px, -9999px)';
      continue;
    }
    const sx = (mapProj.x * 0.5 + 0.5) * w;
    const sy = (-mapProj.y * 0.5 + 0.5) * h;
    el.textContent = fe.text;
    el.style.color = fe.color;
    el.style.opacity = String(Math.max(0, 1 - p * p).toFixed(2));
    el.style.transform = `translate3d(${(sx - el.offsetWidth * 0.5).toFixed(1)}px, ${(sy - el.offsetHeight * 0.5).toFixed(1)}px, 0)`;
  }
}

// ---------- Tactical Controls & Minimap ----------
controls = createControls({
  canvas,
  camera,
  joystickZone: document.getElementById('joystick-zone'),
  joystickRing: document.getElementById('joystick-ring'),
  joystickKnob: document.getElementById('joystick-knob'),
  isActive: () => appMode === 'battle' && !settingsModal.isOpen(),
  onFocusChange: (mode) => {
    const label = mode.id === 'hero' ? `焦点：${OFFICERS[sim.allyHeroKey]?.name || '主将'}` : mode.label;
    focusLabel.textContent = label;
    battleUi.showToast(`镜头切换：${label.replace('焦点：', '')}`, 'info');
  },
  onAction: (action, arg) => {
    audio.unlock();
    if (appMode !== 'battle' || sim.phase !== 'playing' || settingsModal.isOpen()) return;
    if (action === 'officers') {
      battleUi.toggleOfficersModal();
      return;
    }
    if (sim.paused) return;
    if (action === 'formation') sim.setFormation(arg);
    else if (action === 'charge') sim.triggerCharge();
    else if (action === 'rally') sim.triggerRally();
    else if (action === 'guanyu') sim.summonGuanYu();
    else if (action === 'zhangfei') sim.summonZhangFei();
    else if (action === 'fire') sim.triggerFirePlot();
    else if (action === 'confuse') sim.triggerConfusePlot();
    else if (action === 'discord') sim.triggerDiscordPlot();
    else if (action === 'ambush') sim.triggerAmbushPlot();
    else if (action === 'duel' && sim.duelAvailable && !sim.duelDone) battleUi.openDuelModal();
  },
});

const minimap = createMinimap({
  canvas: minimapCanvas,
  onJumpWorld: (wx, wz) => {
    audio.unlock();
    haptic(12);
    controls.focusWorldPoint(wx, wz);
  },
});

function updateFormationUI(id) {
  const f = FORMATIONS[id];
  formationBadge.setAttribute('data-formation', id);
  formationBadgeText.textContent = `${f.name} · ${f.tacticShort}`;
  Object.entries(formButtons).forEach(([k, btn]) => {
    btn.classList.toggle('active', k === id);
  });
  const tName = f.tacticName;
  labelTacticEl.innerHTML = `${tName.slice(0, 2)}<br />${tName.slice(2)}`;
}

function syncBrotherButtons() {
  const compA = OFFICERS[sim.companionAKey] || OFFICERS.guanYu;
  const compB = OFFICERS[sim.companionBKey] || OFFICERS.zhangFei;
  nameBtnCompA.textContent = compA.name;
  nameBtnCompB.textContent = compB.name;
  btnGuanYu.classList.toggle('used', sim.companionAUsed);
  tagBtnGuanYu.textContent = sim.companionAUsed ? '已出战' : compA.skillName;
  btnZhangFei.classList.toggle('used', sim.companionBUsed);
  tagBtnZhangFei.textContent = sim.companionBUsed ? '已出战' : compB.skillName;
}

function syncStageIdentity() {
  const allyOff = OFFICERS[sim.allyHeroKey] || OFFICERS.liuBei;
  const enemyOff = OFFICERS[sim.enemyHeroKey] || OFFICERS[sim.stage.bossKey];
  const compA = OFFICERS[sim.companionAKey] || OFFICERS.guanYu;
  const compB = OFFICERS[sim.companionBKey] || OFFICERS.zhangFei;

  topHud.setAttribute('data-hero', sim.allyHeroKey);
  allyCrestEl.textContent = allyOff.char;
  worldTags.liu.name.textContent = allyOff.name;
  worldTags.guanyu.name.textContent = compA.name;
  worldTags.zhangfei.name.textContent = compB.name;
  const focusMode = controls.getFocusMode();
  if (focusMode.id === 'hero') focusLabel.textContent = `焦点：${allyOff.name}`;

  enemyCrestEl.textContent = activeMapBattleCtx ? activeMapBattleCtx.bossChar : enemyOff.char;
  worldTags.enemyHero.name.textContent = activeMapBattleCtx ? activeMapBattleCtx.bossName : enemyOff.name;
  if (activeMapBattleCtx) fortress.setCustomPlaque(activeMapBattleCtx.plaque);
  else fortress.setStagePlaque(sim.stage.id);

  const sk = allyOff.activeSkill;
  if (sk) {
    const skName = sk.name;
    labelHeroSkill.innerHTML = skName.length >= 4 ? `${skName.slice(0, 2)}<br />${skName.slice(2)}` : skName;
    subHeroSkill.textContent = sk.willCost > 0 ? `${sim.getWillCost(sk.willCost)}气` : sk.short;
  }

  costChargeEl.textContent = `${sim.getWillCost(SKILLS.charge.willCost)}气`;
  costFireEl.textContent = `${sim.getWillCost(STRATAGEMS.fire.willCost)}气`;
  costConfuseEl.textContent = `${sim.getWillCost(STRATAGEMS.confuse.willCost)}气`;
  costDiscordEl.textContent = `${sim.getWillCost(STRATAGEMS.discord.willCost)}气`;
  costAmbushEl.textContent = `${sim.getWillCost(STRATAGEMS.ambush.willCost)}气`;
}

// ---------- Event Bindings ----------
heroChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    const hKey = chip.getAttribute('data-hero') || 'liuBei';
    selectedHeroKey = OFFICERS[hKey] ? hKey : 'liuBei';
    heroChips.forEach((c) => c.classList.toggle('active', c === chip));
    const o = OFFICERS[selectedHeroKey];
    if (o && heroDescEl) {
      heroDescEl.textContent = `${o.name} · ${o.weaponName || ''} · 专属技【${o.activeSkill?.name || o.skillName}】${o.activeSkill?.short || ''}`;
    }
  });
});

terrainChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    const tId = chip.getAttribute('data-terrain') || 'siege';
    selectedTerrain = BATTLE_TERRAINS[tId] ? tId : 'siege';
    terrainChips.forEach((c) => c.classList.toggle('active', c === chip));
    terrainDescEl.textContent = BATTLE_TERRAINS[selectedTerrain].desc;
  });
});

stageChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    selectedStageIdx = Number(chip.getAttribute('data-stage')) || 0;
    stageChips.forEach((c) => c.classList.toggle('active', c === chip));
    fortress.setStagePlaque(STAGES[selectedStageIdx].id);
  });
});

stratChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    selectedStratId = chip.getAttribute('data-strat') || 'jianYong';
    stratChips.forEach((c) => c.classList.toggle('active', c === chip));
    strategistDescEl.textContent = STRATEGISTS[selectedStratId].skillDesc;
  });
});

btnEnterMap.addEventListener('click', enterMapMode);
btnStart.addEventListener('click', () => enterBattleMode(selectedStageIdx, null, false, selectedTerrain));
btnOpenSettings.addEventListener('click', () => {
  audio.unlock();
  settingsModal.open();
});
btnSettings.addEventListener('click', () => {
  audio.unlock();
  settingsModal.open();
});
btnMapSettings.addEventListener('click', () => {
  audio.unlock();
  settingsModal.open();
});

btnReplay.addEventListener('click', () =>
  enterBattleMode(sim.stageIndex, activeMapBattleCtx, launchedFromMap, activeMapBattleCtx?.battleTerrain || sim.battleTerrain),
);
btnNextStage.addEventListener('click', () => enterBattleMode(Math.min(STAGES.length - 1, sim.stageIndex + 1), null, false, 'siege'));
btnResetQuick.addEventListener('click', () =>
  enterBattleMode(sim.stageIndex, activeMapBattleCtx, launchedFromMap, activeMapBattleCtx?.battleTerrain || sim.battleTerrain),
);
btnBackMap.addEventListener('click', () => returnFromBattleToMap(false));
btnResultBackMap.addEventListener('click', () => returnFromBattleToMap(true));

// Map Toolbar
btnMapScheme.addEventListener('click', () => {
  audio.unlock();
  mapModals.openSchemeModal();
});
btnMapSpy.addEventListener('click', () => {
  audio.unlock();
  mapModals.openSpyModal();
});
btnMapHome.addEventListener('click', () => {
  audio.unlock();
  const home = worldSim.getSettlement('pingyuan');
  if (home) {
    const wp = hexToWorld(home.col, home.row);
    worldControls.panTo(wp.x, wp.z, 40);
    worldSim.pendingEngage = null;
    worldSim.selectedArmyId = null;
    worldSim.selectedCityId = home.id;
    worldSim.selectedHex = { col: home.col, row: home.row };
    worldSim.recomputeReachable();
    syncMapUI(true);
  }
});
btnMapOverview.addEventListener('click', () => {
  audio.unlock();
  worldControls.focusChinaOverview();
});
btnMapQuick3d.addEventListener('click', () => enterBattleMode(selectedStageIdx, null, true, selectedTerrain));
btnMapMute.addEventListener('click', () => {
  const nextEnabled = audio.isMuted();
  audio.setEnabled(nextEnabled);
  settingsModal.setSfxEnabled(nextEnabled, true);
  syncMuteButtons();
});
btnMapMenu.addEventListener('click', () => {
  appMode = 'title';
  mapUi.classList.add('hidden');
  mapModals.closeAll();
  settingsModal.close();
  topHud.classList.remove('hidden');
  overlayStart.classList.remove('hidden');
});
btnEndTurn.addEventListener('click', () => {
  audio.unlock();
  worldSim.endTurn();
  syncMapUI(true);
});
btnMapContinue.addEventListener('click', () => mapVictoryModal.classList.add('hidden'));
btnMapRestart.addEventListener('click', () => {
  worldSim.reset();
  mapVictoryModal.classList.add('hidden');
  const home = worldSim.getSettlement('pingyuan');
  if (home) {
    const wp = hexToWorld(home.col, home.row);
    worldControls.panTo(wp.x, wp.z, 42);
  }
  syncMapUI(true);
});

btnDismissRotate.addEventListener('click', () => rotateHint.classList.add('dismissed'));

btnMute.addEventListener('click', () => {
  const nextEnabled = audio.isMuted();
  audio.setEnabled(nextEnabled);
  settingsModal.setSfxEnabled(nextEnabled, true);
  syncMuteButtons();
  battleUi.showToast(nextEnabled ? '音效已开启' : '音效已静音', 'info');
});

btnCameraFocus.addEventListener('click', () => {
  audio.unlock();
  haptic(12);
  controls.cycleFocus();
});

btnGuanYu.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  sim.summonGuanYu();
});
btnZhangFei.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  sim.summonZhangFei();
});
btnPlotFire.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  sim.triggerFirePlot();
});
btnPlotConfuse.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  sim.triggerConfusePlot();
});
btnPlotDiscord.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  sim.triggerDiscordPlot();
});
btnPlotAmbush.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  sim.triggerAmbushPlot();
});
Object.entries(formButtons).forEach(([id, btn]) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    if (sim.phase === 'playing' && !sim.paused) sim.setFormation(id);
  });
});
btnCharge.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  sim.triggerCharge();
});
btnRally.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  sim.triggerRally();
});

// ---------- Resize Handling ----------
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / Math.max(1, h);
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  worldRenderer.camera.aspect = aspect;
  worldRenderer.camera.updateProjectionMatrix();
  const res = engineRenderer.resize(getRenderTargets());
  syncQualityTelemetry(res);
}
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));

// ---------- Throttled Battle HUD Sync ----------
const lastHud = {
  ally: -1,
  enemy: -1,
  allyWill: -1,
  enemyWill: -1,
  gate: -1,
  flag: -1,
  chargeCd: -1,
  rallyCd: -1,
  fireCd: -1,
  confuseCd: -1,
  discordCd: -1,
  ambushCd: -1,
  flagText: '',
  telemetryAt: 0,
};

function syncHUD(force = false) {
  if (force || sim.allyAliveCount !== lastHud.ally) {
    lastHud.ally = sim.allyAliveCount;
    allyCountEl.textContent = String(sim.allyAliveCount);
    allyBarFill.style.width = `${Math.round((sim.allyAliveCount / Math.max(1, sim.allyStartCount)) * 100)}%`;
  }
  if (force || sim.enemyAliveCount !== lastHud.enemy) {
    lastHud.enemy = sim.enemyAliveCount;
    enemyCountEl.textContent = String(sim.enemyAliveCount);
    enemyBarFill.style.width = `${Math.round((sim.enemyAliveCount / Math.max(1, sim.enemyStartCount)) * 100)}%`;
  }

  const aw = Math.round(sim.allyWill);
  if (force || aw !== lastHud.allyWill) {
    lastHud.allyWill = aw;
    allyWillText.textContent = `气${aw}`;
    allyWillFill.style.width = `${aw}%`;
  }
  const ew = Math.round(sim.enemyWill);
  if (force || ew !== lastHud.enemyWill) {
    lastHud.enemyWill = ew;
    enemyWillText.textContent = `气${ew}`;
    enemyWillFill.style.width = `${ew}%`;
  }

  const gatePct = sim.gateMaxHp > 0 ? Math.round((sim.gateHp / sim.gateMaxHp) * 100) : 0;
  if (force || gatePct !== lastHud.gate) {
    lastHud.gate = gatePct;
    gatePctEl.textContent = `${gatePct}%`;
  }

  const flagPct = Math.round(sim.flagCapture * 100);
  if (force || flagPct !== lastHud.flag) {
    lastHud.flag = flagPct;
    flagPctEl.textContent = `${flagPct}%`;
  }

  btnDuelTrigger.classList.toggle('hidden', !(sim.phase === 'playing' && sim.duelAvailable && !sim.duelDone && !sim.paused));

  const chargeCost = sim.getWillCost(SKILLS.charge.willCost);
  const cSec = sim.chargeCooldown > 0 ? Math.ceil(sim.chargeCooldown) : 0;
  if (force || cSec !== lastHud.chargeCd) {
    lastHud.chargeCd = cSec;
    btnCharge.classList.toggle('cooldown', cSec > 0);
    cdCharge.textContent = cSec > 0 ? `${cSec}` : '';
  }
  btnCharge.classList.toggle('active', sim.chargeTimer > 0);
  btnCharge.classList.toggle('low-will', sim.allyWill < chargeCost);
  maskCharge.style.height = `${Math.round((sim.chargeCooldown / SKILLS.charge.cooldown) * 100)}%`;

  const heroSk = OFFICERS[sim.allyHeroKey]?.activeSkill;
  const heroSkCost = heroSk?.willCost ? sim.getWillCost(heroSk.willCost) : 0;
  const heroMaxCd = Math.max(1, sim.heroSkillMaxCd || heroSk?.cooldown || SKILLS.rally.cooldown);
  const rSec = sim.rallyCooldown > 0 ? Math.ceil(sim.rallyCooldown) : 0;
  if (force || rSec !== lastHud.rallyCd) {
    lastHud.rallyCd = rSec;
    btnRally.classList.toggle('cooldown', rSec > 0);
    cdRally.textContent = rSec > 0 ? `${rSec}` : '';
  }
  btnRally.classList.toggle('active', sim.rallyTimer > 0);
  btnRally.classList.toggle('low-will', heroSkCost > 0 && sim.allyWill < heroSkCost);
  maskRally.style.height = `${Math.round((sim.rallyCooldown / heroMaxCd) * 100)}%`;

  const fireCost = sim.getWillCost(STRATAGEMS.fire.willCost);
  const fSec = sim.fireCooldown > 0 ? Math.ceil(sim.fireCooldown) : 0;
  if (force || fSec !== lastHud.fireCd) {
    lastHud.fireCd = fSec;
    btnPlotFire.classList.toggle('cooldown', fSec > 0);
    cdFire.textContent = fSec > 0 ? `${fSec}` : '';
  }
  btnPlotFire.classList.toggle('low-will', sim.allyWill < fireCost);
  maskFire.style.height = `${Math.round((sim.fireCooldown / STRATAGEMS.fire.cooldown) * 100)}%`;

  const confuseCost = sim.getWillCost(STRATAGEMS.confuse.willCost);
  const cfSec = sim.confuseCooldown > 0 ? Math.ceil(sim.confuseCooldown) : 0;
  if (force || cfSec !== lastHud.confuseCd) {
    lastHud.confuseCd = cfSec;
    btnPlotConfuse.classList.toggle('cooldown', cfSec > 0);
    cdConfuse.textContent = cfSec > 0 ? `${cfSec}` : '';
  }
  btnPlotConfuse.classList.toggle('low-will', sim.allyWill < confuseCost);
  maskConfuse.style.height = `${Math.round((sim.confuseCooldown / STRATAGEMS.confuse.cooldown) * 100)}%`;

  const discordCost = sim.getWillCost(STRATAGEMS.discord.willCost);
  const dSec = sim.discordCooldown > 0 ? Math.ceil(sim.discordCooldown) : 0;
  if (force || dSec !== lastHud.discordCd) {
    lastHud.discordCd = dSec;
    btnPlotDiscord.classList.toggle('cooldown', dSec > 0);
    cdDiscord.textContent = dSec > 0 ? `${dSec}` : '';
  }
  btnPlotDiscord.classList.toggle('low-will', sim.allyWill < discordCost);
  maskDiscord.style.height = `${Math.round((sim.discordCooldown / STRATAGEMS.discord.cooldown) * 100)}%`;

  const ambushCost = sim.getWillCost(STRATAGEMS.ambush.willCost);
  const aSec = sim.ambushCooldown > 0 ? Math.ceil(sim.ambushCooldown) : 0;
  if (force || aSec !== lastHud.ambushCd) {
    lastHud.ambushCd = aSec;
    btnPlotAmbush.classList.toggle('cooldown', aSec > 0);
    cdAmbush.textContent = aSec > 0 ? `${aSec}` : '';
  }
  btnPlotAmbush.classList.toggle('low-will', sim.allyWill < ambushCost);
  maskAmbush.style.height = `${Math.round((sim.ambushCooldown / STRATAGEMS.ambush.cooldown) * 100)}%`;

  const now = performance.now();
  if (force || now - lastHud.telemetryAt > 450) {
    lastHud.telemetryAt = now;
    topHud.setAttribute('data-drawcalls', String(postPipeline.getSceneDrawCalls()));
    topHud.setAttribute('data-fps', String(Math.round(smoothFps)));
    topHud.setAttribute('data-quality', engineRenderer.getQuality());
    topHud.setAttribute('data-dpr', engineRenderer.getEffectiveDpr().toFixed(2));
    topHud.setAttribute('data-phase', sim.phase);
    topHud.setAttribute('data-stage', String(sim.stageIndex));
    topHud.setAttribute('data-will', `${aw}/${ew}`);
    topHud.setAttribute('data-duel', sim.duelDone ? 'done' : sim.duelAvailable ? 'ready' : '0');
    if (settingsModal.isOpen()) settingsModal.refreshPerf();
  }
}

// ---------- Projected 3D Labels (Battle) ----------
const projVec = new THREE.Vector3();
function projectTagPos(wx, wy, wz, visible) {
  if (!visible || sim.phase === 'title') return null;
  projVec.set(wx, wy, wz).project(camera);
  if (projVec.z < -1 || projVec.z > 1) return null;
  const x = (projVec.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
  if (x < -40 || x > window.innerWidth + 40 || y < 68 || y > window.innerHeight - 10) return null;
  return { x, y };
}

function applyTagTransform(el, pt) {
  if (!pt) {
    el.style.transform = 'translate(-9999px, -9999px)';
    return;
  }
  el.style.transform = `translate3d(${(pt.x - el.offsetWidth * 0.5).toFixed(1)}px, ${(pt.y - el.offsetHeight).toFixed(1)}px, 0)`;
}

function updateWorldTags(dt) {
  const heroTagList = [];
  if (sim.allyHero?.alive) {
    const h = sim.allyHero;
    worldTags.liu.hp.style.width = `${Math.round((h.hp / h.maxHp) * 100)}%`;
    const pt = projectTagPos(h.x, getTerrainHeight(h.x, h.z) + 5.7, h.z, true);
    if (pt) heroTagList.push({ el: worldTags.liu.el, pt });
    else applyTagTransform(worldTags.liu.el, null);
  } else applyTagTransform(worldTags.liu.el, null);

  if (sim.guanYu?.alive) {
    const g = sim.guanYu;
    worldTags.guanyu.hp.style.width = `${Math.round((g.hp / g.maxHp) * 100)}%`;
    const pt = projectTagPos(g.x, getTerrainHeight(g.x, g.z) + 5.7, g.z, true);
    if (pt) heroTagList.push({ el: worldTags.guanyu.el, pt });
    else applyTagTransform(worldTags.guanyu.el, null);
  } else applyTagTransform(worldTags.guanyu.el, null);

  if (sim.zhangFei?.alive) {
    const z = sim.zhangFei;
    worldTags.zhangfei.hp.style.width = `${Math.round((z.hp / z.maxHp) * 100)}%`;
    const pt = projectTagPos(z.x, getTerrainHeight(z.x, z.z) + 5.7, z.z, true);
    if (pt) heroTagList.push({ el: worldTags.zhangfei.el, pt });
    else applyTagTransform(worldTags.zhangfei.el, null);
  } else applyTagTransform(worldTags.zhangfei.el, null);

  if (sim.enemyHero?.alive) {
    const eh = sim.enemyHero;
    worldTags.enemyHero.hp.style.width = `${Math.round((eh.hp / eh.maxHp) * 100)}%`;
    const pt = projectTagPos(
      eh.x,
      getTerrainHeight(eh.x, eh.z) + ((sim.enemyHeroKey || sim.stage.bossKey) === 'luBu' ? 6.2 : 5.6),
      eh.z,
      true,
    );
    if (pt) heroTagList.push({ el: worldTags.enemyHero.el, pt });
    else applyTagTransform(worldTags.enemyHero.el, null);
  } else applyTagTransform(worldTags.enemyHero.el, null);

  heroTagList.sort((a, b) => a.pt.y - b.pt.y);
  for (let i = 0; i < heroTagList.length; i++) {
    for (let j = i + 1; j < heroTagList.length; j++) {
      const a = heroTagList[i].pt;
      const b = heroTagList[j].pt;
      if (Math.abs(a.x - b.x) < 58 && Math.abs(a.y - b.y) < 28) {
        if (a.y - 26 >= 70) a.y -= 24;
        else b.y += 24;
      }
    }
    applyTagTransform(heroTagList[i].el, heroTagList[i].pt);
  }

  if (sim.battleTerrain === 'siege' && sim.gateHp > 0) {
    const gPt = projectTagPos(WORLD.gatePos.x, getTerrainHeight(0, WORLD.wallZ) + 12.6, WORLD.wallZ, true);
    if (gPt && gPt.y < 86) gPt.y = 86;
    applyTagTransform(worldTags.gate.el, gPt);
    worldTags.gate.hp.style.width = `${Math.round((sim.gateHp / sim.gateMaxHp) * 100)}%`;
  } else applyTagTransform(worldTags.gate.el, null);

  const drumPt = projectTagPos(WORLD.drumPos.x, getTerrainHeight(WORLD.drumPos.x, WORLD.drumPos.z) + 6.8, WORLD.drumPos.z, true);
  applyTagTransform(worldTags.drum.el, drumPt);

  const isSiege = sim.battleTerrain === 'siege';
  const fText = isSiege
    ? sim.flagCapture >= 1 ? '我军粮旗' : sim.flagContested ? '粮仓争夺' : '粮仓帅旗'
    : sim.flagCapture >= 1 ? '我军帅旗' : sim.flagContested ? '帅旗争夺' : '北阵帅旗';
  if (fText !== lastHud.flagText) {
    lastHud.flagText = fText;
    worldTags.flag.text.textContent = fText;
  }
  const fp = sim.getActiveFlagPos();
  const fPt = projectTagPos(fp.x, getTerrainHeight(fp.x, fp.z) + 11.4, fp.z, true);
  if (fPt && fPt.y < 86) fPt.y = 86;
  applyTagTransform(worldTags.flag.el, fPt);
  worldTags.flag.fill.style.width = `${Math.round(sim.flagCapture * 100)}%`;

  battleUi.updateFloatTexts(dt);
}

// ---------- Main Loop ----------
let prevTime = performance.now();

touchControls.classList.add('hidden');
minimapWrap.classList.add('hidden');
syncStageIdentity();
updateFormationUI(sim.formation);
syncBrotherButtons();
syncHUD(true);
syncMapUI(true);

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = (now - prevTime) / 1000;
  prevTime = now;
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  globalTime += dt;
  smoothFps = smoothFps * 0.9 + (1 / Math.max(0.001, rawDt)) * 0.1;

  if (appMode === 'map') {
    worldSim.step(dt);
    worldControls.update(dt);
    worldRenderer.sync(worldSim, globalTime);
    renderer.render(worldRenderer.scene, worldRenderer.camera);
    updateMapLabels();
    chinaMinimap.draw(worldSim, worldControls.getFocusWorld(), false);
    syncMapUI(false);
    return;
  }

  const move = sim.phase === 'playing' && !sim.paused ? controls.getMoveInput() : { x: 0, z: 0, mag: 0 };
  sim.step(dt, move.x, move.z, move.mag);

  const time = sim.time;
  env.update(dt, time);
  updateFlutteringFlags(flutteringFlags, time);
  fortress.updateDrumAura(time, sim.allyNearDrum);
  const gateRatio = sim.gateMaxHp > 0 ? sim.gateHp / sim.gateMaxHp : 1;
  fortress.update(dt, time, gateRatio, sim.flagCapture, sim.flagContested, sim.flagAllyDom);
  unitsRenderer.sync(sim, time, dt);
  controls.updateCamera(dt, sim, time);

  postPipeline.render();
  syncHUD(false);
  updateWorldTags(dt);
  if (sim.phase === 'playing') {
    minimap.draw(sim, controls.getFocusWorldPos(), false);
  }
}

requestAnimationFrame(animate);

// Verification inspection hook
window.__TK190 = {
  getState() {
    const totals = worldSim.getPlayerTotals();
    return {
      appMode,
      phase: sim.phase,
      paused: sim.paused,
      stageIndex: sim.stageIndex,
      battleTerrain: sim.battleTerrain,
      allyHeroKey: sim.allyHeroKey,
      enemyHeroKey: sim.enemyHeroKey,
      spiesCount: worldSim.spies.length,
      schemesDone: worldSim.schemesDone,
      turn: worldSim.turn,
      playerCities: totals.cities,
      totalCities: totals.totalCities,
      worldArmies: worldSim.armies.length,
      pingyuanOfficers: (worldSim.getSettlement('pingyuan')?.officers || []).length,
      selectedHex: worldSim.selectedHex,
      worldDrawCalls: appMode === 'map' ? renderer.info.render.calls : 0,
      fps: Math.round(smoothFps),
      drawCalls: postPipeline.getSceneDrawCalls(),
      quality: engineRenderer.getQuality(),
      dprCap: engineRenderer.getDprCap(),
      pixelRatio: renderer.getPixelRatio(),
      sfxEnabled: audio.isEnabled(),
      allyAlive: sim.allyAliveCount,
      enemyAlive: sim.enemyAliveCount,
      allyWill: Math.round(sim.allyWill),
      enemyWill: Math.round(sim.enemyWill),
      formation: sim.formation,
    };
  },
};

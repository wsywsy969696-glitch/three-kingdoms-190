import * as THREE from 'three';
import './style.css';
import {
  FORMATIONS,
  OFFICERS,
  SKILLS,
  STAGES,
  STRATAGEMS,
  STRATEGISTS,
  WORLD,
} from './game/config.js';
import { createEnvironment, createWarmSkyEnvMap, getTerrainHeight } from './game/terrain.js';
import { createFortress } from './game/fortress.js';
import { createUnitsRenderer } from './game/unitsRenderer.js';
import { updateFlutteringFlags } from './game/geometry.js';
import { createSimulation } from './game/simulation.js';
import { createDuelSession } from './game/duel.js';
import { createAudio } from './game/audio.js';
import { createControls } from './game/controls.js';
import { createMinimap } from './game/minimap.js';
import { createPostPipeline } from './game/postprocessing.js';

// ---------- DOM References ----------
const canvas = document.getElementById('game-canvas');
const topHud = document.getElementById('top-hud');
const minimapWrap = document.getElementById('minimap-wrap');
const minimapCanvas = document.getElementById('tactical-minimap');
const floatTextsContainer = document.getElementById('float-texts');

const touchControls = document.getElementById('touch-controls');
const overlayStart = document.getElementById('overlay-start');
const overlayResult = document.getElementById('overlay-result');
const overlayDuel = document.getElementById('overlay-duel');
const overlayOfficers = document.getElementById('overlay-officers');
const rotateHint = document.getElementById('rotate-hint');
const toastEl = document.getElementById('battle-toast');

const cutinEl = document.getElementById('san11-cutin');
const cutinCharEl = document.getElementById('cutin-char');
const cutinNameEl = document.getElementById('cutin-name');
const cutinSkillEl = document.getElementById('cutin-skill');
const cutinQuoteEl = document.getElementById('cutin-quote');

const allyCountEl = document.getElementById('ally-count');
const allyBarFill = document.getElementById('ally-bar-fill');
const allyWillText = document.getElementById('ally-will-text');
const allyWillFill = document.getElementById('ally-will-fill');
const enemyCountEl = document.getElementById('enemy-count');
const enemyBarFill = document.getElementById('enemy-bar-fill');
const enemyWillText = document.getElementById('enemy-will-text');
const enemyWillFill = document.getElementById('enemy-will-fill');
const enemyCrestEl = document.getElementById('enemy-crest');
const formationBadge = document.getElementById('formation-badge');
const formationBadgeText = document.getElementById('formation-badge-text');
const gatePctEl = document.getElementById('gate-pct');
const flagPctEl = document.getElementById('flag-pct');

const btnOfficers = document.getElementById('btn-officers');
const btnCloseOfficers = document.getElementById('btn-close-officers');
const officerGrid = document.getElementById('officer-grid');
const btnQuality = document.getElementById('btn-quality');
const btnMute = document.getElementById('btn-mute');
const btnResetQuick = document.getElementById('btn-reset-quick');
const btnStart = document.getElementById('btn-start');
const btnReplay = document.getElementById('btn-replay');
const btnNextStage = document.getElementById('btn-next-stage');
const btnDismissRotate = document.getElementById('btn-dismiss-rotate');
const btnCameraFocus = document.getElementById('btn-camera-focus');
const focusLabel = document.getElementById('focus-label');

const strategistDescEl = document.getElementById('strategist-desc');
const stageChips = Array.from(document.querySelectorAll('#stage-picker .pick-chip'));
const stratChips = Array.from(document.querySelectorAll('#strategist-picker .pick-chip'));

const btnDuelTrigger = document.getElementById('btn-duel-trigger');
const btnGuanYu = document.getElementById('btn-summon-guanyu');
const tagBtnGuanYu = document.getElementById('tag-btn-guanyu');
const btnZhangFei = document.getElementById('btn-summon-zhangfei');
const tagBtnZhangFei = document.getElementById('tag-btn-zhangfei');

const btnPlotFire = document.getElementById('btn-plot-fire');
const costFireEl = document.getElementById('cost-fire');
const maskFire = document.getElementById('mask-fire');
const cdFire = document.getElementById('cd-fire');
const btnPlotConfuse = document.getElementById('btn-plot-confuse');
const costConfuseEl = document.getElementById('cost-confuse');
const maskConfuse = document.getElementById('mask-confuse');
const cdConfuse = document.getElementById('cd-confuse');

const btnCharge = document.getElementById('btn-skill-charge');
const labelTacticEl = document.getElementById('label-tactic');
const costChargeEl = document.getElementById('cost-charge');
const cdCharge = document.getElementById('cd-charge');
const maskCharge = document.getElementById('mask-charge');
const btnRally = document.getElementById('btn-skill-rally');
const cdRally = document.getElementById('cd-rally');
const maskRally = document.getElementById('mask-rally');

const formButtons = {
  snake: document.getElementById('btn-form-snake'),
  square: document.getElementById('btn-form-square'),
  wedge: document.getElementById('btn-form-wedge'),
};

const worldTags = {
  liu: { el: document.getElementById('tag-liu'), hp: document.getElementById('tag-liu-hp') },
  guanyu: { el: document.getElementById('tag-guanyu'), hp: document.getElementById('tag-guanyu-hp') },
  zhangfei: { el: document.getElementById('tag-zhangfei'), hp: document.getElementById('tag-zhangfei-hp') },
  gate: { el: document.getElementById('tag-gate'), hp: document.getElementById('tag-gate-hp') },
  flag: {
    el: document.getElementById('tag-flag'),
    fill: document.getElementById('tag-flag-fill'),
    text: document.getElementById('tag-flag-text'),
  },
  drum: { el: document.getElementById('tag-drum') },
  enemyHero: {
    el: document.getElementById('tag-enemy-hero'),
    name: document.getElementById('tag-enemy-name'),
    hp: document.getElementById('tag-enemy-hp'),
  },
};

// Duel DOM refs
const duelTitleEl = document.getElementById('duel-title');
const duelRoundEl = document.getElementById('duel-round');
const duelAllyCharEl = document.getElementById('duel-ally-char');
const duelAllyNameEl = document.getElementById('duel-ally-name');
const duelAllyMetaEl = document.getElementById('duel-ally-meta');
const duelAllyHpNum = document.getElementById('duel-ally-hp-num');
const duelAllyHpFill = document.getElementById('duel-ally-hp');
const duelAllySpNum = document.getElementById('duel-ally-sp-num');
const duelAllySpFill = document.getElementById('duel-ally-sp');
const duelEnemyCharEl = document.getElementById('duel-enemy-char');
const duelEnemyNameEl = document.getElementById('duel-enemy-name');
const duelEnemyMetaEl = document.getElementById('duel-enemy-meta');
const duelEnemyHpNum = document.getElementById('duel-enemy-hp-num');
const duelEnemyHpFill = document.getElementById('duel-enemy-hp');
const duelEnemySpNum = document.getElementById('duel-enemy-sp-num');
const duelEnemySpFill = document.getElementById('duel-enemy-sp');
const duelSwitchRow = document.getElementById('duel-switch-row');
const duelPickBtns = Array.from(document.querySelectorAll('.duel-pick'));
const duelLogEl = document.getElementById('duel-log');
const btnDuelStrike = document.getElementById('btn-duel-strike');
const btnDuelCounter = document.getElementById('btn-duel-counter');
const btnDuelMusou = document.getElementById('btn-duel-musou');
const btnDuelRetreat = document.getElementById('btn-duel-retreat');

// Result DOM refs
const resultRankEl = document.getElementById('result-rank');
const resultEra = document.getElementById('result-era');
const resultTitle = document.getElementById('result-title');
const statTime = document.getElementById('stat-time');
const statAlly = document.getElementById('stat-ally');
const statKills = document.getElementById('stat-kills');
const statSan11 = document.getElementById('stat-san11');

// ---------- Haptics ----------
function haptic(pattern) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Ignore unsupported devices
  }
}

// ---------- Renderer & Scene ----------
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfd0b2);
scene.environment = createWarmSkyEnvMap(renderer);
scene.environmentIntensity = 0.85;

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.8, 220);

const flutteringFlags = [];
const env = createEnvironment(scene, flutteringFlags);
const fortress = createFortress(scene, flutteringFlags, env.campFlamePositions);
const unitsRenderer = createUnitsRenderer(scene, flutteringFlags);
const postPipeline = createPostPipeline(renderer, scene, camera);
const audio = createAudio();

// ---------- Selected Stage & Strategist ----------
let selectedStageIdx = 0;
let selectedStratId = 'jianYong';
let activeDuel = null;
let duelCloseTimer = null;

// ---------- Quality Tier Management ----------
const QUALITY_MODES = ['auto', 'high', 'medium', 'low'];
const QUALITY_LABELS = { auto: '自', high: '高', medium: '中', low: '低' };
let qualityModeIdx = 0;
let activeTier = 'high';
let currentShadowSize = 2048;
let autoCheckTimer = 0;

function setShadowMapResolution(size) {
  if (currentShadowSize === size) return;
  currentShadowSize = size;
  env.sun.shadow.mapSize.set(size, size);
  if (env.sun.shadow.map) {
    env.sun.shadow.map.dispose();
    env.sun.shadow.map = null;
  }
}

function applyQualityTier(tier) {
  activeTier = tier;
  let dpr = 1.0;
  if (tier === 'high') {
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.shadowMap.enabled = true;
    env.sun.castShadow = true;
    setShadowMapResolution(2048);
    fortress.setTorchLight(true);
    env.grassMesh.visible = true;
    env.cloudMesh.visible = true;
    env.godRays.visible = true;
    env.dustMotes.visible = true;
    sim.maxParticles = 200;
    unitsRenderer.setMaxParticles(200);
    postPipeline.setMode('high');
  } else if (tier === 'medium') {
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    renderer.shadowMap.enabled = true;
    env.sun.castShadow = true;
    setShadowMapResolution(1024);
    fortress.setTorchLight(true);
    env.grassMesh.visible = true;
    env.cloudMesh.visible = true;
    env.godRays.visible = true;
    env.dustMotes.visible = true;
    sim.maxParticles = 120;
    unitsRenderer.setMaxParticles(120);
    postPipeline.setMode('medium');
  } else {
    dpr = 1.0;
    renderer.shadowMap.enabled = false;
    env.sun.castShadow = false;
    fortress.setTorchLight(false);
    env.grassMesh.visible = false;
    env.cloudMesh.visible = true;
    env.godRays.visible = false;
    env.dustMotes.visible = false;
    sim.maxParticles = 60;
    unitsRenderer.setMaxParticles(60);
    postPipeline.setMode('low');
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.needsUpdate = true;
  renderer.setSize(w, h, false);
  postPipeline.resize(w, h, dpr);
  topHud.setAttribute('data-quality', `${QUALITY_MODES[qualityModeIdx]}:${activeTier}`);
}

// ---------- Floating Combat Text Pool ----------
const FLOAT_POOL_SIZE = 12;
const floatNodes = [];
const activeFloats = [];
for (let i = 0; i < FLOAT_POOL_SIZE; i++) {
  const el = document.createElement('div');
  el.className = 'float-pop';
  floatTextsContainer.appendChild(el);
  floatNodes.push(el);
}

function spawnFloatText(x, y, z, text, kind = 'counter') {
  if (activeFloats.length >= FLOAT_POOL_SIZE) {
    const old = activeFloats.shift();
    old.el.style.transform = 'translate(-9999px, -9999px)';
  }
  const used = new Set(activeFloats.map((f) => f.el));
  const el = floatNodes.find((n) => !used.has(n));
  if (!el) return;
  el.textContent = text;
  el.className = `float-pop kind-${kind}`;
  activeFloats.push({ el, x, y, z, life: 0.9, maxLife: 0.9 });
}

function clearFloatTexts() {
  activeFloats.length = 0;
  floatNodes.forEach((el) => {
    el.style.transform = 'translate(-9999px, -9999px)';
  });
}

// ---------- Toast & Cut-in Banner ----------
let toastTimer = null;
function showToast(text, tone = 'info') {
  toastEl.textContent = text;
  toastEl.className = `show tone-${tone}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 2400);
}

let cutinTimer = null;
function showCutin({ char = '关', name = '', skill = '', quote = '', tone = 'ally' }) {
  cutinCharEl.textContent = char;
  cutinNameEl.textContent = name;
  cutinSkillEl.textContent = skill;
  cutinQuoteEl.textContent = quote;
  cutinEl.className = `show tone-${tone}`;
  clearTimeout(cutinTimer);
  cutinTimer = setTimeout(() => {
    cutinEl.classList.remove('show');
  }, 2100);
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function computeRank(sim) {
  if (sim.victoryType === 'defeat') return 'B';
  let score = 0;
  const allyRatio = sim.allyAliveCount / Math.max(1, sim.allyStartCount);
  if (allyRatio >= 0.65) score += 2;
  else if (allyRatio >= 0.45) score += 1;
  if (sim.elapsed <= 95) score += 2;
  else if (sim.elapsed <= 150) score += 1;
  if (sim.duelWon) score += 2;
  if (sim.stratagemCount + sim.fireChainCount >= 2) score += 1;
  return score >= 5 ? 'S' : score >= 3 ? 'A' : 'B';
}

function showSettlement(sim) {
  touchControls.classList.add('hidden');
  minimapWrap.classList.add('hidden');
  overlayDuel.classList.add('hidden');
  overlayOfficers.classList.add('hidden');
  overlayResult.classList.remove('hidden');

  const rank = computeRank(sim);
  resultRankEl.textContent = rank;

  if (sim.victoryType === 'gate') {
    resultEra.textContent = `${sim.stage.name} · 破关大捷`;
    resultTitle.textContent = '大胜 · 攻破城门';
  } else if (sim.victoryType === 'flag') {
    resultEra.textContent = `${sim.stage.name} · 断粮夺旗`;
    resultTitle.textContent = '大胜 · 夺旗立功';
  } else {
    resultEra.textContent = '胜败兵家常事';
    resultTitle.textContent = '暂退 · 重整旗鼓';
  }

  const canAdvance = sim.victoryType !== 'defeat' && sim.stageIndex < STAGES.length - 1;
  btnNextStage.classList.toggle('hidden', !canAdvance);
  btnReplay.classList.toggle('secondary', canAdvance);

  statTime.textContent = formatClock(sim.elapsed);
  statAlly.textContent = `${sim.allyAliveCount} / ${sim.allyStartCount}`;
  statKills.textContent = `${sim.enemyStartCount - sim.enemyAliveCount} / ${sim.critCount}暴`;
  statSan11.textContent = `${sim.stratagemCount}次 / ${sim.duelWon ? '单挑胜' : sim.duelDone ? '已交锋' : '未战'}`;
}

// ---------- Simulation & Audio Wiring ----------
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
      controls.addShake(0.24);
      break;
    case 'fire':
      audio.playFire();
      haptic([28, 16, 36]);
      controls.addShake(0.36);
      break;
    case 'confuse':
      audio.playConfuse();
      haptic([18, 20, 18]);
      break;
    case 'crit':
      audio.playCrit();
      controls.addShake(0.16);
      break;
    case 'rally':
      audio.playRally();
      haptic([22, 22, 28]);
      break;
    case 'guanyu':
      audio.playGuanYu();
      haptic([30, 18, 46]);
      controls.addShake(0.38);
      syncBrotherButtons();
      break;
    case 'zhangfei':
      audio.playZhangFei();
      haptic([36, 20, 50]);
      controls.addShake(0.52);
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
      showCutin(payload);
      break;
    case 'floatText':
      spawnFloatText(payload.x, payload.y, payload.z, payload.text, payload.kind);
      break;
    case 'toast':
      showToast(payload.text, payload.tone);
      break;
    case 'victory':
      if (payload.type === 'gate') {
        fortress.triggerGateBreak();
        controls.addShake(0.75);
      }
      audio.playVictory();
      haptic([40, 28, 60]);
      showSettlement(sim);
      break;
    case 'defeat':
      audio.playDefeat();
      showSettlement(sim);
      break;
  }
});

applyQualityTier('high');

// ---------- Controls & Interactive Minimap ----------
const controls = createControls({
  canvas,
  camera,
  joystickZone: document.getElementById('joystick-zone'),
  joystickRing: document.getElementById('joystick-ring'),
  joystickKnob: document.getElementById('joystick-knob'),
  onFocusChange: (mode) => {
    focusLabel.textContent = mode.label;
    showToast(`镜头切换：${mode.label.replace('焦点：', '')}`, 'info');
  },
  onAction: (action, arg) => {
    audio.unlock();
    if (sim.phase !== 'playing') return;
    if (action === 'officers') {
      toggleOfficersModal();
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
    else if (action === 'duel' && sim.duelAvailable && !sim.duelDone) openDuelModal();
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
  btnGuanYu.classList.toggle('used', sim.guanYuUsed);
  tagBtnGuanYu.textContent = sim.guanYuUsed ? '已出战' : '神将';
  btnZhangFei.classList.toggle('used', sim.zhangFeiUsed);
  tagBtnZhangFei.textContent = sim.zhangFeiUsed ? '已出战' : '威风';
}

function syncStageIdentity() {
  enemyCrestEl.textContent = sim.stage.bossChar;
  worldTags.enemyHero.name.textContent = OFFICERS[sim.stage.bossKey].name;
  fortress.setStagePlaque(sim.stage.id);
  costChargeEl.textContent = `${sim.getWillCost(SKILLS.charge.willCost)}气`;
  costFireEl.textContent = `${sim.getWillCost(STRATAGEMS.fire.willCost)}气`;
  costConfuseEl.textContent = `${sim.getWillCost(STRATAGEMS.confuse.willCost)}气`;
}

// ---------- Duel UI Logic ----------
function renderDuelModal() {
  if (!activeDuel) return;
  const s = activeDuel;
  duelTitleEl.textContent = `武将单挑 · ${sim.stage.subtitle}`;
  duelRoundEl.textContent = s.round === 0 ? '整备出阵' : `第 ${s.round} / ${s.maxRounds} 合`;

  duelAllyCharEl.textContent = s.ally.char;
  duelAllyNameEl.textContent = s.ally.name;
  duelAllyMetaEl.textContent = `武${s.ally.war} · ${s.ally.skillName}`;
  duelAllyHpNum.textContent = String(s.allyHp);
  duelAllyHpFill.style.width = `${Math.round((s.allyHp / s.allyMaxHp) * 100)}%`;
  duelAllySpNum.textContent = String(s.allySpirit);
  duelAllySpFill.style.width = `${s.allySpirit}%`;

  duelEnemyCharEl.textContent = s.enemy.char;
  duelEnemyNameEl.textContent = s.enemy.name;
  duelEnemyMetaEl.textContent = `武${s.enemy.war} · ${s.enemy.skillName}`;
  duelEnemyHpNum.textContent = String(s.enemyHp);
  duelEnemyHpFill.style.width = `${Math.round((s.enemyHp / s.enemyMaxHp) * 100)}%`;
  duelEnemySpNum.textContent = String(s.enemySpirit);
  duelEnemySpFill.style.width = `${s.enemySpirit}%`;

  duelSwitchRow.classList.toggle('hidden', s.round > 0 || s.status !== 'active');
  duelPickBtns.forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-fighter') === s.ally.id);
  });

  duelLogEl.textContent = s.log;
  const finished = s.status !== 'active';
  btnDuelStrike.disabled = finished;
  btnDuelCounter.disabled = finished;
  btnDuelMusou.disabled = finished || s.allySpirit < 50;
}

function openDuelModal() {
  if (!sim.enemyHero?.alive || sim.duelDone || activeDuel) return;
  audio.playDuelStart();
  haptic([35, 25, 45]);
  clearTimeout(duelCloseTimer);
  sim.paused = true;

  const allyRef = sim.guanYu?.alive ? sim.guanYu : sim.zhangFei?.alive ? sim.zhangFei : sim.allyHero;
  sim.duelCamTarget = {
    x: (allyRef.x + sim.enemyHero.x) * 0.5,
    z: (allyRef.z + sim.enemyHero.z) * 0.5,
  };

  const defaultOfficer = sim.guanYu?.alive
    ? OFFICERS.guanYu
    : sim.zhangFei?.alive
      ? OFFICERS.zhangFei
      : OFFICERS.liuBei;
  const brothersPresent = !!(sim.guanYu?.alive && sim.zhangFei?.alive);
  activeDuel = createDuelSession(defaultOfficer, OFFICERS[sim.stage.bossKey], brothersPresent);
  renderDuelModal();
  overlayDuel.classList.remove('hidden');
}

function closeDuelAndResolve(status) {
  if (!activeDuel) return;
  const fighterId = activeDuel.ally.id;
  overlayDuel.classList.add('hidden');
  activeDuel = null;
  sim.paused = false;
  sim.resolveDuelResult(status, fighterId);
  syncHUD(true);
}

function handleDuelMove(choice) {
  if (!activeDuel || activeDuel.status !== 'active') return;
  audio.playDuelHit();
  haptic([24, 15, 32]);
  const res = activeDuel.playRound(choice);
  renderDuelModal();
  if (res && res.status !== 'active') {
    duelCloseTimer = setTimeout(() => {
      closeDuelAndResolve(res.status);
    }, 950);
  }
}

duelPickBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!activeDuel) return;
    const key = btn.getAttribute('data-fighter');
    if (OFFICERS[key]) {
      activeDuel.setAllyOfficer(OFFICERS[key]);
      renderDuelModal();
    }
  });
});

btnDuelStrike.addEventListener('click', () => handleDuelMove('strike'));
btnDuelCounter.addEventListener('click', () => handleDuelMove('counter'));
btnDuelMusou.addEventListener('click', () => handleDuelMove('musou'));
btnDuelRetreat.addEventListener('click', () => {
  clearTimeout(duelCloseTimer);
  closeDuelAndResolve('retreat');
});
btnDuelTrigger.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  openDuelModal();
});

// ---------- Officers Five-Stat Dossier Modal ----------
function buildOfficerCardHTML(o, isEnemy = false) {
  return `<div class="officer-item${isEnemy ? ' enemy' : ''}">
    <div class="officer-head"><strong>${o.name} · ${o.title}</strong><span>特技：${o.skillName}</span></div>
    <div class="officer-stats">
      <span>统 <b>${o.lead}</b></span>
      <span>武 <b>${o.war}</b></span>
      <span>智 <b>${o.int}</b></span>
      <span>政 <b>${o.pol}</b></span>
      <span>魅 <b>${o.cha}</b></span>
    </div>
    <div class="officer-desc">${o.skillDesc}</div>
  </div>`;
}

function toggleOfficersModal(forceShow) {
  const willShow = typeof forceShow === 'boolean' ? forceShow : overlayOfficers.classList.contains('hidden');
  if (willShow && !activeDuel && sim.phase === 'playing') {
    const strat = sim.strategist;
    const boss = OFFICERS[sim.stage.bossKey];
    officerGrid.innerHTML =
      buildOfficerCardHTML(OFFICERS.liuBei, false) +
      buildOfficerCardHTML(OFFICERS.guanYu, false) +
      buildOfficerCardHTML(OFFICERS.zhangFei, false) +
      `<div class="officer-item">
        <div class="officer-head"><strong>${strat.name} · 军师副将</strong><span>特技：${strat.skillName}</span></div>
        <div class="officer-stats"><span>智 <b>${strat.int}</b></span><span>政 <b>${strat.pol}</b></span><span>魅 <b>${strat.cha}</b></span></div>
        <div class="officer-desc">${strat.skillDesc}</div>
      </div>` +
      buildOfficerCardHTML(boss, true);
    sim.paused = true;
    overlayOfficers.classList.remove('hidden');
  } else {
    overlayOfficers.classList.add('hidden');
    if (!activeDuel) sim.paused = false;
  }
}

btnOfficers.addEventListener('click', () => toggleOfficersModal());
btnCloseOfficers.addEventListener('click', () => toggleOfficersModal(false));

// ---------- Start / Stage / Strategist Bindings ----------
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

function startBattle(stageOverrideIdx) {
  if (typeof stageOverrideIdx === 'number') selectedStageIdx = stageOverrideIdx;
  audio.unlock();
  clearTimeout(duelCloseTimer);
  activeDuel = null;
  clearFloatTexts();
  fortress.reset();
  sim.reset(true, { stageIndex: selectedStageIdx, strategistId: selectedStratId });
  syncStageIdentity();
  autoCheckTimer = 0;
  controls.resetCamera();
  overlayStart.classList.add('hidden');
  overlayResult.classList.add('hidden');
  overlayDuel.classList.add('hidden');
  overlayOfficers.classList.add('hidden');
  touchControls.classList.remove('hidden');
  minimapWrap.classList.remove('hidden');
  updateFormationUI(sim.formation);
  syncBrotherButtons();
  syncHUD(true);
  minimap.draw(sim, controls.getFocusWorldPos(), true);
}

btnStart.addEventListener('click', () => startBattle(selectedStageIdx));
btnReplay.addEventListener('click', () => startBattle(sim.stageIndex));
btnNextStage.addEventListener('click', () => startBattle(Math.min(STAGES.length - 1, sim.stageIndex + 1)));
btnResetQuick.addEventListener('click', () => startBattle(sim.stageIndex));

btnDismissRotate.addEventListener('click', () => {
  rotateHint.classList.add('dismissed');
});

btnQuality.addEventListener('click', () => {
  audio.unlock();
  haptic(12);
  qualityModeIdx = (qualityModeIdx + 1) % QUALITY_MODES.length;
  const mode = QUALITY_MODES[qualityModeIdx];
  btnQuality.textContent = QUALITY_LABELS[mode];
  if (mode === 'auto') {
    autoCheckTimer = 0;
    applyQualityTier('high');
    showToast('画质：自动分级（保障流畅帧率）', 'info');
  } else {
    applyQualityTier(mode);
    const nameMap = { high: '高画质', medium: '均衡画质', low: '流畅省电（关阴影）' };
    showToast(`画质切换：${nameMap[mode]}`, 'info');
  }
});

btnMute.addEventListener('click', () => {
  audio.setMuted(!audio.isMuted());
  btnMute.classList.toggle('muted', audio.isMuted());
  showToast(audio.isMuted() ? '音效已静音' : '音效已开启', 'info');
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

// Resize handling
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  applyQualityTier(activeTier);
}
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));

// ---------- Throttled HUD Sync ----------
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

  const gatePct = Math.round((sim.gateHp / sim.gateMaxHp) * 100);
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

  const rSec = sim.rallyCooldown > 0 ? Math.ceil(sim.rallyCooldown) : 0;
  if (force || rSec !== lastHud.rallyCd) {
    lastHud.rallyCd = rSec;
    btnRally.classList.toggle('cooldown', rSec > 0);
    cdRally.textContent = rSec > 0 ? `${rSec}` : '';
  }
  btnRally.classList.toggle('active', sim.rallyTimer > 0);
  maskRally.style.height = `${Math.round((sim.rallyCooldown / SKILLS.rally.cooldown) * 100)}%`;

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

  const now = performance.now();
  if (force || now - lastHud.telemetryAt > 450) {
    lastHud.telemetryAt = now;
    topHud.setAttribute('data-drawcalls', String(postPipeline.getSceneDrawCalls()));
    topHud.setAttribute('data-fps', String(Math.round(smoothFps)));
    topHud.setAttribute('data-quality', `${QUALITY_MODES[qualityModeIdx]}:${activeTier}`);
    topHud.setAttribute('data-phase', sim.phase);
    topHud.setAttribute('data-stage', String(sim.stageIndex));
    topHud.setAttribute('data-will', `${aw}/${ew}`);
    topHud.setAttribute('data-duel', sim.duelDone ? 'done' : sim.duelAvailable ? 'ready' : '0');
  }
}

// ---------- Projected 3D Labels & Float Texts ----------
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
  } else {
    applyTagTransform(worldTags.liu.el, null);
  }

  if (sim.guanYu?.alive) {
    const g = sim.guanYu;
    worldTags.guanyu.hp.style.width = `${Math.round((g.hp / g.maxHp) * 100)}%`;
    const pt = projectTagPos(g.x, getTerrainHeight(g.x, g.z) + 5.7, g.z, true);
    if (pt) heroTagList.push({ el: worldTags.guanyu.el, pt });
    else applyTagTransform(worldTags.guanyu.el, null);
  } else {
    applyTagTransform(worldTags.guanyu.el, null);
  }

  if (sim.zhangFei?.alive) {
    const z = sim.zhangFei;
    worldTags.zhangfei.hp.style.width = `${Math.round((z.hp / z.maxHp) * 100)}%`;
    const pt = projectTagPos(z.x, getTerrainHeight(z.x, z.z) + 5.7, z.z, true);
    if (pt) heroTagList.push({ el: worldTags.zhangfei.el, pt });
    else applyTagTransform(worldTags.zhangfei.el, null);
  } else {
    applyTagTransform(worldTags.zhangfei.el, null);
  }

  if (sim.enemyHero?.alive) {
    const eh = sim.enemyHero;
    worldTags.enemyHero.hp.style.width = `${Math.round((eh.hp / eh.maxHp) * 100)}%`;
    const pt = projectTagPos(eh.x, getTerrainHeight(eh.x, eh.z) + (sim.stage.bossKey === 'luBu' ? 6.2 : 5.6), eh.z, true);
    if (pt) heroTagList.push({ el: worldTags.enemyHero.el, pt });
    else applyTagTransform(worldTags.enemyHero.el, null);
  } else {
    applyTagTransform(worldTags.enemyHero.el, null);
  }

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

  if (sim.gateHp > 0) {
    const gPt = projectTagPos(WORLD.gatePos.x, getTerrainHeight(0, WORLD.wallZ) + 12.6, WORLD.wallZ, true);
    if (gPt && gPt.y < 86) gPt.y = 86;
    applyTagTransform(worldTags.gate.el, gPt);
    worldTags.gate.hp.style.width = `${Math.round((sim.gateHp / sim.gateMaxHp) * 100)}%`;
  } else {
    applyTagTransform(worldTags.gate.el, null);
  }

  const drumPt = projectTagPos(WORLD.drumPos.x, getTerrainHeight(WORLD.drumPos.x, WORLD.drumPos.z) + 6.8, WORLD.drumPos.z, true);
  applyTagTransform(worldTags.drum.el, drumPt);

  const fText = sim.flagCapture >= 1 ? '我军粮旗' : sim.flagContested ? '粮仓争夺' : '粮仓帅旗';
  if (fText !== lastHud.flagText) {
    lastHud.flagText = fText;
    worldTags.flag.text.textContent = fText;
  }
  const fPt = projectTagPos(WORLD.flagPos.x, getTerrainHeight(WORLD.flagPos.x, WORLD.flagPos.z) + 11.4, WORLD.flagPos.z, true);
  if (fPt && fPt.y < 86) fPt.y = 86;
  applyTagTransform(worldTags.flag.el, fPt);
  worldTags.flag.fill.style.width = `${Math.round(sim.flagCapture * 100)}%`;

  for (let i = activeFloats.length - 1; i >= 0; i--) {
    const f = activeFloats[i];
    f.life -= dt;
    if (f.life <= 0) {
      f.el.style.transform = 'translate(-9999px, -9999px)';
      activeFloats.splice(i, 1);
      continue;
    }
    const progress = 1 - f.life / f.maxLife;
    projVec.set(f.x, f.y + progress * 2.5, f.z).project(camera);
    if (projVec.z < -1 || projVec.z > 1) {
      f.el.style.transform = 'translate(-9999px, -9999px)';
      continue;
    }
    const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
    f.el.style.opacity = String(Math.max(0, 1 - progress * progress).toFixed(2));
    f.el.style.transform = `translate3d(${(sx - f.el.offsetWidth * 0.5).toFixed(1)}px, ${(sy - f.el.offsetHeight * 0.5).toFixed(1)}px, 0)`;
  }
}

// ---------- Main Loop ----------
let prevTime = performance.now();
let smoothFps = 60;

touchControls.classList.add('hidden');
minimapWrap.classList.add('hidden');
syncStageIdentity();
updateFormationUI(sim.formation);
syncBrotherButtons();
syncHUD(true);

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = (now - prevTime) / 1000;
  prevTime = now;
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  smoothFps = smoothFps * 0.9 + (1 / Math.max(0.001, rawDt)) * 0.1;

  if (QUALITY_MODES[qualityModeIdx] === 'auto' && sim.phase === 'playing') {
    autoCheckTimer += dt;
    if (autoCheckTimer > 6.0 && smoothFps < 26 && activeTier !== 'low') {
      autoCheckTimer = 1.0;
      const nextTier = activeTier === 'high' ? 'medium' : 'low';
      applyQualityTier(nextTier);
      showToast('已自动降至流畅画质以保障帧率', 'info');
    }
  }

  const move = sim.phase === 'playing' && !sim.paused ? controls.getMoveInput() : { x: 0, z: 0, mag: 0 };
  sim.step(dt, move.x, move.z, move.mag);

  const time = sim.time;
  env.update(dt, time);
  updateFlutteringFlags(flutteringFlags, time);
  fortress.updateDrumAura(time, sim.allyNearDrum);
  fortress.update(dt, time, sim.gateHp / sim.gateMaxHp, sim.flagCapture, sim.flagContested, sim.flagAllyDom);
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
    return {
      phase: sim.phase,
      paused: sim.paused,
      stageIndex: sim.stageIndex,
      stageName: sim.stage.name,
      bossKey: sim.stage.bossKey,
      strategist: sim.strategistId,
      fps: Math.round(smoothFps),
      drawCalls: postPipeline.getSceneDrawCalls(),
      triangles: renderer.info.render.triangles,
      quality: `${QUALITY_MODES[qualityModeIdx]}:${activeTier}`,
      allyAlive: sim.allyAliveCount,
      enemyAlive: sim.enemyAliveCount,
      allyWill: Math.round(sim.allyWill),
      enemyWill: Math.round(sim.enemyWill),
      fireOrbsAlive: sim.fireOrbs.filter((o) => o.alive).length,
      fireZones: sim.fireZones.length,
      counterHits: sim.counterHits,
      critCount: sim.critCount,
      stratagemCount: sim.stratagemCount,
      duelAvailable: sim.duelAvailable,
      duelDone: sim.duelDone,
      guanYuUsed: sim.guanYuUsed,
      zhangFeiUsed: sim.zhangFeiUsed,
      heroHp: sim.allyHero ? Math.round(sim.allyHero.hp) : 0,
      gateHp: Math.round(sim.gateHp),
      flagCapture: +sim.flagCapture.toFixed(2),
      formation: sim.formation,
      focusMode: controls.getFocusMode().id,
    };
  },
};

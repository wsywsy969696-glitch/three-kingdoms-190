import * as THREE from 'three';
import './style.css';
import { FORMATIONS, SKILLS, WORLD } from './game/config.js';
import { createEnvironment, createWarmSkyEnvMap, getTerrainHeight } from './game/terrain.js';
import { createFortress } from './game/fortress.js';
import { createUnitsRenderer } from './game/unitsRenderer.js';
import { updateFlutteringFlags } from './game/geometry.js';
import { createSimulation } from './game/simulation.js';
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
const rotateHint = document.getElementById('rotate-hint');
const toastEl = document.getElementById('battle-toast');

const allyCountEl = document.getElementById('ally-count');
const allyBarFill = document.getElementById('ally-bar-fill');
const enemyCountEl = document.getElementById('enemy-count');
const enemyBarFill = document.getElementById('enemy-bar-fill');
const formationBadge = document.getElementById('formation-badge');
const formationBadgeText = document.getElementById('formation-badge-text');
const gatePctEl = document.getElementById('gate-pct');
const flagPctEl = document.getElementById('flag-pct');

const btnQuality = document.getElementById('btn-quality');
const btnMute = document.getElementById('btn-mute');
const btnResetQuick = document.getElementById('btn-reset-quick');
const btnStart = document.getElementById('btn-start');
const btnReplay = document.getElementById('btn-replay');
const btnDismissRotate = document.getElementById('btn-dismiss-rotate');
const btnCameraFocus = document.getElementById('btn-camera-focus');
const focusLabel = document.getElementById('focus-label');

const btnGuanYu = document.getElementById('btn-summon-guanyu');
const tagBtnGuanYu = document.getElementById('tag-btn-guanyu');
const btnZhangFei = document.getElementById('btn-summon-zhangfei');
const tagBtnZhangFei = document.getElementById('tag-btn-zhangfei');

const btnCharge = document.getElementById('btn-skill-charge');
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
  flag: { el: document.getElementById('tag-flag'), fill: document.getElementById('tag-flag-fill'), text: document.getElementById('tag-flag-text') },
  enemyHero: { el: document.getElementById('tag-enemy-hero'), hp: document.getElementById('tag-enemy-hp') },
};

const resultEra = document.getElementById('result-era');
const resultTitle = document.getElementById('result-title');
const statTime = document.getElementById('stat-time');
const statAlly = document.getElementById('stat-ally');
const statKills = document.getElementById('stat-kills');
const statForm = document.getElementById('stat-form');

// ---------- Haptics Helper ----------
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

// ---------- Quality Tier Management ----------
const QUALITY_MODES = ['auto', 'high', 'medium', 'low'];
const QUALITY_LABELS = { auto: '自', high: '高', medium: '中', low: '低' };
let qualityModeIdx = 0; // 'auto'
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
const FLOAT_POOL_SIZE = 10;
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
  activeFloats.push({ el, x, y, z, life: 0.85, maxLife: 0.85 });
}

function clearFloatTexts() {
  activeFloats.length = 0;
  floatNodes.forEach((el) => {
    el.style.transform = 'translate(-9999px, -9999px)';
  });
}

// ---------- Toast Helper ----------
let toastTimer = null;
function showToast(text, tone = 'info') {
  toastEl.textContent = text;
  toastEl.className = `show tone-${tone}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 2400);
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function showSettlement(sim) {
  touchControls.classList.add('hidden');
  minimapWrap.classList.add('hidden');
  overlayResult.classList.remove('hidden');

  if (sim.victoryType === 'gate') {
    resultEra.textContent = '初平元年 · 破关大捷';
    resultTitle.textContent = '大胜 · 攻破城门';
  } else if (sim.victoryType === 'flag') {
    resultEra.textContent = '初平元年 · 夺旗建功';
    resultTitle.textContent = '大胜 · 夺旗立功';
  } else {
    resultEra.textContent = '胜败兵家常事';
    resultTitle.textContent = '暂退 · 重整旗鼓';
  }

  let bestForm = 'wedge';
  let bestT = -1;
  Object.entries(sim.formationTime).forEach(([k, t]) => {
    if (t > bestT) {
      bestT = t;
      bestForm = k;
    }
  });

  statTime.textContent = formatClock(sim.elapsed);
  statAlly.textContent = `${sim.allyAliveCount} / ${sim.allyStartCount}`;
  statKills.textContent = `${sim.enemyStartCount - sim.enemyAliveCount} / ${sim.counterHits}次`;
  statForm.textContent = FORMATIONS[bestForm].name;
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
      controls.addShake(0.22);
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

// Initialize default quality tier after sim exists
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
    if (action === 'formation') sim.setFormation(arg);
    else if (action === 'charge') sim.triggerCharge();
    else if (action === 'rally') sim.triggerRally();
    else if (action === 'guanyu') sim.summonGuanYu();
    else if (action === 'zhangfei') sim.summonZhangFei();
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
  formationBadgeText.textContent = `${f.name} · ${f.tag}`;
  Object.entries(formButtons).forEach(([k, btn]) => {
    btn.classList.toggle('active', k === id);
  });
}

function syncBrotherButtons() {
  btnGuanYu.classList.toggle('used', sim.guanYuUsed);
  tagBtnGuanYu.textContent = sim.guanYuUsed ? '已出战' : '斩将';
  btnZhangFei.classList.toggle('used', sim.zhangFeiUsed);
  tagBtnZhangFei.textContent = sim.zhangFeiUsed ? '已出战' : '咆哮';
}

function startBattle() {
  audio.unlock();
  clearFloatTexts();
  fortress.reset();
  sim.reset(true);
  autoCheckTimer = 0;
  controls.resetCamera();
  overlayStart.classList.add('hidden');
  overlayResult.classList.add('hidden');
  touchControls.classList.remove('hidden');
  minimapWrap.classList.remove('hidden');
  updateFormationUI(sim.formation);
  syncBrotherButtons();
  syncHUD(true);
  minimap.draw(sim, controls.getFocusWorldPos(), true);
}

// Button Bindings
btnStart.addEventListener('click', startBattle);
btnReplay.addEventListener('click', startBattle);
btnResetQuick.addEventListener('click', startBattle);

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

Object.entries(formButtons).forEach(([id, btn]) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    if (sim.phase === 'playing') sim.setFormation(id);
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
  gate: -1,
  flag: -1,
  chargeCd: -1,
  rallyCd: -1,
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

  const cSec = sim.chargeCooldown > 0 ? Math.ceil(sim.chargeCooldown) : 0;
  if (force || cSec !== lastHud.chargeCd) {
    lastHud.chargeCd = cSec;
    btnCharge.classList.toggle('cooldown', cSec > 0);
    cdCharge.textContent = cSec > 0 ? `${cSec}` : '';
  }
  btnCharge.classList.toggle('active', sim.chargeTimer > 0);
  maskCharge.style.height = `${Math.round((sim.chargeCooldown / SKILLS.charge.cooldown) * 100)}%`;

  const rSec = sim.rallyCooldown > 0 ? Math.ceil(sim.rallyCooldown) : 0;
  if (force || rSec !== lastHud.rallyCd) {
    lastHud.rallyCd = rSec;
    btnRally.classList.toggle('cooldown', rSec > 0);
    cdRally.textContent = rSec > 0 ? `${rSec}` : '';
  }
  btnRally.classList.toggle('active', sim.rallyTimer > 0);
  maskRally.style.height = `${Math.round((sim.rallyCooldown / SKILLS.rally.cooldown) * 100)}%`;

  const now = performance.now();
  if (force || now - lastHud.telemetryAt > 500) {
    lastHud.telemetryAt = now;
    topHud.setAttribute('data-drawcalls', String(renderer.info.render.calls));
    topHud.setAttribute('data-fps', String(Math.round(smoothFps)));
    topHud.setAttribute('data-quality', `${QUALITY_MODES[qualityModeIdx]}:${activeTier}`);
    topHud.setAttribute('data-phase', sim.phase);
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
  if (x < -40 || x > window.innerWidth + 40 || y < 66 || y > window.innerHeight - 10) return null;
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
  // Separate visible hero nameplates cleanly so adjacent brothers never overlap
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
    const pt = projectTagPos(eh.x, getTerrainHeight(eh.x, eh.z) + 5.6, eh.z, true);
    if (pt) heroTagList.push({ el: worldTags.enemyHero.el, pt });
    else applyTagTransform(worldTags.enemyHero.el, null);
  } else {
    applyTagTransform(worldTags.enemyHero.el, null);
  }

  // Pairwise screen-space vertical nudge for nearby hero tags
  heroTagList.sort((a, b) => a.pt.y - b.pt.y);
  for (let i = 0; i < heroTagList.length; i++) {
    for (let j = i + 1; j < heroTagList.length; j++) {
      const a = heroTagList[i].pt;
      const b = heroTagList[j].pt;
      if (Math.abs(a.x - b.x) < 58 && Math.abs(a.y - b.y) < 28) {
        if (a.y - 26 >= 68) a.y -= 24;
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

  const fText = sim.flagCapture >= 1 ? '我军战旗' : sim.flagContested ? '夺旗争夺' : '敌营战旗';
  if (fText !== lastHud.flagText) {
    lastHud.flagText = fText;
    worldTags.flag.text.textContent = fText;
  }
  const fPt = projectTagPos(
    WORLD.flagPos.x,
    getTerrainHeight(WORLD.flagPos.x, WORLD.flagPos.z) + 11.4,
    WORLD.flagPos.z,
    true,
  );
  if (fPt && fPt.y < 86) fPt.y = 86;
  applyTagTransform(worldTags.flag.el, fPt);
  worldTags.flag.fill.style.width = `${Math.round(sim.flagCapture * 100)}%`;

  // Update floating combat popups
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

  const move = sim.phase === 'playing' ? controls.getMoveInput() : { x: 0, z: 0, mag: 0 };
  sim.step(dt, move.x, move.z, move.mag);

  const time = sim.time;
  env.update(dt, time);
  updateFlutteringFlags(flutteringFlags, time);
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
      fps: Math.round(smoothFps),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      quality: `${QUALITY_MODES[qualityModeIdx]}:${activeTier}`,
      allyAlive: sim.allyAliveCount,
      enemyAlive: sim.enemyAliveCount,
      counterHits: sim.counterHits,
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

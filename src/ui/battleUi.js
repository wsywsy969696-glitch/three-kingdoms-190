import * as THREE from 'three';
import { BATTLE_TERRAINS, OFFICERS, STAGES } from '../data/index.js';
import { getTerrainHeight } from '../engine/terrain.js';
import { createDuelSession } from '../systems/duel.js';

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function computeRank(simObj) {
  if (simObj.victoryType === 'defeat') return 'B';
  let score = 0;
  const allyRatio = simObj.allyAliveCount / Math.max(1, simObj.allyStartCount);
  if (allyRatio >= 0.65) score += 2;
  else if (allyRatio >= 0.45) score += 1;
  if (simObj.elapsed <= 95) score += 2;
  else if (simObj.elapsed <= 150) score += 1;
  if (simObj.duelWon) score += 2;
  if (simObj.stratagemCount + simObj.fireChainCount >= 2) score += 1;
  return score >= 5 ? 'S' : score >= 3 ? 'A' : 'B';
}

function buildOfficerCardHTML(o, isEnemy = false) {
  const weap = o.weaponName ? ` · ${o.weaponName}` : '';
  const act = o.activeSkill ? ` ｜ 专属技：${o.activeSkill.name}` : '';
  return `<div class="officer-item${isEnemy ? ' enemy' : ''}">
    <div class="officer-head"><strong>${o.name} · ${o.title}${weap}</strong><span>特技：${o.skillName}</span></div>
    <div class="officer-stats">
      <span>统 <b>${o.lead}</b></span>
      <span>武 <b>${o.war}</b></span>
      <span>智 <b>${o.int}</b></span>
      <span>政 <b>${o.pol}</b></span>
      <span>魅 <b>${o.cha}</b></span>
    </div>
    <div class="officer-desc">${o.skillDesc}${act}</div>
  </div>`;
}

export function createBattleUi({ sim, camera, audio, haptic, getActiveMapBattleCtx, syncHUD }) {
  const floatTextsContainer = document.getElementById('float-texts');
  const toastEl = document.getElementById('battle-toast');
  const cutinEl = document.getElementById('san11-cutin');
  const cutinCharEl = document.getElementById('cutin-char');
  const cutinNameEl = document.getElementById('cutin-name');
  const cutinSkillEl = document.getElementById('cutin-skill');
  const cutinQuoteEl = document.getElementById('cutin-quote');

  const touchControls = document.getElementById('touch-controls');
  const minimapWrap = document.getElementById('minimap-wrap');
  const overlayDuel = document.getElementById('overlay-duel');
  const overlayOfficers = document.getElementById('overlay-officers');
  const overlayResult = document.getElementById('overlay-result');
  const officerGrid = document.getElementById('officer-grid');
  const btnOfficers = document.getElementById('btn-officers');
  const btnCloseOfficers = document.getElementById('btn-close-officers');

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
  const duelLogEl = document.getElementById('duel-log');
  const btnDuelStrike = document.getElementById('btn-duel-strike');
  const btnDuelCounter = document.getElementById('btn-duel-counter');
  const btnDuelMusou = document.getElementById('btn-duel-musou');
  const btnDuelRetreat = document.getElementById('btn-duel-retreat');
  const btnDuelTrigger = document.getElementById('btn-duel-trigger');

  const resultRankEl = document.getElementById('result-rank');
  const resultEra = document.getElementById('result-era');
  const resultTitle = document.getElementById('result-title');
  const statTime = document.getElementById('stat-time');
  const statAlly = document.getElementById('stat-ally');
  const statKills = document.getElementById('stat-kills');
  const statSan11 = document.getElementById('stat-san11');
  const btnResultBackMap = document.getElementById('btn-result-back-map');
  const btnNextStage = document.getElementById('btn-next-stage');
  const btnReplay = document.getElementById('btn-replay');

  // Floating text pool
  const FLOAT_POOL_SIZE = 14;
  const floatNodes = [];
  const activeFloats = [];
  for (let i = 0; i < FLOAT_POOL_SIZE; i++) {
    const el = document.createElement('div');
    el.className = 'float-pop';
    floatTextsContainer.appendChild(el);
    floatNodes.push(el);
  }

  let toastTimer = null;
  let cutinTimer = null;
  let activeDuel = null;
  let duelCloseTimer = null;
  const projVec = new THREE.Vector3();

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

  function updateFloatTexts(dt) {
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

  function showToast(text, tone = 'info') {
    toastEl.textContent = text;
    toastEl.className = `show tone-${tone}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 2400);
  }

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

  function hideCutin() {
    clearTimeout(cutinTimer);
    cutinEl.classList.remove('show');
  }

  function showSettlement(simObj) {
    const activeMapBattleCtx = getActiveMapBattleCtx();
    touchControls.classList.add('hidden');
    minimapWrap.classList.add('hidden');
    overlayDuel.classList.add('hidden');
    overlayOfficers.classList.add('hidden');
    overlayResult.classList.remove('hidden');

    resultRankEl.textContent = computeRank(simObj);

    const tMeta = BATTLE_TERRAINS[simObj.battleTerrain] || BATTLE_TERRAINS.siege;
    const labelName = activeMapBattleCtx
      ? activeMapBattleCtx.cityName
      : simObj.battleTerrain === 'siege'
        ? simObj.stage.name
        : tMeta.name;
    if (simObj.victoryType === 'gate') {
      resultEra.textContent = `${labelName} · 破关大捷`;
      resultTitle.textContent = '大胜 · 攻破城门';
    } else if (simObj.victoryType === 'flag') {
      if (simObj.battleTerrain === 'siege') {
        resultEra.textContent = `${labelName} · 断粮夺旗`;
        resultTitle.textContent = '大胜 · 夺旗立功';
      } else {
        resultEra.textContent = `${labelName} · 野战大捷`;
        resultTitle.textContent = '大胜 · 旗开得胜';
      }
    } else {
      resultEra.textContent = '胜败兵家常事';
      resultTitle.textContent = '暂退 · 重整旗鼓';
    }

    const fromMap = !!activeMapBattleCtx;
    const canAdvance = !fromMap && simObj.victoryType !== 'defeat' && simObj.stageIndex < STAGES.length - 1;
    btnResultBackMap.classList.toggle('hidden', !fromMap);
    btnResultBackMap.textContent = simObj.victoryType === 'defeat' ? '撤回沙盘' : '凯旋回沙盘';
    btnNextStage.classList.toggle('hidden', !canAdvance);
    btnReplay.classList.toggle('secondary', fromMap || canAdvance);

    statTime.textContent = formatClock(simObj.elapsed);
    statAlly.textContent = `${simObj.allyAliveCount} / ${simObj.allyStartCount}`;
    statKills.textContent = `${simObj.enemyStartCount - simObj.enemyAliveCount} / ${simObj.critCount}暴`;
    statSan11.textContent = `${simObj.stratagemCount}次 / ${simObj.duelWon ? '单挑胜' : simObj.duelDone ? '已交锋' : '未战'}`;
  }

  function renderDuelModal() {
    if (!activeDuel) return;
    const s = activeDuel;
    const activeMapBattleCtx = getActiveMapBattleCtx();
    duelTitleEl.textContent = `武将单挑 · ${activeMapBattleCtx ? activeMapBattleCtx.cityName : sim.stage.subtitle}`;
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
    duelSwitchRow.querySelectorAll('.duel-pick').forEach((b) => {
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

    const compAUnit = sim.companionA || sim.guanYu;
    const compBUnit = sim.companionB || sim.zhangFei;
    const allyRef = compAUnit?.alive ? compAUnit : compBUnit?.alive ? compBUnit : sim.allyHero;
    sim.duelCamTarget = {
      x: (allyRef.x + sim.enemyHero.x) * 0.5,
      z: (allyRef.z + sim.enemyHero.z) * 0.5,
    };

    const defaultOfficer = compAUnit?.alive
      ? OFFICERS[sim.companionAKey] || OFFICERS.guanYu
      : compBUnit?.alive
        ? OFFICERS[sim.companionBKey] || OFFICERS.zhangFei
        : OFFICERS[sim.allyHeroKey] || OFFICERS.liuBei;
    const enemyOfficer = OFFICERS[sim.enemyHeroKey] || OFFICERS[sim.stage.bossKey];
    const brothersPresent = !!(compAUnit?.alive && compBUnit?.alive);

    const uniqueKeys = Array.from(new Set([sim.allyHeroKey, sim.companionAKey, sim.companionBKey].filter((k) => OFFICERS[k])));
    duelSwitchRow.innerHTML = '';
    uniqueKeys.forEach((k) => {
      const o = OFFICERS[k];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'duel-pick';
      b.setAttribute('data-fighter', o.id);
      b.textContent = `${o.name}(武${o.war})`;
      b.addEventListener('click', () => {
        if (!activeDuel) return;
        activeDuel.setAllyOfficer(o);
        renderDuelModal();
      });
      duelSwitchRow.appendChild(b);
    });

    activeDuel = createDuelSession(defaultOfficer, enemyOfficer, brothersPresent);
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

  function toggleOfficersModal(forceShow) {
    const willShow = typeof forceShow === 'boolean' ? forceShow : overlayOfficers.classList.contains('hidden');
    if (willShow && !activeDuel && sim.phase === 'playing') {
      const strat = sim.strategist;
      const boss = OFFICERS[sim.enemyHeroKey] || OFFICERS[sim.stage.bossKey];
      const allyKeys = Array.from(new Set([sim.allyHeroKey, sim.companionAKey, sim.companionBKey].filter((k) => OFFICERS[k])));
      officerGrid.innerHTML =
        allyKeys.map((k) => buildOfficerCardHTML(OFFICERS[k], false)).join('') +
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
  btnOfficers.addEventListener('click', () => toggleOfficersModal());
  btnCloseOfficers.addEventListener('click', () => toggleOfficersModal(false));

  return {
    spawnFloatText,
    clearFloatTexts,
    updateFloatTexts,
    showToast,
    showCutin,
    hideCutin,
    showSettlement,
    openDuelModal,
    toggleOfficersModal,
    isModalOpen: () => !!activeDuel || !overlayOfficers.classList.contains('hidden'),
    resetModeState() {
      clearTimeout(duelCloseTimer);
      activeDuel = null;
      overlayDuel.classList.add('hidden');
      overlayOfficers.classList.add('hidden');
      overlayResult.classList.add('hidden');
    },
  };
}

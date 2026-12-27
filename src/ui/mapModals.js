import { SPY_CONFIG, STRATEGIC_SCHEMES } from '../data/index.js';
import { hexToWorld } from '../engine/hexMath.js';
import { CITY_FACILITIES } from '../systems/worldSimulation.js';

export function createMapModals({ worldSim, worldControls, audio, haptic, onSyncMapUI }) {
  const mapDispatchModal = document.getElementById('map-dispatch-modal');
  const dispatchTitleEl = document.getElementById('dispatch-title');
  const dispatchOfficersEl = document.getElementById('dispatch-officers');
  const dispatchTypeBtns = Array.from(document.querySelectorAll('#dispatch-types .pick-chip'));
  const dispatchTroopsRange = document.getElementById('dispatch-troops-range');
  const dispatchTroopsVal = document.getElementById('dispatch-troops-val');
  const dispatchBonusEl = document.getElementById('dispatch-bonus');
  const btnCloseDispatch = document.getElementById('btn-close-dispatch');
  const btnConfirmDispatch = document.getElementById('btn-confirm-dispatch');

  const mapCityModal = document.getElementById('map-city-modal');
  const cityModalSub = document.getElementById('city-modal-sub');
  const cityModalTitle = document.getElementById('city-modal-title');
  const btnCloseCityModal = document.getElementById('btn-close-city-modal');
  const cityModalSummary = document.getElementById('city-modal-summary');
  const cityModalOfficers = document.getElementById('city-modal-officers');
  const btnCityModalDispatch = document.getElementById('btn-city-modal-dispatch');
  const cityFacilitiesGrid = document.getElementById('city-facilities-grid');
  const cityGovButtons = Array.from(document.querySelectorAll('#city-gov-actions .gov-btn'));

  const mapSchemeModal = document.getElementById('map-scheme-modal');
  const schemeModalSub = document.getElementById('scheme-modal-sub');
  const schemeModalTitle = document.getElementById('scheme-modal-title');
  const btnCloseSchemeModal = document.getElementById('btn-close-scheme-modal');
  const schemeOfficerSelect = document.getElementById('scheme-officer-select');
  const schemeTargetSelect = document.getElementById('scheme-target-select');
  const schemeCardsGrid = document.getElementById('scheme-cards-grid');

  const mapSpyModal = document.getElementById('map-spy-modal');
  const spyModalSub = document.getElementById('spy-modal-sub');
  const spyModalTitle = document.getElementById('spy-modal-title');
  const btnCloseSpyModal = document.getElementById('btn-close-spy-modal');
  const spyStatusStrip = document.getElementById('spy-status-strip');
  const spyTargetSelect = document.getElementById('spy-target-select');
  const btnRecruitSpy = document.getElementById('btn-recruit-spy');
  const spyOpsGrid = document.getElementById('spy-ops-grid');
  const spyRosterChips = document.getElementById('spy-roster-chips');

  let activeCityModalId = null;
  let dispatchCityId = null;
  let dispatchOfficerKey = 'guanYu';
  let dispatchUnitType = 'Cavalry';
  let schemeTargetKind = 'city';
  let schemeTargetId = null;
  let schemeOfficerKey = null;
  let spyTargetCityId = null;

  function closeAll() {
    mapDispatchModal.classList.add('hidden');
    mapCityModal.classList.add('hidden');
    mapSchemeModal.classList.add('hidden');
    mapSpyModal.classList.add('hidden');
    activeCityModalId = null;
  }

  function hasOpenModal() {
    return (
      !mapDispatchModal.classList.contains('hidden') ||
      !mapCityModal.classList.contains('hidden') ||
      !mapSchemeModal.classList.contains('hidden') ||
      !mapSpyModal.classList.contains('hidden')
    );
  }

  // ---------- Dispatch Army ----------
  function updateDispatchBonusHint(city) {
    if (!city) {
      dispatchBonusEl.textContent = '';
      return;
    }
    const stableLv = city.facilities?.stable || 0;
    const smithyLv = city.facilities?.smithy || 0;
    if (dispatchUnitType === 'Cavalry' && stableLv > 0) {
      dispatchBonusEl.textContent = `厩舍 Lv.${stableLv} 加成：骑兵战力 +${stableLv * 12}% · 行动力 +${(stableLv * 0.5).toFixed(1)}`;
    } else if (dispatchUnitType !== 'Cavalry' && smithyLv > 0) {
      dispatchBonusEl.textContent = `锻冶厂 Lv.${smithyLv} 加成：${dispatchUnitType === 'Archer' ? '弓兵' : '枪兵'}战力 +${smithyLv * 12}%`;
    } else {
      dispatchBonusEl.textContent = '提示：扩建【厩舍/锻冶厂】可强化对应出征兵种';
    }
  }

  function openDispatchModal(city) {
    dispatchCityId = city.id;
    mapCityModal.classList.add('hidden');
    mapSchemeModal.classList.add('hidden');
    mapSpyModal.classList.add('hidden');
    activeCityModalId = null;
    dispatchTitleEl.textContent = `出征编队 · ${city.name}（可用 ${Math.max(0, city.troops - 500)}）`;
    const avail = worldSim.getStationedOfficers(city.id);
    dispatchOfficersEl.innerHTML = '';
    const list = avail.length > 0 ? avail : [{ key: null, name: '义军偏将', war: 70 }];
    dispatchOfficerKey = list[0].key;

    list.forEach((o, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pick-chip${i === 0 ? ' active' : ''}`;
      btn.textContent = `${o.name}(武${o.war})`;
      btn.addEventListener('click', () => {
        dispatchOfficerKey = o.key;
        Array.from(dispatchOfficersEl.children).forEach((c) => c.classList.toggle('active', c === btn));
      });
      dispatchOfficersEl.appendChild(btn);
    });

    const maxSend = Math.max(1000, Math.min(8000, Math.floor((city.troops - 500) / 500) * 500));
    dispatchTroopsRange.max = String(maxSend);
    const defSend = Math.min(3500, maxSend);
    dispatchTroopsRange.value = String(defSend);
    dispatchTroopsVal.textContent = String(defSend);
    updateDispatchBonusHint(city);
    mapDispatchModal.classList.remove('hidden');
  }

  dispatchTypeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      dispatchUnitType = btn.dataset.utype || 'Cavalry';
      dispatchTypeBtns.forEach((b) => b.classList.toggle('active', b === btn));
      updateDispatchBonusHint(worldSim.getSettlement(dispatchCityId));
    });
  });
  dispatchTroopsRange.addEventListener('input', () => {
    dispatchTroopsVal.textContent = dispatchTroopsRange.value;
  });
  btnCloseDispatch.addEventListener('click', () => mapDispatchModal.classList.add('hidden'));
  btnConfirmDispatch.addEventListener('click', () => {
    if (!dispatchCityId) return;
    const troops = Number(dispatchTroopsRange.value) || 3000;
    const res = worldSim.dispatchArmy(dispatchCityId, {
      officerKey: dispatchOfficerKey,
      unitType: dispatchUnitType,
      troops,
    });
    mapDispatchModal.classList.add('hidden');
    if (res) {
      const wp = hexToWorld(res.col, res.row);
      worldControls.panTo(wp.x, wp.z, 38);
    }
    onSyncMapUI?.(true);
  });

  // ---------- City Governance ----------
  function renderCityModal() {
    const city = worldSim.getSettlement(activeCityModalId);
    if (!city || city.faction !== 'liuBei') {
      mapCityModal.classList.add('hidden');
      activeCityModalId = null;
      return;
    }
    const fac = worldSim.getFaction(city.faction);
    const inc = worldSim.getCityIncomePreview(city);
    const hasHighPol = (city.officers || []).some((o) => o.pol >= 80);
    const wanderLeft = worldSim.wanderingPool.length;

    cityModalSub.textContent = `${city.province} · ${fac.name}城池内政 · 在野可访 ${wanderLeft} 将`;
    cityModalTitle.textContent = `${city.name}（金 ${fac.gold} / 粮 ${fac.food}）`;

    cityModalSummary.innerHTML = [
      `<span class="city-stat-chip">兵力<strong>${city.troops}</strong></span>`,
      `<span class="city-stat-chip">城防<strong>${city.defense}/${city.maxDefense}</strong></span>`,
      `<span class="city-stat-chip${(city.order ?? 80) >= 85 ? ' good' : ''}">治安<strong>${city.order ?? 80}</strong></span>`,
      `<span class="city-stat-chip good">每旬产<strong>金+${inc.gold} 粮+${inc.food}</strong></span>`,
      hasHighPol ? '<span class="city-stat-chip good"><strong>名臣监造 -15%</strong></span>' : '',
    ].join('');

    cityModalOfficers.innerHTML = '';
    const roster = city.officers || [];
    if (roster.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'officer-empty';
      empty.textContent = '驻城武将：暂无（可召军回城或点击下方招贤）';
      cityModalOfficers.appendChild(empty);
    } else {
      roster.forEach((o) => {
        const chip = document.createElement('span');
        chip.className = 'officer-chip';
        chip.innerHTML = `${o.name}<em>武${o.war} 政${o.pol}</em>`;
        cityModalOfficers.appendChild(chip);
      });
    }

    cityFacilitiesGrid.innerHTML = '';
    CITY_FACILITIES.forEach((def) => {
      const curLv = city.facilities?.[def.id] || 0;
      const maxed = curLv >= def.maxLv;
      const cost = worldSim.getFacilityUpgradeCost(city, def.id);
      const card = document.createElement('div');
      card.className = `fac-card${maxed ? ' maxed' : ''}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fac-up-btn';
      btn.textContent = maxed ? '已达满级' : `扩建 Lv.${curLv + 1}（${cost}金）`;
      btn.disabled = maxed || fac.gold < cost;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        audio.unlock();
        haptic(14);
        worldSim.upgradeFacility(city.id, def.id);
      });
      card.innerHTML = `<div class="fac-head"><strong>${def.name}</strong><span class="fac-lv">Lv.${curLv}/${def.maxLv}</span></div><div class="fac-desc">${def.desc}</div>`;
      card.appendChild(btn);
      cityFacilitiesGrid.appendChild(card);
    });
  }

  function openCityModal(city) {
    if (!city || city.faction !== 'liuBei') return;
    activeCityModalId = city.id;
    mapDispatchModal.classList.add('hidden');
    mapSchemeModal.classList.add('hidden');
    mapSpyModal.classList.add('hidden');
    renderCityModal();
    mapCityModal.classList.remove('hidden');
  }

  btnCloseCityModal.addEventListener('click', () => {
    mapCityModal.classList.add('hidden');
    activeCityModalId = null;
  });
  btnCityModalDispatch.addEventListener('click', () => {
    const city = worldSim.getSettlement(activeCityModalId);
    if (city) openDispatchModal(city);
  });
  cityGovButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!activeCityModalId) return;
      audio.unlock();
      haptic(12);
      const action = btn.dataset.gov;
      if (action === 'recruit') worldSim.recruitCity(activeCityModalId);
      else if (action === 'patrol') worldSim.patrolCity(activeCityModalId);
      else if (action === 'search') worldSim.searchTalent(activeCityModalId);
      else if (action === 'buyFood') worldSim.tradeResources(activeCityModalId, 'buyFood');
      else if (action === 'sellFood') worldSim.tradeResources(activeCityModalId, 'sellFood');
      else if (action === 'drill') worldSim.drillCity(activeCityModalId);
    });
  });

  // ---------- Strategic Schemes ----------
  function populateSchemeTargets(preferredKind, preferredId) {
    schemeTargetSelect.innerHTML = '';
    const enemyCities = worldSim.settlements.filter((s) => s.faction !== 'liuBei' && s.faction !== 'neutral');
    const enemyArmies = worldSim.armies.filter((a) => a.faction !== 'liuBei' && a.troops > 0);

    if (enemyCities.length > 0) {
      const grp = document.createElement('optgroup');
      grp.label = '敌方城池与关隘';
      enemyCities.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = `city:${c.id}`;
        const lv = worldSim.getCityIntelLevel(c.id);
        opt.textContent = `${c.name}（${worldSim.getFaction(c.faction).name}${lv > 0 ? ` · 谍${lv}` : ''}）`;
        grp.appendChild(opt);
      });
      schemeTargetSelect.appendChild(grp);
    }
    if (enemyArmies.length > 0) {
      const grp = document.createElement('optgroup');
      grp.label = '敌方野战部队';
      enemyArmies.forEach((a) => {
        const opt = document.createElement('option');
        opt.value = `army:${a.id}`;
        opt.textContent = `${a.officerName}军（${worldSim.getFaction(a.faction).name} · ${a.troops}兵）`;
        grp.appendChild(opt);
      });
      schemeTargetSelect.appendChild(grp);
    }

    const wanted = preferredKind && preferredId != null ? `${preferredKind}:${preferredId}` : null;
    if (wanted && Array.from(schemeTargetSelect.options).some((o) => o.value === wanted)) {
      schemeTargetSelect.value = wanted;
    }
    const [tk, tid] = (schemeTargetSelect.value || 'city:nanpi').split(':');
    schemeTargetKind = tk;
    schemeTargetId = tk === 'army' ? Number(tid) : tid;
  }

  function renderSchemeModal() {
    const f = worldSim.getFaction('liuBei');
    const officers = worldSim.getAvailableSchemeOfficers();
    schemeOfficerSelect.innerHTML = '';
    if (officers.length === 0) {
      const opt = document.createElement('option');
      opt.value = 'liuBei';
      opt.textContent = '刘备 (智76)';
      schemeOfficerSelect.appendChild(opt);
      schemeOfficerKey = 'liuBei';
    } else {
      officers.forEach((o) => {
        const opt = document.createElement('option');
        opt.value = o.key;
        opt.textContent = `${o.name} (智${o.int} · ${o.loc})`;
        schemeOfficerSelect.appendChild(opt);
      });
      if (!officers.some((o) => o.key === schemeOfficerKey)) schemeOfficerKey = officers[0].key;
      schemeOfficerSelect.value = schemeOfficerKey;
    }

    const validCity = schemeTargetKind === 'city' && worldSim.getSettlement(schemeTargetId)?.faction !== 'liuBei';
    const validArmy = schemeTargetKind === 'army' && !!worldSim.getArmy(schemeTargetId);
    if (!validCity && !validArmy) populateSchemeTargets(null, null);

    const curOff = officers.find((o) => o.key === schemeOfficerKey) || { key: 'liuBei', name: '刘备', int: 76 };
    const targetObj =
      schemeTargetKind === 'city' ? worldSim.getSettlement(schemeTargetId) : worldSim.getArmy(schemeTargetId);
    const tLabel = schemeTargetKind === 'city' ? targetObj?.name || '敌城' : `${targetObj?.officerName || '敌'}军`;
    schemeModalSub.textContent = `军师计策台 · 金库 ${f.gold} · 已施计 ${worldSim.schemesDone} 次`;
    schemeModalTitle.textContent = `目标：${tLabel}`;

    const spyLv = schemeTargetKind === 'city' && targetObj ? worldSim.getCityIntelLevel(targetObj.id) : 0;
    schemeCardsGrid.innerHTML = '';
    Object.values(STRATEGIC_SCHEMES).forEach((sc) => {
      const matchesTarget = sc.target === schemeTargetKind;
      const lockedBySpy = matchesTarget && sc.requiresSpyLv > 0 && spyLv < sc.requiresSpyLv;
      const chance = matchesTarget && targetObj ? worldSim.getSchemeChance(sc.id, curOff, schemeTargetKind, schemeTargetId) : 0;
      const card = document.createElement('div');
      card.className = 'scheme-card';
      card.innerHTML = `<div class="scheme-card-head"><strong>${sc.name}</strong><span class="scheme-chance">${matchesTarget ? `${chance}%` : sc.target === 'city' ? '攻城计' : '野战计'}</span></div><div class="scheme-desc">${sc.desc}</div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scheme-exec-btn';
      btn.textContent = !matchesTarget
        ? sc.target === 'city'
          ? '仅对敌城生效'
          : '仅对敌军生效'
        : lockedBySpy
          ? `需细作Lv.${sc.requiresSpyLv}`
          : `施展（${sc.cost}金）`;
      btn.disabled = !matchesTarget || lockedBySpy || f.gold < sc.cost;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        audio.unlock();
        haptic(14);
        worldSim.executeStrategicScheme(sc.id, curOff.key, schemeTargetKind, schemeTargetId);
      });
      card.appendChild(btn);
      schemeCardsGrid.appendChild(card);
    });
  }

  function openSchemeModal(prefKind = null, prefId = null) {
    mapCityModal.classList.add('hidden');
    mapSpyModal.classList.add('hidden');
    mapDispatchModal.classList.add('hidden');
    activeCityModalId = null;

    let k = prefKind;
    let id = prefId;
    if (!k) {
      const selArmy = worldSim.getArmy(worldSim.selectedArmyId);
      const selCity = worldSim.getSettlement(worldSim.selectedCityId);
      if (selArmy && selArmy.faction !== 'liuBei') {
        k = 'army';
        id = selArmy.id;
      } else if (selCity && selCity.faction !== 'liuBei' && selCity.faction !== 'neutral') {
        k = 'city';
        id = selCity.id;
      }
    }
    populateSchemeTargets(k, id);
    renderSchemeModal();
    mapSchemeModal.classList.remove('hidden');
  }

  schemeOfficerSelect.addEventListener('change', () => {
    schemeOfficerKey = schemeOfficerSelect.value;
    renderSchemeModal();
  });
  schemeTargetSelect.addEventListener('change', () => {
    const [tk, tid] = (schemeTargetSelect.value || '').split(':');
    schemeTargetKind = tk;
    schemeTargetId = tk === 'army' ? Number(tid) : tid;
    renderSchemeModal();
  });
  btnCloseSchemeModal.addEventListener('click', () => mapSchemeModal.classList.add('hidden'));

  // ---------- Espionage Modal ----------
  function populateSpyTargets(prefCityId) {
    spyTargetSelect.innerHTML = '';
    const enemies = worldSim.settlements.filter((s) => s.faction !== 'liuBei' && s.faction !== 'neutral');
    enemies.forEach((c) => {
      const spy = worldSim.getSpyAtCity(c.id);
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.name}（${worldSim.getFaction(c.faction).name}${spy ? ` · 潜伏Lv.${spy.level}` : ' · 无谍报'}）`;
      spyTargetSelect.appendChild(opt);
    });
    if (prefCityId && enemies.some((c) => c.id === prefCityId)) spyTargetCityId = prefCityId;
    else if (!spyTargetCityId || !enemies.some((c) => c.id === spyTargetCityId)) {
      spyTargetCityId = enemies.find((c) => c.id === 'nanpi')?.id || enemies[0]?.id || null;
    }
    if (spyTargetCityId) spyTargetSelect.value = spyTargetCityId;
  }

  function renderSpyModal() {
    const f = worldSim.getFaction('liuBei');
    populateSpyTargets(spyTargetCityId);
    const city = worldSim.getSettlement(spyTargetCityId);
    const spy = city ? worldSim.getSpyAtCity(city.id) : null;
    const totalSpies = worldSim.getTotalSpiesCount();

    spyModalSub.textContent = `细作密阁 · 编制 ${totalSpies}/${SPY_CONFIG.maxSpies} · 金库 ${f.gold}`;
    spyModalTitle.textContent = city ? `${city.name}谍报网` : '谍报网络';
    btnRecruitSpy.disabled = totalSpies >= SPY_CONFIG.maxSpies || f.gold < SPY_CONFIG.recruitCost;
    btnRecruitSpy.textContent =
      totalSpies >= SPY_CONFIG.maxSpies ? '编制已满' : `招募细作(${SPY_CONFIG.recruitCost}金)`;

    const intelDesc = spy
      ? `情报网 <strong>Lv.${spy.level}/3</strong> · 隐蔽度 <strong>${spy.cover}%</strong> · 守兵 ${city.troops} / 城防 ${city.defense} / 治安 ${city.order ?? 80}`
      : city
        ? `暂无细作（虚实未知：约 ~${Math.round(city.troops / 1000) * 1000} 兵）`
        : '请选择敌城';
    spyStatusStrip.innerHTML = `<span>待命细作：<strong>${worldSim.availableSpies}</strong></span><span>${intelDesc}</span>`;

    spyOpsGrid.innerHTML = '';
    const ops = [
      {
        label: spy ? `加深情报网(Lv.${Math.min(3, spy.level + 1)})` : '潜入建网(Lv.1)',
        sub: spy
          ? spy.level >= 3
            ? '已满级'
            : `${SPY_CONFIG.deployCosts[spy.level]}金`
          : `${SPY_CONFIG.deployCosts[0]}金/1细作`,
        cls: 'jade',
        disabled:
          !city ||
          (spy
            ? spy.level >= 3 || f.gold < SPY_CONFIG.deployCosts[spy.level]
            : worldSim.availableSpies <= 0 || f.gold < SPY_CONFIG.deployCosts[0]),
        onClick: () => worldSim.deployOrDeepenSpy(city.id),
      },
      {
        label: '窃资取报',
        sub: `${SPY_CONFIG.stealCost}金 / -14隐蔽`,
        cls: '',
        disabled: !spy || f.gold < SPY_CONFIG.stealCost,
        onClick: () => worldSim.spyStealResources(city.id),
      },
      {
        label: '潜伏破坏',
        sub: `${SPY_CONFIG.sabotageCost}金 / 损防兵`,
        cls: 'danger',
        disabled: !spy || f.gold < SPY_CONFIG.sabotageCost,
        onClick: () => worldSim.spySabotageCity(city.id),
      },
      {
        label: '策反内应',
        sub: spy && spy.level >= 2 ? `${SPY_CONFIG.subvertCost}金 / 破门` : '需情报Lv.2',
        cls: 'danger',
        disabled: !spy || spy.level < 2 || f.gold < SPY_CONFIG.subvertCost,
        onClick: () => worldSim.spySubvertCity(city.id),
      },
      {
        label: '蛰伏隐蔽',
        sub: '免费 / 隐蔽+30%',
        cls: 'jade',
        disabled: !spy || spy.cover >= 100,
        onClick: () => worldSim.spyRestCover(city.id),
      },
      {
        label: '撤回细作',
        sub: '归队待命',
        cls: '',
        disabled: !spy,
        onClick: () => worldSim.recallSpy(city.id),
      },
    ];
    ops.forEach((op) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `spy-op-btn${op.cls ? ' ' + op.cls : ''}`;
      b.disabled = op.disabled;
      b.innerHTML = `<strong>${op.label}</strong><span>${op.sub}</span>`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        audio.unlock();
        haptic(12);
        op.onClick();
      });
      spyOpsGrid.appendChild(b);
    });

    spyRosterChips.innerHTML = '';
    if (worldSim.spies.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'officer-empty';
      empty.textContent = '当前尚未在任何敌城建立谍报网（潜入后可揭露守军虚实、启用内应破门并每旬暗进金资）';
      spyRosterChips.appendChild(empty);
    } else {
      worldSim.spies.forEach((sp) => {
        const sc = worldSim.getSettlement(sp.cityId);
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'spy-chip';
        chip.textContent = `${sc?.name || sp.cityId} · Lv.${sp.level} · 隐${sp.cover}%`;
        chip.addEventListener('click', () => {
          spyTargetCityId = sp.cityId;
          renderSpyModal();
        });
        spyRosterChips.appendChild(chip);
      });
    }
  }

  function openSpyModal(prefCityId = null) {
    mapCityModal.classList.add('hidden');
    mapSchemeModal.classList.add('hidden');
    mapDispatchModal.classList.add('hidden');
    activeCityModalId = null;

    let cid = prefCityId;
    if (!cid) {
      const selCity = worldSim.getSettlement(worldSim.selectedCityId);
      if (selCity && selCity.faction !== 'liuBei' && selCity.faction !== 'neutral') cid = selCity.id;
    }
    populateSpyTargets(cid);
    renderSpyModal();
    mapSpyModal.classList.remove('hidden');
  }

  spyTargetSelect.addEventListener('change', () => {
    spyTargetCityId = spyTargetSelect.value;
    renderSpyModal();
  });
  btnRecruitSpy.addEventListener('click', () => {
    audio.unlock();
    worldSim.recruitSpy();
  });
  btnCloseSpyModal.addEventListener('click', () => mapSpyModal.classList.add('hidden'));

  return {
    openDispatchModal,
    openCityModal,
    openSchemeModal,
    openSpyModal,
    closeAll,
    hasOpenModal,
    refreshOpen() {
      if (activeCityModalId && !mapCityModal.classList.contains('hidden')) renderCityModal();
      if (!mapSchemeModal.classList.contains('hidden')) renderSchemeModal();
      if (!mapSpyModal.classList.contains('hidden')) renderSpyModal();
    },
  };
}

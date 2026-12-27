import { QUALITY_PRESETS } from '../engine/renderer.js';

const STORAGE_KEY = 'tk190_settings_v1';
const DEFAULT_SETTINGS = {
  quality: 'hd',
  dprCap: 1.5,
  sfxEnabled: true,
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    const quality = QUALITY_PRESETS[parsed?.quality] ? parsed.quality : DEFAULT_SETTINGS.quality;
    const dprCap = [1, 1.5, 2].includes(Number(parsed?.dprCap)) ? Number(parsed.dprCap) : DEFAULT_SETTINGS.dprCap;
    const sfxEnabled = typeof parsed?.sfxEnabled === 'boolean' ? parsed.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled;
    return { quality, dprCap, sfxEnabled };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function createSettingsModal({ onChange, getPerfInfo, onVisibilityChange }) {
  const modal = document.getElementById('settings-modal');
  const btnClose = document.getElementById('btn-close-settings');
  const qualityBtns = Array.from(document.querySelectorAll('[data-quality-preset]'));
  const qualityDescEl = document.getElementById('settings-quality-desc');
  const dprBtns = Array.from(document.querySelectorAll('[data-dpr-cap]'));
  const btnSfx = document.getElementById('btn-settings-sfx');
  const perfInfoEl = document.getElementById('settings-perf-info');

  let state = loadSettings();

  function renderPerf() {
    if (!perfInfoEl || !getPerfInfo) return;
    const p = getPerfInfo();
    const dprStr = Number(p.effectiveDpr || state.dprCap).toFixed(2);
    perfInfoEl.textContent = `视口 ${p.width}×${p.height} · 实际 DPR ${dprStr} · ${p.fps} FPS · Draw Calls ${p.drawCalls}`;
  }

  function render() {
    qualityBtns.forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-quality-preset') === state.quality);
    });
    if (qualityDescEl) {
      qualityDescEl.textContent = QUALITY_PRESETS[state.quality]?.desc || '';
    }
    dprBtns.forEach((b) => {
      b.classList.toggle('active', Number(b.getAttribute('data-dpr-cap')) === state.dprCap);
    });
    if (btnSfx) {
      btnSfx.classList.toggle('active', state.sfxEnabled);
      btnSfx.textContent = state.sfxEnabled ? '已开启' : '已静音';
    }
    renderPerf();
  }

  function applyAndEmit(nextPatch) {
    state = { ...state, ...nextPatch };
    saveSettings(state);
    onChange?.({ ...state });
    render();
  }

  qualityBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-quality-preset');
      if (QUALITY_PRESETS[q]) applyAndEmit({ quality: q });
    });
  });

  dprBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cap = Number(btn.getAttribute('data-dpr-cap'));
      if ([1, 1.5, 2].includes(cap)) applyAndEmit({ dprCap: cap });
    });
  });

  btnSfx?.addEventListener('click', () => {
    applyAndEmit({ sfxEnabled: !state.sfxEnabled });
  });

  function open() {
    render();
    modal.classList.remove('hidden');
    onVisibilityChange?.(true);
  }

  function close() {
    modal.classList.add('hidden');
    onVisibilityChange?.(false);
  }

  btnClose?.addEventListener('click', close);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });

  render();

  return {
    getSettings: () => ({ ...state }),
    setSfxEnabled(enabled, silent = false) {
      state = { ...state, sfxEnabled: !!enabled };
      saveSettings(state);
      if (!silent) onChange?.({ ...state });
      render();
    },
    isOpen: () => !modal.classList.contains('hidden'),
    open,
    close,
    refreshPerf: renderPerf,
  };
}

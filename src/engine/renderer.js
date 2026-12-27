import * as THREE from 'three';
import { createWarmSkyEnvMap } from './terrain.js';

export const QUALITY_PRESETS = {
  smooth: {
    id: 'smooth',
    label: '流畅',
    desc: '优先高帧率 · 关阴影与泛光',
    shadows: false,
    shadowSize: 512,
    torchLight: false,
    grass: false,
    godRays: false,
    dustMotes: false,
    maxParticles: 90,
    dprCapOverride: 1.0,
    bloomMode: 'smooth',
    envIntensity: 0.72,
  },
  hd: {
    id: 'hd',
    label: '高清',
    desc: '2.5K 平板推荐 · 柔和阴影与适度泛光',
    shadows: true,
    shadowSize: 1024,
    torchLight: true,
    grass: true,
    godRays: true,
    dustMotes: true,
    maxParticles: 180,
    dprCapOverride: null,
    bloomMode: 'hd',
    envIntensity: 0.85,
  },
  ultra: {
    id: 'ultra',
    label: '极致',
    desc: '全效 2048 阴影 · 满额粒子与 HDR 泛光',
    shadows: true,
    shadowSize: 2048,
    torchLight: true,
    grass: true,
    godRays: true,
    dustMotes: true,
    maxParticles: 260,
    dprCapOverride: null,
    bloomMode: 'ultra',
    envIntensity: 0.96,
  },
};

export const QUALITY_ORDER = ['smooth', 'hd', 'ultra'];

/**
 * Encapsulates Three.js WebGLRenderer, ACESFilmic tone mapping, PMREM IBL,
 * quality tier switching, and 2.5K-tablet-friendly DPR clamping (default 1.5).
 */
export function createEngineRenderer(canvas) {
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
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const sharedEnvMap = createWarmSkyEnvMap(renderer);
  let activeQuality = 'hd';
  let dprCap = 1.5;
  let currentShadowSize = 1024;
  let effectiveDpr = Math.min(window.devicePixelRatio || 1, dprCap);

  function computeEffectiveDpr(qualityId, cap) {
    const raw = window.devicePixelRatio || 1;
    const preset = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.hd;
    const limit = preset.dprCapOverride !== null ? Math.min(cap, preset.dprCapOverride) : cap;
    return Math.max(0.75, Math.min(raw, limit));
  }

  function applyQuality(qualityId, nextDprCap, targets) {
    activeQuality = QUALITY_PRESETS[qualityId] ? qualityId : 'hd';
    if (typeof nextDprCap === 'number' && nextDprCap > 0) {
      dprCap = Math.max(1.0, Math.min(2.0, nextDprCap));
    }
    const preset = QUALITY_PRESETS[activeQuality];
    effectiveDpr = computeEffectiveDpr(activeQuality, dprCap);

    const { env, scene, fortress, sim, unitsRenderer, postPipeline, worldRenderer } = targets || {};

    if (scene) {
      scene.environmentIntensity = preset.envIntensity;
    }
    if (env?.sun) {
      renderer.shadowMap.enabled = preset.shadows;
      env.sun.castShadow = preset.shadows;
      if (currentShadowSize !== preset.shadowSize) {
        currentShadowSize = preset.shadowSize;
        env.sun.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
        if (env.sun.shadow.map) {
          env.sun.shadow.map.dispose();
          env.sun.shadow.map = null;
        }
      }
    }
    if (fortress) fortress.setTorchLight(preset.torchLight);
    if (env) {
      env.grassMesh.visible = preset.grass && sim?.battleTerrain !== 'desert';
      env.cloudMesh.visible = true;
      env.godRays.visible = preset.godRays;
      env.dustMotes.visible = preset.dustMotes;
    }
    if (sim) sim.maxParticles = preset.maxParticles;
    if (unitsRenderer) unitsRenderer.setMaxParticles(preset.maxParticles);
    if (postPipeline) postPipeline.setMode(preset.bloomMode);
    if (worldRenderer?.scene) {
      worldRenderer.scene.environmentIntensity = preset.envIntensity;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(effectiveDpr);
    renderer.shadowMap.needsUpdate = true;
    renderer.setSize(w, h, false);
    if (postPipeline) postPipeline.resize(w, h, effectiveDpr);

    return { quality: activeQuality, dprCap, effectiveDpr, preset };
  }

  return {
    renderer,
    sharedEnvMap,
    getQuality: () => activeQuality,
    getDprCap: () => dprCap,
    getEffectiveDpr: () => effectiveDpr,
    applyQuality,
    resize(targets) {
      return applyQuality(activeQuality, dprCap, targets);
    },
  };
}

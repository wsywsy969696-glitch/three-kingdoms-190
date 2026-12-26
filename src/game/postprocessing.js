import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function createPostPipeline(renderer, scene, camera) {
  let mode = 'high'; // 'high' | 'medium' | 'low'
  let composer = null;
  let bloomPass = null;
  let failed = false;
  let lastSceneDrawCalls = 0;

  try {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    let renderTarget;
    try {
      renderTarget = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: renderer.capabilities.isWebGL2 ? 4 : 0,
      });
    } catch {
      renderTarget = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: 0,
      });
    }

    composer = new EffectComposer(renderer, renderTarget);
    const renderPass = new RenderPass(scene, camera);
    const origRender = renderPass.render.bind(renderPass);
    renderPass.render = (r, writeBuffer, readBuffer, deltaTime, maskActive) => {
      origRender(r, writeBuffer, readBuffer, deltaTime, maskActive);
      // Capture actual 3D scene draw calls before bloom/output fullscreen passes overwrite renderer.info
      lastSceneDrawCalls = r.info.render.calls;
    };
    composer.addPass(renderPass);

    bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.45, 0.88);
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);
  } catch {
    failed = true;
    composer = null;
    bloomPass = null;
  }

  return {
    setMode(nextMode) {
      mode = nextMode;
      if (!bloomPass) return;
      if (mode === 'high') {
        bloomPass.enabled = true;
        bloomPass.strength = 0.34;
        bloomPass.radius = 0.45;
        bloomPass.threshold = 0.88;
      } else if (mode === 'medium') {
        bloomPass.enabled = true;
        bloomPass.strength = 0.22;
        bloomPass.radius = 0.36;
        bloomPass.threshold = 0.92;
      } else {
        bloomPass.enabled = false;
      }
    },
    resize(w, h, dpr) {
      if (!composer || failed) return;
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      if (bloomPass) bloomPass.resolution.set(w, h);
    },
    getSceneDrawCalls() {
      return lastSceneDrawCalls || renderer.info.render.calls;
    },
    render() {
      if (!composer || failed || mode === 'low') {
        renderer.render(scene, camera);
        lastSceneDrawCalls = renderer.info.render.calls;
        return;
      }
      composer.render();
    },
  };
}

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function createPostPipeline(renderer, scene, camera) {
  let mode = 'hd'; // 'smooth' | 'hd' | 'ultra'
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

    bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.38, 0.9);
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
      if (mode === 'ultra' || mode === 'high') {
        bloomPass.enabled = true;
        bloomPass.strength = 0.36;
        bloomPass.radius = 0.46;
        bloomPass.threshold = 0.86;
      } else if (mode === 'hd' || mode === 'medium') {
        bloomPass.enabled = true;
        bloomPass.strength = 0.24;
        bloomPass.radius = 0.38;
        bloomPass.threshold = 0.9;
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
      if (!composer || failed || mode === 'smooth' || mode === 'low') {
        renderer.render(scene, camera);
        lastSceneDrawCalls = renderer.info.render.calls;
        return;
      }
      composer.render();
    },
  };
}

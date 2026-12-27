import { getMapWorldBounds, hexToWorld } from '../engine/hexMath.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function createWorldControls({ canvas, camera, isActive, onTapNDC, onEndTurnKey }) {
  const bounds = getMapWorldBounds();
  // Start focused near Pingyuan / Liu Bei starting army (24, 9)
  const startPos = hexToWorld(23, 10);
  let targetX = startPos.x;
  let targetZ = startPos.z;
  let targetDist = 42;

  let curX = targetX;
  let curZ = targetZ;
  let curDist = targetDist;

  const pointers = new Map();
  let lastPinchDist = 0;
  let downX = 0;
  let downY = 0;
  let downTime = 0;
  let movedDist = 0;
  const keys = new Set();

  function getTwo() {
    const arr = Array.from(pointers.values());
    return arr.length >= 2 ? [arr[0], arr[1]] : null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!isActive()) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
      movedDist = 0;
    } else {
      const pair = getTwo();
      if (pair) lastPinchDist = Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isActive()) return;
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    e.preventDefault();
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;
    movedDist += Math.hypot(dx, dy);

    const pair = getTwo();
    if (pair) {
      const dist = Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y);
      if (lastPinchDist > 8) {
        targetDist = clamp(targetDist - (dist - lastPinchDist) * 0.22, 22, 128);
      }
      lastPinchDist = dist;
    } else if (pointers.size === 1) {
      const scale = curDist * 0.00175;
      targetX = clamp(targetX - dx * scale, bounds.minX + 8, bounds.maxX - 8);
      targetZ = clamp(targetZ - dy * scale * 1.15, bounds.minZ + 6, bounds.maxZ - 6);
    }
  });

  const endPtr = (e) => {
    if (!isActive()) return;
    const wasSingle = pointers.size === 1;
    pointers.delete(e.pointerId);
    lastPinchDist = 0;
    if (wasSingle && movedDist < 12 && performance.now() - downTime < 450) {
      const rect = canvas.getBoundingClientRect();
      const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ndcY = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      onTapNDC?.(ndcX, ndcY);
    }
  };
  canvas.addEventListener('pointerup', endPtr);
  canvas.addEventListener('pointercancel', endPtr);

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!isActive()) return;
      e.preventDefault();
      targetDist = clamp(targetDist + e.deltaY * 0.055, 22, 128);
    },
    { passive: false },
  );

  window.addEventListener('keydown', (e) => {
    if (!isActive()) return;
    keys.add(e.code);
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      onEndTurnKey?.();
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  return {
    panTo(wx, wz, dist = null) {
      targetX = clamp(wx, bounds.minX + 8, bounds.maxX - 8);
      targetZ = clamp(wz, bounds.minZ + 6, bounds.maxZ - 6);
      if (typeof dist === 'number') targetDist = clamp(dist, 22, 128);
    },
    focusChinaOverview() {
      targetX = (bounds.minX + bounds.maxX) * 0.5;
      targetZ = (bounds.minZ + bounds.maxZ) * 0.5 + 4;
      targetDist = 114;
    },
    getFocusWorld: () => ({ x: curX, z: curZ, dist: curDist }),
    update(dt) {
      const speed = curDist * 0.85 * dt;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) targetX = clamp(targetX - speed, bounds.minX + 8, bounds.maxX - 8);
      if (keys.has('KeyD') || keys.has('ArrowRight')) targetX = clamp(targetX + speed, bounds.minX + 8, bounds.maxX - 8);
      if (keys.has('KeyW') || keys.has('ArrowUp')) targetZ = clamp(targetZ - speed, bounds.minZ + 6, bounds.maxZ - 6);
      if (keys.has('KeyS') || keys.has('ArrowDown')) targetZ = clamp(targetZ + speed, bounds.minZ + 6, bounds.maxZ - 6);

      const lerp = Math.min(1, dt * 8.5);
      curX += (targetX - curX) * lerp;
      curZ += (targetZ - curZ) * lerp;
      curDist += (targetDist - curDist) * lerp;

      // Tilt pitch gently steeper as camera zooms out to overview China
      const tZoom = clamp((curDist - 22) / 106, 0, 1);
      const pitch = 0.72 + tZoom * 0.42;
      const camY = Math.sin(pitch) * curDist;
      const camZ = curZ + Math.cos(pitch) * curDist;
      camera.position.set(curX, camY, camZ);
      camera.lookAt(curX, 0.4, curZ);
    },
  };
}

import * as THREE from 'three';
import { WORLD } from '../data/index.js';
import { getTerrainHeight } from '../engine/terrain.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

const FOCUS_MODES = [
  { id: 'hero', label: '焦点：刘备' },
  { id: 'overview', label: '焦点：全局' },
  { id: 'gate', label: '焦点：城门' },
];

export function createControls({ canvas, camera, joystickZone, joystickRing, joystickKnob, isActive = () => true, onFocusChange, onAction }) {
  let yaw = 0.22;
  let pitch = 0.66;
  let distance = 36;
  let targetYaw = yaw;
  let targetPitch = pitch;
  let targetDist = distance;

  let focusIdx = 0;
  let customFocus = null; // { x, z } set via minimap tap
  const focusPos = new THREE.Vector3(0, 1, 24);
  const desiredFocus = new THREE.Vector3(0, 1, 24);
  const panOffset = new THREE.Vector3(0, 0, 0);

  // Dynamic floating virtual joystick state
  let joyPointerId = null;
  let joyCenterX = 0;
  let joyCenterY = 0;
  const joyMaxRadius = 40;
  let joyX = 0;
  let joyY = 0;
  let joyMag = 0;

  // Multi-touch canvas gestures
  const pointers = new Map();
  let lastPinchDist = 0;
  let lastMidX = 0;
  let lastMidY = 0;

  const keys = new Set();

  function updateKnobVisual(nx, ny) {
    joystickKnob.style.transform = `translate3d(${(nx * joyMaxRadius).toFixed(1)}px, ${(ny * joyMaxRadius).toFixed(1)}px, 0)`;
  }

  function resetJoystick() {
    joyPointerId = null;
    joyX = 0;
    joyY = 0;
    joyMag = 0;
    joystickZone.classList.remove('active');
    joystickRing.style.transform = 'translate3d(0px, 0px, 0px)';
    updateKnobVisual(0, 0);
  }

  function handleJoyMove(clientX, clientY) {
    const dx = clientX - joyCenterX;
    const dy = clientY - joyCenterY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, joyMaxRadius);
    const norm = clamped / joyMaxRadius;
    if (norm < 0.12) {
      joyX = 0;
      joyY = 0;
      joyMag = 0;
      updateKnobVisual(dx / joyMaxRadius, dy / joyMaxRadius);
    } else {
      joyX = dx / (dist || 1);
      joyY = dy / (dist || 1);
      joyMag = norm;
      updateKnobVisual(joyX * norm, joyY * norm);
    }
  }

  joystickZone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (joyPointerId !== null) return;
    joyPointerId = e.pointerId;
    joystickZone.setPointerCapture(e.pointerId);

    // Floating joystick anchors where thumb touches down inside joystick-zone
    const rect = joystickZone.getBoundingClientRect();
    const restX = rect.left + rect.width * 0.5;
    const restY = rect.top + rect.height * 0.5;
    const padX = Math.max(0, (rect.width - 104) * 0.5);
    const padY = Math.max(0, (rect.height - 104) * 0.5);
    const ox = clamp(e.clientX - restX, -padX, padX);
    const oy = clamp(e.clientY - restY, -padY, padY);

    joyCenterX = restX + ox;
    joyCenterY = restY + oy;
    joystickRing.style.transform = `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(1)}px, 0)`;

    joystickZone.classList.add('active');
    handleJoyMove(e.clientX, e.clientY);
  });

  joystickZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    handleJoyMove(e.clientX, e.clientY);
  });

  const endJoy = (e) => {
    if (e.pointerId !== joyPointerId) return;
    resetJoystick();
  };
  joystickZone.addEventListener('pointerup', endJoy);
  joystickZone.addEventListener('pointercancel', endJoy);

  // Canvas drag orbit + two-finger pinch zoom & pan
  function getTwoPointers() {
    const arr = Array.from(pointers.values());
    return arr.length >= 2 ? [arr[0], arr[1]] : null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!isActive()) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pair = getTwoPointers();
    if (pair) {
      lastPinchDist = Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y);
      lastMidX = (pair[0].x + pair[1].x) * 0.5;
      lastMidY = (pair[0].y + pair[1].y) * 0.5;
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

    const pair = getTwoPointers();
    if (pair) {
      const dist = Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y);
      const midX = (pair[0].x + pair[1].x) * 0.5;
      const midY = (pair[0].y + pair[1].y) * 0.5;

      if (lastPinchDist > 10) {
        targetDist = clamp(targetDist - (dist - lastPinchDist) * 0.14, 18, 66);
      }
      const mdx = midX - lastMidX;
      const mdy = midY - lastMidY;
      const scale = targetDist * 0.0018;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      panOffset.x = clamp(panOffset.x - (mdx * cosY + mdy * sinY) * scale, -32, 32);
      panOffset.z = clamp(panOffset.z - (-mdx * sinY + mdy * cosY) * scale, -36, 36);

      lastPinchDist = dist;
      lastMidX = midX;
      lastMidY = midY;
    } else if (pointers.size === 1) {
      targetYaw -= dx * 0.0068;
      targetPitch = clamp(targetPitch + dy * 0.0052, 0.4, 1.15);
    }
  });

  const endCanvasPtr = (e) => {
    if (!isActive()) {
      pointers.delete(e.pointerId);
      return;
    }
    pointers.delete(e.pointerId);
    lastPinchDist = 0;
  };
  canvas.addEventListener('pointerup', endCanvasPtr);
  canvas.addEventListener('pointercancel', endCanvasPtr);

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!isActive()) return;
      e.preventDefault();
      targetDist = clamp(targetDist + e.deltaY * 0.025, 18, 66);
    },
    { passive: false },
  );

  // Desktop keyboard fallback
  window.addEventListener('keydown', (e) => {
    if (!isActive()) return;
    const code = e.code;
    keys.add(code);
    if (code === 'Digit1') onAction('formation', 'snake');
    else if (code === 'Digit2') onAction('formation', 'square');
    else if (code === 'Digit3') onAction('formation', 'wedge');
    else if (code === 'Space' || code === 'KeyQ') {
      e.preventDefault();
      onAction('charge');
    } else if (code === 'KeyE') {
      onAction('rally');
    } else if (code === 'KeyR') {
      onAction('guanyu');
    } else if (code === 'KeyF') {
      onAction('zhangfei');
    } else if (code === 'KeyT') {
      onAction('fire');
    } else if (code === 'KeyG') {
      onAction('confuse');
    } else if (code === 'KeyY') {
      onAction('discord');
    } else if (code === 'KeyU') {
      onAction('ambush');
    } else if (code === 'KeyV') {
      onAction('duel');
    } else if (code === 'KeyO') {
      onAction('officers');
    } else if (code === 'KeyC' || code === 'Tab') {
      e.preventDefault();
      cycleFocus();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  function cycleFocus() {
    customFocus = null;
    focusIdx = (focusIdx + 1) % FOCUS_MODES.length;
    panOffset.set(0, 0, 0);
    const mode = FOCUS_MODES[focusIdx].id;
    if (mode === 'hero') {
      targetDist = 34;
      targetPitch = 0.65;
    } else if (mode === 'overview') {
      targetDist = 54;
      targetPitch = 0.92;
    } else {
      targetDist = 36;
      targetPitch = 0.6;
    }
    onFocusChange?.(FOCUS_MODES[focusIdx]);
  }

  function focusWorldPoint(wx, wz) {
    customFocus = {
      x: clamp(wx, -WORLD.playHalfX + 4, WORLD.playHalfX - 4),
      z: clamp(wz, -WORLD.playHalfZ + 4, WORLD.playHalfZ - 4),
    };
    panOffset.set(0, 0, 0);
    targetDist = 36;
    targetPitch = 0.68;
    onFocusChange?.({ id: 'free', label: '焦点：战术视野' });
  }

  function getMoveInput() {
    let sx = joyX;
    let sy = joyY;
    let mag = joyMag;

    let kx = 0;
    let ky = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;
    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      sx = kx / len;
      sy = ky / len;
      mag = 1.0;
      if (joyPointerId === null) updateKnobVisual(sx * 0.85, sy * 0.85);
    } else if (joyPointerId === null) {
      updateKnobVisual(0, 0);
    }

    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const worldX = sx * cosY + sy * sinY;
    const worldZ = -sx * sinY + sy * cosY;

    // Return smoothly from gate/free tactical view when player starts marching
    if (mag > 0.25 && (customFocus || FOCUS_MODES[focusIdx].id === 'gate')) {
      customFocus = null;
      focusIdx = 0;
      targetDist = 34;
      targetPitch = 0.65;
      panOffset.set(0, 0, 0);
      onFocusChange?.(FOCUS_MODES[0]);
    }

    return { x: worldX, z: worldZ, mag };
  }

  let shake = 0;

  function addShake(trauma) {
    shake = Math.min(1, shake + trauma);
  }

  function updateCamera(dt, sim, time) {
    if (sim.phase === 'title') {
      const orbitYaw = Math.sin(time * 0.22) * 0.45 + 0.16;
      const dist = 50;
      const p = 0.56;
      const look = new THREE.Vector3(0, 2.2, -10);
      camera.position.set(
        look.x + Math.sin(orbitYaw) * Math.cos(p) * dist,
        look.y + Math.sin(p) * dist,
        look.z + Math.cos(orbitYaw) * Math.cos(p) * dist,
      );
      camera.lookAt(look);
      return;
    }

    if (sim.duelCamTarget) {
      const dtgt = sim.duelCamTarget;
      const orbit = time * 0.48 + 0.3;
      const dist = 14.5;
      const py = 0.28;
      const gy = getTerrainHeight(dtgt.x, dtgt.z) + 2.2;
      desiredFocus.set(dtgt.x, gy, dtgt.z);
      focusPos.lerp(desiredFocus, Math.min(1, dt * 6.0));
      camera.position.set(
        focusPos.x + Math.sin(orbit) * Math.cos(py) * dist,
        focusPos.y + Math.sin(py) * dist + 1.4,
        focusPos.z + Math.cos(orbit) * Math.cos(py) * dist,
      );
      camera.lookAt(focusPos);
      return;
    }

    const lerp = Math.min(1, dt * 8.5);
    yaw += (targetYaw - yaw) * lerp;
    pitch += (targetPitch - pitch) * lerp;
    distance += (targetDist - distance) * lerp;

    if (customFocus) {
      const fy = getTerrainHeight(customFocus.x, customFocus.z);
      desiredFocus.set(customFocus.x + panOffset.x, fy + 1.5, customFocus.z + panOffset.z);
    } else {
      const mode = FOCUS_MODES[focusIdx].id;
      if (mode === 'hero' && sim.allyHero) {
        const hy = getTerrainHeight(sim.allyHero.x, sim.allyHero.z);
        desiredFocus.set(sim.allyHero.x + panOffset.x, hy + 1.4, sim.allyHero.z + panOffset.z);
      } else if (mode === 'overview') {
        desiredFocus.set(panOffset.x, 1.5, -6 + panOffset.z);
      } else {
        desiredFocus.set(-4 + panOffset.x, 2.6, WORLD.wallZ + 5 + panOffset.z);
      }
    }

    focusPos.lerp(desiredFocus, Math.min(1, dt * 6.5));
    const camX = focusPos.x + Math.sin(yaw) * Math.cos(pitch) * distance;
    const camY = Math.max(
      getTerrainHeight(camX, focusPos.z + Math.cos(yaw) * Math.cos(pitch) * distance) + 2.8,
      focusPos.y + Math.sin(pitch) * distance,
    );
    const camZ = focusPos.z + Math.cos(yaw) * Math.cos(pitch) * distance;

    let sx = 0;
    let sy = 0;
    if (shake > 0) {
      const amp = shake * shake * 0.9;
      sx = (Math.random() * 2 - 1) * amp;
      sy = (Math.random() * 2 - 1) * amp * 0.65;
      shake = Math.max(0, shake - dt * 2.4);
    }

    camera.position.set(camX + sx, camY + sy, camZ);
    camera.lookAt(focusPos.x + sx * 0.4, focusPos.y + sy * 0.4, focusPos.z);
  }

  return {
    getMoveInput,
    updateCamera,
    cycleFocus,
    focusWorldPoint,
    addShake,
    getFocusWorldPos: () => ({ x: focusPos.x, z: focusPos.z }),
    getFocusMode: () => (customFocus ? { id: 'free', label: '焦点：战术视野' } : FOCUS_MODES[focusIdx]),
    resetCamera() {
      customFocus = null;
      focusIdx = 0;
      targetYaw = 0.22;
      targetPitch = 0.65;
      targetDist = 35;
      shake = 0;
      panOffset.set(0, 0, 0);
      onFocusChange?.(FOCUS_MODES[0]);
    },
  };
}

import { WORLD } from '../data/index.js';
import { roadCenterX } from '../engine/terrain.js';

export function createMinimap({ canvas, onJumpWorld }) {
  const ctx = canvas.getContext('2d');
  let lastDrawTime = 0;
  let dragging = false;

  const spanX = WORLD.playHalfX * 2; // 96
  const spanZ = WORLD.playHalfZ * 2; // 108

  function worldToPx(wx, wz, w, h) {
    const px = ((wx + WORLD.playHalfX) / spanX) * w;
    const py = ((wz + WORLD.playHalfZ) / spanZ) * h;
    return [px, py];
  }

  function pxToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const u = Math.max(0.04, Math.min(0.96, (clientX - rect.left) / Math.max(1, rect.width)));
    const v = Math.max(0.04, Math.min(0.96, (clientY - rect.top) / Math.max(1, rect.height)));
    return {
      x: u * spanX - WORLD.playHalfX,
      z: v * spanZ - WORLD.playHalfZ,
    };
  }

  function handlePointerJump(e) {
    e.preventDefault();
    e.stopPropagation();
    const pt = pxToWorld(e.clientX, e.clientY);
    onJumpWorld?.(pt.x, pt.z);
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    handlePointerJump(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    handlePointerJump(e);
  });
  const endDrag = (e) => {
    dragging = false;
    e.stopPropagation();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  return {
    draw(sim, focusWorld, force = false) {
      const now = performance.now();
      if (!force && now - lastDrawTime < 65) return; // ~15fps
      lastDrawTime = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth || 86;
      const ch = canvas.clientHeight || 86;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Background terrain tone matched to active 3D battle terrain
      const bt = sim.battleTerrain || 'siege';
      ctx.fillStyle =
        bt === 'desert'
          ? 'rgba(84, 62, 34, 0.86)'
          : bt === 'forest'
            ? 'rgba(22, 42, 26, 0.86)'
            : bt === 'ford'
              ? 'rgba(22, 46, 54, 0.86)'
              : 'rgba(34, 29, 22, 0.84)';
      ctx.fillRect(0, 0, cw, ch);

      // Subtle river stripe in ford battles
      if (bt === 'ford') {
        const [, ryMid] = worldToPx(0, -22.5, cw, ch);
        ctx.fillStyle = 'rgba(72, 168, 190, 0.45)';
        ctx.fillRect(0, ryMid - 7, cw, 14);
      }

      // Subtle winding ochre dirt road
      ctx.strokeStyle = 'rgba(190, 155, 104, 0.36)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let z = -42; z <= 46; z += 4) {
        const [rx, ry] = worldToPx(roadCenterX(z), z, cw, ch);
        if (z === -42) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.stroke();

      // Fortress wall & gate marker (siege only!)
      if (bt === 'siege') {
        const [wx1, wy1] = worldToPx(WORLD.wallLeftX, WORLD.wallZ, cw, ch);
        const [wx2, wy2] = worldToPx(WORLD.wallRightX, WORLD.wallZ, cw, ch);
        ctx.strokeStyle = '#9e845c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(wx1, wy1);
        ctx.lineTo(wx2, wy2);
        ctx.stroke();

        const [gx, gy] = worldToPx(WORLD.gatePos.x, WORLD.gatePos.z, cw, ch);
        if (sim.gateHp > 0) {
          ctx.fillStyle = sim.gateHp / sim.gateMaxHp < 0.35 ? '#eb6d44' : '#e8b95a';
          ctx.fillRect(gx - 3.5, gy - 2.5, 7, 5);
        } else {
          ctx.strokeStyle = 'rgba(232,185,90,0.45)';
          ctx.lineWidth = 1;
          ctx.strokeRect(gx - 3.5, gy - 2.5, 7, 5);
        }
      }

      // Active flag diamond (western outpost in siege, northern camp in field battles)
      const activeFlag = sim.getActiveFlagPos ? sim.getActiveFlagPos() : WORLD.flagPos;
      const [fx, fy] = worldToPx(activeFlag.x, activeFlag.z, cw, ch);
      ctx.fillStyle = sim.flagContested
        ? '#f2c14e'
        : sim.flagCapture > 0.5
          ? '#39c28c'
          : '#d94d43';
      ctx.beginPath();
      ctx.moveTo(fx, fy - 4.2);
      ctx.lineTo(fx + 4.2, fy);
      ctx.lineTo(fx, fy + 4.2);
      ctx.lineTo(fx - 4.2, fy);
      ctx.closePath();
      ctx.fill();

      // Allied Drum Platform (军乐台)
      const [dx, dy] = worldToPx(WORLD.drumPos.x, WORLD.drumPos.z, cw, ch);
      ctx.strokeStyle = sim.allyNearDrum ? '#ecc871' : 'rgba(98, 242, 186, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(dx, dy, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#3cb385';
      ctx.beginPath();
      ctx.arc(dx, dy, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Active Fire Zones (火海)
      if (sim.fireZones && sim.fireZones.length > 0) {
        const pulse = 0.28 + Math.sin(now * 0.012) * 0.1;
        for (const fz of sim.fireZones) {
          const [zx, zy] = worldToPx(fz.x, fz.z, cw, ch);
          const zr = (fz.radius / spanX) * cw;
          ctx.fillStyle = `rgba(255, 102, 34, ${pulse.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(zx, zy, Math.max(4, zr), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Unexploded Fire Orbs (战场火球)
      if (sim.fireOrbs && sim.fireOrbs.length > 0) {
        ctx.fillStyle = '#ff9236';
        for (const orb of sim.fireOrbs) {
          if (!orb.alive) continue;
          const [ox, oy] = worldToPx(orb.x, orb.z, cw, ch);
          ctx.beginPath();
          ctx.arc(ox, oy, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Unit blips
      for (let i = 0; i < sim.units.length; i++) {
        const u = sim.units[i];
        if (!u.alive || u.isHero) continue;
        const [ux, uy] = worldToPx(u.x, u.z, cw, ch);
        if (u.team === 'ally') {
          ctx.fillStyle = '#4ad19c';
          ctx.fillRect(ux - 1.2, uy - 1.2, 2.4, 2.4);
        } else {
          ctx.fillStyle = u.squad === 'cavalry' && sim.cavalryTriggered ? '#ff7d54' : '#d9473f';
          const sz = u.squad === 'cavalry' && sim.cavalryTriggered ? 3.0 : 2.3;
          ctx.fillRect(ux - sz * 0.5, uy - sz * 0.5, sz, sz);
        }
      }

      // Hero markers
      if (sim.enemyHero?.alive) {
        const [ex, ey] = worldToPx(sim.enemyHero.x, sim.enemyHero.z, cw, ch);
        ctx.fillStyle = '#ff5e52';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (sim.guanYu?.alive) {
        const [hx, hy] = worldToPx(sim.guanYu.x, sim.guanYu.z, cw, ch);
        ctx.fillStyle = '#4ef5b5';
        ctx.beginPath();
        ctx.arc(hx, hy, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      if (sim.zhangFei?.alive) {
        const [hx, hy] = worldToPx(sim.zhangFei.x, sim.zhangFei.z, cw, ch);
        ctx.fillStyle = '#f5b342';
        ctx.beginPath();
        ctx.arc(hx, hy, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      if (sim.allyHero?.alive) {
        const [hx, hy] = worldToPx(sim.allyHero.x, sim.allyHero.z, cw, ch);
        ctx.fillStyle = '#fff8e0';
        ctx.beginPath();
        ctx.arc(hx, hy, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1f8a63';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Camera focus crosshair box
      if (focusWorld) {
        const [cx, cy] = worldToPx(focusWorld.x, focusWorld.z, cw, ch);
        ctx.strokeStyle = 'rgba(255, 240, 195, 0.72)';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(cx - 8, cy - 5.5, 16, 11);
      }

      // Subtle North label
      ctx.fillStyle = 'rgba(236, 200, 113, 0.8)';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('北', cw * 0.5, 9);

      ctx.restore();
    },
  };
}

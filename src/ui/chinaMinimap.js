import { FACTIONS } from '../data/chinaData.js';
import { getMapWorldBounds, hexToWorld, MAP_COLS, MAP_ROWS } from '../engine/hexMath.js';

export function createChinaMinimap({ canvas, onJumpWorld }) {
  const ctx = canvas.getContext('2d');
  const bounds = getMapWorldBounds();
  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  let lastDraw = 0;
  let dragging = false;

  function worldToPx(wx, wz, w, h) {
    return [((wx - bounds.minX) / spanX) * w, ((wz - bounds.minZ) / spanZ) * h];
  }

  function handlePtr(e) {
    e.preventDefault();
    e.stopPropagation();
    const rect = canvas.getBoundingClientRect();
    const u = Math.max(0.03, Math.min(0.97, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const v = Math.max(0.03, Math.min(0.97, (e.clientY - rect.top) / Math.max(1, rect.height)));
    onJumpWorld?.(bounds.minX + u * spanX, bounds.minZ + v * spanZ);
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    handlePtr(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    handlePtr(e);
  });
  const end = (e) => {
    dragging = false;
    e.stopPropagation();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  return {
    draw(sim, focus, force = false) {
      const now = performance.now();
      if (!force && now - lastDraw < 110) return;
      lastDraw = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth || 104;
      const ch = canvas.clientHeight || 80;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Sea background
      ctx.fillStyle = '#2d5768';
      ctx.fillRect(0, 0, cw, ch);

      // Land hex silhouette
      const cellW = cw / MAP_COLS + 0.6;
      const cellH = ch / MAP_ROWS + 0.6;
      for (const cell of sim.grid.cells) {
        if (cell.terrain === 'water') continue;
        const wp = hexToWorld(cell.col, cell.row);
        const [px, py] = worldToPx(wp.x, wp.z, cw, ch);
        ctx.fillStyle =
          cell.terrain === 'mountain'
            ? '#646258'
            : cell.terrain === 'desert'
              ? '#b09164'
              : cell.terrain === 'forest'
                ? '#557342'
                : '#7c9258';
        ctx.fillRect(px - cellW * 0.5, py - cellH * 0.5, cellW, cellH);
      }

      // 45 settlements colored by faction
      for (const s of sim.settlements) {
        const wp = hexToWorld(s.col, s.row);
        const [px, py] = worldToPx(wp.x, wp.z, cw, ch);
        ctx.fillStyle = (FACTIONS[s.faction] || FACTIONS.neutral).color;
        ctx.beginPath();
        ctx.arc(px, py, s.size === 'capital' ? 2.8 : s.size === 'pass' ? 2.1 : 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,245,214,0.65)';
        ctx.lineWidth = 0.6;
        ctx.stroke();
        if (sim.getSpyAtCity?.(s.id)) {
          ctx.beginPath();
          ctx.arc(px, py, (s.size === 'capital' ? 4.4 : 3.8), 0, Math.PI * 2);
          ctx.strokeStyle = '#d38cff';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }

      // Player armies bright jade/white beacon
      for (const a of sim.armies) {
        if (a.troops <= 0) continue;
        const [px, py] = worldToPx(a.visualX, a.visualZ, cw, ch);
        ctx.fillStyle = a.faction === 'liuBei' ? '#80ffca' : '#ff8c66';
        ctx.fillRect(px - 1.6, py - 1.6, 3.2, 3.2);
      }

      // Current camera frame rectangle
      if (focus) {
        const [cx, cy] = worldToPx(focus.x, focus.z, cw, ch);
        const boxW = Math.min(cw, Math.max(12, (focus.dist / spanX) * cw * 1.15));
        const boxH = Math.min(ch, Math.max(9, (focus.dist / spanZ) * ch * 0.72));
        ctx.strokeStyle = 'rgba(255, 244, 198, 0.9)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(cx - boxW * 0.5, cy - boxH * 0.5, boxW, boxH);
      }

      ctx.restore();
    },
  };
}

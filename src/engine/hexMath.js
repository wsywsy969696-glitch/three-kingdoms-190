// Odd-r pointy-top hexagonal grid math for the 36x28 San11 China grand map.

export const HEX_RADIUS = 2.6;
export const MAP_COLS = 36;
export const MAP_ROWS = 28;
const SQRT3 = Math.sqrt(3);
const HEX_W = SQRT3 * HEX_RADIUS;
const HEX_ROW_H = 1.5 * HEX_RADIUS;

// Center world around (0, 0)
const ORIGIN_X = -((MAP_COLS - 1) * HEX_W + HEX_W * 0.5) * 0.5;
const ORIGIN_Z = -((MAP_ROWS - 1) * HEX_ROW_H) * 0.5;

export function hexKey(col, row) {
  return `${col},${row}`;
}

export function inBounds(col, row) {
  return col >= 0 && col < MAP_COLS && row >= 0 && row < MAP_ROWS;
}

// Odd-r offset -> axial (q, r)
export function offsetToAxial(col, row) {
  const q = col - Math.floor((row - (row & 1)) / 2);
  const r = row;
  return { q, r };
}

// Axial (q, r) -> odd-r offset
export function axialToOffset(q, r) {
  const col = q + Math.floor((r - (r & 1)) / 2);
  const row = r;
  return { col, row };
}

export function hexToWorld(col, row) {
  const x = ORIGIN_X + col * HEX_W + (row & 1 ? HEX_W * 0.5 : 0);
  const z = ORIGIN_Z + row * HEX_ROW_H;
  return { x, z };
}

function axialRound(qf, rf) {
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  let s = Math.round(sf);
  const qDiff = Math.abs(q - qf);
  const rDiff = Math.abs(r - rf);
  const sDiff = Math.abs(s - sf);
  if (qDiff > rDiff && qDiff > sDiff) q = -r - s;
  else if (rDiff > sDiff) r = -q - s;
  return { q, r };
}

export function worldToHex(x, z) {
  const lx = x - ORIGIN_X;
  const lz = z - ORIGIN_Z;
  const qf = ((SQRT3 / 3) * lx - (1 / 3) * lz) / HEX_RADIUS;
  const rf = ((2 / 3) * lz) / HEX_RADIUS;
  const { q, r } = axialRound(qf, rf);
  return axialToOffset(q, r);
}

export function hexDistance(a, b) {
  const aa = offsetToAxial(a.col, a.row);
  const ab = offsetToAxial(b.col, b.row);
  const dq = aa.q - ab.q;
  const dr = aa.r - ab.r;
  const ds = -aa.q - aa.r - (-ab.q - ab.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) * 0.5;
}

const AXIAL_DIRS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export function getHexNeighbors(col, row) {
  const { q, r } = offsetToAxial(col, row);
  const out = [];
  for (let i = 0; i < 6; i++) {
    const off = axialToOffset(q + AXIAL_DIRS[i][0], r + AXIAL_DIRS[i][1]);
    if (inBounds(off.col, off.row)) out.push(off);
  }
  return out;
}

export function hexLine(a, b) {
  const n = hexDistance(a, b);
  if (n === 0) return [{ col: a.col, row: a.row }];
  const aa = offsetToAxial(a.col, a.row);
  const ab = offsetToAxial(b.col, b.row);
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const qf = aa.q + (ab.q - aa.q) * t + 1e-6;
    const rf = aa.r + (ab.r - aa.r) * t + 1e-6;
    const { q, r } = axialRound(qf, rf);
    const off = axialToOffset(q, r);
    if (inBounds(off.col, off.row)) out.push(off);
  }
  return out;
}

export function getMapWorldBounds() {
  const p0 = hexToWorld(0, 0);
  const p1 = hexToWorld(MAP_COLS - 1, MAP_ROWS - 1);
  return {
    minX: p0.x - HEX_RADIUS,
    maxX: p1.x + HEX_RADIUS * 2,
    minZ: p0.z - HEX_RADIUS,
    maxZ: p1.z + HEX_RADIUS,
  };
}

/**
 * Dijkstra weighted reachability on the hex grid.
 * blockedSet: Set<hexKey> of tiles we cannot step onto (e.g. allied armies).
 * enemyOccupancyMap: Map<hexKey, { kind: 'army'|'city', id: string }> of attackable targets.
 */
export function computeReachableHexes(grid, startCol, startRow, maxMp, blockedSet = new Set(), enemyOccupancyMap = new Map()) {
  const startKey = hexKey(startCol, startRow);
  const reachable = new Map();
  const attackable = new Map();

  reachable.set(startKey, { col: startCol, row: startRow, cost: 0, parent: null });
  const frontier = [{ col: startCol, row: startRow, cost: 0 }];

  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curKey = hexKey(cur.col, cur.row);
    const bestKnown = reachable.get(curKey);
    if (bestKnown && cur.cost > bestKnown.cost + 1e-5) continue;

    const neighbors = getHexNeighbors(cur.col, cur.row);
    for (const nb of neighbors) {
      const nKey = hexKey(nb.col, nb.row);
      const cell = grid.cellMap.get(nKey);
      if (!cell) continue;

      if (enemyOccupancyMap.has(nKey)) {
        // Any reachable tile adjacent to an enemy lets us attack it
        if (!attackable.has(nKey)) {
          attackable.set(nKey, { col: nb.col, row: nb.row, fromCol: cur.col, fromRow: cur.row });
        }
        continue;
      }

      if (!cell.passable || blockedSet.has(nKey)) continue;
      const nextCost = cur.cost + cell.cost;
      if (nextCost > maxMp + 1e-5) continue;

      const prev = reachable.get(nKey);
      if (!prev || nextCost < prev.cost - 1e-5) {
        reachable.set(nKey, { col: nb.col, row: nb.row, cost: nextCost, parent: curKey });
        frontier.push({ col: nb.col, row: nb.row, cost: nextCost });
      }
    }
  }

  // Do not treat start tile itself as a movement destination
  reachable.delete(startKey);
  return { reachable, attackable };
}

export function reconstructPath(reachable, targetCol, targetRow, startCol, startRow) {
  const targetKey = hexKey(targetCol, targetRow);
  const startKey = hexKey(startCol, startRow);
  if (targetKey === startKey) return [];
  const path = [];
  let curKey = targetKey;
  let guard = 0;
  while (curKey && curKey !== startKey && guard++ < 64) {
    const node = reachable.get(curKey);
    if (!node) return [];
    path.push({ col: node.col, row: node.row });
    curKey = node.parent;
  }
  path.reverse();
  return path;
}

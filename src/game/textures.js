import * as THREE from 'three';

function hash2D(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableValueNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const x0 = ((ix % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((iy % period) + period) % period;
  const y1 = (y0 + 1) % period;

  const n00 = hash2D(x0, y0, seed);
  const n10 = hash2D(x1, y0, seed);
  const n01 = hash2D(x0, y1, seed);
  const n11 = hash2D(x1, y1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileableFbm(u, v, basePeriod, octaves, seed) {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let i = 0; i < octaves; i++) {
    val += tileableValueNoise(u, v, period, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return val / norm;
}

function configureTexture(canvas, repeatX, repeatY, isSRGB = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tileable organic turf/soil micro-detail, bump relief, and roughness variation
 * for the smooth 128x128 vertex-colored battlefield terrain.
 */
export function createTerrainTextures() {
  const size = 256;
  const detailCanvas = document.createElement('canvas');
  detailCanvas.width = size;
  detailCanvas.height = size;
  const dCtx = detailCanvas.getContext('2d');
  const dImg = dCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const nMacro = tileableFbm(u, v, 6, 3, 11);
      const nFine = tileableFbm(u, v, 24, 2, 73);
      const speck = hash2D(x, y, 190);
      const combined = nMacro * 0.55 + nFine * 0.35 + speck * 0.1;

      // Neutral-centered brightness (205..252) so vertex biome colors stay vibrant
      const d = Math.round(206 + combined * 46);
      const warm = Math.round(d + (nMacro - 0.5) * 8);
      const cool = Math.round(d - (nMacro - 0.5) * 6);
      const idx = (y * size + x) * 4;

      dImg.data[idx] = Math.min(255, Math.max(0, warm));
      dImg.data[idx + 1] = Math.min(255, Math.max(0, d));
      dImg.data[idx + 2] = Math.min(255, Math.max(0, cool));
      dImg.data[idx + 3] = 255;

      const b = Math.round(combined * 255);
      bImg.data[idx] = b;
      bImg.data[idx + 1] = b;
      bImg.data[idx + 2] = b;
      bImg.data[idx + 3] = 255;

      // Varied natural roughness (matte soil/turf 0.72..0.98)
      const r = Math.round(184 + (1.0 - combined) * 66);
      rImg.data[idx] = r;
      rImg.data[idx + 1] = r;
      rImg.data[idx + 2] = r;
      rImg.data[idx + 3] = 255;
    }
  }

  dCtx.putImageData(dImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    detailMap: configureTexture(detailCanvas, 20, 20, true),
    bumpMap: configureTexture(bumpCanvas, 20, 20, false),
    roughnessMap: configureTexture(roughCanvas, 16, 16, false),
  };
}

/**
 * Weathered Han Dynasty rammed-earth strata & ashlar stone courses with mortar joints.
 */
export function createMasonryTextures() {
  const size = 256;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mCtx = mapCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Neutral-warm base multiplied by vertex colors
  mCtx.fillStyle = '#ddd6ca';
  mCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;

  for (let row = 0; row < rows; row++) {
    const cols = 4;
    const colW = size / cols;
    const offset = row % 2 === 0 ? 0 : colW * 0.5;
    const ry = row * rowH;

    // Subtle rammed-earth horizontal strata tone
    const strataTone = 212 + Math.round((hash2D(row, 3, 55) - 0.5) * 24);
    mCtx.fillStyle = `rgb(${strataTone}, ${strataTone - 4}, ${strataTone - 10})`;
    mCtx.fillRect(0, ry, size, rowH);

    for (let col = -1; col <= cols; col++) {
      const rx = col * colW + offset;
      const v = hash2D(((col + cols) % cols), row, 89);
      const tone = Math.round(205 + v * 40);
      const bTone = Math.round(165 + v * 65);

      mCtx.fillStyle = `rgb(${tone}, ${tone - 3}, ${tone - 7})`;
      mCtx.fillRect(rx + 2, ry + 2, colW - 4, rowH - 4);

      bCtx.fillStyle = `rgb(${bTone}, ${bTone}, ${bTone})`;
      bCtx.fillRect(rx + 2, ry + 2, colW - 4, rowH - 4);

      // Subtle bevel highlight & shadow inside stone face
      mCtx.fillStyle = 'rgba(255,250,238,0.12)';
      mCtx.fillRect(rx + 2, ry + 2, colW - 4, 3);
      mCtx.fillStyle = 'rgba(30,22,14,0.16)';
      mCtx.fillRect(rx + 2, ry + rowH - 5, colW - 4, 3);
    }

    // Horizontal mortar seam
    mCtx.fillStyle = 'rgba(72, 60, 48, 0.42)';
    mCtx.fillRect(0, ry, size, 3);
    bCtx.fillStyle = '#2d2d2d';
    bCtx.fillRect(0, ry, size, 3);
  }

  // Vertical rain-streak weathering
  for (let i = 0; i < 24; i++) {
    const sx = hash2D(i, 7, 131) * size;
    const sw = 4 + hash2D(i, 9, 131) * 14;
    const sh = 60 + hash2D(i, 12, 131) * 160;
    const grad = mCtx.createLinearGradient(0, 0, 0, sh);
    grad.addColorStop(0, 'rgba(55,44,32,0.16)');
    grad.addColorStop(1, 'rgba(55,44,32,0)');
    mCtx.fillStyle = grad;
    mCtx.fillRect(sx, 0, sw, sh);
  }

  return {
    map: configureTexture(mapCanvas, 2, 1.5, true),
    bumpMap: configureTexture(bumpCanvas, 2, 1.5, false),
  };
}

/**
 * Rich lacquered timber plank grain & seam bump for gates, roofs, shields & bridges.
 */
export function createWoodTextures() {
  const size = 256;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mCtx = mapCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  mCtx.fillStyle = '#dfd4c4';
  mCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#9e9e9e';
  bCtx.fillRect(0, 0, size, size);

  const planks = 6;
  const plankW = size / planks;
  for (let p = 0; p < planks; p++) {
    const px = p * plankW;
    const shade = 206 + Math.round((hash2D(p, 5, 43) - 0.5) * 32);
    mCtx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 18})`;
    mCtx.fillRect(px, 0, plankW - 2, size);

    // Fine wood grain lines
    for (let g = 0; g < 18; g++) {
      const gx = px + 3 + hash2D(p, g, 77) * (plankW - 8);
      const alpha = 0.06 + hash2D(g, p, 91) * 0.1;
      mCtx.fillStyle = g % 2 === 0 ? `rgba(52,32,16,${alpha})` : `rgba(255,242,215,${alpha * 0.7})`;
      mCtx.fillRect(gx, 0, 1.6, size);

      bCtx.fillStyle = g % 2 === 0 ? 'rgba(90,90,90,0.45)' : 'rgba(190,190,190,0.35)';
      bCtx.fillRect(gx, 0, 1.6, size);
    }

    // Plank seam
    mCtx.fillStyle = 'rgba(28,18,10,0.46)';
    mCtx.fillRect(px + plankW - 2, 0, 2, size);
    bCtx.fillStyle = '#242424';
    bCtx.fillRect(px + plankW - 2, 0, 2, size);
  }

  return {
    map: configureTexture(mapCanvas, 1.5, 1.5, true),
    bumpMap: configureTexture(bumpCanvas, 1.5, 1.5, false),
  };
}

/**
 * Subtle hammered lamellar scale / woven tunic micro-bump for soldiers & heroes.
 */
export function createArmorBumpTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 8;
  const rw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : rw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * rw + off;
      const y = r * rh;
      const grad = ctx.createLinearGradient(0, y, 0, y + rh);
      grad.addColorStop(0, '#d0d0d0');
      grad.addColorStop(0.75, '#8c8c8c');
      grad.addColorStop(1, '#363636');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 1, y + 1, rw - 2, rh - 2);
    }
  }

  return configureTexture(canvas, 2, 2, false);
}

/**
 * Soft radial glow sprite for drifting sunlit dust motes & warm embers.
 */
export function createSoftGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 245, 210, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 224, 150, 0.6)');
  grad.addColorStop(1, 'rgba(255, 195, 110, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Diagonal soft alpha shaft for volumetric sunset god-rays.
 */
export function createGodRayTexture() {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const hGrad = ctx.createLinearGradient(0, 0, w, 0);
  hGrad.addColorStop(0, 'rgba(255, 215, 145, 0)');
  hGrad.addColorStop(0.45, 'rgba(255, 224, 158, 0.95)');
  hGrad.addColorStop(0.55, 'rgba(255, 228, 168, 1.0)');
  hGrad.addColorStop(1, 'rgba(255, 215, 145, 0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, w, h);

  // Fade vertically toward ground and upper origin
  ctx.globalCompositeOperation = 'destination-in';
  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, 'rgba(0,0,0,0)');
  vGrad.addColorStop(0.22, 'rgba(0,0,0,0.85)');
  vGrad.addColorStop(0.75, 'rgba(0,0,0,0.45)');
  vGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

import * as THREE from 'three';
import { COLORS, WORLD } from '../data/index.js';
import { mergeColoredParts, createFlutteringFlag } from '../entities/geometry.js';
import {
  createTerrainTextures,
  createWoodTextures,
  createSoftGlowTexture,
  createGodRayTexture,
} from './textures.js';

export function roadCenterX(z) {
  return Math.sin(z * 0.055) * 5.2;
}

export function creekCenterZ(x) {
  return -22.5 + Math.sin(x * 0.075) * 3.2;
}

export function getRoadDistance(x, z) {
  if (z < -42) return Math.abs(x);
  return Math.abs(x - roadCenterX(z));
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getTerrainHeight(x, z) {
  let h = Math.sin(x * 0.065) * Math.cos(z * 0.058) * 0.35;

  const sideDist = Math.abs(x);
  if (sideDist > 34) {
    const t = smoothstep(34, 72, sideDist);
    h += t * t * (7.8 + Math.sin(z * 0.11 + x * 0.05) * 3.0);
  }

  if (z < -48) {
    const t = smoothstep(-48, -76, z);
    h += t * (7.4 + Math.cos(x * 0.09) * 2.4);
  }

  if (z > 50) {
    const t = smoothstep(50, 76, z);
    h += t * (4.4 + Math.sin(x * 0.08) * 1.4);
  }

  const fortPlateau = 1.0 - smoothstep(-32, -24, z);
  h += fortPlateau * 1.25 * (1.0 - smoothstep(26, 48, Math.abs(x)));

  const campDist = Math.hypot(x - WORLD.campPos.x, z - WORLD.campPos.z);
  h += (1.0 - smoothstep(4, 15, campDist)) * 0.65;

  const flagDist = Math.hypot(x - WORLD.flagPos.x, z - WORLD.flagPos.z);
  h += (1.0 - smoothstep(5, 13, flagDist)) * 0.95;

  const rd = getRoadDistance(x, z);
  if (rd < 5.5 && z > -42 && z < 44) {
    const roadFlat = 1.0 - smoothstep(2.0, 5.5, rd);
    const targetH = fortPlateau * 1.25 * (1.0 - smoothstep(26, 48, Math.abs(x)));
    h = h * (1 - roadFlat * 0.68) + targetH * (roadFlat * 0.68);
  }

  const cz = creekCenterZ(x);
  const creekDist = Math.abs(z - cz);
  if (creekDist < 4.6 && Math.abs(x) < 48) {
    const bank = 1.0 - smoothstep(1.6, 4.6, creekDist);
    const bridgeKeep = rd < 4.2 ? 0.18 : 1.0;
    h -= bank * 0.56 * bridgeKeep;
  }

  return h;
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Bakes a warm golden-hour PMREM environment map once at startup for PBR IBL.
 */
export function createWarmSkyEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const domeGeo = new THREE.SphereGeometry(40, 16, 12);
  const pos = domeGeo.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color(0x4676a0);
  const horizon = new THREE.Color(0xf8d2a0);
  const ground = new THREE.Color(0x5b653c);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 40;
    if (y >= 0) tmp.copy(horizon).lerp(zenith, Math.pow(y, 0.52));
    else tmp.copy(horizon).lerp(ground, Math.min(1, -y * 2.4));
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Intense warm sun highlight lobe for realistic armor reflections
  const sunGeo = new THREE.SphereGeometry(7, 12, 8);
  const sunMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 1.2) });
  const sunOrb = new THREE.Mesh(sunGeo, sunMat);
  sunOrb.position.set(-18, 15, -24);
  envScene.add(sunOrb);

  const rt = pmrem.fromScene(envScene, 0.035);
  domeGeo.dispose();
  domeMat.dispose();
  sunGeo.dispose();
  sunMat.dispose();
  pmrem.dispose();
  return rt.texture;
}

function createSkyDome() {
  const geo = new THREE.SphereGeometry(168, 28, 16);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color(0x3a6a94);
  const midSky = new THREE.Color(0x88a4b8);
  const horizon = new THREE.Color(0xf6d3a0);
  const sunsetGlow = new THREE.Color(0xffae5e);
  const ground = new THREE.Color(0xcab289);
  const tmp = new THREE.Color();
  const sunDir = new THREE.Vector3(-56, 46, -124).normalize();
  const vDir = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    vDir.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const y = vDir.y;
    if (y >= 0) {
      if (y < 0.24) {
        tmp.copy(horizon).lerp(midSky, y / 0.24);
      } else {
        tmp.copy(midSky).lerp(zenith, Math.pow((y - 0.24) / 0.76, 0.78));
      }
      const sunDot = Math.max(0, vDir.dot(sunDir));
      tmp.lerp(sunsetGlow, Math.pow(sunDot, 3.6) * 0.65);
    } else {
      tmp.copy(horizon).lerp(ground, Math.min(1, -y * 3));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * 360-degree distant ink-wash misty mountain ring (远山层峦) fading into golden haze.
 */
function createDistantMountains() {
  const segs = 72;
  const ring = new THREE.BufferGeometry();
  const verts = [];
  const cols = [];
  const baseCol = new THREE.Color(0xcfb58e);
  const midCol = new THREE.Color(0x6d7f84);
  const peakCol = new THREE.Color(0x88999e);
  const tmp = new THREE.Color();

  const innerR = 112;
  const outerR = 148;
  const peaks = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const h1 = Math.max(0, Math.sin(a * 5 + 0.4)) * 18;
    const h2 = Math.max(0, Math.cos(a * 11 - 1.2)) * 11;
    const h3 = Math.max(0, Math.sin(a * 17 + 2.1)) * 6;
    // Higher dramatic peaks framing the northern Hulao Pass horizon
    const northBoost = Math.sin(a) < 0 ? 1.38 : 0.78;
    peaks.push(8 + (h1 + h2 + h3) * northBoost);
  }

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const p0x = Math.cos(a0) * innerR;
    const p0z = Math.sin(a0) * innerR;
    const p1x = Math.cos(a1) * innerR;
    const p1z = Math.sin(a1) * innerR;

    const r0 = (outerR + innerR) * 0.5 + Math.sin(a0 * 7) * 8;
    const r1 = (outerR + innerR) * 0.5 + Math.sin(a1 * 7) * 8;
    const t0x = Math.cos(a0) * r0;
    const t0z = Math.sin(a0) * r0;
    const t1x = Math.cos(a1) * r1;
    const t1z = Math.sin(a1) * r1;

    const h0 = peaks[i];
    const h1 = peaks[i + 1];

    // Two triangles per mountain face
    verts.push(p0x, -2, p0z, p1x, -2, p1z, t0x, h0, t0z);
    verts.push(p1x, -2, p1z, t1x, h1, t1z, t0x, h0, t0z);

    const cTop0 = tmp.copy(midCol).lerp(peakCol, Math.min(1, h0 / 34)).clone();
    const cTop1 = tmp.copy(midCol).lerp(peakCol, Math.min(1, h1 / 34)).clone();

    cols.push(
      baseCol.r, baseCol.g, baseCol.b,
      baseCol.r, baseCol.g, baseCol.b,
      cTop0.r, cTop0.g, cTop0.b,
      baseCol.r, baseCol.g, baseCol.b,
      cTop1.r, cTop1.g, cTop1.b,
      cTop0.r, cTop0.g, cTop0.b,
    );
  }

  ring.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  ring.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  ring.computeVertexNormals();

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    fog: false,
  });
  return new THREE.Mesh(ring, mat);
}

/**
 * Smooth 128x128 PBR terrain with procedural turf/soil detail, bump, roughness, and biome coloring.
 */
function createTerrainMesh() {
  const size = WORLD.terrainSize;
  const segs = 128;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();

  const norm = geo.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);

  const grassA = new THREE.Color(0x6c8d45);
  const grassB = new THREE.Color(0x4b6a32);
  const grassSun = new THREE.Color(0x8aa353);
  const clover = new THREE.Color(0x5b7c3c);
  const dirt = new THREE.Color(0xc7a36c);
  const dirtRut = new THREE.Color(0x916e42);
  const wetBank = new THREE.Color(0x7c6748);
  const bankSand = new THREE.Color(0xbea270);
  const rock = new THREE.Color(0x8a7f6b);
  const moss = new THREE.Color(0x5e6c42);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const cx = pos.getX(i);
    const cy = pos.getY(i);
    const cz = pos.getZ(i);
    const ny = norm.getY(i);

    const rd = getRoadDistance(cx, cz);
    const creekDist = Math.abs(cz - creekCenterZ(cx));
    const fortYard = Math.abs(cx) < 25 && cz < -29 && cz > -54;
    const flagYard = Math.hypot(cx - WORLD.flagPos.x, cz - WORLD.flagPos.z) < 9.2;
    const campYard = Math.hypot(cx - WORLD.campPos.x, cz - WORLD.campPos.z) < 10.5;
    const noise = Math.sin(cx * 0.23 + cz * 0.17) * 0.5 + 0.5;
    const fine = Math.sin(cx * 0.61 - cz * 0.49) * 0.5 + 0.5;

    if (creekDist < 4.2 && Math.abs(cx) < 48 && rd >= 3.8) {
      if (creekDist < 2.2) tmp.copy(wetBank).lerp(bankSand, creekDist / 2.2);
      else tmp.copy(bankSand).lerp(grassA, (creekDist - 2.2) / 2.0);
    } else if (rd < 3.6 && cz > -44 && cz < 45) {
      const rut = Math.abs(rd - 1.55) < 0.52 ? 0.42 : 0.0;
      tmp.copy(dirt).lerp(dirtRut, noise * 0.28 + rut);
    } else if (rd < 6.0 && cz > -44 && cz < 45) {
      const t = (rd - 3.6) / 2.4;
      tmp.copy(dirtRut).lerp(grassSun, t * t * (3 - 2 * t));
    } else if (fortYard || flagYard || campYard) {
      tmp.copy(dirtRut).lerp(bankSand, 0.36 + noise * 0.26);
    } else if (ny < 0.87 || cy > 4.9) {
      tmp.copy(rock).lerp(moss, Math.max(0, Math.min(1, (ny - 0.68) * 2.2)));
    } else {
      tmp.copy(grassA).lerp(grassB, noise * 0.68);
      if (fine > 0.58) tmp.lerp(grassSun, 0.4);
      if (noise < 0.32) tmp.lerp(clover, 0.42);
      if (cy > 2.2) tmp.lerp(grassSun, Math.min(0.35, (cy - 2.2) * 0.12));
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const tex = createTerrainTextures();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: tex.detailMap,
    bumpMap: tex.bumpMap,
    bumpScale: 0.34,
    roughnessMap: tex.roughnessMap,
    roughness: 0.96,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

/**
 * Custom GLSL stylized creek water shader with dual-scrolling ripples,
 * turquoise-to-amber shallows, shoreline foam bands, and golden sunset specular glint.
 */
function createCreekWater() {
  const segX = 64;
  const segZ = 8;
  const geo = new THREE.PlaneGeometry(96, 6.8, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const localZ = pos.getZ(i);
    pos.setZ(i, creekCenterZ(x) + localZ);
    pos.setY(i, -0.04);
  }
  geo.computeVertexNormals();

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-56, 46, -124).normalize() },
    uDeepColor: { value: new THREE.Color(0x216b80) },
    uShallowColor: { value: new THREE.Color(0x69b8be) },
    uFoamColor: { value: new THREE.Color(0xf6ecd2) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.y += sin(p.x * 0.55 + uTime * 2.2) * 0.03 + cos(p.z * 0.9 - uTime * 1.8) * 0.02;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFoamColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float wave(vec2 p, float t) {
        return sin(p.x * 1.9 + t * 2.1 + sin(p.y * 1.5 - t * 1.2)) * 0.5 + 0.5;
      }

      void main() {
        float edge = abs(vUv.y - 0.5) * 2.0;
        float w1 = wave(vWorldPos.xz * 0.55, uTime);
        float w2 = wave(vWorldPos.xz * 1.15 + vec2(3.1, 1.7), -uTime * 1.3);
        float ripple = w1 * 0.6 + w2 * 0.4;

        vec3 base = mix(uDeepColor, uShallowColor, smoothstep(0.15, 0.85, edge) * 0.65 + ripple * 0.35);

        // Animated delicate white foam along shallow banks
        float foamEdge = smoothstep(0.76, 0.96, edge + sin(vWorldPos.x * 1.4 + uTime * 2.4) * 0.08);
        base = mix(base, uFoamColor, foamEdge * 0.72);

        // Golden sunset specular sun-glint
        vec3 n = normalize(vec3((w1 - 0.5) * 0.25, 1.0, (w2 - 0.5) * 0.25));
        vec3 v = normalize(cameraPosition - vWorldPos);
        vec3 h = normalize(uSunDir + v);
        float spec = pow(max(dot(n, h), 0.0), 42.0);
        base += vec3(1.5, 1.15, 0.62) * spec * 0.85;

        float alpha = (1.0 - smoothstep(0.88, 1.0, edge)) * 0.84;
        gl_FragColor = vec4(base, alpha);
      }
    `,
  });

  return { mesh: new THREE.Mesh(geo, mat), uniforms };
}

function attachWindSway(mat, cacheKey, amp, freq, heightFactor = 1.0) {
  const windUniforms = { uWindTime: { value: 0 } };
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.vertexShader = `uniform float uWindTime;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float swayW = clamp(position.y * ${heightFactor.toFixed(3)}, 0.0, 1.0);
      vec4 instOrigin = vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        instOrigin = instanceMatrix * instOrigin;
      #endif
      float gust = sin(uWindTime * ${freq.toFixed(2)} + instOrigin.x * 0.24 + instOrigin.z * 0.19);
      transformed.x += gust * ${amp.toFixed(3)} * swayW;
      transformed.z += cos(uWindTime * ${(freq * 0.72).toFixed(2)} + instOrigin.z * 0.22) * ${(amp * 0.55).toFixed(3)} * swayW;
      `,
    );
  };
  return windUniforms;
}

function createGrassTuftGeometry() {
  return mergeColoredParts([
    { geo: new THREE.ConeGeometry(0.18, 0.96, 4), color: 0x527536, pos: [-0.22, 0.44, 0.08], rot: [0.18, 0.2, 0.28] },
    { geo: new THREE.ConeGeometry(0.16, 1.12, 4), color: 0x8ea952, pos: [0.02, 0.52, -0.06], rot: [-0.14, 0.6, -0.1] },
    { geo: new THREE.ConeGeometry(0.15, 0.88, 4), color: 0x6f9246, pos: [0.24, 0.4, 0.12], rot: [0.22, 1.1, -0.26] },
    { geo: new THREE.ConeGeometry(0.13, 0.78, 4), color: 0x7b9b49, pos: [-0.06, 0.36, -0.24], rot: [-0.26, 0.9, 0.16] },
  ]);
}

function createCloudGeometry() {
  return mergeColoredParts([
    { geo: new THREE.IcosahedronGeometry(3.4, 1), color: 0xfff5e4, pos: [0, 0.2, 0], scale: [1.55, 0.56, 1.0], keepNormals: true },
    { geo: new THREE.IcosahedronGeometry(2.8, 1), color: 0xffdcb0, pos: [-3.6, -0.45, 0.5], scale: [1.25, 0.5, 0.9], keepNormals: true },
    { geo: new THREE.IcosahedronGeometry(2.9, 1), color: 0xffd8a8, pos: [3.4, -0.5, -0.4], scale: [1.32, 0.5, 0.95], keepNormals: true },
    { geo: new THREE.IcosahedronGeometry(2.3, 1), color: 0xffffff, pos: [0.6, 1.05, 0.4], scale: [1.15, 0.55, 0.88], keepNormals: true },
  ]);
}

function createTreeGeometry() {
  return mergeColoredParts([
    { geo: new THREE.CylinderGeometry(0.22, 0.38, 1.9, 6), color: COLORS.wood, pos: [0, 0.95, 0], keepNormals: true },
    { geo: new THREE.ConeGeometry(1.9, 2.75, 7), color: COLORS.pineC, pos: [0, 2.55, 0] },
    { geo: new THREE.ConeGeometry(1.52, 2.45, 7), color: COLORS.pineA, pos: [0.1, 3.95, -0.05], rot: [0.04, 0.5, -0.03] },
    { geo: new THREE.ConeGeometry(1.1, 2.0, 6), color: COLORS.pineB, pos: [-0.08, 5.15, 0.06], rot: [-0.03, 1.1, 0.04] },
    { geo: new THREE.ConeGeometry(0.65, 1.35, 6), color: 0x5c844a, pos: [0, 6.0, 0], rot: [0, 0.2, 0] },
  ]);
}

function createBarricadeGeometry() {
  return mergeColoredParts([
    { geo: new THREE.BoxGeometry(3.2, 0.24, 0.24), color: COLORS.wood, pos: [0, 0.65, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 5), color: COLORS.woodLight, pos: [-1.15, 0.78, 0.18], rot: [0.58, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 5), color: COLORS.woodLight, pos: [-1.15, 0.78, -0.18], rot: [-0.58, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 5), color: COLORS.woodLight, pos: [0, 0.78, 0.18], rot: [0.58, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 5), color: COLORS.woodLight, pos: [0, 0.78, -0.18], rot: [-0.58, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 5), color: COLORS.woodLight, pos: [1.15, 0.78, 0.18], rot: [0.58, 0, 0] },
    { geo: new THREE.ConeGeometry(0.11, 2.2, 5), color: COLORS.woodLight, pos: [1.15, 0.78, -0.18], rot: [-0.58, 0, 0] },
  ]);
}

function createTentParts(x, z, rotY, roofHex, trimHex) {
  const y = getTerrainHeight(x, z);
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const tx = (lx, lz) => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
  const [bx, bz] = tx(0, 0);
  const [dx, dz] = tx(0, 2.1);
  return [
    { geo: new THREE.BoxGeometry(5.6, 2.1, 4.2), color: 0xe2d6ba, pos: [bx, y + 1.0, bz], rot: [0, rotY, 0] },
    { geo: new THREE.ConeGeometry(4.35, 2.35, 4), color: roofHex, pos: [bx, y + 3.1, bz], rot: [0, rotY + Math.PI / 4, 0], scale: [1.08, 1, 0.88] },
    { geo: new THREE.BoxGeometry(5.9, 0.25, 4.5), color: trimHex, pos: [bx, y + 2.02, bz], rot: [0, rotY, 0] },
    { geo: new THREE.BoxGeometry(1.4, 1.6, 0.22), color: 0x2c2420, pos: [dx, y + 0.8, dz], rot: [0, rotY, 0] },
  ];
}

function createBrazierParts(x, z, yBase) {
  return [
    { geo: new THREE.CylinderGeometry(0.55, 0.42, 0.24, 6), color: COLORS.stone, pos: [x, yBase + 0.12, z] },
    { geo: new THREE.CylinderGeometry(0.14, 0.18, 1.15, 5), color: 0x2c2725, pos: [x, yBase + 0.72, z] },
    { geo: new THREE.CylinderGeometry(0.62, 0.34, 0.42, 6), color: 0x2a2320, pos: [x, yBase + 1.38, z] },
    { geo: new THREE.CylinderGeometry(0.46, 0.46, 0.12, 6), color: 0x6e2315, pos: [x, yBase + 1.54, z] },
  ];
}

export function createEnvironment(scene, flagsOut) {
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  scene.fog = new THREE.FogExp2(0xe0c7a0, 0.0062);
  envGroup.add(createSkyDome());
  envGroup.add(createDistantMountains());

  // HDR glowing sunset sun disc + halo (blooms crisply under UnrealBloomPass)
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(7.8, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 1.1), fog: false, depthWrite: false, toneMapped: false }),
  );
  sunDisc.position.set(-56, 46, -124);
  sunDisc.lookAt(0, 0, 0);
  envGroup.add(sunDisc);

  const sunHalo = new THREE.Mesh(
    new THREE.CircleGeometry(18.0, 24),
    new THREE.MeshBasicMaterial({ color: 0xffc67a, transparent: true, opacity: 0.22, fog: false, depthWrite: false }),
  );
  sunHalo.position.set(-56.5, 46, -125);
  sunHalo.lookAt(0, 0, 0);
  envGroup.add(sunHalo);

  // Volumetric golden sunset god-rays slanting across the valley
  const godRays = new THREE.Group();
  const rayTex = createGodRayTexture();
  const rayMat = new THREE.MeshBasicMaterial({
    map: rayTex,
    color: 0xffd28a,
    transparent: true,
    opacity: 0.13,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  [
    { x: -32, y: 20, z: -50, w: 18, h: 68, rz: -0.58 },
    { x: -10, y: 22, z: -38, w: 22, h: 74, rz: -0.54 },
    { x: 14, y: 24, z: -48, w: 16, h: 64, rz: -0.6 },
    { x: -24, y: 18, z: -12, w: 14, h: 58, rz: -0.55 },
  ].forEach((r) => {
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), rayMat);
    shaft.position.set(r.x, r.y, r.z);
    shaft.rotation.set(0.18, 0.24, r.rz);
    godRays.add(shaft);
  });
  envGroup.add(godRays);

  // Golden-hour 3-point stylized lighting
  const hemi = new THREE.HemisphereLight(0xffe9c2, 0x52623a, 0.88);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffeed0, 1.85);
  sun.position.set(42, 68, 34);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -54;
  sun.shadow.camera.right = 54;
  sun.shadow.camera.top = 54;
  sun.shadow.camera.bottom = -54;
  sun.shadow.camera.near = 15;
  sun.shadow.camera.far = 175;
  sun.shadow.bias = -0.0007;
  sun.shadow.normalBias = 0.032;
  sun.shadow.radius = 2.6;
  scene.add(sun);

  const rimLight = new THREE.DirectionalLight(0xffaa54, 0.78);
  rimLight.position.set(-48, 30, -58);
  rimLight.castShadow = false;
  scene.add(rimLight);

  // Smooth 128x128 PBR Terrain (1 draw call)
  const terrainMesh = createTerrainMesh();
  envGroup.add(terrainMesh);

  // Custom Shader Creek Water (1 draw call)
  const creek = createCreekWater();
  envGroup.add(creek.mesh);

  // Horizon golden-hour clouds (14 clusters framing fortress horizon)
  const rng = seededRandom(19002);
  const cloudData = [];
  const cloudCount = 14;
  for (let i = 0; i < cloudCount; i++) {
    cloudData.push({
      x: (rng() - 0.5) * 195,
      y: 22 + rng() * 14,
      z: -95 + rng() * 125,
      s: 0.78 + rng() * 0.82,
      speed: 0.85 + rng() * 1.25,
    });
  }
  const cloudMesh = new THREE.InstancedMesh(
    createCloudGeometry(),
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.84, fog: false }),
    cloudCount,
  );
  cloudMesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  cloudData.forEach((c, i) => {
    dummy.position.set(c.x, c.y, c.z);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.set(c.s, c.s, c.s);
    dummy.updateMatrix();
    cloudMesh.setMatrixAt(i, dummy.matrix);
    cloudMesh.setColorAt(i, tint.setRGB(1, 0.98, 0.94));
  });
  cloudMesh.instanceMatrix.needsUpdate = true;
  if (cloudMesh.instanceColor) cloudMesh.instanceColor.needsUpdate = true;
  envGroup.add(cloudMesh);

  // Ambient drifting sunlit dust motes / ash embers (95 points)
  const moteCount = 95;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSpeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (rng() - 0.5) * 90;
    motePositions[i * 3 + 1] = 1.4 + rng() * 16;
    motePositions[i * 3 + 2] = -46 + rng() * 88;
    moteSpeeds[i] = 0.6 + rng() * 1.1;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: createSoftGlowTexture(),
    color: 0xffe4a6,
    size: 0.95,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  envGroup.add(dustMotes);

  // GPU Wind-swaying grass tufts & golden meadow wildflowers (520 clusters, 1 draw call)
  const grassGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
  });
  const grassWind = attachWindSway(grassMat, 'tk-grass-wind-v1', 0.24, 2.3, 1.0);
  const grassMax = 520;
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassMax);
  grassMesh.castShadow = false;
  grassMesh.receiveShadow = true;
  let placedGrass = 0;
  for (let attempt = 0; attempt < 1600 && placedGrass < grassMax; attempt++) {
    const x = (rng() - 0.5) * 108;
    const z = (rng() - 0.5) * 108;
    if (getRoadDistance(x, z) < 4.5) continue;
    if (Math.abs(z - creekCenterZ(x)) < 3.9) continue;
    if (Math.abs(x) < 25 && z < -28 && z > -54) continue;
    if (Math.hypot(x - WORLD.flagPos.x, z - WORLD.flagPos.z) < 9.5) continue;
    if (Math.hypot(x - WORLD.campPos.x, z - WORLD.campPos.z) < 10.5) continue;
    const s = 0.72 + rng() * 0.72;
    dummy.position.set(x, getTerrainHeight(x, z) - 0.08, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.85 + rng() * 0.4), s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(placedGrass, dummy.matrix);
    if (rng() < 0.24) tint.setHex(0xf2d98d);
    else tint.setRGB(0.9 + rng() * 0.18, 0.96 + rng() * 0.14, 0.86 + rng() * 0.14);
    grassMesh.setColorAt(placedGrass, tint);
    placedGrass++;
  }
  grassMesh.count = placedGrass;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  envGroup.add(grassMesh);

  // Sculpted cypress/pine trees with GPU crown wind sway (84 instances)
  const treeGeo = createTreeGeometry();
  const treeMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.02,
  });
  const treeWind = attachWindSway(treeMat, 'tk-tree-wind-v1', 0.16, 1.35, 0.18);
  const treePositions = [];
  for (let attempt = 0; attempt < 520 && treePositions.length < 84; attempt++) {
    const x = (rng() - 0.5) * 144;
    const z = (rng() - 0.5) * 144;
    const rd = getRoadDistance(x, z);
    const inFort = Math.abs(x) < 28 && z < -25 && z > -55;
    const inFlag = Math.hypot(x - WORLD.flagPos.x, z - WORLD.flagPos.z) < 12;
    const inCamp = Math.hypot(x - WORLD.campPos.x, z - WORLD.campPos.z) < 14;
    const inCenterLane = Math.abs(x) < 28 && z > -24 && z < 34;
    if (rd < 9 || inFort || inFlag || inCamp || inCenterLane || Math.abs(z - creekCenterZ(x)) < 3.6) continue;
    let tooClose = false;
    for (let j = 0; j < treePositions.length; j++) {
      if (Math.hypot(x - treePositions[j].x, z - treePositions[j].z) < 4.5) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    treePositions.push({ x, z, s: 0.78 + rng() * 0.62, r: rng() * Math.PI * 2 });
  }
  const outerTreeCount = treePositions.length;
  // Extra 44 midfield ambush trees shown only in 'forest' battle terrain (0 extra draw calls!)
  for (let attempt = 0; attempt < 300 && treePositions.length < outerTreeCount + 44; attempt++) {
    const x = (rng() - 0.5) * 62;
    const z = -26 + rng() * 50;
    if (Math.abs(x) < 6.5 && z > 10) continue; // Keep starting camp clear
    if (Math.hypot(x - WORLD.drumPos.x, z - WORLD.drumPos.z) < 7) continue;
    if (Math.hypot(x, z + 30) < 7) continue; // Keep northern field flag clear
    if (Math.abs(z - creekCenterZ(x)) < 3.6) continue;
    treePositions.push({ x, z, s: 0.9 + rng() * 0.65, r: rng() * Math.PI * 2 });
  }
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, treePositions.length);
  trees.castShadow = true;
  trees.receiveShadow = true;
  treePositions.forEach((p, idx) => {
    dummy.position.set(p.x, getTerrainHeight(p.x, p.z) - 0.1, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.set(p.s, p.s * (0.9 + rng() * 0.3), p.s);
    dummy.updateMatrix();
    trees.setMatrixAt(idx, dummy.matrix);
    const pick = rng();
    if (pick < 0.24) tint.setRGB(1.18, 0.96, 0.7);
    else if (pick < 0.56) tint.setRGB(0.9, 1.05, 0.92);
    else tint.setRGB(0.84, 0.95, 0.86);
    trees.setColorAt(idx, tint);
  });
  trees.count = outerTreeCount;
  trees.instanceMatrix.needsUpdate = true;
  if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
  envGroup.add(trees);

  // Rocks (1 draw call)
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x8f8878,
    roughness: 0.92,
    metalness: 0.04,
  });
  const rockCount = 40;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  let placedRocks = 0;
  for (let attempt = 0; attempt < 280 && placedRocks < rockCount; attempt++) {
    const x = (rng() - 0.5) * 128;
    const z = (rng() - 0.5) * 128;
    if (getRoadDistance(x, z) < 6.5) continue;
    if (Math.abs(x) < 23 && z < -27 && z > -50) continue;
    if (Math.hypot(x - WORLD.flagPos.x, z - WORLD.flagPos.z) < 9.5) continue;
    if (Math.hypot(x - WORLD.campPos.x, z - WORLD.campPos.z) < 11) continue;
    if (Math.abs(x) < 18 && z > -18 && z < 28) continue;
    const sx = 0.75 + rng() * 1.45;
    const sy = 0.45 + rng() * 0.85;
    const sz = 0.75 + rng() * 1.35;
    dummy.position.set(x, getTerrainHeight(x, z) + sy * 0.35 - 0.2, z);
    dummy.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(placedRocks, dummy.matrix);
    const tone = 0.84 + rng() * 0.28;
    tint.setRGB(tone, tone * 0.98, tone * 0.94);
    rocks.setColorAt(placedRocks, tint);
    placedRocks++;
  }
  rocks.count = placedRocks;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  envGroup.add(rocks);

  // Wooden barricades / 拒马 with wood grain bump
  const woodTex = createWoodTextures();
  const barGeo = createBarricadeGeometry();
  const barMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.8,
    metalness: 0.08,
  });
  const barLayout = [
    { x: -16, z: -4, r: 0.22 },
    { x: -12.6, z: -5, r: 0.2 },
    { x: 11.5, z: -13.5, r: -0.18 },
    { x: 15, z: -14.2, r: -0.12 },
    { x: 18.4, z: -15, r: -0.05 },
    { x: -10.5, z: -20, r: 0.1 },
    { x: -14, z: -21, r: 0.25 },
    { x: 9.2, z: -25, r: -0.2 },
    { x: 13.0, z: -25.8, r: -0.15 },
    { x: -20, z: -28, r: 0.65 },
    { x: -17, z: 10, r: 0.18 },
    { x: 16.5, z: 8, r: -0.25 },
    { x: 20, z: 6.5, r: -0.35 },
    { x: -8.5, z: 36, r: 0.15 },
    { x: 8.5, z: 36, r: -0.15 },
  ];
  const barricades = new THREE.InstancedMesh(barGeo, barMat, barLayout.length);
  barricades.castShadow = true;
  barricades.receiveShadow = true;
  barLayout.forEach((b, i) => {
    dummy.position.set(b.x, getTerrainHeight(b.x, b.z) - 0.08, b.z);
    dummy.rotation.set(0, b.r, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    barricades.setMatrixAt(i, dummy.matrix);
    barricades.setColorAt(i, tint.setRGB(1, 1, 1));
  });
  barricades.instanceMatrix.needsUpdate = true;
  if (barricades.instanceColor) barricades.instanceColor.needsUpdate = true;
  envGroup.add(barricades);

  // Liu Bei's Southern Camp + Creek Wooden Ford Bridge + Camp Braziers
  const campParts = [
    ...createTentParts(-7.5, 45.5, 0.22, COLORS.allyJade, COLORS.allyGold),
    ...createTentParts(7.8, 45.2, -0.2, COLORS.allyJade, COLORS.allyGold),
  ];

  const bridgeZ = creekCenterZ(-4.5);
  const bridgeX = roadCenterX(bridgeZ);
  const bridgeY = getTerrainHeight(bridgeX, bridgeZ) + 0.08;
  for (let i = -3; i <= 3; i++) {
    const pz = bridgeZ + i * 0.95;
    campParts.push({
      geo: new THREE.BoxGeometry(7.8, 0.22, 0.72),
      color: i % 2 === 0 ? COLORS.woodLight : 0x7a5434,
      pos: [roadCenterX(pz), bridgeY, pz],
    });
  }
  [-3.95, 3.95].forEach((side) => {
    [-2.8, 0, 2.8].forEach((dz) => {
      const pz = bridgeZ + dz;
      const px = roadCenterX(pz) + side;
      campParts.push({ geo: new THREE.CylinderGeometry(0.14, 0.16, 1.32, 6), color: COLORS.wood, pos: [px, bridgeY + 0.52, pz] });
      campParts.push({ geo: new THREE.SphereGeometry(0.16, 6, 5), color: COLORS.allyGold, pos: [px, bridgeY + 1.24, pz] });
    });
  });

  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const fx = -13 + (i < 0 ? i : 20 + i) * 1.4;
    const fz = 42.5;
    const fy = getTerrainHeight(fx, fz);
    campParts.push({ geo: new THREE.CylinderGeometry(0.18, 0.24, 2.5, 6), color: COLORS.wood, pos: [fx, fy + 1.2, fz] });
    campParts.push({ geo: new THREE.ConeGeometry(0.22, 0.55, 6), color: COLORS.woodLight, pos: [fx, fy + 2.7, fz] });
  }

  [
    { x: -4.2, z: 39.2, char: '刘' },
    { x: 4.2, z: 39.2, char: '汉' },
  ].forEach((p) => {
    const py = getTerrainHeight(p.x, p.z);
    campParts.push({ geo: new THREE.CylinderGeometry(0.12, 0.16, 7.6, 6), color: COLORS.wood, pos: [p.x, py + 3.8, p.z] });
    campParts.push({ geo: new THREE.SphereGeometry(0.26, 7, 5), color: COLORS.allyGold, pos: [p.x, py + 7.7, p.z] });
    const flag = createFlutteringFlag(p.char, '#1b7a57', '#e2b659', 2.4, 3.0);
    flag.mesh.position.set(p.x, py + 6.0, p.z);
    envGroup.add(flag.mesh);
    flagsOut.push(flag);
  });

  const campFlamePositions = [];
  [
    { x: -5.5, z: 38.5 },
    { x: 5.5, z: 38.5 },
  ].forEach((b) => {
    const by = getTerrainHeight(b.x, b.z);
    campParts.push(...createBrazierParts(b.x, b.z, by));
    campFlamePositions.push({ x: b.x, y: by + 1.94, z: b.z });
  });

  const campMesh = new THREE.Mesh(
    mergeColoredParts(campParts),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.12,
      roughness: 0.78,
      metalness: 0.1,
    }),
  );
  campMesh.castShadow = true;
  campMesh.receiveShadow = true;
  envGroup.add(campMesh);

  return {
    group: envGroup,
    sun,
    rimLight,
    hemi,
    grassMesh,
    cloudMesh,
    godRays,
    dustMotes,
    campFlamePositions,
    applyBattleTerrain(targetScene, battleType = 'siege') {
      if (battleType === 'forest') {
        targetScene.background.setHex(0xb8cbb8);
        targetScene.fog.color.setHex(0x8fa88b);
        targetScene.fog.density = 0.0086;
        terrainMesh.material.color.setHex(0xc8dec2);
        grassMesh.visible = true;
        creek.mesh.visible = true;
        creek.mesh.scale.set(1, 1, 1);
        creek.uniforms.uDeepColor.value.setHex(0x1f5a5c);
        creek.uniforms.uShallowColor.value.setHex(0x4b938c);
        trees.count = treePositions.length;
        godRays.visible = true;
        moteMat.color.setHex(0xc2f2b8);
        sun.color.setHex(0xe8f5dc);
        sun.intensity = 1.55;
      } else if (battleType === 'ford') {
        targetScene.background.setHex(0xcde0e0);
        targetScene.fog.color.setHex(0xc2d6d4);
        targetScene.fog.density = 0.0064;
        terrainMesh.material.color.setHex(0xd8e8dc);
        grassMesh.visible = true;
        creek.mesh.visible = true;
        creek.mesh.scale.set(1.15, 1, 2.75);
        creek.uniforms.uDeepColor.value.setHex(0x1a6885);
        creek.uniforms.uShallowColor.value.setHex(0x66c4c8);
        trees.count = outerTreeCount;
        godRays.visible = true;
        moteMat.color.setHex(0xdcf6ff);
        sun.color.setHex(0xf2f7ff);
        sun.intensity = 1.85;
      } else if (battleType === 'desert') {
        targetScene.background.setHex(0xe5c38e);
        targetScene.fog.color.setHex(0xd8ae72);
        targetScene.fog.density = 0.0082;
        terrainMesh.material.color.setHex(0xffd28f);
        grassMesh.visible = false;
        creek.mesh.visible = false;
        trees.count = Math.min(20, outerTreeCount);
        godRays.visible = true;
        moteMat.color.setHex(0xffcc73);
        sun.color.setHex(0xffe0ad);
        sun.intensity = 2.05;
      } else {
        // 'siege' or 'plain' — warm golden hour classic meadow
        targetScene.background.setHex(0xdfd0b2);
        targetScene.fog.color.setHex(0xe0c7a0);
        targetScene.fog.density = 0.0062;
        terrainMesh.material.color.setHex(0xffffff);
        grassMesh.visible = true;
        creek.mesh.visible = battleType === 'siege';
        creek.mesh.scale.set(1, 1, 1);
        creek.uniforms.uDeepColor.value.setHex(0x216b80);
        creek.uniforms.uShallowColor.value.setHex(0x69b8be);
        trees.count = outerTreeCount;
        godRays.visible = true;
        moteMat.color.setHex(0xffe4a6);
        sun.color.setHex(0xffeed0);
        sun.intensity = 1.85;
      }
      trees.instanceMatrix.needsUpdate = true;
    },
    update(dt, time) {
      // GPU shader time updates (zero CPU vertex loop!)
      creek.uniforms.uTime.value = time;
      grassWind.uWindTime.value = time;
      treeWind.uWindTime.value = time;

      // Drift horizon clouds gently eastward
      for (let i = 0; i < cloudCount; i++) {
        const c = cloudData[i];
        c.x += c.speed * dt;
        if (c.x > 100) c.x = -100;
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, i * 0.9, 0);
        dummy.scale.set(c.s, c.s, c.s);
        dummy.updateMatrix();
        cloudMesh.setMatrixAt(i, dummy.matrix);
      }
      cloudMesh.instanceMatrix.needsUpdate = true;

      // Gently drift ambient sunlit dust motes
      const mPos = moteGeo.getAttribute('position');
      const arr = mPos.array;
      for (let i = 0; i < moteCount; i++) {
        const idx = i * 3;
        arr[idx] += moteSpeeds[i] * dt * 0.8;
        arr[idx + 1] += Math.sin(time * 0.9 + i) * dt * 0.18;
        if (arr[idx] > 45) arr[idx] = -45;
      }
      mPos.needsUpdate = true;
    },
  };
}

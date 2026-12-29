import * as THREE from "./three.module.min.js";
import { DayNightController } from "./garden/day_night.js?v=2";
import { createGlobeAndSpiralRig, yearToSpiralPosition, SPIRAL_DEFAULTS } from "./garden/globe_spiral.js?v=3";
import { GardenTourController } from "./garden/tour.js?v=2";
import { GardenSoundscape } from "./garden/soundscape.js?v=2";

const DATA_URL = "./garden-data.json";
const TAU = Math.PI * 2;
const GOLDEN_ANGLE = 2.399963229728653;

const LAW_COLOR = "#38bdf8";
const LAW_ACCENT = "#c4b5fd";
const FRACTURE_COLOR = "#ff2e63";
const OPENING_COLOR = "#efff00";

const SHARED_DAY_UNIFORM = { value: 0.0 };

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function damp(a, b, lambda, dt) {
  return lerp(a, b, 1 - Math.exp(-lambda * dt));
}

function safeUrl(u) {
  if (!u || typeof u !== "string") return "";
  try {
    const parsed = new URL(u, window.location.href);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

/* -------------------------------------------------------------------------- */
/*  GLSL Shaders: Liquid Iridescent Glass, Filament Edges, Bokeh & Bloom      */
/* -------------------------------------------------------------------------- */

const PETAL_VERT = /* glsl */ `
  attribute vec3 aPetalMeta; // x = azimuth, y = tierPhase (0..1), z = bloomWeight (0..1)
  uniform float uTime;
  uniform float uBloom;
  uniform float uHighlight;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vMeta;

  vec3 rotAroundAxis(vec3 v, vec3 axis, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
  }

  void main() {
    vUv = uv;
    vMeta = aPetalMeta;

    float az = aPetalMeta.x;
    float phase = aPetalMeta.y;
    float weight = aPetalMeta.z;

    vec3 tanAxis = vec3(-sin(az), 0.0, cos(az));
    float breathe = sin(uTime * 1.15 + az * 1.7 + phase * 3.14159) * 0.042 * (0.4 + 0.6 * uv.y);
    float openAngle = -(uBloom * 0.44 + uHighlight * 0.1 + breathe) * weight * smoothstep(0.0, 0.35, uv.y);

    vec3 p = rotAroundAxis(position, tanAxis, openAngle);
    vec3 n = normalize(rotAroundAxis(normal, tanAxis, openAngle));

    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PETAL_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uAccent;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uHighlight;
  uniform float uIridescence;
  uniform float uDayFactor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vMeta;

  vec3 spectral(float t) {
    return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.00, 0.28, 0.62)));
  }

  void main() {
    if (uOpacity < 0.005) discard;

    vec3 N = normalize(vWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

    float fresnel = pow(1.0 - ndotv, 1.95);
    float sharpRim = pow(1.0 - ndotv, 5.2);

    float ux = abs(vUv.x * 2.0 - 1.0);
    float edgeMask = smoothstep(0.76, 1.0, ux) * 0.85 + smoothstep(0.86, 1.0, vUv.y) * 0.9;
    float midrib = exp(-ux * 22.0) * (1.0 - vUv.y * 0.42);

    float fan = (vUv.x - 0.5) * (16.0 + vUv.y * 12.0) - sin(vUv.y * 3.14159) * (vUv.x - 0.5) * 3.6;
    float veins = pow(max(0.0, 1.0 - abs(sin(fan * 3.14159))), 7.0) * (0.35 + 0.45 * (1.0 - vUv.y));

    float coreGlow = exp(-vUv.y * 2.9) * (0.65 + 0.35 * (1.0 - ux));

    // Studio rim specular highlights for wet blown-glass sheen
    vec3 L1 = normalize(vec3(0.55, 0.88, 0.48));
    vec3 L2 = normalize(vec3(-0.72, -0.25, 0.64));
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 54.0);
    float spec2 = pow(max(dot(N, H2), 0.0), 28.0) * 0.45;

    // Thin-film spectral iridescence
    float iridT = ndotv * 1.45 + vUv.y * 0.55 + uTime * 0.06 + vMeta.y * 0.4;
    vec3 irid = spectral(iridT);

    vec3 baseTint = mix(uColor * 0.58, mix(uColor, uAccent, 0.36), smoothstep(0.08, 0.92, vUv.y));
    vec3 col = mix(baseTint, irid * 0.82 + uColor * 0.25, uIridescence * (0.14 + 0.30 * fresnel));

    col += uAccent * coreGlow * 0.44;
    col += mix(uColor, uAccent, 0.55) * veins * 0.38;
    col += uAccent * midrib * 0.44;
    col += mix(uColor, vec3(1.0), 0.38) * fresnel * (0.72 + 0.42 * uHighlight);
    col += mix(uAccent, vec3(1.0), 0.62) * sharpRim * (0.92 + 0.52 * uHighlight);
    col += mix(uAccent, vec3(1.0), 0.32) * edgeMask * 0.42;
    col += vec3(1.0) * (spec1 * 0.88 + spec2 * 0.42);

    col *= (1.0 + uHighlight * 0.28);

    // In Daylight ("Come dovrebbero essere"), render as rich Murano stained glass rather than neon glow
    // Extra amber-gold saturation shift when uColor is bright yellow so Crisantemo reads richly on light sky
    float isYellow = smoothstep(0.65, 0.92, uColor.r) * smoothstep(0.65, 0.92, uColor.g) * (1.0 - smoothstep(0.25, 0.55, uColor.b));
    vec3 dayBase = mix(uColor * 0.50, vec3(0.76, 0.48, 0.02), isYellow * 0.85);
    vec3 dayHi = mix(mix(uColor, uAccent, 0.25) * 0.84, vec3(0.95, 0.74, 0.08), isYellow * 0.85);
    vec3 dayGlass = mix(dayBase, dayHi, fresnel * 0.55 + edgeMask * 0.28)
      + vec3(1.0) * spec1 * 0.45
      + mix(dayBase, vec3(0.14, 0.10, 0.06), 0.35) * sharpRim * 0.36;
    col = mix(col, dayGlass, uDayFactor * 0.78);

    float alpha = (0.13 + 0.46 * fresnel + 0.24 * edgeMask + 0.19 * midrib + 0.11 * veins + 0.30 * coreGlow + 0.22 * spec1);
    alpha = clamp(alpha * mix(1.0, 1.18, uDayFactor) * uOpacity * (0.86 + 0.24 * uHighlight), 0.0, 0.90);

    gl_FragColor = vec4(col, alpha);
  }
`;

const EDGE_VERT = /* glsl */ `
  attribute vec3 aPetalMeta;
  uniform float uTime;
  uniform float uBloom;
  uniform float uHighlight;
  varying float vFade;

  vec3 rotAroundAxis(vec3 v, vec3 axis, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
  }

  void main() {
    float az = aPetalMeta.x;
    float phase = aPetalMeta.y;
    float weight = aPetalMeta.z;
    vec3 tanAxis = vec3(-sin(az), 0.0, cos(az));
    float breathe = sin(uTime * 1.15 + az * 1.7 + phase * 3.14159) * 0.042 * (0.4 + 0.6 * uv.y);
    float openAngle = -(uBloom * 0.44 + uHighlight * 0.1 + breathe) * weight * smoothstep(0.0, 0.35, uv.y);
    vec3 p = rotAroundAxis(position, tanAxis, openAngle);
    vFade = 0.45 + 0.55 * uv.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const EDGE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uAccent;
  uniform float uOpacity;
  uniform float uHighlight;
  varying float vFade;

  void main() {
    if (uOpacity < 0.005) discard;
    vec3 col = mix(uColor, mix(uAccent, vec3(1.0), 0.45), vFade);
    float a = clamp((0.36 + 0.42 * vFade) * uOpacity * (0.85 + 0.55 * uHighlight), 0.0, 0.95);
    gl_FragColor = vec4(col, a);
  }
`;

const GLASS_PRISM_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GLASS_PRISM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uAccent;
  uniform float uOpacity;
  uniform float uHighlight;
  uniform float uTime;
  uniform float uDayFactor;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    if (uOpacity < 0.005) discard;
    vec3 N = normalize(vWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 1.8);
    float band = 0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 2.2);
    vec3 L = normalize(vec3(0.4, 0.9, 0.5));
    float spec = pow(max(dot(N, normalize(L + V)), 0.0), 48.0);
    vec3 col = mix(uColor * 0.35, uAccent, fresnel * 0.72 + band * 0.14);
    col += mix(uColor, vec3(1.0), 0.65) * pow(1.0 - ndotv, 4.2);
    col += vec3(1.0) * spec * 1.1;
    col *= (1.0 + uHighlight * 0.45);

    vec3 dayCrystal = mix(vec3(0.04, 0.22, 0.58), mix(uColor * 0.65, vec3(0.95, 0.98, 1.0), 0.32), fresnel * 0.62 + band * 0.14);
    dayCrystal += vec3(1.0) * spec * 0.75;
    col = mix(col, dayCrystal, uDayFactor * 0.78);

    float a = clamp((mix(0.20, 0.56, uDayFactor) + 0.58 * fresnel + 0.30 * spec) * uOpacity, 0.0, 0.96);
    gl_FragColor = vec4(col, a);
  }
`;

const ASTRO_SPHERE_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ASTRO_SPHERE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uAccent;
  uniform float uTime;
  uniform float uOpacity;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  vec3 spectralOrb(float t) {
    return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.30, 0.64)));
  }

  void main() {
    if (uOpacity < 0.005) discard;
    vec3 N = normalize(vWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.35);
    float rim = pow(1.0 - ndotv, 5.2);

    vec3 pNorm = normalize(vLocalPos);
    float lat = abs(sin(pNorm.y * 18.8495 - uTime * 0.45));
    float latBand = pow(1.0 - lat, 10.0) * 0.32;
    float lon = abs(sin(atan(pNorm.z, pNorm.x) * 6.0 + uTime * 0.12));
    float lonBand = pow(1.0 - lon, 16.0) * 0.22;
    float scan = exp(-pow(pNorm.y - sin(uTime * 0.32) * 0.78, 2.0) * 28.0) * 0.28;

    vec3 irid = spectralOrb(ndotv * 1.15 + pNorm.y * 0.35 + uTime * 0.04);
    vec3 col = mix(uColor * 0.42, uAccent, fresnel * 0.75);
    col = mix(col, irid * 0.8 + uColor * 0.25, 0.28 * fresnel);
    col += mix(uAccent, vec3(1.0), 0.55) * rim * 0.95;
    col += uColor * (latBand + lonBand + scan);

    float alpha = clamp((0.02 + 0.34 * fresnel + 0.32 * rim + latBand * 0.4 + lonBand * 0.35 + scan * 0.45) * uOpacity, 0.0, 0.62);
    gl_FragColor = vec4(col, alpha);
  }
`;

const DOT_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uScale;
  varying float vTwinkle;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.55 + aPhase) * 0.08 * uScale;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vTwinkle = 0.65 + 0.35 * sin(uTime * 2.1 + aPhase * 3.0);
    gl_PointSize = aSize * uPixelRatio * (180.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const DOT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vTwinkle;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 5.2);
    float halo = pow(1.0 - d, 2.2) * 0.55;
    vec3 col = mix(uColor, vec3(1.0), core * 0.75);
    gl_FragColor = vec4(col, (core + halo) * vTwinkle * uOpacity);
  }
`;

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BRIGHT_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform float uThreshold;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float k = smoothstep(uThreshold, uThreshold + 0.38, l);
    gl_FragColor = vec4(c * k, 1.0);
  }
`;

const BLUR_FRAG = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
    sum += texture2D(tInput, vUv + uDir * 1.384615).rgb * 0.316216;
    sum += texture2D(tInput, vUv - uDir * 1.384615).rgb * 0.316216;
    sum += texture2D(tInput, vUv + uDir * 3.230769).rgb * 0.070270;
    sum += texture2D(tInput, vUv - uDir * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform vec3 uBgTint;
  uniform float uBloomStrength;
  uniform float uDayFactor;
  varying vec2 vUv;

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    vec2 d = vUv - vec2(0.5, 0.48);
    float dist = length(d * vec2(1.15, 1.0));
    vec3 bgNight = mix(uBgTint * 0.11 + vec3(0.015, 0.026, 0.055), vec3(0.006, 0.010, 0.022), smoothstep(0.0, 0.78, dist));
    vec3 bgDay = mix(vec3(0.95, 0.97, 0.995), vec3(0.84, 0.90, 0.97), smoothstep(0.0, 0.85, dist));
    vec3 bg = mix(bgNight, bgDay, uDayFactor);

    vec4 sc = texture2D(tScene, vUv);
    vec3 bl = texture2D(tBloom, vUv).rgb;
    vec3 col = bg * (1.0 - sc.a) + sc.rgb + bl * uBloomStrength;

    // Gentle radial vignette (softened in bright Daylight)
    float vigStrength = mix(0.42, 0.08, uDayFactor);
    float vig = 1.0 - smoothstep(0.52, 1.10, dist) * vigStrength;
    vec3 nightMapped = pow(aces(col * vig), vec3(1.0 / 1.08));
    vec3 dayMapped = clamp(col * vig, 0.0, 1.0);
    gl_FragColor = vec4(mix(nightMapped, dayMapped, smoothstep(0.35, 0.95, uDayFactor)), 1.0);
  }
`;

/* -------------------------------------------------------------------------- */
/*  Procedural 3D Botanical Geometry Builder (12 Distinct Flower Species)     */
/* -------------------------------------------------------------------------- */

function makeHaloTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, "rgba(255,255,255,0.65)");
  g.addColorStop(0.24, "rgba(255,255,255,0.22)");
  g.addColorStop(0.55, "rgba(255,255,255,0.05)");
  g.addColorStop(1.0, "rgba(255,255,255,0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const HALO_TEX = makeHaloTexture();

function createMeshAccumulator() {
  return {
    pos: [],
    norm: [],
    uv: [],
    meta: [],
    idx: [],
    ePos: [],
    eUv: [],
    eMeta: [],
    sPos: [],
    dPos: [],
    dSize: [],
    dPhase: [],
    vCount: 0,
  };
}

function addSculptedPetal(acc, opts) {
  const {
    uSegs = 12,
    vSegs = 14,
    azimuth = 0,
    tierPhase = 0,
    bloomWeight = 1.0,
    pitch = 0.55,
    roll = 0,
    length = 1.15,
    width = 0.52,
    offsetY = 0,
    offsetR = 0.04,
    widthFn = (v) => Math.sin(Math.pow(v, 0.72) * Math.PI),
    archFn = (v) => Math.sin(v * Math.PI * 0.85) * 0.28,
    cupFn = (u, v) => (1 - u * u) * -0.14 * Math.sin(v * Math.PI),
    ruffleFn = () => 0,
    tipFn = (u, v) => 0,
    includeMidrib = true,
  } = opts;

  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const localPos = new Float32Array(cols * rows * 3);
  const localUv = new Float32Array(cols * rows * 2);

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    const halfW = width * 0.5 * Math.max(0.002, widthFn(v));
    for (let iu = 0; iu <= uSegs; iu++) {
      const uNorm = iu / uSegs;
      const u = uNorm * 2 - 1;
      const x = u * halfW;
      const y = (v + tipFn(u, v)) * length;
      const z = archFn(v) * length + cupFn(u, v) * width + ruffleFn(u, v);
      const k = (iv * cols + iu);
      localPos[k * 3] = x;
      localPos[k * 3 + 1] = y;
      localPos[k * 3 + 2] = z;
      localUv[k * 2] = uNorm;
      localUv[k * 2 + 1] = v;
    }
  }

  const localIdx = [];
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      localIdx.push(a, b, d, a, d, c);
    }
  }

  const tmp = new THREE.BufferGeometry();
  tmp.setAttribute("position", new THREE.BufferAttribute(localPos, 3));
  tmp.setIndex(localIdx);
  tmp.computeVertexNormals();
  const localNorm = tmp.getAttribute("normal").array;

  // Orient petal: pitch outward from +Y toward +Z, roll around Y, then yaw around Y to (+cos(az), 0, +sin(az))
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(pitch, Math.PI / 2 - azimuth, roll, "YXZ");
  q.setFromEuler(e);

  const ox = Math.cos(azimuth) * offsetR;
  const oz = Math.sin(azimuth) * offsetR;
  const oy = offsetY;

  const tv = new THREE.Vector3();
  const tn = new THREE.Vector3();
  const baseV = acc.vCount;
  const worldGrid = new Array(cols * rows);

  for (let i = 0; i < cols * rows; i++) {
    tv.set(localPos[i * 3], localPos[i * 3 + 1], localPos[i * 3 + 2]).applyQuaternion(q);
    tv.x += ox;
    tv.y += oy;
    tv.z += oz;
    tn.set(localNorm[i * 3], localNorm[i * 3 + 1], localNorm[i * 3 + 2]).applyQuaternion(q).normalize();

    acc.pos.push(tv.x, tv.y, tv.z);
    acc.norm.push(tn.x, tn.y, tn.z);
    acc.uv.push(localUv[i * 2], localUv[i * 2 + 1]);
    acc.meta.push(azimuth, tierPhase, bloomWeight);
    worldGrid[i] = [tv.x, tv.y, tv.z, localUv[i * 2], localUv[i * 2 + 1]];
  }

  for (let i = 0; i < localIdx.length; i++) {
    acc.idx.push(baseV + localIdx[i]);
  }
  acc.vCount += cols * rows;

  const pushEdge = (i1, i2) => {
    const a = worldGrid[i1];
    const b = worldGrid[i2];
    acc.ePos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    acc.eUv.push(a[3], a[4], b[3], b[4]);
    acc.eMeta.push(azimuth, tierPhase, bloomWeight, azimuth, tierPhase, bloomWeight);
  };

  for (let iv = 0; iv < vSegs; iv++) {
    pushEdge(iv * cols + 0, (iv + 1) * cols + 0);
    pushEdge(iv * cols + uSegs, (iv + 1) * cols + uSegs);
    if (includeMidrib) {
      const mid = Math.floor(uSegs / 2);
      pushEdge(iv * cols + mid, (iv + 1) * cols + mid);
    }
  }
  for (let iu = 0; iu < uSegs; iu++) {
    pushEdge(vSegs * cols + iu, vSegs * cols + iu + 1);
  }
  tmp.dispose();
}

function addStamen(acc, p0, p1, dotSize = 0.08, phase = 0) {
  acc.sPos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
  acc.dPos.push(p1[0], p1[1], p1[2]);
  acc.dSize.push(dotSize);
  acc.dPhase.push(phase);
}

function addCallaSpathe(acc) {
  const uSegs = 40;
  const vSegs = 28;
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const localPos = new Float32Array(cols * rows * 3);
  const localUv = new Float32Array(cols * rows * 2);

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu++) {
      const uNorm = iu / uSegs;
      const u = uNorm * 2 - 1;
      const theta = u * Math.PI * (1.06 - 0.14 * v);
      const flare = Math.pow(v, 1.45) * 0.78 + 0.08;
      const backLift = Math.pow(Math.max(0, Math.cos(theta * 0.55)), 1.9);
      const lipCurl = Math.pow(v, 3.0) * 0.42 * backLift;
      const r = flare * (0.72 + 0.42 * backLift) + lipCurl;
      const x = Math.sin(theta) * r;
      const z = Math.cos(theta) * r - 0.12 * v;
      const y = -0.65 + v * 1.65 + Math.pow(v, 1.6) * 0.85 * backLift - Math.pow(v, 4.0) * 0.25 * (1 - backLift);
      const k = iv * cols + iu;
      localPos[k * 3] = x;
      localPos[k * 3 + 1] = y;
      localPos[k * 3 + 2] = z;
      localUv[k * 2] = uNorm;
      localUv[k * 2 + 1] = v;
    }
  }

  const localIdx = [];
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * cols + iu;
      localIdx.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols);
    }
  }
  const tmp = new THREE.BufferGeometry();
  tmp.setAttribute("position", new THREE.BufferAttribute(localPos, 3));
  tmp.setIndex(localIdx);
  tmp.computeVertexNormals();
  const nArr = tmp.getAttribute("normal").array;

  for (let i = 0; i < cols * rows; i++) {
    acc.pos.push(localPos[i * 3], localPos[i * 3 + 1], localPos[i * 3 + 2]);
    acc.norm.push(nArr[i * 3], nArr[i * 3 + 1], nArr[i * 3 + 2]);
    acc.uv.push(localUv[i * 2], localUv[i * 2 + 1]);
    const az = Math.atan2(localPos[i * 3 + 2], localPos[i * 3]);
    acc.meta.push(az, localUv[i * 2 + 1], 0.12);
  }
  for (const id of localIdx) acc.idx.push(id);
  acc.vCount += cols * rows;

  const pushE = (i1, i2) => {
    const az = Math.atan2(localPos[i1 * 3 + 2], localPos[i1 * 3]);
    acc.ePos.push(
      localPos[i1 * 3], localPos[i1 * 3 + 1], localPos[i1 * 3 + 2],
      localPos[i2 * 3], localPos[i2 * 3 + 1], localPos[i2 * 3 + 2]
    );
    acc.eUv.push(localUv[i1 * 2], localUv[i1 * 2 + 1], localUv[i2 * 2], localUv[i2 * 2 + 1]);
    acc.eMeta.push(az, localUv[i1 * 2 + 1], 0.12, az, localUv[i2 * 2 + 1], 0.12);
  };
  for (let iv = 0; iv < vSegs; iv++) {
    pushE(iv * cols, (iv + 1) * cols);
    pushE(iv * cols + uSegs, (iv + 1) * cols + uSegs);
  }
  for (let iu = 0; iu < uSegs; iu++) {
    pushE(vSegs * cols + iu, vSegs * cols + iu + 1);
  }
  tmp.dispose();

  // Tall glowing spadix inside the calla
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const y = -0.35 + t * 1.18;
    const z = Math.sin(t * 1.4) * 0.16;
    if (i < 14) {
      const t2 = (i + 1) / 14;
      acc.sPos.push(0, y, z, 0, -0.35 + t2 * 1.18, Math.sin(t2 * 1.4) * 0.16);
    }
    acc.dPos.push(0, y, z);
    acc.dSize.push(0.14 * (1.0 - t * 0.45));
    acc.dPhase.push(i * 0.4);
  }
}

function buildFlowerBuffers(species) {
  const acc = createMeshAccumulator();
  let coreType = "orb";
  let coreScale = 0.18;
  let extraRing = false;

  if (species === "carnation") {
    // Garofano: compact tall upright ruffled carnation rising from a narrow sculpted calyx cup (MORTE)
    // Lower calyx sepals cupping the tight base
    for (let i = 0; i < 6; i++) {
      const az = (i / 6) * TAU;
      addSculptedPetal(acc, {
        uSegs: 8,
        vSegs: 10,
        azimuth: az,
        tierPhase: 0,
        bloomWeight: 0.18,
        pitch: 0.14,
        length: 0.76,
        width: 0.32,
        offsetR: 0.12,
        offsetY: -0.78,
        widthFn: (v) => 0.72 - 0.38 * Math.pow(v, 1.3),
        archFn: (v) => -0.08 * Math.sin(v * Math.PI),
        cupFn: (u, v) => 0.09 * (1 - u * u) * Math.sin(v * Math.PI),
      });
    }
    // Tight upright ruffled vertical tiers (tall silhouette, never wide/flat)
    const tiers = [
      { n: 6, pitch: 0.16, len: 0.76, w: 0.38, r: 0.04, y: -0.05, bw: 0.42 },
      { n: 9, pitch: 0.36, len: 0.92, w: 0.46, r: 0.08, y: -0.14, bw: 0.62 },
      { n: 12, pitch: 0.58, len: 0.98, w: 0.50, r: 0.11, y: -0.22, bw: 0.78 },
    ];
    tiers.forEach((tr, ti) => {
      for (let i = 0; i < tr.n; i++) {
        const az = (i / tr.n) * TAU + ti * 0.47;
        addSculptedPetal(acc, {
          uSegs: 14,
          vSegs: 12,
          azimuth: az,
          tierPhase: ti / 2,
          bloomWeight: tr.bw,
          pitch: tr.pitch + Math.sin(i * 2.1) * 0.05,
          length: tr.len,
          width: tr.w,
          offsetR: tr.r,
          offsetY: tr.y,
          widthFn: (v) => 0.16 + Math.pow(v, 0.54) * 0.92,
          archFn: (v) => -0.16 * Math.pow(v, 1.6) + Math.sin(v * Math.PI * 0.85) * 0.12,
          cupFn: (u, v) => -u * u * 0.07 * v,
          ruffleFn: (u, v) => Math.sin(u * 10.5 + i * 1.4) * 0.095 * Math.pow(v, 1.4),
          tipFn: (u, v) => (v > 0.74 ? Math.abs(Math.sin(u * 14.0)) * -0.11 * ((v - 0.74) / 0.26) : 0),
        });
      }
    });
    coreScale = 0.17;
  } else if (species === "tulip") {
    // Tulipano: tight vertical sculpted chalice (CONTENZIONE)
    const tiers = [
      { n: 3, pitch: 0.24, len: 1.32, w: 0.88, r: 0.07, y: -0.42, bw: 0.7 },
      { n: 3, pitch: 0.38, len: 1.38, w: 0.98, r: 0.11, y: -0.46, bw: 0.9 },
    ];
    tiers.forEach((tr, ti) => {
      for (let i = 0; i < tr.n; i++) {
        const az = (i / tr.n) * TAU + ti * (Math.PI / 3);
        addSculptedPetal(acc, {
          uSegs: 14,
          vSegs: 16,
          azimuth: az,
          tierPhase: ti,
          bloomWeight: tr.bw,
          pitch: tr.pitch,
          length: tr.len,
          width: tr.w,
          offsetR: tr.r,
          offsetY: tr.y,
          widthFn: (v) => Math.sin(Math.pow(v, 0.56) * Math.PI) * (0.95 + 0.15 * (1 - v)),
          archFn: (v) => Math.sin(v * Math.PI) * 0.36 - Math.pow(v, 2.2) * 0.26,
          cupFn: (u, v) => -(1 - u * u) * -0.26 * Math.sin(v * Math.PI),
        });
      }
    });
    for (let i = 0; i < 6; i++) {
      const az = (i / 6) * TAU;
      addStamen(acc, [0, -0.35, 0], [Math.cos(az) * 0.16, 0.38, Math.sin(az) * 0.16], 0.11, i);
    }
    extraRing = true;
    coreScale = 0.15;
  } else if (species === "poppy") {
    // Papavero: 6 broad crinkled silk saucer petals + fluted capsule (TORTURA)
    const tiers = [
      { n: 3, pitch: 0.78, len: 1.24, w: 1.18, r: 0.12, y: 0.0, bw: 0.9 },
      { n: 3, pitch: 1.02, len: 1.32, w: 1.30, r: 0.15, y: -0.05, bw: 1.05 },
    ];
    tiers.forEach((tr, ti) => {
      for (let i = 0; i < tr.n; i++) {
        const az = (i / tr.n) * TAU + ti * (Math.PI / 3);
        addSculptedPetal(acc, {
          uSegs: 16,
          vSegs: 14,
          azimuth: az,
          tierPhase: ti,
          bloomWeight: tr.bw,
          pitch: tr.pitch,
          length: tr.len,
          width: tr.w,
          offsetR: tr.r,
          offsetY: tr.y,
          widthFn: (v) => Math.pow(Math.sin(Math.pow(v, 0.45) * Math.PI * 0.94), 0.75),
          archFn: (v) => Math.sin(v * Math.PI * 0.75) * 0.22 - Math.pow(v, 2.5) * 0.18,
          cupFn: (u, v) => -0.18 * (1 - u * u) * Math.sin(v * Math.PI * 0.9),
          ruffleFn: (u, v) => Math.sin(u * 7.0 + v * 5.0 + i) * 0.065 * Math.pow(v, 1.3),
        });
      }
    });
    for (let i = 0; i < 26; i++) {
      const az = (i / 26) * TAU;
      const r = 0.28 + (i % 2) * 0.08;
      addStamen(acc, [Math.cos(az) * 0.14, 0.02, Math.sin(az) * 0.14], [Math.cos(az) * r, 0.34, Math.sin(az) * r], 0.075, i * 0.4);
    }
    coreType = "capsule";
    coreScale = 0.24;
  } else if (species === "chrysanthemum" || species === "lotus") {
    // Crisantemo: wide open Japanese spider-chrysanthemum sunburst of long slender curving golden quills (LIBERAZIONE E APERTURA)
    const tiers = [
      { n: 14, pitch: 0.56, len: 1.05, w: 0.11, r: 0.12, y: 0.08, bw: 0.65 },
      { n: 22, pitch: 0.96, len: 1.46, w: 0.125, r: 0.15, y: 0.02, bw: 0.94 },
      { n: 28, pitch: 1.30, len: 1.76, w: 0.135, r: 0.17, y: -0.04, bw: 1.16 },
      { n: 24, pitch: 1.52, len: 1.88, w: 0.12, r: 0.18, y: -0.08, bw: 1.24 },
    ];
    tiers.forEach((tr, ti) => {
      for (let i = 0; i < tr.n; i++) {
        const az = (i / tr.n) * TAU + ti * 0.27;
        addSculptedPetal(acc, {
          uSegs: 5,
          vSegs: 16,
          azimuth: az,
          tierPhase: ti / 3,
          bloomWeight: tr.bw,
          pitch: tr.pitch + Math.sin(i * 2.3 + ti) * 0.06,
          length: tr.len,
          width: tr.w,
          offsetR: tr.r,
          offsetY: tr.y,
          widthFn: (v) => 0.42 + Math.sin(Math.pow(v, 0.78) * Math.PI) * 0.62 * (1 - 0.32 * v),
          // Graceful downward sweep then iconic upturned spider-chrysanthemum hook at the tip
          archFn: (v) => Math.sin(v * Math.PI * 0.72) * 0.16 - Math.pow(v, 3.2) * 0.44,
          cupFn: (u, v) => -0.18 * (1 - u * u) * Math.sin(v * Math.PI),
        });
      }
    });
    for (let i = 0; i < 24; i++) {
      const az = (i / 24) * TAU;
      addStamen(acc, [Math.cos(az) * 0.10, 0.06, Math.sin(az) * 0.10], [Math.cos(az) * 0.28, 0.24, Math.sin(az) * 0.28], 0.065, i);
    }
    coreType = "torus";
    coreScale = 0.24;
  } else if (species === "anemone") {
    // Anemone: 2 luminous silky cupped petal crowns + 44 radiating electric anther filaments (ELETTROSHOCK)
    const tiers = [
      { n: 6, pitch: 0.86, len: 1.24, w: 0.96, r: 0.14, y: 0.02, bw: 0.88 },
      { n: 6, pitch: 1.12, len: 1.38, w: 1.06, r: 0.18, y: -0.04, bw: 1.06 },
    ];
    tiers.forEach((tr, ti) => {
      for (let i = 0; i < tr.n; i++) {
        const az = (i / tr.n) * TAU + ti * (Math.PI / 6);
        addSculptedPetal(acc, {
          uSegs: 14,
          vSegs: 14,
          azimuth: az,
          tierPhase: ti,
          bloomWeight: tr.bw,
          pitch: tr.pitch + Math.sin(i * 1.7) * 0.05,
          length: tr.len,
          width: tr.w,
          offsetR: tr.r,
          offsetY: tr.y,
          widthFn: (v) => Math.pow(Math.sin(Math.pow(v, 0.48) * Math.PI * 0.96), 0.72),
          archFn: (v) => Math.sin(v * Math.PI * 0.84) * 0.24 - Math.pow(v, 2.3) * 0.12,
          cupFn: (u, v) => -0.16 * (1 - u * u) * Math.sin(v * Math.PI * 0.92),
          ruffleFn: (u, v) => Math.sin(u * 5.0 + v * 3.5 + i) * 0.035 * Math.pow(v, 1.4),
        });
      }
    });
    for (let i = 0; i < 44; i++) {
      const az = (i / 44) * TAU;
      const ring = i % 2;
      const r0 = 0.18 + ring * 0.05;
      const r1 = 0.42 + ring * 0.14;
      const h1 = 0.30 + (1 - ring) * 0.14;
      addStamen(acc, [Math.cos(az) * r0, 0.05, Math.sin(az) * r0], [Math.cos(az) * r1, h1, Math.sin(az) * r1], 0.072, i * 0.35);
    }
    coreType = "capsule";
    coreScale = 0.26;
  } else if (species === "lily") {
    // Giglio: 6 long graceful recurved trumpet tepals (INTERNAMENTO)
    for (let ti = 0; ti < 2; ti++) {
      for (let i = 0; i < 3; i++) {
        const az = (i / 3) * TAU + ti * (Math.PI / 3);
        addSculptedPetal(acc, {
          uSegs: 12,
          vSegs: 18,
          azimuth: az,
          tierPhase: ti,
          bloomWeight: 0.95,
          pitch: 0.56 + ti * 0.14,
          length: 1.52,
          width: ti === 0 ? 0.54 : 0.44,
          offsetR: 0.06,
          offsetY: -0.24,
          widthFn: (v) => Math.sin(Math.pow(v, 0.62) * Math.PI) * (1 - 0.24 * Math.pow(v, 2.0)),
          archFn: (v) => -0.10 * v + Math.pow(v, 2.05) * 0.72,
          cupFn: (u, v) => 0.12 * (u * u) * Math.sin(v * Math.PI),
        });
      }
    }
    for (let i = 0; i < 6; i++) {
      const az = (i / 6) * TAU + 0.26;
      const mid = [Math.cos(az) * 0.22, 0.32, Math.sin(az) * 0.22];
      const tip = [Math.cos(az) * 0.58, 0.78, Math.sin(az) * 0.58];
      acc.sPos.push(0, -0.16, 0, mid[0], mid[1], mid[2]);
      addStamen(acc, mid, tip, 0.13, i * 0.9);
    }
    coreScale = 0.14;
  } else if (species === "passiflora") {
    // Passiflora: 10 reflexed star tepals + 44 electric radial corona filaments (ELETTROSHOCK)
    for (let ti = 0; ti < 2; ti++) {
      for (let i = 0; i < 5; i++) {
        const az = (i / 5) * TAU + ti * (Math.PI / 5);
        addSculptedPetal(acc, {
          uSegs: 10,
          vSegs: 14,
          azimuth: az,
          tierPhase: ti,
          bloomWeight: 0.85,
          pitch: 1.28 + ti * 0.16,
          length: 1.32,
          width: 0.34,
          offsetR: 0.16,
          offsetY: -0.05,
          widthFn: (v) => Math.sin(Math.pow(v, 0.58) * Math.PI),
          archFn: (v) => Math.pow(v, 1.9) * 0.22,
          cupFn: (u, v) => -0.08 * (1 - u * u) * Math.sin(v * Math.PI),
        });
      }
    }
    for (let i = 0; i < 44; i++) {
      const az = (i / 44) * TAU;
      const r0 = 0.22;
      const r1 = 1.02 + (i % 3) * 0.1;
      const y1 = 0.24 + Math.sin(i * 1.9) * 0.08;
      const p0 = [Math.cos(az) * r0, 0.08, Math.sin(az) * r0];
      const pm = [Math.cos(az) * (r1 * 0.58), 0.34, Math.sin(az) * (r1 * 0.58)];
      const p1 = [Math.cos(az) * r1, y1, Math.sin(az) * r1];
      acc.sPos.push(p0[0], p0[1], p0[2], pm[0], pm[1], pm[2]);
      addStamen(acc, pm, p1, 0.10, i * 0.35);
    }
    // 3 arched central stigmas
    for (let i = 0; i < 3; i++) {
      const az = (i / 3) * TAU;
      addStamen(acc, [0, 0.1, 0], [Math.cos(az) * 0.34, 0.68, Math.sin(az) * 0.34], 0.17, i * 2.0);
    }
    coreScale = 0.22;
  } else if (species === "calla") {
    // Calla: single sweeping spiral-funnel spathe + luminous spadix (ISOLAMENTO)
    addCallaSpathe(acc);
    coreType = "none";
  } else if (species === "snowdrop") {
    // Bucaneve: graceful drooping outer teardrops + inner delicate bell (MINORI)
    // Slender arched stem
    for (let i = 0; i < 10; i++) {
      const t1 = i / 10;
      const t2 = (i + 1) / 10;
      const pt = (t) => [Math.sin(t * 1.1) * 0.36 - 0.18, 0.65 + Math.sin(t * Math.PI) * 0.42 - t * 0.35, 0];
      const a = pt(t1);
      const b = pt(t2);
      acc.sPos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    }
    for (let i = 0; i < 3; i++) {
      const az = (i / 3) * TAU + 0.3;
      addSculptedPetal(acc, {
        uSegs: 12,
        vSegs: 16,
        azimuth: az,
        tierPhase: 0.2,
        bloomWeight: 0.75,
        pitch: 2.32,
        length: 1.38,
        width: 0.56,
        offsetR: 0.08,
        offsetY: 0.36,
        widthFn: (v) => Math.sin(Math.pow(v, 0.78) * Math.PI) * (0.65 + 0.55 * v),
        archFn: (v) => Math.sin(v * Math.PI) * -0.24,
        cupFn: (u, v) => -0.14 * (1 - u * u) * Math.sin(v * Math.PI),
      });
    }
    for (let i = 0; i < 3; i++) {
      const az = (i / 3) * TAU + 0.3 + Math.PI / 3;
      addSculptedPetal(acc, {
        uSegs: 10,
        vSegs: 12,
        azimuth: az,
        tierPhase: 0.9,
        bloomWeight: 0.4,
        pitch: 2.74,
        length: 0.82,
        width: 0.42,
        offsetR: 0.05,
        offsetY: 0.32,
        widthFn: (v) => 0.35 + Math.sin(v * Math.PI * 0.85) * 0.65,
        archFn: (v) => Math.sin(v * Math.PI) * -0.14,
      });
    }
    addStamen(acc, [0, 0.3, 0], [0, -0.58, 0], 0.16, 0.5);
    coreScale = 0.12;
  } else if (species === "dahlia") {
    // Dalia di cristallo: 36 sharp geometric Fibonacci quill petals (OPG)
    const count = 36;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const az = i * GOLDEN_ANGLE;
      addSculptedPetal(acc, {
        uSegs: 8,
        vSegs: 12,
        azimuth: az,
        tierPhase: t,
        bloomWeight: 0.45 + t * 0.65,
        pitch: 0.25 + t * 1.32,
        length: 0.58 + t * 0.78,
        width: 0.24 + t * 0.18,
        offsetR: 0.05 + t * 0.16,
        offsetY: 0.22 - t * 0.36,
        widthFn: (v) => Math.sin(Math.pow(v, 0.52) * Math.PI) * (1 - 0.35 * v),
        archFn: (v) => Math.sin(v * Math.PI * 0.85) * -0.12 + Math.pow(v, 2.2) * 0.16,
        cupFn: (u, v) => -0.22 * (1 - u * u) * Math.sin(v * Math.PI),
        includeMidrib: i % 2 === 0,
      });
    }
    coreScale = 0.2;
  } else if (species === "dandelion") {
    // Soffione: luminous amber sphere + 68 Fibonacci radial pappus filaments with fine star-tuft rays (LAVORO GRATUITO)
    const count = 68;
    const upRef = new THREE.Vector3(0, 1, 0);
    const vDir = new THREE.Vector3();
    const vT1 = new THREE.Vector3();
    const vT2 = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const th = i * GOLDEN_ANGLE;
      vDir.set(Math.cos(th) * rad, y, Math.sin(th) * rad).normalize();
      if (Math.abs(vDir.y) > 0.92) vT1.set(1, 0, 0);
      else vT1.copy(upRef);
      vT1.cross(vDir).normalize();
      vT2.crossVectors(vDir, vT1).normalize();
      const r0 = 0.2;
      const r1 = 1.12 + (i % 5) * 0.04;
      const tip = [vDir.x * r1, vDir.y * r1, vDir.z * r1];
      addStamen(acc, [vDir.x * r0, vDir.y * r0, vDir.z * r0], tip, 0.14, i * 0.5);
      // 6 ultra-fine spun-glass star-tuft rays fanning from each pappus tip
      for (let k = 0; k < 6; k++) {
        const ka = (k / 6) * TAU + i * 0.37;
        const spread = 0.14;
        const fwd = 0.06;
        const rx = tip[0] + (vT1.x * Math.cos(ka) + vT2.x * Math.sin(ka)) * spread + vDir.x * fwd;
        const ry = tip[1] + (vT1.y * Math.cos(ka) + vT2.y * Math.sin(ka)) * spread + vDir.y * fwd;
        const rz = tip[2] + (vT1.z * Math.cos(ka) + vT2.z * Math.sin(ka)) * spread + vDir.z * fwd;
        acc.sPos.push(tip[0], tip[1], tip[2], rx, ry, rz);
      }
    }
    // Delicate translucent stem
    acc.sPos.push(0, -0.2, 0, 0, -1.38, 0);
    coreScale = 0.28;
  } else if (species === "camellia") {
    // Camelia: 28 lush overlapping rounded Fibonacci petals (DONNE E MADRI)
    const count = 28;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const az = i * GOLDEN_ANGLE;
      addSculptedPetal(acc, {
        uSegs: 10,
        vSegs: 12,
        azimuth: az,
        tierPhase: t,
        bloomWeight: 0.35 + t * 0.72,
        pitch: 0.22 + t * 1.14,
        length: 0.52 + t * 0.72,
        width: 0.44 + t * 0.36,
        offsetR: 0.04 + t * 0.16,
        offsetY: 0.16 - t * 0.28,
        widthFn: (v) => Math.pow(Math.sin(Math.pow(v, 0.48) * Math.PI * 0.96), 0.72),
        archFn: (v) => Math.sin(v * Math.PI) * -0.18 + Math.pow(v, 2.4) * 0.14,
        cupFn: (u, v) => -0.18 * (1 - u * u) * Math.sin(v * Math.PI),
        includeMidrib: false,
      });
    }
    coreScale = 0.18;
  } else {
    // Iris: 3 tall arched upright standards + 3 dramatic downward sweeping falls (DIRITTI)
    for (let i = 0; i < 3; i++) {
      const az = (i / 3) * TAU;
      // Upright domed standard
      addSculptedPetal(acc, {
        uSegs: 12,
        vSegs: 16,
        azimuth: az,
        tierPhase: 0.25,
        bloomWeight: 0.48,
        pitch: 0.18,
        length: 1.28,
        width: 0.68,
        offsetR: 0.08,
        offsetY: -0.04,
        widthFn: (v) => Math.sin(Math.pow(v, 0.58) * Math.PI),
        archFn: (v) => Math.sin(v * Math.PI) * 0.42 - Math.pow(v, 2.0) * 0.48,
        cupFn: (u, v) => 0.18 * (1 - u * u) * Math.sin(v * Math.PI),
        ruffleFn: (u, v) => Math.sin(u * 6.0 + i) * 0.04 * v,
      });
      // Dramatic sweeping downward fall
      const azF = az + Math.PI / 3;
      addSculptedPetal(acc, {
        uSegs: 12,
        vSegs: 18,
        azimuth: azF,
        tierPhase: 0.85,
        bloomWeight: 0.95,
        pitch: 1.18,
        length: 1.48,
        width: 0.74,
        offsetR: 0.1,
        offsetY: -0.06,
        widthFn: (v) => 0.22 + Math.sin(Math.pow(v, 0.66) * Math.PI) * 0.9,
        archFn: (v) => Math.sin(v * Math.PI * 0.7) * -0.18 + Math.pow(v, 1.85) * 0.76,
        cupFn: (u, v) => -0.14 * (1 - u * u) * Math.sin(v * Math.PI),
        ruffleFn: (u, v) => Math.sin(u * 8.0 + i) * 0.045 * Math.pow(v, 1.5),
      });
      // Glowing golden beard along fall midrib
      for (let s = 0; s < 5; s++) {
        const rr = 0.24 + s * 0.12;
        addStamen(acc, [Math.cos(azF) * rr, 0.05, Math.sin(azF) * rr], [Math.cos(azF) * rr, 0.19, Math.sin(azF) * rr], 0.095, s + i);
      }
    }
    coreScale = 0.18;
  }

  const petalGeo = new THREE.BufferGeometry();
  if (acc.pos.length > 0) {
    petalGeo.setAttribute("position", new THREE.Float32BufferAttribute(acc.pos, 3));
    petalGeo.setAttribute("normal", new THREE.Float32BufferAttribute(acc.norm, 3));
    petalGeo.setAttribute("uv", new THREE.Float32BufferAttribute(acc.uv, 2));
    petalGeo.setAttribute("aPetalMeta", new THREE.Float32BufferAttribute(acc.meta, 3));
    petalGeo.setIndex(acc.idx);
  }

  const edgeGeo = new THREE.BufferGeometry();
  if (acc.ePos.length > 0) {
    edgeGeo.setAttribute("position", new THREE.Float32BufferAttribute(acc.ePos, 3));
    edgeGeo.setAttribute("uv", new THREE.Float32BufferAttribute(acc.eUv, 2));
    edgeGeo.setAttribute("aPetalMeta", new THREE.Float32BufferAttribute(acc.eMeta, 3));
  }

  const stamenGeo = new THREE.BufferGeometry();
  if (acc.sPos.length > 0) {
    stamenGeo.setAttribute("position", new THREE.Float32BufferAttribute(acc.sPos, 3));
  }

  const dotGeo = new THREE.BufferGeometry();
  if (acc.dPos.length > 0) {
    dotGeo.setAttribute("position", new THREE.Float32BufferAttribute(acc.dPos, 3));
    dotGeo.setAttribute("aSize", new THREE.Float32BufferAttribute(acc.dSize, 1));
    dotGeo.setAttribute("aPhase", new THREE.Float32BufferAttribute(acc.dPhase, 1));
  }

  return { petalGeo, edgeGeo, stamenGeo, dotGeo, coreType, coreScale, extraRing };
}

const SPECIES_CACHE = new Map();
function getSpeciesBuffers(species) {
  if (!SPECIES_CACHE.has(species)) {
    SPECIES_CACHE.set(species, buildFlowerBuffers(species));
  }
  return SPECIES_CACHE.get(species);
}

const SHARED_HIT_GEO = new THREE.SphereGeometry(1.45, 12, 10);
const SHARED_HIT_MAT = new THREE.MeshBasicMaterial({ visible: false });
const SHARED_ORB_GEO = new THREE.IcosahedronGeometry(1, 2);
const SHARED_TORUS_GEO = new THREE.TorusGeometry(0.95, 0.34, 10, 20);
const SHARED_CAPSULE_GEO = new THREE.CylinderGeometry(0.75, 0.52, 1.35, 10);
const SHARED_RING_GEO = new THREE.RingGeometry(0.68, 0.705, 48);

function createFlowerObject(species, colorHex, accentHex, options = {}) {
  const { hitRadius = 1.45, haloScale = 3.6, iridescence = 0.85, isHero = true } = options;
  const buf = getSpeciesBuffers(species);
  const group = new THREE.Group();
  const cMain = new THREE.Color(colorHex);
  const cAcc = new THREE.Color(accentHex);

  const uniforms = {
    uColor: { value: cMain },
    uAccent: { value: cAcc },
    uTime: { value: 0 },
    uBloom: { value: 0 },
    uOpacity: { value: 1 },
    uHighlight: { value: 0 },
    uIridescence: { value: iridescence },
    uDayFactor: SHARED_DAY_UNIFORM,
  };

  const ownedMats = [];

  if (buf.petalGeo.attributes.position) {
    const petalMat = new THREE.ShaderMaterial({
      vertexShader: PETAL_VERT,
      fragmentShader: PETAL_FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    ownedMats.push(petalMat);
    const petalMesh = new THREE.Mesh(buf.petalGeo, petalMat);
    petalMesh.renderOrder = isHero ? 4 : 3;
    group.add(petalMesh);
  }

  if (buf.edgeGeo.attributes.position) {
    const edgeMat = new THREE.ShaderMaterial({
      vertexShader: EDGE_VERT,
      fragmentShader: EDGE_FRAG,
      uniforms: {
        uColor: uniforms.uColor,
        uAccent: uniforms.uAccent,
        uTime: uniforms.uTime,
        uBloom: uniforms.uBloom,
        uOpacity: uniforms.uOpacity,
        uHighlight: uniforms.uHighlight,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(edgeMat);
    const edges = new THREE.LineSegments(buf.edgeGeo, edgeMat);
    edges.renderOrder = isHero ? 5 : 4;
    group.add(edges);
  }

  let stamenMat = null;
  if (buf.stamenGeo.attributes.position) {
    stamenMat = new THREE.LineBasicMaterial({
      color: cAcc,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(stamenMat);
    group.add(new THREE.LineSegments(buf.stamenGeo, stamenMat));
  }

  let dotMat = null;
  if (buf.dotGeo.attributes.position) {
    dotMat = new THREE.ShaderMaterial({
      vertexShader: DOT_VERT,
      fragmentShader: DOT_FRAG,
      uniforms: {
        uColor: { value: cAcc.clone().lerp(new THREE.Color("#ffffff"), 0.25) },
        uTime: uniforms.uTime,
        uOpacity: uniforms.uOpacity,
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uScale: { value: 0.12 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(dotMat);
    group.add(new THREE.Points(buf.dotGeo, dotMat));
  }

  let coreMat = null;
  if (buf.coreType !== "none") {
    const cGeo = buf.coreType === "torus" ? SHARED_TORUS_GEO : buf.coreType === "capsule" ? SHARED_CAPSULE_GEO : SHARED_ORB_GEO;
    coreMat = new THREE.MeshBasicMaterial({
      color: cAcc.clone().lerp(new THREE.Color("#ffffff"), 0.45),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(coreMat);
    const core = new THREE.Mesh(cGeo, coreMat);
    core.scale.setScalar(buf.coreScale);
    if (buf.coreType === "torus") core.rotation.x = Math.PI / 2;
    group.add(core);
  }

  let constraintRing = null;
  if (buf.extraRing) {
    const rMat = new THREE.MeshBasicMaterial({
      color: cAcc,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    ownedMats.push(rMat);
    constraintRing = new THREE.Mesh(SHARED_RING_GEO, rMat);
    constraintRing.rotation.x = Math.PI / 2 + 0.12;
    constraintRing.position.y = 0.08;
    group.add(constraintRing);
  }

  const haloMat = new THREE.SpriteMaterial({
    map: HALO_TEX,
    color: cMain,
    transparent: true,
    opacity: isHero ? 0.42 : 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  ownedMats.push(haloMat);
  const halo = new THREE.Sprite(haloMat);
  halo.scale.setScalar(haloScale);
  halo.renderOrder = 1;
  group.add(halo);

  const hit = new THREE.Mesh(SHARED_HIT_GEO, SHARED_HIT_MAT);
  hit.scale.setScalar(hitRadius / 1.45);
  group.add(hit);

  const setOpacity = (op, hi = 0) => {
    uniforms.uOpacity.value = op;
    uniforms.uHighlight.value = hi;
    if (stamenMat) stamenMat.opacity = op * (0.62 + 0.35 * hi);
    if (coreMat) coreMat.opacity = op * (0.78 + 0.22 * hi);
    if (constraintRing) constraintRing.material.opacity = op * (0.48 + 0.35 * hi);
    haloMat.opacity = op * ((isHero ? 0.42 : 0.26) + 0.28 * hi) * (1.0 - SHARED_DAY_UNIFORM.value * 0.78);
  };

  const disposeMaterials = () => {
    for (const m of ownedMats) m.dispose();
  };

  return { group, hit, uniforms, constraintRing, halo, setOpacity, disposeMaterials };
}

const LAW_PRISM_GEO = new THREE.CylinderGeometry(0.28, 0.28, 0.92, 6, 1, false);
const LAW_CAP_GEO = new THREE.OctahedronGeometry(0.32, 0);
const LAW_RING_A_GEO = new THREE.TorusGeometry(0.56, 0.011, 6, 42);
const LAW_RING_B_GEO = new THREE.TorusGeometry(0.72, 0.008, 6, 48);

function createLawObject(colorHex = LAW_COLOR, accentHex = LAW_ACCENT) {
  const group = new THREE.Group();
  const cMain = new THREE.Color(colorHex);
  const cAcc = new THREE.Color(accentHex);

  const uniforms = {
    uColor: { value: cMain },
    uAccent: { value: cAcc },
    uOpacity: { value: 1 },
    uHighlight: { value: 0 },
    uTime: { value: 0 },
    uDayFactor: SHARED_DAY_UNIFORM,
  };

  const prismMat = new THREE.ShaderMaterial({
    vertexShader: GLASS_PRISM_VERT,
    fragmentShader: GLASS_PRISM_FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const prism = new THREE.Mesh(LAW_PRISM_GEO, prismMat);
  prism.renderOrder = 3;
  group.add(prism);

  const cap = new THREE.Mesh(LAW_CAP_GEO, prismMat);
  cap.scale.set(0.86, 1.85, 0.86);
  group.add(cap);

  const ringMatA = new THREE.MeshBasicMaterial({
    color: cMain,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ringA = new THREE.Mesh(LAW_RING_A_GEO, ringMatA);
  ringA.rotation.x = Math.PI / 3;
  group.add(ringA);

  const ringMatB = new THREE.MeshBasicMaterial({
    color: cAcc,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ringB = new THREE.Mesh(LAW_RING_B_GEO, ringMatB);
  ringB.rotation.y = Math.PI / 4;
  ringB.rotation.x = -Math.PI / 5;
  group.add(ringB);

  const haloMat = new THREE.SpriteMaterial({
    map: HALO_TEX,
    color: cMain,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.setScalar(2.3);
  group.add(halo);

  const hit = new THREE.Mesh(SHARED_HIT_GEO, SHARED_HIT_MAT);
  hit.scale.setScalar(0.68);
  group.add(hit);

  const setOpacity = (op, hi = 0) => {
    uniforms.uOpacity.value = op;
    uniforms.uHighlight.value = hi;
    ringMatA.opacity = op * (0.48 + 0.42 * hi);
    ringMatB.opacity = op * (0.28 + 0.42 * hi);
    haloMat.opacity = op * (0.28 + 0.32 * hi) * (1.0 - SHARED_DAY_UNIFORM.value * 0.78);
  };

  return { group, hit, uniforms, ringA, ringB, setOpacity };
}

/* -------------------------------------------------------------------------- */
/*  Native WebGL Bloom Pipeline (Zero External Dependencies)                  */
/* -------------------------------------------------------------------------- */

function createBloomComposer(renderer, width, height) {
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  const fw = Math.max(2, Math.floor(width * pr));
  const fh = Math.max(2, Math.floor(height * pr));
  const bw = Math.max(2, Math.floor(fw / 3));
  const bh = Math.max(2, Math.floor(fh / 3));

  const isWebGL2 = renderer.capabilities.isWebGL2;
  const hasFloat = isWebGL2 && renderer.extensions.has("EXT_color_buffer_float");
  const rtType = hasFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const opts = {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  };

  const rtScene = new THREE.WebGLRenderTarget(fw, fh, { ...opts, depthBuffer: true });
  const rtBright = new THREE.WebGLRenderTarget(bw, bh, opts);
  const rtBlurA = new THREE.WebGLRenderTarget(bw, bh, opts);
  const rtBlurB = new THREE.WebGLRenderTarget(bw, bh, opts);

  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  const brightMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BRIGHT_FRAG,
    uniforms: { tScene: { value: rtScene.texture }, uThreshold: { value: 0.62 } },
    depthTest: false,
    depthWrite: false,
  });

  const blurMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLUR_FRAG,
    uniforms: { tInput: { value: null }, uDir: { value: new THREE.Vector2(1 / bw, 0) } },
    depthTest: false,
    depthWrite: false,
  });

  const compMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: COMPOSITE_FRAG,
    uniforms: {
      tScene: { value: rtScene.texture },
      tBloom: { value: rtBlurB.texture },
      uBgTint: { value: new THREE.Color("#1d4ed8") },
      uBloomStrength: { value: 0.44 },
      uDayFactor: SHARED_DAY_UNIFORM,
    },
    depthTest: false,
    depthWrite: false,
  });

  const quad = new THREE.Mesh(quadGeo, brightMat);
  const fsScene = new THREE.Scene();
  fsScene.add(quad);

  let curBw = bw;
  let curBh = bh;

  return {
    brightMat,
    compMat,
    resize(w, h) {
      const p = Math.min(window.devicePixelRatio || 1, 2);
      const nw = Math.max(2, Math.floor(w * p));
      const nh = Math.max(2, Math.floor(h * p));
      curBw = Math.max(2, Math.floor(nw / 3));
      curBh = Math.max(2, Math.floor(nh / 3));
      rtScene.setSize(nw, nh);
      rtBright.setSize(curBw, curBh);
      rtBlurA.setSize(curBw, curBh);
      rtBlurB.setSize(curBw, curBh);
    },
    render(scene, camera) {
      renderer.setRenderTarget(rtScene);
      renderer.clear();
      renderer.render(scene, camera);

      quad.material = brightMat;
      renderer.setRenderTarget(rtBright);
      renderer.render(fsScene, fsCam);

      quad.material = blurMat;
      for (let i = 0; i < 2; i++) {
        blurMat.uniforms.tInput.value = i === 0 ? rtBright.texture : rtBlurB.texture;
        blurMat.uniforms.uDir.value.set((i === 0 ? 1.15 : 2.1) / curBw, 0);
        renderer.setRenderTarget(rtBlurA);
        renderer.render(fsScene, fsCam);

        blurMat.uniforms.tInput.value = rtBlurA.texture;
        blurMat.uniforms.uDir.value.set(0, (i === 0 ? 1.15 : 2.1) / curBh);
        renderer.setRenderTarget(rtBlurB);
        renderer.render(fsScene, fsCam);
      }

      quad.material = compMat;
      renderer.setRenderTarget(null);
      renderer.render(fsScene, fsCam);
    },
  };
}

/* -------------------------------------------------------------------------- */
/*  Main Application                                                          */
/* -------------------------------------------------------------------------- */

const dom = {
  canvas: document.getElementById("scene-canvas"),
  labels: document.getElementById("labels-layer"),
  ambient: document.getElementById("ambient-glow"),
  backBtn: document.getElementById("btn-back-themes"),
  brandDot: document.getElementById("brand-dot"),
  brandTitle: document.getElementById("brand-title"),
  brandSub: document.getElementById("brand-sub"),
  lensSub: document.getElementById("lens-sub"),
  dnBtns: Array.from(document.querySelectorAll(".dn-btn[data-dn]")),
  modeSwitch: document.getElementById("mode-switch"),
  modeBtns: Array.from(document.querySelectorAll(".mode-btn")),
  btnTour: document.getElementById("btn-tour"),
  tourIcon: document.getElementById("tour-icon"),
  tourLabel: document.getElementById("tour-label"),
  tourBanner: document.getElementById("tour-banner"),
  tourBadge: document.getElementById("tour-badge"),
  tourStep: document.getElementById("tour-step"),
  tourHeadline: document.getElementById("tour-headline"),
  tourBody: document.getElementById("tour-body"),
  tourProgressBar: document.getElementById("tour-progress-bar"),
  tourPrev: document.getElementById("tour-prev"),
  tourNext: document.getElementById("tour-next"),
  tourOpenCard: document.getElementById("tour-open-card"),
  tourStop: document.getElementById("tour-stop"),
  btnSound: document.getElementById("btn-sound"),
  soundIcon: document.getElementById("sound-icon"),
  btnZen: document.getElementById("btn-zen"),
  btnZenRestore: document.getElementById("btn-zen-restore"),
  microLegend: document.getElementById("micro-legend"),
  liveToast: document.getElementById("live-toast"),
  btnSearch: document.getElementById("btn-search"),
  btnSpin: document.getElementById("btn-spin"),
  spinIcon: document.getElementById("spin-icon"),
  tooltip: document.getElementById("hover-tooltip"),
  hint: document.getElementById("hint-pill"),
  timelineDock: document.getElementById("timeline-dock"),
  timelineYears: document.getElementById("timeline-years"),
  focusDock: document.getElementById("focus-dock"),
  dockYears: document.getElementById("dock-years"),
  countLawsChip: document.getElementById("count-laws-chip"),
  countCasesChip: document.getElementById("count-cases-chip"),
  casesChipDot: document.getElementById("cases-chip-dot"),
  layerBtns: Array.from(document.querySelectorAll(".layer-chip[data-layer]")),
  btnToggleLabels: document.getElementById("btn-toggle-labels"),
  btnPrevItem: document.getElementById("btn-prev-item"),
  btnNextItem: document.getElementById("btn-next-item"),
  drawer: document.getElementById("detail-drawer"),
  drawerEyebrow: document.getElementById("drawer-eyebrow"),
  drawerBody: document.getElementById("drawer-body"),
  drawerClose: document.getElementById("btn-close-drawer"),
  drawerPrev: document.getElementById("drawer-prev"),
  drawerNext: document.getElementById("drawer-next"),
  drawerObsidian: document.getElementById("drawer-obsidian"),
  searchOverlay: document.getElementById("search-overlay"),
  searchInput: document.getElementById("search-input"),
  searchResults: document.getElementById("search-results"),
  btnCloseSearch: document.getElementById("btn-close-search"),
  errorBanner: document.getElementById("error-banner"),
};

function showError(msg) {
  dom.errorBanner.textContent = msg;
  dom.errorBanner.classList.remove("hidden");
}

async function init() {
  let data;
  try {
    const resp = await fetch(`${DATA_URL}?v=${Date.now()}`, { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    data = await resp.json();
  } catch (err) {
    showError(`Impossibile caricare i dati del Giardino 3D (${err.message}).`);
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: dom.canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
  } catch {
    showError("WebGL non disponibile su questo browser.");
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = true;

  let composer = null;
  try {
    composer = createBloomComposer(renderer, window.innerWidth, window.innerHeight);
  } catch {
    composer = null;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 180);

  // Dual-Lens Day/Night Controller + Temporal Spiral constants (1973-2026)
  const dayNightCtrl = new DayNightController({ mode: "night", cycleDuration: 58 });
  const soundscape = new GardenSoundscape({
    onStateChange: ({ muted }) => {
      if (dom.soundIcon) dom.soundIcon.textContent = muted ? "🔇" : "🔊";
    },
  });

  const TIMELINE_START = SPIRAL_DEFAULTS.startYear;
  const TIMELINE_END = SPIRAL_DEFAULTS.endYear;

  const guidesGroup = new THREE.Group();
  const makeGuideCircle = (radius, opacity, color = "#7dd3fc") => {
    const pts = [];
    const segs = 128;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    return new THREE.Line(geo, mat);
  };

  // Faint outer orbital crown guide for the 6 flower-planets
  const outerGuides = new THREE.Group();
  const outerRingA = makeGuideCircle(15.6, 0.055, "#7dd3fc");
  outerRingA.scale.set(1.02, 1, 0.84);
  outerGuides.add(outerRingA);
  const outerRingB = makeGuideCircle(17.8, 0.025, "#6366f1");
  outerRingB.rotation.x = 0.18;
  outerGuides.add(outerRingB);
  guidesGroup.add(outerGuides);

  // Lookup maps & Temporal Index (1973-2026)
  const themeById = new Map(data.themes.map((t) => [t.id, t]));
  const secondaryTagById = new Map((data.secondary_tags || []).map((t) => [t.id, t]));
  const caseById = new Map(data.cases.map((c) => [c.id, c]));
  const lawById = new Map(data.laws.map((l) => [l.id, l]));
  const casesByLaw = new Map();
  const yearDataMap = new Map();
  const themeYearsMap = new Map();

  const ensureYearRec = (yr) => {
    if (!yearDataMap.has(yr)) {
      yearDataMap.set(yr, {
        year: yr,
        cases: [],
        laws: [],
        themes: new Set(),
        caseThemes: new Set(),
        lawThemes: new Set(),
      });
    }
    return yearDataMap.get(yr);
  };
  const touchThemeYear = (tid, yr, isCase) => {
    if (!themeYearsMap.has(tid)) themeYearsMap.set(tid, new Map());
    const ym = themeYearsMap.get(tid);
    if (!ym.has(yr)) ym.set(yr, { cases: 0, laws: 0 });
    if (isCase) ym.get(yr).cases += 1;
    else ym.get(yr).laws += 1;
  };

  for (const c of data.cases) {
    if (c.legal_milestone_id) {
      if (!casesByLaw.has(c.legal_milestone_id)) casesByLaw.set(c.legal_milestone_id, []);
      casesByLaw.get(c.legal_milestone_id).push(c);
    }
    if (c.year) {
      const rec = ensureYearRec(c.year);
      rec.cases.push(c);
      for (const tid of c.themes || []) {
        rec.themes.add(tid);
        rec.caseThemes.add(tid);
        touchThemeYear(tid, c.year, true);
      }
    }
  }
  for (const l of data.laws) {
    if (l.year) {
      const rec = ensureYearRec(l.year);
      rec.laws.push(l);
      for (const tid of l.themes || []) {
        rec.themes.add(tid);
        rec.lawThemes.add(tid);
        touchThemeYear(tid, l.year, false);
      }
    }
  }

  const activeYears = Array.from(yearDataMap.keys()).sort((a, b) => a - b);
  const activeYearSet = new Set(activeYears);
  const MAJOR_DECADE_YEARS = new Set([1973, 1978, 1980, 1990, 2000, 2010, 2015, 2020, 2026]);
  const maxCaseYear = data.cases.reduce((mx, c) => Math.max(mx, Number(c.year) || TIMELINE_START), TIMELINE_START);
  const maxLawYear = data.laws.reduce((mx, l) => Math.max(mx, Number(l.year) || TIMELINE_START), TIMELINE_START);

  // Central Dual-Face Living Globe + Ascending 1973-2026 Law Spiral
  const worldRig = createGlobeAndSpiralRig({
    maxCaseYear,
    maxLawYear,
    activeYearSet,
    majorYears: MAJOR_DECADE_YEARS,
  });
  scene.add(worldRig.skyDome);
  scene.add(worldRig.starPoints);

  const astrolabeGroup = worldRig.rootGroup;
  astrolabeGroup.rotation.set(0.14, 0, -0.04);
  guidesGroup.add(astrolabeGroup);
  const astroRingGroup = worldRig.spiralGroup;

  const focusGuides = new THREE.Group();
  const lawGuideRing = makeGuideCircle(6.4, 0.2, "#38bdf8");
  lawGuideRing.position.y = 3.85;
  focusGuides.add(lawGuideRing);
  const caseGuideRing = makeGuideCircle(7.8, 0.16, "#f472b6");
  caseGuideRing.position.y = -2.35;
  focusGuides.add(caseGuideRing);
  const caseGuideRingOuter = makeGuideCircle(10.8, 0.09, "#f472b6");
  caseGuideRingOuter.position.y = -3.65;
  focusGuides.add(caseGuideRingOuter);
  const heroHaloRing = makeGuideCircle(3.2, 0.14, "#ffffff");
  heroHaloRing.rotation.x = Math.PI / 2 - 0.35;
  focusGuides.add(heroHaloRing);
  focusGuides.visible = false;
  guidesGroup.add(focusGuides);

  scene.add(guidesGroup);

  // Subtle ambient dust particles (dimmed cleanly in Daylight)
  const dustCount = 190;
  const dPos = new Float32Array(dustCount * 3);
  const dSize = new Float32Array(dustCount);
  const dPhase = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    const r = 10 + Math.random() * 34;
    const th = Math.random() * TAU;
    const ph = Math.acos(2 * Math.random() - 1);
    dPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    dPos[i * 3 + 1] = r * Math.cos(ph) * 0.72;
    dPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    dSize[i] = 0.06 + Math.random() * 0.14;
    dPhase[i] = Math.random() * TAU;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute("aSize", new THREE.BufferAttribute(dSize, 1));
  dustGeo.setAttribute("aPhase", new THREE.BufferAttribute(dPhase, 1));
  const dustMat = new THREE.ShaderMaterial({
    vertexShader: DOT_VERT,
    fragmentShader: DOT_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color("#9cc9ff") },
      uTime: { value: 0 },
      uOpacity: { value: 0.36 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uScale: { value: 1.6 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(dustGeo, dustMat));

  if (dom.brandSub) dom.brandSub.textContent = `${data.counts.themes} FIORI · ${data.counts.cases} CASI · ${data.counts.laws} NORME · 1973-2026`;

  // Create the 6 Theme Flower-Planets + Ascending Spiral Year Jewels
  const nodesRoot = new THREE.Group();
  scene.add(nodesRoot);

  const makeLabelEl = (className) => {
    const el = document.createElement("div");
    el.className = `node-label ${className}`;
    dom.labels.appendChild(el);
    return el;
  };

  const hitTargets = [];

  // Group consecutive active years into clusters so close jewels stagger gracefully on stems
  const yearClusterOffset = new Map();
  {
    let i = 0;
    while (i < activeYears.length) {
      let j = i;
      while (j + 1 < activeYears.length && activeYears[j + 1] === activeYears[j] + 1) j++;
      const len = j - i + 1;
      for (let k = 0; k < len; k++) {
        const yr = activeYears[i + k];
        if (len >= 3) {
          const pat = [
            { r: -0.36, y: 0.62 },
            { r: 0.64, y: 0.04 },
            { r: -0.26, y: -0.56 },
          ];
          yearClusterOffset.set(yr, pat[k % 3]);
        } else if (len === 2) {
          yearClusterOffset.set(yr, k === 0 ? { r: 0.34, y: 0.36 } : { r: -0.24, y: -0.32 });
        } else {
          yearClusterOffset.set(yr, { r: 0, y: 0.14 });
        }
      }
      i = j + 1;
    }
  }

  const YEAR_JEWEL_GEO = new THREE.OctahedronGeometry(1, 0);
  const YEAR_RING_GEO = new THREE.TorusGeometry(1.55, 0.06, 6, 32);
  const yearNodes = [];
  const yearNodeByYear = new Map();
  const stemPos = [];

  for (const yr of activeYears) {
    const rec = yearDataMap.get(yr);
    const hasCases = rec.cases.length > 0;
    const total = rec.cases.length + rec.laws.length;
    const sp = yearToSpiralPosition(yr);
    const angle = sp.angle;
    const off = yearClusterOffset.get(yr) || { r: 0, y: 0.14 };
    const jR = sp.radius + off.r * 0.72;
    const localPos = new THREE.Vector3(Math.cos(angle) * jR, sp.y + off.y * 0.55, Math.sin(angle) * jR);
    const ringAnchor = sp.pos.clone();
    stemPos.push(ringAnchor.x, ringAnchor.y, ringAnchor.z, localPos.x, localPos.y, localPos.z);

    const jewelColor = hasCases ? "#efff00" : yr === 1978 ? "#00f5d4" : LAW_COLOR;
    const jewelAccent = hasCases ? "#00f5d4" : "#bae6fd";
    const baseScale = 0.24 + Math.min(0.24, Math.log1p(total) * 0.068);

    const group = new THREE.Group();
    group.position.copy(localPos);

    const uniforms = {
      uColor: { value: new THREE.Color(jewelColor) },
      uAccent: { value: new THREE.Color(jewelAccent) },
      uOpacity: { value: 0.94 },
      uHighlight: { value: hasCases || yr === 1978 ? 0.35 : 0.08 },
      uTime: { value: 0 },
      uDayFactor: SHARED_DAY_UNIFORM,
    };
    const jewelMat = new THREE.ShaderMaterial({
      vertexShader: GLASS_PRISM_VERT,
      fragmentShader: GLASS_PRISM_FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const jewelMesh = new THREE.Mesh(YEAR_JEWEL_GEO, jewelMat);
    jewelMesh.scale.set(baseScale, baseScale * 1.32, baseScale);
    jewelMesh.renderOrder = 5;
    group.add(jewelMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(jewelColor),
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const selRing = new THREE.Mesh(YEAR_RING_GEO, ringMat);
    selRing.scale.setScalar(baseScale);
    selRing.rotation.x = Math.PI / 2;
    group.add(selRing);

    const haloMat = new THREE.SpriteMaterial({
      map: HALO_TEX,
      color: new THREE.Color(jewelColor),
      transparent: true,
      opacity: hasCases ? 0.56 : 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(baseScale * 5.6);
    group.add(halo);

    const hit = new THREE.Mesh(SHARED_HIT_GEO, SHARED_HIT_MAT);
    hit.scale.setScalar(0.46);
    group.add(hit);

    astroRingGroup.add(group);

    const DAY_MILESTONE_TITLES = {
      1973: "Psichiatria Democratica",
      1978: "Legge Basaglia (L. 180)",
      1980: "Proroga chiusura OP",
      1994: "Progetto Obiettivo",
      2014: "Chiusura OPG (L. 81)",
      2022: "Corte Cost. 22 · REMS",
    };
    const isMilestoneYr = Boolean(DAY_MILESTONE_TITLES[yr]);
    const lbl = makeLabelEl(`year-label${hasCases ? " has-cases" : ""}${isMilestoneYr ? " is-milestone" : ""}`);
    lbl.style.setProperty("--yr-c", jewelColor);
    lbl.innerHTML = isMilestoneYr
      ? `<span class="yr-pip"></span><span>${yr}</span><span class="yr-milestone-sub">${esc(DAY_MILESTONE_TITLES[yr])}</span>`
      : `<span class="yr-pip"></span><span>${yr}</span>`;

    const yn = {
      kind: "year",
      id: `year-${yr}`,
      year: yr,
      data: rec,
      color: jewelColor,
      angle,
      localPos,
      ringAnchor,
      baseScale,
      group,
      jewelMesh,
      selRing,
      ringMat,
      halo,
      haloMat,
      uniforms,
      hit,
      lbl,
      hitActive: true,
      curHighlight: 0,
      curScaleMul: 1,
    };
    hit.userData.node = yn;
    hitTargets.push(hit);
    yearNodes.push(yn);
    yearNodeByYear.set(yr, yn);
  }

  if (stemPos.length > 0) {
    const stemGeo = new THREE.BufferGeometry();
    stemGeo.setAttribute("position", new THREE.Float32BufferAttribute(stemPos, 3));
    const stemMat = new THREE.LineBasicMaterial({
      color: "#7dd3fc",
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    astroRingGroup.add(new THREE.LineSegments(stemGeo, stemMat));
  }

  // Decade marker labels along the ascending Spiral (1980, 1990, 2000, 2010, 2020, 2026 · OGGI)
  const decadeMarkers = [];
  for (const yr of [1980, 1990, 2000, 2010, 2020, 2026]) {
    if (yearNodeByYear.has(yr)) continue;
    const sp = yearToSpiralPosition(yr);
    const localPos = new THREE.Vector3(
      Math.cos(sp.angle) * (sp.radius + 0.62),
      sp.y + 0.12,
      Math.sin(sp.angle) * (sp.radius + 0.62)
    );
    const lbl = makeLabelEl("year-label is-decade");
    lbl.textContent = yr === 2026 ? "2026 · OGGI" : String(yr);
    decadeMarkers.push({ year: yr, localPos, lbl });
  }

  // Canonical hexagon slots putting Crisantemo (0 deg, far right - wide open in Giorno)
  // directly opposite Garofano (180 deg, far left) so no similar hues/shapes sit adjacent.
  const HEX_SLOT_BY_ID = {
    liberazione: 0,
    contenzione: 1,
    tortura: 2,
    morte: 3,
    elettroshock: 4,
    internamento: 5,
  };
  const positiveLibCount = data.cases.filter(
    (c) => (c.themes || []).includes("liberazione") && (c.relation_kind === "apertura" || c.flower === "giallo")
  ).length;

  const themeNodes = [];
  const totalThemes = Math.max(1, data.themes.length);
  data.themes.forEach((t, idx) => {
    const obj = createFlowerObject(t.species, t.color, t.accent, {
      hitRadius: 1.85,
      haloScale: 4.8,
      iridescence: 0.92,
      isHero: true,
    });
    nodesRoot.add(obj.group);

    // Balanced wide hexagonal crown for the 6 Flower-Planets:
    // Crisantemo at 0 deg (far right) opposite Garofano at 180 deg (far left)
    const slot = HEX_SLOT_BY_ID[t.id] ?? idx;
    const baseAngle = (slot / totalThemes) * TAU;
    const tier = slot % 2;
    const orbitRx = 16.6;
    const orbitRz = 10.2;
    const baseY = 0;
    const homePos = new THREE.Vector3(
      Math.cos(baseAngle) * orbitRx,
      -Math.sin(baseAngle) * 5.4,
      Math.sin(baseAngle) * orbitRz
    );
    obj.group.position.copy(homePos);

    const defaultMeta = `${t.cases_count} casi · ${t.laws_count} ${t.laws_count === 1 ? "norma" : "norme"}`;
    const lbl = makeLabelEl("theme-label");
    lbl.style.setProperty("--lbl-color", t.color);
    lbl.style.setProperty("--lbl-accent", t.accent);
    lbl.innerHTML = `<div class="lbl-species">${esc(t.species_label)}</div><div class="lbl-name">${esc(t.name)}</div><div class="lbl-meta">${defaultMeta}</div>`;
    const metaEl = lbl.querySelector(".lbl-meta");

    const node = {
      kind: "theme",
      id: t.id,
      data: t,
      obj,
      lbl,
      metaEl,
      defaultMeta,
      tier,
      baseAngle,
      orbitRx,
      orbitRz,
      baseY,
      homePos,
      targetPos: homePos.clone(),
      targetScale: 1.52,
      targetOpacity: 1,
      curOpacity: 1,
      targetBloom: 0.16,
      curBloom: 0.16,
      targetHighlight: 0,
      curHighlight: 0,
      spinOffset: idx * 1.05,
      labelOffsetY: -2.25,
    };
    obj.hit.userData.node = node;
    hitTargets.push(obj.hit);
    themeNodes.push(node);
  });

  // Unified visual spec for cases: every case adopts the active theme's flower species
  // (keeping acid-yellow glow to distinguish liberation/opening cases inside any theme)
  function caseVisualSpec(c, activeTheme = null) {
    const th = activeTheme || themeById.get((c.themes || [])[0]) || data.themes[0];
    const isOpen = c.relation_kind === "apertura" || c.flower === "giallo";
    return {
      species: th ? th.species : "lily",
      color: isOpen ? OPENING_COLOR : th ? th.color : "#38bdf8",
      accent: isOpen ? "#fff3a1" : th ? th.accent : "#bae6fd",
      label: isOpen ? `${th ? th.species_label : "Crisantemo"} · Apertura` : th ? th.species_label : "Caso",
    };
  }

  // Create Case mini glass flowers (reusing cached species geometries; synced to opened theme)
  const caseNodes = [];
  data.cases.forEach((c, idx) => {
    const sp = caseVisualSpec(c);
    const obj = createFlowerObject(sp.species, sp.color, sp.accent, {
      hitRadius: 1.35,
      haloScale: 2.9,
      iridescence: 0.72,
      isHero: false,
    });
    obj.group.visible = false;
    nodesRoot.add(obj.group);

    const lbl = makeLabelEl("orbit-label");
    lbl.style.setProperty("--lbl-color", sp.color);
    lbl.innerHTML = `<span class="yr">${esc(c.year)}</span><span class="txt">${esc(c.short_name)}</span>`;
    lbl.style.opacity = "0";

    const hitIndex = hitTargets.length;
    const node = {
      kind: "case",
      id: c.id,
      data: c,
      curSpecies: sp.species,
      color: sp.color,
      accent: sp.accent,
      speciesLabel: sp.label,
      obj,
      lbl,
      hitIndex,
      targetPos: new THREE.Vector3(0, -10, 0),
      targetScale: 0.001,
      targetOpacity: 0,
      curOpacity: 0,
      targetBloom: 0.15,
      curBloom: 0.15,
      targetHighlight: 0,
      curHighlight: 0,
      spinOffset: idx * 0.6,
      labelOffsetY: -1.1,
    };
    obj.hit.userData.node = node;
    hitTargets.push(obj.hit);
    caseNodes.push(node);
  });

  function syncCaseVisualForTheme(cn, theme) {
    const sp = caseVisualSpec(cn.data, theme);
    if (cn.curSpecies === sp.species && cn.color === sp.color && cn.accent === sp.accent) return;
    const oldObj = cn.obj;
    const pos = oldObj.group.position.clone();
    const rot = oldObj.group.rotation.clone();
    const sc = oldObj.group.scale.x;
    const vis = oldObj.group.visible;

    nodesRoot.remove(oldObj.group);
    oldObj.disposeMaterials();

    const newObj = createFlowerObject(sp.species, sp.color, sp.accent, {
      hitRadius: 1.35,
      haloScale: 2.9,
      iridescence: 0.72,
      isHero: false,
    });
    newObj.group.position.copy(pos);
    newObj.group.rotation.copy(rot);
    newObj.group.scale.setScalar(sc);
    newObj.group.visible = vis;
    newObj.setOpacity(cn.curOpacity, cn.curHighlight);
    newObj.hit.userData.node = cn;

    nodesRoot.add(newObj.group);
    hitTargets[cn.hitIndex] = newObj.hit;

    cn.obj = newObj;
    cn.curSpecies = sp.species;
    cn.color = sp.color;
    cn.accent = sp.accent;
    cn.speciesLabel = sp.label;
    cn.lbl.style.setProperty("--lbl-color", sp.color);
  }

  // Create Law glass steles
  const lawNodes = [];
  data.laws.forEach((l, idx) => {
    const primaryTheme = themeById.get((l.themes || [])[0]);
    const isLandmark = [1978, 2014, 2015, 2018, 2022].includes(l.year) || l.id === "law-1975-354" || l.id === "law-1974-110";
    const obj = createLawObject(LAW_COLOR, primaryTheme ? primaryTheme.accent : LAW_ACCENT);
    obj.group.visible = false;
    nodesRoot.add(obj.group);

    const lbl = makeLabelEl("orbit-label");
    lbl.style.setProperty("--lbl-color", LAW_COLOR);
    lbl.innerHTML = `<span class="yr">${esc(l.year)}</span><span class="txt">${esc(l.short_title)}</span>`;
    lbl.style.opacity = "0";

    const node = {
      kind: "law",
      id: l.id,
      data: l,
      color: LAW_COLOR,
      accent: primaryTheme ? primaryTheme.accent : LAW_ACCENT,
      isLandmark,
      obj,
      lbl,
      targetPos: new THREE.Vector3(0, 10, 0),
      targetScale: 0.001,
      targetOpacity: 0,
      curOpacity: 0,
      targetHighlight: 0,
      curHighlight: 0,
      spinOffset: idx * 0.5,
      labelOffsetY: 1.08,
    };
    obj.hit.userData.node = node;
    hitTargets.push(obj.hit);
    lawNodes.push(node);
  });

  const themeNodeById = new Map(themeNodes.map((n) => [n.id, n]));
  const caseNodeById = new Map(caseNodes.map((n) => [n.id, n]));
  const lawNodeById = new Map(lawNodes.map((n) => [n.id, n]));

  // Precompute Solo Leggi positions anchored cleanly above each law's exact year on the Astrolabe
  const lawAstrolabeStemPos = [];
  function buildLawAstrolabePositions() {
    astrolabeGroup.updateMatrixWorld(true);
    const byYear = new Map();
    for (const ln of lawNodes) {
      const y = ln.data.year || 1975;
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(ln);
    }
    const localPt = new THREE.Vector3();
    for (const [yr, list] of byYear.entries()) {
      list.sort((a, b) => a.data.title.localeCompare(b.data.title));
      const sp = yearToSpiralPosition(yr);
      const baseA = sp.angle;
      const baseR = sp.radius;
      const baseY = sp.y;
      const yn = yearNodeByYear.get(yr);
      const anchor = yn ? yn.localPos.clone() : sp.pos.clone();
      const n = list.length;
      if (n === 1) {
        localPt.set(Math.cos(baseA) * (baseR + 0.35), baseY + 1.85, Math.sin(baseA) * (baseR + 0.35));
        list[0].astroLocalPos = localPt.clone();
        lawAstrolabeStemPos.push(anchor.x, anchor.y, anchor.z, localPt.x, localPt.y, localPt.z);
      } else {
        const perRow = n > 12 ? 5 : n > 7 ? 4 : 3;
        list.forEach((ln, idx) => {
          const row = Math.floor(idx / perRow);
          const col = idx % perRow;
          const rowCount = Math.min(perRow, n - row * perRow);
          const spread = (col - (rowCount - 1) / 2) * (n > 12 ? 0.125 : 0.145);
          const a = baseA + spread + (row % 2) * 0.032;
          const r = baseR + 0.85 + row * 1.25 + (col % 2) * 0.22;
          const y = baseY + 1.55 + row * 1.25 + (col % 2) * 0.24;
          localPt.set(Math.cos(a) * r, y, Math.sin(a) * r);
          ln.astroLocalPos = localPt.clone();
          lawAstrolabeStemPos.push(anchor.x, anchor.y, anchor.z, localPt.x, localPt.y, localPt.z);
        });
      }
    }
  }
  buildLawAstrolabePositions();

  const lawStemsGeo = new THREE.BufferGeometry();
  lawStemsGeo.setAttribute("position", new THREE.Float32BufferAttribute(lawAstrolabeStemPos, 3));
  const lawStemsMat = new THREE.LineBasicMaterial({
    color: "#38bdf8",
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lawStemsLines = new THREE.LineSegments(lawStemsGeo, lawStemsMat);
  lawStemsLines.visible = false;
  astroRingGroup.add(lawStemsLines);

  // Dynamic Arc & Pulse Layer
  const arcsGroup = new THREE.Group();
  scene.add(arcsGroup);
  let activeArcLines = [];
  let activePulses = []; // { curve, speed, phase, color }
  let pulsePoints = null;

  function clearArcs() {
    for (const ln of activeArcLines) {
      arcsGroup.remove(ln);
      ln.geometry.dispose();
      ln.material.dispose();
    }
    activeArcLines = [];
    activePulses = [];
    if (pulsePoints) {
      arcsGroup.remove(pulsePoints);
      pulsePoints.geometry.dispose();
      pulsePoints.material.dispose();
      pulsePoints = null;
    }
  }

  function computeBezierMid(p0, p1, bend, outMid) {
    outMid.copy(p0).add(p1).multiplyScalar(0.5);
    const dist = p0.distanceTo(p1);
    const rx = outMid.x;
    const ry = outMid.y;
    const rz = outMid.z;
    const lenSq = rx * rx + ry * ry + rz * rz;
    if (lenSq > 0.001) {
      const inv = 1 / Math.sqrt(lenSq);
      const k = bend * clamp(dist / 10, 0.4, 1.8);
      outMid.x += rx * inv * k;
      outMid.y += ry * inv * k + bend * 0.32;
      outMid.z += rz * inv * k;
    } else {
      outMid.y += bend * 0.65;
    }
    return outMid;
  }

  function addArc(p0, p1, colorHex, opacity, bend = 2.2, pulses = 0, pulseSpeed = 0.28, tubeRadius = 0, liveEndpoints = null) {
    const mid = computeBezierMid(p0, p1, bend, new THREE.Vector3());
    const curve = new THREE.QuadraticBezierCurve3(p0.clone(), mid, p1.clone());
    if (tubeRadius > 0) {
      const tGeo = new THREE.TubeGeometry(curve, 44, tubeRadius, 6, false);
      const tMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(colorHex).lerp(new THREE.Color("#ffffff"), 0.2),
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(tGeo, tMat);
      mesh.renderOrder = 6;
      arcsGroup.add(mesh);
      activeArcLines.push(mesh);
    } else {
      const segs = 36;
      const pts = curve.getPoints(segs);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(colorHex),
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(geo, mat);
      if (liveEndpoints) {
        line.userData.live = { ...liveEndpoints, bend, curve, segs };
      }
      arcsGroup.add(line);
      activeArcLines.push(line);
    }
    for (let i = 0; i < pulses; i++) {
      activePulses.push({
        curve,
        speed: pulseSpeed,
        phase: i / pulses + Math.random() * 0.15,
        color: new THREE.Color(colorHex),
      });
    }
  }

  function finalizePulses() {
    if (activePulses.length === 0) return;
    const n = activePulses.length;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const p = activePulses[i].curve.getPoint(0);
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      const c = activePulses[i].color.clone().lerp(new THREE.Color("#ffffff"), 0.55);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.42,
      map: HALO_TEX,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    pulsePoints = new THREE.Points(geo, mat);
    pulsePoints.renderOrder = 8;
    arcsGroup.add(pulsePoints);
  }

  /* ------------------------------------------------------------------------ */
  /*  App State & Layout Engine                                               */
  /* ------------------------------------------------------------------------ */

  const state = {
    mode: "themes", // "themes" | "laws" | "network"
    focusedThemeId: null,
    selectedYear: null, // number | null (Astrolabe year focus in themes/laws/network)
    selectedNode: null,
    hoveredNode: null,
    yearFilter: "all", // filter inside focusedThemeId
    showLaws: true,
    showCases: true,
    showAllLabels: false,
    autoSpin: false,
    interacted: false,
    stepList: [],
    linkedIds: new Set(),
    litYears: new Map(), // year -> colorHex (lit on Astrolabe by hovered/focused theme or law)
    bridgeLawId: null,
  };

  // Live flower orbital revolution around the central Astrolabe
  let orbitPhase = 0;
  let orbitVelocity = 0;

  function computeThemeOrbitPos(tn, phase, out) {
    const a = tn.baseAngle + phase;
    out.set(Math.cos(a) * tn.orbitRx, -Math.sin(a) * 5.4, Math.sin(a) * tn.orbitRz);
    return out;
  }

  // Astrolabe & Globe transform targets
  const astroAnim = {
    targetScale: 1.0,
    targetRotX: 0.14,
    targetRotZ: -0.04,
    targetCoreOpacity: 0.94,
    curCoreOpacity: 0.94,
  };

  // Camera spherical coordinates
  const cam = {
    theta: 0.06,
    phi: 1.24,
    radius: 37.5,
    target: new THREE.Vector3(0, -0.35, 0),
    curTheta: 0.06,
    curPhi: 1.24,
    curRadius: 41.0,
    curTarget: new THREE.Vector3(0, -0.35, 0),
    drawerOffset: 0,
    targetBgTint: new THREE.Color("#1d4ed8"),
  };

  function setAccentColor(hex) {
    document.documentElement.style.setProperty("--accent", hex);
    cam.targetBgTint.set(hex);
  }

  function getYearWorldPos(yn, out = new THREE.Vector3()) {
    return yn.group.getWorldPosition(out);
  }

  function swingCameraToward(worldPos) {
    if (worldPos.x === 0 && worldPos.z === 0) return;
    const desired = -Math.atan2(worldPos.x, worldPos.z);
    let diff = desired - cam.theta;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    cam.theta += diff * 0.88;
  }

  // Render bottom Astrolabe timeline strip (no-op when decluttered)
  function renderTimelineDock() {
    if (!dom.timelineYears) return;
    const pills = [
      `<button class="tl-chip ${state.selectedYear === null ? "active" : ""}" data-tl-yr="all" type="button">Tutti</button>`,
      ...activeYears.map((yr) => {
        const rec = yearDataMap.get(yr);
        const hasC = rec.cases.length > 0;
        const hasL = rec.laws.length > 0;
        const isAct = state.selectedYear === yr;
        const dots = `<span class="tl-dots">${hasC ? `<span class="tl-dot-c" title="${rec.cases.length} ${rec.cases.length === 1 ? "caso" : "casi"}"></span>` : ""}${hasL ? `<span class="tl-dot-l" title="${rec.laws.length} ${rec.laws.length === 1 ? "norma" : "norme"}"></span>` : ""}</span>`;
        return `<button class="tl-chip ${hasC ? "is-case-year" : ""} ${isAct ? "active" : ""}" data-tl-yr="${yr}" type="button">${yr}${dots}</button>`;
      }),
    ];
    dom.timelineYears.innerHTML = pills.join("");
    dom.timelineYears.querySelectorAll(".tl-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const v = btn.dataset.tlYr;
        if (v === "all") {
          clearSelectedYear();
        } else {
          const yr = Number(v);
          if (state.selectedYear === yr && !dom.drawer.classList.contains("hidden")) {
            clearSelectedYear();
          } else {
            selectYear(yr);
          }
        }
      });
    });
    const activeChip = dom.timelineYears.querySelector(".tl-chip.active");
    if (activeChip && state.selectedYear !== null) {
      activeChip.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }

  function rebuildArcs() {
    clearArcs();
    state.linkedIds.clear();
    state.litYears.clear();
    astrolabeGroup.updateMatrixWorld(true);

    if (state.focusedThemeId) {
      const hero = themeNodeById.get(state.focusedThemeId);
      const t = hero.data;
      const center = hero.targetPos;

      // Light up this theme's active years on the surrounding Astrolabe ring & project subtle radial beams
      const ym = themeYearsMap.get(t.id);
      if (ym) {
        for (const [yr, cnt] of ym.entries()) {
          const yn = yearNodeByYear.get(yr);
          if (!yn) continue;
          const col = cnt.cases > 0 ? t.color : LAW_COLOR;
          state.litYears.set(yr, col);
          const wp = getYearWorldPos(yn, new THREE.Vector3());
          const isYrMatch =
            state.yearFilter === String(yr) || (state.yearFilter === "1978+" && yr >= 1978);
          addArc(
            center,
            wp,
            col,
            isYrMatch ? 0.62 : 0.14,
            0.4,
            isYrMatch ? 3 : 0,
            0.22,
            0,
            { getA: () => hero.obj.group.position, getB: () => getYearWorldPos(yn, new THREE.Vector3()) }
          );
        }
      }

      for (const ln of lawNodes) {
        if (ln.targetOpacity < 0.2 || ln.id === state.bridgeLawId) continue;
        const isSel = state.selectedNode === ln;
        addArc(center, ln.targetPos, LAW_COLOR, isSel ? 0.85 : 0.22, 1.4, isSel ? 5 : 1, 0.22);
      }
      for (const cn of caseNodes) {
        if (cn.targetOpacity < 0.2) continue;
        const isSel = state.selectedNode === cn;
        const isOpen = cn.data.relation_kind === "apertura" || cn.data.flower === "giallo";
        addArc(center, cn.targetPos, isOpen ? OPENING_COLOR : FRACTURE_COLOR, isSel ? 0.82 : 0.2, -1.2, isSel ? 4 : 0, 0.24);
      }

      // Highlight direct 2-color Fracture (#ff2e63) vs Opening (#efff00) arc when a case or law is selected
      const active = state.selectedNode || state.hoveredNode;
      if (active && active.kind === "case") {
        const lid = active.data.legal_milestone_id;
        const ln = lid ? lawNodeById.get(lid) : null;
        if (ln && ln.targetOpacity > 0.2) {
          const isOpen = active.data.relation_kind === "apertura" || active.data.flower === "giallo";
          addArc(ln.targetPos, active.targetPos, isOpen ? OPENING_COLOR : FRACTURE_COLOR, 0.78, 2.8, 14, 0.34, 0.048);
          state.linkedIds.add(ln.id);
        }
      } else if (active && active.kind === "law") {
        const linked = casesByLaw.get(active.id) || [];
        for (const c of linked) {
          const cn = caseNodeById.get(c.id);
          if (cn && cn.targetOpacity > 0.2) {
            const isOpen = c.relation_kind === "apertura" || c.flower === "giallo";
            addArc(active.targetPos, cn.targetPos, isOpen ? OPENING_COLOR : FRACTURE_COLOR, 0.68, 2.4, 7, 0.28, 0.035);
            state.linkedIds.add(cn.id);
          }
        }
      }
      finalizePulses();
      return;
    }

    if (state.mode === "laws") {
      const activeLaw =
        state.selectedNode?.kind === "law"
          ? state.selectedNode
          : state.hoveredNode?.kind === "law"
          ? state.hoveredNode
          : null;
      if (state.selectedYear !== null) {
        state.litYears.set(state.selectedYear, "#efff00");
      }
      if (activeLaw) {
        if (activeLaw.data.year) state.litYears.set(activeLaw.data.year, LAW_COLOR);
        const myThemes = new Set(activeLaw.data.themes || []);
        for (const other of lawNodes) {
          if (other === activeLaw) continue;
          const shared = (other.data.themes || []).filter((tid) => myThemes.has(tid));
          if (shared.length > 0) {
            const th = themeById.get(shared[0]);
            addArc(
              activeLaw.targetPos,
              other.targetPos,
              th ? th.color : LAW_COLOR,
              clamp(0.28 + shared.length * 0.2, 0.28, 0.85),
              -2.2,
              2,
              0.22
            );
            state.linkedIds.add(other.id);
          }
        }
      }
      finalizePulses();
      return;
    }

    // "themes" or "network": Year-to-Flowers OR Flower-to-Years temporal beams!
    const focusYear =
      state.hoveredNode?.kind === "year"
        ? state.hoveredNode.year
        : state.selectedYear;

    if (focusYear !== null && state.hoveredNode?.kind !== "theme") {
      const yn = yearNodeByYear.get(focusYear);
      const rec = yearDataMap.get(focusYear);
      if (yn && rec) {
        state.litYears.set(focusYear, yn.color);
        const yPos = getYearWorldPos(yn, new THREE.Vector3());
        for (const tid of rec.themes) {
          const tn = themeNodeById.get(tid);
          if (!tn) continue;
          const hasCases = rec.caseThemes.has(tid);
          const hasLaws = rec.lawThemes.has(tid);
          const col = hasCases ? tn.data.color : LAW_COLOR;
          addArc(
            yPos,
            tn.obj.group.position,
            col,
            hasCases && hasLaws ? 0.72 : 0.54,
            1.6,
            hasCases ? 4 : 2,
            0.26,
            0,
            { getA: () => getYearWorldPos(yn, new THREE.Vector3()), getB: () => tn.obj.group.position }
          );
          if (hasCases && hasLaws) {
            addArc(
              yPos,
              tn.obj.group.position,
              LAW_COLOR,
              0.38,
              -1.1,
              2,
              0.22,
              0,
              { getA: () => getYearWorldPos(yn, new THREE.Vector3()), getB: () => tn.obj.group.position }
            );
          }
        }
      }
      finalizePulses();
      return;
    }

    // Hovered theme flower -> shoot temporal beams directly into all of its active years on the Astrolabe!
    if (state.hoveredNode?.kind === "theme") {
      const tn = state.hoveredNode;
      const ym = themeYearsMap.get(tn.id);
      if (ym) {
        for (const [yr, cnt] of ym.entries()) {
          const yn = yearNodeByYear.get(yr);
          if (!yn) continue;
          const hasC = cnt.cases > 0;
          const hasL = cnt.laws > 0;
          const col = hasC ? tn.data.color : LAW_COLOR;
          state.litYears.set(yr, col);
          const yPos = getYearWorldPos(yn, new THREE.Vector3());
          addArc(
            tn.obj.group.position,
            yPos,
            col,
            hasC ? 0.68 : 0.56,
            1.5,
            hasC ? 3 : 2,
            0.26,
            0,
            { getA: () => tn.obj.group.position, getB: () => getYearWorldPos(yn, new THREE.Vector3()) }
          );
          if (hasC && hasL) {
            addArc(
              tn.obj.group.position,
              yPos,
              LAW_COLOR,
              0.42,
              -0.9,
              1,
              0.22,
              0,
              { getA: () => tn.obj.group.position, getB: () => getYearWorldPos(yn, new THREE.Vector3()) }
            );
          }
        }
      }
      if (state.mode === "network") {
        for (const lk of data.theme_links) {
          if (lk.source !== tn.id && lk.target !== tn.id) continue;
          const a = themeNodeById.get(lk.source);
          const b = themeNodeById.get(lk.target);
          if (!a || !b) continue;
          const strength = clamp(lk.shared_cases / 12, 0.2, 1);
          const col = tn.id === lk.source ? a.data.color : b.data.color;
          addArc(
            a.obj.group.position,
            b.obj.group.position,
            col,
            0.24 + strength * 0.36,
            1.6,
            Math.max(1, Math.round(strength * 3)),
            0.16,
            0,
            { getA: () => a.obj.group.position, getB: () => b.obj.group.position }
          );
        }
      }
      finalizePulses();
      return;
    }

    if (state.mode === "network") {
      for (const lk of data.theme_links) {
        if (lk.shared_cases < 2) continue;
        const a = themeNodeById.get(lk.source);
        const b = themeNodeById.get(lk.target);
        if (!a || !b) continue;
        const strength = clamp(lk.shared_cases / 12, 0.2, 1);
        const isOpenLink = lk.source === "liberazione" || lk.target === "liberazione";
        addArc(
          a.obj.group.position,
          b.obj.group.position,
          isOpenLink ? OPENING_COLOR : FRACTURE_COLOR,
          0.16 + strength * 0.34,
          1.5,
          1,
          0.16,
          0,
          { getA: () => a.obj.group.position, getB: () => b.obj.group.position }
        );
      }
      finalizePulses();
      return;
    }

    // Overview subtle 2-color bridge filaments from excavated years on the Spiral to the 6 Planets
    const recentYears = activeYears.filter((yr) => (yearDataMap.get(yr)?.cases.length || 0) > 0);
    for (const tn of themeNodes) {
      const ym = themeYearsMap.get(tn.id);
      if (!ym) continue;
      let bestYr = null;
      let bestCnt = 0;
      for (const yr of recentYears) {
        const cnt = ym.get(yr)?.cases || 0;
        if (cnt > bestCnt) {
          bestCnt = cnt;
          bestYr = yr;
        }
      }
      const yn = bestYr ? yearNodeByYear.get(bestYr) : null;
      if (!yn) continue;
      const isOpenPlanet = tn.id === "liberazione";
      addArc(
        getYearWorldPos(yn, new THREE.Vector3()),
        tn.obj.group.position,
        isOpenPlanet ? OPENING_COLOR : FRACTURE_COLOR,
        0.24,
        1.4,
        2,
        0.18,
        0,
        { getA: () => getYearWorldPos(yn, new THREE.Vector3()), getB: () => tn.obj.group.position }
      );
    }
    finalizePulses();
  }

  function applyLayout(moveCamera = true) {
    state.bridgeLawId = null;

    // Reset all visibility targets
    for (const tn of themeNodes) {
      computeThemeOrbitPos(tn, orbitPhase, tn.targetPos);
      tn.targetScale = 1.52;
      tn.targetOpacity = state.mode === "laws" ? 0 : 1;
      tn.targetBloom = 0.16;
      tn.targetHighlight = 0;
      tn.lbl.classList.remove("is-hero");
      tn.labelOffsetY = -2.25;
      if (tn.metaEl) tn.metaEl.textContent = tn.defaultMeta;
    }
    for (const cn of caseNodes) {
      cn.targetOpacity = 0;
      cn.targetScale = 0.001;
      cn.targetBloom = 0.15;
      cn.targetHighlight = 0;
    }
    for (const ln of lawNodes) {
      ln.targetOpacity = 0;
      ln.targetScale = 0.001;
      ln.targetHighlight = 0;
    }

    outerGuides.visible = !state.focusedThemeId && state.mode !== "laws";
    focusGuides.visible = Boolean(state.focusedThemeId);
    lawStemsLines.visible = !state.focusedThemeId && state.mode === "laws";
    astrolabeGroup.visible = true;

    dom.modeBtns.forEach((b) => b.classList.toggle("active", !state.focusedThemeId && b.dataset.mode === state.mode));

    if (state.focusedThemeId) {
      const hero = themeNodeById.get(state.focusedThemeId);
      const t = hero.data;
      setAccentColor(t.color);

      astroAnim.targetScale = 1.48;
      astroAnim.targetRotX = 0.07;
      astroAnim.targetRotZ = 0.0;
      astroAnim.targetCoreOpacity = 0.0;

      dom.backBtn.classList.remove("hidden");
      dom.brandDot.style.background = t.color;
      dom.brandDot.style.boxShadow = `0 0 18px ${t.color}`;
      dom.brandDot.textContent = "✿";
      dom.brandTitle.textContent = t.name;
      if (dom.brandSub) dom.brandSub.textContent = `${t.species_label.toUpperCase()} · ${t.cases_count} CASI · ${t.laws_count} ${t.laws_count === 1 ? "NORMA" : "NORME"}`;
      dom.casesChipDot.style.background = t.color;
      dom.casesChipDot.style.boxShadow = `0 0 8px ${t.color}`;
      if (dom.hint) dom.hint.classList.add("hidden");
      if (dom.timelineDock) dom.timelineDock.classList.add("hidden");
      dom.focusDock.classList.remove("hidden");

      // Push other 11 flowers softly into distant ghost field
      for (const tn of themeNodes) {
        if (tn === hero) {
          tn.targetPos.set(0, 0.45, 0);
          tn.targetScale = 2.35;
          tn.targetOpacity = 1;
          tn.targetBloom = 0.72;
          tn.targetHighlight = 0.4;
          tn.lbl.classList.add("is-hero");
          tn.labelOffsetY = -2.95;
        } else {
          computeThemeOrbitPos(tn, orbitPhase, tn.targetPos).multiplyScalar(2.35);
          tn.targetScale = 0.9;
          tn.targetOpacity = 0.03;
          tn.targetBloom = 0;
        }
      }

      // Filter theme's laws & cases
      const matchYear = (yr) => {
        if (state.yearFilter === "all") return true;
        if (state.yearFilter === "1978+") return yr >= 1978;
        return String(yr) === state.yearFilter;
      };

      const tLaws = lawNodes
        .filter((ln) => (ln.data.themes || []).includes(t.id) && matchYear(ln.data.year))
        .sort((a, b) => a.data.year - b.data.year || a.data.title.localeCompare(b.data.title));

      const isDayFocusLib = t.id === "liberazione" && dayNightCtrl.getVisualState().isDayVisual;
      const tCases = caseNodes
        .filter((cn) => {
          if (!(cn.data.themes || []).includes(t.id) || !matchYear(cn.data.year)) return false;
          if (isDayFocusLib) return cn.data.relation_kind === "apertura" || cn.data.flower === "giallo";
          return true;
        })
        .sort((a, b) => String(a.data.date).localeCompare(String(b.data.date)));

      dom.countLawsChip.textContent = `${tLaws.length} ${tLaws.length === 1 ? "norma" : "norme"}`;
      dom.countCasesChip.textContent = `${tCases.length} ${tCases.length === 1 ? "caso" : "casi"}`;

      // Arrange upper Law halo ring(s)
      const lawR = tLaws.length > 10 ? 7.6 : 6.2;
      lawGuideRing.scale.setScalar(lawR / 6.4);
      lawGuideRing.material.opacity = state.showLaws ? 0.22 : 0.04;
      if (state.showLaws) {
        const splitLaws = tLaws.length > 16;
        const innerCount = splitLaws ? Math.ceil(tLaws.length / 2) : tLaws.length;
        tLaws.forEach((ln, i) => {
          const isOuter = splitLaws && i >= innerCount;
          const idx = isOuter ? i - innerCount : i;
          const total = isOuter ? tLaws.length - innerCount : innerCount;
          const r = isOuter ? lawR + 2.4 : lawR;
          const y = isOuter ? 5.05 : 3.85;
          const a = (idx / Math.max(1, total)) * TAU - Math.PI / 2;
          ln.targetPos.set(Math.cos(a) * r, y, Math.sin(a) * r);
          ln.targetScale = ln === state.selectedNode ? 1.48 : 0.92;
          ln.targetOpacity = 0.96;
          ln.targetHighlight = ln === state.selectedNode ? 0.9 : 0.1;
        });
      }

      // Arrange lower Case halo ring(s)
      const splitCases = tCases.length > 18;
      const caseR1 = tCases.length > 12 ? 8.0 : 7.0;
      const caseR2 = 10.9;
      caseGuideRing.scale.setScalar(caseR1 / 7.8);
      caseGuideRing.material.color.set(t.color);
      caseGuideRing.material.opacity = state.showCases ? 0.18 : 0.03;
      caseGuideRingOuter.visible = splitCases;
      caseGuideRingOuter.material.color.set(t.color);
      caseGuideRingOuter.material.opacity = state.showCases ? 0.1 : 0.02;

      if (state.showCases) {
        const innerN = splitCases ? 16 : tCases.length;
        tCases.forEach((cn, i) => {
          syncCaseVisualForTheme(cn, t);
          const isOuter = splitCases && i >= innerN;
          const idx = isOuter ? i - innerN : i;
          const total = isOuter ? tCases.length - innerN : innerN;
          const r = isOuter ? caseR2 : caseR1;
          const y = isOuter ? -3.65 : -2.35;
          const a = (idx / Math.max(1, total)) * TAU - Math.PI / 2 + (isOuter ? 0.15 : 0);
          cn.targetPos.set(Math.cos(a) * r, y, Math.sin(a) * r);
          const isSel = cn === state.selectedNode;
          cn.targetScale = isSel ? 1.28 : 0.56;
          cn.targetOpacity = 0.96;
          cn.targetBloom = isSel ? 1.0 : 0.25;
          cn.targetHighlight = isSel ? 0.95 : 0.05;
        });
      }

      // If selected case links to a law outside this theme's direct laws, float it cleanly as a bridge crystal
      if (state.selectedNode?.kind === "case") {
        const lid = state.selectedNode.data.legal_milestone_id;
        const ln = lid ? lawNodeById.get(lid) : null;
        if (ln && ln.targetOpacity < 0.2) {
          state.bridgeLawId = ln.id;
          const cp = state.selectedNode.targetPos;
          const dir = new THREE.Vector3(cp.x, 0, cp.z).normalize();
          if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
          ln.targetPos.set(dir.x * (lawR + 1.4), 5.0, dir.z * (lawR + 1.4));
          ln.targetScale = 1.18;
          ln.targetOpacity = 0.94;
          ln.targetHighlight = 0.75;
        }
      }

      state.stepList = [...(state.showCases ? tCases : []), ...(state.showLaws ? tLaws : [])];
      heroHaloRing.material.color.set(t.accent);

      if (moveCamera) {
        cam.phi = 1.18;
        cam.radius = splitCases ? 29.0 : tCases.length > 10 || tLaws.length > 10 ? 25.5 : 23.2;
        cam.target.set(0, -0.35, 0);
      }
    } else if (state.mode === "laws") {
      setAccentColor("#38bdf8");
      astroAnim.targetScale = 1.0;
      astroAnim.targetRotX = 0.14;
      astroAnim.targetRotZ = -0.04;
      astroAnim.targetCoreOpacity = 0.72;

      dom.backBtn.classList.add("hidden");
      dom.brandDot.style.background = "#38bdf8";
      dom.brandDot.style.boxShadow = "0 0 18px rgba(56,189,248,0.5)";
      dom.brandDot.textContent = "§";
      dom.brandTitle.textContent = state.selectedYear ? `SOLO LEGGI · ${state.selectedYear}` : "SOLO LEGGI · 1973-2026";
      if (dom.brandSub) dom.brandSub.textContent = `${data.counts.laws} NORME E SENTENZE · SPIRALE CRONOLOGICA`;
      dom.focusDock.classList.add("hidden");
      if (dom.timelineDock) dom.timelineDock.classList.add("hidden");
      if (dom.hint) dom.hint.classList.add("hidden");

      // Transform each law's astrolabe local pos into world pos under the resting astrolabe transform
      const restMat = new THREE.Matrix4().compose(
        new THREE.Vector3(0, 0, 0),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(astroAnim.targetRotX, 0, astroAnim.targetRotZ)),
        new THREE.Vector3(1, 1, 1)
      );
      for (const ln of lawNodes) {
        ln.targetPos.copy(ln.astroLocalPos).applyMatrix4(restMat);
        const isSel = ln === state.selectedNode;
        const yrMatch = state.selectedYear === null || ln.data.year === state.selectedYear;
        ln.targetScale = isSel ? 1.52 : yrMatch ? (ln.isLandmark ? 1.08 : 0.78) : 0.56;
        ln.targetOpacity = yrMatch ? 0.96 : 0.16;
        ln.targetHighlight = isSel ? 0.95 : state.selectedYear !== null && yrMatch ? 0.65 : ln.isLandmark ? 0.28 : 0;
      }
      state.stepList = [...lawNodes].sort((a, b) => a.data.year - b.data.year);
      if (moveCamera) {
        cam.phi = 1.18;
        cam.radius = 29.5;
        cam.target.set(0, 1.35, 0);
      }
    } else {
      // "themes" or "network" around the Central Living Globe & Spiral
      astroAnim.targetScale = 1.0;
      astroAnim.targetRotX = 0.14;
      astroAnim.targetRotZ = -0.04;
      astroAnim.targetCoreOpacity = state.selectedYear !== null ? 0.98 : 0.94;

      dom.backBtn.classList.add("hidden");
      dom.focusDock.classList.add("hidden");
      if (dom.timelineDock) dom.timelineDock.classList.add("hidden");
      if (dom.hint) dom.hint.classList.add("hidden");

      if (state.selectedYear !== null) {
        const rec = yearDataMap.get(state.selectedYear);
        const hasC = rec && rec.cases.length > 0;
        setAccentColor(hasC ? "#00f5d4" : "#38bdf8");
        dom.brandDot.style.background = hasC ? "#efff00" : "#38bdf8";
        dom.brandDot.style.boxShadow = hasC ? "0 0 18px rgba(239,255,0,0.45)" : "0 0 18px rgba(56,189,248,0.5)";
        dom.brandDot.textContent = String(state.selectedYear).slice(2);
        dom.brandTitle.textContent = `ANNO ${state.selectedYear}`;
        if (dom.brandSub) {
          dom.brandSub.textContent = rec
            ? `${rec.cases.length} ${rec.cases.length === 1 ? "CASO" : "CASI"} · ${rec.laws.length} ${rec.laws.length === 1 ? "NORMA" : "NORME"}`
            : "SPIRALE 1973-2026";
        }

        for (const tn of themeNodes) {
          const ym = themeYearsMap.get(tn.id);
          const stat = ym ? ym.get(state.selectedYear) : null;
          if (stat && (stat.cases > 0 || stat.laws > 0)) {
            tn.targetOpacity = 1.0;
            tn.targetScale = 1.48;
            tn.targetBloom = 0.56;
            tn.targetHighlight = 0.36;
            if (tn.metaEl) {
              const parts = [];
              if (stat.cases > 0) parts.push(`${stat.cases} ${stat.cases === 1 ? "caso" : "casi"}`);
              if (stat.laws > 0) parts.push(`${stat.laws} ${stat.laws === 1 ? "norma" : "norme"}`);
              tn.metaEl.textContent = `${parts.join(" · ")} nel ${state.selectedYear}`;
            }
          } else {
            tn.targetOpacity = 0.13;
            tn.targetScale = 1.0;
            tn.targetBloom = 0.0;
            tn.targetHighlight = 0.0;
          }
        }
      } else {
        setAccentColor(state.mode === "network" ? "#00f5d4" : "#2563eb");
        dom.brandDot.style.background = "#efff00";
        dom.brandDot.style.boxShadow = "0 0 18px rgba(239,255,0,0.36)";
        dom.brandDot.textContent = "pz";
        dom.brandTitle.textContent = "I DIMENTICATI";
        if (dom.brandSub) dom.brandSub.textContent = `${data.counts.themes} FIORI · ${data.counts.cases} CASI · ${data.counts.laws} NORME`;
      }

      state.stepList = themeNodes;
      if (moveCamera && state.selectedYear === null) {
        cam.phi = 1.24;
        cam.radius = 37.5;
        cam.target.set(0, -0.35, 0);
      }
    }

    // Immediately clear labels of hidden nodes on mode/year switch (zero transition lag)
    for (const tn of themeNodes) {
      if (tn.targetOpacity < 0.25) {
        tn.lbl.style.opacity = "0";
        tn.lbl.classList.remove("is-hovered");
      }
    }
    for (const cn of caseNodes) {
      if (cn.targetOpacity < 0.2) cn.lbl.style.opacity = "0";
    }
    for (const ln of lawNodes) {
      if (ln.targetOpacity < 0.2) ln.lbl.style.opacity = "0";
    }

    renderTimelineDock();
    rebuildArcs();
  }

  function renderYearChips(themeId) {
    const yrs = new Set();
    let hasModern = false;
    for (const c of data.cases) {
      if ((c.themes || []).includes(themeId)) {
        if (c.year >= 1978) hasModern = true;
        else if (c.year) yrs.add(String(c.year));
      }
    }
    for (const l of data.laws) {
      if ((l.themes || []).includes(themeId)) {
        if (l.year >= 1978) hasModern = true;
        else if (l.year) yrs.add(String(l.year));
      }
    }
    const list = ["all", ...Array.from(yrs).sort()];
    if (hasModern) list.push("1978+");
    if (state.yearFilter !== "all" && !list.includes(state.yearFilter)) {
      list.push(state.yearFilter);
    }
    dom.dockYears.innerHTML = list
      .map((y) => {
        const label = y === "all" ? "Tutti" : y;
        return `<button class="yr-chip ${state.yearFilter === y ? "active" : ""}" data-yr="${esc(y)}" type="button">${esc(label)}</button>`;
      })
      .join("");
    dom.dockYears.querySelectorAll(".yr-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yearFilter = btn.dataset.yr;
        renderYearChips(themeId);
        applyLayout(false);
      });
    });
  }

  function focusTheme(themeId, openCaseOrLaw = null, initialYearFilter = "all") {
    if (!themeNodeById.has(themeId)) return;
    state.mode = "themes";
    state.focusedThemeId = themeId;
    state.selectedYear = null;
    state.yearFilter = initialYearFilter || "all";
    state.showLaws = true;
    state.showCases = true;
    dom.layerBtns.forEach((b) => b.classList.add("active"));
    state.selectedNode = openCaseOrLaw;
    state.interacted = true;
    renderYearChips(themeId);
    applyLayout(true);
    if (openCaseOrLaw) {
      openDrawer(openCaseOrLaw);
    } else {
      closeDrawer(false);
    }
  }

  function exitFocus() {
    state.focusedThemeId = null;
    state.selectedNode = null;
    state.selectedYear = null;
    closeDrawer(false);
    applyLayout(true);
  }

  function selectYear(yr) {
    const yn = yearNodeByYear.get(yr);
    if (!yn) return;
    state.interacted = true;
    dom.hint.classList.add("hidden");

    // If currently focused inside a single theme, clicking a year on the Astrolabe filters that theme!
    if (state.focusedThemeId) {
      const nextF = state.yearFilter === String(yr) ? "all" : String(yr);
      state.yearFilter = nextF;
      renderYearChips(state.focusedThemeId);
      applyLayout(false);
      return;
    }

    state.selectedYear = yr;
    state.selectedNode = null;
    applyLayout(false);
    openYearDrawer(yr);

    astrolabeGroup.updateMatrixWorld(true);
    const wp = getYearWorldPos(yn, new THREE.Vector3());
    swingCameraToward(wp);
    cam.phi = 1.2;
    cam.radius = state.mode === "laws" ? 26.5 : 32.5;
    cam.target.set(0, state.mode === "laws" ? 1.1 : -0.25, 0);
  }

  function clearSelectedYear() {
    if (state.selectedYear === null) return;
    state.selectedYear = null;
    closeDrawer(false);
    applyLayout(true);
  }

  function selectNode(node) {
    state.interacted = true;
    dom.hint.classList.add("hidden");
    if (node.kind === "year") {
      selectYear(node.year);
      return;
    }
    if (node.kind === "theme") {
      if (state.focusedThemeId === node.id) {
        openDrawer(node);
      } else {
        const carryYear = state.selectedYear ? String(state.selectedYear) : "all";
        focusTheme(node.id, null, carryYear);
      }
      return;
    }
    state.selectedNode = node;
    applyLayout(false);
    openDrawer(node);
    swingCameraToward(node.targetPos);
  }

  /* ------------------------------------------------------------------------ */
  /*  Detail Drawer Rendering (Theme / Case / Law / Astrolabe Year)           */
  /* ------------------------------------------------------------------------ */

  function wireDrawerJumpButtons() {
    dom.drawerBody.querySelectorAll("[data-jump-theme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const yrAttr = btn.dataset.jumpYear || "all";
        focusTheme(btn.dataset.jumpTheme, null, yrAttr);
      });
    });
    dom.drawerBody.querySelectorAll("[data-jump-law]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ln = lawNodeById.get(btn.dataset.jumpLaw);
        if (!ln) return;
        if (state.focusedThemeId && (ln.data.themes || []).includes(state.focusedThemeId)) {
          state.yearFilter = "all";
          state.showLaws = true;
          renderYearChips(state.focusedThemeId);
          selectNode(ln);
        } else {
          state.focusedThemeId = null;
          state.selectedYear = null;
          state.mode = "laws";
          state.selectedNode = ln;
          applyLayout(true);
          openDrawer(ln);
          swingCameraToward(ln.targetPos);
        }
      });
    });
    dom.drawerBody.querySelectorAll("[data-jump-case]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cn = caseNodeById.get(btn.dataset.jumpCase);
        if (!cn) return;
        const tid =
          state.focusedThemeId && (cn.data.themes || []).includes(state.focusedThemeId)
            ? state.focusedThemeId
            : (cn.data.themes || [])[0] || "internamento";
        if (state.focusedThemeId === tid) {
          state.yearFilter = "all";
          state.showCases = true;
          renderYearChips(tid);
          selectNode(cn);
        } else {
          focusTheme(tid, cn);
        }
      });
    });
  }

  function openYearDrawer(yr) {
    const rec = yearDataMap.get(yr);
    if (!rec) return;
    dom.drawer.classList.remove("hidden");
    dom.drawerObsidian.classList.add("hidden");

    const idx = activeYears.indexOf(yr);
    const prevYr = activeYears[(idx - 1 + activeYears.length) % activeYears.length];
    const nextYr = activeYears[(idx + 1) % activeYears.length];
    dom.drawerPrev.textContent = `‹ ${prevYr}`;
    dom.drawerNext.textContent = `${nextYr} ›`;

    const hasCases = rec.cases.length > 0;
    dom.drawerEyebrow.style.color = hasCases ? "#efff00" : LAW_COLOR;
    dom.drawerEyebrow.innerHTML = `<span class="dot"></span>Anno ${yr} · Striscia del tempo`;

    const sortedLaws = [...rec.laws].sort((a, b) => a.title.localeCompare(b.title));
    const sortedCases = [...rec.cases].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const activeThemeObjs = Array.from(rec.themes)
      .map((tid) => themeById.get(tid))
      .filter(Boolean);

    const subtitle =
      yr === 1978
        ? "Svolta storica: Legge 180/1978 (Legge Basaglia) e riforma psichiatrica"
        : yr === 2014 || yr === 2015
        ? "Chiusura degli OPG e avvio del sistema REMS"
        : hasCases
        ? `Confronto diretto tra norme vigenti e casi reali documentati nel ${yr}`
        : `Tappa normativa nella striscia 1973-2026`;

    const themesHtml = activeThemeObjs
      .map(
        (t) =>
          `<button class="theme-pill-btn" data-jump-theme="${esc(t.id)}" data-jump-year="${yr}" style="--pill-c:${t.color}" type="button">${esc(t.name)}</button>`
      )
      .join("");

    const lawsHtml = sortedLaws
      .map(
        (l) =>
          `<button class="linked-item-btn" data-jump-law="${esc(l.id)}" type="button"><span class="ldot" style="--ld:#38bdf8"></span><span>${esc(l.title)}</span></button>`
      )
      .join("");

    const casesHtml = sortedCases
      .map((c) => {
        const sp = caseVisualSpec(c);
        return `<button class="linked-item-btn" data-jump-case="${esc(c.id)}" type="button"><span class="ldot" style="--ld:${sp.color}"></span><span><strong>${esc(c.date || c.year)}</strong> · ${esc(c.name)}</span></button>`;
      })
      .join("");

    dom.drawerBody.innerHTML = `
      <h2 class="drawer-title">${yr}</h2>
      <p class="drawer-place">${esc(subtitle)}</p>
      <div class="year-stats-row">
        <div class="year-stat-box">
          <div class="year-stat-num" style="--st-c:#efff00">${rec.cases.length}</div>
          <div class="year-stat-lbl">${rec.cases.length === 1 ? "Caso reale" : "Casi reali"}</div>
        </div>
        <div class="year-stat-box">
          <div class="year-stat-num" style="--st-c:#38bdf8">${rec.laws.length}</div>
          <div class="year-stat-lbl">${rec.laws.length === 1 ? "Norma" : "Norme"}</div>
        </div>
        <div class="year-stat-box">
          <div class="year-stat-num" style="--st-c:#00f5d4">${activeThemeObjs.length}</div>
          <div class="year-stat-lbl">Temi attivi</div>
        </div>
      </div>
      ${themesHtml ? `<div><div class="card-kicker">Fiori accesi nel ${yr} (clicca per sbocciare)</div><div class="theme-pills">${themesHtml}</div></div>` : ""}
      <div class="drawer-card law-card">
        <div class="card-kicker">La Legge sulla carta nel ${yr} (${sortedLaws.length})</div>
        <div class="linked-list">
          ${lawsHtml || `<div class="card-text">Nessuna nuova norma registrata per questo anno.</div>`}
        </div>
      </div>
      <div class="drawer-card">
        <div class="card-kicker">Casi reali nel ${yr} (${sortedCases.length})</div>
        <div class="linked-list">
          ${
            casesHtml ||
            `<div class="card-text">Archivio casi in crescita: la ricerca cronologica procede dal 1973 in avanti e questo nodo si illuminerà appena aggiungerai i casi del ${yr}.</div>`
          }
        </div>
      </div>
    `;

    wireDrawerJumpButtons();
  }

  function openDrawer(node) {
    dom.drawer.classList.remove("hidden");
    dom.drawerPrev.textContent = "‹ Precedente";
    dom.drawerNext.textContent = "Successivo ›";

    const vid = data.obsidian_vault_id;
    const obsFile = node.data.obsidian_file;
    const isLocalHost = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";
    if (isLocalHost && vid && obsFile) {
      dom.drawerObsidian.href = `obsidian://open?vault=${encodeURIComponent(vid)}&file=${encodeURIComponent(obsFile)}`;
      dom.drawerObsidian.classList.remove("hidden");
    } else {
      dom.drawerObsidian.classList.add("hidden");
    }

    if (node.kind === "theme") {
      const t = node.data;
      dom.drawerEyebrow.style.color = t.color;
      dom.drawerEyebrow.innerHTML = `<span class="dot"></span>${esc(t.species_label)} · Tema centrale`;
      const tLaws = data.laws.filter((l) => (l.themes || []).includes(t.id)).sort((a, b) => a.year - b.year);
      const tCases = data.cases.filter((c) => (c.themes || []).includes(t.id)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      dom.drawerBody.innerHTML = `
        <h2 class="drawer-title">${esc(t.name)}</h2>
        <p class="drawer-place">${esc(t.subtitle)}</p>
        <div class="drawer-card law-card">
          <div class="card-kicker">Leggi e sentenze sulla carta (${tLaws.length})</div>
          <div class="linked-list">
            ${tLaws.map((l) => `<button class="linked-item-btn" data-jump-law="${esc(l.id)}" type="button"><span class="ldot" style="--ld:#38bdf8"></span><span><strong>${esc(l.year)}</strong> · ${esc(l.title)}</span></button>`).join("") || `<div class="card-text">Nessuna norma specifica collegata finora.</div>`}
          </div>
        </div>
        <div class="drawer-card">
          <div class="card-kicker">Casi reali (${tCases.length})</div>
          <div class="linked-list">
            ${tCases.map((c) => {
              const sp = caseVisualSpec(c, t);
              return `<button class="linked-item-btn" data-jump-case="${esc(c.id)}" type="button"><span class="ldot" style="--ld:${sp.color}"></span><span><strong>${esc(c.year)}</strong> · ${esc(c.name)}</span></button>`;
            }).join("")}
          </div>
        </div>
      `;
    } else if (node.kind === "case") {
      const c = node.data;
      const activeTh = state.focusedThemeId ? themeById.get(state.focusedThemeId) : null;
      const sp = caseVisualSpec(c, activeTh);
      const law = c.legal_milestone_id ? lawById.get(c.legal_milestone_id) : null;
      const isOpen = c.flower === "giallo";
      const pUrl = safeUrl(c.photo_url);

      dom.drawerEyebrow.style.color = sp.color;
      dom.drawerEyebrow.innerHTML = `<span class="dot"></span>${esc(sp.label)} · ${esc(c.date || c.year)}`;

      const placeParts = [c.structure_name, c.city].filter(Boolean).join(" · ");
      const mediaHtml = pUrl
        ? `<div class="drawer-photo-wrap" id="drawer-photo-wrap"><img src="${esc(pUrl)}" alt="${esc(c.name)}" id="drawer-photo-img" />${c.photo_credit ? `<div class="drawer-photo-credit">${esc(c.photo_credit)}</div>` : ""}</div>`
        : `<div class="matricola-badge">Scheda Matricola · Nessuna foto d'archivio pubblica</div>`;

      const lawHtml = law
        ? `<div class="drawer-card law-card${dayNightCtrl.getVisualState().isDayVisual ? " is-lens-primary" : ""}">
            <div class="card-kicker">☀ Sulla carta · Come dovrebbe essere (${esc(law.year)})</div>
            <div class="card-text">${esc(law.on_paper || law.title)}</div>
            <button class="jump-law-btn" data-jump-law="${esc(law.id)}" type="button">
              <span>${esc(law.title)}</span><span>→</span>
            </button>
          </div>`
        : "";

      const gapHtml = c.legal_gap_note
        ? `<div class="drawer-card ${isOpen ? "open-card" : "gap-card"}${!dayNightCtrl.getVisualState().isDayVisual ? " is-lens-primary" : ""}">
            <div class="card-kicker">${isOpen ? "☾ Di fatto · Apertura oltre la norma" : "☾ Di fatto · Frattura nella realtà"}</div>
            <div class="card-text">${esc(c.legal_gap_note)}</div>
          </div>`
        : "";

      const mirrorCardsHtml = dayNightCtrl.getVisualState().isDayVisual ? `${lawHtml}${gapHtml}` : `${gapHtml}${lawHtml}`;

      const themesHtml = (c.themes || [])
        .map((tid) => themeById.get(tid))
        .filter(Boolean)
        .map((t) => `<button class="theme-pill-btn" data-jump-theme="${esc(t.id)}" style="--pill-c:${t.color}" type="button">${esc(t.species_label)} · ${esc(t.name)}</button>`)
        .join("");

      const secTagsHtml = (c.secondary_tags || [])
        .map((sid) => secondaryTagById.get(sid))
        .filter(Boolean)
        .map((st) => `<span class="sec-tag-chip">${esc(st.name)}</span>`)
        .join("");

      const sourcesHtml = (c.sources || [])
        .map((s) => {
          const u = safeUrl(s.url);
          return u ? `<a class="source-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a>` : "";
        })
        .filter(Boolean)
        .join("");

      dom.drawerBody.innerHTML = `
        <h2 class="drawer-title">${esc(c.name)}</h2>
        ${placeParts ? `<div class="drawer-place">${esc(placeParts)}</div>` : ""}
        ${mediaHtml}
        ${mirrorCardsHtml}
        ${c.summary ? `<div class="drawer-card"><div class="card-kicker">Storia e documentazione</div><div class="card-text">${esc(c.summary)}</div></div>` : ""}
        ${c.outcome ? `<div class="drawer-card"><div class="card-kicker">Esito</div><div class="card-text">${esc(c.outcome)}</div></div>` : ""}
        ${themesHtml ? `<div><div class="card-kicker">Fiori-pianeti collegati</div><div class="theme-pills">${themesHtml}</div></div>` : ""}
        ${secTagsHtml ? `<div><div class="card-kicker">Tag trasversali</div><div class="sec-tags-row">${secTagsHtml}</div></div>` : ""}
        ${sourcesHtml ? `<div><div class="card-kicker">Fonti verificate</div><div class="sources-list">${sourcesHtml}</div></div>` : ""}
      `;

      const img = document.getElementById("drawer-photo-img");
      if (img) {
        const showFallback = () => {
          const wrap = document.getElementById("drawer-photo-wrap");
          if (wrap) wrap.outerHTML = `<div class="matricola-badge">Scheda Matricola · Anteprima foto non disponibile offline</div>`;
        };
        img.addEventListener("error", showFallback);
        if (img.complete && img.naturalWidth === 0) showFallback();
      }
    } else if (node.kind === "law") {
      const l = node.data;
      const linked = casesByLaw.get(l.id) || [];
      dom.drawerEyebrow.style.color = LAW_COLOR;
      dom.drawerEyebrow.innerHTML = `<span class="dot"></span>${esc(l.type || "Normativa")} · ${esc(l.year)}`;

      const themesHtml = (l.themes || [])
        .map((tid) => themeById.get(tid))
        .filter(Boolean)
        .map((t) => `<button class="theme-pill-btn" data-jump-theme="${esc(t.id)}" style="--pill-c:${t.color}" type="button">${esc(t.name)}</button>`)
        .join("");

      const artsHtml = (l.key_articles || [])
        .map((a) => `<div class="art-item"><strong>${esc(a.ref)}</strong>${esc(a.text)}</div>`)
        .join("");

      const casesHtml = linked
        .map((c) => {
          const activeTh = state.focusedThemeId ? themeById.get(state.focusedThemeId) : null;
          const sp = caseVisualSpec(c, activeTh);
          return `<button class="linked-item-btn" data-jump-case="${esc(c.id)}" type="button"><span class="ldot" style="--ld:${sp.color}"></span><span><strong>${esc(c.year)}</strong> · ${esc(c.name)}</span></button>`;
        })
        .join("");

      const sourcesHtml = (l.sources || [])
        .map((s) => {
          const u = safeUrl(s.url);
          return u ? `<a class="source-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a>` : "";
        })
        .filter(Boolean)
        .join("");

      const isDayNow = dayNightCtrl.getVisualState().isDayVisual;
      const onPaperHtml = l.on_paper
        ? `<div class="drawer-card law-card${isDayNow ? " is-lens-primary" : ""}"><div class="card-kicker">☀ Sulla carta · Come dovrebbe essere</div><div class="card-text">${esc(l.on_paper)}</div></div>`
        : "";
      const realGapHtml = l.real_gap
        ? `<div class="drawer-card gap-card${!isDayNow ? " is-lens-primary" : ""}"><div class="card-kicker">☾ Di fatto · Scarto nella realtà</div><div class="card-text">${esc(l.real_gap)}</div></div>`
        : "";
      const lawMirrorHtml = isDayNow ? `${onPaperHtml}${realGapHtml}` : `${realGapHtml}${onPaperHtml}`;

      const secTagsHtml = (l.secondary_tags || [])
        .map((sid) => secondaryTagById.get(sid))
        .filter(Boolean)
        .map((st) => `<span class="sec-tag-chip">${esc(st.name)}</span>`)
        .join("");

      dom.drawerBody.innerHTML = `
        <h2 class="drawer-title">${esc(l.title)}</h2>
        ${lawMirrorHtml}
        ${casesHtml ? `<div class="drawer-card"><div class="card-kicker">Casi collegati (${linked.length})</div><div class="linked-list">${casesHtml}</div></div>` : ""}
        ${artsHtml ? `<div class="drawer-card"><div class="card-kicker">Articoli chiave</div><div>${artsHtml}</div></div>` : ""}
        ${themesHtml ? `<div><div class="card-kicker">Fiori-pianeti collegati</div><div class="theme-pills">${themesHtml}</div></div>` : ""}
        ${secTagsHtml ? `<div><div class="card-kicker">Tag trasversali</div><div class="sec-tags-row">${secTagsHtml}</div></div>` : ""}
        ${sourcesHtml ? `<div><div class="card-kicker">Fonti ufficiali</div><div class="sources-list">${sourcesHtml}</div></div>` : ""}
      `;
    }

    wireDrawerJumpButtons();
  }

  function closeDrawer(resetSelection = true) {
    dom.drawer.classList.add("hidden");
    if (resetSelection) {
      if (state.selectedNode) {
        state.selectedNode = null;
        applyLayout(false);
      } else if (state.selectedYear !== null) {
        state.selectedYear = null;
        applyLayout(true);
      }
    }
  }

  function stepSelection(dir) {
    if (state.selectedYear !== null && !state.selectedNode && !state.focusedThemeId) {
      const idx = activeYears.indexOf(state.selectedYear);
      const next = activeYears[(idx + dir + activeYears.length) % activeYears.length];
      selectYear(next);
      return;
    }
    const list = state.stepList;
    if (!list.length) return;
    if (!state.selectedNode) {
      selectNode(list[dir > 0 ? 0 : list.length - 1]);
      return;
    }
    const idx = list.indexOf(state.selectedNode);
    const next = idx < 0 ? 0 : (idx + dir + list.length) % list.length;
    selectNode(list[next]);
  }

  /* ------------------------------------------------------------------------ */
  /*  Search Overlay                                                          */
  /* ------------------------------------------------------------------------ */

  const searchIndex = [
    ...activeYears.map((yr) => {
      const rec = yearDataMap.get(yr);
      return {
        kind: "year",
        id: String(yr),
        title: `Anno ${yr}`,
        sub: `${rec.cases.length} casi · ${rec.laws.length} ${rec.laws.length === 1 ? "norma" : "norme"} · ${rec.themes.size} temi`,
        badge: "Anno",
        color: rec.cases.length > 0 ? "#efff00" : LAW_COLOR,
        hay: `anno ${yr} ${yr} striscia tempo`.toLowerCase(),
      };
    }),
    ...data.themes.map((t) => ({ kind: "theme", id: t.id, title: t.name, sub: `${t.species_label} · ${t.cases_count} casi · ${t.laws_count} norme`, badge: "Tema", color: t.color, hay: `${t.name} ${t.species_label} ${t.subtitle}`.toLowerCase() })),
    ...data.cases.map((c) => {
      const sp = caseVisualSpec(c);
      const secNames = (c.secondary_tags || []).map((sid) => secondaryTagById.get(sid)?.name || sid).join(" ");
      return { kind: "case", id: c.id, title: c.name, sub: `${c.year} · ${c.city || c.structure_name || "Italia"}`, badge: sp.label, color: sp.color, hay: `${c.name} ${c.year} ${c.city} ${c.structure_name} ${c.summary} ${secNames}`.toLowerCase() };
    }),
    ...data.laws.map((l) => {
      const secNames = (l.secondary_tags || []).map((sid) => secondaryTagById.get(sid)?.name || sid).join(" ");
      return { kind: "law", id: l.id, title: l.title, sub: `${l.year} · ${l.type}`, badge: "Norma", color: LAW_COLOR, hay: `${l.title} ${l.year} ${l.type} ${l.on_paper} ${secNames}`.toLowerCase() };
    }),
  ];

  function renderSearch(q) {
    const term = q.trim().toLowerCase();
    const hits = term
      ? searchIndex.filter((it) => it.hay.includes(term)).slice(0, 18)
      : searchIndex.filter((it) => it.kind === "theme" || (it.kind === "year" && Number(it.id) <= 1978)).slice(0, 16);
    if (!hits.length) {
      dom.searchResults.innerHTML = `<div style="padding:18px;text-align:center;color:var(--muted);font-size:13px;">Nessun risultato trovato.</div>`;
      return;
    }
    dom.searchResults.innerHTML = hits
      .map(
        (it) => `<button class="search-row" data-sk="${esc(it.kind)}" data-sid="${esc(it.id)}" type="button">
          <div>
            <div class="search-row-title">${esc(it.title)}</div>
            <div class="search-row-sub">${esc(it.sub)}</div>
          </div>
          <span class="search-badge" style="--sb-c:${it.color}">${esc(it.badge)}</span>
        </button>`
      )
      .join("");
    dom.searchResults.querySelectorAll(".search-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.sk;
        const id = btn.dataset.sid;
        closeSearch();
        if (k === "year") {
          state.focusedThemeId = null;
          selectYear(Number(id));
        } else if (k === "theme") {
          focusTheme(id);
        } else if (k === "case") {
          const cn = caseNodeById.get(id);
          if (cn) focusTheme((cn.data.themes || [])[0] || "internamento", cn);
        } else if (k === "law") {
          const ln = lawNodeById.get(id);
          if (ln) {
            state.focusedThemeId = null;
            state.selectedYear = null;
            state.mode = "laws";
            state.selectedNode = ln;
            applyLayout(true);
            openDrawer(ln);
            swingCameraToward(ln.targetPos);
          }
        }
      });
    });
  }

  function openSearch() {
    dom.searchOverlay.classList.remove("hidden");
    dom.searchInput.value = "";
    renderSearch("");
    setTimeout(() => dom.searchInput.focus(), 30);
  }

  function closeSearch() {
    dom.searchOverlay.classList.add("hidden");
  }

  /* ------------------------------------------------------------------------ */
  /*  Day / Night, Tour, Zen, Soundscape & Live Sync Controllers              */
  /* ------------------------------------------------------------------------ */

  let lastIsDayBody = false;
  function syncDayNightUi(force = false) {
    const vis = dayNightCtrl.getVisualState();
    dom.dnBtns.forEach((b) => b.classList.toggle("active", b.dataset.dn === vis.mode));
    if (dom.lensSub) {
      dom.lensSub.textContent = vis.isDayVisual
        ? `☀ ${vis.lensTitle}`
        : `☾ ${vis.lensTitle}`;
    }
    if (force || vis.isDayVisual !== lastIsDayBody) {
      lastIsDayBody = vis.isDayVisual;
      document.body.classList.toggle("mode-day", vis.isDayVisual);
      document.body.classList.toggle("mode-night", !vis.isDayVisual);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) themeMeta.setAttribute("content", vis.isDayVisual ? "#e7f0fb" : "#02040a");
      if (!dom.drawer.classList.contains("hidden") && state.selectedNode) {
        openDrawer(state.selectedNode);
      }
      if (state.focusedThemeId === "liberazione") {
        applyLayout(false);
      }
    }
  }

  function setDayNightMode(mode, withChime = true) {
    dayNightCtrl.setMode(mode);
    syncDayNightUi(true);
    if (withChime) soundscape.playChime(mode === "day" ? "day" : "night");
  }

  const tourCtrl = new GardenTourController({
    data,
    onBeatChange: (beat) => {
      if (!beat) return;
      setDayNightMode(beat.phase === "day" ? "day" : "night", false);
      if (beat.phase === "day" && beat.lawId && lawNodeById.has(beat.lawId)) {
        const ln = lawNodeById.get(beat.lawId);
        state.mode = "laws";
        state.focusedThemeId = null;
        state.selectedYear = beat.year || null;
        state.selectedNode = ln;
        closeDrawer(false);
        applyLayout(true);
        swingCameraToward(ln.targetPos);
        cam.radius = 23.5;
      } else if (beat.caseId && caseNodeById.has(beat.caseId)) {
        const cn = caseNodeById.get(beat.caseId);
        const tid = beat.themeId && themeNodeById.has(beat.themeId) ? beat.themeId : (cn.data.themes || [])[0] || "internamento";
        state.mode = "themes";
        state.focusedThemeId = tid;
        state.selectedYear = null;
        state.yearFilter = "all";
        state.showLaws = true;
        state.showCases = true;
        state.selectedNode = cn;
        renderYearChips(tid);
        closeDrawer(false);
        applyLayout(true);
        swingCameraToward(cn.targetPos);
      }
      if (dom.tourBanner) {
        dom.tourBanner.classList.remove("hidden");
        dom.tourBadge.textContent = beat.phase === "day" ? `☀ ${beat.lens}` : `☾ ${beat.lens}`;
        dom.tourBadge.classList.toggle("is-frattura", beat.phase === "night" && beat.relationKind === "frattura");
        dom.tourBadge.classList.toggle("is-apertura", beat.phase === "night" && beat.relationKind === "apertura");
        dom.tourStep.textContent = `Tappa ${beat.stepLabel}`;
        dom.tourHeadline.textContent = beat.headline;
        dom.tourBody.textContent = beat.body;
      }
      if (dom.btnTour) dom.btnTour.classList.add("active");
      if (dom.tourIcon) dom.tourIcon.textContent = "❚❚";
      if (dom.tourLabel) dom.tourLabel.textContent = "Stop";
    },
    onStop: () => {
      if (dom.tourBanner) dom.tourBanner.classList.add("hidden");
      if (dom.btnTour) dom.btnTour.classList.remove("active");
      if (dom.tourIcon) dom.tourIcon.textContent = "▶";
      if (dom.tourLabel) dom.tourLabel.textContent = "Tour";
    },
  });

  function cancelTourOnInteraction() {
    if (tourCtrl.active) tourCtrl.stop("manual");
  }

  let zenActive = false;
  function setZenMode(flag) {
    zenActive = Boolean(flag);
    document.body.classList.toggle("zen-mode", zenActive);
    if (dom.btnZenRestore) dom.btnZenRestore.classList.toggle("hidden", !zenActive);
  }

  // Local live-sync SSE watcher (silent no-op on static GitHub Pages)
  function connectLiveSync() {
    const isLocal = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";
    if (!isLocal || typeof EventSource === "undefined") return;
    try {
      const es = new EventSource("/api/garden-events");
      es.addEventListener("garden_updated", () => {
        if (!dom.liveToast) return;
        dom.liveToast.innerHTML = `Archivio pz aggiornato · <button type="button" id="btn-live-reload" style="border:0;background:#efff00;color:#0f172a;padding:2px 9px;border-radius:999px;font-weight:600;cursor:pointer;margin-left:6px;">Aggiorna ora</button>`;
        dom.liveToast.classList.remove("hidden");
        const reloadBtn = document.getElementById("btn-live-reload");
        if (reloadBtn) reloadBtn.addEventListener("click", () => window.location.reload());
      });
      es.onerror = () => {};
    } catch {
      // Static fallback
    }
  }
  connectLiveSync();

  /* ------------------------------------------------------------------------ */
  /*  UI & Pointer Event Listeners                                            */
  /* ------------------------------------------------------------------------ */

  dom.dnBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      cancelTourOnInteraction();
      setDayNightMode(btn.dataset.dn, true);
    });
  });

  if (dom.btnTour) {
    dom.btnTour.addEventListener("click", () => {
      tourCtrl.toggle();
    });
  }
  if (dom.tourPrev) dom.tourPrev.addEventListener("click", () => tourCtrl.step(-1));
  if (dom.tourNext) dom.tourNext.addEventListener("click", () => tourCtrl.step(1));
  if (dom.tourStop) dom.tourStop.addEventListener("click", () => tourCtrl.stop("button"));
  if (dom.tourOpenCard) {
    dom.tourOpenCard.addEventListener("click", () => {
      const beat = tourCtrl.getCurrentBeat();
      tourCtrl.stop("open-card");
      if (beat?.phase === "day" && beat.lawId && lawNodeById.has(beat.lawId)) {
        openDrawer(lawNodeById.get(beat.lawId));
      } else if (beat?.caseId && caseNodeById.has(beat.caseId)) {
        openDrawer(caseNodeById.get(beat.caseId));
      }
    });
  }

  if (dom.btnSound) dom.btnSound.addEventListener("click", () => soundscape.toggleMute());
  if (dom.btnZen) dom.btnZen.addEventListener("click", () => setZenMode(!zenActive));
  if (dom.btnZenRestore) dom.btnZenRestore.addEventListener("click", () => setZenMode(false));

  dom.backBtn.addEventListener("click", () => {
    cancelTourOnInteraction();
    exitFocus();
  });
  dom.drawerClose.addEventListener("click", () => closeDrawer(true));
  dom.drawerPrev.addEventListener("click", () => stepSelection(-1));
  dom.drawerNext.addEventListener("click", () => stepSelection(1));
  dom.btnPrevItem.addEventListener("click", () => stepSelection(-1));
  dom.btnNextItem.addEventListener("click", () => stepSelection(1));

  dom.modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      cancelTourOnInteraction();
      state.mode = btn.dataset.mode;
      state.focusedThemeId = null;
      state.selectedNode = null;
      state.selectedYear = null;
      closeDrawer(false);
      applyLayout(true);
    });
  });

  dom.layerBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const layer = btn.dataset.layer;
      if (layer === "laws") state.showLaws = !state.showLaws;
      if (layer === "cases") state.showCases = !state.showCases;
      btn.classList.toggle("active", layer === "laws" ? state.showLaws : state.showCases);
      applyLayout(false);
    });
  });

  dom.btnToggleLabels.addEventListener("click", () => {
    state.showAllLabels = !state.showAllLabels;
    dom.btnToggleLabels.classList.toggle("active", state.showAllLabels);
  });

  if (dom.btnSpin) {
    dom.btnSpin.addEventListener("click", () => {
      state.autoSpin = !state.autoSpin;
      if (dom.spinIcon) dom.spinIcon.textContent = state.autoSpin ? "❚❚" : "▶";
    });
  }

  dom.btnSearch.addEventListener("click", openSearch);
  dom.btnCloseSearch.addEventListener("click", closeSearch);
  dom.searchOverlay.addEventListener("click", (e) => {
    if (e.target === dom.searchOverlay) closeSearch();
  });
  dom.searchInput.addEventListener("input", () => renderSearch(dom.searchInput.value));

  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (dom.searchOverlay.classList.contains("hidden")) openSearch();
      else closeSearch();
      return;
    }
    if (!dom.searchOverlay.classList.contains("hidden")) {
      if (e.key === "Escape") closeSearch();
      return;
    }
    const tag = (e.target && e.target.tagName) || "";
    const inInput = tag === "INPUT" || tag === "TEXTAREA";
    const key = e.key.toLowerCase();
    if (e.key === "Escape") {
      if (zenActive) setZenMode(false);
      else if (tourCtrl.active) tourCtrl.stop("escape");
      else if (!dom.drawer.classList.contains("hidden")) closeDrawer(true);
      else if (state.selectedYear !== null) clearSelectedYear();
      else if (state.focusedThemeId) exitFocus();
    } else if (!inInput && key === "l") {
      cancelTourOnInteraction();
      setDayNightMode(dayNightCtrl.toggleDayNight(), true);
    } else if (!inInput && key === "t") {
      tourCtrl.toggle();
    } else if (!inInput && key === "h") {
      setZenMode(!zenActive);
    } else if (!inInput && key === "m") {
      soundscape.toggleMute();
    } else if (e.key === "ArrowRight") {
      if (tourCtrl.active) tourCtrl.step(1);
      else stepSelection(1);
    } else if (e.key === "ArrowLeft") {
      if (tourCtrl.active) tourCtrl.step(-1);
      else stepSelection(-1);
    }
  });

  // Orbit + pinch + raycast
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const activePointers = new Map();
  let isDragging = false;
  let lastX = 0;
  let lastY = 0;
  let downX = 0;
  let downY = 0;
  let movedDist = 0;
  let pinchStartDist = 0;
  let pinchStartRadius = cam.radius;

  function pickNode(clientX, clientY) {
    pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(hitTargets, false);
    for (const h of hits) {
      const node = h.object.userData.node;
      if (!node) continue;
      if (node.kind === "year") {
        if (node.hitActive) return node;
      } else if (node.obj.group.visible && node.obj.hit.visible && node.curOpacity > 0.2) {
        return node;
      }
    }
    return null;
  }

  function updateTooltip(node, clientX, clientY) {
    if (!node || isDragging) {
      dom.tooltip.classList.add("hidden");
      return;
    }
    if (node.kind === "year") {
      const rec = node.data;
      dom.tooltip.style.setProperty("--tt-color", node.color);
      const subText = state.focusedThemeId
        ? `Clicca per filtrare il fiore sull'anno ${node.year}`
        : `Clicca per accendere i ${rec.themes.size} fiori e le norme del ${node.year}`;
      dom.tooltip.innerHTML = `<div class="tt-kicker">Astrolabio · Anno ${node.year}</div><div class="tt-title">${rec.cases.length} ${rec.cases.length === 1 ? "caso reale" : "casi reali"} · ${rec.laws.length} ${rec.laws.length === 1 ? "norma" : "norme"}</div><div class="tt-sub">${esc(subText)}</div>`;
    } else if (node.kind === "theme") {
      dom.tooltip.style.setProperty("--tt-color", node.data.color);
      dom.tooltip.innerHTML = `<div class="tt-kicker">${esc(node.data.species_label)} · Clicca per sbocciare</div><div class="tt-title">${esc(node.data.name)}</div><div class="tt-sub">${node.data.cases_count} casi reali · ${node.data.laws_count} ${node.data.laws_count === 1 ? "norma" : "norme"}</div>`;
    } else if (node.kind === "case") {
      dom.tooltip.style.setProperty("--tt-color", node.color);
      dom.tooltip.innerHTML = `<div class="tt-kicker">${esc(node.speciesLabel)} · ${esc(node.data.year)}</div><div class="tt-title">${esc(node.data.name)}</div><div class="tt-sub">${esc(node.data.city || node.data.structure_name || "Clicca per leggere la frattura")}</div>`;
    } else {
      dom.tooltip.style.setProperty("--tt-color", LAW_COLOR);
      dom.tooltip.innerHTML = `<div class="tt-kicker">Normativa · ${esc(node.data.year)}</div><div class="tt-title">${esc(node.data.title)}</div><div class="tt-sub">Clicca per aprire articoli e casi collegati</div>`;
    }
    const tx = clamp(clientX + 16, 12, window.innerWidth - 300);
    const ty = clamp(clientY + 16, 12, window.innerHeight - 110);
    dom.tooltip.style.left = `${tx}px`;
    dom.tooltip.style.top = `${ty}px`;
    dom.tooltip.style.transform = "none";
    dom.tooltip.classList.remove("hidden");
  }

  dom.canvas.addEventListener("pointerdown", (e) => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dom.canvas.setPointerCapture(e.pointerId);
    if (activePointers.size === 1) {
      isDragging = true;
      lastX = downX = e.clientX;
      lastY = downY = e.clientY;
      movedDist = 0;
    } else if (activePointers.size === 2) {
      isDragging = false;
      const pts = Array.from(activePointers.values());
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRadius = cam.radius;
    }
  });

  dom.canvas.addEventListener("pointermove", (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchStartDist > 10) {
        cam.radius = clamp(pinchStartRadius * (pinchStartDist / dist), 6.0, 48);
      }
      return;
    }
    if (isDragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedDist += Math.hypot(dx, dy);
      if (movedDist > 6) cancelTourOnInteraction();
      cam.theta -= dx * 0.0056;
      cam.phi = clamp(cam.phi - dy * 0.0052, 0.24, Math.PI - 0.28);
      if (movedDist > 10 && !state.interacted) {
        state.interacted = true;
        if (dom.hint) dom.hint.style.opacity = "0";
      }
      dom.tooltip.classList.add("hidden");
      return;
    }
    if (e.pointerType === "mouse") {
      const picked = pickNode(e.clientX, e.clientY);
      if (picked !== state.hoveredNode) {
        state.hoveredNode = picked;
        dom.canvas.classList.toggle("is-hovering", Boolean(picked));
        rebuildArcs();
      }
      updateTooltip(picked, e.clientX, e.clientY);
    }
  });

  dom.canvas.addEventListener("pointerup", (e) => {
    activePointers.delete(e.pointerId);
    if (isDragging && movedDist < 7) {
      const picked = pickNode(e.clientX, e.clientY);
      if (picked) {
        cancelTourOnInteraction();
        selectNode(picked);
        soundscape.playChime(picked.kind === "law" ? "law" : picked.data?.relation_kind === "apertura" ? "apertura" : "select");
        dom.tooltip.classList.add("hidden");
      }
    }
    if (activePointers.size === 0) isDragging = false;
  });

  dom.canvas.addEventListener("dblclick", (e) => {
    const picked = pickNode(e.clientX, e.clientY);
    if (picked) return;
    cancelTourOnInteraction();
    if (!dom.drawer.classList.contains("hidden")) closeDrawer(true);
    else if (state.selectedYear !== null) clearSelectedYear();
    else if (state.focusedThemeId) exitFocus();
  });

  dom.canvas.addEventListener("pointercancel", (e) => {
    activePointers.delete(e.pointerId);
    isDragging = false;
  });

  dom.canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      cancelTourOnInteraction();
      cam.radius = clamp(cam.radius * (1 + Math.sign(e.deltaY) * 0.08), 6.0, 48);
    },
    { passive: false }
  );

  window.addEventListener("resize", () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    if (composer) composer.resize(w, h);
  });

  /* ------------------------------------------------------------------------ */
  /*  Animation Loop                                                          */
  /* ------------------------------------------------------------------------ */

  const projVec = new THREE.Vector3();
  const tmpVecA = new THREE.Vector3();
  const tmpVecB = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const clock = new THREE.Clock();

  // Thermal guard: stop WebGL loop completely when hidden, unfocused >4s, or idle >60s
  let rafId = 0;
  let isPaused = false;
  let isWindowFocused = typeof document.hasFocus === "function" ? document.hasFocus() : true;
  let lastInteractionAt = performance.now();
  let blurPauseTimer = 0;

  function pauseLoop() {
    if (isPaused) return;
    isPaused = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function resumeLoop() {
    lastInteractionAt = performance.now();
    if (document.hidden) return;
    if (!isPaused) return;
    isPaused = false;
    clock.getDelta();
    rafId = requestAnimationFrame(animate);
  }

  function noteActivity() {
    lastInteractionAt = performance.now();
    if (isPaused && !document.hidden) resumeLoop();
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseLoop();
    else resumeLoop();
  });
  window.addEventListener("blur", () => {
    isWindowFocused = false;
    clearTimeout(blurPauseTimer);
    blurPauseTimer = window.setTimeout(() => {
      if (!isWindowFocused && !(tourCtrl && tourCtrl.active)) pauseLoop();
    }, 4000);
  });
  window.addEventListener("focus", () => {
    isWindowFocused = true;
    clearTimeout(blurPauseTimer);
    resumeLoop();
  });
  for (const ev of ["pointerdown", "pointermove", "wheel", "keydown", "touchstart", "resize"]) {
    window.addEventListener(ev, noteActivity, { passive: true });
  }

  function animate() {
    if (document.hidden) {
      pauseLoop();
      return;
    }
    const nowMs = performance.now();
    const idleLimit = isWindowFocused ? 60000 : 4000;
    if (!(tourCtrl && tourCtrl.active) && !isDragging && nowMs - lastInteractionAt > idleLimit) {
      pauseLoop();
      return;
    }
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    // Revolve the 12 flowers gently around the central Astrolabe in overview modes
    const shouldOrbitFlowers =
      state.autoSpin &&
      !state.focusedThemeId &&
      state.mode !== "laws" &&
      state.selectedYear === null &&
      !state.hoveredNode &&
      !isDragging &&
      activePointers.size === 0;
    orbitVelocity = damp(orbitVelocity, shouldOrbitFlowers ? 0.058 : 0, 4.5, dt);
    orbitPhase += orbitVelocity * dt;

    // Gentle camera spin only when focused on a single flower or exploring Solo Leggi freely
    if (
      state.autoSpin &&
      (state.focusedThemeId || state.mode === "laws") &&
      !state.selectedNode &&
      state.selectedYear === null &&
      !isDragging &&
      activePointers.size === 0
    ) {
      cam.theta += (state.focusedThemeId ? 0.032 : 0.038) * dt;
    }

    cam.curTheta = damp(cam.curTheta, cam.theta, 6.5, dt);
    cam.curPhi = damp(cam.curPhi, cam.phi, 6.5, dt);
    cam.curRadius = damp(cam.curRadius, cam.radius, 5.5, dt);
    cam.curTarget.lerp(cam.target, 1 - Math.exp(-5.5 * dt));

    const sinP = Math.sin(cam.curPhi);
    camera.position.set(
      cam.curTarget.x + cam.curRadius * sinP * Math.cos(cam.curTheta + Math.PI / 2),
      cam.curTarget.y + cam.curRadius * Math.cos(cam.curPhi),
      cam.curTarget.z + cam.curRadius * sinP * Math.sin(cam.curTheta + Math.PI / 2)
    );
    camera.lookAt(cam.curTarget);

    // Smoothly shift viewport center left when detail drawer is open on desktop
    const wantOffset = !dom.drawer.classList.contains("hidden") && window.innerWidth > 900 ? 196 : 0;
    cam.drawerOffset = damp(cam.drawerOffset, wantOffset, 6.0, dt);
    if (cam.drawerOffset > 0.5) {
      camera.setViewOffset(window.innerWidth, window.innerHeight, cam.drawerOffset, 0, window.innerWidth, window.innerHeight);
    } else if (camera.view) {
      camera.clearViewOffset();
    }

    // Advance Dual-Lens Day/Night Cycle, Guided Tour & Soundscape
    dayNightCtrl.update(dt);
    const dnVis = dayNightCtrl.getVisualState();
    SHARED_DAY_UNIFORM.value = dnVis.dayFactor;
    syncDayNightUi(false);

    if (tourCtrl.active) {
      tourCtrl.update(dt);
      if (dom.tourProgressBar) {
        dom.tourProgressBar.style.width = `${(tourCtrl.getProgress() * 100).toFixed(1)}%`;
      }
    }
    soundscape.update({ dayFactor: dnVis.dayFactor, inFocus: Boolean(state.focusedThemeId) });

    if (composer) {
      composer.compMat.uniforms.uBgTint.value.lerp(cam.targetBgTint, 1 - Math.exp(-2.2 * dt));
      composer.compMat.uniforms.uBloomStrength.value = dnVis.bloomStrength;
      composer.brightMat.uniforms.uThreshold.value = lerp(0.62, 0.94, dnVis.dayFactor);
    }

    dustMat.uniforms.uTime.value = elapsed;
    dustMat.uniforms.uOpacity.value = 0.36 * dnVis.nightFactor;
    outerGuides.rotation.y = orbitPhase * 0.5;
    heroHaloRing.rotation.z = elapsed * 0.08;

    // Animate Central Dual-Face Globe & Ascending Spiral of Laws
    const nextAstroScale = damp(astrolabeGroup.scale.x, astroAnim.targetScale, 4.8, dt);
    astrolabeGroup.scale.setScalar(nextAstroScale);
    astrolabeGroup.rotation.x = damp(astrolabeGroup.rotation.x, astroAnim.targetRotX, 4.8, dt);
    astrolabeGroup.rotation.z = damp(astrolabeGroup.rotation.z, astroAnim.targetRotZ, 4.8, dt);
    astrolabeGroup.updateMatrixWorld(true);

    astroAnim.curCoreOpacity = damp(astroAnim.curCoreOpacity, astroAnim.targetCoreOpacity, 5.0, dt);
    worldRig.update({
      elapsed,
      dayFactor: dnVis.dayFactor,
      nightFactor: dnVis.nightFactor,
      twilightFactor: dnVis.twilightFactor,
      sunDir: dayNightCtrl.sunDir,
      coreOpacity: astroAnim.curCoreOpacity,
      accentColor: cam.targetBgTint,
    });

    // Update Theme Flowers & gather theme label candidates for shared AABB collision avoidance
    const placedBoxes = [];
    const PAD = 12;
    const overlaps = (x1, y1, w1, h1) =>
      placedBoxes.some((b) => Math.abs(x1 - b.x) < (w1 + b.w) * 0.5 + PAD && Math.abs(y1 - b.y) < (h1 + b.h) * 0.5 + PAD);

    const drawerOpenDesktop = !dom.drawer.classList.contains("hidden") && window.innerWidth > 900;
    const maxXBound = drawerOpenDesktop ? window.innerWidth - 426 : window.innerWidth - 10;
    const minY = 68;
    const maxY = window.innerHeight - 82;
    const themeLabelCands = [];

    for (const tn of themeNodes) {
      const isHov = state.hoveredNode === tn;
      const isHero = state.focusedThemeId === tn.id;
      if (!state.focusedThemeId && state.mode !== "laws") {
        computeThemeOrbitPos(tn, orbitPhase, tn.targetPos);
      }

      // DUAL-WORLD SEPARATION:
      // - In Giorno ("Come dovrebbero essere") Overview: ONLY Crisantemo (Liberazione positiva) remains beside Globe + Law Spiral!
      // - In Notte ("Come sono di fatto") Overview: ALL 6 Flower-Planets bloom cleanly in the hexagon!
      const overviewMode = !state.focusedThemeId && state.mode !== "laws";
      const isPositiveLib = tn.id === "liberazione";
      const dayOpScale = overviewMode
        ? isPositiveLib
          ? 1.0
          : Math.max(0, 1.0 - dnVis.dayFactor * 1.45)
        : 1.0;
      if (overviewMode && isPositiveLib && tn.metaEl && state.selectedYear === null) {
        tn.metaEl.textContent = dnVis.isDayVisual
          ? `${positiveLibCount} aperture positive · ${tn.data.laws_count} norme`
          : tn.defaultMeta;
      }
      const wantThemeOp = tn.targetOpacity * dayOpScale;
      tn.curOpacity = damp(tn.curOpacity, wantThemeOp, 6.5, dt);
      tn.curBloom = damp(tn.curBloom, tn.targetBloom + (isHov ? 0.55 : 0), 5.0, dt);
      tn.curHighlight = damp(tn.curHighlight, tn.targetHighlight + (isHov ? 0.75 : 0), 7.5, dt);

      tn.obj.group.visible = tn.curOpacity > 0.015;
      tn.obj.hit.visible = tn.curOpacity > 0.25;
      if (tn.obj.group.visible) {
        tn.obj.group.position.lerp(tn.targetPos, 1 - Math.exp(-6.5 * dt));
        const bob = Math.sin(elapsed * 0.9 + tn.spinOffset) * (isHero ? 0.14 : 0.18);
        tn.obj.group.position.y += bob * dt * 1.1;
        const sc = damp(tn.obj.group.scale.x, tn.targetScale * (isHov ? 1.16 : 1.0), 6.5, dt);
        tn.obj.group.scale.setScalar(sc);
        tn.obj.group.rotation.y = elapsed * (isHero ? 0.16 : 0.12) + tn.spinOffset;
        tn.obj.group.rotation.x = isHero ? 0.36 : 0.42 + Math.sin(elapsed * 0.4 + tn.spinOffset) * 0.1;
        tn.obj.uniforms.uTime.value = elapsed + tn.spinOffset;
        tn.obj.uniforms.uBloom.value = tn.curBloom;
        tn.obj.setOpacity(tn.curOpacity, tn.curHighlight);
        if (tn.obj.constraintRing) {
          tn.obj.constraintRing.rotation.z = -elapsed * 0.45;
          tn.obj.constraintRing.scale.setScalar(1.0 + tn.curBloom * 0.16);
        }
      }

      // Collect visible theme labels (hide cleanly in Giorno Overview)
      if (wantThemeOp > 0.25 && tn.curOpacity > 0.22) {
        projVec.copy(tn.obj.group.position);
        projVec.y += tn.labelOffsetY;
        projVec.project(camera);
        if (projVec.z < 1) {
          const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
          const priority = isHero ? 2000 : isHov ? 1800 : 1000 - projVec.z * 500;
          themeLabelCands.push({ tn, sx, sy, z: projVec.z, priority, isHero, isHov });
          continue;
        }
      }
      tn.lbl.style.opacity = "0";
      tn.lbl.classList.remove("is-hovered");
    }

    // Place Theme labels front-to-back with real measured box widths & collision nudging
    themeLabelCands.sort((a, b) => b.priority - a.priority);
    for (const item of themeLabelCands) {
      const { tn, isHero, isHov } = item;
      const bw = Math.max(120, tn.lbl.offsetWidth || (isHero ? 210 : 175));
      const bh = Math.max(38, tn.lbl.offsetHeight || 44);
      const halfW = bw * 0.5;
      const halfH = bh * 0.5;
      let cx = clamp(item.sx, halfW + 10, maxXBound - halfW);
      let cy = clamp(item.sy + halfH, minY + halfH, maxY - halfH);

      if (!isHero && overlaps(cx, cy, bw, bh)) {
        for (const [dx, dy] of [
          [0, -bh - 14],
          [0, bh + 14],
          [-bw * 0.55, 0],
          [bw * 0.55, 0],
          [0, -(bh + 14) * 2],
          [0, (bh + 14) * 2],
        ]) {
          const tx = clamp(cx + dx, halfW + 10, maxXBound - halfW);
          const ty = clamp(cy + dy, minY + halfH, maxY - halfH);
          if (!overlaps(tx, ty, bw, bh)) {
            cx = tx;
            cy = ty;
            break;
          }
        }
      }

      placedBoxes.push({ x: cx, y: cy, w: bw, h: bh });
      const depthAlpha = isHero ? 1 : clamp(1.18 - item.z * 0.42, 0.44, 1);
      tn.lbl.style.transform = `translate3d(${cx}px, ${cy - halfH}px, 0) translate(-50%, 0)`;
      tn.lbl.style.opacity = String((depthAlpha * tn.curOpacity).toFixed(2));
      tn.lbl.classList.toggle("is-hovered", isHov);
    }

    // Hide overview flower-bridge arcs completely during Giorno Overview (so ONLY Globe + Law Spiral appear!)
    const isDayOverview = !state.focusedThemeId && state.mode !== "laws" && dnVis.isDayVisual;
    arcsGroup.visible = !isDayOverview;

    // Update Spiral Year Jewels & project ONLY clean landmark Year Labels:
    // - In Giorno ("Sulla carta") Overview: show ONLY 5 iconic legal milestones (1973, 1978, 1994, 2014, 2022) + 2026 Oggi
    // - In Notte ("Di fatto") Overview: HIDE all floating year pills (except hover/selected) so the 6 flowers breathe cleanly!
    const DAY_VISIBLE_YEARS = new Set([1973, 1978, 1994, 2014, 2022]);
    const yearLabelCands = [];
    const themeLitMode = state.litYears.size > 0;
    for (const yn of yearNodes) {
      const isSel = state.selectedYear === yn.year || (state.focusedThemeId && state.yearFilter === String(yn.year));
      const isHov = state.hoveredNode === yn;
      const litColor = state.litYears.get(yn.year);
      const isLit = Boolean(litColor);
      const inFocus = Boolean(state.focusedThemeId);
      const isMilestone = DAY_VISIBLE_YEARS.has(yn.year);

      yn.hitActive = !inFocus || isLit || isSel;
      const baseSpiralOp = isDayOverview ? (isMilestone ? 0.96 : 0.42) : 0.24;
      const wantOp = isSel || isHov ? 1.0 : isLit ? 0.92 : inFocus ? 0.10 : baseSpiralOp;
      const wantHi = isSel ? 1.0 : isHov ? 0.9 : isLit ? 0.72 : isDayOverview && isMilestone ? 0.52 : 0.08;
      const wantMul = isSel ? 1.58 : isHov ? 1.42 : isLit ? 1.24 : isDayOverview && isMilestone ? 1.18 : 0.86;

      yn.curHighlight = damp(yn.curHighlight, wantHi, 7.5, dt);
      yn.curScaleMul = damp(yn.curScaleMul, wantMul, 7.5, dt);

      yn.uniforms.uTime.value = elapsed + yn.angle;
      yn.uniforms.uOpacity.value = wantOp;
      yn.uniforms.uHighlight.value = yn.curHighlight;
      yn.uniforms.uColor.value.set(isSel ? "#efff00" : litColor || yn.color);

      yn.jewelMesh.scale.set(yn.baseScale * yn.curScaleMul, yn.baseScale * 1.32 * yn.curScaleMul, yn.baseScale * yn.curScaleMul);
      yn.jewelMesh.rotation.y = elapsed * 0.55 + yn.angle;

      yn.selRing.scale.setScalar(yn.baseScale * (isSel ? 1.75 + Math.sin(elapsed * 3.2) * 0.14 : isHov || isLit ? 1.38 : 1.0));
      yn.selRing.rotation.z = elapsed * 0.8 + yn.angle;
      yn.ringMat.color.set(isSel ? "#efff00" : litColor || yn.color);
      yn.ringMat.opacity = isSel ? 0.88 : isHov ? 0.72 : isLit ? 0.52 : isDayOverview && isMilestone ? 0.36 : 0.06;

      yn.haloMat.color.set(isSel ? "#efff00" : litColor || yn.color);
      yn.haloMat.opacity = (isSel ? 0.85 : isHov ? 0.72 : isLit ? 0.58 : inFocus ? 0.04 : 0.22) * wantOp * (1.0 - dnVis.dayFactor * 0.75);
      yn.halo.scale.setScalar(yn.baseScale * (isSel ? 7.8 : isHov || isLit ? 6.4 : 4.2));

      // Project Year label ONLY when truly meaningful (zero 15-pill visual soup!)
      const shouldShowLbl =
        isSel ||
        isHov ||
        (isDayOverview && isMilestone) ||
        (state.mode === "laws" && isMilestone) ||
        (state.hoveredNode?.kind === "theme" && isLit && yn.data.cases.length > 0);

      if (shouldShowLbl && wantOp > 0.2) {
        getYearWorldPos(yn, projVec);
        projVec.y += yn.localPos.y >= 0 ? 0.58 : -0.58;
        projVec.project(camera);
        if (projVec.z < 1) {
          const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
          const priority = isSel ? 1200 : isHov ? 1100 : isLit ? 850 : yn.data.cases.length > 0 ? 600 : 300 - projVec.z;
          yearLabelCands.push({ yn, sx, sy, z: projVec.z, priority, isSel, isHov, isLit, litColor });
          continue;
        }
      }
      yn.lbl.style.opacity = "0";
    }

    // Place active year labels cleanly without overlapping flowers or each other
    yearLabelCands.sort((a, b) => b.priority - a.priority);
    for (const item of yearLabelCands) {
      const { yn, isSel, isHov, isLit, litColor } = item;
      const mustShow = isSel || isHov;
      const estW = Math.max(54, yn.lbl.offsetWidth || 58);
      const estH = Math.max(22, yn.lbl.offsetHeight || 24);
      const sx = clamp(item.sx, estW * 0.5 + 8, maxXBound - estW * 0.5);
      let cy = clamp(item.sy, minY + estH * 0.5, maxY - estH * 0.5);

      if (overlaps(sx, cy, estW, estH)) {
        let found = false;
        for (const [dx, dy] of [
          [0, -30],
          [0, 30],
          [-62, 0],
          [62, 0],
          [-48, -28],
          [48, -28],
          [-48, 28],
          [48, 28],
          [0, -58],
          [0, 58],
        ]) {
          const tx = clamp(sx + dx, estW * 0.5 + 8, maxXBound - estW * 0.5);
          const ty = clamp(cy + dy, minY + estH * 0.5, maxY - estH * 0.5);
          if (!overlaps(tx, ty, estW, estH)) {
            item.sx = tx;
            cy = ty;
            found = true;
            break;
          }
        }
        if (!found && !mustShow) {
          yn.lbl.style.opacity = "0";
          continue;
        }
      } else {
        item.sx = sx;
      }

      placedBoxes.push({ x: item.sx, y: cy, w: estW, h: estH });
      yn.lbl.style.setProperty("--yr-c", isSel ? "#efff00" : litColor || yn.color);
      yn.lbl.style.transform = `translate3d(${item.sx}px, ${cy}px, 0) translate(-50%, -50%)`;
      yn.lbl.style.opacity = isSel || isHov ? "1" : isLit ? "0.94" : "0.82";
      yn.lbl.classList.toggle("is-selected", isSel);
      yn.lbl.classList.toggle("is-lit", (isLit || isHov) && !isSel);
    }

    // Quiet 2026 horizon marker ONLY in Giorno Overview (zero extra decade clutter in Notte)
    for (const dm of decadeMarkers) {
      if (state.focusedThemeId || !isDayOverview || dm.year !== 2026) {
        dm.lbl.style.opacity = "0";
        continue;
      }
      projVec.copy(dm.localPos).applyMatrix4(astrolabeGroup.matrixWorld);
      projVec.project(camera);
      if (projVec.z < 1) {
        const estW = Math.max(dm.year === 2026 ? 82 : 44, dm.lbl.offsetWidth || 48);
        const estH = Math.max(18, dm.lbl.offsetHeight || 20);
        const sx = clamp((projVec.x * 0.5 + 0.5) * window.innerWidth, estW * 0.5 + 8, maxXBound - estW * 0.5);
        const sy = clamp((-projVec.y * 0.5 + 0.5) * window.innerHeight, minY + estH * 0.5, maxY - estH * 0.5);
        if (!overlaps(sx, sy, estW, estH)) {
          placedBoxes.push({ x: sx, y: sy, w: estW, h: estH });
          dm.lbl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
          dm.lbl.style.opacity = dm.year === 2026 ? "0.78" : "0.52";
          continue;
        }
      }
      dm.lbl.style.opacity = "0";
    }

    // Update Case & Law nodes and gather orbit label candidates
    const orbitCandidates = [];
    const updateOrbitNode = (n) => {
      const isHov = state.hoveredNode === n;
      const isSel = state.selectedNode === n;
      const isLinked = state.linkedIds.has(n.id);
      const dimmed = state.selectedNode && !isSel && !isLinked && !isHov && state.selectedNode.kind !== "theme";
      const wantOp = dimmed ? n.targetOpacity * 0.32 : n.targetOpacity;

      n.curOpacity = damp(n.curOpacity, wantOp, 6.5, dt);
      n.curHighlight = damp(n.curHighlight, isSel ? 1.0 : isHov ? 0.85 : isLinked ? 0.65 : n.targetHighlight, 7.5, dt);

      n.obj.group.visible = (n.curOpacity > 0.012 && n.obj.group.scale.x > 0.005) || n.targetOpacity > 0.05;
      if (n.obj.group.visible) {
        n.obj.group.position.lerp(n.targetPos, 1 - Math.exp(-5.8 * dt));
        const sc = damp(n.obj.group.scale.x, n.targetScale * (isHov ? 1.24 : 1.0), 7.0, dt);
        n.obj.group.scale.setScalar(Math.max(0.001, sc));
        if (n.kind === "case") {
          n.curBloom = damp(n.curBloom, n.targetBloom + (isHov || isSel ? 0.7 : 0), 5.5, dt);
          n.obj.uniforms.uTime.value = elapsed + n.spinOffset;
          n.obj.uniforms.uBloom.value = n.curBloom;
          n.obj.group.rotation.y = elapsed * 0.25 + n.spinOffset;
          n.obj.group.rotation.x = 0.48;
        } else {
          n.obj.uniforms.uTime.value = elapsed + n.spinOffset;
          n.obj.group.rotation.y = elapsed * 0.22 + n.spinOffset;
          n.obj.ringA.rotation.z = elapsed * 0.75 + n.spinOffset;
          n.obj.ringB.rotation.z = -elapsed * 0.52 - n.spinOffset;
        }
        n.obj.setOpacity(n.curOpacity, n.curHighlight);
        if (n.curOpacity <= 0.012 && n.targetOpacity === 0) n.obj.group.visible = false;
      }

      if (n.curOpacity > 0.08 && n.targetOpacity > 0.2) {
        projVec.copy(n.obj.group.position);
        projVec.y += n.labelOffsetY;
        projVec.project(camera);
        if (projVec.z < 1) {
          const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
          const priority = isSel ? 1000 : isHov ? 900 : isLinked ? 800 : n.isLandmark ? 500 : 1 - projVec.z;
          orbitCandidates.push({ n, sx, sy, z: projVec.z, priority, isSel, isHov, isLinked });
          return;
        }
      }
      n.lbl.style.opacity = "0";
    };

    for (const cn of caseNodes) updateOrbitNode(cn);
    for (const ln of lawNodes) updateOrbitNode(ln);

    // Show clean, non-crowded orbit labels with shared 2D AABB collision avoidance
    const maxLabels = state.showAllLabels ? 80 : state.mode === "laws" ? 12 : orbitCandidates.length <= 16 ? 16 : 12;
    orbitCandidates.sort((a, b) => b.priority - a.priority);
    orbitCandidates.forEach((item, i) => {
      const { n, isSel, isHov, isLinked } = item;
      const mustShow = isSel || isHov || isLinked;
      if (!mustShow && i >= maxLabels) {
        n.lbl.style.opacity = "0";
        return;
      }
      const isLaw = n.kind === "law";
      const estW = Math.max(80, n.lbl.offsetWidth || Math.min(215, 56 + (isLaw ? n.data.short_title.length : n.data.short_name.length) * 5.6));
      const estH = Math.max(24, n.lbl.offsetHeight || 26);
      const sx = clamp(item.sx, estW * 0.5 + 10, maxXBound - estW * 0.5);
      let cy = clamp(isLaw ? item.sy - estH * 0.5 : item.sy + estH * 0.5, minY, maxY);

      if (!state.showAllLabels && overlaps(sx, cy, estW, estH)) {
        if (mustShow) {
          for (const dy of [-26, 26, -52, 52]) {
            const tryY = clamp(cy + dy, minY, maxY);
            if (!overlaps(sx, tryY, estW, estH)) {
              cy = tryY;
              break;
            }
          }
        } else {
          n.lbl.style.opacity = "0";
          return;
        }
      }
      placedBoxes.push({ x: sx, y: cy, w: estW, h: estH });
      n.lbl.style.transform = `translate3d(${sx}px, ${cy}px, 0) translate(-50%, -50%)`;
      n.lbl.style.opacity = String(isSel || isHov ? 1 : isLinked ? 0.96 : clamp(n.curOpacity * 0.9, 0.28, 0.92));
      n.lbl.classList.toggle("is-selected", isSel || isHov);
      n.lbl.classList.toggle("is-linked", isLinked && !isSel);
    });

    // Keep live-attached Bezier arcs locked onto orbiting flowers & transitioning Astrolabe jewels
    for (const ln of activeArcLines) {
      const lv = ln.userData.live;
      if (!lv) continue;
      tmpVecA.copy(lv.getA());
      tmpVecB.copy(lv.getB());
      computeBezierMid(tmpVecA, tmpVecB, lv.bend, tmpMid);
      lv.curve.v0.copy(tmpVecA);
      lv.curve.v1.copy(tmpMid);
      lv.curve.v2.copy(tmpVecB);
      const posAttr = ln.geometry.getAttribute("position");
      const segs = lv.segs;
      for (let s = 0; s <= segs; s++) {
        const pt = lv.curve.getPoint(s / segs, projVec);
        posAttr.setXYZ(s, pt.x, pt.y, pt.z);
      }
      posAttr.needsUpdate = true;
    }

    // Animate traveling light pulses along active Bezier arcs
    if (pulsePoints && activePulses.length > 0) {
      const posAttr = pulsePoints.geometry.getAttribute("position");
      for (let i = 0; i < activePulses.length; i++) {
        const pl = activePulses[i];
        const t = (elapsed * pl.speed + pl.phase) % 1;
        const p = pl.curve.getPoint(t);
        posAttr.setXYZ(i, p.x, p.y, p.z);
      }
      posAttr.needsUpdate = true;
    }

    if (composer) composer.render(scene, camera);
    else renderer.render(scene, camera);
  }

  // Honor optional ?tema=<id>, ?anno=<year>, or ?luce=giorno|notte|ciclo query parameters
  const params = new URLSearchParams(window.location.search);
  const initialLight = params.get("luce");
  if (initialLight === "giorno" || initialLight === "day") setDayNightMode("day", false);
  else if (initialLight === "ciclo" || initialLight === "cycle") setDayNightMode("cycle", false);
  else syncDayNightUi(true);
  const initialTheme = params.get("tema");
  const initialYearParam = params.get("anno");
  if (initialTheme && themeNodeById.has(initialTheme)) {
    focusTheme(initialTheme, null, initialYearParam || "all");
  } else if (initialYearParam && yearNodeByYear.has(Number(initialYearParam))) {
    applyLayout(true);
    selectYear(Number(initialYearParam));
  } else {
    applyLayout(true);
  }
  animate();
}

init();

import * as THREE from "./three.module.min.js";

const DATA_URL = "./garden-data.json";
const TAU = Math.PI * 2;
const GOLDEN_ANGLE = 2.399963229728653;

const CASE_SPECIES_MAP = {
  garofano: { species: "carnation", color: "#ff2e63", accent: "#ff99b8", label: "Garofano" },
  tulipano: { species: "tulip", color: "#b266ff", accent: "#e8d1ff", label: "Tulipano" },
  papavero: { species: "poppy", color: "#ff1e38", accent: "#ff8599", label: "Papavero" },
  giallo: { species: "lotus", color: "#efff00", accent: "#fff3a1", label: "Loto" },
  giglio: { species: "lily", color: "#38bdf8", accent: "#bae6fd", label: "Giglio" },
};

const LAW_COLOR = "#38bdf8";
const LAW_ACCENT = "#c4b5fd";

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

    float alpha = (0.13 + 0.46 * fresnel + 0.24 * edgeMask + 0.19 * midrib + 0.11 * veins + 0.30 * coreGlow + 0.22 * spec1);
    alpha = clamp(alpha * uOpacity * (0.86 + 0.24 * uHighlight), 0.0, 0.86);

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
    float a = clamp((0.20 + 0.62 * fresnel + 0.3 * spec) * uOpacity, 0.0, 0.94);
    gl_FragColor = vec4(col, a);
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
  varying vec2 vUv;

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    vec2 d = vUv - vec2(0.5, 0.48);
    float dist = length(d * vec2(1.15, 1.0));
    vec3 bg = mix(uBgTint * 0.11 + vec3(0.015, 0.026, 0.055), vec3(0.006, 0.010, 0.022), smoothstep(0.0, 0.78, dist));

    vec4 sc = texture2D(tScene, vUv);
    vec3 bl = texture2D(tBloom, vUv).rgb;
    vec3 col = bg * (1.0 - sc.a) + sc.rgb + bl * uBloomStrength;

    // Gentle radial vignette
    float vig = 1.0 - smoothstep(0.52, 1.08, dist) * 0.48;
    col = aces(col * vig);
    col = pow(col, vec3(1.0 / 1.08));
    gl_FragColor = vec4(col, 1.0);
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
    // Garofano: 3 ruffled serrated crowns (MORTE)
    const tiers = [
      { n: 7, pitch: 0.34, len: 0.72, w: 0.44, r: 0.04, y: 0.06, bw: 0.55 },
      { n: 10, pitch: 0.72, len: 0.98, w: 0.58, r: 0.07, y: 0.02, bw: 0.85 },
      { n: 13, pitch: 1.08, len: 1.18, w: 0.66, r: 0.10, y: -0.02, bw: 1.05 },
    ];
    tiers.forEach((tr, ti) => {
      for (let i = 0; i < tr.n; i++) {
        const az = (i / tr.n) * TAU + ti * 0.43;
        addSculptedPetal(acc, {
          uSegs: 14,
          vSegs: 12,
          azimuth: az,
          tierPhase: ti / 2,
          bloomWeight: tr.bw,
          pitch: tr.pitch + Math.sin(i * 2.1) * 0.07,
          length: tr.len,
          width: tr.w,
          offsetR: tr.r,
          offsetY: tr.y,
          widthFn: (v) => 0.14 + Math.pow(v, 0.58) * 0.96,
          archFn: (v) => Math.sin(v * Math.PI * 0.9) * 0.18,
          cupFn: (u, v) => -u * u * 0.08 * v,
          ruffleFn: (u, v) => Math.sin(u * 9.5 + i * 1.3) * 0.095 * Math.pow(v, 1.5),
          tipFn: (u, v) => (v > 0.78 ? Math.abs(Math.sin(u * 13.0)) * -0.09 * ((v - 0.78) / 0.22) : 0),
        });
      }
    });
    coreScale = 0.2;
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
  } else if (species === "lotus") {
    // Loto: 3 wide layered boat-shaped tiers (LIBERAZIONE)
    const tiers = [
      { n: 6, pitch: 0.42, len: 0.88, w: 0.46, r: 0.14, y: 0.08, bw: 0.65 },
      { n: 9, pitch: 0.84, len: 1.18, w: 0.56, r: 0.18, y: 0.02, bw: 0.92 },
      { n: 12, pitch: 1.24, len: 1.36, w: 0.62, r: 0.20, y: -0.04, bw: 1.12 },
    ];
    tiers.forEach((tr, ti) => {
      for (let i = 0; i < tr.n; i++) {
        const az = (i / tr.n) * TAU + ti * 0.35;
        addSculptedPetal(acc, {
          uSegs: 10,
          vSegs: 14,
          azimuth: az,
          tierPhase: ti / 2,
          bloomWeight: tr.bw,
          pitch: tr.pitch,
          length: tr.len,
          width: tr.w,
          offsetR: tr.r,
          offsetY: tr.y,
          widthFn: (v) => Math.sin(Math.pow(v, 0.68) * Math.PI) * (1 - 0.18 * v),
          archFn: (v) => Math.sin(v * Math.PI * 0.92) * 0.24 - Math.pow(v, 2.0) * 0.12,
          cupFn: (u, v) => -0.18 * (1 - u * u) * Math.sin(v * Math.PI),
        });
      }
    });
    for (let i = 0; i < 18; i++) {
      const az = (i / 18) * TAU;
      addStamen(acc, [Math.cos(az) * 0.16, 0.08, Math.sin(az) * 0.16], [Math.cos(az) * 0.28, 0.36, Math.sin(az) * 0.28], 0.075, i);
    }
    coreType = "torus";
    coreScale = 0.22;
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
  };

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
    haloMat.opacity = op * ((isHero ? 0.42 : 0.26) + 0.28 * hi);
  };

  return { group, hit, uniforms, constraintRing, halo, setOpacity };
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
    haloMat.opacity = op * (0.28 + 0.32 * hi);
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
  modeSwitch: document.getElementById("mode-switch"),
  modeBtns: Array.from(document.querySelectorAll(".mode-btn")),
  btnSearch: document.getElementById("btn-search"),
  btnSpin: document.getElementById("btn-spin"),
  spinIcon: document.getElementById("spin-icon"),
  tooltip: document.getElementById("hover-tooltip"),
  hint: document.getElementById("hint-pill"),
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

  // Subtle ambient cosmic guide rings + drifting bokeh pollen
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

  const sphereGuides = new THREE.Group();
  const eqRing = makeGuideCircle(12.8, 0.08, "#93c5fd");
  eqRing.scale.set(1.18, 1, 0.88);
  sphereGuides.add(eqRing);
  const merA = makeGuideCircle(11.6, 0.045, "#a5b4fc");
  merA.rotation.x = Math.PI / 2;
  sphereGuides.add(merA);
  const merB = makeGuideCircle(11.6, 0.045, "#5eead4");
  merB.rotation.z = Math.PI / 2;
  sphereGuides.add(merB);
  const outerRing = makeGuideCircle(17.5, 0.035, "#38bdf8");
  outerRing.rotation.x = 0.22;
  sphereGuides.add(outerRing);
  guidesGroup.add(sphereGuides);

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

  // Cosmic bokeh dust
  const dustCount = 280;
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
    dSize[i] = 0.07 + Math.random() * 0.16;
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
      uOpacity: { value: 0.42 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uScale: { value: 1.8 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(dustGeo, dustMat));

  // Lookup maps
  const themeById = new Map(data.themes.map((t) => [t.id, t]));
  const caseById = new Map(data.cases.map((c) => [c.id, c]));
  const lawById = new Map(data.laws.map((l) => [l.id, l]));
  const casesByLaw = new Map();
  for (const c of data.cases) {
    if (!c.legal_milestone_id) continue;
    if (!casesByLaw.has(c.legal_milestone_id)) casesByLaw.set(c.legal_milestone_id, []);
    casesByLaw.get(c.legal_milestone_id).push(c);
  }

  dom.brandSub.textContent = `${data.counts.themes} TEMI · ${data.counts.cases} CASI · ${data.counts.laws} NORME`;

  // Create the 12 Theme Hero Flowers
  const nodesRoot = new THREE.Group();
  scene.add(nodesRoot);

  const makeLabelEl = (className) => {
    const el = document.createElement("div");
    el.className = `node-label ${className}`;
    dom.labels.appendChild(el);
    return el;
  };

  const themeNodes = [];
  const hitTargets = [];

  data.themes.forEach((t, idx) => {
    const obj = createFlowerObject(t.species, t.color, t.accent, {
      hitRadius: 1.7,
      haloScale: 4.5,
      iridescence: 0.92,
      isHero: true,
    });
    nodesRoot.add(obj.group);

    // Staggered 3-tier 3D botanical globe (4 upper + 4 mid + 4 lower) optimized for zero overlap
    const tier = Math.floor(idx / 4); // 0 = upper, 1 = mid, 2 = lower
    const slot = idx % 4;
    const tierAngles = [0.32, 1.28, 0.24];
    const th = (slot / 4) * TAU + tierAngles[tier];
    const rx = tier === 1 ? 14.5 : 12.2;
    const rz = tier === 1 ? 8.2 : 7.4;
    const ty = (tier === 0 ? 4.9 : tier === 1 ? 0.2 : -4.4) + Math.sin(th) * 0.95;
    const homePos = new THREE.Vector3(Math.cos(th) * rx, ty, Math.sin(th) * rz);
    obj.group.position.copy(homePos);

    const lbl = makeLabelEl("theme-label");
    lbl.style.setProperty("--lbl-color", t.color);
    lbl.style.setProperty("--lbl-accent", t.accent);
    lbl.innerHTML = `<div class="lbl-species">${esc(t.species_label)}</div><div class="lbl-name">${esc(t.name)}</div><div class="lbl-meta">${t.cases_count} casi · ${t.laws_count} ${t.laws_count === 1 ? "norma" : "norme"}</div>`;

    const node = {
      kind: "theme",
      id: t.id,
      data: t,
      obj,
      lbl,
      homePos,
      targetPos: homePos.clone(),
      targetScale: 1.38,
      targetOpacity: 1,
      curOpacity: 1,
      targetBloom: 0.12,
      curBloom: 0.12,
      targetHighlight: 0,
      curHighlight: 0,
      spinOffset: idx * 0.85,
      labelOffsetY: -2.05,
    };
    obj.hit.userData.node = node;
    hitTargets.push(obj.hit);
    themeNodes.push(node);
  });

  // Create Case mini glass flowers (reusing cached species geometries)
  const caseNodes = [];
  data.cases.forEach((c, idx) => {
    const sp = CASE_SPECIES_MAP[c.flower] || CASE_SPECIES_MAP.giglio;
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

    const node = {
      kind: "case",
      id: c.id,
      data: c,
      color: sp.color,
      accent: sp.accent,
      speciesLabel: sp.label,
      obj,
      lbl,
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

  // Dynamic Arc & Pulse Layer
  const arcsGroup = new THREE.Group();
  scene.add(arcsGroup);
  let activeArcLines = [];
  let activePulses = []; // { curve, speed, phase, color, size }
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

  function addArc(p0, p1, colorHex, opacity, bend = 2.2, pulses = 0, pulseSpeed = 0.28, tubeRadius = 0) {
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const dist = p0.distanceTo(p1);
    const radial = mid.clone().normalize();
    if (radial.lengthSq() < 0.001) radial.set(0, 1, 0);
    mid.addScaledVector(radial, bend * clamp(dist / 10, 0.4, 1.8));
    mid.y += bend * 0.32;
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
      const pts = curve.getPoints(36);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(colorHex),
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(geo, mat);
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

  // Helix spine for SOLO LEGGI mode
  let lawSpineLine = null;
  function buildLawHelixPositions() {
    const sorted = [...lawNodes].sort((a, b) => a.data.year - b.data.year || a.data.title.localeCompare(b.data.title));
    const pts = [];
    const n = sorted.length;
    sorted.forEach((ln, i) => {
      const t = i / Math.max(1, n - 1);
      const angle = t * TAU * 2.15 - Math.PI * 0.4;
      const r = 8.6 + Math.sin(t * Math.PI) * 1.4;
      const y = -6.8 + t * 13.6;
      const p = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      ln.helixPos = p;
      pts.push(p);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(220));
    const mat = new THREE.LineBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    lawSpineLine = new THREE.Line(geo, mat);
    lawSpineLine.visible = false;
    scene.add(lawSpineLine);
  }
  buildLawHelixPositions();

  /* ------------------------------------------------------------------------ */
  /*  App State & Layout Engine                                               */
  /* ------------------------------------------------------------------------ */

  const state = {
    mode: "themes", // "themes" | "laws" | "network"
    focusedThemeId: null,
    selectedNode: null,
    hoveredNode: null,
    yearFilter: "all",
    showLaws: true,
    showCases: true,
    showAllLabels: false,
    autoSpin: true,
    interacted: false,
    stepList: [],
    linkedIds: new Set(),
    bridgeLawId: null,
  };

  // Camera spherical coordinates
  const cam = {
    theta: 0.14,
    phi: 1.34,
    radius: 35.0,
    target: new THREE.Vector3(0, -0.35, 0),
    curTheta: 0.14,
    curPhi: 1.34,
    curRadius: 38.0,
    curTarget: new THREE.Vector3(0, -0.35, 0),
    drawerOffset: 0,
    targetBgTint: new THREE.Color("#1d4ed8"),
  };

  function setAccentColor(hex) {
    document.documentElement.style.setProperty("--accent", hex);
    cam.targetBgTint.set(hex);
  }

  function rebuildArcs() {
    clearArcs();
    state.linkedIds.clear();

    if (state.focusedThemeId) {
      const hero = themeNodeById.get(state.focusedThemeId);
      const t = hero.data;
      const center = hero.targetPos;

      for (const ln of lawNodes) {
        if (ln.targetOpacity < 0.2 || ln.id === state.bridgeLawId) continue;
        const isSel = state.selectedNode === ln;
        addArc(center, ln.targetPos, LAW_COLOR, isSel ? 0.85 : 0.22, 1.4, isSel ? 5 : 1, 0.22);
      }
      for (const cn of caseNodes) {
        if (cn.targetOpacity < 0.2) continue;
        const isSel = state.selectedNode === cn;
        addArc(center, cn.targetPos, t.color, isSel ? 0.8 : 0.16, -1.2, isSel ? 4 : 0, 0.24);
      }

      // Highlight direct X <-> Y fracture/connection when a case or law is selected
      const active = state.selectedNode || state.hoveredNode;
      if (active && active.kind === "case") {
        const lid = active.data.legal_milestone_id;
        const ln = lid ? lawNodeById.get(lid) : null;
        if (ln && ln.targetOpacity > 0.2) {
          const isOpen = active.data.flower === "giallo";
          addArc(ln.targetPos, active.targetPos, isOpen ? "#efff00" : "#ff2e63", 0.72, 2.8, 14, 0.34, 0.045);
          state.linkedIds.add(ln.id);
        }
      } else if (active && active.kind === "law") {
        const linked = casesByLaw.get(active.id) || [];
        for (const c of linked) {
          const cn = caseNodeById.get(c.id);
          if (cn && cn.targetOpacity > 0.2) {
          const isOpen = c.flower === "giallo";
          addArc(active.targetPos, cn.targetPos, isOpen ? "#efff00" : "#ff2e63", 0.62, 2.4, 6, 0.28, 0.032);
          state.linkedIds.add(cn.id);
          }
        }
      }
      finalizePulses();
      return;
    }

    if (state.mode === "network" || (state.mode === "themes" && state.hoveredNode?.kind === "theme")) {
      const focusId = state.hoveredNode?.kind === "theme" ? state.hoveredNode.id : null;
      for (const lk of data.theme_links) {
        if (state.mode === "themes" && lk.source !== focusId && lk.target !== focusId) continue;
        if (state.mode === "network" && !focusId && lk.shared_cases < 3) continue;
        if (state.mode === "network" && focusId && lk.source !== focusId && lk.target !== focusId) continue;
        const a = themeNodeById.get(lk.source);
        const b = themeNodeById.get(lk.target);
        if (!a || !b) continue;
        const strength = clamp(lk.shared_cases / 12, 0.2, 1);
        const col = focusId === lk.source ? a.data.color : focusId === lk.target ? b.data.color : "#7dd3fc";
        addArc(a.targetPos, b.targetPos, col, focusId ? 0.35 + strength * 0.5 : 0.14 + strength * 0.34, 1.5, focusId ? Math.max(1, Math.round(strength * 4)) : 1, 0.16);
      }
      finalizePulses();
      return;
    }

    if (state.mode === "laws") {
      const active = state.selectedNode?.kind === "law" ? state.selectedNode : state.hoveredNode?.kind === "law" ? state.hoveredNode : null;
      if (active) {
        const myThemes = new Set(active.data.themes || []);
        for (const other of lawNodes) {
          if (other === active) continue;
          const shared = (other.data.themes || []).filter((tid) => myThemes.has(tid));
          if (shared.length > 0) {
            const th = themeById.get(shared[0]);
            addArc(active.targetPos, other.targetPos, th ? th.color : LAW_COLOR, clamp(0.28 + shared.length * 0.2, 0.28, 0.85), -2.2, 2, 0.22);
            state.linkedIds.add(other.id);
          }
        }
      }
      finalizePulses();
    }
  }

  function applyLayout(moveCamera = true) {
    state.bridgeLawId = null;

    // Reset all visibility targets
    for (const tn of themeNodes) {
      tn.targetPos.copy(tn.homePos);
      tn.targetScale = 1.38;
      tn.targetOpacity = state.mode === "laws" ? 0 : 1;
      tn.targetBloom = 0.14;
      tn.targetHighlight = 0;
      tn.lbl.classList.remove("is-hero");
      tn.labelOffsetY = -2.05;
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

    sphereGuides.visible = !state.focusedThemeId && state.mode !== "laws";
    focusGuides.visible = Boolean(state.focusedThemeId);
    lawSpineLine.visible = !state.focusedThemeId && state.mode === "laws";

    dom.modeBtns.forEach((b) => b.classList.toggle("active", !state.focusedThemeId && b.dataset.mode === state.mode));

    if (state.focusedThemeId) {
      const hero = themeNodeById.get(state.focusedThemeId);
      const t = hero.data;
      setAccentColor(t.color);

      dom.backBtn.classList.remove("hidden");
      dom.brandDot.style.background = t.color;
      dom.brandDot.style.boxShadow = `0 0 18px ${t.color}`;
      dom.brandDot.textContent = "✿";
      dom.brandTitle.textContent = t.name;
      dom.brandSub.textContent = `${t.species_label.toUpperCase()} · ${t.cases_count} CASI · ${t.laws_count} ${t.laws_count === 1 ? "NORMA" : "NORME"}`;
      dom.casesChipDot.style.background = t.color;
      dom.casesChipDot.style.boxShadow = `0 0 8px ${t.color}`;
      dom.hint.classList.add("hidden");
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
          tn.targetPos.copy(tn.homePos).multiplyScalar(2.35);
          tn.targetScale = 0.9;
          tn.targetOpacity = 0.04;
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

      const tCases = caseNodes
        .filter((cn) => (cn.data.themes || []).includes(t.id) && matchYear(cn.data.year))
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
      dom.backBtn.classList.add("hidden");
      dom.brandDot.style.background = "#38bdf8";
      dom.brandDot.style.boxShadow = "0 0 18px rgba(56,189,248,0.5)";
      dom.brandDot.textContent = "§";
      dom.brandTitle.textContent = "SOLO LEGGI · 1973-2022";
      dom.brandSub.textContent = `${data.counts.laws} NORME E SENTENZE · SPIRALE CRONOLOGICA`;
      dom.focusDock.classList.add("hidden");
      if (!state.interacted) dom.hint.classList.remove("hidden");
      dom.hint.textContent = "Elica cronologica 1973 -> 2022 · Clicca una legge per vederne l'evoluzione";

      for (const ln of lawNodes) {
        ln.targetPos.copy(ln.helixPos);
        const isSel = ln === state.selectedNode;
        ln.targetScale = isSel ? 1.55 : ln.isLandmark ? 1.12 : 0.78;
        ln.targetOpacity = 0.94;
        ln.targetHighlight = isSel ? 0.95 : ln.isLandmark ? 0.25 : 0;
      }
      state.stepList = [...lawNodes].sort((a, b) => a.data.year - b.data.year);
      if (moveCamera) {
        cam.phi = 1.38;
        cam.radius = 29.0;
        cam.target.set(0, 0, 0);
      }
    } else {
      // "themes" or "network"
      setAccentColor(state.mode === "network" ? "#00f5d4" : "#2563eb");
      dom.backBtn.classList.add("hidden");
      dom.brandDot.style.background = "#efff00";
      dom.brandDot.style.boxShadow = "0 0 18px rgba(239,255,0,0.36)";
      dom.brandDot.textContent = "pz";
      dom.brandTitle.textContent = "I DIMENTICATI";
      dom.brandSub.textContent = `${data.counts.themes} TEMI · ${data.counts.cases} CASI · ${data.counts.laws} NORME`;
      dom.focusDock.classList.add("hidden");
      if (!state.interacted) dom.hint.classList.remove("hidden");
      dom.hint.textContent =
        state.mode === "network"
          ? "Connessioni tra i 12 temi condivisi · Passa su un fiore per isolare i suoi legami"
          : "Trascina per orbitare · Scorri per zoomare · Clicca un fiore per sbocciarlo";
      state.stepList = themeNodes;
      if (moveCamera) {
        cam.phi = 1.34;
        cam.radius = 35.0;
        cam.target.set(0, -0.35, 0);
      }
    }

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

  function focusTheme(themeId, openCaseOrLaw = null) {
    if (!themeNodeById.has(themeId)) return;
    state.mode = "themes";
    state.focusedThemeId = themeId;
    state.yearFilter = "all";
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
    closeDrawer(false);
    applyLayout(true);
  }

  function selectNode(node) {
    state.interacted = true;
    if (node.kind === "theme") {
      if (state.focusedThemeId === node.id) {
        openDrawer(node);
      } else {
        focusTheme(node.id);
      }
      return;
    }
    state.selectedNode = node;
    applyLayout(false);
    openDrawer(node);
    // Gently swing camera azimuth toward selected orbiting node (x = -r*sinP*sin(theta), z = r*sinP*cos(theta))
    if (node.targetPos.x !== 0 || node.targetPos.z !== 0) {
      const desired = -Math.atan2(node.targetPos.x, node.targetPos.z);
      let diff = desired - cam.theta;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      cam.theta += diff * 0.88;
    }
  }

  /* ------------------------------------------------------------------------ */
  /*  Detail Drawer Rendering                                                 */
  /* ------------------------------------------------------------------------ */

  function openDrawer(node) {
    dom.drawer.classList.remove("hidden");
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
              const sp = CASE_SPECIES_MAP[c.flower] || CASE_SPECIES_MAP.giglio;
              return `<button class="linked-item-btn" data-jump-case="${esc(c.id)}" type="button"><span class="ldot" style="--ld:${sp.color}"></span><span><strong>${esc(c.year)}</strong> · ${esc(c.name)}</span></button>`;
            }).join("")}
          </div>
        </div>
      `;
    } else if (node.kind === "case") {
      const c = node.data;
      const sp = CASE_SPECIES_MAP[c.flower] || CASE_SPECIES_MAP.giglio;
      const law = c.legal_milestone_id ? lawById.get(c.legal_milestone_id) : null;
      const isOpen = c.flower === "giallo";
      const pUrl = safeUrl(c.photo_url);

      dom.drawerEyebrow.style.color = sp.color;
      dom.drawerEyebrow.innerHTML = `<span class="dot"></span>${esc(c.flower_label)} · ${esc(c.date || c.year)}`;

      const placeParts = [c.structure_name, c.city].filter(Boolean).join(" · ");
      const mediaHtml = pUrl
        ? `<div class="drawer-photo-wrap" id="drawer-photo-wrap"><img src="${esc(pUrl)}" alt="${esc(c.name)}" id="drawer-photo-img" />${c.photo_credit ? `<div class="drawer-photo-credit">${esc(c.photo_credit)}</div>` : ""}</div>`
        : `<div class="matricola-badge">Scheda Matricola · Nessuna foto d'archivio pubblica</div>`;

      const lawHtml = law
        ? `<div class="drawer-card law-card">
            <div class="card-kicker">La Legge sulla carta (${esc(law.year)})</div>
            <div class="card-text">${esc(law.on_paper || law.title)}</div>
            <button class="jump-law-btn" data-jump-law="${esc(law.id)}" type="button">
              <span>${esc(law.title)}</span><span>→</span>
            </button>
          </div>`
        : "";

      const gapHtml = c.legal_gap_note
        ? `<div class="drawer-card ${isOpen ? "open-card" : "gap-card"}">
            <div class="card-kicker">${isOpen ? "Apertura · Oltre la norma" : "Frattura · La Realtà"}</div>
            <div class="card-text">${esc(c.legal_gap_note)}</div>
          </div>`
        : "";

      const themesHtml = (c.themes || [])
        .map((tid) => themeById.get(tid))
        .filter(Boolean)
        .map((t) => `<button class="theme-pill-btn" data-jump-theme="${esc(t.id)}" style="--pill-c:${t.color}" type="button">${esc(t.name)}</button>`)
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
        ${lawHtml}
        ${gapHtml}
        ${c.summary ? `<div class="drawer-card"><div class="card-kicker">Storia e documentazione</div><div class="card-text">${esc(c.summary)}</div></div>` : ""}
        ${c.outcome ? `<div class="drawer-card"><div class="card-kicker">Esito</div><div class="card-text">${esc(c.outcome)}</div></div>` : ""}
        ${themesHtml ? `<div><div class="card-kicker">Temi collegati (clicca per volarci)</div><div class="theme-pills">${themesHtml}</div></div>` : ""}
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
          const sp = CASE_SPECIES_MAP[c.flower] || CASE_SPECIES_MAP.giglio;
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

      dom.drawerBody.innerHTML = `
        <h2 class="drawer-title">${esc(l.title)}</h2>
        ${l.on_paper ? `<div class="drawer-card law-card"><div class="card-kicker">La Legge sulla carta</div><div class="card-text">${esc(l.on_paper)}</div></div>` : ""}
        ${l.real_gap ? `<div class="drawer-card gap-card"><div class="card-kicker">Scarto nella realtà</div><div class="card-text">${esc(l.real_gap)}</div></div>` : ""}
        ${casesHtml ? `<div class="drawer-card"><div class="card-kicker">Casi collegati (${linked.length})</div><div class="linked-list">${casesHtml}</div></div>` : ""}
        ${artsHtml ? `<div class="drawer-card"><div class="card-kicker">Articoli chiave</div><div>${artsHtml}</div></div>` : ""}
        ${themesHtml ? `<div><div class="card-kicker">Temi collegati</div><div class="theme-pills">${themesHtml}</div></div>` : ""}
        ${sourcesHtml ? `<div><div class="card-kicker">Fonti ufficiali</div><div class="sources-list">${sourcesHtml}</div></div>` : ""}
      `;
    }

    // Wire cross-navigation inside drawer
    dom.drawerBody.querySelectorAll("[data-jump-theme]").forEach((btn) => {
      btn.addEventListener("click", () => focusTheme(btn.dataset.jumpTheme));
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
          state.mode = "laws";
          state.selectedNode = ln;
          applyLayout(true);
          openDrawer(ln);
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

  function closeDrawer(resetSelection = true) {
    dom.drawer.classList.add("hidden");
    if (resetSelection && state.selectedNode) {
      state.selectedNode = null;
      applyLayout(false);
    }
  }

  function stepSelection(dir) {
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
    ...data.themes.map((t) => ({ kind: "theme", id: t.id, title: t.name, sub: `${t.species_label} · ${t.cases_count} casi · ${t.laws_count} norme`, badge: "Tema", color: t.color, hay: `${t.name} ${t.species_label} ${t.subtitle}`.toLowerCase() })),
    ...data.cases.map((c) => {
      const sp = CASE_SPECIES_MAP[c.flower] || CASE_SPECIES_MAP.giglio;
      return { kind: "case", id: c.id, title: c.name, sub: `${c.year} · ${c.city || c.structure_name || "Italia"}`, badge: sp.label, color: sp.color, hay: `${c.name} ${c.year} ${c.city} ${c.structure_name} ${c.summary}`.toLowerCase() };
    }),
    ...data.laws.map((l) => ({ kind: "law", id: l.id, title: l.title, sub: `${l.year} · ${l.type}`, badge: "Norma", color: LAW_COLOR, hay: `${l.title} ${l.year} ${l.type} ${l.on_paper}`.toLowerCase() })),
  ];

  function renderSearch(q) {
    const term = q.trim().toLowerCase();
    const hits = term ? searchIndex.filter((it) => it.hay.includes(term)).slice(0, 18) : searchIndex.slice(0, 12);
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
        if (k === "theme") focusTheme(id);
        else if (k === "case") {
          const cn = caseNodeById.get(id);
          if (cn) focusTheme((cn.data.themes || [])[0] || "internamento", cn);
        } else if (k === "law") {
          const ln = lawNodeById.get(id);
          if (ln) {
            state.focusedThemeId = null;
            state.mode = "laws";
            state.selectedNode = ln;
            applyLayout(true);
            openDrawer(ln);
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
  /*  UI & Pointer Event Listeners                                            */
  /* ------------------------------------------------------------------------ */

  dom.backBtn.addEventListener("click", exitFocus);
  dom.drawerClose.addEventListener("click", () => closeDrawer(true));
  dom.drawerPrev.addEventListener("click", () => stepSelection(-1));
  dom.drawerNext.addEventListener("click", () => stepSelection(1));
  dom.btnPrevItem.addEventListener("click", () => stepSelection(-1));
  dom.btnNextItem.addEventListener("click", () => stepSelection(1));

  dom.modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.mode = btn.dataset.mode;
      state.focusedThemeId = null;
      state.selectedNode = null;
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

  dom.btnSpin.addEventListener("click", () => {
    state.autoSpin = !state.autoSpin;
    dom.spinIcon.textContent = state.autoSpin ? "❚❚" : "▶";
  });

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
    if (e.key === "Escape") {
      if (!dom.drawer.classList.contains("hidden")) closeDrawer(true);
      else if (state.focusedThemeId) exitFocus();
    } else if (e.key === "ArrowRight") {
      stepSelection(1);
    } else if (e.key === "ArrowLeft") {
      stepSelection(-1);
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
      if (node && node.obj.group.visible && node.targetOpacity > 0.15) {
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
    if (node.kind === "theme") {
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
        cam.radius = clamp(pinchStartRadius * (pinchStartDist / dist), 6.0, 46);
      }
      return;
    }
    if (isDragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedDist += Math.hypot(dx, dy);
      cam.theta -= dx * 0.0056;
      cam.phi = clamp(cam.phi - dy * 0.0052, 0.24, Math.PI - 0.28);
      if (movedDist > 10 && !state.interacted) {
        state.interacted = true;
        dom.hint.style.opacity = "0";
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
        selectNode(picked);
        dom.tooltip.classList.add("hidden");
      }
    }
    if (activePointers.size === 0) isDragging = false;
  });

  dom.canvas.addEventListener("pointercancel", (e) => {
    activePointers.delete(e.pointerId);
    isDragging = false;
  });

  dom.canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      cam.radius = clamp(cam.radius * (1 + Math.sign(e.deltaY) * 0.08), 6.0, 46);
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
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    if (state.autoSpin && !isDragging && activePointers.size === 0) {
      cam.theta += (state.focusedThemeId ? 0.032 : 0.055) * dt;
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

    if (composer) {
      composer.compMat.uniforms.uBgTint.value.lerp(cam.targetBgTint, 1 - Math.exp(-2.2 * dt));
    }

    dustMat.uniforms.uTime.value = elapsed;
    sphereGuides.rotation.y = elapsed * 0.015;
    heroHaloRing.rotation.z = elapsed * 0.08;

    // Update Theme Flowers
    for (const tn of themeNodes) {
      const isHov = state.hoveredNode === tn;
      const isHero = state.focusedThemeId === tn.id;
      tn.curOpacity = damp(tn.curOpacity, tn.targetOpacity, 6.0, dt);
      tn.curBloom = damp(tn.curBloom, tn.targetBloom + (isHov ? 0.55 : 0), 5.0, dt);
      tn.curHighlight = damp(tn.curHighlight, tn.targetHighlight + (isHov ? 0.75 : 0), 7.5, dt);

      tn.obj.group.visible = tn.curOpacity > 0.01;
      if (tn.obj.group.visible) {
        tn.obj.group.position.lerp(tn.targetPos, 1 - Math.exp(-5.0 * dt));
        const bob = Math.sin(elapsed * 0.9 + tn.spinOffset) * (isHero ? 0.14 : 0.22);
        tn.obj.group.position.y += bob * dt * 1.4;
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

      // Project label
      if (tn.curOpacity > 0.25) {
        projVec.copy(tn.obj.group.position);
        projVec.y += tn.labelOffsetY;
        projVec.project(camera);
        if (projVec.z < 1) {
          const sx = clamp((projVec.x * 0.5 + 0.5) * window.innerWidth, 82, window.innerWidth - 82);
          const sy = clamp((-projVec.y * 0.5 + 0.5) * window.innerHeight, 68, window.innerHeight - (state.focusedThemeId ? 112 : 92));
          const depthAlpha = isHero ? 1 : clamp(1.18 - projVec.z * 0.42, 0.38, 1);
          tn.lbl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, 0)`;
          tn.lbl.style.opacity = String((depthAlpha * tn.curOpacity).toFixed(2));
          tn.lbl.classList.toggle("is-hovered", isHov);
        } else {
          tn.lbl.style.opacity = "0";
        }
      } else {
        tn.lbl.style.opacity = "0";
      }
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
      n.curHighlight = damp(n.curHighlight, (isSel ? 1.0 : isHov ? 0.85 : isLinked ? 0.65 : n.targetHighlight), 7.5, dt);

      n.obj.group.visible = n.curOpacity > 0.012 && n.obj.group.scale.x > 0.005 || n.targetOpacity > 0.05;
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

      if (n.curOpacity > 0.22 && n.targetOpacity > 0.2) {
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

    // Show clean, non-crowded orbit labels with 2D AABB collision avoidance & safe viewport margins
    const maxLabels = state.showAllLabels ? 80 : state.mode === "laws" ? 12 : orbitCandidates.length <= 16 ? 16 : 12;
    const minY = 66;
    const maxY = window.innerHeight - (state.focusedThemeId ? 76 : 62);
    const placedBoxes = [];
    const overlaps = (x1, y1, w1, h1) =>
      placedBoxes.some((b) => Math.abs(x1 - b.x) < (w1 + b.w) * 0.5 && Math.abs(y1 - b.y) < (h1 + b.h) * 0.5);

    orbitCandidates.sort((a, b) => b.priority - a.priority);
    orbitCandidates.forEach((item, i) => {
      const { n, isSel, isHov, isLinked } = item;
      const mustShow = isSel || isHov || isLinked;
      if (!mustShow && i >= maxLabels) {
        n.lbl.style.opacity = "0";
        return;
      }
      const isLaw = n.kind === "law";
      const estW = Math.min(210, 56 + (isLaw ? n.data.short_title.length : n.data.short_name.length) * 5.2);
      const estH = 24;
      const sx = clamp(item.sx, estW * 0.5 + 10, window.innerWidth - estW * 0.5 - 10);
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

  // Honor optional ?tema=<id> query parameter
  const params = new URLSearchParams(window.location.search);
  const initialTheme = params.get("tema");
  if (initialTheme && themeNodeById.has(initialTheme)) {
    focusTheme(initialTheme);
  } else {
    applyLayout(true);
  }
  animate();
}

init();

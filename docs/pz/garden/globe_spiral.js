import * as THREE from "../three.module.min.js";

const TAU = Math.PI * 2;

export const SPIRAL_DEFAULTS = {
  startYear: 1973,
  endYear: 2026,
  turns: 1.32,
  startAngle: Math.PI * 0.62,
  rStart: 6.75,
  rEnd: 8.95,
  yStart: -3.35,
  yEnd: 3.75,
};

/**
 * Pure deterministic mapping from calendar year (1973-2026) to a 3D point on the
 * ascending helical Spiral of Laws wrapping around the central Globe.
 */
export function yearToSpiralPosition(year, cfg = SPIRAL_DEFAULTS, out = null) {
  const startYear = cfg.startYear ?? SPIRAL_DEFAULTS.startYear;
  const endYear = cfg.endYear ?? SPIRAL_DEFAULTS.endYear;
  const span = Math.max(1, endYear - startYear);
  const t = Math.max(0, Math.min(1, (Number(year) - startYear) / span));
  const angle = (cfg.startAngle ?? SPIRAL_DEFAULTS.startAngle) + t * (cfg.turns ?? SPIRAL_DEFAULTS.turns) * TAU;
  const radius = (cfg.rStart ?? SPIRAL_DEFAULTS.rStart) + t * ((cfg.rEnd ?? SPIRAL_DEFAULTS.rEnd) - (cfg.rStart ?? SPIRAL_DEFAULTS.rStart));
  const y = (cfg.yStart ?? SPIRAL_DEFAULTS.yStart) + t * ((cfg.yEnd ?? SPIRAL_DEFAULTS.yEnd) - (cfg.yStart ?? SPIRAL_DEFAULTS.yStart));
  const target = out || new THREE.Vector3();
  target.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  return { pos: target, angle, radius, y, t };
}

const NOISE_GLSL = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm3D(vec3 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amp * noise3D(p);
    p = p * 2.05 + vec3(1.7, 9.2, 4.3);
    amp *= 0.5;
  }
  return value;
}
`;

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
uniform float uTime;
uniform float uDayFactor;
uniform float uTwilight;
uniform vec3 uSunDir;
uniform vec3 uAccent;
varying vec3 vDir;
${NOISE_GLSL}

void main() {
  vec3 dir = normalize(vDir);
  float up = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

  // Night velvet cosmos with subtle galactic mist
  vec3 galNormal = normalize(vec3(-0.46, 0.81, 0.36));
  float planeDist = abs(dot(dir, galNormal));
  float band = exp(-pow(planeDist / 0.19, 1.7));
  float clouds = fbm3D(dir * 3.8 + vec3(0.0, uTime * 0.002, 1.4));
  vec3 nightBase = mix(vec3(0.008, 0.014, 0.032), vec3(0.016, 0.028, 0.062), up);
  vec3 nebulaCol = mix(vec3(0.11, 0.15, 0.34), vec3(0.28, 0.16, 0.28), clouds);
  vec3 nightSky = nightBase + nebulaCol * band * (0.24 + 0.45 * clouds) + uAccent * 0.03 * (1.0 - abs(dir.y));

  // Daylight clean architectural sky / light conservatory
  vec3 dayHorizon = vec3(0.955, 0.968, 0.988);
  vec3 dayZenith = vec3(0.765, 0.865, 0.965);
  vec3 dayLower = vec3(0.905, 0.935, 0.972);
  vec3 daySky = mix(dayLower, mix(dayHorizon, dayZenith, smoothstep(0.45, 0.98, up)), smoothstep(0.12, 0.55, up));
  float sunAlign = max(0.0, dot(dir, normalize(uSunDir)));
  daySky += vec3(0.10, 0.08, 0.03) * pow(sunAlign, 8.0);

  // Warm amber-rose twilight bridge
  vec3 twHorizon = vec3(0.42, 0.24, 0.32);
  vec3 twZenith = vec3(0.09, 0.13, 0.28);
  vec3 twSky = mix(twHorizon, twZenith, smoothstep(0.32, 0.92, up));
  twSky += vec3(0.55, 0.28, 0.16) * pow(sunAlign, 5.0) * 0.55;

  vec3 col = mix(nightSky, daySky, smoothstep(0.08, 0.92, uDayFactor));
  col = mix(col, twSky, uTwilight * 0.55);
  gl_FragColor = vec4(col, 1.0);
}
`;

const GLOBE_VERT = /* glsl */ `
varying vec3 vLocalDir;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
void main() {
  vLocalDir = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const GLOBE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uDayFactor;
uniform float uTwilight;
uniform float uOpacity;
uniform vec3 uSunDir;
uniform vec3 uAccent;
varying vec3 vLocalDir;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
${NOISE_GLSL}

void main() {
  if (uOpacity < 0.01) discard;
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);
  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.2);
  float rimSharp = pow(1.0 - ndotv, 4.8);

  // Local hemisphere blend: combines global dayFactor with solar illumination so the terminator breathes
  float solarDot = dot(N, L);
  float solarLit = smoothstep(-0.34, 0.42, solarDot);
  float localDay = clamp(mix(solarLit * 0.25, 0.58 + solarLit * 0.42, uDayFactor), 0.0, 1.0);
  float localNight = 1.0 - localDay;

  // Architectural meridian & parallel graticule (law on paper geometry)
  float lon = atan(vLocalDir.z, vLocalDir.x);
  float lat = asin(clamp(vLocalDir.y, -1.0, 1.0));
  float gLon = pow(max(0.0, 1.0 - abs(sin(lon * 6.0))), 26.0);
  float gLat = pow(max(0.0, 1.0 - abs(sin(lat * 6.0))), 26.0);
  float grid = clamp(gLon + gLat, 0.0, 1.0);

  // Fine architectural crystal hairline fractures revealed inside dark glass at night
  float relief = fbm3D(vLocalDir * 2.8 + vec3(0.0, uTime * 0.014, 0.0));
  float ridgeA = abs(fbm3D(vLocalDir * 4.4 - vec3(uTime * 0.012, 0.3, -uTime * 0.01)) - 0.5);
  float ridgeB = abs(fbm3D(vLocalDir * 7.8 + vec3(1.4, -uTime * 0.015, 0.9)) - 0.5);
  float hairlineA = smoothstep(0.022, 0.0035, ridgeA);
  float hairlineB = smoothstep(0.016, 0.0025, ridgeB) * 0.52;
  float fractureVein = clamp(hairlineA + hairlineB, 0.0, 1.0);
  float veinPulse = 0.72 + 0.28 * sin(uTime * 1.6 + relief * 5.0);

  // DAY FACE ("Come dovrebbero essere": luminous porcelain paper + clear cerulean architecture)
  vec3 dayPaper = mix(vec3(0.84, 0.91, 0.98), vec3(0.98, 0.99, 1.0), 0.35 + 0.65 * solarLit);
  vec3 dayTint = mix(vec3(0.18, 0.46, 0.82), vec3(0.12, 0.62, 0.72), relief);
  vec3 dayCol = mix(dayPaper, dayTint, 0.16 + 0.14 * relief);
  dayCol = mix(dayCol, vec3(0.11, 0.36, 0.78), grid * 0.46);
  vec3 H = normalize(L + V);
  float spec = pow(max(0.0, dot(N, H)), 38.0);
  dayCol += vec3(1.0, 0.98, 0.92) * spec * 0.34;
  dayCol += vec3(0.45, 0.74, 0.98) * fresnel * 0.38;

  // NIGHT FACE ("Come sono di fatto": smoky dark blown crystal + fine glowing hairline fissures)
  vec3 nightCore = mix(vec3(0.014, 0.026, 0.068), vec3(0.036, 0.072, 0.165), relief * 0.55);
  vec3 veinCol = mix(vec3(1.0, 0.22, 0.48), vec3(1.0, 0.76, 0.88), hairlineA * 0.45);
  vec3 nightCol = nightCore;
  nightCol += vec3(0.24, 0.56, 0.94) * grid * 0.22;
  nightCol += veinCol * fractureVein * veinPulse * 1.08;
  nightCol += mix(vec3(0.22, 0.68, 1.0), uAccent, 0.35) * (fresnel * 0.76 + rimSharp * 0.62);
  nightCol += vec3(0.85, 0.94, 1.0) * spec * 0.24;

  vec3 col = mix(nightCol, dayCol, localDay);

  // Subtle amber-copper twilight terminator band
  float termX = solarDot / 0.24;
  float termBand = exp(-termX * termX) * (0.28 + 0.72 * uTwilight);
  col += vec3(0.96, 0.48, 0.24) * termBand * 0.36;

  float alpha = mix(0.54 + fresnel * 0.34 + fractureVein * 0.22, 0.88 + fresnel * 0.10, uDayFactor) * uOpacity;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
}
`;

const ATMO_FRAG = /* glsl */ `
uniform float uTime;
uniform float uDayFactor;
uniform float uTwilight;
uniform float uOpacity;
uniform vec3 uSunDir;
varying vec3 vLocalDir;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  if (uOpacity < 0.01) discard;
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);
  float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.8);
  float sunDot = dot(N, L);

  vec3 dayHalo = vec3(0.24, 0.58, 0.95);
  vec3 nightHalo = vec3(0.14, 0.40, 0.84);
  vec3 col = mix(nightHalo, dayHalo, uDayFactor);

  // Polar aurora shimmering delicately at night
  float nightMask = (1.0 - smoothstep(0.25, 0.75, uDayFactor));
  float absY = abs(vLocalDir.y);
  float polarBand = smoothstep(0.56, 0.78, absY) * (1.0 - smoothstep(0.84, 0.98, absY));
  float lon = atan(vLocalDir.z, vLocalDir.x);
  float curtain = 0.5 + 0.5 * sin(lon * 5.0 + uTime * 0.42 + sin(lon * 2.0 - uTime * 0.2) * 1.3);
  float curtain2 = 0.5 + 0.5 * sin(lon * 8.0 - uTime * 0.28 + absY * 10.0);
  float aurora = nightMask * polarBand * smoothstep(0.32, 0.9, curtain * 0.62 + curtain2 * 0.38) * (0.4 + 0.6 * fresnel);
  col += mix(vec3(0.05, 0.92, 0.72), vec3(0.52, 0.44, 0.98), curtain2) * aurora * 0.9;

  // Twilight scattering
  float tw = exp(-pow((sunDot + 0.03) / 0.30, 2.0)) * (0.2 + 0.8 * uTwilight);
  col = mix(col, vec3(0.98, 0.54, 0.28), tw * 0.5 * fresnel);

  float alpha = clamp((fresnel * mix(0.38, 0.24, uDayFactor) + aurora * 0.28) * uOpacity, 0.0, 0.56);
  gl_FragColor = vec4(col, alpha);
}
`;

const CLOUD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uDayFactor;
uniform float uOpacity;
uniform vec3 uSunDir;
varying vec3 vLocalDir;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
${NOISE_GLSL}

void main() {
  if (uOpacity < 0.01) discard;
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 p = vLocalDir * 3.4 + vec3(uTime * 0.035, 0.0, -uTime * 0.022);
  float n = fbm3D(p);
  float wisp = smoothstep(0.49, 0.78, n);
  if (wisp < 0.02) discard;
  float lit = smoothstep(-0.3, 0.65, dot(N, L));
  vec3 dayCol = mix(vec3(0.74, 0.85, 0.96), vec3(1.0, 1.0, 1.0), lit);
  vec3 nightCol = mix(vec3(0.14, 0.24, 0.45), vec3(0.45, 0.65, 0.92), lit);
  vec3 col = mix(nightCol, dayCol, uDayFactor);
  float alpha = wisp * mix(0.14, 0.34, uDayFactor) * uOpacity;
  gl_FragColor = vec4(col, alpha);
}
`;

const FIREFLY_VERT = /* glsl */ `
uniform float uTime;
uniform float uNightFactor;
uniform float uPixelRatio;
attribute vec3 aSeed;
varying float vAlpha;
varying float vTint;
void main() {
  float t = uTime * (0.35 + aSeed.y * 0.4) + aSeed.x * 6.28318;
  vec3 hover = vec3(
    sin(t * 1.05 + aSeed.z * 4.0) * 0.42,
    cos(t * 0.82 + aSeed.x * 5.0) * 0.34,
    sin(t * 0.95 - aSeed.y * 4.0) * 0.42
  );
  vec4 mvPosition = modelViewMatrix * vec4(position + hover, 1.0);
  float blink = smoothstep(0.26, 0.95, 0.5 + 0.5 * sin(uTime * (1.1 + aSeed.y * 1.4) + aSeed.x * 6.28318));
  vAlpha = uNightFactor * blink * 0.86;
  vTint = aSeed.z;
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = uNightFactor < 0.02 ? 0.0 : clamp((92.0 * (0.65 + aSeed.y * 0.8) * uPixelRatio) / max(6.0, -mvPosition.z), 1.5, 8.5);
}
`;

const FIREFLY_FRAG = /* glsl */ `
varying float vAlpha;
varying float vTint;
void main() {
  if (vAlpha <= 0.01) discard;
  float d = length(gl_PointCoord - vec2(0.5));
  if (d > 0.5) discard;
  float glow = exp(-d * d * 24.0) + exp(-d * d * 6.5) * 0.45;
  vec3 col = mix(vec3(0.94, 1.0, 0.16), vec3(0.24, 0.92, 0.98), step(0.55, vTint));
  gl_FragColor = vec4(col, clamp(glow * vAlpha, 0.0, 0.94));
}
`;

const STAR_VERT = /* glsl */ `
uniform float uNightFactor;
uniform float uPixelRatio;
attribute float aSize;
attribute vec3 aColor;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor;
  vAlpha = uNightFactor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uNightFactor < 0.02 ? 0.0 : clamp(aSize * uPixelRatio * (180.0 / max(12.0, -mv.z)), 1.1, 6.5);
}
`;

const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  if (vAlpha <= 0.01) discard;
  float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
  if (d > 1.0) discard;
  float core = smoothstep(1.0, 0.0, d);
  vec3 col = mix(vColor, vec3(1.0, 0.98, 0.94), pow(core, 4.0) * 0.65);
  gl_FragColor = vec4(col, pow(core, 2.1) * vAlpha * 0.88);
}
`;

/**
 * Builds the procedural Sky Dome, Starfield, Dual-Face Central Globe,
 * Atmosphere + Aurora, Cloud Veil, Nocturnal Fireflies, and Ascending 1973-2026 Law Spiral.
 */
export function createGlobeAndSpiralRig({ maxCaseYear = 1980, maxLawYear = 2022, activeYearSet = new Set(), majorYears = new Set() } = {}) {
  const skyUniforms = {
    uTime: { value: 0 },
    uDayFactor: { value: 0 },
    uTwilight: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.56, 0.54, 0.63).normalize() },
    uAccent: { value: new THREE.Color("#38bdf8") },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(96, 36, 24),
    new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
  skyDome.renderOrder = -20;

  // Multi-tint starfield visible at night
  const starCount = 780;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const starSz = new Float32Array(starCount);
  const palette = [
    new THREE.Color("#dbeafe"),
    new THREE.Color("#fef3c7"),
    new THREE.Color("#e0f2fe"),
    new THREE.Color("#f5d0fe"),
  ];
  for (let i = 0; i < starCount; i++) {
    const r = 64 + Math.random() * 24;
    const th = Math.random() * TAU;
    const ph = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.cos(ph);
    starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const c = palette[i % palette.length];
    starCol[i * 3] = c.r;
    starCol[i * 3 + 1] = c.g;
    starCol[i * 3 + 2] = c.b;
    starSz[i] = 0.55 + Math.random() * 1.35;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("aColor", new THREE.BufferAttribute(starCol, 3));
  starGeo.setAttribute("aSize", new THREE.BufferAttribute(starSz, 1));
  const starUniforms = {
    uNightFactor: { value: 1.0 },
    uPixelRatio: { value: Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2) },
  };
  const starPoints = new THREE.Points(
    starGeo,
    new THREE.ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      uniforms: starUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  starPoints.renderOrder = -15;

  // Central Globe + Spiral Assembly
  const rootGroup = new THREE.Group();
  const coreGroup = new THREE.Group();
  rootGroup.add(coreGroup);

  const globeUniforms = {
    uTime: { value: 0 },
    uDayFactor: { value: 0 },
    uTwilight: { value: 0 },
    uOpacity: { value: 0.94 },
    uSunDir: { value: new THREE.Vector3(0.56, 0.54, 0.63).normalize() },
    uAccent: { value: new THREE.Color("#38bdf8") },
  };
  const globeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(4.15, 64, 48),
    new THREE.ShaderMaterial({
      vertexShader: GLOBE_VERT,
      fragmentShader: GLOBE_FRAG,
      uniforms: globeUniforms,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    })
  );
  globeMesh.renderOrder = 1;
  coreGroup.add(globeMesh);

  const cloudUniforms = {
    uTime: { value: 0 },
    uDayFactor: { value: 0 },
    uOpacity: { value: 0.94 },
    uSunDir: { value: new THREE.Vector3(0.56, 0.54, 0.63).normalize() },
  };
  const cloudMesh = new THREE.Mesh(
    new THREE.SphereGeometry(4.38, 48, 36),
    new THREE.ShaderMaterial({
      vertexShader: GLOBE_VERT,
      fragmentShader: CLOUD_FRAG,
      uniforms: cloudUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  cloudMesh.renderOrder = 2;
  coreGroup.add(cloudMesh);

  const atmoUniforms = {
    uTime: { value: 0 },
    uDayFactor: { value: 0 },
    uTwilight: { value: 0 },
    uOpacity: { value: 0.94 },
    uSunDir: { value: new THREE.Vector3(0.56, 0.54, 0.63).normalize() },
  };
  const atmoMesh = new THREE.Mesh(
    new THREE.SphereGeometry(4.72, 48, 36),
    new THREE.ShaderMaterial({
      vertexShader: GLOBE_VERT,
      fragmentShader: ATMO_FRAG,
      uniforms: atmoUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  atmoMesh.renderOrder = 2;
  coreGroup.add(atmoMesh);

  // Nocturnal Fireflies / Memory Spores around the Globe & Spiral
  const ffCount = 190;
  const ffPos = new Float32Array(ffCount * 3);
  const ffSeed = new Float32Array(ffCount * 3);
  for (let i = 0; i < ffCount; i++) {
    const r = 5.2 + Math.random() * 12.5;
    const th = Math.random() * TAU;
    const y = (Math.random() - 0.5) * 11.0;
    ffPos[i * 3] = Math.cos(th) * r;
    ffPos[i * 3 + 1] = y;
    ffPos[i * 3 + 2] = Math.sin(th) * r;
    ffSeed[i * 3] = Math.random();
    ffSeed[i * 3 + 1] = Math.random();
    ffSeed[i * 3 + 2] = Math.random();
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPos, 3));
  ffGeo.setAttribute("aSeed", new THREE.BufferAttribute(ffSeed, 3));
  const ffUniforms = {
    uTime: { value: 0 },
    uNightFactor: { value: 1.0 },
    uPixelRatio: { value: Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2) },
  };
  const fireflies = new THREE.Points(
    ffGeo,
    new THREE.ShaderMaterial({
      vertexShader: FIREFLY_VERT,
      fragmentShader: FIREFLY_FRAG,
      uniforms: ffUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  fireflies.renderOrder = 3;
  rootGroup.add(fireflies);

  // Ascending Helical Spiral of Laws (1973 -> 2026)
  const spiralGroup = new THREE.Group();
  rootGroup.add(spiralGroup);

  const sampleSpiralPoints = (fromYr, toYr, steps, rOff = 0, yOff = 0) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const yr = fromYr + (i / steps) * (toYr - fromYr);
      const sp = yearToSpiralPosition(yr);
      const r = sp.radius + rOff;
      pts.push(new THREE.Vector3(Math.cos(sp.angle) * r, sp.y + yOff, Math.sin(sp.angle) * r));
    }
    return pts;
  };

  const fullPts = sampleSpiralPoints(SPIRAL_DEFAULTS.startYear, SPIRAL_DEFAULTS.endYear, 180);
  const mainSpiralCurve = new THREE.CatmullRomCurve3(fullPts);
  const railMainMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#38bdf8"),
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const railMain = new THREE.Mesh(new THREE.TubeGeometry(mainSpiralCurve, 180, 0.036, 7, false), railMainMat);
  railMain.renderOrder = 3;
  spiralGroup.add(railMain);

  const innerPts = sampleSpiralPoints(SPIRAL_DEFAULTS.startYear, SPIRAL_DEFAULTS.endYear, 140, -0.34, -0.06);
  const innerCurve = new THREE.CatmullRomCurve3(innerPts);
  const railInnerMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#93c5fd"),
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const railInner = new THREE.Mesh(new THREE.TubeGeometry(innerCurve, 140, 0.015, 6, false), railInnerMat);
  railInner.renderOrder = 3;
  spiralGroup.add(railInner);

  // Explored archive golden ribbon (1973 -> maxCaseYear)
  const clampedCaseEnd = Math.max(SPIRAL_DEFAULTS.startYear + 1, Math.min(SPIRAL_DEFAULTS.endYear, maxCaseYear));
  const expPts = sampleSpiralPoints(SPIRAL_DEFAULTS.startYear, clampedCaseEnd, Math.max(28, (clampedCaseEnd - SPIRAL_DEFAULTS.startYear) * 8), 0.09, 0.03);
  const expMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#efff00"),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const expRibbon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(expPts), 64, 0.048, 7, false), expMat);
  expRibbon.renderOrder = 4;
  spiralGroup.add(expRibbon);

  // Extended laws ribbon (maxCaseYear -> maxLawYear)
  let lawExtMat = null;
  if (maxLawYear > clampedCaseEnd) {
    const lPts = sampleSpiralPoints(clampedCaseEnd, Math.min(SPIRAL_DEFAULTS.endYear, maxLawYear), 84, 0.05, 0.01);
    lawExtMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#38bdf8"),
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const lawRibbon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lPts), 84, 0.025, 6, false), lawExtMat);
    lawRibbon.renderOrder = 4;
    spiralGroup.add(lawRibbon);
  }

  // 54 radial vernier ticks along the ascending spiral
  const tickPos = [];
  for (let yr = SPIRAL_DEFAULTS.startYear; yr <= SPIRAL_DEFAULTS.endYear; yr++) {
    const sp = yearToSpiralPosition(yr);
    const isMajor = majorYears.has(yr);
    const isActive = activeYearSet.has(yr);
    const r0 = sp.radius - (isMajor ? 0.56 : isActive ? 0.42 : 0.26);
    const r1 = sp.radius + (isMajor ? 0.36 : isActive ? 0.22 : 0.08);
    tickPos.push(Math.cos(sp.angle) * r0, sp.y, Math.sin(sp.angle) * r0, Math.cos(sp.angle) * r1, sp.y, Math.sin(sp.angle) * r1);
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute("position", new THREE.Float32BufferAttribute(tickPos, 3));
  const tickMat = new THREE.LineBasicMaterial({
    color: new THREE.Color("#93c5fd"),
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  spiralGroup.add(new THREE.LineSegments(tickGeo, tickMat));

  // Start (1973) & Present (2026) spiral end beacons
  const capGeo = new THREE.OctahedronGeometry(0.16, 0);
  const startSp = yearToSpiralPosition(SPIRAL_DEFAULTS.startYear);
  const capStart = new THREE.Mesh(
    capGeo,
    new THREE.MeshBasicMaterial({ color: "#efff00", transparent: true, opacity: 0.92, depthWrite: false })
  );
  capStart.position.copy(startSp.pos);
  spiralGroup.add(capStart);

  const endSp = yearToSpiralPosition(SPIRAL_DEFAULTS.endYear);
  const capEnd = new THREE.Mesh(
    capGeo,
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.85, depthWrite: false })
  );
  capEnd.position.copy(endSp.pos);
  spiralGroup.add(capEnd);

  const dayRailColor = new THREE.Color("#0369a1");
  const nightRailColor = new THREE.Color("#38bdf8");
  const dayExpColor = new THREE.Color("#ca8a04");
  const nightExpColor = new THREE.Color("#efff00");
  const dayTickColor = new THREE.Color("#0284c7");
  const nightTickColor = new THREE.Color("#93c5fd");

  function update({ elapsed, dayFactor, nightFactor, twilightFactor, sunDir, coreOpacity, accentColor }) {
    skyUniforms.uTime.value = elapsed;
    skyUniforms.uDayFactor.value = dayFactor;
    skyUniforms.uTwilight.value = twilightFactor;
    skyUniforms.uSunDir.value.copy(sunDir);
    if (accentColor) {
      skyUniforms.uAccent.value.copy(accentColor);
      globeUniforms.uAccent.value.copy(accentColor);
    }

    starUniforms.uNightFactor.value = nightFactor;
    starPoints.visible = nightFactor > 0.02;

    coreGroup.visible = coreOpacity > 0.015;
    if (coreGroup.visible) {
      globeUniforms.uTime.value = elapsed;
      globeUniforms.uDayFactor.value = dayFactor;
      globeUniforms.uTwilight.value = twilightFactor;
      globeUniforms.uOpacity.value = coreOpacity;
      globeUniforms.uSunDir.value.copy(sunDir);

      cloudUniforms.uTime.value = elapsed;
      cloudUniforms.uDayFactor.value = dayFactor;
      cloudUniforms.uOpacity.value = coreOpacity;
      cloudUniforms.uSunDir.value.copy(sunDir);

      atmoUniforms.uTime.value = elapsed;
      atmoUniforms.uDayFactor.value = dayFactor;
      atmoUniforms.uTwilight.value = twilightFactor;
      atmoUniforms.uOpacity.value = coreOpacity;
      atmoUniforms.uSunDir.value.copy(sunDir);

      globeMesh.rotation.y = elapsed * 0.045;
      cloudMesh.rotation.y = elapsed * 0.068;
      atmoMesh.rotation.y = elapsed * 0.02;
    }

    ffUniforms.uTime.value = elapsed;
    ffUniforms.uNightFactor.value = nightFactor * Math.min(1, coreOpacity + 0.35);
    fireflies.visible = ffUniforms.uNightFactor.value > 0.02;

    // Emphasize the Spiral of Laws in Daylight ("Come dovrebbero essere")
    railMainMat.color.copy(nightRailColor).lerp(dayRailColor, dayFactor);
    railMainMat.opacity = THREE.MathUtils.lerp(0.52, 0.86, dayFactor);
    railInnerMat.opacity = THREE.MathUtils.lerp(0.22, 0.42, dayFactor);
    expMat.color.copy(nightExpColor).lerp(dayExpColor, dayFactor);
    expMat.opacity = THREE.MathUtils.lerp(0.68, 0.88, dayFactor);
    if (lawExtMat) {
      lawExtMat.color.copy(nightRailColor).lerp(dayRailColor, dayFactor);
      lawExtMat.opacity = THREE.MathUtils.lerp(0.42, 0.72, dayFactor);
    }
    tickMat.color.copy(nightTickColor).lerp(dayTickColor, dayFactor);
    tickMat.opacity = THREE.MathUtils.lerp(0.36, 0.64, dayFactor);
  }

  return {
    skyDome,
    starPoints,
    rootGroup,
    coreGroup,
    spiralGroup,
    update,
  };
}

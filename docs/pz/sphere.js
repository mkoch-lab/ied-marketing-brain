/* Sfera Olografica Botanica 3D + Mappa Connessioni (Three.js) · Normativa <-> Realta per pz (v26) */
import * as THREE from "./three.module.min.js";

const FLOWER_SPECIES = {
  garofano: {
    id: "garofano",
    label: "Garofano · Morto in istituto",
    shortLabel: "Garofano",
    desc: "Morti in istituto, in contenzione o in OPG",
    petalColor: "#ffccd5",
    strokeColor: "#e11d48",
    coreColor: "#881337",
    dotColor: "#fff1f2",
    innerHex: 0x9f1239,
    rimHex: 0xfda4af,
    glowHex: 0xfff1f2,
  },
  tulipano: {
    id: "tulipano",
    label: "Tulipano · Contenuto",
    shortLabel: "Tulipano",
    desc: "Contenzione fisica o farmacologica, cinghie, legature e museruola",
    petalColor: "#c084fc",
    strokeColor: "#7e22ce",
    coreColor: "#3b0764",
    dotColor: "#f3e8ff",
    innerHex: 0x6b21a8,
    rimHex: 0xd8b4fe,
    glowHex: 0xf3e8ff,
  },
  papavero: {
    id: "papavero",
    label: "Papavero · Torturato",
    shortLabel: "Papavero",
    desc: "Elettroshock, elettromassaggi, LSD coatto, sevizie e maltrattamenti",
    petalColor: "#ff2e63",
    strokeColor: "#be123c",
    coreColor: "#3b0712",
    dotColor: "#efff00",
    innerHex: 0x9f1239,
    rimHex: 0xff2e63,
    glowHex: 0xffb3c6,
  },
  giallo: {
    id: "giallo",
    label: "Loto · Apertura",
    shortLabel: "Loto",
    desc: "Aperture, dimissioni e liberazioni",
    petalColor: "#efff00",
    strokeColor: "#ca8a04",
    coreColor: "#292524",
    dotColor: "#fef9c3",
    innerHex: 0xca8a04,
    rimHex: 0xefff00,
    glowHex: 0xfef9c3,
  },
  giglio: {
    id: "giglio",
    label: "Giglio · Internato",
    shortLabel: "Giglio",
    desc: "Internamenti, ricorsi e segregazioni",
    petalColor: "#7dd3fc",
    strokeColor: "#0284c7",
    coreColor: "#0c4a6e",
    dotColor: "#e0f2fe",
    innerHex: 0x0284c7,
    rimHex: 0x38bdf8,
    glowHex: 0xe0f2fe,
  },
};

const LINK_TYPES = {
  frattura: {
    id: "frattura",
    label: "Frattura / Legge smentita",
    shortLabel: "Frattura",
    pluralLabel: "Fratture",
    colorCss: "#ff2e63",
    hex: 0xff2e63,
    badgeText: "FRATTURA · LEGGE SMENTITA",
  },
  apertura: {
    id: "apertura",
    label: "Apertura / Liberazione",
    shortLabel: "Apertura",
    pluralLabel: "Aperture",
    colorCss: "#efff00",
    hex: 0xefff00,
    badgeText: "APERTURA · LEGGE APPLICATA",
  },
  giudiziario: {
    id: "giudiziario",
    label: "Scontro OPG / Tribunale",
    shortLabel: "Tribunale / OPG",
    pluralLabel: "OPG / Tribunali",
    colorCss: "#c084fc",
    hex: 0xc084fc,
    badgeText: "SCONTRO GIUDIZIARIO / OPG",
  },
};

let sceneState = null;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cleanTrim(str, maxLen = 28) {
  const s = String(str || "").trim().replace(/\s+/g, " ");
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > maxLen * 0.55 ? cut.slice(0, lastSpace) : cut).trim() + "…";
}

function shortSentence(text, maxLen = 132) {
  const s = String(text || "").trim().replace(/\s+/g, " ");
  if (!s) return "";
  if (s.length <= maxLen) return s;
  const dot = s.indexOf(". ");
  if (dot > 36 && dot <= maxLen) return s.slice(0, dot + 1);
  return cleanTrim(s, maxLen);
}

function shortLawTitle(m) {
  const raw = String((m && m.title) || (m && m.id) || "").trim();
  const id = String((m && m.id) || "");
  if (id === "law-1973" || /Psichiatria Democratica/i.test(raw)) return "Psichiatria Democratica";
  if (id === "law-1974-110" || /\bn\.\s*110\/1974\b/i.test(raw)) return "Corte Cost. n. 110/1974";
  if (id === "law-1973-74" || /\bn\.\s*74\/1973\b/i.test(raw)) return "Corte Cost. n. 74/1973";
  if (id === "law-1973-29" || /\bn\.\s*29\/1973\b/i.test(raw)) return "Corte Cost. n. 29/1973";
  if (id === "law-1973-141" || /\bn\.\s*141\/1973\b/i.test(raw)) return "Ord. Corte Cost. 141/1973";
  if (id === "law-1973-trieste-oms" || /ospiti.*San Giovanni/i.test(raw)) return "Delibera Trieste «ospiti»";
  if (id === "law-1973-clu" || /\(CLU\)/i.test(raw)) return "Delibera Trieste CLU";
  if (id === "law-1974-711" || /\bn\.\s*711\b/i.test(raw)) return "Legge n. 711/1974";
  if (id === "law-1974-lr-er-12" || /Emilia-Romagna.*n\.\s*12\b/i.test(raw)) return "L.R. Emilia-Romagna 12/74";
  if (id === "law-1974-ord-livorno-roma" || /Tribunale di Livorno/i.test(raw)) return "Ord. Livorno e Roma";
  if (id === "law-1974-lr-toscana-50-er-51" || /Toscana 50/i.test(raw)) return "L.R. Toscana 50 & ER 51";

  const s = raw
    .replace(/\([^)]*\)/g, "")
    .replace(/^Sentenza Corte Costituzionale/i, "Corte Cost.")
    .replace(/^Ordinanza Corte Costituzionale/i, "Ord. Corte Cost.")
    .replace(/^Ordinanze Tribunale/i, "Ord. Trib.")
    .replace(/^Legge Regionale/i, "L.R.")
    .replace(/^Delibera Giunta Provinciale di/i, "Delibera")
    .replace(/^Delibera Provincia di/i, "Delibera")
    .replace(/\s+/g, " ")
    .trim();
  return cleanTrim(s, 28);
}

function shortCaseTitle(c) {
  const raw = String((c && c.name) || (c && c.id) || "");
  const noParen = raw.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  return cleanTrim(noParen || raw, 28);
}

function classifyFlower(c) {
  const cid = String(c.id || "");
  const st = String(c.structure_type || "");
  const nameSum = `${c.name || ""} ${c.summary || ""}`;
  const txt = `${nameSum} ${c.outcome || ""} ${c.legal_gap_note || ""}`;

  // 1. Garofano: morti in istituto / in contenzione / morti sospette
  if (
    /antonia-bernardini|aldo-trivini-aversa/i.test(cid) ||
    /mort[iea]\s+sospett|mort[oa]\s+(?:in\s+istituto|in\s+reparto|in\s+manicomio|in\s+opg|in\s+spdc|immobilizzat|legat)|decesso\s+dopo|decedut[oa]\s+in|ustioni\s+gravissime|muore\s+il\s+\d+.*(?:cardarelli|reparto|ospedale|istituto)/i.test(
      txt
    )
  ) {
    return FLOWER_SPECIES.garofano;
  }

  // 2. Loto: aperture, dimissioni e liberazioni (\bCLU\b con word boundary)
  if (
    /comunitaria/i.test(st) ||
    /Marco Cavallo|\bCLU\b|dimessi\s+del\s+San\s+Giovanni|Fattoria di Vigheffio|Ornette\s+Coleman|Rosetta Lojacono|Terza Unità|Adriano Pallotta/i.test(
      nameSum
    )
  ) {
    return FLOWER_SPECIES.giallo;
  }

  // 3. Tulipano: contenuti (legati, cinghie, museruola, contenzione fisica/farmacologica)
  if (
    /teresa-baiardi|vittoria-bianca-italo-luciano|colorno-paolo-angelo-marco/i.test(cid) ||
    /legat[oaie]\s+(?:mani|al\s+letto|a\s+un\s+letto)|museruola|cinghie|contenzion[ei]\s+fisic|letto\s+di\s+contenzione|camicia\s+di\s+forza/i.test(
      txt
    )
  ) {
    return FLOWER_SPECIES.tulipano;
  }

  // 4. Papavero: torturati (elettroshock, elettromassaggi, sevizie, LSD, corrente elettrica, maltrattamenti)
  if (/elettroshock|elettromassagg|sevizie|tortur|\bLSD\b|maltrattament|corrente\s+elettrica/i.test(txt)) {
    return FLOWER_SPECIES.papavero;
  }

  // 5. Giglio: altri internamenti, ricorsi e segregazioni
  return FLOWER_SPECIES.giglio;
}

function classifyLinkType(c) {
  if (
    /Giudiziario|\bOPG\b|\bREMS\b|Procedimento/i.test(c.structure_type || "") ||
    /buzzoni|ruelle|giannini/i.test(c.id || "")
  ) {
    return LINK_TYPES.giudiziario;
  }
  if (classifyFlower(c).id === "giallo") {
    return LINK_TYPES.apertura;
  }
  return LINK_TYPES.frattura;
}

function flowerSvg(speciesId, size = 24) {
  const sp = FLOWER_SPECIES[speciesId] || FLOWER_SPECIES.papavero;
  const cx = 16;
  const cy = 16;
  let petals = "";
  if (sp.id === "garofano") {
    for (let i = 0; i < 12; i++) {
      const deg = i * 30;
      petals += `<path d="M16,16 C13.2,10.5 12.6,5.0 14.4,3.4 L16,4.8 L17.6,3.4 C19.4,5.0 18.8,10.5 16,16 Z" fill="${sp.petalColor}" stroke="${sp.strokeColor}" stroke-width="0.65" transform="rotate(${deg} ${cx} ${cy})" />`;
    }
    for (let i = 0; i < 8; i++) {
      const deg = i * 45 + 15;
      petals += `<ellipse cx="16" cy="9.2" rx="2.0" ry="4.4" fill="${sp.strokeColor}" fill-opacity="0.72" transform="rotate(${deg} ${cx} ${cy})" />`;
    }
  } else if (sp.id === "tulipano") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16,4 C12,9 12,17 16,22 C20,17 20,9 16,4 Z" fill="${sp.glowHex}" stroke="${sp.strokeColor}" stroke-width="0.9" />
      <path d="M16,23 C9.5,21.5 7.5,14 9.5,6.5 C12.5,9.5 14.5,14.5 16,23 Z" fill="${sp.petalColor}" stroke="${sp.strokeColor}" stroke-width="0.9" />
      <path d="M16,23 C22.5,21.5 24.5,14 22.5,6.5 C19.5,9.5 17.5,14.5 16,23 Z" fill="${sp.petalColor}" stroke="${sp.strokeColor}" stroke-width="0.9" />
      <path d="M14.2,23 L17.8,23 L16,28.5 Z" fill="#4c1d95" stroke="${sp.strokeColor}" stroke-width="0.7" />
    </svg>`;
  } else if (sp.id === "giallo") {
    for (let i = 0; i < 10; i++) {
      const deg = i * 36;
      petals += `<ellipse cx="16" cy="6.2" rx="2.3" ry="6.2" fill="${sp.petalColor}" stroke="${sp.strokeColor}" stroke-width="0.6" transform="rotate(${deg} ${cx} ${cy})" />`;
    }
  } else if (sp.id === "giglio") {
    for (let i = 0; i < 6; i++) {
      const deg = i * 60;
      petals += `<ellipse cx="16" cy="6.8" rx="2.1" ry="6.5" fill="${sp.petalColor}" stroke="${sp.strokeColor}" stroke-width="0.7" transform="rotate(${deg} ${cx} ${cy})" />`;
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const deg = i * 72;
      petals += `<circle cx="16" cy="8.4" r="5.3" fill="${sp.petalColor}" stroke="${sp.strokeColor}" stroke-width="0.8" transform="rotate(${deg} ${cx} ${cy})" />`;
    }
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">${petals}<circle cx="16" cy="16" r="4" fill="${sp.coreColor}" /><circle cx="16" cy="16" r="1.6" fill="${sp.dotColor}" /></svg>`;
}

function lawSealSvg(size = 22) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,2 25.9,6.1 30,16 25.9,25.9 16,30 6.1,25.9 2,16 6.1,6.1" fill="#0891b2" stroke="#67e8f9" stroke-width="1.5" /><circle cx="16" cy="16" r="6.2" fill="none" stroke="#cffafe" stroke-width="1.3" /><circle cx="16" cy="16" r="2.2" fill="#ecfeff" /></svg>`;
}

/* ---------- GLSL Shaders: Futuristic Iridescent Holographic Glass & Laser Conduits ---------- */

const HOLO_GLASS_VERT = `
  uniform float uTime;
  uniform float uPhase;
  uniform float uBreath;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float wave = sin(uTime * 1.65 + uPhase + uv.y * 2.8) * uBreath * uv.y;
    pos += normal * wave;
    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vec4 mvPos = viewMatrix * worldPos;
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HOLO_GLASS_FRAG = `
  uniform float uTime;
  uniform vec3 uInnerColor;
  uniform vec3 uRimColor;
  uniform vec3 uGlowColor;
  uniform float uOpacity;
  uniform float uHighlight;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewDir);
    float ndv = abs(dot(N, V));
    float fresnel = pow(clamp(1.0 - ndv, 0.0, 1.0), 1.85);

    float scan = 0.5 + 0.5 * sin(vWorldPos.y * 34.0 - uTime * 3.2);
    float scanBoost = smoothstep(0.65, 1.0, scan) * 0.22;

    float veinMask = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159);
    float veins = pow(clamp(0.5 + 0.5 * sin(vUv.x * 28.0), 0.0, 1.0), 3.6) * veinMask;

    vec3 irid = mix(vec3(0.0, 0.94, 1.0), vec3(0.75, 0.52, 0.99), 0.5 + 0.5 * sin(vUv.y * 5.0 + uTime));
    vec3 baseCol = mix(uInnerColor, uRimColor, clamp(vUv.y * 0.8 + fresnel * 0.65, 0.0, 1.0));
    vec3 col = baseCol * (0.48 + 1.05 * fresnel)
      + uGlowColor * (fresnel * 0.75 + veins * 0.48 + scanBoost)
      + irid * pow(fresnel, 2.4) * 0.42;
    col += uGlowColor * (uHighlight * 0.72);

    float alpha = clamp((0.32 + 0.68 * fresnel + veins * 0.22 + 0.20 * vUv.y + scanBoost * 0.5) * uOpacity, 0.0, 0.98);
    gl_FragColor = vec4(col, alpha);
  }
`;

const BEAM_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BEAM_FRAG = `
  uniform float uTime;
  uniform float uPhase;
  uniform float uActive;
  uniform float uOpacity;
  uniform vec3 uStartColor;
  uniform vec3 uMidColor;
  uniform vec3 uEndColor;
  varying vec2 vUv;

  void main() {
    float u = clamp(vUv.x, 0.0, 1.0);
    vec3 col = u < 0.22
      ? mix(uStartColor, uMidColor, u / 0.22)
      : mix(uMidColor, uEndColor, (u - 0.22) / 0.78);

    float flow = sin((u * 3.2 - uTime * 1.3 + uPhase) * 6.28318);
    float pulse = pow(clamp(0.5 + 0.5 * flow, 0.0, 1.0), 4.5);
    float core = 1.0 - abs(vUv.y - 0.5) * 2.0;
    core = pow(clamp(core, 0.0, 1.0), 0.75);

    vec3 outCol = col * (0.7 + 0.75 * uActive + pulse * (0.9 + 1.2 * uActive));
    outCol += vec3(1.0) * pulse * (0.45 * uActive);
    float alpha = clamp((0.38 + 0.60 * uActive + pulse * 0.36) * uOpacity * (0.58 + 0.42 * core), 0.0, 0.99);
    gl_FragColor = vec4(outCol, alpha);
  }
`;

const SHELL_VERT = `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SHELL_FRAG = `
  uniform vec3 uColor;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float rim = pow(clamp(1.0 - ndv, 0.0, 1.0), 3.2);
    gl_FragColor = vec4(uColor * (0.55 + rim * 1.3), rim * 0.22);
  }
`;

function createGlassMaterial(innerHex, rimHex, glowHex, phase = 0, breath = 0.022) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: phase },
      uBreath: { value: breath },
      uInnerColor: { value: new THREE.Color(innerHex) },
      uRimColor: { value: new THREE.Color(rimHex) },
      uGlowColor: { value: new THREE.Color(glowHex) },
      uOpacity: { value: 1.0 },
      uHighlight: { value: 0.0 },
    },
    vertexShader: HOLO_GLASS_VERT,
    fragmentShader: HOLO_GLASS_FRAG,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

function createBeamMaterial(startHex, midHex, endHex, phase = 0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: phase },
      uActive: { value: 0.42 },
      uOpacity: { value: 1.0 },
      uStartColor: { value: new THREE.Color(startHex) },
      uMidColor: { value: new THREE.Color(midHex) },
      uEndColor: { value: new THREE.Color(endHex) },
    },
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

/* ---------- 3D Parametric Sculpted Botanical Geometries (~1.85x scale) ---------- */

function buildCuppedPetalGeo(width, length, cupDepth, arch, tipSharpness = 0.55) {
  const segU = 10;
  const segV = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const widen = Math.pow(Math.sin(Math.min(1, v * 0.88 + 0.08) * Math.PI), 0.72);
    const taper = Math.pow(1 - Math.max(0, (v - 0.52) / 0.48), tipSharpness);
    const halfW = width * 0.5 * widen * (v > 0.52 ? taper : 1.0);

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const su = u * 2 - 1;
      const x = su * halfW;
      const cup = (1 - su * su) * cupDepth * Math.sin(v * Math.PI);
      const y = v * length - Math.pow(v, 2.2) * arch * 0.42;
      const z = Math.pow(v, 1.32) * arch - cup;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildRuffledPetalGeo(width, length, cupDepth, arch) {
  const segU = 14;
  const segV = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const widen = Math.pow(Math.sin(Math.min(1, v * 0.85 + 0.08) * Math.PI), 0.62);
    const halfW = width * 0.5 * widen;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const su = u * 2 - 1;
      const x = su * halfW;
      const cup = (1 - su * su) * cupDepth * Math.sin(v * Math.PI);
      const ruffleZ = v > 0.52 ? Math.sin(u * Math.PI * 7.0) * Math.pow(v, 2.0) * 0.055 : 0;
      const ruffleY = v > 0.55 ? Math.abs(Math.sin(u * Math.PI * 5.0)) * Math.pow(v, 3.0) * 0.032 : 0;
      const y = v * length - Math.pow(v, 2.2) * arch * 0.42 + ruffleY;
      const z = Math.pow(v, 1.32) * arch - cup + ruffleZ;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildTulipPetalGeo(width, length, cupDepth) {
  const segU = 10;
  const segV = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const widen = Math.sin(Math.min(1, v * 0.85 + 0.12) * Math.PI);
    const taper = v > 0.72 ? Math.pow(1 - (v - 0.72) / 0.28, 0.55) : 1.0;
    const halfW = width * 0.5 * Math.pow(Math.max(0.05, widen), 0.72) * taper;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const su = u * 2 - 1;
      const x = su * halfW;
      const cup = (1 - su * su) * cupDepth * Math.sin(v * Math.PI);
      const y = v * length;
      // Curve outward in mid-belly then curve gently inward at top like a tulip goblet
      const z = Math.sin(v * Math.PI * 0.92) * 0.14 - cup;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSharedGeometries() {
  const S = 1.85;
  const geos = {
    poppyPetal: buildCuppedPetalGeo(0.24 * S, 0.30 * S, 0.06 * S, 0.16 * S, 0.35),
    carnationInner: buildRuffledPetalGeo(0.20 * S, 0.24 * S, 0.05 * S, 0.06 * S),
    carnationMid: buildRuffledPetalGeo(0.23 * S, 0.29 * S, 0.055 * S, 0.14 * S),
    carnationOuter: buildRuffledPetalGeo(0.24 * S, 0.32 * S, 0.05 * S, 0.23 * S),
    tulipInner: buildTulipPetalGeo(0.20 * S, 0.34 * S, 0.075 * S),
    tulipOuter: buildTulipPetalGeo(0.22 * S, 0.36 * S, 0.070 * S),
    lotusInner: buildCuppedPetalGeo(0.12 * S, 0.22 * S, 0.045 * S, 0.07 * S, 0.85),
    lotusMid: buildCuppedPetalGeo(0.14 * S, 0.27 * S, 0.045 * S, 0.13 * S, 0.75),
    lotusOuter: buildCuppedPetalGeo(0.15 * S, 0.31 * S, 0.04 * S, 0.21 * S, 0.70),
    lilyPetal: buildCuppedPetalGeo(0.10 * S, 0.35 * S, 0.03 * S, 0.24 * S, 1.35),
    corePod: new THREE.SphereGeometry(0.10, 14, 12),
    stamenStem: new THREE.CylinderGeometry(0.007, 0.011, 0.22, 6),
    stamenTip: new THREE.SphereGeometry(0.025, 8, 8),
    lawOcta: new THREE.OctahedronGeometry(0.30, 0),
    lawRing: new THREE.TorusGeometry(0.42, 0.014, 8, 44),
    lawRingOuter: new THREE.TorusGeometry(0.50, 0.009, 8, 48),
    hitSphere: new THREE.SphereGeometry(0.62, 12, 12),
  };
  geos.lawEdges = new THREE.EdgesGeometry(geos.lawOcta);
  return geos;
}

function createGlowHaloTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.22, "rgba(255, 255, 255, 0.62)");
  grad.addColorStop(0.54, "rgba(255, 255, 255, 0.16)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createParticleTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.38, "rgba(255, 255, 255, 0.65)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function build3DFlowerMesh(species, geos, phase, haloTex, registerMat) {
  const group = new THREE.Group();
  const petalMat = createGlassMaterial(species.innerHex, species.rimHex, species.glowHex, phase, 0.022);
  registerMat(petalMat);

  const wireMat = new THREE.MeshBasicMaterial({
    color: species.rimHex,
    wireframe: true,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  registerMat(wireMat);

  const coreMat = new THREE.MeshBasicMaterial({
    color: species.glowHex,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  registerMat(coreMat);

  const pod = new THREE.Mesh(geos.corePod, coreMat);
  pod.position.y = 0.05;
  group.add(pod);

  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    color: species.rimHex,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  registerMat(haloMat);
  const haloSprite = new THREE.Sprite(haloMat);
  haloSprite.scale.set(1.42, 1.42, 1);
  haloSprite.position.y = 0.08;
  group.add(haloSprite);

  const stamenMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  registerMat(stamenMat);

  const addWhorl = (count, petalGeo, tiltRad, angleOffset = 0, yOffset = 0.025) => {
    for (let i = 0; i < count; i++) {
      const pHolder = new THREE.Group();
      pHolder.rotation.y = (i * Math.PI * 2) / count + angleOffset;
      const mesh = new THREE.Mesh(petalGeo, petalMat);
      mesh.rotation.x = tiltRad;
      mesh.position.y = yOffset;
      const wMesh = new THREE.Mesh(petalGeo, wireMat);
      wMesh.rotation.x = tiltRad;
      wMesh.position.y = yOffset + 0.002;
      pHolder.add(mesh, wMesh);
      group.add(pHolder);
    }
  };

  if (species.id === "garofano") {
    addWhorl(6, geos.carnationInner, 0.24, 0, 0.04);
    addWhorl(8, geos.carnationMid, 0.62, Math.PI / 8, 0.025);
    addWhorl(10, geos.carnationOuter, 1.02, 0.15, 0.012);
  } else if (species.id === "tulipano") {
    addWhorl(3, geos.tulipInner, 0.18, 0, 0.02);
    addWhorl(3, geos.tulipOuter, 0.30, Math.PI / 3, 0.012);
  } else if (species.id === "giallo") {
    addWhorl(6, geos.lotusInner, 0.28, 0, 0.036);
    addWhorl(6, geos.lotusMid, 0.62, Math.PI / 6, 0.026);
    addWhorl(6, geos.lotusOuter, 0.98, 0.12, 0.015);
  } else if (species.id === "giglio") {
    addWhorl(6, geos.lilyPetal, 0.72, 0, 0.026);
    for (let i = 0; i < 5; i++) {
      const sHolder = new THREE.Group();
      sHolder.rotation.y = (i * Math.PI * 2) / 5 + 0.3;
      const stem = new THREE.Mesh(geos.stamenStem, stamenMat);
      stem.position.y = 0.145;
      stem.rotation.x = 0.25;
      const tip = new THREE.Mesh(geos.stamenTip, coreMat);
      tip.position.set(0, 0.265, 0.058);
      sHolder.add(stem, tip);
      group.add(sHolder);
    }
  } else {
    addWhorl(5, geos.poppyPetal, 0.78, 0, 0.026);
    for (let i = 0; i < 10; i++) {
      const sHolder = new THREE.Group();
      sHolder.rotation.y = (i * Math.PI * 2) / 10;
      const tip = new THREE.Mesh(geos.stamenTip, stamenMat);
      tip.position.set(0, 0.17, 0.095);
      sHolder.add(tip);
      group.add(sHolder);
    }
  }

  return { group, glassMats: [petalMat], wireMat, coreMats: [coreMat, stamenMat], haloMat };
}

/* ---------- Clustered Orbital Constellation Graph Layout (wide R separation) ---------- */

function computeGraphData(archiveData, filterMode, showStructureLinks, linkFilter = "all") {
  const allCases = Array.isArray(archiveData.cases) ? archiveData.cases : [];
  const allLaws = Array.isArray(archiveData.legal_milestones) ? archiveData.legal_milestones : [];

  let cases = allCases.slice();
  if (filterMode === "1973") cases = cases.filter((c) => Number(c.year) === 1973);
  else if (filterMode === "1974") cases = cases.filter((c) => Number(c.year) === 1974);

  if (linkFilter && linkFilter !== "all") {
    cases = cases.filter((c) => classifyLinkType(c).id === linkFilter);
  }

  const casesByLawId = new Map();
  cases.forEach((c) => {
    const lid = c.legal_milestone_id;
    if (!lid) return;
    if (!casesByLawId.has(lid)) casesByLawId.set(lid, []);
    casesByLawId.get(lid).push(c);
  });

  let laws = allLaws.slice();
  if (filterMode === "connected" || (linkFilter && linkFilter !== "all")) {
    laws = laws.filter((m) => casesByLawId.has(m.id));
  } else if (filterMode === "1973") {
    laws = laws.filter((m) => Number(m.year) === 1973 || casesByLawId.has(m.id));
  } else if (filterMode === "1974") {
    laws = laws.filter((m) => Number(m.year) === 1974 || casesByLawId.has(m.id));
  }

  const connectedLaws = laws.filter((m) => (casesByLawId.get(m.id) || []).length > 0);
  const unconnectedLaws = laws.filter((m) => (casesByLawId.get(m.id) || []).length === 0);

  connectedLaws.sort((a, b) => {
    const ca = (casesByLawId.get(a.id) || []).length;
    const cb = (casesByLawId.get(b.id) || []).length;
    if (cb !== ca) return cb - ca;
    return Number(a.year || 0) - Number(b.year || 0);
  });

  const nConn = connectedLaws.length;
  const interleaved = new Array(nConn);
  if (nConn > 0) {
    const slots = [0];
    if (nConn > 1) slots.push(Math.floor(nConn / 2));
    for (let s = 1; s < nConn; s++) {
      if (!slots.includes(s)) slots.push(s);
    }
    connectedLaws.forEach((m, i) => {
      interleaved[slots[i]] = m;
    });
  }

  const nodes = [];
  const nodeById = new Map();
  const orderedLawUids = [];
  const orderedCaseUids = [];

  // Widen Law Core ring (R_LAW = 1.65) vs outer Flower halo (R = 4.15) so lasers span clearly
  const R_LAW = 1.65;
  interleaved.forEach((m, slot) => {
    if (!m) return;
    const az = (slot * Math.PI * 2) / Math.max(1, nConn) + 0.35;
    const lat = slot % 2 === 0 ? 0.36 : -0.36;
    const cosLat = Math.cos(lat);
    const pos = new THREE.Vector3(
      Math.cos(az) * cosLat * R_LAW,
      Math.sin(lat) * R_LAW,
      Math.sin(az) * cosLat * R_LAW
    );
    const linked = (casesByLawId.get(m.id) || []).slice().sort((a, b) => Number(a.year || 0) - Number(b.year || 0));
    const connectedCaseUids = linked.map((c) => `case:${c.id}`);
    const linkCounts = { frattura: 0, apertura: 0, giudiziario: 0 };
    linked.forEach((c) => {
      const lt = classifyLinkType(c);
      linkCounts[lt.id] = (linkCounts[lt.id] || 0) + 1;
    });

    const node = {
      uid: `law:${m.id}`,
      kind: "law",
      id: m.id,
      label: `${m.year || ""} · ${shortLawTitle(m)}`,
      shortTitle: shortLawTitle(m),
      title: m.title || m.id,
      year: m.year,
      raw: m,
      pos,
      phase: slot * 0.67,
      connectedCaseUids,
      caseCount: linked.length,
      linkCounts,
    };
    nodes.push(node);
    nodeById.set(node.uid, node);
    orderedLawUids.push(node.uid);

    const u = pos.clone().normalize();
    const helper = Math.abs(u.y) < 0.88 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const t1 = new THREE.Vector3().crossVectors(helper, u).normalize();
    const t2 = new THREE.Vector3().crossVectors(u, t1).normalize();
    const K = linked.length;

    const placeAroundLaw = (ang, conePhi, rad) => {
      const radialOffset = new THREE.Vector3()
        .addScaledVector(t1, Math.cos(ang))
        .addScaledVector(t2, Math.sin(ang));
      return new THREE.Vector3()
        .addScaledVector(u, Math.cos(conePhi))
        .addScaledVector(radialOffset, Math.sin(conePhi))
        .normalize()
        .multiplyScalar(rad);
    };

    linked.forEach((c, idx) => {
      let cPos;
      if (K === 1) {
        cPos = placeAroundLaw(slot * 0.9, 0.16, 4.15);
      } else if (K <= 6) {
        const cone = K <= 3 ? 0.28 : 0.42;
        const ang = (idx * Math.PI * 2) / K + slot * 0.45;
        cPos = placeAroundLaw(ang, cone, 4.15);
      } else {
        if (idx < 4) {
          const ang = (idx * Math.PI * 2) / 4 + 0.3;
          cPos = placeAroundLaw(ang, 0.32, 3.85);
        } else {
          const outCount = K - 4;
          const outIdx = idx - 4;
          const ang = (outIdx * Math.PI * 2) / outCount + Math.PI / outCount;
          cPos = placeAroundLaw(ang, 0.60, 4.35);
        }
      }

      const species = classifyFlower(c);
      const linkType = classifyLinkType(c);
      const caseNode = {
        uid: `case:${c.id}`,
        kind: "case",
        id: c.id,
        label: shortCaseTitle(c),
        shortTitle: shortCaseTitle(c),
        title: c.name || c.id,
        year: c.year,
        species,
        linkType,
        raw: c,
        pos: cPos,
        lawUid: node.uid,
        phase: (slot * 7 + idx) * 0.71,
      };
      nodes.push(caseNode);
      nodeById.set(caseNode.uid, caseNode);
      orderedCaseUids.push(caseNode.uid);
    });
  });

  if (unconnectedLaws.length > 0) {
    const rHoriz = 1.75;
    unconnectedLaws.forEach((m, idx) => {
      const top = idx % 2 === 0;
      const ringCount = Math.ceil(unconnectedLaws.length / 2);
      const slotInRing = Math.floor(idx / 2);
      const ang = (slotInRing * Math.PI * 2) / Math.max(1, ringCount) + (top ? 0.2 : 0.9);
      const pos = new THREE.Vector3(Math.cos(ang) * rHoriz, top ? 2.25 : -2.25, Math.sin(ang) * rHoriz);
      const node = {
        uid: `law:${m.id}`,
        kind: "law",
        id: m.id,
        label: `${m.year || ""} · ${shortLawTitle(m)}`,
        shortTitle: shortLawTitle(m),
        title: m.title || m.id,
        year: m.year,
        raw: m,
        pos,
        phase: (idx + 12) * 0.59,
        connectedCaseUids: [],
        caseCount: 0,
        linkCounts: { frattura: 0, apertura: 0, giudiziario: 0 },
      };
      nodes.push(node);
      nodeById.set(node.uid, node);
    });
  }

  const orphans = cases.filter((c) => !nodeById.has(`case:${c.id}`));
  orphans.forEach((c, idx) => {
    const ang = (idx * Math.PI * 2) / Math.max(1, orphans.length);
    const pos = new THREE.Vector3(Math.cos(ang) * 4.15, ((idx % 3) - 1) * 0.9, Math.sin(ang) * 4.15);
    const species = classifyFlower(c);
    const linkType = classifyLinkType(c);
    const caseNode = {
      uid: `case:${c.id}`,
      kind: "case",
      id: c.id,
      label: shortCaseTitle(c),
      shortTitle: shortCaseTitle(c),
      title: c.name || c.id,
      year: c.year,
      species,
      linkType,
      raw: c,
      pos,
      lawUid: c.legal_milestone_id ? `law:${c.legal_milestone_id}` : null,
      phase: idx * 1.1,
    };
    nodes.push(caseNode);
    nodeById.set(caseNode.uid, caseNode);
    orderedCaseUids.push(caseNode.uid);
  });

  const edges = [];
  const primaryEdgeByCaseUid = new Map();
  cases.forEach((c) => {
    const lUid = `law:${c.legal_milestone_id}`;
    const cUid = `case:${c.id}`;
    if (c.legal_milestone_id && nodeById.has(lUid) && nodeById.has(cUid)) {
      const linkType = classifyLinkType(c);
      const edge = { kind: "law-link", from: lUid, to: cUid, linkType };
      edges.push(edge);
      primaryEdgeByCaseUid.set(cUid, edge);
    }
  });

  if (showStructureLinks) {
    const byStructure = new Map();
    cases.forEach((c) => {
      const sn = String(c.structure_name || "").trim().toLowerCase();
      if (!sn || !nodeById.has(`case:${c.id}`)) return;
      if (!byStructure.has(sn)) byStructure.set(sn, []);
      byStructure.get(sn).push(`case:${c.id}`);
    });
    byStructure.forEach((uids) => {
      if (uids.length < 2) return;
      for (let i = 0; i < uids.length - 1; i++) {
        edges.push({ kind: "structure-link", from: uids[i], to: uids[i + 1] });
      }
    });
  }

  return {
    nodes,
    nodeById,
    edges,
    primaryEdgeByCaseUid,
    orderedLawUids,
    orderedCaseUids,
    caseCount: cases.length,
    lawCount: laws.length,
    linkCount: edges.filter((e) => e.kind === "law-link").length,
  };
}

function disposeDynamicGroup() {
  if (!sceneState) return;
  const { dynamicGroup, dynamicDisposables, labelsLayerEl } = sceneState;
  while (dynamicGroup.children.length > 0) {
    dynamicGroup.remove(dynamicGroup.children[0]);
  }
  dynamicDisposables.forEach((d) => {
    if (d && typeof d.dispose === "function") d.dispose();
  });
  if (labelsLayerEl) labelsLayerEl.innerHTML = "";
  sceneState.dynamicDisposables = [];
  sceneState.nodeVisuals = new Map();
  sceneState.edgeVisuals = [];
  sceneState.edgeVisualByCaseUid = new Map();
  sceneState.hitMeshes = [];
  sceneState.labelEls = new Map();
}

function populateSceneFromGraph() {
  if (!sceneState) return;
  disposeDynamicGroup();

  const { graph, sharedGeos, dynamicGroup, dynamicDisposables, haloTex, labelsLayerEl } = sceneState;
  const register = (res) => {
    dynamicDisposables.push(res);
    return res;
  };
  const upVec = new THREE.Vector3(0, 1, 0);

  graph.nodes.forEach((node) => {
    const holder = new THREE.Group();
    holder.position.copy(node.pos);

    const hitMat = register(new THREE.MeshBasicMaterial({ visible: false }));
    const hitMesh = new THREE.Mesh(sharedGeos.hitSphere, hitMat);
    hitMesh.userData = { uid: node.uid };
    holder.add(hitMesh);
    sceneState.hitMeshes.push(hitMesh);

    if (node.kind === "law") {
      const glassMat = register(createGlassMaterial(0x0369a1, 0x00f0ff, 0xe0f2fe, node.phase, 0.0));
      const crystal = new THREE.Mesh(sharedGeos.lawOcta, glassMat);

      const wireMat = register(
        new THREE.LineBasicMaterial({
          color: 0x67e8f9,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const edges = new THREE.LineSegments(sharedGeos.lawEdges, wireMat);

      const ringMat = register(
        new THREE.MeshBasicMaterial({
          color: 0x00f0ff,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ring = new THREE.Mesh(sharedGeos.lawRing, ringMat);
      ring.rotation.set(Math.PI * 0.35, node.phase, 0);

      const ring2Mat = register(
        new THREE.MeshBasicMaterial({
          color: 0xefff00,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ring2 = new THREE.Mesh(sharedGeos.lawRingOuter, ring2Mat);
      ring2.rotation.set(-Math.PI * 0.25, -node.phase, Math.PI * 0.18);

      const haloMat = register(
        new THREE.SpriteMaterial({
          map: haloTex,
          color: 0x00f0ff,
          transparent: true,
          opacity: 0.58,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(1.55, 1.55, 1);

      holder.add(halo, crystal, edges, ring, ring2);
      sceneState.nodeVisuals.set(node.uid, {
        node,
        holder,
        spinTarget: crystal,
        ring,
        ring2,
        wireMat,
        ringMat,
        ring2Mat,
        haloMat,
        glassMats: [glassMat],
        coreMats: [],
      });
    } else {
      const normalDir = node.pos.clone().normalize();
      const flowerWrap = new THREE.Group();
      flowerWrap.quaternion.setFromUnitVectors(upVec, normalDir);
      const { group: flowerMesh, glassMats, wireMat, coreMats, haloMat } = build3DFlowerMesh(
        node.species,
        sharedGeos,
        node.phase,
        haloTex,
        register
      );
      flowerWrap.add(flowerMesh);
      holder.add(flowerWrap);

      sceneState.nodeVisuals.set(node.uid, {
        node,
        holder,
        flowerWrap,
        wireMat,
        haloMat,
        glassMats,
        coreMats,
      });
    }

    dynamicGroup.add(holder);

    // Pooled 2D holographic callout button in overlay layer (NO mid-beam occlusion)
    const tag = document.createElement("button");
    tag.type = "button";
    tag.dataset.uid = node.uid;
    if (node.kind === "law") {
      tag.className = "holo-tag law is-hidden";
      const badge = node.caseCount > 0 ? `<span class="holo-count">${node.caseCount}</span>` : "";
      tag.innerHTML = `<span class="holo-dot law"></span><span class="holo-text"><strong>${escapeHtml(
        String(node.year || "")
      )}</strong> · ${escapeHtml(node.shortTitle)}</span>${badge}`;
    } else {
      tag.className = "holo-tag flower is-hidden";
      tag.style.setProperty("--sp-color", node.species.petalColor);
      tag.style.setProperty("--link-color", node.linkType.colorCss);
      tag.innerHTML = `<span class="holo-dot flower"></span><span class="holo-text"><strong>${escapeHtml(
        String(node.year || "")
      )}</strong> · ${escapeHtml(node.shortTitle)}</span><span class="holo-link-pill">${escapeHtml(
        node.linkType.shortLabel
      )}</span>`;
    }
    tag.addEventListener("click", (ev) => {
      ev.stopPropagation();
      focusNode(node.uid);
    });
    tag.addEventListener("pointerenter", () => {
      if (!sceneState) return;
      sceneState.hoveredUid = node.uid;
      applySelectionVisuals();
    });
    tag.addEventListener("pointerleave", () => {
      if (!sceneState) return;
      if (sceneState.hoveredUid === node.uid) {
        sceneState.hoveredUid = null;
        applySelectionVisuals();
      }
    });
    labelsLayerEl.appendChild(tag);
    sceneState.labelEls.set(node.uid, tag);
  });

  // Semantic Color-Coded 3D Energy Conduit Tubes + Dual Traveling Plasma Comets
  graph.edges.forEach((e, idx) => {
    const a = graph.nodeById.get(e.from);
    const b = graph.nodeById.get(e.to);
    if (!a || !b) return;

    const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5);
    mid.multiplyScalar(e.kind === "law-link" ? 1.18 : 1.09);
    const curve = new THREE.QuadraticBezierCurve3(a.pos.clone(), mid, b.pos.clone());
    const isStruct = e.kind === "structure-link";
    const radius = isStruct ? 0.011 : 0.028;
    const tubeGeo = register(new THREE.TubeGeometry(curve, 32, radius, 6, false));

    const linkHex = isStruct ? 0x64748b : e.linkType ? e.linkType.hex : 0xff2e63;
    const beamMat = register(createBeamMaterial(isStruct ? 0x94a3b8 : 0x00f0ff, linkHex, linkHex, idx * 0.21));
    const tubeMesh = new THREE.Mesh(tubeGeo, beamMat);
    dynamicGroup.add(tubeMesh);

    let spark = null;
    let sparkMat = null;
    let spark2 = null;
    let spark2Mat = null;
    if (!isStruct) {
      sparkMat = register(
        new THREE.SpriteMaterial({
          map: haloTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      spark = new THREE.Sprite(sparkMat);
      spark.scale.set(0.30, 0.30, 1);
      spark.visible = false;
      dynamicGroup.add(spark);

      spark2Mat = register(
        new THREE.SpriteMaterial({
          map: haloTex,
          color: linkHex,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      spark2 = new THREE.Sprite(spark2Mat);
      spark2.scale.set(0.26, 0.26, 1);
      spark2.visible = false;
      dynamicGroup.add(spark2);
    }

    const evObj = { edge: e, curve, beamMat, tubeMesh, spark, sparkMat, spark2, spark2Mat };
    sceneState.edgeVisuals.push(evObj);
    if (!isStruct) sceneState.edgeVisualByCaseUid.set(e.to, evObj);
  });

  const telemetry = sceneState.root.querySelector("#sphere-telemetry-counts");
  if (telemetry) {
    telemetry.textContent = `${graph.lawCount} NORME · ${graph.caseCount} FIORI · ${graph.linkCount} LINK`;
  }

  applySelectionVisuals();
  renderConnectionMap();
  renderConnectionBar();
}

function getConnectedSet(uid, edges) {
  const set = new Set();
  if (!uid) return set;
  set.add(uid);
  edges.forEach((e) => {
    if (e.from === uid) set.add(e.to);
    else if (e.to === uid) set.add(e.from);
  });
  return set;
}

function applySelectionVisuals() {
  if (!sceneState) return;
  const {
    selectedUid,
    hoveredUid,
    graph,
    nodeVisuals,
    edgeVisuals,
    coreMesh,
    coreCageMat,
    coreHaloMat,
  } = sceneState;
  const activeUid =
    hoveredUid && graph.nodeById.has(hoveredUid)
      ? hoveredUid
      : selectedUid && graph.nodeById.has(selectedUid)
      ? selectedUid
      : null;
  const hasActive = Boolean(activeUid && graph.nodeById.has(activeUid));
  const connected = getConnectedSet(activeUid, graph.edges);

  // True Isolation Mode dims even the central reactor orb so the active connection glows unmistakably
  if (coreMesh) coreMesh.material.uniforms.uOpacity.value = hasActive ? 0.08 : 0.95;
  if (coreCageMat) coreCageMat.opacity = hasActive ? 0.05 : 0.35;
  if (coreHaloMat) coreHaloMat.opacity = hasActive ? 0.04 : 0.24;

  nodeVisuals.forEach((vis, uid) => {
    const isSel = uid === selectedUid;
    const isHov = uid === hoveredUid;
    const isConn = hasActive && connected.has(uid);
    const keepLit = !hasActive || isSel || isHov || isConn;

    const targetScale = isSel ? 1.48 : isHov ? 1.32 : isConn ? 1.26 : hasActive ? 0.72 : 1.0;
    const opacity = !hasActive ? 0.90 : keepLit ? 1.0 : 0.04;
    const highlight = isSel ? 1.0 : isHov || isConn ? 0.72 : 0.0;

    vis.targetScale = targetScale;
    vis.glassMats.forEach((gm) => {
      gm.uniforms.uOpacity.value = opacity;
      gm.uniforms.uHighlight.value = highlight;
    });
    vis.coreMats.forEach((cm) => {
      cm.opacity = !hasActive ? 0.92 : keepLit ? 0.98 : 0.03;
    });
    if (vis.wireMat) {
      vis.wireMat.opacity = !hasActive
        ? vis.node.kind === "law"
          ? 0.85
          : 0.16
        : keepLit
        ? vis.node.kind === "law"
          ? 0.95
          : 0.34
        : 0.04;
    }
    if (vis.ringMat) vis.ringMat.opacity = !hasActive ? 0.65 : keepLit ? 0.88 : 0.03;
    if (vis.ring2Mat) vis.ring2Mat.opacity = !hasActive ? 0.34 : keepLit ? 0.68 : 0.02;
    if (vis.haloMat) {
      vis.haloMat.opacity = !hasActive ? 0.56 : isSel ? 0.95 : isConn || isHov ? 0.82 : 0.0;
    }
  });

  edgeVisuals.forEach((ev) => {
    const isHit = hasActive && (ev.edge.from === activeUid || ev.edge.to === activeUid);
    const isStruct = ev.edge.kind === "structure-link";
    if (!hasActive) {
      ev.beamMat.uniforms.uActive.value = isStruct ? 0.22 : 0.44;
      ev.beamMat.uniforms.uOpacity.value = isStruct ? 0.35 : 0.62;
    } else if (isHit) {
      ev.beamMat.uniforms.uActive.value = 1.0;
      ev.beamMat.uniforms.uOpacity.value = 1.0;
    } else {
      ev.beamMat.uniforms.uActive.value = 0.0;
      ev.beamMat.uniforms.uOpacity.value = 0.02;
    }
    if (ev.spark) {
      ev.spark.visible = !isStruct && (!hasActive || isHit);
      if (ev.sparkMat) ev.sparkMat.opacity = isHit ? 0.98 : hasActive ? 0.0 : 0.42;
    }
    if (ev.spark2) {
      ev.spark2.visible = !isStruct && isHit;
      if (ev.spark2Mat) ev.spark2Mat.opacity = isHit ? 0.95 : 0.0;
    }
  });

  syncMapHighlightState();
}

function focusNode(uid, switchTo3D = false) {
  if (!sceneState || !sceneState.graph) return;
  const node = sceneState.graph.nodeById.get(uid);
  if (!node) return;
  sceneState.selectedUid = uid;
  if (switchTo3D && sceneState.viewMode !== "3d") {
    setViewMode("3d");
  }

  const aimPos = node.pos.clone();
  if (node.kind === "case" && node.lawUid && sceneState.graph.nodeById.has(node.lawUid)) {
    const lawNode = sceneState.graph.nodeById.get(node.lawUid);
    aimPos.multiplyScalar(0.58).addScaledVector(lawNode.pos, 0.42);
    sceneState.targetCamRadius = 8.4;
  } else {
    sceneState.targetCamRadius = 9.0;
  }

  sceneState.targetLookAt.copy(aimPos).multiplyScalar(0.38);
  const r = aimPos.length() || 1;
  sceneState.targetPhi = Math.acos(Math.max(-0.92, Math.min(0.92, aimPos.y / r)));
  sceneState.targetTheta = Math.atan2(aimPos.x, aimPos.z);
  sceneState.focusAnim = 1.0;
  sceneState.vTheta = 0;
  sceneState.vPhi = 0;

  applySelectionVisuals();
  if (sceneState.viewMode === "map") {
    scrollMapSelectionIntoView(node);
  }
  renderConnectionBar();
  renderInspectionPanel();
}

function scrollMapSelectionIntoView(node) {
  if (!sceneState || !node) return;
  const colL = sceneState.root.querySelector("#map-col-laws");
  const colC = sceneState.root.querySelector("#map-col-cases");
  if (!colL || !colC) return;

  if (node.kind === "law") {
    const firstCaseUid = node.connectedCaseUids && node.connectedCaseUids[0];
    if (firstCaseUid) {
      const target = colC.querySelector(`[data-map-uid="${CSS.escape(firstCaseUid)}"]`);
      if (target) target.scrollIntoView({ block: "start", behavior: "instant" });
    }
  } else if (node.kind === "case" && node.lawUid) {
    const targetLaw = colL.querySelector(`[data-map-uid="${CSS.escape(node.lawUid)}"]`);
    if (targetLaw) targetLaw.scrollIntoView({ block: "center", behavior: "instant" });
  }
  requestAnimationFrame(updateMapSvgPaths);
}

function clearSelection() {
  if (!sceneState) return;
  sceneState.selectedUid = null;
  sceneState.targetCamRadius = 11.2;
  sceneState.targetLookAt.set(0, 0, 0);
  applySelectionVisuals();
  renderConnectionBar();
  renderInspectionPanel();
}

function stepNavigation(delta) {
  if (!sceneState || !sceneState.graph) return;
  const { graph, selectedUid } = sceneState;
  const sel = selectedUid ? graph.nodeById.get(selectedUid) : null;

  if (!sel) {
    if (graph.orderedLawUids.length) focusNode(graph.orderedLawUids[0]);
    return;
  }

  if (sel.kind === "law") {
    const list = graph.orderedLawUids;
    if (!list.length) return;
    const idx = list.indexOf(sel.uid);
    focusNode(list[(idx + delta + list.length) % list.length]);
    return;
  }

  const list = graph.orderedCaseUids;
  if (!list.length) return;
  const idx = list.indexOf(sel.uid);
  focusNode(list[(idx + delta + list.length) % list.length]);
}

function setViewMode(mode) {
  if (!sceneState) return;
  sceneState.viewMode = mode === "map" ? "map" : "3d";
  const isMap = sceneState.viewMode === "map";
  const mapView = sceneState.root.querySelector("#sphere-map-view");
  const labelsLayer = sceneState.root.querySelector("#sphere-labels-layer");
  const hud = sceneState.root.querySelector(".sphere-hud");
  sceneState.root.querySelectorAll(".mode-switch-btn").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-view") === sceneState.viewMode);
  });
  if (mapView) mapView.classList.toggle("hidden", !isMap);
  if (labelsLayer) labelsLayer.classList.toggle("is-map-hidden", isMap);
  if (hud) hud.classList.toggle("is-map-hidden", isMap);
  if (isMap) {
    if (sceneState.selectedUid && sceneState.graph) {
      const sn = sceneState.graph.nodeById.get(sceneState.selectedUid);
      if (sn) scrollMapSelectionIntoView(sn);
    }
    requestAnimationFrame(updateMapSvgPaths);
  }
  renderConnectionBar();
}

/* ---------- Bottom Crystal-Clear Connection HUD Dock ---------- */

function renderConnectionBar() {
  if (!sceneState) return;
  const bar = sceneState.root.querySelector("#sphere-conn-bar");
  if (!bar) return;
  const { graph, selectedUid, viewMode } = sceneState;
  const node = selectedUid ? graph.nodeById.get(selectedUid) : null;

  if (!node) {
    const chips = graph.orderedLawUids
      .map((lUid) => {
        const ln = graph.nodeById.get(lUid);
        if (!ln) return "";
        return `<button class="conn-law-chip" data-conn-uid="${escapeHtml(ln.uid)}" type="button">
          <span class="conn-yr">${escapeHtml(String(ln.year || ""))}</span>
          <span>${escapeHtml(ln.shortTitle)}</span>
          <span class="conn-cnt">${ln.caseCount}</span>
        </button>`;
      })
      .join("");
    bar.innerHTML = `
      <div class="conn-overview">
        <span class="conn-prompt">PASSA IL MOUSE O CLICCA UNA NORMA PER ISOLARE I LEGAMI:</span>
        <div class="conn-chips-scroll">${chips}</div>
        <button class="conn-tour-btn" id="conn-start-tour" type="button">&#x25B6; Tour guidato</button>
      </div>
    `;
    bar.querySelectorAll("[data-conn-uid]").forEach((btn) => {
      btn.addEventListener("click", () => focusNode(btn.getAttribute("data-conn-uid")));
    });
    const tourBtn = bar.querySelector("#conn-start-tour");
    if (tourBtn) tourBtn.addEventListener("click", () => stepNavigation(1));
    return;
  }

  if (node.kind === "law") {
    const firstFlower = node.connectedCaseUids && node.connectedCaseUids[0];
    const counts = node.linkCounts || {};
    const breakdown = [
      counts.frattura ? `<span class="conn-type-chip frattura">${counts.frattura} Fratture</span>` : "",
      counts.apertura ? `<span class="conn-type-chip apertura">${counts.apertura} Aperture</span>` : "",
      counts.giudiziario ? `<span class="conn-type-chip giudiziario">${counts.giudiziario} OPG/Trib.</span>` : "",
    ]
      .filter(Boolean)
      .join("");
    const lawWhy = shortSentence(node.raw.on_paper || node.raw.real_gap || node.raw.title, 138);

    bar.innerHTML = `
      <div class="conn-active">
        <button class="conn-nav-btn" id="conn-prev" type="button" title="Norma precedente">&#x25C0;</button>
        <div class="conn-flow">
          <span class="conn-pill law">${lawSealSvg(16)} <span>${escapeHtml(node.label)}</span></span>
          <span class="conn-beam-arrow">&rarr;</span>
          <div class="conn-breakdown">${breakdown || `<span class="conn-pill count">${node.caseCount} casi</span>`}</div>
          ${
            firstFlower
              ? `<button class="conn-explore-btn" id="conn-first-flower" type="button">Esplora i fiori &rarr;</button>`
              : ""
          }
          ${viewMode === "map" ? `<button class="conn-nav-btn accent" id="conn-to-3d" type="button">Vedi in 3D</button>` : ""}
        </div>
        <div class="conn-right-btns">
          <button class="conn-nav-btn" id="conn-clear" type="button">Globale</button>
          <button class="conn-nav-btn" id="conn-next" type="button" title="Norma successiva">&#x25B6;</button>
        </div>
      </div>
      ${lawWhy ? `<div class="conn-why-line"><strong>Cosa dice la norma:</strong> ${escapeHtml(lawWhy)}</div>` : ""}
    `;
    bar.querySelector("#conn-prev").addEventListener("click", () => stepNavigation(-1));
    bar.querySelector("#conn-next").addEventListener("click", () => stepNavigation(1));
    bar.querySelector("#conn-clear").addEventListener("click", clearSelection);
    const ff = bar.querySelector("#conn-first-flower");
    if (ff && firstFlower) ff.addEventListener("click", () => focusNode(firstFlower));
    const to3d = bar.querySelector("#conn-to-3d");
    if (to3d) to3d.addEventListener("click", () => focusNode(node.uid, true));
    return;
  }

  const lawNode = node.lawUid ? graph.nodeById.get(node.lawUid) : null;
  const lt = node.linkType || LINK_TYPES.frattura;
  const whyText = shortSentence(node.raw.legal_gap_note || node.raw.summary, 140);

  bar.innerHTML = `
    <div class="conn-active">
      <button class="conn-nav-btn" id="conn-prev" type="button" title="Fiore precedente">&#x25C0;</button>
      <div class="conn-flow">
        ${
          lawNode
            ? `<button class="conn-pill law clickable" id="conn-jump-law" type="button">${lawSealSvg(15)} <span>${escapeHtml(
                lawNode.label
              )}</span></button>`
            : `<span class="conn-pill law">Normativa di contesto</span>`
        }
        <span class="conn-type-badge ${escapeHtml(lt.id)}">${escapeHtml(lt.badgeText)}</span>
        <span class="conn-pill flower" style="--sp-color:${escapeHtml(node.species.petalColor)}">${flowerSvg(
    node.species.id,
    16
  )} <span>${escapeHtml(String(node.year || ""))} · ${escapeHtml(node.shortTitle)}</span></span>
        ${viewMode === "map" ? `<button class="conn-nav-btn accent" id="conn-to-3d" type="button">Vedi in 3D</button>` : ""}
      </div>
      <div class="conn-right-btns">
        <button class="conn-nav-btn" id="conn-clear" type="button">Globale</button>
        <button class="conn-nav-btn" id="conn-next" type="button" title="Fiore successivo">&#x25B6;</button>
      </div>
    </div>
    ${
      whyText
        ? `<div class="conn-why-line"><strong>Perché sono collegati:</strong> ${escapeHtml(whyText)}</div>`
        : ""
    }
  `;
  bar.querySelector("#conn-prev").addEventListener("click", () => stepNavigation(-1));
  bar.querySelector("#conn-next").addEventListener("click", () => stepNavigation(1));
  bar.querySelector("#conn-clear").addEventListener("click", clearSelection);
  const jl = bar.querySelector("#conn-jump-law");
  if (jl && lawNode) jl.addEventListener("click", () => focusNode(lawNode.uid));
  const to3d = bar.querySelector("#conn-to-3d");
  if (to3d) to3d.addEventListener("click", () => focusNode(node.uid, true));
}

/* ---------- Synchronized 2D Connection Map View (Left Laws -> Center Lasers -> Right Flowers) ---------- */

function renderConnectionMap() {
  if (!sceneState) return;
  const mapView = sceneState.root.querySelector("#sphere-map-view");
  if (!mapView) return;
  const { graph } = sceneState;

  const lawNodes = graph.orderedLawUids.map((u) => graph.nodeById.get(u)).filter(Boolean);
  const caseNodes = graph.orderedCaseUids.map((u) => graph.nodeById.get(u)).filter(Boolean);

  const lawCardsHtml = lawNodes
    .map((ln) => {
      const c = ln.linkCounts || {};
      const dots = [
        c.frattura ? `<span class="map-dot frattura" title="${c.frattura} Fratture">${c.frattura}</span>` : "",
        c.apertura ? `<span class="map-dot apertura" title="${c.apertura} Aperture">${c.apertura}</span>` : "",
        c.giudiziario ? `<span class="map-dot giudiziario" title="${c.giudiziario} OPG/Trib.">${c.giudiziario}</span>` : "",
      ]
        .filter(Boolean)
        .join("");
      return `<button class="map-card law" data-map-uid="${escapeHtml(ln.uid)}" type="button">
        <span class="map-card-main">
          <span class="map-yr">${escapeHtml(String(ln.year || ""))}</span>
          <span class="map-name">${escapeHtml(ln.shortTitle)}</span>
        </span>
        <span class="map-dots">${dots}</span>
      </button>`;
    })
    .join("");

  const caseCardsHtml = caseNodes
    .map((cn) => {
      const lt = cn.linkType || LINK_TYPES.frattura;
      return `<button class="map-card flower" data-map-uid="${escapeHtml(cn.uid)}" style="--sp-color:${escapeHtml(
        cn.species.petalColor
      )}" type="button">
        <span class="map-card-main">
          ${flowerSvg(cn.species.id, 16)}
          <span class="map-name"><strong>${escapeHtml(String(cn.year || ""))}</strong> · ${escapeHtml(
        cn.shortTitle
      )}</span>
        </span>
        <span class="map-link-tag ${escapeHtml(lt.id)}">${escapeHtml(lt.shortLabel)}</span>
      </button>`;
    })
    .join("");

  mapView.innerHTML = `
    <div class="map-head">
      <span>NORMATIVA (LEGGI)</span>
      <span>FASCI DI RELAZIONE</span>
      <span>REALTÀ (I DIMENTICATI)</span>
    </div>
    <div class="map-grid-wrap" id="sphere-map-wrap">
      <div class="map-col map-col-laws" id="map-col-laws">${lawCardsHtml}</div>
      <div class="map-spacer"></div>
      <div class="map-col map-col-cases" id="map-col-cases">${caseCardsHtml}</div>
      <svg class="map-svg" id="sphere-map-svg"></svg>
    </div>
  `;

  mapView.querySelectorAll("[data-map-uid]").forEach((btn) => {
    const uid = btn.getAttribute("data-map-uid");
    btn.addEventListener("pointerenter", () => {
      if (!sceneState) return;
      sceneState.hoveredUid = uid;
      applySelectionVisuals();
    });
    btn.addEventListener("pointerleave", () => {
      if (!sceneState) return;
      if (sceneState.hoveredUid === uid) {
        sceneState.hoveredUid = null;
        applySelectionVisuals();
      }
    });
    btn.addEventListener("click", () => focusNode(uid, false));
  });

  const colL = mapView.querySelector("#map-col-laws");
  const colC = mapView.querySelector("#map-col-cases");
  const schedulePaths = () => requestAnimationFrame(updateMapSvgPaths);
  if (colL) colL.addEventListener("scroll", schedulePaths, { passive: true });
  if (colC) colC.addEventListener("scroll", schedulePaths, { passive: true });

  syncMapHighlightState();
  schedulePaths();
}

function updateMapSvgPaths() {
  if (!sceneState || sceneState.viewMode !== "map") return;
  const wrap = sceneState.root.querySelector("#sphere-map-wrap");
  const svg = sceneState.root.querySelector("#sphere-map-svg");
  if (!wrap || !svg) return;

  const wRect = wrap.getBoundingClientRect();
  if (!wRect.width || !wRect.height) return;
  svg.setAttribute("viewBox", `0 0 ${wRect.width} ${wRect.height}`);

  const cardByUid = new Map();
  wrap.querySelectorAll("[data-map-uid]").forEach((el) => {
    cardByUid.set(el.getAttribute("data-map-uid"), el);
  });

  const lawEdges = sceneState.graph.edges.filter((e) => e.kind === "law-link");
  const pathsHtml = lawEdges
    .map((e) => {
      const fromEl = cardByUid.get(e.from);
      const toEl = cardByUid.get(e.to);
      if (!fromEl || !toEl) return "";
      const r1 = fromEl.getBoundingClientRect();
      const r2 = toEl.getBoundingClientRect();
      const x1 = r1.right - wRect.left;
      const y1 = r1.top + r1.height * 0.5 - wRect.top;
      const x2 = r2.left - wRect.left;
      const y2 = r2.top + r2.height * 0.5 - wRect.top;
      const dx = Math.max(40, (x2 - x1) * 0.52);
      const col = e.linkType ? e.linkType.colorCss : "#ff2e63";
      return `<path class="map-curve" data-from="${escapeHtml(e.from)}" data-to="${escapeHtml(
        e.to
      )}" d="M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(
        1
      )} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${col}" />`;
    })
    .join("");

  svg.innerHTML = pathsHtml;
  syncMapHighlightState();
}

function syncMapHighlightState() {
  if (!sceneState) return;
  const mapView = sceneState.root.querySelector("#sphere-map-view");
  if (!mapView) return;
  const { selectedUid, hoveredUid, graph } = sceneState;
  const activeUid =
    hoveredUid && graph.nodeById.has(hoveredUid)
      ? hoveredUid
      : selectedUid && graph.nodeById.has(selectedUid)
      ? selectedUid
      : null;
  const hasActive = Boolean(activeUid);
  const connected = hasActive ? getConnectedSet(activeUid, graph.edges) : null;

  mapView.querySelectorAll("[data-map-uid]").forEach((el) => {
    const uid = el.getAttribute("data-map-uid");
    const hot = hasActive && (uid === activeUid || connected.has(uid));
    el.classList.toggle("is-hot", hot);
    el.classList.toggle("is-selected", uid === selectedUid);
    el.classList.toggle("is-dimmed", hasActive && !hot);
  });

  mapView.querySelectorAll(".map-curve").forEach((path) => {
    const f = path.getAttribute("data-from");
    const t = path.getAttribute("data-to");
    const hot = hasActive && (f === activeUid || t === activeUid);
    path.classList.toggle("is-hot", hot);
    path.classList.toggle("is-dimmed", hasActive && !hot);
  });
}

/* ---------- Right-Side Inspection Panel ---------- */

function renderSourceLinksHtml(sources) {
  const list = Array.isArray(sources) ? sources : [];
  if (!list.length) return "";
  return `<div class="sphere-links">${list
    .map(
      (s) =>
        `<a class="source-pill" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(
          s.label || s.url
        )}</a>`
    )
    .join("")}</div>`;
}

function renderInspectionPanel() {
  if (!sceneState) return;
  const panel = sceneState.root.querySelector("#sphere-panel");
  if (!panel) return;
  const { graph, archiveData, selectedUid } = sceneState;

  if (!selectedUid || !graph.nodeById.has(selectedUid)) {
    const lawButtons = graph.orderedLawUids
      .map((uid) => graph.nodeById.get(uid))
      .filter(Boolean)
      .slice(0, 7)
      .map(
        (n) =>
          `<button class="sphere-jump-pill law" data-focus-uid="${escapeHtml(n.uid)}" type="button">${lawSealSvg(
            15
          )} <span><strong>${escapeHtml(String(n.year || ""))}</strong> · ${escapeHtml(
            n.shortTitle
          )} <em class="pill-count">(${n.caseCount})</em></span></button>`
      )
      .join("");

    panel.innerHTML = `
      <div class="sphere-panel-head">
        <div class="sphere-badge-row">${lawSealSvg(22)} <span>Mappa Relazionale Normativa &harr; Realtà</span></div>
        <h3>3 tipi di legame tra Legge e Realtà</h3>
        <p>Ogni filo luminoso ha un significato preciso: <strong style="color:#be123c;">Rosso = Frattura</strong> (la legge resta smentita), <strong style="color:#a16207;">Giallo = Apertura</strong> (diritti conquistati), <strong style="color:#7e22ce;">Viola = OPG / Tribunale</strong>. Passa il mouse o clicca per isolare subito la coppia.</p>
      </div>
      <div class="sphere-panel-stats">
        <div><strong>${graph.lawCount}</strong><span>Norme</span></div>
        <div><strong>${graph.caseCount}</strong><span>Fiori 3D</span></div>
        <div><strong>${graph.linkCount}</strong><span>Legami attivi</span></div>
      </div>
      <div class="sphere-quick-block">
        <div class="sphere-sublabel">Norme pronte da isolare:</div>
        <div class="sphere-jump-list">${lawButtons}</div>
      </div>
    `;
    bindPanelClicks(panel);
    return;
  }

  const node = graph.nodeById.get(selectedUid);
  if (node.kind === "case") {
    const c = node.raw;
    const sp = node.species;
    const lt = node.linkType || LINK_TYPES.frattura;
    const linkedLaw = (archiveData.legal_milestones || []).find((m) => m.id === c.legal_milestone_id);
    const photoHtml = c.photo_url
      ? `<img class="sphere-case-photo" src="${escapeHtml(c.photo_url)}" alt="${escapeHtml(c.name)}" loading="lazy" />`
      : "";
    const connBanner = linkedLaw
      ? `<div class="sphere-conn-banner">
          <button class="conn-banner-law" data-focus-uid="law:${escapeHtml(linkedLaw.id)}" type="button">
            ${lawSealSvg(16)} <span>${escapeHtml(String(linkedLaw.year || ""))} · ${escapeHtml(
          shortLawTitle(linkedLaw)
        )}</span>
          </button>
          <span class="conn-banner-semantic ${escapeHtml(lt.id)}">&darr; ${escapeHtml(lt.badgeText)} &darr;</span>
          <div class="conn-banner-case">${flowerSvg(sp.id, 18)} <span>${escapeHtml(c.name)}</span></div>
        </div>`
      : "";

    panel.innerHTML = `
      <div class="sphere-panel-head">
        <div class="sphere-badge-row">${flowerSvg(sp.id, 24)} <span>${escapeHtml(sp.label)} · ${escapeHtml(
      String(c.year || "")
    )}</span></div>
        <h3>${escapeHtml(c.name)}</h3>
        <div class="sphere-meta-line">${escapeHtml(c.structure_name || c.structure_type || "")}${
      c.city ? ` · ${escapeHtml(c.city)}` : ""
    }</div>
      </div>
      ${connBanner}
      ${photoHtml}
      <div class="fracture-grid">
        <div class="fracture-box law">
          <div class="fracture-label">La Legge sulla carta</div>
          <p>${escapeHtml(linkedLaw ? linkedLaw.on_paper || linkedLaw.title : "Norma di riferimento del periodo.")}</p>
        </div>
        <div class="fracture-box real">
          <div class="fracture-label">Perché sono collegati (realtà)</div>
          <p>${escapeHtml(c.legal_gap_note || "")}</p>
        </div>
      </div>
      <p class="sphere-summary">${escapeHtml(c.summary || "")}</p>
      ${c.outcome ? `<p class="sphere-outcome"><strong>Esito:</strong> ${escapeHtml(c.outcome)}</p>` : ""}
      ${renderSourceLinksHtml(c.sources)}
    `;
    bindPanelClicks(panel);
    return;
  }

  const m = node.raw;
  const connectedCases = graph.nodes.filter((n) => n.kind === "case" && n.raw.legal_milestone_id === m.id);
  const flowerButtons = connectedCases.length
    ? connectedCases
        .map(
          (cn) =>
            `<button class="sphere-jump-pill flower" data-focus-uid="${escapeHtml(cn.uid)}" type="button">
              ${flowerSvg(cn.species.id, 18)}
              <span class="jump-main"><strong>${escapeHtml(String(cn.year || ""))}</strong> · ${escapeHtml(cn.title)}</span>
              <span class="map-link-tag ${escapeHtml(cn.linkType.id)}">${escapeHtml(cn.linkType.shortLabel)}</span>
            </button>`
        )
        .join("")
    : `<p class="sphere-empty-hint">Nessun fiore associato nel filtro attuale.</p>`;

  panel.innerHTML = `
    <div class="sphere-panel-head">
      <div class="sphere-badge-row">${lawSealSvg(24)} <span>${escapeHtml(m.type || "Normativa")} · ${escapeHtml(
    String(m.year || "")
  )}</span></div>
      <h3>${escapeHtml(m.title)}</h3>
    </div>
    <div class="fracture-grid">
      <div class="fracture-box law">
        <div class="fracture-label">Sulla carta</div>
        <p>${escapeHtml(m.on_paper || "")}</p>
      </div>
      <div class="fracture-box real">
        <div class="fracture-label">Scarto nella realtà</div>
        <p>${escapeHtml(m.real_gap || "")}</p>
      </div>
    </div>
    <div class="sphere-quick-block">
      <div class="sphere-sublabel">Fiori collegati a questa norma (${connectedCases.length}):</div>
      <div class="sphere-jump-list">${flowerButtons}</div>
    </div>
    ${renderSourceLinksHtml(m.sources)}
  `;
  bindPanelClicks(panel);
}

function bindPanelClicks(panel) {
  panel.querySelectorAll("[data-focus-uid]").forEach((btn) => {
    btn.addEventListener("click", () => {
      focusNode(btn.getAttribute("data-focus-uid"));
    });
  });
}

/* ---------- 60fps Unobstructed 2D Projected Holographic Labels ---------- */

const _projVec = new THREE.Vector3();

function updateProjectedLabels() {
  if (!sceneState || !sceneState.graph || !sceneState.labelEls) return;
  const {
    stageEl,
    camera,
    graph,
    labelEls,
    selectedUid,
    hoveredUid,
    labelMode,
    viewMode,
  } = sceneState;

  if (viewMode === "map") return;

  const w = stageEl.clientWidth || 720;
  const h = stageEl.clientHeight || 620;
  const focusUid =
    hoveredUid && graph.nodeById.has(hoveredUid)
      ? hoveredUid
      : selectedUid && graph.nodeById.has(selectedUid)
      ? selectedUid
      : null;
  const connected = focusUid ? getConnectedSet(focusUid, graph.edges) : null;

  labelEls.forEach((el) => {
    el.classList.add("is-hidden");
    el.classList.remove("is-active", "is-connected", "is-depth-dim");
  });

  if (labelMode !== "off" || focusUid) {
    const camPos = camera.position;
    const candidates = [];

    graph.nodes.forEach((node) => {
      const isFocus = node.uid === focusUid;
      const isConn = connected ? connected.has(node.uid) : false;

      if (focusUid) {
        if (!isFocus && !isConn) return;
      } else {
        // Clean overview: show only front-facing Laws in Smart mode so sphere never clutters
        if (labelMode === "smart" && node.kind === "case") return;
      }

      _projVec.copy(node.pos);
      if (node.kind === "law") _projVec.y -= 0.60;
      else _projVec.y += 0.60;
      const dist = _projVec.distanceTo(camPos);
      _projVec.project(camera);

      if (_projVec.z > 1.0) return;

      if (!focusUid && labelMode !== "all") {
        if (node.pos.dot(camPos) < -0.4) return;
      }

      const px = (_projVec.x * 0.5 + 0.5) * w;
      const py = (-_projVec.y * 0.5 + 0.5) * h;

      if (!focusUid && (px < 24 || px > w - 24 || py < 50 || py > h - 88)) return;

      const el = labelEls.get(node.uid);
      if (!el) return;

      const estW = Math.min(255, Math.max(115, el.textContent.length * 6.8 + 42));
      const estH = 26;
      const priority = isFocus ? 0 : isConn ? 1 : node.kind === "law" ? 2 : 3;

      candidates.push({ node, el, px, py, dist, priority, isFocus, isConn, estW, estH });
    });

    candidates.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.dist - b.dist;
    });

    const placedBoxes = [];
    const safeBottom = h - 88;

    const overlaps = (box) =>
      placedBoxes.some(
        (b) =>
          box.left < b.right + 8 &&
          box.right + 8 > b.left &&
          box.top < b.bottom + 6 &&
          box.bottom + 6 > b.top
      );

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      let x = Math.max(c.estW * 0.5 + 10, Math.min(w - c.estW * 0.5 - 10, c.px));
      let y = Math.max(54, Math.min(safeBottom, c.py));

      let box = {
        left: x - c.estW * 0.5,
        right: x + c.estW * 0.5,
        top: y - c.estH * 0.5,
        bottom: y + c.estH * 0.5,
      };

      if (overlaps(box)) {
        const altYDown = Math.min(safeBottom, y + 30);
        const boxDown = { ...box, top: altYDown - c.estH * 0.5, bottom: altYDown + c.estH * 0.5 };
        if (!overlaps(boxDown)) {
          y = altYDown;
          box = boxDown;
        } else {
          const altYUp = Math.max(54, y - 30);
          const boxUp = { ...box, top: altYUp - c.estH * 0.5, bottom: altYUp + c.estH * 0.5 };
          if (!overlaps(boxUp)) {
            y = altYUp;
            box = boxUp;
          } else if (!c.isFocus && !c.isConn) {
            continue;
          }
        }
      }

      placedBoxes.push(box);
      c.el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -50%)`;
      c.el.classList.remove("is-hidden");
      if (c.isFocus) c.el.classList.add("is-active");
      else if (c.isConn) c.el.classList.add("is-connected");
      if (!focusUid && c.dist > 11.4) c.el.classList.add("is-depth-dim");
    }
  }
}

/* ---------- Animation Loop ---------- */

function animate(ts) {
  if (!sceneState) return;
  const t = (ts || 0) * 0.001;
  const {
    renderer,
    scene,
    camera,
    nodeVisuals,
    edgeVisuals,
    outerShellMesh,
    coreMesh,
    coreCage,
    gimbalRing1,
    gimbalRing2,
    gimbalRing3,
    pollenPoints,
    dragging,
    viewMode,
  } = sceneState;

  if (viewMode !== "map") {
    if (sceneState.focusAnim > 0) {
      let dTheta = sceneState.targetTheta - sceneState.theta;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;
      sceneState.theta += dTheta * 0.11;
      sceneState.phi += (sceneState.targetPhi - sceneState.phi) * 0.11;
      sceneState.focusAnim -= 0.022;
      if (sceneState.focusAnim < 0) sceneState.focusAnim = 0;
    } else if (!dragging) {
      sceneState.theta += sceneState.vTheta + (sceneState.autoRotate ? 0.0022 : 0);
      sceneState.phi = Math.max(0.22, Math.min(Math.PI - 0.22, sceneState.phi + sceneState.vPhi));
      sceneState.vTheta *= 0.92;
      sceneState.vPhi *= 0.92;
    }

    sceneState.camRadius += (sceneState.targetCamRadius - sceneState.camRadius) * 0.085;
    sceneState.curLookAt.lerp(sceneState.targetLookAt, 0.085);

    const r = sceneState.camRadius;
    const sinPhi = Math.sin(sceneState.phi);
    camera.position.set(
      sceneState.curLookAt.x + r * sinPhi * Math.sin(sceneState.theta),
      sceneState.curLookAt.y + r * Math.cos(sceneState.phi),
      sceneState.curLookAt.z + r * sinPhi * Math.cos(sceneState.theta)
    );
    camera.lookAt(sceneState.curLookAt);

    nodeVisuals.forEach((vis) => {
      const cur = vis.holder.scale.x;
      const tgt = vis.targetScale || 1.0;
      vis.holder.scale.setScalar(cur + (tgt - cur) * 0.14);
      vis.glassMats.forEach((gm) => {
        gm.uniforms.uTime.value = t;
      });
      if (vis.spinTarget) vis.spinTarget.rotation.y = t * 0.5 + vis.node.phase;
      if (vis.ring) vis.ring.rotation.z = t * 0.42 + vis.node.phase;
      if (vis.ring2) vis.ring2.rotation.x = -t * 0.31 + vis.node.phase;
    });

    const pulseBase = (t * 0.36) % 1;
    edgeVisuals.forEach((ev, idx) => {
      ev.beamMat.uniforms.uTime.value = t;
      if (ev.spark && ev.spark.visible) {
        const u = (pulseBase + idx * 0.11) % 1;
        ev.spark.position.copy(ev.curve.getPoint(u));
      }
      if (ev.spark2 && ev.spark2.visible) {
        const u2 = (pulseBase + idx * 0.11 + 0.5) % 1;
        ev.spark2.position.copy(ev.curve.getPoint(u2));
      }
    });

    if (coreMesh) {
      coreMesh.material.uniforms.uTime.value = t;
      coreMesh.rotation.y = -t * 0.25;
    }
    if (coreCage) coreCage.rotation.y = t * 0.35;
    if (gimbalRing1) gimbalRing1.rotation.y = t * 0.14;
    if (gimbalRing2) gimbalRing2.rotation.z = -t * 0.11;
    if (gimbalRing3) gimbalRing3.rotation.x = t * 0.16;
    if (outerShellMesh) outerShellMesh.rotation.y = t * 0.025;
    if (pollenPoints) pollenPoints.rotation.y = -t * 0.035;

    renderer.render(scene, camera);
    updateProjectedLabels();
  }

  sceneState.rafId = requestAnimationFrame(animate);
}

window.destroyPzSphere = function () {
  if (!sceneState) return;
  if (sceneState.rafId) cancelAnimationFrame(sceneState.rafId);
  if (sceneState.resizeObs) sceneState.resizeObs.disconnect();
  if (sceneState.onFsChange) document.removeEventListener("fullscreenchange", sceneState.onFsChange);
  disposeDynamicGroup();
  if (sceneState.staticDisposables) {
    sceneState.staticDisposables.forEach((d) => {
      if (d && typeof d.dispose === "function") d.dispose();
    });
  }
  if (sceneState.sharedGeos) {
    Object.values(sceneState.sharedGeos).forEach((g) => {
      if (g && typeof g.dispose === "function") g.dispose();
    });
  }
  if (sceneState.renderer) {
    sceneState.renderer.dispose();
  }
  sceneState = null;
};

/* ---------- Holodeck Static Environment Builder ---------- */

function buildHolodeckEnvironment(scene, haloTex, staticDisposables) {
  const reg = (d) => {
    staticDisposables.push(d);
    return d;
  };

  const coreGeo = reg(new THREE.SphereGeometry(0.50, 24, 18));
  const coreMat = reg(createGlassMaterial(0x0284c7, 0x00f0ff, 0xe0f2fe, 0, 0.01));
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  scene.add(coreMesh);

  const cageGeo = reg(new THREE.IcosahedronGeometry(0.68, 1));
  const cageEdges = reg(new THREE.EdgesGeometry(cageGeo));
  const coreCageMat = reg(
    new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const coreCage = new THREE.LineSegments(cageEdges, coreCageMat);
  scene.add(coreCage);

  const coreHaloMat = reg(
    new THREE.SpriteMaterial({
      map: haloTex,
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const coreHalo = new THREE.Sprite(coreHaloMat);
  coreHalo.scale.set(2.2, 2.2, 1);
  scene.add(coreHalo);

  const ring1Geo = reg(new THREE.TorusGeometry(4.85, 0.014, 8, 96));
  const ring1Mat = reg(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const gimbalRing1 = new THREE.Group();
  const ring1Mesh = new THREE.Mesh(ring1Geo, ring1Mat);
  ring1Mesh.rotation.x = Math.PI / 2;
  gimbalRing1.add(ring1Mesh);

  const tickPts = [];
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI * 2) / 72;
    const rIn = i % 6 === 0 ? 4.66 : 4.76;
    const rOut = 4.86;
    tickPts.push(new THREE.Vector3(Math.cos(a) * rIn, 0, Math.sin(a) * rIn));
    tickPts.push(new THREE.Vector3(Math.cos(a) * rOut, 0, Math.sin(a) * rOut));
  }
  const tickGeo = reg(new THREE.BufferGeometry().setFromPoints(tickPts));
  const tickMat = reg(
    new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  gimbalRing1.add(new THREE.LineSegments(tickGeo, tickMat));
  gimbalRing1.rotation.z = 0.08;
  scene.add(gimbalRing1);

  const ring2Geo = reg(new THREE.TorusGeometry(5.02, 0.010, 8, 96));
  const ring2Mat = reg(
    new THREE.MeshBasicMaterial({
      color: 0xefff00,
      transparent: true,
      opacity: 0.20,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const gimbalRing2 = new THREE.Mesh(ring2Geo, ring2Mat);
  gimbalRing2.rotation.set(Math.PI * 0.34, 0.2, 0);
  scene.add(gimbalRing2);

  const ring3Geo = reg(new THREE.TorusGeometry(3.25, 0.009, 8, 80));
  const ring3Mat = reg(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const gimbalRing3 = new THREE.Mesh(ring3Geo, ring3Mat);
  gimbalRing3.rotation.set(0.4, Math.PI * 0.42, 0);
  scene.add(gimbalRing3);

  const floorGroup = new THREE.Group();
  floorGroup.position.y = -4.75;
  [1.6, 2.9, 4.3, 5.6].forEach((rad, idx) => {
    const fGeo = reg(new THREE.RingGeometry(rad - 0.015, rad + 0.015, 72));
    const fMat = reg(
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.22 - idx * 0.035,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const fMesh = new THREE.Mesh(fGeo, fMat);
    fMesh.rotation.x = Math.PI / 2;
    floorGroup.add(fMesh);
  });
  const rayPts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    rayPts.push(new THREE.Vector3(Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1));
    rayPts.push(new THREE.Vector3(Math.cos(a) * 5.8, 0, Math.sin(a) * 5.8));
  }
  const rayGeo = reg(new THREE.BufferGeometry().setFromPoints(rayPts));
  const rayMat = reg(
    new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.15,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  floorGroup.add(new THREE.LineSegments(rayGeo, rayMat));
  scene.add(floorGroup);

  const shellGeo = reg(new THREE.SphereGeometry(4.75, 48, 32));
  const shellMat = reg(
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0x00f0ff) } },
      vertexShader: SHELL_VERT,
      fragmentShader: SHELL_FRAG,
      transparent: true,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const outerShellMesh = new THREE.Mesh(shellGeo, shellMat);
  const wireSphereGeo = reg(new THREE.IcosahedronGeometry(4.70, 2));
  const wireEdgesGeo = reg(new THREE.EdgesGeometry(wireSphereGeo));
  const wireMat = reg(
    new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.05,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  outerShellMesh.add(new THREE.LineSegments(wireEdgesGeo, wireMat));
  scene.add(outerShellMesh);

  const pCount = 460;
  const pPos = new Float32Array(pCount * 3);
  const pCol = new Float32Array(pCount * 3);
  const cCyan = new THREE.Color(0x00f0ff);
  const cYellow = new THREE.Color(0xefff00);
  const cWhite = new THREE.Color(0xe0f2fe);

  for (let i = 0; i < pCount; i++) {
    const rad = i < 280 ? 1.8 + Math.random() * 3.6 : 6.2 + Math.random() * 5.0;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pPos[i * 3] = rad * Math.sin(ph) * Math.cos(th);
    pPos[i * 3 + 1] = rad * Math.cos(ph);
    pPos[i * 3 + 2] = rad * Math.sin(ph) * Math.sin(th);
    const col = i % 5 === 0 ? cYellow : i % 2 === 0 ? cCyan : cWhite;
    pCol[i * 3] = col.r;
    pCol[i * 3 + 1] = col.g;
    pCol[i * 3 + 2] = col.b;
  }
  const pollenGeo = reg(new THREE.BufferGeometry());
  pollenGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pollenGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const pollenTex = reg(createParticleTexture());
  const pollenMat = reg(
    new THREE.PointsMaterial({
      size: 0.095,
      map: pollenTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.70,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const pollenPoints = new THREE.Points(pollenGeo, pollenMat);
  scene.add(pollenPoints);

  return {
    outerShellMesh,
    coreMesh,
    coreCage,
    coreCageMat,
    coreHaloMat,
    gimbalRing1,
    gimbalRing2,
    gimbalRing3,
    pollenPoints,
  };
}

/* ---------- Public Entrypoint ---------- */

window.renderPzSphere = function (container, archiveData) {
  window.destroyPzSphere();

  container.innerHTML = `
    <section class="sphere-shell" id="sphere-shell">
      <div class="sphere-toolbar">
        <div class="sphere-mode-switch" role="group" aria-label="Modalita vista">
          <button class="mode-switch-btn active" data-view="3d" type="button">&#x25C9; Sfera 3D</button>
          <button class="mode-switch-btn" data-view="map" type="button">&#x21C4; Mappa Connessioni</button>
        </div>

        <div class="sphere-link-filters" role="group" aria-label="Tipo di legame">
          <button class="link-filter-btn active" data-link-filter="all" type="button">Tutti i legami</button>
          <button class="link-filter-btn" data-link-filter="frattura" type="button"><span class="lf-dot frattura"></span>Fratture</button>
          <button class="link-filter-btn" data-link-filter="apertura" type="button"><span class="lf-dot apertura"></span>Aperture</button>
          <button class="link-filter-btn" data-link-filter="giudiziario" type="button"><span class="lf-dot giudiziario"></span>Tribunali / OPG</button>
        </div>

        <div class="sphere-filters" role="group" aria-label="Filtri periodo">
          <button class="btn sphere-filter-btn active" data-mode="connected" type="button">Connessi</button>
          <button class="btn sphere-filter-btn" data-mode="all" type="button">Tutte le norme</button>
          <button class="btn sphere-filter-btn" data-mode="1973" type="button">1973</button>
          <button class="btn sphere-filter-btn" data-mode="1974" type="button">1974</button>
          <label class="sphere-toggle">
            <input type="checkbox" id="sphere-struct-toggle" />
            <span>Stessa struttura</span>
          </label>
        </div>
      </div>

      <div class="sphere-layout">
        <div class="sphere-stage-wrap">
          <div class="sphere-stage" id="sphere-stage">
            <canvas id="pz-sphere-canvas" class="sphere-canvas"></canvas>

            <span class="holo-corner tl" aria-hidden="true"></span>
            <span class="holo-corner tr" aria-hidden="true"></span>
            <span class="holo-corner bl" aria-hidden="true"></span>
            <span class="holo-corner br" aria-hidden="true"></span>

            <div class="sphere-telemetry">
              <span class="tele-tag">PZ // HOLO-SPHERE v2.6</span>
              <span class="tele-counts" id="sphere-telemetry-counts">--</span>
            </div>

            <div class="sphere-hud">
              <button class="btn btn-xs" id="sphere-labels-btn" type="button">Tag: Smart</button>
              <button class="btn btn-xs" id="sphere-pause-btn" type="button">Pausa</button>
              <button class="btn btn-xs" id="sphere-zoom-in" type="button">+</button>
              <button class="btn btn-xs" id="sphere-zoom-out" type="button">-</button>
              <button class="btn btn-xs" id="sphere-reset" type="button">Vista globale</button>
              <button class="btn btn-xs" id="sphere-fullscreen" type="button">&#x26F6; Schermo intero</button>
            </div>

            <div class="sphere-labels-layer" id="sphere-labels-layer"></div>
            <div class="sphere-map-view hidden" id="sphere-map-view"></div>
            <div class="sphere-conn-bar" id="sphere-conn-bar"></div>
          </div>

          <div class="sphere-legend">
            <div class="legend-item">${flowerSvg("garofano", 18)} <span><strong>Garofano:</strong> Morti in istituto</span></div>
            <div class="legend-item">${flowerSvg("tulipano", 18)} <span><strong>Tulipano:</strong> Contenuti</span></div>
            <div class="legend-item">${flowerSvg("papavero", 18)} <span><strong>Papavero:</strong> Torturati</span></div>
            <div class="legend-item">${flowerSvg("giallo", 18)} <span><strong>Loto:</strong> Aperture</span></div>
            <div class="legend-item">${flowerSvg("giglio", 18)} <span><strong>Giglio:</strong> Internati</span></div>
            <div class="legend-item"><span class="lf-dot frattura"></span> <span><strong>Rosso:</strong> Frattura</span></div>
            <div class="legend-item"><span class="lf-dot apertura"></span> <span><strong>Giallo:</strong> Apertura</span></div>
            <div class="legend-item"><span class="lf-dot giudiziario"></span> <span><strong>Viola:</strong> OPG / Trib.</span></div>
          </div>
        </div>

        <aside class="sphere-panel" id="sphere-panel"></aside>
      </div>
    </section>
  `;

  const shell = container.querySelector("#sphere-shell");
  const stageEl = container.querySelector("#sphere-stage");
  const canvas = container.querySelector("#pz-sphere-canvas");
  const labelsLayerEl = container.querySelector("#sphere-labels-layer");

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (err) {
    stageEl.innerHTML = `<div style="padding:28px;color:#fafaf9;font-family:sans-serif;">WebGL non disponibile su questo browser (${escapeHtml(String(err))}).</div>`;
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 70);
  const sharedGeos = buildSharedGeometries();
  const staticDisposables = [];
  const haloTex = createGlowHaloTexture();
  staticDisposables.push(haloTex);

  const env = buildHolodeckEnvironment(scene, haloTex, staticDisposables);
  const dynamicGroup = new THREE.Group();
  scene.add(dynamicGroup);

  sceneState = {
    root: container,
    shell,
    stageEl,
    canvas,
    labelsLayerEl,
    archiveData,
    renderer,
    scene,
    camera,
    sharedGeos,
    haloTex,
    staticDisposables,
    dynamicGroup,
    dynamicDisposables: [],
    outerShellMesh: env.outerShellMesh,
    coreMesh: env.coreMesh,
    coreCage: env.coreCage,
    coreCageMat: env.coreCageMat,
    coreHaloMat: env.coreHaloMat,
    gimbalRing1: env.gimbalRing1,
    gimbalRing2: env.gimbalRing2,
    gimbalRing3: env.gimbalRing3,
    pollenPoints: env.pollenPoints,
    filterMode: "connected",
    linkFilter: "all",
    showStructureLinks: false,
    labelMode: "smart",
    viewMode: "3d",
    graph: null,
    nodeVisuals: new Map(),
    edgeVisuals: [],
    edgeVisualByCaseUid: new Map(),
    hitMeshes: [],
    labelEls: new Map(),
    selectedUid: null,
    hoveredUid: null,
    theta: 0.45,
    phi: 1.26,
    vTheta: 0,
    vPhi: 0,
    targetTheta: 0.45,
    targetPhi: 1.26,
    focusAnim: 0,
    camRadius: 11.2,
    targetCamRadius: 11.2,
    curLookAt: new THREE.Vector3(0, 0, 0),
    targetLookAt: new THREE.Vector3(0, 0, 0),
    autoRotate: true,
    dragging: false,
    movedDist: 0,
    lastX: 0,
    lastY: 0,
    raycaster: new THREE.Raycaster(),
    pointerNdc: new THREE.Vector2(),
    rafId: null,
    resizeObs: null,
    onFsChange: null,
  };

  function syncSize() {
    if (!sceneState) return;
    const rect = stageEl.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width));
    const h = Math.max(360, Math.round(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (sceneState.viewMode === "map") {
      requestAnimationFrame(updateMapSvgPaths);
    }
  }
  syncSize();
  sceneState.resizeObs = new ResizeObserver(syncSize);
  sceneState.resizeObs.observe(stageEl);

  function rebuildGraph() {
    if (!sceneState) return;
    sceneState.graph = computeGraphData(
      archiveData,
      sceneState.filterMode,
      sceneState.showStructureLinks,
      sceneState.linkFilter
    );
    if (sceneState.selectedUid && !sceneState.graph.nodeById.has(sceneState.selectedUid)) {
      sceneState.selectedUid = null;
      sceneState.targetCamRadius = 11.2;
      sceneState.targetLookAt.set(0, 0, 0);
    }
    populateSceneFromGraph();
    renderInspectionPanel();
  }

  rebuildGraph();

  function pickHit(clientX, clientY) {
    if (!sceneState || !sceneState.hitMeshes.length) return null;
    const rect = canvas.getBoundingClientRect();
    sceneState.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    sceneState.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    sceneState.raycaster.setFromCamera(sceneState.pointerNdc, camera);
    const hits = sceneState.raycaster.intersectObjects(sceneState.hitMeshes, false);
    return hits.length ? hits[0].object.userData.uid : null;
  }

  canvas.addEventListener("pointerdown", (ev) => {
    if (!sceneState || sceneState.viewMode === "map") return;
    canvas.setPointerCapture(ev.pointerId);
    sceneState.dragging = true;
    sceneState.focusAnim = 0;
    sceneState.movedDist = 0;
    sceneState.lastX = ev.clientX;
    sceneState.lastY = ev.clientY;
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!sceneState || sceneState.viewMode === "map") return;
    if (sceneState.dragging) {
      const dx = ev.clientX - sceneState.lastX;
      const dy = ev.clientY - sceneState.lastY;
      sceneState.movedDist += Math.hypot(dx, dy);
      sceneState.theta -= dx * 0.0072;
      sceneState.phi = Math.max(0.22, Math.min(Math.PI - 0.22, sceneState.phi - dy * 0.0072));
      sceneState.vTheta = -dx * 0.0024;
      sceneState.vPhi = -dy * 0.0024;
      sceneState.lastX = ev.clientX;
      sceneState.lastY = ev.clientY;
      return;
    }
    const uid = pickHit(ev.clientX, ev.clientY);
    if (uid !== sceneState.hoveredUid) {
      sceneState.hoveredUid = uid;
      applySelectionVisuals();
    }
    canvas.style.cursor = uid ? "pointer" : "grab";
  });

  canvas.addEventListener("pointerleave", () => {
    if (!sceneState) return;
    if (sceneState.hoveredUid) {
      sceneState.hoveredUid = null;
      applySelectionVisuals();
    }
  });

  canvas.addEventListener("pointerup", (ev) => {
    if (!sceneState || sceneState.viewMode === "map") return;
    sceneState.dragging = false;
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch (_) {}
    if (sceneState.movedDist < 6) {
      const uid = pickHit(ev.clientX, ev.clientY);
      if (uid) {
        focusNode(uid);
      } else if (sceneState.selectedUid) {
        clearSelection();
      }
    }
  });

  canvas.addEventListener(
    "wheel",
    (ev) => {
      if (!sceneState || sceneState.viewMode === "map") return;
      ev.preventDefault();
      const nextR = Math.max(5.5, Math.min(15.5, sceneState.targetCamRadius + (ev.deltaY > 0 ? 0.55 : -0.55)));
      sceneState.targetCamRadius = nextR;
      sceneState.camRadius = nextR;
    },
    { passive: false }
  );

  container.querySelectorAll(".mode-switch-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setViewMode(btn.getAttribute("data-view"));
    });
  });

  container.querySelectorAll(".link-filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!sceneState) return;
      container.querySelectorAll(".link-filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      sceneState.linkFilter = btn.getAttribute("data-link-filter");
      rebuildGraph();
    });
  });

  container.querySelectorAll(".sphere-filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!sceneState) return;
      container.querySelectorAll(".sphere-filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      sceneState.filterMode = btn.getAttribute("data-mode");
      rebuildGraph();
    });
  });

  container.querySelector("#sphere-struct-toggle").addEventListener("change", (ev) => {
    if (!sceneState) return;
    sceneState.showStructureLinks = Boolean(ev.target.checked);
    rebuildGraph();
  });

  const labelsBtn = container.querySelector("#sphere-labels-btn");
  const labelModes = [
    { id: "smart", text: "Tag: Smart" },
    { id: "all", text: "Tag: Tutte" },
    { id: "off", text: "Tag: Off" },
  ];
  labelsBtn.addEventListener("click", () => {
    if (!sceneState) return;
    const idx = labelModes.findIndex((m) => m.id === sceneState.labelMode);
    const next = labelModes[(idx + 1) % labelModes.length];
    sceneState.labelMode = next.id;
    labelsBtn.textContent = next.text;
  });

  const pauseBtn = container.querySelector("#sphere-pause-btn");
  pauseBtn.addEventListener("click", () => {
    if (!sceneState) return;
    sceneState.autoRotate = !sceneState.autoRotate;
    pauseBtn.textContent = sceneState.autoRotate ? "Pausa" : "Ruota";
  });

  container.querySelector("#sphere-zoom-in").addEventListener("click", () => {
    if (sceneState) sceneState.targetCamRadius = Math.max(5.5, sceneState.targetCamRadius - 1.1);
  });

  container.querySelector("#sphere-zoom-out").addEventListener("click", () => {
    if (sceneState) sceneState.targetCamRadius = Math.min(15.5, sceneState.targetCamRadius + 1.1);
  });

  container.querySelector("#sphere-reset").addEventListener("click", () => {
    if (!sceneState) return;
    sceneState.selectedUid = null;
    sceneState.targetCamRadius = 11.2;
    sceneState.targetLookAt.set(0, 0, 0);
    sceneState.targetTheta = 0.45;
    sceneState.targetPhi = 1.26;
    sceneState.focusAnim = 0.9;
    applySelectionVisuals();
    renderConnectionBar();
    renderInspectionPanel();
  });

  const fsBtn = container.querySelector("#sphere-fullscreen");
  const syncFsUi = () => {
    const active = shell.classList.contains("is-fullscreen");
    fsBtn.textContent = active ? "Chiudi schermo intero" : "\u26F6 Schermo intero";
    setTimeout(syncSize, 60);
  };
  fsBtn.addEventListener("click", async () => {
    const entering = !shell.classList.contains("is-fullscreen");
    shell.classList.toggle("is-fullscreen", entering);
    syncFsUi();
    try {
      if (entering && shell.requestFullscreen && !document.fullscreenElement) {
        await shell.requestFullscreen();
      } else if (!entering && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch (_) {}
  });
  sceneState.onFsChange = () => {
    if (!document.fullscreenElement && shell.classList.contains("is-fullscreen")) {
      shell.classList.remove("is-fullscreen");
      syncFsUi();
    }
  };
  document.addEventListener("fullscreenchange", sceneState.onFsChange);

  sceneState.rafId = requestAnimationFrame(animate);
};

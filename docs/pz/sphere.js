/* Sfera Olografica Botanica 3D WebGL (Three.js) · Normativa <-> Realta per pz (v24) */
import * as THREE from "./three.module.min.js";

const FLOWER_SPECIES = {
  giallo: {
    id: "giallo",
    label: "Loto / Fiore d'Apertura",
    desc: "Aperture, dimissioni e liberazione",
    petalColor: "#efff00",
    strokeColor: "#ca8a04",
    coreColor: "#292524",
    dotColor: "#fef9c3",
    innerHex: 0xca8a04,
    rimHex: 0xefff00,
    glowHex: 0xfef9c3,
  },
  anemone: {
    id: "anemone",
    label: "Anemone di Cristallo",
    desc: "Manicomi Giudiziari, OPG e REMS",
    petalColor: "#c084fc",
    strokeColor: "#7e22ce",
    coreColor: "#2e1065",
    dotColor: "#efff00",
    innerHex: 0x7e22ce,
    rimHex: 0xd8b4fe,
    glowHex: 0xf5d0fe,
  },
  giglio: {
    id: "giglio",
    label: "Giglio di Ghiaccio",
    desc: "Minori, reparti speciali e ricoveri coatti",
    petalColor: "#7dd3fc",
    strokeColor: "#0284c7",
    coreColor: "#0c4a6e",
    dotColor: "#e0f2fe",
    innerHex: 0x0284c7,
    rimHex: 0x38bdf8,
    glowHex: 0xe0f2fe,
  },
  papavero: {
    id: "papavero",
    label: "Papavero di Vetro",
    desc: "Manicomi civili e internamenti ordinari",
    petalColor: "#fb7185",
    strokeColor: "#be123c",
    coreColor: "#3b0712",
    dotColor: "#efff00",
    innerHex: 0xbe123c,
    rimHex: 0xff2e63,
    glowHex: 0xffb3c6,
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

  let s = raw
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
  const st = String(c.structure_type || "");
  const text = `${c.name || ""} ${c.summary || ""}`;
  if (/comunitaria/i.test(st) || /Marco Cavallo|CLU|dimessi|Fattoria di Vigheffio|Coleman|Rosetta Lojacono|Terza Unità|Adriano Pallotta/i.test(text)) {
    return FLOWER_SPECIES.giallo;
  }
  if (/Giudiziario|\bOPG\b|\bREMS\b/i.test(st)) {
    return FLOWER_SPECIES.anemone;
  }
  if (/Procedimento|Clinica/i.test(st) || /bambini|Sante De Sanctis|Villa Azzurra/i.test(text)) {
    return FLOWER_SPECIES.giglio;
  }
  return FLOWER_SPECIES.papavero;
}

function flowerSvg(speciesId, size = 24) {
  const sp = FLOWER_SPECIES[speciesId] || FLOWER_SPECIES.papavero;
  const cx = 16;
  const cy = 16;
  let petals = "";
  if (sp.id === "giallo") {
    for (let i = 0; i < 10; i++) {
      const deg = i * 36;
      petals += `<ellipse cx="16" cy="6.2" rx="2.3" ry="6.2" fill="${sp.petalColor}" stroke="${sp.strokeColor}" stroke-width="0.6" transform="rotate(${deg} ${cx} ${cy})" />`;
    }
  } else if (sp.id === "anemone") {
    for (let i = 0; i < 6; i++) {
      const deg = i * 60;
      petals += `<path d="M16,16 C12.5,11 12.8,5.2 16,3.2 C19.2,5.2 19.5,11 16,16 Z" fill="${sp.petalColor}" stroke="${sp.strokeColor}" stroke-width="0.8" transform="rotate(${deg} ${cx} ${cy})" />`;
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

/* ---------- GLSL Shaders: Futuristic Iridescent Holographic Glass & Energy Conduits ---------- */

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

    // Moving holographic scanlines across world height
    float scan = 0.5 + 0.5 * sin(vWorldPos.y * 34.0 - uTime * 3.2);
    float scanBoost = smoothstep(0.65, 1.0, scan) * 0.22;

    // Botanical glowing veins along petal length
    float veinMask = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159);
    float veins = pow(clamp(0.5 + 0.5 * sin(vUv.x * 28.0), 0.0, 1.0), 3.6) * veinMask;

    // Chromatic holographic rim iridescence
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
    // TubeGeometry uv.x runs 0.0 (Law Core) -> 1.0 (Flower)
    float u = clamp(vUv.x, 0.0, 1.0);
    vec3 col = u < 0.5
      ? mix(uStartColor, uMidColor, u * 2.0)
      : mix(uMidColor, uEndColor, (u - 0.5) * 2.0);

    // Directional flowing plasma pulse from Law -> Flower
    float flow = sin((u * 3.0 - uTime * 1.15 + uPhase) * 6.28318);
    float pulse = pow(clamp(0.5 + 0.5 * flow, 0.0, 1.0), 5.0);
    float core = 1.0 - abs(vUv.y - 0.5) * 2.0;
    core = pow(clamp(core, 0.0, 1.0), 0.75);

    vec3 outCol = col * (0.65 + 0.65 * uActive + pulse * (0.85 + 1.1 * uActive));
    outCol += vec3(1.0) * pulse * (0.38 * uActive);
    float alpha = clamp((0.36 + 0.58 * uActive + pulse * 0.36) * uOpacity * (0.55 + 0.45 * core), 0.0, 0.98);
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
    gl_FragColor = vec4(uColor * (0.55 + rim * 1.3), rim * 0.24);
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
      uActive: { value: 0.45 },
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

/* ---------- 3D Parametric Sculpted Botanical Geometries (~1.85x dramatic scale) ---------- */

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

function buildSharedGeometries() {
  const S = 1.85;
  const geos = {
    poppyPetal: buildCuppedPetalGeo(0.24 * S, 0.30 * S, 0.06 * S, 0.16 * S, 0.35),
    anemonePetalOuter: buildCuppedPetalGeo(0.14 * S, 0.32 * S, 0.04 * S, 0.14 * S, 1.15),
    anemonePetalInner: buildCuppedPetalGeo(0.11 * S, 0.24 * S, 0.035 * S, 0.09 * S, 1.25),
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
    hitSphere: new THREE.SphereGeometry(0.58, 12, 12),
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
  haloSprite.scale.set(1.38, 1.38, 1);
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

  if (species.id === "giallo") {
    addWhorl(6, geos.lotusInner, 0.28, 0, 0.036);
    addWhorl(6, geos.lotusMid, 0.62, Math.PI / 6, 0.026);
    addWhorl(6, geos.lotusOuter, 0.98, 0.12, 0.015);
  } else if (species.id === "anemone") {
    addWhorl(6, geos.anemonePetalInner, 0.44, 0, 0.036);
    addWhorl(6, geos.anemonePetalOuter, 0.88, Math.PI / 6, 0.018);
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

/* ---------- Clustered Orbital Constellation Graph Layout ---------- */

function computeGraphData(archiveData, filterMode, showStructureLinks) {
  const allCases = Array.isArray(archiveData.cases) ? archiveData.cases : [];
  const allLaws = Array.isArray(archiveData.legal_milestones) ? archiveData.legal_milestones : [];

  let cases = allCases.slice();
  if (filterMode === "1973") cases = cases.filter((c) => Number(c.year) === 1973);
  else if (filterMode === "1974") cases = cases.filter((c) => Number(c.year) === 1974);

  const casesByLawId = new Map();
  cases.forEach((c) => {
    const lid = c.legal_milestone_id;
    if (!lid) return;
    if (!casesByLawId.has(lid)) casesByLawId.set(lid, []);
    casesByLawId.get(lid).push(c);
  });

  let laws = allLaws.slice();
  if (filterMode === "connected") {
    laws = laws.filter((m) => casesByLawId.has(m.id));
  } else if (filterMode === "1973") {
    laws = laws.filter((m) => Number(m.year) === 1973 || casesByLawId.has(m.id));
  } else if (filterMode === "1974") {
    laws = laws.filter((m) => Number(m.year) === 1974 || casesByLawId.has(m.id));
  }

  const connectedLaws = laws.filter((m) => (casesByLawId.get(m.id) || []).length > 0);
  const unconnectedLaws = laws.filter((m) => (casesByLawId.get(m.id) || []).length === 0);

  // Sort by connected bouquet size desc and interleave so top 2 biggest sit opposite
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

  // Place connected Law Cores on an equatorial staggered dual-tier ring (R_LAW = 2.05)
  const R_LAW = 2.05;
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
    };
    nodes.push(node);
    nodeById.set(node.uid, node);
    orderedLawUids.push(node.uid);

    // Arrange this Law's connected Flowers in a bright Orbital Bouquet Halo around `u`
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
        cPos = placeAroundLaw(slot * 0.9, 0.16, 3.85);
      } else if (K <= 6) {
        const cone = K <= 3 ? 0.30 : 0.44;
        const ang = (idx * Math.PI * 2) / K + slot * 0.45;
        cPos = placeAroundLaw(ang, cone, 3.85);
      } else {
        // Inner 4-flower halo + outer ring for remaining cases
        if (idx < 4) {
          const ang = (idx * Math.PI * 2) / 4 + 0.3;
          cPos = placeAroundLaw(ang, 0.33, 3.68);
        } else {
          const outCount = K - 4;
          const outIdx = idx - 4;
          const ang = (outIdx * Math.PI * 2) / outCount + Math.PI / outCount;
          cPos = placeAroundLaw(ang, 0.62, 4.18);
        }
      }

      const species = classifyFlower(c);
      const caseNode = {
        uid: `case:${c.id}`,
        kind: "case",
        id: c.id,
        label: shortCaseTitle(c),
        shortTitle: shortCaseTitle(c),
        title: c.name || c.id,
        year: c.year,
        species,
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

  // Unconnected laws go cleanly onto upper/lower polar rings when "all" is active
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
      };
      nodes.push(node);
      nodeById.set(node.uid, node);
    });
  }

  // Fallback for any case without a matching legal milestone in the current filter
  const orphans = cases.filter((c) => !nodeById.has(`case:${c.id}`));
  orphans.forEach((c, idx) => {
    const ang = (idx * Math.PI * 2) / Math.max(1, orphans.length);
    const pos = new THREE.Vector3(Math.cos(ang) * 3.8, ((idx % 3) - 1) * 0.9, Math.sin(ang) * 3.8);
    const species = classifyFlower(c);
    const caseNode = {
      uid: `case:${c.id}`,
      kind: "case",
      id: c.id,
      label: shortCaseTitle(c),
      shortTitle: shortCaseTitle(c),
      title: c.name || c.id,
      year: c.year,
      species,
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
      const edge = { kind: "law-link", from: lUid, to: cUid };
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
  sceneState.beamBadgeEl = null;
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

  // Build Law Cores & Giant Translucent Holographic Flowers + HUD DOM Label Pool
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

    // Pooled 2D holographic callout button in overlay layer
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
      tag.innerHTML = `<span class="holo-dot flower"></span><span class="holo-text"><strong>${escapeHtml(
        String(node.year || "")
      )}</strong> · ${escapeHtml(node.shortTitle)}</span>`;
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

  // Pooled mid-beam relationship badge shown when a connection is focused
  const beamBadge = document.createElement("button");
  beamBadge.type = "button";
  beamBadge.className = "holo-beam-badge is-hidden";
  beamBadge.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const targetLaw = beamBadge.dataset.lawUid;
    if (targetLaw) focusNode(targetLaw);
  });
  labelsLayerEl.appendChild(beamBadge);
  sceneState.beamBadgeEl = beamBadge;

  // Build Volumetric 3D Energy Conduit Tubes + Traveling Plasma Comets
  graph.edges.forEach((e, idx) => {
    const a = graph.nodeById.get(e.from);
    const b = graph.nodeById.get(e.to);
    if (!a || !b) return;

    const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5);
    mid.multiplyScalar(e.kind === "law-link" ? 1.16 : 1.09);
    const curve = new THREE.QuadraticBezierCurve3(a.pos.clone(), mid, b.pos.clone());
    const isStruct = e.kind === "structure-link";
    const radius = isStruct ? 0.011 : 0.024;
    const tubeGeo = register(new THREE.TubeGeometry(curve, 28, radius, 6, false));

    const endColor = isStruct ? 0xfb7185 : b.species ? b.species.rimHex : 0xefff00;
    const beamMat = register(
      createBeamMaterial(isStruct ? 0xfb7185 : 0x00f0ff, isStruct ? 0xfda4af : 0xefff00, endColor, idx * 0.21)
    );
    const tubeMesh = new THREE.Mesh(tubeGeo, beamMat);
    dynamicGroup.add(tubeMesh);

    let spark = null;
    let sparkMat = null;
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
      spark.scale.set(0.26, 0.26, 1);
      spark.visible = false;
      dynamicGroup.add(spark);
    }

    const evObj = { edge: e, curve, beamMat, tubeMesh, spark, sparkMat };
    sceneState.edgeVisuals.push(evObj);
    if (!isStruct) sceneState.edgeVisualByCaseUid.set(e.to, evObj);
  });

  // Update top-left HUD telemetry counter
  const telemetry = sceneState.root.querySelector("#sphere-telemetry-counts");
  if (telemetry) {
    telemetry.textContent = `${graph.lawCount} NORME · ${graph.caseCount} FIORI · ${graph.linkCount} LINK`;
  }

  applySelectionVisuals();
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
  const { selectedUid, hoveredUid, graph, nodeVisuals, edgeVisuals } = sceneState;
  const activeUid = selectedUid && graph.nodeById.has(selectedUid) ? selectedUid : hoveredUid;
  const hasActive = Boolean(activeUid && graph.nodeById.has(activeUid));
  const connected = getConnectedSet(activeUid, graph.edges);

  nodeVisuals.forEach((vis, uid) => {
    const isSel = uid === selectedUid;
    const isHov = uid === hoveredUid;
    const isConn = hasActive && connected.has(uid);

    const targetScale = isSel ? 1.48 : isHov ? 1.28 : isConn ? 1.22 : hasActive ? 0.86 : 1.0;
    const opacity = !hasActive ? 0.92 : isSel || isHov || isConn ? 1.0 : 0.25;
    const highlight = isSel ? 1.0 : isHov || isConn ? 0.62 : 0.0;

    vis.targetScale = targetScale;
    vis.glassMats.forEach((gm) => {
      gm.uniforms.uOpacity.value = opacity;
      gm.uniforms.uHighlight.value = highlight;
    });
    vis.coreMats.forEach((cm) => {
      cm.opacity = Math.min(0.98, 0.92 * opacity + highlight * 0.15);
    });
    if (vis.wireMat) vis.wireMat.opacity = (vis.node.kind === "law" ? 0.85 : 0.2) * opacity + highlight * 0.22;
    if (vis.ringMat) vis.ringMat.opacity = 0.65 * opacity + highlight * 0.3;
    if (vis.ring2Mat) vis.ring2Mat.opacity = 0.34 * opacity + highlight * 0.3;
    if (vis.haloMat) {
      vis.haloMat.opacity = !hasActive ? 0.56 : isSel ? 0.92 : isConn || isHov ? 0.78 : 0.12;
    }
  });

  edgeVisuals.forEach((ev) => {
    const isHit = hasActive && (ev.edge.from === activeUid || ev.edge.to === activeUid);
    const isStruct = ev.edge.kind === "structure-link";
    if (!hasActive) {
      ev.beamMat.uniforms.uActive.value = isStruct ? 0.25 : 0.45;
      ev.beamMat.uniforms.uOpacity.value = isStruct ? 0.45 : 0.62;
    } else if (isHit) {
      ev.beamMat.uniforms.uActive.value = 1.0;
      ev.beamMat.uniforms.uOpacity.value = 1.0;
    } else {
      ev.beamMat.uniforms.uActive.value = 0.05;
      ev.beamMat.uniforms.uOpacity.value = 0.10;
    }
    if (ev.spark) {
      ev.spark.visible = !isStruct && (!hasActive || isHit);
      if (ev.sparkMat) ev.sparkMat.opacity = isHit ? 0.95 : hasActive ? 0.0 : 0.48;
    }
  });
}

function focusNode(uid) {
  if (!sceneState || !sceneState.graph) return;
  const node = sceneState.graph.nodeById.get(uid);
  if (!node) return;
  sceneState.selectedUid = uid;

  // Cinematic fly-in: if flower has a linked law, frame weighted midpoint so both + beam shine together
  const aimPos = node.pos.clone();
  if (node.kind === "case" && node.lawUid && sceneState.graph.nodeById.has(node.lawUid)) {
    const lawNode = sceneState.graph.nodeById.get(node.lawUid);
    aimPos.multiplyScalar(0.58).addScaledVector(lawNode.pos, 0.42);
    sceneState.targetCamRadius = 8.2;
  } else {
    sceneState.targetCamRadius = 8.8;
  }

  sceneState.targetLookAt.copy(aimPos).multiplyScalar(0.38);
  const r = aimPos.length() || 1;
  sceneState.targetPhi = Math.acos(Math.max(-0.92, Math.min(0.92, aimPos.y / r)));
  sceneState.targetTheta = Math.atan2(aimPos.x, aimPos.z);
  sceneState.focusAnim = 1.0;
  sceneState.vTheta = 0;
  sceneState.vPhi = 0;

  applySelectionVisuals();
  renderConnectionBar();
  renderInspectionPanel();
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
    const next = list[(idx + delta + list.length) % list.length];
    focusNode(next);
    return;
  }

  const list = graph.orderedCaseUids;
  if (!list.length) return;
  const idx = list.indexOf(sel.uid);
  const next = list[(idx + delta + list.length) % list.length];
  focusNode(next);
}

function renderConnectionBar() {
  if (!sceneState) return;
  const bar = sceneState.root.querySelector("#sphere-conn-bar");
  if (!bar) return;
  const { graph, selectedUid } = sceneState;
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
        <span class="conn-prompt">SELEZIONA UNA NORMA PER ACCENDERE I SUOI FIORI:</span>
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
    bar.innerHTML = `
      <div class="conn-active">
        <button class="conn-nav-btn" id="conn-prev" type="button" title="Norma precedente">&#x25C0;</button>
        <div class="conn-flow">
          <span class="conn-pill law">${lawSealSvg(16)} <span>${escapeHtml(node.label)}</span></span>
          <span class="conn-beam-arrow">&#x2501;&#x2501;&#x26A1;&#x2501;&#x2501;&#x25B6;</span>
          <span class="conn-pill count">${node.caseCount} ${node.caseCount === 1 ? "fiore collegato" : "fiori collegati"}</span>
          ${
            firstFlower
              ? `<button class="conn-explore-btn" id="conn-first-flower" type="button">Esplora i fiori &rarr;</button>`
              : ""
          }
        </div>
        <div class="conn-right-btns">
          <button class="conn-nav-btn" id="conn-clear" type="button" title="Torna alla vista globale">Globale</button>
          <button class="conn-nav-btn" id="conn-next" type="button" title="Norma successiva">&#x25B6;</button>
        </div>
      </div>
    `;
    bar.querySelector("#conn-prev").addEventListener("click", () => stepNavigation(-1));
    bar.querySelector("#conn-next").addEventListener("click", () => stepNavigation(1));
    bar.querySelector("#conn-clear").addEventListener("click", clearSelection);
    const ff = bar.querySelector("#conn-first-flower");
    if (ff && firstFlower) ff.addEventListener("click", () => focusNode(firstFlower));
    return;
  }

  const lawNode = node.lawUid ? graph.nodeById.get(node.lawUid) : null;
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
        <span class="conn-beam-arrow">&#x2501;&#x2501;&#x26A1;&#x2501;&#x2501;&#x25B6;</span>
        <span class="conn-pill flower" style="--sp-color:${escapeHtml(node.species.petalColor)}">${flowerSvg(
    node.species.id,
    16
  )} <span>${escapeHtml(String(node.year || ""))} · ${escapeHtml(node.shortTitle)}</span></span>
      </div>
      <div class="conn-right-btns">
        <button class="conn-nav-btn" id="conn-clear" type="button" title="Torna alla vista globale">Globale</button>
        <button class="conn-nav-btn" id="conn-next" type="button" title="Fiore successivo">&#x25B6;</button>
      </div>
    </div>
  `;
  bar.querySelector("#conn-prev").addEventListener("click", () => stepNavigation(-1));
  bar.querySelector("#conn-next").addEventListener("click", () => stepNavigation(1));
  bar.querySelector("#conn-clear").addEventListener("click", clearSelection);
  const jl = bar.querySelector("#conn-jump-law");
  if (jl && lawNode) jl.addEventListener("click", () => focusNode(lawNode.uid));
}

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
        <div class="sphere-badge-row">${lawSealSvg(22)} <span>Mappa Olografica Normativa &harr; Realtà</span></div>
        <h3>Costellazioni Legge &rarr; Fiore</h3>
        <p>Ogni <strong>cristallo ciano interno</strong> genera la sua costellazione di <strong>fiori di vetro traslucidi</strong> collegati da fasci di energia. Tocca una norma o un fiore per leggere la frattura tra legge scritta e vita reale.</p>
      </div>
      <div class="sphere-panel-stats">
        <div><strong>${graph.lawCount}</strong><span>Norme</span></div>
        <div><strong>${graph.caseCount}</strong><span>Fiori 3D</span></div>
        <div><strong>${graph.linkCount}</strong><span>Fasci attivi</span></div>
      </div>
      <div class="sphere-quick-block">
        <div class="sphere-sublabel">Costellazioni pronte da esplorare:</div>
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
          <span class="conn-banner-arrow">&darr; genera il legame con &darr;</span>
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
          <div class="fracture-label">La Realtà dei corpi</div>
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
              <span><strong>${escapeHtml(String(cn.year || ""))}</strong> · ${escapeHtml(cn.title)}</span>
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
      <div class="sphere-sublabel">Fiori nella costellazione di questa norma (${connectedCases.length}):</div>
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

/* ---------- 60fps 2D Projected Holographic Labels + AABB Collision Avoidance ---------- */

const _projVec = new THREE.Vector3();
const _midVec = new THREE.Vector3();

function updateProjectedLabels() {
  if (!sceneState || !sceneState.graph || !sceneState.labelEls) return;
  const {
    stageEl,
    camera,
    graph,
    labelEls,
    beamBadgeEl,
    edgeVisualByCaseUid,
    selectedUid,
    hoveredUid,
    labelMode,
  } = sceneState;

  const w = stageEl.clientWidth || 720;
  const h = stageEl.clientHeight || 620;
  const focusUid =
    selectedUid && graph.nodeById.has(selectedUid)
      ? selectedUid
      : hoveredUid && graph.nodeById.has(hoveredUid)
      ? hoveredUid
      : null;
  const connected = focusUid ? getConnectedSet(focusUid, graph.edges) : null;

  // Hide everything first, then selectively reveal resolved labels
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
        if (labelMode === "smart" && node.kind === "case" && !node.species) return;
      }

      // Project world coordinate (+ subtle vertical offset above flower/crystal)
      _projVec.copy(node.pos);
      if (node.kind === "law") _projVec.y -= 0.42;
      else _projVec.y += 0.40;
      const dist = _projVec.distanceTo(camPos);
      _projVec.project(camera);

      // Behind camera or clipped far off-plane
      if (_projVec.z > 1.0) return;

      // In overview mode, filter back-facing hemisphere nodes so labels stay clean on front face
      if (!focusUid && labelMode !== "all") {
        const dotFront = node.pos.dot(camPos);
        if (dotFront < -0.5) return;
      }

      const px = (_projVec.x * 0.5 + 0.5) * w;
      const py = (-_projVec.y * 0.5 + 0.5) * h;

      if (!focusUid && (px < 24 || px > w - 24 || py < 50 || py > h - 76)) return;

      const el = labelEls.get(node.uid);
      if (!el) return;

      const estW = Math.min(220, Math.max(108, el.textContent.length * 6.9 + 34));
      const estH = 26;
      const priority = isFocus ? 0 : isConn ? 1 : node.kind === "law" ? 2 : 3;

      candidates.push({
        node,
        el,
        px,
        py,
        dist,
        priority,
        isFocus,
        isConn,
        estW,
        estH,
      });
    });

    // Sort by semantic priority first, then closer to camera
    candidates.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.dist - b.dist;
    });

    const placedBoxes = [];
    let overviewCaseCount = 0;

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
      if (!focusUid && labelMode === "smart" && c.node.kind === "case") {
        if (overviewCaseCount >= 5) continue;
      }

      let x = Math.max(c.estW * 0.5 + 10, Math.min(w - c.estW * 0.5 - 10, c.px));
      let y = Math.max(54, Math.min(h - 76, c.py));

      let box = {
        left: x - c.estW * 0.5,
        right: x + c.estW * 0.5,
        top: y - c.estH * 0.5,
        bottom: y + c.estH * 0.5,
      };

      if (overlaps(box)) {
        // Try a single gentle upward or downward nudge before skipping
        const altYDown = Math.min(h - 76, y + 28);
        const boxDown = {
          left: box.left,
          right: box.right,
          top: altYDown - c.estH * 0.5,
          bottom: altYDown + c.estH * 0.5,
        };
        if (!overlaps(boxDown)) {
          y = altYDown;
          box = boxDown;
        } else {
          const altYUp = Math.max(54, y - 28);
          const boxUp = {
            left: box.left,
            right: box.right,
            top: altYUp - c.estH * 0.5,
            bottom: altYUp + c.estH * 0.5,
          };
          if (!overlaps(boxUp)) {
            y = altYUp;
            box = boxUp;
          } else if (!c.isFocus && !c.isConn) {
            continue;
          }
        }
      }

      placedBoxes.push(box);
      if (!focusUid && c.node.kind === "case") overviewCaseCount++;

      c.el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -50%)`;
      c.el.classList.remove("is-hidden");
      if (c.isFocus) c.el.classList.add("is-active");
      else if (c.isConn) c.el.classList.add("is-connected");
      if (!focusUid && c.dist > 11.4) c.el.classList.add("is-depth-dim");
    }
  }

  // Position glowing mid-beam relationship badge when focusing a Flower
  if (beamBadgeEl) {
    const focusNodeObj = focusUid ? graph.nodeById.get(focusUid) : null;
    if (focusNodeObj && focusNodeObj.kind === "case") {
      const ev = edgeVisualByCaseUid.get(focusNodeObj.uid);
      const lawNode = focusNodeObj.lawUid ? graph.nodeById.get(focusNodeObj.lawUid) : null;
      if (ev && lawNode) {
        ev.curve.getPoint(0.5, _midVec);
        _midVec.project(camera);
        if (_midVec.z <= 1.0) {
          const bx = Math.max(120, Math.min(w - 120, (_midVec.x * 0.5 + 0.5) * w));
          const by = Math.max(62, Math.min(h - 86, (-_midVec.y * 0.5 + 0.5) * h));
          const ctxNote = cleanTrim(focusNodeObj.raw.city || focusNodeObj.raw.structure_type || "Scarto reale", 24);
          beamBadgeEl.dataset.lawUid = lawNode.uid;
          beamBadgeEl.innerHTML = `<span class="beam-badge-top">&#x26A1; ${escapeHtml(
            lawNode.shortTitle
          )} &rarr; ${escapeHtml(focusNodeObj.shortTitle)}</span><span class="beam-badge-sub">${escapeHtml(
            ctxNote
          )}</span>`;
          beamBadgeEl.style.transform = `translate3d(${Math.round(bx)}px, ${Math.round(
            by
          )}px, 0) translate(-50%, -50%)`;
          beamBadgeEl.classList.remove("is-hidden");
        } else {
          beamBadgeEl.classList.add("is-hidden");
        }
      } else {
        beamBadgeEl.classList.add("is-hidden");
      }
    } else {
      beamBadgeEl.classList.add("is-hidden");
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
  } = sceneState;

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

  // Smooth cinematic zoom and lookAt easing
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
    const nxt = cur + (tgt - cur) * 0.14;
    vis.holder.scale.setScalar(nxt);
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

  // Central Glowing Reactor Core (0,0,0)
  const coreGeo = reg(new THREE.SphereGeometry(0.52, 24, 18));
  const coreMat = reg(createGlassMaterial(0x0284c7, 0x00f0ff, 0xe0f2fe, 0, 0.01));
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  scene.add(coreMesh);

  const cageGeo = reg(new THREE.IcosahedronGeometry(0.72, 1));
  const cageEdges = reg(new THREE.EdgesGeometry(cageGeo));
  const cageMat = reg(
    new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const coreCage = new THREE.LineSegments(cageEdges, cageMat);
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

  // Gimbal Ring 1: Equatorial Cyan Telemetry Ring + 72 radial tick marks
  const ring1Geo = reg(new THREE.TorusGeometry(4.65, 0.014, 8, 96));
  const ring1Mat = reg(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.32,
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
    const rIn = i % 6 === 0 ? 4.46 : 4.56;
    const rOut = 4.66;
    tickPts.push(new THREE.Vector3(Math.cos(a) * rIn, 0, Math.sin(a) * rIn));
    tickPts.push(new THREE.Vector3(Math.cos(a) * rOut, 0, Math.sin(a) * rOut));
  }
  const tickGeo = reg(new THREE.BufferGeometry().setFromPoints(tickPts));
  const tickMat = reg(
    new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  gimbalRing1.add(new THREE.LineSegments(tickGeo, tickMat));
  gimbalRing1.rotation.z = 0.08;
  scene.add(gimbalRing1);

  // Gimbal Ring 2: Tilted Electric Yellow Orbital Ring
  const ring2Geo = reg(new THREE.TorusGeometry(4.82, 0.010, 8, 96));
  const ring2Mat = reg(
    new THREE.MeshBasicMaterial({
      color: 0xefff00,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const gimbalRing2 = new THREE.Mesh(ring2Geo, ring2Mat);
  gimbalRing2.rotation.set(Math.PI * 0.34, 0.2, 0);
  scene.add(gimbalRing2);

  // Gimbal Ring 3: Meridian Ring
  const ring3Geo = reg(new THREE.TorusGeometry(3.25, 0.009, 8, 80));
  const ring3Mat = reg(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const gimbalRing3 = new THREE.Mesh(ring3Geo, ring3Mat);
  gimbalRing3.rotation.set(0.4, Math.PI * 0.42, 0);
  scene.add(gimbalRing3);

  // Holodeck Radar Floor beneath sphere (y = -4.55)
  const floorGroup = new THREE.Group();
  floorGroup.position.y = -4.55;
  [1.6, 2.8, 4.1, 5.4].forEach((rad, idx) => {
    const fGeo = reg(new THREE.RingGeometry(rad - 0.015, rad + 0.015, 72));
    const fMat = reg(
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.24 - idx * 0.035,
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
    rayPts.push(new THREE.Vector3(Math.cos(a) * 5.6, 0, Math.sin(a) * 5.6));
  }
  const rayGeo = reg(new THREE.BufferGeometry().setFromPoints(rayPts));
  const rayMat = reg(
    new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  floorGroup.add(new THREE.LineSegments(rayGeo, rayMat));
  scene.add(floorGroup);

  // Outer Containment Fresnel Rim + faint geodesic wireframe
  const shellGeo = reg(new THREE.SphereGeometry(4.55, 48, 32));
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
  const wireSphereGeo = reg(new THREE.IcosahedronGeometry(4.50, 2));
  const wireEdgesGeo = reg(new THREE.EdgesGeometry(wireSphereGeo));
  const wireMat = reg(
    new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.055,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  outerShellMesh.add(new THREE.LineSegments(wireEdgesGeo, wireMat));
  scene.add(outerShellMesh);

  // Two-layer Cosmic Bioluminescent Pollen & Starfield (460 particles)
  const pCount = 460;
  const pPos = new Float32Array(pCount * 3);
  const pCol = new Float32Array(pCount * 3);
  const cCyan = new THREE.Color(0x00f0ff);
  const cYellow = new THREE.Color(0xefff00);
  const cWhite = new THREE.Color(0xe0f2fe);

  for (let i = 0; i < pCount; i++) {
    const rad = i < 280 ? 1.8 + Math.random() * 3.4 : 6.0 + Math.random() * 5.0;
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
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const pollenPoints = new THREE.Points(pollenGeo, pollenMat);
  scene.add(pollenPoints);

  return { outerShellMesh, coreMesh, coreCage, gimbalRing1, gimbalRing2, gimbalRing3, pollenPoints };
}

/* ---------- Public Entrypoint ---------- */

window.renderPzSphere = function (container, archiveData) {
  window.destroyPzSphere();

  container.innerHTML = `
    <section class="sphere-shell" id="sphere-shell">
      <div class="sphere-toolbar">
        <div class="sphere-filters" role="group" aria-label="Filtri sfera">
          <button class="btn sphere-filter-btn active" data-mode="connected" type="button">Norma &harr; Realtà (connessi)</button>
          <button class="btn sphere-filter-btn" data-mode="all" type="button">Tutta la sfera (tutte le norme)</button>
          <button class="btn sphere-filter-btn" data-mode="1973" type="button">Solo 1973</button>
          <button class="btn sphere-filter-btn" data-mode="1974" type="button">Solo 1974</button>
        </div>
        <label class="sphere-toggle">
          <input type="checkbox" id="sphere-struct-toggle" />
          <span>Legami per struttura</span>
        </label>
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
              <span class="tele-tag">PZ // HOLO-SPHERE v2.4</span>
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
            <div class="sphere-conn-bar" id="sphere-conn-bar"></div>
          </div>

          <div class="sphere-legend">
            <div class="legend-item">${lawSealSvg(20)} <span><strong>Cristallo Ciano:</strong> Normativa</span></div>
            <div class="legend-item">${flowerSvg("papavero", 20)} <span><strong>Papavero:</strong> Manicomi civili</span></div>
            <div class="legend-item">${flowerSvg("anemone", 20)} <span><strong>Anemone:</strong> OPG / Giudiziari</span></div>
            <div class="legend-item">${flowerSvg("giallo", 20)} <span><strong>Loto:</strong> Aperture &amp; liberazione</span></div>
            <div class="legend-item">${flowerSvg("giglio", 20)} <span><strong>Giglio:</strong> Minori &amp; coatti</span></div>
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
    gimbalRing1: env.gimbalRing1,
    gimbalRing2: env.gimbalRing2,
    gimbalRing3: env.gimbalRing3,
    pollenPoints: env.pollenPoints,
    filterMode: "connected",
    showStructureLinks: false,
    labelMode: "smart",
    graph: null,
    nodeVisuals: new Map(),
    edgeVisuals: [],
    edgeVisualByCaseUid: new Map(),
    hitMeshes: [],
    labelEls: new Map(),
    beamBadgeEl: null,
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
    const h = Math.max(340, Math.round(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  syncSize();
  sceneState.resizeObs = new ResizeObserver(syncSize);
  sceneState.resizeObs.observe(stageEl);

  sceneState.graph = computeGraphData(archiveData, sceneState.filterMode, sceneState.showStructureLinks);
  populateSceneFromGraph();
  renderInspectionPanel();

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
    if (!sceneState) return;
    canvas.setPointerCapture(ev.pointerId);
    sceneState.dragging = true;
    sceneState.focusAnim = 0;
    sceneState.movedDist = 0;
    sceneState.lastX = ev.clientX;
    sceneState.lastY = ev.clientY;
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!sceneState) return;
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
    if (!sceneState) return;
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
      if (!sceneState) return;
      ev.preventDefault();
      const nextR = Math.max(5.5, Math.min(15.5, sceneState.targetCamRadius + (ev.deltaY > 0 ? 0.55 : -0.55)));
      sceneState.targetCamRadius = nextR;
      sceneState.camRadius = nextR;
    },
    { passive: false }
  );

  container.querySelectorAll(".sphere-filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!sceneState) return;
      container.querySelectorAll(".sphere-filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      sceneState.filterMode = btn.getAttribute("data-mode");
      sceneState.graph = computeGraphData(archiveData, sceneState.filterMode, sceneState.showStructureLinks);
      if (sceneState.selectedUid && !sceneState.graph.nodeById.has(sceneState.selectedUid)) {
        sceneState.selectedUid = null;
        sceneState.targetCamRadius = 11.2;
      }
      populateSceneFromGraph();
      renderInspectionPanel();
    });
  });

  container.querySelector("#sphere-struct-toggle").addEventListener("change", (ev) => {
    if (!sceneState) return;
    sceneState.showStructureLinks = Boolean(ev.target.checked);
    sceneState.graph = computeGraphData(archiveData, sceneState.filterMode, sceneState.showStructureLinks);
    populateSceneFromGraph();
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

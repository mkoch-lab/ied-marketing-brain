/* Sfera Botanica 3D WebGL (Three.js) · Normativa <-> Realta per pz */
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
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,2 25.9,6.1 30,16 25.9,25.9 16,30 6.1,25.9 2,16 6.1,6.1" fill="#2563eb" stroke="#93c5fd" stroke-width="1.5" /><circle cx="16" cy="16" r="6.2" fill="none" stroke="#dbeafe" stroke-width="1.3" /><circle cx="16" cy="16" r="2.2" fill="#eff6ff" /></svg>`;
}

/* ---------- GLSL Shaders: Translucent Botanical Crystal Glass ---------- */

const GLASS_VERT = `
  uniform float uTime;
  uniform float uPhase;
  uniform float uBreath;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float wave = sin(uTime * 1.45 + uPhase + uv.y * 2.4) * uBreath * uv.y;
    pos += normal * wave;
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GLASS_FRAG = `
  uniform vec3 uInnerColor;
  uniform vec3 uRimColor;
  uniform vec3 uGlowColor;
  uniform float uOpacity;
  uniform float uHighlight;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewDir);
    float ndv = abs(dot(N, V));
    float fresnel = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.05);

    // Botanical petal longitudinal veins fading toward tip and base
    float veinMask = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159);
    float veins = pow(clamp(0.5 + 0.5 * sin(vUv.x * 26.0), 0.0, 1.0), 4.0) * veinMask;

    vec3 baseCol = mix(uInnerColor, uRimColor, clamp(vUv.y * 0.78 + fresnel * 0.55, 0.0, 1.0));
    vec3 col = baseCol * (0.34 + 0.85 * fresnel) + uGlowColor * (fresnel * 0.65 + veins * 0.28);
    col += uGlowColor * (uHighlight * 0.45);

    float alpha = clamp((0.20 + 0.72 * fresnel + veins * 0.16 + 0.18 * vUv.y) * uOpacity, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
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
    float rim = pow(clamp(1.0 - ndv, 0.0, 1.0), 3.4);
    gl_FragColor = vec4(uColor * (0.45 + rim * 1.1), rim * 0.26);
  }
`;

function createGlassMaterial(innerHex, rimHex, glowHex, phase = 0, breath = 0.018) {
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
    vertexShader: GLASS_VERT,
    fragmentShader: GLASS_FRAG,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

/* ---------- 3D Parametric Sculpted Botanical Geometries ---------- */

function buildCuppedPetalGeo(width, length, cupDepth, arch, tipSharpness = 0.55) {
  const segU = 10;
  const segV = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = base at flower heart, 1 = petal tip
    // Petal silhouette width curve
    const widen = Math.pow(Math.sin(Math.min(1, v * 0.88 + 0.08) * Math.PI), 0.72);
    const taper = Math.pow(1 - Math.max(0, (v - 0.52) / 0.48), tipSharpness);
    const halfW = width * 0.5 * widen * (v > 0.52 ? taper : 1.0);

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0..1 across width
      const su = u * 2 - 1; // -1..+1
      const x = su * halfW;
      // Graceful outward curve + cupped concavity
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
  const geos = {
    poppyPetal: buildCuppedPetalGeo(0.24, 0.30, 0.06, 0.16, 0.35),
    anemonePetalOuter: buildCuppedPetalGeo(0.14, 0.32, 0.04, 0.14, 1.15),
    anemonePetalInner: buildCuppedPetalGeo(0.11, 0.24, 0.035, 0.09, 1.25),
    lotusInner: buildCuppedPetalGeo(0.12, 0.22, 0.045, 0.07, 0.85),
    lotusMid: buildCuppedPetalGeo(0.14, 0.27, 0.045, 0.13, 0.75),
    lotusOuter: buildCuppedPetalGeo(0.15, 0.31, 0.04, 0.21, 0.70),
    lilyPetal: buildCuppedPetalGeo(0.10, 0.35, 0.03, 0.24, 1.35),
    corePod: new THREE.SphereGeometry(0.055, 14, 12),
    stamenStem: new THREE.CylinderGeometry(0.004, 0.006, 0.12, 6),
    stamenTip: new THREE.SphereGeometry(0.014, 8, 8),
    lawOcta: new THREE.OctahedronGeometry(0.22, 0),
    lawRing: new THREE.TorusGeometry(0.29, 0.008, 8, 40),
    hitSphere: new THREE.SphereGeometry(0.38, 10, 10),
    sparkSphere: new THREE.SphereGeometry(0.042, 10, 10),
  };
  geos.lawEdges = new THREE.EdgesGeometry(geos.lawOcta);
  return geos;
}

function createTextSprite(text, colorCss = "#93c5fd") {
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 56;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "800 28px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.85)";
  ctx.shadowBlur = 8;
  ctx.fillStyle = colorCss;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.42, 0.15, 1);
  return { sprite, tex, mat };
}

function createParticleTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.35, "rgba(239, 255, 0, 0.7)");
  grad.addColorStop(1, "rgba(239, 255, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function build3DFlowerMesh(species, geos, phase, registerMat) {
  const group = new THREE.Group();
  const petalMat = createGlassMaterial(species.innerHex, species.rimHex, species.glowHex, phase, 0.016);
  registerMat(petalMat);

  const coreMat = new THREE.MeshBasicMaterial({
    color: species.glowHex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  registerMat(coreMat);

  const pod = new THREE.Mesh(geos.corePod, coreMat);
  pod.position.y = 0.03;
  group.add(pod);

  const stamenMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  registerMat(stamenMat);

  const addWhorl = (count, petalGeo, tiltRad, angleOffset = 0, yOffset = 0.015) => {
    for (let i = 0; i < count; i++) {
      const pHolder = new THREE.Group();
      pHolder.rotation.y = (i * Math.PI * 2) / count + angleOffset;
      const mesh = new THREE.Mesh(petalGeo, petalMat);
      mesh.rotation.x = tiltRad;
      mesh.position.y = yOffset;
      pHolder.add(mesh);
      group.add(pHolder);
    }
  };

  if (species.id === "giallo") {
    // Tiered radiant lotus: 6 inner upright, 6 mid, 6 outer spreading
    addWhorl(6, geos.lotusInner, 0.28, 0, 0.02);
    addWhorl(6, geos.lotusMid, 0.62, Math.PI / 6, 0.015);
    addWhorl(6, geos.lotusOuter, 0.98, 0.12, 0.008);
  } else if (species.id === "anemone") {
    // Counter-rotated pointed amethyst glass whorls
    addWhorl(6, geos.anemonePetalInner, 0.44, 0, 0.02);
    addWhorl(6, geos.anemonePetalOuter, 0.88, Math.PI / 6, 0.01);
  } else if (species.id === "giglio") {
    // 6 slender recurved ice-cyan trumpet petals + 5 pearl stamens
    addWhorl(6, geos.lilyPetal, 0.72, 0, 0.015);
    for (let i = 0; i < 5; i++) {
      const sHolder = new THREE.Group();
      sHolder.rotation.y = (i * Math.PI * 2) / 5 + 0.3;
      const stem = new THREE.Mesh(geos.stamenStem, stamenMat);
      stem.position.y = 0.08;
      stem.rotation.x = 0.25;
      const tip = new THREE.Mesh(geos.stamenTip, coreMat);
      tip.position.set(0, 0.145, 0.032);
      sHolder.add(stem, tip);
      group.add(sHolder);
    }
  } else {
    // Papavero di vetro: 5 wide cupped undulating petals + crown of delicate stamens
    addWhorl(5, geos.poppyPetal, 0.78, 0, 0.015);
    for (let i = 0; i < 10; i++) {
      const sHolder = new THREE.Group();
      sHolder.rotation.y = (i * Math.PI * 2) / 10;
      const tip = new THREE.Mesh(geos.stamenTip, stamenMat);
      tip.position.set(0, 0.095, 0.052);
      sHolder.add(tip);
      group.add(sHolder);
    }
  }

  return { group, glassMats: [petalMat], coreMats: [coreMat, stamenMat] };
}

function computeGraphData(archiveData, filterMode, showStructureLinks) {
  const allCases = Array.isArray(archiveData.cases) ? archiveData.cases : [];
  const allLaws = Array.isArray(archiveData.legal_milestones) ? archiveData.legal_milestones : [];

  let cases = allCases.slice();
  if (filterMode === "1973") cases = cases.filter((c) => Number(c.year) === 1973);
  else if (filterMode === "1974") cases = cases.filter((c) => Number(c.year) === 1974);

  const linkedLawIds = new Set(cases.map((c) => c.legal_milestone_id).filter(Boolean));
  let laws = allLaws.slice();
  if (filterMode === "connected") {
    laws = laws.filter((m) => linkedLawIds.has(m.id));
  } else if (filterMode === "1973") {
    laws = laws.filter((m) => Number(m.year) === 1973 || linkedLawIds.has(m.id));
  } else if (filterMode === "1974") {
    laws = laws.filter((m) => Number(m.year) === 1974 || linkedLawIds.has(m.id));
  }

  const nodes = [];
  const nodeById = new Map();
  const golden = Math.PI * (3 - Math.sqrt(5));

  // Inner core: Normativa (R = 2.15)
  const nLaws = Math.max(1, laws.length);
  const R_LAW = 2.15;
  laws.forEach((m, idx) => {
    const t = nLaws === 1 ? 0 : (idx / (nLaws - 1)) * 2 - 1;
    const y = t * 0.78;
    const rSlice = Math.sqrt(Math.max(0.05, 1 - y * y));
    const theta = idx * golden + 0.4;
    const pos = new THREE.Vector3(Math.cos(theta) * rSlice * R_LAW, y * R_LAW, Math.sin(theta) * rSlice * R_LAW);
    const node = {
      uid: `law:${m.id}`,
      kind: "law",
      id: m.id,
      label: String(m.year || ""),
      title: m.title || m.id,
      year: m.year,
      raw: m,
      pos,
      phase: idx * 0.73,
    };
    nodes.push(node);
    nodeById.set(node.uid, node);
  });

  // Outer sphere: 3D Botanical Flowers (R = 3.25)
  const R_FLOWER = 3.25;
  const sortedCases = cases.slice().sort((a, b) => {
    const la = String(a.legal_milestone_id || "");
    const lb = String(b.legal_milestone_id || "");
    if (la !== lb) return la.localeCompare(lb);
    return Number(a.year || 0) - Number(b.year || 0);
  });

  const nCases = Math.max(1, sortedCases.length);
  sortedCases.forEach((c, idx) => {
    const y = nCases === 1 ? 0 : 1 - (idx / (nCases - 1)) * 2;
    const rSlice = Math.sqrt(Math.max(0.04, 1 - y * y));
    const theta = golden * idx;
    const dir = new THREE.Vector3(Math.cos(theta) * rSlice, y, Math.sin(theta) * rSlice);
    const lawNode = nodeById.get(`law:${c.legal_milestone_id}`);
    if (lawNode) {
      const lDir = lawNode.pos.clone().normalize();
      dir.multiplyScalar(0.62).addScaledVector(lDir, 0.56).normalize();
    }
    const pos = dir.multiplyScalar(R_FLOWER);
    const species = classifyFlower(c);
    const node = {
      uid: `case:${c.id}`,
      kind: "case",
      id: c.id,
      label: (c.name || "").split("(")[0].trim().slice(0, 28),
      title: c.name || c.id,
      year: c.year,
      species,
      raw: c,
      pos,
      phase: idx * 0.91,
    };
    nodes.push(node);
    nodeById.set(node.uid, node);
  });

  const edges = [];
  sortedCases.forEach((c) => {
    if (c.legal_milestone_id && nodeById.has(`law:${c.legal_milestone_id}`)) {
      edges.push({ kind: "law-link", from: `law:${c.legal_milestone_id}`, to: `case:${c.id}` });
    }
  });

  if (showStructureLinks) {
    const byStructure = new Map();
    sortedCases.forEach((c) => {
      const sn = String(c.structure_name || "").trim().toLowerCase();
      if (!sn) return;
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

  return { nodes, nodeById, edges, caseCount: sortedCases.length, lawCount: laws.length };
}

function disposeDynamicGroup() {
  if (!sceneState) return;
  const { dynamicGroup, dynamicDisposables } = sceneState;
  while (dynamicGroup.children.length > 0) {
    dynamicGroup.remove(dynamicGroup.children[0]);
  }
  dynamicDisposables.forEach((d) => {
    if (d && typeof d.dispose === "function") d.dispose();
  });
  sceneState.dynamicDisposables = [];
  sceneState.nodeVisuals = new Map();
  sceneState.edgeVisuals = [];
  sceneState.hitMeshes = [];
}

function populateSceneFromGraph() {
  if (!sceneState) return;
  disposeDynamicGroup();

  const { graph, sharedGeos, dynamicGroup, dynamicDisposables } = sceneState;
  const register = (res) => {
    dynamicDisposables.push(res);
    return res;
  };
  const upVec = new THREE.Vector3(0, 1, 0);

  // Build Law Crystals and 3D Translucent Glass Flowers
  graph.nodes.forEach((node) => {
    const holder = new THREE.Group();
    holder.position.copy(node.pos);

    const hitMat = register(new THREE.MeshBasicMaterial({ visible: false }));
    const hitMesh = new THREE.Mesh(sharedGeos.hitSphere, hitMat);
    hitMesh.userData = { uid: node.uid };
    holder.add(hitMesh);
    sceneState.hitMeshes.push(hitMesh);

    if (node.kind === "law") {
      const glassMat = register(createGlassMaterial(0x1d4ed8, 0x60a5fa, 0xbfdbfe, node.phase, 0.0));
      const crystal = new THREE.Mesh(sharedGeos.lawOcta, glassMat);

      const wireMat = register(
        new THREE.LineBasicMaterial({
          color: 0x93c5fd,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const edges = new THREE.LineSegments(sharedGeos.lawEdges, wireMat);

      const ringMat = register(
        new THREE.MeshBasicMaterial({
          color: 0x60a5fa,
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ring = new THREE.Mesh(sharedGeos.lawRing, ringMat);
      ring.rotation.set(Math.PI * 0.35, node.phase, 0);

      const { sprite, tex, mat: spMat } = createTextSprite(node.label, "#bfdbfe");
      register(tex);
      register(spMat);
      sprite.position.set(0, -0.34, 0);

      holder.add(crystal, edges, ring, sprite);
      sceneState.nodeVisuals.set(node.uid, {
        node,
        holder,
        spinTarget: crystal,
        ring,
        wireMat,
        ringMat,
        spriteMat: spMat,
        glassMats: [glassMat],
        coreMats: [],
      });
    } else {
      // Orient flower outward radially along sphere normal
      const normalDir = node.pos.clone().normalize();
      const flowerWrap = new THREE.Group();
      flowerWrap.quaternion.setFromUnitVectors(upVec, normalDir);
      const { group: flowerMesh, glassMats, coreMats } = build3DFlowerMesh(node.species, sharedGeos, node.phase, register);
      flowerWrap.add(flowerMesh);
      holder.add(flowerWrap);

      sceneState.nodeVisuals.set(node.uid, {
        node,
        holder,
        flowerWrap,
        glassMats,
        coreMats,
      });
    }

    dynamicGroup.add(holder);
  });

  // Build glowing 3D QuadraticBezierCurve3 edges + traveling sparks
  graph.edges.forEach((e) => {
    const a = graph.nodeById.get(e.from);
    const b = graph.nodeById.get(e.to);
    if (!a || !b) return;

    const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5);
    mid.multiplyScalar(e.kind === "law-link" ? 1.18 : 1.12);
    const curve = new THREE.QuadraticBezierCurve3(a.pos.clone(), mid, b.pos.clone());
    const pts = curve.getPoints(28);
    const lineGeo = register(new THREE.BufferGeometry().setFromPoints(pts));

    const isStruct = e.kind === "structure-link";
    const lineMat = register(
      new THREE.LineBasicMaterial({
        color: isStruct ? 0xfb7185 : 0xefff00,
        transparent: true,
        opacity: isStruct ? 0.22 : 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const line = new THREE.Line(lineGeo, lineMat);
    dynamicGroup.add(line);

    let spark = null;
    let sparkMat = null;
    if (!isStruct) {
      sparkMat = register(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      spark = new THREE.Mesh(sharedGeos.sparkSphere, sparkMat);
      spark.visible = false;
      dynamicGroup.add(spark);
    }

    sceneState.edgeVisuals.push({ edge: e, curve, lineMat, spark, sparkMat });
  });

  applySelectionVisuals();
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
  const hasSelection = Boolean(selectedUid && graph.nodeById.has(selectedUid));
  const connected = getConnectedSet(selectedUid, graph.edges);

  nodeVisuals.forEach((vis, uid) => {
    const isSel = uid === selectedUid;
    const isConn = hasSelection && connected.has(uid);
    const isHov = uid === hoveredUid;

    const targetScale = isSel ? 1.42 : isHov ? 1.24 : isConn ? 1.18 : 1.0;
    const opacity = !hasSelection ? 1.0 : isSel || isConn || isHov ? 1.0 : 0.22;
    const highlight = isSel ? 1.0 : isConn || isHov ? 0.55 : 0.0;

    vis.targetScale = targetScale;
    vis.glassMats.forEach((gm) => {
      gm.uniforms.uOpacity.value = opacity;
      gm.uniforms.uHighlight.value = highlight;
    });
    vis.coreMats.forEach((cm) => {
      cm.opacity = Math.min(0.95, 0.88 * opacity + highlight * 0.15);
    });
    if (vis.wireMat) vis.wireMat.opacity = 0.72 * opacity + highlight * 0.25;
    if (vis.ringMat) vis.ringMat.opacity = 0.5 * opacity + highlight * 0.35;
    if (vis.spriteMat) vis.spriteMat.opacity = 0.92 * Math.max(0.28, opacity);
  });

  edgeVisuals.forEach((ev) => {
    const isHit = hasSelection && (ev.edge.from === selectedUid || ev.edge.to === selectedUid);
    const isStruct = ev.edge.kind === "structure-link";
    if (!hasSelection) {
      ev.lineMat.opacity = isStruct ? 0.22 : 0.34;
    } else if (isHit) {
      ev.lineMat.opacity = isStruct ? 0.72 : 0.95;
    } else {
      ev.lineMat.opacity = isStruct ? 0.05 : 0.07;
    }
    if (ev.spark) {
      ev.spark.visible = !isStruct && isHit;
      if (ev.sparkMat) ev.sparkMat.opacity = isHit ? 0.95 : 0.0;
    }
  });
}

function focusNode(uid) {
  if (!sceneState || !sceneState.graph) return;
  const node = sceneState.graph.nodeById.get(uid);
  if (!node) return;
  sceneState.selectedUid = uid;
  const p = node.pos;
  const r = p.length() || 1;
  sceneState.targetPhi = Math.acos(Math.max(-0.92, Math.min(0.92, p.y / r)));
  sceneState.targetTheta = Math.atan2(p.x, p.z);
  sceneState.focusAnim = 1.0;
  sceneState.vTheta = 0;
  sceneState.vPhi = 0;
  applySelectionVisuals();
  renderInspectionPanel();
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
    const lawButtons = graph.nodes
      .filter((n) => n.kind === "law")
      .slice(0, 6)
      .map(
        (n) =>
          `<button class="sphere-jump-pill law" data-focus-uid="${escapeHtml(n.uid)}" type="button">${lawSealSvg(
            15
          )} <span>${escapeHtml(String(n.year || ""))} · ${escapeHtml((n.title || "").slice(0, 42))}</span></button>`
      )
      .join("");

    panel.innerHTML = `
      <div class="sphere-panel-head">
        <div class="sphere-badge-row">${lawSealSvg(22)} <span>Frattura Normativa &harr; Realtà</span></div>
        <h3>Tocca un fiore di cristallo o un sigillo blu</h3>
        <p>I <strong>cristalli blu</strong> interni sono le leggi e le sentenze. I <strong>fiori di vetro traslucidi</strong> sulla sfera esterna sono le persone dimenticate che ne hanno vissuto l'impatto. Ogni filo luminoso collega la norma sulla carta alla realtà dei corpi.</p>
      </div>
      <div class="sphere-panel-stats">
        <div><strong>${graph.lawCount}</strong><span>Norme attive</span></div>
        <div><strong>${graph.caseCount}</strong><span>Fiori 3D</span></div>
        <div><strong>${graph.edges.filter((e) => e.kind === "law-link").length}</strong><span>Fili Legge &harr; Realtà</span></div>
      </div>
      <div class="sphere-quick-block">
        <div class="sphere-sublabel">Esplora da una legge chiave:</div>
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
    const lawJump = linkedLaw
      ? `<button class="sphere-jump-pill law" data-focus-uid="law:${escapeHtml(linkedLaw.id)}" type="button">
          ${lawSealSvg(16)} <span>Vai alla Norma: ${escapeHtml(String(linkedLaw.year || ""))} · ${escapeHtml(
          linkedLaw.title
        )}</span>
        </button>`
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
      ${photoHtml}
      ${lawJump}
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

function updateTooltip(clientX, clientY, uid) {
  if (!sceneState) return;
  const tip = sceneState.tooltipEl;
  if (!tip) return;
  if (!uid || !sceneState.graph.nodeById.has(uid)) {
    tip.classList.add("hidden");
    return;
  }
  const node = sceneState.graph.nodeById.get(uid);
  const stageRect = sceneState.stageEl.getBoundingClientRect();
  const lx = Math.max(12, Math.min(stageRect.width - 210, clientX - stageRect.left + 14));
  const ly = Math.max(12, Math.min(stageRect.height - 64, clientY - stageRect.top - 12));
  tip.style.left = `${lx}px`;
  tip.style.top = `${ly}px`;
  if (node.kind === "law") {
    tip.innerHTML = `<span class="tip-kind law">Normativa · ${escapeHtml(String(node.year || ""))}</span><strong>${escapeHtml(node.title)}</strong>`;
  } else {
    tip.innerHTML = `<span class="tip-kind flower">${escapeHtml(node.species.label)} · ${escapeHtml(String(node.year || ""))}</span><strong>${escapeHtml(node.title)}</strong>`;
  }
  tip.classList.remove("hidden");
}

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
    pollenPoints,
    dragging,
  } = sceneState;

  // Camera spherical easing / inertia / auto-rotation
  if (sceneState.focusAnim > 0) {
    // Shortest angular path for theta
    let dTheta = sceneState.targetTheta - sceneState.theta;
    while (dTheta > Math.PI) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI) dTheta += Math.PI * 2;
    sceneState.theta += dTheta * 0.12;
    sceneState.phi += (sceneState.targetPhi - sceneState.phi) * 0.12;
    sceneState.focusAnim -= 0.025;
    if (sceneState.focusAnim < 0) sceneState.focusAnim = 0;
  } else if (!dragging) {
    sceneState.theta += sceneState.vTheta + (sceneState.autoRotate ? 0.0024 : 0);
    sceneState.phi = Math.max(0.22, Math.min(Math.PI - 0.22, sceneState.phi + sceneState.vPhi));
    sceneState.vTheta *= 0.92;
    sceneState.vPhi *= 0.92;
  }

  const r = sceneState.camRadius;
  const sinPhi = Math.sin(sceneState.phi);
  camera.position.set(
    r * sinPhi * Math.sin(sceneState.theta),
    r * Math.cos(sceneState.phi),
    r * sinPhi * Math.cos(sceneState.theta)
  );
  camera.lookAt(0, 0, 0);

  // Animate shader uniforms, smooth node scale, spinning law crystals
  nodeVisuals.forEach((vis) => {
    const cur = vis.holder.scale.x;
    const tgt = vis.targetScale || 1.0;
    const nxt = cur + (tgt - cur) * 0.14;
    vis.holder.scale.setScalar(nxt);
    vis.glassMats.forEach((gm) => {
      gm.uniforms.uTime.value = t;
    });
    if (vis.spinTarget) {
      vis.spinTarget.rotation.y = t * 0.45 + vis.node.phase;
    }
    if (vis.ring) {
      vis.ring.rotation.z = t * 0.35 + vis.node.phase;
    }
  });

  // Animate traveling light orbs along highlighted Bezier arcs
  const pulseBase = (t * 0.42) % 1;
  edgeVisuals.forEach((ev, idx) => {
    if (ev.spark && ev.spark.visible) {
      const u = (pulseBase + idx * 0.13) % 1;
      ev.spark.position.copy(ev.curve.getPoint(u));
    }
  });

  if (outerShellMesh) outerShellMesh.rotation.y = t * 0.03;
  if (pollenPoints) pollenPoints.rotation.y = -t * 0.04;

  renderer.render(scene, camera);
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
            <div class="sphere-hud">
              <button class="btn btn-xs" id="sphere-pause-btn" type="button">Pausa</button>
              <button class="btn btn-xs" id="sphere-zoom-in" type="button">+</button>
              <button class="btn btn-xs" id="sphere-zoom-out" type="button">-</button>
              <button class="btn btn-xs" id="sphere-reset" type="button">Reset</button>
              <button class="btn btn-xs" id="sphere-fullscreen" type="button">&#x26F6; Schermo intero</button>
            </div>
            <div class="sphere-tooltip hidden" id="sphere-tooltip"></div>
            <div class="sphere-tip">Trascina in 3D · Rotella per zoom · Tocca un fiore di cristallo o un sigillo blu</div>
          </div>
          <div class="sphere-legend">
            <div class="legend-item">${lawSealSvg(20)} <span><strong>Sigillo Blu:</strong> Normativa</span></div>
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
  const tooltipEl = container.querySelector("#sphere-tooltip");

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  } catch (err) {
    stageEl.innerHTML = `<div style="padding:28px;color:#fafaf9;font-family:sans-serif;">WebGL non disponibile su questo browser (${escapeHtml(String(err))}).</div>`;
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070709);

  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 60);
  const sharedGeos = buildSharedGeometries();
  const staticDisposables = [];

  // Subtle crystalline outer shell (Fresnel rim glow + faint geodesic lattice)
  const shellGeo = new THREE.SphereGeometry(3.52, 48, 32);
  staticDisposables.push(shellGeo);
  const shellMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0x3b82f6) } },
    vertexShader: SHELL_VERT,
    fragmentShader: SHELL_FRAG,
    transparent: true,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  staticDisposables.push(shellMat);
  const outerShellMesh = new THREE.Mesh(shellGeo, shellMat);
  scene.add(outerShellMesh);

  const wireSphereGeo = new THREE.IcosahedronGeometry(3.48, 2);
  const wireEdgesGeo = new THREE.EdgesGeometry(wireSphereGeo);
  staticDisposables.push(wireSphereGeo, wireEdgesGeo);
  const wireMat = new THREE.LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.06,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  staticDisposables.push(wireMat);
  outerShellMesh.add(new THREE.LineSegments(wireEdgesGeo, wireMat));

  // Floating 3D bioluminescent pollen particles
  const pCount = 340;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const rad = 1.6 + Math.random() * 2.8;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pPos[i * 3] = rad * Math.sin(ph) * Math.cos(th);
    pPos[i * 3 + 1] = rad * Math.cos(ph);
    pPos[i * 3 + 2] = rad * Math.sin(ph) * Math.sin(th);
  }
  const pollenGeo = new THREE.BufferGeometry();
  pollenGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const pollenTex = createParticleTexture();
  const pollenMat = new THREE.PointsMaterial({
    size: 0.085,
    map: pollenTex,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  staticDisposables.push(pollenGeo, pollenTex, pollenMat);
  const pollenPoints = new THREE.Points(pollenGeo, pollenMat);
  scene.add(pollenPoints);

  const dynamicGroup = new THREE.Group();
  scene.add(dynamicGroup);

  sceneState = {
    root: container,
    shell,
    stageEl,
    canvas,
    tooltipEl,
    archiveData,
    renderer,
    scene,
    camera,
    sharedGeos,
    staticDisposables,
    dynamicGroup,
    dynamicDisposables: [],
    outerShellMesh,
    pollenPoints,
    filterMode: "connected",
    showStructureLinks: false,
    graph: null,
    nodeVisuals: new Map(),
    edgeVisuals: [],
    hitMeshes: [],
    selectedUid: null,
    hoveredUid: null,
    theta: 0.65,
    phi: 1.25,
    vTheta: 0,
    vPhi: 0,
    targetTheta: 0.65,
    targetPhi: 1.25,
    focusAnim: 0,
    camRadius: 9.2,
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
    const h = Math.max(320, Math.round(rect.height));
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
      updateTooltip(ev.clientX, ev.clientY, null);
      return;
    }
    const uid = pickHit(ev.clientX, ev.clientY);
    if (uid !== sceneState.hoveredUid) {
      sceneState.hoveredUid = uid;
      applySelectionVisuals();
    }
    canvas.style.cursor = uid ? "pointer" : "grab";
    updateTooltip(ev.clientX, ev.clientY, uid);
  });

  canvas.addEventListener("pointerleave", () => {
    updateTooltip(0, 0, null);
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
        sceneState.selectedUid = null;
        applySelectionVisuals();
        renderInspectionPanel();
      }
    }
  });

  canvas.addEventListener(
    "wheel",
    (ev) => {
      if (!sceneState) return;
      ev.preventDefault();
      sceneState.camRadius = Math.max(5.2, Math.min(13.5, sceneState.camRadius + (ev.deltaY > 0 ? 0.45 : -0.45)));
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

  const pauseBtn = container.querySelector("#sphere-pause-btn");
  pauseBtn.addEventListener("click", () => {
    if (!sceneState) return;
    sceneState.autoRotate = !sceneState.autoRotate;
    pauseBtn.textContent = sceneState.autoRotate ? "Pausa" : "Ruota";
  });

  container.querySelector("#sphere-zoom-in").addEventListener("click", () => {
    if (sceneState) sceneState.camRadius = Math.max(5.2, sceneState.camRadius - 0.9);
  });

  container.querySelector("#sphere-zoom-out").addEventListener("click", () => {
    if (sceneState) sceneState.camRadius = Math.min(13.5, sceneState.camRadius + 0.9);
  });

  container.querySelector("#sphere-reset").addEventListener("click", () => {
    if (!sceneState) return;
    sceneState.selectedUid = null;
    sceneState.camRadius = 9.2;
    sceneState.theta = 0.65;
    sceneState.phi = 1.25;
    sceneState.focusAnim = 0;
    applySelectionVisuals();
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
    } catch (_) {
      // Fallback CSS fullscreen already active
    }
  });
  sceneState.onFsChange = () => {
    if (!document.fullscreenElement && shell.classList.contains("is-fullscreen")) {
      // Keep CSS fullscreen only if native exited unexpectedly via Esc
      shell.classList.remove("is-fullscreen");
      syncFsUi();
    }
  };
  document.addEventListener("fullscreenchange", sceneState.onFsChange);

  sceneState.rafId = requestAnimationFrame(animate);
};

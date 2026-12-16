/* Sfera Botanica 3D · Normativa <-> Realta per pz */
(function () {
  "use strict";

  const FLOWER_SPECIES = {
    giallo: {
      id: "giallo",
      label: "Fiore d'Apertura (Margherita)",
      desc: "Aperture, dimissioni e liberazione",
      petalColor: "#EFFF00",
      strokeColor: "#ca8a04",
      coreColor: "#292524",
      dotColor: "#fef08a",
    },
    anemone: {
      id: "anemone",
      label: "Anemone Notturno",
      desc: "Manicomi Giudiziari, OPG e REMS",
      petalColor: "#c084fc",
      strokeColor: "#7e22ce",
      coreColor: "#2e1065",
      dotColor: "#EFFF00",
    },
    giglio: {
      id: "giglio",
      label: "Giglio",
      desc: "Minori, reparti speciali e ricoveri coatti",
      petalColor: "#7dd3fc",
      strokeColor: "#0284c7",
      coreColor: "#0c4a6e",
      dotColor: "#e0f2fe",
    },
    papavero: {
      id: "papavero",
      label: "Papavero",
      desc: "Manicomi civili e internamenti ordinari",
      petalColor: "#fb7185",
      strokeColor: "#be123c",
      coreColor: "#3b0712",
      dotColor: "#EFFF00",
    },
  };

  let state = null;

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

  function flowerSvg(speciesId, size = 26) {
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

  function lawSealSvg(size = 24) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,2 25.9,6.1 30,16 25.9,25.9 16,30 6.1,25.9 2,16 6.1,6.1" fill="#2563eb" stroke="#93c5fd" stroke-width="1.5" /><circle cx="16" cy="16" r="6.2" fill="none" stroke="#dbeafe" stroke-width="1.3" /><circle cx="16" cy="16" r="2.2" fill="#eff6ff" /></svg>`;
  }

  function buildGraph(archiveData, filterMode, showStructureLinks) {
    const allCases = Array.isArray(archiveData.cases) ? archiveData.cases : [];
    const allLaws = Array.isArray(archiveData.legal_milestones) ? archiveData.legal_milestones : [];

    let cases = allCases.slice();
    if (filterMode === "1973") {
      cases = cases.filter((c) => Number(c.year) === 1973);
    } else if (filterMode === "1974") {
      cases = cases.filter((c) => Number(c.year) === 1974);
    }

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

    // Inner orbital core: Normativa (spiral around R = 0.70)
    const nLaws = Math.max(1, laws.length);
    const golden = Math.PI * (3 - Math.sqrt(5));
    laws.forEach((m, idx) => {
      const t = nLaws === 1 ? 0 : (idx / (nLaws - 1)) * 2 - 1;
      const y = t * 0.78;
      const rSlice = Math.sqrt(Math.max(0.05, 1 - y * y));
      const theta = idx * 2.399963 + 0.4;
      const R = 0.70;
      const node = {
        uid: `law:${m.id}`,
        kind: "law",
        id: m.id,
        label: String(m.year || ""),
        title: m.title || m.id,
        year: m.year,
        raw: m,
        x: Math.cos(theta) * rSlice * R,
        y: y * R,
        z: Math.sin(theta) * rSlice * R,
      };
      nodes.push(node);
      nodeById.set(node.uid, node);
    });

    // Outer sphere: I Dimenticati clustered softly around hemisphere + Fibonacci distribution (R = 1.02)
    // Order cases by linked law so connected flowers bloom in readable constellations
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
      const R = 1.02;
      // Pull slightly toward linked law direction so connections cross cleanly without tangling
      let x = Math.cos(theta) * rSlice * R;
      let yy = y * R;
      let z = Math.sin(theta) * rSlice * R;
      const lawNode = nodeById.get(`law:${c.legal_milestone_id}`);
      if (lawNode) {
        const bx = x * 0.65 + lawNode.x * 0.55;
        const by = yy * 0.65 + lawNode.y * 0.55;
        const bz = z * 0.65 + lawNode.z * 0.55;
        const mag = Math.hypot(bx, by, bz) || 1;
        x = (bx / mag) * R;
        yy = (by / mag) * R;
        z = (bz / mag) * R;
      }
      const species = classifyFlower(c);
      const node = {
        uid: `case:${c.id}`,
        kind: "case",
        id: c.id,
        label: (c.name || "").split("(")[0].trim().slice(0, 26),
        title: c.name || c.id,
        year: c.year,
        species,
        raw: c,
        x,
        y: yy,
        z,
      };
      nodes.push(node);
      nodeById.set(node.uid, node);
    });

    const edges = [];
    sortedCases.forEach((c) => {
      if (c.legal_milestone_id && nodeById.has(`law:${c.legal_milestone_id}`)) {
        edges.push({
          kind: "law-link",
          from: `law:${c.legal_milestone_id}`,
          to: `case:${c.id}`,
        });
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

  function rotatePoint(p, rx, ry) {
    const cosY = Math.cos(ry);
    const sinY = Math.sin(ry);
    const x1 = p.x * cosY + p.z * sinY;
    const z1 = -p.x * sinY + p.z * cosY;

    const cosX = Math.cos(rx);
    const sinX = Math.sin(rx);
    const y2 = p.y * cosX - z1 * sinX;
    const z2 = p.y * sinX + z1 * cosX;

    return { x: x1, y: y2, z: z2 };
  }

  function projectPoint(rot, w, h, zoom) {
    const camDist = 3.2 / zoom;
    const scale = Math.min(w, h) * 0.92;
    const persp = camDist / Math.max(0.4, camDist - rot.z);
    return {
      sx: w * 0.5 + rot.x * scale * persp * 0.52,
      sy: h * 0.5 + rot.y * scale * persp * 0.52,
      persp,
      z: rot.z,
    };
  }

  function drawProceduralFlower(ctx, sx, sy, radius, species, alpha, isSelected, isConnected, isHovered) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.globalAlpha = alpha;

    const scaleR = radius * (isSelected ? 1.38 : isHovered ? 1.24 : isConnected ? 1.15 : 1.0);
    if (isSelected || isConnected || isHovered) {
      ctx.shadowColor = species.petalColor;
      ctx.shadowBlur = isSelected ? 18 : 11;
    }

    if (species.id === "giallo") {
      for (let i = 0; i < 10; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 10);
        ctx.beginPath();
        ctx.ellipse(0, -scaleR * 0.72, scaleR * 0.24, scaleR * 0.58, 0, 0, Math.PI * 2);
        ctx.fillStyle = species.petalColor;
        ctx.fill();
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = species.strokeColor;
        ctx.stroke();
        ctx.restore();
      }
    } else if (species.id === "anemone") {
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 6);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-scaleR * 0.45, -scaleR * 0.55, -scaleR * 0.36, -scaleR * 1.15, 0, -scaleR * 1.28);
        ctx.bezierCurveTo(scaleR * 0.36, -scaleR * 1.15, scaleR * 0.45, -scaleR * 0.55, 0, 0);
        ctx.fillStyle = species.petalColor;
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = species.strokeColor;
        ctx.stroke();
        ctx.restore();
      }
    } else if (species.id === "giglio") {
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 6);
        ctx.beginPath();
        ctx.ellipse(0, -scaleR * 0.74, scaleR * 0.22, scaleR * 0.62, 0, 0, Math.PI * 2);
        ctx.fillStyle = species.petalColor;
        ctx.fill();
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = species.strokeColor;
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // Papavero: 5 wide overlapping rounded petals
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 5);
        ctx.beginPath();
        ctx.arc(0, -scaleR * 0.62, scaleR * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = species.petalColor;
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = species.strokeColor;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Center seed disk
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, scaleR * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = species.coreColor;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, scaleR * 0.17, 0, Math.PI * 2);
    ctx.fillStyle = species.dotColor;
    ctx.fill();

    if (isSelected) {
      ctx.beginPath();
      ctx.arc(0, 0, scaleR * 1.48, 0, Math.PI * 2);
      ctx.strokeStyle = "#EFFF00";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawLawSeal(ctx, sx, sy, radius, label, alpha, isSelected, isConnected, isHovered) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.globalAlpha = alpha;

    const r = radius * (isSelected ? 1.38 : isHovered ? 1.24 : isConnected ? 1.15 : 1.0);
    if (isSelected || isConnected || isHovered) {
      ctx.shadowColor = "#60a5fa";
      ctx.shadowBlur = isSelected ? 18 : 12;
    }

    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = isSelected ? "#1d4ed8" : "#2563eb";
    ctx.fill();
    ctx.lineWidth = isSelected ? 2 : 1.3;
    ctx.strokeStyle = isSelected ? "#EFFF00" : "#93c5fd";
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.strokeStyle = "#dbeafe";
    ctx.lineWidth = 1;
    ctx.stroke();

    if (r >= 7.5) {
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${Math.max(8, Math.round(r * 0.62))}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 0, 0.5);
    }
    ctx.restore();
  }

  function drawGlobeGrid(ctx, w, h, rx, ry, zoom) {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
    ctx.lineWidth = 1;
    const R = 1.05;
    // 4 latitude rings + 6 meridians
    for (let lat = -60; lat <= 60; lat += 30) {
      const phi = (lat * Math.PI) / 180;
      const y = Math.sin(phi) * R;
      const rad = Math.cos(phi) * R;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const theta = (i / 48) * Math.PI * 2;
        const p = projectPoint(rotatePoint({ x: Math.cos(theta) * rad, y, z: Math.sin(theta) * rad }, rx, ry), w, h, zoom);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }
    for (let lon = 0; lon < 180; lon += 30) {
      const alpha = (lon * Math.PI) / 180;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const theta = (i / 48) * Math.PI * 2;
        const pt = {
          x: Math.cos(theta) * Math.cos(alpha) * R,
          y: Math.sin(theta) * R,
          z: Math.cos(theta) * Math.sin(alpha) * R,
        };
        const p = projectPoint(rotatePoint(pt, rx, ry), w, h, zoom);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }
    ctx.restore();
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

  function focusNode(uid) {
    if (!state || !state.graph) return;
    const node = state.graph.nodeById.get(uid);
    if (!node) return;
    state.selectedUid = uid;
    // Compute yaw/pitch to bring node to front (+z)
    const targetRy = -Math.atan2(node.x, node.z);
    const hyp = Math.hypot(node.x, node.z);
    const targetRx = Math.atan2(node.y, hyp);
    state.targetRotX = targetRx;
    state.targetRotY = targetRy;
    state.focusAnim = 1.0;
    state.vx = 0;
    state.vy = 0;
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
    if (!state) return;
    const panel = state.root.querySelector("#sphere-panel");
    if (!panel) return;
    const { graph, archiveData, selectedUid } = state;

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
          <h3>Tocca un fiore o un sigillo blu</h3>
          <p>I <strong>sigilli blu</strong> al centro sono le leggi e le sentenze. I <strong>fiori</strong> sulla sfera esterna sono le persone dimenticate che ne hanno subito l'impatto. Ogni filo giallo unisce la legge scritta sulla carta alla storia reale di chi stava dentro i reparti.</p>
        </div>
        <div class="sphere-panel-stats">
          <div><strong>${graph.lawCount}</strong><span>Norme attive</span></div>
          <div><strong>${graph.caseCount}</strong><span>Fiori collegati</span></div>
          <div><strong>${graph.edges.filter((e) => e.kind === "law-link").length}</strong><span>Fili Legge &harr; Realtà</span></div>
        </div>
        <div class="sphere-quick-block">
          <div class="sphere-sublabel">Inizia da una legge chiave:</div>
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

    // Selected node is a Law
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

  function stepAndDraw(ts) {
    if (!state) return;
    const canvas = state.canvas;
    const ctx = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(280, Math.round(rect.width));
    const h = Math.max(300, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Camera physics
    if (state.focusAnim > 0) {
      state.rotX += (state.targetRotX - state.rotX) * 0.14;
      state.rotY += (state.targetRotY - state.rotY) * 0.14;
      state.focusAnim -= 0.03;
      if (state.focusAnim <= 0) state.focusAnim = 0;
    } else if (!state.dragging) {
      state.rotY += state.vy + (state.autoRotate ? 0.0022 : 0);
      state.rotX += state.vx;
      state.vx *= 0.92;
      state.vy *= 0.92;
      state.rotX = Math.max(-1.35, Math.min(1.35, state.rotX));
    }

    // Background radial glow
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    bg.addColorStop(0, "#1c1917");
    bg.addColorStop(1, "#0b0a09");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawGlobeGrid(ctx, w, h, state.rotX, state.rotY, state.zoom);

    const { nodes, nodeById, edges } = state.graph;
    const projectedMap = new Map();
    const projectedList = [];

    nodes.forEach((n) => {
      const rot = rotatePoint(n, state.rotX, state.rotY);
      const proj = projectPoint(rot, w, h, state.zoom);
      const item = { node: n, rot, proj };
      projectedMap.set(n.uid, item);
      projectedList.push(item);
    });

    const connectedSet = getConnectedSet(state.selectedUid, edges);
    const hasSelection = Boolean(state.selectedUid && nodeById.has(state.selectedUid));
    const pulse = ((ts || 0) * 0.00055) % 1;

    // Draw edges first
    edges.forEach((e) => {
      const a = projectedMap.get(e.from);
      const b = projectedMap.get(e.to);
      if (!a || !b) return;
      const isHighlight = hasSelection && (e.from === state.selectedUid || e.to === state.selectedUid);
      const isDim = hasSelection && !isHighlight;

      const midX = (a.proj.sx + b.proj.sx) * 0.5;
      const midY = (a.proj.sy + b.proj.sy) * 0.5;
      // Curve gently outward from sphere center
      const cx = midX + (midX - w * 0.5) * 0.14;
      const cy = midY + (midY - h * 0.5) * 0.14;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.proj.sx, a.proj.sy);
      ctx.quadraticCurveTo(cx, cy, b.proj.sx, b.proj.sy);

      if (e.kind === "structure-link") {
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = isHighlight
          ? "rgba(251, 113, 133, 0.8)"
          : isDim
          ? "rgba(251, 113, 133, 0.08)"
          : "rgba(251, 113, 133, 0.24)";
        ctx.lineWidth = isHighlight ? 1.8 : 0.9;
      } else {
        ctx.strokeStyle = isHighlight
          ? "rgba(239, 255, 0, 0.92)"
          : isDim
          ? "rgba(239, 255, 0, 0.07)"
          : "rgba(239, 255, 0, 0.32)";
        ctx.lineWidth = isHighlight ? 2.2 : 1.05;
      }
      ctx.stroke();

      // Animated spark along highlighted Normativa -> Realta threads
      if (e.kind === "law-link" && isHighlight) {
        const t = pulse;
        const omt = 1 - t;
        const px = omt * omt * a.proj.sx + 2 * omt * t * cx + t * t * b.proj.sx;
        const py = omt * omt * a.proj.sy + 2 * omt * t * cy + t * t * b.proj.sy;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "#EFFF00";
        ctx.shadowBlur = 10;
        ctx.fill();
      }
      ctx.restore();
    });

    // Sort back-to-front by Z depth
    projectedList.sort((u, v) => u.proj.z - v.proj.z);
    state.hitTargets = [];

    projectedList.forEach(({ node, proj }) => {
      const depthNorm = Math.max(0, Math.min(1, (proj.z + 1.05) / 2.1));
      const isSelected = node.uid === state.selectedUid;
      const isConnected = hasSelection && connectedSet.has(node.uid);
      const isHovered = node.uid === state.hoveredUid;

      let alpha = 0.25 + depthNorm * 0.75;
      if (hasSelection && !isSelected && !isConnected) {
        alpha = 0.16 + depthNorm * 0.22;
      } else if (isSelected || isConnected || isHovered) {
        alpha = 1.0;
      }

      const baseR = (node.kind === "law" ? 11.5 : 10.5) * proj.persp * Math.min(1.25, Math.max(0.75, state.zoom));
      if (node.kind === "law") {
        drawLawSeal(ctx, proj.sx, proj.sy, baseR, node.label, alpha, isSelected, isConnected, isHovered);
      } else {
        drawProceduralFlower(ctx, proj.sx, proj.sy, baseR, node.species, alpha, isSelected, isConnected, isHovered);
      }

      // Store reverse-drawn order for hit-testing frontmost first
      state.hitTargets.push({ uid: node.uid, sx: proj.sx, sy: proj.sy, r: Math.max(16, baseR * 1.45), node });

      // Crisp pill label when front-facing or selected/connected/hovered
      if (isSelected || isHovered || isConnected || depthNorm > 0.78) {
        ctx.save();
        ctx.globalAlpha = isSelected || isHovered || isConnected ? 0.96 : (depthNorm - 0.72) * 2.8;
        const txt = node.kind === "law" ? `${node.year} · ${node.title.slice(0, 22)}` : node.label;
        ctx.font = `600 10.5px -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        const tw = ctx.measureText(txt).width;
        const ly = proj.sy + baseR * 1.38;
        ctx.fillStyle = "rgba(17, 16, 15, 0.82)";
        ctx.fillRect(proj.sx - tw * 0.5 - 5, ly - 1, tw + 10, 14);
        ctx.fillStyle = node.kind === "law" ? "#93c5fd" : "#fafaf9";
        ctx.fillText(txt, proj.sx, ly + 1);
        ctx.restore();
      }
    });

    state.rafId = requestAnimationFrame(stepAndDraw);
  }

  function rebuildAndResetGraph() {
    if (!state) return;
    state.graph = buildGraph(state.archiveData, state.filterMode, state.showStructureLinks);
    if (state.selectedUid && !state.graph.nodeById.has(state.selectedUid)) {
      state.selectedUid = null;
    }
    renderInspectionPanel();
  }

  window.destroyPzSphere = function () {
    if (state && state.rafId) {
      cancelAnimationFrame(state.rafId);
    }
    state = null;
  };

  window.renderPzSphere = function (container, archiveData) {
    window.destroyPzSphere();

    container.innerHTML = `
      <section class="sphere-shell">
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
            <div class="sphere-stage">
              <canvas id="pz-sphere-canvas" class="sphere-canvas"></canvas>
              <div class="sphere-hud">
                <button class="btn btn-xs" id="sphere-pause-btn" type="button">Pausa</button>
                <button class="btn btn-xs" id="sphere-zoom-in" type="button">+</button>
                <button class="btn btn-xs" id="sphere-zoom-out" type="button">-</button>
                <button class="btn btn-xs" id="sphere-reset" type="button">Reset</button>
              </div>
              <div class="sphere-tip">Trascina per ruotare · Tocca un fiore o un sigillo blu</div>
            </div>
            <div class="sphere-legend">
              <div class="legend-item">${lawSealSvg(20)} <span><strong>Sigillo Blu:</strong> Normativa</span></div>
              <div class="legend-item">${flowerSvg("papavero", 20)} <span><strong>Papavero:</strong> Manicomi civili</span></div>
              <div class="legend-item">${flowerSvg("anemone", 20)} <span><strong>Anemone:</strong> OPG / Giudiziari</span></div>
              <div class="legend-item">${flowerSvg("giallo", 20)} <span><strong>Margherita:</strong> Aperture &amp; liberazione</span></div>
              <div class="legend-item">${flowerSvg("giglio", 20)} <span><strong>Giglio:</strong> Minori &amp; coatti</span></div>
            </div>
          </div>

          <aside class="sphere-panel" id="sphere-panel"></aside>
        </div>
      </section>
    `;

    const canvas = container.querySelector("#pz-sphere-canvas");
    state = {
      root: container,
      canvas,
      archiveData,
      filterMode: "connected",
      showStructureLinks: false,
      graph: null,
      rotX: 0.25,
      rotY: 0.4,
      vx: 0,
      vy: 0,
      targetRotX: 0.25,
      targetRotY: 0.4,
      focusAnim: 0,
      zoom: 1.0,
      autoRotate: true,
      dragging: false,
      movedDist: 0,
      lastX: 0,
      lastY: 0,
      selectedUid: null,
      hoveredUid: null,
      hitTargets: [],
      rafId: null,
    };

    rebuildAndResetGraph();

    // Pointer drag + click hit testing
    canvas.addEventListener("pointerdown", (ev) => {
      if (!state) return;
      canvas.setPointerCapture(ev.pointerId);
      state.dragging = true;
      state.focusAnim = 0;
      state.movedDist = 0;
      state.lastX = ev.clientX;
      state.lastY = ev.clientY;
    });

    canvas.addEventListener("pointermove", (ev) => {
      if (!state) return;
      const rect = canvas.getBoundingClientRect();
      if (state.dragging) {
        const dx = ev.clientX - state.lastX;
        const dy = ev.clientY - state.lastY;
        state.movedDist += Math.hypot(dx, dy);
        state.rotY += dx * 0.0075;
        state.rotX = Math.max(-1.35, Math.min(1.35, state.rotX + dy * 0.0075));
        state.vy = dx * 0.0025;
        state.vx = dy * 0.0025;
        state.lastX = ev.clientX;
        state.lastY = ev.clientY;
        return;
      }
      // Hover test front-to-back
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      let hit = null;
      for (let i = state.hitTargets.length - 1; i >= 0; i--) {
        const t = state.hitTargets[i];
        if (Math.hypot(mx - t.sx, my - t.sy) <= t.r) {
          hit = t.uid;
          break;
        }
      }
      state.hoveredUid = hit;
      canvas.style.cursor = hit ? "pointer" : "grab";
    });

    canvas.addEventListener("pointerup", (ev) => {
      if (!state) return;
      state.dragging = false;
      try {
        canvas.releasePointerCapture(ev.pointerId);
      } catch (_) {}
      if (state.movedDist < 6) {
        const rect = canvas.getBoundingClientRect();
        const mx = ev.clientX - rect.left;
        const my = ev.clientY - rect.top;
        let hit = null;
        for (let i = state.hitTargets.length - 1; i >= 0; i--) {
          const t = state.hitTargets[i];
          if (Math.hypot(mx - t.sx, my - t.sy) <= t.r) {
            hit = t.uid;
            break;
          }
        }
        if (hit) {
          focusNode(hit);
        } else if (state.selectedUid) {
          state.selectedUid = null;
          renderInspectionPanel();
        }
      }
    });

    canvas.addEventListener(
      "wheel",
      (ev) => {
        if (!state) return;
        ev.preventDefault();
        const delta = ev.deltaY > 0 ? -0.08 : 0.08;
        state.zoom = Math.max(0.65, Math.min(1.85, state.zoom + delta));
      },
      { passive: false }
    );

    // Filter buttons
    container.querySelectorAll(".sphere-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        container.querySelectorAll(".sphere-filter-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.filterMode = btn.getAttribute("data-mode");
        rebuildAndResetGraph();
      });
    });

    container.querySelector("#sphere-struct-toggle").addEventListener("change", (ev) => {
      if (!state) return;
      state.showStructureLinks = Boolean(ev.target.checked);
      rebuildAndResetGraph();
    });

    const pauseBtn = container.querySelector("#sphere-pause-btn");
    pauseBtn.addEventListener("click", () => {
      if (!state) return;
      state.autoRotate = !state.autoRotate;
      pauseBtn.textContent = state.autoRotate ? "Pausa" : "Ruota";
    });
    container.querySelector("#sphere-zoom-in").addEventListener("click", () => {
      if (state) state.zoom = Math.min(1.85, state.zoom + 0.16);
    });
    container.querySelector("#sphere-zoom-out").addEventListener("click", () => {
      if (state) state.zoom = Math.max(0.65, state.zoom - 0.16);
    });
    container.querySelector("#sphere-reset").addEventListener("click", () => {
      if (!state) return;
      state.selectedUid = null;
      state.zoom = 1.0;
      state.rotX = 0.25;
      state.rotY = 0.4;
      state.focusAnim = 0;
      renderInspectionPanel();
    });

    state.rafId = requestAnimationFrame(stepAndDraw);
  };
})();

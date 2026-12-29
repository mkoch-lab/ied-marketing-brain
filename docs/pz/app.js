const IS_PUBLIC = Boolean(window.PZ_PUBLIC_MODE);
const IS_CLOUD = Boolean(window.PZ_CLOUD_MODE);
const LS_PZ_STATE_KEY = "pz_cloud_state_v1";
const LS_PZ_PASS_KEY = "pz_vault_pass_v1";
const LS_PZ_IGNORE_ANALYTICS = "pz_ignore_analytics";
const LS_PZ_MOBILE_MODE_KEY = "pz_mobile_book_mode_v1";
let sessionPzPass = null;
let pzUnlockTracked = false;

function isAnalyticsIgnored() {
  try {
    return localStorage.getItem(LS_PZ_IGNORE_ANALYTICS) === "1";
  } catch (e) {
    return false;
  }
}

function trackPzUnlockEvent() {
  if (!IS_CLOUD || pzUnlockTracked || isAnalyticsIgnored()) return;
  pzUnlockTracked = true;
  let tries = 0;
  const send = () => {
    if (window.goatcounter && typeof window.goatcounter.count === "function") {
      window.goatcounter.count({
        path: "/pz/sbloccato",
        title: "pz · Archivio sbloccato",
        event: true,
      });
      return;
    }
    if (tries++ < 20) setTimeout(send, 300);
  };
  send();
}

let archive = null;
let activeTab = "timeline";
let searchQuery = "";
let filterLaw = "all";
let filterStructure = "all";
let timelineScope = "active";
let timelineYearFilter = "all";
let selectedLawId = null;
const mobileYearPane = {};
let mobileBookMode = (() => {
  try {
    return localStorage.getItem(LS_PZ_MOBILE_MODE_KEY) === "stack" ? "stack" : "side";
  } catch (e) {
    return "side";
  }
})();
let notesQuery = "";

function pzB64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function decryptPzVault(vaultObj, password) {
  const salt = pzB64ToBytes(vaultObj.salt);
  const iv = pzB64ToBytes(vaultObj.iv);
  const ct = pzB64ToBytes(vaultObj.ct);
  const mac = pzB64ToBytes(vaultObj.mac);
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: vaultObj.iter || 250000, hash: "SHA-256" },
    baseKey,
    512
  );
  const encKeyRaw = bits.slice(0, 32);
  const macKeyRaw = bits.slice(32, 64);

  const macKey = await crypto.subtle.importKey(
    "raw",
    macKeyRaw,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const ivPlusCt = new Uint8Array(iv.length + ct.length);
  ivPlusCt.set(iv, 0);
  ivPlusCt.set(ct, iv.length);
  const ok = await crypto.subtle.verify("HMAC", macKey, mac, ivPlusCt);
  if (!ok) throw new Error("Password errata");

  const aesKey = await crypto.subtle.importKey("raw", encKeyRaw, { name: "AES-CBC" }, false, ["decrypt"]);
  const plainBuf = await crypto.subtle.decrypt({ name: "AES-CBC", iv }, aesKey, ct);
  return JSON.parse(new TextDecoder().decode(plainBuf));
}

function getSavedPzPass() {
  if (sessionPzPass) return sessionPzPass;
  try {
    return localStorage.getItem(LS_PZ_PASS_KEY) || "";
  } catch (e) {
    return "";
  }
}

function loadPzCloudCache() {
  try {
    const raw = localStorage.getItem(LS_PZ_STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function savePzCloudCache(obj) {
  try {
    localStorage.setItem(LS_PZ_STATE_KEY, JSON.stringify(obj));
  } catch (e) {}
}

function mergePzCloudState(remote, local) {
  if (!local || typeof local !== "object") return remote;
  const merged = JSON.parse(JSON.stringify(remote || {}));

  if (typeof local.project_notes === "string" && local.project_notes.trim()) {
    if (!merged.project_notes || !merged.project_notes.trim()) {
      merged.project_notes = local.project_notes;
    } else if (merged.project_notes.trim() !== local.project_notes.trim() && !merged.project_notes.includes(local.project_notes.trim())) {
      merged.project_notes = `${merged.project_notes.trim()}\n\n${local.project_notes.trim()}`;
    }
  }

  const remoteLawIds = new Set((merged.legal_milestones || []).map((m) => m.id));
  (local.legal_milestones || []).forEach((lm) => {
    if (lm && lm.id && !remoteLawIds.has(lm.id)) {
      merged.legal_milestones = merged.legal_milestones || [];
      merged.legal_milestones.push(lm);
      remoteLawIds.add(lm.id);
    }
  });
  if (merged.legal_milestones) {
    merged.legal_milestones.sort((a, b) => (a.year || 0) - (b.year || 0));
  }

  const remoteNoteById = Object.fromEntries((merged.notes_entries || []).map((n) => [n.id, n]));
  (local.notes_entries || []).forEach((ln) => {
    if (!ln || !ln.id) return;
    const rn = remoteNoteById[ln.id];
    if (!rn) {
      merged.notes_entries = merged.notes_entries || [];
      merged.notes_entries.push(ln);
    } else if (String(ln.updated_at || "") > String(rn.updated_at || "")) {
      Object.assign(rn, ln);
    }
  });

  const remoteCaseById = Object.fromEntries((merged.cases || []).map((c) => [c.id, c]));
  const remoteBacklogById = Object.fromEntries((merged.backlog_cases || []).map((c) => [c.id, c]));
  (local.cases || []).forEach((lc) => {
    if (!lc || !lc.id) return;
    const rc = remoteCaseById[lc.id];
    if (!rc) {
      const bc = remoteBacklogById[lc.id];
      if (bc) {
        if (typeof lc.personal_notes === "string" && lc.personal_notes.trim()) {
          if (!bc.personal_notes || !bc.personal_notes.trim()) {
            bc.personal_notes = lc.personal_notes;
          } else if (bc.personal_notes.trim() !== lc.personal_notes.trim() && !bc.personal_notes.includes(lc.personal_notes.trim())) {
            bc.personal_notes = `${bc.personal_notes.trim()}\n\n${lc.personal_notes.trim()}`;
          }
        }
        return;
      }
      merged.cases = merged.cases || [];
      merged.cases.push(lc);
      return;
    }
    if (typeof lc.personal_notes === "string" && lc.personal_notes.trim()) {
      if (!rc.personal_notes || !rc.personal_notes.trim()) {
        rc.personal_notes = lc.personal_notes;
      } else if (rc.personal_notes.trim() !== lc.personal_notes.trim() && !rc.personal_notes.includes(lc.personal_notes.trim())) {
        rc.personal_notes = `${rc.personal_notes.trim()}\n\n${lc.personal_notes.trim()}`;
      }
    }
    const existingPhotos = getCasePhotos(rc);
    const seenUrls = new Set(existingPhotos.map((p) => p.url));
    getCasePhotos(lc).forEach((lp) => {
      if (lp.url && !seenUrls.has(lp.url)) {
        existingPhotos.push(lp);
        seenUrls.add(lp.url);
      }
    });
    if (existingPhotos.length) {
      rc.photos = existingPhotos;
      syncLegacyPhotoFields(rc);
    }
  });

  if (!Array.isArray(merged.backlog_cases)) {
    merged.backlog_cases = Array.isArray(local.backlog_cases) ? local.backlog_cases : [];
  }
  if (local.pazza_group && typeof local.pazza_group === "object") {
    const rpg = merged.pazza_group || { identity_summary: "", identity_notes: "", tasks: [], associations: [] };
    const lpg = local.pazza_group;
    if (typeof lpg.identity_notes === "string" && lpg.identity_notes.trim()) {
      if (!rpg.identity_notes || !rpg.identity_notes.trim()) {
        rpg.identity_notes = lpg.identity_notes;
      } else if (rpg.identity_notes.trim() !== lpg.identity_notes.trim() && !rpg.identity_notes.includes(lpg.identity_notes.trim())) {
        rpg.identity_notes = `${rpg.identity_notes.trim()}\n\n${lpg.identity_notes.trim()}`;
      }
    }
    const rTaskMap = Object.fromEntries((rpg.tasks || []).map((t) => [t.id, t]));
    (lpg.tasks || []).forEach((lt) => {
      if (!lt || !lt.id) return;
      const rt = rTaskMap[lt.id];
      if (!rt) {
        rpg.tasks = rpg.tasks || [];
        rpg.tasks.push(lt);
      } else {
        if (typeof lt.done === "boolean") rt.done = lt.done;
        if (typeof lt.notes === "string" && lt.notes.trim()) {
          if (!rt.notes || !rt.notes.trim()) rt.notes = lt.notes;
          else if (rt.notes.trim() !== lt.notes.trim() && !rt.notes.includes(lt.notes.trim())) {
            rt.notes = `${rt.notes.trim()}\n\n${lt.notes.trim()}`;
          }
        }
      }
    });
    const rAssocMap = Object.fromEntries((rpg.associations || []).map((a) => [a.id, a]));
    (lpg.associations || []).forEach((la) => {
      if (!la || !la.id) return;
      const ra = rAssocMap[la.id];
      if (!ra) {
        rpg.associations = rpg.associations || [];
        rpg.associations.push(la);
      } else {
        if (typeof la.contacted === "boolean") ra.contacted = la.contacted;
        if (typeof la.notes === "string" && la.notes.trim()) {
          if (!ra.notes || !ra.notes.trim()) ra.notes = la.notes;
          else if (ra.notes.trim() !== la.notes.trim() && !ra.notes.includes(la.notes.trim())) {
            ra.notes = `${ra.notes.trim()}\n\n${la.notes.trim()}`;
          }
        }
      }
    });
    merged.pazza_group = rpg;
  }
  if (Array.isArray(merged.cases)) {
    merged.cases.sort((a, b) => caseChronoKey(a).localeCompare(caseChronoKey(b)));
  }
  return merged;
}

function renderPzLockScreen(errorMsg = "") {
  document.body.classList.add("pz-vault-locked");
  const statsEl = document.getElementById("archive-stats");
  if (statsEl) statsEl.textContent = "Archivio privato di gruppo · AES-256";
  const main = document.getElementById("main-view");
  if (!main) return;
  main.innerHTML = `
    <div class="pz-vault-card">
      <span class="matricola-num">ARCHIVIO PZ · ACCESSO GRUPPO</span>
      <h2>Sblocca Archivio I Dimenticati</h2>
      <p>Inserisci la password del gruppo per decifrare leggi, foto, casi e appunti su questo dispositivo.</p>
      <form class="form-grid" id="pz-unlock-form">
        <label style="color:#d6d3d1;">Password di gruppo
          <input id="pz-pass-input" type="password" autocomplete="current-password" required placeholder="Password..." />
        </label>
        <label class="pz-vault-check">
          <input id="pz-remember" type="checkbox" checked />
          <span>Ricorda su questo dispositivo</span>
        </label>
        <div class="pz-vault-error" id="pz-vault-error">${esc(errorMsg)}</div>
        <button class="pz-vault-btn" type="submit">Sblocca archivio</button>
      </form>
    </div>`;

  const form = document.getElementById("pz-unlock-form");
  const errEl = document.getElementById("pz-vault-error");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const pass = document.getElementById("pz-pass-input").value;
    const remember = document.getElementById("pz-remember").checked;
    errEl.textContent = "Decifratura in corso...";
    try {
      const res = await fetch("./pz-vault.enc.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("Impossibile scaricare i dati");
      const vault = await res.json();
      const remote = await decryptPzVault(vault, pass);
      sessionPzPass = pass;
      if (remember) {
        try {
          localStorage.setItem(LS_PZ_PASS_KEY, pass);
        } catch (err) {}
      }
      const cached = loadPzCloudCache();
      archive = cached ? mergePzCloudState(remote, cached) : remote;
      savePzCloudCache(archive);
      document.body.classList.remove("pz-vault-locked");
      trackPzUnlockEvent();
      render();
    } catch (err) {
      errEl.textContent = err && err.message === "Password errata" ? "Password errata, riprova." : "Password errata o rete assente.";
    }
  };
}

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getCasePhotos(c) {
  if (Array.isArray(c.photos) && c.photos.length) {
    return c.photos
      .filter((p) => p && typeof p.url === "string" && p.url.trim())
      .map((p) => ({ url: p.url.trim(), credit: String(p.credit || "").trim() }));
  }
  if (c.photo_url && String(c.photo_url).trim()) {
    return [{ url: String(c.photo_url).trim(), credit: String(c.photo_credit || "").trim() }];
  }
  return [];
}

function syncLegacyPhotoFields(c) {
  const photos = getCasePhotos(c);
  c.photos = photos;
  c.photo_url = photos[0] ? photos[0].url : "";
  c.photo_credit = photos[0] ? photos[0].credit : "";
}

function caseMatricolaCode(c, fallbackNum = 1) {
  const all = archive && Array.isArray(archive.cases) ? archive.cases : [];
  const idx = all.findIndex((x) => x.id === c.id);
  const seq = String((idx >= 0 ? idx : fallbackNum - 1) + 1).padStart(2, "0");
  return `MATR. ${c.year || "XXXX"} / ${seq}`;
}

function renderSourceLinks(sources) {
  return (sources || [])
    .map((item, i) => {
      const url = typeof item === "string" ? item : item && item.url;
      if (!url) return "";
      let label = typeof item === "object" && item && item.label ? item.label : "";
      if (!label) {
        try {
          label = new URL(url).hostname.replace(/^www\./, "");
        } catch (e) {
          label = `Fonte ${i + 1}`;
        }
      }
      return `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ↗</a>`;
    })
    .join("");
}

function getLawSources(m) {
  const out = [];
  const seen = new Set();
  const pushItem = (url, label) => {
    const cleanUrl = String(url || "").trim();
    if (!cleanUrl || seen.has(cleanUrl)) return;
    seen.add(cleanUrl);
    out.push({ url: cleanUrl, label: String(label || "").trim() });
  };
  if (Array.isArray(m.sources)) {
    m.sources.forEach((item) => {
      if (typeof item === "string") pushItem(item, "");
      else if (item && item.url) pushItem(item.url, item.label || "");
    });
  }
  if (m.official_url) {
    pushItem(m.official_url, m.official_label || "Fonte ufficiale");
  }
  return out;
}

function renderMatricolaCard(c, caseIndex = 1, stampText = "IMMAGINE NON PERVENUTA") {
  const matr = caseMatricolaCode(c, caseIndex);
  const place = [c.structure_type || "Archivio", c.city || ""].filter(Boolean).join(" · ");
  return `
    <div class="matricola-card">
      <div class="matricola-top">
        <span>ARCHIVIO PZ // FASCICOLO RISERVATO</span>
        <span class="matricola-num">${esc(matr)}</span>
      </div>
      <div class="matricola-frame">
        <span class="matricola-stamp">${esc(stampText)}</span>
        <span class="matricola-sub">IDENTITÀ CANCELLATA · ARCHIVIO NEGATO</span>
      </div>
      <div class="matricola-foot">
        <span>${esc(place)}</span>
        <span>${esc(c.year || "")}</span>
      </div>
    </div>`;
}

function formatStoryProse(text) {
  const raw = String(text || "").trim();
  if (!raw) return "";
  let blocks = raw
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  // If a single long investigative block has no manual breaks, split cleanly at a sentence midpoint for book readability
  if (blocks.length === 1 && blocks[0].length > 560) {
    const s = blocks[0];
    const target = Math.floor(s.length * 0.5);
    const re = /[.!?]\s+(?=[A-ZÀÈÉÌÒÙ«“])/g;
    let bestIdx = -1;
    let bestDist = Infinity;
    let m;
    while ((m = re.exec(s)) !== null) {
      const idx = m.index + 1;
      const dist = Math.abs(idx - target);
      if (idx > 180 && s.length - idx > 160 && dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    }
    if (bestIdx > 0) {
      blocks = [s.slice(0, bestIdx).trim(), s.slice(bestIdx).trim()];
    }
  }
  return blocks.map((p) => `<p>${esc(p)}</p>`).join("");
}

function shortLawLabel(title) {
  const s = String(title || "").trim();
  if (s.length <= 64) return s;
  return s.slice(0, 62).replace(/\s+\S*$/, "") + "…";
}

function renderPhotoCollage(c, caseIndex = 1) {
  const photos = getCasePhotos(c);
  const hero = photos[0] || null;
  const subs = photos.slice(1, 4);
  const extraCount = Math.max(0, photos.length - 4);

  return `
    <div class="case-visual-wrap">
      ${
        hero
          ? `<div class="story-gallery">
              <figure class="story-hero-tile" data-zoom-photo="${esc(c.id)}:0">
                <div class="story-hero-frame">
                  <img class="story-hero-img" src="${esc(hero.url)}" alt="${esc(c.name)}" loading="lazy" decoding="async" />
                  <span class="zoom-chip" aria-hidden="true">${photos.length > 1 ? `1 / ${photos.length} · Ingrandisci` : "Ingrandisci"}</span>
                </div>
                ${hero.credit ? `<figcaption class="story-hero-caption">${esc(hero.credit)}</figcaption>` : ""}
              </figure>
              ${
                subs.length
                  ? `<div class="story-sub-gallery count-${subs.length}">
                      ${subs
                        .map(
                          (ph, sIdx) => `
                        <div class="story-sub-tile" data-zoom-photo="${esc(c.id)}:${sIdx + 1}">
                          <img class="story-sub-img" src="${esc(ph.url)}" alt="${esc(c.name)}" loading="lazy" decoding="async" />
                          ${
                            sIdx === subs.length - 1 && extraCount > 0
                              ? `<div class="collage-caption">+${extraCount} altre foto</div>`
                              : ph.credit
                                ? `<div class="collage-caption">${esc(ph.credit)}</div>`
                                : ""
                          }
                        </div>`
                        )
                        .join("")}
                    </div>`
                  : ""
              }
            </div>`
          : renderMatricolaCard(c, caseIndex)
      }
      <div class="photo-btn-row">
        <button class="btn btn-xs" data-edit-photo="${esc(c.id)}" type="button">${
          photos.length ? `Gestisci foto (${photos.length})` : "+ Aggiungi foto"
        }</button>
      </div>
    </div>`;
}

function renderCaseNotes(c) {
  const hasNotes = Boolean((c.personal_notes || "").trim());
  return `
    <details class="notes-drawer"${hasNotes ? " open" : ""}>
      <summary>I miei appunti${hasNotes ? " · compilati" : ""}</summary>
      <textarea class="note-input" data-note-input="${esc(c.id)}" placeholder="Scrivi qui i tuoi appunti, spunti per l’installazione, domande o collegamenti...">${esc(c.personal_notes || "")}</textarea>
      <div class="note-actions">
        <button class="btn btn-xs primary" data-save-note="${esc(c.id)}" type="button">Salva appunti</button>
        <span class="save-feedback" data-note-status="${esc(c.id)}"></span>
      </div>
    </details>`;
}

function bindCaseInteractions(container) {
  container.querySelectorAll("[data-open-rep]").forEach((btn) => {
    btn.onclick = () => openReportReader(btn.dataset.openRep);
  });
  container.querySelectorAll("[data-edit-photo]").forEach((btn) => {
    btn.onclick = () => openPhotoModal(btn.dataset.editPhoto);
  });
  container.querySelectorAll("[data-zoom-photo]").forEach((tile) => {
    const [caseId, idxStr] = (tile.dataset.zoomPhoto || "").split(":");
    const idx = Number(idxStr) || 0;
    tile.onclick = () => openPhotoLightbox(caseId, idx);
    const img = tile.querySelector("img");
    if (img) {
      img.onerror = () => {
        const c = (archive.cases || []).find((x) => x.id === caseId) || { name: "", year: "" };
        if (tile.classList.contains("story-hero-tile")) {
          const gallery = tile.closest(".story-gallery");
          if (gallery) gallery.outerHTML = renderMatricolaCard(c, 1, "IMMAGINE NON DISPONIBILE");
        } else {
          tile.outerHTML = `<div class="story-sub-tile story-sub-missing"><span class="matricola-num" style="font-size:10px;">ANTEPRIMA NEGATA</span></div>`;
        }
      };
    }
  });
  container.querySelectorAll("[data-save-note]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.saveNote;
      const textarea = container.querySelector(`[data-note-input="${CSS.escape(id)}"]`);
      const statusEl = container.querySelector(`[data-note-status="${CSS.escape(id)}"]`);
      const target = (archive.cases || []).find((x) => x.id === id);
      if (!target || !textarea) return;
      target.personal_notes = textarea.value;
      await persistArchive(false);
      const summary = btn.closest("details")?.querySelector("summary");
      if (summary) {
        summary.textContent = target.personal_notes.trim() ? "I miei appunti · compilati" : "I miei appunti";
      }
      if (statusEl) {
        statusEl.textContent = "Salvato ✓";
        setTimeout(() => {
          statusEl.textContent = "";
        }, 2500);
      }
    };
  });
}

async function fetchArchive() {
  if (IS_PUBLIC) {
    document.body.classList.remove("pz-vault-locked");
    document.body.classList.add("pz-public-mode");
    const res = await fetch("./pz-public.json?t=" + Date.now(), { cache: "no-store" });
    archive = await res.json();
    render();
    return;
  }
  if (IS_CLOUD) {
    const pass = getSavedPzPass();
    if (!pass) {
      renderPzLockScreen();
      return;
    }
    document.body.classList.remove("pz-vault-locked");
    const cached = loadPzCloudCache();
    if (cached) {
      archive = cached;
      render();
    }
    try {
      const res = await fetch("./pz-vault.enc.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const vault = await res.json();
      let remote;
      try {
        remote = await decryptPzVault(vault, pass);
      } catch (decErr) {
        sessionPzPass = null;
        try {
          localStorage.removeItem(LS_PZ_PASS_KEY);
        } catch (e) {}
        renderPzLockScreen("Password aggiornata, reinseriscila.");
        return;
      }
      archive = cached ? mergePzCloudState(remote, cached) : remote;
      savePzCloudCache(archive);
      trackPzUnlockEvent();
      render();
    } catch (e) {
      if (!archive) {
        renderPzLockScreen("Riapri con connessione la prima volta per scaricare l’archivio cifrato.");
      }
    }
    return;
  }

  const res = await fetch("/api/archive");
  archive = await res.json();
  render();
}

async function persistArchive(shouldRender = true) {
  if (IS_CLOUD) {
    savePzCloudCache(archive);
    updateStats();
    if (shouldRender) render();
    return;
  }

  const res = await fetch("/api/archive", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(archive),
  });
  archive = await res.json();
  updateStats();
  if (shouldRender) render();
}

async function forceCloudRefresh() {
  await fetchArchive();
  if (!IS_CLOUD || !navigator.onLine) return;
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
    }
  } catch (e) {}
  window.location.reload();
}

function updateStats() {
  const el = document.getElementById("archive-stats");
  if (!el || !archive) return;
  const laws = (archive.legal_milestones || []).length;
  const caseList = archive.cases || [];
  const cases = caseList.length;
  const sigs = (archive.signatories_1973 || []).length;
  const reps = (archive.reports || []).length;
  const notesCount = (archive.notes_entries || []).length;
  const backlog = (archive.backlog_cases || []).length;
  const yrs = caseList.map((c) => Number(c.year) || 0).filter(Boolean);
  const rangeLabel = yrs.length
    ? Math.min(...yrs) === Math.max(...yrs)
      ? `${Math.min(...yrs)}`
      : `${Math.min(...yrs)}-${Math.max(...yrs)}`
    : `${archive.current_year_cursor || 1973}`;
  const notesPart = IS_PUBLIC ? "" : ` · ${notesCount} appunti`;
  el.textContent = `Scavo cronologico: ${rangeLabel} · ${cases} casi reali · ${laws} snodi giuridici${notesPart} · ${sigs} firmatari ’73 · ${reps} report${backlog ? ` · ${backlog} casi futuri in attesa` : ""}`;
}

function render() {
  if (!archive) return;
  updateStats();
  document.querySelectorAll(".nav-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === activeTab);
  });
  const main = document.getElementById("main-view");
  if (activeTab === "timeline") renderTimeline(main);
  else if (activeTab === "cases") renderCases(main);
  else if (activeTab === "notes") renderNotes(main);
  else if (activeTab === "act73") renderAct73(main);
  else if (activeTab === "reports") renderReports(main);
  else if (activeTab === "pazza") renderPazza(main);
}

function formatLawDocParagraphs(text) {
  const blocks = String(text || "")
    .trim()
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  return blocks
    .map((block) => {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length === 1 && (/^(Art\.|ART\.|Articolo\s+\d|CAPO\s+|TITOLO\s+|LEGGE\s+|CORTE\s+|DECRETO|REGIONE\s+|SENTENZA|ORDINANZA|COSTITUZIONE)/i.test(lines[0]) || (lines[0].length < 96 && lines[0] === lines[0].toUpperCase()))) {
        return `<p class="legal-doc-heading">${esc(lines[0])}</p>`;
      }
      return `<p>${lines.map((l) => esc(l)).join("<br />")}</p>`;
    })
    .join("");
}

function splitAtCleanBoundary(text, targetChars) {
  const clean = String(text || "").trim();
  if (clean.length <= targetChars) return { head: clean, tail: "" };
  // Prefer paragraph break near targetChars
  const minCut = Math.max(600, Math.floor(targetChars * 0.68));
  const maxCut = Math.min(clean.length, Math.floor(targetChars * 1.22));
  let cut = clean.lastIndexOf("\n\n", maxCut);
  if (cut < minCut) cut = clean.indexOf("\n\n", targetChars);
  if (cut < minCut || cut > maxCut + 600) {
    cut = clean.lastIndexOf("\n", maxCut);
  }
  if (cut < minCut) {
    cut = clean.lastIndexOf(". ", maxCut);
    if (cut >= minCut) cut += 1;
  }
  if (cut < minCut) cut = targetChars;
  return {
    head: clean.slice(0, cut).trim(),
    tail: clean.slice(cut).trim(),
  };
}

function renderOfficialLawSection(m, linkedCases, inDiptych) {
  const excerpt = String((m && m.full_text_excerpt) || "").trim();
  if (!excerpt) return "";
  if (!inDiptych) {
    return `<details class="legal-full-drawer">
      <summary>Testo integrale della norma</summary>
      <div class="legal-doc-prose">${formatLawDocParagraphs(excerpt)}</div>
    </details>`;
  }

  const cases = Array.isArray(linkedCases) ? linkedCases : [];
  const count = Math.max(1, cases.length);
  const artsLen = (m.key_articles || []).reduce((acc, a) => acc + String(a.text || "").length + 120, 0);
  const lawVis = 220 + String(m.on_paper || "").length + String(m.real_gap || "").length + artsLen + (count >= 2 ? count * 75 + 120 : 0);

  // Estimate visual height equivalent of paired stories on the right page so left and right stay naturally balanced
  const casesHeightEq = cases.reduce((acc, c) => {
    const photos = getCasePhotos(c);
    const visualEq = photos.length ? (photos.length > 1 ? 1320 : 900) : 500;
    const textEq = String(c.summary || "").length + String(c.legal_gap_note || "").length + String(c.outcome || "").length + 340;
    return acc + visualEq + textEq;
  }, 0);

  const targetLawEq = Math.max(2100, Math.round(casesHeightEq * 1.04));

  // If the law's on_paper + key_articles + real_gap already match or exceed the paired story column, keep full text neatly in a drawer
  if (lawVis >= targetLawEq - 260) {
    return `<details class="legal-full-drawer">
      <summary>Testo integrale completo della norma</summary>
      <div class="legal-doc-prose">${formatLawDocParagraphs(excerpt)}</div>
    </details>`;
  }

  const openBudget = Math.min(18000, Math.max(950, targetLawEq - lawVis));

  if (excerpt.length <= openBudget + 650) {
    return `<section class="legal-official-doc">
      <div class="law-mini-label">Testo ufficiale / Dispositivo integrale</div>
      <div class="legal-doc-prose">${formatLawDocParagraphs(excerpt)}</div>
    </section>`;
  }

  const { head, tail } = splitAtCleanBoundary(excerpt, openBudget);
  return `<section class="legal-official-doc">
    <div class="law-mini-label">Testo ufficiale della norma (estratto esteso)</div>
    <div class="legal-doc-prose">${formatLawDocParagraphs(head)}</div>
    ${
      tail
        ? `<details class="legal-full-drawer is-continuation">
            <summary>Continua il testo integrale completo della norma</summary>
            <div class="legal-doc-prose">${formatLawDocParagraphs(tail)}</div>
          </details>`
        : ""
    }
  </section>`;
}

function renderLawSheet(m, linkedCases = [], opts = {}) {
  const keyArticles = Array.isArray(m.key_articles) ? m.key_articles : [];
  const lawSources = getLawSources(m);
  const cnt = linkedCases.length;
  const inDiptych = Boolean(opts.inDiptych);
  const contextYear = opts.contextYear ? Number(opts.contextYear) : null;
  const isCrossYear = Boolean(inDiptych && contextYear && Number(m.year) !== contextYear);
  const isSelected = Boolean(opts.isSelected);
  const cardDomId = opts.domId || `law-card-${m.id}`;

  const jumpYear = !inDiptych && cnt ? Number(linkedCases[0].year || m.year || 0) : null;
  const linkedIndexHtml =
    inDiptych && cnt >= 2
      ? `<div class="law-linked-index">
          <div class="law-mini-label">Storie affiancate sotto questa norma (${cnt})</div>
          <ul class="law-linked-list">
            ${linkedCases
              .map(
                (c) => `<li><button class="law-linked-jump" data-scroll-case="${esc(c.id)}" type="button"><span class="ll-date">${esc(c.date || c.year || "")}</span><span class="ll-name">${esc(c.name)}</span></button></li>`
              )
              .join("")}
          </ul>
        </div>`
      : "";

  return `
    <article class="law-sheet${inDiptych ? " in-diptych" : ""}${isSelected ? " is-selected" : ""}" id="${esc(cardDomId)}" data-law-id="${esc(m.id)}">
      <div class="law-sheet-top">
        <div class="law-sheet-badges">
          ${
            isCrossYear
              ? `<span class="badge law-cross">Norma vigente dal ${esc(m.year)} · applicata nel ${esc(contextYear)}</span>`
              : `<span class="badge law">${esc(m.year || "")}${m.type ? ` · ${esc(m.type)}` : ""}</span>`
          }
          ${isCrossYear && m.type ? `<span class="badge">${esc(m.type)}</span>` : ""}
        </div>
        ${
          inDiptych
            ? `<span class="law-pair-count">✦ ${cnt} ${cnt === 1 ? "storia affiancata" : "storie affiancate"}</span>`
            : cnt
              ? `<button class="law-link-pill" data-jump-case-year="${esc(jumpYear)}" data-jump-case-id="${esc(linkedCases[0].id)}" type="button">${cnt} ${cnt === 1 ? "storia" : "storie"} (${esc(jumpYear)}) →</button>`
              : `<span class="badge">Cornice normativa</span>`
        }
      </div>
      <h3 class="law-sheet-title">${esc(m.title)}</h3>
      ${
        m.on_paper
          ? `<div class="law-section-block">
              <div class="law-mini-label">Sulla carta</div>
              <p class="law-paper-text">${esc(m.on_paper)}</p>
            </div>`
          : ""
      }
      ${
        keyArticles.length
          ? `<div class="legal-articles">
              ${keyArticles
                .map(
                  (art) => `
                <article class="legal-article">
                  <div class="legal-ref">${esc(art.ref || "Articolo chiave")}</div>
                  <p class="legal-quote">${esc(art.text || "")}</p>
                </article>`
                )
                .join("")}
            </div>`
          : ""
      }
      ${
        m.real_gap
          ? `<div class="law-gap-strip">
              <div class="law-gap-label">Scarto nella realtà</div>
              <p>${esc(m.real_gap)}</p>
            </div>`
          : ""
      }
      ${renderOfficialLawSection(m, linkedCases, inDiptych)}
      ${linkedIndexHtml}
      <div class="law-sheet-foot">
        ${
          lawSources.length
            ? `<div class="links-list legal-links">${renderSourceLinks(lawSources)}</div>`
            : ""
        }
        ${
          inDiptych
            ? `<div class="law-diptych-colophon">⚖ ${esc(m.year || "")} · ${esc(shortLawLabel(m.title))} ↔ ${cnt} ${cnt === 1 ? "storia" : "storie"} nel ${esc(contextYear || m.year || "")}</div>`
            : ""
        }
      </div>
    </article>`;
}

function renderStorySheet(c, law, caseIndex = 1, opts = {}) {
  const isHighlighted = Boolean(opts.isHighlighted);
  const inDiptych = Boolean(opts.inDiptych);
  const pairDomId = opts.pairDomId || "";
  const place = [c.structure_name || c.structure_type || "", c.city || ""].filter(Boolean).join(" · ");
  return `
    <article class="story-sheet${inDiptych ? " in-diptych" : ""}${isHighlighted ? " is-highlighted" : ""}" id="case-card-${esc(c.id)}" data-case-law="${esc(c.legal_milestone_id || "")}">
      ${renderPhotoCollage(c, caseIndex)}
      <div class="story-body">
        <div class="story-meta-row">
          <span class="badge acc">${esc(c.date || c.year || "?")}</span>
          ${c.structure_type ? `<span class="badge">${esc(c.structure_type)}</span>` : ""}
          ${
            law
              ? inDiptych
                ? `<button class="story-law-bridge" data-focus-pair="${esc(pairDomId)}" type="button" title="Mostra o evidenzia la norma affiancata">⚖ ${esc(law.year)} · ${esc(shortLawLabel(law.title))}</button>`
                : `<button class="story-law-bridge" data-jump-case-year="${esc(c.year || law.year || "")}" data-jump-case-id="${esc(c.id)}" type="button" title="Apri nel dittico Legge vs Realtà">⚖ ${esc(law.year)} · ${esc(shortLawLabel(law.title))}</button>`
              : ""
          }
        </div>
        <h3 class="story-title">${esc(c.name)}${c.age ? ` <span class="story-age">(${esc(c.age)})</span>` : ""}</h3>
        ${place ? `<div class="story-place">${esc(place)}</div>` : ""}
        <div class="story-prose">${formatStoryProse(c.summary || "")}</div>
        ${
          c.legal_gap_note
            ? `<div class="story-gap-box">
                <div class="story-gap-label">Scarto Legge vs Realtà</div>
                <p>${esc(c.legal_gap_note)}</p>
              </div>`
            : ""
        }
        ${
          c.outcome
            ? `<div class="story-outcome"><strong>Esito:</strong> ${esc(c.outcome)}</div>`
            : ""
        }
        <div class="story-foot">
          <div class="links-list">
            ${renderSourceLinks(c.sources)}
            ${c.report_file ? `<button class="btn btn-xs" data-open-rep="${esc(c.report_file)}" type="button">Apri report</button>` : ""}
          </div>
          ${renderCaseNotes(c)}
        </div>
      </div>
    </article>`;
}

function caseChronoKey(c) {
  return String(c.date || c.year || "9999");
}

function renderTimeline(main) {
  const allLaws = [...(archive.legal_milestones || [])].sort((a, b) => (a.year || 0) - (b.year || 0));
  const allCases = [...(archive.cases || [])].sort((a, b) => caseChronoKey(a).localeCompare(caseChronoKey(b)));
  const lawById = Object.fromEntries(allLaws.map((l) => [l.id, l]));

  const caseYears = allCases.map((c) => Number(c.year) || 0).filter(Boolean);
  const minCaseYear = caseYears.length ? Math.min(...caseYears) : (archive.current_year_cursor || 1973);
  const maxCaseYear = caseYears.length ? Math.max(...caseYears) : (archive.current_year_cursor || 1973);
  const firstLawYear = allLaws.length ? allLaws[0].year : 1973;
  const lastLawYear = allLaws.length ? allLaws[allLaws.length - 1].year : 2022;

  const scopeLaws = timelineScope === "all" ? allLaws : allLaws.filter((m) => (m.year || 0) <= maxCaseYear);
  const yearsSet = new Set();
  scopeLaws.forEach((m) => { if (m.year) yearsSet.add(Number(m.year)); });
  allCases.forEach((c) => { if (c.year && (timelineScope === "all" || Number(c.year) <= maxCaseYear)) yearsSet.add(Number(c.year)); });
  const years = [...yearsSet].sort((a, b) => a - b);

  if (timelineYearFilter !== "all" && !years.includes(Number(timelineYearFilter))) {
    timelineYearFilter = "all";
  }

  const visibleYears = timelineYearFilter === "all" ? years : [Number(timelineYearFilter)];
  const scopeLabel = minCaseYear === maxCaseYear ? `${minCaseYear}` : `${minCaseYear}-${maxCaseYear}`;

  const yearBarHtml = `
    <div class="book-toolbar">
      <div class="year-ribbon" role="navigation" aria-label="Salta all'anno">
        <button class="year-pill${timelineYearFilter === "all" ? " active" : ""}" data-year-filter="all" type="button">Tutti (${esc(scopeLabel)})</button>
        ${years
          .map((yr) => {
            const cCnt = allCases.filter((c) => Number(c.year) === yr).length;
            const lCnt = scopeLaws.filter((l) => Number(l.year) === yr).length;
            const isAct = String(timelineYearFilter) === String(yr);
            return `<button class="year-pill${isAct ? " active" : ""}" data-year-filter="${yr}" type="button"><span>${yr}</span><small>${lCnt}/${cCnt}</small></button>`;
          })
          .join("")}
      </div>
      <div class="book-toolbar-right">
        <div class="mobile-layout-switch" role="group" aria-label="Vista mobile Legge e Storia">
          <button class="mls-btn${mobileBookMode === "side" ? " active" : ""}" data-mobile-mode="side" type="button">◫ Affiancate</button>
          <button class="mls-btn${mobileBookMode === "stack" ? " active" : ""}" data-mobile-mode="stack" type="button">▤ Impilate</button>
        </div>
        <button class="btn btn-xs${timelineScope === "all" ? " primary" : ""}" data-tl-scope="${timelineScope === "all" ? "active" : "all"}" type="button">${
          timelineScope === "all" ? `Solo scavo (${esc(scopeLabel)})` : `+ Cornice ${esc(firstLawYear)}-${esc(lastLawYear)}`
        }</button>
      </div>
    </div>`;

  const chaptersHtml = visibleYears
    .map((yr) => {
      const yrOwnLaws = scopeLaws.filter((l) => Number(l.year) === yr);
      const yrCases = allCases.filter((c) => Number(c.year) === yr);

      // Group every story of this year directly with its corresponding historical law
      const pairGroups = [];
      const groupByLawId = new Map();
      yrCases.forEach((c) => {
        const lid = c.legal_milestone_id || "__unlinked__";
        if (!groupByLawId.has(lid)) {
          const grp = { lawId: lid, law: lawById[lid] || null, cases: [] };
          groupByLawId.set(lid, grp);
          pairGroups.push(grp);
        }
        groupByLawId.get(lid).cases.push(c);
      });

      const pairedLawIds = new Set(pairGroups.map((g) => g.lawId));
      const contextYrLaws = yrOwnLaws.filter((l) => !pairedLawIds.has(l.id));

      const diptychsHtml = pairGroups
        .map((grp, gIdx) => {
          const pairDomId = `diptych-${yr}-${gIdx + 1}`;
          const law = grp.law;
          const isOpenMobile = Boolean(mobileYearPane[pairDomId]);
          const isCrossYear = Boolean(law && Number(law.year) !== yr);
          const mobilePreview = law ? shortLawLabel(law.on_paper || law.real_gap || "") : "";

          return `
            <div class="diptych-pair${grp.cases.length > 1 ? " is-multi" : " is-single"}${isOpenMobile ? " is-mobile-law-open" : ""}" id="${esc(pairDomId)}" data-pair-law="${esc(grp.lawId)}">
              <div class="diptych-mobile-law-bar">
                <button class="mobile-law-toggle" data-toggle-mobile-law="${esc(pairDomId)}" type="button" aria-expanded="${isOpenMobile ? "true" : "false"}">
                  <div class="mlt-head">
                    <span class="mlt-kicker">⚖ ${
                      law
                        ? isCrossYear
                          ? `Norma del ${esc(law.year)} · applicata nel ${yr}`
                          : `Norma storica · ${yr}`
                        : "Norma storica"
                    }</span>
                    <span class="mlt-cta">${isOpenMobile ? "Chiudi norma ▴" : "Leggi legge e articoli ▾"}</span>
                  </div>
                  <div class="mlt-title">${esc(law ? law.title : "Norma non associata")}</div>
                  ${mobilePreview ? `<div class="mlt-preview">${esc(mobilePreview)}</div>` : ""}
                </button>
              </div>

              <div class="diptych-law-col">
                ${
                  law
                    ? renderLawSheet(law, grp.cases, {
                        inDiptych: true,
                        contextYear: yr,
                        domId: `law-card-${yr}-${law.id}`,
                      })
                    : `<div class="col-empty">Norma storica non ancora associata a questo caso.</div>`
                }
              </div>

              <div class="diptych-cases-col">
                ${grp.cases
                  .map((c, cIdx) =>
                    renderStorySheet(c, law, cIdx + 1, {
                      inDiptych: true,
                      pairDomId,
                    })
                  )
                  .join("")}
              </div>
            </div>`;
        })
        .join("");

      const contextHtml = contextYrLaws.length
        ? yrCases.length
          ? `<details class="context-laws-drawer">
              <summary>⚖ Altre norme di contesto del ${yr} (${contextYrLaws.length} senza storia diretta in questo anno)</summary>
              <div class="context-laws-grid">
                ${contextYrLaws
                  .map((m) => {
                    const linkedAny = allCases.filter((c) => c.legal_milestone_id === m.id);
                    return renderLawSheet(m, linkedAny, { inDiptych: false, domId: `law-ctx-${yr}-${m.id}` });
                  })
                  .join("")}
              </div>
            </details>`
          : `<div class="context-laws-open">
              <div class="col-empty" style="margin-bottom:14px;">Anno non ancora scavato sul lato cronaca: le storie collegate a queste norme arriveranno nei prossimi report delle 07:00.</div>
              <div class="context-laws-grid">
                ${contextYrLaws
                  .map((m) => {
                    const linkedAny = allCases.filter((c) => c.legal_milestone_id === m.id);
                    return renderLawSheet(m, linkedAny, { inDiptych: false, domId: `law-ctx-${yr}-${m.id}` });
                  })
                  .join("")}
              </div>
            </div>`
        : "";

      return `
        <section class="year-chapter" id="year-chapter-${yr}" data-year="${yr}">
          <header class="year-chapter-head">
            <div class="year-chapter-title-row">
              <span class="year-stamp">${yr}</span>
              <div class="year-chapter-meta">
                ${
                  pairGroups.length
                    ? `<span class="yc-count is-law">${pairGroups.length} ${pairGroups.length === 1 ? "dittico" : "dittici"} Legge ↔ Storia</span>
                       <span class="yc-sep">·</span>
                       <span class="yc-count is-case">${yrCases.length} ${yrCases.length === 1 ? "storia" : "storie"}</span>`
                    : `<span class="yc-count is-law">${yrOwnLaws.length} ${yrOwnLaws.length === 1 ? "norma di cornice" : "norme di cornice"}</span>`
                }
                ${
                  pairGroups.length && contextYrLaws.length
                    ? `<span class="yc-sep">·</span><span class="yc-muted">+${contextYrLaws.length} norme di contesto</span>`
                    : ""
                }
              </div>
            </div>
          </header>

          ${
            pairGroups.length
              ? `<div class="diptych-col-headers" aria-hidden="true">
                  <div class="col-kicker is-law">La Legge sulla carta · Norma storica corrispondente</div>
                  <div class="col-kicker is-case">La Realtà dei corpi · I Dimenticati · ${yr}</div>
                </div>
                <div class="diptych-stack">${diptychsHtml}</div>`
              : ""
          }
          ${contextHtml}
        </section>`;
    })
    .join("");

  main.innerHTML = visibleYears.length
    ? `${yearBarHtml}<div class="book-chapters is-mobile-${esc(mobileBookMode)}">${chaptersHtml}</div>`
    : `${yearBarHtml}<div class="empty">Nessuno snodo giuridico ancora inserito.</div>`;

  main.querySelectorAll("[data-mobile-mode]").forEach((btn) => {
    btn.onclick = () => {
      const nextMode = btn.dataset.mobileMode === "stack" ? "stack" : "side";
      if (nextMode === mobileBookMode) return;
      mobileBookMode = nextMode;
      try {
        localStorage.setItem(LS_PZ_MOBILE_MODE_KEY, mobileBookMode);
      } catch (e) {}
      render();
    };
  });

  main.querySelectorAll("[data-year-filter]").forEach((btn) => {
    btn.onclick = () => {
      timelineYearFilter = btn.dataset.yearFilter;
      selectedLawId = null;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
  });

  main.querySelectorAll("[data-tl-scope]").forEach((btn) => {
    btn.onclick = () => {
      timelineScope = btn.dataset.tlScope === "all" ? "all" : "active";
      selectedLawId = null;
      render();
    };
  });

  main.querySelectorAll("[data-toggle-mobile-law]").forEach((btn) => {
    btn.onclick = () => {
      const pid = btn.dataset.toggleMobileLaw;
      const pairEl = document.getElementById(pid);
      if (!pairEl) return;
      const isOpen = pairEl.classList.toggle("is-mobile-law-open");
      mobileYearPane[pid] = isOpen;
      btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      const cta = btn.querySelector(".mlt-cta");
      if (cta) cta.textContent = isOpen ? "Chiudi norma ▴" : "Leggi legge e articoli ▾";
    };
  });

  main.querySelectorAll("[data-focus-pair]").forEach((btn) => {
    btn.onclick = () => {
      const pid = btn.dataset.focusPair;
      const pairEl = document.getElementById(pid);
      if (!pairEl) return;
      if (window.innerWidth < 960 && mobileBookMode === "stack") {
        pairEl.classList.add("is-mobile-law-open");
        mobileYearPane[pid] = true;
        const toggleBtn = pairEl.querySelector("[data-toggle-mobile-law]");
        if (toggleBtn) {
          toggleBtn.setAttribute("aria-expanded", "true");
          const cta = toggleBtn.querySelector(".mlt-cta");
          if (cta) cta.textContent = "Chiudi norma ▴";
        }
        pairEl.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        const lawCard = pairEl.querySelector(".law-sheet");
        if (lawCard) {
          lawCard.classList.add("is-selected");
          lawCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
          setTimeout(() => lawCard.classList.remove("is-selected"), 1600);
        }
      }
    };
  });

  main.querySelectorAll("[data-scroll-case]").forEach((btn) => {
    btn.onclick = () => {
      const cid = btn.dataset.scrollCase;
      const target = document.getElementById(`case-card-${cid}`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.add("is-highlighted");
        setTimeout(() => target.classList.remove("is-highlighted"), 1600);
      }
    };
  });

  main.querySelectorAll("[data-jump-case-id]").forEach((btn) => {
    btn.onclick = () => {
      const yr = btn.dataset.jumpCaseYear;
      const cid = btn.dataset.jumpCaseId;
      if (yr && timelineYearFilter !== "all" && String(timelineYearFilter) !== String(yr)) {
        timelineYearFilter = String(yr);
        render();
      }
      const target = document.getElementById(`case-card-${cid}`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.add("is-highlighted");
        setTimeout(() => target.classList.remove("is-highlighted"), 1800);
      }
    };
  });

  bindCaseInteractions(main);
}

function renderNotesListHtml() {
  const entries = [...(archive.notes_entries || [])].sort((a, b) =>
    String(b.updated_at || b.created_at || "").localeCompare(String(a.updated_at || a.created_at || ""))
  );
  const casesById = Object.fromEntries((archive.cases || []).map((c) => [c.id, c]));
  const q = notesQuery.trim().toLowerCase();

  const filteredEntries = entries.filter((n) => {
    if (!q) return true;
    const hay = `${n.title || ""} ${n.tag || ""} ${n.author || ""} ${n.body || ""}`.toLowerCase();
    return hay.includes(q);
  });

  const entriesHtml = filteredEntries.length
    ? filteredEntries
        .map((n) => {
          const linkedCase = n.linked_case_id ? casesById[n.linked_case_id] : null;
          const dateLabel = (n.updated_at || n.created_at || "").slice(0, 10);
          return `
        <article class="note-card">
          <div class="note-card-head">
            <div>
              <div class="badge-row" style="margin-bottom:6px;">
                ${n.tag ? `<span class="badge">${esc(n.tag)}</span>` : ""}
                ${n.author ? `<span class="badge">${esc(n.author)}</span>` : ""}
                ${dateLabel ? `<span class="badge">${esc(dateLabel)}</span>` : ""}
                ${linkedCase ? `<span class="badge acc">${esc(linkedCase.year)} · ${esc(linkedCase.name)}</span>` : ""}
              </div>
              <h3 style="margin:0; font-size:18px;">${esc(n.title)}</h3>
            </div>
            <div style="display:flex; gap:6px;">
              <button class="btn btn-xs" data-edit-note="${esc(n.id)}" type="button">Modifica</button>
              <button class="btn btn-xs" data-del-note="${esc(n.id)}" type="button">Elimina</button>
            </div>
          </div>
          <p class="note-body">${esc(n.body || "")}</p>
        </article>`;
        })
        .join("")
    : `<div class="empty">${
        q
          ? "Nessuna scheda appunti corrisponde alla ricerca."
          : "Nessuna scheda ancora salvata. Clicca su «+ Nuova nota» per creare una scheda dedicata, oppure scrivi direttamente nel Quaderno libero qui sopra."
      }</div>`;

  const caseNotesList = (archive.cases || []).filter((c) => {
    const txt = (c.personal_notes || "").trim();
    if (!txt) return false;
    if (!q) return true;
    const hay = `${c.name || ""} ${c.year || ""} ${txt}`.toLowerCase();
    return hay.includes(q);
  });

  const caseNotesHtml = caseNotesList.length
    ? `<div style="margin-top:8px; display:flex; flex-direction:column; gap:12px;">
        <h2 style="margin:6px 0 0; font-size:18px;">Appunti scritti sui singoli casi (${caseNotesList.length})</h2>
        ${caseNotesList
          .map(
            (c) => `
          <article class="card">
            <div class="badge-row" style="margin-bottom:6px;">
              <span class="badge acc">${esc(c.date || c.year || "?")}</span>
              ${c.city ? `<span class="badge">${esc(c.city)}</span>` : ""}
            </div>
            <h3 style="margin:0 0 6px; font-size:17px;">${esc(c.name)}</h3>
            <textarea class="note-input" data-case-note-input="${esc(c.id)}">${esc(c.personal_notes || "")}</textarea>
            <div class="note-actions">
              <button class="btn btn-xs primary" data-save-case-note="${esc(c.id)}" type="button">Salva appunti</button>
              <span class="save-feedback" data-case-note-status="${esc(c.id)}"></span>
            </div>
          </article>`
          )
          .join("")}
      </div>`
    : "";

  return entriesHtml + caseNotesHtml;
}

function bindNotesListHandlers(container) {
  container.querySelectorAll("[data-edit-note]").forEach((btn) => {
    btn.onclick = () => openNoteModal(btn.dataset.editNote);
  });
  container.querySelectorAll("[data-del-note]").forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.delNote;
      archive.notes_entries = (archive.notes_entries || []).filter((n) => n.id !== id);
      persistArchive();
    };
  });
  container.querySelectorAll("[data-save-case-note]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.saveCaseNote;
      const ta = container.querySelector(`[data-case-note-input="${CSS.escape(id)}"]`);
      const st = container.querySelector(`[data-case-note-status="${CSS.escape(id)}"]`);
      const target = (archive.cases || []).find((c) => c.id === id);
      if (!target || !ta) return;
      target.personal_notes = ta.value;
      await persistArchive(false);
      if (st) {
        st.textContent = "Salvato ✓";
        setTimeout(() => {
          st.textContent = "";
        }, 2500);
      }
    };
  });
}

function renderNotes(main) {
  main.innerHTML = `
    <section class="notes-pad-card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:6px;">
        <strong style="font-size:16px; color:#92400e;">Quaderno libero</strong>
        <span style="font-size:12px; color:#78350f;">Appunti condivisibili del progetto</span>
      </div>
      <textarea class="note-input" id="free-pad-input" placeholder="Scrivi qui liberamente idee, spunti per l’installazione, riflessioni, scalette di gruppo...">${esc(archive.project_notes || "")}</textarea>
      <div class="note-actions">
        <button class="btn primary" id="btn-save-free-pad" type="button">Salva quaderno</button>
        <span class="save-feedback" id="free-pad-status"></span>
      </div>
    </section>

    <div class="notes-toolbar">
      <input id="q-notes" placeholder="Cerca nei tuoi appunti..." value="${esc(notesQuery)}" />
      <button class="btn primary" id="btn-new-note" type="button">+ Nuova nota</button>
    </div>

    <div id="notes-list-container" style="display:flex; flex-direction:column; gap:12px;">
      ${renderNotesListHtml()}
    </div>
  `;

  const savePadBtn = document.getElementById("btn-save-free-pad");
  if (savePadBtn) {
    savePadBtn.onclick = async () => {
      const ta = document.getElementById("free-pad-input");
      const st = document.getElementById("free-pad-status");
      if (!ta) return;
      archive.project_notes = ta.value;
      await persistArchive(false);
      if (st) {
        st.textContent = "Salvato ✓";
        setTimeout(() => {
          st.textContent = "";
        }, 2500);
      }
    };
  }

  document.getElementById("btn-new-note").onclick = () => openNoteModal(null);

  const listWrap = document.getElementById("notes-list-container");
  document.getElementById("q-notes").oninput = (e) => {
    notesQuery = e.target.value;
    listWrap.innerHTML = renderNotesListHtml();
    bindNotesListHandlers(listWrap);
  };
  bindNotesListHandlers(listWrap);
}

function renderCases(main) {
  const laws = archive.legal_milestones || [];
  const lawById = Object.fromEntries(laws.map((l) => [l.id, l]));
  const structs = [...new Set((archive.cases || []).map((c) => c.structure_type).filter(Boolean))];

  const filtered = (archive.cases || []).filter((c) => {
    if (filterLaw !== "all" && c.legal_milestone_id !== filterLaw) return false;
    if (filterStructure !== "all" && c.structure_type !== filterStructure) return false;
    if (searchQuery) {
      const hay = `${c.name} ${c.city} ${c.structure_name} ${c.summary} ${c.legal_gap_note} ${c.personal_notes || ""}`.toLowerCase();
      if (!hay.includes(searchQuery.toLowerCase())) return false;
    }
    return true;
  }).sort((a, b) => caseChronoKey(a).localeCompare(caseChronoKey(b)));

  main.innerHTML = `
    <div class="filters">
      <input id="q-search" placeholder="Cerca nome, città, manicomio, appunti..." value="${esc(searchQuery)}" />
      <select id="f-law">
        <option value="all">Tutte le leggi / periodi</option>
        ${laws.map((l) => `<option value="${esc(l.id)}"${filterLaw === l.id ? " selected" : ""}>${esc(l.year)} · ${esc(l.title)}</option>`).join("")}
      </select>
      <select id="f-struct">
        <option value="all">Tutte le strutture</option>
        ${structs.map((s) => `<option value="${esc(s)}"${filterStructure === s ? " selected" : ""}>${esc(s)}</option>`).join("")}
      </select>
    </div>
    ${
      filtered.length
        ? `<div class="cases-feed">${filtered
            .map((c, idx) => renderStorySheet(c, lawById[c.legal_milestone_id], idx + 1))
            .join("")}</div>`
        : `<div class="empty">Nessun caso archiviato con questo filtro. Ogni mattina alle 07:00 arrivano 2-5 storie documentate dal 1973 in poi.</div>`
    }
  `;

  document.getElementById("q-search").oninput = (e) => {
    searchQuery = e.target.value;
    render();
  };
  document.getElementById("f-law").onchange = (e) => {
    filterLaw = e.target.value;
    render();
  };
  document.getElementById("f-struct").onchange = (e) => {
    filterStructure = e.target.value;
    render();
  };
  main.querySelectorAll("[data-jump-case-id]").forEach((btn) => {
    btn.onclick = () => {
      const yr = btn.dataset.jumpCaseYear;
      const cid = btn.dataset.jumpCaseId;
      activeTab = "timeline";
      timelineYearFilter = yr ? String(yr) : "all";
      render();
      const targetCase = document.getElementById(`case-card-${cid}`);
      if (targetCase) {
        targetCase.scrollIntoView({ behavior: "smooth", block: "center" });
        targetCase.classList.add("is-highlighted");
        setTimeout(() => targetCase.classList.remove("is-highlighted"), 1800);
      }
    };
  });
  bindCaseInteractions(main);
}

function renderAct73(main) {
  const sigs = archive.signatories_1973 || [];
  const docs = archive.act_docs || [];
  main.innerHTML = `
    <div class="card" style="border-left-color:#1e3a8a;">
      <h2 style="margin:0 0 6px;">Atto Notarile di Psichiatria Democratica (Ottobre 1973)</h2>
      <p style="margin:0; font-family:sans-serif; font-size:13.5px; color:#57534e;">
        Spazio dedicato alla ricostruzione dei firmatari dell’atto costitutivo del 1973 e delle storie documentate dei loro familiari ricoverati in manicomio.
      </p>
    </div>
    ${
      sigs.length
        ? sigs
            .map(
              (s) => `
        <article class="card">
          <h3 style="margin:0 0 4px;">${esc(s.name)}</h3>
          ${
            s.role || s.dates
              ? `<div class="badge-row" style="margin-bottom:6px;">
                  ${s.dates ? `<span class="badge law">${esc(s.dates)}</span>` : ""}
                  ${s.role ? `<span class="badge">${esc(s.role)}</span>` : ""}
                </div>`
              : ""
          }
          <p style="margin:0 0 6px; font-size:14.5px; line-height:1.5;">${esc(s.story || "")}</p>
          ${
            s.family_story
              ? `<div class="family-box"><strong>Famiglia e parenti documentati:</strong> ${esc(s.family_story)}</div>`
              : ""
          }
          <div class="links-list">${renderSourceLinks(s.sources)}</div>
        </article>`
            )
            .join("")
        : `<div class="empty">Archivio dei firmatari del 1973 pronto in <code>progetto-dimenticati/atto-notarile-1973/</code>. Quando vuoi iniziare ad analizzarlo, lo popoliamo subito.</div>`
    }
    ${
      docs.length
        ? `<div class="card"><h3>Documenti salvati (${docs.length})</h3><div class="links-list">${docs.map((d) => `<button class="btn" data-open-rep="${esc(d.path)}" type="button">${esc(d.name)}</button>`).join("")}</div></div>`
        : ""
    }
  `;
  main.querySelectorAll("[data-open-rep]").forEach((btn) => {
    btn.onclick = () => openReportReader(btn.dataset.openRep);
  });
}

function renderReports(main) {
  const reps = archive.reports || [];
  main.innerHTML = reps.length
    ? reps
        .map(
          (r) => `
      <div class="card" style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
        <div>
          <strong style="font-size:16px;">${esc(r.name)}</strong>
          <div style="font-family:sans-serif; font-size:12px; color:#57534e;">${esc(r.path)}</div>
        </div>
        <button class="btn primary" data-open-rep="${esc(r.path)}" type="button">Leggi report</button>
      </div>`
        )
        .join("")
    : `<div class="empty">Nessun report giornaliero ancora generato. Il primo arriverà alle 07:00 oppure puoi avviare una prova in chat.</div>`;

  main.querySelectorAll("[data-open-rep]").forEach((btn) => {
    btn.onclick = () => openReportReader(btn.dataset.openRep);
  });
}

function ensurePazzaGroup() {
  if (!archive.pazza_group || typeof archive.pazza_group !== "object") {
    archive.pazza_group = { identity_summary: "", identity_notes: "", tasks: [], associations: [] };
  }
  archive.pazza_group.tasks = archive.pazza_group.tasks || [];
  archive.pazza_group.associations = archive.pazza_group.associations || [];
  return archive.pazza_group;
}

function openAddPazzaTaskModal(section = "todo") {
  openModal(
    "Aggiungi punto al report di gruppo",
    `<form class="form-grid" id="f-pazza-task">
      <label>Sezione
        <select id="pzt-sec">
          <option value="todo"${section === "todo" ? " selected" : ""}>Quello che ci manca da fare</option>
          <option value="done"${section === "done" ? " selected" : ""}>Quello che abbiamo fatto</option>
        </select>
      </label>
      <label>Titolo / attività <input id="pzt-title" required placeholder="Es. Preparare 3 domande per UNASAM..." /></label>
      <label>Appunti iniziali (opzionale) <textarea id="pzt-notes" placeholder="Dettagli, chi se ne occupa, scadenza..."></textarea></label>
      <button class="btn primary" type="submit" style="padding:10px;">Salva punto</button>
    </form>`
  );
  document.getElementById("f-pazza-task").onsubmit = (e) => {
    e.preventDefault();
    const sec = document.getElementById("pzt-sec").value;
    const title = document.getElementById("pzt-title").value.trim();
    const notes = document.getElementById("pzt-notes").value;
    if (!title) return;
    const pg = ensurePazzaGroup();
    pg.tasks.push({
      id: "pzg-" + Date.now(),
      section: sec,
      title,
      done: sec === "done",
      notes,
    });
    closeModal();
    persistArchive();
  };
}

function renderPazza(main) {
  const pg = ensurePazzaGroup();
  const doneTasks = pg.tasks.filter((t) => t.section === "done");
  const todoTasks = pg.tasks.filter((t) => t.section !== "done");
  const coreAssocs = pg.associations.filter((a) => !a.extra);
  const extraAssocs = pg.associations.filter((a) => a.extra);
  const hasIdNotes = Boolean((pg.identity_notes || "").trim());

  const renderTaskRow = (t) => {
    const hasNotes = Boolean((t.notes || "").trim());
    return `
      <div class="pazza-task-item ${t.done ? "is-done" : ""}">
        <button class="pazza-check-btn" data-pz-task="${esc(t.id)}" type="button">
          <span class="pazza-check-box">${t.done ? "✓" : ""}</span>
          <span class="pazza-task-title">${esc(t.title)}</span>
        </button>
        <details class="notes-drawer"${hasNotes ? " open" : ""}>
          <summary>Appunti${hasNotes ? " · compilati" : ""}</summary>
          <textarea class="note-input" data-pz-task-note="${esc(t.id)}" placeholder="Scrivi qui appunti, chi se ne occupa, link o decisioni...">${esc(t.notes || "")}</textarea>
          <div class="note-actions">
            <button class="btn btn-xs primary" data-pz-save-task="${esc(t.id)}" type="button">Salva appunti</button>
            <span class="save-feedback" data-pz-task-status="${esc(t.id)}"></span>
          </div>
        </details>
      </div>`;
  };

  const renderAssocCard = (a) => {
    const hasNotes = Boolean((a.notes || "").trim());
    const isDirectEmail = a.email && !a.email.includes(" ") && a.email.includes("@");
    return `
      <article class="pazza-assoc-card ${a.contacted ? "is-contacted" : ""}">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
          <div style="display:flex; align-items:center; gap:9px;">
            <button class="pazza-check-box" data-pz-assoc="${esc(a.id)}" type="button" title="Segna contattata" style="cursor:pointer;">${a.contacted ? "✓" : ""}</button>
            <div>
              <strong style="font-size:15px;">${esc(a.name)}</strong>
              <div style="font-family:sans-serif; font-size:11px; color:${a.contacted ? "#15803d" : "#57534e"}; font-weight:700;">
                ${a.contacted ? "Contattata ✓" : "Da contattare"}
              </div>
            </div>
          </div>
          ${a.website ? `<a class="btn btn-xs" href="${esc(a.website)}" target="_blank" rel="noopener">Sito ↗</a>` : ""}
        </div>
        <div class="pazza-contact-grid">
          ${
            a.email
              ? `<div><strong>Email:</strong> ${
                  isDirectEmail
                    ? `<a href="mailto:${esc(a.email)}">${esc(a.email)}</a>`
                    : esc(a.email)
                }</div>`
              : ""
          }
          ${a.phone ? `<div><strong>Tel / Canali:</strong> ${esc(a.phone)}</div>` : ""}
          ${a.office ? `<div><strong>Sede:</strong> ${esc(a.office)}</div>` : ""}
        </div>
        <details class="notes-drawer"${hasNotes ? " open" : ""}>
          <summary>Appunti e risposte ricevute${hasNotes ? " · compilati" : ""}</summary>
          <textarea class="note-input" data-pz-assoc-note="${esc(a.id)}" placeholder="Domande inviate, persona sentita, risposte o mancata risposta...">${esc(a.notes || "")}</textarea>
          <div class="note-actions">
            <button class="btn btn-xs primary" data-pz-save-assoc="${esc(a.id)}" type="button">Salva appunti</button>
            <span class="save-feedback" data-pz-assoc-status="${esc(a.id)}"></span>
          </div>
        </details>
      </article>`;
  };

  main.innerHTML = `
    <div class="card" style="border-left-color:#1e3a8a;">
      <div class="badge-row" style="margin-bottom:6px;">
        <span class="badge law">Report di gruppo · Pazze</span>
        <span class="badge">${pg.tasks.filter((t) => t.done).length}/${pg.tasks.length} fasi completate</span>
        <span class="badge acc">${coreAssocs.filter((a) => a.contacted).length}/${coreAssocs.length} associazioni contattate</span>
      </div>
      <h2 style="margin:4px 0 8px;">Per ora cos’è la nostra associazione</h2>
      <div style="font-size:14.5px; line-height:1.58; color:#1c1917; white-space:pre-wrap;">${esc(pg.identity_summary || "")}</div>
      <details class="notes-drawer"${hasIdNotes ? " open" : ""}>
        <summary>Appunti del gruppo sull’identità${hasIdNotes ? " · compilati" : ""}</summary>
        <textarea class="note-input" id="pz-id-notes" placeholder="Aggiorna qui idee, forma giuridica, cambiamenti decisi insieme...">${esc(pg.identity_notes || "")}</textarea>
        <div class="note-actions">
          <button class="btn btn-xs primary" id="btn-pz-save-id" type="button">Salva appunti</button>
          <span class="save-feedback" id="pz-id-status"></span>
        </div>
      </details>
    </div>

    <div class="card" style="border-left-color:#15803d;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
        <h2 style="margin:0;">Quello che abbiamo fatto</h2>
        <button class="btn btn-xs" id="btn-pz-add-done" type="button">+ Aggiungi punto</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:9px;">
        ${doneTasks.map(renderTaskRow).join("")}
      </div>
    </div>

    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
        <h2 style="margin:0;">Quello che ci manca da fare</h2>
        <button class="btn btn-xs primary" id="btn-pz-add-todo" type="button">+ Aggiungi punto</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:9px;">
        ${todoTasks.map(renderTaskRow).join("")}
      </div>
    </div>

    <div class="card" style="border-left-color:#1e3a8a;">
      <h2 style="margin:0 0 4px;">Contatti delle 10 associazioni (da lezione)</h2>
      <p style="margin:0 0 12px; font-family:sans-serif; font-size:13px; color:#57534e;">
        Spunta ogni associazione quando viene contattata e annota sotto le risposte alle domande scomode.
      </p>
      <div style="display:flex; flex-direction:column; gap:10px;">
        ${coreAssocs.map(renderAssocCard).join("")}
      </div>
      ${
        extraAssocs.length
          ? `<h3 style="margin:16px 0 8px; font-size:16px;">Piste extra suggerite dal professore</h3>
             <div style="display:flex; flex-direction:column; gap:10px;">
               ${extraAssocs.map(renderAssocCard).join("")}
             </div>`
          : ""
      }
    </div>
  `;

  document.getElementById("btn-pz-add-done").onclick = () => openAddPazzaTaskModal("done");
  document.getElementById("btn-pz-add-todo").onclick = () => openAddPazzaTaskModal("todo");

  document.getElementById("btn-pz-save-id").onclick = async () => {
    const ta = document.getElementById("pz-id-notes");
    const st = document.getElementById("pz-id-status");
    if (!ta) return;
    pg.identity_notes = ta.value;
    await persistArchive(false);
    if (st) {
      st.textContent = "Salvato ✓";
      setTimeout(() => { st.textContent = ""; }, 2500);
    }
  };

  main.querySelectorAll("[data-pz-task]").forEach((btn) => {
    btn.onclick = () => {
      const t = pg.tasks.find((x) => x.id === btn.dataset.pzTask);
      if (t) {
        t.done = !t.done;
        persistArchive(true);
      }
    };
  });

  main.querySelectorAll("[data-pz-save-task]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.pzSaveTask;
      const t = pg.tasks.find((x) => x.id === id);
      const ta = main.querySelector(`[data-pz-task-note="${CSS.escape(id)}"]`);
      const st = main.querySelector(`[data-pz-task-status="${CSS.escape(id)}"]`);
      if (!t || !ta) return;
      t.notes = ta.value;
      await persistArchive(false);
      const summary = btn.closest("details")?.querySelector("summary");
      if (summary) summary.textContent = t.notes.trim() ? "Appunti · compilati" : "Appunti";
      if (st) {
        st.textContent = "Salvato ✓";
        setTimeout(() => { st.textContent = ""; }, 2500);
      }
    };
  });

  main.querySelectorAll("[data-pz-assoc]").forEach((btn) => {
    btn.onclick = () => {
      const a = pg.associations.find((x) => x.id === btn.dataset.pzAssoc);
      if (a) {
        a.contacted = !a.contacted;
        persistArchive(true);
      }
    };
  });

  main.querySelectorAll("[data-pz-save-assoc]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.pzSaveAssoc;
      const a = pg.associations.find((x) => x.id === id);
      const ta = main.querySelector(`[data-pz-assoc-note="${CSS.escape(id)}"]`);
      const st = main.querySelector(`[data-pz-assoc-status="${CSS.escape(id)}"]`);
      if (!a || !ta) return;
      a.notes = ta.value;
      await persistArchive(false);
      const summary = btn.closest("details")?.querySelector("summary");
      if (summary) summary.textContent = a.notes.trim() ? "Appunti e risposte ricevute · compilati" : "Appunti e risposte ricevute";
      if (st) {
        st.textContent = "Salvato ✓";
        setTimeout(() => { st.textContent = ""; }, 2500);
      }
    };
  });
}

function openModal(title, html) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = html;
  document.getElementById("modal-backdrop").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modal-backdrop").classList.add("hidden");
}

function openPhotoLightbox(caseId, startIndex = 0) {
  const c = (archive.cases || []).find((x) => x.id === caseId);
  if (!c) return;
  const photos = getCasePhotos(c);
  if (!photos.length) return;
  const idx = ((startIndex % photos.length) + photos.length) % photos.length;
  const ph = photos[idx];

  openModal(
    c.name || "Immagine d’archivio",
    `<img class="lightbox-img" src="${esc(ph.url)}" alt="${esc(c.name)}" />
     ${ph.credit ? `<p style="margin:10px 0 0; font-size:13px; color:#57534e;">${esc(ph.credit)}</p>` : ""}
     ${
       photos.length > 1
         ? `<div class="lightbox-nav">
              <button class="btn" id="lb-prev" type="button">← Precedente</button>
              <span style="font-size:12.5px; font-weight:700; color:#57534e;">${idx + 1} / ${photos.length}</span>
              <button class="btn" id="lb-next" type="button">Successiva →</button>
            </div>`
         : ""
     }`
  );

  const prev = document.getElementById("lb-prev");
  const next = document.getElementById("lb-next");
  if (prev) prev.onclick = () => openPhotoLightbox(caseId, idx - 1);
  if (next) next.onclick = () => openPhotoLightbox(caseId, idx + 1);
}

function resizeImageFileToDataUrl(file, maxDim = 960, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Errore lettura file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(reader.result);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL("image/jpeg", quality));
        } catch (err) {
          resolve(reader.result);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function openPhotoModal(caseId) {
  const c = (archive.cases || []).find((x) => x.id === caseId);
  if (!c) return;
  const photos = getCasePhotos(c);

  openModal(
    `Collage foto: ${c.name}`,
    `${
      photos.length
        ? `<div class="collage-mgr-list">
            ${photos
              .map(
                (ph, idx) => `
              <div class="collage-mgr-item">
                <img class="collage-mgr-thumb" src="${esc(ph.url)}" alt="" />
                <div style="flex:1; min-width:0;">
                  <div style="font-size:12px; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(ph.credit || "Senza didascalia")}</div>
                  <div style="font-size:11px; color:#57534e; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(ph.url.startsWith("data:") ? "Immagine caricata dal dispositivo" : ph.url)}</div>
                </div>
                <button class="btn btn-xs" data-del-photo="${idx}" type="button">Rimuovi</button>
              </div>`
              )
              .join("")}
          </div>`
        : `<p style="margin:0 0 12px; font-size:13px; color:#57534e;">Nessuna foto salvata finora: aggiungi la prima immagine per sostituire la scheda Matricola.</p>`
    }
    <form class="form-grid" id="f-photo-form">
      <label>Aggiungi immagine dal dispositivo (PNG, JPEG, WEBP)
        <input id="ph-file" type="file" accept="image/png,image/jpeg,image/webp" />
      </label>
      <label>Oppure incolla URL immagine
        <input id="ph-url" type="url" placeholder="https://..." />
      </label>
      <label>Didascalia / credito foto
        <input id="ph-credit" placeholder="Es. Foto di archivio / autore / anno" />
      </label>
      <div id="ph-error" style="color:#b91c1c; font-size:12.5px; font-weight:700;"></div>
      <button class="btn primary" type="submit" style="padding:10px 14px;">+ Aggiungi al collage</button>
    </form>`
  );

  document.querySelectorAll("[data-del-photo]").forEach((btn) => {
    btn.onclick = async () => {
      const idx = Number(btn.dataset.delPhoto);
      const nextPhotos = getCasePhotos(c).filter((_, i) => i !== idx);
      c.photos = nextPhotos;
      syncLegacyPhotoFields(c);
      await persistArchive(true);
      openPhotoModal(caseId);
    };
  });

  const form = document.getElementById("f-photo-form");
  const errEl = document.getElementById("ph-error");

  form.onsubmit = async (e) => {
    e.preventDefault();
    errEl.textContent = "";
    const fileInput = document.getElementById("ph-file");
    const urlInput = document.getElementById("ph-url").value.trim();
    const creditInput = document.getElementById("ph-credit").value.trim();
    const file = fileInput.files && fileInput.files[0];

    if (file) {
      if (IS_CLOUD) {
        const dataUrl = await resizeImageFileToDataUrl(file);
        const nextPhotos = getCasePhotos(c);
        nextPhotos.push({ url: dataUrl, credit: creditInput });
        c.photos = nextPhotos;
        syncLegacyPhotoFields(c);
        await persistArchive(true);
        openPhotoModal(caseId);
        return;
      }

      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Errore lettura file"));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/upload-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: c.id,
          filename: file.name,
          data_url: dataUrl,
          photo_credit: creditInput,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        errEl.textContent = payload.error || "Errore durante il caricamento";
        return;
      }
      archive = payload;
      render();
      openPhotoModal(caseId);
      return;
    }

    if (!urlInput) {
      errEl.textContent = "Seleziona un file oppure incolla un URL immagine.";
      return;
    }

    const nextPhotos = getCasePhotos(c);
    nextPhotos.push({ url: urlInput, credit: creditInput });
    c.photos = nextPhotos;
    syncLegacyPhotoFields(c);
    await persistArchive(true);
    openPhotoModal(caseId);
  };
}

function openNoteModal(noteId = null) {
  const existing = noteId ? (archive.notes_entries || []).find((n) => n.id === noteId) : null;
  const tags = ["Generale", "Installazione", "Gruppo", "Ricerca", "Domande", "Fonti"];
  const currentTag = existing?.tag || "Generale";
  const cases = archive.cases || [];

  openModal(
    existing ? "Modifica nota" : "Nuova nota",
    `<form class="form-grid" id="f-note-form">
      <label>Titolo <input id="nt-title" required value="${esc(existing?.title || "")}" placeholder="Es. Riunione gruppo · misure installazione" /></label>
      <label>Autore <input id="nt-author" value="${esc(existing?.author || "Micol")}" placeholder="Es. Micol, Giulia..." /></label>
      <label>Categoria / Etichetta
        <select id="nt-tag">
          ${tags.map((t) => `<option value="${esc(t)}"${currentTag === t ? " selected" : ""}>${esc(t)}</option>`).join("")}
        </select>
      </label>
      <label>Collega a un caso (opzionale)
        <select id="nt-case">
          <option value="">Nessuno</option>
          ${cases.map((c) => `<option value="${esc(c.id)}"${existing?.linked_case_id === c.id ? " selected" : ""}>${esc(c.year)} · ${esc(c.name)}</option>`).join("")}
        </select>
      </label>
      <label>Testo <textarea id="nt-body" required style="min-height:150px;">${esc(existing?.body || "")}</textarea></label>
      <button class="btn primary" type="submit" style="padding:10px;">Salva nota</button>
    </form>`
  );

  document.getElementById("f-note-form").onsubmit = (e) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const title = document.getElementById("nt-title").value.trim();
    const author = document.getElementById("nt-author").value.trim();
    const tag = document.getElementById("nt-tag").value;
    const linkedCaseId = document.getElementById("nt-case").value;
    const body = document.getElementById("nt-body").value;

    archive.notes_entries = archive.notes_entries || [];
    if (existing) {
      existing.title = title;
      existing.author = author;
      existing.tag = tag;
      existing.linked_case_id = linkedCaseId;
      existing.body = body;
      existing.updated_at = now;
    } else {
      archive.notes_entries.push({
        id: "note-" + Date.now(),
        title,
        author,
        tag,
        linked_case_id: linkedCaseId,
        body,
        created_at: now,
        updated_at: now,
      });
    }
    closeModal();
    persistArchive();
  };
}

async function openReportReader(relPath) {
  if (IS_CLOUD && archive && archive.reports_map && archive.reports_map[relPath]) {
    const item = archive.reports_map[relPath];
    openModal(item.title || relPath, `<div class="md-pre">${esc(item.content)}</div>`);
    return;
  }
  openModal("Caricamento...", "<p>Lettura dall’archivio su Mac...</p>");
  const res = await fetch("/api/report?path=" + encodeURIComponent(relPath));
  const data = await res.json();
  if (!res.ok) {
    openModal("Errore", `<p>${esc(data.error || "File non trovato")}</p>`);
    return;
  }
  openModal(data.title || relPath, `<div class="md-pre">${esc(data.content)}</div>`);
}

function buildShareExportPayload() {
  return {
    version: 1,
    exported_at: new Date().toISOString(),
    project_notes: (archive && archive.project_notes) || "",
    notes_entries: (archive && archive.notes_entries) || [],
    cases: ((archive && archive.cases) || []).map((c) => ({
      id: c.id,
      name: c.name,
      author: c.author || "",
      age: c.age || "",
      year: c.year,
      structure_type: c.structure_type || "",
      structure_name: c.structure_name || "",
      city: c.city || "",
      legal_milestone_id: c.legal_milestone_id || "",
      summary: c.summary || "",
      legal_gap_note: c.legal_gap_note || "",
      outcome: c.outcome || "",
      photos: getCasePhotos(c),
      photo_url: c.photo_url || "",
      photo_credit: c.photo_credit || "",
      personal_notes: c.personal_notes || "",
      sources: c.sources || [],
    })),
    legal_milestones: (archive && archive.legal_milestones) || [],
    pazza_group: (archive && archive.pazza_group) || null,
  };
}

function openShareSyncModal() {
  const payloadStr = JSON.stringify(buildShareExportPayload(), null, 2);
  openModal(
    "Condividi con le colleghe",
    `<div class="sync-section">
      <h3>1. Esporta i tuoi aggiornamenti</h3>
      <p style="margin:0 0 8px; font-size:12.5px; color:#57534e;">Copia o scarica gli appunti, i nuovi casi e le foto aggiunte su questo dispositivo per mandarli su WhatsApp al gruppo.</p>
      <div style="display:flex; flex-wrap:wrap; gap:8px;">
        <button class="btn primary" id="sync-copy-btn" type="button">Copia per WhatsApp</button>
        <button class="btn" id="sync-dl-btn" type="button">Scarica file .json</button>
        ${typeof navigator.share === "function" ? `<button class="btn" id="sync-webshare-btn" type="button">Invia con App / WhatsApp</button>` : ""}
      </div>
      <div id="sync-export-msg" style="margin-top:6px; font-size:12px; font-weight:700; color:#15803d;"></div>
    </div>
    <div class="sync-section">
      <h3>2. Importa aggiunte di una collega</h3>
      <p style="margin:0 0 8px; font-size:12.5px; color:#57534e;">Incolla qui il testo ricevuto da una collega oppure carica il file <code>.json</code>: si unisce senza cancellare i tuoi appunti.</p>
      <form class="form-grid" id="sync-import-form">
        <label>Carica file .json (opzionale)
          <input id="sync-import-file" type="file" accept=".json,application/json,text/plain" />
        </label>
        <label>Oppure incolla qui il testo condiviso
          <textarea id="sync-import-text" placeholder='{"version":1,...}' style="min-height:100px;"></textarea>
        </label>
        <div id="sync-import-msg" style="font-size:12.5px; font-weight:700;"></div>
        <button class="btn primary" type="submit" style="padding:10px;">Unisci all’archivio</button>
      </form>
    </div>` +
    (IS_CLOUD
      ? `<div class="sync-section">
          <h3>3. Statistiche visite (questo dispositivo)</h3>
          <p id="sync-analytics-status" style="margin:0 0 8px; font-size:12.5px; color:#57534e;"></p>
          <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
            <button class="btn" id="sync-toggle-analytics" type="button"></button>
            <a class="btn" href="https://micol.goatcounter.com/" target="_blank" rel="noopener noreferrer">Apri GoatCounter</a>
          </div>
        </div>`
      : "")
  );

  const expMsg = document.getElementById("sync-export-msg");
  document.getElementById("sync-copy-btn").onclick = async () => {
    try {
      await navigator.clipboard.writeText(payloadStr);
      expMsg.textContent = "Copiato negli appunti! Ora incollalo su WhatsApp ✓";
    } catch (err) {
      expMsg.textContent = "Usa «Scarica file .json» su questo browser.";
    }
  };

  document.getElementById("sync-dl-btn").onclick = () => {
    const blob = new Blob([payloadStr], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pz-dimenticati-sync-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    expMsg.textContent = "File scaricato ✓";
  };

  const wsBtn = document.getElementById("sync-webshare-btn");
  if (wsBtn) {
    wsBtn.onclick = async () => {
      try {
        const file = new File([payloadStr], `pz-sync-${new Date().toISOString().slice(0, 10)}.json`, { type: "application/json" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: "Aggiornamento Archivio pz", files: [file] });
        } else {
          await navigator.share({ title: "Aggiornamento Archivio pz", text: payloadStr });
        }
      } catch (err) {}
    };
  }

  document.getElementById("sync-import-file").onchange = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    document.getElementById("sync-import-text").value = await f.text();
  };

  document.getElementById("sync-import-form").onsubmit = async (e) => {
    e.preventDefault();
    const impMsg = document.getElementById("sync-import-msg");
    const raw = document.getElementById("sync-import-text").value.trim();
    if (!raw) {
      impMsg.style.color = "#b91c1c";
      impMsg.textContent = "Incolla il testo o scegli un file .json prima di unire.";
      return;
    }
    try {
      const imported = JSON.parse(raw);
      if (!imported || typeof imported !== "object" || (!imported.cases && !imported.notes_entries && !imported.project_notes && !imported.legal_milestones && !imported.pazza_group)) {
        throw new Error("Formato non riconosciuto");
      }
      const prevCases = (archive.cases || []).length;
      const prevNotes = (archive.notes_entries || []).length;
      const prevLaws = (archive.legal_milestones || []).length;
      archive = mergePzCloudState(archive, imported);
      await persistArchive(true);
      const addedC = (archive.cases || []).length - prevCases;
      const addedN = (archive.notes_entries || []).length - prevNotes;
      const addedL = (archive.legal_milestones || []).length - prevLaws;
      impMsg.style.color = "#15803d";
      impMsg.textContent = `Unito ✓ (${addedC >= 0 ? `+${addedC} casi` : ""}, ${addedN >= 0 ? `+${addedN} note` : ""}, ${addedL >= 0 ? `+${addedL} leggi` : ""})`;
    } catch (err) {
      impMsg.style.color = "#b91c1c";
      impMsg.textContent = "Testo o file JSON non valido.";
    }
  };

  if (IS_CLOUD) {
    const statusEl = document.getElementById("sync-analytics-status");
    const toggleBtn = document.getElementById("sync-toggle-analytics");
    const syncAnalyticsUi = () => {
      const ignored = isAnalyticsIgnored();
      if (statusEl) {
        statusEl.textContent = ignored
          ? "Questo dispositivo è escluso dal contatore: le tue aperture non vengono conteggiate."
          : "Questo dispositivo viene contato nelle statistiche (escludilo su Mac e iPhone per vedere solo gli accessi esterni).";
      }
      if (toggleBtn) {
        toggleBtn.textContent = ignored ? "Includi di nuovo questo dispositivo" : "Escludi questo dispositivo";
      }
    };
    syncAnalyticsUi();
    if (toggleBtn) {
      toggleBtn.onclick = () => {
        try {
          if (isAnalyticsIgnored()) localStorage.removeItem(LS_PZ_IGNORE_ANALYTICS);
          else localStorage.setItem(LS_PZ_IGNORE_ANALYTICS, "1");
        } catch (err) {}
        syncAnalyticsUi();
      };
    }
  }
}

function openAddLawModal() {
  openModal(
    "Aggiungi Legge, Emendamento o Sentenza",
    `<form class="form-grid" id="f-add-law">
      <label>Anno <input id="lw-y" type="number" min="1900" max="2030" value="1978" required /></label>
      <label>Titolo norma / emendamento <input id="lw-t" required placeholder="Es. Legge 180/1978..." /></label>
      <label>Tipo <input id="lw-tp" value="Legge / Emendamento" /></label>
      <label>Riferimento articolo chiave (opzionale) <input id="lw-ref" placeholder="Es. Art. 1, comma 1" /></label>
      <label>Citazione originale parola per parola (opzionale) <textarea id="lw-quote" placeholder="Testo dell’articolo citato..."></textarea></label>
      <label>Nota sulla norma <textarea id="lw-p" required></textarea></label>
      <label>Cosa succede sul piano reale <textarea id="lw-g"></textarea></label>
      <label>URL testo ufficiale (Normattiva / Gazzetta Ufficiale / Corte Cost.) <input id="lw-url" type="url" placeholder="https://..." /></label>
      <label>Etichetta fonte ufficiale (opzionale) <input id="lw-url-label" placeholder="Es. Normattiva · Legge 180/1978" /></label>
      <button class="btn primary" type="submit" style="padding:10px;">Salva snodo giuridico</button>
    </form>`
  );
  document.getElementById("f-add-law").onsubmit = (e) => {
    e.preventDefault();
    const ref = document.getElementById("lw-ref").value.trim();
    const quote = document.getElementById("lw-quote").value.trim();
    const url = document.getElementById("lw-url").value.trim();
    const urlLabel = document.getElementById("lw-url-label").value.trim();
    const cleanLabel = urlLabel || "Fonte ufficiale";
    archive.legal_milestones = archive.legal_milestones || [];
    archive.legal_milestones.push({
      id: "law-" + Date.now(),
      year: Number(document.getElementById("lw-y").value),
      title: document.getElementById("lw-t").value.trim(),
      type: document.getElementById("lw-tp").value.trim(),
      key_articles: quote ? [{ ref: ref || "Articolo chiave", text: quote }] : [],
      on_paper: document.getElementById("lw-p").value.trim(),
      real_gap: document.getElementById("lw-g").value.trim(),
      official_url: url,
      official_label: url ? cleanLabel : "",
      sources: url ? [{ label: cleanLabel, url }] : [],
    });
    closeModal();
    persistArchive();
  };
}

function openAddCaseModal() {
  const laws = archive.legal_milestones || [];
  openModal(
    "Aggiungi Caso documentato",
    `<form class="form-grid" id="f-add-case">
      <label>Nome e cognome <input id="cs-n" required /></label>
      <label>Autore inserimento <input id="cs-author" value="Micol" placeholder="Es. Micol, Giulia..." /></label>
      <label>Anno <input id="cs-y" type="number" min="1900" max="2030" value="1973" required /></label>
      <label>Struttura <input id="cs-st" placeholder="Manicomio / OPG / SPDC / REMS" /></label>
      <label>Città <input id="cs-c" /></label>
      <label>Snodo giuridico collegato
        <select id="cs-l">${laws.map((l) => `<option value="${esc(l.id)}">${esc(l.year)} · ${esc(l.title)}</option>`).join("")}</select>
      </label>
      <label>Storia documentata <textarea id="cs-s" required></textarea></label>
      <label>URL fonte verificata <input id="cs-u" type="url" placeholder="https://..." /></label>
      <label>URL foto iniziale (opzionale) <input id="cs-photo-url" type="url" placeholder="https://... (puoi aggiungere un collage dopo)" /></label>
      <label>Didascalia / credito foto <input id="cs-photo-credit" placeholder="Es. Archivio / fotografo" /></label>
      <label>I miei appunti <textarea id="cs-notes" placeholder="Note personali su questo caso..."></textarea></label>
      <button class="btn primary" type="submit" style="padding:10px;">Salva caso</button>
    </form>`
  );
  document.getElementById("f-add-case").onsubmit = (e) => {
    e.preventDefault();
    const u = document.getElementById("cs-u").value.trim();
    const pUrl = document.getElementById("cs-photo-url").value.trim();
    const pCred = document.getElementById("cs-photo-credit").value.trim();
    archive.cases = archive.cases || [];
    archive.cases.push({
      id: "case-" + Date.now(),
      name: document.getElementById("cs-n").value.trim(),
      author: document.getElementById("cs-author").value.trim(),
      age: "",
      year: Number(document.getElementById("cs-y").value),
      structure_type: "Altro",
      structure_name: document.getElementById("cs-st").value.trim(),
      city: document.getElementById("cs-c").value.trim(),
      legal_milestone_id: document.getElementById("cs-l").value,
      summary: document.getElementById("cs-s").value.trim(),
      legal_gap_note: "",
      outcome: "",
      photos: pUrl ? [{ url: pUrl, credit: pCred }] : [],
      photo_url: pUrl,
      photo_credit: pCred,
      personal_notes: document.getElementById("cs-notes").value,
      sources: u ? [u] : [],
      report_file: "",
    });
    closeModal();
    persistArchive();
  };
}

document.addEventListener("DOMContentLoaded", () => {
  if ("serviceWorker" in navigator && window.isSecureContext) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let swReloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !swReloading) {
        swReloading = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
  if (IS_CLOUD) {
    const actionsEl = document.getElementById("header-actions");
    if (actionsEl) {
      const refBtn = document.createElement("button");
      refBtn.className = "btn";
      refBtn.type = "button";
      refBtn.textContent = "↻ Aggiorna";
      refBtn.onclick = () => forceCloudRefresh();

      const lockBtn = document.createElement("button");
      lockBtn.className = "btn";
      lockBtn.type = "button";
      lockBtn.textContent = "Blocca";
      lockBtn.onclick = () => {
        sessionPzPass = null;
        archive = null;
        try {
          localStorage.removeItem(LS_PZ_PASS_KEY);
          localStorage.removeItem(LS_PZ_STATE_KEY);
        } catch (err) {}
        renderPzLockScreen();
      };

      actionsEl.appendChild(refBtn);
      actionsEl.appendChild(lockBtn);
    }
  }
  document.querySelectorAll(".nav-tab").forEach((b) => {
    b.onclick = () => {
      activeTab = b.dataset.tab;
      render();
    };
  });
  const shareBtn = document.getElementById("btn-share-sync");
  if (shareBtn) shareBtn.onclick = openShareSyncModal;
  const addLawBtn = document.getElementById("btn-add-law");
  if (addLawBtn) addLawBtn.onclick = openAddLawModal;
  const addCaseBtn = document.getElementById("btn-add-case");
  if (addCaseBtn) addCaseBtn.onclick = openAddCaseModal;
  document.getElementById("modal-close").onclick = closeModal;
  document.getElementById("modal-backdrop").onclick = (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && IS_CLOUD && navigator.serviceWorker) {
      navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
    }
  });
  fetchArchive();
});

const PRIORITY_NEXT = { "": "alta", alta: "media", media: "bassa", bassa: "" };
const PRIORITY_LABEL = { "": "Imposta priorità", alta: "Urgente", media: "Media", bassa: "Bassa" };
const PRIORITY_ORDER = { alta: 0, media: 1, bassa: 2, "": 3 };

let appState = null;
let currentTab = "home";
let subjectFilter = "all";
let onlyTodoPriorities = false;
let onlyTodoLessons = false;
let calendarView = "upcoming";
let bookFilter = "all";
let planFilter = "upcoming";
let planCompletedOpen = false;
let programmaView = "piano";
let memoireCategory = "all";
let memoireOutcomeFilter = "all";

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function subjectOf(key) {
  return (appState && appState.subjects && appState.subjects[key]) || { label: key, color: "#64748B", lecturer: "" };
}

function isPazzeItem(item) {
  if (!item) return false;
  if ((item.scope || "").toLowerCase() === "gruppo") return true;
  return /\bpazze\b|\burna\b/i.test(String(item.title || ""));
}

function deadlineColor(d) {
  if (isPazzeItem(d)) return "#0f766e";
  return subjectOf(d.subject).color;
}

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(dateStr + "T00:00:00");
  return Math.round((target - today) / 86400000);
}

function formatDateIt(dateStr) {
  if (!dateStr) return "Senza data";
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
}

function formatDateShort(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "short" });
}

const IS_DEMO = Boolean(window.MEMOIRE_DEMO_MODE);
const LS_STATE_KEY = IS_DEMO ? "memoire_ied_cloud_state_v2" : "memoire_ied_state_v2";
const LS_DIRTY_KEY = "memoire_ied_dirty_v2";
const LS_PASS_KEY = "memoire_ied_vault_pass_v1";
let sessionVaultPass = null;

function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function decryptVault(vaultObj, password) {
  const salt = b64ToBytes(vaultObj.salt);
  const iv = b64ToBytes(vaultObj.iv);
  const ct = b64ToBytes(vaultObj.ct);
  const mac = b64ToBytes(vaultObj.mac);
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

function getSavedVaultPass() {
  if (sessionVaultPass) return sessionVaultPass;
  try {
    return localStorage.getItem(LS_PASS_KEY) || "";
  } catch (e) {
    return "";
  }
}

function renderVaultLockScreen(errorMsg = "") {
  document.body.classList.add("vault-locked");
  setStatusBadge("Accesso privato");
  const main = document.getElementById("main-content");
  if (!main) return;
  main.innerHTML = `
    <div class="vault-card">
      <div class="badge-row"><span class="badge">Area riservata · AES-256</span></div>
      <h2 class="vault-title">Sblocca Mémoire de l’IED</h2>
      <p class="card-notes">Inserisci la tua password per decifrare i dati su questo dispositivo.</p>
      <form class="form-grid" id="vault-unlock-form">
        <label class="field">Password
          <input id="vault-pass-input" type="password" autocomplete="current-password" required placeholder="Password..." />
        </label>
        <label class="vault-check-row">
          <input id="vault-remember" type="checkbox" checked />
          <span>Ricorda su questo dispositivo</span>
        </label>
        <div class="vault-error" id="vault-error">${esc(errorMsg)}</div>
        <button class="btn-small primary" type="submit" style="padding:11px; font-size:14px;">Sblocca</button>
      </form>
    </div>`;

  const form = document.getElementById("vault-unlock-form");
  const errEl = document.getElementById("vault-error");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const pass = document.getElementById("vault-pass-input").value;
    const remember = document.getElementById("vault-remember").checked;
    errEl.textContent = "Verifica in corso...";
    try {
      const res = await fetchWithTimeout("./vault.enc.json?t=" + Date.now(), { cache: "no-store" }, 4000);
      if (!res.ok) throw new Error("Impossibile scaricare i dati");
      const vault = await res.json();
      const remote = await decryptVault(vault, pass);
      sessionVaultPass = pass;
      if (remember) {
        try {
          localStorage.setItem(LS_PASS_KEY, pass);
        } catch (err) {}
      }
      const cached = loadLocalCache();
      appState = cached ? mergeCloudState(remote, cached) : remote;
      saveLocalCache(appState, false);
      document.body.classList.remove("vault-locked");
      setStatusBadge("Privata · Salvata su iPhone");
      renderAll();
    } catch (err) {
      errEl.textContent = err && err.message === "Password errata" ? "Password errata, riprova." : "Password errata o rete assente.";
    }
  };
}

function setStatusBadge(msg) {
  const badge = document.getElementById("save-status");
  if (badge) badge.textContent = msg;
}

function saveLocalCache(state, markDirty = null) {
  try {
    localStorage.setItem(LS_STATE_KEY, JSON.stringify(state));
    if (markDirty !== null) {
      if (markDirty) localStorage.setItem(LS_DIRTY_KEY, "1");
      else localStorage.removeItem(LS_DIRTY_KEY);
    }
  } catch (e) {}
}

function loadLocalCache() {
  try {
    const raw = localStorage.getItem(LS_STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function isLocalDirty() {
  try {
    return localStorage.getItem(LS_DIRTY_KEY) === "1";
  } catch (e) {
    return false;
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(tid);
  }
}

async function syncPendingOfflineChanges() {
  if (IS_DEMO || !isLocalDirty() || !appState) return false;
  try {
    const res = await fetchWithTimeout(
      "/api/state",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(appState),
      },
      4500
    );
    if (!res.ok) return false;
    appState = await res.json();
    saveLocalCache(appState, false);
    setStatusBadge("Sincronizzato col Mac ✓");
    renderAll();
    return true;
  } catch (e) {
    return false;
  }
}

function mergeById(remoteList, localList, copyFields, allowExtraFn = null) {
  const localById = Object.fromEntries((localList || []).map((x) => [x.id, x]));
  const seen = new Set();
  const merged = (remoteList || []).map((item) => {
    seen.add(item.id);
    const loc = localById[item.id];
    if (!loc) return item;
    const out = { ...item };
    copyFields.forEach((f) => {
      if (loc[f] !== undefined) out[f] = loc[f];
    });
    return out;
  });
  (localList || []).forEach((item) => {
    if (item && item.id && !seen.has(item.id) && (!allowExtraFn || allowExtraFn(item))) {
      merged.push(item);
    }
  });
  return merged;
}

function mergeCloudState(remote, local) {
  if (!local || typeof local !== "object") return remote;
  const merged = JSON.parse(JSON.stringify(remote));

  const localDaysByDate = Object.fromEntries(((local.study_plan && local.study_plan.days) || []).map((d) => [d.date, d]));
  const isManualBlock = (item) => /^sp-\d{10,}$/.test(String(item.id || ""));
  const seenDates = new Set();
  const mergedDays = ((merged.study_plan && merged.study_plan.days) || []).map((rd) => {
    seenDates.add(rd.date);
    const ld = localDaysByDate[rd.date];
    if (!ld) return rd;
    return { ...rd, blocks: mergeById(rd.blocks, ld.blocks, ["done"], isManualBlock) };
  });
  ((local.study_plan && local.study_plan.days) || []).forEach((ld) => {
    if (ld && ld.date && !seenDates.has(ld.date)) mergedDays.push(ld);
  });
  if (merged.study_plan) merged.study_plan.days = mergedDays;

  merged.deadlines = mergeById(merged.deadlines, local.deadlines, ["done", "completed_at", "outcome", "outcome_notes"]);
  const isManualPriority = (item) => /^pr-\d{10,}$/.test(String(item.id || ""));
  merged.priorities = mergeById(merged.priorities, local.priorities, ["done", "completed_at", "notes"], isManualPriority);
  merged.lessons = mergeById(merged.lessons, local.lessons, ["studied", "studied_at", "priority"]);
  merged.books = mergeById(merged.books, local.books, ["comprato", "schematizzato", "schematizzato_at", "priority", "notes", "delivery"]);
  merged.notifications = mergeById(merged.notifications, local.notifications, ["seen"]);

  const localSylBySubj = Object.fromEntries((local.syllabus || []).map((s) => [s.subject, s]));
  merged.syllabus = (merged.syllabus || []).map((rs) => {
    const ls = localSylBySubj[rs.subject];
    if (!ls) return rs;
    return { ...rs, topics: mergeById(rs.topics, ls.topics, ["done"]) };
  });

  if (merged.pazze && local.pazze) {
    merged.pazze.items = mergeById(merged.pazze.items, local.pazze.items, ["done", "completed_at"]);
  }
  if (Array.isArray(local.quick_notes) && local.quick_notes.length) {
    merged.quick_notes = local.quick_notes;
  }
  return merged;
}

async function forceFullRefresh() {
  await fetchState();
  if (!navigator.onLine) return;
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
    }
  } catch (e) {}
  window.location.reload();
}

async function fetchState() {
  if (IS_DEMO) {
    const pass = getSavedVaultPass();
    if (!pass) {
      renderVaultLockScreen();
      return;
    }
    document.body.classList.remove("vault-locked");
    const cached = loadLocalCache();
    if (cached) {
      appState = cached;
      setStatusBadge("Privata · Salvata su iPhone");
      renderAll();
    }
    try {
      const res = await fetchWithTimeout("./vault.enc.json?t=" + Date.now(), { cache: "no-store" }, 4000);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const vault = await res.json();
      let remote;
      try {
        remote = await decryptVault(vault, pass);
      } catch (decErr) {
        sessionVaultPass = null;
        try {
          localStorage.removeItem(LS_PASS_KEY);
        } catch (e) {}
        renderVaultLockScreen("Password aggiornata, reinseriscila.");
        return;
      }
      appState = cached ? mergeCloudState(remote, cached) : remote;
      saveLocalCache(appState, false);
      setStatusBadge("Privata · Salvata su iPhone");
      renderAll();
    } catch (e) {
      if (appState) {
        setStatusBadge("Offline · Privata su iPhone");
      } else {
        renderVaultLockScreen("Riapri con rete la prima volta per scaricare i dati cifrati.");
      }
    }
    return;
  }

  const cached = loadLocalCache();
  if (cached) {
    appState = cached;
    setStatusBadge(isLocalDirty() ? "Offline · modifiche in attesa di sync" : "Cache locale pronta");
    renderAll();
  }

  if (isLocalDirty() && appState) {
    const pushed = await syncPendingOfflineChanges();
    if (pushed) return;
    setStatusBadge("Offline · modifiche in attesa di sync");
    return;
  }

  try {
    const res = await fetchWithTimeout("/api/state?t=" + Date.now(), { cache: "no-store" }, 2000);
    if (!res.ok) throw new Error("HTTP " + res.status);
    appState = await res.json();
    saveLocalCache(appState, false);
    setStatusBadge("Collegata al Mac · 0 token");
    renderAll();
  } catch (e) {
    if (appState) {
      setStatusBadge(isLocalDirty() ? "Offline · modifiche in attesa di sync" : "Modalità Offline · dati sul telefono");
    } else {
      setStatusBadge("Offline · apri una volta sul Wi-Fi di casa");
    }
  }
}

async function persistState(statusMsg = "Salvato sul Mac") {
  if (IS_DEMO) {
    saveLocalCache(appState, false);
    renderAll();
    setStatusBadge("Salvata su iPhone ✓");
    return;
  }
  saveLocalCache(appState, null);
  renderAll();
  setStatusBadge("Salvataggio...");
  try {
    const res = await fetchWithTimeout(
      "/api/state",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(appState),
      },
      4000
    );
    if (!res.ok) throw new Error("HTTP " + res.status);
    appState = await res.json();
    saveLocalCache(appState, false);
    setStatusBadge(statusMsg);
    renderAll();
  } catch (e) {
    saveLocalCache(appState, true);
    setStatusBadge("Offline · salvato sul telefono");
  }
}

function calcAttendanceStats(filterSubj = "all") {
  const past = (appState.calendar || []).filter(
    (c) => (filterSubj === "all" || c.subject === filterSubj) && !c.cancelled && c.attendance !== "da_svolgere"
  );
  const present = past.filter((c) => c.attendance === "presente").length;
  const pct = past.length ? Math.round((present / past.length) * 100) : 100;
  return { total: past.length, present, absent: past.length - present, pct };
}

function calcSyllabusStats(filterSubj = "all") {
  const blocks = (appState.syllabus || []).filter((s) => filterSubj === "all" || s.subject === filterSubj);
  let total = 0;
  let done = 0;
  blocks.forEach((b) => {
    (b.topics || []).forEach((t) => {
      total += 1;
      if (t.done) done += 1;
    });
  });
  return { total, done };
}

function renderFilterBar() {
  const bar = document.getElementById("subject-filter-bar");
  const items = [["all", "Tutte", "#18181B"]].concat(
    Object.entries(appState.subjects || {})
      .filter(([k]) => k !== "generale")
      .map(([k, v]) => [k, v.label.split(" ")[0], v.color])
  );
  bar.innerHTML = items
    .map(
      ([k, label, color]) => `
      <button class="chip ${subjectFilter === k ? "active" : ""}" data-subj="${esc(k)}" type="button">
        <span class="chip-dot" style="background:${esc(color)}"></span>
        <span>${esc(label)}</span>
      </button>`
    )
    .join("");
  bar.querySelectorAll(".chip").forEach((btn) => {
    btn.onclick = () => {
      subjectFilter = btn.dataset.subj;
      renderAll();
    };
  });
}

function updateNotifBadge() {
  const unseen = (appState.notifications || []).filter((n) => !n.seen).length;
  const dot = document.getElementById("notif-dot");
  if (dot) dot.classList.toggle("hidden", unseen === 0);
}

function syncNavActiveState() {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === currentTab);
  });
  const esamiBtn = document.getElementById("btn-open-esami");
  if (esamiBtn) esamiBtn.classList.toggle("active", currentTab === "esami");
  const memBtn = document.getElementById("btn-open-memoire");
  if (memBtn) memBtn.classList.toggle("active", currentTab === "memoire");
  const pianoBtn = document.getElementById("btn-open-piano");
  if (pianoBtn) pianoBtn.classList.toggle("active", currentTab === "piano" || (currentTab === "programma" && programmaView === "piano"));
}

function renderAll() {
  if (!appState) return;
  renderFilterBar();
  updateNotifBadge();
  syncNavActiveState();
  const main = document.getElementById("main-content");
  if (currentTab === "home") renderHome(main);
  else if (currentTab === "calendario") renderCalendario(main);
  else if (currentTab === "sbobine") renderSbobine(main);
  else if (currentTab === "libri") renderLibri(main);
  else if (currentTab === "consegne") renderConsegne(main);
  else if (currentTab === "memoire") renderMemoire(main);
  else if (currentTab === "programma") renderProgramma(main);
  else if (currentTab === "esami") renderEsami(main);
  else if (currentTab === "piano") renderProgramma(main);
}

function renderHome(main) {
  const today = todayIso();
  const nextLesson = (appState.calendar || [])
    .filter((c) => (subjectFilter === "all" || c.subject === subjectFilter) && !c.cancelled && c.date >= today && c.attendance === "da_svolgere")
    .sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`))[0];

  const allLessons = (appState.lessons || []).filter((l) => subjectFilter === "all" || l.subject === subjectFilter);
  const lessonsTodo = allLessons.filter((l) => !l.skip_review && (!l.aligned || !l.studied));
  const att = calcAttendanceStats(subjectFilter);

  const openRows = (appState.deadlines || [])
    .filter((d) => (subjectFilter === "all" || d.subject === subjectFilter) && !d.done)
    .sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  const openConsegne = openRows.filter((d) => (d.scope || "").toLowerCase() !== "esame");
  const openExams = openRows.filter((d) => (d.scope || "").toLowerCase() === "esame");
  const nextDl = openConsegne[0];
  const nextExam = openExams[0];

  const books = (appState.books || []).filter((b) => subjectFilter === "all" || b.subject === subjectFilter);
  const booksBought = books.filter((b) => b.comprato).length;
  const booksDone = books.filter((b) => b.schematizzato).length;
  const syl = calcSyllabusStats(subjectFilter);

  const unseenNotifs = (appState.notifications || []).filter((n) => !n.seen);

  let priorities = (appState.priorities || []).filter((p) => subjectFilter === "all" || p.subject === subjectFilter);
  if (onlyTodoPriorities) priorities = priorities.filter((p) => !p.done);
  priorities = [...priorities].sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || (a.order || 99) - (b.order || 99));

  const nextSubj = nextLesson ? subjectOf(nextLesson.subject) : null;
  const dlSubj = nextDl ? subjectOf(nextDl.subject) : null;

  main.innerHTML = `
    ${
      unseenNotifs.length
        ? `
      <div class="section-head">
        <h2 class="section-title">Avvisi nuovi (${unseenNotifs.length})</h2>
        <button class="btn-small" id="btn-mark-all-seen" type="button">Segna visti</button>
      </div>
      ${unseenNotifs
        .map(
          (n) => `
        <div class="card" style="--subj-color:#dc2626">
          <div class="card-top">
            <div>
              <div class="badge-row">
                <span class="badge alta">${esc((n.source || "AVVISO").toUpperCase())}</span>
                <span class="card-meta">${esc(n.date)}</span>
              </div>
              <p class="card-notes" style="margin-top:6px">${esc(n.text)}</p>
            </div>
            <button class="pill-toggle" data-not-seen="${esc(n.id)}" type="button">Visto</button>
          </div>
        </div>`
        )
        .join("")}`
        : ""
    }

    <div class="home-grid">
      <button class="tile" data-go="calendario" style="--tile-color:${esc(nextSubj ? nextSubj.color : "#18181B")}" type="button">
        <span class="tile-kicker">Prossima lezione</span>
        <span class="tile-main">${nextLesson ? esc(formatDateShort(nextLesson.date)) : "Nessuna"}</span>
        <span class="tile-sub">${
          nextLesson
            ? `${esc(nextLesson.start_time)}-${esc(nextLesson.end_time)} · Aula ${esc(nextLesson.room)}<br/>${esc(nextSubj.label)}`
            : "Sincronizza da Orario"
        }</span>
      </button>

      <button class="tile" data-go="sbobine" style="--tile-color:#E46C0A" type="button">
        <span class="tile-kicker">Sbobine</span>
        <span class="tile-main">${lessonsTodo.length} da fare</span>
        <span class="tile-sub">su ${allLessons.length} lezioni in ordine</span>
      </button>

      <button class="tile" data-go="calendario" style="--tile-color:#15803d" type="button">
        <span class="tile-kicker">Presenze</span>
        <span class="tile-main">${att.pct}%</span>
        <span class="tile-sub">${att.present}/${att.total} lezioni (${att.absent} assenze)</span>
      </button>

      <button class="tile" data-go="consegne" style="--tile-color:${esc(nextDl ? deadlineColor(nextDl) : "#EC4899")}" type="button">
        <span class="tile-kicker">Consegne (${openConsegne.length})</span>
        <span class="tile-main">${nextDl ? esc(formatDateShort(nextDl.due_date)) : "0 aperte"}</span>
        <span class="tile-sub">${nextDl ? esc(nextDl.title) : "Tutte completate"}</span>
      </button>

      <button class="tile" data-go="libri" style="--tile-color:#7C3AED" type="button">
        <span class="tile-kicker">Libri</span>
        <span class="tile-main">${books.length} libri</span>
        <span class="tile-sub">${booksBought}/${books.length} comprati · ${booksDone} schematizzati</span>
      </button>

      <button class="tile" data-go="programma" style="--tile-color:#0EA5E9" type="button">
        <span class="tile-kicker">Programma</span>
        <span class="tile-main">${syl.done}/${syl.total}</span>
        <span class="tile-sub">temi studiati dalle schede IED</span>
      </button>
    </div>

    ${
      `<button class="esami-banner" data-go="esami" type="button">
      <div>
        <div class="tile-kicker" style="color:#7c3aed">Esami · ${openExams.length} in calendario</div>
        <div style="font-size:14px; font-weight:800; color:var(--ink); margin-top:2px">
          ${
            nextExam
              ? `${esc(formatDateIt(nextExam.due_date))} · ${esc(nextExam.title.replace(/^Esame\s+/i, ""))}`
              : "Nessun esame aperto ✓"
          }
        </div>
      </div>
      <span class="badge">${
        nextExam && daysUntil(nextExam.due_date) !== null
          ? `Tra ${daysUntil(nextExam.due_date)} gg →`
          : "Apri →"
      }</span>
    </button>`
    }

    <div class="section-head">
      <h2 class="section-title">Priorità di studio (${priorities.filter((p) => !p.done).length} aperte)</h2>
      <div style="display:flex; gap:6px;">
        <button class="btn-small ${onlyTodoPriorities ? "primary" : ""}" id="btn-todo-prio" type="button">Solo da fare</button>
        <button class="btn-small primary" id="btn-add-prio" type="button">+ Priorità</button>
      </div>
    </div>

    ${
      priorities.length
        ? priorities
            .map((p, i) => {
              const s = subjectOf(p.subject);
              return `
      <div class="card ${p.done ? "done-card" : ""}" style="--subj-color:${esc(s.color)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge">#${p.order || i + 1}</span>
              <span class="badge">${esc(s.label)}</span>
            </div>
            <h3 class="card-title" style="margin-top:6px; ${p.done ? "text-decoration:line-through;" : ""}">${esc(p.title)}</h3>
            ${p.notes ? `<p class="card-notes" style="margin-top:4px">${esc(p.notes)}</p>` : ""}
          </div>
          <button class="pill-toggle ${p.done ? "on" : ""}" data-prio-done="${esc(p.id)}" type="button">${p.done ? "Fatto ✓" : "Da fare"}</button>
        </div>
      </div>`;
            })
            .join("")
        : `<div class="empty-state">${subjectFilter === "all" ? "Tutte le priorità risultano completate!" : "Nessuna priorità aperta per questa materia. Usa «+ Priorità» per aggiungerne una."}</div>`
    }

    ${
      (appState.quick_notes || []).length
        ? `
      <div class="section-head"><h2 class="section-title">Note al volo (${appState.quick_notes.length})</h2></div>
      ${appState.quick_notes
        .slice(0, 4)
        .map((q) => {
          const s = subjectOf(q.subject);
          return `<div class="card" style="--subj-color:${esc(s.color)}">
            <div class="card-meta">${esc(s.label)} · ${esc(q.created_at)}</div>
            <p class="card-notes">${esc(q.text)}</p>
          </div>`;
        })
        .join("")}`
        : ""
    }
  `;

  main.querySelectorAll("[data-go]").forEach((btn) => {
    btn.onclick = () => switchTab(btn.dataset.go);
  });
  const markAll = document.getElementById("btn-mark-all-seen");
  if (markAll) {
    markAll.onclick = () => {
      appState.notifications.forEach((n) => (n.seen = true));
      persistState();
    };
  }
  main.querySelectorAll("[data-not-seen]").forEach((b) => {
    b.onclick = () => {
      const item = appState.notifications.find((n) => n.id === b.dataset.notSeen);
      if (item) {
        item.seen = true;
        persistState();
      }
    };
  });
  document.getElementById("btn-todo-prio").onclick = () => {
    onlyTodoPriorities = !onlyTodoPriorities;
    renderAll();
  };
  document.getElementById("btn-add-prio").onclick = openAddPriorityModal;
  main.querySelectorAll("[data-prio-done]").forEach((btn) => {
    btn.onclick = () => {
      const item = (appState.priorities || []).find((x) => x.id === btn.dataset.prioDone);
      if (item) {
        item.done = !item.done;
        if (item.done && !item.completed_at) item.completed_at = todayIso();
        persistState(item.done ? "Archiviata in Mémoire ✓" : "Salvato sul Mac");
      }
    };
  });
}

function renderCalendario(main) {
  const att = calcAttendanceStats(subjectFilter);
  const today = todayIso();
  const baseRows = (appState.calendar || []).filter((c) => subjectFilter === "all" || c.subject === subjectFilter);
  const upcomingCount = baseRows.filter((c) => (c.date || "") >= today).length;
  const pastCount = baseRows.filter((c) => (c.date || "") < today).length;

  let rows = baseRows;
  if (calendarView === "upcoming") {
    rows = baseRows
      .filter((c) => (c.date || "") >= today)
      .sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`));
  } else if (calendarView === "past") {
    rows = baseRows
      .filter((c) => (c.date || "") < today)
      .sort((a, b) => `${b.date} ${b.start_time}`.localeCompare(`${a.date} ${a.start_time}`));
  } else {
    rows = [...baseRows].sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`));
  }

  const bySubjHtml = Object.entries(appState.subjects || {})
    .filter(([k]) => k !== "generale" && (subjectFilter === "all" || subjectFilter === k))
    .map(([k, s]) => {
      const st = calcAttendanceStats(k);
      return `
      <div class="card" style="--subj-color:${esc(s.color)}">
        <div class="card-top">
          <strong>${esc(s.label)}</strong>
          <span class="badge ${st.pct >= (appState.config?.attendance_threshold_pct || 80) ? "ok" : "alta"}">${st.pct}% (${st.present}/${st.total})</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${st.pct}%; background:${esc(s.color)}"></div></div>
      </div>`;
    })
    .join("");

  main.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Presenze: ${att.pct}% (${att.present}/${att.total})</h2>
      <div style="display:flex; gap:6px;">
        <button class="btn-small" id="btn-sync-cal" type="button">Aggiorna Cineca</button>
        <button class="btn-small primary" id="btn-add-cal" type="button">+ Lezione</button>
      </div>
    </div>
    ${bySubjHtml}
    <div class="seg-bar" aria-label="Vista calendario">
      <button class="seg-btn ${calendarView === "upcoming" ? "active" : ""}" data-calview="upcoming" type="button">Prossime (${upcomingCount})</button>
      <button class="seg-btn ${calendarView === "past" ? "active" : ""}" data-calview="past" type="button">Passate · Presenze (${pastCount})</button>
      <button class="seg-btn ${calendarView === "all" ? "active" : ""}" data-calview="all" type="button">Tutte (${baseRows.length})</button>
    </div>
    <div class="section-head"><h2 class="section-title">Calendario Lezioni (${rows.length})</h2></div>
    ${
      rows.length
        ? rows
            .map((c) => {
              const s = subjectOf(c.subject);
              return `
      <div class="card ${c.cancelled ? "cancelled-card" : ""}" style="--subj-color:${esc(s.color)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge">${esc(formatDateIt(c.date))}</span>
              <span class="badge">${esc(c.start_time)} - ${esc(c.end_time)}</span>
              <span class="badge">Aula: ${esc(c.room || "IED")}</span>
              ${c.cancelled ? `<span class="badge alta">ANNULLATO</span>` : ""}
            </div>
            <h3 class="card-title" style="margin-top:6px; ${c.cancelled ? "text-decoration:line-through;" : ""}">${esc(c.title || s.label)}</h3>
            <div class="card-meta">${esc(c.lecturer || s.lecturer || "")}</div>
          </div>
        </div>
        ${
          c.cancelled
            ? `<div class="card-meta">Lezione annullata su Cineca (esclusa dal conteggio presenze).</div>`
            : `<div class="toggle-row">
                <button class="pill-toggle ${c.attendance === "presente" ? "on" : ""}" data-cal="${esc(c.id)}" data-val="presente" type="button">Presente</button>
                <button class="pill-toggle ${c.attendance === "assente" ? "absent" : ""}" data-cal="${esc(c.id)}" data-val="assente" type="button">Assente</button>
                <button class="pill-toggle ${c.attendance === "da_svolgere" ? "on" : ""}" data-cal="${esc(c.id)}" data-val="da_svolgere" type="button">Da svolgere</button>
              </div>`
        }
      </div>`;
            })
            .join("")
        : `<div class="empty-state">Nessuna lezione in questa vista per il filtro selezionato.</div>`
    }
  `;

  document.getElementById("btn-sync-cal").onclick = triggerCalendarSync;
  document.getElementById("btn-add-cal").onclick = openAddCalendarModal;
  main.querySelectorAll("[data-calview]").forEach((btn) => {
    btn.onclick = () => {
      calendarView = btn.dataset.calview;
      renderAll();
    };
  });
  main.querySelectorAll("[data-cal]").forEach((b) => {
    b.onclick = () => {
      const item = appState.calendar.find((c) => c.id === b.dataset.cal);
      if (item) {
        item.attendance = b.dataset.val;
        persistState();
      }
    };
  });
}

function renderSbobine(main) {
  let rows = (appState.lessons || []).filter((l) => subjectFilter === "all" || l.subject === subjectFilter);
  if (onlyTodoLessons) rows = rows.filter((l) => !l.skip_review && (!l.aligned || !l.studied));
  // Ordine strettamente cronologico dalla prima lezione in poi
  rows = [...rows].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || a.number - b.number);

  main.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Sbobine e Slide (cronologico · ${rows.length})</h2>
      <div style="display:flex; gap:6px;">
        <button class="btn-small ${onlyTodoLessons ? "primary" : ""}" id="btn-todo-lessons" type="button">Solo da fare</button>
        <button class="btn-small primary" id="btn-add-lesson" type="button">+ Lezione</button>
      </div>
    </div>
    ${
      rows.length
        ? rows
            .map((l) => {
              const s = subjectOf(l.subject);
              const allDone = l.slides && l.aligned && l.studied;
              const prioKey = l.priority || "";
              const bigTitle = `${s.label} · ${l.number ? `Lezione ${l.number}` : "Extra"} · ${formatDateShort(l.date)}`;
              return `
      <div class="card ${allDone ? "done-card" : ""}" style="--subj-color:${esc(s.color)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge ${esc(prioKey)} clickable" data-lprio="${esc(l.id)}">${esc(PRIORITY_LABEL[prioKey])}</span>
              ${l.skip_review ? `<span class="badge">Solo al bisogno</span>` : allDone ? `<span class="badge ok">Completata ✓</span>` : ""}
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(bigTitle)}</h3>
            <p class="card-subtitle">${esc(l.title)}</p>
          </div>
        </div>
        ${l.notes ? `<p class="card-notes">${esc(l.notes)}</p>` : ""}
        <div class="toggle-row">
          <button class="pill-toggle ${l.audio ? "on" : ""}" data-ltog="${esc(l.id)}:audio" type="button">Audio</button>
          <button class="pill-toggle ${l.slides ? "on" : ""}" data-ltog="${esc(l.id)}:slides" type="button">Slide</button>
          <button class="pill-toggle ${l.aligned ? "on" : ""}" data-ltog="${esc(l.id)}:aligned" type="button">Sbobinata</button>
          ${l.skip_review ? "" : `<button class="pill-toggle ${l.studied ? "on" : ""}" data-ltog="${esc(l.id)}:studied" type="button">Controllata ✓</button>`}
        </div>
      </div>`;
            })
            .join("")
        : `<div class="empty-state">Nessuna sbobina da controllare con questo filtro.</div>`
    }
  `;

  document.getElementById("btn-todo-lessons").onclick = () => {
    onlyTodoLessons = !onlyTodoLessons;
    renderAll();
  };
  document.getElementById("btn-add-lesson").onclick = openAddLessonModal;
  main.querySelectorAll("[data-lprio]").forEach((b) => {
    b.onclick = () => {
      const l = appState.lessons.find((x) => x.id === b.dataset.lprio);
      if (l) {
        l.priority = PRIORITY_NEXT[l.priority || ""];
        persistState();
      }
    };
  });
  main.querySelectorAll("[data-ltog]").forEach((b) => {
    b.onclick = () => {
      const [id, field] = b.dataset.ltog.split(":");
      const l = appState.lessons.find((x) => x.id === id);
      if (l) {
        l[field] = !l[field];
        if (field === "studied" && l.studied && !l.completed_at) {
          l.completed_at = todayIso();
        }
        persistState(field === "studied" && l.studied ? "Sbobina salvata in Mémoire ✓" : "Salvato sul Mac");
      }
    };
  });
  main.querySelectorAll("[data-read]").forEach((b) => {
    b.onclick = () => openDocReader(b.dataset.read);
  });
}

function bookCategoryOf(b) {
  const cat = (b.category || "").toLowerCase();
  const src = (b.source_type || "").toLowerCase();
  if (cat === "obbligatorio" || src.includes("obbligatorio")) return "obbligatorio";
  if (cat === "piacere" || src.includes("piacere")) return "piacere";
  return "consigliato";
}

function renderLibri(main) {
  const baseRows = (appState.books || []).filter((b) => subjectFilter === "all" || b.subject === subjectFilter);
  const countObbg = baseRows.filter((b) => bookCategoryOf(b) === "obbligatorio").length;
  const countCons = baseRows.filter((b) => bookCategoryOf(b) === "consigliato").length;
  const countPiac = baseRows.filter((b) => bookCategoryOf(b) === "piacere").length;
  const countToBuy = baseRows.filter((b) => !b.comprato).length;
  const countToStudy = baseRows.filter((b) => !b.schematizzato).length;

  let rows = baseRows;
  if (bookFilter === "obbligatorio") {
    rows = baseRows.filter((b) => bookCategoryOf(b) === "obbligatorio");
  } else if (bookFilter === "consigliato") {
    rows = baseRows.filter((b) => bookCategoryOf(b) === "consigliato");
  } else if (bookFilter === "piacere") {
    rows = baseRows.filter((b) => bookCategoryOf(b) === "piacere");
  } else if (bookFilter === "to_buy") {
    rows = baseRows.filter((b) => !b.comprato);
  } else if (bookFilter === "to_study") {
    rows = baseRows.filter((b) => !b.schematizzato);
  }

  const subjOrder = { marketing: 0, diritto: 1, metodologia: 2, comunicazione: 3, generale: 4, piacere: 4 };
  const catRank = { obbligatorio: 0, consigliato: 1, piacere: 2 };
  const bookGroupInfo = (b) => {
    const cat = bookCategoryOf(b);
    if (cat === "piacere" && b.subject === "generale") {
      return { key: "piacere", rank: 4, label: "Piacere", color: "#0d9488" };
    }
    const s = subjectOf(b.subject);
    return { key: b.subject, rank: subjOrder[b.subject] ?? 5, label: s.label, color: s.color };
  };

  rows = [...rows].sort((a, b) => {
    return (
      bookGroupInfo(a).rank - bookGroupInfo(b).rank ||
      Number(Boolean(a.schematizzato)) - Number(Boolean(b.schematizzato)) ||
      (catRank[bookCategoryOf(a)] ?? 9) - (catRank[bookCategoryOf(b)] ?? 9) ||
      (PRIORITY_ORDER[a.priority || ""] ?? 3) - (PRIORITY_ORDER[b.priority || ""] ?? 3) ||
      a.title.localeCompare(b.title)
    );
  });

  const groupCounts = {};
  rows.forEach((b) => {
    const k = bookGroupInfo(b).key;
    groupCounts[k] = (groupCounts[k] || 0) + 1;
  });

  const emptyMsg =
    subjectFilter === "comunicazione" && baseRows.length === 0
      ? "Nessun libro ancora per Comunicazione Sociale (da chiedere alla docente lunedì/martedì, oppure usa + Libro)."
      : "Nessun libro con questo filtro. Usa + Libro per aggiungerne uno nuovo.";

  let lastGroupKey = "";
  const cardsHtml = rows.length
    ? rows
        .map((b) => {
          const s = subjectOf(b.subject);
          const prioKey = b.priority || "";
          const cat = bookCategoryOf(b);
          const isPiac = cat === "piacere";
          const catLabel = cat === "obbligatorio" ? "Obbligatorio" : isPiac ? "Piacere" : "Consigliato";
          const catClass = cat === "obbligatorio" ? "obbg" : isPiac ? "piac" : "";
          const cardColor = isPiac && b.subject === "generale" ? "#0d9488" : s.color;
          const showSubjBadge = !(isPiac && b.subject === "generale");
          const grp = bookGroupInfo(b);
          let headHtml = "";
          if (subjectFilter === "all" && grp.key !== lastGroupKey) {
            lastGroupKey = grp.key;
            headHtml = `<div class="book-group-head"><span class="chip-dot" style="background:${esc(grp.color)}"></span><span>${esc(grp.label)} (${groupCounts[grp.key]})</span></div>`;
          }
          return `${headHtml}
      <div class="card ${b.schematizzato ? "done-card" : ""}" style="--subj-color:${esc(cardColor)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              ${showSubjBadge ? `<span class="badge">${esc(s.label)}</span>` : ""}
              <span class="badge ${catClass}">${catLabel}</span>
              ${(b.format || "").toLowerCase() === "pdf" ? '<span class="badge pdf">PDF</span>' : ""}
              ${b.delivery === "arrivato" ? `<span class="badge ok clickable" data-bdeliv="${esc(b.id)}">Arrivato ✓</span>` : b.delivery === "in_arrivo" ? `<span class="badge media clickable" data-bdeliv="${esc(b.id)}">In arrivo</span>` : ""}
              <span class="badge ${esc(prioKey)} clickable" data-bprio="${esc(b.id)}">${esc(PRIORITY_LABEL[prioKey])}</span>
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(b.title)}</h3>
            ${b.author ? `<div class="card-meta">${esc(b.author)}</div>` : ""}
          </div>
        </div>
        ${b.notes ? `<p class="card-notes">${esc(b.notes)}</p>` : ""}
        <div class="flag-row">
          <button class="flag-check ${b.comprato ? "checked" : ""}" data-bcomp="${esc(b.id)}" type="button">
            <span class="flag-box">${b.comprato ? "✓" : ""}</span>
            <span>${b.comprato ? "Comprato" : "Non comprato"}</span>
          </button>
          <button class="flag-check ${b.schematizzato ? "checked" : ""}" data-bshem="${esc(b.id)}" type="button">
            <span class="flag-box">${b.schematizzato ? "✓" : ""}</span>
            <span>${b.schematizzato ? "Schematizzato" : "Non schematizzato"}</span>
          </button>
        </div>
        ${b.doc_path ? `<div class="toggle-row"><button class="pill-toggle reader" data-read="${esc(b.doc_path)}" type="button">Apri scheda</button></div>` : ""}
      </div>`;
        })
        .join("")
    : `<div class="empty-state">${esc(emptyMsg)}</div>`;

  main.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Libri (${rows.length})</h2>
      <button class="btn-small primary" id="btn-add-book" type="button">+ Libro</button>
    </div>
    <div class="seg-bar" aria-label="Filtri libri">
      <button class="seg-btn ${bookFilter === "all" ? "active" : ""}" data-bflt="all" type="button">Tutti (${baseRows.length})</button>
      <button class="seg-btn ${bookFilter === "obbligatorio" ? "active" : ""}" data-bflt="obbligatorio" type="button">Obbligatori (${countObbg})</button>
      <button class="seg-btn ${bookFilter === "consigliato" ? "active" : ""}" data-bflt="consigliato" type="button">Consigliati (${countCons})</button>
      <button class="seg-btn ${bookFilter === "piacere" ? "active" : ""}" data-bflt="piacere" type="button">Piacere (${countPiac})</button>
      <button class="seg-btn ${bookFilter === "to_buy" ? "active" : ""}" data-bflt="to_buy" type="button">Da comprare (${countToBuy})</button>
      <button class="seg-btn ${bookFilter === "to_study" ? "active" : ""}" data-bflt="to_study" type="button">Da schematizzare (${countToStudy})</button>
    </div>
    ${cardsHtml}
  `;

  document.getElementById("btn-add-book").onclick = openAddBookModal;
  main.querySelectorAll("[data-bflt]").forEach((btn) => {
    btn.onclick = () => {
      bookFilter = btn.dataset.bflt;
      renderAll();
    };
  });
  main.querySelectorAll("[data-bprio]").forEach((btn) => {
    btn.onclick = () => {
      const b = appState.books.find((x) => x.id === btn.dataset.bprio);
      if (b) {
        b.priority = PRIORITY_NEXT[b.priority || ""];
        persistState();
      }
    };
  });
  main.querySelectorAll("[data-bdeliv]").forEach((btn) => {
    btn.onclick = () => {
      const b = appState.books.find((x) => x.id === btn.dataset.bdeliv);
      if (b) {
        b.delivery = b.delivery === "arrivato" ? "in_arrivo" : "arrivato";
        persistState();
      }
    };
  });
  main.querySelectorAll("[data-bcomp]").forEach((btn) => {
    btn.onclick = () => {
      const b = appState.books.find((x) => x.id === btn.dataset.bcomp);
      if (b) {
        b.comprato = !Boolean(b.comprato);
        persistState();
      }
    };
  });
  main.querySelectorAll("[data-bshem]").forEach((btn) => {
    btn.onclick = () => {
      const b = appState.books.find((x) => x.id === btn.dataset.bshem);
      if (b) {
        b.schematizzato = !Boolean(b.schematizzato);
        if (b.schematizzato && !b.completed_at) {
          b.completed_at = todayIso();
        }
        persistState(b.schematizzato ? "Libro salvato in Mémoire ✓" : "Salvato sul Mac");
      }
    };
  });
  main.querySelectorAll("[data-read]").forEach((btn) => {
    btn.onclick = () => openDocReader(btn.dataset.read);
  });
}

const OUTCOME_LABELS = { bene: "Bene ✓", medio: "Medio", male: "Male" };
const OUTCOME_BADGE_CLASS = { bene: "ok", medio: "media", male: "alta" };

function normalizeOutcome(val) {
  if (val === "cosi_cosi") return "medio";
  return val || "";
}

function renderDeadlineCard(d, isExam) {
  const s = subjectOf(d.subject);
  const cardColor = isExam ? s.color : deadlineColor(d);
  const metaLabel = !isExam && isPazzeItem(d) ? `Pazze · ${s.label}` : s.label;
  const left = daysUntil(d.due_date);
  const leftLabel = left === null ? "" : left < 0 ? "Scaduta" : left === 0 ? "Oggi!" : `Tra ${left} giorni`;
  const badgeLabel = isExam ? "Esame" : (d.scope || "individuale");
  const doneLabel = isExam ? "Segna fatto ✓" : "Segna fatta ✓";
  return `
      <div class="card" style="--subj-color:${esc(cardColor)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge">${esc(formatDateIt(d.due_date))}</span>
              ${leftLabel ? `<span class="badge ${left <= 7 ? "alta" : ""}">${esc(leftLabel)}</span>` : ""}
              <span class="badge">${esc(badgeLabel)}</span>
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(d.title)}</h3>
            <div class="card-meta">${esc(metaLabel)}</div>
          </div>
          <button class="pill-toggle" data-dl="${esc(d.id)}" type="button">${doneLabel}</button>
        </div>
        ${d.notes ? `<p class="card-notes">${esc(d.notes)}</p>` : ""}
      </div>`;
}

function renderConsegne(main) {
  const scopedAll = (appState.deadlines || []).filter((d) => subjectFilter === "all" || d.subject === subjectFilter);
  const openRows = scopedAll
    .filter((d) => !d.done)
    .sort((a, b) => (a.due_date || "9999-12-31").localeCompare(b.due_date || "9999-12-31"));
  const openTasks = openRows.filter((d) => (d.scope || "").toLowerCase() !== "esame");
  const openExams = openRows.filter((d) => (d.scope || "").toLowerCase() === "esame");
  const doneCount = scopedAll.filter((d) => d.done && (d.scope || "").toLowerCase() !== "esame").length;

  main.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Consegne (più vicina in cima)</h2>
      <button class="btn-small primary" id="btn-add-dl" type="button">+ Consegna</button>
    </div>
    ${
      openTasks.length
        ? openTasks.map((d) => renderDeadlineCard(d, false)).join("")
        : `<div class="empty-state">Nessuna consegna aperta.</div>`
    }
    ${
      openExams.length
        ? `<button class="esami-banner" id="btn-go-esami" type="button" style="margin-top:14px">
            <div>
              <div class="tile-kicker" style="color:#7c3aed">Date degli esami (${openExams.length})</div>
              <div style="font-size:13.5px; font-weight:700; color:var(--ink); margin-top:2px">
                Prossimo: ${esc(formatDateIt(openExams[0].due_date))} · ${esc(openExams[0].title.replace(/^Esame\s+/i, ""))}
              </div>
            </div>
            <span class="badge">Apri →</span>
          </button>`
        : ""
    }
    ${
      doneCount
        ? `<button class="fatto-banner" id="btn-go-memoire" type="button">
            <span>Vedi ${doneCount} ${doneCount === 1 ? "consegna archiviata" : "consegne archiviate"} in <strong>Mémoire</strong></span>
            <span class="badge ok">Apri →</span>
          </button>`
        : ""
    }
  `;

  document.getElementById("btn-add-dl").onclick = openAddDeadlineModal;
  const goEx = document.getElementById("btn-go-esami");
  if (goEx) goEx.onclick = () => switchTab("esami");
  const goMem = document.getElementById("btn-go-memoire");
  if (goMem) goMem.onclick = () => {
    memoireCategory = "consegne";
    switchTab("memoire");
  };
  main.querySelectorAll("[data-dl]").forEach((btn) => {
    btn.onclick = () => {
      const d = appState.deadlines.find((x) => x.id === btn.dataset.dl);
      if (d) {
        d.done = true;
        d.completed_at = d.completed_at || todayIso();
        d.outcome = normalizeOutcome(d.outcome);
        d.outcome_notes = d.outcome_notes || "";
        persistState("Spostata in Mémoire ✓");
      }
    };
  });
}

function renderEsami(main) {
  const scopedAll = (appState.deadlines || []).filter(
    (d) => (d.scope || "").toLowerCase() === "esame" && (subjectFilter === "all" || d.subject === subjectFilter)
  );
  const openExams = scopedAll
    .filter((d) => !d.done)
    .sort((a, b) => (a.due_date || "9999-12-31").localeCompare(b.due_date || "9999-12-31"));
  const doneExams = scopedAll.filter((d) => d.done);

  main.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Date degli esami (${openExams.length})</h2>
      <button class="btn-small primary" id="btn-add-exam" type="button">+ Esame</button>
    </div>
    ${
      openExams.length
        ? openExams.map((d) => renderDeadlineCard(d, true)).join("")
        : `<div class="empty-state">Nessun esame aperto con questo filtro.</div>`
    }
    ${
      doneExams.length
        ? `<button class="fatto-banner" id="btn-go-memoire-ex" type="button">
            <span>Vedi ${doneExams.length} ${doneExams.length === 1 ? "esame archiviato" : "esami archiviati"} in <strong>Mémoire</strong></span>
            <span class="badge ok">Apri →</span>
          </button>`
        : ""
    }
  `;

  document.getElementById("btn-add-exam").onclick = openAddExamModal;
  const goMem = document.getElementById("btn-go-memoire-ex");
  if (goMem) goMem.onclick = () => {
    memoireCategory = "consegne";
    switchTab("memoire");
  };
  main.querySelectorAll("[data-dl]").forEach((btn) => {
    btn.onclick = () => {
      const d = appState.deadlines.find((x) => x.id === btn.dataset.dl);
      if (d) {
        d.done = true;
        d.completed_at = d.completed_at || todayIso();
        d.outcome = normalizeOutcome(d.outcome);
        d.outcome_notes = d.outcome_notes || "";
        persistState("Esame archiviato in Mémoire ✓");
      }
    };
  });
}

function openAddExamModal() {
  openModal(
    "Nuovo esame",
    `
    <form class="form-grid" id="form-ex">
      <label class="field">Materia <select id="ex-s">${subjectOptionsHtml()}</select></label>
      <label class="field">Data esame <input id="ex-d" type="date" required /></label>
      <label class="field">Nome esame <input id="ex-t" required placeholder="Es. Esame Storia e Teoria..." /></label>
      <label class="field">Note <textarea id="ex-n" placeholder="Aula, modalità, appunti..."></textarea></label>
      <button class="btn-small primary" type="submit" style="padding:12px">Aggiungi esame</button>
    </form>`
  );
  document.getElementById("form-ex").onsubmit = (e) => {
    e.preventDefault();
    appState.deadlines.push({
      id: "dl-ex-" + Date.now(),
      due_date: document.getElementById("ex-d").value,
      title: document.getElementById("ex-t").value.trim(),
      subject: document.getElementById("ex-s").value,
      scope: "esame",
      priority: "alta",
      done: false,
      outcome: "",
      outcome_notes: "",
      notes: document.getElementById("ex-n").value.trim(),
    });
    closeModal();
    persistState("Esame aggiunto ✓");
  };
}

function renderMemoire(main) {
  const matchSubj = (sk) => subjectFilter === "all" || sk === subjectFilter;

  const doneDeadlines = (appState.deadlines || []).filter((d) => matchSubj(d.subject) && d.done);
  const doneLessons = (appState.lessons || []).filter((l) => matchSubj(l.subject) && l.studied);
  const doneBooks = (appState.books || []).filter((b) => matchSubj(b.subject) && b.schematizzato);
  const donePrio = (appState.priorities || []).filter((p) => matchSubj(p.subject) && p.done);
  const donePazze =
    subjectFilter === "all" || subjectFilter === "marketing"
      ? ((appState.pazze && appState.pazze.items) || []).filter((x) => x.done)
      : [];

  const doneTasks = [...donePrio, ...donePazze];
  const totalAll = doneDeadlines.length + doneLessons.length + doneBooks.length + doneTasks.length;

  const entries = [];
  doneDeadlines.forEach((d) => {
    entries.push({
      kind: "consegne",
      item: d,
      sortDate: d.completed_at || d.due_date || "",
    });
  });
  doneLessons.forEach((l) => {
    entries.push({
      kind: "sbobine",
      item: l,
      sortDate: l.completed_at || l.date || "",
    });
  });
  doneBooks.forEach((b) => {
    entries.push({
      kind: "libri",
      item: b,
      sortDate: b.completed_at || "",
    });
  });
  donePrio.forEach((p) => {
    entries.push({
      kind: "compiti",
      subKind: "prio",
      item: p,
      sortDate: p.completed_at || "",
    });
  });
  donePazze.forEach((pz) => {
    entries.push({
      kind: "compiti",
      subKind: "pazze",
      item: pz,
      sortDate: pz.completed_at || pz.due_date || "",
    });
  });

  let rows = memoireCategory === "all" ? entries : entries.filter((e) => e.kind === memoireCategory);
  if (memoireCategory === "consegne" && memoireOutcomeFilter !== "all") {
    rows = rows.filter((e) => {
      const out = normalizeOutcome(e.item.outcome);
      return memoireOutcomeFilter === "unrated" ? !out : out === memoireOutcomeFilter;
    });
  }
  rows = [...rows].sort((a, b) => (b.sortDate || "").localeCompare(a.sortDate || ""));

  const cntBene = doneDeadlines.filter((d) => normalizeOutcome(d.outcome) === "bene").length;
  const cntMedio = doneDeadlines.filter((d) => normalizeOutcome(d.outcome) === "medio").length;
  const cntMale = doneDeadlines.filter((d) => normalizeOutcome(d.outcome) === "male").length;
  const cntUnrated = doneDeadlines.filter((d) => !normalizeOutcome(d.outcome)).length;

  const outcomeSubbar =
    memoireCategory === "consegne"
      ? `<div class="seg-bar" aria-label="Filtra esito consegne">
          <button class="seg-btn ${memoireOutcomeFilter === "all" ? "active" : ""}" data-mout="all" type="button">Tutte (${doneDeadlines.length})</button>
          <button class="seg-btn ${memoireOutcomeFilter === "bene" ? "active" : ""}" data-mout="bene" type="button">Bene (${cntBene})</button>
          <button class="seg-btn ${memoireOutcomeFilter === "medio" ? "active" : ""}" data-mout="medio" type="button">Medio (${cntMedio})</button>
          <button class="seg-btn ${memoireOutcomeFilter === "male" ? "active" : ""}" data-mout="male" type="button">Male (${cntMale})</button>
          <button class="seg-btn ${memoireOutcomeFilter === "unrated" ? "active" : ""}" data-mout="unrated" type="button">Da valutare (${cntUnrated})</button>
        </div>`
      : "";

  const cardsHtml = rows.length
    ? rows
        .map((e) => {
          if (e.kind === "consegne") {
            const d = e.item;
            const s = subjectOf(d.subject);
            const cardColor = (d.scope || "").toLowerCase() === "esame" ? s.color : deadlineColor(d);
            const out = normalizeOutcome(d.outcome);
            const outLabel = OUTCOME_LABELS[out] || "";
            const outCls = OUTCOME_BADGE_CLASS[out] || "";
            return `
      <div class="card" style="--subj-color:${esc(cardColor)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge">Consegna</span>
              <span class="badge">${esc(formatDateIt(d.due_date))}</span>
              ${outLabel ? `<span class="badge ${esc(outCls)}">${esc(outLabel)}</span>` : `<span class="badge">Da valutare</span>`}
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(d.title)}</h3>
            <div class="card-meta">${esc(s.label)} · ${esc(d.scope || "individuale")}</div>
          </div>
          <button class="btn-small" data-reopen-dl="${esc(d.id)}" type="button">Riapri</button>
        </div>
        ${d.notes ? `<p class="card-notes">${esc(d.notes)}</p>` : ""}
        ${d.outcome_notes ? `<p class="card-notes outcome-note"><strong>Esito / feedback:</strong> ${esc(d.outcome_notes)}</p>` : ""}
        <div class="toggle-row">
          <button class="pill-toggle ${out === "bene" ? "on" : ""}" data-outcome="${esc(d.id)}:bene" type="button">Bene ✓</button>
          <button class="pill-toggle ${out === "medio" ? "warn" : ""}" data-outcome="${esc(d.id)}:medio" type="button">Medio</button>
          <button class="pill-toggle ${out === "male" ? "absent" : ""}" data-outcome="${esc(d.id)}:male" type="button">Male</button>
          <button class="pill-toggle reader" data-outnote="${esc(d.id)}" type="button">${d.outcome_notes ? "Modifica esito" : "Nota esito"}</button>
        </div>
      </div>`;
          }
          if (e.kind === "sbobine") {
            const l = e.item;
            const s = subjectOf(l.subject);
            const bigTitle = `${s.label} · ${l.number ? `Lezione ${l.number}` : "Extra"} · ${formatDateShort(l.date)}`;
            return `
      <div class="card" style="--subj-color:${esc(s.color)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge ok">Sbobina finita ✓</span>
              ${l.completed_at ? `<span class="badge">${esc(formatDateShort(l.completed_at))}</span>` : ""}
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(bigTitle)}</h3>
            <p class="card-subtitle">${esc(l.title)}</p>
          </div>
          <button class="btn-small" data-reopen-lesson="${esc(l.id)}" type="button">Riapri</button>
        </div>
      </div>`;
          }
          if (e.kind === "libri") {
            const b = e.item;
            const s = subjectOf(b.subject);
            const isPiac = bookCategoryOf(b) === "piacere" && b.subject === "generale";
            const color = isPiac ? "#0d9488" : s.color;
            return `
      <div class="card" style="--subj-color:${esc(color)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge ok">Libro finito ✓</span>
              <span class="badge">${esc(isPiac ? "Piacere" : s.label)}</span>
              ${b.completed_at ? `<span class="badge">${esc(formatDateShort(b.completed_at))}</span>` : ""}
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(b.title)}</h3>
            ${b.author ? `<div class="card-meta">${esc(b.author)}</div>` : ""}
          </div>
          <button class="btn-small" data-reopen-book="${esc(b.id)}" type="button">Riapri</button>
        </div>
        ${b.notes ? `<p class="card-notes">${esc(b.notes)}</p>` : ""}
        ${b.doc_path ? `<div class="toggle-row"><button class="pill-toggle reader" data-read="${esc(b.doc_path)}" type="button">Apri scheda</button></div>` : ""}
      </div>`;
          }
          if (e.subKind === "pazze") {
            const pz = e.item;
            return `
      <div class="card" style="--subj-color:#0f766e">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge ok">Compito Pazze ✓</span>
              ${pz.due_date ? `<span class="badge">${esc(formatDateIt(pz.due_date))}</span>` : ""}
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(pz.title)}</h3>
            <div class="card-meta">Pazze · Gruppo Marketing</div>
          </div>
          <button class="btn-small" data-reopen-pazze="${esc(pz.id)}" type="button">Riapri</button>
        </div>
        ${pz.notes ? `<p class="card-notes">${esc(pz.notes)}</p>` : ""}
      </div>`;
          }
          const p = e.item;
          const s = subjectOf(p.subject);
          return `
      <div class="card" style="--subj-color:${esc(s.color)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge ok">Compito fatto ✓</span>
              <span class="badge">${esc(s.label)}</span>
              ${p.completed_at ? `<span class="badge">${esc(formatDateShort(p.completed_at))}</span>` : ""}
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(p.title)}</h3>
          </div>
          <button class="btn-small" data-reopen-prio="${esc(p.id)}" type="button">Riapri</button>
        </div>
        ${p.notes ? `<p class="card-notes">${esc(p.notes)}</p>` : ""}
      </div>`;
        })
        .join("")
    : `<div class="empty-state">Qui si raccoglie tutto ciò che porti a termine: consegne (con esito Bene/Medio/Male), sbobine controllate, libri schematizzati e compiti chiusi.</div>`;

  main.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Mémoire (${totalAll})</h2>
      <button class="btn-small primary" id="btn-add-memoire-dl" type="button">+ Consegna fatta</button>
    </div>
    <div class="seg-bar" aria-label="Filtra categoria Mémoire">
      <button class="seg-btn ${memoireCategory === "all" ? "active" : ""}" data-mcat="all" type="button">Tutto (${totalAll})</button>
      <button class="seg-btn ${memoireCategory === "consegne" ? "active" : ""}" data-mcat="consegne" type="button">Consegne (${doneDeadlines.length})</button>
      <button class="seg-btn ${memoireCategory === "sbobine" ? "active" : ""}" data-mcat="sbobine" type="button">Sbobine (${doneLessons.length})</button>
      <button class="seg-btn ${memoireCategory === "libri" ? "active" : ""}" data-mcat="libri" type="button">Libri (${doneBooks.length})</button>
      <button class="seg-btn ${memoireCategory === "compiti" ? "active" : ""}" data-mcat="compiti" type="button">Compiti (${doneTasks.length})</button>
    </div>
    ${outcomeSubbar}
    ${cardsHtml}
  `;

  document.getElementById("btn-add-memoire-dl").onclick = openAddDoneDeadlineModal;
  main.querySelectorAll("[data-mcat]").forEach((btn) => {
    btn.onclick = () => {
      memoireCategory = btn.dataset.mcat;
      if (memoireCategory !== "consegne") memoireOutcomeFilter = "all";
      renderAll();
    };
  });
  main.querySelectorAll("[data-mout]").forEach((btn) => {
    btn.onclick = () => {
      memoireOutcomeFilter = btn.dataset.mout;
      renderAll();
    };
  });
  main.querySelectorAll("[data-outcome]").forEach((btn) => {
    btn.onclick = () => {
      const [id, val] = btn.dataset.outcome.split(":");
      const d = (appState.deadlines || []).find((x) => x.id === id);
      if (d) {
        d.outcome = normalizeOutcome(d.outcome) === val ? "" : val;
        persistState();
      }
    };
  });
  main.querySelectorAll("[data-outnote]").forEach((btn) => {
    btn.onclick = () => openOutcomeNoteModal(btn.dataset.outnote);
  });
  main.querySelectorAll("[data-reopen-dl]").forEach((btn) => {
    btn.onclick = () => {
      const d = (appState.deadlines || []).find((x) => x.id === btn.dataset.reopenDl);
      if (d) {
        d.done = false;
        persistState("Rimessa in Consegne");
      }
    };
  });
  main.querySelectorAll("[data-reopen-lesson]").forEach((btn) => {
    btn.onclick = () => {
      const l = (appState.lessons || []).find((x) => x.id === btn.dataset.reopenLesson);
      if (l) {
        l.studied = false;
        persistState("Rimessa in Sbobine");
      }
    };
  });
  main.querySelectorAll("[data-reopen-book]").forEach((btn) => {
    btn.onclick = () => {
      const b = (appState.books || []).find((x) => x.id === btn.dataset.reopenBook);
      if (b) {
        b.schematizzato = false;
        persistState("Rimesso in Libri");
      }
    };
  });
  main.querySelectorAll("[data-reopen-prio]").forEach((btn) => {
    btn.onclick = () => {
      const p = (appState.priorities || []).find((x) => x.id === btn.dataset.reopenPrio);
      if (p) {
        p.done = false;
        persistState("Rimesso in Home");
      }
    };
  });
  main.querySelectorAll("[data-reopen-pazze]").forEach((btn) => {
    btn.onclick = () => {
      const pz = ensurePazzeState().items.find((x) => x.id === btn.dataset.reopenPazze);
      if (pz) {
        pz.done = false;
        persistState("Rimesso in Pazze");
      }
    };
  });
  main.querySelectorAll("[data-read]").forEach((btn) => {
    btn.onclick = () => openDocReader(btn.dataset.read);
  });
}

function renderProgramma(main) {
  const switcherHtml = `
    <div class="seg-bar" aria-label="Vista Programma">
      <button class="seg-btn ${programmaView === "piano" ? "active" : ""}" data-progview="piano" type="button">Piano giorno per giorno</button>
      <button class="seg-btn ${programmaView === "syllabus" ? "active" : ""}" data-progview="syllabus" type="button">Programmi corsi IED</button>
    </div>
  `;
  if (programmaView === "piano") {
    renderPianoBody(main, switcherHtml);
    return;
  }

  const blocks = (appState.syllabus || []).filter((b) => subjectFilter === "all" || b.subject === subjectFilter);
  main.innerHTML = `
    ${switcherHtml}
    <div class="section-head" style="flex-direction:column; align-items:flex-start; gap:3px;">
      <h2 class="section-title">Programmi ufficiali IED</h2>
      <p class="card-meta">Programmi ufficiali dei corsi IED: spunta gli argomenti man mano che li studi.</p>
    </div>
    ${blocks
      .map((b) => {
        const s = subjectOf(b.subject);
        const total = (b.topics || []).length;
        const done = (b.topics || []).filter((t) => t.done).length;
        const pct = total ? Math.round((done / total) * 100) : 0;
        return `
      <div class="card" style="--subj-color:${esc(s.color)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge">${esc(s.label)}</span>
              ${total ? `<span class="badge ok">${done}/${total} (${pct}%)</span>` : `<span class="badge">In attesa PDF</span>`}
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(b.course_name)}</h3>
            <div class="card-meta">${esc(b.lecturers)}</div>
            <div class="card-meta">Esame: ${esc(b.exam_mode)}</div>
          </div>
          <button class="btn-small" data-add-topic="${esc(b.subject)}" type="button">+ Tema</button>
        </div>
        ${total ? `<div class="progress-track"><div class="progress-fill" style="width:${pct}%; background:${esc(s.color)}"></div></div>` : ""}
        <p class="card-notes">${esc(b.summary)}</p>
        ${
          total
            ? `<div class="topic-list">
                ${b.topics
                  .map(
                    (t) => `
                  <button class="topic-item ${t.done ? "done" : ""}" data-topic="${esc(b.subject)}:${esc(t.id)}" type="button">
                    <span class="topic-box">${t.done ? "✓" : ""}</span>
                    <span class="topic-text">${esc(t.title)}</span>
                  </button>`
                  )
                  .join("")}
              </div>`
            : ""
        }
      </div>`;
      })
      .join("")}
  `;

  main.querySelectorAll("[data-progview]").forEach((btn) => {
    btn.onclick = () => {
      programmaView = btn.dataset.progview;
      renderAll();
    };
  });
  main.querySelectorAll("[data-topic]").forEach((btn) => {
    btn.onclick = () => {
      const [subj, tid] = btn.dataset.topic.split(":");
      const blk = (appState.syllabus || []).find((x) => x.subject === subj);
      const tp = blk && (blk.topics || []).find((x) => x.id === tid);
      if (tp) {
        tp.done = !tp.done;
        persistState();
      }
    };
  });
  main.querySelectorAll("[data-add-topic]").forEach((btn) => {
    btn.onclick = () => openAddTopicModal(btn.dataset.addTopic);
  });
}

function ensurePazzeState() {
  if (!appState.pazze) {
    appState.pazze = {
      name: "Pazze",
      scope: "Gruppo di lavoro e Project Work (Marketing Culturale · salute mentale e istituzioni). Qui teniamo solo le cose importanti; ricerche e articoli pesanti restano sul Mac.",
      items: [],
    };
  }
  appState.pazze.items = appState.pazze.items || [];
  return appState.pazze;
}

function renderPazze(main) {
  const pz = ensurePazzeState();
  const items = [...pz.items].sort((a, b) => {
    if (Boolean(a.done) !== Boolean(b.done)) return Number(Boolean(a.done)) - Number(Boolean(b.done));
    return (a.due_date || "9999-12-31").localeCompare(b.due_date || "9999-12-31");
  });

  const pzHref = IS_DEMO ? "./pz/" : "http://localhost:8766";

  main.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Pazze</h2>
      <button class="btn-small primary" id="btn-add-pazze" type="button">+ Aggiungi</button>
    </div>

    <div class="card" style="--subj-color:#11100f">
      <div class="card-top">
        <div>
          <div class="badge-row">
            <span class="badge" style="background:#EFFF00; color:#11100f; border-color:#d9e600; font-weight:900;">pz</span>
            <span class="badge">App di gruppo (AES-256)</span>
          </div>
          <h3 class="card-title" style="margin-top:6px">Archivio «I Dimenticati»</h3>
          <p class="card-notes">Linea del tempo Leggi vs Realtà dal 1973 a oggi, collage d’archivio e appunti condivisibili con le colleghe.</p>
        </div>
        <a class="btn-small primary" href="${esc(pzHref)}" target="_blank" rel="noopener" style="text-decoration:none; white-space:nowrap;">Apri Archivio pz ↗</a>
      </div>
    </div>

    ${
      items.length
        ? items
            .map((it) => {
              const prioKey = it.priority || "";
              return `
      <div class="card ${it.done ? "done-card" : ""}" style="--subj-color:#0f766e">
        <div class="card-top">
          <div>
            <div class="badge-row">
              ${it.due_date ? `<span class="badge">${esc(formatDateIt(it.due_date))}</span>` : ""}
              <span class="badge ${esc(prioKey)} clickable" data-pzprio="${esc(it.id)}">${esc(PRIORITY_LABEL[prioKey])}</span>
            </div>
            <h3 class="card-title" style="margin-top:6px; ${it.done ? "text-decoration:line-through;" : ""}">${esc(it.title)}</h3>
            ${it.notes ? `<p class="card-notes" style="margin-top:4px">${esc(it.notes)}</p>` : ""}
          </div>
          <button class="pill-toggle ${it.done ? "on" : ""}" data-pzdone="${esc(it.id)}" type="button">${it.done ? "Fatto ✓" : "Da fare"}</button>
        </div>
      </div>`;
            })
            .join("")
        : `<div class="empty-state">Nessuna attività aperta per Pazze.</div>`
    }
  `;

  document.getElementById("btn-add-pazze").onclick = openAddPazzeItemModal;
  main.querySelectorAll("[data-pzdone]").forEach((btn) => {
    btn.onclick = () => {
      const item = pz.items.find((x) => x.id === btn.dataset.pzdone);
      if (item) {
        item.done = !item.done;
        if (item.done && !item.completed_at) item.completed_at = todayIso();
        persistState(item.done ? "Archiviata in Mémoire ✓" : "Salvato sul Mac");
      }
    };
  });
  main.querySelectorAll("[data-pzprio]").forEach((btn) => {
    btn.onclick = () => {
      const item = pz.items.find((x) => x.id === btn.dataset.pzprio);
      if (item) {
        item.priority = PRIORITY_NEXT[item.priority || ""];
        persistState();
      }
    };
  });
}

function openEditPazzeScopeModal() {
  const pz = ensurePazzeState();
  openModal(
    "Aggiorna scopo del gruppo Pazze",
    `
    <form class="form-grid" id="form-pz-scope">
      <label class="field">Forma e scopi del gruppo
        <textarea id="pz-scope-txt" required>${esc(pz.scope || "")}</textarea>
      </label>
      <button class="btn-small primary" type="submit" style="padding:12px">Salva scopo</button>
    </form>`
  );
  document.getElementById("form-pz-scope").onsubmit = (e) => {
    e.preventDefault();
    pz.scope = document.getElementById("pz-scope-txt").value.trim();
    closeModal();
    persistState();
  };
}

function openAddPazzeItemModal() {
  const pz = ensurePazzeState();
  openModal(
    "Nuova cosa importante · Pazze",
    `
    <form class="form-grid" id="form-pz-item">
      <label class="field">Titolo <input id="pz-it-t" required placeholder="Es. Contatti enti, decisione su..." /></label>
      <label class="field">Scadenza (opzionale) <input id="pz-it-d" type="date" /></label>
      <label class="field">Priorità
        <select id="pz-it-p">
          <option value="alta">Urgente</option>
          <option value="media">Media</option>
          <option value="bassa">Bassa</option>
          <option value="">Nessuna</option>
        </select>
      </label>
      <label class="field">Note <textarea id="pz-it-n"></textarea></label>
      <button class="btn-small primary" type="submit" style="padding:12px">Salva in Pazze</button>
    </form>`
  );
  document.getElementById("form-pz-item").onsubmit = (e) => {
    e.preventDefault();
    pz.items.push({
      id: "pz-" + Date.now(),
      title: document.getElementById("pz-it-t").value.trim(),
      due_date: document.getElementById("pz-it-d").value,
      priority: document.getElementById("pz-it-p").value,
      done: false,
      notes: document.getElementById("pz-it-n").value.trim(),
    });
    closeModal();
    persistState();
  };
}

async function triggerCalendarSync() {
  if (IS_DEMO) {
    setStatusBadge("Demo statica · su Mac sync live Cineca ogni 30 min");
    renderAll();
    return;
  }
  const badge = document.getElementById("save-status");
  if (badge) badge.textContent = "Aggiornamento Cineca...";
  const res = await fetch("/api/sync-calendar", { method: "POST" });
  const data = await res.json();
  if (data.state) appState = data.state;
  if (badge) {
    badge.textContent = data.ok
      ? data.changes && data.changes.length
        ? `${data.changes.length} novità trovate!`
        : "Orario aggiornato · nessuna variazione"
      : data.error || "Errore aggiornamento";
  }
  renderAll();
}

function openModal(title, htmlContent) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = htmlContent;
  document.getElementById("modal-backdrop").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modal-backdrop").classList.add("hidden");
}

async function openDocReader(relPath) {
  if (IS_DEMO) {
    const lesson = (appState.lessons || []).find((l) => l.doc_path === relPath);
    const concept = (appState.concepts || []).find((c) => c.doc_path === relPath);
    const item = lesson || concept;
    const title = item ? item.title : "Scheda Second Brain";
    const body =
      (item && (item.demo_preview || item.summary)) ||
      "Versione integrale conservata sul Second Brain locale su Mac (0 token).";
    openModal(
      title,
      `<div class="doc-reader">${esc(body)}\n\n[Versione integrale e slide conservate sul Second Brain locale su Mac · 0 token]</div>`
    );
    return;
  }
  openModal("Caricamento documento...", "<p class='card-meta'>Apertura dal Second Brain su Mac...</p>");
  const res = await fetch("/api/doc?path=" + encodeURIComponent(relPath));
  const data = await res.json();
  if (!res.ok) {
    openModal("Errore", `<p>${esc(data.error || "Documento non disponibile")}</p>`);
    return;
  }
  openModal(data.title || "Documento", `<div class="doc-reader">${esc(data.content)}</div>`);
}

function subjectOptionsHtml(defaultKey = subjectFilter) {
  return Object.entries(appState.subjects || {})
    .map(([k, v]) => `<option value="${esc(k)}"${k === defaultKey ? " selected" : ""}>${esc(v.label)}</option>`)
    .join("");
}

function openQuickNoteModal() {
  openModal(
    "Nota al volo",
    `
    <form class="form-grid" id="form-qn">
      <label class="field">Materia <select id="qn-subj">${subjectOptionsHtml()}</select></label>
      <label class="field">Appunto rapido
        <textarea id="qn-text" placeholder="Es. Libro citato a lezione, domanda d'esame, idea..." required></textarea>
      </label>
      <button class="btn-small primary" type="submit" style="padding:12px">Salva nel Second Brain</button>
    </form>`
  );
  document.getElementById("form-qn").onsubmit = async (e) => {
    e.preventDefault();
    const subject = document.getElementById("qn-subj").value;
    const text = document.getElementById("qn-text").value.trim();
    if (!text) return;
    if (IS_DEMO) {
      appState.quick_notes = appState.quick_notes || [];
      appState.quick_notes.unshift({
        id: "qn-" + Date.now(),
        created_at: todayIso(),
        subject,
        text,
      });
      closeModal();
      persistState();
      return;
    }
    try {
      const res = await fetchWithTimeout(
        "/api/quick-note",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject, text }),
        },
        4000
      );
      const out = await res.json();
      if (res.ok && out.state) {
        appState = out.state;
        saveLocalCache(appState, false);
        setStatusBadge("Salvato sul Mac");
        closeModal();
        renderAll();
        return;
      }
      throw new Error("quick-note failed");
    } catch (err) {
      appState.quick_notes = appState.quick_notes || [];
      appState.quick_notes.unshift({
        id: "qn-" + Date.now(),
        created_at: todayIso(),
        subject,
        text,
      });
      closeModal();
      persistState("Salvato sul Mac");
    }
  };
}

function openAddPriorityModal() {
  openModal(
    "Nuova priorità di studio",
    `
    <form class="form-grid" id="form-pr">
      <label class="field">Materia <select id="pr-s">${subjectOptionsHtml()}</select></label>
      <label class="field">Cosa fare <input id="pr-t" required placeholder="Es. Schema capitolo 2..." /></label>
      <label class="field">Note <textarea id="pr-n"></textarea></label>
      <button class="btn-small primary" type="submit" style="padding:12px">Aggiungi priorità</button>
    </form>`
  );
  document.getElementById("form-pr").onsubmit = (e) => {
    e.preventDefault();
    const nextOrd = (appState.priorities || []).reduce((m, x) => Math.max(m, x.order || 0), 0) + 1;
    appState.priorities.push({
      id: "pr-" + Date.now(),
      order: nextOrd,
      title: document.getElementById("pr-t").value.trim(),
      subject: document.getElementById("pr-s").value,
      done: false,
      notes: document.getElementById("pr-n").value.trim(),
    });
    closeModal();
    persistState();
  };
}

function openAddBookModal() {
  openModal(
    "Aggiungi libro",
    `
    <form class="form-grid" id="form-book">
      <label class="field">Materia <select id="bk-s">${subjectOptionsHtml()}</select></label>
      <label class="field">Titolo del libro <input id="bk-t" required placeholder="Titolo esatto..." /></label>
      <label class="field">Autore <input id="bk-a" placeholder="Autore..." /></label>
      <label class="field">Tipo
        <select id="bk-cat">
          <option value="obbligatorio">Obbligatorio</option>
          <option value="consigliato">Consigliato</option>
          <option value="piacere">Piacere</option>
        </select>
      </label>
      <label class="check-row"><input id="bk-comp" type="checkbox" /> Già comprato</label>
      <label class="field">Note <textarea id="bk-n"></textarea></label>
      <button class="btn-small primary" type="submit" style="padding:12px">Salva libro</button>
    </form>`
  );
  document.getElementById("form-book").onsubmit = (e) => {
    e.preventDefault();
    const cat = document.getElementById("bk-cat").value;
    const srcMap = { obbligatorio: "Obbligatorio", consigliato: "Consigliato", piacere: "Piacere" };
    appState.books.push({
      id: "bk-" + Date.now(),
      subject: document.getElementById("bk-s").value,
      title: document.getElementById("bk-t").value.trim(),
      author: document.getElementById("bk-a").value.trim(),
      category: cat,
      source_type: srcMap[cat] || "Consigliato",
      priority: "",
      comprato: Boolean(document.getElementById("bk-comp").checked),
      schematizzato: false,
      doc_path: "",
      notes: document.getElementById("bk-n").value.trim(),
    });
    closeModal();
    persistState();
  };
}

function openAddLessonModal() {
  openModal(
    "Aggiungi lezione / sbobina",
    `
    <form class="form-grid" id="form-lesson">
      <label class="field">Materia <select id="ls-s">${subjectOptionsHtml()}</select></label>
      <label class="field">Numero lezione <input id="ls-num" type="number" min="1" value="1" required /></label>
      <label class="field">Titolo / Argomento <input id="ls-t" required /></label>
      <label class="field">Data <input id="ls-d" type="date" value="${todayIso()}" /></label>
      <button class="btn-small primary" type="submit" style="padding:12px">Salva lezione</button>
    </form>`
  );
  document.getElementById("form-lesson").onsubmit = (e) => {
    e.preventDefault();
    appState.lessons.push({
      id: "ls-" + Date.now(),
      subject: document.getElementById("ls-s").value,
      number: Number(document.getElementById("ls-num").value || 1),
      title: document.getElementById("ls-t").value.trim(),
      date: document.getElementById("ls-d").value,
      priority: "",
      audio: true,
      slides: false,
      aligned: false,
      studied: false,
      doc_path: "",
      notes: "",
    });
    closeModal();
    persistState();
  };
}

function openAddCalendarModal() {
  openModal(
    "Aggiungi lezione all’orario",
    `
    <form class="form-grid" id="form-cal">
      <label class="field">Materia <select id="cal-s">${subjectOptionsHtml()}</select></label>
      <label class="field">Giorno <input id="cal-d" type="date" required /></label>
      <label class="field">Orario inizio <input id="cal-st" type="time" value="09:30" required /></label>
      <label class="field">Orario fine <input id="cal-en" type="time" value="16:30" required /></label>
      <label class="field">Aula <input id="cal-r" value="IED" required /></label>
      <button class="btn-small primary" type="submit" style="padding:12px">Salva</button>
    </form>`
  );
  document.getElementById("form-cal").onsubmit = (e) => {
    e.preventDefault();
    const sKey = document.getElementById("cal-s").value;
    appState.calendar.push({
      id: "cal-" + Date.now(),
      date: document.getElementById("cal-d").value,
      start_time: document.getElementById("cal-st").value,
      end_time: document.getElementById("cal-en").value,
      subject: sKey,
      title: subjectOf(sKey).label,
      room: document.getElementById("cal-r").value.trim(),
      lecturer: subjectOf(sKey).lecturer || "",
      cancelled: false,
      attendance: "da_svolgere",
      notes: "",
    });
    closeModal();
    persistState();
  };
}

function openAddDeadlineModal() {
  openModal(
    "Nuova consegna",
    `
    <form class="form-grid" id="form-dl">
      <label class="field">Materia <select id="dl-s">${subjectOptionsHtml()}</select></label>
      <label class="field">Scadenza <input id="dl-d" type="date" required /></label>
      <label class="field">Cosa consegnare <input id="dl-t" required /></label>
      <label class="field">Tipo <select id="dl-sc"><option value="individuale">Individuale</option><option value="gruppo">Di gruppo</option></select></label>
      <label class="field">Note <textarea id="dl-n"></textarea></label>
      <button class="btn-small primary" type="submit" style="padding:12px">Aggiungi consegna</button>
    </form>`
  );
  document.getElementById("form-dl").onsubmit = (e) => {
    e.preventDefault();
    appState.deadlines.push({
      id: "dl-" + Date.now(),
      due_date: document.getElementById("dl-d").value,
      title: document.getElementById("dl-t").value.trim(),
      subject: document.getElementById("dl-s").value,
      scope: document.getElementById("dl-sc").value,
      priority: "",
      done: false,
      outcome: "",
      outcome_notes: "",
      notes: document.getElementById("dl-n").value.trim(),
    });
    closeModal();
    persistState();
  };
}

function openOutcomeNoteModal(deadlineId) {
  const d = (appState.deadlines || []).find((x) => x.id === deadlineId);
  if (!d) return;
  openModal(
    `Esito: ${d.title}`,
    `
    <form class="form-grid" id="form-outnote">
      <label class="field">Feedback, voto o note personali
        <textarea id="on-txt" placeholder="Es. Commento della prof, voto, cosa migliorare...">${esc(d.outcome_notes || "")}</textarea>
      </label>
      <button class="btn-small primary" type="submit" style="padding:12px">Salva nota esito</button>
    </form>`
  );
  document.getElementById("form-outnote").onsubmit = (e) => {
    e.preventDefault();
    d.outcome_notes = document.getElementById("on-txt").value.trim();
    closeModal();
    persistState();
  };
}

function openAddDoneDeadlineModal() {
  openModal(
    "Aggiungi consegna già fatta",
    `
    <form class="form-grid" id="form-dl-done">
      <label class="field">Materia <select id="dld-s">${subjectOptionsHtml()}</select></label>
      <label class="field">Data consegna <input id="dld-d" type="date" value="${todayIso()}" required /></label>
      <label class="field">Titolo consegna <input id="dld-t" required placeholder="Es. Presentazione, esercitazione..." /></label>
      <label class="field">Tipo <select id="dld-sc"><option value="individuale">Individuale</option><option value="gruppo">Di gruppo</option></select></label>
      <label class="field">Come è andata?
        <select id="dld-out">
          <option value="bene">Bene</option>
          <option value="medio">Medio</option>
          <option value="male">Male</option>
          <option value="">Da valutare</option>
        </select>
      </label>
      <label class="field">Note o feedback docente <textarea id="dld-on"></textarea></label>
      <button class="btn-small primary" type="submit" style="padding:12px">Salva in Mémoire</button>
    </form>`
  );
  document.getElementById("form-dl-done").onsubmit = (e) => {
    e.preventDefault();
    appState.deadlines.push({
      id: "dl-" + Date.now(),
      due_date: document.getElementById("dld-d").value,
      title: document.getElementById("dld-t").value.trim(),
      subject: document.getElementById("dld-s").value,
      scope: document.getElementById("dld-sc").value,
      priority: "",
      done: true,
      completed_at: todayIso(),
      outcome: document.getElementById("dld-out").value,
      outcome_notes: document.getElementById("dld-on").value.trim(),
      notes: "",
    });
    closeModal();
    persistState("Salvata in Mémoire ✓");
  };
}

function openAddTopicModal(subjectKey) {
  openModal(
    `Aggiungi tema al programma (${subjectOf(subjectKey).label})`,
    `
    <form class="form-grid" id="form-tp">
      <label class="field">Argomento del programma <input id="tp-t" required /></label>
      <button class="btn-small primary" type="submit" style="padding:12px">Salva tema</button>
    </form>`
  );
  document.getElementById("form-tp").onsubmit = (e) => {
    e.preventDefault();
    const blk = (appState.syllabus || []).find((x) => x.subject === subjectKey);
    if (blk) {
      blk.topics = blk.topics || [];
      blk.topics.push({ id: "tp-" + Date.now(), title: document.getElementById("tp-t").value.trim(), done: false });
      closeModal();
      persistState();
    }
  };
}

function ensureStudyPlan() {
  if (!appState.study_plan) {
    appState.study_plan = { period: "13 dicembre 2026 - 10 gennaio 2027", routine: [], days: [] };
  }
  appState.study_plan.routine = appState.study_plan.routine || [];
  appState.study_plan.days = appState.study_plan.days || [];
  return appState.study_plan;
}

function renderPianoBody(main, switcherHtml = "") {
  const sp = ensureStudyPlan();
  const today = todayIso();
  const allDays = [...sp.days].sort((a, b) => (a.date || "").localeCompare(b.date || ""));

  let totalBlocks = 0;
  let doneBlocks = 0;
  allDays.forEach((d) => {
    (d.blocks || [])
      .filter((b) => subjectFilter === "all" || b.subject === subjectFilter)
      .forEach((b) => {
        totalBlocks += 1;
        if (b.done) doneBlocks += 1;
      });
  });
  const pct = totalBlocks ? Math.round((doneBlocks / totalBlocks) * 100) : 0;

  let days = allDays;
  if (planFilter === "upcoming") {
    days = allDays.filter((d) => (d.date || "") >= today || (d.blocks || []).some((b) => !b.done));
  } else if (["w1", "w2", "w3", "w4"].includes(planFilter)) {
    days = allDays.filter((d) => d.week_id === planFilter);
  }

  const activeDaysHtml = days
    .map((d) => {
      const blocks = (d.blocks || []).filter((b) => subjectFilter === "all" || b.subject === subjectFilter);
      if (subjectFilter !== "all" && !blocks.length) return "";
      const todoBlocks = blocks.filter((b) => !b.done);
      if (!todoBlocks.length) return "";
      const doneDayCount = blocks.filter((b) => b.done).length;
      const isToday = d.date === today;
      const firstSubj = todoBlocks[0] ? subjectOf(todoBlocks[0].subject) : subjectOf("generale");
      return `
      <div class="card" style="--subj-color:${esc(d.is_off ? "#15803d" : d.is_buffer ? "#b45309" : firstSubj.color)}">
        <div class="card-top">
          <div class="badge-row">
            <span class="badge">${esc(formatDateIt(d.date))}</span>
            ${isToday ? `<span class="badge alta">OGGI</span>` : ""}
            ${d.is_off ? `<span class="badge ok">Giorno libero</span>` : ""}
            ${d.is_buffer ? `<span class="badge media">Cuscinetto</span>` : ""}
          </div>
          <span class="card-meta">${doneDayCount}/${blocks.length}</span>
        </div>
        <div class="topic-list">
          ${todoBlocks
            .map((b) => {
              const s = subjectOf(b.subject);
              return `
            <button class="topic-item" data-pblk="${esc(d.date)}:${esc(b.id)}" type="button">
              <span class="topic-box"></span>
              <span style="min-width:0; flex:1;">
                <span class="plan-slot"><span class="chip-dot" style="background:${esc(s.color)}"></span><span>${esc(b.slot)} · ${esc(s.label)}</span></span>
                <span class="topic-text">${esc(b.title)}</span>
              </span>
            </button>`;
            })
            .join("")}
        </div>
      </div>`;
    })
    .join("");

  const completedSourceDays = ["w1", "w2", "w3", "w4"].includes(planFilter) ? days : allDays;
  const completedItems = [];
  completedSourceDays.forEach((d) => {
    (d.blocks || []).forEach((b) => {
      if (b.done && (subjectFilter === "all" || b.subject === subjectFilter)) {
        completedItems.push({ date: d.date, block: b });
      }
    });
  });
  completedItems.sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  const completedDrawerHtml = completedItems.length
    ? `<details class="routine-box" id="plan-completed-drawer" style="margin-top:14px;" ${planCompletedOpen ? "open" : ""}>
        <summary>Completati (${completedItems.length}) · tocca per vedere o annullare</summary>
        <div class="topic-list" style="margin-top:10px;">
          ${completedItems
            .map(({ date, block: b }) => {
              const s = subjectOf(b.subject);
              return `
            <button class="topic-item done" data-pblk="${esc(date)}:${esc(b.id)}" type="button">
              <span class="topic-box">✓</span>
              <span style="min-width:0; flex:1;">
                <span class="plan-slot"><span class="chip-dot" style="background:${esc(s.color)}"></span><span>${esc(formatDateIt(date))} · ${esc(b.slot)} · ${esc(s.label)}</span></span>
                <span class="topic-text">${esc(b.title)}</span>
              </span>
            </button>`;
            })
            .join("")}
        </div>
      </details>`
    : "";

  const activeEmptyHtml = completedItems.length
    ? `<div class="empty-state">Tutto completato in questa vista! Trovi lo storico qui sotto in «Completati».</div>`
    : `<div class="empty-state">Nessun giorno in questa vista.</div>`;

  main.innerHTML = `
    ${switcherHtml}
    <div class="section-head">
      <h2 class="section-title">Piano di studio</h2>
      <div style="display:flex; gap:6px;">
        <button class="btn-small" id="btn-refresh-plan" type="button">↻ Aggiorna</button>
        <button class="btn-small primary" id="btn-add-plan" type="button">+ Blocco</button>
      </div>
    </div>

    <div class="card" style="--subj-color:#18181B">
      <div class="card-top">
        <div>
          <div class="card-meta">${esc(sp.period || "")}</div>
          <strong style="font-size:15px">${doneBlocks}/${totalBlocks} blocchi completati</strong>
        </div>
        <span class="badge ok">${pct}%</span>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%; background:#15803d"></div></div>
    </div>

    ${
      sp.routine.length
        ? `<details class="routine-box">
            <summary>Ritmo tipo (giorni senza lezione): 3 camminate (~1h) + 2 blocchi studio (3h + 3h)</summary>
            <ul class="routine-list">
              ${sp.routine.map((r) => `<li><strong>${esc(r.slot)}</strong>: ${esc(r.label)}</li>`).join("")}
            </ul>
          </details>`
        : ""
    }

    <div class="seg-bar" aria-label="Filtri piano">
      <button class="seg-btn ${planFilter === "upcoming" ? "active" : ""}" data-pflt="upcoming" type="button">Prossimi</button>
      <button class="seg-btn ${planFilter === "all" ? "active" : ""}" data-pflt="all" type="button">Tutti (${allDays.length}g)</button>
      <button class="seg-btn ${planFilter === "w1" ? "active" : ""}" data-pflt="w1" type="button">Sett. 1</button>
      <button class="seg-btn ${planFilter === "w2" ? "active" : ""}" data-pflt="w2" type="button">Sett. 2</button>
      <button class="seg-btn ${planFilter === "w3" ? "active" : ""}" data-pflt="w3" type="button">Sett. 3</button>
      <button class="seg-btn ${planFilter === "w4" ? "active" : ""}" data-pflt="w4" type="button">Sett. 4</button>
    </div>

    ${activeDaysHtml.trim() ? activeDaysHtml : activeEmptyHtml}
    ${completedDrawerHtml}
  `;

  const completedDrawer = document.getElementById("plan-completed-drawer");
  if (completedDrawer) {
    completedDrawer.addEventListener("toggle", () => {
      planCompletedOpen = completedDrawer.open;
    });
  }

  main.querySelectorAll("[data-progview]").forEach((btn) => {
    btn.onclick = () => {
      programmaView = btn.dataset.progview;
      renderAll();
    };
  });
  document.getElementById("btn-refresh-plan").onclick = () => forceFullRefresh();
  document.getElementById("btn-add-plan").onclick = openAddPlanBlockModal;
  main.querySelectorAll("[data-pflt]").forEach((btn) => {
    btn.onclick = () => {
      planFilter = btn.dataset.pflt;
      renderAll();
    };
  });
  main.querySelectorAll("[data-pblk]").forEach((btn) => {
    btn.onclick = () => {
      const [dateStr, blkId] = btn.dataset.pblk.split(":");
      const dayObj = (sp.days || []).find((x) => x.date === dateStr);
      const blk = dayObj && (dayObj.blocks || []).find((x) => x.id === blkId);
      if (blk) {
        blk.done = !blk.done;
        persistState();
      }
    };
  });
}

function openAddPlanBlockModal() {
  const sp = ensureStudyPlan();
  openModal(
    "Aggiungi blocco al piano di studio",
    `
    <form class="form-grid" id="form-plan-blk">
      <label class="field">Data <input id="pb-d" type="date" value="${todayIso()}" required /></label>
      <label class="field">Fascia
        <select id="pb-slot">
          <option value="Mattina (3h)">Mattina (3h)</option>
          <option value="Pomeriggio (3h)">Pomeriggio (3h)</option>
          <option value="Lezione">Lezione</option>
          <option value="Extra">Extra</option>
        </select>
      </label>
      <label class="field">Materia <select id="pb-subj">${subjectOptionsHtml()}</select></label>
      <label class="field">Cosa fare <input id="pb-t" required placeholder="Es. Ripasso capitolo..." /></label>
      <button class="btn-small primary" type="submit" style="padding:12px">Salva blocco</button>
    </form>`
  );
  document.getElementById("form-plan-blk").onsubmit = (e) => {
    e.preventDefault();
    const dateStr = document.getElementById("pb-d").value;
    let dayObj = (sp.days || []).find((x) => x.date === dateStr);
    if (!dayObj) {
      dayObj = { date: dateStr, week_id: "w4", blocks: [] };
      sp.days.push(dayObj);
    }
    dayObj.blocks = dayObj.blocks || [];
    dayObj.blocks.push({
      id: "sp-" + Date.now(),
      slot: document.getElementById("pb-slot").value,
      title: document.getElementById("pb-t").value.trim(),
      subject: document.getElementById("pb-subj").value,
      done: false,
    });
    closeModal();
    persistState();
  };
}

async function openSyncAndNotifModal() {
  if (IS_DEMO) {
    const demoNotifs = ((appState && appState.notifications) || []).slice(0, 10);
    const demoUnseen = demoNotifs.filter((n) => !n.seen).length;
    openModal(
      "Avvisi · Mémoire de l’IED",
      `
      <div class="card" style="--subj-color:#dc2626">
        <div class="section-head" style="margin-bottom:8px">
          <h3 class="card-title">Avvisi Moodle e Orario (${demoNotifs.length})</h3>
          ${demoUnseen ? `<button class="btn-small" id="demo-mark-all-seen" type="button">Segna tutti visti</button>` : ""}
        </div>
        ${
          demoNotifs.length
            ? demoNotifs
                .map(
                  (n) => `
            <div class="card ${n.seen ? "done-card" : ""}" style="--subj-color:${n.seen ? "#cbd5e1" : "#dc2626"}; margin-top:8px">
              <div class="card-top">
                <div>
                  <div class="badge-row">
                    ${!n.seen ? `<span class="badge alta">Nuovo</span>` : `<span class="badge">Visto</span>`}
                    <span class="badge">${esc((n.source || "AVVISO").toUpperCase())}</span>
                    <span class="card-meta">${esc(n.date)}</span>
                  </div>
                  <p class="card-notes" style="margin-top:6px">${esc(n.text)}</p>
                </div>
                ${!n.seen ? `<button class="pill-toggle" data-demo-not="${esc(n.id)}" type="button">Visto</button>` : ""}
              </div>
            </div>`
                )
                .join("")
            : `<p class="card-notes">Tutto aggiornato: vedrai qui i nuovi file di Moodle e i cambi d’orario.</p>`
        }
      </div>
      <div class="card" style="--subj-color:#0EA5E9">
        <div class="badge-row">
          <span class="badge ok">Cifrata AES-256 · 24/7</span>
          <span class="badge">Indipendente dal Mac</span>
        </div>
        <h3 class="card-title" style="margin-top:6px">App privata su iPhone</h3>
        <p class="card-notes">I dati sono cifrati con la tua password e sbloccati solo su questo dispositivo: nessun estraneo può leggerli online.</p>
        <p class="card-notes">Notifiche push sulla schermata di blocco: arrivano gratis via app <strong>ntfy</strong> (controllo automatico Moodle e Orario ogni 15 minuti quando il Mac è acceso).</p>
        <p class="card-notes">Calendario (${(appState.calendar || []).length} lezioni), sbobine e piano di studio (${((appState.study_plan && appState.study_plan.days) || []).length} giorni) si aggiornano senza cancellare le tue spunte.</p>
        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          <button class="btn-small primary" id="btn-refresh-cloud" type="button" style="padding:9px 13px;">↻ Controlla aggiornamenti</button>
          <button class="btn-small" id="btn-lock-vault" type="button" style="padding:9px 13px;">Blocca app</button>
        </div>
      </div>
      <div class="card" style="--subj-color:#18181B">
        <h3 class="card-title">Ripristina dati iniziali</h3>
        <p class="card-notes">Svuota la memoria locale del telefono e ricarica l’ultima versione cifrata.</p>
        <button class="btn-small" id="btn-reset-demo" type="button" style="align-self:flex-start; padding:9px 13px;">Ripristina dati iniziali</button>
      </div>`
    );
    const markAllDemo = document.getElementById("demo-mark-all-seen");
    if (markAllDemo) {
      markAllDemo.onclick = () => {
        (appState.notifications || []).forEach((n) => {
          n.seen = true;
        });
        persistState("Avvisi segnati come visti ✓");
        openSyncAndNotifModal();
      };
    }
    document.querySelectorAll("[data-demo-not]").forEach((btn) => {
      btn.onclick = () => {
        const n = (appState.notifications || []).find((x) => x.id === btn.dataset.demoNot);
        if (n) {
          n.seen = true;
          persistState("Avviso segnato come visto ✓");
          openSyncAndNotifModal();
        }
      };
    });
    document.getElementById("btn-refresh-cloud").onclick = async () => {
      closeModal();
      await forceFullRefresh();
    };
    document.getElementById("btn-lock-vault").onclick = () => {
      sessionVaultPass = null;
      appState = null;
      try {
        localStorage.removeItem(LS_PASS_KEY);
        localStorage.removeItem(LS_STATE_KEY);
      } catch (e) {}
      closeModal();
      renderVaultLockScreen();
    };
    document.getElementById("btn-reset-demo").onclick = async () => {
      try {
        localStorage.removeItem(LS_STATE_KEY);
      } catch (e) {}
      closeModal();
      await fetchState();
    };
    return;
  }

  openModal("Avvisi · Moodle & Calendario IED", "<p class='card-meta'>Verifica collegamenti in corso...</p>");
  let info = null;
  let offline = false;
  try {
    const res = await fetchWithTimeout("/api/network-info", {}, 3500);
    if (!res.ok) throw new Error("HTTP " + res.status);
    info = await res.json();
  } catch (e) {
    offline = true;
    const cfg = (appState && appState.config) || {};
    info = {
      calendar_connected: true,
      calendar_count: ((appState && appState.calendar) || []).length,
      last_calendar_sync: cfg.last_calendar_sync || "",
      moodle_connected: Boolean(cfg.moodle_connected),
      moodle_user: cfg.moodle_user || "",
      moodle_courses: cfg.moodle_courses || [],
      moodle_items_count: cfg.moodle_items_count || 0,
      last_moodle_sync: cfg.last_moodle_sync || "",
      auto_check_minutes: 30,
      bonjour_url: "http://macbook-pro-di-micol.local:8765",
      iphone_url: window.location.origin,
      mac_url: "http://localhost:8765",
    };
  }
  const notifs = (appState && appState.notifications) || [];
  const courses = info.moodle_courses || [];
  const checkMins = info.auto_check_minutes || 30;

  const moodleCardHtml = info.moodle_connected
    ? `
    <div class="card" style="--subj-color:#15803d">
      <div class="card-top">
        <div>
          <div class="badge-row">
            <span class="badge ok">Collegato ✓</span>
            <span class="badge">${courses.length} corsi · ${info.moodle_items_count || 0} file</span>
          </div>
          <h3 class="card-title" style="margin-top:6px">Moodle IED (learn.ied.it)</h3>
          <div class="card-meta">${esc(info.moodle_user || "Studente IED")} · Check automatico ogni ${checkMins} min</div>
          <div class="card-meta">Ultimo controllo: ${esc(info.last_moodle_sync || "Appena collegato")}</div>
        </div>
        <button class="btn-small primary" id="m-sync-mdl" type="button">Controlla ora</button>
      </div>
      ${
        courses.length
          ? `<div class="badge-row" style="margin-top:4px">${courses.map((c) => `<span class="badge">${esc(c.name)} (${c.count})</span>`).join("")}</div>`
          : ""
      }
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:4px;">
        <span class="card-meta" id="mdl-feedback"></span>
        <button class="btn-small" id="m-disc-mdl" type="button">Scollega</button>
      </div>
    </div>`
    : `
    <div class="card" style="--subj-color:#E46C0A">
      <div class="badge-row"><span class="badge media">Da collegare</span></div>
      <h3 class="card-title" style="margin-top:4px">Moodle IED (learn.ied.it)</h3>
      <p class="card-notes">Collega il tuo account una sola volta: la password viene usata solo per chiedere la chiave ufficiale a learn.ied.it e non viene mai salvata sul Mac.</p>
      <form class="form-grid" id="form-mdl-connect" style="margin-top:6px;">
        <label class="field">Username / Email IED <input id="mdl-user" autocomplete="username" placeholder="es. nome.cognome@ied.edu" /></label>
        <label class="field">Password IED <input id="mdl-pass" type="password" autocomplete="current-password" placeholder="Password di learn.ied.it" /></label>
        <details class="routine-box" style="padding:8px 10px;">
          <summary style="font-size:12px;">Oppure incolla la chiave di sicurezza Moodle (se usi login SPID/Microsoft)</summary>
          <div style="margin-top:8px; display:flex; flex-direction:column; gap:6px;">
            <a href="https://learn.ied.it/user/managetoken.php" target="_blank" rel="noopener" style="font-size:12px; font-weight:700; color:#0EA5E9;">Apri Chiavi di sicurezza su learn.ied.it →</a>
            <input id="mdl-tok" placeholder="Incolla qui il token (facoltativo)" />
          </div>
        </details>
        <div class="card-meta" id="mdl-feedback" style="color:var(--high); font-weight:700;"></div>
        <button class="btn-small primary" id="mdl-submit" type="submit" style="padding:11px">Collega Moodle adesso</button>
      </form>
    </div>`;

  openModal(
    "Avvisi · Moodle & Calendario IED",
    `
    ${
      offline
        ? `<div class="card" style="--subj-color:#b45309">
            <div class="badge-row"><span class="badge media">Modalità Offline attiva</span></div>
            <p class="card-notes">Stai usando i dati salvati sul telefono. Ogni spunta resta salvata e si sincronizza appena torni sul Wi-Fi di casa o colleghi il Mac al tuo hotspot iPhone.</p>
          </div>`
        : ""
    }
    <div class="card" style="--subj-color:#0EA5E9">
      <div class="card-top">
        <div>
          <div class="badge-row">
            <span class="badge ${info.calendar_connected ? "ok" : "alta"}">${info.calendar_connected ? "Collegato ✓" : "Non collegato"}</span>
            <span class="badge">${info.calendar_count || 0} lezioni</span>
          </div>
          <h3 class="card-title" style="margin-top:6px">Calendario IED (Cineca)</h3>
          <div class="card-meta">Feed ufficiale iCal · Check automatico ogni ${checkMins} min</div>
          <div class="card-meta">Ultimo controllo: ${esc(info.last_calendar_sync || "Mai eseguito")}</div>
        </div>
        <button class="btn-small primary" id="m-sync-cal" type="button">Controlla ora</button>
      </div>
    </div>

    ${moodleCardHtml}

    <div class="section-head">
      <h3 class="section-title">Avvisi reali (${notifs.length})</h3>
      ${notifs.length ? `<button class="btn-small" id="m-clear-notifs" type="button">Pulisci tutte</button>` : ""}
    </div>
    ${
      notifs.length
        ? notifs
            .map(
              (n) => `
          <div class="card ${n.seen ? "done-card" : ""}" style="--subj-color:${n.seen ? "#cbd5e1" : "#dc2626"}">
            <div class="card-top">
              <div>
                <div class="card-meta">${esc((n.source || "AVVISO").toUpperCase())} · ${esc(n.date)}</div>
                <p class="card-notes" style="margin-top:4px">${esc(n.text)}</p>
              </div>
              ${!n.seen ? `<button class="pill-toggle" data-mnot="${esc(n.id)}" type="button">Visto</button>` : ""}
            </div>
          </div>`
            )
            .join("")
        : `<div class="empty-state">Tutto aggiornato: ti avviso qui solo quando cambia un orario/aula o un docente carica nuovi file su Moodle.</div>`
    }

    <div class="card" style="--subj-color:#18181B">
      <h3 class="card-title">iPhone 16 · Indirizzi rapidi</h3>
      <div class="card-meta" style="font-weight:700; word-break:break-all;">Wi-Fi casa o hotspot: ${esc(info.bonjour_url || "http://macbook-pro-di-micol.local:8765")}</div>
      <div class="card-meta" style="word-break:break-all;">IP diretto casa: ${esc(info.iphone_url)}</div>
      <div class="card-meta">Sul Mac: ${esc(info.mac_url)}</div>
    </div>`
  );

  document.getElementById("m-sync-cal").onclick = async () => {
    await triggerCalendarSync();
    openSyncAndNotifModal();
  };

  const syncMdlBtn = document.getElementById("m-sync-mdl");
  if (syncMdlBtn) {
    syncMdlBtn.onclick = async () => {
      const fb = document.getElementById("mdl-feedback");
      if (fb) fb.textContent = "Controllo Moodle in corso...";
      const r = await fetch("/api/moodle/sync", { method: "POST" });
      const data = await r.json();
      if (data.state) appState = data.state;
      renderAll();
      openSyncAndNotifModal();
    };
  }

  const discMdlBtn = document.getElementById("m-disc-mdl");
  if (discMdlBtn) {
    discMdlBtn.onclick = async () => {
      const r = await fetch("/api/moodle/disconnect", { method: "POST" });
      const data = await r.json();
      if (data.state) appState = data.state;
      renderAll();
      openSyncAndNotifModal();
    };
  }

  const mdlForm = document.getElementById("form-mdl-connect");
  if (mdlForm) {
    mdlForm.onsubmit = async (e) => {
      e.preventDefault();
      const fb = document.getElementById("mdl-feedback");
      const btn = document.getElementById("mdl-submit");
      if (fb) {
        fb.style.color = "var(--muted)";
        fb.textContent = "Connessione a learn.ied.it in corso...";
      }
      if (btn) btn.disabled = true;
      try {
        const r = await fetch("/api/moodle/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: document.getElementById("mdl-user").value.trim(),
            password: document.getElementById("mdl-pass").value,
            token: document.getElementById("mdl-tok").value.trim(),
          }),
        });
        const data = await r.json();
        if (!r.ok || !data.ok) {
          if (fb) {
            fb.style.color = "var(--high)";
            fb.textContent = data.error || "Connessione non riuscita";
          }
          if (btn) btn.disabled = false;
          return;
        }
        if (data.state) appState = data.state;
        renderAll();
        openSyncAndNotifModal();
      } catch (err) {
        if (fb) {
          fb.style.color = "var(--high)";
          fb.textContent = "Errore di rete verso il server locale";
        }
        if (btn) btn.disabled = false;
      }
    };
  }

  document.querySelectorAll("[data-mnot]").forEach((btn) => {
    btn.onclick = async () => {
      const item = (appState.notifications || []).find((n) => n.id === btn.dataset.mnot);
      if (item) {
        item.seen = true;
        await persistState();
        openSyncAndNotifModal();
      }
    };
  });

  const clr = document.getElementById("m-clear-notifs");
  if (clr) {
    clr.onclick = async () => {
      appState.notifications = [];
      await persistState();
      openSyncAndNotifModal();
    };
  }
}

function switchTab(tab) {
  currentTab = tab;
  syncNavActiveState();
  renderAll();
}

document.addEventListener("DOMContentLoaded", () => {
  if ("serviceWorker" in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let swReloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !swReloading) {
        swReloading = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker
      .register(IS_DEMO ? "./sw.js" : "/sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.onclick = () => switchTab(b.dataset.tab);
  });
  const esamiNav = document.getElementById("btn-open-esami");
  if (esamiNav) esamiNav.onclick = () => switchTab("esami");
  const memBtn = document.getElementById("btn-open-memoire");
  if (memBtn) memBtn.onclick = () => switchTab("memoire");
  const pianoBtn = document.getElementById("btn-open-piano");
  if (pianoBtn) pianoBtn.onclick = () => {
    programmaView = "piano";
    switchTab("programma");
  };
  document.getElementById("btn-quick-note").onclick = openQuickNoteModal;
  document.getElementById("btn-open-sync").onclick = openSyncAndNotifModal;
  document.getElementById("modal-close").onclick = closeModal;
  document.getElementById("modal-backdrop").onclick = (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  };
  const statusBadge = document.getElementById("save-status");
  if (statusBadge) {
    statusBadge.style.cursor = "pointer";
    statusBadge.onclick = () => fetchState();
  }
  window.addEventListener("pageshow", () => {
    if (IS_DEMO || !isLocalDirty()) fetchState();
  });
  window.addEventListener("online", () => {
    if (IS_DEMO) fetchState();
    else syncPendingOfflineChanges();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
      }
      if (!IS_DEMO && isLocalDirty()) syncPendingOfflineChanges();
      else fetchState();
    }
  });
  fetchState();
});

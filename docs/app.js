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
let programmaView = "piano";
let mapSubjectFilter = "all";
let mapTypeFilter = "all";
let mapZoom = 1;
let mapFitMode = false;
let mapSelectedIdx = -1;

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
const LS_STATE_KEY = IS_DEMO ? "memoire_ied_demo_state_v1" : "memoire_ied_state_v2";
const LS_DIRTY_KEY = "memoire_ied_dirty_v2";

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

async function fetchState() {
  if (IS_DEMO) {
    const cached = loadLocalCache();
    if (cached) {
      appState = cached;
      setStatusBadge("Demo interattiva · 0 token");
      renderAll();
      return;
    }
    const res = await fetch("./demo-state.json");
    appState = await res.json();
    saveLocalCache(appState, false);
    setStatusBadge("Demo interattiva · 0 token");
    renderAll();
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
    const res = await fetchWithTimeout("/api/state", {}, 4000);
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
    setStatusBadge("Demo salvata nel browser · 0 token");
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

function renderAll() {
  if (!appState) return;
  renderFilterBar();
  updateNotifBadge();
  const pazzeBtn = document.getElementById("btn-open-pazze");
  if (pazzeBtn) pazzeBtn.classList.toggle("active", currentTab === "pazze");
  const pianoBtn = document.getElementById("btn-open-piano");
  if (pianoBtn) pianoBtn.classList.toggle("active", currentTab === "piano" || (currentTab === "programma" && programmaView === "piano"));
  const main = document.getElementById("main-content");
  if (currentTab === "home") renderHome(main);
  else if (currentTab === "calendario") renderCalendario(main);
  else if (currentTab === "sbobine") renderSbobine(main);
  else if (currentTab === "libri") renderLibri(main);
  else if (currentTab === "consegne") renderConsegne(main);
  else if (currentTab === "programma") renderProgramma(main);
  else if (currentTab === "pazze") renderPazze(main);
  else if (currentTab === "piano") renderProgramma(main);
}

function renderHome(main) {
  const today = todayIso();
  const nextLesson = (appState.calendar || [])
    .filter((c) => (subjectFilter === "all" || c.subject === subjectFilter) && !c.cancelled && c.date >= today && c.attendance === "da_svolgere")
    .sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`))[0];

  const allLessons = (appState.lessons || []).filter((l) => subjectFilter === "all" || l.subject === subjectFilter);
  const lessonsTodo = allLessons.filter((l) => !l.aligned || !l.studied);
  const att = calcAttendanceStats(subjectFilter);

  const openDeadlines = (appState.deadlines || [])
    .filter((d) => (subjectFilter === "all" || d.subject === subjectFilter) && !d.done)
    .sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  const nextDl = openDeadlines[0];

  const books = (appState.books || []).filter((b) => subjectFilter === "all" || b.subject === subjectFilter);
  const booksBought = books.filter((b) => b.comprato).length;
  const booksDone = books.filter((b) => b.schematizzato).length;
  const syl = calcSyllabusStats(subjectFilter);
  const pazzeItems = (appState.pazze && appState.pazze.items) || [];
  const pazzeOpen = pazzeItems.filter((x) => !x.done);
  const nextPazze = pazzeOpen[0];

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

      <button class="tile" data-go="consegne" style="--tile-color:${esc(dlSubj ? dlSubj.color : "#EC4899")}" type="button">
        <span class="tile-kicker">Consegne (${openDeadlines.length})</span>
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
      subjectFilter === "all" || subjectFilter === "marketing"
        ? `<button class="pazze-banner" data-go="pazze" type="button">
      <div>
        <div class="tile-kicker" style="color:#0f766e">Pazze · Gruppo</div>
        <div style="font-size:14px; font-weight:800; color:var(--ink); margin-top:2px">
          ${pazzeOpen.length ? `${pazzeOpen.length} ${pazzeOpen.length === 1 ? "cosa aperta" : "cose aperte"} · ${esc(nextPazze.title)}` : "Tutte le attività completate ✓"}
        </div>
      </div>
      <span class="badge">Apri →</span>
    </button>`
        : ""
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
        persistState();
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
  if (onlyTodoLessons) rows = rows.filter((l) => !l.aligned || !l.studied);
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
              ${allDone ? `<span class="badge ok">Completata ✓</span>` : ""}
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
          <button class="pill-toggle ${l.studied ? "on" : ""}" data-ltog="${esc(l.id)}:studied" type="button">Controllata ✓</button>
          ${l.doc_path ? `<button class="pill-toggle reader" data-read="${esc(l.doc_path)}" type="button">Leggi</button>` : ""}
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
        persistState();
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
        persistState();
      }
    };
  });
  main.querySelectorAll("[data-read]").forEach((btn) => {
    btn.onclick = () => openDocReader(btn.dataset.read);
  });
}

function renderConsegne(main) {
  const rows = (appState.deadlines || [])
    .filter((d) => subjectFilter === "all" || d.subject === subjectFilter)
    .sort((a, b) => {
      if (Boolean(a.done) !== Boolean(b.done)) return Number(Boolean(a.done)) - Number(Boolean(b.done));
      return (a.due_date || "9999-12-31").localeCompare(b.due_date || "9999-12-31");
    });

  main.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Consegne (più vicina in cima)</h2>
      <button class="btn-small primary" id="btn-add-dl" type="button">+ Consegna</button>
    </div>
    ${
      rows.length
        ? rows
            .map((d) => {
              const s = subjectOf(d.subject);
              const left = daysUntil(d.due_date);
              const leftLabel = left === null ? "" : left < 0 ? "Scaduta" : left === 0 ? "Oggi!" : `Tra ${left} giorni`;
              return `
      <div class="card ${d.done ? "done-card" : ""}" style="--subj-color:${esc(s.color)}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="badge">${esc(formatDateIt(d.due_date))}</span>
              ${leftLabel ? `<span class="badge ${left <= 7 && !d.done ? "alta" : ""}">${esc(leftLabel)}</span>` : ""}
              <span class="badge">${esc(d.scope || "individuale")}</span>
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(d.title)}</h3>
            <div class="card-meta">${esc(s.label)}</div>
          </div>
          <button class="pill-toggle ${d.done ? "on" : ""}" data-dl="${esc(d.id)}" type="button">${d.done ? "Fatto ✓" : "Da fare"}</button>
        </div>
        ${d.notes ? `<p class="card-notes">${esc(d.notes)}</p>` : ""}
      </div>`;
            })
            .join("")
        : `<div class="empty-state">Nessuna consegna inserita.</div>`
    }
  `;

  document.getElementById("btn-add-dl").onclick = openAddDeadlineModal;
  main.querySelectorAll("[data-dl]").forEach((btn) => {
    btn.onclick = () => {
      const d = appState.deadlines.find((x) => x.id === btn.dataset.dl);
      if (d) {
        d.done = !d.done;
        persistState();
      }
    };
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

  main.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Pazze</h2>
      <button class="btn-small primary" id="btn-add-pazze" type="button">+ Aggiungi</button>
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
        persistState();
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
      notes: document.getElementById("dl-n").value.trim(),
    });
    closeModal();
    persistState();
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

function wrapSvgWords(text, maxChars = 28) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i += 1) {
    if ((cur + " " + words[i]).length <= maxChars) {
      cur += " " + words[i];
    } else {
      lines.push(cur);
      cur = words[i];
    }
  }
  lines.push(cur);
  return lines;
}

function renderMapShapeMarkup(type, cx, cy, size, color, done, strokeWidth = 2.5) {
  const fill = done ? color : "#ffffff";
  const dash = done ? "" : 'stroke-dasharray="3.5 2.5"';
  const sw = +Number(strokeWidth).toFixed(2);
  if (type === "book") {
    return `<rect x="${+(cx - size).toFixed(2)}" y="${+(cy - size).toFixed(2)}" width="${+(size * 2).toFixed(2)}" height="${+(size * 2).toFixed(2)}" rx="${+(size * 0.34).toFixed(2)}" fill="${fill}" stroke="${color}" stroke-width="${sw}" ${dash} />`;
  }
  if (type === "concept") {
    return `<polygon points="${cx},${+(cy - size).toFixed(2)} ${+(cx + size).toFixed(2)},${cy} ${cx},${+(cy + size).toFixed(2)} ${+(cx - size).toFixed(2)},${cy}" fill="${fill}" stroke="${color}" stroke-width="${sw}" ${dash} />`;
  }
  if (type === "deadline") {
    const pts = done
      ? `${+(cx - size).toFixed(2)},${+(cy - size).toFixed(2)} ${+(cx + size).toFixed(2)},${+(cy - size).toFixed(2)} ${cx},${+(cy + size).toFixed(2)}`
      : `${cx},${+(cy - size).toFixed(2)} ${+(cx + size).toFixed(2)},${+(cy + size).toFixed(2)} ${+(cx - size).toFixed(2)},${+(cy + size).toFixed(2)}`;
    return `<polygon points="${pts}" fill="${fill}" stroke="${color}" stroke-width="${sw}" ${dash} />`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="${size}" fill="${fill}" stroke="${color}" stroke-width="${sw}" ${dash} />`;
}

function renderMapGlyphSvg(type, color, done, prio, svgSize = 32) {
  const half = svgSize / 2;
  const scale = svgSize / 32;
  const baseSize = prio === "alta" ? 12 : prio === "media" ? 9.5 : 8;
  const size = +(baseSize * scale).toFixed(2);
  const shape = renderMapShapeMarkup(type, half, half, size, color, done, 2.4 * scale);
  return `<svg viewBox="0 0 ${svgSize} ${svgSize}" width="${svgSize}" height="${svgSize}" aria-hidden="true">${shape}</svg>`;
}

function renderMapInspector(positionedNodes) {
  const box = document.getElementById("map-inspector");
  if (!box) return;
  document.querySelectorAll("#visual-map-svg .map-node").forEach((el) => {
    el.classList.toggle("selected", Number(el.dataset.nidx) === mapSelectedIdx);
  });
  const node = positionedNodes[mapSelectedIdx];
  if (!node) {
    box.innerHTML = `<div class="map-inspector-empty">Tocca una forma nella mappa per leggere tutti i dettagli e aprire la scheda collegata.</div>`;
    return;
  }
  box.innerHTML = `
    <div class="badge-row">
      <span class="badge"><span class="chip-dot" style="background:${esc(node.color)}; margin-right:5px;"></span>${esc(node.subjectLabel)}</span>
      <span class="badge">${esc(node.meta)}</span>
      <span class="vmap-status ${node.done ? "ok" : ""}">${esc(node.statusText)}</span>
    </div>
    <h3 class="card-title" style="margin-top:6px">${esc(node.title)}</h3>
    ${node.sub ? `<p class="card-notes" style="margin-top:4px">${esc(node.sub)}</p>` : ""}
    ${
      node.docPath
        ? `<div style="margin-top:8px"><button class="btn-small primary" id="btn-map-open-doc" type="button">Apri scheda completa →</button></div>`
        : ""
    }
  `;
  const openBtn = document.getElementById("btn-map-open-doc");
  if (openBtn && node.docPath) {
    openBtn.onclick = () => openDocReader(node.docPath);
  }
}

function openVisualMapModal() {
  mapSubjectFilter = ["marketing", "diritto", "metodologia", "comunicazione"].includes(subjectFilter) ? subjectFilter : "all";
  mapTypeFilter = "all";
  mapZoom = 1;
  mapFitMode = mapSubjectFilter !== "all";
  mapSelectedIdx = -1;
  renderVisualMapModal();
}

function renderVisualMapModal() {
  const allSubjects = ["marketing", "diritto", "metodologia", "comunicazione"];
  const catRank = { obbligatorio: 0, consigliato: 1, piacere: 2 };
  const visibleSubjects = mapSubjectFilter === "all" ? allSubjects : [mapSubjectFilter];

  const nodesBySubject = {};
  visibleSubjects.forEach((sk) => {
    const items = [];
    const lessons = [...(appState.lessons || [])]
      .filter((l) => l.subject === sk)
      .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || (a.number || 0) - (b.number || 0));
    lessons.forEach((l) => {
      const done = Boolean(l.aligned && l.studied);
      items.push({
        type: "lesson",
        title: l.title,
        mapLabel: `${l.number ? `L${l.number}: ` : ""}${l.title}`,
        meta: (l.number ? `Lezione ${l.number}` : "Extra") + (l.date ? ` · ${formatDateShort(l.date)}` : ""),
        done,
        statusText: done ? "Controllata ✓" : l.aligned ? "Sbobinata" : "Da completare",
        prio: l.priority || "media",
        sub: l.notes || "",
        docPath: l.doc_path || "",
      });
    });

    const deadlines = [...(appState.deadlines || [])]
      .filter((d) => d.subject === sk)
      .sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
    deadlines.forEach((d) => {
      const done = Boolean(d.done);
      items.push({
        type: "deadline",
        title: d.title,
        mapLabel: d.title,
        meta: `Consegna${d.due_date ? ` · ${formatDateShort(d.due_date)}` : ""}`,
        done,
        statusText: done ? "Fatta ✓" : "Da fare",
        prio: d.priority || "alta",
        sub: d.notes || "",
        docPath: "",
      });
    });

    const books = [...(appState.books || [])]
      .filter((b) => b.subject === sk)
      .sort(
        (a, b) =>
          (catRank[bookCategoryOf(a)] ?? 9) - (catRank[bookCategoryOf(b)] ?? 9) ||
          (a.title || "").localeCompare(b.title || "", "it")
      );
    books.forEach((b) => {
      const done = Boolean(b.schematizzato);
      const catLabel = b.source_type || (bookCategoryOf(b) === "obbligatorio" ? "Obbligatorio" : "Consigliato");
      items.push({
        type: "book",
        title: b.title,
        mapLabel: b.title,
        meta: `Libro · ${catLabel}`,
        done,
        statusText: `${b.comprato ? "Comprato" : "Da comprare"} · ${done ? "Schematizzato ✓" : "Da schematizzare"}`,
        prio: b.priority || "media",
        sub: [b.author, b.notes].filter(Boolean).join(" · "),
        docPath: b.doc_path || "",
      });
    });

    const concepts = [...(appState.concepts || [])]
      .filter((c) => c.subject === sk)
      .sort((a, b) => (a.title || "").localeCompare(b.title || "", "it"));
    concepts.forEach((c) => {
      items.push({
        type: "concept",
        title: c.title,
        mapLabel: c.title,
        meta: "Concetto · Second Brain",
        done: true,
        statusText: "Scheda pronta",
        prio: "media",
        sub: c.summary || "",
        docPath: c.doc_path || "",
      });
    });

    nodesBySubject[sk] = mapTypeFilter === "all" ? items : items.filter((n) => n.type === mapTypeFilter);
  });

  const groupLabels = {
    lesson: "LEZIONI",
    deadline: "CONSEGNE",
    book: "LIBRI",
    concept: "CONCETTI",
  };

  const positionedNodes = [];
  const edgeLayers = [];
  const hubLayers = [];
  let svgWidth = 960;
  let svgHeight = 320;

  if (visibleSubjects.length > 1) {
    svgWidth = 960;
    const colW = svgWidth / visibleSubjects.length;
    const rootX = svgWidth / 2;
    const rootY = 31;

    hubLayers.push(`
      <rect x="${rootX - 125}" y="14" width="250" height="34" rx="17" fill="#18181b" />
      <text x="${rootX}" y="35" text-anchor="middle" font-size="12" font-weight="800" fill="#ffffff">Mémoire de l’IED · Master</text>
    `);

    let maxColumnY = 260;
    visibleSubjects.forEach((sk, si) => {
      const s = subjectOf(sk);
      const cx = colW * si + colW / 2;
      const list = nodesBySubject[sk] || [];
      const shortName = s.label.split(" ")[0];

      edgeLayers.push(
        `<path d="M ${rootX} 48 C ${rootX} 70, ${cx} 64, ${cx} 86" fill="none" stroke="${esc(s.color)}" stroke-width="2.2" stroke-opacity="0.45" />`
      );
      hubLayers.push(`
        <rect x="${cx - 103}" y="86" width="206" height="30" rx="15" fill="${esc(s.color)}" />
        <text x="${cx}" y="105" text-anchor="middle" font-size="11.5" font-weight="800" fill="#ffffff">${esc(shortName)} (${list.length})</text>
      `);

      let y = 158;
      let lastY = 116;
      let prevType = "";

      if (!list.length) {
        edgeLayers.push(
          `<line x1="${cx}" y1="116" x2="${cx}" y2="164" stroke="${esc(s.color)}" stroke-width="2" stroke-opacity="0.2" stroke-dasharray="4 3" />`
        );
        hubLayers.push(
          `<text x="${cx}" y="182" text-anchor="middle" font-size="11" font-weight="600" fill="#71717a">Nessun elemento</text>`
        );
        maxColumnY = Math.max(maxColumnY, 220);
        return;
      }

      list.forEach((n) => {
        if (mapTypeFilter === "all" && n.type !== prevType) {
          prevType = n.type;
          hubLayers.push(`
            <rect x="${cx - 46}" y="${y - 14}" width="92" height="19" rx="9.5" fill="#f4f4f5" stroke="#e4e4e7" stroke-width="1" />
            <text x="${cx}" y="${y - 1}" text-anchor="middle" font-size="9.5" font-weight="800" letter-spacing="0.04em" fill="#52525b">${esc(groupLabels[n.type] || n.type.toUpperCase())}</text>
          `);
          y += 32;
        }
        const size = n.prio === "alta" ? 13 : n.prio === "media" ? 10 : 8;
        const lines = wrapSvgWords(n.mapLabel, 28);
        const maxLineLen = Math.max(...lines.map((ln) => ln.length));
        const boxW = Math.min(218, Math.max(88, Math.round(maxLineLen * 6.4 + 16)));
        const boxH = lines.length * 14 + 8;
        const idx = positionedNodes.length;
        positionedNodes.push({
          ...n,
          idx,
          cx,
          cy: y,
          size,
          color: s.color,
          subjectLabel: s.label,
          lines,
          boxW,
          boxH,
        });
        lastY = y;
        y += size + 12 + boxH + 22;
      });

      edgeLayers.push(
        `<line x1="${cx}" y1="116" x2="${cx}" y2="${lastY}" stroke="${esc(s.color)}" stroke-width="2" stroke-opacity="0.22" />`
      );
      maxColumnY = Math.max(maxColumnY, y);
    });
    svgHeight = Math.max(320, maxColumnY + 24);
  } else {
    svgWidth = 720;
    const centerX = 360;
    const sk = visibleSubjects[0];
    const s = subjectOf(sk);
    const list = nodesBySubject[sk] || [];

    hubLayers.push(`
      <rect x="${centerX - 140}" y="16" width="280" height="36" rx="18" fill="${esc(s.color)}" />
      <text x="${centerX}" y="38" text-anchor="middle" font-size="12" font-weight="800" fill="#ffffff">${esc(s.label)} (${list.length})</text>
    `);

    if (!list.length) {
      svgHeight = 240;
      hubLayers.push(
        `<text x="${centerX}" y="116" text-anchor="middle" font-size="12" font-weight="600" fill="#71717a">Nessun elemento in questa vista.</text>`
      );
    } else {
      let leftNodes = [];
      let rightNodes = [];
      if (mapTypeFilter === "all") {
        leftNodes = list.filter((n) => n.type !== "concept");
        rightNodes = list.filter((n) => n.type === "concept");
        if ((!leftNodes.length || !rightNodes.length) && list.length >= 2) {
          leftNodes = list.filter((_, i) => i % 2 === 0);
          rightNodes = list.filter((_, i) => i % 2 === 1);
        }
      } else {
        leftNodes = list.filter((_, i) => i % 2 === 0);
        rightNodes = list.filter((_, i) => i % 2 === 1);
      }

      const leftX = 165;
      const rightX = 555;
      let leftY = 112;
      let rightY = 112;
      let lastBranchY = 90;

      const placeBranch = (branchList, cx, sideYStart) => {
        let y = sideYStart;
        branchList.forEach((n) => {
          const size = n.prio === "alta" ? 13 : n.prio === "media" ? 10 : 8;
          const lines = wrapSvgWords(n.mapLabel, 30);
          const maxLineLen = Math.max(...lines.map((ln) => ln.length));
          const boxW = Math.min(234, Math.max(94, Math.round(maxLineLen * 6.4 + 16)));
          const boxH = lines.length * 14 + 8;
          const idx = positionedNodes.length;
          const cy = y;
          const startY = Math.max(76, cy - 18);
          edgeLayers.push(
            `<path d="M ${centerX} ${startY} C ${(centerX + cx) / 2} ${startY}, ${(centerX + cx) / 2} ${cy}, ${cx} ${cy}" fill="none" stroke="${esc(s.color)}" stroke-width="1.8" stroke-opacity="0.34" />`
          );
          positionedNodes.push({
            ...n,
            idx,
            cx,
            cy,
            size,
            color: s.color,
            subjectLabel: s.label,
            lines,
            boxW,
            boxH,
          });
          lastBranchY = Math.max(lastBranchY, cy);
          y += size + 12 + boxH + 22;
        });
        return y;
      };

      leftY = placeBranch(leftNodes, leftX, leftY);
      rightY = placeBranch(rightNodes, rightX, rightY);

      edgeLayers.unshift(
        `<line x1="${centerX}" y1="52" x2="${centerX}" y2="${lastBranchY}" stroke="${esc(s.color)}" stroke-width="2.4" stroke-opacity="0.28" />`
      );
      svgHeight = Math.max(300, Math.max(leftY, rightY) + 24);
    }
  }

  if (mapSelectedIdx >= positionedNodes.length) {
    mapSelectedIdx = -1;
  }

  const shapesSvg = positionedNodes
    .map((n) => {
      const boxX = +(n.cx - n.boxW / 2).toFixed(2);
      const boxY = +(n.cy + n.size + 5).toFixed(2);
      const tspans = n.lines
        .map((ln, i) => `<tspan x="${n.cx}" dy="${i === 0 ? 0 : 14}">${esc(ln)}</tspan>`)
        .join("");
      return `
      <g class="map-node ${mapSelectedIdx === n.idx ? "selected" : ""}" data-nidx="${n.idx}">
        <circle class="map-halo" cx="${n.cx}" cy="${n.cy}" r="${n.size + 6}" fill="none" stroke="${esc(n.color)}" stroke-width="2.5" />
        ${renderMapShapeMarkup(n.type, n.cx, n.cy, n.size, esc(n.color), n.done, 2.5)}
        <rect x="${boxX}" y="${boxY}" width="${n.boxW}" height="${n.boxH}" rx="7" fill="rgba(255,255,255,0.94)" stroke="#e4e4e7" stroke-width="0.9" />
        <text x="${n.cx}" y="${+(n.cy + n.size + 18).toFixed(2)}" text-anchor="middle" font-size="11" font-weight="600" fill="#18181b">${tspans}</text>
      </g>`;
    })
    .join("");

  const legendItems = [
    [renderMapGlyphSvg("lesson", "#18181b", true, "media", 18), "Lezione"],
    [renderMapGlyphSvg("book", "#18181b", true, "media", 18), "Libro"],
    [renderMapGlyphSvg("concept", "#18181b", true, "media", 18), "Concetto"],
    [renderMapGlyphSvg("deadline", "#18181b", false, "media", 18), "Consegna"],
    [renderMapGlyphSvg("lesson", "#15803d", true, "media", 18), "Fatto (pieno)"],
    [renderMapGlyphSvg("lesson", "#b45309", false, "media", 18), "Da fare (tratteggiato)"],
    [renderMapGlyphSvg("lesson", "#dc2626", true, "alta", 18), "Urgente (grande)"],
  ];

  const subjectChipDefs = [
    ["all", "Tutte"],
    ["marketing", "Marketing"],
    ["diritto", "Diritto"],
    ["metodologia", "Metodologia"],
    ["comunicazione", "Comunicazione"],
  ];

  const typeChipDefs = [
    ["all", "Tutti"],
    ["lesson", "Lezioni"],
    ["deadline", "Consegne"],
    ["book", "Libri"],
    ["concept", "Concetti"],
  ];

  const svgStyle = mapFitMode
    ? "width:100%; height:auto; display:block;"
    : `width:${Math.round(svgWidth * mapZoom)}px; height:${Math.round(svgHeight * mapZoom)}px; display:block;`;

  openModal(
    "Mappa 7 Variabili Visive",
    `
    <div class="vmap-legend">
      ${legendItems
        .map(([svg, txt]) => `<span class="vmap-legend-item">${svg}<span>${esc(txt)}</span></span>`)
        .join("")}
    </div>
    <div class="seg-bar" aria-label="Filtra materia nella mappa">
      ${subjectChipDefs
        .map(
          ([k, label]) =>
            `<button class="seg-btn ${mapSubjectFilter === k ? "active" : ""}" data-mapsubj="${esc(k)}" type="button">${esc(label)}</button>`
        )
        .join("")}
    </div>
    <div class="seg-bar" aria-label="Filtra tipo nella mappa">
      ${typeChipDefs
        .map(
          ([k, label]) =>
            `<button class="seg-btn ${mapTypeFilter === k ? "active" : ""}" data-maptype="${esc(k)}" type="button">${esc(label)}</button>`
        )
        .join("")}
    </div>
    <div class="map-toolbar">
      <div style="display:flex; align-items:center; gap:5px;">
        <button class="btn-small" id="btn-map-zout" type="button" aria-label="Riduci zoom">-</button>
        <span class="map-zoom-label" id="map-zoom-lbl">${mapFitMode ? "Adatta" : `${Math.round(mapZoom * 100)}%`}</span>
        <button class="btn-small" id="btn-map-zin" type="button" aria-label="Aumenta zoom">+</button>
        <button class="btn-small ${mapFitMode ? "primary" : ""}" id="btn-map-fit" type="button">Adatta</button>
      </div>
      <span class="card-meta">Scorri o tocca una forma</span>
    </div>
    <div class="svg-map-wrap">
      <svg id="visual-map-svg" viewBox="0 0 ${svgWidth} ${svgHeight}" style="${svgStyle}">
        <defs>
          <pattern id="map-dots" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.1" fill="#d4d4d8" />
          </pattern>
        </defs>
        <rect width="${svgWidth}" height="${svgHeight}" fill="url(#map-dots)" />
        ${edgeLayers.join("")}
        ${hubLayers.join("")}
        ${shapesSvg}
      </svg>
    </div>
    <div class="map-inspector" id="map-inspector"></div>`
  );

  renderMapInspector(positionedNodes);

  document.querySelectorAll("[data-mapsubj]").forEach((btn) => {
    btn.onclick = () => {
      mapSubjectFilter = btn.dataset.mapsubj;
      mapSelectedIdx = -1;
      mapFitMode = mapSubjectFilter !== "all";
      if (!mapFitMode) mapZoom = 1;
      renderVisualMapModal();
    };
  });
  document.querySelectorAll("[data-maptype]").forEach((btn) => {
    btn.onclick = () => {
      mapTypeFilter = btn.dataset.maptype;
      mapSelectedIdx = -1;
      renderVisualMapModal();
    };
  });
  const applyZoomUi = () => {
    const svg = document.getElementById("visual-map-svg");
    const lbl = document.getElementById("map-zoom-lbl");
    const fitBtn = document.getElementById("btn-map-fit");
    if (svg) {
      if (mapFitMode) {
        svg.style.width = "100%";
        svg.style.height = "auto";
      } else {
        svg.style.width = `${Math.round(svgWidth * mapZoom)}px`;
        svg.style.height = `${Math.round(svgHeight * mapZoom)}px`;
      }
    }
    if (lbl) lbl.textContent = mapFitMode ? "Adatta" : `${Math.round(mapZoom * 100)}%`;
    if (fitBtn) fitBtn.classList.toggle("primary", mapFitMode);
  };
  document.getElementById("btn-map-zout").onclick = () => {
    mapFitMode = false;
    mapZoom = Math.max(0.55, +(mapZoom - 0.15).toFixed(2));
    applyZoomUi();
  };
  document.getElementById("btn-map-zin").onclick = () => {
    mapFitMode = false;
    mapZoom = Math.min(1.8, +(mapZoom + 0.15).toFixed(2));
    applyZoomUi();
  };
  document.getElementById("btn-map-fit").onclick = () => {
    mapFitMode = !mapFitMode;
    applyZoomUi();
  };
  document.querySelectorAll("#visual-map-svg .map-node").forEach((el) => {
    el.onclick = () => {
      const idx = Number(el.dataset.nidx);
      mapSelectedIdx = mapSelectedIdx === idx ? -1 : idx;
      renderMapInspector(positionedNodes);
    };
  });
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

  main.innerHTML = `
    ${switcherHtml}
    <div class="section-head">
      <h2 class="section-title">Piano di studio</h2>
      <button class="btn-small primary" id="btn-add-plan" type="button">+ Blocco</button>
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
            <summary>Ritmo tipo: 3 camminate (~1h) + 2 blocchi studio (3h + 3h)</summary>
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

    ${
      days.length
        ? days
            .map((d) => {
              const blocks = (d.blocks || []).filter((b) => subjectFilter === "all" || b.subject === subjectFilter);
              if (subjectFilter !== "all" && !blocks.length) return "";
              const allDayDone = blocks.length > 0 && blocks.every((b) => b.done);
              const isToday = d.date === today;
              const firstSubj = blocks[0] ? subjectOf(blocks[0].subject) : subjectOf("generale");
              return `
      <div class="card ${allDayDone ? "done-card" : ""}" style="--subj-color:${esc(d.is_off ? "#15803d" : d.is_buffer ? "#b45309" : firstSubj.color)}">
        <div class="card-top">
          <div class="badge-row">
            <span class="badge">${esc(formatDateIt(d.date))}</span>
            ${isToday ? `<span class="badge alta">OGGI</span>` : ""}
            ${d.is_off ? `<span class="badge ok">Giorno libero</span>` : ""}
            ${d.is_buffer ? `<span class="badge media">Cuscinetto</span>` : ""}
          </div>
          <span class="card-meta">${blocks.filter((b) => b.done).length}/${blocks.length}</span>
        </div>
        <div class="topic-list">
          ${blocks
            .map((b) => {
              const s = subjectOf(b.subject);
              return `
            <button class="topic-item ${b.done ? "done" : ""}" data-pblk="${esc(d.date)}:${esc(b.id)}" type="button">
              <span class="topic-box">${b.done ? "✓" : ""}</span>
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
            .join("")
        : `<div class="empty-state">Nessun giorno in questa vista.</div>`
    }
  `;

  main.querySelectorAll("[data-progview]").forEach((btn) => {
    btn.onclick = () => {
      programmaView = btn.dataset.progview;
      renderAll();
    };
  });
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
    openModal(
      "Mémoire de l’IED · Demo Interattiva",
      `
      <div class="card" style="--subj-color:#0EA5E9">
        <div class="badge-row">
          <span class="badge ok">0 token LLM</span>
          <span class="badge">Second Brain locale su Mac</span>
        </div>
        <h3 class="card-title" style="margin-top:6px">Architettura Mémoire de l’IED</h3>
        <p class="card-notes">Questa è una demo interattiva pubblica: puoi esplorare e spuntare libri, lezioni, consegne e piano di studio salvando le modifiche nel browser.</p>
        <p class="card-notes">Nella versione reale sul Mac, l’app gira in locale a 0 token LLM, sincronizza automaticamente ogni 30 minuti il calendario Cineca IED (${(appState.calendar || []).length} lezioni) e Moodle (learn.ied.it), e funziona offline su iPhone 16.</p>
      </div>
      <div class="card" style="--subj-color:#18181B">
        <h3 class="card-title">Ripristina Demo</h3>
        <p class="card-notes">Riporta tutte le spunte e le modifiche allo stato iniziale di dimostrazione.</p>
        <button class="btn-small primary" id="btn-reset-demo" type="button" style="align-self:flex-start; padding:9px 13px;">Ripristina stato Demo</button>
      </div>`
    );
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
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab);
  });
  const pazzeBtn = document.getElementById("btn-open-pazze");
  if (pazzeBtn) pazzeBtn.classList.toggle("active", tab === "pazze");
  const pianoBtn = document.getElementById("btn-open-piano");
  if (pianoBtn) pianoBtn.classList.toggle("active", tab === "piano" || (tab === "programma" && programmaView === "piano"));
  renderAll();
}

document.addEventListener("DOMContentLoaded", () => {
  if (!IS_DEMO && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.onclick = () => switchTab(b.dataset.tab);
  });
  document.getElementById("btn-open-pazze").onclick = () => switchTab("pazze");
  const pianoBtn = document.getElementById("btn-open-piano");
  if (pianoBtn) pianoBtn.onclick = () => {
    programmaView = "piano";
    switchTab("programma");
  };
  document.getElementById("btn-quick-note").onclick = openQuickNoteModal;
  document.getElementById("btn-open-map").onclick = openVisualMapModal;
  document.getElementById("btn-open-sync").onclick = openSyncAndNotifModal;
  document.getElementById("modal-close").onclick = closeModal;
  document.getElementById("modal-backdrop").onclick = (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  };
  window.addEventListener("online", () => {
    syncPendingOfflineChanges();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && isLocalDirty()) {
      syncPendingOfflineChanges();
    }
  });
  fetchState();
});

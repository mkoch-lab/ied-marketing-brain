/**
 * Curated Day -> Night narrative tour for I Dimenticati.
 * Demonstrates the core thesis in ~40 seconds by alternating:
 *   Beat 1 (Day · Sulla carta): the Law as it should be
 *   Beat 2 (Night · Di fatto): the Real Story that contradicts or realizes it
 */

const PREFERRED_CASE_PATTERNS = [
  { key: "bernardini-1974", matchCase: /antonia\s+bernardini/i, matchLaw: /110|1974/i },
  { key: "villa-azzurra", matchCase: /villa\s+azzurra/i, matchLaw: /elettroshock|1974|1975/i },
  { key: "marco-cavallo", matchCase: /marco\s+cavallo/i, matchLaw: /psichiatria\s+democratica|trieste|1973/i },
  { key: "trivini-aversa", matchCase: /trivini/i, matchLaw: /aversa|110|1974/i },
  { key: "basaglia-1978", matchCase: /1978|trieste|volterra|margine/i, matchLaw: /180|basaglia/i },
  { key: "alda-merini", matchCase: /alda\s+merini/i, matchLaw: /1973|mariotti/i },
];

function trimLine(txt, maxLen = 148) {
  const s = String(txt || "").replace(/\s+/g, " ").trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen).replace(/\s+\S*$/, "") + "…";
}

export function buildTourStops(data) {
  const cases = Array.isArray(data?.cases) ? data.cases : [];
  const laws = Array.isArray(data?.laws) ? data.laws : [];
  const lawById = new Map(laws.map((l) => [l.id, l]));
  const pickedCases = [];
  const usedIds = new Set();

  for (const pref of PREFERRED_CASE_PATTERNS) {
    const found = cases.find(
      (c) =>
        !usedIds.has(c.id) &&
        pref.matchCase.test(`${c.id} ${c.name}`) &&
        c.legal_milestone_id &&
        lawById.has(c.legal_milestone_id)
    );
    if (found) {
      pickedCases.push(found);
      usedIds.add(found.id);
    }
    if (pickedCases.length >= 4) break;
  }

  // Fallback fill with any well-linked cases across distinct years/themes
  if (pickedCases.length < 4) {
    for (const c of cases) {
      if (usedIds.has(c.id)) continue;
      if (c.legal_milestone_id && lawById.has(c.legal_milestone_id) && c.legal_gap_note) {
        pickedCases.push(c);
        usedIds.add(c.id);
      }
      if (pickedCases.length >= 4) break;
    }
  }

  const beats = [];
  const totalStories = pickedCases.length;
  pickedCases.forEach((c, idx) => {
    const law = lawById.get(c.legal_milestone_id);
    const themeId = (c.themes && c.themes[0]) || "internamento";
    const stepLabel = `${idx + 1}/${totalStories}`;
    const isOpening = c.relation_kind === "apertura" || c.flower === "giallo";

    if (law) {
      beats.push({
        id: `${c.id}-day`,
        stepIndex: idx,
        stepLabel,
        phase: "day",
        lens: "SULLA CARTA",
        duration: 5.2,
        themeId,
        year: law.year || c.year,
        lawId: law.id,
        caseId: c.id,
        relationKind: isOpening ? "apertura" : "frattura",
        headline: `${law.year} · ${law.short_title || law.title}`,
        body: trimLine(law.on_paper || "La norma sulla carta promette tutela, legalità e rispetto della persona."),
      });
    }

    beats.push({
      id: `${c.id}-night`,
      stepIndex: idx,
      stepLabel,
      phase: "night",
      lens: isOpening ? "DI FATTO · APERTURA" : "DI FATTO · FRATTURA",
      duration: 6.2,
      themeId,
      year: c.year,
      lawId: law ? law.id : null,
      caseId: c.id,
      relationKind: isOpening ? "apertura" : "frattura",
      headline: `${c.year} · ${c.short_name || c.name}`,
      body: trimLine(c.legal_gap_note || c.summary || c.outcome || ""),
    });
  });

  return beats;
}

export class GardenTourController {
  constructor({ data, onBeatChange = null, onStop = null } = {}) {
    this.beats = buildTourStops(data);
    this.active = false;
    this.beatIndex = 0;
    this.elapsedInBeat = 0;
    this.onBeatChange = onBeatChange;
    this.onStop = onStop;
  }

  refreshData(data) {
    this.beats = buildTourStops(data);
    if (this.beatIndex >= this.beats.length) {
      this.beatIndex = 0;
    }
  }

  start() {
    if (this.beats.length === 0) return false;
    this.active = true;
    this.beatIndex = 0;
    this.elapsedInBeat = 0;
    this._emitBeat();
    return true;
  }

  stop(reason = "user") {
    if (!this.active) return;
    this.active = false;
    if (typeof this.onStop === "function") {
      this.onStop(reason);
    }
  }

  toggle() {
    if (this.active) {
      this.stop("toggle");
      return false;
    }
    return this.start();
  }

  step(delta) {
    if (!this.active || this.beats.length === 0) return;
    this.beatIndex = (this.beatIndex + delta + this.beats.length) % this.beats.length;
    this.elapsedInBeat = 0;
    this._emitBeat();
  }

  update(dt = 0) {
    if (!this.active || this.beats.length === 0) return;
    const safeDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    this.elapsedInBeat += safeDt;
    const cur = this.beats[this.beatIndex];
    if (this.elapsedInBeat >= (cur.duration || 5.5)) {
      this.beatIndex = (this.beatIndex + 1) % this.beats.length;
      this.elapsedInBeat = 0;
      this._emitBeat();
    }
  }

  getCurrentBeat() {
    if (!this.active || this.beats.length === 0) return null;
    return this.beats[this.beatIndex] || null;
  }

  getProgress() {
    const cur = this.getCurrentBeat();
    if (!cur) return 0;
    return Math.max(0, Math.min(1, this.elapsedInBeat / Math.max(1, cur.duration || 5.5)));
  }

  _emitBeat() {
    const cur = this.getCurrentBeat();
    if (cur && typeof this.onBeatChange === "function") {
      this.onBeatChange(cur, this.beatIndex, this.beats.length);
    }
  }
}

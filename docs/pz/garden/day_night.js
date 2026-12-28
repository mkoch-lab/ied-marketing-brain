import * as THREE from "../three.module.min.js";

export const DAY_NIGHT_MODES = ["night", "day", "cycle"];

const BASE_SUN_DIR = new THREE.Vector3(0.56, 0.54, 0.63).normalize();
// Strictly orthogonal orbital axis so phase=0 => sunDir=+BASE_SUN_DIR (dayFactor=1) and phase=0.5 => sunDir=-BASE_SUN_DIR (dayFactor=0)
const ORBIT_AXIS = new THREE.Vector3().crossVectors(BASE_SUN_DIR, new THREE.Vector3(0, 1, 0)).cross(BASE_SUN_DIR).normalize();
const _orbitQuat = new THREE.Quaternion();

const MODE_LABELS = {
  day: "Giorno · Sulla carta",
  night: "Notte · Di fatto",
  cycle: "Ciclo Giorno/Notte",
};

/**
 * Controls the conceptual Day/Night lens of I Dimenticati:
 * - Day (dayFactor -> 1): "Come dovrebbero essere" (laws on paper, bright clear light)
 * - Night (dayFactor -> 0): "Come sono di fatto" (lived reality, fracture arcs, bioluminescence)
 * - Cycle: slow orbital revolution sweeping Day and Night across the central Globe.
 */
export class DayNightController {
  constructor({ mode = "night", cycleDuration = 58 } = {}) {
    this.mode = DAY_NIGHT_MODES.includes(mode) ? mode : "night";
    this.cycleDuration = Math.max(12, Number(cycleDuration) || 58);
    this.phase = this.mode === "day" ? 0.0 : 0.5;
    this.dayFactor = this.mode === "day" ? 1.0 : 0.0;
    this.nightFactor = 1.0 - this.dayFactor;
    this.twilightFactor = 0.0;
    this.sunDir = new THREE.Vector3();
    this._syncSunAndFactors();
  }

  setMode(mode) {
    if (!DAY_NIGHT_MODES.includes(mode)) return this.mode;
    this.mode = mode;
    return this.mode;
  }

  toggleDayNight() {
    if (this.mode === "day") return this.setMode("night");
    return this.setMode("day");
  }

  cycleMode() {
    const idx = DAY_NIGHT_MODES.indexOf(this.mode);
    const next = DAY_NIGHT_MODES[(idx + 1) % DAY_NIGHT_MODES.length];
    return this.setMode(next);
  }

  _syncSunAndFactors() {
    const angle = this.phase * Math.PI * 2.0;
    _orbitQuat.setFromAxisAngle(ORBIT_AXIS, angle);
    this.sunDir.copy(BASE_SUN_DIR).applyQuaternion(_orbitQuat).normalize();
    // Exact cosine curve: phase 0 => dayFactor 1.0 (pure Day), phase 0.5 => dayFactor 0.0 (pure Night)
    this.dayFactor = THREE.MathUtils.clamp(0.5 * (1.0 + Math.cos(angle)), 0.0, 1.0);
    this.nightFactor = 1.0 - this.dayFactor;
    const tw = (this.dayFactor - 0.5) / 0.20;
    this.twilightFactor = Math.exp(-tw * tw);
  }

  update(dt = 0) {
    const safeDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    if (this.mode === "cycle") {
      this.phase = (this.phase + safeDt / this.cycleDuration) % 1.0;
    } else {
      const targetPhase = this.mode === "day" ? 0.0 : 0.5;
      let diff = targetPhase - this.phase;
      if (diff > 0.5) diff -= 1.0;
      if (diff < -0.5) diff += 1.0;
      const alpha = 1.0 - Math.exp(-3.8 * safeDt);
      this.phase = (((this.phase + diff * alpha) % 1.0) + 1.0) % 1.0;
    }
    this._syncSunAndFactors();
  }

  getVisualState() {
    const isDay = this.dayFactor >= 0.5;
    return {
      mode: this.mode,
      label: MODE_LABELS[this.mode] || MODE_LABELS.night,
      phase: this.phase,
      dayFactor: this.dayFactor,
      nightFactor: this.nightFactor,
      twilightFactor: this.twilightFactor,
      isDayVisual: isDay,
      bloomStrength: THREE.MathUtils.lerp(0.46, 0.16, this.dayFactor),
      lensTitle: isDay
        ? "GIORNO · LE LEGGI COME DOVREBBERO ESSERE"
        : "NOTTE · LE LEGGI COME SONO DI FATTO",
      lensShort: isDay ? "SULLA CARTA" : "DI FATTO",
    };
  }
}

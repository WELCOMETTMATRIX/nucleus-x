// Reactor design model used by the hive. Pure, deterministic physics — no AI calls.
import { derive, step, KEV_J, MU0, type Params } from "../physics";
export { tauIPB98 } from "../physics";

export const MODEL_VERSION = 2;

export const VARS = ["R", "A", "kappa", "B", "Ip", "n20", "Pheat"] as const;
export type Var = (typeof VARS)[number];
export type Design = Record<Var, number>;

export const LABELS: Record<Var, string> = {
  R: "Major radius (m)", A: "Aspect ratio", kappa: "Elongation κ", B: "Toroidal field (T)",
  Ip: "Plasma current (MA)", n20: "Density (10²⁰ m⁻³)", Pheat: "Heating (MW)",
};

export interface Tech { coilLimitT: number; hts: boolean }
export const BASE_TECH: Tech = { coilLimitT: 13, hts: false }; // Nb3Sn superconductors
export const HTS_TECH: Tech = { coilLimitT: 20, hts: true };   // REBCO high-temperature superconductors

export function bounds(tech: Tech): Record<Var, [number, number]> {
  return { R: [1.5, 10], A: [1.5, 5], kappa: [1, 2.2], B: [1, tech.hts ? 14 : 9], Ip: [1, 25], n20: [0.2, 4], Pheat: [5, 150] };
}

export interface Metrics {
  a: number; volume: number; TkeV: number; tauE: number; Pfus: number; Palpha: number; Pbrem: number;
  Q: number; betaN: number; greenwald: number; q95: number; coilB: number; cost: number;
  violations: string[]; penalty: number; score: number; ignited: boolean;
  converged: boolean; residual: number; modelVersion: number;
}

/** IPB98(y,2) ITER H-mode confinement scaling (s). P in MW, n in 1e19 m^-3. */
export function labParams(d: Design): Params {
  const a = d.R / d.A;
  return { TkeV: 5, B: d.B, n20: d.n20, Pheat: d.Pheat, tauE: 1,
    volume: 2 * Math.PI ** 2 * d.R * a * a * d.kappa, duration: 40,
    geometry: { R: d.R, A: d.A, kappa: d.kappa, Ip: d.Ip } };
}

/** Time-dependent 0-D power balance with self-consistent confinement, integrated to (near) steady state. */
export function evaluate(d: Design, tech: Tech): Metrics {
  const a = d.R / d.A, eps = 1 / d.A;
  const volume = 2 * Math.PI ** 2 * d.R * a * a * d.kappa;
  const n = d.n20 * 1e20;
  const p = labParams(d);
  let T = p.TkeV;
  const dt = 0.05;
  for (let i = 0; i < 800; i++) {
    T = step(T, p, dt);
  }
  const { Pfus, Palpha, Pbrem, tauE, residual } = derive(40, T, p);
  const converged = residual < 0.01 && T > 0.2 && T < 100;
  const Q = Pfus / d.Pheat;
  const pressure = 2 * n * T * KEV_J;
  const betaPct = (100 * pressure) / ((d.B * d.B) / (2 * MU0));
  const betaN = (betaPct * a * d.B) / d.Ip;
  const nG = d.Ip / (Math.PI * a * a);
  const greenwald = d.n20 / nG;
  // ITER Physics Basis q95 with assumed triangularity δ = 0.33.
  const dl = 0.33;
  const q95 = ((5 * a * a * d.B) / (d.R * d.Ip)) * ((1 + d.kappa ** 2 * (1 + 2 * dl ** 2 - 1.2 * dl ** 3)) / 2) * ((1.17 - 0.65 * eps) / (1 - eps * eps) ** 2);
  const gap = d.R - a - 1.2; // blanket + shield thickness on the inboard side
  const coilB = gap > 0.3 ? (d.B * d.R) / gap : 999;

  const violations: string[] = [];
  let penalty = 0;
  if (!converged) { violations.push("Power balance not converged within 40 s"); penalty += 1 + residual; }
  const lim = (name: string, v: number, max: number) => { if (v > max) { violations.push(name); penalty += v / max - 1; } };
  lim("Troyon β limit", betaN, 2.8);
  lim("Greenwald density limit", greenwald, 1);
  lim("Coil field limit", coilB, tech.coilLimitT);
  if (q95 < 2.5) { violations.push("Kink safety factor q95<2.5"); penalty += 2.5 / q95 - 1; }

  // Relative capital cost (ITER-like design ≈ 1): size, magnet stored energy (∝B²V) and heating.
  const magnet = (d.B * d.B * volume) / (5.3 * 5.3 * 830);
  const cost = 0.45 * (volume / 830) ** 0.7 + 0.45 * magnet ** 0.6 * (tech.hts ? 1.25 : 1) + 0.1 * (d.Pheat / 50);
  const Qc = Math.min(Q, 100);
  const score = 10 * Math.log10(1 + Qc) - 3 * cost - (penalty > 0 ? 5 + 25 * penalty : 0);
  // Q>=50 is high gain, not proof of ignition: this simulation retains external heating.
  return { a, volume, TkeV: T, tauE, Pfus, Palpha, Pbrem, Q, betaN, greenwald, q95, coilB, cost, violations, penalty, score, ignited: false,
    converged, residual, modelVersion: MODEL_VERSION };
}

export const ITER_LIKE: Design = { R: 6.2, A: 3.1, kappa: 1.7, B: 5.3, Ip: 15, n20: 1.0, Pheat: 50 };

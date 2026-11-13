/** Independent audit layer; never participates in the optimizer's score. */
import { derive, dtReactivity, E_FUS_J, KEV_J, step } from "../physics";
import { labParams, MODEL_VERSION, type Design, type Metrics, type Tech } from "./model";

export const AUDIT_VERSION = "1.0.0";
export const REFERENCES = [
  { id: "bosch-hale", title: "Bosch & Hale (1992), Nuclear Fusion 32, 611–631", url: "https://doi.org/10.1088/0029-5515/32/4/i07", use: "Maxwellian D-T reactivity, 0.2–100 keV; fit, not an independent tokamak benchmark." },
  { id: "ipb98", title: "ITER Physics Basis (1999), Chapter 2, Nuclear Fusion 39, 2175", url: "https://doi.org/10.1088/0029-5515/39/12/302", use: "IPB98(y,2) empirical H-mode confinement scaling. No guarantee outside the source database range." },
  { id: "nrl", title: "NRL Plasma Formulary", url: "https://www.nrl.navy.mil/ppd/content/nrl-plasma-formulary", use: "Hydrogenic optically thin bremsstrahlung approximation; Maxwellian equal-temperature pure fuel." },
];

// Public publication summaries are external evidence, NOT a matched validation discharge.
export const BENCHMARKS = [
  { id: "jet-dte3-ukaea", facility: "JET", campaign: "DTE3 (2023)", shot: null, timestamp: null,
    source: "https://www.ukaea.org/news/fusion-research-facility-jets-final-tritium-experiments-yield-new-energy-record/", publicationDate: "2024-02-08",
    energyMJ: 69, durationS: 5, fuelMg: 0.2, diagnostic: null, uncertaintyMJ: null, calibration: null,
    quality: "Rounded institutional publication summary; raw diagnostic data unavailable here.", access: "Publicly accessible publication; raw-data license not supplied.", split: "reference-only", status: "Not benchmark compared",
    missing: "Shot ID, time-resolved heating, density, temperature, geometry, calibrated diagnostics and uncertainties are required for a like-for-like model comparison." },
  { id: "jet-dte3-eurofusion", facility: "JET", campaign: "DTE3 (2023)", shot: null, timestamp: null,
    source: "https://euro-fusion.org/eurofusion-news/dte3record/", publicationDate: "2024-02-08",
    energyMJ: 69.26, durationS: 6, fuelMg: 0.21, diagnostic: null, uncertaintyMJ: null, calibration: null,
    quality: "Publication reports six seconds; UKAEA reports five seconds. Integration windows are not reconciled; do not merge records.", access: "Publicly accessible publication; raw-data license not supplied.", split: "reference-only", status: "Not benchmark compared",
    missing: "Publication-window discrepancy plus missing discharge diagnostics prevent validation." },
];

export function compareMeasurement(predicted: number, measured: number, uncertainty: number | null) {
  if (![predicted, measured].every(Number.isFinite) || (uncertainty !== null && (!Number.isFinite(uncertainty) || uncertainty <= 0))) throw new Error("Invalid benchmark measurement");
  const residual = predicted - measured;
  return { residual, absoluteError: Math.abs(residual), relativeError: measured === 0 ? null : Math.abs(residual / measured), zScore: uncertainty === null ? null : residual / uncertainty };
}

export function replay(d: Design, dt = 0.05) {
  if (!Number.isFinite(dt) || dt < 0.005 || dt > 0.1) throw new Error("Audit timestep outside 0.005–0.1 s");
  const p = labParams(d), trace = [derive(0, p.TkeV, p)];
  let T = p.TkeV;
  for (let i = 1; i <= Math.round(p.duration / dt); i++) {
    T = step(T, p, dt);
    trace.push(derive(i * dt, T, p));
  }
  return trace;
}

/** Midpoint solver is independently stepped, but shares constitutive laws: numerical verification only. */
export function verify(d: Design) {
  const p = labParams(d), coarse = replay(d), fine = replay(d, 0.025);
  const last = coarse.at(-1), fineLast = fine.at(-1);
  if (!last || !fineLast) throw new Error("Missing audit samples");
  const capacity = 3 * p.n20 * 1e20 * KEV_J * p.volume;
  const rhs = (T: number) => { const s = derive(0, Math.max(T, 0.05), p); return (p.Pheat + s.Palpha - s.Pbrem - s.Ploss) * 1e6 / capacity; };
  let midpointT = p.TkeV;
  for (let i = 0; i < 4000; i++) midpointT = Math.max(0.2, Math.min(100, midpointT + 0.01 * rhs(midpointT + 0.005 * rhs(midpointT))));
  let integratedNetMJ = 0, fusionMJ = 0;
  for (let i = 1; i < fine.length; i++) {
    const a = fine[i - 1], b = fine[i];
    if (!a || !b) continue;
    integratedNetMJ += 0.0125 * (2 * p.Pheat + a.Palpha + b.Palpha - a.Pbrem - b.Pbrem - a.Ploss - b.Ploss);
    fusionMJ += 0.0125 * (a.Pfus + b.Pfus);
  }
  const deltaStoredMJ = capacity * (fineLast.TkeV - p.TkeV) / 1e6;
  const conservationErrorMJ = deltaStoredMJ - integratedNetMJ;
  // Independent dimensional reconstruction; no calls to derive for these values.
  const rate = (p.n20 * 1e20) ** 2 / 4 * dtReactivity(last.TkeV);
  const independentFusionMW = rate * E_FUS_J * p.volume / 1e6;
  const timestepRelativeError = Math.abs(last.TkeV - fineLast.TkeV) / Math.max(fineLast.TkeV, 0.2);
  const solverRelativeError = Math.abs(midpointT - fineLast.TkeV) / Math.max(fineLast.TkeV, 0.2);
  const clamped = fine.some(s => s.TkeV <= 0.2 || s.TkeV >= 100);
  const passed = !clamped && timestepRelativeError < 0.01 && solverRelativeError < 0.01 && Math.abs(conservationErrorMJ) < Math.max(0.01, Math.abs(integratedNetMJ) * 0.01);
  return { passed, timestepRelativeError, solverRelativeError, conservationErrorMJ, integratedNetMJ, deltaStoredMJ, fusionMJ,
    independentFusionMW, fusionRelativeError: Math.abs(independentFusionMW - last.Pfus) / Math.max(last.Pfus, 1e-12), clamped,
    scope: "Numerical consistency of the 0-D model only. Shared reactivity/confinement laws are not independent experimental validation." };
}

export function engineering(d: Design, m: Metrics, tech: Tech) {
  const surfaceM2 = 4 * Math.PI ** 2 * d.R * m.a * Math.sqrt((1 + d.kappa ** 2) / 2);
  return {
    status: "Conceptual assessment", neutronPowerMW: 0.8 * m.Pfus, alphaPowerMW: 0.2 * m.Pfus,
    neutronWallLoadMWm2: 0.8 * m.Pfus / surfaceM2,
    magneticPressureMPa: m.coilB ** 2 / (2 * 4e-7 * Math.PI) / 1e6,
    fuelBurnMgS: m.Pfus * 1e6 / E_FUS_J * 5 * 1.66053906660e-24,
    coilScreen: m.coilB <= tech.coilLimitT ? "Field-only screening passed" : "Field limit exceeded",
    missing: ["Coil critical-current surface, temperature, geometry, allowable stress and quench protection", "Vessel materials, thickness, supports and loading", "Blanket/shield transport and tritium breeding", "Divertor wetted area, transient loads and erosion", "Coolant flow, temperature limits and heat exchangers", "Fuel inventory, exhaust and tritium recovery", "Heating efficiency, cryogenics, pumps and thermal conversion"],
    netElectricMW: null,
    assumptions: "Uniform neutron loading on an approximate elliptical torus surface, no peaking or shielding. B²/(2μ0) is magnetic pressure, not calculated coil stress. No engineering certification.",
  };
}

export interface ControlSample { t: number; z: number; velocity: number; command: number; observed: boolean; predicted: boolean; disrupted: boolean }
/** Explicit reduced-order vertical benchmark: z''=γ²z+u−0.8 z', γ=1/s.
 * Synthetic simulation scenario, not equilibrium/MHD; ideal position/velocity sensors.
 * Actuation limit ±0.25 m/s²; disturbance at 2 s is +0.04 m/s; dt=0.02 s.
 */
export function controlTrial(strategy: "none" | "pid" | "mpc"): { strategy: string; trace: ControlSample[]; outcome: string; recoveryS: number | null; maxDisplacementM: number; commandLimit: number } {
  let z = 0.005, v = 0, integral = 0, disrupted = false;
  const trace: ControlSample[] = [], dt = 0.02;
  const advance = (x: number, velocity: number, u: number) => { const a = x + u - 0.8 * velocity; return [x + dt * velocity + 0.5 * dt * dt * a, velocity + dt * a]; };
  for (let i = 0; i <= 600; i++) {
    const t = i * dt;
    if (i === 100) v += 0.04;
    integral = Math.max(-0.05, Math.min(0.05, integral + z * dt));
    let command = 0;
    if (strategy === "pid") command = Math.max(-0.25, Math.min(0.25, -8 * z - 4 * v - integral));
    if (strategy === "mpc") {
      let bestCost = Infinity;
      for (let k = -10; k <= 10; k++) {
        const u = k * 0.025; let x = z, velocity = v, cost = 0;
        for (let j = 0; j < 25; j++) { const next = advance(x, velocity, u); x = next[0] ?? x; velocity = next[1] ?? velocity; cost += 100 * x * x + 5 * velocity * velocity + 0.01 * u * u + (Math.abs(x) >= 0.1 ? 1000 : 0); }
        if (cost < bestCost) { bestCost = cost; command = u; }
      }
    }
    disrupted ||= Math.abs(z) >= 0.1;
    trace.push({ t, z, velocity: v, command: disrupted ? 0 : command, observed: Math.abs(z) > 0.02, predicted: Math.abs(z + v * 0.5) > 0.02, disrupted });
    if (disrupted) break; // simulated interlock terminates the trial
    const next = advance(z, v, command); z = next[0] ?? z; v = next[1] ?? v;
  }
  const after = trace.filter(s => s.t >= 2);
  const recovery = after.find((s, i) => after.slice(i).length >= 50 && after.slice(i).every(x => Math.abs(x.z) < 0.01 && Math.abs(x.velocity) < 0.005));
  const last = trace.at(-1);
  return { strategy, trace, outcome: disrupted ? "Failed — simulated displacement interlock" : recovery ? "Recovered within reduced-order scenario" : last && Math.abs(last.z) < 0.02 ? "Partial recovery" : "Failed", recoveryS: recovery ? recovery.t - 2 : null,
    maxDisplacementM: Math.max(...trace.map(s => Math.abs(s.z))), commandLimit: 0.25 };
}

export function pareto<T extends { metrics: Metrics }>(experiments: T[]) {
  const feasible = experiments.filter(e => e.metrics.penalty === 0);
  return feasible.filter(a => !feasible.some(b => b !== a && b.metrics.Pfus >= a.metrics.Pfus && b.metrics.Q >= a.metrics.Q && b.metrics.cost <= a.metrics.cost && (b.metrics.Pfus > a.metrics.Pfus || b.metrics.Q > a.metrics.Q || b.metrics.cost < a.metrics.cost)));
}

export function auditDesign(d: Design, m: Metrics, tech: Tech) {
  const trace = replay(d), verification = verify(d), assessment = engineering(d, m, tech);
  const controls = (["none", "pid", "mpc"] as const).map(controlTrial);
  const permitted = controls.filter(c => c.strategy !== "none" && c.recoveryS !== null);
  const selected = [...permitted].sort((a, b) => a.maxDisplacementM - b.maxDisplacementM)[0]?.strategy ?? null;
  return { auditVersion: AUDIT_VERSION, modelVersion: MODEL_VERSION, initial: labParams(d), design: d, trace: trace.filter((_, i) => i % 10 === 0), verification, engineering: assessment, controls: controls.map(c => ({ ...c, trace: c.trace.filter((_, i) => i % 5 === 0) })), selected,
    classification: { physics: verification.passed ? "Numerically verified (0-D only)" : "Implemented — numerical checks failed", fusion: "Simulated", engineering: "Conceptual assessment", plant: "Plasma performance calculated", benchmark: "Not benchmark compared" },
    unmodeled: ["Separate ion/electron evolution and exchange", "Radial density/current/temperature profiles and transport", "Grad-Shafranov equilibrium and MHD, NTM, sawteeth and ELMs", "Impurities, synchrotron and alpha orbit losses", "Fuel injection, particle transport and real actuator response", "Reinforcement learning and diagnostic sensor fusion"],
    uncertainty: "Timestep/solver sensitivity reported; physical/measurement uncertainty is unknown, not zero.", references: REFERENCES, benchmarks: BENCHMARKS };
}
export type ScientificAudit = ReturnType<typeof auditDesign>;

export function scientificReport(id: string, audit: ScientificAudit, generatedAt: string) {
  const last = audit.trace.at(-1), e = audit.engineering, v = audit.verification;
  if (!last) throw new Error("Missing final sample");
  return [
    `# Scientific reactor report ${id}`, `Generated: ${generatedAt}; experiment: ${id}; software audit ${AUDIT_VERSION}; physics model ${MODEL_VERSION}.`,
    "## A — Executive reactor summary", `Configuration: ${JSON.stringify(audit.design)}. Units: R m, A dimensionless, κ dimensionless, B T, Ip MA, n20 10²⁰ m⁻³, Pheat MW.`,
    `Initial T=5 keV; duration=40 s; RK4 dt=0.05 s. T=${last.TkeV} keV, Q=${last.Q}, confinement=${last.tauE} s.`,
    `Statuses: ${JSON.stringify(audit.classification)}. Stability of the actual tokamak design: NOT EVALUATED.`,
    "## B — Plasma physics verification", `Independent dimensional fusion reconstruction=${v.independentFusionMW} MW; relative error=${v.fusionRelativeError}.`,
    `RK4 step-halving relative temperature error=${v.timestepRelativeError}; midpoint solver discrepancy=${v.solverRelativeError}; conservation error=${v.conservationErrorMJ} MJ; tests ${v.passed ? "passed" : "failed"}; temperature clamping=${v.clamped}.`,
    `dW/dt = Pheat + Pfus/5 − Pbrem − W/τE; W=3 n kT V. IPB98 units: Ip MA, B T, P MW, n 10¹⁹ m⁻³, R m, τE s; mean ion mass 2.5 amu. Pure equal D/T, Te=Ti, Maxwellian, uniform density, assumed triangularity 0.33. Reactivity fit valid 0.2–100 keV. IPB98 H-mode validity for candidate designs is not independently established.`,
    audit.uncertainty,
    "## C — Simulated vertical control benchmark", "Separate synthetic reduced-order scenario, NOT the optimized design's equilibrium: z''=z+u−0.8z', z m, t s, u m/s². dt 0.02 s, initial z=0.005 m, v=0 m/s; at 2 s add 0.04 m/s. Ideal sensors; command bound ±0.25 m/s²; displacement interlock 0.1 m. Predicted alert: |z+0.5v|>0.02 m; observed alert: |z|>0.02 m. Recovery requires |z|<0.01 m and |v|<0.005 m/s continuously for at least 1 s through trial end.",
    "PID: Kp=8 s⁻², Kd=4 s⁻¹, Ki=1 s⁻³, integral clipped ±0.05 m·s. MPC: 21 bounded commands, 0.5 s constant-command horizon, cost Σ(100z²+5v²+0.01u²+1000 per predicted interlock).",
    ...audit.controls.map(c => `${c.strategy}: ${c.outcome}; peak displacement ${c.maxDisplacementM} m; recovery ${c.recoveryS === null ? "not achieved" : `${c.recoveryS} s`}.`), `Selected measured-recovery strategy: ${audit.selected ?? "none"}; no real actuation. No training or RL claim.`,
    "## D — Experimental benchmark", ...BENCHMARKS.map(b => `${b.facility} ${b.campaign}: ${b.energyMJ} MJ, reported duration ${b.durationS} s. ${b.source}. Shot, diagnostic, timestamp, calibration and uncertainty: NOT AVAILABLE. ${b.quality} ${b.missing}`),
    "No matched input dataset: predicted comparison, residuals and goodness-of-fit NOT EVALUATED. Reference-only records are excluded from training and validation; no calibrated or out-of-sample validation claim.",
    "## E — Engineering feasibility", `Coil: ${e.coilScreen}. Magnetic pressure=${e.magneticPressureMPa} MPa (not structural stress). Uniform neutron wall-load estimate=${e.neutronWallLoadMWm2} MW/m². Fuel burn=${e.fuelBurnMgS} mg/s. ${e.assumptions}`,
    ...e.missing.map(x => `NOT EVALUATED: ${x}.`),
    "## F — Fusion and energy balance", `Fusion=${last.Pfus} MW; alpha=${last.Palpha} MW; neutron=${e.neutronPowerMW} MW; heating=${audit.design.Pheat} MW; bremsstrahlung=${last.Pbrem} MW; transport=${last.Ploss} MW; stored energy=${3 * audit.initial.n20 * 1e20 * KEV_J * last.TkeV * audit.initial.volume / 1e6} MJ; integrated fusion=${v.fusionMJ} MJ.`,
    "Auxiliary electricity, useful recovered thermal power, gross electricity and net plant electricity: NOT EVALUATED. Plasma Q is not wall-plug gain.",
    "## References", ...REFERENCES.map(r => `${r.title}: ${r.url}. ${r.use}`),
    "## Limitations and conclusion", ...audit.unmodeled.map(x => `NOT IMPLEMENTED: ${x}.`),
    "This is reproducible numerical screening, not a validated reactor engineering code. Next physics status requires matched independent experimental diagnostics with uncertainties and documented operating range; engineering promotion requires complete component specifications and independent review.",
  ].join("\n\n");
}
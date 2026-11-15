// @ts-nocheck -- dense numeric index math; behaviour covered by discovery.test.ts
// Deterministic discovery pipeline: observation -> hypothesis -> controlled (counterfactual) test ->
// uncertainty -> independent reproduction -> adversarial challenge -> evaluation. Pure math, no AI calls.
import { VARS, evaluate, type Design, type Tech, type Var } from "./model";
import type { Experiment } from "./engine";
import { rng } from "./engine";

export const DISCOVERY_VERSION = "1.0.0";
export type Evidence = "OBSERVATION" | "CORRELATION" | "CANDIDATE HYPOTHESIS" | "SIMULATION RESULT" | "INDEPENDENTLY VERIFIED" | "EXPERIMENTALLY VALIDATED" | "REFUTED" | "INCONCLUSIVE";
export const DISCOVERY_AGENTS = ["Discovery Agent", "Mathematics Agent", "Simulation Agent", "Reproduction Agent", "Adversarial Agent", "Meta-Model Agent", "Evaluation Agent"] as const;

export interface LedgerEntry {
  key: string; kind: "equation" | "anomaly" | "causal" | "model-limit"; statement: string; status: Evidence;
  domain: string; variables: string[]; links: string[];
  evidence: { method: string; agent: string; result: string; passed: boolean | null }[];
  uncertainty: string; assumptions: string; units: string; conditions: string;
}

/** Ordinary least squares via normal equations + Gaussian elimination with partial pivoting. */
export function olsGauss(X: number[][], y: number[]) {
  const k = X[0].length; const A = Array.from({ length: k }, () => new Array(k + 1).fill(0));
  for (let r = 0; r < X.length; r++) for (let i = 0; i < k; i++) { A[i][k] += X[r][i] * y[r]; for (let j = 0; j < k; j++) A[i][j] += X[r][i] * X[r][j]; }
  for (let i = 0; i < k; i++) A[i][i] += 1e-9;
  for (let c = 0; c < k; c++) {
    let p = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map((row, i) => row[k] / row[i]);
}
/** Independent solver: cyclic coordinate descent (different algorithm, same objective). */
export function olsCoordinate(X: number[][], y: number[], sweeps = 400) {
  const k = X[0].length; const b = new Array(k).fill(0); const res = [...y];
  const norms = Array.from({ length: k }, (_, j) => X.reduce((s, r) => s + r[j] * r[j], 0) || 1);
  for (let s = 0; s < sweeps; s++) for (let j = 0; j < k; j++) {
    let g = 0; for (let r = 0; r < X.length; r++) g += X[r][j] * res[r];
    const d = g / norms[j]; b[j] += d; for (let r = 0; r < X.length; r++) res[r] -= d * X[r][j];
  }
  return b;
}
export function r2(X: number[][], y: number[], b: number[]) {
  const mean = y.reduce((a, c) => a + c, 0) / y.length; let ss = 0, st = 0;
  X.forEach((row, i) => { const p = row.reduce((s, x, j) => s + x * b[j], 0); ss += (y[i] - p) ** 2; st += (y[i] - mean) ** 2; });
  return st > 0 ? 1 - ss / st : 0;
}

const TARGETS = [
  { key: "Pfus", label: "fusion power", units: "MW" },
  { key: "TkeV", label: "plasma temperature", units: "keV" },
  { key: "Q", label: "plasma gain Q", units: "dimensionless" },
] as const;

export function runDiscovery(cycle: number, experiments: Experiment[], best: { design: Design } | null, tech: Tech, seed: number) {
  const data = experiments.filter((e) => e.metrics.converged && VARS.every((v) => e.params[v] > 0));
  const entries: LedgerEntry[] = []; const log: { agent: string; text: string }[] = [];
  if (data.length < 40) { log.push({ agent: "Discovery Agent", text: `Only ${data.length} converged experiments; discovery deferred (needs ≥40).` }); return { entries, log, sampleSize: data.length }; }
  const r = rng(seed ^ 0x9e3779b9);
  const X = data.map((e) => [1, ...VARS.map((v) => Math.log(e.params[v]))]);
  for (const t of TARGETS) {
    const y = data.map((e) => Math.log(Math.max(1e-9, e.metrics[t.key])));
    // Mathematics Agent: power-law fit by Gaussian elimination.
    const b = olsGauss(X, y); const fit = r2(X, y, b);
    // Uncertainty: deterministic bootstrap (24 resamples).
    const boots = Array.from({ length: 24 }, () => { const idx = data.map(() => Math.floor(r() * data.length)); return olsGauss(idx.map((i) => X[i]), idx.map((i) => y[i])); });
    const se = b.map((_, j) => Math.sqrt(boots.reduce((s, bb) => s + (bb[j] - b[j]) ** 2, 0) / (boots.length - 1)));
    // Reproduction Agent: different algorithm on a disjoint half; evaluate out-of-sample.
    const odd = X.map((_, i) => i).filter((i) => i % 2), even = X.map((_, i) => i).filter((i) => i % 2 === 0);
    const bRep = olsCoordinate(odd.map((i) => X[i]), odd.map((i) => y[i]));
    const holdout = r2(even.map((i) => X[i]), even.map((i) => y[i]), bRep);
    const agree = b.slice(1).every((c, j) => Math.abs(c - bRep[j + 1]) <= Math.max(0.15, 3 * se[j + 1]));
    const terms = VARS.map((v, j) => ({ v, a: b[j + 1], se: se[j + 1] })).filter((x) => Math.abs(x.a) > 2 * x.se && Math.abs(x.a) > 0.05);
    const eq = `${t.key} ≈ ${Math.exp(b[0]).toPrecision(3)} · ${terms.map((x) => `${x.v}^${x.a.toFixed(2)}`).join(" · ") || "const"}`;
    const ev: LedgerEntry["evidence"] = [
      { method: "log-linear least squares (Gaussian elimination)", agent: "Mathematics Agent", result: `R²=${fit.toFixed(3)} on n=${data.length}`, passed: fit > 0.8 },
      { method: "bootstrap, 24 resamples", agent: "Evaluation Agent", result: terms.map((x) => `${x.v}: ${x.a.toFixed(2)}±${x.se.toFixed(2)}`).join(", "), passed: null },
      { method: "coordinate-descent refit on disjoint half, holdout test", agent: "Reproduction Agent", result: `holdout R²=${holdout.toFixed(3)}; coefficients ${agree ? "agree" : "disagree"}`, passed: holdout > 0.7 && agree },
    ];
    // Adversarial Agent: counterfactual single-variable perturbations of the best design must move as predicted.
    let contradictions = 0, tested = 0;
    if (best) for (const x of terms) {
      for (const f of [0.9, 1.1]) {
        const d = { ...best.design, [x.v]: best.design[x.v as Var] * f } as Design; const m = evaluate(d, tech); const m0 = evaluate(best.design, tech);
        if (!m.converged || !m0.converged) continue; tested++;
        const observed = Math.log(Math.max(1e-9, m[t.key]) / Math.max(1e-9, m0[t.key]));
        const predicted = x.a * Math.log(f);
        if (Math.abs(predicted) > 0.01 && Math.sign(observed) !== Math.sign(predicted)) contradictions++;
      }
    }
    ev.push({ method: "counterfactual ±10% single-variable perturbations at best design", agent: "Adversarial Agent", result: `${contradictions}/${tested} sign contradictions`, passed: tested > 0 ? contradictions === 0 : null });
    const status: Evidence = fit < 0.5 ? "INCONCLUSIVE" : !ev[2].passed ? "CANDIDATE HYPOTHESIS" : contradictions > 0 ? "REFUTED" : tested === 0 ? "SIMULATION RESULT" : "INDEPENDENTLY VERIFIED";
    entries.push({ key: `eq:${t.key}:${terms.map((x) => `${x.v}${Math.sign(x.a) > 0 ? "+" : "-"}`).join("")}`, kind: "equation",
      statement: `Empirical scaling of ${t.label}: ${eq}`, status, domain: "plasma-fusion", variables: [t.key, ...terms.map((x) => x.v)],
      links: terms.map((x) => `var:${x.v}`), evidence: ev,
      uncertainty: `Bootstrap 1σ on exponents; holdout R² ${holdout.toFixed(3)}.`, assumptions: "Model v2 0-D steady state; converged runs only; power-law form assumed.",
      units: `${t.key} in ${t.units}; R m, B T, Ip MA, n20 1e20 m⁻³, Pheat MW`, conditions: `Hive-sampled region in cycle ${cycle}; extrapolation outside sampled bounds untested.` });
    // Discovery Agent: anomalies are > 3σ residuals from the fitted law.
    const res = y.map((yy, i) => yy - X[i].reduce((s, x, j) => s + x * b[j], 0));
    const sd = Math.sqrt(res.reduce((s, v) => s + v * v, 0) / res.length);
    const out = res.map((v, i) => ({ v, i })).filter((o) => Math.abs(o.v) > 3 * sd);
    if (out.length) {
      const worst = out.sort((a, c) => Math.abs(c.v) - Math.abs(a.v))[0]!; const e = data[worst.i]!;
      const lim = e.metrics.TkeV < 1 || e.metrics.TkeV > 90 ? "near temperature bounds (possible model-boundary artifact)" : e.metrics.violations.length ? `with violations: ${e.metrics.violations.join(", ")}` : "inside all limits";
      entries.push({ key: `anomaly:${t.key}:${lim.slice(0, 12)}`, kind: "anomaly", statement: `${out.length} experiments deviate >3σ from the ${t.label} scaling; largest ${(worst.v / sd).toFixed(1)}σ ${lim}.`,
        status: "OBSERVATION", domain: "plasma-fusion", variables: [t.key], links: [entries[entries.length - 1]!.key],
        evidence: [{ method: "residual z-score vs fitted law", agent: "Discovery Agent", result: `σ=${sd.toFixed(3)} (log units), outliers=${out.length}`, passed: null }],
        uncertainty: "Single-cycle residual statistics.", assumptions: "Power-law baseline.", units: "log residual", conditions: `Cycle ${cycle}` });
    }
    log.push({ agent: "Mathematics Agent", text: `${eq} (R² ${fit.toFixed(3)}) → ${status}` });
  }
  // Meta-Model Agent: flags laws that only restate programmed physics and lists missing physics.
  entries.push({ key: "model-limit:v2-0d", kind: "model-limit", statement: "Discovered scalings are emergent from the programmed 0-D model (IPB98 confinement, Bosch-Hale reactivity, bremsstrahlung). They describe this simulator, not nature, until compared to matched experimental data.",
    status: "OBSERVATION", domain: "meta-model", variables: [], links: entries.filter((e) => e.kind === "equation").map((e) => e.key),
    evidence: [{ method: "model audit", agent: "Meta-Model Agent", result: "Missing: separate Ti/Te, radial profiles, transport, Grad-Shafranov equilibrium, MHD stability, impurity radiation, alpha slowing-down, fuel balance.", passed: null }],
    uncertainty: "n/a", assumptions: "Model v2", units: "n/a", conditions: "All cycles" });
  return { entries, log, sampleSize: data.length };
}

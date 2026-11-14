// The hive: colonies of workers, analysts and managers that run real model experiments each cycle.
import { VARS, bounds, evaluate, BASE_TECH, HTS_TECH, LABELS, type Design, type Metrics, type Tech, type Var } from "./model";
import { coordinateSpecialists, collaborationReport, reviewCandidate, type CandidateReview, type Collaboration } from "./specialists";

export type Role = "worker" | "scout" | "analyst" | "manager";
export interface Bot {
  id: string; name: string; role: Role; colony: number; strategy: string;
  pos: number[]; vel: number[]; best_pos: number[]; best_score: number;
  experiments: number; stagnation: number; generation: number; parent_id: string | null; active: boolean;
}
export interface HiveFactors {
  sigma: number[];                 // adaptive mutation scale per variable (normalized units)
  colonyBias: Record<string, number[]>; // analyst gradients per colony
  colonyBest: Record<string, { score: number; pos: number[]; stagnation: number }>;
  sensitivity: number[];           // learned correlation of each variable with score
  hts: boolean;                    // unlocked technology
  coilLimitHits: number;
}
export interface Experiment { bot_id: string; bot_name: string; colony: number; params: Design; metrics: Metrics; score: number; review?: CandidateReview }
export interface Message { from_name: string; from_role: string; colony: number | null; kind: string; content: string }
export interface Discovery { cycle: number; text: string; kind?: string; evidence?: string; method?: string; limitations?: string }

export const COLONIES = 10;
export const MAX_BOTS = 10000; // safety ceiling so one minute's run always finishes
export const DIM = VARS.length;

// Seeded RNG for reproducible cycles.
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e9) / 1e9; };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function techOf(f: HiveFactors): Tech { return f.hts ? HTS_TECH : BASE_TECH; }
export function decode(p: number[], tech: Tech): Design {
  const b = bounds(tech); const d = {} as Design;
  VARS.forEach((v, i) => { const [lo, hi] = b[v]; d[v] = lo + clamp01(p[i] ?? 0.5) * (hi - lo); });
  return d;
}

export function defaultFactors(): HiveFactors {
  return { sigma: VARS.map(() => 0.08), colonyBias: {}, colonyBest: {}, sensitivity: VARS.map(() => 0), hts: false, coilLimitHits: 0 };
}

let counter = 0;
export function makeBot(role: Role, colony: number, r: () => number, gen = 0, parent: Bot | null = null): Omit<Bot, "id"> & { id?: string } {
  const pos = parent ? parent.best_pos.map((x) => clamp01(x + gauss(r) * 0.15)) : VARS.map(() => r());
  counter++;
  const prefix = { worker: "W", scout: "S", analyst: "A", manager: "M" }[role];
  return {
    name: `${prefix}-${colony}-${Date.now().toString(36).slice(-4)}${counter.toString(36)}`, role, colony,
    strategy: role === "scout" ? "explore" : role === "worker" ? "swarm" : role,
    pos, vel: VARS.map(() => 0), best_pos: pos, best_score: -1e9, experiments: 0, stagnation: 0, generation: gen,
    parent_id: parent?.id ?? null, active: true,
  };
}

/** Initial population: 10 colonies × (70 workers, 10 scouts, 15 analysts, 5 managers) = 1000 bots. */
export function seedPopulation(seed: number) {
  const r = rng(seed); const out: ReturnType<typeof makeBot>[] = [];
  for (let c = 0; c < COLONIES; c++) {
    for (let i = 0; i < 70; i++) out.push(makeBot("worker", c, r));
    for (let i = 0; i < 10; i++) out.push(makeBot("scout", c, r));
    for (let i = 0; i < 15; i++) out.push(makeBot("analyst", c, r));
    for (let i = 0; i < 5; i++) out.push(makeBot("manager", c, r));
  }
  return out;
}

function pearson(xs: number[], ys: number[]) {
  const n = xs.length; if (n < 3) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = (xs[i] ?? 0) - mx, dy = (ys[i] ?? 0) - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

export interface CycleResult {
  collaboration: Collaboration;
  bots: Bot[]; spawned: ReturnType<typeof makeBot>[]; retired: string[];
  experiments: Experiment[]; messages: Message[]; discoveries: Discovery[];
  factors: HiveFactors; globalBest: { score: number; pos: number[]; design: Design; metrics: Metrics } | null;
  stats: { experiments: number; feasible: number; improvedBots: number; byRole: Record<string, number>; meanScore: number; bestCycleScore: number };
}

export function runCycle(cycle: number, bots: Bot[], factors: HiveFactors, prevBest: { score: number; pos: number[] } | null, seed: number): CycleResult {
  const r = rng(seed);
  const f: HiveFactors = JSON.parse(JSON.stringify(factors));
  const tech = techOf(f);
  const exps: Experiment[] = [];
  const msgs: Message[] = [];
  const discoveries: Discovery[] = [];
  const previous = prevBest ? evaluate(decode(prevBest.pos, tech), tech) : null;
  let gBest = prevBest && previous ? { score: previous.score, pos: [...prevBest.pos] } : { score: -1e9, pos: VARS.map(() => 0.5) };
  // Re-evaluate cached scores under the current physics and technology assumptions.
  for (const bot of bots) bot.best_score = evaluate(decode(bot.best_pos, tech), tech).score;
  for (const col of Object.values(f.colonyBest)) col.score = evaluate(decode(col.pos, tech), tech).score;
  const run = (bot: Bot, pos: number[]) => {
    const design = decode(pos, tech); const m = evaluate(design, tech);
    bot.experiments++;
    exps.push({ bot_id: bot.id, bot_name: bot.name, colony: bot.colony, params: design, metrics: m, score: m.score, review: reviewCandidate(design, m, tech) });
    return m.score;
  };
  const cb = (c: number) => (f.colonyBest[c] ??= { score: -1e9, pos: VARS.map(() => 0.5), stagnation: 0 });
  let improvedBots = 0;

  // 1) Workers & scouts: particle-swarm moves guided by personal, colony, global best and analyst gradients.
  for (const bot of bots) {
    if (bot.role !== "worker" && bot.role !== "scout") continue;
    const col = cb(bot.colony); const bias = f.colonyBias[bot.colony] ?? VARS.map(() => 0);
    let pos: number[];
    if (bot.role === "scout" && (bot.stagnation > 3 || r() < 0.25)) {
      pos = VARS.map(() => r()); bot.vel = VARS.map(() => 0);
    } else {
      bot.vel = bot.vel.map((v, i) => {
        const nv = 0.6 * v + 1.4 * r() * ((bot.best_pos[i] ?? 0) - (bot.pos[i] ?? 0)) + 1.2 * r() * ((col.pos[i] ?? 0) - (bot.pos[i] ?? 0))
          + 0.6 * r() * ((gBest.pos[i] ?? 0) - (bot.pos[i] ?? 0)) + 0.5 * (bias[i] ?? 0) * (f.sigma[i] ?? 0) + gauss(r) * (f.sigma[i] ?? 0) * 0.5;
        return Math.max(-0.25, Math.min(0.25, nv));
      });
      pos = bot.pos.map((x, i) => clamp01(x + (bot.vel[i] ?? 0)));
    }
    bot.pos = pos;
    const s = run(bot, pos);
    if (s > bot.best_score) { bot.best_score = s; bot.best_pos = pos; bot.stagnation = 0; improvedBots++; } else bot.stagnation++;
    if (s > col.score) { col.score = s; col.pos = pos; col.stagnation = -1; }
  }

  // 2) Analysts: finite-difference gradient probes around their colony's best (2 experiments each).
  const grads: Record<number, number[]> = {};
  bots.filter((b) => b.role === "analyst").forEach((bot, k) => {
    const col = cb(bot.colony); const i = k % DIM; const h = Math.max((f.sigma[i] ?? 0) * 0.5, 0.01);
    const up = [...col.pos]; up[i] = clamp01((up[i] ?? 0) + h);
    const dn = [...col.pos]; dn[i] = clamp01((dn[i] ?? 0) - h);
    const sUp = run(bot, up), sDown = run(bot, dn);
    const g = (sUp - sDown) / Math.max((up[i] ?? 0) - (dn[i] ?? 0), 1e-9);
    (grads[bot.colony] ??= VARS.map(() => 0))[i] = g;
    if (sDown > col.score) { col.score = sDown; col.pos = dn; col.stagnation = -1; }
    if (sUp > col.score) { col.score = sUp; col.pos = up; col.stagnation = -1; }
  });
  for (const [c, g] of Object.entries(grads)) {
    const norm = Math.hypot(...g) || 1;
    f.colonyBias[c] = g.map((x) => x / norm);
    const top = g.map((x, i) => [Math.abs(x), i, x] as const).sort((a, b) => b[0] - a[0])[0];
    if (!top) continue;
    msgs.push({ from_name: `Analysts-${c}`, from_role: "analyst", colony: Number(c), kind: "gradient",
      content: `${top[2] > 0 ? "Increase" : "Decrease"} ${LABELS[VARS[top[1]] ?? "R"]} — strongest local gradient (${top[2].toFixed(2)} score per unit).` });
  }

  // 3) Managers: line search along the analyst gradient, then decide on spawning / retiring bots.
  const spawned: ReturnType<typeof makeBot>[] = []; const retired: string[] = [];
  const active = bots.length;
  for (let c = 0; c < COLONIES; c++) {
    const managers = bots.filter((b) => b.role === "manager" && b.colony === c);
    const col = cb(c); const dir = f.colonyBias[c];
    if (dir) managers.forEach((m, j) => {
      const step = 0.02 * 2 ** j;
      const p = col.pos.map((x, i) => clamp01(x + step * (dir[i] ?? 0)));
      const s = run(m, p);
      if (s > col.score) { col.score = s; col.pos = p; col.stagnation = -1; }
    });
    col.stagnation++;
    const lead = managers[0];
    if (!lead) continue;
    const colBots = bots.filter((b) => b.colony === c && (b.role === "worker" || b.role === "scout"));
    if (col.stagnation >= 5 && active + spawned.length + 10 <= MAX_BOTS) {
      for (let i = 0; i < 10; i++) spawned.push(makeBot("scout", c, r, lead.generation + 1));
      msgs.push({ from_name: lead.name, from_role: "manager", colony: c, kind: "spawn", content: `Colony ${c} stalled ${col.stagnation} cycles — hired 10 scouts to explore new regions.` });
      col.stagnation = 0;
    } else if (col.stagnation < 0 + 1 && active + spawned.length + 5 <= MAX_BOTS && r() < 0.3) {
      if (!colBots[0]) continue;
      const best = colBots.reduce((a, b) => (b.best_score > a.best_score ? b : a), colBots[0]);
      for (let i = 0; i < 5; i++) spawned.push(makeBot("worker", c, r, best.generation + 1, best));
      msgs.push({ from_name: lead.name, from_role: "manager", colony: c, kind: "clone", content: `Colony ${c} improved to ${col.score.toFixed(2)} — cloned 5 workers from top bot ${best.name}.` });
    }
    if (colBots.length > 120) {
      const worst = [...colBots].sort((a, b) => a.best_score - b.best_score).slice(0, 10);
      worst.forEach((b) => { b.active = false; retired.push(b.id); });
      msgs.push({ from_name: lead.name, from_role: "manager", colony: c, kind: "retire", content: `Retired 10 lowest-performing bots to keep colony ${c} efficient.` });
    }
  }

  // 4) Hive-level learning: sensitivity, adaptive mutation (1/5th success rule), technology unlocks.
  const scores = exps.map((e) => e.score);
  VARS.forEach((v, i) => {
    const xs = exps.map((e) => e.params[v]);
    const c = pearson(xs, scores);
    const prev = (f.sensitivity[i] ?? 0);
    f.sensitivity[i] = 0.7 * prev + 0.3 * c;
    if (Math.abs((f.sensitivity[i] ?? 0)) > 0.35 && Math.abs(prev) <= 0.35)
      discoveries.push({ cycle, kind: "correlation", text: `${LABELS[v]} crossed the sensitivity threshold.`,
        evidence: `Smoothed Pearson r=${(f.sensitivity[i] ?? 0).toFixed(3)}; raw r=${c.toFixed(3)} across ${exps.length} evaluated designs.`,
        method: "Pearson correlation of parameter against penalized design score; 0.7 previous + 0.3 current.",
        limitations: "Association is not causation. Constraint penalties and coupled parameters influence this statistic." });
  });
  const successRate = improvedBots / Math.max(1, bots.filter((b) => b.role === "worker" || b.role === "scout").length);
  f.sigma = f.sigma.map((s) => Math.min(0.3, Math.max(0.005, s * (successRate > 0.2 ? 1.1 : 0.92))));

  const feasible = exps.filter((e) => e.metrics.penalty === 0);
  const topFeasible = [...feasible].sort((a, b) => b.score - a.score).slice(0, 50);
  const coilBound = topFeasible.filter((e) => e.metrics.coilB > techOf(f).coilLimitT * 0.95).length;
  if (!f.hts) {
    f.coilLimitHits = coilBound > topFeasible.length * 0.3 ? f.coilLimitHits + 1 : 0;
    if (f.coilLimitHits >= 3) {
      f.hts = true;
      // Coordinates change when the field bound changes: preserve physical designs.
      const remap = (pos: number[]) => { const d = decode(pos, tech); return VARS.map(v => { const [lo, hi] = bounds(HTS_TECH)[v]; return clamp01((d[v] - lo) / (hi - lo)); }); };
      for (const bot of bots) { bot.pos = remap(bot.pos); bot.best_pos = remap(bot.best_pos); bot.vel = VARS.map(() => 0); }
      for (const col of Object.values(f.colonyBest)) col.pos = remap(col.pos);
      discoveries.push({ cycle, kind: "technology-scenario", text: "Next cycle will explore the REBCO magnet scenario.",
        evidence: `${coilBound}/${topFeasible.length} leading feasible designs lie above 95% of the 13 T coil limit for three consecutive cycles.`,
        method: "Compare a predefined 20 T REBCO coil limit with the 13 T baseline.", limitations: "This is an assumed technology scenario, not an invented material or validated engineering upgrade." });
      msgs.push({ from_name: "Hive", from_role: "manager", colony: null, kind: "tech", content: "Technology upgrade: HTS magnets unlocked for all colonies." });
    }
  }

  let best = gBest.score > -1e9 ? { ...gBest, design: decode(gBest.pos, tech), metrics: evaluate(decode(gBest.pos, tech), tech) } : null;
  for (const e of exps) if (e.score > (best?.score ?? -1e9)) {
    const bot = bots.find((b) => b.id === e.bot_id);
    const pos = VARS.map((v) => { const [lo, hi] = bounds(tech)[v]; return (e.params[v] - lo) / (hi - lo); });
    best = { score: e.score, pos, design: e.params, metrics: e.metrics };
    if (prevBest && e.score > prevBest.score + 0.01) msgs.push({ from_name: bot?.name ?? "?", from_role: bot?.role ?? "worker", colony: e.colony, kind: "record", content: `New hive record: score ${e.score.toFixed(2)}, Q=${e.metrics.Q.toFixed(1)}, cost ${e.metrics.cost.toFixed(2)}× ITER.` });
    gBest = { score: e.score, pos };
  }
  if (best && (!previous || best.score > previous.score + 0.01)) discoveries.push({
    cycle, kind: "design-record", text: "New best design in the current model.",
    evidence: `Score ${best.score.toFixed(4)}${previous ? ` versus ${previous.score.toFixed(4)}` : " (first baseline)"}; Q=${best.metrics.Q.toFixed(3)}, fusion=${best.metrics.Pfus.toFixed(2)} MW; power-balance residual=${(best.metrics.residual * 100).toFixed(3)}%; violations: ${best.metrics.violations.join(", ") || "none"}. Parameters: ${JSON.stringify(best.design)}.`,
    method: "Particle-swarm search, paired finite-difference probes and manager line searches; 40 s RK4 integration.",
    limitations: "0-D equal-temperature D-T model. No impurity transport, disruptions, exhaust, fuel depletion, blanket or electrical power model. High gain does not prove ignition." });
  if (f.hts !== factors.hts && best) best.pos = VARS.map(v => { const [lo, hi] = bounds(techOf(f))[v]; return (best.design[v] - lo) / (hi - lo); });
  const byRole: Record<string, number> = {};
  for (const b of bots) byRole[b.role] = (byRole[b.role] ?? 0) + 1;
  const collaboration = coordinateSpecialists(cycle, exps, best, f, tech);
  // A technology switch invalidates old-bound directions; probe again under new bounds next cycle.
  if (f.hts !== factors.hts) {
    f.colonyBias = {};
    collaboration.nextBias = VARS.map(() => 0);
    collaboration.decision = "Magnet scenario changed; discard prior-bound directions and re-probe next cycle.";
  }
  for (const finding of collaboration.findings) msgs.push({ from_name: finding.specialist, from_role: "specialist", colony: null, kind: "joint-review", content: `${finding.status}: ${finding.evidence} Limits: ${finding.limitations}` });
  msgs.push({ from_name: "Research Director", from_role: "manager", colony: null, kind: "decision", content: collaboration.decision });

  return {
    collaboration, bots, spawned, retired, experiments: exps, messages: msgs, discoveries, factors: f, globalBest: best,
    stats: { experiments: exps.length, feasible: feasible.length, improvedBots, byRole, meanScore: scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length), bestCycleScore: Math.max(...scores) },
  };
}

export function buildReport(cycle: number, res: CycleResult, prevBestScore: number | null) {
  const b = res.globalBest; const s = res.stats;
  const lines = [
    `Cycle ${cycle}: ${s.experiments} experiments by ${Object.values(s.byRole).reduce((a, c) => a + c, 0)} bots; ${s.feasible} designs satisfied every physics limit.`,
    b ? `Best design so far: R=${b.design.R.toFixed(2)} m, A=${b.design.A.toFixed(2)}, κ=${b.design.kappa.toFixed(2)}, B=${b.design.B.toFixed(2)} T, Ip=${b.design.Ip.toFixed(1)} MA, n=${b.design.n20.toFixed(2)}×10²⁰ m⁻³, heating ${b.design.Pheat.toFixed(0)} MW.` : "",
    b ? `It reaches T=${b.metrics.TkeV.toFixed(1)} keV, τE=${b.metrics.tauE.toFixed(2)} s, ${b.metrics.Pfus.toFixed(0)} MW fusion, Q=${b.metrics.Q.toFixed(1)}${b.metrics.ignited ? " (ignited)" : ""}, at ${b.metrics.cost.toFixed(2)}× ITER-like cost. Limits: βN ${b.metrics.betaN.toFixed(2)}/2.8, Greenwald ${(b.metrics.greenwald * 100).toFixed(0)}%, q95 ${b.metrics.q95.toFixed(2)}, coil ${b.metrics.coilB.toFixed(1)} T.` : "",
    prevBestScore != null && b ? (b.score > prevBestScore + 1e-6 ? `Improvement: +${(b.score - prevBestScore).toFixed(3)} score this cycle.` : "No new record this cycle.") : "",
    `${s.improvedBots} bots beat their personal best. Mean score ${s.meanScore.toFixed(2)}, cycle best ${s.bestCycleScore.toFixed(2)}.`,
    res.spawned.length ? `Managers hired ${res.spawned.length} new bots${res.retired.length ? ` and retired ${res.retired.length}` : ""}.` : res.retired.length ? `Managers retired ${res.retired.length} bots.` : "",
    `Search steps next cycle: ${VARS.map((v, i) => `${v}=${(res.factors.sigma[i] ?? 0).toFixed(4)}`).join(", ")} (normalized units, adapted by personal-best success rate).`,
    ...res.discoveries.map((d) => `\nDiscovery: ${d.text}\nEvidence: ${d.evidence ?? "Legacy record"}\nMethod: ${d.method ?? "Legacy record"}\nLimits: ${d.limitations ?? "Educational model only"}`),
    collaborationReport(res.collaboration),
    "Model v2: Bosch-Hale reactivity; IPB98(y,2) confinement; bremsstrahlung with electron temperature in eV; convergence requires <1% power imbalance within 40 s. Equal ion/electron temperature, pure D-T. Not engineering validation; no proof of ignition or net electrical gain.",
  ].filter(Boolean);
  return { title: b ? `Cycle ${cycle} — best Q ${b.metrics.Q.toFixed(1)}, score ${b.score.toFixed(2)}` : `Cycle ${cycle}`, body: lines.join("\n") };
}

/** Deterministic specialist collaboration. No language-model calls or real actuation. */
import { E_FUS_J, KEV_J, dtReactivity } from "../physics";
import { evaluate, MODEL_VERSION, VARS, bounds, type Design, type Metrics, type Tech } from "./model";
import type { Experiment, HiveFactors } from "./engine";

export const SPECIALISTS = ["Plasma AI", "Fusion AI", "Magnetic AI", "Physics AI", "Experiment AI", "Research AI"] as const;
export type Specialist = (typeof SPECIALISTS)[number];
export function reviewCandidate(d: Design, m: Metrics, tech: Tech) {
  const reconstructed = (d.n20 * 1e20) ** 2 / 4 * dtReactivity(m.TkeV) * E_FUS_J * m.volume / 1e6;
  return {
    plasma: m.converged && m.greenwald <= 1 && m.betaN <= 2.8,
    fusion: Number.isFinite(m.Q) && Math.abs(m.Palpha - m.Pfus / 5) <= Math.max(1e-9, m.Pfus * 1e-12),
    magnetic: m.q95 >= 2.5 && m.coilB <= tech.coilLimitT,
    physics: Object.values(d).every(Number.isFinite) && [m.score, m.TkeV, m.Pfus, m.residual].every(Number.isFinite) && Math.abs(reconstructed - m.Pfus) <= Math.max(1e-9, m.Pfus * 1e-12),
    experiment: m.modelVersion === MODEL_VERSION,
    research: "simulation-only" as const,
  };
}
export type CandidateReview = ReturnType<typeof reviewCandidate>;
export interface Finding { specialist: Specialist; status: "screened" | "challenged" | "limited"; evidence: string; respondsTo: Specialist[]; limitations: string }
export interface Probe { variable: string; direction: "lower" | "upper"; design: Design; metrics: Metrics; review: CandidateReview }
export interface Collaboration {
  version: number; cycle: number; modelVersion: number; candidatesReviewed: number;
  findings: Finding[]; probes: Probe[]; nextBias: number[]; decision: string; acceptedDirections: string[];
}

/** Every candidate receives all six checks; controlled probes steer the next cycle only. */
export function coordinateSpecialists(cycle: number, experiments: Experiment[], best: { design: Design; metrics: Metrics } | null, factors: HiveFactors, tech: Tech): Collaboration {
  const screened = experiments.filter(e => {
    const r = e.review ?? reviewCandidate(e.params, e.metrics, tech);
    return r.plasma && r.fusion && r.magnetic && r.physics && r.experiment;
  });
  const probes: Probe[] = [], gradients = VARS.map(() => 0), acceptedDirections: string[] = [];
  if (best) VARS.forEach((variable, i) => {
    const [lo, hi] = bounds(tech)[variable], h = Math.max(0.005, (factors.sigma[i] ?? 0.08) / 2) * (hi - lo);
    const pair = (["lower", "upper"] as const).map(direction => {
      const design = { ...best.design, [variable]: Math.max(lo, Math.min(hi, best.design[variable] + (direction === "upper" ? h : -h))) };
      const metrics = evaluate(design, tech), review = reviewCandidate(design, metrics, tech);
      const probe = { variable, direction, design, metrics, review }; probes.push(probe); return probe;
    });
    const lower = pair[0], upper = pair[1];
    if (!lower || !upper) return;
    const approved = (p: Probe) => p.review.plasma && p.review.fusion && p.review.magnetic && p.review.physics && p.review.experiment;
    const separation = (upper.design[variable] - lower.design[variable]) / (hi - lo);
    if (approved(lower) && approved(upper) && separation > 0) {
      gradients[i] = (upper.metrics.score - lower.metrics.score) / separation;
      if (Math.abs(gradients[i] ?? 0) > 1e-9) acceptedDirections.push(`${variable}: ${gradients[i] > 0 ? "increase" : "decrease"}`);
    }
  });
  const norm = Math.hypot(...gradients);
  const nextBias = gradients.map(g => norm > 0 ? g / norm : 0);
  // A zero vector explicitly removes unsupported analyst guidance. Exploration remains active.
  for (let colony = 0; colony < 10; colony++) factors.colonyBias[colony] = [...nextBias];
  const m = best?.metrics, d = best?.design;
  const failedPhysics = experiments.filter(e => !(e.review ?? reviewCandidate(e.params, e.metrics, tech)).physics).length;
  const sharedLimits = "0-D simulation screening only; no experimental validation, operational safety approval or real reactor control.";
  const findings: Finding[] = [
    { specialist: "Plasma AI", status: m?.converged ? "screened" : "challenged", evidence: `Best T=${m?.TkeV ?? "missing"} keV; residual=${m?.residual ?? "missing"}; Greenwald=${m?.greenwald ?? "missing"}; betaN=${m?.betaN ?? "missing"}.`, respondsTo: ["Physics AI", "Magnetic AI"], limitations: "No spatial transport or separate electron/ion temperatures." },
    { specialist: "Fusion AI", status: "limited", evidence: `Fusion=${m?.Pfus ?? "missing"} MW; alpha=${m?.Palpha ?? "missing"} MW; external heat=${d?.Pheat ?? "missing"} MW; Q=${m?.Q ?? "missing"}.`, respondsTo: ["Plasma AI", "Physics AI"], limitations: "Retained heating is not ignition; no plant electricity calculation." },
    { specialist: "Magnetic AI", status: m && m.q95 >= 2.5 && m.coilB <= tech.coilLimitT ? "screened" : "challenged", evidence: `q95=${m?.q95 ?? "missing"} versus 2.5; coil=${m?.coilB ?? "missing"} T versus ${tech.coilLimitT} T.`, respondsTo: ["Plasma AI", "Experiment AI"], limitations: "Scalar limits do not solve equilibrium, MHD or coil stress." },
    { specialist: "Physics AI", status: failedPhysics ? "challenged" : "screened", evidence: `${failedPhysics}/${experiments.length} candidates failed finite-value or independent fusion reconstruction checks. Best stored energy=${m && d ? 3 * d.n20 * 1e20 * m.TkeV * KEV_J * m.volume / 1e6 : "missing"} MJ.`, respondsTo: ["Fusion AI", "Research AI"], limitations: "Constitutive laws are shared; reconstruction is a dimensional check, not an independent physical benchmark." },
    { specialist: "Experiment AI", status: "screened", evidence: `${probes.length} controlled single-variable probes; ${acceptedDirections.length} supported directions. ${screened.length}/${experiments.length} original candidates passed joint screening.`, respondsTo: ["Plasma AI", "Fusion AI", "Magnetic AI", "Physics AI"], limitations: "Local deterministic probes, not global optimality or physical uncertainty estimates." },
    { specialist: "Research AI", status: "limited", evidence: `Evidence recorded for cycle ${cycle}, model ${MODEL_VERSION}; ${probes.length} reproducible probe inputs and outputs retained. Directions accepted only when both paired probes pass joint screening.`, respondsTo: ["Plasma AI", "Fusion AI", "Magnetic AI", "Physics AI", "Experiment AI"], limitations: sharedLimits + " Fission kinetics, fuel depletion, coolant flow and neutron transport are not implemented in this fusion model." },
  ];
  return { version: 1, cycle, modelVersion: MODEL_VERSION, candidatesReviewed: experiments.length, findings, probes, nextBias, acceptedDirections,
    decision: acceptedDirections.length ? `Next cycle uses jointly screened local directions: ${acceptedDirections.join("; ")}.` : "No jointly supported direction; continue bounded exploration without directional bias." };
}

export function collaborationReport(c: Collaboration) {
  return ["## Six-specialist collaboration", `Cycle ${c.cycle}; model ${c.modelVersion}; ${c.candidatesReviewed} candidates reviewed by all six specialists.`,
    ...c.findings.map(f => `### ${f.specialist} — ${f.status}\nEvidence: ${f.evidence}\nResponds to: ${f.respondsTo.join(", ")}\nLimitations: ${f.limitations}`),
    `Director decision: ${c.decision}`, `Next normalized bias: ${JSON.stringify(c.nextBias)}`,
    ...c.probes.map(p => `Probe ${p.variable} ${p.direction}: ${JSON.stringify(p.design)}; score=${p.metrics.score}; screening=${JSON.stringify(p.review)}.`)].join("\n\n");
}
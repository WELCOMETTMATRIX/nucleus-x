import { describe, expect, it } from "vitest";
import { coordinateSpecialists, reviewCandidate, SPECIALISTS } from "./specialists";
import { BASE_TECH, evaluate, ITER_LIKE } from "./model";
import { defaultFactors, runCycle, seedPopulation, type Bot } from "./engine";

describe("joint specialists", () => {
  it("runs Plasma, Fusion, Magnetic, Physics, Experiment and Research on every cycle", () => {
    const bots = seedPopulation(1).slice(0, 2).map((b, i) => ({ ...b, id: String(i) })) as Bot[];
    for (const cycle of [1, 2]) {
      const result = runCycle(cycle, structuredClone(bots), defaultFactors(), null, 42);
      expect(result.collaboration.findings.map(f => f.specialist)).toEqual(["Plasma AI", "Fusion AI", "Magnetic AI", "Physics AI", "Experiment AI", "Research AI"]);
      expect(result.collaboration.candidatesReviewed).toBe(result.experiments.length);
      expect(result.messages.filter(m => m.kind === "joint-review")).toHaveLength(SPECIALISTS.length);
      expect(result.experiments.every(e => e.review && Object.keys(e.review).length === 6)).toBe(true);
      expect(result.collaboration.probes).toHaveLength(14);
    }
  });
  it("rejects a conflicting fusion reconstruction instead of trusting its score", () => {
    const m = evaluate(ITER_LIKE, BASE_TECH);
    expect(reviewCandidate(ITER_LIKE, m, BASE_TECH).physics).toBe(true);
    expect(reviewCandidate(ITER_LIKE, { ...m, Pfus: m.Pfus + 10 }, BASE_TECH).physics).toBe(false);
    expect(reviewCandidate(ITER_LIKE, { ...m, q95: 2.4 }, BASE_TECH).magnetic).toBe(false);
  });
  it("persists reproducible probe-derived directions for all colonies", () => {
    const design = { R: 5.05, A: 3.67, kappa: 1.58, B: 5.96, Ip: 9.83, n20: 0.524, Pheat: 79.36 };
    const best = { design, metrics: evaluate(design, BASE_TECH) }, a = defaultFactors(), b = defaultFactors();
    const result = coordinateSpecialists(8, [], best, a, BASE_TECH);
    expect(result).toEqual(coordinateSpecialists(8, [], best, b, BASE_TECH));
    expect(result.acceptedDirections.length).toBeGreaterThan(0);
    for (const bias of Object.values(a.colonyBias)) expect(bias).toEqual(result.nextBias);
    expect(result.findings.find(f => f.specialist === "Research AI")?.status).toBe("limited");
  });
});
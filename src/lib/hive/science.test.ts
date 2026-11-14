import { describe, expect, it } from "vitest";
import { BENCHMARKS, compareMeasurement, controlTrial, engineering, pareto, verify } from "./science";
import { BASE_TECH, evaluate, ITER_LIKE } from "./model";
describe("scientific audit", () => {
  it("separates 20% alpha and 80% neutron energy", () => {
    const m = evaluate(ITER_LIKE, BASE_TECH), e = engineering(ITER_LIKE, m, BASE_TECH);
    expect(e.alphaPowerMW).toBeCloseTo(m.Pfus * 0.2);
    expect(e.neutronPowerMW).toBeCloseTo(m.Pfus * 0.8);
    expect(e.alphaPowerMW + e.neutronPowerMW).toBeCloseTo(m.Pfus);
  });
  it("missing plant specifications never produce net electricity", () => {
    expect(engineering(ITER_LIKE, evaluate(ITER_LIKE, BASE_TECH), BASE_TECH).netElectricMW).toBeNull();
  });
  it("reconstructs fusion power and checks timestep sensitivity", () => {
    const v = verify(ITER_LIKE);
    expect(v.fusionRelativeError).toBeLessThan(1e-12);
    expect(v.timestepRelativeError).toBeLessThan(0.01);
    expect(v.solverRelativeError).toBeLessThan(0.01);
    // ITER-like baseline hits the constitutive model's temperature floor; do not hide lost energy.
    expect(v.clamped).toBe(true);
    expect(v.passed).toBe(false);
    expect(Math.abs(v.conservationErrorMJ)).toBeGreaterThan(0.1);
  });
  it("limits simulated commands and measures recovery rather than command issuance", () => {
    const noControl = controlTrial("none"), pid = controlTrial("pid");
    expect(noControl.recoveryS).toBeNull();
    expect(noControl.trace.at(-1)?.disrupted).toBe(true);
    expect(pid.trace.every(s => Math.abs(s.command) <= 0.25)).toBe(true);
    expect(pid.recoveryS).not.toBeNull();
    expect(pid.trace.at(-1)?.disrupted).toBe(false);
    expect(controlTrial("pid")).toEqual(pid);
  });
  it("keeps unmatched JET evidence reference-only, with missing uncertainty", () => {
    expect(BENCHMARKS[0]?.energyMJ).toBe(69);
    expect(BENCHMARKS[0]?.uncertaintyMJ).toBeNull();
    expect(BENCHMARKS[0]?.shot).toBeNull();
    expect(BENCHMARKS[1]?.durationS).toBe(6);
    expect(compareMeasurement(70, 69, null).zScore).toBeNull();
    expect(compareMeasurement(70, 69, 0.5).zScore).toBe(2);
  });
  it("Pareto frontier excludes infeasible and dominated designs", () => {
    const m = evaluate(ITER_LIKE, BASE_TECH);
    const rows = [{ id: 1, metrics: { ...m, penalty: 0, Pfus: 10, Q: 2, cost: 1 } }, { id: 2, metrics: { ...m, penalty: 0, Pfus: 20, Q: 3, cost: 1 } }, { id: 3, metrics: { ...m, penalty: 1, Pfus: 100, Q: 20, cost: 0 } }];
    expect(pareto(rows).map(x => x.id)).toEqual([2]);
  });
});
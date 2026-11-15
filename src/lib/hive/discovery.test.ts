import { describe, it, expect } from "vitest";
import { olsGauss, olsCoordinate, runDiscovery } from "./discovery";
import { evaluate, ITER_LIKE, BASE_TECH, VARS, type Design } from "./model";
import { rng } from "./engine";

describe("discovery pipeline", () => {
  it("two independent solvers recover the same known power law", () => {
    const X: number[][] = [], y: number[] = []; const r = rng(3);
    for (let i = 0; i < 200; i++) { const a = r() + 0.5, b = r() + 0.5; X.push([1, Math.log(a), Math.log(b)]); y.push(Math.log(2) + 1.5 * Math.log(a) - 0.5 * Math.log(b)); }
    for (const c of [olsGauss(X, y), olsCoordinate(X, y)]) { expect(c[1]).toBeCloseTo(1.5, 3); expect(c[2]).toBeCloseTo(-0.5, 3); }
  });
  it("never claims experimental validation and always records model limits", () => {
    const r = rng(7); const exps = Array.from({ length: 120 }, () => {
      const d = Object.fromEntries(VARS.map((v) => [v, ITER_LIKE[v] * (0.8 + 0.4 * r())])) as Design;
      const m = evaluate(d, BASE_TECH); return { bot_id: "b", bot_name: "b", colony: 0, params: d, metrics: m, score: m.score };
    });
    const out = runDiscovery(1, exps, { design: ITER_LIKE }, BASE_TECH, 11);
    expect(out.entries.some((e) => e.kind === "equation")).toBe(true);
    expect(out.entries.every((e) => e.status !== "EXPERIMENTALLY VALIDATED")).toBe(true);
    expect(out.entries.some((e) => e.kind === "model-limit")).toBe(true);
  });
});

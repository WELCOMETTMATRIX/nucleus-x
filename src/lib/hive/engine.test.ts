import { describe, it, expect } from "vitest";
import { evaluate, ITER_LIKE, BASE_TECH, tauIPB98, labParams, MODEL_VERSION } from "./model";
import { derive, step } from "../physics";
import { seedPopulation, runCycle, defaultFactors, type Bot } from "./engine";

describe("hive model", () => {
  it("IPB98 gives ITER τE ≈ 3.7 s at ~87 MW loss power", () => {
    const t = tauIPB98(15, 5.3, 87, 10.1, 6.2, 2 / 6.2, 1.7);
    expect(t).toBeGreaterThan(3); expect(t).toBeLessThan(4.5);
  });
  it("ITER-like design is feasible and produces gain", () => {
    const m = evaluate(ITER_LIKE, BASE_TECH);
    expect(m.violations).toEqual([]);
    expect(m.Q).toBeGreaterThan(0); expect(m.Q).toBeLessThan(20);
  });
  it("lab replay and hive use identical 40 s power balance", () => {
    const p = labParams(ITER_LIKE);
    let T = p.TkeV;
    for (let i = 0; i < 800; i++) T = step(T, p, 0.05);
    const replay = derive(40, T, p), m = evaluate(ITER_LIKE, BASE_TECH);
    expect(m.TkeV).toBe(T);
    expect(m.Pfus).toBe(replay.Pfus);
    expect(m.modelVersion).toBe(MODEL_VERSION);
  });
  it("retained heating is not proof of ignition", () => {
    expect(evaluate(ITER_LIKE, BASE_TECH).ignited).toBe(false);
  });
  it("reports evidence for every new discovery", () => {
    const bots = seedPopulation(1).map((b, i) => ({ ...b, id: String(i) })) as Bot[];
    const res = runCycle(1, bots, defaultFactors(), null, 1);
    expect(res.discoveries.length).toBeGreaterThan(0);
    for (const d of res.discoveries) {
      expect(d.evidence?.length).toBeGreaterThan(20);
      expect(d.method?.length).toBeGreaterThan(20);
      expect(d.limitations?.length).toBeGreaterThan(20);
    }
  });
  it("density above Greenwald limit is flagged", () => {
    expect(evaluate({ ...ITER_LIKE, n20: 3 }, BASE_TECH).violations).toContain("Greenwald density limit");
  });
});

describe("hive engine", () => {
  it("1000 bots, best score never decreases over cycles", () => {
    const bots = seedPopulation(1).map((b, i) => ({ ...b, id: String(i) })) as Bot[];
    expect(bots.length).toBe(1000);
    let f = defaultFactors(); let best: { score: number; pos: number[] } | null = null; const hist: number[] = [];
    const t0 = Date.now();
    for (let c = 1; c <= 15; c++) {
      const r = runCycle(c, bots.filter((b) => b.active), f, best, c);
      f = r.factors; best = r.globalBest;
      if (!best) throw new Error("Missing best design");
      hist.push(best.score);
      for (const s of r.spawned) bots.push({ ...s, id: `n${c}-${Math.random()}` } as Bot);
    }
    console.log("ms/cycle", (Date.now() - t0) / 15, hist.map((h) => h.toFixed(2)).join(" "), best && JSON.stringify(runCycle(16, bots.filter(b=>b.active), f, best, 99).globalBest?.metrics));
    for (let i = 1; i < hist.length; i++) expect(hist[i] ?? -Infinity).toBeGreaterThanOrEqual(hist[i - 1] ?? Infinity);
  }, 60000);
});

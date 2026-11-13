import { describe, it, expect } from "vitest";
import { dtReactivity, derive, step, DEFAULTS } from "./physics";
describe("physics", () => {
  it("Bosch-Hale D-T reactivity at 10 keV ≈ 1.1e-22 m^3/s", () => {
    expect(dtReactivity(10)).toBeGreaterThan(1.0e-22);
    expect(dtReactivity(10)).toBeLessThan(1.2e-22);
  });
  it("reactivity peaks near 65 keV", () => {
    expect(dtReactivity(65)).toBeGreaterThan(dtReactivity(20));
    expect(dtReactivity(65)).toBeGreaterThan(dtReactivity(100));
  });
  it("alpha power is one fifth of fusion power", () => {
    const s = derive(0, 15, DEFAULTS);
    expect(s.Palpha).toBeCloseTo(s.Pfus / 5);
  });
  it("bremsstrahlung converts 10 keV to 10000 eV", () => {
    const s = derive(0, 10, { ...DEFAULTS, volume: 1 });
    expect(s.Pbrem).toBeCloseTo(0.535, 6);
  });
  it("plasma cools without heating", () => {
    expect(step(5, { ...DEFAULTS, Pheat: 0 }, 0.1)).toBeLessThan(5);
  });
});

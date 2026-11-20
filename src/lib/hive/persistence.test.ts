import { describe, expect, it } from "vitest";
import { ledgerProgress } from "./persistence";
import type { LedgerEntry } from "./discovery";

const entry = { status: "REFUTED", evidence: [{ passed: false }] } as LedgerEntry;
describe("ledger persistence", () => {
  it("does not count a retried cycle twice", () => {
    const first = ledgerProgress(22, entry);
    expect(first.tests).toBe(1);
    expect(first.failures).toBe(1);
    expect(ledgerProgress(22, entry, first)).toEqual(first);
  });
  it("preserves history beyond 200 cycles including refutations", () => {
    const history = Array.from({ length: 200 }, (_, i) => ({ cycle: i + 1, status: "REFUTED" }));
    const next = ledgerProgress(201, entry, { history, tests: 200, failures: 200, first_cycle: 1 });
    expect(next.history).toHaveLength(201);
    expect(next.history[0]?.cycle).toBe(1);
    expect(next.tests).toBe(201);
    expect(next.failures).toBe(201);
  });
});
import type { LedgerEntry } from "./discovery";

export interface LedgerHistory { cycle: number; status: string }
export interface LedgerPrevious { tests: number; failures: number; first_cycle: number; history: LedgerHistory[] }

/** Retry-safe ledger counters; all historical observations remain retained. */
export function ledgerProgress(cycle: number, entry: LedgerEntry, previous?: LedgerPrevious) {
  const history = previous?.history ?? [];
  const repeated = history.some(item => item.cycle === cycle);
  const failed = entry.status === "REFUTED" || entry.evidence.some(item => item.passed === false);
  return {
    history: repeated ? history : [...history, { cycle, status: entry.status }],
    tests: (previous?.tests ?? 0) + (repeated ? 0 : 1),
    failures: (previous?.failures ?? 0) + (!repeated && failed ? 1 : 0),
    first_cycle: previous?.first_cycle ?? cycle,
    last_cycle: cycle,
  };
}
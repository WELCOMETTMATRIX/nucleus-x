import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getHiveLedger } from "@/lib/hive/hive.functions";
import { Button } from "@/components/ui/button";

const tone: Record<string, string> = {
  "INDEPENDENTLY VERIFIED": "text-primary", REFUTED: "text-destructive", INCONCLUSIVE: "text-muted-foreground",
};

export function DiscoveryLedger() {
  const { data = [], isError, isPending, refetch } = useQuery({ queryKey: ["hive-ledger"], queryFn: () => getHiveLedger(), refetchInterval: 30_000 });
  const [q, setQ] = useState(""); const [open, setOpen] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (data as any[]).filter((r) => !q || `${r.statement} ${r.status} ${r.variables.join(" ")}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <h2 className="mb-1 font-display text-lg">Scientific ledger & knowledge graph</h2>
      <p className="mb-3 text-xs text-muted-foreground">Every cycle: observation → power-law hypothesis → bootstrap uncertainty → independent re-fit (different solver, held-out data) → counterfactual challenge. Refuted results are kept. Simulation evidence only — nothing here is experimentally validated.</p>
      <input aria-label="Search scientific ledger" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hypotheses, variables, status…" className="mb-3 w-full rounded-md border border-border bg-background px-3 py-2 text-sm" />
      {isPending && <p role="status" className="text-sm text-muted-foreground">Loading scientific ledger…</p>}
      {isError && <div role="alert" className="flex items-center gap-3 text-sm text-destructive">Could not load ledger.<Button size="sm" variant="outline" onClick={() => refetch()}>Retry loading</Button></div>}
      {!rows.length && !isError && !isPending && <p className="text-sm text-muted-foreground">{q ? "No hypotheses match your search." : "No ledger entries yet — they appear after the next hive cycle."}</p>}
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.key} className="rounded-md border border-border bg-card p-3 text-sm">
            <Button variant="ghost" className="block h-auto w-full whitespace-normal text-left" aria-expanded={open === r.key} onClick={() => setOpen(open === r.key ? null : r.key)}>
              <span className={`mr-2 font-mono text-xs ${tone[r.status] ?? "text-accent-foreground"}`}>{r.status}</span>
              <span>{r.statement}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{r.kind} · tested {r.tests}× · failed {r.failures}× · cycles {r.first_cycle}–{r.last_cycle}</span>
            </Button>
            {open === r.key && (
              <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                {r.detail.evidence?.map((e: { agent: string; method: string; result: string; passed: boolean | null }, i: number) => (
                  <p key={i}><b>{e.agent}</b> — {e.method}: {e.result} {e.passed === null ? "" : e.passed ? "✓" : "✗"}</p>
                ))}
                <p>Uncertainty: {r.detail.uncertainty}</p><p>Assumptions: {r.detail.assumptions}</p><p>Units: {r.detail.units}</p><p>Conditions: {r.detail.conditions}</p>
                {r.links.length > 0 && <p>Linked: {r.links.join(", ")}</p>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

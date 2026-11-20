import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { hiveQuery } from "@/lib/hive/queries";
import { LABELS, VARS } from "@/lib/hive/model";
import { Button } from "@/components/ui/button";
import { discoveryReport } from "@/lib/hive/discoveries";
import { getHiveReportsPage } from "@/lib/hive/hive.functions";
import { SpecialistReview } from "@/components/lab/SpecialistReview";
import { ScientificView } from "@/components/lab/ScientificView";
import { DiscoveryLedger } from "@/components/lab/DiscoveryLedger";

export const Route = createFileRoute("/hive")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Hive Engine — NUCLEUS X" },
      { name: "description", content: "1000 autonomous bots running fusion reactor experiments every minute, with live reports." },
      { property: "og:title", content: "Hive Engine — NUCLEUS X" },
      { property: "og:description", content: "1000 autonomous bots running fusion reactor experiments every minute, with live reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(hiveQuery),
  component: Hive,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const f = (v: number | undefined, d = 2) => (v == null || !isFinite(v) ? "—" : Math.abs(v) >= 1e4 ? v.toExponential(d) : v.toFixed(d));

function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-border bg-card p-4 ${className}`}>
      <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

async function downloadAll(state: Any) {
  const reports: Any[] = [];
  for (let from = 0; ; from += 500) {
    const data: Any[] = await getHiveReportsPage({ data: { from, maxCycle: Number(state?.cycle ?? 0) } });
    reports.push(...data);
    if (data.length < 500) break;
  }
  const md = [`# NUCLEUS X Hive — full report`, `Generated ${new Date().toISOString()}`, `Cycles: ${state?.cycle}, total experiments: ${state?.total_experiments}`, "",
    "## Discoveries", ...(state?.discoveries ?? []).map(discoveryReport), "",
    "## Cycle reports", ...[...reports].reverse().map((r) => `### ${r.title}\n${r.data?.modelVersion === 2 ? "" : "Legacy model: superseded radiation calculation; ignition claims are not valid.\n"}${r.body}\n`)].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
  a.download = `hive-report-cycle-${state?.cycle}.md`; a.click();
  URL.revokeObjectURL(a.href);
}

function Hive() {
  const { data } = useSuspenseQuery(hiveQuery);
  const { state, reports, messages, top, roles } = data as Any;
  const [open, setOpen] = useState<number | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const best = state?.best;
  const total = roles.worker + roles.scout + roles.analyst + roles.manager;
  const chart = [...reports].reverse().map((r: Any) => ({ cycle: r.cycle, best: r.data?.best?.score, mean: r.data?.stats?.meanScore, Q: Math.min(r.data?.best?.metrics?.Q ?? 0, 100) }));
  const lastRun = state?.last_run_at ? Math.round((Date.now() - new Date(state.last_run_at).getTime()) / 1000) : null;
  const live = lastRun != null && lastRun < 150 && state?.status === "running";

  return (
    <div className="min-h-screen bg-background p-5 text-foreground">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl tracking-tight">NUCLEUS<span className="text-primary"> X</span> · Hive Engine</h1>
          <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Autonomous reactor-design research · runs every minute · no human input</p>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs">
          <span className={`flex items-center gap-2 ${live ? "text-primary" : "text-muted-foreground"}`}>
            <span className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-primary" : "bg-muted-foreground"}`} />
            {live ? `Live · last cycle ${lastRun}s ago` : state?.status === "paused" ? "Paused" : "Awaiting automatic cycle"}
          </span>
          <Button variant="outline" size="sm" disabled={downloading} onClick={async () => { setDownloading(true); setDownloadError(""); try { await downloadAll(state); } catch { setDownloadError("Report download failed. Please try again."); } finally { setDownloading(false); } }}>Download full report</Button>
          <Link to="/" className="rounded border border-border px-3 py-1.5 hover:border-primary">3D lab</Link>
        </div>
      </header>
      {state?.last_error && <p className="mb-4 rounded border border-destructive p-2 text-xs text-destructive">Last cycle problem: {state.last_error}</p>}
      {downloadError && <p role="alert" className="mb-4 text-xs text-destructive">{downloadError}</p>}
      <section className="mb-6 border-y border-border py-4"><h2 className="mb-3 font-display text-lg">Coordinated scientific team</h2><SpecialistReview collaboration={reports[0]?.data?.collaboration} /></section>

      <div className="mb-4 grid grid-cols-2 gap-3 font-mono md:grid-cols-6">
        {[["Cycles", state?.cycle ?? 0], ["Experiments", Number(state?.total_experiments ?? 0).toLocaleString()], ["Active bots", total], ["Workers / scouts", `${roles.worker} / ${roles.scout}`], ["Analysts", roles.analyst], ["Managers", roles.manager]].map(([k, v]) => (
          <div key={k as string} className="rounded-lg border border-border bg-card p-3"><div className="text-[10px] uppercase tracking-wider text-muted-foreground">{k}</div><div className="mt-1 text-lg">{v}</div></div>
        ))}
      </div>
      <section className="mt-8 border-t border-border pt-6"><DiscoveryLedger /></section>
      <section className="mt-8 border-t border-border pt-6"><ScientificView reports={reports} /></section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Best reactor design found" className="lg:col-span-1">
          {best ? (
            <div className="space-y-3 font-mono text-xs">
              <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                {VARS.map((v) => (<div key={v} className="contents"><span className="text-muted-foreground">{LABELS[v]}</span><span className="text-right">{f(best.design[v])}</span></div>))}
              </div>
              <div className="border-t border-border pt-3 grid grid-cols-2 gap-x-3 gap-y-1">
                {[["Fusion gain Q", f(best.metrics.Q, 1)], ["Fusion power", `${f(best.metrics.Pfus, 0)} MW`], ["Temperature", `${f(best.metrics.TkeV, 1)} keV`], ["Confinement τE", `${f(best.metrics.tauE)} s`], ["Cost vs ITER", `${f(best.metrics.cost)}×`], ["βN (≤2.8)", f(best.metrics.betaN)], ["Greenwald", `${f(best.metrics.greenwald * 100, 0)}%`], ["q95 (≥2.5)", f(best.metrics.q95)], ["Coil field", `${f(best.metrics.coilB, 1)} T`], ["Score", f(best.score, 3)]].map(([k, v]) => (<div key={k} className="contents"><span className="text-muted-foreground">{k}</span><span className="text-right text-primary">{v}</span></div>))}
              </div>
              <p className="text-muted-foreground">Model {best.metrics.modelVersion ?? "1 (legacy)"} · High Q does not establish ignition or net electrical gain.</p>
              <p className="text-muted-foreground">Magnets: {state?.factors?.hts ? "high-temperature superconductors (unlocked by the hive)" : "low-temperature superconductors"}</p>
            </div>
          ) : <p className="text-sm text-muted-foreground">The first cycle starts within a minute.</p>}
        </Card>

        <Card title="Progress over cycles" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={chart} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="cycle" stroke="var(--muted-foreground)" fontSize={10} />
                <YAxis stroke="var(--muted-foreground)" fontSize={10} />
                <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 11 }} formatter={(v: number) => f(v)} />
                <Line dataKey="best" name="Best score" stroke="var(--chart-1)" dot={false} isAnimationActive={false} />
                <Line dataKey="mean" name="Mean score" stroke="var(--chart-2)" dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1 font-mono text-[10px]">
            {VARS.map((v, i) => { const s = state?.factors?.sensitivity?.[i] ?? 0; return (
              <div key={v} className="text-center"><div className="mx-auto h-10 w-3 overflow-hidden rounded bg-muted flex flex-col justify-end"><div className={s >= 0 ? "bg-primary" : "bg-destructive"} style={{ height: `${Math.min(Math.abs(s) * 100, 100)}%` }} /></div><div className="mt-1 text-muted-foreground">{v}</div><div>{f(s)}</div></div>
            ); })}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">Learned factor influence: how strongly each setting drives the design score.</p>
        </Card>

        <Card title="Discoveries">
          <ul className="max-h-72 space-y-2 overflow-y-auto text-xs">
            {[...(state?.discoveries ?? [])].reverse().map((d: Any, i: number) => (<li key={i} className="border-l-2 border-primary pl-2"><details><summary className="cursor-pointer"><span className="font-mono text-muted-foreground">#{d.cycle}</span> {d.text}</summary><pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-muted-foreground">{discoveryReport(d)}</pre></details></li>))}
            {!state?.discoveries?.length && <li className="text-muted-foreground">None yet.</li>}
          </ul>
        </Card>

        <Card title="Bot communications">
          <ul className="max-h-72 space-y-1.5 overflow-y-auto text-xs">
            {messages.map((m: Any) => (<li key={m.id}><span className="font-mono text-primary">{m.from_name}</span> <span className="font-mono text-muted-foreground">[{m.kind} · c{m.cycle}]</span> {m.content}</li>))}
          </ul>
        </Card>

        <Card title="Top experiments ever">
          <table className="w-full font-mono text-[11px]">
            <thead className="text-muted-foreground"><tr><th className="text-left">Bot</th><th>Cycle</th><th>Q</th><th>Cost</th><th className="text-right">Score</th></tr></thead>
            <tbody>{top.map((e: Any, i: number) => (<tr key={i} className="border-t border-border"><td className="py-1">{e.bot_name}</td><td className="text-center">{e.cycle}</td><td className="text-center">{f(e.metrics.Q, 1)}</td><td className="text-center">{f(e.metrics.cost)}</td><td className="text-right text-primary">{f(e.score, 3)}</td></tr>))}</tbody>
          </table>
        </Card>

        <Card title="Cycle reports" className="lg:col-span-3">
          <ul className="divide-y divide-border">
            {reports.map((r: Any) => (
              <li key={r.cycle}>
                <Button variant="ghost" onClick={() => setOpen(open === r.cycle ? null : r.cycle)} className="flex h-auto w-full justify-between gap-3 whitespace-normal py-2 text-left text-sm hover:text-primary">
                  <span>{r.title}</span><span className="font-mono text-xs text-muted-foreground">{new Date(r.created_at).toLocaleTimeString()}</span>
                </Button>
                {open === r.cycle && <div>{r.data?.modelVersion !== 2 && <p className="mb-2 text-xs text-destructive">Legacy model — superseded radiation calculation; ignition claims are not valid.</p>}<pre className="mb-3 whitespace-pre-wrap rounded bg-muted p-3 font-mono text-[11px] leading-relaxed">{r.body}</pre></div>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <p className="mt-5 text-center font-mono text-[10px] text-muted-foreground">Real 0-D physics: Bosch-Hale D-T reactivity, IPB98(y,2) confinement, Troyon/Greenwald/q95/coil limits. Educational model — not a substitute for engineering codes.</p>
    </div>
  );
}

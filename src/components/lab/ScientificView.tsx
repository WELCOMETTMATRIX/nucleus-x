import { useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ScatterChart, Scatter } from "recharts";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { BENCHMARKS, REFERENCES, type ScientificAudit } from "@/lib/hive/science";
import { exportPdf, exportTrace } from "@/lib/hive/export";
import type { Metrics } from "@/lib/hive/model";

type Report = { cycle: number; body: string; title: string; data: { scientific?: ScientificAudit; reportId?: string; pareto?: { params: unknown; metrics: Metrics }[] } };
const format = (v: number | null | undefined) => v == null || !Number.isFinite(v) ? "Not evaluated" : v.toFixed(3);
const toolStyle = { background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" };
const powerSeries = [["Pfus", "Fusion MW", "var(--chart-1)"], ["Palpha", "Alpha MW", "var(--chart-4)"], ["Ploss", "Transport MW", "var(--chart-2)"], ["Pbrem", "Bremsstrahlung MW", "var(--chart-3)"]] as const;
export function ScientificView({ reports }: { reports: Report[] }) {
  const [selected, setSelected] = useState<number | null>(null), [stepIndex, setStepIndex] = useState(0), [strategy, setStrategy] = useState("pid");
  const [error, setError] = useState(""), [exporting, setExporting] = useState(false);
  const available = reports.filter(r => r.data?.scientific);
  const report = available.find(r => r.cycle === selected) ?? available[0], audit = report?.data.scientific;
  const sample = audit?.trace[Math.min(stepIndex, audit.trace.length - 1)];
  const control = audit?.controls.find(c => c.strategy === strategy);
  const id = report?.data.reportId ?? `cycle-${report?.cycle}`;
  return <div className="space-y-8">
    <section className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <h2 className="font-display text-xl">Scientific evidence</h2>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Scientific cycle" className="max-w-full rounded border border-input bg-background p-2 text-xs" value={report?.cycle ?? ""} onChange={e => { setSelected(Number(e.target.value)); setStepIndex(0); }}>
          {!available.length && <option value="">Awaiting audited cycle</option>}
          {available.map(r => <option key={r.cycle} value={r.cycle}>Cycle {r.cycle} · model {r.data.scientific?.modelVersion}</option>)}
        </select>
        <Button size="sm" variant="outline" disabled={!audit} onClick={() => audit && exportTrace(id, audit)}><Download size={14} /> CSV</Button>
        <Button size="sm" variant="outline" disabled={!report || exporting} onClick={async () => { if (!report) return; setExporting(true); setError(""); try { await exportPdf(id, report.body); } catch { setError("PDF export failed. Please try again."); } finally { setExporting(false); } }}><FileText size={14} /> PDF</Button>
      </div>
    </section>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {Object.entries(audit?.classification ?? { physics: "Implemented — awaiting audit", fusion: "Simulated", engineering: "Not evaluated", plant: "Not evaluated", benchmark: "Not benchmark compared" }).map(([label, status]) => <div key={label} className="border-l-2 border-primary pl-3"><h3 className="font-mono text-xs uppercase text-muted-foreground">{label}</h3><p className="mt-2 text-sm">{status}</p></div>)}
    </section>
    {!audit && <p className="text-sm text-muted-foreground">No scientific audit has been saved yet. Historical cycle reports are unchanged.</p>}
    {audit && sample && <>
      <section>
        <h3 className="mb-4 font-display text-lg">Energy inventory · cycle {report?.cycle}</h3>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 font-mono text-xs">
          {[["Fusion", sample.Pfus, "MW"], ["Alpha heating · 20%", sample.Palpha, "MW"], ["Neutrons · 80%", sample.Pfus * 0.8, "MW"], ["External heating", audit.design.Pheat, "MW"], ["Radiation", sample.Pbrem, "MW"], ["Transport", sample.Ploss, "MW"]].map(([name, value, unit]) => <div key={String(name)} className="border-t border-border pt-2"><div className="text-muted-foreground">{name}</div><div className="mt-1">{format(Number(value))} {unit}</div></div>)}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Net electricity: NOT EVALUATED · Plasma Q ≠ plant gain · Physical uncertainty unknown</p>
        <div className="mt-4 h-64" aria-label="Saved plasma power time series">
          <ResponsiveContainer><LineChart data={audit.trace} margin={{ left: 5, bottom: 20, right: 10 }}><CartesianGrid stroke="var(--border)" /><XAxis dataKey="t" label={{ value: "Time (s)", position: "insideBottom", offset: -10 }} /><YAxis label={{ value: "Power (MW)", angle: -90, position: "insideLeft" }} /><Tooltip contentStyle={toolStyle} />{powerSeries.map(([key, name, color]) => <Line key={key} dataKey={key} name={name} stroke={color} dot={false} isAnimationActive={false} />)}</LineChart></ResponsiveContainer>
        </div>
        <label className="mt-4 block text-xs font-mono">Saved step · t={format(sample.t)} s · T={format(sample.TkeV)} keV · n={format(sample.n20)} ×10²⁰ m⁻³ · Q={format(sample.Q)}</label>
        <Slider aria-label="Inspect simulation step" className="mt-3" min={0} max={audit.trace.length - 1} step={1} value={[Math.min(stepIndex, audit.trace.length - 1)]} onValueChange={values => setStepIndex(values[0] ?? 0)} />
      </section>
      <section className="grid gap-6 lg:grid-cols-2">
        <div><h3 className="mb-3 font-display text-lg">Numerical verification</h3><dl className="space-y-2 font-mono text-xs">{[["Step-halving temperature error", audit.verification.timestepRelativeError * 100, "%"], ["Midpoint / RK4 discrepancy", audit.verification.solverRelativeError * 100, "%"], ["Energy conservation error", audit.verification.conservationErrorMJ, "MJ"], ["Fusion reconstruction error", audit.verification.fusionRelativeError * 100, "%"]].map(([name, value, unit]) => <div key={String(name)} className="flex flex-wrap justify-between gap-2"><dt className="text-muted-foreground">{name}</dt><dd>{format(Number(value))} {unit}</dd></div>)}</dl><p className="mt-3 text-xs text-muted-foreground">{audit.verification.scope}</p></div>
        <div><h3 className="mb-3 font-display text-lg">Engineering screening</h3><p className="text-sm">{audit.engineering.coilScreen}</p><p className="mt-2 text-xs">Magnetic pressure {format(audit.engineering.magneticPressureMPa)} MPa · uniform neutron wall load {format(audit.engineering.neutronWallLoadMWm2)} MW/m² · fuel burn {format(audit.engineering.fuelBurnMgS)} mg/s</p><p className="mt-2 text-xs text-muted-foreground">{audit.engineering.assumptions}</p><details className="mt-3 text-xs"><summary className="cursor-pointer text-primary">Missing component specifications</summary><ul className="mt-2 space-y-2">{audit.engineering.missing.map(x => <li key={x}>NOT EVALUATED · {x}</li>)}</ul></details></div>
      </section>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-display text-lg">Vertical stabilization · synthetic benchmark</h3><div className="flex gap-1">{["none", "pid", "mpc"].map(s => <Button key={s} variant={strategy === s ? "default" : "outline"} size="sm" onClick={() => setStrategy(s)}>{s.toUpperCase()}</Button>)}</div></div>
        <p className="mt-3 text-xs text-muted-foreground">Reduced-order z″=z+u−0.8z′; ideal sensors, velocity disturbance at 2 s. Not an MHD/equilibrium solution.</p>
        <p className="mt-2 text-sm">{control?.outcome} · recovery {control?.recoveryS == null ? "not achieved" : `${format(control.recoveryS)} s`} · measured best strategy {audit.selected ?? "none"}</p>
        <div className="mt-4 h-56"><ResponsiveContainer><LineChart data={control?.trace ?? []} margin={{ bottom: 20, left: 5 }}><CartesianGrid stroke="var(--border)" /><XAxis dataKey="t" label={{ value: "Time (s)", position: "insideBottom", offset: -10 }} /><YAxis label={{ value: "Position (m)", angle: -90, position: "insideLeft" }} /><Tooltip contentStyle={toolStyle} /><Line dataKey="z" name="Vertical displacement m" stroke="var(--chart-2)" dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>
      </section>
      <section><h3 className="font-display text-lg">Feasible Pareto tradeoffs · this cycle</h3><p className="mt-2 text-xs text-muted-foreground">Nondominated fusion power, Q and conceptual cost. Hard screening constraints remain active; optimizer scoring is unchanged.</p><div className="mt-3 h-56"><ResponsiveContainer><ScatterChart margin={{ bottom: 20, left: 5 }}><CartesianGrid stroke="var(--border)" /><XAxis dataKey="cost" type="number" name="Relative cost" label={{ value: "Conceptual relative cost", position: "insideBottom", offset: -10 }} /><YAxis dataKey="Pfus" type="number" name="Fusion MW" label={{ value: "Fusion (MW)", angle: -90, position: "insideLeft" }} /><Tooltip contentStyle={toolStyle} /><Scatter data={(report?.data.pareto ?? []).map(e => ({ cost: e.metrics.cost, Pfus: e.metrics.Pfus, Q: e.metrics.Q }))} fill="var(--chart-4)" /></ScatterChart></ResponsiveContainer></div></section>
      <section><h3 className="font-display text-lg">Incomplete physics and control models</h3><ul className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">{audit.unmodeled.map(x => <li key={x}>NOT IMPLEMENTED · {x}</li>)}</ul></section>
    </>}
    <section><h3 className="font-display text-lg">External experimental reference register</h3><div className="mt-4 space-y-4">{BENCHMARKS.map(b => <article key={b.id} className="border-t border-border pt-3 text-xs"><a className="text-primary underline" href={b.source} target="_blank" rel="noreferrer">{b.facility} · {b.campaign} · {b.publicationDate}</a><p className="mt-2">Published fusion energy {b.energyMJ} MJ · reported interval {b.durationS} s · {b.status}</p><p className="mt-2 text-muted-foreground">{b.quality} {b.missing}</p><p className="mt-1 text-muted-foreground">{b.access} Training / validation: excluded.</p></article>)}</div></section>
    <section><h3 className="font-display text-lg">Evidence required for promotion</h3><p className="mt-2 text-sm text-muted-foreground">Matched independent discharge inputs, calibrated diagnostics and uncertainty, held-out datasets, operating-range checks, and external review. No status advances solely from an optimizer score.</p><ul className="mt-4 space-y-2 text-xs">{REFERENCES.map(r => <li key={r.id}><a href={r.url} target="_blank" rel="noreferrer" className="text-primary underline">{r.title}</a> · {r.use}</li>)}</ul></section>
  </div>;
}
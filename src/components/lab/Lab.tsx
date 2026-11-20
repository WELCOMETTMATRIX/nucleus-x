import { useEffect, useMemo, useRef, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { useQuery } from "@tanstack/react-query";
import { hiveQuery } from "@/lib/hive/queries";
import { evaluate, ITER_LIKE, labParams, LABELS, VARS, MODEL_VERSION, BASE_TECH, HTS_TECH, type Design } from "@/lib/hive/model";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Reactor, type SceneState } from "./Reactor";
import { derive, step, IGNITION_TRIPLE, KELVIN_PER_KEV, type Snapshot } from "@/lib/physics";
import { askAgent } from "@/lib/ai.functions";
import { SpecialistReview } from "./SpecialistReview";
import type { Collaboration } from "@/lib/hive/specialists";

const fmt = (v: number, d = 2) => (Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-2 && v !== 0) ? v.toExponential(d) : v.toFixed(d));

type Msg = { role: "user" | "assistant"; content: string };
type Run = { id: number; label: string; peakQ: number; peakT: number; peakPfus: number };

export function Lab() {
  const hive = useQuery(hiveQuery);
  const state = hive.data?.state;
  const candidate = state?.best as unknown as { design?: Design; metrics?: { modelVersion?: number } } | null;
  const design = candidate?.design ?? ITER_LIKE;
  const designKey = JSON.stringify(design);
  const p = useMemo(() => labParams(design), [designKey]);
  const metrics = useMemo(() => evaluate(design, (state?.factors as { hts?: boolean } | null)?.hts ? HTS_TECH : BASE_TECH), [designKey, state?.factors]);
  const qm = 1;
  const age = state?.last_run_at ? (Date.now() - new Date(state.last_run_at).getTime()) / 1000 : Infinity;
  const live = age < 150 && state?.status === "running";
  const latest = hive.data?.reports[0];
  const [showField, setShowField] = useState(true);
  const running = true; // experiments run automatically and restart forever — no human start button
  const [data, setData] = useState<Snapshot[]>([derive(0, p.TkeV, p)]);
  const [runs, setRuns] = useState<Run[]>([]);
  const scene = useRef<SceneState>({ TkeV: p.TkeV, B: p.B, qm, n20: p.n20, showField });
  const sim = useRef({ t: 0, T: p.TkeV, peakQ: 0, peakT: 0, peakP: 0 });

  useEffect(() => {
    Object.assign(scene.current, { B: p.B, qm, n20: p.n20 });
    sim.current = { t: 0, T: p.TkeV, peakQ: 0, peakT: 0, peakP: 0 };
    scene.current.TkeV = p.TkeV;
    setData([derive(0, p.TkeV, p)]);
  }, [p, qm]);
  useEffect(() => { scene.current.showField = showField; }, [showField]);

  const reset = (np = p) => { sim.current = { t: 0, T: np.TkeV, peakQ: 0, peakT: 0, peakP: 0 }; scene.current.TkeV = np.TkeV; setData([derive(0, np.TkeV, np)]); };

  useEffect(() => {
    if (!running) return;
    const DT = 0.05; // same fixed timestep as the hive
    const id = setInterval(() => {
      const s = sim.current;
      const batch: Snapshot[] = [];
      for (let k = 0; k < 2; k++) { s.T = step(s.T, p, DT); s.t += DT; }
      const snap = derive(s.t, s.T, p);
      batch.push(snap);
      s.peakQ = Math.max(s.peakQ, snap.Q); s.peakT = Math.max(s.peakT, snap.TkeV); s.peakP = Math.max(s.peakP, snap.Pfus);
      scene.current.TkeV = s.T;
      setData((d) => [...d, ...batch]);
      if (s.t >= p.duration) {
        const done = { peakQ: s.peakQ, peakT: s.peakT, peakPfus: s.peakP };
        setRuns((r) => [{ id: Date.now(), label: `Replay · cycle ${state?.cycle ?? 0}`, ...done }, ...r].slice(0, 8));
        reset();
      }
    }, 50);
    return () => clearInterval(id);
  }, [running, p, state?.cycle]);

  const cur = data[data.length - 1] ?? derive(0, p.TkeV, p);


  // AI
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    const history = msgs.slice(-10);
    setMsgs((m) => [...m, { role: "user", content: question }]); setQ(""); setBusy(true);
    const context = `Params: ${JSON.stringify(p)}, q/m scale ${qm}. Current t=${cur.t.toFixed(2)}s, T=${cur.TkeV.toFixed(2)} keV, P_fus=${cur.Pfus.toFixed(1)} MW, P_alpha=${cur.Palpha.toFixed(1)} MW, P_brem=${cur.Pbrem.toFixed(1)} MW, P_loss=${cur.Ploss.toFixed(1)} MW, Q=${cur.Q.toFixed(2)}, beta=${(cur.beta * 100).toFixed(2)}%, nTτ=${cur.tripleProduct.toExponential(2)} keV·s/m³. Past runs: ${JSON.stringify(runs.slice(0, 4))}`;
    try { const r = await askAgent({ data: { agent: "team", question, context: `${context}\nJoint cycle evidence: ${JSON.stringify((latest?.data as unknown as { collaboration?: Collaboration })?.collaboration ?? null)}`.slice(0, 4000), history } }); setMsgs((m) => [...m, { role: "assistant", content: r.text }]); }
    catch { setMsgs((m) => [...m, { role: "assistant", content: "Couldn't reach the AI. Try again." }]); }
    finally { setBusy(false); }
  };

  const ignition = cur.tripleProduct / IGNITION_TRIPLE;

  return (
    <div className="lab-shell relative h-screen w-full overflow-hidden bg-background text-foreground">
      <Reactor state={scene} aspectRatio={design.A} elongation={design.kappa} />

      <header className="lab-header pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-5">
        <div>
          <h1 className="font-display text-2xl tracking-tight">NUCLEUS<span className="text-primary"> X</span></h1>
          <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Tokamak fusion laboratory · educational model</p>
        </div>
        <div className="pointer-events-auto flex gap-2 font-mono text-xs">
          <a href="/hive" className="rounded border border-primary bg-card/70 px-3 py-1.5 text-primary backdrop-blur">Hive engine →</a>

        </div>
      </header>

      {/* Controls */}
      <aside className="lab-parameters absolute left-5 top-24 bottom-5 w-72 overflow-y-auto rounded-lg border border-border bg-card/75 p-4 backdrop-blur-md">
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Hive-managed parameters</h2>
        <p className={`mb-3 text-xs ${live ? "text-primary" : "text-muted-foreground"}`} role="status">{hive.isPending ? "Loading saved hive design…" : hive.isError ? "Hive results unavailable · reference design replay" : live ? `Live · cycle ${state?.cycle}` : state?.status === "paused" ? "Hive paused · last saved design" : candidate?.design ? `Last saved design · cycle ${state?.cycle} · awaiting automatic cycle` : "Reference design · awaiting first saved cycle"}</p>
        {hive.isError && <Button size="sm" variant="outline" className="mb-3" onClick={() => hive.refetch()}>Retry loading</Button>}
        {candidate?.metrics && candidate.metrics.modelVersion !== MODEL_VERSION && <p className="mb-3 text-xs text-muted-foreground">Saved design recalculated with corrected model v2. Awaiting a new hive cycle.</p>}
        <dl className="space-y-2 text-xs">
          {VARS.map(v => <div key={v} className="flex justify-between gap-3"><dt className="text-muted-foreground">{LABELS[v]}</dt><dd className="font-mono text-primary">{fmt(design[v])}</dd></div>)}
          <div className="flex justify-between"><dt>Confinement τE</dt><dd className="font-mono">{fmt(cur.tauE)} s</dd></div>
          <div className="flex justify-between"><dt>Volume</dt><dd className="font-mono">{fmt(p.volume, 0)} m³</dd></div>
        </dl>
        <div className="mt-4 border-t border-border pt-3 text-xs">
          <p className={metrics.converged ? "text-primary" : "text-destructive"}>40 s power balance: {metrics.converged ? "converged" : "not converged"} · {fmt(metrics.residual * 100)}%</p>
          <p className="mt-2 text-muted-foreground">{metrics.violations.length ? metrics.violations.join(" · ") : "Within all modeled constraints"}</p>
          <label className="mt-3 flex items-center justify-between">Magnetic field lines <Switch checked={showField} onCheckedChange={setShowField} /></label>
        </div>
        <div className="mt-4 border-t border-border pt-3"><SpecialistReview collaboration={(latest?.data as unknown as { collaboration?: Collaboration })?.collaboration} /></div>
        {latest && <details className="mt-4 border-t border-border pt-3 text-xs"><summary className="cursor-pointer text-primary">Latest hive report · cycle {latest.cycle}</summary><p className="mt-2 whitespace-pre-wrap leading-relaxed text-muted-foreground">{latest.body}</p></details>}
        {runs.length > 0 && (
          <div className="mt-5">
            <h2 className="mb-2 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Local physics replays</h2>
            <div className="space-y-1.5 font-mono text-[11px]">
              {runs.map((r) => (<div key={r.id} className="rounded border border-border p-2"><div className="text-foreground">{r.label}</div><div className="text-muted-foreground">Q {fmt(r.peakQ)} · T {fmt(r.peakT, 1)} keV · {fmt(r.peakPfus, 0)} MW</div></div>))}
            </div>
          </div>
        )}
      </aside>

      {/* Dashboard */}
      <section className="lab-dashboard absolute right-5 top-24 w-[380px] space-y-3">
        <div className="grid grid-cols-3 gap-2 font-mono">
          {[
            ["Temperature", `${fmt(cur.TkeV * KELVIN_PER_KEV / 1e6, 0)} MK`],
            ["Fusion power", `${fmt(cur.Pfus, 1)} MW`],
            ["Gain Q", fmt(cur.Q)],
            ["Pressure", `${fmt(cur.pressureKPa, 0)} kPa`],
            ["Beta β", `${fmt(cur.beta * 100)}%`],
            ["Reactions", `${fmt(cur.rate)} /m³s`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-md border border-border bg-card/75 p-2.5 backdrop-blur-md">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{k}</div>
              <div className="mt-0.5 text-sm text-foreground">{v}</div>
            </div>
          ))}
        </div>
        <div className="rounded-md border border-border bg-card/75 p-3 backdrop-blur-md">
          <div className="mb-1 flex justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground"><span>Lawson nTτ vs ignition</span><span className={ignition >= 1 ? "text-primary" : ""}>{fmt(ignition * 100, 0)}%</span></div>
          <div className="h-1.5 overflow-hidden rounded bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${Math.min(ignition * 100, 100)}%` }} /></div>
          <p className="mt-2 text-[11px] text-muted-foreground">Lawson indicator only — not proof of ignition.</p>
        </div>
        <div className="h-44 rounded-md border border-border bg-card/75 p-2 backdrop-blur-md">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="t" tickFormatter={(v) => Number(v).toFixed(0)} stroke="var(--muted-foreground)" fontSize={10} />
              <YAxis stroke="var(--muted-foreground)" fontSize={10} />
              <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 11 }} formatter={(v: number) => fmt(v)} labelFormatter={(v) => `t = ${Number(v).toFixed(2)} s`} />
              <Line dataKey="Pfus" name="P fusion MW" stroke="var(--chart-1)" dot={false} isAnimationActive={false} />
              <Line dataKey="Ploss" name="P transport MW" stroke="var(--chart-2)" dot={false} isAnimationActive={false} />
              <Line dataKey="Pbrem" name="P brems MW" stroke="var(--chart-3)" dot={false} isAnimationActive={false} />
              <Line dataKey="TkeV" name="T keV" stroke="var(--chart-4)" dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* AI */}
        <div className="lab-chat flex h-[calc(100vh-30rem)] min-h-56 flex-col rounded-md border border-border bg-card/80 backdrop-blur-md">
          <div className="flex flex-wrap gap-1 border-b border-border p-2">
            <span className="font-mono text-[10px] text-primary">Joint science team · optional AI chat</span>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs leading-relaxed">
            {msgs.length === 0 && (
              <div className="space-y-1.5">
                {["Explain what's happening in my plasma right now", "How can I reach ignition with these settings?", "Compare my last runs"].map((s) => (
                  <Button variant="outline" key={s} onClick={() => ask(s)} className="block h-auto w-full whitespace-normal rounded border border-border p-2 text-left text-muted-foreground hover:border-primary hover:text-foreground">{s}</Button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => (<div key={i} className={`whitespace-pre-wrap rounded p-2 ${m.role === "user" ? "ml-6 bg-secondary" : "mr-2 border border-border"}`}>{m.content}</div>))}
            {busy && <div className="animate-pulse font-mono text-muted-foreground">analyzing…</div>}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="flex gap-2 border-t border-border p-2">
            <input aria-label="Question for the science team" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask the AI scientist…" className="min-w-0 flex-1 rounded border border-input bg-background/60 px-2 py-1.5 text-xs outline-none focus:border-primary" />
            <Button size="sm" disabled={busy}>Ask</Button>
          </form>
        </div>
      </section>

      <p className="lab-footer pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 font-mono text-[10px] text-muted-foreground">Drag to orbit · scroll to zoom · 0-D model with Bosch-Hale D-T reactivity — not an engineering reactor code</p>
    </div>
  );
}

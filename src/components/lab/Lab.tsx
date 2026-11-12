import { useEffect, useRef, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Reactor, type SceneState } from "./Reactor";
import { DEFAULTS, derive, step, IGNITION_TRIPLE, KELVIN_PER_KEV, type Params, type Snapshot } from "@/lib/physics";
import { askAgent } from "@/lib/ai.functions";

const PRESETS: Record<string, Partial<Params>> = {
  "ITER baseline": { TkeV: 10, n20: 1.0, B: 5.3, tauE: 3.7, Pheat: 50, volume: 830 },
  "JET 1997": { TkeV: 8, n20: 0.4, B: 3.8, tauE: 0.9, Pheat: 25, volume: 90 },
  "Ignition attempt": { TkeV: 15, n20: 1.5, B: 6, tauE: 5, Pheat: 30, volume: 830 },
};

const CTRL: { key: keyof Params; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: "TkeV", label: "Initial ion temperature", min: 1, max: 60, step: 0.5, unit: "keV" },
  { key: "n20", label: "Plasma density", min: 0.1, max: 3, step: 0.05, unit: "×10²⁰ m⁻³" },
  { key: "B", label: "Toroidal field", min: 1, max: 12, step: 0.1, unit: "T" },
  { key: "tauE", label: "Confinement time τE", min: 0.1, max: 10, step: 0.1, unit: "s" },
  { key: "Pheat", label: "External heating", min: 0, max: 150, step: 1, unit: "MW" },
  { key: "volume", label: "Plasma volume", min: 10, max: 1500, step: 10, unit: "m³" },
  { key: "duration", label: "Simulation duration", min: 2, max: 60, step: 1, unit: "s" },
];

const AGENTS = [
  ["plasma", "Plasma AI"], ["fusion", "Fusion AI"], ["magnetic", "Magnetic AI"],
  ["physics", "Physics AI"], ["experiment", "Experiment AI"], ["research", "Research AI"],
] as const;

const fmt = (v: number, d = 2) => (Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-2 && v !== 0) ? v.toExponential(d) : v.toFixed(d));

type Msg = { role: "user" | "assistant"; content: string };
type Run = { id: number; label: string; peakQ: number; peakT: number; peakPfus: number };

export function Lab() {
  const [p, setP] = useState<Params>(DEFAULTS);
  const [qm, setQm] = useState(1);
  const [showField, setShowField] = useState(true);
  const [running, setRunning] = useState(false);
  const [data, setData] = useState<Snapshot[]>([derive(0, DEFAULTS.TkeV, DEFAULTS)]);
  const [runs, setRuns] = useState<Run[]>([]);
  const scene = useRef<SceneState>({ TkeV: p.TkeV, B: p.B, qm, n20: p.n20, showField });
  const sim = useRef({ t: 0, T: p.TkeV });

  useEffect(() => { Object.assign(scene.current, { B: p.B, qm, n20: p.n20, showField }); }, [p, qm, showField]);

  const reset = (np = p) => { sim.current = { t: 0, T: np.TkeV }; scene.current.TkeV = np.TkeV; setData([derive(0, np.TkeV, np)]); };

  useEffect(() => {
    if (!running) return;
    const DT = 0.02; // s, fixed timestep
    const id = setInterval(() => {
      const s = sim.current;
      const batch: Snapshot[] = [];
      for (let k = 0; k < 5; k++) { s.T = step(s.T, p, DT); s.t += DT; }
      batch.push(derive(s.t, s.T, p));
      scene.current.TkeV = s.T;
      setData((d) => [...d, ...batch]);
      if (s.t >= p.duration) {
        setRunning(false);
        setData((d) => {
          setRuns((r) => [{ id: Date.now(), label: `Run ${r.length + 1} · ${p.B}T · τE ${p.tauE}s`, peakQ: Math.max(...d.map((x) => x.Q)), peakT: Math.max(...d.map((x) => x.TkeV)), peakPfus: Math.max(...d.map((x) => x.Pfus)) }, ...r].slice(0, 8));
          return d;
        });
      }
    }, 50);
    return () => clearInterval(id);
  }, [running, p]);

  const cur = data[data.length - 1] ?? derive(0, p.TkeV, p);
  const update = (k: keyof Params, v: number) => { const np = { ...p, [k]: v }; setP(np); if (!running) reset(np); };

  // AI
  const [agent, setAgent] = useState<string>("physics");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    const history = msgs.slice(-10);
    setMsgs((m) => [...m, { role: "user", content: question }]); setQ(""); setBusy(true);
    const context = `Params: ${JSON.stringify(p)}, q/m scale ${qm}. Current t=${cur.t.toFixed(2)}s, T=${cur.TkeV.toFixed(2)} keV, P_fus=${cur.Pfus.toFixed(1)} MW, P_alpha=${cur.Palpha.toFixed(1)} MW, P_brem=${cur.Pbrem.toFixed(1)} MW, P_loss=${cur.Ploss.toFixed(1)} MW, Q=${cur.Q.toFixed(2)}, beta=${(cur.beta * 100).toFixed(2)}%, nTτ=${cur.tripleProduct.toExponential(2)} keV·s/m³. Past runs: ${JSON.stringify(runs.slice(0, 4))}`;
    try { const r = await askAgent({ data: { agent, question, context, history } }); setMsgs((m) => [...m, { role: "assistant", content: r.text }]); }
    catch { setMsgs((m) => [...m, { role: "assistant", content: "Couldn't reach the AI. Try again." }]); }
    finally { setBusy(false); }
  };

  const ignition = cur.tripleProduct / IGNITION_TRIPLE;

  return (
    <div className="relative h-screen w-full overflow-hidden bg-background text-foreground">
      <Reactor state={scene} />

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-5">
        <div>
          <h1 className="font-display text-2xl tracking-tight">NUCLEUS<span className="text-primary"> X</span></h1>
          <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Tokamak fusion laboratory · educational model</p>
        </div>
        <div className="pointer-events-auto flex gap-2 font-mono text-xs">
          <a href="/hive" className="rounded border border-primary bg-card/70 px-3 py-1.5 text-primary backdrop-blur">Hive engine →</a>
          {Object.keys(PRESETS).map((k) => (
            <button key={k} onClick={() => { const np = { ...p, ...PRESETS[k] } as Params; setP(np); setRunning(false); reset(np); }} className="rounded border border-border bg-card/70 px-3 py-1.5 backdrop-blur hover:border-primary">{k}</button>
          ))}
        </div>
      </header>

      {/* Controls */}
      <aside className="absolute left-5 top-24 bottom-5 w-72 overflow-y-auto rounded-lg border border-border bg-card/75 p-4 backdrop-blur-md">
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Parameters</h2>
        <div className="space-y-4">
          {CTRL.map((c) => (
            <div key={c.key}>
              <div className="mb-1.5 flex justify-between text-xs"><span>{c.label}</span><span className="font-mono text-primary">{p[c.key]} {c.unit}</span></div>
              <Slider min={c.min} max={c.max} step={c.step} value={[p[c.key]]} onValueChange={([v]) => update(c.key, v ?? p[c.key])} />
            </div>
          ))}
          <div>
            <div className="mb-1.5 flex justify-between text-xs"><span>Ion charge/mass (gyro view)</span><span className="font-mono text-primary">{qm.toFixed(1)}×</span></div>
            <Slider min={0.2} max={4} step={0.1} value={[qm]} onValueChange={([v]) => setQm(v ?? 1)} />
          </div>
          <label className="flex items-center justify-between text-xs">Magnetic field lines <Switch checked={showField} onCheckedChange={setShowField} /></label>
          <div className="flex gap-2 pt-1">
            <Button className="flex-1" onClick={() => { if (cur.t >= p.duration) reset(); setRunning((r) => !r); }}>{running ? "Pause" : cur.t > 0 && cur.t < p.duration ? "Resume" : "Run experiment"}</Button>
            <Button variant="outline" onClick={() => { setRunning(false); reset(); }}>Reset</Button>
          </div>
        </div>
        {runs.length > 0 && (
          <div className="mt-5">
            <h2 className="mb-2 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Experiment history</h2>
            <div className="space-y-1.5 font-mono text-[11px]">
              {runs.map((r) => (<div key={r.id} className="rounded border border-border p-2"><div className="text-foreground">{r.label}</div><div className="text-muted-foreground">Q {fmt(r.peakQ)} · T {fmt(r.peakT, 1)} keV · {fmt(r.peakPfus, 0)} MW</div></div>))}
            </div>
          </div>
        )}
      </aside>

      {/* Dashboard */}
      <section className="absolute right-5 top-24 w-[380px] space-y-3">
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
          {cur.beta > 0.05 && <p className="mt-2 text-[11px] text-destructive">β above ~5% — likely beyond the Troyon stability limit.</p>}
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
        <div className="flex h-[calc(100vh-30rem)] min-h-56 flex-col rounded-md border border-border bg-card/80 backdrop-blur-md">
          <div className="flex flex-wrap gap-1 border-b border-border p-2">
            {AGENTS.map(([id, name]) => (
              <button key={id} onClick={() => setAgent(id)} className={`rounded px-2 py-1 font-mono text-[10px] uppercase tracking-wider ${agent === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{name}</button>
            ))}
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs leading-relaxed">
            {msgs.length === 0 && (
              <div className="space-y-1.5">
                {["Explain what's happening in my plasma right now", "How can I reach ignition with these settings?", "Compare my last runs"].map((s) => (
                  <button key={s} onClick={() => ask(s)} className="block w-full rounded border border-border p-2 text-left text-muted-foreground hover:border-primary hover:text-foreground">{s}</button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => (<div key={i} className={`whitespace-pre-wrap rounded p-2 ${m.role === "user" ? "ml-6 bg-secondary" : "mr-2 border border-border"}`}>{m.content}</div>))}
            {busy && <div className="animate-pulse font-mono text-muted-foreground">analyzing…</div>}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="flex gap-2 border-t border-border p-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask the AI scientist…" className="flex-1 rounded border border-input bg-background/60 px-2 py-1.5 text-xs outline-none focus:border-primary" />
            <Button size="sm" disabled={busy}>Ask</Button>
          </form>
        </div>
      </section>

      <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 font-mono text-[10px] text-muted-foreground">Drag to orbit · scroll to zoom · 0-D model with Bosch-Hale D-T reactivity — not an engineering reactor code</p>
    </div>
  );
}

// Server-only: one hive cycle against the database. Free to run — pure computation, no AI calls.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { VARS, bounds, MODEL_VERSION, type Design } from "./model";
import { buildReport, defaultFactors, runCycle, seedPopulation, techOf, type Bot, type HiveFactors } from "./engine";
import { auditDesign, pareto, scientificReport } from "./science";
import { runDiscovery, type LedgerEntry } from "./discovery";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabaseAdmin as any;

async function checked(operation: PromiseLike<{ error: unknown }>) {
  const result = await operation;
  if (result.error) throw result.error;
}

async function loadBots(): Promise<Bot[]> {
  const out: Bot[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("hive_bots").select("*").eq("active", true).order("created_at").range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

export async function runHiveCycle(trigger: string) {
  const now = new Date();
  const { data: locked, error: lockErr } = await db.from("hive_state")
    .update({ lock_until: new Date(now.getTime() + 55_000).toISOString() })
    .eq("id", 1).lt("lock_until", now.toISOString()).select().maybeSingle();
  if (lockErr) throw lockErr;
  if (!locked) return { skipped: "another cycle is running" };
  if (locked.status === "paused") {
    await db.from("hive_state").update({ lock_until: "epoch" }).eq("id", 1);
    return { skipped: "paused" };
  }
  try {
    let bots = await loadBots();
    if (bots.length === 0) {
      const seed = seedPopulation(Date.now());
      for (let i = 0; i < seed.length; i += 500) { const { error } = await db.from("hive_bots").insert(seed.slice(i, i + 500)); if (error) throw error; }
      bots = await loadBots();
    }
    const cycle = locked.cycle + 1;
    const versionChanged = locked.best?.metrics?.modelVersion !== MODEL_VERSION;
    const factors: HiveFactors = versionChanged ? defaultFactors() : { ...defaultFactors(), ...(locked.factors ?? {}) };
    if (versionChanged) for (const bot of bots) { bot.best_score = -1e9; bot.best_pos = [...bot.pos]; bot.stagnation = 0; }
    const tech = techOf(factors);
    const prevDesign: Design | undefined = versionChanged ? undefined : locked.best?.design;
    const prevBest = prevDesign ? { score: locked.best.score as number, pos: VARS.map((v) => { const [lo, hi] = bounds(tech)[v]; return (prevDesign[v] - lo) / (hi - lo); }) } : null;

    const seed = (Date.now() ^ (cycle * 2654435761)) >>> 0;
    const input = { seed, factors: structuredClone(factors), prevBest, bots: structuredClone(bots) };
    const res = runCycle(cycle, bots, factors, prevBest, seed);

    const rows = res.bots.map((b) => ({ id: b.id, name: b.name, role: b.role, colony: b.colony, strategy: b.strategy, pos: b.pos, vel: b.vel, best_pos: b.best_pos, best_score: b.best_score, experiments: b.experiments, stagnation: b.stagnation, generation: b.generation, parent_id: b.parent_id, active: b.active }));
    for (let i = 0; i < rows.length; i += 500) { const { error } = await db.from("hive_bots").upsert(rows.slice(i, i + 500)); if (error) throw error; }
    if (res.spawned.length) { const { error } = await db.from("hive_bots").insert(res.spawned); if (error) throw error; }

    const experimentRows = res.experiments.map((e, index) => ({ cycle, bot_id: e.bot_id, bot_name: e.bot_name, colony: e.colony, params: e.params,
      metrics: { ...e.metrics, specialistReview: e.review, experimentId: `m${MODEL_VERSION}-c${cycle}-s${seed}-e${index}`, seed, timestepS: 0.05, durationS: 40, initialTkeV: 5 }, score: e.score }));
    for (let i = 0; i < experimentRows.length; i += 250) await checked(db.from("hive_experiments").insert(experimentRows.slice(i, i + 250)));
    if (res.messages.length) await checked(db.from("hive_messages").insert(res.messages.map((m) => ({ ...m, cycle }))));
    const report = buildReport(cycle, res, versionChanged ? null : locked.best?.score ?? null);
    const scientific = res.globalBest ? auditDesign(res.globalBest.design, res.globalBest.metrics, tech) : null;
    const reportId = `m${MODEL_VERSION}-c${cycle}-s${seed}-best`;
    const discovery = runDiscovery(cycle, res.experiments, res.globalBest, tech, seed);
    await saveLedger(cycle, discovery.entries);
    await checked(db.from("hive_reports").upsert({ cycle, title: report.title, body: `${report.body}${scientific ? `\n\n${scientificReport(reportId, scientific, now.toISOString())}` : ""}`, data: {
      scientific, collaboration: res.collaboration, discoveryPipeline: discovery, reportId, replayInput: input, pareto: pareto(experimentRows).map(e => ({ params: e.params, metrics: e.metrics, score: e.score })),
      discoveries: res.discoveries, modelVersion: MODEL_VERSION, stats: res.stats, best: res.globalBest, spawned: res.spawned.length, retired: res.retired.length, sensitivity: res.factors.sensitivity, sigma: res.factors.sigma, hts: res.factors.hts, trigger,
    } }, { onConflict: "cycle" }));

    await checked(db.from("hive_state").update({
      cycle, best: res.globalBest, factors: res.factors,
      discoveries: [...(locked.discoveries ?? []), ...res.discoveries],
      total_experiments: Number(locked.total_experiments) + res.stats.experiments,
      last_run_at: new Date().toISOString(), last_error: null, lock_until: "epoch", updated_at: new Date().toISOString(),
    }).eq("id", 1));
    return { cycle, experiments: res.stats.experiments, best: res.globalBest?.score };
  } catch (e) {
    console.error("hive cycle failed", e);
    await db.from("hive_state").update({ lock_until: "epoch", last_error: String((e as Error)?.message ?? e).slice(0, 500) }).eq("id", 1);
    throw e;
  }
}

// Persistent ledger: same key accumulates tests/failures and history; refuted results are kept.
async function saveLedger(cycle: number, entries: LedgerEntry[]) {
  if (!entries.length) return;
  const { data: prev, error } = await db.from("hive_ledger").select("key,tests,failures,history,first_cycle").in("key", entries.map((e) => e.key));
  if (error) throw error;
  const map = new Map((prev ?? []).map((p: { key: string }) => [p.key, p]));
  const rows = entries.map((e) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p: any = map.get(e.key);
    const failed = e.status === "REFUTED" || e.evidence.some((x) => x.passed === false);
    const history = [...(p?.history ?? []), { cycle, status: e.status }].slice(-200);
    return { key: e.key, kind: e.kind, statement: e.statement, status: e.status, domain: e.domain, variables: e.variables, links: e.links,
      detail: { evidence: e.evidence, uncertainty: e.uncertainty, assumptions: e.assumptions, units: e.units, conditions: e.conditions },
      history, tests: (p?.tests ?? 0) + 1, failures: (p?.failures ?? 0) + (failed ? 1 : 0), first_cycle: p?.first_cycle ?? cycle, last_cycle: cycle, updated_at: new Date().toISOString() };
  });
  await checked(db.from("hive_ledger").upsert(rows));
}

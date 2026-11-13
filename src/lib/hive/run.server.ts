// Server-only: one hive cycle against the database. Free to run — pure computation, no AI calls.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { VARS, bounds, MODEL_VERSION, type Design } from "./model";
import { buildReport, defaultFactors, runCycle, seedPopulation, techOf, type Bot, type HiveFactors } from "./engine";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabaseAdmin as any;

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

    const res = runCycle(cycle, bots, factors, prevBest, (Date.now() ^ (cycle * 2654435761)) >>> 0);

    const rows = res.bots.map((b) => ({ id: b.id, name: b.name, role: b.role, colony: b.colony, strategy: b.strategy, pos: b.pos, vel: b.vel, best_pos: b.best_pos, best_score: b.best_score, experiments: b.experiments, stagnation: b.stagnation, generation: b.generation, parent_id: b.parent_id, active: b.active }));
    for (let i = 0; i < rows.length; i += 500) { const { error } = await db.from("hive_bots").upsert(rows.slice(i, i + 500)); if (error) throw error; }
    if (res.spawned.length) { const { error } = await db.from("hive_bots").insert(res.spawned); if (error) throw error; }

    const top = [...res.experiments].sort((a, b) => b.score - a.score).slice(0, 30)
      .map((e) => ({ cycle, bot_id: e.bot_id, bot_name: e.bot_name, colony: e.colony, params: e.params, metrics: e.metrics, score: e.score }));
    await db.from("hive_experiments").insert(top);
    if (res.messages.length) await db.from("hive_messages").insert(res.messages.slice(0, 40).map((m) => ({ ...m, cycle })));
    const report = buildReport(cycle, res, versionChanged ? null : locked.best?.score ?? null);
    await db.from("hive_reports").insert({ cycle, title: report.title, body: report.body, data: {
      discoveries: res.discoveries, modelVersion: MODEL_VERSION, stats: res.stats, best: res.globalBest, spawned: res.spawned.length, retired: res.retired.length, sensitivity: res.factors.sensitivity, sigma: res.factors.sigma, hts: res.factors.hts, trigger,
    } });
    await db.from("hive_experiments").delete().lt("cycle", cycle - 500);
    await db.from("hive_messages").delete().lt("cycle", cycle - 300);

    await db.from("hive_state").update({
      cycle, best: res.globalBest, factors: res.factors,
      discoveries: [...(locked.discoveries ?? []), ...res.discoveries],
      total_experiments: Number(locked.total_experiments) + res.stats.experiments,
      last_run_at: new Date().toISOString(), last_error: null, lock_until: "epoch", updated_at: new Date().toISOString(),
    }).eq("id", 1);
    return { cycle, experiments: res.stats.experiments, best: res.globalBest?.score };
  } catch (e) {
    console.error("hive cycle failed", e);
    await db.from("hive_state").update({ lock_until: "epoch", last_error: String((e as Error)?.message ?? e).slice(0, 500) }).eq("id", 1);
    throw e;
  }
}

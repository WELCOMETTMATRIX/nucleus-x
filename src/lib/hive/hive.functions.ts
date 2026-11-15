import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Hive tables are not readable directly by browsers; these server functions expose
// only the columns the dashboard needs, with bounded result sizes.
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return supabaseAdmin as any;
}

export const getHiveDashboard = createServerFn({ method: "GET" }).handler(async () => {
  const db = await admin();
  const [state, reports, messages, top, ...roles] = await Promise.all([
    db.from("hive_state").select("id,cycle,status,best,factors,discoveries,total_experiments,last_run_at,last_error,updated_at").eq("id", 1).maybeSingle(),
    db.from("hive_reports").select("cycle,title,body,data,created_at").order("cycle", { ascending: false }).limit(120),
    db.from("hive_messages").select("id,cycle,from_name,from_role,colony,kind,content,created_at").order("id", { ascending: false }).limit(40),
    db.from("hive_experiments").select("cycle,bot_name,colony,params,metrics,score").eq("metrics->>modelVersion", "2").order("score", { ascending: false }).limit(10),
    ...["worker", "scout", "analyst", "manager"].map((r) => db.from("hive_bots").select("id", { count: "exact", head: true }).eq("active", true).eq("role", r)),
  ]);
  for (const result of [state, reports, messages, top, ...roles]) if (result.error) { console.error(result.error); throw new Error("Could not load hive data"); }
  return {
    state: state.data, reports: reports.data ?? [], messages: messages.data ?? [], top: top.data ?? [],
    roles: { worker: roles[0]?.count ?? 0, scout: roles[1]?.count ?? 0, analyst: roles[2]?.count ?? 0, manager: roles[3]?.count ?? 0 },
  };
});

export const getHiveReportsPage = createServerFn({ method: "GET" })
  .inputValidator(z.object({ from: z.number().int().min(0).max(10_000_000), maxCycle: z.number().int().min(0).max(100_000_000) }))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: rows, error } = await db.from("hive_reports").select("cycle,title,body,data").lte("cycle", data.maxCycle)
      .order("cycle", { ascending: false }).range(data.from, data.from + 499);
    if (error) { console.error(error); throw new Error("Could not load reports"); }
    return rows ?? [];
  });

export const getHiveLedger = createServerFn({ method: "GET" }).handler(async () => {
  const db = await admin();
  const { data, error } = await db.from("hive_ledger").select("key,kind,statement,status,domain,variables,links,detail,history,tests,failures,first_cycle,last_cycle").order("last_cycle", { ascending: false }).limit(200);
  if (error) { console.error(error); throw new Error("Could not load ledger"); }
  return data ?? [];
});

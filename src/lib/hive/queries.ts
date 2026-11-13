import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const hiveQuery = queryOptions({
  queryKey: ["hive"],
  refetchInterval: 15_000,
  queryFn: async () => {
    const [state, reports, messages, top, ...roles] = await Promise.all([
      supabase.from("hive_state").select("*").eq("id", 1).maybeSingle(),
      supabase.from("hive_reports").select("cycle,title,body,data,created_at").order("cycle", { ascending: false }).limit(120),
      supabase.from("hive_messages").select("*").order("id", { ascending: false }).limit(40),
      supabase.from("hive_experiments").select("cycle,bot_name,colony,params,metrics,score").eq("metrics->>modelVersion", "2").order("score", { ascending: false }).limit(10),
      ...["worker", "scout", "analyst", "manager"].map((r) => supabase.from("hive_bots").select("id", { count: "exact", head: true }).eq("active", true).eq("role", r)),
    ]);
    for (const result of [state, reports, messages, top, ...roles]) if (result.error) throw result.error;
    return {
      state: state.data, reports: reports.data ?? [], messages: messages.data ?? [], top: top.data ?? [],
      roles: { worker: roles[0]?.count ?? 0, scout: roles[1]?.count ?? 0, analyst: roles[2]?.count ?? 0, manager: roles[3]?.count ?? 0 },
    };
  },
});

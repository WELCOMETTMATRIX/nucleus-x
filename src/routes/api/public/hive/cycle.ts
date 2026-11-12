import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/hive/cycle")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { runHiveCycle } = await import("@/lib/hive/run.server");
        try { return Response.json(await runHiveCycle("schedule")); }
        catch { return Response.json({ error: "cycle failed" }, { status: 500 }); }
      },
    },
  },
});

import { createServerFn } from "@tanstack/react-start";

export const runCycleNow = createServerFn({ method: "POST" }).handler(async () => {
  const { runHiveCycle } = await import("./run.server");
  return runHiveCycle("manual");
});

import { queryOptions } from "@tanstack/react-query";
import { getHiveDashboard } from "./hive.functions";

export const hiveQuery = queryOptions({
  queryKey: ["hive"],
  refetchInterval: 15_000,
  queryFn: () => getHiveDashboard(),
});

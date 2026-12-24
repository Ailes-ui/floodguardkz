import { queryOptions } from "@tanstack/react-query";
import { getMonitoring } from "./monitoring.functions";
export const monitoringQuery = (station = "", before?: string, beforeId?: string) => queryOptions({
  queryKey: ["sensor-monitoring", station, before, beforeId],
  queryFn: () => getMonitoring({ data: { station, ...(before ? { before } : {}), ...(beforeId ? { beforeId } : {}) } }),
  staleTime: 0,
});

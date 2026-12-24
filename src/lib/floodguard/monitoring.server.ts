import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
const stationSchema = z.object({ id: z.string(), name: z.string(), latitude: z.number().nullable(), longitude: z.number().nullable(), warning_level: z.number().nullable(), critical_level: z.number().nullable(), water_level: z.number().nullable(), measured_at: z.string().nullable(), signal_status: z.string().nullable(), sensor_status: z.string().nullable() });
const snapshotSchema = z.object({ stations: z.array(stationSchema), station: z.string(), hourly: z.array(z.object({ hour: z.string(), water_level: z.number(), samples: z.number() })) });
export async function readMonitoring(input: { station: string; before?: string | undefined; beforeId?: string | undefined }) {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  const client = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (url, init) => { const headers = new Headers(init?.headers); if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization"); headers.set("apikey", key); return fetch(url, { ...init, headers }); } },
  });
  const { data, error } = await client.rpc("public_monitoring", { p_station: input.station });
  const parsed = snapshotSchema.safeParse(data);
  if (error || !parsed.success) return { stations: [], hourly: [], station: "", error: "Реальные показания временно недоступны. Повторите попытку." };
  return { ...parsed.data, error: null };
}

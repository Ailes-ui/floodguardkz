import { readingSchema, validReadingTime } from "./readings";
export async function ingestReading(request: Request) {
  const token = request.headers.get("Authorization")?.match(/^Bearer ([A-Za-z0-9_-]{32,256})$/)?.[1];
  if (!token) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!request.headers.get("Content-Type")?.includes("application/json")) return Response.json({ error: "json_required" }, { status: 415 });
  // Read bounded chunks; Content-Length alone is not trustworthy.
  const reader = request.body?.getReader();
  if (!reader) return Response.json({ error: "invalid_payload" }, { status: 400 });
  let size = 0; const chunks: Uint8Array[] = [];
  while (true) {
    const part = await reader.read(); if (part.done) break;
    size += part.value.byteLength;
    if (size > 4096) { await reader.cancel(); return Response.json({ error: "payload_too_large" }, { status: 413 }); }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let input: unknown;
  try { input = JSON.parse(new TextDecoder().decode(bytes)); } catch { return Response.json({ error: "invalid_payload" }, { status: 400 }); }
  const parsed = readingSchema.safeParse(input);
  if (!parsed.success || !validReadingTime(parsed.data.measured_at, Date.now())) return Response.json({ error: "invalid_payload" }, { status: 400 });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const r = parsed.data;
  const { data, error } = await supabaseAdmin.rpc("accept_sensor_reading", { p_station_id: r.station_id, p_token_hash: hash, p_water_level: r.water_level, p_measured_at: r.measured_at, p_signal_status: r.signal_status, p_sensor_status: r.sensor_status });
  if (error) { console.error("Sensor ingestion failed", error.code); return Response.json({ error: "unavailable" }, { status: 503 }); }
  if (data === "unauthorized") return Response.json({ error: "unauthorized" }, { status: 401 });
  if (data === "rate_limited") return Response.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": "10" } });
  if (data === "invalid_time") return Response.json({ error: "invalid_time" }, { status: 400 });
  return Response.json({ status: data }, { status: data === "accepted" ? 201 : 200 });
}

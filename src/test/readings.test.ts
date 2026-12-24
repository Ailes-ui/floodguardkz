import { describe, expect, it, vi, beforeEach } from "vitest";
import { connectionStatus, readingSchema, validReadingTime } from "@/lib/floodguard/readings";
import { data } from "@/lib/floodguard/data";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc } }));
import { ingestReading } from "@/lib/floodguard/ingest.server";
const payload = () => ({ station_id: "TEST_ONLY", water_level: 178, measured_at: new Date().toISOString(), signal_status: "online", sensor_status: "ok" });
const request = (body: unknown, token = "a".repeat(40)) => new Request("https://test.invalid/api/public/sensor-readings", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
beforeEach(() => { rpc.mockReset(); });
describe("measurement provenance and validation", () => {
  it("demo chart covers 24 hours and stays demo", () => { expect(data.isDemo).toBe(true); expect(data.series("normal")).toHaveLength(25); });
  it("rejects invalid levels and injected extra fields", () => { expect(readingSchema.safeParse({ ...payload(), water_level: -1 }).success).toBe(false); expect(readingSchema.safeParse({ ...payload(), is_demo: true }).success).toBe(false); });
  it("rejects readings outside the bounded time window", () => { const now=Date.now(); expect(validReadingTime(new Date(now-86400001).toISOString(),now)).toBe(false); expect(validReadingTime(new Date(now+300001).toISOString(),now)).toBe(false); });
  it("no reading is never shown as online", () => { expect(connectionStatus({ measured_at: null, signal_status: "online" }, Date.now())).toBe("Нет показаний"); });
  it("marks stale readings instead of current", () => { const now=Date.now(); expect(connectionStatus({ measured_at: new Date(now-900001).toISOString(), signal_status: "online" }, now)).toBe("Нет свежих данных"); });
});
describe("protected ingestion", () => {
  it("rejects requests without a credential before touching storage", async () => { expect((await ingestReading(request(payload(), ""))).status).toBe(401); expect(rpc).not.toHaveBeenCalled(); });
  it("rejects wrong credentials without writing", async () => { rpc.mockResolvedValue({data:"unauthorized",error:null}); expect((await ingestReading(request(payload()))).status).toBe(401); });
  it("accepts only via station-specific hash and atomic operation", async () => { rpc.mockResolvedValue({ data: "accepted", error: null }); const r=await ingestReading(request(payload())); expect(r.status).toBe(201); expect(rpc).toHaveBeenCalledWith("accept_sensor_reading", expect.objectContaining({ p_station_id: "TEST_ONLY", p_token_hash: expect.stringMatching(/^[a-f0-9]{64}$/) })); expect(rpc.mock.calls[0]?.[1].p_token_hash).not.toBe("a".repeat(40)); });
  it("returns duplicate without creating another reading", async () => { rpc.mockResolvedValue({data:"duplicate",error:null}); expect(await (await ingestReading(request(payload()))).json()).toEqual({status:"duplicate"}); });
  it("honours persisted station rate limit", async () => { rpc.mockResolvedValue({data:"rate_limited",error:null}); const r=await ingestReading(request(payload())); expect(r.status).toBe(429); expect(r.headers.get("Retry-After")).toBe("10"); });
  it("rejects oversized bodies before storage", async () => { expect((await ingestReading(request({ content: "x".repeat(5000) }))).status).toBe(413); expect(rpc).not.toHaveBeenCalled(); });
});

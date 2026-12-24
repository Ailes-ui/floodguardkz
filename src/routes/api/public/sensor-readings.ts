import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/sensor-readings")({
  server: { handlers: { POST: async ({ request }) => {
    const { ingestReading } = await import("@/lib/floodguard/ingest.server");
    return ingestReading(request);
  } } },
});

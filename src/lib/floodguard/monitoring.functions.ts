import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
export const getMonitoring = createServerFn({ method: "GET" })
  .inputValidator(z.object({ station: z.string().regex(/^[A-Za-z0-9_-]{0,64}$/).default(""), before: z.string().datetime({ offset: true }).optional(), beforeId: z.string().uuid().optional() }))
  .handler(async ({ data }) => {
    const { readMonitoring } = await import("./monitoring.server");
    return readMonitoring(data);
  });

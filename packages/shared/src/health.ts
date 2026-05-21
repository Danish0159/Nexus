import { z } from "zod";

/** Per-dependency probe result used by API and worker health endpoints. */
export const healthCheckStatusSchema = z.enum(["ok", "degraded", "error"]);

export const healthCheckResponseSchema = z.object({
  status: healthCheckStatusSchema,
  service: z.string(),
  timestamp: z.string().datetime(),
  checks: z.record(healthCheckStatusSchema),
  version: z.string().optional(),
});

export type HealthCheckStatus = z.infer<typeof healthCheckStatusSchema>;
export type HealthCheckResponse = z.infer<typeof healthCheckResponseSchema>;

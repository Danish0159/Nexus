import { z } from "zod";

/** Single BullMQ queue for this app (notifications + scheduled stats). */
export const WORKSPACE_QUEUE = "workspace";

export const jobNames = {
  notify: "notify",
  statsRollup: "stats-rollup",
} as const;

export const notifyJobDataSchema = z.object({
  kind: z.enum(["comment", "assign"]),
  ticketId: z.string(),
  title: z.string(),
  actorEmail: z.string(),
  assigneeEmail: z.string().optional(),
});

export type NotifyJobData = z.infer<typeof notifyJobDataSchema>;

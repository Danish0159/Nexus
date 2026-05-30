import { z } from "zod";

/** Single BullMQ queue for this app (notifications + scheduled stats). */
export const WORKSPACE_QUEUE = "workspace";

export const jobNames = {
  notify: "notify",
  statsRollup: "stats-rollup",
  processAttachment: "process-attachment",
} as const;

export const notifyJobDataSchema = z.object({
  kind: z.enum(["comment", "assign"]),
  ticketId: z.string(),
  title: z.string(),
  actorEmail: z.string(),
  assigneeEmail: z.string().optional(),
});

export type NotifyJobData = z.infer<typeof notifyJobDataSchema>;

export const processAttachmentJobDataSchema = z.object({
  attachmentId: z.string(),
  ticketId: z.string(),
  filename: z.string(),
  mimeType: z.string(),
});

export type ProcessAttachmentJobData = z.infer<typeof processAttachmentJobDataSchema>;

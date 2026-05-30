import { z } from "zod";
import { orgRoleSchema } from "./domain.js";

export const attachmentSchema = z.object({
  id: z.string(),
  ticketId: z.string(),
  uploadedById: z.string(),
  uploadedByEmail: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  createdAt: z.string(),
});

export const attachmentsResponseSchema = z.object({
  role: orgRoleSchema,
  attachments: z.array(attachmentSchema),
});

export const createAttachmentResponseSchema = z.object({
  attachment: attachmentSchema,
});

export type Attachment = z.infer<typeof attachmentSchema>;
export type AttachmentsResponse = z.infer<typeof attachmentsResponseSchema>;

import { z } from "zod";

export const ticketActivityTypeSchema = z.enum(["comment", "update"]);

export const ticketActivityEventSchema = z.object({
  type: ticketActivityTypeSchema,
  ticketId: z.string(),
  at: z.string(),
  actorEmail: z.string(),
  summary: z.string(),
});

export type TicketActivityType = z.infer<typeof ticketActivityTypeSchema>;
export type TicketActivityEvent = z.infer<typeof ticketActivityEventSchema>;

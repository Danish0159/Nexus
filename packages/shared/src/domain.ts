import { z } from "zod";

export const orgRoleSchema = z.enum(["OWNER", "ADMIN", "MEMBER", "VIEWER"]);
export type OrgRole = z.infer<typeof orgRoleSchema>;

export const ticketStatusSchema = z.enum(["OPEN", "IN_PROGRESS", "CLOSED"]);
export type TicketStatus = z.infer<typeof ticketStatusSchema>;

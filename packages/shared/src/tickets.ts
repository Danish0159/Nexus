import { z } from "zod";
import { orgRoleSchema, ticketStatusSchema } from "./domain.js";

export const ticketSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  title: z.string(),
  body: z.string(),
  status: ticketStatusSchema,
  assigneeId: z.string().nullable(),
  assigneeEmail: z.string().nullable(),
  createdById: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  closedAt: z.string().nullable(),
});

export const ticketListItemSchema = ticketSchema.pick({
  id: true,
  projectId: true,
  title: true,
  status: true,
  assigneeEmail: true,
  updatedAt: true,
});

export const createTicketBodySchema = z.object({
  title: z.string().min(1).max(200),
  body: z.string().min(1).max(10_000),
  assigneeId: z.string().optional(),
});

export const updateTicketBodySchema = z.object({
  title: z.string().min(1).max(200).optional(),
  body: z.string().min(1).max(10_000).optional(),
  status: ticketStatusSchema.optional(),
  assigneeId: z.string().nullable().optional(),
});

export const commentSchema = z.object({
  id: z.string(),
  ticketId: z.string(),
  authorId: z.string(),
  authorEmail: z.string(),
  body: z.string(),
  createdAt: z.string(),
});

export const createCommentBodySchema = z.object({
  body: z.string().min(1).max(5_000),
});

export const ticketListResponseSchema = z.object({
  role: orgRoleSchema,
  tickets: z.array(ticketListItemSchema),
  nextCursor: z.string().nullable(),
  _debug: z
    .object({
      n1Mode: z.enum(["fixed", "bad"]),
      extraQueries: z.number(),
    })
    .optional(),
});

export const ticketDetailResponseSchema = z.object({
  role: orgRoleSchema,
  ticket: ticketSchema,
});

export const commentsResponseSchema = z.object({
  role: orgRoleSchema,
  comments: z.array(commentSchema),
});

export type Ticket = z.infer<typeof ticketSchema>;
export type TicketListItem = z.infer<typeof ticketListItemSchema>;
export type Comment = z.infer<typeof commentSchema>;
export type TicketListResponse = z.infer<typeof ticketListResponseSchema>;
export type TicketDetailResponse = z.infer<typeof ticketDetailResponseSchema>;
export type CommentsResponse = z.infer<typeof commentsResponseSchema>;

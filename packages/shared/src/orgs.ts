import { z } from "zod";
import { orgRoleSchema } from "./domain.js";

export const orgSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
});

export const updateOrgBodySchema = z.object({
  name: z.string().min(1).max(100),
});

export const orgMemberSchema = z.object({
  id: z.string(),
  userId: z.string(),
  email: z.string().email(),
  name: z.string().nullable(),
  role: orgRoleSchema,
});

export const updateMemberRoleBodySchema = z.object({
  role: orgRoleSchema,
});

export const projectSchema = z.object({
  id: z.string(),
  orgId: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  version: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createProjectBodySchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
});

export const updateProjectBodySchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
});

export const orgDetailSchema = z.object({
  org: orgSchema,
  role: orgRoleSchema,
});

export const orgMembersResponseSchema = z.object({
  members: z.array(orgMemberSchema),
  role: orgRoleSchema,
});

export const orgProjectsResponseSchema = z.object({
  projects: z.array(projectSchema),
  role: orgRoleSchema,
});

export const orgSummarySchema = z.object({
  role: orgRoleSchema,
  projectCount: z.number().int().nonnegative(),
  ticketCount: z.number().int().nonnegative(),
  memberCount: z.number().int().nonnegative(),
  cached: z.boolean(),
  computedAt: z.string(),
});

export type OrgDetail = z.infer<typeof orgDetailSchema>;
export type OrgSummary = z.infer<typeof orgSummarySchema>;
export type OrgMember = z.infer<typeof orgMemberSchema>;
export type OrgMembersResponse = z.infer<typeof orgMembersResponseSchema>;
export type OrgProjectsResponse = z.infer<typeof orgProjectsResponseSchema>;
export type Project = z.infer<typeof projectSchema>;

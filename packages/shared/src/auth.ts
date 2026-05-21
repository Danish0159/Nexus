import { z } from "zod";
import { orgRoleSchema } from "./domain.js";

export const registerBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1).max(100),
  orgName: z.string().min(1).max(100),
});

export const loginBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const authUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().nullable(),
});

export const orgMembershipSchema = z.object({
  orgId: z.string(),
  orgName: z.string(),
  orgSlug: z.string(),
  role: orgRoleSchema,
});

export const authResponseSchema = z.object({
  accessToken: z.string(),
  user: authUserSchema,
  memberships: z.array(orgMembershipSchema),
});

export const meResponseSchema = z.object({
  user: authUserSchema,
  memberships: z.array(orgMembershipSchema),
});

export const apiErrorSchema = z.object({
  error: z.string(),
});

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;

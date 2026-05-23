import { OrgRole, prisma } from "@workspace/db";
import {
  can,
  createProjectBodySchema,
  orgDetailSchema,
  orgMembersResponseSchema,
  orgProjectsResponseSchema,
  orgSummarySchema,
  projectSchema,
  updateMemberRoleBodySchema,
  updateOrgBodySchema,
} from "@workspace/shared";
import { Router } from "express";
import type { AuthedRequest } from "../auth/middleware.js";
import { requireAuth } from "../auth/middleware.js";
import {
  invalidateOrgSummary,
  readOrgSummaryCache,
  writeOrgSummaryCache,
} from "../lib/org-summary-cache.js";
import { paramString } from "../lib/params.js";
import { getOrgMembership, type OrgMembership } from "../rbac/membership.js";

export const orgsRouter: Router = Router();

orgsRouter.use(requireAuth);

function toProjectDto(p: {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}) {
  return projectSchema.parse({
    ...p,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  });
}

async function requireMember(
  req: AuthedRequest,
  orgId: string,
): Promise<{ membership: OrgMembership } | { error: string; status: number }> {
  const membership = await getOrgMembership(req.userId!, orgId);
  if (!membership) return { error: "Not a member of this organization", status: 403 };
  return { membership };
}

orgsRouter.get("/:orgId/summary", async (req: AuthedRequest, res) => {
  const orgId = paramString(req.params.orgId);
  if (!orgId) {
    res.status(400).json({ error: "Missing orgId" });
    return;
  }
  const member = await requireMember(req, orgId);
  if ("error" in member) {
    res.status(member.status).json({ error: member.error });
    return;
  }
  if (!can(member.membership.role, "org:read")) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  type SummaryPayload = {
    role: typeof member.membership.role;
    projectCount: number;
    ticketCount: number;
    memberCount: number;
    cached: boolean;
    computedAt: string;
  };

  const cached = await readOrgSummaryCache<SummaryPayload>(orgId);
  if (cached) {
    res.json(orgSummarySchema.parse({ ...cached, cached: true }));
    return;
  }

  const [projectCount, ticketCount, memberCount] = await Promise.all([
    prisma.project.count({ where: { orgId } }),
    prisma.ticket.count({ where: { project: { orgId } } }),
    prisma.orgMember.count({ where: { orgId } }),
  ]);

  const payload: SummaryPayload = {
    role: member.membership.role,
    projectCount,
    ticketCount,
    memberCount,
    cached: false,
    computedAt: new Date().toISOString(),
  };

  await writeOrgSummaryCache(orgId, { ...payload, cached: true });
  res.json(orgSummarySchema.parse(payload));
});

orgsRouter.get("/:orgId", async (req: AuthedRequest, res) => {
  const orgId = paramString(req.params.orgId);
  if (!orgId) {
    res.status(400).json({ error: "Missing orgId" });
    return;
  }
  const member = await requireMember(req, orgId);
  if ("error" in member) {
    res.status(member.status).json({ error: member.error });
    return;
  }
  if (!can(member.membership.role, "org:read")) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: orgId },
    select: { id: true, name: true, slug: true },
  });

  res.json(
    orgDetailSchema.parse({
      org,
      role: member.membership.role,
    }),
  );
});

orgsRouter.patch("/:orgId", async (req: AuthedRequest, res) => {
  const orgId = paramString(req.params.orgId);
  if (!orgId) {
    res.status(400).json({ error: "Missing orgId" });
    return;
  }
  const parsed = updateOrgBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }

  const member = await requireMember(req, orgId);
  if ("error" in member) {
    res.status(member.status).json({ error: member.error });
    return;
  }
  if (!can(member.membership.role, "org:update")) {
    res.status(403).json({ error: "Only admin or owner can rename the org" });
    return;
  }

  const org = await prisma.organization.update({
    where: { id: orgId },
    data: { name: parsed.data.name },
    select: { id: true, name: true, slug: true },
  });

  await invalidateOrgSummary(orgId);

  res.json(
    orgDetailSchema.parse({
      org,
      role: member.membership.role,
    }),
  );
});

orgsRouter.get("/:orgId/members", async (req: AuthedRequest, res) => {
  const orgId = paramString(req.params.orgId);
  if (!orgId) {
    res.status(400).json({ error: "Missing orgId" });
    return;
  }
  const member = await requireMember(req, orgId);
  if ("error" in member) {
    res.status(member.status).json({ error: member.error });
    return;
  }
  if (!can(member.membership.role, "member:read")) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const rows = await prisma.orgMember.findMany({
    where: { orgId },
    orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
    include: {
      user: { select: { email: true, name: true } },
    },
  });

  res.json(
    orgMembersResponseSchema.parse({
      role: member.membership.role,
      members: rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        email: r.user.email,
        name: r.user.name,
        role: r.role,
      })),
    }),
  );
});

orgsRouter.patch("/:orgId/members/:memberId", async (req: AuthedRequest, res) => {
  const orgId = paramString(req.params.orgId);
  const memberId = paramString(req.params.memberId);
  if (!orgId || !memberId) {
    res.status(400).json({ error: "Missing orgId or memberId" });
    return;
  }
  const parsed = updateMemberRoleBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }

  const actor = await requireMember(req, orgId);
  if ("error" in actor) {
    res.status(actor.status).json({ error: actor.error });
    return;
  }
  if (!can(actor.membership.role, "member:update_role")) {
    res.status(403).json({ error: "Only admin or owner can change roles" });
    return;
  }

  const target = await prisma.orgMember.findFirst({
    where: { id: memberId, orgId },
  });
  if (!target) {
    res.status(404).json({ error: "Member not found" });
    return;
  }

  if (target.userId === req.userId) {
    res.status(400).json({ error: "You cannot change your own role" });
    return;
  }

  if (target.role === OrgRole.OWNER && actor.membership.role !== OrgRole.OWNER) {
    res.status(403).json({ error: "Only the owner can change another owner's role" });
    return;
  }

  if (parsed.data.role === OrgRole.OWNER && actor.membership.role !== OrgRole.OWNER) {
    res.status(403).json({ error: "Only the owner can assign the owner role" });
    return;
  }

  const updated = await prisma.orgMember.update({
    where: { id: memberId },
    data: { role: parsed.data.role },
    include: {
      user: { select: { email: true, name: true } },
    },
  });

  res.json({
    member: {
      id: updated.id,
      userId: updated.userId,
      email: updated.user.email,
      name: updated.user.name,
      role: updated.role,
    },
  });
});

orgsRouter.get("/:orgId/projects", async (req: AuthedRequest, res) => {
  const orgId = paramString(req.params.orgId);
  if (!orgId) {
    res.status(400).json({ error: "Missing orgId" });
    return;
  }
  const member = await requireMember(req, orgId);
  if ("error" in member) {
    res.status(member.status).json({ error: member.error });
    return;
  }
  if (!can(member.membership.role, "project:read")) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const projects = await prisma.project.findMany({
    where: { orgId },
    orderBy: { updatedAt: "desc" },
  });

  res.json(
    orgProjectsResponseSchema.parse({
      role: member.membership.role,
      projects: projects.map(toProjectDto),
    }),
  );
});

orgsRouter.post("/:orgId/projects", async (req: AuthedRequest, res) => {
  const orgId = paramString(req.params.orgId);
  if (!orgId) {
    res.status(400).json({ error: "Missing orgId" });
    return;
  }
  const parsed = createProjectBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }

  const member = await requireMember(req, orgId);
  if ("error" in member) {
    res.status(member.status).json({ error: member.error });
    return;
  }
  if (!can(member.membership.role, "project:create")) {
    res.status(403).json({ error: "Viewers cannot create projects" });
    return;
  }

  const project = await prisma.project.create({
    data: {
      orgId,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
    },
  });

  await invalidateOrgSummary(orgId);

  res.status(201).json({ project: toProjectDto(project), role: member.membership.role });
});

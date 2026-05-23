import { prisma } from "@workspace/db";
import {
  can,
  createTicketBodySchema,
  projectSchema,
  ticketListItemSchema,
  ticketListResponseSchema,
  ticketSchema,
  updateProjectBodySchema,
} from "@workspace/shared";
import { Router } from "express";
import type { AuthedRequest } from "../auth/middleware.js";
import { requireAuth } from "../auth/middleware.js";
import { decodeCursor, encodeCursor, parseLimit } from "../lib/cursor.js";
import { invalidateOrgSummary } from "../lib/org-summary-cache.js";
import { paramString } from "../lib/params.js";
import { getOrgMembership, type OrgMembership } from "../rbac/membership.js";

type ProjectRow = {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
};

type ProjectAccess =
  | { ok: true; project: ProjectRow; membership: OrgMembership }
  | { ok: false; error: string; status: number };

export const projectsRouter: Router = Router();

projectsRouter.use(requireAuth);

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

async function loadProjectAccess(req: AuthedRequest, projectId: string): Promise<ProjectAccess> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      orgId: true,
      name: true,
      description: true,
      version: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!project) return { ok: false, error: "Project not found", status: 404 };

  const membership = await getOrgMembership(req.userId!, project.orgId);
  if (!membership) {
    return { ok: false, error: "Not a member of this organization", status: 403 };
  }

  return { ok: true, project, membership };
}

projectsRouter.get("/:projectId", async (req: AuthedRequest, res) => {
  const projectId = paramString(req.params.projectId);
  if (!projectId) {
    res.status(400).json({ error: "Missing projectId" });
    return;
  }
  const access = await loadProjectAccess(req, projectId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  if (!can(access.membership.role, "project:read")) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  res.json({
    project: toProjectDto(access.project),
    role: access.membership.role,
  });
});

projectsRouter.patch("/:projectId", async (req: AuthedRequest, res) => {
  const parsed = updateProjectBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }

  const projectId = paramString(req.params.projectId);
  if (!projectId) {
    res.status(400).json({ error: "Missing projectId" });
    return;
  }
  const access = await loadProjectAccess(req, projectId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  if (!can(access.membership.role, "project:update")) {
    res.status(403).json({ error: "Viewers cannot edit projects" });
    return;
  }

  const project = await prisma.project.update({
    where: { id: access.project.id },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description }
        : {}),
    },
  });

  res.json({
    project: toProjectDto(project),
    role: access.membership.role,
  });
});

projectsRouter.delete("/:projectId", async (req: AuthedRequest, res) => {
  const projectId = paramString(req.params.projectId);
  if (!projectId) {
    res.status(400).json({ error: "Missing projectId" });
    return;
  }
  const access = await loadProjectAccess(req, projectId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  if (!can(access.membership.role, "project:delete")) {
    res.status(403).json({ error: "Only admin or owner can delete projects" });
    return;
  }

  await prisma.project.delete({ where: { id: access.project.id } });
  await invalidateOrgSummary(access.project.orgId);
  res.status(204).send();
});

projectsRouter.get("/:projectId/tickets", async (req: AuthedRequest, res) => {
  const projectId = paramString(req.params.projectId);
  if (!projectId) {
    res.status(400).json({ error: "Missing projectId" });
    return;
  }

  const access = await loadProjectAccess(req, projectId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  if (!can(access.membership.role, "ticket:read")) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const limit = parseLimit(req.query.limit, 10);
  const badN1 = req.query.badN1 === "1";
  const debug = req.query.debug === "1";
  const cursorRaw = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
  const cursor = cursorRaw ? decodeCursor(cursorRaw) : null;
  if (cursorRaw && !cursor) {
    res.status(400).json({ error: "Invalid cursor" });
    return;
  }

  const cursorFilter = cursor
    ? {
      OR: [
        { updatedAt: { lt: cursor.updatedAt } },
        { updatedAt: cursor.updatedAt, id: { lt: cursor.id } },
      ],
    }
    : {};

  const baseWhere = { projectId, ...cursorFilter };
  const orderBy = [{ updatedAt: "desc" as const }, { id: "desc" as const }];

  let extraQueries = 0;
  let tickets;
  let hasMore: boolean;
  let lastUpdatedAt: Date | undefined;
  let lastId: string | undefined;

  if (badN1) {
    const rows = await prisma.ticket.findMany({
      where: baseWhere,
      orderBy,
      take: limit + 1,
    });
    hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    lastUpdatedAt = page.at(-1)?.updatedAt;
    lastId = page.at(-1)?.id;

    tickets = await Promise.all(
      page.map(async (t) => {
        let assigneeEmail: string | null = null;
        if (t.assigneeId) {
          extraQueries += 1;
          const user = await prisma.user.findUnique({
            where: { id: t.assigneeId },
            select: { email: true },
          });
          assigneeEmail = user?.email ?? null;
        }
        return ticketListItemSchema.parse({
          id: t.id,
          projectId: t.projectId,
          title: t.title,
          status: t.status,
          assigneeEmail,
          updatedAt: t.updatedAt.toISOString(),
        });
      }),
    );
  } else {
    const rows = await prisma.ticket.findMany({
      where: baseWhere,
      orderBy,
      take: limit + 1,
      include: { assignee: { select: { email: true } } },
    });
    hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    lastUpdatedAt = page.at(-1)?.updatedAt;
    lastId = page.at(-1)?.id;

    tickets = page.map((t) =>
      ticketListItemSchema.parse({
        id: t.id,
        projectId: t.projectId,
        title: t.title,
        status: t.status,
        assigneeEmail: t.assignee?.email ?? null,
        updatedAt: t.updatedAt.toISOString(),
      }),
    );
  }

  const nextCursor =
    hasMore && lastUpdatedAt && lastId ? encodeCursor(lastUpdatedAt, lastId) : null;

  res.json(
    ticketListResponseSchema.parse({
      role: access.membership.role,
      tickets,
      nextCursor,
      ...(debug
        ? {
          _debug: {
            n1Mode: badN1 ? ("bad" as const) : ("fixed" as const),
            extraQueries: badN1 ? extraQueries : 0,
          },
        }
        : {}),
    }),
  );
});

projectsRouter.post("/:projectId/tickets", async (req: AuthedRequest, res) => {
  const parsed = createTicketBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }

  const projectId = paramString(req.params.projectId);
  if (!projectId) {
    res.status(400).json({ error: "Missing projectId" });
    return;
  }

  const access = await loadProjectAccess(req, projectId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  if (!can(access.membership.role, "ticket:create")) {
    res.status(403).json({ error: "Viewers cannot create tickets" });
    return;
  }

  if (parsed.data.assigneeId) {
    const assigneeMember = await prisma.orgMember.findUnique({
      where: {
        orgId_userId: { orgId: access.project.orgId, userId: parsed.data.assigneeId },
      },
    });
    if (!assigneeMember) {
      res.status(400).json({ error: "Assignee must be a member of this org" });
      return;
    }
  }

  const ticket = await prisma.$transaction(async (tx) => {
    const created = await tx.ticket.create({
      data: {
        projectId,
        title: parsed.data.title,
        body: parsed.data.body,
        assigneeId: parsed.data.assigneeId ?? null,
        createdById: req.userId!,
      },
      include: { assignee: { select: { email: true } } },
    });

    await tx.auditLog.create({
      data: {
        orgId: access.project.orgId,
        actorId: req.userId!,
        action: "ticket.created",
        entityType: "ticket",
        entityId: created.id,
        metadata: { title: created.title, projectId },
      },
    });

    await tx.project.update({
      where: { id: projectId },
      data: { version: { increment: 1 } },
    });

    return created;
  });

  await invalidateOrgSummary(access.project.orgId);

  res.status(201).json({
    role: access.membership.role,
    ticket: ticketSchema.parse({
      id: ticket.id,
      projectId: ticket.projectId,
      title: ticket.title,
      body: ticket.body,
      status: ticket.status,
      assigneeId: ticket.assigneeId,
      assigneeEmail: ticket.assignee?.email ?? null,
      createdById: ticket.createdById,
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
      closedAt: ticket.closedAt?.toISOString() ?? null,
    }),
  });
});

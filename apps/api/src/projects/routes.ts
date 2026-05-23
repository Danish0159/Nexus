import { prisma } from "@workspace/db";
import { can, projectSchema, updateProjectBodySchema } from "@workspace/shared";
import { Router } from "express";
import type { AuthedRequest } from "../auth/middleware.js";
import { requireAuth } from "../auth/middleware.js";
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
  res.status(204).send();
});

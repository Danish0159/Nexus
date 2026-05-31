import { TicketStatus, prisma } from "@workspace/db";
import {
  attachmentSchema,
  attachmentsResponseSchema,
  can,
  commentSchema,
  commentsResponseSchema,
  createAttachmentResponseSchema,
  createCommentBodySchema,
  ticketDetailResponseSchema,
  ticketSchema,
  updateTicketBodySchema,
} from "@workspace/shared";
import { Router } from "express";
import { createReadStream } from "node:fs";
import { access as fileExists } from "node:fs/promises";
import type { AuthedRequest } from "../auth/middleware.js";
import { requireAuth } from "../auth/middleware.js";
import { paramString } from "../lib/params.js";
import { enqueueNotify, enqueueProcessAttachment } from "../lib/queue.js";
import { resolveUploadPath, toStorageKey, uploadMiddleware } from "../lib/uploads.js";
import { getOrgMembership, type OrgMembership } from "../rbac/membership.js";
import { emitTicketActivity } from "../ws.js";

type TicketRow = {
  id: string;
  projectId: string;
  title: string;
  body: string;
  status: TicketStatus;
  assigneeId: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
  project: { orgId: string };
  assignee: { email: string } | null;
};

type TicketAccess =
  | { ok: true; ticket: TicketRow; membership: OrgMembership }
  | { ok: false; error: string; status: number };

export const ticketsRouter: Router = Router();

ticketsRouter.use(requireAuth);

function toTicketDto(t: {
  id: string;
  projectId: string;
  title: string;
  body: string;
  status: TicketStatus;
  assigneeId: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
  assignee: { email: string } | null;
}) {
  return ticketSchema.parse({
    id: t.id,
    projectId: t.projectId,
    title: t.title,
    body: t.body,
    status: t.status,
    assigneeId: t.assigneeId,
    assigneeEmail: t.assignee?.email ?? null,
    createdById: t.createdById,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    closedAt: t.closedAt?.toISOString() ?? null,
  });
}

async function loadTicketAccess(req: AuthedRequest, ticketId: string): Promise<TicketAccess> {
  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      project: { select: { orgId: true } },
      assignee: { select: { email: true } },
    },
  });
  if (!ticket) return { ok: false, error: "Ticket not found", status: 404 };

  const membership = await getOrgMembership(req.userId!, ticket.project.orgId);
  if (!membership) {
    return { ok: false, error: "Not a member of this organization", status: 403 };
  }

  return { ok: true, ticket, membership };
}

async function actorEmail(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  return user?.email ?? "unknown";
}

ticketsRouter.get("/:ticketId", async (req: AuthedRequest, res) => {
  const ticketId = paramString(req.params.ticketId);
  if (!ticketId) {
    res.status(400).json({ error: "Missing ticketId" });
    return;
  }

  const access = await loadTicketAccess(req, ticketId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  if (!can(access.membership.role, "ticket:read")) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  res.json(
    ticketDetailResponseSchema.parse({
      role: access.membership.role,
      ticket: toTicketDto(access.ticket),
    }),
  );
});

ticketsRouter.patch("/:ticketId", async (req: AuthedRequest, res) => {
  const parsed = updateTicketBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }

  const ticketId = paramString(req.params.ticketId);
  if (!ticketId) {
    res.status(400).json({ error: "Missing ticketId" });
    return;
  }

  const access = await loadTicketAccess(req, ticketId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  if (!can(access.membership.role, "ticket:update")) {
    res.status(403).json({ error: "Viewers cannot edit tickets" });
    return;
  }

  const previousAssigneeId = access.ticket.assigneeId;
  const status = parsed.data.status;
  const closedAt =
    status === TicketStatus.CLOSED
      ? new Date()
      : status !== undefined
        ? null
        : undefined;

  const ticket = await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.body !== undefined ? { body: parsed.data.body } : {}),
      ...(parsed.data.assigneeId !== undefined ? { assigneeId: parsed.data.assigneeId } : {}),
      ...(status !== undefined ? { status, closedAt } : {}),
    },
    include: { assignee: { select: { email: true } } },
  });

  const actor = await actorEmail(req.userId!);

  if (
    parsed.data.assigneeId !== undefined &&
    parsed.data.assigneeId !== null &&
    parsed.data.assigneeId !== previousAssigneeId
  ) {
    enqueueNotify({
      kind: "assign",
      ticketId,
      title: ticket.title,
      actorEmail: actor,
      assigneeEmail: ticket.assignee?.email ?? undefined,
    });
  }

  const changes: string[] = [];
  if (parsed.data.title !== undefined) changes.push("title");
  if (parsed.data.body !== undefined) changes.push("body");
  if (status !== undefined) changes.push(`status → ${status}`);
  if (parsed.data.assigneeId !== undefined) changes.push("assignee");

  if (changes.length > 0) {
    emitTicketActivity(ticketId, {
      type: "update",
      ticketId,
      at: new Date().toISOString(),
      actorEmail: actor,
      summary: `Updated ${changes.join(", ")}`,
    });
  }

  res.json(
    ticketDetailResponseSchema.parse({
      role: access.membership.role,
      ticket: toTicketDto(ticket),
    }),
  );
});

ticketsRouter.get("/:ticketId/comments", async (req: AuthedRequest, res) => {
  const ticketId = paramString(req.params.ticketId);
  if (!ticketId) {
    res.status(400).json({ error: "Missing ticketId" });
    return;
  }

  const access = await loadTicketAccess(req, ticketId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  if (!can(access.membership.role, "ticket:read")) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const rows = await prisma.comment.findMany({
    where: { ticketId },
    orderBy: { createdAt: "asc" },
    include: { author: { select: { email: true } } },
  });

  res.json(
    commentsResponseSchema.parse({
      role: access.membership.role,
      comments: rows.map((r) =>
        commentSchema.parse({
          id: r.id,
          ticketId: r.ticketId,
          authorId: r.authorId,
          authorEmail: r.author.email,
          body: r.body,
          createdAt: r.createdAt.toISOString(),
        }),
      ),
    }),
  );
});

ticketsRouter.post("/:ticketId/comments", async (req: AuthedRequest, res) => {
  const parsed = createCommentBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }

  const ticketId = paramString(req.params.ticketId);
  if (!ticketId) {
    res.status(400).json({ error: "Missing ticketId" });
    return;
  }

  const access = await loadTicketAccess(req, ticketId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  if (!can(access.membership.role, "ticket:comment")) {
    res.status(403).json({ error: "Viewers cannot comment" });
    return;
  }

  const row = await prisma.comment.create({
    data: {
      ticketId,
      authorId: req.userId!,
      body: parsed.data.body,
    },
    include: { author: { select: { email: true } } },
  });

  enqueueNotify({
    kind: "comment",
    ticketId,
    title: access.ticket.title,
    actorEmail: row.author.email,
    assigneeEmail: access.ticket.assignee?.email ?? undefined,
  });

  emitTicketActivity(ticketId, {
    type: "comment",
    ticketId,
    at: row.createdAt.toISOString(),
    actorEmail: row.author.email,
    summary: row.body.length > 80 ? `${row.body.slice(0, 80)}…` : row.body,
  });

  res.status(201).json({
    comment: commentSchema.parse({
      id: row.id,
      ticketId: row.ticketId,
      authorId: row.authorId,
      authorEmail: row.author.email,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
    }),
  });
});

function toAttachmentDto(row: {
  id: string;
  ticketId: string;
  uploadedById: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
  uploadedBy: { email: string };
}) {
  return attachmentSchema.parse({
    id: row.id,
    ticketId: row.ticketId,
    uploadedById: row.uploadedById,
    uploadedByEmail: row.uploadedBy.email,
    filename: row.filename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
  });
}

ticketsRouter.get("/:ticketId/attachments", async (req: AuthedRequest, res) => {
  const ticketId = paramString(req.params.ticketId);
  if (!ticketId) {
    res.status(400).json({ error: "Missing ticketId" });
    return;
  }

  const access = await loadTicketAccess(req, ticketId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  if (!can(access.membership.role, "ticket:read")) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const rows = await prisma.attachment.findMany({
    where: { ticketId },
    orderBy: { createdAt: "asc" },
    include: { uploadedBy: { select: { email: true } } },
  });

  res.json(
    attachmentsResponseSchema.parse({
      role: access.membership.role,
      attachments: rows.map(toAttachmentDto),
    }),
  );
});

ticketsRouter.post(
  "/:ticketId/attachments",
  (req, res, next) => {
    uploadMiddleware.single("file")(req, res, (err: unknown) => {
      if (err) {
        const message =
          err instanceof Error ? err.message : "Upload failed";
        const status = message.includes("File too large") ? 413 : 400;
        res.status(status).json({ error: message });
        return;
      }
      next();
    });
  },
  async (req: AuthedRequest, res) => {
    const ticketId = paramString(req.params.ticketId);
    if (!ticketId) {
      res.status(400).json({ error: "Missing ticketId" });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "Missing file field (multipart name: file)" });
      return;
    }

    const access = await loadTicketAccess(req, ticketId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (!can(access.membership.role, "ticket:comment")) {
      res.status(403).json({ error: "Viewers cannot upload attachments" });
      return;
    }

    const row = await prisma.attachment.create({
      data: {
        ticketId,
        uploadedById: req.userId!,
        filename: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        storageKey: toStorageKey(file.filename),
      },
      include: { uploadedBy: { select: { email: true } } },
    });

    enqueueProcessAttachment({
      attachmentId: row.id,
      ticketId,
      filename: row.filename,
      mimeType: row.mimeType,
    });

    res.status(201).json(
      createAttachmentResponseSchema.parse({
        attachment: toAttachmentDto(row),
      }),
    );
  },
);

ticketsRouter.get(
  "/:ticketId/attachments/:attachmentId/file",
  async (req: AuthedRequest, res) => {
    const ticketId = paramString(req.params.ticketId);
    const attachmentId = paramString(req.params.attachmentId);
    if (!ticketId || !attachmentId) {
      res.status(400).json({ error: "Missing ticketId or attachmentId" });
      return;
    }

    const access = await loadTicketAccess(req, ticketId);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    if (!can(access.membership.role, "ticket:read")) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const attachment = await prisma.attachment.findFirst({
      where: { id: attachmentId, ticketId },
    });
    if (!attachment) {
      res.status(404).json({ error: "Attachment not found" });
      return;
    }

    let filePath: string;
    try {
      filePath = resolveUploadPath(attachment.storageKey);
      await fileExists(filePath);
    } catch {
      res.status(404).json({ error: "File missing on disk" });
      return;
    }

    res.setHeader("Content-Type", attachment.mimeType);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${attachment.filename.replace(/"/g, "")}"`,
    );
    createReadStream(filePath).pipe(res);
  },
);

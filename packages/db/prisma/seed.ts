import { hash } from "bcrypt";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { OrgRole, PrismaClient, TicketStatus } from "#db/prisma";

const prisma = new PrismaClient();
const seedDir = dirname(fileURLToPath(import.meta.url));

/** Shared dev password for all seed users (printed after seed). */
const SEED_PASSWORD = "password123";

const ORG = {
  slug: "acme-learning",
  name: "Acme Learning",
} as const;

const ROLE_USERS = [
  { email: "owner@acme.test", name: "Owner User", role: OrgRole.OWNER },
  { email: "admin@acme.test", name: "Admin User", role: OrgRole.ADMIN },
  { email: "member@acme.test", name: "Member User", role: OrgRole.MEMBER },
  { email: "viewer@acme.test", name: "Viewer User", role: OrgRole.VIEWER },
] as const;

async function main() {
  const passwordHash = await hash(SEED_PASSWORD, 10);

  const org = await prisma.organization.upsert({
    where: { slug: ORG.slug },
    create: { name: ORG.name, slug: ORG.slug },
    update: { name: ORG.name },
  });

  const usersByEmail = new Map<string, { id: string; role: OrgRole }>();

  for (const { email, name, role } of ROLE_USERS) {
    const user = await prisma.user.upsert({
      where: { email },
      create: { email, name, passwordHash },
      update: { name, passwordHash },
    });

    await prisma.orgMember.upsert({
      where: { orgId_userId: { orgId: org.id, userId: user.id } },
      create: { orgId: org.id, userId: user.id, role },
      update: { role },
    });

    usersByEmail.set(email, { id: user.id, role });
  }

  const owner = usersByEmail.get("owner@acme.test")!;
  const member = usersByEmail.get("member@acme.test")!;

  const project = await prisma.project.upsert({
    where: { id: "seed-project-platform" },
    create: {
      id: "seed-project-platform",
      orgId: org.id,
      name: "Platform",
      description: "Core workspace features for the learning app",
      version: 1,
    },
    update: {
      name: "Platform",
      description: "Core workspace features for the learning app",
    },
  });

  const tickets = [
    {
      id: "seed-ticket-auth",
      title: "Implement login and refresh rotation",
      body: "JWT access token in memory, refresh token in httpOnly cookie.",
      status: TicketStatus.IN_PROGRESS,
      assigneeId: member.id,
    },
    {
      id: "seed-ticket-rbac",
      title: "RBAC middleware on mutating routes",
      body: "Centralize permission checks; viewer is read-only.",
      status: TicketStatus.OPEN,
      assigneeId: null,
    },
    {
      id: "seed-ticket-pagination",
      title: "Cursor pagination on ticket list",
      body: "Stable ordering under concurrent writes; document the contract.",
      status: TicketStatus.OPEN,
      assigneeId: member.id,
    },
    {
      id: "seed-ticket-closed",
      title: "Docker Compose healthchecks",
      body: "Postgres and Redis probes for local dev.",
      status: TicketStatus.CLOSED,
      assigneeId: owner.id,
      closedAt: new Date("2026-05-01T12:00:00.000Z"),
    },
  ] as const;

  for (const ticket of tickets) {
    await prisma.ticket.upsert({
      where: { id: ticket.id },
      create: {
        id: ticket.id,
        projectId: project.id,
        title: ticket.title,
        body: ticket.body,
        status: ticket.status,
        assigneeId: ticket.assigneeId,
        createdById: owner.id,
        closedAt: "closedAt" in ticket ? ticket.closedAt : null,
      },
      update: {
        title: ticket.title,
        body: ticket.body,
        status: ticket.status,
        assigneeId: ticket.assigneeId,
        closedAt: "closedAt" in ticket ? ticket.closedAt : null,
      },
    });
  }

  await prisma.comment.upsert({
    where: { id: "seed-comment-rbac-1" },
    create: {
      id: "seed-comment-rbac-1",
      ticketId: "seed-ticket-rbac",
      authorId: member.id,
      body: "Policy helpers should live next to the RBAC middleware.",
    },
    update: {
      body: "Policy helpers should live next to the RBAC middleware.",
    },
  });

  const seedAttachmentPath = resolve(seedDir, "../../../uploads/seed/auth-flow.png");
  await mkdir(dirname(seedAttachmentPath), { recursive: true });
  await writeFile(seedAttachmentPath, "seed placeholder (not a real PNG)\n");

  await prisma.attachment.upsert({
    where: { id: "seed-attachment-auth-diagram" },
    create: {
      id: "seed-attachment-auth-diagram",
      ticketId: "seed-ticket-auth",
      uploadedById: owner.id,
      filename: "auth-flow.png",
      mimeType: "image/png",
      sizeBytes: 42_000,
      storageKey: "uploads/seed/auth-flow.png",
    },
    update: {
      filename: "auth-flow.png",
      storageKey: "uploads/seed/auth-flow.png",
    },
  });

  await prisma.auditLog.upsert({
    where: { id: "seed-audit-complete" },
    create: {
      id: "seed-audit-complete",
      orgId: org.id,
      actorId: owner.id,
      action: "seed.completed",
      entityType: "organization",
      entityId: org.id,
      metadata: { slug: ORG.slug, userCount: ROLE_USERS.length },
    },
    update: {
      metadata: { slug: ORG.slug, userCount: ROLE_USERS.length },
    },
  });

  console.log("\n[seed] Database seeded successfully\n");
  console.log(`  Organization: ${org.name} (${ORG.slug})`);
  console.log(`  Project:      ${project.name}`);
  console.log(`  Tickets:      ${tickets.length}`);
  console.log(`  Password:     ${SEED_PASSWORD} (all users)\n`);
  console.log("  Log in as each role (different browser / incognito):\n");
  for (const { email, role } of ROLE_USERS) {
    console.log(`    ${role.padEnd(6)}  ${email}`);
  }
  console.log("");
}

main()
  .catch((err) => {
    console.error("[seed] Failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

import { PrismaClient } from "#db/prisma";

export { OrgRole, TicketStatus, Prisma } from "#db/prisma";
export type {
  User,
  Organization,
  OrgMember,
  Project,
  Ticket,
  Comment,
  Attachment,
  AuditLog,
  RefreshToken,
} from "#db/prisma";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** Lightweight DB probe for health checks. */
export async function pingDatabase(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}

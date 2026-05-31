import { prisma } from "@workspace/db";
import { can, ticketActivityEventSchema, type TicketActivityEvent } from "@workspace/shared";
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { verifyAccessToken } from "./auth/tokens.js";
import { getOrgMembership } from "./rbac/membership.js";

let io: Server | null = null;

type AuthedSocket = Socket & { userId?: string };

export function initSocket(httpServer: HttpServer): Server {
  const webOrigin = process.env.WEB_URL ?? "http://localhost:3000";

  io = new Server(httpServer, {
    cors: { origin: webOrigin, credentials: true },
    path: "/socket.io",
  });

  io.use((socket: AuthedSocket, next) => {
    const token =
      typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token : undefined;
    if (!token) {
      next(new Error("Missing access token"));
      return;
    }
    const claims = verifyAccessToken(token);
    if (!claims) {
      next(new Error("Invalid or expired access token"));
      return;
    }
    socket.userId = claims.sub;
    next();
  });

  io.on("connection", (socket: AuthedSocket) => {
    socket.on("join-ticket", async (payload: { ticketId?: string }, ack?: (ok: boolean) => void) => {
      const ticketId = payload?.ticketId;
      if (!ticketId || !socket.userId) {
        ack?.(false);
        return;
      }

      const ticket = await prisma.ticket.findUnique({
        where: { id: ticketId },
        select: { project: { select: { orgId: true } } },
      });
      if (!ticket) {
        ack?.(false);
        return;
      }

      const membership = await getOrgMembership(socket.userId, ticket.project.orgId);
      if (!membership || !can(membership.role, "ticket:read")) {
        ack?.(false);
        return;
      }

      await socket.join(`ticket:${ticketId}`);
      ack?.(true);
    });
  });

  console.log("[api] WebSocket ready at /socket.io");
  return io;
}

export function emitTicketActivity(ticketId: string, event: TicketActivityEvent): void {
  if (!io) return;
  const parsed = ticketActivityEventSchema.safeParse(event);
  if (!parsed.success) return;
  io.to(`ticket:${ticketId}`).emit("ticket:activity", parsed.data);
}

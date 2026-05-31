"use client";

import type { TicketActivityEvent } from "@workspace/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { getAccessToken } from "./api-client";
import { ticketKeys } from "./ticket-queries";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export function useTicketSocket(ticketId: string) {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<TicketActivityEvent[]>([]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !ticketId) return;

    let socket: Socket | undefined;

    socket = io(API_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => {
      setConnected(true);
      socket?.emit("join-ticket", { ticketId }, (ok: boolean) => {
        if (!ok) setConnected(false);
      });
    });

    socket.on("disconnect", () => setConnected(false));

    socket.on("ticket:activity", (event: TicketActivityEvent) => {
      if (event.ticketId !== ticketId) return;
      setEvents((prev) => [event, ...prev].slice(0, 20));
      if (event.type === "comment") {
        queryClient.invalidateQueries({ queryKey: ticketKeys.comments(ticketId) });
      }
      if (event.type === "update") {
        queryClient.invalidateQueries({ queryKey: ticketKeys.detail(ticketId) });
      }
    });

    return () => {
      socket?.disconnect();
      setConnected(false);
    };
  }, [ticketId, queryClient]);

  return { connected, events };
}

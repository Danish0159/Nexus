import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiCreateComment,
  apiCreateTicket,
  apiDownloadAttachment,
  apiGetTicket,
  apiGetTicketAttachments,
  apiGetTicketComments,
  apiListProjectTickets,
  apiUpdateTicket,
  apiUploadAttachment,
} from "./api-client";
import { orgKeys } from "./org-queries";

export const ticketKeys = {
  all: ["tickets"] as const,
  detail: (ticketId: string) => [...ticketKeys.all, ticketId] as const,
  comments: (ticketId: string) => [...ticketKeys.all, ticketId, "comments"] as const,
  attachments: (ticketId: string) => [...ticketKeys.all, ticketId, "attachments"] as const,
  projectList: (projectId: string) => ["projects", projectId, "tickets"] as const,
};

export function useProjectTicketsQuery(projectId: string, limit = 5) {
  return useInfiniteQuery({
    queryKey: [...ticketKeys.projectList(projectId), limit],
    queryFn: ({ pageParam }) =>
      apiListProjectTickets(projectId, {
        cursor: pageParam as string | undefined,
        limit,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useCreateTicketMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; body: string }) => apiCreateTicket(projectId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ticketKeys.projectList(projectId) });
      queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
      queryClient.invalidateQueries({ queryKey: orgKeys.all });
    },
  });
}

export function useTicketQuery(ticketId: string) {
  return useQuery({
    queryKey: ticketKeys.detail(ticketId),
    queryFn: () => apiGetTicket(ticketId),
  });
}

export function useUpdateTicketMutation(ticketId: string, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof apiUpdateTicket>[1]) => apiUpdateTicket(ticketId, body),
    onSuccess: (data) => {
      queryClient.setQueryData(ticketKeys.detail(ticketId), data);
      queryClient.invalidateQueries({ queryKey: ticketKeys.projectList(projectId) });
    },
  });
}

export function useTicketCommentsQuery(ticketId: string) {
  return useQuery({
    queryKey: ticketKeys.comments(ticketId),
    queryFn: () => apiGetTicketComments(ticketId),
  });
}

export function useCreateCommentMutation(ticketId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => apiCreateComment(ticketId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ticketKeys.comments(ticketId) });
    },
  });
}

export function useTicketAttachmentsQuery(ticketId: string) {
  return useQuery({
    queryKey: ticketKeys.attachments(ticketId),
    queryFn: () => apiGetTicketAttachments(ticketId),
  });
}

export function useUploadAttachmentMutation(ticketId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => apiUploadAttachment(ticketId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ticketKeys.attachments(ticketId) });
    },
  });
}

export function useDownloadAttachment(ticketId: string) {
  return useMutation({
    mutationFn: ({
      attachmentId,
      filename,
    }: {
      attachmentId: string;
      filename: string;
    }) => apiDownloadAttachment(ticketId, attachmentId, filename),
  });
}

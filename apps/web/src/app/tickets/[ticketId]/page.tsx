"use client";

import { can } from "@workspace/shared";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMeQuery } from "../../../lib/auth-queries";
import {
  useCreateCommentMutation,
  useTicketCommentsQuery,
  useTicketQuery,
  useUpdateTicketMutation,
} from "../../../lib/ticket-queries";

const STATUSES = ["OPEN", "IN_PROGRESS", "CLOSED"] as const;

export default function TicketPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const router = useRouter();
  const me = useMeQuery();
  const ticket = useTicketQuery(ticketId);
  const comments = useTicketCommentsQuery(ticketId);

  const projectId = ticket.data?.ticket.projectId ?? "";
  const updateTicket = useUpdateTicketMutation(ticketId, projectId);
  const createComment = useCreateCommentMutation(ticketId);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("OPEN");
  const [commentBody, setCommentBody] = useState("");

  useEffect(() => {
    if (me.isError) router.replace("/login");
  }, [me.isError, router]);

  useEffect(() => {
    if (ticket.data?.ticket) {
      setTitle(ticket.data.ticket.title);
      setBody(ticket.data.ticket.body);
      setStatus(ticket.data.ticket.status);
    }
  }, [ticket.data?.ticket]);

  if (me.isPending || ticket.isPending) {
    return (
      <main>
        <h1>Ticket</h1>
        <p>Loading…</p>
      </main>
    );
  }

  if (ticket.isError || !ticket.data) {
    return (
      <main>
        <h1>Ticket</h1>
        <p className="status-error">
          {ticket.error instanceof Error ? ticket.error.message : "Failed to load"}
        </p>
        <Link href="/dashboard">Dashboard</Link>
      </main>
    );
  }

  const role = ticket.data.role;
  const canEdit = can(role, "ticket:update");
  const canComment = can(role, "ticket:comment");
  const t = ticket.data.ticket;

  return (
    <main>
      <p>
        <Link href="/dashboard">Dashboard</Link>
        {" · "}
        <Link href={`/projects/${t.projectId}`}>Project</Link>
      </p>
      <h1>{t.title}</h1>
      <p>
        Status <code>{t.status}</code>
        {t.assigneeEmail ? (
          <>
            {" "}
            · assignee <code>{t.assigneeEmail}</code>
          </>
        ) : null}
      </p>
      <p>{t.body}</p>

      {canEdit ? (
        <div className="card">
          <h2>Edit ticket</h2>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              updateTicket.mutate({ title, body, status });
            }}
          >
            <label>
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </label>
            <label>
              Body
              <input value={body} onChange={(e) => setBody(e.target.value)} required />
            </label>
            <label>
              Status
              <select
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value as (typeof STATUSES)[number])}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            {updateTicket.error ? (
              <p className="status-error">
                {updateTicket.error instanceof Error
                  ? updateTicket.error.message
                  : "Update failed"}
              </p>
            ) : null}
            <button type="submit" disabled={updateTicket.isPending}>
              {updateTicket.isPending ? "Saving…" : "Save"}
            </button>
          </form>
        </div>
      ) : (
        <p className="hint">Viewers can read this ticket but cannot edit.</p>
      )}

      <div className="card">
        <h2>Comments</h2>
        {comments.isPending ? (
          <p>Loading comments…</p>
        ) : comments.isError ? (
          <p className="status-error">Failed to load comments</p>
        ) : (
          <ul className="links">
            {comments.data?.comments.map((c) => (
              <li key={c.id}>
                <strong>{c.authorEmail}</strong> — {c.body}
              </li>
            ))}
          </ul>
        )}
        {comments.data?.comments.length === 0 ? (
          <p className="hint">No comments yet (seed has one on RBAC ticket).</p>
        ) : null}

        {canComment ? (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              createComment.mutate(commentBody, {
                onSuccess: () => setCommentBody(""),
              });
            }}
          >
            <label>
              Add comment
              <input
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                required
              />
            </label>
            {createComment.error ? (
              <p className="status-error">
                {createComment.error instanceof Error
                  ? createComment.error.message
                  : "Failed"}
              </p>
            ) : null}
            <button type="submit" disabled={createComment.isPending}>
              {createComment.isPending ? "Posting…" : "Post comment"}
            </button>
          </form>
        ) : (
          <p className="hint">Viewers cannot post comments.</p>
        )}
      </div>
    </main>
  );
}

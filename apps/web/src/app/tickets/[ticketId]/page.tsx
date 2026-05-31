"use client";

import { can } from "@workspace/shared";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMeQuery } from "../../../lib/auth-queries";
import {
  useCreateCommentMutation,
  useDownloadAttachment,
  useTicketAttachmentsQuery,
  useTicketCommentsQuery,
  useTicketQuery,
  useUpdateTicketMutation,
  useUploadAttachmentMutation,
} from "../../../lib/ticket-queries";
import { useTicketSocket } from "../../../lib/use-ticket-socket";

const STATUSES = ["OPEN", "IN_PROGRESS", "CLOSED"] as const;

export default function TicketPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const router = useRouter();
  const me = useMeQuery();
  const ticket = useTicketQuery(ticketId);
  const comments = useTicketCommentsQuery(ticketId);
  const attachments = useTicketAttachmentsQuery(ticketId);

  const projectId = ticket.data?.ticket.projectId ?? "";
  const updateTicket = useUpdateTicketMutation(ticketId, projectId);
  const createComment = useCreateCommentMutation(ticketId);
  const uploadAttachment = useUploadAttachmentMutation(ticketId);
  const downloadAttachment = useDownloadAttachment(ticketId);
  const { connected, events } = useTicketSocket(ticketId);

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

      <div className="card">
        <h2>
          Live activity{" "}
          <span className={connected ? "status-ok" : "hint"}>
            {connected ? "● connected" : "○ offline"}
          </span>
        </h2>
        {events.length === 0 ? (
          <p className="hint">
            Open this ticket in two browser windows — post a comment or save an edit in one;
            the other should update here without refresh.
          </p>
        ) : (
          <ul className="links">
            {events.map((e, i) => (
              <li key={`${e.at}-${i}`}>
                <strong>{e.actorEmail}</strong> — {e.type}: {e.summary}
              </li>
            ))}
          </ul>
        )}
      </div>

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
        <h2>Attachments</h2>
        {attachments.isPending ? (
          <p>Loading attachments…</p>
        ) : attachments.isError ? (
          <p className="status-error">Failed to load attachments</p>
        ) : (
          <ul className="links">
            {attachments.data?.attachments.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() =>
                    downloadAttachment.mutate({
                      attachmentId: a.id,
                      filename: a.filename,
                    })
                  }
                >
                  {a.filename}
                </button>
                {" "}
                <span className="hint">
                  ({Math.round(a.sizeBytes / 1024)} KB · {a.uploadedByEmail})
                </span>
              </li>
            ))}
          </ul>
        )}
        {attachments.data?.attachments.length === 0 ? (
          <p className="hint">No files yet.</p>
        ) : null}

        {canComment ? (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const input = e.currentTarget.elements.namedItem(
                "file",
              ) as HTMLInputElement;
              const file = input.files?.[0];
              if (!file) return;
              uploadAttachment.mutate(file, {
                onSuccess: () => {
                  input.value = "";
                },
              });
            }}
          >
            <label>
              Upload file (PNG, JPEG, GIF, PDF, TXT — max 2 MB)
              <input type="file" name="file" accept=".png,.jpg,.jpeg,.gif,.pdf,.txt" required />
            </label>
            {uploadAttachment.error ? (
              <p className="status-error">
                {uploadAttachment.error instanceof Error
                  ? uploadAttachment.error.message
                  : "Upload failed"}
              </p>
            ) : null}
            <button type="submit" disabled={uploadAttachment.isPending}>
              {uploadAttachment.isPending ? "Uploading…" : "Upload"}
            </button>
          </form>
        ) : (
          <p className="hint">Viewers cannot upload files.</p>
        )}
      </div>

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

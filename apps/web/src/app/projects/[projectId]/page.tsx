"use client";

import { can } from "@workspace/shared";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMeQuery } from "../../../lib/auth-queries";
import {
  useCreateTicketMutation,
  useProjectTicketsQuery,
} from "../../../lib/ticket-queries";
import { useDeleteProjectMutation, useProjectQuery, useUpdateProjectMutation } from "../../../lib/org-queries";

export default function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const me = useMeQuery();
  const project = useProjectQuery(projectId);
  const tickets = useProjectTicketsQuery(projectId, 2);

  const orgId = project.data?.project.orgId ?? "";
  const updateProject = useUpdateProjectMutation(projectId, orgId);
  const deleteProject = useDeleteProjectMutation(projectId, orgId);
  const createTicket = useCreateTicketMutation(projectId);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [ticketTitle, setTicketTitle] = useState("");
  const [ticketBody, setTicketBody] = useState("");

  useEffect(() => {
    if (me.isError) router.replace("/login");
  }, [me.isError, router]);

  useEffect(() => {
    if (project.data?.project) {
      setName(project.data.project.name);
      setDescription(project.data.project.description ?? "");
    }
  }, [project.data?.project]);

  if (me.isPending || project.isPending) {
    return (
      <main>
        <h1>Project</h1>
        <p>Loading…</p>
      </main>
    );
  }

  if (project.isError || !project.data) {
    return (
      <main>
        <h1>Project</h1>
        <p className="status-error">
          {project.error instanceof Error ? project.error.message : "Failed to load"}
        </p>
        <Link href="/dashboard">Dashboard</Link>
      </main>
    );
  }

  const role = project.data.role;
  const canEdit = can(role, "project:update");
  const canDelete = can(role, "project:delete");
  const canCreateTicket = can(role, "ticket:create");
  const allTickets = tickets.data?.pages.flatMap((p) => p.tickets) ?? [];
  const listRole = tickets.data?.pages[0]?.role ?? role;

  return (
    <main>
      <p>
        <Link href="/dashboard">Dashboard</Link>
        {" · "}
        <Link href={`/orgs/${project.data.project.orgId}`}>Org</Link>
      </p>
      <h1>{project.data.project.name}</h1>
      <p>
        Your role: <code>{role}</code> · version {project.data.project.version}
      </p>

      {project.data.project.description ? (
        <p>{project.data.project.description}</p>
      ) : null}

      {canEdit ? (
        <div className="card">
          <h2>Edit project</h2>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              updateProject.mutate({
                name,
                description: description || null,
              });
            }}
          >
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <label>
              Description
              <input value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
            {updateProject.error ? (
              <p className="status-error">
                {updateProject.error instanceof Error
                  ? updateProject.error.message
                  : "Update failed"}
              </p>
            ) : null}
            <button type="submit" disabled={updateProject.isPending}>
              {updateProject.isPending ? "Saving…" : "Save"}
            </button>
          </form>
        </div>
      ) : (
        <p className="hint">Viewers can open this page but cannot edit (API enforces 403).</p>
      )}

      <div className="card">
        <h2>Tickets</h2>
        {tickets.isPending ? (
          <p>Loading tickets…</p>
        ) : tickets.isError ? (
          <p className="status-error">
            {tickets.error instanceof Error ? tickets.error.message : "Failed to load tickets"}
          </p>
        ) : (
          <>
            <table className="table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Assignee</th>
                </tr>
              </thead>
              <tbody>
                {allTickets.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link href={`/tickets/${t.id}`}>{t.title}</Link>
                    </td>
                    <td>
                      <code>{t.status}</code>
                    </td>
                    <td>{t.assigneeEmail ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {allTickets.length === 0 ? <p className="hint">No tickets yet.</p> : null}
            {tickets.hasNextPage ? (
              <p>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={tickets.isFetchingNextPage}
                  onClick={() => tickets.fetchNextPage()}
                >
                  {tickets.isFetchingNextPage ? "Loading…" : "Load more (cursor pagination)"}
                </button>
              </p>
            ) : allTickets.length > 0 ? (
              <p className="hint">End of list — cursor pagination stops here.</p>
            ) : null}
          </>
        )}

        {canCreateTicket ? (
          <form
            className="form"
            style={{ marginTop: "1rem" }}
            onSubmit={(e) => {
              e.preventDefault();
              createTicket.mutate(
                { title: ticketTitle, body: ticketBody },
                {
                  onSuccess: () => {
                    setTicketTitle("");
                    setTicketBody("");
                  },
                },
              );
            }}
          >
            <h2>New ticket</h2>
            <label>
              Title
              <input
                value={ticketTitle}
                onChange={(e) => setTicketTitle(e.target.value)}
                required
              />
            </label>
            <label>
              Body
              <input value={ticketBody} onChange={(e) => setTicketBody(e.target.value)} required />
            </label>
            {createTicket.error ? (
              <p className="status-error">
                {createTicket.error instanceof Error
                  ? createTicket.error.message
                  : "Create failed"}
              </p>
            ) : null}
            <button type="submit" disabled={createTicket.isPending}>
              {createTicket.isPending ? "Creating…" : "Create ticket"}
            </button>
            <p className="hint">
              Creates ticket + audit log + bumps project version in one DB transaction.
            </p>
          </form>
        ) : (
          <p className="hint">Viewers can read tickets but cannot create (role: {listRole}).</p>
        )}
      </div>

      {canDelete ? (
        <p>
          <button
            type="button"
            className="btn-danger"
            disabled={deleteProject.isPending}
            onClick={() =>
              deleteProject.mutate(undefined, {
                onSuccess: () => router.push(`/orgs/${project.data!.project.orgId}`),
              })
            }
          >
            {deleteProject.isPending ? "Deleting…" : "Delete project"}
          </button>
          {deleteProject.error ? (
            <span className="status-error">
              {" "}
              {deleteProject.error instanceof Error ? deleteProject.error.message : "Failed"}
            </span>
          ) : null}
        </p>
      ) : null}
    </main>
  );
}

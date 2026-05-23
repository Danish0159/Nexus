"use client";

import { can } from "@workspace/shared";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMeQuery } from "../../../lib/auth-queries";
import { useDeleteProjectMutation, useProjectQuery, useUpdateProjectMutation } from "../../../lib/org-queries";

export default function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const me = useMeQuery();
  const project = useProjectQuery(projectId);

  const orgId = project.data?.project.orgId ?? "";
  const updateProject = useUpdateProjectMutation(projectId, orgId);
  const deleteProject = useDeleteProjectMutation(projectId, orgId);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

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

      <p className="hint">Tickets and comments come in phase 5.</p>
    </main>
  );
}

"use client";

import { can, type Project } from "@workspace/shared";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMeQuery } from "../../../lib/auth-queries";
import {
  useCreateProjectMutation,
  useOrgProjectsQuery,
  useOrgQuery,
  useOrgSummaryQuery,
  useUpdateOrgMutation,
} from "../../../lib/org-queries";

export default function OrgPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const me = useMeQuery();
  const org = useOrgQuery(orgId);
  const summary = useOrgSummaryQuery(orgId);
  const projects = useOrgProjectsQuery(orgId);
  const updateOrg = useUpdateOrgMutation(orgId);
  const createProject = useCreateProjectMutation(orgId);

  const [orgName, setOrgName] = useState("");
  const [projectName, setProjectName] = useState("");

  useEffect(() => {
    if (me.isError) router.replace("/login");
  }, [me.isError, router]);

  useEffect(() => {
    if (org.data?.org.name) setOrgName(org.data.org.name);
  }, [org.data?.org.name]);

  if (me.isPending || org.isPending) {
    return (
      <main>
        <h1>Organization</h1>
        <p>Loading…</p>
      </main>
    );
  }

  if (org.isError || !org.data) {
    return (
      <main>
        <h1>Organization</h1>
        <p className="status-error">
          {org.error instanceof Error ? org.error.message : "Failed to load org"}
        </p>
        <Link href="/dashboard">Back to dashboard</Link>
      </main>
    );
  }

  const role = org.data.role;
  const canEditOrg = can(role, "org:update");
  const canCreateProject = can(role, "project:create");

  return (
    <main>
      <p>
        <Link href="/dashboard">Dashboard</Link> / {org.data.org.slug}
      </p>
      <h1>{org.data.org.name}</h1>
      <p>
        Your role: <code>{role}</code> · slug <code>{org.data.org.slug}</code>
      </p>

      <div className="card">
        <h2>Dashboard summary</h2>
        {summary.isPending ? (
          <p>Loading summary…</p>
        ) : summary.isError ? (
          <p className="status-error">Could not load summary</p>
        ) : summary.data ? (
          <p>
            {summary.data.projectCount} projects · {summary.data.ticketCount} tickets ·{" "}
            {summary.data.memberCount} members
            {summary.data.cached ? (
              <>
                {" "}
                · <span className="hint">served from Redis cache (30s TTL)</span>
              </>
            ) : (
              <> · fresh from database</>
            )}
          </p>
        ) : null}
      </div>

      {canEditOrg ? (
        <div className="card">
          <h2>Rename org</h2>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              updateOrg.mutate(orgName);
            }}
          >
            <label>
              Name
              <input value={orgName} onChange={(e) => setOrgName(e.target.value)} required />
            </label>
            {updateOrg.error ? (
              <p className="status-error">
                {updateOrg.error instanceof Error ? updateOrg.error.message : "Update failed"}
              </p>
            ) : null}
            <button type="submit" disabled={updateOrg.isPending}>
              {updateOrg.isPending ? "Saving…" : "Save"}
            </button>
          </form>
        </div>
      ) : null}

      <div className="card">
        <h2>Members</h2>
        <p>
          <Link href={`/orgs/${orgId}/members`}>Manage members & roles</Link>
        </p>
      </div>

      <div className="card">
        <h2>Projects</h2>
        {projects.isPending ? (
          <p>Loading projects…</p>
        ) : projects.isError ? (
          <p className="status-error">Could not load projects</p>
        ) : projects.data?.projects.length === 0 ? (
          <p>No projects yet.</p>
        ) : (
          <ul className="links">
            {projects.data?.projects.map((p: Project) => (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`}>{p.name}</Link>
                {p.description ? ` — ${p.description}` : null}
              </li>
            ))}
          </ul>
        )}

        {canCreateProject ? (
          <form
            className="form"
            style={{ marginTop: "1rem" }}
            onSubmit={(e) => {
              e.preventDefault();
              createProject.mutate(
                { name: projectName },
                { onSuccess: () => setProjectName("") },
              );
            }}
          >
            <label>
              New project name
              <input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                required
              />
            </label>
            {createProject.error ? (
              <p className="status-error">
                {createProject.error instanceof Error
                  ? createProject.error.message
                  : "Create failed"}
              </p>
            ) : null}
            <button type="submit" disabled={createProject.isPending}>
              {createProject.isPending ? "Creating…" : "Create project"}
            </button>
          </form>
        ) : (
          <p className="hint">Viewers cannot create projects (API returns 403 if you try).</p>
        )}
      </div>
    </main>
  );
}

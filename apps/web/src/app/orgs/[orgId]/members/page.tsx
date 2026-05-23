"use client";

import { can, type OrgMember, type OrgRole } from "@workspace/shared";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMeQuery } from "../../../../lib/auth-queries";
import { useOrgMembersQuery, useUpdateMemberRoleMutation } from "../../../../lib/org-queries";

const ROLES: OrgRole[] = ["OWNER", "ADMIN", "MEMBER", "VIEWER"];

export default function OrgMembersPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const me = useMeQuery();
  const members = useOrgMembersQuery(orgId);
  const updateRole = useUpdateMemberRoleMutation(orgId);

  useEffect(() => {
    if (me.isError) router.replace("/login");
  }, [me.isError, router]);

  if (me.isPending || members.isPending) {
    return (
      <main>
        <h1>Members</h1>
        <p>Loading…</p>
      </main>
    );
  }

  if (members.isError || !members.data) {
    return (
      <main>
        <h1>Members</h1>
        <p className="status-error">
          {members.error instanceof Error ? members.error.message : "Failed to load"}
        </p>
        <Link href={`/orgs/${orgId}`}>Back to org</Link>
      </main>
    );
  }

  const role = members.data.role;
  const canChangeRoles = can(role, "member:update_role");
  const myUserId = me.data?.user.id;

  return (
    <main>
      <p>
        <Link href="/dashboard">Dashboard</Link> · <Link href={`/orgs/${orgId}`}>Org</Link>
      </p>
      <h1>Members</h1>
      <p>
        Your role: <code>{role}</code>
        {!canChangeRoles ? " — you can view only; role changes need admin or owner." : null}
      </p>

      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Email</th>
              <th>Name</th>
              <th>Role</th>
            </tr>
          </thead>
          <tbody>
            {members.data.members.map((m: OrgMember) => {
              const isSelf = m.userId === myUserId;
              const editable = canChangeRoles && !isSelf;
              return (
                <tr key={m.id}>
                  <td>{m.email}</td>
                  <td>{m.name ?? "—"}</td>
                  <td>
                    {editable ? (
                      <select
                        className="select"
                        value={m.role}
                        disabled={updateRole.isPending}
                        onChange={(e) =>
                          updateRole.mutate({
                            memberId: m.id,
                            role: e.target.value as OrgRole,
                          })
                        }
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <code>{m.role}</code>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {updateRole.error ? (
          <p className="status-error">
            {updateRole.error instanceof Error ? updateRole.error.message : "Update failed"}
          </p>
        ) : null}
      </div>

      <p className="hint">
        Test: log in as <code>viewer@acme.test</code> — dropdowns hidden. As{" "}
        <code>admin@acme.test</code> — change member/viewer roles, not owner. As{" "}
        <code>owner@acme.test</code> — full control except your own row.
      </p>
    </main>
  );
}

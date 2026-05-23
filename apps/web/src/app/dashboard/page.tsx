"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useLogoutMutation, useMeQuery } from "../../lib/auth-queries";

export default function DashboardPage() {
  const router = useRouter();
  const { data, isPending, isError } = useMeQuery();
  const logout = useLogoutMutation();

  useEffect(() => {
    if (isError) router.replace("/login");
  }, [isError, router]);

  if (isPending) {
    return (
      <main>
        <h1>Dashboard</h1>
        <p>Loading…</p>
      </main>
    );
  }

  if (isError || !data) {
    return null;
  }

  return (
    <main>
      <h1>Dashboard</h1>
      <p>
        Signed in as <strong>{data.user.email}</strong>
        {data.user.name ? ` (${data.user.name})` : null}
      </p>

      <div className="card">
        <h2>Organizations</h2>
        {data.memberships.length === 0 ? (
          <p>No org memberships yet.</p>
        ) : (
          <ul className="links">
            {data.memberships.map((m) => (
              <li key={m.orgId}>
                <Link href={`/orgs/${m.orgId}`}>
                  <strong>{m.orgName}</strong>
                </Link>{" "}
                ({m.orgSlug}) — role <code>{m.role}</code>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p>
        <button
          type="button"
          className="btn-secondary"
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
        >
          {logout.isPending ? "Signing out…" : "Log out"}
        </button>{" "}
        · <Link href="/">Home</Link>
      </p>
    </main>
  );
}

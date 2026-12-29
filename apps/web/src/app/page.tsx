import { healthCheckResponseSchema, type HealthCheckResponse } from "@workspace/shared";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

async function fetchApiHealth(): Promise<HealthCheckResponse | { error: string }> {
  try {
    const res = await fetch(`${API_URL}/api/v1/health`, {
      cache: "no-store",
    });
    const json: unknown = await res.json();
    const parsed = healthCheckResponseSchema.safeParse(json);
    if (!parsed.success) {
      return { error: "API returned an unexpected health payload" };
    }
    return parsed.data;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { error: message };
  }
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`status-${status}`}>{status}</span>;
}

export default async function HomePage() {
  const apiHealth = await fetchApiHealth();

  return (
    <main>
      <h1>Team Workspace</h1>
      <p>
        Organizations, projects, and tickets. Sign in at{" "}
        <a href="/login">/login</a> with a seed user, or create an account.
      </p>

      <div className="card">
        <h2>Processes (pnpm dev)</h2>
        <ul className="links">
          <li>
            Web (this page): <strong>http://localhost:3000</strong>
          </li>
          <li>
            API:{" "}
            <a href={`${API_URL}/api/v1/health`} target="_blank" rel="noreferrer">
              {API_URL}/api/v1/health
            </a>
          </li>
          <li>Worker: heartbeat and queue logs in the terminal</li>
        </ul>
      </div>

      <div className="card">
        <h2>API health (fetched from Next.js server)</h2>
        {"error" in apiHealth ? (
          <p className="status-error">
            Could not reach API: {apiHealth.error}. Is <code>pnpm dev</code> running and is Docker
            up?
          </p>
        ) : (
          <>
            <p>
              Overall: <StatusBadge status={apiHealth.status} /> — service{" "}
              <code>{apiHealth.service}</code>
            </p>
            <p>
              Postgres: <StatusBadge status={apiHealth.checks.postgres} /> · Redis:{" "}
              <StatusBadge status={apiHealth.checks.redis} />
            </p>
            <pre>{JSON.stringify(apiHealth, null, 2)}</pre>
          </>
        )}
      </div>

      <div className="card">
        <h2>Sign in</h2>
        <ul className="links">
          <li>
            <a href="/login">/login</a> — seed: <code>member@acme.test</code> /{" "}
            <code>password123</code>
          </li>
          <li>
            <a href="/register">/register</a> — new user + org
          </li>
          <li>
            <a href="/dashboard">/dashboard</a> — shows <code>GET /api/v1/auth/me</code> after login
          </li>
        </ul>
      </div>

      <div className="card">
        <h2>Quick checks</h2>
        <ul className="links">
          <li>
            <code>pnpm docker:up</code> — start Postgres + Redis
          </li>
          <li>
            <code>pnpm dev</code> — web + api + worker
          </li>
          <li>
            <code>docker compose -f infra/docker-compose.yml ps</code> — container health
          </li>
        </ul>
      </div>
    </main>
  );
}

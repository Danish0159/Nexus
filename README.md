# Team Workspace

Monorepo for a team workspace: organizations, projects, tickets, comments, and file attachments.

**Stack:** Next.js (web) · Express (api) · Worker · Postgres · Redis · Prisma · BullMQ

## Prerequisites

- Node.js 20+
- [pnpm](https://pnpm.io/) 9+
- Docker Desktop (for Postgres + Redis)

## Quick start

```bash
# 1. Install dependencies
pnpm install

# 2. Environment
cp .env.example .env

# 3. Start infrastructure
pnpm docker:up

# 4. Generate Prisma client (datasource only for now)
pnpm db:generate

# 5. Run all app processes
pnpm dev
```

| Service | URL / output |
|---------|----------------|
| Web | http://localhost:3000 |
| API | http://localhost:4000/api/v1/health |
| Worker | Terminal heartbeat every 30s |
| Postgres | `localhost:5432` — db `team_workspace` |
| Redis | `localhost:6379` |

## Repo layout

```
apps/web          Next.js UI
apps/api          Express REST + Socket.io WebSocket feed
apps/worker       BullMQ consumer + scheduled stats
packages/db       Prisma schema + client
packages/shared   Zod schemas + shared types
infra/            docker-compose.yml
scripts/k6/       load test for the ticket list
docs/             openapi.yaml
```

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Turbo: web + api + worker in parallel |
| `pnpm docker:up` | Start Postgres + Redis |
| `pnpm docker:down` | Stop containers |
| `pnpm db:generate` | `prisma generate` in packages/db |
| `pnpm db:push` | Push the Prisma schema to the database |

## Health checks

- **API** `GET /api/v1/health` — probes Postgres (`SELECT 1`) and Redis (`PING`). Returns `200` when all ok, `503` when all down, `200` with `degraded` if one dependency fails.
- **Worker** — logs health to stdout on startup and every `WORKER_HEARTBEAT_MS` (default 30s).
- **Docker** — `healthcheck` on postgres and redis services in Compose.
- **Web** — home page fetches API health server-side so you can see connectivity in the browser.

API contract: [docs/openapi.yaml](./docs/openapi.yaml). Import it into Bruno, Postman, or Insomnia. Ticket create, update, and comment routes also emit Socket.io `ticket:activity` events on the project room after the database commit.

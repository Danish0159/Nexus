# Backend learning map

Cheat sheet for the **team workspace** learning project: what each technology does, what each backend topic means, and where you exercise it in the app.

**Difficulty:** medium — one product, real patterns, no microservices maze.

---

## One-sentence summary

You build a small **team workspace** (orgs, projects, tickets, comments, attachments) with **Next.js** as the cockpit, **Express** as the API, a **worker** for background work, **Postgres** as source of truth, and **Redis** for cache, rate limits, and queues—so you can *see* auth, RBAC, pagination, uploads, and live updates while learning why systems get slow or break under load.

---

## Tech stack (short briefs)

| Tech | What it is | Why it's in this project |
|------|------------|--------------------------|
| **Next.js** | React framework (App Router, routing, optional server features). | Primary **UI and test harness**—forms, lists, uploads, live feed. |
| **TypeScript** | Typed JavaScript. | Shared contracts between API and web; fewer silent mismatches. |
| **Express** | Minimal HTTP server for Node. | Routes, middleware, auth, errors—small surface, good for learning. |
| **PostgreSQL** | Relational SQL database (ACID). | Joins, indexes, transactions, normalization—industry default. |
| **Prisma** | ORM + migrations + typed client. | Fast schema iteration; still use `EXPLAIN` for performance lessons. |
| **Redis** | In-memory data store. | Same infra for **cache**, **rate limits**, and **queues** (different patterns). |
| **BullMQ** | Job queue on Redis. | Async work, retries, delayed/repeatable (**cron-like**) jobs in the worker. |
| **Socket.io** (or `ws`) | WebSocket library (rooms, fallbacks). | Push ticket/comment events to the browser without polling. |
| **Zod** | Runtime schema validation. | Validate API I/O; share shapes via `packages/shared`. |
| **TanStack Query** | React data fetching + client cache. | Lists, refetch after mutations, pagination UX. |
| **shadcn/ui + Tailwind** | Components + utility CSS. | Functional UI quickly—not a design portfolio. |
| **Docker Compose** | Local multi-container setup. | Postgres + Redis (optional MinIO later) without manual installs. |
| **k6** | Load-testing scripts. | Measure **latency** and **bottlenecks** (indexes, cache, DB limits). |
| **OpenAPI** | Machine-readable API spec. | Document routes; test edge cases in Bruno/Postman. |

**Optional later:** **MinIO** — S3-compatible object storage locally for realistic file keys and buckets.

---

## Runtime topology

```mermaid
flowchart LR
  browser[Browser]
  web[Next_js_3000]
  api[Express_API_4000]
  worker[Worker]
  redis[Redis]
  pg[Postgres]

  browser --> web
  web -->|REST| api
  browser -->|WebSocket| api
  api --> pg
  api --> redis
  worker --> redis
  worker --> pg
```

**Run locally:** `pnpm dev` → web (3000) + api (4000) + worker. Compose runs Postgres + Redis.

---

## Backend topics (what they mean + what you build)

### Authentication — *who are you?*

Prove identity: register/login, password hashing (bcrypt/argon2), **access token** + **refresh** rotation or session cookies, logout.

**In the app:** `/login`, `/register`; API middleware reads identity on every protected route.

---

### Authorization + RBAC — *what may you do?*

**Authorization** = per-request checks on a specific resource ("can this user edit *this* ticket?").

**RBAC** = roles (`owner`, `admin`, `member`, `viewer`) on org membership map to permissions. UI hides actions; **API must enforce** the same rules (never trust the client).

**In the app:** `/orgs/[orgId]/members`; seed four users—log in as each in different browsers to verify behavior.

---

### Queues — *do this later, reliably*

Work that must not block the HTTP response: notifications, file processing, exports. API **enqueues**; **worker** consumes with retries.

**Learn:** backpressure, retries, dead-letter / failed-job logging, **idempotency** (running twice must not corrupt data).

**In the app:** enqueue on ticket assign or comment; worker logs or "sends" notification.

---

### Cron jobs — *run on a schedule*

Periodic tasks: archive old tickets, nightly stats rollup, cleanup orphaned uploads.

**Learn:** repeatable BullMQ jobs or `node-cron` in **one** worker owner so multiple workers don't double-run the same schedule.

---

### Rate limiting — *fair use / abuse protection*

Cap requests per IP/user/route in a time window. Stricter on `POST /auth/login`.

**Learn:** `429 Too Many Requests`, `Retry-After`, Redis-backed store for multi-instance APIs.

**In the app:** spam login clicks until you hit 429.

---

### Caching + Redis

**Cache-aside:** read hot data (e.g. org dashboard summary) from Redis with TTL; **invalidate** on writes.

**Learn:** stale reads, TTL choice, cache stampede (optional), same Redis instance different key namespaces.

**In the app:** `/orgs/[orgId]` summary—compare fresh data after editing a ticket vs cached response.

---

### File uploads

Browser **multipart** upload; API validates size/MIME; store file (disk v1, MinIO stretch); save metadata in Postgres.

**Learn:** limits, streaming vs buffering, async processing in worker (thumbnails, virus scan stub).

**In the app:** upload on `/tickets/[ticketId]`.

---

### WebSockets

Long-lived connection; server **pushes** events (ticket updated, comment added) instead of polling.

**Learn:** auth on handshake, **rooms** (`project:{id}`), reconnects, emit **after** DB commit, ordering caveats.

**In the app:** live activity timeline on ticket page; "connected" badge.

---

### API design

Stable URLs, versioning (`/api/v1`), consistent errors `{ code, message, details? }`, pagination contracts, optional idempotency keys on writes.

**In the app:** OpenAPI spec in repo; Bruno/Postman for edge cases the UI doesn't cover.

---

### DB indexing

Indexes on real query paths (e.g. `tickets(project_id, status, updated_at)`). Use **`EXPLAIN (ANALYZE)`** to see index vs sequential scan.

**Learn:** tie indexes directly to **p95 latency** on list endpoints.

---

### Transactions

Multiple DB steps **all succeed or all roll back** (e.g. create ticket + audit row + bump `project.version`).

**Learn:** consistency, deadlocks under concurrency; not the same as two separate HTTP calls.

---

### Scaling (concept + light measurement)

Not Kubernetes on day one—understand **why** things break under load:

- DB connection pool exhaustion  
- Worker queue backlog  
- Redis single-thread limits  
- Stateless API vs WebSocket **sticky sessions** when scaling horizontally  

**In the app:** k6 script on ticket list; document one fixed bottleneck (missing index or no cache) with before/after p95.

---

## Related concepts (also in scope)

| Concept | Where it shows up |
|---------|-------------------|
| **N+1 queries** | Bad `GET /projects/:id/tickets` vs fixed join/`include`; compare query count and latency (`/dev/lab` optional). |
| **Normalization** | org → project → ticket → comment → attachment; optional `daily_stats` denormalized read model. |
| **Pagination** | **Cursor** on ticket lists (stable under writes); **offset** only for tiny admin lists. |
| **Why systems fail** | Short incident notes: Postgres/Redis timeouts, cache expiry herd, worker backlog. |
| **Bottlenecks / API latency** | Request timing middleware + k6 + `EXPLAIN`. |

---

## UI pages → what you test by clicking

| Page | Topics exercised |
|------|------------------|
| `/login`, `/register` | Auth, refresh, rate limit (429) |
| `/orgs/[orgId]` | Cached org summary |
| `/orgs/[orgId]/members` | RBAC, invites, role changes |
| `/projects/[projectId]` | Cursor pagination, ticket CRUD |
| `/tickets/[ticketId]` | Comments, uploads, WebSocket feed |
| `/dev/lab` (optional) | N+1 bad vs fixed API, timing badge |

---

## How to test (three layers)

1. **Primary — Next.js UI** — daily development; multi-role seed users.  
2. **Secondary — OpenAPI + Bruno/Postman** — invalid tokens, wrong org, retries.  
3. **Load — k6** — p95 before/after index/cache; UI not required.

---

## Phase 1 — Monorepo + Docker + health checks ✅ (current)

**Goal:** Three app processes and two infra containers talk to each other reliably before you write any business logic.

### What was implemented

| Piece | Path | Why it exists |
|-------|------|----------------|
| **pnpm workspace** | `pnpm-workspace.yaml`, root `package.json` | One repo, one `pnpm install`, shared lockfile. Apps import `packages/*` via `workspace:*`. |
| **Turbo** | `turbo.json` | `pnpm dev` runs **web**, **api**, and **worker** in parallel. `dependsOn: ["^build"]` builds `shared` + `db` first so imports resolve. |
| **Docker Compose** | `infra/docker-compose.yml` | Postgres 16 + Redis 7 locally—same ports you will use in production-style configs. Built-in **container healthchecks** (`pg_isready`, `redis-cli ping`). |
| **packages/shared** | Zod health schema, `probe()`, `aggregateStatus()` | **One contract** for health JSON across API, worker logs, and the web page—avoids three different response shapes. |
| **packages/db** | Prisma client + empty schema (datasource only) | Central DB access. `pingDatabase()` runs `SELECT 1`—works **before** tables exist in step 2. |
| **apps/api** | Express on port **4000**, `GET /api/v1/health` | Real HTTP server you will attach auth and routes to. Probes Postgres + Redis; returns **200 / 503** for load balancers later. |
| **apps/worker** | No HTTP yet—**stdout heartbeat** | Separate process from API (how workers scale independently). BullMQ comes in phase 8. |
| **apps/web** | Next.js on **3000**, home page | Your **test harness**: server-fetches API health so you see “can the UI reach the API?” immediately. |
| **.env.example** | Copy to `.env` | Single env file at repo root; api/worker load it via `dotenv` relative path. |

### Runtime picture (phase 1 only)

```mermaid
flowchart TB
  subgraph host [Your machine]
    web[Next.js :3000]
    api[Express :4000]
    worker[Worker no port]
  end
  subgraph docker [Docker Compose]
    pg[(Postgres :5432)]
    redis[(Redis :6379)]
  end
  web -->|GET health| api
  api --> pg
  api --> redis
  worker --> pg
  worker --> redis
```

### Health check semantics (learn this now)

- **`ok`** — every dependency probe succeeded.
- **`degraded`** — at least one dependency ok, at least one failed (partial outage).
- **`error`** — all probes failed (or API cannot function).

API maps that to HTTP: `200` for `ok`/`degraded`, `503` for `error`. Orchestrators (Kubernetes, Render, etc.) use this pattern—you are practicing it on day one.

### How to run and test this phase

```bash
pnpm install
cp .env.example .env
pnpm docker:up          # wait until containers healthy
pnpm dev                # web + api + worker
```

| Check | What success looks like |
|-------|-------------------------|
| Docker | `docker compose -f infra/docker-compose.yml ps` → postgres + redis **healthy** |
| API | Browser/curl: http://localhost:4000/api/v1/health → `"status":"ok"`, `"checks":{"postgres":"ok","redis":"ok"}` |
| Web | http://localhost:3000 → green-style status, JSON block matches API |
| Worker | Terminal: `[worker] ✓ health ok \| postgres=ok redis=ok` every 30s |
| Break-it test | `pnpm docker:down` → refresh web → API health shows **error** (proves probes work) |

**Common failures**

- **ECONNREFUSED on 5432/6379** — Compose not up or wrong `DATABASE_URL` / `REDIS_URL` in `.env`.
- **Prisma client missing** — run `pnpm db:generate` after install (close Studio first on Windows if EPERM).
- **Web shows API error but curl works** — check `NEXT_PUBLIC_API_URL` matches API port.

### What you are *not* building yet (on purpose)

No users, tickets, auth, Prisma models, BullMQ, or WebSockets—only **plumbing**. Step 2 adds schema + seed.

---

## Phase 2 — Schema + migrations + seed ✅ (current)

**Goal:** Real tables in Postgres + demo data (four RBAC users) so Phase 3 can add auth and APIs.

**In the repo:** `packages/db/prisma/schema.prisma` (models + indexes), `prisma/migrations/` (SQL history), `prisma/seed.ts` (demo org/tickets), `packages/db/src/index.ts` (app-facing `prisma` client), `packages/shared/src/domain.ts` (Zod enums for API/web).

### What each command does (run from repo root)

| Command | What it does | When you need it |
|---------|----------------|------------------|
| `pnpm db:generate` | Reads `schema.prisma` and writes TypeScript client code to `packages/db/generated/` so apps can type-check queries (`prisma.user.findMany()`, etc.). | After `pnpm install` or any schema edit. Not the database itself — just code. |
| `pnpm db:migrate` | Applies SQL in `prisma/migrations/` to Postgres (creates/updates tables). | Fresh DB or after you add a new migration. |
| `pnpm db:seed` | Runs `prisma/seed.ts` — inserts/updates demo org, users, tickets. | Any time you want sample data (safe to re-run). |
| `pnpm db:studio` | Opens a browser UI on http://localhost:5555 to view/edit rows. | Optional sanity check. |

**Order matters:** Postgres must be running → tables exist (`migrate`) → then seed fills them. `generate` is independent of Postgres (local files only).

### Run and test (in order)

```bash
pnpm install
Copy-Item .env.example .env          # once, if you don't have .env
pnpm docker:up                       # 1 — start Postgres
pnpm db:generate                     # 2 — build Prisma client (close Studio first on Windows if EPERM)
pnpm db:migrate                      # 3 — create tables
pnpm db:seed                         # 4 — insert demo data
pnpm db:studio                       # 5 — verify in browser (optional)
```

**You're done when:** seed prints four emails + `password123`, and Studio shows org `acme-learning`, 4 users, 4 tickets.

**Demo logins** (password `password123` for all): `owner@acme.test`, `admin@acme.test`, `member@acme.test`, `viewer@acme.test`.

---

## Suggested build order

1. Monorepo + Docker Compose + health checks ✅  
2. Schema + seed (four roles per org) ✅  
3. Auth API + login/register pages  
4. Org/project CRUD + RBAC in UI  
5. Tickets + comments + transactions + indexes  
6. Cursor pagination + N+1 lesson  
7. Redis rate limit + cache  
8. BullMQ + cron in worker  
9. File uploads  
10. WebSockets + OpenAPI + k6 + scaling notes  

---

## Repo layout (target)

```
apps/
  web/          # Next.js
  api/          # Express REST + Socket.io
  worker/       # BullMQ + cron
packages/
  db/           # Prisma
  shared/       # Zod schemas + types
infra/
  docker-compose.yml
scripts/
  k6/
docs/
  learning-map.md   # this file
```

---

## What medium depth explicitly skips (for later)

Multi-region, sagas, full observability stack, Kubernetes, sharded DB, WebAuthn, production email/SMS.

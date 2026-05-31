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

### File uploads ✅ (phase 8)

Browser **multipart** upload; API validates size/MIME; store file (disk v1, MinIO stretch); save metadata in Postgres.

**Learn:** limits, streaming vs buffering, async processing in worker (thumbnails, virus scan stub).

**In the app:** upload on `/tickets/[ticketId]` — see **Phase 8** below for how to test.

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
| **apps/worker** | BullMQ consumer + heartbeat | Separate process from API (how workers scale independently). Queue jobs in phase 7. |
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

## Phase 2 — Schema + migrations + seed ✅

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

## Phase 3 — Auth API + login/register pages ✅

**Goal:** Prove identity end-to-end — password login, short-lived access JWT, refresh token in an httpOnly cookie (hashed in Postgres).

**In the repo:**

| Piece | Path | What it does |
|-------|------|----------------|
| Auth routes | `apps/api/src/auth/routes.ts` | `POST register`, `login`, `refresh`, `logout`; `GET me` |
| Tokens | `apps/api/src/auth/tokens.ts` | Sign/verify access JWT; generate + hash refresh tokens |
| Middleware | `apps/api/src/auth/middleware.ts` | `Bearer` access token on protected routes |
| Shared schemas | `packages/shared/src/auth.ts` | Zod bodies/responses shared with web |
| Web UI | `apps/web/src/app/login`, `register`, `dashboard` | Forms + TanStack Query mutations/queries |
| Web client | `apps/web/src/lib/api-client.ts` | `fetch` to Express — **not** Next.js `app/api` routes |
| TanStack Query | `apps/web/src/lib/auth-queries.ts`, `app/providers.tsx` | Caching, loading/error state, cache seed after login |

**Env:** add `JWT_ACCESS_SECRET` to `.env` (see `.env.example`).

### Auth flow (what to understand)

1. **Login/register** → API returns `accessToken` in JSON + sets `refresh_token` **httpOnly** cookie.
2. **Browser** stores access token in `sessionStorage` (learning shortcut; production might use memory-only).
3. **`GET /api/v1/auth/me`** sends `Authorization: Bearer <accessToken>`.
4. **Access expires (~15m)** → `POST /api/v1/auth/refresh` uses cookie, rotates refresh row in DB, returns new access token.
5. **Logout** → deletes refresh row + clears cookie.

### Run and test (in order)

Prerequisites: Phase 2 done (`pnpm db:migrate`, `pnpm db:seed`).

```bash
# Add JWT secret once (or copy fresh .env.example → .env)
# JWT_ACCESS_SECRET=dev-only-change-me

pnpm install
pnpm docker:up
pnpm dev
```

| Check | How | Success |
|-------|-----|---------|
| **UI login** | http://localhost:3000/login → `member@acme.test` / `password123` | Redirects to `/dashboard`, shows email + Acme org + `MEMBER` role |
| **UI register** | http://localhost:3000/register → new email + org name | Dashboard lists your new org as `OWNER` |
| **API login (curl)** | See below | JSON with `accessToken` + `Set-Cookie: refresh_token` |
| **API me** | `curl` with Bearer token | Returns user + memberships |
| **Refresh** | `curl` with cookie jar | New `accessToken` without re-entering password |
| **Logout** | Dashboard “Log out” or `POST /logout` | `/dashboard` sends you back to login |
| **Wrong password** | Login with bad password | `401` + error message in UI |
| **RBAC preview** | Log in as `viewer@acme.test` vs `owner@acme.test` | Same dashboard shape, different `role` in memberships (RBAC on routes comes in phase 4) |

**curl examples** (PowerShell on Windows — use **`curl.exe`**; bare `curl` is an alias for `Invoke-WebRequest` and will fail. Saves cookies to `cookies.txt` in the repo root.)

```powershell
# Login (seed user) — write JSON to a file (PowerShell mangles inline -d quotes)
@'
{"email":"member@acme.test","password":"password123"}
'@ | Set-Content -NoNewline -Encoding utf8 login-body.json
curl.exe -s -c cookies.txt -X POST http://localhost:4000/api/v1/auth/login `
  -H "Content-Type: application/json" `
  -d "@login-body.json"

# Me (paste accessToken from login response)
curl.exe -s http://localhost:4000/api/v1/auth/me `
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"

# Refresh (uses cookie file)
curl.exe -s -b cookies.txt -c cookies.txt -X POST http://localhost:4000/api/v1/auth/refresh

# Logout
curl.exe -s -b cookies.txt -X POST http://localhost:4000/api/v1/auth/logout
```

Git Bash / WSL: use `curl` (not `.exe`) and `\` line continuations; inline `-d '{"email":...}'` works there.

**Common failures**

- **`Missing required environment variable: JWT_ACCESS_SECRET`** — add it to root `.env`.
- **`curl: Parameter '-c' is ambiguous`** (PowerShell) — use `curl.exe`, not `curl`.
- **Login works in curl but not in browser** — API CORS must allow `WEB_URL` with `credentials: true` (already set); `NEXT_PUBLIC_API_URL` must be `http://localhost:4000`.
- **Dashboard kicks you to login immediately** — cookie path is `/api/v1/auth`; refresh must hit that path (web client does). Clear site cookies and log in again.
- **409 on register** — email already exists (seed or prior signup).

### What you are *not* building yet (after phase 3)

RBAC on mutating routes, org/project CRUD UI — done in phase 4. Tickets, rate limits, cache — later phases.

---

## Phase 4 — Org/project CRUD + RBAC in UI ✅

**Goal:** Mutating API routes enforce roles; the UI hides actions you cannot perform. Same `can(role, action)` helper on server and client.

**In the repo:**

| Piece | Path | What it does |
|-------|------|----------------|
| RBAC policy | `packages/shared/src/rbac.ts` | `can(role, action)` — VIEWER read-only, MEMBER creates/edits projects, ADMIN + org rename + member roles + delete projects, OWNER all |
| Org/project schemas | `packages/shared/src/orgs.ts` | Zod request/response shapes |
| Org API | `apps/api/src/orgs/routes.ts` | Org detail, rename, members list, role change, project list/create |
| Project API | `apps/api/src/projects/routes.ts` | Project get, update, delete |
| Membership lookup | `apps/api/src/rbac/membership.ts` | Loads your role for an org before each check |
| Web org page | `apps/web/src/app/orgs/[orgId]/page.tsx` | Rename org, list/create projects |
| Web members | `apps/web/src/app/orgs/[orgId]/members/page.tsx` | Table + role dropdown (admin/owner only) |
| Web project | `apps/web/src/app/projects/[projectId]/page.tsx` | Edit/delete project by role |
| API client | `apps/web/src/lib/api-client.ts`, `org-queries.ts` | Authenticated fetch + TanStack Query |

### Role cheat sheet (Acme seed org)

| Role | Org rename | Change member roles | Create/edit project | Delete project |
|------|------------|---------------------|---------------------|----------------|
| VIEWER | no | no (read table) | no | no |
| MEMBER | no | no | yes | no |
| ADMIN | yes | yes (not owner row) | yes | yes |
| OWNER | yes | yes (not your own row) | yes | yes |

### Run and test (in order)

Prerequisites: phases 1–3 done (`pnpm db:seed`, `JWT_ACCESS_SECRET` in `.env`).

```bash
pnpm docker:up
pnpm dev
```

| Check | How | Success |
|-------|-----|---------|
| **Enter org** | Login → dashboard → click **Acme Learning** | Org page shows slug `acme-learning`, your role, seed project **Platform** |
| **Viewer locked** | Login `viewer@acme.test` / `password123` | No “Rename org”, no “Create project”; open Platform → read-only hint |
| **Member creates** | Login `member@acme.test` | Create project “Mobile” → appears in list → open it → can edit, no delete |
| **Admin deletes** | Login `admin@acme.test` | Delete a test project you created; rename org (optional) |
| **Member roles** | Login `admin@acme.test` → **Manage members & roles** | Change `member@acme.test` to VIEWER; log in as member → create project fails (403) |
| **Owner rules** | Login `owner@acme.test` → members page | Cannot change your own role; can change others including OWNER (careful in dev) |
| **API enforcement** | curl with Bearer token as viewer, `POST .../orgs/{id}/projects` | `403` even if UI hid the button |

**Quick UI path:** `/dashboard` → org link → `/orgs/{orgId}` → members link → `/orgs/{orgId}/members` → project link → `/projects/{projectId}`.

**curl (get org id from dashboard JSON or Studio):** after login, use `accessToken` from response.

```powershell
@'
{"email":"admin@acme.test","password":"password123"}
'@ | Set-Content -NoNewline -Encoding utf8 login-body.json; curl.exe -s -c cookies.txt -X POST http://localhost:4000/api/v1/auth/login -H "Content-Type: application/json" -d "@login-body.json"
# Copy accessToken, then (replace ORG_ID and TOKEN):
curl.exe -s http://localhost:4000/api/v1/orgs/ORG_ID/projects -H "Authorization: Bearer TOKEN"
```

**Common failures**

- **403 on everything** — wrong org id or not a member of that org.
- **Dropdown does nothing** — viewer/member role; or changing your own row (blocked).
- **Project gone after delete** — expected; list is on org page.

### What you are *not* building yet (after phase 4)

Tickets, comments, transactions, pagination, Redis, uploads — phase 5+.

---

## Phase 5 — Tickets, comments, transactions, cursor pagination, N+1 ✅

**Goal:** Practice **data-layer patterns** that show up in almost every real API—not “build a ticket app for its own sake.”

### Why this phase exists (read this first)

Phases 1–4 were **plumbing + access control**. Phase 5 is **“what happens when the database does real work.”** You already had `tickets` and `comments` tables from phase 2; this phase wires them to HTTP and teaches four ideas:

| Idea | Plain English | Where in the app |
|------|---------------|------------------|
| **Parent/child data** | A project has many tickets; a ticket has many comments. Normal relational modeling. | Project page list, ticket page comments |
| **Transaction** | Several DB writes must succeed **together** or not at all—no half-finished business events. | Create ticket → also audit log + bump `project.version` |
| **Cursor pagination** | “Give me the next page” without `OFFSET` skipping/duplicating rows when data changes. | **Load more** on project page (`limit=2` on purpose) |
| **N+1 queries** | One list query + N extra queries = slow; fix with `include`/join. | `?badN1=1` vs default on ticket list API |
| **Index** | Tell Postgres how rows are sorted/filtered so list queries don’t scan the whole table. | `@@index([projectId, status, updatedAt])` in schema |

**Tickets and comments in the UI** are just the **smallest domain** to practice those patterns. In a job interview you’d say the same things about orders/line-items, posts/comments, or messages/replies.

### What you should be able to explain after this phase

1. **Why not three separate API calls** for create ticket + audit + version bump? — Because another request could run in between; you’d get a ticket with no audit row, or version out of sync. One **transaction** = one atomic unit.
2. **Why cursor instead of `?page=2` offset?** — Offset says “skip 20 rows”; if someone inserts a row while you paginate, you can **see duplicates or miss rows**. Cursor says “everything **older than** this `(updatedAt, id)`”—stable if new tickets arrive at the top.
3. **What N+1 looks like** — “Load 10 tickets” = 1 query; then 10 more queries for assignee emails = 11 round-trips. Bad at scale. **Fix:** one query with `include: { assignee }`.
4. **Why an index on `(project_id, status, updated_at)`** — Your list filters by project and sorts by `updated_at`. Without an index, Postgres reads every ticket in the DB (sequential scan). With it, it jumps to that project’s rows (index scan). You won’t *feel* it with 4 seed rows; `EXPLAIN` is how you learn before you have a million rows.

### Testing is not busywork — each check proves one idea

You don’t need to run every row in the table below. Use it as a map: **“When I do X, I’m checking that Y works.”**

| You do this (UI) | You are proving |
|------------------|----------------|
| See ticket list on project page | Auth + RBAC + list query + index path work |
| Click **Load more** twice | Cursor pagination returns `nextCursor` and the second page is different rows |
| Create a ticket | POST works; **transaction** ran (see version + audit below) |
| Project **version** went up by 1 | Third step of the transaction (`project.version` increment) committed |
| Studio → new `audit_logs` row | Second step of the transaction (audit trail) committed |
| Open ticket, post comment | Child table + `ticket:comment` permission (comment is a **simple** single insert—no transaction needed on purpose) |
| Login as viewer | Same routes, API returns 403 if you bypass UI—authorization still enforced |
| curl `badN1=1&debug=1` vs normal | You can **see** extra DB round-trips in `_debug.extraQueries` |

**Minimum “I got phase 5” path:** create one ticket (watch version), load more once (cursor), post one comment, optionally one curl N+1 compare. Skip EXPLAIN until you care about performance—that’s the stretch, not the gate.

**In the repo:**

| Piece | Path | What it does |
|-------|------|----------------|
| Ticket schemas | `packages/shared/src/tickets.ts` | Zod shapes for tickets, comments, cursor list response |
| RBAC | `packages/shared/src/rbac.ts` | `ticket:read/create/update/comment` — viewers read-only |
| List + create | `apps/api/src/projects/routes.ts` | `GET/POST .../projects/:id/tickets` |
| Ticket detail | `apps/api/src/tickets/routes.ts` | `GET/PATCH .../tickets/:id`, comments `GET/POST` |
| Cursor helper | `apps/api/src/lib/cursor.ts` | Encode/decode `(updatedAt, id)` cursor |
| Project UI | `apps/web/src/app/projects/[projectId]/page.tsx` | Ticket table, **Load more**, create form |
| Ticket UI | `apps/web/src/app/tickets/[ticketId]/page.tsx` | Edit status/title/body, comments |
| Web client | `apps/web/src/lib/api-client.ts`, `ticket-queries.ts` | Fetch + TanStack Query |

**Index already in schema:** `tickets(project_id, status, updated_at)` — used by the list query. Run `EXPLAIN` below to see it.

### Transaction (ticket create)

`POST /projects/:projectId/tickets` runs one Prisma `$transaction`:

1. Insert ticket  
2. Insert `audit_logs` row (`ticket.created`)  
3. `project.version` increment  

If any step fails, all roll back. After creating a ticket, refresh the project page — **version** should go up by 1.

### Cursor pagination

- List ordered by `updatedAt desc, id desc` (stable under concurrent writes).
- Response includes `nextCursor`; pass it as `?cursor=` for the next page.
- UI uses `limit=2` so 4 seed tickets → click **Load more** twice.

### N+1 lesson (optional curl)

Default list uses one query with `include: { assignee }`.

Bad mode: `?badN1=1` — fetches tickets, then **one query per assignee**. Add `&debug=1` to see counts in JSON:

```powershell
# Login first (see phase 3 curl), copy TOKEN and PROJECT_ID (seed: seed-project-platform)
curl.exe -s "http://localhost:4000/api/v1/projects/seed-project-platform/tickets?limit=10&debug=1" -H "Authorization: Bearer TOKEN"
curl.exe -s "http://localhost:4000/api/v1/projects/seed-project-platform/tickets?limit=10&badN1=1&debug=1" -H "Authorization: Bearer TOKEN"
```

Compare `_debug.extraQueries` — bad mode adds one query per ticket with an assignee.

### EXPLAIN (index check)

In psql or Prisma Studio SQL (Postgres must be up):

```sql
EXPLAIN ANALYZE
SELECT * FROM tickets
WHERE project_id = 'seed-project-platform'
ORDER BY updated_at DESC, id DESC
LIMIT 3;
```

Look for **Index Scan** on `tickets_project_id_status_updated_at_idx` (name may vary). Without the index you'd see **Seq Scan** on larger tables.

### Role cheat sheet (tickets)

| Role | View list | Create | Edit ticket | Comment |
|------|-----------|--------|-------------|---------|
| VIEWER | yes | no | no | no |
| MEMBER+ | yes | yes | yes | yes |

### Run and test (in order)

Prerequisites: phases 1–4 done (`pnpm db:seed`, `JWT_ACCESS_SECRET` in `.env`).

```bash
pnpm docker:up
pnpm dev
```

| Check | How | Success |
|-------|-----|---------|
| **Ticket list** | Login → dashboard → Acme → **Platform** project | 4 seed tickets in table |
| **Cursor pages** | Click **Load more (cursor pagination)** | 2 tickets per page until done |
| **Create ticket** | As `member@acme.test`, fill New ticket form | Ticket appears; project **version** increments |
| **Transaction proof** | Prisma Studio → `audit_logs` | New row with `action = ticket.created` |
| **Ticket detail** | Click any ticket title | `/tickets/{id}` — edit status, see body |
| **Comments** | Open **RBAC middleware** seed ticket | Seed comment visible; post another as member |
| **Viewer locked** | Login `viewer@acme.test` | Can open tickets, no create/edit/comment forms |
| **N+1 compare** | curl fixed vs `badN1=1&debug=1` | `extraQueries` higher in bad mode |

**Quick UI path:** `/dashboard` → org → **Platform** → ticket link → `/tickets/{id}`.

**Seed ticket ids** (stable): `seed-ticket-auth`, `seed-ticket-rbac`, `seed-ticket-pagination`, `seed-ticket-closed`.

**Common failures**

- **Empty ticket list** — run `pnpm db:seed`; project id must be `seed-project-platform`.
- **403 on create** — logged in as viewer, or not an org member.
- **Version unchanged** — create failed silently; check API error in UI or network tab.
- **Invalid cursor** — don't hand-edit cursor strings; use `nextCursor` from the API.

### What you are *not* building yet (after phase 5)

Redis cache/rate limits — phase 6; BullMQ, uploads, WebSockets — later phases.

---

## Phase 6 — Redis rate limit + cache ✅

**Goal:** Use the Redis you already run for Compose—**rate limit** abusive login attempts and **cache-aside** a small org dashboard summary. Same Redis instance, different key prefixes (`rl:` vs `cache:`).

**In the repo:**

| Piece | Path | What it does |
|-------|------|----------------|
| Login rate limit | `apps/api/src/lib/rate-limit.ts` | Fixed window: **5 requests / 60s / IP** on `POST /auth/login` → `429` + `Retry-After` |
| Cache helpers | `apps/api/src/lib/org-summary-cache.ts` | `GET` cache-aside, `DEL` on writes, **30s TTL** |
| Summary API | `apps/api/src/orgs/routes.ts` | `GET /orgs/:orgId/summary` — project/ticket/member counts |
| Invalidation | org rename, project create/delete, ticket create | Deletes `cache:org:{orgId}:summary` |
| Shared schema | `packages/shared/src/orgs.ts` | `orgSummarySchema` + `cached` flag |
| Org UI | `apps/web/src/app/orgs/[orgId]/page.tsx` | “Dashboard summary” card shows counts + cache hit/miss hint |

### What you are proving

| You do this | You are proving |
|-------------|-----------------|
| Spam login (6+ tries in 1 min) | Redis-backed limiter returns **429** with **Retry-After** |
| Open org page twice within 30s | Second `GET .../summary` has `"cached": true` |
| Create ticket or project | Summary `ticketCount` / `projectCount` updates (cache invalidated) |
| `redis-cli KEYS 'cache:*'` | Key appears after first summary read, gone after invalidation |

### Run and test (in order)

Prerequisites: phases 1–5 done, Redis healthy (`pnpm docker:up`).

```bash
pnpm dev
```

| Check | How | Success |
|-------|-----|---------|
| **Redis up** | http://localhost:4000/api/v1/health | `"redis":"ok"` |
| **Summary (miss)** | Login → Acme org page | Summary shows counts + “fresh from database” |
| **Summary (hit)** | Refresh org page within 30s | “served from Redis cache” |
| **Invalidate** | Platform project → create ticket → back to org page | Ticket count +1; first load fresh again |
| **429 login** | Wrong password 6× in a row (or curl loop below) | `Too many requests`, `Retry-After` header |

**curl — rate limit (PowerShell):**

```powershell
@'
{"email":"member@acme.test","password":"wrong"}
'@ | Set-Content -NoNewline -Encoding utf8 bad-login.json
1..6 | ForEach-Object {
  curl.exe -s -w "`nHTTP %{http_code}`n" -X POST http://localhost:4000/api/v1/auth/login `
    -H "Content-Type: application/json" -d "@bad-login.json"
}
```

Expect attempts 1–5 → `401`; attempt 6 → `429`.

**curl — cache (get org id from dashboard or Studio `organizations` where slug = `acme-learning`):**

```powershell
# After login, copy TOKEN and ORG_ID
curl.exe -s http://localhost:4000/api/v1/orgs/ORG_ID/summary -H "Authorization: Bearer TOKEN"
# Run twice quickly — second response has "cached":true
```

**redis-cli (optional):**

```bash
docker exec -it team-workspace-redis redis-cli KEYS 'cache:*'
docker exec -it team-workspace-redis redis-cli KEYS 'rl:*'
```

### Key prefixes (same Redis, different jobs)

| Prefix | Example | Purpose |
|--------|---------|---------|
| `rl:auth:login:` | `rl:auth:login:127.0.0.1` | Rate limit counter + TTL |
| `cache:org:` | `cache:org:{orgId}:summary` | JSON summary, 30s EX |

**Common failures**

- **Rate limit never triggers** — waits reset after 60s; use curl loop, not one slow UI click.
- **Always `cached: false`** — Redis down (health degraded); limiter fails open, cache skips write.
- **Counts stale > 30s** — TTL expired naturally; invalidate only runs on listed writes.

### What you are *not* building yet (after phase 6)

File uploads — phase 8; WebSockets + k6 — phase 9.

---

## Phase 7 — BullMQ + cron in worker ✅

### What this phase is (plain English)

Until now, **everything happened inside the API** when you clicked Save: save to Postgres, return JSON, done.

Phase 7 adds: **“do this later” work** on a **second Node process** (`apps/worker`).

| You do in the browser | API (fast) | Worker (slow / later) |
|------------------------|------------|----------------------|
| Post a comment | Saves comment in Postgres → **immediately** shows in UI | Picks up a **job** from Redis → `console.log` pretending to email someone |
| (nothing — timer) | — | Every **60 seconds**, counts tickets by status and logs the totals |

**You are not sending real email.** The worker only prints lines so you can *see* the split: API responds first, worker runs after.

**Why Redis again?** Phase 6 used Redis for cache + rate limits. Phase 7 uses the **same Redis** as a **to-do list** (queue) between API and worker.

---

### The three processes you must have running

```text
pnpm docker:up    →  Postgres + Redis in Docker
pnpm dev          →  web (3000) + api (4000) + worker (no browser port)
```

When `pnpm dev` works, you have **three app processes**. Phase 7 only cares about **api** + **worker** + **Redis**.

If the worker can't reach Redis you get `ECONNREFUSED ... 6379` — run `pnpm docker:up` and restart `pnpm dev`.

---

### What “success” looks like (only two proofs)

Open the terminal where **`pnpm dev`** is running. Filter mentally for lines that start with `@workspace/worker:dev:`.

**Proof A — scheduled job (cron).** You do nothing; wait up to 60 seconds.

```text
@workspace/worker:dev: [worker] stats rollup (all orgs) tickets by status: { OPEN: 3, IN_PROGRESS: 2, CLOSED: 1 }
```

Numbers can differ if you created tickets. **If you see this line, cron + worker + DB work.**

**Proof B — queue job (comment).** You post one comment (steps below).

```text
@workspace/worker:dev: [worker] notify (comment) ticket=seed-ticket-auth "Implement login and refresh rotation" by member@acme.test → member@acme.test
```

**If you see this line right after posting a comment, the API → Redis queue → worker path works.**

Phase 7 is **done** when you have seen **both** A and B at least once.

---

### Test B step by step (comment → fake notification)

**Before you start:** `pnpm docker:up` and `pnpm dev` are already running.

| Step | What you do | What you should see |
|------|-------------|---------------------|
| 1 | Browser: http://localhost:3000/login | Login form |
| 2 | Email `member@acme.test`, password `password123`, sign in | Dashboard |
| 3 | Open this link directly: http://localhost:3000/tickets/seed-ticket-auth | Ticket page titled **Implement login and refresh rotation** |
| 4 | Under the title, small text includes **assignee** `member@acme.test` | Confirms this ticket has someone to “notify” |
| 5 | Scroll to **Comments**, type `hello queue`, click **Post comment** | Your comment appears in the list **right away** (API already finished) |
| 6 | Look at the `pnpm dev` terminal (not the browser) | Within a second or two: a `notify (comment)` line like Proof B above |

**If step 6 shows nothing:**

- Confirm the comment actually saved (step 5). If the UI errored, the job was never queued.
- Search the **api** lines in the same terminal for `[api] enqueue notify failed` (Redis was down).
- Make sure you used the ticket in step 3, not **RBAC middleware** — that ticket has no assignee; you still get a `notify` line but **without** the `→ email` part.

---

### What Proof A means (you don't click anything)

On worker startup it registers a **repeatable job** in BullMQ: “every 60s, count tickets grouped by status and log.”

That mimics a nightly report cron, but sped up for learning (`STATS_CRON_EVERY_MS` in `.env`).

---

### What happens under the hood (one comment)

```text
Browser  →  API: POST /tickets/.../comments
              1. INSERT comment in Postgres
              2. queue.add("notify", { ticketId, title, emails... })  → Redis
              3. Return 201 to browser  (does NOT wait for worker)

Worker  →  constantly listens on Redis queue "workspace"
              4. Sees "notify" job
              5. console.log('[worker] notify (comment) ...')
```

The browser never talks to the worker. That's intentional.

---

### Optional: Proof C (assign) — skip unless you want curl practice

The UI cannot change assignee yet. Assign uses the API only. **Not required** to finish phase 7.

---

### Where the code lives (when you want to read it)

| File | Role |
|------|------|
| `apps/api/src/tickets/routes.ts` | After comment / assignee change → calls enqueue |
| `apps/api/src/lib/queue.ts` | Pushes job into Redis (`enqueueNotify`) |
| `apps/worker/src/queue.ts` | BullMQ worker + 60s scheduler |
| `apps/worker/src/jobs.ts` | `console.log` for notify + DB count for stats |
| `packages/shared/src/queue.ts` | Shared job names + payload shape |

---

### Common failures

| Symptom | Likely cause |
|---------|----------------|
| `ECONNREFUSED ::1:6379` on worker | Redis container not running → `pnpm docker:up` |
| Stats line never appears | Wait 60s; or set `STATS_CRON_EVERY_MS=10000` in `.env` and restart `pnpm dev` |
| Comment works, no `notify` line | Worker crashed; or enqueue failed — check api log |
| Only `health ok` lines | Normal heartbeat every 30s — keep waiting or trigger Proof B |

---

### What you are *not* building yet (after phase 7)

Real email/Slack, dead-letter UI, idempotency keys — optional stretch; WebSockets + k6 are phase 9.

---

## Phase 8 — File uploads ✅

### What this phase is (plain English)

Tickets can have **files** (screenshots, PDFs, notes). The browser sends **multipart/form-data**; the API saves the bytes on **local disk** and stores **metadata** in Postgres (`attachments` table). A tiny **worker job** pretends to virus-scan the file after upload (same queue pattern as phase 7).

**You are not using S3/MinIO yet** — just a gitignored `uploads/` folder at the repo root.

---

### The three processes (same as phase 7)

```text
pnpm docker:up    →  Postgres + Redis
pnpm dev          →  web + api + worker
```

---

### What “success” looks like (two proofs)

**Proof A — UI upload + list.** Member uploads a small file on a ticket; it appears in the attachments list; **Download** saves/opens it.

**Proof B — worker stub.** Right after upload, the `pnpm dev` terminal shows:

```text
@workspace/worker:dev: [worker] process attachment id=... ticket=... "yourfile.txt" (text/plain) — virus scan stub OK
```

Phase 8 is **done** when you have seen **both** at least once.

---

### Test step by step (UI)

| Step | What you do | What you should see |
|------|-------------|---------------------|
| 1 | `pnpm dev` + login as `member@acme.test` / `password123` | Dashboard |
| 2 | Open http://localhost:3000/tickets/seed-ticket-auth | Ticket **Implement login and refresh rotation** |
| 3 | **Attachments** section | Seed file `auth-flow.png` listed (re-run `pnpm db:seed` if download says missing on disk) |
| 4 | Click **auth-flow.png** | Browser downloads/opens the placeholder file |
| 5 | Choose a small `.txt` or `.png` (&lt; 2 MB), click **Upload** | New row in the list immediately |
| 6 | Watch `pnpm dev` terminal | `process attachment` line (Proof B) within a second or two |

**Viewer check (RBAC):** log in as `viewer@acme.test` — same ticket shows attachments but **no upload form**.

---

### Allowed files (keep it boring on purpose)

| Rule | Value |
|------|--------|
| Max size | 2 MB (`MAX_UPLOAD_BYTES` in `.env`) |
| Types | PNG, JPEG, GIF, PDF, plain text |
| Multipart field name | `file` |

Wrong type or too large → `400` / `413` with `{ "error": "..." }`.

---

### What happens under the hood (one upload)

```text
Browser  →  API: POST /tickets/:id/attachments  (multipart)
              1. multer writes file to uploads/{uuid}.ext
              2. INSERT row in attachments (storage_key, mime, size, …)
              3. queue.add("process-attachment", …)  → Redis
              4. Return 201 + attachment JSON

Worker  →  logs virus-scan stub for that attachment id
```

Download is a separate **GET** with your Bearer token (not a public URL).

---

### curl (optional)

After login, save token and pick a ticket id:

```powershell
curl.exe -s -X POST "http://localhost:4000/api/v1/tickets/seed-ticket-auth/attachments" `
  -H "Authorization: Bearer TOKEN" `
  -F "file=@C:\path\to\note.txt"
```

List:

```powershell
curl.exe -s "http://localhost:4000/api/v1/tickets/seed-ticket-auth/attachments" `
  -H "Authorization: Bearer TOKEN"
```

---

### Where the code lives

| File | Role |
|------|------|
| `apps/api/src/lib/uploads.ts` | multer disk storage + MIME allowlist |
| `apps/api/src/tickets/routes.ts` | list / upload / download routes |
| `apps/api/src/lib/queue.ts` | `enqueueProcessAttachment` |
| `packages/shared/src/attachments.ts` | Zod shapes for API + web |
| `apps/worker/src/jobs.ts` | `handleProcessAttachment` stub |
| `apps/web/src/app/tickets/[ticketId]/page.tsx` | file input + list + download |

---

### Common failures

| Symptom | Likely cause |
|---------|----------------|
| `File type not allowed` | MIME not in allowlist (e.g. `.zip`) |
| `File too large` | Over 2 MB |
| `File missing on disk` for seed file | Run `pnpm db:seed` (writes `uploads/seed/auth-flow.png`) |
| Upload OK, no worker line | Worker down or Redis unreachable |
| Viewer sees upload form | Should not — check you are on viewer account |

---

### What you are *not* building yet (after phase 8)

MinIO/S3, image thumbnails, real virus scanning — optional stretch goals beyond phase 9.

---

## Phase 9 — WebSockets + OpenAPI + k6 + scaling notes ✅

### What this phase is (plain English)

The **last learning slice**: push ticket activity to the browser over **WebSockets** (no polling), keep a hand-written **OpenAPI** file for Bruno/Postman, run a tiny **k6** script against the ticket list, and read short **scaling notes** so you know what breaks first under load.

**You are not building** multi-region, Kubernetes, sticky-session load balancers, or auto-generated OpenAPI from code.

---

### The three processes (unchanged)

```text
pnpm docker:up    →  Postgres + Redis
pnpm dev          →  web + api + worker
```

On API startup you should also see: `[api] WebSocket ready at /socket.io`

---

### What “success” looks like (three proofs)

**Proof A — WebSocket live feed.** Open http://localhost:3000/tickets/seed-ticket-auth in **two** browser windows (same user or different — both must be org members). In window A, post a comment or save an edit. Window B shows **● connected** and a new line under **Live activity** without refresh. Comments list in B also updates.

**Proof B — OpenAPI import.** Open `docs/openapi.yaml` in Bruno or Postman. Run `POST /auth/login` with seed creds → copy `accessToken` → call `GET /projects/seed-project-platform/tickets` with Bearer auth → 200.

**Proof C — k6 smoke load.** With `pnpm dev` running:

```powershell
k6 run scripts/k6/ticket-list.js
```

You get a summary with **http_req_duration p(95)** under the 500 ms threshold (10 VUs, 30 s). Watch the API terminal — each request logs e.g. `[api] GET /api/v1/projects/.../tickets 200 12.3ms`.

Phase 9 is **done** when you have seen **A + B + C** at least once.

---

### Test step by step (WebSocket — Proof A)

| Step | What you do | What you should see |
|------|-------------|---------------------|
| 1 | `pnpm dev`, login as `member@acme.test` / `password123` | Dashboard |
| 2 | Open ticket in **Chrome normal** + **Chrome incognito** (or two browsers) | Both on same ticket URL |
| 3 | Check **Live activity** on both | **● connected** on each |
| 4 | In window A: post comment `hello from A` | A shows comment in list |
| 5 | Look at window B (don't refresh) | New activity line + comment appears |
| 6 | In A: change status, click **Save** | B shows `update: Updated status → …` |

**Viewer check:** viewer can connect and see activity but cannot post (same as before).

---

### Test step by step (OpenAPI — Proof B)

| Step | What you do | What you should see |
|------|-------------|---------------------|
| 1 | Import `docs/openapi.yaml` | Collection with `/auth/login`, tickets, etc. |
| 2 | `POST /auth/login` body `{ "email": "member@acme.test", "password": "password123" }` | `accessToken` in JSON |
| 3 | Set collection auth → Bearer → paste token | — |
| 4 | `GET /projects/seed-project-platform/tickets?limit=10` | 200, `tickets` array (4 seed rows) |
| 5 | `GET /projects/seed-project-platform/tickets` **without** token | 401 |

Try an edge case the UI hides: `PATCH /tickets/seed-ticket-auth` with viewer token → 403.

---

### Test step by step (k6 — Proof C)

**Install k6 once:** https://k6.io/docs/get-started/installation/ (Windows: `choco install k6` or MSI from releases).

```powershell
# API + DB + Redis must be up
pnpm dev

# In another terminal, from repo root:
k6 run scripts/k6/ticket-list.js
```

Optional — compare N+1 latency (phase 5 lesson):

```powershell
# Add badN1=1 to the script URL manually, or hit once with curl and watch [api] timing log:
curl.exe -s "http://localhost:4000/api/v1/projects/seed-project-platform/tickets?limit=10&badN1=1" -H "Authorization: Bearer TOKEN"
```

Expect higher ms in the API log vs the normal list.

---

### What happens under the hood (WebSocket)

```text
Browser  →  Socket.io connect with auth: { token: accessJWT }
              emit join-ticket { ticketId }
              API verifies JWT + org membership → joins room ticket:{id}

Browser  →  REST POST /tickets/:id/comments
              1. INSERT comment (Postgres)
              2. enqueue notify job (worker — phase 7)
              3. emit ticket:activity to room  ← phase 9
              4. Return 201

Other browser in same room  →  receives ticket:activity → updates UI
```

Emit happens **after** DB commit (same handler, before HTTP response).

---

### Scaling notes (read, don't build)

| Bottleneck | Symptom | What you'd do in production |
|------------|---------|------------------------------|
| **Postgres connections** | API slow, `too many clients` | Pool size limits, PgBouncer, read replicas for lists |
| **Missing index / N+1** | p95 spikes on list routes | Indexes on query paths; fix includes (phase 5) |
| **Redis single thread** | Rate limit / cache latency | Separate Redis for cache vs queues; scale vertically first |
| **Worker backlog** | Jobs lag minutes behind | More worker processes, concurrency tuning |
| **WebSocket fan-out** | CPU on API when many tabs open | Sticky sessions or Redis adapter for Socket.io across API instances |
| **Stateless REST vs sticky WS** | Load balancer breaks sockets | Session affinity on `/socket.io` or dedicated realtime service |

This repo stays **one API process** — the table is for interviews and day-two ops thinking.

---

### Where the code lives

| File | Role |
|------|------|
| `apps/api/src/ws.ts` | Socket.io auth, `join-ticket`, `emitTicketActivity` |
| `apps/api/src/index.ts` | HTTP server + attach WebSocket |
| `apps/api/src/lib/request-timing.ts` | `[api] METHOD path status Xms` logs |
| `apps/api/src/tickets/routes.ts` | Emit on comment + patch |
| `packages/shared/src/activity.ts` | Shared event shape |
| `apps/web/src/lib/use-ticket-socket.ts` | Client hook |
| `apps/web/src/app/tickets/[ticketId]/page.tsx` | Live activity UI |
| `docs/openapi.yaml` | Import into Bruno/Postman |
| `scripts/k6/ticket-list.js` | Load script |

---

### Common failures

| Symptom | Likely cause |
|---------|----------------|
| **○ offline** on ticket page | Not logged in; expired token — re-login |
| Connected but no events in other tab | Different ticket URL; or viewer on ticket user can't read |
| k6 login fails | API down; wrong seed password; rate limit — wait 1 min |
| k6 `command not found` | Install k6 (not an npm package in this repo) |
| OpenAPI import empty paths | Point tool at `docs/openapi.yaml` in repo root |

---

### What you are *not* building (project complete)

Multi-region, Kubernetes, MinIO/S3, real virus scan, production email, full observability stack, auto-generated OpenAPI — see **What medium depth explicitly skips** below.

---

## Suggested build order

1. Monorepo + Docker Compose + health checks ✅  
2. Schema + seed (four roles per org) ✅  
3. Auth API + login/register pages ✅  
4. Org/project CRUD + RBAC in UI ✅  
5. Tickets + comments + transactions + indexes + cursor pagination + N+1 ✅  
6. Redis rate limit + cache ✅  
7. BullMQ + cron in worker ✅  
8. File uploads ✅  
9. WebSockets + OpenAPI + k6 + scaling notes ✅  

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

---
name: Backend Learning Project
overview: "A single medium-difficulty “realistic monolith” you build in phases: one HTTP API, one worker process, PostgreSQL, Redis, and Docker Compose—each phase deliberately exercises auth, RBAC, queues, cron, caching, uploads, WebSockets, solid API/DB design, and performance pitfalls (N+1, latency, bottlenecks) with measurable before/after improvements."
todos:
  - id: bootstrap-compose
    content: Add Docker Compose for Postgres, Redis, MinIO; scaffold api + worker apps with shared env + health endpoints
    status: pending
  - id: db-auth-rbac
    content: Migrations for org/user/roles; implement auth (hashing, JWT+refresh) and centralized RBAC policy wired into routes
    status: pending
  - id: core-domain
    content: CRUD projects/tasks/comments; transactional flows; cursor+offset pagination; add indexes + EXPLAIN exercises
    status: pending
  - id: redis-cross-cutting
    content: Redis cache-aside + invalidation; rate limiting middleware; queue integration from API to worker
    status: pending
  - id: uploads-jobs-cron
    content: Multipart uploads to local/MinIO; background processing job; cron aggregates + cleanup in worker
    status: pending
  - id: realtime-observe
    content: Authenticated WebSocket activity feed; structured latency logging; k6 script + N+1 bad/good comparison notes
    status: pending
isProject: false
---

# Backend learning project (medium difficulty)

## Difficulty calibration (what “medium” means here)

- **One product**, not a distributed system maze: an HTTP API + a **separate worker process** (same repo) is enough to learn queues, retries, and idempotency without Kubernetes complexity.
- **Defaults** (you can swap later): **Node.js + TypeScript**, **PostgreSQL**, **Redis**, **Docker Compose**. Concepts transfer to Python/Go/Java almost 1:1.
- **Stretch items** are optional add-ons after the core works end-to-end.

## Recommended product: “OrgOps” (internal operations console)

A small B2B-style app where an **Organization** has **Users**, **Projects**, **Tasks**, **Comments**, and **Attachments**. This domain naturally needs RBAC, files, realtime updates, background work, and reporting.

### Core user stories (medium scope)

- Sign up / login, org creation, invites (simple token invite is fine).
- CRUD projects/tasks/comments; upload attachments to tasks.
- Role model: **Owner / Admin / Member / Viewer** with different abilities (RBAC).
- **Activity feed** updates live via **WebSockets** (task moved, comment added).
- **Background jobs**: generate a weekly PDF/CSV export, thumbnail processing (even stubbed), email notifications (can log to console).
- **Cron**: nightly aggregates (counts per org), cleanup orphaned uploads.
- **Rate limiting** on auth endpoints + general API quota per user/IP.
- **Caching** for hot reads (org dashboard summary, permission checks) using **Redis**.
- **Pagination**: **cursor-based** for activity/history; **offset** for a simple admin listing (so you learn tradeoffs).
- **DB**: normalized tables; add **indexes** for the real query paths; practice **transactions** for “bulk reassignment” and “move task between projects with audit log”.

## Topic-to-feature map (what you implement to learn what)

| Topic | What you build | What you intentionally observe |
|------|------------------|--------------------------------|
| Authentication | Email+password (argon2/bcrypt), **access JWT** + **refresh token** rotation (store refresh hashes server-side) | token expiry, refresh replay, secure cookies vs headers |
| Authorization + RBAC | Central policy function: `can(user, action, resource)` used by route handlers | “authorize after authenticate”, least privilege, deny-by-default |
| Queues | Redis-backed queue (BullMQ / Bee-Queue) or a minimal “outbox table + worker poller” | retries, backoff, dead-letter behavior, **idempotency keys** |
| Cron | `node-cron` in worker **or** DB-backed schedules + worker tick | exactly-once vs at-least-once; clock skew; locking one cron leader |
| Rate limiting | Redis token bucket / fixed window middleware | thundering herd, per-route limits, 429 behavior |
| Caching | Redis cache-aside for org dashboard + invalidation on writes | stale reads, TTL strategy, cache stampede (optional brief mitigation) |
| Redis | Used for cache + rate limits + queue + (optional) pub/sub bridge for WS | why separate concerns still share Redis carefully |
| File uploads | Multipart uploads + store objects locally (dev) and **S3-compatible** (MinIO in Compose) in “prod-like” mode | size limits, MIME sniffing risks, virus scanning as a concept, signed URLs (stretch) |
| WebSockets | Socket.IO or `ws` with authenticated connection | auth on upgrade, reconnect storms, fanout patterns |
| API design | Versioned routes (`/v1/...`), consistent errors, pagination contracts, OpenAPI spec | breaking changes, idempotency headers for writes (stretch) |
| Indexing + queries | `EXPLAIN (ANALYZE, BUFFERS)` on top endpoints | sequential scans vs index scans, selective predicates |
| Transactions | Multi-step writes with constraints + rollback | isolation surprises, deadlocks (simulate with two workers) |
| Normalization | Proper FKs; separate tables for roles/assignments | when denormalization is justified (keep minimal) |
| N+1 | Implement a “bad list endpoint” behind a feature flag, then fix with joins / batching | latency drop, query count metrics |
| Pagination strategies | Cursor vs offset endpoints | stable ordering, deep pagination cost |
| Scaling mindset | Connection pooling, stateless API instances, worker concurrency | why stateful servers fail behind load balancers; DB as bottleneck |
| Why systems fail / bottlenecks / latency | Add simple **structured logs + request timing middleware**; run a small **k6** script | p95 latency, saturation, queue backlog growth |

## Suggested architecture (monolith + worker)

```mermaid
flowchart LR
  client[Client]
  api[API_Server]
  redis[Redis]
  pg[PostgreSQL]
  worker[Worker]
  storage[ObjectStorage_MinIO]

  client -->|HTTP_JSON| api
  client -->|WebSocket| api
  api --> pg
  api --> redis
  api -->|enqueue| redis
  worker --> redis
  worker --> pg
  api --> storage
  worker --> storage
```

## Repository layout (simple, teachable)

- `apps/api` — HTTP + WS
- `apps/worker` — queue consumers + cron ticks
- `packages/db` — migrations (Prisma or Drizzle) + shared queries
- `packages/auth` — password/JWT helpers + RBAC policy
- `infra/docker-compose.yml` — `api`, `worker`, `postgres`, `redis`, `minio`
- `docs/learning-notes.md` — **only if you want**; otherwise keep notes in your own journal (per your preference)

## Build order (minimizes rework)

1. **Compose + DB migrations + health checks**
2. **Auth** (users, sessions/refresh) + basic org model
3. **RBAC** wired into every mutating route
4. **CRUD** tasks/comments with **transactions** on multi-write flows
5. **Pagination + indexing** on list endpoints; add **N+1 exercise + fix**
6. **Redis**: caching + rate limiting
7. **Uploads** (local then MinIO) with background “process attachment” job
8. **WebSockets** for activity events (emit on successful writes)
9. **Cron** nightly aggregates + cleanup job
10. **Observability**: timing logs + one load test + document top bottlenecks

## “Done enough” checklist (medium bar)

- You can explain **each failure mode** you handled: token theft/replay, RBAC gaps, duplicate jobs, partial uploads, WS auth, DB contention.
- You can show **before/after** for N+1 and an index addition using `EXPLAIN`.
- You can demonstrate **429** behavior and **cache invalidation** on a write path.

## Stretch (still medium-ish, optional)

- Read replica routing for one read-heavy endpoint (conceptual + simple switch)
- Idempotency-Key middleware for POST endpoints
- Distributed lock for single-flight cron (Redis Redlock-style; learn tradeoffs)

## What I need from you next (only when you leave plan mode)

When you want implementation, pick one stack lock-in (or accept the Node/TS default above). Until then, this plan stays stack-agnostic in spirit: **Postgres + Redis + worker** is the constant backbone.

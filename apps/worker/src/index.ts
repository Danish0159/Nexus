import "./config.js";
import { WORKER_HEARTBEAT_MS } from "./config.js";
import { runHealthChecks } from "./health.js";
import { startQueueWorker } from "./queue.js";

async function heartbeat(): Promise<void> {
  const report = await runHealthChecks();
  const icon = report.status === "ok" ? "✓" : report.status === "degraded" ? "~" : "✗";
  console.log(
    `[worker] ${icon} health ${report.status} | postgres=${report.checks.postgres} redis=${report.checks.redis}`,
  );
}

const { worker, queue } = await startQueueWorker();

console.log(`[worker] heartbeat every ${WORKER_HEARTBEAT_MS}ms`);
await heartbeat();
setInterval(() => {
  void heartbeat();
}, WORKER_HEARTBEAT_MS);

async function shutdown(): Promise<void> {
  await worker.close();
  await queue.close();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

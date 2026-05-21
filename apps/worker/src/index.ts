import "./config.js";
import { WORKER_HEARTBEAT_MS } from "./config.js";
import { runHealthChecks } from "./health.js";

async function heartbeat(): Promise<void> {
  const report = await runHealthChecks();
  const icon = report.status === "ok" ? "✓" : report.status === "degraded" ? "~" : "✗";
  console.log(
    `[worker] ${icon} health ${report.status} | postgres=${report.checks.postgres} redis=${report.checks.redis}`,
  );
}

console.log("[worker] started — BullMQ jobs arrive in a later phase");
console.log(`[worker] heartbeat every ${WORKER_HEARTBEAT_MS}ms`);

await heartbeat();
setInterval(() => {
  void heartbeat();
}, WORKER_HEARTBEAT_MS);

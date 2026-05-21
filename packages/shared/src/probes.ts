import type { HealthCheckStatus } from "./health.js";

export async function probe<T>(
  fn: () => Promise<T>,
): Promise<{ status: HealthCheckStatus; error?: string }> {
  try {
    await fn();
    return { status: "ok" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { status: "error", error: message };
  }
}

export function aggregateStatus(
  checks: Record<string, HealthCheckStatus>,
): HealthCheckStatus {
  const values = Object.values(checks);
  if (values.every((s) => s === "ok")) return "ok";
  if (values.some((s) => s === "ok")) return "degraded";
  return "error";
}

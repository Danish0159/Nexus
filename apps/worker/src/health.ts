import { pingDatabase } from "@workspace/db";
import {
  aggregateStatus,
  type HealthCheckResponse,
  probe,
} from "@workspace/shared";
import { pingRedis } from "./redis.js";

export async function runHealthChecks(): Promise<HealthCheckResponse> {
  const [postgres, redis] = await Promise.all([
    probe(pingDatabase),
    probe(pingRedis),
  ]);

  const checks = {
    postgres: postgres.status,
    redis: redis.status,
  };

  return {
    status: aggregateStatus(checks),
    service: "worker",
    timestamp: new Date().toISOString(),
    checks,
    version: "0.1.0",
  };
}

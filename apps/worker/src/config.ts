import { config } from "dotenv";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { envOptional } from "@workspace/shared";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

config({ path: resolve(__dirname, "../../../.env") });

export const REDIS_URL = envOptional("REDIS_URL", "redis://localhost:6379");
export const WORKER_HEARTBEAT_MS = Number(
  envOptional("WORKER_HEARTBEAT_MS", "30000"),
);
/** Repeatable stats job interval (ms). Default 60s so you see cron output quickly. */
export const STATS_CRON_EVERY_MS = Number(
  envOptional("STATS_CRON_EVERY_MS", "60000"),
);

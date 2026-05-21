import { config } from "dotenv";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { envOptional } from "@workspace/shared";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

// Load root .env when running from apps/api
config({ path: resolve(__dirname, "../../../.env") });

export const API_PORT = Number(envOptional("API_PORT", "4000"));
export const REDIS_URL = envOptional("REDIS_URL", "redis://localhost:6379");

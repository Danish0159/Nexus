import { config } from "dotenv";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { env, envOptional } from "@workspace/shared";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

// Load root .env when running from apps/api
config({ path: resolve(__dirname, "../../../.env") });

export const API_PORT = Number(envOptional("API_PORT", "4000"));
export const REDIS_URL = envOptional("REDIS_URL", "redis://localhost:6379");
export const JWT_ACCESS_SECRET = env("JWT_ACCESS_SECRET", "dev-only-change-me");
export const REFRESH_COOKIE = "refresh_token";

/** Local disk folder for uploaded files (gitignored). */
export const UPLOAD_DIR = resolve(__dirname, "../../../", envOptional("UPLOAD_DIR", "uploads"));
export const MAX_UPLOAD_BYTES = Number(envOptional("MAX_UPLOAD_BYTES", String(2 * 1024 * 1024)));

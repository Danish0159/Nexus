import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { JWT_ACCESS_SECRET } from "../config.js";

const ACCESS_TTL = "15m";
const REFRESH_DAYS = 7;

export type AccessClaims = { sub: string };

export function signAccessToken(userId: string): string {
  return jwt.sign({ sub: userId } satisfies AccessClaims, JWT_ACCESS_SECRET, {
    expiresIn: ACCESS_TTL,
  });
}

export function verifyAccessToken(token: string): AccessClaims | null {
  try {
    const payload = jwt.verify(token, JWT_ACCESS_SECRET);
    if (typeof payload !== "object" || payload === null || !("sub" in payload)) {
      return null;
    }
    const sub = payload.sub;
    if (typeof sub !== "string") return null;
    return { sub };
  } catch {
    return null;
  }
}

export function newRefreshToken(): { raw: string; hash: string; expiresAt: Date } {
  const raw = randomBytes(32).toString("base64url");
  const hash = hashRefreshToken(raw);
  const expiresAt = new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000);
  return { raw, hash, expiresAt };
}

export function hashRefreshToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

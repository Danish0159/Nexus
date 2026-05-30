import { mkdirSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { Request } from "express";
import multer from "multer";
import { MAX_UPLOAD_BYTES, UPLOAD_DIR } from "../config.js";

/** Small allowlist — learning project, not a CDN. */
export const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "application/pdf",
  "text/plain",
]);

mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = extname(file.originalname).slice(0, 20);
    cb(null, `${randomUUID()}${ext}`);
  },
});

function fileFilter(
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback,
): void {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(new Error(`File type not allowed: ${file.mimetype}`));
    return;
  }
  cb(null, true);
}

export const uploadMiddleware = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter,
});

/** Relative key stored in Postgres (portable if UPLOAD_DIR moves). */
export function toStorageKey(diskName: string): string {
  return join("uploads", diskName);
}

export function resolveUploadPath(storageKey: string): string {
  const normalized = storageKey.replace(/^uploads[/\\]/, "");
  const full = resolve(UPLOAD_DIR, normalized);
  if (!full.startsWith(resolve(UPLOAD_DIR))) {
    throw new Error("Invalid storage key");
  }
  return full;
}

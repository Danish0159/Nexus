/** Cursor = base64url JSON `{ u: ISO date, i: id }` for stable (updatedAt, id) paging. */
export function encodeCursor(updatedAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ u: updatedAt.toISOString(), i: id })).toString(
    "base64url",
  );
}

export function decodeCursor(cursor: string): { updatedAt: Date; id: string } | null {
  try {
    const raw = JSON.parse(Buffer.from(cursor, "base64url").toString()) as {
      u: string;
      i: string;
    };
    const updatedAt = new Date(raw.u);
    if (Number.isNaN(updatedAt.getTime()) || !raw.i) return null;
    return { updatedAt, id: raw.i };
  } catch {
    return null;
  }
}

export function parseLimit(raw: unknown, fallback = 10, max = 50): number {
  const n = typeof raw === "string" ? Number.parseInt(raw, 10) : fallback;
  if (Number.isNaN(n) || n < 1) return fallback;
  return Math.min(n, max);
}

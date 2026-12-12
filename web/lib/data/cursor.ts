export type MediaCursor = { createdAt: string; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeCursor(c: MediaCursor): string {
  return Buffer.from(`${c.createdAt}|${c.id}`).toString("base64url");
}

/** Returns null for a missing or malformed cursor. */
export function parseCursor(raw: string | null | undefined): MediaCursor | null {
  if (!raw) return null;
  let text: string;
  try {
    text = Buffer.from(raw, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const [createdAt, id, extra] = text.split("|");
  if (extra !== undefined || !createdAt || !id) return null;
  if (Number.isNaN(Date.parse(createdAt)) || !UUID.test(id)) return null;
  return { createdAt, id };
}

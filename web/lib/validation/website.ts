// Website links as organizers type them (listing form, POST /api/org/brand-preview).

/** "beach-please.ro" -> "https://beach-please.ro/"; invalid -> null. */
export function normalizeWebsite(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

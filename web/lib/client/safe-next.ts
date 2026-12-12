// Where to send someone after sign-in (or a parked magic link): only same-origin relative paths (no open redirect).

const BASE = "http://safe.invalid";

/**
 * `next` from a query string -> a relative path on this site, or `fallback`.
 * Rejects absolute URLs, protocol-relative `//host`, backslash tricks and control characters.
 */
export function safeNext(raw: string | null | undefined, fallback = "/org"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  // Control characters (tabs/newlines are stripped by URL parsers and can hide a `//`).
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  try {
    const url = new URL(value, BASE);
    if (url.origin !== BASE) return fallback;
    const path = `${url.pathname}${url.search}${url.hash}`;
    // Dot-segments are normalised by the parser: "/..//evil.com" becomes "//evil.com", which a
    // redirect would treat as another host. Require exactly one leading "/" after normalising.
    if (!isSingleSlashPath(path)) return fallback;
    // And the final path must still resolve to this origin.
    if (new URL(path, BASE).origin !== BASE) return fallback;
    return path;
  } catch {
    return fallback;
  }
}

/** "/x…" where x is not "/" or "\\" (or just "/"). */
function isSingleSlashPath(path: string): boolean {
  return path === "/" || /^\/[^/\\]/.test(path);
}

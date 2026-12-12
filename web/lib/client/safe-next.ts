// Where to send someone after the magic link: only same-origin relative paths (no open redirect).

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
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

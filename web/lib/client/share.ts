// Share / copy / download helpers for the organizer dashboard (no social APIs: Web Share or clipboard).

/** Adds `download=<filename>` so a Supabase signed URL is served as an attachment. */
export function withDownload(url: string, filename: string): string {
  try {
    const u = new URL(url);
    u.searchParams.set("download", filename);
    return u.toString();
  } catch {
    const sep = url.includes("?") ? "&" : "?";
    return `${url}${sep}download=${encodeURIComponent(filename)}`;
  }
}

/** "Beach, Please!" + "Day 1 reel" -> "beach-please-day-1-reel.mp4". */
export function videoFileName(festivalName: string, title: string): string {
  const slug = `${festivalName} ${title}`
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "video"}.mp4`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Web Share API with the URL; falls back to copying it. Returns what happened. */
export async function shareLink(data: { title: string; text?: string; url: string }): Promise<"shared" | "copied" | "failed" | "cancelled"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share(data);
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
    }
  }
  return (await copyText(data.url)) ? "copied" : "failed";
}

/** Starts a download of a URL (signed URL with `download=`) or a blob URL. */
export function startDownload(href: string, filename?: string): void {
  const a = document.createElement("a");
  a.href = href;
  if (filename) a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

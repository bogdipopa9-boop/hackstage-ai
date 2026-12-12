/**
 * Which way a page change moves, worked out from where it starts and where it lands (the app's stacks),
 * so no link has to be tagged. Used by components/app/NavDirection.tsx; the animations are in
 * app/globals.css.
 * - "forward": deeper into a stack (home → festival → review → artist → submit → done, home → profile
 *   → settings, a list → a video, the org's create-a-festival steps). The new screen slides in from the
 *   right over the old one.
 * - "back": up the same stack (any Back / Close / "All festivals"). The old screen slides off to the
 *   right and the one underneath comes back.
 * - "fade": everything else (sideways between sections such as notifications ↔ profile, one org
 *   dashboard to another, the fan app ↔ the org app, and the sign-in screen's redirects): a short
 *   cross-fade, never a slide.
 */
export type NavDirection = "forward" | "back" | "fade";

type Place = { stack: "fan" | "org"; depth: number };

/** The fan flow under /f/[slug], in order. */
const FLOW = ["", "review", "artist", "submit", "done"];

/** Where a path sits: its stack and how deep. null: outside any stack (always a fade). */
export function placeOf(pathname: string): Place | null {
  const [a, b, c, d, ...more] = pathname.split("/").filter(Boolean);
  if (!a) return { stack: "fan", depth: 0 }; // home
  if (more.length) return null;
  if (a === "f") {
    if (!b || d) return null;
    const step = FLOW.indexOf(c ?? "");
    return step < 0 ? null : { stack: "fan", depth: 1 + step };
  }
  if (a === "me") {
    if (!b) return { stack: "fan", depth: 1 };
    if (c || d) return null;
    if (b === "notifications") return { stack: "fan", depth: 1 }; // opened from home's bell
    if (b === "settings") return { stack: "fan", depth: 2 };
    return null;
  }
  if (a === "v") return b && !c ? { stack: "fan", depth: 2 } : null;
  if (a === "org") {
    if (!b) return { stack: "org", depth: 0 };
    if (b !== "festivals" || !c) return null;
    if (c === "new" && !d) return { stack: "org", depth: 1 };
    if (d === "setup") return { stack: "org", depth: 2 };
    return null; // a festival's dashboard: a place of its own, reached from several sides
  }
  return null;
}

/** `/?next=…`: the sign-in screen (or the role step) on its way somewhere. */
function isSignIn(url: URL): boolean {
  return url.pathname === "/" && url.searchParams.has("next");
}

/** Direction of a navigation between two same-site URLs (path + query, as in location). */
export function navDirection(from: string, to: string): NavDirection {
  const a = new URL(from, "http://x.invalid");
  const b = new URL(to, "http://x.invalid");
  if (a.pathname === b.pathname || isSignIn(a) || isSignIn(b)) return "fade";
  const p = placeOf(a.pathname);
  const q = placeOf(b.pathname);
  if (!p || !q || p.stack !== q.stack || p.depth === q.depth) return "fade";
  return q.depth > p.depth ? "forward" : "back";
}

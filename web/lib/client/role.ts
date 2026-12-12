// "How are you using CrowdCut?": asked once, right after sign-in or sign-up, before any redirect.
// The answer lives in profiles.kind + kind_chosen_at (POST /api/me/role); demo mode keeps it in this
// browser like the demo sign-in (lib/client/demo-fan.ts).

import type { Me } from "@/lib/data/me";
import type { DemoKind } from "@/lib/demo/fan-session";
import { api } from "./api";
import { demoKind, readDemoProfile, setDemoKind } from "./demo-fan";
import { safeNext } from "./safe-next";
import { browserClient } from "./session";

export type Kind = DemoKind;
/** After sign-in: route straight by kind, or show the chooser. */
export type RoleState = { chosen: true; kind: Kind } | { chosen: false };

export async function loadRoleState(): Promise<RoleState> {
  if (!browserClient()) {
    const kind = demoKind();
    return kind ? { chosen: true, kind } : { chosen: false };
  }
  const me = await api<Me>("/api/me");
  return me.kind_chosen ? { chosen: true, kind: me.kind } : { chosen: false };
}

/** Where to go once the kind is known: a safe `next` if there is one, else home or the dashboard. */
export function destinationFor(kind: Kind, next: string | null | undefined): string {
  return safeNext(next, kind === "festival" ? "/org" : "/");
}

/**
 * Gets the account ready for its side. Demo mode: a festival account also signs in to the demo
 * dashboard (Task 8 cc_demo_org cookie via POST /api/demo/login). Supabase: nothing to do.
 */
export async function enterAs(kind: Kind): Promise<void> {
  if (browserClient() || kind !== "festival") return;
  const email = readDemoProfile().email;
  if (email) await api("/api/demo/login", { method: "POST", body: { email } });
}

/** Saves the answer (once) and gets the account ready for that side. */
export async function chooseRole(kind: Kind): Promise<void> {
  if (browserClient()) await api<Me>("/api/me/role", { method: "POST", body: { kind } });
  else setDemoKind(kind);
  await enterAs(kind);
}

/**
 * Right after sign-in: `{ choose: true }` shows the chooser; otherwise the page to open (by kind, or
 * `next`). If the profile can't be read, the side's own home (`side`); its pages sort the rest out.
 */
export async function routeAfterSignIn(
  next: string | null | undefined,
  side: Kind,
): Promise<{ choose: true } | { choose: false; to: string }> {
  let state: RoleState;
  try {
    state = await loadRoleState();
  } catch {
    return { choose: false, to: destinationFor(side, next) };
  }
  if (!state.chosen) return { choose: true };
  await enterAs(state.kind);
  return { choose: false, to: destinationFor(state.kind, next) };
}

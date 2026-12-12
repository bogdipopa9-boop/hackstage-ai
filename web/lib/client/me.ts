import { create } from "zustand";
import type { Me } from "@/lib/data/me";
import type { UpdateMeInput } from "@/lib/validation/me";
import { isDemoMode } from "@/lib/demo/festivals";
import { applyDemoPatch, demoMe, readDemoAccount, writeDemoAccount } from "@/lib/auth/demo-account";
import { api, ApiClientError } from "./api";
import { browserClient, currentAccount, ensureSession, SignedOutError } from "./session";

export type { Me };

/** localStorage, or null where it is missing or blocked. */
export function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

type MeState = {
  me: Me | null;
  /** The signed-in account's email (from the session, or the demo profile). */
  email: string | null;
  /** signed_out: no account on this browser (fan pages send them to sign up / log in). */
  status: "idle" | "loading" | "ready" | "signed_out" | "error" | "unconfigured";
  /** Reads the profile of the account already signed in. Never signs anyone in (no anonymous sessions). */
  load: (force?: boolean) => Promise<Me | null>;
  save: (patch: UpdateMeInput) => Promise<Me>;
  reset: () => void;
};

let inflight: Promise<Me | null> | null = null;
/** Bumped by save() and reset(): a load that started before must not put an older profile back. */
let version = 0;

export const useMe = create<MeState>((set, get) => ({
  me: null,
  email: null,
  status: "idle",
  load: (force = false) => {
    if (isDemoMode()) {
      const account = readDemoAccount(browserStorage());
      const me = account ? demoMe(account) : null;
      set({ me, email: account?.email ?? null, status: account ? "ready" : "signed_out" });
      return Promise.resolve(me);
    }
    if (!browserClient()) {
      set({ status: "unconfigured" });
      return Promise.resolve(null);
    }
    if (!force && get().status === "ready") return Promise.resolve(get().me);
    if (inflight && !force) return inflight;
    set({ status: get().me ? get().status : "loading" });
    const started = version;
    const run: Promise<Me | null> = (async () => {
      try {
        const account = await currentAccount();
        if (started !== version) return get().me;
        if (!account) {
          set({ me: null, email: null, status: "signed_out" });
          return null;
        }
        const me = await api<Me>("/api/me");
        if (started !== version) return get().me;
        set({ me, email: account.email, status: "ready" });
        return me;
      } catch (err) {
        if (started !== version) return get().me;
        // 401: the session cookie is gone or belongs to an anonymous user the API no longer accepts.
        if (err instanceof ApiClientError && err.status === 401) {
          set({ me: null, email: null, status: "signed_out" });
          return null;
        }
        set({ status: "error" });
        return null;
      }
    })();
    inflight = run;
    // Only clear our own slot: a forced load may have replaced it meanwhile.
    void run.finally(() => {
      if (inflight === run) inflight = null;
    });
    return run;
  },
  save: async (patch) => {
    version += 1;
    if (isDemoMode()) {
      const store = browserStorage();
      const account = readDemoAccount(store);
      if (!account) throw new SignedOutError();
      const next = applyDemoPatch(account, patch);
      writeDemoAccount(store, next);
      const me = demoMe(next);
      set({ me, email: next.email, status: "ready" });
      return me;
    }
    await ensureSession();
    const me = await api<Me>("/api/me", { method: "PUT", body: patch });
    set({ me, status: "ready" });
    return me;
  },
  reset: () => {
    version += 1;
    inflight = null;
    set({ me: null, email: null, status: "idle" });
  },
}));

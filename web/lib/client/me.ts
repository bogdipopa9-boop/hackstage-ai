import { create } from "zustand";
import type { Me } from "@/lib/data/me";
import type { UpdateMeInput } from "@/lib/validation/me";
import { isDemoMode } from "@/lib/demo/festivals";
import { api } from "./api";
import { browserClient, ensureSession } from "./session";

// Demo mode (no Supabase): the profile lives in this browser only.
const DEMO_KEY = "crowdcut-demo-me";

function demoMe(): Me {
  let saved: Partial<Me> = {};
  try {
    saved = JSON.parse(localStorage.getItem(DEMO_KEY) ?? "{}") as Partial<Me>;
  } catch {
    // ignore unreadable storage
  }
  return {
    id: "demo",
    kind: "attendee",
    display_name: saved.display_name ?? null,
    avatar_url: null,
    notify_email: saved.notify_email ?? null,
    role: null,
    onboarded: true,
  };
}

function saveDemoMe(patch: UpdateMeInput): Me {
  const me = { ...demoMe(), ...("display_name" in patch ? { display_name: patch.display_name ?? null } : {}) };
  if ("notify_email" in patch) me.notify_email = patch.notify_email ?? null;
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify({ display_name: me.display_name, notify_email: me.notify_email }));
  } catch {
    // private mode: keep it for this page only
  }
  return me;
}

export type { Me };

type MeState = {
  me: Me | null;
  status: "idle" | "loading" | "ready" | "error" | "unconfigured";
  load: (force?: boolean) => Promise<Me | null>;
  save: (patch: UpdateMeInput) => Promise<Me>;
  reset: () => void;
};

let inflight: Promise<Me | null> | null = null;
/** Bumped by save(): a load that started before a save must not put the older profile back. */
let version = 0;

export const useMe = create<MeState>((set, get) => ({
  me: null,
  status: "idle",
  load: (force = false) => {
    if (isDemoMode()) {
      const me = demoMe();
      set({ me, status: "ready" });
      return Promise.resolve(me);
    }
    if (!browserClient()) {
      set({ status: "unconfigured" });
      return Promise.resolve(null);
    }
    if (!force && get().status === "ready") return Promise.resolve(get().me);
    if (inflight) return inflight;
    set({ status: get().me ? get().status : "loading" });
    const started = version;
    inflight = (async () => {
      try {
        await ensureSession();
        const me = await api<Me>("/api/me");
        if (started !== version) return get().me;
        set({ me, status: "ready" });
        return me;
      } catch {
        set({ status: "error" });
        return null;
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  },
  save: async (patch) => {
    if (isDemoMode()) {
      const me = saveDemoMe(patch);
      set({ me, status: "ready" });
      return me;
    }
    version += 1;
    await ensureSession();
    const me = await api<Me>("/api/me", { method: "PUT", body: patch });
    set({ me, status: "ready" });
    return me;
  },
  reset: () => set({ me: null, status: "idle" }),
}));

import { create } from "zustand";
import type { Me } from "@/lib/data/me";
import type { UpdateMeInput } from "@/lib/validation/me";
import { isDemoMode } from "@/lib/demo/festivals";
import { FAN_SETTINGS_KEYS } from "@/lib/fan-settings";
import { api, ApiClientError } from "./api";
import { isDemoFanSignedIn, readDemoProfile, writeDemoProfile } from "./demo-fan";
import { browserClient, ensureSession, SignedOutError } from "./session";

// Demo mode (no Supabase): the profile lives in this browser only (lib/client/demo-fan.ts).
function demoMe(): Me {
  const saved = readDemoProfile();
  return {
    id: "demo",
    kind: saved.kind ?? "attendee",
    display_name: saved.display_name,
    avatar_url: null,
    notify_email: saved.notify_email,
    role: null,
    onboarded: true,
    kind_chosen: saved.kind !== null,
    ...saved.settings,
  };
}

function saveDemoMe(patch: UpdateMeInput): Me {
  const saved = readDemoProfile();
  if ("display_name" in patch) saved.display_name = patch.display_name ?? null;
  if ("notify_email" in patch) saved.notify_email = patch.notify_email ?? null;
  for (const k of FAN_SETTINGS_KEYS) {
    const v = patch[k];
    if (typeof v === "boolean") saved.settings[k] = v;
  }
  writeDemoProfile(saved);
  return demoMe();
}

export type { Me };

type MeState = {
  me: Me | null;
  /** "signed_out": no session; the screen sends the visitor to the sign-in screen at `/`. */
  status: "idle" | "loading" | "ready" | "error" | "unconfigured" | "signed_out";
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
      if (!isDemoFanSignedIn()) {
        set({ me: null, status: "signed_out" });
        return Promise.resolve(null);
      }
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
      } catch (err) {
        if (err instanceof SignedOutError || (err instanceof ApiClientError && err.status === 401)) set({ me: null, status: "signed_out" });
        else set({ status: "error" });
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

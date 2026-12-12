import { create } from "zustand";
import type { Me } from "@/lib/data/me";
import type { UpdateMeInput } from "@/lib/validation/me";
import { api } from "./api";
import { browserClient, ensureSession } from "./session";

export type { Me };

type MeState = {
  me: Me | null;
  status: "idle" | "loading" | "ready" | "error" | "unconfigured";
  load: (force?: boolean) => Promise<Me | null>;
  save: (patch: UpdateMeInput) => Promise<Me>;
  reset: () => void;
};

let inflight: Promise<Me | null> | null = null;

export const useMe = create<MeState>((set, get) => ({
  me: null,
  status: "idle",
  load: (force = false) => {
    if (!browserClient()) {
      set({ status: "unconfigured" });
      return Promise.resolve(null);
    }
    if (!force && get().status === "ready") return Promise.resolve(get().me);
    if (inflight) return inflight;
    set({ status: get().me ? get().status : "loading" });
    inflight = (async () => {
      try {
        await ensureSession();
        const me = await api<Me>("/api/me");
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
    await ensureSession();
    const me = await api<Me>("/api/me", { method: "PUT", body: patch });
    set({ me, status: "ready" });
    return me;
  },
  reset: () => set({ me: null, status: "idle" }),
}));

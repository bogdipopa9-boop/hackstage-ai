import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_THEME } from "@/lib/theme/schema";

const state = vi.hoisted(() => ({
  festival: {} as Record<string, unknown>,
  updates: [] as Record<string, unknown>[],
  failWhen: ((u: Record<string, unknown>): boolean => Object.keys(u).length < 0) as (u: Record<string, unknown>) => boolean,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.festival }) }) }),
      update: (u: Record<string, unknown>) => ({
        eq: async () => {
          state.updates.push(u);
          return { error: state.failWhen(u) ? { message: "boom" } : null };
        },
      }),
    }),
  }),
}));
vi.mock("@/lib/storage", () => ({ publicUrl: (_b: string, p: string) => `https://s/${p}` }));
vi.mock("@/lib/theme/extract", () => ({
  extractSite: async (url: string) => ({ url, ok: true, fontsFromCss: [] }),
}));
const gen = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock("@/lib/theme/generate", async (orig) => ({
  ...(await orig<typeof import("@/lib/theme/generate")>()),
  generateTheme: gen.fn,
}));
vi.mock("@/lib/theme/fonts", () => ({ resolveFont: async (f: string) => f }));

import { runThemeGeneration } from "@/lib/theme/run";
import { NoInputError } from "@/lib/theme/generate";

const prev = { ...DEFAULT_THEME, vibe: ["old", "theme", "here"] };

beforeEach(() => {
  state.updates = [];
  state.failWhen = () => false;
  state.festival = { id: "f1", name: "F", website_url: "https://f.test", cover_path: null, logo_path: null, theme: prev };
  gen.fn.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("runThemeGeneration", () => {
  it("saves theme, source and ready", async () => {
    gen.fn.mockResolvedValue(DEFAULT_THEME);
    const r = await runThemeGeneration("f1");
    expect(r.theme_status).toBe("ready");
    const last = state.updates.at(-1)!;
    expect(last.theme_status).toBe("ready");
    expect(last.theme).toBeTruthy();
    expect(last.theme_source).toBeTruthy();
  });
  it("save error ends failed and keeps previous theme", async () => {
    gen.fn.mockResolvedValue(DEFAULT_THEME);
    state.failWhen = (u) => u.theme_status === "ready";
    const r = await runThemeGeneration("f1");
    expect(r.theme_status).toBe("failed");
    expect(r.theme).toEqual(prev);
    expect(state.updates.at(-1)!.theme_status).toBe("failed");
  });
  it("NoInputError ends failed", async () => {
    gen.fn.mockRejectedValue(new NoInputError());
    const r = await runThemeGeneration("f1");
    expect(r.theme_status).toBe("failed");
    expect(state.updates.at(-1)!.theme_status).toBe("failed");
  });
});

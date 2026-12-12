import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_ACCENT } from "@/lib/theme/schema";
import type { SiteSignals } from "@/lib/theme/extract";

const state = vi.hoisted(() => ({
  festival: {} as Record<string, unknown>,
  updates: [] as Record<string, unknown>[],
  failWhen: ((u: Record<string, unknown>): boolean => Object.keys(u).length < 0) as (u: Record<string, unknown>) => boolean,
  signals: null as unknown as SiteSignals,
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
vi.mock("@/lib/theme/extract", () => ({ extractSite: async () => state.signals }));
const gen = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock("@/lib/theme/generate", () => ({ generateAccent: gen.fn }));

import { runThemeGeneration } from "@/lib/theme/run";

/** The theme saved before this run (an old full v2 row: only colour and logo survive parsing). */
const prev = { version: 2, colors: { primary: "#123456", background: "#000000" }, fonts: { heading: {} }, logoUrl: "https://old/logo.png" };
const prevParsed = { version: 2, colors: { primary: "#123456" }, logoUrl: "https://old/logo.png" };

beforeEach(() => {
  state.updates = [];
  state.failWhen = () => false;
  state.festival = { id: "f1", name: "F", website_url: "https://f.test", cover_path: null, logo_path: null, theme: prev };
  state.signals = { url: "https://f.test", ok: true };
  gen.fn.mockReset();
  gen.fn.mockResolvedValue(null);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("runThemeGeneration", () => {
  it("marks generating, then saves the site's colour and logo without asking the LLM", async () => {
    state.signals = { url: "https://f.test", ok: true, logoUrl: "https://f.test/logo.png", color: { hex: "#00FF00", from: "css" } };
    const r = await runThemeGeneration("f1");
    expect(r).toEqual({
      theme_status: "ready",
      theme: { version: 3, colors: { primary: "#00FF00" }, colorSource: "css", logoUrl: "https://f.test/logo.png" },
    });
    expect(state.updates[0]).toEqual({ theme_status: "generating" });
    const last = state.updates.at(-1)!;
    expect(last).toMatchObject({ theme_status: "ready", theme: r.theme, theme_source: state.signals });
    expect(gen.fn).not.toHaveBeenCalled();
  });

  it("asks the LLM when the site gives no colour, with the uploaded logo, cover and hint", async () => {
    state.festival = { ...state.festival, logo_path: "org/u/logo.png", cover_path: "org/u/cover.jpg" };
    state.signals = { url: "https://f.test", ok: true, logoUrl: "https://f.test/scraped.png" };
    gen.fn.mockResolvedValue("#F1FF55");
    const r = await runThemeGeneration("f1", "neon yellow");
    expect(gen.fn).toHaveBeenCalledWith(
      expect.objectContaining({ logoUrl: "https://s/org/u/logo.png", coverUrl: "https://s/org/u/cover.jpg", hint: "neon yellow", festival: { name: "F" } }),
    );
    expect(r.theme).toEqual({ version: 3, colors: { primary: "#F1FF55" }, colorSource: "llm", logoUrl: "https://f.test/scraped.png" });
    expect(r.theme_status).toBe("ready");
  });

  it("site read but no colour anywhere: ready with CrowdCut's default accent", async () => {
    state.signals = { url: "https://f.test", ok: true, logoUrl: "https://f.test/logo.png" };
    const r = await runThemeGeneration("f1");
    expect(r.theme_status).toBe("ready");
    expect(r.theme).toEqual({ version: 3, colors: { primary: DEFAULT_ACCENT }, colorSource: "default", logoUrl: "https://f.test/logo.png" });
    expect(state.updates.at(-1)!.theme_status).toBe("ready");
  });

  it("site unreadable and no LLM colour: failed, previous theme kept (not overwritten)", async () => {
    state.signals = { url: "https://f.test", ok: false };
    const r = await runThemeGeneration("f1");
    expect(r).toEqual({ theme_status: "failed", theme: prevParsed });
    const last = state.updates.at(-1)!;
    expect(last.theme_status).toBe("failed");
    expect("theme" in last).toBe(false);
    expect(state.updates.some((u) => "theme" in u)).toBe(false);
  });

  it("site unreadable but the LLM found a colour from the uploaded logo: ready", async () => {
    state.festival = { ...state.festival, logo_path: "org/u/logo.png" };
    state.signals = { url: "https://f.test", ok: false };
    gen.fn.mockResolvedValue("#FF00AA");
    const r = await runThemeGeneration("f1");
    expect(r).toEqual({ theme_status: "ready", theme: { version: 3, colors: { primary: "#FF00AA" }, colorSource: "llm" } });
  });

  it("save error ends failed and keeps previous theme", async () => {
    state.signals = { url: "https://f.test", ok: true, color: { hex: "#00FF00", from: "theme-color" } };
    state.failWhen = (u) => u.theme_status === "ready";
    const r = await runThemeGeneration("f1");
    expect(r.theme_status).toBe("failed");
    expect(r.theme).toEqual(prevParsed);
    expect(state.updates.at(-1)!).toEqual({ theme_status: "failed" });
  });

  it("an unexpected error (LLM step throws) ends failed", async () => {
    gen.fn.mockRejectedValue(new Error("boom"));
    const r = await runThemeGeneration("f1");
    expect(r.theme_status).toBe("failed");
    expect(state.updates.at(-1)!.theme_status).toBe("failed");
  });

  it("no previous theme: failed returns null", async () => {
    state.festival = { ...state.festival, theme: null };
    state.signals = { url: "https://f.test", ok: false };
    expect(await runThemeGeneration("f1")).toEqual({ theme_status: "failed", theme: null });
  });

  it("404 for an unknown festival", async () => {
    state.festival = null as unknown as Record<string, unknown>;
    await expect(runThemeGeneration("nope")).rejects.toMatchObject({ status: 404 });
  });
});

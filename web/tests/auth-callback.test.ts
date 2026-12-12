import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

// /auth/callback: exchanges the code, then redirects to a safe `next` (default /org).

const h = vi.hoisted(() => ({
  configured: true,
  exchange: vi.fn(async (): Promise<{ data: { user: { id: string } | null }; error: unknown }> => ({
    data: { user: { id: "u1" } },
    error: null,
  })),
}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: () => h.configured,
  configuredAppUrl: () => "https://crowdcut.test",
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession: h.exchange, verifyOtp: vi.fn() } }),
}));

import { GET } from "@/app/auth/callback/route";

const call = async (query: string) => {
  const res = await GET(new Request(`https://crowdcut.test/auth/callback${query}`) as unknown as NextRequest);
  return res.headers.get("location");
};

describe("GET /auth/callback", () => {
  beforeEach(() => {
    h.configured = true;
    h.exchange.mockClear();
  });

  it("sends an organizer with no next to /org", async () => {
    expect(await call("?code=abc")).toBe("https://crowdcut.test/org");
  });

  it("honors a safe next", async () => {
    const id = "6f0a1c52-1111-4222-8333-944455556666";
    expect(await call(`?code=abc&next=${encodeURIComponent(`/org/festivals/${id}`)}`)).toBe(
      `https://crowdcut.test/org/festivals/${id}`,
    );
  });

  it("falls back to /org for an unsafe next", async () => {
    expect(await call(`?code=abc&next=${encodeURIComponent("//evil.com")}`)).toBe("https://crowdcut.test/org");
  });

  it("sends a failed exchange to the sign-in screen with ?error=link", async () => {
    h.exchange.mockResolvedValueOnce({ data: { user: null }, error: new Error("bad") });
    expect(await call("?code=abc")).toBe("https://crowdcut.test/?error=link");
  });
});

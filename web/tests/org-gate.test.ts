import { beforeEach, describe, expect, it, vi } from "vitest";

// orgGate: signed out -> / (the sign-in screen), attendee -> notice, any festival account in (no /org/welcome step).

const h = vi.hoisted(() => ({ session: null as unknown, redirect: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    h.redirect(to);
    throw new Error("NEXT_REDIRECT");
  },
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/data/org", () => ({ getOrgSession: async () => h.session }));

import { orgGate } from "@/components/org/gate";

const ok = (onboarded: boolean) => ({
  state: "ok",
  userId: "u1",
  email: "a@b.ro",
  me: { id: "u1", kind: "festival", onboarded },
});

describe("orgGate", () => {
  beforeEach(() => h.redirect.mockClear());

  it("lets a festival account that is not onboarded in, with no redirect", async () => {
    h.session = ok(false);
    const gate = await orgGate();
    expect(gate.ok).toBe(true);
    expect(h.redirect).not.toHaveBeenCalled();
  });

  it("lets an onboarded organizer in", async () => {
    h.session = ok(true);
    expect((await orgGate()).ok).toBe(true);
  });

  it("sends a signed-out visitor to the sign-in screen at /", async () => {
    h.session = { state: "signed_out" };
    await expect(orgGate()).rejects.toThrow("NEXT_REDIRECT");
    expect(h.redirect).toHaveBeenCalledWith("/");
  });

  it("shows the notice to an attendee", async () => {
    h.session = { state: "attendee" };
    expect((await orgGate()).ok).toBe(false);
  });
});

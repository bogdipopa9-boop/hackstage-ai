import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Role step after sign-in: POST /api/me/role, routing by kind, the server state at `/`, demo mode.

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({
  user: null as null | { id: string; is_anonymous?: boolean },
  claims: null as null | Record<string, unknown>,
  profile: null as null | Row,
  updates: [] as Row[],
  /** Festival rows owned by the user (festivals.owner_id lookups). */
  owned: [] as Row[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: db.user } }),
      getClaims: async () => ({ data: db.claims ? { claims: db.claims } : null, error: null }),
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: db.profile ? { ...db.profile } : null, error: null }),
          limit: async (n: number) => ({ data: table === "festivals" ? db.owned.slice(0, n) : [], error: null }),
        }),
      }),
      update: (patch: Row) => ({
        eq: async () => {
          db.updates.push(patch);
          db.profile = { ...db.profile, ...patch };
          return { error: null };
        },
      }),
    }),
  }),
}));
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined) }),
}));

const fetchMock = vi.hoisted(() => vi.fn());

import { readFileSync } from "node:fs";
import path from "node:path";
import { POST as chooseRoute } from "@/app/api/me/role/route";
import { organizerProfilePatch } from "@/scripts/seed-organizer.mjs";
import { getFanState } from "@/lib/data/fan-session";
import { submitAuth } from "@/lib/client/auth";
import { demoKind, readDemoProfile } from "@/lib/client/demo-fan";
import { fanLogOut } from "@/lib/client/log-out";
import { useMe } from "@/lib/client/me";
import { chooseRole, destinationFor, routeAfterSignIn } from "@/lib/client/role";

function configure(on: boolean) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", on ? "https://x.supabase.co" : "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", on ? "anon" : "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", on ? "service" : "");
}

function profile(over: Row = {}): Row {
  return {
    id: "u1",
    kind: "attendee",
    display_name: "Ana",
    avatar_path: null,
    notify_email: null,
    role: null,
    onboarded_at: "2026-12-12T10:00:00.000Z",
    kind_chosen_at: null,
    created_at: "2026-12-12T10:00:00.000Z",
    ...over,
  };
}

const post = (body: unknown) =>
  chooseRoute(
    new Request("http://localhost:3000/api/me/role", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

/** Minimal browser for demo mode: localStorage, a cookie jar, and fetch for /api/demo/login. */
function fakeBrowser() {
  const store = new Map<string, string>();
  const cookies = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("window", { location: { protocol: "http:" } });
  vi.stubGlobal("document", {
    get cookie() {
      return [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    },
    set cookie(raw: string) {
      const [pair, ...attrs] = raw.split(";").map((s) => s.trim());
      const name = pair.slice(0, pair.indexOf("="));
      if (attrs.some((a) => a.toLowerCase() === "max-age=0")) cookies.delete(name);
      else cookies.set(name, pair.slice(pair.indexOf("=") + 1));
    },
  });
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  return cookies;
}

beforeEach(() => {
  configure(true);
  db.user = null;
  db.claims = null;
  db.profile = null;
  db.updates = [];
  db.owned = [];
  jar.clear();
  fetchMock.mockReset();
  useMe.getState().reset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/me/role", () => {
  it("needs a signed-in user", async () => {
    const res = await post({ kind: "attendee" });
    expect(res.status).toBe(401);
    expect(db.updates).toEqual([]);
  });

  it("validates the kind", async () => {
    db.user = { id: "u1" };
    db.profile = profile();
    for (const body of [{}, { kind: "admin" }, { kind: "" }, null]) {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe("validation");
    }
    expect(db.updates).toEqual([]);
  });

  it("attendee: writes kind and kind_chosen_at", async () => {
    db.user = { id: "u1" };
    db.profile = profile();
    const res = await post({ kind: "attendee" });
    expect(res.status).toBe(200);
    expect(db.updates).toHaveLength(1);
    expect(db.updates[0]).toEqual({ kind: "attendee", kind_chosen_at: expect.any(String) });
    expect(await res.json()).toMatchObject({ kind: "attendee", kind_chosen: true, onboarded: true });
  });

  it("festival: writes kind and kind_chosen_at and marks a not-yet-onboarded profile onboarded", async () => {
    db.user = { id: "u1" };
    db.profile = profile({ onboarded_at: null });
    const res = await post({ kind: "festival" });
    expect(res.status).toBe(200);
    expect(db.updates[0]).toEqual({ kind: "festival", kind_chosen_at: expect.any(String), onboarded_at: expect.any(String) });
    expect(await res.json()).toMatchObject({ kind: "festival", kind_chosen: true, onboarded: true });
  });

  it("festival: an already onboarded profile keeps its onboarded_at", async () => {
    db.user = { id: "u1" };
    db.profile = profile();
    const res = await post({ kind: "festival" });
    expect(res.status).toBe(200);
    expect(db.updates[0]).toEqual({ kind: "festival", kind_chosen_at: expect.any(String) });
    expect(await res.json()).toMatchObject({ onboarded: true });
  });

  it("asked once: the same answer again is a no-op, a different one is 409", async () => {
    db.user = { id: "u1" };
    db.profile = profile({ kind: "festival", kind_chosen_at: "2026-12-12T11:00:00.000Z" });
    expect((await post({ kind: "festival" })).status).toBe(200);
    const res = await post({ kind: "attendee" });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("already_chosen");
    expect(db.updates).toEqual([]);
  });

  it("an account that owns a festival can't become an attendee (409 owns_festivals)", async () => {
    db.user = { id: "u1" };
    db.profile = profile({ kind: "festival" }); // legacy organizer, never chose
    db.owned = [{ id: "f1" }];
    const res = await post({ kind: "attendee" });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "owns_festivals" });
    expect(db.updates).toEqual([]);
    // Festival is still fine for them.
    expect((await post({ kind: "festival" })).status).toBe(200);
    expect(db.updates[0]).toMatchObject({ kind: "festival" });
  });

  it("owning no festival: attendee is allowed even for a festival-kind profile that never chose", async () => {
    db.user = { id: "u1" };
    db.profile = profile({ kind: "festival" });
    expect((await post({ kind: "attendee" })).status).toBe(200);
    expect(db.updates[0]).toEqual({ kind: "attendee", kind_chosen_at: expect.any(String) });
  });

  it("a leftover anonymous session can't become a festival account", async () => {
    db.user = { id: "u1", is_anonymous: true };
    db.profile = profile();
    expect((await post({ kind: "festival" })).status).toBe(403);
  });

  it("demo mode: 409 demo_mode (the choice stays in the browser)", async () => {
    configure(false);
    expect((await post({ kind: "attendee" })).status).toBe(409);
  });
});

describe("routing after sign-in", () => {
  it("destinations: attendee -> /, festival -> /org, a safe next wins", () => {
    expect(destinationFor("attendee", null)).toBe("/");
    expect(destinationFor("festival", null)).toBe("/org");
    expect(destinationFor("attendee", "/f/untold")).toBe("/f/untold");
    expect(destinationFor("festival", "//evil.com")).toBe("/org");
  });

  it("Supabase: chosen attendee -> /, chosen festival -> /org, unchosen -> the chooser", async () => {
    const me = (over: Row) => ({ id: "u1", kind: "attendee", kind_chosen: false, ...over });
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(me({ kind: "attendee", kind_chosen: true }))));
    vi.stubGlobal("fetch", fetchMock);
    expect(await routeAfterSignIn(null, "attendee")).toEqual({ choose: false, to: "/" });

    fetchMock.mockImplementation(async () => new Response(JSON.stringify(me({ kind: "festival", kind_chosen: true }))));
    expect(await routeAfterSignIn(null, "attendee")).toEqual({ choose: false, to: "/org" });

    fetchMock.mockImplementation(async () => new Response(JSON.stringify(me({}))));
    expect(await routeAfterSignIn("/f/untold", "festival")).toEqual({ choose: true });
  });

  it("Supabase: the choice is saved through POST /api/me/role", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ id: "u1", kind: "festival", kind_chosen: true })));
    vi.stubGlobal("fetch", fetchMock);
    await chooseRole("festival");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/me/role");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ kind: "festival" });
  });

  it("server state at `/`: signed out, choose, or ok by kind", async () => {
    expect(await getFanState()).toEqual({ state: "signed_out" });
    db.claims = { sub: "u1", is_anonymous: false };
    db.profile = profile();
    expect(await getFanState()).toEqual({ state: "choose" });
    db.profile = profile({ kind: "festival", kind_chosen_at: "2026-12-12T11:00:00.000Z" });
    expect(await getFanState()).toEqual({ state: "ok", kind: "festival" });
  });
});

describe("demo mode role step", () => {
  beforeEach(() => configure(false));

  it("a new demo account sees the chooser; attendee is remembered and goes home", async () => {
    const cookies = fakeBrowser();
    await submitAuth("sign_up", "fan", { name: "Ana", email: "ana@example.com", password: "festival1" });
    expect(await routeAfterSignIn(null, "attendee")).toEqual({ choose: true });

    await chooseRole("attendee");
    expect(demoKind()).toBe("attendee");
    expect(readDemoProfile().kind).toBe("attendee");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await routeAfterSignIn(null, "attendee")).toEqual({ choose: false, to: "/" });

    // The server at `/` reads the same cookies.
    for (const [k, v] of cookies) jar.set(k, v);
    expect(await getFanState()).toEqual({ state: "ok", kind: "attendee" });
  });

  it("festival signs in to the demo dashboard (POST /api/demo/login) and goes to /org", async () => {
    fakeBrowser();
    await submitAuth("sign_up", "festival", { name: "", email: "boss@fest.ro", password: "festival1" });
    expect(fetchMock).not.toHaveBeenCalled();
    await chooseRole("festival");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/demo/login");
    expect(JSON.parse(String(init.body))).toEqual({ email: "boss@fest.ro" });
    expect(destinationFor("festival", null)).toBe("/org");
  });

  it("the choice survives log out for the same email, not for another one", async () => {
    fakeBrowser();
    await submitAuth("sign_up", "fan", { name: "Ana", email: "ana@example.com", password: "festival1" });
    await chooseRole("festival");
    await fanLogOut();
    expect(demoKind()).toBeNull();

    fetchMock.mockClear();
    await submitAuth("sign_in", "festival", { name: "", email: "ana@example.com", password: "festival1" });
    // Already chose festival: straight to /org, signing in to the demo dashboard again.
    expect(await routeAfterSignIn(null, "festival")).toEqual({ choose: false, to: "/org" });
    expect(fetchMock).toHaveBeenCalledWith("/api/demo/login", expect.objectContaining({ method: "POST" }));

    await fanLogOut();
    await submitAuth("sign_in", "fan", { name: "", email: "bob@example.com", password: "festival1" });
    expect(await routeAfterSignIn(null, "attendee")).toEqual({ choose: true });
  });

  it("server state at `/` in demo mode: flag without role -> choose", async () => {
    expect(await getFanState()).toEqual({ state: "signed_out" });
    jar.set("cc_demo_fan", "1");
    expect(await getFanState()).toEqual({ state: "choose" });
    jar.set("cc_demo_role", "festival");
    expect(await getFanState()).toEqual({ state: "ok", kind: "festival" });
  });
});

describe("organizers keep their role", () => {
  it("0007 backfills kind_chosen_at for existing festival accounts, after adding the column", () => {
    const sql = readFileSync(path.resolve(import.meta.dirname, "../supabase/migrations/0007_kind_chosen.sql"), "utf8")
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .replace(/\s+/g, " ")
      .toLowerCase();
    const add = sql.indexOf("alter table profiles add column kind_chosen_at timestamptz;");
    const backfill = sql.indexOf("update profiles set kind_chosen_at = now() where kind = 'festival' and kind_chosen_at is null;");
    expect(add).toBeGreaterThanOrEqual(0);
    expect(backfill).toBeGreaterThan(add);
  });

  it("the seeded demo organizer is a chosen, onboarded festival account", () => {
    const now = "2026-12-12T12:00:00.000Z";
    expect(organizerProfilePatch(now)).toEqual({
      kind: "festival",
      display_name: "Demo organizer",
      role: "organizer",
      onboarded_at: now,
      kind_chosen_at: now,
    });
  });

  it("scripts/seed.mjs writes that patch to the organizer's profile", () => {
    const seed = readFileSync(path.resolve(import.meta.dirname, "../scripts/seed.mjs"), "utf8");
    expect(seed).toContain('import { organizerProfilePatch } from "./seed-organizer.mjs";');
    expect(seed).toContain('.from("profiles").update(organizerProfilePatch())');
  });
});

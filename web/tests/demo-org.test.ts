import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Demo-mode organizer login (Task 8): cookie session, login route, demo data, refused writes.

const jar = vi.hoisted(() => ({ value: undefined as string | undefined, reads: 0 }));
vi.mock("next/headers", () => ({
  cookies: async () => {
    jar.reads += 1;
    return { get: (name: string) => (name === "cc_demo_org" && jar.value !== undefined ? { name, value: jar.value } : undefined) };
  },
}));
// Demo mode must never create a Supabase client; with Supabase "configured" the server client says signed out.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("no admin client in this test");
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
}));

import { getMediaStats, getOrgSession, getOwnFestival } from "@/lib/data/org";
import { listOwnFestivals } from "@/lib/data/festivals";
import { listFestivalMedia } from "@/lib/data/media";
import { getJob, listJobs } from "@/lib/data/jobs";
import { listFestivalOutputs } from "@/lib/data/outputs";
import { requireOwner } from "@/lib/api/auth";
import { EMPTY_STATS } from "@/lib/client/media-filter";
import { DEMO_FESTIVALS } from "@/lib/demo/festivals";
import { demoOrgMe, parseDemoEmail } from "@/lib/demo/org-session";
import { FAN_SETTINGS_DEFAULTS } from "@/lib/fan-settings";
import { DELETE as demoLogout, POST as demoLogin } from "@/app/api/demo/login/route";
import { POST as createFestival } from "@/app/api/festivals/route";
import { PATCH as patchFestival } from "@/app/api/festivals/[id]/route";
import { PUT as putMe } from "@/app/api/me/route";
import { PATCH as patchMedia } from "@/app/api/media/[id]/route";

const DEMO_MESSAGE = "Demo mode: changes aren't saved. Connect Supabase to save.";

function configure(on: boolean) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", on ? "https://x.supabase.co" : "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", on ? "anon" : "");
}

const json = (body: unknown, url = "http://localhost:3000/api/x") =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

beforeEach(() => {
  configure(false);
  jar.value = undefined;
  jar.reads = 0;
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("demo organizer session", () => {
  it("no cookie: signed out", async () => {
    expect(await getOrgSession()).toEqual({ state: "signed_out" });
  });

  it("cookie: the demo organizer, onboarded owner named from the email", async () => {
    jar.value = "ana.pop@fest.ro";
    expect(await getOrgSession()).toEqual({
      state: "ok",
      userId: "demo-organizer",
      email: "ana.pop@fest.ro",
      me: {
        id: "demo-organizer",
        kind: "festival",
        display_name: "ana.pop",
        avatar_url: null,
        notify_email: null,
        role: "owner",
        onboarded: true,
        kind_chosen: true,
        ...FAN_SETTINGS_DEFAULTS,
      },
    });
  });

  it("a cookie that is not an email is signed out", async () => {
    jar.value = "not-an-email";
    expect(await getOrgSession()).toEqual({ state: "signed_out" });
    expect(parseDemoEmail("")).toBeNull();
    expect(parseDemoEmail(" A@B.co ")).toBe("a@b.co");
    expect(demoOrgMe("x@y.ro").display_name).toBe("x");
  });

  it("Supabase configured: the cookie is ignored", async () => {
    configure(true);
    jar.value = "ana@fest.ro";
    expect(await getOrgSession()).toEqual({ state: "signed_out" });
    expect(jar.reads).toBe(0);
  });
});

describe("POST/DELETE /api/demo/login", () => {
  it("valid email: sets the httpOnly Lax cookie for 7 days", async () => {
    const res = await demoLogin(json({ email: " Ana@Fest.ro " }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("cc_demo_org=ana%40fest.ro");
    expect(cookie).toContain("HttpOnly");
    expect(cookie.toLowerCase()).toContain("samesite=lax");
    expect(cookie).toContain("Max-Age=604800");
    expect(cookie).not.toContain("Secure");
  });

  it("secure over https", async () => {
    const res = await demoLogin(json({ email: "a@b.co" }, "https://crowdcut.test/api/demo/login"));
    expect(res.headers.get("set-cookie")).toContain("Secure");
  });

  it("invalid email: 400 validation", async () => {
    const res = await demoLogin(json({ email: "nope" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("validation");
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("DELETE clears the cookie", async () => {
    const res = await demoLogout(new Request("http://localhost:3000/api/demo/login", { method: "DELETE" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("404 when Supabase is configured", async () => {
    configure(true);
    const post = await demoLogin(json({ email: "a@b.co" }));
    expect(post.status).toBe(404);
    expect((await post.json()).error).toBe("not_found");
    expect(post.headers.get("set-cookie")).toBeNull();
    const del = await demoLogout(new Request("http://localhost:3000/api/demo/login", { method: "DELETE" }));
    expect(del.status).toBe(404);
  });
});

describe("demo organizer data", () => {
  it("owns the built-in festivals, published with a ready theme", async () => {
    const list = await listOwnFestivals("demo-organizer");
    expect(list.map((f) => f.id).sort()).toEqual(DEMO_FESTIVALS.map((f) => f.id).sort());
    expect(list.every((f) => f.is_published && f.theme_status === "ready" && f.owner_id === "demo-organizer")).toBe(true);
    expect(await listOwnFestivals("someone-else")).toEqual([]);
  });

  it("dashboard data: the festival, no clips, jobs or videos", async () => {
    const id = DEMO_FESTIVALS[0].id;
    expect((await getOwnFestival("demo-organizer", id))?.name).toBe(DEMO_FESTIVALS[0].name);
    expect(await getOwnFestival("demo-organizer", "missing")).toBeNull();
    expect(await getMediaStats(id)).toEqual(EMPTY_STATS);
    expect(await listFestivalMedia(id)).toEqual({ items: [], next_cursor: null });
    expect(await listJobs(id)).toEqual([]);
    expect(await listFestivalOutputs(id)).toEqual([]);
    expect(await getJob("00000000-0000-0000-0000-000000000000")).toBeNull();
  });

  it("requireOwner: the demo cookie owns the demo festivals (401 without, 404 for others)", async () => {
    const id = DEMO_FESTIVALS[0].id;
    await expect(requireOwner(id)).rejects.toMatchObject({ status: 401 });
    jar.value = "ana@fest.ro";
    expect((await requireOwner(id)).id).toBe(id);
    await expect(requireOwner("missing")).rejects.toMatchObject({ status: 404 });
  });
});

describe("organizer writes in demo mode", () => {
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

  it("answer 409 demo_mode with the demo message (signed in or not)", async () => {
    jar.value = "ana@fest.ro";
    const responses = [
      await createFestival(json({ name: "X" })),
      await patchFestival(json({ is_published: false }), ctx(DEMO_FESTIVALS[0].id)),
      await putMe(json({ display_name: "Ana" })),
      await patchMedia(json({ status: "hidden" }), ctx("00000000-0000-0000-0000-000000000000")),
    ];
    for (const res of responses) {
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "demo_mode", message: DEMO_MESSAGE });
    }
    jar.value = undefined;
    expect((await createFestival(json({}))).status).toBe(409);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Task 9: email + password sign-in first, no anonymous sign-in, `next` handling, demo fan sign-in/out.

const auth = vi.hoisted(() => ({
  session: null as null | { user: { is_anonymous?: boolean } },
  signInAnonymously: vi.fn(async () => ({ data: {}, error: null })),
  signInWithPassword: vi.fn(async () => ({ data: {}, error: null as unknown })),
  signUp: vi.fn(async () => ({ data: { session: {}, user: { identities: [{}] } } as unknown, error: null as unknown })),
  signOut: vi.fn(async () => ({ error: null })),
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: auth.session } }),
      signInAnonymously: auth.signInAnonymously,
      signInWithPassword: auth.signInWithPassword,
      signUp: auth.signUp,
      signOut: auth.signOut,
    },
  }),
}));

const server = vi.hoisted(() => ({ cookie: undefined as string | undefined, claims: null as null | Record<string, unknown> }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "cc_demo_fan" && server.cookie !== undefined ? { name, value: server.cookie } : undefined),
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getClaims: async () => ({ data: server.claims ? { claims: server.claims } : null, error: null }) } }),
}));

import {
  AUTH_MESSAGES,
  afterSignIn,
  authErrorMessage,
  signInPath,
  submitAuth,
  validateAuthForm,
} from "@/lib/client/auth";
import { isDemoFanSignedIn, readDemoProfile } from "@/lib/client/demo-fan";
import { fanLogOut } from "@/lib/client/log-out";
import { useMe } from "@/lib/client/me";
import { ensureSession, hasSession, SignedOutError } from "@/lib/client/session";
import { isFanSignedIn } from "@/lib/data/fan-session";
import { FAN_SETTINGS_DEFAULTS } from "@/lib/fan-settings";

function configure(on: boolean) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", on ? "https://x.supabase.co" : "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", on ? "anon" : "");
}

/** Minimal browser: localStorage and a cookie jar that understands Max-Age=0. */
function fakeBrowser() {
  const store = new Map<string, string>();
  const jar = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("window", { location: { protocol: "http:" } });
  vi.stubGlobal("document", {
    get cookie() {
      return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    },
    set cookie(raw: string) {
      const [pair, ...attrs] = raw.split(";").map((s) => s.trim());
      const [name, value] = [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)];
      if (attrs.some((a) => a.toLowerCase() === "max-age=0")) jar.delete(name);
      else jar.set(name, value);
    },
  });
}

const values = (v: Partial<{ name: string; email: string; password: string }> = {}) => ({
  name: "Ana",
  email: "ana@example.com",
  password: "festival1",
  ...v,
});

beforeEach(() => {
  configure(false);
  auth.session = null;
  server.cookie = undefined;
  server.claims = null;
  vi.clearAllMocks();
  useMe.getState().reset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sign-in form validation", () => {
  it("accepts a valid sign-in and a valid fan sign-up", () => {
    expect(validateAuthForm("sign_in", "fan", values({ name: "" }))).toBeNull();
    expect(validateAuthForm("sign_up", "fan", values())).toBeNull();
  });

  it("needs a name to create a festival account too", () => {
    expect(validateAuthForm("sign_up", "festival", values({ name: "" }))).toEqual({ field: "name", message: AUTH_MESSAGES.name });
    expect(validateAuthForm("sign_up", "festival", values({ name: "  " }))?.field).toBe("name");
    expect(validateAuthForm("sign_up", "festival", values({ name: "Mara" }))).toBeNull();
    expect(validateAuthForm("sign_in", "festival", values({ name: "" }))).toBeNull();
  });

  it("needs a name to create a fan account, not to sign in", () => {
    expect(validateAuthForm("sign_up", "fan", values({ name: "   " }))).toEqual({ field: "name", message: AUTH_MESSAGES.name });
    expect(validateAuthForm("sign_up", "fan", values({ name: "x".repeat(41) }))?.field).toBe("name");
    expect(validateAuthForm("sign_in", "fan", values({ name: "" }))).toBeNull();
  });

  it("checks the email", () => {
    for (const email of ["", "ana", "ana@", "ana@example", "a b@example.com"]) {
      expect(validateAuthForm("sign_in", "fan", values({ email }))).toEqual({ field: "email", message: AUTH_MESSAGES.email });
    }
    expect(validateAuthForm("sign_in", "fan", values({ email: "  Ana@Example.com " }))).toBeNull();
  });

  it("needs a password of at least 8 characters in both modes", () => {
    expect(validateAuthForm("sign_in", "fan", values({ password: "1234567" }))).toEqual({
      field: "password",
      message: AUTH_MESSAGES.password,
    });
    expect(validateAuthForm("sign_up", "festival", values({ name: "Mara", password: "" }))?.field).toBe("password");
    expect(validateAuthForm("sign_up", "fan", values({ password: "12345678" }))).toBeNull();
  });
});

describe("auth error copy", () => {
  it("wrong email and wrong password read the same", () => {
    const wrong = { message: "Wrong email or password.", offerSignIn: false };
    expect(authErrorMessage({ code: "invalid_credentials", status: 400 }, "sign_in")).toEqual(wrong);
    expect(authErrorMessage({ code: "user_not_found", status: 400 }, "sign_in")).toEqual(wrong);
    expect(authErrorMessage({ message: "Invalid login credentials", status: 400 }, "sign_in")).toEqual(wrong);
  });

  it("an email that already has an account offers Sign in", () => {
    expect(authErrorMessage({ code: "user_already_exists", status: 422 }, "sign_up")).toEqual({
      message: AUTH_MESSAGES.exists,
      offerSignIn: true,
    });
    expect(authErrorMessage({ code: "email_exists" }, "sign_up").offerSignIn).toBe(true);
  });

  it("weak password, network, rate limit, fallback", () => {
    expect(authErrorMessage({ code: "weak_password", status: 422 }, "sign_up").message).toBe(AUTH_MESSAGES.weak);
    expect(authErrorMessage({ name: "AuthRetryableFetchError", status: 0 }, "sign_in").message).toBe(AUTH_MESSAGES.network);
    expect(authErrorMessage(new TypeError("Failed to fetch"), "sign_in").message).toBe(AUTH_MESSAGES.network);
    expect(authErrorMessage({ code: "over_request_rate_limit", status: 429 }, "sign_in").message).toBe(AUTH_MESSAGES.rate);
    expect(authErrorMessage({ status: 500 }, "sign_in").message).toBe(AUTH_MESSAGES.failedIn);
    expect(authErrorMessage(undefined, "sign_up").message).toBe(AUTH_MESSAGES.failedUp);
  });
});

describe("next-path handling", () => {
  it("a signed-out page goes to the sign-in screen with next", () => {
    expect(signInPath("/f/beach-please")).toBe("/?next=%2Ff%2Fbeach-please");
    expect(signInPath("/f/beach-please/review?x=1")).toBe("/?next=%2Ff%2Fbeach-please%2Freview%3Fx%3D1");
    expect(signInPath("/me/settings")).toBe("/?next=%2Fme%2Fsettings");
    expect(signInPath("/")).toBe("/");
  });

  it("after sign-in: same-site paths only, otherwise home", () => {
    expect(afterSignIn("/f/untold")).toBe("/f/untold");
    expect(afterSignIn(null)).toBe("/");
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/..//evil.com", "javascript:alert(1)", " /\t/evil.com"]) {
      expect(afterSignIn(bad)).toBe("/");
    }
  });
});

describe("ensureSession (Supabase configured)", () => {
  beforeEach(() => configure(true));

  it("no session: signed out, and never signs in anonymously", async () => {
    await expect(ensureSession()).rejects.toBeInstanceOf(SignedOutError);
    expect(await hasSession()).toBe(false);
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it("a leftover anonymous session counts as signed out", async () => {
    auth.session = { user: { is_anonymous: true } };
    await expect(ensureSession()).rejects.toBeInstanceOf(SignedOutError);
  });

  it("an email session is fine", async () => {
    auth.session = { user: { is_anonymous: false } };
    await expect(ensureSession()).resolves.toBeUndefined();
    expect(await hasSession()).toBe(true);
  });

  it("the profile store reports signed_out instead of loading", async () => {
    expect(await useMe.getState().load()).toBeNull();
    expect(useMe.getState().status).toBe("signed_out");
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });
});

describe("submitAuth (Supabase configured)", () => {
  beforeEach(() => configure(true));

  it("fan sign-up sends the name as display_name metadata", async () => {
    await submitAuth("sign_up", "fan", values({ name: " Ana Pop ", email: "Ana@Example.com" }));
    expect(auth.signUp).toHaveBeenCalledWith({
      email: "ana@example.com",
      password: "festival1",
      options: { data: { display_name: "Ana Pop" } },
    });
  });

  it("festival sign-up sends the name but no kind (the role step sets it)", async () => {
    await submitAuth("sign_up", "festival", values({ name: " Mara " }));
    expect(auth.signUp).toHaveBeenCalledWith({
      email: "ana@example.com",
      password: "festival1",
      options: { data: { display_name: "Mara" } },
    });
  });

  it("sign-in uses the password; a refused sign-in throws the Supabase error", async () => {
    await submitAuth("sign_in", "fan", values());
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "ana@example.com", password: "festival1" });
    auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: { code: "invalid_credentials", status: 400 } });
    const err = await submitAuth("sign_in", "fan", values()).catch((e: unknown) => e);
    expect(authErrorMessage(err, "sign_in").message).toBe("Wrong email or password.");
  });

  it("sign-up without a session (confirmation still on) explains it", async () => {
    auth.signUp.mockResolvedValueOnce({ data: { session: null, user: { identities: [{}] } }, error: null });
    const err = await submitAuth("sign_up", "fan", values()).catch((e: unknown) => e);
    expect(authErrorMessage(err, "sign_up")).toEqual({ message: AUTH_MESSAGES.confirm, offerSignIn: false });
    auth.signUp.mockResolvedValueOnce({ data: { session: null, user: { identities: [] } }, error: null });
    const exists = await submitAuth("sign_up", "fan", values()).catch((e: unknown) => e);
    expect(authErrorMessage(exists, "sign_up")).toEqual({ message: AUTH_MESSAGES.exists, offerSignIn: true });
  });
});

describe("demo fan sign-in / out", () => {
  beforeEach(() => fakeBrowser());

  it("signed out until the sign-in screen is used", async () => {
    expect(isDemoFanSignedIn()).toBe(false);
    expect(await hasSession()).toBe(false);
    expect(await useMe.getState().load()).toBeNull();
    expect(useMe.getState().status).toBe("signed_out");
  });

  it("create account stores the name and email on this device and signs in", async () => {
    await submitAuth("sign_up", "fan", values({ name: "Ana", email: "Ana@Example.com" }));
    expect(isDemoFanSignedIn()).toBe(true);
    expect(readDemoProfile()).toEqual({
      email: "ana@example.com",
      display_name: "Ana",
      notify_email: null,
      kind: null,
      settings: FAN_SETTINGS_DEFAULTS,
    });
    expect(await useMe.getState().load()).toMatchObject({ display_name: "Ana", onboarded: true });
  });

  it("log out signs out; the same email gets its name back, another email starts fresh", async () => {
    await submitAuth("sign_up", "fan", values({ name: "Ana" }));
    await fanLogOut();
    expect(isDemoFanSignedIn()).toBe(false);
    expect(useMe.getState()).toMatchObject({ me: null, status: "idle" });
    expect(await useMe.getState().load()).toBeNull();

    await submitAuth("sign_in", "fan", values({ name: "" }));
    expect((await useMe.getState().load())?.display_name).toBe("Ana");

    await fanLogOut();
    await submitAuth("sign_in", "fan", values({ email: "bob@example.com", name: "" }));
    expect((await useMe.getState().load())?.display_name).toBeNull();
  });
});

describe("isFanSignedIn (server)", () => {
  it("demo mode: the flag cookie", async () => {
    expect(await isFanSignedIn()).toBe(false);
    server.cookie = "0";
    expect(await isFanSignedIn()).toBe(false);
    server.cookie = "1";
    expect(await isFanSignedIn()).toBe(true);
  });

  it("Supabase: verified claims, not anonymous", async () => {
    configure(true);
    expect(await isFanSignedIn()).toBe(false);
    server.claims = { sub: "u1", is_anonymous: true };
    expect(await isFanSignedIn()).toBe(false);
    server.claims = { sub: "u1", is_anonymous: false };
    expect(await isFanSignedIn()).toBe(true);
  });
});

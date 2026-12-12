import { afterEach, describe, expect, it } from "vitest";
import {
  accountEmailSchema,
  fieldErrors,
  logInSchema,
  newPasswordSchema,
  PASSWORD_MAX,
  signUpSchema,
} from "@/lib/validation/auth";
import { authMessage, authProblem, isPasswordProblem, type AuthProblem } from "@/lib/auth/errors";
import {
  callbackUrl,
  cleanNext,
  destinationFor,
  fanDestination,
  festivalDestination,
  gateTarget,
  loginHref,
  welcomeHref,
} from "@/lib/auth/routing";
import {
  applyDemoPatch,
  clearDemoAccount,
  DEMO_ACCOUNT_KEY,
  demoLogIn,
  demoMe,
  demoSignUp,
  parseDemoAccount,
  readDemoAccount,
  writeDemoAccount,
  type DemoAccount,
} from "@/lib/auth/demo-account";
import { canBecomeFestival, isAccount, signUpOutcome, upgradeOutcome } from "@/lib/auth/account";

/** In-memory Storage (vitest runs in node: no localStorage). */
function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("sign-up / log-in validation", () => {
  const ok = { name: "Ana Pop", email: "ana@example.com", password: "festival1" };

  it("accepts a normal sign-up and trims the name, lowercases the email, keeps the password as typed", () => {
    const r = signUpSchema.parse({ name: "  Ana Pop ", email: " Ana@Example.COM ", password: " spaces ok " });
    expect(r).toEqual({ name: "Ana Pop", email: "ana@example.com", password: " spaces ok " });
  });

  it("uses today's display-name rules for the name (1-40 after trimming)", () => {
    expect(signUpSchema.safeParse({ ...ok, name: "   " }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...ok, name: "a".repeat(41) }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...ok, name: "a" }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...ok, name: "a".repeat(40) }).success).toBe(true);
  });

  it("checks the email for real", () => {
    for (const bad of ["", "ana", "ana@", "ana@example", "@example.com", "ana example@x.com"]) {
      expect(accountEmailSchema.safeParse(bad).success, bad).toBe(false);
    }
    expect(accountEmailSchema.safeParse("ana.pop+fest@mail.example.ro").success).toBe(true);
  });

  it("only checks password length: 8 to 72 (bytes, as Supabase counts), no composition rules", () => {
    expect(signUpSchema.safeParse({ ...ok, password: "1234567" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...ok, password: "12345678" }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...ok, password: "aaaaaaaa" }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...ok, password: "a".repeat(PASSWORD_MAX) }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...ok, password: "a".repeat(PASSWORD_MAX + 1) }).success).toBe(false);
    // 30 characters but 4 bytes each: over bcrypt's 72-byte limit.
    expect(newPasswordSchema.safeParse({ password: "🎉".repeat(30) }).success).toBe(false);
  });

  it("log in only needs something typed (a stricter rule would hint at the password)", () => {
    expect(logInSchema.safeParse({ email: "ana@example.com", password: "x" }).success).toBe(true);
    expect(logInSchema.safeParse({ email: "ana@example.com", password: "" }).success).toBe(false);
  });

  it("field errors are plain words, one per field, and never echo what was typed", () => {
    const secret = "short";
    const r = signUpSchema.safeParse({ name: "", email: "nope", password: secret });
    expect(r.success).toBe(false);
    const errs = fieldErrors(r.error!);
    expect(Object.keys(errs).sort()).toEqual(["email", "name", "password"]);
    expect(errs.password).toBe("Use at least 8 characters.");
    expect(JSON.stringify(errs)).not.toContain(secret);
    expect(JSON.stringify(errs)).not.toContain("nope");
  });
});

describe("auth error mapping", () => {
  const p = (e: Parameters<typeof authProblem>[0], online = true) => authProblem(e, online);

  it("maps Supabase error codes", () => {
    expect(p({ code: "invalid_credentials", status: 400 })).toBe("invalid_credentials");
    expect(p({ code: "user_already_exists", status: 422 })).toBe("email_taken");
    expect(p({ code: "email_exists", status: 422 })).toBe("email_taken");
    expect(p({ code: "email_not_confirmed", status: 400 })).toBe("email_not_confirmed");
    expect(p({ code: "over_request_rate_limit", status: 429 })).toBe("rate_limited");
    expect(p({ code: "over_email_send_rate_limit", status: 429 })).toBe("rate_limited");
    expect(p({ code: "same_password", status: 422 })).toBe("same_password");
    expect(p({ code: "email_address_not_authorized", status: 400 })).toBe("email_not_allowed");
    expect(p({ code: "signup_disabled", status: 422 })).toBe("signups_disabled");
    expect(p({ code: "otp_expired", status: 403 })).toBe("link_expired");
    expect(p({ code: "flow_state_not_found", status: 404 })).toBe("link_expired");
  });

  it("tells weak and leaked passwords apart", () => {
    expect(p({ name: "AuthWeakPasswordError", code: "weak_password", status: 422, reasons: ["length"] })).toBe("weak_password");
    expect(p({ name: "AuthWeakPasswordError", code: "weak_password", status: 422, reasons: ["pwned"] })).toBe("leaked_password");
    expect(isPasswordProblem("weak_password")).toBe(true);
    expect(isPasswordProblem("invalid_credentials")).toBe(false);
  });

  it("falls back to status, class name and the old servers' messages", () => {
    expect(p({ status: 429 })).toBe("rate_limited");
    expect(p({ name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" })).toBe("offline");
    expect(p({ name: "AuthRetryableFetchError", status: 503 })).toBe("server");
    expect(p({ status: 500 })).toBe("server");
    expect(p({ name: "AuthSessionMissingError", status: 400 })).toBe("session_missing");
    expect(p({ status: 400, message: "Invalid login credentials" })).toBe("invalid_credentials");
    expect(p({ status: 400, message: "User already registered" })).toBe("email_taken");
    expect(p({ status: 418, message: "teapot" })).toBe("unknown");
    expect(p(null)).toBe("unknown");
  });

  it("says 'offline' when the browser is offline, whatever the error", () => {
    expect(p({ code: "invalid_credentials" }, false)).toBe("offline");
  });

  it("uses one message for a wrong email and a wrong password", () => {
    const unknownEmail = authMessage(p({ code: "user_not_found", status: 400 }), "login");
    const wrongPassword = authMessage(p({ code: "invalid_credentials", status: 400 }), "login");
    expect(unknownEmail).toBe(wrongPassword);
    expect(wrongPassword).toBe("Wrong email or password.");
  });

  it("never shows the server's raw message", () => {
    const problems: AuthProblem[] = ["unknown", "server", "invalid_credentials", "email_taken", "rate_limited", "offline"];
    for (const pr of problems) {
      for (const action of ["signup", "login", "link", "password", "confirm"] as const) {
        const m = authMessage(pr, action);
        expect(m.length).toBeGreaterThan(5);
        expect(m).not.toMatch(/supabase|gotrue|jwt|422|429/i);
      }
    }
    expect(authMessage(p({ status: 400, message: "database error saving new user: secret" }), "signup")).toBe(
      "Couldn't create your account. Try again.",
    );
  });

  it("asks people to confirm their email in words that fit what they were doing", () => {
    expect(authMessage("email_not_confirmed", "login")).toContain("Confirm your email");
    expect(authMessage("email_not_confirmed", "confirm")).toContain("Not confirmed yet");
  });
});

describe("routing around sign up / log in", () => {
  it("cleans next: same-site paths only, never back to an auth screen", () => {
    expect(cleanNext("/f/beach-please")).toBe("/f/beach-please");
    expect(cleanNext(null)).toBe("/");
    expect(cleanNext("https://evil.example/x")).toBe("/");
    expect(cleanNext("//evil.example")).toBe("/");
    expect(cleanNext("/..//evil.example")).toBe("/");
    expect(cleanNext("/welcome?next=/f/x")).toBe("/");
    expect(cleanNext("/login")).toBe("/");
    expect(cleanNext("/auth/callback?code=1")).toBe("/");
    expect(cleanNext("/org/login")).toBe("/");
    expect(cleanNext("/welcomed")).toBe("/welcomed");
  });

  it("sends fans back where they were (default landing), never to the festival side", () => {
    expect(fanDestination("/f/untold/review")).toBe("/f/untold/review");
    expect(fanDestination(null)).toBe("/");
    expect(fanDestination("/org")).toBe("/");
    expect(fanDestination("/org/festivals/1")).toBe("/");
    expect(fanDestination("https://evil.example")).toBe("/");
  });

  it("sends organizers to /org (or the /org page they were opening)", () => {
    expect(festivalDestination(null)).toBe("/org");
    expect(festivalDestination("/")).toBe("/org");
    expect(festivalDestination("/f/untold")).toBe("/org");
    expect(festivalDestination("/org/festivals/abc?tab=videos")).toBe("/org/festivals/abc?tab=videos");
    expect(festivalDestination("//evil.example/org")).toBe("/org");
  });

  it("decides where each account goes after log in", () => {
    expect(destinationFor({ kind: "festival", onboarded: true }, "/f/untold")).toBe("/org");
    expect(destinationFor({ kind: "festival", onboarded: false }, "/org")).toBe("/org/welcome");
    expect(destinationFor({ kind: "attendee", onboarded: true }, "/f/untold")).toBe("/f/untold");
    expect(destinationFor({ kind: "attendee", onboarded: true }, null)).toBe("/");
    // Signed up but never picked fan / festival: finish /welcome first.
    expect(destinationFor({ kind: "attendee", onboarded: false }, "/f/untold")).toBe("/welcome?next=%2Ff%2Funtold");
  });

  it("builds sign-up / log-in links with a safe next", () => {
    expect(welcomeHref("/f/untold")).toBe("/welcome?next=%2Ff%2Funtold");
    expect(welcomeHref("/")).toBe("/welcome");
    expect(welcomeHref("https://evil.example")).toBe("/welcome");
    expect(welcomeHref("/f/x", "password")).toBe("/welcome?step=password&next=%2Ff%2Fx");
    expect(loginHref("/me")).toBe("/login?next=%2Fme");
    expect(loginHref(null, { error: "link" })).toBe("/login?error=link");
    expect(loginHref("/org", { step: "new-password" })).toBe("/login?step=new-password&next=%2Forg");
  });

  it("email links come back through /auth/callback with an encoded, same-site next", () => {
    expect(callbackUrl("https://crowdcut.app", welcomeHref("/f/untold"))).toBe(
      "https://crowdcut.app/auth/callback?next=%2Fwelcome%3Fnext%3D%252Ff%252Funtold",
    );
    expect(callbackUrl("https://crowdcut.app", "https://evil.example")).toBe("https://crowdcut.app/auth/callback?next=%2F");
  });

  it("gates fan pages: signed out -> sign up (or log in on account pages), unfinished -> /welcome", () => {
    expect(gateTarget({ status: "signed_out", me: null }, "/f/untold")).toBe("/welcome?next=%2Ff%2Funtold");
    expect(gateTarget({ status: "signed_out", me: null }, "/me", "login")).toBe("/login?next=%2Fme");
    expect(gateTarget({ status: "ready", me: { kind: "attendee", onboarded: false } }, "/")).toBe("/welcome");
    expect(gateTarget({ status: "ready", me: { kind: "attendee", onboarded: true } }, "/")).toBeNull();
    expect(gateTarget({ status: "ready", me: { kind: "festival", onboarded: true } }, "/")).toBeNull();
    // A network error never throws anyone out.
    expect(gateTarget({ status: "error", me: null }, "/me", "login")).toBeNull();
    expect(gateTarget({ status: "loading", me: null }, "/")).toBeNull();
  });
});

describe("Supabase account rules", () => {
  it("old anonymous sessions are not accounts", () => {
    expect(isAccount({ is_anonymous: true })).toBe(false);
    expect(isAccount({ is_anonymous: false, email: "a@b.co" })).toBe(true);
    expect(isAccount(null)).toBe(false);
  });

  it("reads what signUp returned, for both 'Confirm email' settings", () => {
    expect(signUpOutcome({ user: { identities: [{}] }, session: { access_token: "x" } })).toBe("signed_in");
    expect(signUpOutcome({ user: { identities: [{}] }, session: null })).toBe("confirm_email");
    // Confirmation on + email already confirmed: Supabase returns a fake user without identities.
    expect(signUpOutcome({ user: { identities: [] }, session: null })).toBe("email_taken");
    expect(signUpOutcome({ user: { email: "a@b.co" }, session: null })).toBe("confirm_email");
  });

  it("reads what updateUser({ email }) returned for an anonymous user", () => {
    expect(upgradeOutcome({ is_anonymous: false, email: "ana@example.com" }, "Ana@Example.com")).toBe("linked");
    expect(upgradeOutcome({ is_anonymous: true, email: "" }, "ana@example.com")).toBe("confirm_email");
    expect(upgradeOutcome(null, "ana@example.com")).toBe("confirm_email");
  });

  it("only real accounts with an email may become festival accounts (the 0004 rule)", () => {
    expect(canBecomeFestival({ is_anonymous: false, email: "fest@example.com" })).toBe(true);
    expect(canBecomeFestival({ is_anonymous: true, email: "fest@example.com" })).toBe(false);
    expect(canBecomeFestival({ is_anonymous: false, email: null })).toBe(false);
    expect(canBecomeFestival(null)).toBe(false);
  });
});

describe("demo-mode account (browser-local profile)", () => {
  it("treats the pre-account value (no email) and junk as signed out", () => {
    expect(parseDemoAccount(JSON.stringify({ display_name: "Ana", notify_email: null }))).toBeNull();
    expect(parseDemoAccount("not json")).toBeNull();
    expect(parseDemoAccount(null)).toBeNull();
    expect(parseDemoAccount("42")).toBeNull();
  });

  it("sign up keeps name and email only; the welcome steps follow", () => {
    const a = demoSignUp({ name: "Ana", email: "ana@example.com" });
    expect(a).toEqual({ email: "ana@example.com", display_name: "Ana", notify_email: null, onboarded: false });
    expect(demoMe(a)).toMatchObject({ id: "demo", kind: "attendee", display_name: "Ana", onboarded: false });
  });

  it("never writes a password, even if one is handed over", () => {
    const store = memoryStorage();
    const withSecret = { ...demoSignUp({ name: "Ana", email: "ana@example.com" }), password: "hunter2hunter2" } as DemoAccount;
    writeDemoAccount(store, withSecret);
    const raw = store.data.get(DEMO_ACCOUNT_KEY)!;
    expect(raw).not.toContain("hunter2");
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(["display_name", "email", "notify_email", "onboarded"]);
    expect(readDemoAccount(store)).toEqual({ email: "ana@example.com", display_name: "Ana", notify_email: null, onboarded: false });
  });

  it("log in restores the same email's profile, otherwise starts a fresh one", () => {
    const saved: DemoAccount = { email: "ana@example.com", display_name: "Ana", notify_email: "ana@example.com", onboarded: true };
    expect(demoLogIn(saved, "ana@example.com")).toBe(saved);
    expect(demoLogIn(saved, "bob@example.com")).toEqual({ email: "bob@example.com", display_name: null, notify_email: null, onboarded: true });
    expect(demoLogIn(null, "bob@example.com").display_name).toBeNull();
  });

  it("applies profile edits like PUT /api/me", () => {
    const a = demoSignUp({ name: "Ana", email: "ana@example.com" });
    expect(applyDemoPatch(a, { display_name: "Ana P.", onboarded: true })).toMatchObject({ display_name: "Ana P.", onboarded: true });
    expect(applyDemoPatch({ ...a, notify_email: "x@y.co" }, { notify_email: null }).notify_email).toBeNull();
    expect(applyDemoPatch(a, {}).display_name).toBe("Ana");
  });

  it("log out removes the demo profile and leaves other keys (e.g. the per-user notifications 'seen' list) alone", () => {
    const store = memoryStorage({ "crowdcut-seen-videos:u1": "[\"v1\"]" });
    writeDemoAccount(store, demoSignUp({ name: "Ana", email: "ana@example.com" }));
    clearDemoAccount(store);
    expect(store.data.has(DEMO_ACCOUNT_KEY)).toBe(false);
    expect(store.data.get("crowdcut-seen-videos:u1")).toBe("[\"v1\"]");
    expect(readDemoAccount(store)).toBeNull();
  });

  it("survives blocked storage", () => {
    const blocked = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    expect(readDemoAccount(blocked)).toBeNull();
    expect(() => writeDemoAccount(blocked, demoSignUp({ name: "A", email: "a@b.co" }))).not.toThrow();
    expect(() => clearDemoAccount(blocked)).not.toThrow();
    expect(readDemoAccount(null)).toBeNull();
  });
});

describe("log out clears the account's local state", () => {
  const g = globalThis as { window?: unknown };
  afterEach(() => {
    delete g.window;
  });

  it("drops the profile, the demo key, picked clips and sending state; keeps other keys", async () => {
    const store = memoryStorage({ "crowdcut-seen-videos:u1": "[]" });
    g.window = { localStorage: store };
    writeDemoAccount(store, demoSignUp({ name: "Ana", email: "ana@example.com" }));

    const { clearLocalAccountState } = await import("@/lib/client/auth");
    const { useMe } = await import("@/lib/client/me");
    const { useMediaStore } = await import("@/lib/client/media-store");
    const { useUploads } = await import("@/lib/client/upload");

    useMe.setState({ me: demoMe(demoSignUp({ name: "Ana", email: "ana@example.com" })), email: "ana@example.com", status: "ready" });
    const file = new File(["x"], "clip.mp4", { type: "video/mp4" });
    useMediaStore.setState({
      slug: "untold",
      artistId: "dj-snake",
      items: [{ id: "m1", file, url: "blob:nope", type: "video", mime: "video/mp4", size: 1, issue: null }],
    });
    useUploads.setState({ slug: "untold", festivalId: "f1", phase: "sending", sentCount: 2 });

    clearLocalAccountState();

    expect(useMe.getState()).toMatchObject({ me: null, email: null, status: "idle" });
    expect(useMediaStore.getState()).toMatchObject({ slug: null, artistId: null, items: [] });
    expect(useUploads.getState()).toMatchObject({ slug: null, festivalId: null, phase: "idle", files: [], sentCount: 0 });
    expect(store.data.has(DEMO_ACCOUNT_KEY)).toBe(false);
    expect(store.data.get("crowdcut-seen-videos:u1")).toBe("[]");
  });
});

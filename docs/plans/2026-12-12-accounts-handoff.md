# Accounts for fans and festivals: handoff (12 Dec 2026)

For Bogdan. Written at the end of a working session that was stopped before it was finished.

## State in four sentences

The code for sign up (name, email, password), "Who are you?" (fan or festival), log in, "Forgot your password? Email me a link", log out, and the settings / profile changes is written, and `npx tsc --noEmit`, `npx eslint` and `npx vitest run` all pass in `web/` (273 tests, 32 of them new in `web/tests/auth.test.ts`). Nothing of it has been run in a browser yet, not even in demo mode, and the Supabase parts have never touched a real project (there is none yet). The spec, the MVP plan and `web/README.md` have not been updated for any of this. `npm run build` also passes (checked once, just before the WIP commit). The last commit before the WIP commit that carries this work is the last fully working, fully tested state of the app.

This overrides Global Constraint 8 of `docs/plans/2026-12-12-app-mvp.md` ("Attendee auth stays as spec: Supabase anonymous sign-in, no email/password") at Razvan's request on 12 Dec.

## What Razvan asked for (his words, in order)

1. "implement the UIv2 login page with name email pass, and then deciding whether you are a normal user or a festival. in order to get rid of the 'are you a festival?' question in the user's settings." Mockup: `design/mockups/V2SignUp.dc.html`.
2. Remove the Notifications section from fan settings. The bell next to the avatar on the home page and the page `/me/notifications` are already built and committed by someone else (`web/components/landing/LandingHeader.tsx`, `web/components/profile/NotificationsScreen.tsx`, `web/app/me/notifications/page.tsx`).
3. "add a log out feature": fans could not find or use log out, and in demo mode it did nothing.
4. "'Take a selfie' - erase this. also, not only the camera, but also the bubble, when clicked, should make me upload a pfp."

## Flow and routes as built

- `/welcome` (`web/components/profile/WelcomeFlow.tsx`), V2SignUp look, three progress bars:
  1. Sign up: NAME, EMAIL, PASSWORD (show/hide), Continue, "Have an account? Log in".
     If the project confirms emails: "Check your email" with "I've confirmed, continue", "Send it again", "Use a different email".
  2. "Who are you?": "I'm here to film" or "I run a festival".
  3. Fan: "How should the credits say it?" (photo + name), then back to `next` (default `/`). Festival: `POST /api/me/festival-account`, then `/org/welcome` (organizer onboarding) in the same session, no second sign-in.
  A signed-in visitor skips what they already did: festival accounts go to `/org` or `/org/welcome`, onboarded fans go to `next`, fans who never picked go straight to "Who are you?".
  `?step=password` is the landing of the email sent when an old anonymous user links an email (see decisions).
- `/login` (`web/components/profile/LoginFlow.tsx`, page `web/app/login/page.tsx`): EMAIL, PASSWORD, "Forgot your password?", Log in, "New here? Sign up". After log in: festival accounts to `/org` (or the `/org/...` page in `next`), fans to `next` (default `/`), fans who never finished `/welcome` back to `/welcome`. `?step=new-password` is the landing of the "Email me a link" email; `?error=link` comes from `/auth/callback` when a link fails.
- `/org/login` (`web/app/org/login/page.tsx`) now only redirects to `/login?next=/org`. The magic-link form `web/components/org/LoginForm.tsx` is deleted.
- `/auth/callback` (`web/app/auth/callback/route.ts`): unchanged exchange logic; default `next` is now `/`, failures go to `/login?error=...`.
- Gates: `web/components/profile/AuthGate.tsx` on the landing page and festival pages sends signed-out visitors to `/welcome?next=<here>`; on `/me`, `/me/settings` and `/me/notifications` it sends them to `/login?next=<here>`. It never creates a session. `web/components/org/gate.tsx` sends signed-out visitors to `/login?next=/org`, fans who never picked to `/welcome?next=/org`, and fan accounts to the "festival side" notice (`web/components/org/FestivalSideNotice.tsx`, now with "Log out and sign up").
- Settings (`web/components/profile/SettingsScreen.tsx`): Notifications section removed, "Are you a festival?" removed, a "FESTIVAL > Your festival dashboard" link only for festival accounts, and an ACCOUNT group at the bottom with one-tap "Log out" (shows "Logged in as <email>"; an inline confirm appears only while clips are still sending).
- Log out (`logOut()` in `web/lib/client/auth.ts`, also used by `web/components/org/LogOutButton.tsx`): Supabase `signOut({ scope: "local" })` (this device only, works offline), then clears the profile store, the demo profile (`localStorage` key `crowdcut-demo-me`), picked clips and upload state, then a full page load of `/login`. If the browser restores the old page from its back/forward cache it reloads instead. The notifications key `crowdcut-seen-videos:<userId>` is left alone.
- Profile photo: "Take a selfie" removed everywhere; `web/components/profile/AvatarInputs.tsx` is one `<input type="file" accept="image/*">` without `capture` (iPhone offers Take Photo / Photo Library itself); the whole circle is one button (`web/components/profile/AvatarButton.tsx`) on `/me`, the welcome photo step and `web/components/upload/CreditRow.tsx`.

## Decisions and why

- **Anonymous sessions.** The app no longer calls `signInAnonymously`. `ensureSession()` in `web/lib/client/session.ts` keeps its name (callers in `web/lib/client/upload.ts` and `web/lib/client/avatar.ts` did not need to change) but now only checks that an account is signed in and throws `SignedOutError` ("Log in to continue.") otherwise. An anonymous session left over from the old build counts as signed out but is not deleted, so sign up can turn that same user into the account (`updateUser({ email })`, then `updateUser({ password })` once the email is verified; Supabase does not let an anonymous user set a password before that) and their clips stay theirs. Limits: logging in to a different, existing account leaves the anonymous user's clips with the anonymous user; if the tab is closed before the password is set, the account has no password until "Email me a link". Since no Supabase project exists yet there are no anonymous users, so in practice this path only matters if an old build ever runs against the new project.
- **API requires an account.** `requireUser()` in `web/lib/api/auth.ts` now refuses anonymous users with `401 account_required` on every route that uses it (profile, avatar upload, submissions, media, complete, my submissions, delete). The screens and the API agree: no clip can be sent without an account.
- **Fan or festival: stored in `profiles.kind`,** as before. Sign up always creates an `attendee`. "I run a festival" calls `POST /api/me/festival-account` (`web/app/api/me/festival-account/route.ts`, `becomeFestivalAccount()` in `web/lib/data/me.ts`), which applies the same rule as the 0004 sign-up trigger (non-anonymous user with an email), sets `kind = 'festival'` and clears `onboarded_at` so `/org/welcome` runs. The new guard trigger in `web/supabase/migrations/0006_accounts.sql` enforces that rule in the database for any writer. Routing after log in derives everything from `kind` and `onboarded`; nothing else is stored. Fan accounts get no way to become festivals later (no UI); they would sign up again with another email.
- **/org/login and the magic link.** One way in: `/org/login` redirects to `/login`. The one-time email link is kept only as "Forgot your password? Email me a link" (`signInWithOtp` with `shouldCreateUser: false`), because password reset is otherwise missing and accounts created by the seed script have no password. Unknown emails get the same "If there's an account, we sent it a link" answer.
- **Email confirmation on or off.** Both handled. Off: `signUp` returns a session and the flow goes straight on. On: "Check your email"; the password stays in that tab's memory only, so "I've confirmed" logs in without retyping; opening the link in the same browser also lands on `/welcome`. If `signUp` returns a user with no identities (Supabase's answer for an existing confirmed email when confirmation is on) it shows "There's already an account with this email. Log in instead".
- **Passwords** are only passed into supabase-js calls: never stored, logged, put in a URL or in an error, and cleared from component state after use. Validation (`web/lib/validation/auth.ts`): name 1 to 40 characters after trimming (today's display-name rule), a real email, password 8 to 72 (counted in bytes, as Supabase does), no other rules; log in only checks that something was typed.
- **Errors** are mapped from Supabase error codes to plain sentences (`web/lib/auth/errors.ts`); one message for wrong email and wrong password; raw server messages are never shown.
- **Demo mode** (no Supabase env): same screens. Sign up stores name + email in `crowdcut-demo-me`; the password is length-checked and dropped. Log in restores that profile for the same email or starts a fresh one. "I run a festival" shows a screen saying the festival side needs the live app, with "Continue as a fan" and "Back". Log out removes the key. Photo upload still needs Supabase (it failed in demo mode before too).
- **Name from sign up:** the 0006 trigger copies `options.data.display_name` into `profiles.display_name` for new users; the client also saves it with `PUT /api/me` once there is a session.

## Files

| File | State |
| --- | --- |
| `web/lib/validation/auth.ts` (new) | Done: sign up / log in / link / new-password schemas, `fieldErrors()`. |
| `web/lib/auth/errors.ts` (new) | Done: Supabase error -> problem -> sentence. |
| `web/lib/auth/routing.ts` (new) | Done: `cleanNext`, destinations after log in, `welcomeHref` / `loginHref` / `callbackUrl`, `gateTarget`. All `next` values go through `safeNext()`. |
| `web/lib/auth/demo-account.ts` (new) | Done: demo profile read / write / clear (never a password). |
| `web/lib/auth/account.ts` (new) | Done: `isAccount`, `signUpOutcome`, `upgradeOutcome`, `canBecomeFestival`. |
| `web/lib/client/auth.ts` (new) | Written, not run: sign up (plain and anonymous upgrade), confirm, resend, log in, email link, set password, become festival, `clearLocalAccountState`, `logOut`. |
| `web/lib/client/session.ts` | Done: no anonymous sign-in; `currentAccount()`, `ensureSession()` throws `SignedOutError`; `signOut` local scope. |
| `web/lib/client/me.ts` | Done: new `signed_out` status and `email`; demo profile via `lib/auth/demo-account.ts`; `load()` never signs anyone in. |
| `web/lib/api/auth.ts` | Done: anonymous users get 401 `account_required`; returns `user` (email, is_anonymous). |
| `web/lib/data/me.ts` | Done: `becomeFestivalAccount()`. |
| `web/lib/data/org.ts` | Done: anonymous = signed out; attendee state carries `onboarded`. |
| `web/lib/data/hero.ts` (new) | Done: hero photo (first published cover, or a demo festival cover). |
| `web/app/api/me/festival-account/route.ts` (new) | Done, not run against a database. |
| `web/supabase/migrations/0006_accounts.sql` (new) | Written, never applied: trigger copies the sign-up name (festival rule identical to 0004); guard trigger on `profiles.kind`. |
| `web/app/welcome/page.tsx`, `web/components/profile/WelcomeFlow.tsx` | Written, not opened in a browser. |
| `web/app/login/page.tsx` (new), `web/components/profile/LoginFlow.tsx` (new) | Written, not opened in a browser. Page types `searchParams` by hand because `.next/types` does not know `/login` until the next `next dev` / build. |
| `web/components/profile/AuthKit.tsx` (new) | Done: hero, fields, password show/hide, aria-live note. |
| `web/components/profile/AuthGate.tsx` | Done (see gates above). |
| `web/components/profile/SettingsScreen.tsx` | Done (Notifications and "Are you a festival?" removed, festival link, log out). |
| `web/components/profile/ProfileScreen.tsx` | Done: gate, no data shown until the profile loads, whole avatar is the button, no selfie; delete account logs out (demo: just logs out). |
| `web/components/profile/NotificationsScreen.tsx` | One line: `<AuthGate signedOut="login" />`. |
| `web/components/profile/AvatarInputs.tsx`, `AvatarButton.tsx` (new), `web/components/upload/CreditRow.tsx` | Done: single photo input, whole bubble is the button, "Take a selfie" removed; CreditRow's chip now says "Add a photo". |
| `web/components/org/LoginForm.tsx` | Deleted; replaced by `/login` (`LoginFlow.tsx`). |
| `web/app/org/login/page.tsx` | Done: redirect to `/login?next=/org` (keeps `error`). |
| `web/components/org/gate.tsx`, `FestivalSideNotice.tsx`, `LogOutButton.tsx` | Done. |
| `web/app/auth/callback/route.ts` | Done: default next `/`, failures to `/login?error=`. |
| `web/tests/auth.test.ts` (new) | Done: 32 tests (validation, error mapping, routing, open-redirect cases, account rules, demo profile, log-out clearing). |
| `spec/05-screens.md`, `spec/07-capture-and-upload.md`, `spec/03-data-model.md`, `spec/04-api.md`, `spec/01-overview.md`, `spec/02-architecture.md` | Not started. |
| `docs/plans/2026-12-12-app-mvp.md` (Global Constraint 8) | Not started. |
| `web/README.md` (auth settings, demo mode) | Not started. |
| `web/components/landing/LandingHeader.tsx` | No change needed: the landing page's `AuthGate` loads the profile without side effects, so the bell and avatar work on a fresh visit. |

## Remaining steps, in order

1. Pull, `npm ci`, `npm run dev` with no env (demo mode). Walk the demo test below and fix what breaks (nothing has been clicked yet).
2. Check the hero layout on a small phone (iPhone SE height) and with the keyboard open: the sign-up form should scroll, not jump.
3. Check view transitions on the new screens (`/welcome` <-> `/login` links use the default fade; log out is a full page load on purpose).
4. Update `spec/05-screens.md`: `/welcome` row (sign up, Who are you?, photo step without selfie), new `/login` row, `/org/login` row (redirect), `/me` settings (no Notifications, no "Are you a festival?", festival link, log out). Mark "changed 12 Dec at Razvan's request" like the artist-picker additions.
5. Update `spec/07-capture-and-upload.md` ("signed in anonymously on first visit" -> account required) and `spec/01-overview.md` / `spec/02-architecture.md` auth columns.
6. Update `spec/04-api.md`: auth level "attendee" becomes "signed-in account (not anonymous)"; add `POST /api/me/festival-account`.
7. Update `spec/03-data-model.md`: trigger copies `display_name`; kind guard (0006); "Signing up through /org/login sets kind festival" is replaced by the "Who are you?" choice.
8. Update Global Constraint 8 in `docs/plans/2026-12-12-app-mvp.md` (point to this file).
9. Update `web/README.md`: migrations up to `0006`; auth settings (below); demo mode now starts with sign up; sign in at `/login` (seeded organizer: "Forgot your password? Email me a link", or give the seed a password).
10. With a Supabase project: apply `0006`, configure Auth (below), and test both "Confirm email" settings end to end: sign up, confirm in the same and in another browser, log in, wrong password, existing email, email link + new password, fan and festival paths, `/org` as a fan, log out and Back.

## Check results (end of session, in `web/`)

- `npx tsc --noEmit`: pass (exit 0).
- `npx eslint`: pass (exit 0).
- `npx vitest run`: 16 files, 273 tests, all pass.
- `next build` was not run (not allowed in this session).

## Cannot be verified without a Supabase project

Everything that talks to Supabase Auth: the shape of `signUp` answers in both confirmation modes, the error codes actually returned, the anonymous-to-account upgrade (`updateUser` email then password, PKCE email-change links through `/auth/callback`), `resend`, `signInWithOtp` with `shouldCreateUser: false`, the 0006 migration (both triggers), `POST /api/me/festival-account` against the guard, and the 401 `account_required` answers.

## When the Supabase project is created

- Run migrations `0001` to `0006` in order.
- Auth > Providers > Email: enabled. Decide "Confirm email" (both work). Keep "Secure email change" as you like (only matters for the anonymous upgrade).
- Anonymous sign-ins: off (the app no longer uses them).
- URL configuration: Site URL = the deployed origin; Redirect URLs: `http://localhost:3000/auth/callback**`, the phone dev origin if used, and `<deployed origin>/auth/callback**`.
- Email: Supabase's built-in mailer only sends to the project's team members (others get `email_address_not_authorized`, shown as "We can't send email to that address right now"). Set up custom SMTP before real users sign up, and raise the email rate limits.
- Optional: minimum password length 8 in Auth settings to match the app; leaked-password protection is handled (shown as "That password has shown up in a data leak").
- Seed organizer: created without a password; log in with "Forgot your password? Email me a link".

## How to test in demo mode

`cd web && npm run dev` with no `.env.local` (or `npm run start:phone` to serve a production build to a phone over HTTPS, see `web/README.md`). Then:

1. Open `/`: you should land on `/welcome` (sign up). Try empty fields, a bad email, a 7-character password; then sign up. Any password of 8+ characters works and is not stored.
2. "Who are you?": "I run a festival" shows the "needs the live app" screen; "Continue as a fan" goes to the photo step; Continue or Skip lands on `/`.
3. Avatar (top right) > `/me`: the whole photo circle is a button (photo upload itself needs Supabase). Gear > Settings: no Notifications, no "Are you a festival?", ACCOUNT > Log out.
4. Log out: you land on `/login`; Back must not show the old profile; `localStorage["crowdcut-demo-me"]` is gone.
5. Log in with the same email: the profile starts fresh (log out removed it). "Forgot your password?" explains that the demo has no email.
6. `/org` in demo mode still shows "needs a database".

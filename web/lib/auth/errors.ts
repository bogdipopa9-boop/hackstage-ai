// Supabase Auth errors -> plain words (added on 12 Dec 2026 at Razvan's request: fan accounts).
// Raw server messages are never shown: they can be technical, and some echo what was typed.

export type AuthProblem =
  | "invalid_credentials"
  | "email_taken"
  | "email_not_confirmed"
  | "rate_limited"
  | "offline"
  | "server"
  | "weak_password"
  | "leaked_password"
  | "same_password"
  | "invalid_email"
  | "email_not_allowed"
  | "signups_disabled"
  | "link_expired"
  | "session_missing"
  | "unknown";

/** The fields of supabase-js `AuthError` we read (and `navigator.onLine`). */
export type AuthErrorLike = {
  name?: string;
  code?: string;
  status?: number;
  message?: string;
  reasons?: readonly string[];
};

const BY_CODE: Record<string, AuthProblem> = {
  invalid_credentials: "invalid_credentials",
  user_not_found: "invalid_credentials",
  user_already_exists: "email_taken",
  email_exists: "email_taken",
  identity_already_exists: "email_taken",
  email_conflict_identity_not_deletable: "email_taken",
  email_not_confirmed: "email_not_confirmed",
  over_request_rate_limit: "rate_limited",
  over_email_send_rate_limit: "rate_limited",
  same_password: "same_password",
  email_address_invalid: "invalid_email",
  email_address_not_authorized: "email_not_allowed",
  signup_disabled: "signups_disabled",
  email_provider_disabled: "signups_disabled",
  otp_expired: "link_expired",
  otp_disabled: "invalid_credentials",
  flow_state_expired: "link_expired",
  flow_state_not_found: "link_expired",
  bad_code_verifier: "link_expired",
  session_not_found: "session_missing",
  session_expired: "session_missing",
  refresh_token_not_found: "session_missing",
  refresh_token_already_used: "session_missing",
  request_timeout: "server",
  unexpected_failure: "server",
};

/** Classifies an auth error by its code (then status / class name; old servers send no code). */
export function authProblem(err: AuthErrorLike | null | undefined, online = true): AuthProblem {
  if (!online) return "offline";
  if (!err) return "unknown";
  if (err.code === "weak_password" || err.name === "AuthWeakPasswordError") {
    return err.reasons?.includes("pwned") ? "leaked_password" : "weak_password";
  }
  const byCode = err.code ? BY_CODE[err.code] : undefined;
  if (byCode) return byCode;
  if (err.name === "AuthSessionMissingError") return "session_missing";
  if (err.name === "AuthPKCECodeVerifierMissingError") return "link_expired";
  if (err.status === 429) return "rate_limited";
  // supabase-js throws AuthRetryableFetchError with status 0 when fetch itself failed (no network).
  if (err.name === "AuthRetryableFetchError") return err.status ? "server" : "offline";
  if (typeof err.status === "number" && err.status >= 500) return "server";
  // Servers older than error codes: match the two messages we must tell apart.
  const msg = err.message?.toLowerCase() ?? "";
  if (msg.includes("invalid login credentials")) return "invalid_credentials";
  if (msg.includes("already registered")) return "email_taken";
  if (msg.includes("email not confirmed")) return "email_not_confirmed";
  return "unknown";
}

export type AuthAction = "signup" | "login" | "link" | "password" | "confirm";

const FALLBACK: Record<AuthAction, string> = {
  signup: "Couldn't create your account. Try again.",
  login: "Couldn't log you in. Try again.",
  link: "Couldn't send the email. Try again.",
  password: "Couldn't save your password. Try again.",
  confirm: "Couldn't check that yet. Try again.",
};

/** One sentence for the person, by problem and by what they were doing. */
export function authMessage(problem: AuthProblem, action: AuthAction): string {
  switch (problem) {
    case "invalid_credentials":
      // One message for an unknown email and a wrong password: never hint which one it was.
      return "Wrong email or password.";
    case "email_taken":
      return "There's already an account with this email.";
    case "email_not_confirmed":
      return action === "confirm"
        ? "Not confirmed yet. Open the link in the email we sent, then try again."
        : "Confirm your email first: open the link we sent you.";
    case "rate_limited":
      return "Too many tries in a row. Wait a minute and try again.";
    case "offline":
      return "You're offline. Connect to the internet and try again.";
    case "server":
      return "Something went wrong on our side. Try again in a moment.";
    case "weak_password":
      return "Pick a stronger password: a longer one works best.";
    case "leaked_password":
      return "That password has shown up in a data leak. Pick a different one.";
    case "same_password":
      return "That's already your password.";
    case "invalid_email":
      return "That email address doesn't work. Check it for typos.";
    case "email_not_allowed":
      return "We can't send email to that address right now. Try another one.";
    case "signups_disabled":
      return "New accounts are paused right now. Try again later.";
    case "link_expired":
      return "That link expired or was already used. Ask for a new one.";
    case "session_missing":
      return "You were logged out. Log in again.";
    default:
      return FALLBACK[action];
  }
}

/** The error a password field should show (vs. the form-level message). */
export function isPasswordProblem(problem: AuthProblem): boolean {
  return problem === "weak_password" || problem === "leaked_password" || problem === "same_password";
}

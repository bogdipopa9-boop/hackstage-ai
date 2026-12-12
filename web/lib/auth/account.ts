// Small pure rules around Supabase accounts (added on 12 Dec 2026 at Razvan's request: fan accounts).

type UserLike = {
  email?: string | null;
  is_anonymous?: boolean | null;
  identities?: readonly unknown[] | null;
};

/** A browser session counts as "signed in" only for a real account; old anonymous sessions do not. */
export function isAccount(user: UserLike | null | undefined): boolean {
  return Boolean(user && !user.is_anonymous);
}

export type SignUpOutcome = "signed_in" | "confirm_email" | "email_taken";

/**
 * What `auth.signUp()` returned:
 * - a session: "Confirm email" is off in the project, the account is ready;
 * - a user with no identities: the email already has a confirmed account (Supabase hides this behind a
 *   fake user when confirmation is on, instead of an error);
 * - otherwise a confirmation email was sent.
 */
export function signUpOutcome(data: { user: UserLike | null; session: unknown }): SignUpOutcome {
  if (data.session) return "signed_in";
  const ids = data.user?.identities;
  if (data.user && Array.isArray(ids) && ids.length === 0) return "email_taken";
  return "confirm_email";
}

/**
 * After `auth.updateUser({ email })` on an anonymous user: with "Confirm email" off the address is linked
 * at once (the user stops being anonymous); otherwise it waits in `new_email` until the link is opened.
 */
export function upgradeOutcome(user: UserLike | null, email: string): "linked" | "confirm_email" {
  if (user && !user.is_anonymous && user.email?.toLowerCase() === email.toLowerCase()) return "linked";
  return "confirm_email";
}

/**
 * Who may turn into a festival account: the same rule as the 0004 sign-up trigger (a real, non-anonymous
 * user with an email). The database enforces it again (0006 guard trigger); this only gives a clean 403.
 */
export function canBecomeFestival(user: UserLike | null | undefined): boolean {
  return Boolean(user && !user.is_anonymous && user.email);
}

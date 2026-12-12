import { z } from "zod";
import { DISPLAY_NAME_MAX, DISPLAY_NAME_MIN } from "@/lib/limits";

// Sign up / log in (added on 12 Dec 2026 at Razvan's request: fans get real accounts).
// These run in the browser before anything is sent to Supabase Auth. The password is only length-checked
// here and is never stored, logged or put in a URL: it goes straight into the supabase-js call.

export const PASSWORD_MIN = 8;
/** Supabase Auth (bcrypt) reads at most 72 bytes; longer passwords are refused, so check bytes, not characters. */
export const PASSWORD_MAX = 72;

const utf8Bytes = (s: string) => new TextEncoder().encode(s).length;

/** Same rules as `display_name` in PUT /api/me (1–40 characters after trimming). */
export const accountNameSchema = z
  .string()
  .trim()
  .min(DISPLAY_NAME_MIN, { error: "Add your name." })
  .max(DISPLAY_NAME_MAX, { error: `Keep your name under ${DISPLAY_NAME_MAX + 1} characters.` });

export const accountEmailSchema = z
  .string()
  .trim()
  .min(1, { error: "Add your email." })
  .toLowerCase()
  .pipe(z.email({ error: "That doesn't look like an email address. Check it for typos." }));

/** Length only, no other composition rules. Never trimmed: spaces are part of the password. */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, { error: `Use at least ${PASSWORD_MIN} characters.` })
  .refine((p) => utf8Bytes(p) <= PASSWORD_MAX, { error: `Use at most ${PASSWORD_MAX} characters.` });

export const signUpSchema = z.object({ name: accountNameSchema, email: accountEmailSchema, password: passwordSchema });
export type SignUpInput = z.infer<typeof signUpSchema>;

/** Log in only checks that something was typed: a stricter rule here would hint at what the password is. */
export const logInSchema = z.object({
  email: accountEmailSchema,
  password: z.string().min(1, { error: "Add your password." }),
});
export type LogInInput = z.infer<typeof logInSchema>;

export const emailLinkSchema = z.object({ email: accountEmailSchema });
export const newPasswordSchema = z.object({ password: passwordSchema });

export type AuthField = "name" | "email" | "password";
export type FieldErrors = Partial<Record<AuthField, string>>;

/** First message per field, for inline errors under each input. Never echoes the value itself. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if ((key === "name" || key === "email" || key === "password") && !out[key]) out[key] = issue.message;
  }
  return out;
}

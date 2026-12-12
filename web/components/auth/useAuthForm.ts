"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  authErrorMessage,
  submitAuth,
  validateAuthForm,
  type AuthField,
  type AuthMode,
  type AuthSide,
  type AuthValues,
} from "@/lib/client/auth";

export type AuthFormError = { field: AuthField | null; message: string; offerSignIn: boolean };

/**
 * State for the email + password form (the one sign-in screen at `/`, fans and festivals): Sign in / Create account
 * modes, one error at a time, and `onDone` once signed in (the role step or a redirect; the button
 * stays busy while navigating).
 */
export function useAuthForm(side: AuthSide, onDone: () => void | Promise<void>, initialMode: AuthMode = "sign_up") {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [values, setValues] = useState<AuthValues>({ name: "", email: "", password: "" });
  const [error, setError] = useState<AuthFormError | null>(null);
  const [busy, setBusy] = useState(false);

  const field = (name: AuthField) => ({
    value: values[name],
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const value = e.currentTarget.value;
      setValues((v) => ({ ...v, [name]: value }));
      if (error?.field === name) setError(null);
    },
    "aria-invalid": error?.field === name ? true : undefined,
  });

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const invalid = validateAuthForm(mode, side, values);
    if (invalid) {
      setError({ ...invalid, offerSignIn: false });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await submitAuth(mode, side, values);
    } catch (err) {
      setError({ field: null, ...authErrorMessage(err, mode) });
      setBusy(false);
      return;
    }
    try {
      await onDone();
    } catch (err) {
      setError({ field: null, ...authErrorMessage(err, mode) });
      setBusy(false);
    }
  };

  return { mode, error, busy, field, switchMode, submit };
}

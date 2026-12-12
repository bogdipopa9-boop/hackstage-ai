import { createHmac, timingSafeEqual } from "node:crypto";
import { videoEngineSecret, videoEngineUrl } from "@/lib/env";

/** Used ONLY in mock mode (VIDEO_ENGINE_URL unset) when VIDEO_ENGINE_SECRET is also unset. */
export const DEV_SECRET = "crowdcut-dev-mock-secret";

/**
 * Secret for signing/verifying. Explicit secret wins; the dev secret is allowed only in mock mode.
 * With a real engine URL and no secret this throws (never sign with the dev secret).
 */
export function resolveSecret(): string {
  const secret = videoEngineSecret();
  if (secret) return secret;
  if (!videoEngineUrl()) return DEV_SECRET;
  throw new Error("VIDEO_ENGINE_SECRET is not set but VIDEO_ENGINE_URL is");
}

/** `sha256=<hex>` HMAC-SHA256 of the raw body. */
export function sign(rawBody: string, secret: string = resolveSecret()): string {
  return "sha256=" + createHmac("sha256", secret).update(rawBody).digest("hex");
}

/** Constant-time check of an X-Signature header against the raw body. */
export function verify(rawBody: string, header: string | null | undefined, secret: string = resolveSecret()): boolean {
  if (!header) return false;
  const expected = Buffer.from(sign(rawBody, secret));
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

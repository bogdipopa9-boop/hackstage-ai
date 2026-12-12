/**
 * Base for absolute redirects. Behind a reverse proxy the request URL can carry the container's
 * bind address (http://0.0.0.0:3000), so prefer the configured APP_URL; fall back to the request
 * origin when it is unset (local dev).
 */
export function redirectOrigin(requestUrl: string, configuredAppUrl: string | undefined): string {
  if (configuredAppUrl) {
    try {
      return new URL(configuredAppUrl).origin;
    } catch {
      // malformed APP_URL: fall through
    }
  }
  return new URL(requestUrl).origin;
}

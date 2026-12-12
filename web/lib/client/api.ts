// Small JSON fetch wrapper for the app's own API (spec 04 error bodies).

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/**
 * Text for a failed request: the server's own message when demo mode refused a write (409
 * `demo_mode`, see lib/api/http.ts assertNotDemo), otherwise the screen's usual `fallback`.
 */
export function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiClientError && err.code === "demo_mode" ? err.message : fallback;
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? "GET",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const body = (json ?? {}) as { error?: string; message?: string };
    throw new ApiClientError(res.status, body.error ?? "error", body.message ?? `Request failed (${res.status})`);
  }
  return json as T;
}

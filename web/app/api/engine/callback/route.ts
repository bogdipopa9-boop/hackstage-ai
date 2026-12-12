import { ApiError, handle, ok } from "@/lib/api/http";
import { httpCallbackAllowed, processCallback } from "@/lib/engine/callback";

// Downloads the finished video into Storage, so give it room.
export const maxDuration = 60;

/** Engine -> app. The only auth is the HMAC signature over the raw body. */
export async function POST(req: Request) {
  return handle(async () => {
    // Mock mode (no VIDEO_ENGINE_URL): the dev secret is public, so never accept HTTP callbacks.
    if (!httpCallbackAllowed()) throw new ApiError(401, "unauthorized", "Engine callbacks are disabled");
    const raw = await req.text();
    const result = await processCallback(raw, req.headers.get("x-signature"));
    return ok({ ok: true, result });
  });
}

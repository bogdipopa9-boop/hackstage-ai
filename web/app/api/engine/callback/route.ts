import { handle, ok } from "@/lib/api/http";
import { processCallback } from "@/lib/engine/callback";

// Downloads the finished video into Storage, so give it room.
export const maxDuration = 60;

/** Engine -> app. The only auth is the HMAC signature over the raw body. */
export async function POST(req: Request) {
  return handle(async () => {
    const raw = await req.text();
    const result = await processCallback(raw, req.headers.get("x-signature"));
    return ok({ ok: true, result });
  });
}

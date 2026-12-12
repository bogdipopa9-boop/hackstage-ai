import { connection } from "next/server";
import { handle, ok } from "@/lib/api/http";
import { requireFestivalAccount } from "@/lib/api/auth";
import { listOwnFestivals } from "@/lib/data/festivals";

export async function GET() {
  // Always dynamic (outside handle() so the prerender probe is not logged as an error).
  await connection();
  return handle(async () => {
    const { userId } = await requireFestivalAccount();
    return ok(await listOwnFestivals(userId));
  });
}

import { connection } from "next/server";
import { handle, ok } from "@/lib/api/http";
import { requireUser } from "@/lib/api/auth";
import { listMySubmissions } from "@/lib/data/me";

export async function GET() {
  // Always dynamic (outside handle() so the prerender probe is not logged as an error).
  await connection();
  return handle(async () => {
    const { userId } = await requireUser();
    return ok(await listMySubmissions(userId));
  });
}

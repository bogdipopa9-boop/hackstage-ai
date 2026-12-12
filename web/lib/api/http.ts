import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { isDemoMode } from "@/lib/demo/festivals";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const DEMO_MODE_MESSAGE = "Demo mode: changes aren't saved. Connect Supabase to save.";

/** Call first in every write route the organizer UI uses: demo mode (no Supabase) saves nothing (409 demo_mode). */
export function assertNotDemo(): void {
  if (isDemoMode()) throw new ApiError(409, "demo_mode", DEMO_MODE_MESSAGE);
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function errorResponse(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json({ error: "validation", details: err.issues }, { status: 400 });
  }
  console.error(err);
  return NextResponse.json({ error: "internal", message: "Something went wrong" }, { status: 500 });
}

/** Wraps a route handler body; converts thrown errors to spec 04 error bodies. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    return errorResponse(err);
  }
}

/** Parses the JSON body with zod; throws ZodError (-> 400 validation). */
export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    json = undefined;
  }
  return schema.parse(json);
}

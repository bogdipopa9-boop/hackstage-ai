import { ApiError } from "@/lib/api/http";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicUrl } from "@/lib/storage";
import type { Festival, ThemeStatus } from "@/lib/types/db";
import { extractSite } from "./extract";
import { generateAccent } from "./generate";
import { DEFAULT_ACCENT, ThemeSchema, type ColorSource, type Theme } from "./schema";

/**
 * Festival branding from the website (12 Dec 2026): the logo and ONE brand colour, nothing else.
 * Colour: deterministic signals first (lib/theme/brand-color.ts), the LLM only when they find
 * nothing, CrowdCut's default accent last (site read, no colour found). When the site could not be
 * read at all and the LLM gave nothing either, the run ends `failed` and the previous theme stays.
 * The scraped logo is stored in theme.logoUrl; an uploaded logo still wins when the page renders
 * (lib/theme/v2.ts festivalLogo).
 */
export async function runThemeGeneration(
  festivalId: string,
  hint?: string,
): Promise<{ theme_status: ThemeStatus; theme: Theme | null }> {
  const db = createAdminClient();
  const { data } = await db.from("festivals").select("*").eq("id", festivalId).maybeSingle();
  const festival = data as Festival | null;
  if (!festival) throw new ApiError(404, "not_found", "Festival not found");
  const previous = ThemeSchema.safeParse(festival.theme);
  const previousTheme = previous.success ? previous.data : null;

  const gen = await db.from("festivals").update({ theme_status: "generating" }).eq("id", festivalId);
  if (gen.error) throw new Error(`theme_status write failed: ${gen.error.message}`);
  try {
    const uploadedLogo = festival.logo_path ? publicUrl("covers", festival.logo_path) : undefined;
    const coverUrl = festival.cover_path ? publicUrl("covers", festival.cover_path) : undefined;
    const signals = await extractSite(festival.website_url);

    let primary = signals.color?.hex;
    let colorSource: ColorSource | undefined = signals.color?.from;
    if (!primary) {
      const llm = await generateAccent({
        signals,
        festival: { name: festival.name },
        logoUrl: uploadedLogo ?? signals.logoUrl,
        coverUrl,
        hint,
      });
      if (llm) {
        primary = llm;
        colorSource = "llm";
      }
    }
    if (!primary && !signals.ok) {
      // The site could not be read and the LLM had nothing to go on: keep the previous theme and let
      // the setup screen's failed branch ask the organizer for a colour and a logo.
      const failed = await db
        .from("festivals")
        .update({ theme_source: signals, theme_status: "failed" })
        .eq("id", festivalId);
      if (failed.error) throw new Error(`theme_status write failed: ${failed.error.message}`);
      return { theme_status: "failed", theme: previousTheme };
    }
    const theme: Theme = {
      version: 3,
      colors: { primary: primary ?? DEFAULT_ACCENT },
      colorSource: colorSource ?? "default",
      ...(signals.logoUrl ? { logoUrl: signals.logoUrl } : {}),
    };

    const saved = await db
      .from("festivals")
      .update({ theme, theme_source: signals, theme_status: "ready" })
      .eq("id", festivalId);
    if (saved.error) throw new Error(`theme save failed: ${saved.error.message}`);
    return { theme_status: "ready", theme };
  } catch (err) {
    console.error("theme generation failed", err);
    const failed = await db.from("festivals").update({ theme_status: "failed" }).eq("id", festivalId);
    if (failed.error) console.error("failed to mark theme_status=failed", failed.error);
    return { theme_status: "failed", theme: previousTheme };
  }
}

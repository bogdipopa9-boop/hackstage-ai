import { createAdminClient } from "@/lib/supabase/admin";
import { publicUrl } from "@/lib/storage";
import type { Festival, ThemeStatus } from "@/lib/types/db";
import { extractSite } from "./extract";
import { generateTheme } from "./generate";
import { resolveFont } from "./fonts";
import { fixContrast } from "./contrast";
import { ThemeSchema, type Theme } from "./schema";

export async function runThemeGeneration(
  festivalId: string,
  hint?: string,
): Promise<{ theme_status: ThemeStatus; theme: Theme | null }> {
  const db = createAdminClient();
  const { data } = await db.from("festivals").select("*").eq("id", festivalId).maybeSingle();
  const festival = data as Festival | null;
  if (!festival) throw new Error("Festival not found");
  const previous = ThemeSchema.safeParse(festival.theme);
  const previousTheme = previous.success ? previous.data : null;

  await db.from("festivals").update({ theme_status: "generating" }).eq("id", festivalId);
  try {
    const coverUrl = festival.cover_path ? publicUrl("covers", festival.cover_path) : undefined;
    const logoUrl = festival.logo_path ? publicUrl("covers", festival.logo_path) : undefined;
    const signals = await extractSite(festival.website_url);
    let theme = await generateTheme({ signals, festival: { name: festival.name }, coverUrl, logoUrl, hint });

    const [heading, body] = await Promise.all([
      resolveFont(theme.fonts.heading.family, theme.fonts.heading.weight),
      resolveFont(theme.fonts.body.family, theme.fonts.body.weight),
    ]);
    theme = {
      ...theme,
      fonts: {
        heading: { ...theme.fonts.heading, family: heading },
        body: { ...theme.fonts.body, family: body },
      },
      logoUrl: theme.logoUrl ?? signals.logoUrl ?? logoUrl,
      heroImageUrl: theme.heroImageUrl ?? signals.ogImage ?? coverUrl,
      source: signals.ok ? "website" : "uploads",
    };
    theme = fixContrast(theme);

    await db
      .from("festivals")
      .update({ theme, theme_source: signals, theme_status: "ready" })
      .eq("id", festivalId);
    return { theme_status: "ready", theme };
  } catch (err) {
    console.error("theme generation failed", err);
    await db.from("festivals").update({ theme_status: "failed" }).eq("id", festivalId);
    return { theme_status: "failed", theme: previousTheme };
  }
}

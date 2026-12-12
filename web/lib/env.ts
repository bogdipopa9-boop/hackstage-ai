// Lazy env getters: never read env at module top level.
const opt = (name: string): string | undefined => {
  const v = process.env[name];
  return v && v.length > 0 ? v : undefined;
};

const req = (name: string): string => {
  const v = opt(name);
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
};

// NEXT_PUBLIC_* must be read with a literal `process.env.NAME` so Next.js inlines them into the browser bundle.
const pub = (name: string, v: string | undefined): string => {
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
};
export const supabaseUrl = () => pub("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
export const supabaseAnonKey = () =>
  pub("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
export const supabaseServiceRoleKey = () => req("SUPABASE_SERVICE_ROLE_KEY");
export const anthropicApiKey = () => req("ANTHROPIC_API_KEY");
export const anthropicModel = () => opt("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5";
export const firecrawlApiKey = () => req("FIRECRAWL_API_KEY");
export const themeExtractor = (): "firecrawl" | "browserless" =>
  opt("THEME_EXTRACTOR") === "browserless" ? "browserless" : "firecrawl";
export const browserlessToken = () => opt("BROWSERLESS_TOKEN");
/** Undefined means: use the in-app mock engine. */
export const videoEngineUrl = () => opt("VIDEO_ENGINE_URL");
export const videoEngineSecret = () => opt("VIDEO_ENGINE_SECRET");
/** APP_URL only when explicitly set (no localhost default). */
export const configuredAppUrl = () => opt("APP_URL");
export const appUrl = () => opt("APP_URL") ?? "http://localhost:3000";

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

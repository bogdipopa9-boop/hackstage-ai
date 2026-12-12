import Anthropic from "@anthropic-ai/sdk";
import { anthropicApiKey, anthropicModel } from "@/lib/env";
import { parseCssColor } from "./brand-color";
import type { SiteSignals } from "./extract";

// LLM fallback for the brand colour (12 Dec 2026). lib/theme/run.ts calls it only when the website
// gave no colour deterministically (lib/theme/brand-color.ts). It asks for ONE hex colour, nothing else.

const TOOL_NAME = "set_brand_color";

export type AccentArgs = {
  signals: SiteSignals;
  festival: { name: string };
  /** Uploaded logo (or the scraped one): its main colour is usually the brand colour. */
  logoUrl?: string;
  coverUrl?: string;
  hint?: string;
  /** Injected in tests. */
  client?: Pick<Anthropic, "messages">;
};

const INTENT = `Pick this festival's ONE brand colour, the colour fans would recognise it by (from the logo, the website's buttons and highlights). Not black, not white, not grey.
Call the ${TOOL_NAME} tool exactly once with color as #RRGGBB hex.`;

type Block = Anthropic.ContentBlockParam;

/**
 * True for an SVG image URL (by extension, also inside an image proxy's ?url=): the API only takes
 * raster images (JPEG, PNG, GIF, WebP), and one bad image fails the whole call.
 */
export function isSvgUrl(url: string): boolean {
  let s = url;
  try {
    s = decodeURIComponent(url);
  } catch {
    // keep the raw URL
  }
  return /\.svg(?:$|[?#&])/i.test(s) || /^data:image\/svg/i.test(s);
}

/** The images the model can look at: the screenshot, then the logo (unless SVG), else the cover. */
function images(a: AccentArgs): { screenshot?: string; logo?: string; cover?: string } {
  const usable = (u: string | undefined) => (u && !isSvgUrl(u) ? u : undefined);
  const logo = usable(a.logoUrl);
  return { screenshot: usable(a.signals.screenshotUrl), logo, cover: logo ? undefined : usable(a.coverUrl) };
}

function buildContent(a: AccentArgs): Block[] {
  const content: Block[] = [];
  const img = (url: string, label: string) => {
    content.push({ type: "text", text: label });
    content.push({ type: "image", source: { type: "url", url } });
  };
  const lines = [INTENT, `Festival name: ${a.festival.name}`, `Website: ${a.signals.url}`];
  const { screenshot, logo, cover } = images(a);
  if (screenshot) img(screenshot, "Website screenshot:");
  if (logo) img(logo, "Festival logo:");
  else if (cover) img(cover, "Festival cover photo:");
  if (a.signals.title) lines.push(`Title: ${a.signals.title}`);
  if (a.hint) lines.push(`Direction from the organizer: ${a.hint}`);
  content.push({ type: "text", text: lines.join("\n") });
  return content;
}

/**
 * One #RRGGBB from the LLM, or null (no usable image to look at, no API key, a bad answer, an image
 * that failed to load, a timeout). Never throws.
 */
export async function generateAccent(args: AccentArgs): Promise<string | null> {
  const { screenshot, logo, cover } = images(args);
  if (!screenshot && !logo && !cover) return null;
  try {
    // Must fit the route's 60 s maxDuration together with the scrape: fail fast, no retries.
    const client = args.client ?? new Anthropic({ apiKey: anthropicApiKey(), timeout: 20_000, maxRetries: 0 });
    const res = await client.messages.create({
      model: anthropicModel(),
      max_tokens: 200,
      tools: [
        {
          name: TOOL_NAME,
          description: "Return the festival's brand colour.",
          input_schema: {
            type: "object",
            properties: { color: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" } },
            required: ["color"],
          },
        },
      ],
      tool_choice: { type: "tool", name: TOOL_NAME },
      messages: [{ role: "user", content: buildContent(args) }],
    });
    const block = res.content.find((b) => b.type === "tool_use");
    const color = block && block.type === "tool_use" ? (block.input as { color?: unknown }).color : undefined;
    return typeof color === "string" ? parseCssColor(color) : null;
  } catch (err) {
    console.error("brand colour fallback failed", err);
    return null;
  }
}

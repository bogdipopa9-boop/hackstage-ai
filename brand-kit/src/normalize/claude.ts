import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { BrandKitCore, type RawSignals } from "../types.js";

export const DEFAULT_MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";

const SYSTEM = `You turn a festival website's raw style data into a clean brand kit.
You get: screenshots of the site, the raw computed styles a headless browser read, and a rules-based draft kit.
Trust the raw computed styles for exact values (hex codes, font families, radius, padding): they come from the real CSS.
Use the screenshots to judge what actually matters visually: which color is the brand color, whether a cookie banner or popup
polluted the data, the overall vibe, and anything the CSS misses (gradients, imagery mood).
Correct the draft where it is wrong; keep it where it is right. Never invent a hex code that is not supported by the data or clearly visible.
For each font, keep the site's family name in "family" and give the same family in "googleFont" if it is on Google Fonts, otherwise the closest Google Font.
Write "vibe" as 3-5 plain words, and "tagline" in the festival's voice (max 60 chars). Say in "notes" what you changed and why, in one or two sentences.`;

/**
 * Normalizer (AI): Claude reads screenshots + raw signals + the heuristic
 * draft and returns a validated BrandKitCore.
 */
export async function claudeKit(raw: RawSignals, draft: BrandKitCore): Promise<BrandKitCore> {
  const client = new Anthropic();
  const images: Anthropic.Beta.BetaImageBlockParam[] = [];
  const paths = [raw.screenshots.desktop, raw.screenshots.mobile, raw.uploads?.logo].filter(
    (p, i, a): p is string => !!p && a.indexOf(p) === i,
  );
  for (const p of paths) {
    const mt = mediaType(p);
    if (!mt) continue;
    images.push({ type: "image", source: { type: "base64", media_type: mt, data: (await readFile(p)).toString("base64") } });
  }

  const response = await client.beta.messages.parse({
    model: DEFAULT_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: zodOutputFormat(BrandKitCore) },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          ...images,
          {
            type: "text",
            text:
              `Source: ${raw.method === "uploads" ? "uploaded logo/banner only (no website)" : raw.finalUrl}\n\n` +
              `<raw_signals>\n${JSON.stringify(trimRaw(raw), null, 1)}\n</raw_signals>\n\n` +
              `<draft_kit>\n${JSON.stringify(draft, null, 1)}\n</draft_kit>`,
          },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal") throw new Error("Claude declined the request");
  if (!response.parsed_output) throw new Error(`Claude returned no parseable kit (stop_reason=${response.stop_reason})`);
  return response.parsed_output;
}

function mediaType(p: string): "image/png" | "image/jpeg" | "image/webp" | "image/gif" | null {
  const e = extname(p).toLowerCase();
  if (e === ".png") return "image/png";
  if (e === ".jpg" || e === ".jpeg") return "image/jpeg";
  if (e === ".webp") return "image/webp";
  if (e === ".gif") return "image/gif";
  return null; // svg etc. are not accepted as image input
}

/** Drop bulky fields the model doesn't need. */
function trimRaw(raw: RawSignals) {
  const { logo, screenshots, ...rest } = raw;
  return { ...rest, logo: logo ? { src: logo.src, alt: logo.alt, hasSvg: !!logo.svg } : undefined };
}

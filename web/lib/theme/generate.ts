import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { anthropicApiKey, anthropicModel } from "@/lib/env";
import { ThemeSchema, type Theme } from "./schema";
import type { SiteSignals } from "./extract";

export class NoInputError extends Error {
  constructor() {
    super("No usable website signals and no uploaded cover or logo");
    this.name = "NoInputError";
  }
}

const TOOL_NAME = "set_theme";

function inputSchema() {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(ThemeSchema) as Record<string, unknown>;
  void _ignored;
  return schema as Anthropic.Tool.InputSchema;
}

export type GenerateArgs = {
  signals: SiteSignals;
  festival: { name: string };
  coverUrl?: string;
  logoUrl?: string;
  hint?: string;
  /** Injected in tests. */
  client?: Pick<Anthropic, "messages">;
};

const INTENT = `Recreate this festival's visual identity as a mobile app theme. Use the exact brand colors, fonts and button shape from the signals when present; read padding, shadows and overall feel from the screenshot. With only a banner and logo, derive the palette from them and choose fonts that match their style.
Rules:
- Call the ${TOOL_NAME} tool exactly once. All colors are #RRGGBB hex.
- fonts.*.family MUST be a family available on Google Fonts. If the site uses a custom font, pick the closest Google Font.
- The app pages are black; colors.primary is the festival accent used for outlines, the + button and pills. It must be a bright, saturated color that is clearly legible on black.
- Set logoUrl to the site's logo URL when one is provided; set heroImageUrl to the og image, hero or uploaded cover when provided.
- vibe has 3 to 5 words. copy.tagline max 60 chars, copy.ctaLabel max 24 chars.
- version is 2. source is "website" when derived from the site signals, otherwise "uploads".`;

type Block = Anthropic.ContentBlockParam;

function buildContent(a: GenerateArgs): Block[] {
  const { signals, festival, coverUrl, logoUrl, hint } = a;
  const content: Block[] = [];
  const img = (url: string, label: string) => {
    content.push({ type: "text", text: label });
    content.push({ type: "image", source: { type: "url", url } });
  };
  const lines = [INTENT, `Festival name: ${festival.name}`];
  if (signals.ok) {
    if (signals.screenshotUrl) img(signals.screenshotUrl, "Website screenshot (desktop, above the fold):");
    lines.push(
      `Website: ${signals.url}`,
      `Branding JSON (Firecrawl): ${JSON.stringify(signals.branding ?? {})}`,
      `Fonts found in CSS: ${JSON.stringify(signals.fontsFromCss)}`,
    );
    if (signals.title) lines.push(`Title: ${signals.title}`);
    if (signals.description) lines.push(`Description: ${signals.description}`);
    if (signals.ogImage) lines.push(`og:image URL: ${signals.ogImage}`);
    if (signals.logoUrl) lines.push(`Logo URL: ${signals.logoUrl}`);
  } else {
    lines.push("The website could not be read; use only the uploaded images and the name.");
  }
  if (coverUrl) img(coverUrl, `Uploaded cover photo (URL ${coverUrl}):`);
  if (logoUrl) img(logoUrl, `Uploaded logo (URL ${logoUrl}):`);
  if (hint) lines.push(`Direction from the organizer: ${hint}`);
  content.push({ type: "text", text: lines.join("\n") });
  return content;
}

async function callOnce(
  client: Pick<Anthropic, "messages">,
  messages: Anthropic.MessageParam[],
): Promise<unknown> {
  const res = await client.messages.create({
    model: anthropicModel(),
    max_tokens: 2000,
    tools: [
      {
        name: TOOL_NAME,
        description: "Return the festival app theme.",
        input_schema: inputSchema(),
      },
    ],
    tool_choice: { type: "tool", name: TOOL_NAME },
    messages,
  });
  const block = res.content.find((b) => b.type === "tool_use");
  return block && block.type === "tool_use" ? { raw: block.input, id: block.id, content: res.content } : undefined;
}

export async function generateTheme(args: GenerateArgs): Promise<Theme> {
  const { signals, coverUrl, logoUrl } = args;
  if (!signals.ok && !coverUrl && !logoUrl) throw new NoInputError();
  // The whole pipeline must finish inside the route's 60 s maxDuration (a killed function leaves
  // theme_status = 'generating'), so fail fast instead of the SDK's 10 min timeout and 2 retries.
  const client = args.client ?? new Anthropic({ apiKey: anthropicApiKey(), timeout: 25_000, maxRetries: 0 });
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: buildContent(args) }];

  const first = (await callOnce(client, messages)) as
    | { raw: unknown; id: string; content: Anthropic.ContentBlock[] }
    | undefined;
  const parsed = ThemeSchema.safeParse(first?.raw);
  if (parsed.success) return parsed.data;

  const errors = first
    ? parsed.error!.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n")
    : "no tool call was returned";
  const retryMessages: Anthropic.MessageParam[] = first
    ? [
        ...messages,
        { role: "assistant", content: first.content as Anthropic.ContentBlockParam[] },
        {
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: first.id,
              is_error: true,
              content: `The theme failed validation. Fix these errors and call ${TOOL_NAME} again:\n${errors}`,
            },
          ],
        },
      ]
    : [
        ...messages,
        { role: "assistant", content: "I will call the tool now." },
        { role: "user", content: `You must call ${TOOL_NAME}. Errors: ${errors}` },
      ];
  const second = (await callOnce(client, retryMessages)) as { raw: unknown } | undefined;
  return ThemeSchema.parse(second?.raw);
}

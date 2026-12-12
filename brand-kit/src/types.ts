import * as z from "zod/v4";

/**
 * RawSignals: everything the extractor saw on the page, unopinionated.
 * Kept separate from BrandKit so a future mapper (or a better normalizer)
 * can always go back to the raw data.
 */
export type ColorStat = { hex: string; weight: number };

export type TextStyle = {
  selector: string;
  fontFamily: string;
  fontWeight: string;
  fontSize: string;
  textTransform: string;
  letterSpacing: string;
  color: string;
};

export type CtaCandidate = {
  text: string;
  tag: string;
  background: string;
  color: string;
  borderRadius: string;
  paddingX: string;
  paddingY: string;
  border: string;
  boxShadow: string;
  fontFamily: string;
  fontWeight: string;
  textTransform: string;
  letterSpacing: string;
  width: number;
  height: number;
  top: number;
  score: number;
};

export type RawSignals = {
  url: string;
  finalUrl: string;
  method: "playwright" | "firecrawl" | "uploads";
  ok: boolean;
  error?: string;
  extractedAt: string;
  title?: string;
  description?: string;
  themeColor?: string;
  ogImage?: string;
  favicon?: string;
  logo?: { src?: string; svg?: string; alt?: string };
  heroImages: string[];
  backgroundColors: ColorStat[]; // weighted by painted area
  textColors: ColorStat[]; // weighted by text length
  borderColors: ColorStat[];
  bodyBackground?: string;
  bodyColor?: string;
  textStyles: TextStyle[];
  fontUsage: { family: string; weight: number }[]; // by text length
  fontFaces: { family: string; weight?: string; style?: string; src?: string }[];
  fontFiles: string[];
  ctas: CtaCandidate[];
  cssVariables: Record<string, string>; // color-ish custom properties on :root
  screenshots: { desktop?: string; mobile?: string }; // file paths, filled by the pipeline
  /** Firecrawl's own branding object, when that path was used. */
  firecrawlBranding?: unknown;
  /** For the uploads path: dominant colors per uploaded image. */
  uploads?: { logo?: string; banner?: string; logoColors?: ColorStat[]; bannerColors?: ColorStat[] };
};

/** Hex color like #F1FF55. */
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const fontSpec = z.object({
  family: z.string().describe("Font family exactly as the site uses it, e.g. 'Poppins'"),
  weight: z.number().int(),
  transform: z.enum(["none", "uppercase", "lowercase", "capitalize"]),
  letterSpacing: z.string().describe("CSS length, e.g. '0px' or '0.05em'"),
  googleFont: z
    .string()
    .nullable()
    .describe("Same family if it is on Google Fonts, otherwise the closest Google Font"),
});

/**
 * BrandKit: the normalized output. Deliberately says nothing about how the
 * app will use it (full reskin, subtle tints, camera screen...). That's the
 * mapper's job, which is not part of this module.
 */
export const BrandKitCore = z.object({
  name: z.string(),
  colorScheme: z.enum(["dark", "light"]),
  colors: z.object({
    background: hex,
    surface: hex.describe("Cards/sheets, a step away from background"),
    text: hex,
    mutedText: hex,
    primary: hex.describe("Main CTA / brand color"),
    onPrimary: hex.describe("Text on primary"),
    accent: hex,
    palette: z.array(hex).describe("3-8 brand colors, most important first"),
  }),
  fonts: z.object({ heading: fontSpec, body: fontSpec }),
  button: z.object({
    radius: z.string().describe("CSS length; '999px' for pills, '0px' for square"),
    paddingX: z.string(),
    paddingY: z.string(),
    borderWidth: z.string(),
    shadow: z.string().describe("CSS box-shadow or 'none'"),
    style: z.enum(["filled", "outline", "ghost"]),
  }),
  cardRadius: z.string(),
  vibe: z.array(z.string()).describe("3-5 words describing the look"),
  tagline: z.string().describe("Short line in the festival's voice, max 60 chars"),
  confidence: z.object({
    colors: z.enum(["high", "medium", "low"]),
    fonts: z.enum(["high", "medium", "low"]),
    button: z.enum(["high", "medium", "low"]),
  }),
  notes: z.string().describe("Anything odd: cookie wall covered the page, fonts guessed, etc."),
});
export type BrandKitCore = z.infer<typeof BrandKitCore>;

export type BrandKit = BrandKitCore & {
  version: 1;
  source: {
    url?: string;
    extractor: RawSignals["method"];
    normalizer: "claude" | "heuristic";
    model?: string;
    createdAt: string;
  };
  assets: {
    logoUrl?: string;
    logoSvg?: string;
    faviconUrl?: string;
    ogImageUrl?: string;
    heroImages: string[];
    fontFiles: string[];
    screenshotDesktop?: string;
    screenshotMobile?: string;
  };
};

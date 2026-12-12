import { z } from "zod";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "expected #RRGGBB hex color");

export const ThemeSchema = z.object({
  version: z.literal(2),
  colors: z.object({
    background: hex,
    surface: hex,
    primary: hex,
    onPrimary: hex,
    accent: hex,
    text: hex,
    mutedText: hex,
  }),
  fonts: z.object({
    heading: z.object({
      family: z.string().min(1),
      weight: z.number().int().min(100).max(900),
      transform: z.enum(["none", "uppercase"]),
      letterSpacing: z.string(),
    }),
    body: z.object({
      family: z.string().min(1),
      weight: z.number().int().min(100).max(900),
    }),
  }),
  button: z.object({
    radius: z.string(),
    paddingX: z.string(),
    paddingY: z.string(),
    borderWidth: z.string(),
    shadow: z.string(),
    style: z.enum(["filled", "outline", "ghost"]),
  }),
  cardRadius: z.string(),
  cornerStyle: z.enum(["round", "squircle", "chamfer"]),
  surface: z.enum(["solid", "glass"]),
  backgroundStyle: z.enum(["solid", "gradient", "grain", "image"]),
  gradient: z.object({ from: hex, to: hex, angle: z.number() }).optional(),
  logoUrl: z.string().optional(),
  heroImageUrl: z.string().optional(),
  vibe: z.array(z.string()).min(1).max(5),
  copy: z.object({
    tagline: z.string().max(60),
    ctaLabel: z.string().max(24),
  }),
  source: z.enum(["website", "uploads"]),
});

export type Theme = z.infer<typeof ThemeSchema>;

export const DEFAULT_THEME: Theme = {
  version: 2,
  colors: {
    background: "#000000",
    surface: "#111111",
    primary: "#FFFFFF",
    onPrimary: "#000000",
    accent: "#FFFFFF",
    text: "#FFFFFF",
    mutedText: "#8A8A8A",
  },
  fonts: {
    heading: { family: "Space Grotesk", weight: 700, transform: "none", letterSpacing: "0em" },
    body: { family: "Space Grotesk", weight: 400 },
  },
  button: {
    radius: "12px",
    paddingX: "24px",
    paddingY: "14px",
    borderWidth: "0px",
    shadow: "none",
    style: "filled",
  },
  cardRadius: "18px",
  cornerStyle: "squircle",
  surface: "solid",
  backgroundStyle: "solid",
  vibe: ["minimal", "black", "white"],
  copy: { tagline: "", ctaLabel: "Upload your clips" },
  source: "uploads",
};

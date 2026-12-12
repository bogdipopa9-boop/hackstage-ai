import { describe, expect, it } from "vitest";
import { DEFAULT_ACCENT, DEFAULT_THEME, ThemeSchema } from "@/lib/theme/schema";

/** A row written before 12 Dec 2026: a full version 2 theme. */
const OLD_V2_ROW = {
  version: 2,
  colors: {
    background: "#05070A",
    surface: "#111111",
    primary: "#00FF00",
    onPrimary: "#000000",
    accent: "#00FF00",
    text: "#FFFFFF",
    mutedText: "#8A8A8A",
  },
  fonts: {
    heading: { family: "Anton", weight: 400, transform: "uppercase", letterSpacing: "0.02em" },
    body: { family: "Inter", weight: 400 },
  },
  button: { radius: "0px", paddingX: "24px", paddingY: "14px", borderWidth: "0px", shadow: "none", style: "filled" },
  cardRadius: "0px",
  cornerStyle: "square",
  surface: "solid",
  backgroundStyle: "solid",
  vibe: ["loud", "summer", "beach"],
  copy: { tagline: "The biggest hip-hop party", ctaLabel: "Upload your clips" },
  logoUrl: "https://beach-please.ro/logo.png",
  source: "website",
};

describe("ThemeSchema (version 3: logo + one colour)", () => {
  it("accepts DEFAULT_THEME, CrowdCut's neutral accent", () => {
    expect(ThemeSchema.safeParse(DEFAULT_THEME).success).toBe(true);
    expect(DEFAULT_THEME).toEqual({ version: 3, colors: { primary: DEFAULT_ACCENT }, colorSource: "default" });
  });

  it("accepts a v3 theme with a logo and a colour source", () => {
    const t = { version: 3, colors: { primary: "#F1FF55" }, logoUrl: "https://untold.com/logo.png", colorSource: "css-var" };
    expect(ThemeSchema.parse(t)).toEqual(t);
  });

  it("still reads an old full v2 row, keeping only the colour and the logo", () => {
    expect(ThemeSchema.parse(OLD_V2_ROW)).toEqual({
      version: 2,
      colors: { primary: "#00FF00" },
      logoUrl: "https://beach-please.ro/logo.png",
    });
  });

  it("rejects a bad hex colour, a missing colour and an unknown colour source", () => {
    expect(ThemeSchema.safeParse({ colors: { primary: "red" } }).success).toBe(false);
    expect(ThemeSchema.safeParse({ colors: { primary: "#0F0" } }).success).toBe(false);
    expect(ThemeSchema.safeParse({ version: 3 }).success).toBe(false);
    expect(ThemeSchema.safeParse({ colors: { primary: "#00FF00" }, colorSource: "guess" }).success).toBe(false);
  });
});

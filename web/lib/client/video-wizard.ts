// "New video" modal (spec 05 Videos): six steps, one question each. Pure state machine + the job body.

import type { OutputKind } from "@/lib/types/db";

export type VideoFormat = "reel" | "aftermovie" | "teaser";
export type Vibe = "hype" | "chill" | "emotional";
export type Extra = "captions" | "credits" | "logo";
export type WizardStep = "format" | "days" | "length" | "vibe" | "extras" | "summary";

export const STEPS: readonly WizardStep[] = ["format", "days", "length", "vibe", "extras", "summary"];
export const ALL_DAYS = "all";

export type WizardState = {
  step: number;
  format: VideoFormat;
  /** ["all"] or day ids like "day-1". */
  days: string[];
  lengthS: number;
  vibe: Vibe;
  extras: Record<Extra, boolean>;
};

export type Choice<T> = { value: T; label: string; sub: string };

export const FORMATS: readonly Choice<VideoFormat>[] = [
  { value: "reel", label: "Reel", sub: "Vertical 9:16 for Instagram, TikTok" },
  { value: "aftermovie", label: "Aftermovie", sub: "Horizontal 16:9 recap" },
  { value: "teaser", label: "Teaser", sub: "Short hype cut for next year" },
];

export const VIBES: readonly Choice<Vibe>[] = [
  { value: "hype", label: "Hype", sub: "Fast cuts, drops, big crowd" },
  { value: "chill", label: "Chill", sub: "Slow, golden hour, smiles" },
  { value: "emotional", label: "Emotional", sub: "Build-up, faces, goosebumps" },
];

export const EXTRAS: readonly Choice<Extra>[] = [
  { value: "captions", label: "Auto captions", sub: "Burned-in subtitles" },
  { value: "credits", label: "Credits roll", sub: "Names + photos at the end" },
  { value: "logo", label: "Festival logo", sub: "Watermark in the corner" },
];

const SHORT_LENGTHS: readonly Choice<number>[] = [
  { value: 15, label: "15 s", sub: "Quick hit" },
  { value: 30, label: "30 s", sub: "Best for Reels" },
  { value: 60, label: "60 s", sub: "Full moment" },
];
const LONG_LENGTHS: readonly Choice<number>[] = [
  { value: 120, label: "2 min", sub: "The classic recap" },
  { value: 180, label: "3 min", sub: "Longer story" },
];

export const QUESTIONS: Record<WizardStep, { q: string; hint: (s: WizardState) => string }> = {
  format: { q: "What are we making?", hint: () => "Pick a format. You can make more later." },
  days: { q: "Which days?", hint: () => "Choose one or more." },
  length: {
    q: "How long?",
    hint: (s) => (s.format === "aftermovie" ? "Aftermovies run a few minutes." : "Short performs best on social."),
  },
  vibe: { q: "What vibe?", hint: () => "Sets the cut speed and the music mood (royalty-free)." },
  extras: { q: "Extras", hint: () => "Turn on what you want in the video." },
  summary: { q: "Ready to generate", hint: () => "Check it, then hit Generate." },
};

export function lengthOptions(format: VideoFormat): readonly Choice<number>[] {
  return format === "aftermovie" ? LONG_LENGTHS : SHORT_LENGTHS;
}

export function defaultLength(format: VideoFormat): number {
  return format === "aftermovie" ? 120 : 30;
}

export function initialWizard(): WizardState {
  return {
    step: 0,
    format: "reel",
    days: [ALL_DAYS],
    lengthS: defaultLength("reel"),
    vibe: "hype",
    // Spec 05: credits roll on by default.
    extras: { captions: false, credits: true, logo: true },
  };
}

export function currentStep(s: WizardState): WizardStep {
  return STEPS[Math.min(Math.max(s.step, 0), STEPS.length - 1)];
}

export function canAdvance(s: WizardState): boolean {
  if (currentStep(s) === "days") return s.days.length > 0;
  return true;
}

export type WizardAction =
  | { type: "format"; format: VideoFormat }
  | { type: "day"; day: string }
  | { type: "length"; lengthS: number }
  | { type: "vibe"; vibe: Vibe }
  | { type: "extra"; extra: Extra }
  | { type: "next" }
  | { type: "back" }
  | { type: "reset" };

export function wizardReducer(s: WizardState, a: WizardAction): WizardState {
  switch (a.type) {
    case "format": {
      // Keep the length if the new format offers it; otherwise its default (15/30/60 s vs 2/3 min).
      const valid = lengthOptions(a.format).some((o) => o.value === s.lengthS);
      return { ...s, format: a.format, lengthS: valid ? s.lengthS : defaultLength(a.format) };
    }
    case "day": {
      if (a.day === ALL_DAYS) return { ...s, days: s.days.includes(ALL_DAYS) ? [] : [ALL_DAYS] };
      const rest = s.days.filter((d) => d !== ALL_DAYS);
      return { ...s, days: rest.includes(a.day) ? rest.filter((d) => d !== a.day) : [...rest, a.day] };
    }
    case "length":
      return lengthOptions(s.format).some((o) => o.value === a.lengthS) ? { ...s, lengthS: a.lengthS } : s;
    case "vibe":
      return { ...s, vibe: a.vibe };
    case "extra":
      return { ...s, extras: { ...s.extras, [a.extra]: !s.extras[a.extra] } };
    case "next":
      return canAdvance(s) ? { ...s, step: Math.min(s.step + 1, STEPS.length - 1) } : s;
    case "back":
      return { ...s, step: Math.max(s.step - 1, 0) };
    case "reset":
      return initialWizard();
  }
}

export type DayOption = Choice<string>;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Day 1..N from the festival dates (at least 1, at most 7), then "All days". */
export function dayOptions(startsOn: string, endsOn: string): DayOption[] {
  const start = new Date(`${startsOn.slice(0, 10)}T00:00:00Z`);
  const end = new Date(`${endsOn.slice(0, 10)}T00:00:00Z`);
  const span = Number.isFinite(start.getTime()) && Number.isFinite(end.getTime())
    ? Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1
    : 1;
  const n = Math.min(Math.max(span, 1), 7);
  const days: DayOption[] = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(start.getTime() + i * 86_400_000);
    const sub = Number.isFinite(d.getTime())
      ? `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
      : "";
    days.push({ value: `day-${i + 1}`, label: `Day ${i + 1}`, sub });
  }
  days.push({ value: ALL_DAYS, label: "All days", sub: "Every clip so far" });
  return days;
}

export function formatLabel(format: VideoFormat): string {
  return FORMATS.find((f) => f.value === format)?.label ?? "Video";
}

export function aspectOf(format: VideoFormat): "9:16" | "16:9" {
  return format === "aftermovie" ? "16:9" : "9:16";
}

export function lengthLabel(lengthS: number): string {
  return lengthS >= 120 ? `${lengthS / 60} min` : `${lengthS} s`;
}

function dayNumbers(days: string[]): number[] {
  return days
    .filter((d) => d !== ALL_DAYS)
    .map((d) => Number(d.replace("day-", "")))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
}

/** "Aftermovie", "Day 1 reel", "Day 1 + 3 teaser". */
export function videoTitle(s: Pick<WizardState, "format" | "days">): string {
  const nums = dayNumbers(s.days);
  const label = formatLabel(s.format);
  if (s.days.includes(ALL_DAYS) || nums.length === 0) return label;
  return `Day ${nums.join(" + ")} ${label.toLowerCase()}`;
}

export function daysText(days: string[]): string {
  if (days.includes(ALL_DAYS)) return "All days";
  const nums = dayNumbers(days);
  return nums.length ? nums.map((n) => `Day ${n}`).join(", ") : "None";
}

export function extrasText(extras: Record<Extra, boolean>): string {
  const on = EXTRAS.filter((e) => extras[e.value]).map((e) => e.label);
  return on.length ? on.join(", ") : "None";
}

export function summaryRows(s: WizardState): { k: string; v: string }[] {
  return [
    { k: "Format", v: `${formatLabel(s.format)} ${aspectOf(s.format)}` },
    { k: "Days", v: daysText(s.days) },
    { k: "Length", v: lengthLabel(s.lengthS) },
    { k: "Vibe", v: VIBES.find((v) => v.value === s.vibe)?.label ?? s.vibe },
    { k: "Extras", v: extrasText(s.extras) },
  ];
}

export type VideoJobOptions = {
  title: string;
  format: VideoFormat;
  aspect: "9:16" | "16:9";
  days: string[];
  length_s: number;
  vibe: Vibe;
  captions: boolean;
  credits: boolean;
  logo: boolean;
};

/** Body for POST /api/festivals/:id/video-jobs. Demo-first: the answers go to the engine as-is. */
export function buildJobRequest(s: WizardState): { kind: OutputKind; options: VideoJobOptions } {
  return {
    // The engine contract only knows aftermovie | reel; a teaser is a short vertical cut.
    kind: s.format === "aftermovie" ? "aftermovie" : "reel",
    options: {
      title: videoTitle(s),
      format: s.format,
      aspect: aspectOf(s.format),
      days: [...s.days],
      length_s: s.lengthS,
      vibe: s.vibe,
      captions: s.extras.captions,
      credits: s.extras.credits,
      logo: s.extras.logo,
    },
  };
}

import { describe, expect, it } from "vitest";
import { festivalHref, switchHref, switcherItems, type SwitcherFestival } from "@/lib/client/festival-switcher";

const fest = (id: string, over: Partial<SwitcherFestival> = {}): SwitcherFestival => ({
  id,
  name: `Fest ${id}`,
  starts_on: "2026-07-01",
  ends_on: "2026-07-03",
  is_published: true,
  theme_status: "ready",
  logo: null,
  ...over,
});

describe("festival switcher", () => {
  it("links to the dashboard on the open tab (Videos is the bare URL)", () => {
    expect(switchHref(fest("a"), "videos")).toBe("/org/festivals/a");
    expect(switchHref(fest("a"), "inbox")).toBe("/org/festivals/a?tab=inbox");
    expect(switchHref(fest("a"), "theme")).toBe("/org/festivals/a?tab=theme");
  });

  it("sends a festival still being set up to its setup screen, without a tab", () => {
    const draft = fest("b", { is_published: false, theme_status: "generating" });
    expect(festivalHref(draft)).toBe("/org/festivals/b/setup");
    expect(switchHref(draft, "inbox")).toBe("/org/festivals/b/setup");
    // A draft whose look is done goes to its dashboard.
    expect(switchHref(fest("c", { is_published: false }), "listing")).toBe("/org/festivals/c?tab=listing");
  });

  it("keeps list order and marks the current festival with its live data", () => {
    const items = switcherItems([fest("a"), fest("b"), fest("c")], fest("b", { name: "Renamed" }));
    expect(items.map((f) => [f.id, f.current])).toEqual([
      ["a", false],
      ["b", true],
      ["c", false],
    ]);
    expect(items[1].name).toBe("Renamed");
  });

  it("still shows the current festival when the list is empty or misses it", () => {
    expect(switcherItems([], fest("x")).map((f) => [f.id, f.current])).toEqual([["x", true]]);
    expect(switcherItems([fest("a")], fest("x")).map((f) => f.id)).toEqual(["x", "a"]);
  });
});

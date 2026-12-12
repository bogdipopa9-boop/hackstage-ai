import { describe, expect, it } from "vitest";
import { confirmMatches, deleteWarning } from "@/lib/client/delete-festival";
import { SIDEBAR_TABS } from "@/lib/client/dashboard-tabs";

describe("confirmMatches", () => {
  it("matches the name exactly", () => {
    expect(confirmMatches("Beach, Please!", "Beach, Please!")).toBe(true);
  });
  it("ignores case, outer spaces and repeated inner spaces", () => {
    expect(confirmMatches("  beach,   please! ", "Beach, Please!")).toBe(true);
    expect(confirmMatches("BEACH, PLEASE!", "Beach,  Please!")).toBe(true);
  });
  it("rejects partial or different text", () => {
    expect(confirmMatches("Beach", "Beach, Please!")).toBe(false);
    expect(confirmMatches("Beach Please", "Beach, Please!")).toBe(false);
    expect(confirmMatches("", "Beach, Please!")).toBe(false);
  });
  it("never matches an empty name", () => {
    expect(confirmMatches("", "")).toBe(false);
    expect(confirmMatches("   ", "  ")).toBe(false);
  });
});

describe("deleteWarning", () => {
  it("lists clips and videos", () => {
    expect(deleteWarning(42, 3)).toBe("This deletes the festival page, the 42 clips fans sent and 3 videos. It can't be undone.");
  });
  it("uses singular forms", () => {
    expect(deleteWarning(1, 1)).toBe("This deletes the festival page, the 1 clip fans sent and 1 video. It can't be undone.");
  });
  it("leaves out empty counts", () => {
    expect(deleteWarning(0, 0)).toBe("This deletes the festival page. It can't be undone.");
    expect(deleteWarning(5, 0)).toBe("This deletes the festival page and the 5 clips fans sent. It can't be undone.");
    expect(deleteWarning(0, 2)).toBe("This deletes the festival page and 2 videos. It can't be undone.");
  });
  it("formats big numbers", () => {
    expect(deleteWarning(1284, 12)).toContain("the 1,284 clips fans sent and 12 videos");
  });
});

describe("SIDEBAR_TABS", () => {
  it("ends with Settings (the account tab)", () => {
    expect(SIDEBAR_TABS[SIDEBAR_TABS.length - 1]).toEqual({ tab: "account", label: "Settings" });
  });
});

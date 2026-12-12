import { describe, expect, it } from "vitest";
import { navDirection, placeOf } from "@/lib/client/nav-direction";

describe("navDirection", () => {
  it("pushes forward into the fan flow and pops back out of it", () => {
    expect(navDirection("/", "/f/sziget")).toBe("forward");
    expect(navDirection("/f/sziget", "/f/sziget/review")).toBe("forward");
    expect(navDirection("/f/sziget/review", "/f/sziget/artist")).toBe("forward");
    expect(navDirection("/f/sziget/artist", "/f/sziget/submit")).toBe("forward");
    expect(navDirection("/f/sziget/submit", "/f/sziget/done")).toBe("forward");
    expect(navDirection("/f/sziget/artist", "/f/sziget/review")).toBe("back");
    expect(navDirection("/f/sziget/submit", "/f/sziget/artist")).toBe("back");
    expect(navDirection("/f/sziget/review", "/f/sziget")).toBe("back");
    expect(navDirection("/f/sziget", "/")).toBe("back");
    expect(navDirection("/f/sziget/done", "/f/sziget")).toBe("back");
    expect(navDirection("/f/sziget/done", "/")).toBe("back");
  });

  it("drills into profile, settings and videos", () => {
    expect(navDirection("/", "/me")).toBe("forward");
    expect(navDirection("/me", "/me/settings")).toBe("forward");
    expect(navDirection("/me/settings", "/me")).toBe("back");
    expect(navDirection("/", "/me/notifications")).toBe("forward");
    expect(navDirection("/me/notifications", "/v/0b7c2f0e-1111-4222-8333-944455556666")).toBe("forward");
    expect(navDirection("/v/0b7c2f0e-1111-4222-8333-944455556666", "/")).toBe("back");
    expect(navDirection("/f/sziget", "/v/0b7c2f0e-1111-4222-8333-944455556666")).toBe("forward");
  });

  it("fades between sections, apps and the sign-in screen", () => {
    expect(navDirection("/me", "/me/notifications")).toBe("fade");
    expect(navDirection("/org/festivals/a", "/org/festivals/b")).toBe("fade");
    expect(navDirection("/org/festivals/a", "/org")).toBe("fade");
    expect(navDirection("/me/settings", "/org")).toBe("fade");
    expect(navDirection("/?next=%2Ff%2Fsziget", "/f/sziget")).toBe("fade");
    expect(navDirection("/f/sziget", "/?next=%2Ff%2Fsziget")).toBe("fade");
    expect(navDirection("/", "/?tab=x")).toBe("fade");
    expect(navDirection("/welcome", "/")).toBe("fade");
  });

  it("walks the org's create-a-festival steps", () => {
    expect(navDirection("/org", "/org/festivals/new")).toBe("forward");
    expect(navDirection("/org/festivals/new", "/org/festivals/a/setup")).toBe("forward");
    expect(navDirection("/org/festivals/a/setup", "/org")).toBe("back");
    expect(navDirection("/org/festivals/new", "/org")).toBe("back");
  });

  it("knows nothing about unknown paths", () => {
    expect(placeOf("/f/sziget/elsewhere")).toBeNull();
    expect(placeOf("/me/unknown")).toBeNull();
    expect(placeOf("/org/welcome")).toBeNull();
    expect(placeOf("/")).toEqual({ stack: "fan", depth: 0 });
  });
});

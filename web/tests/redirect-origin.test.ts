import { describe, expect, it } from "vitest";
import { redirectOrigin } from "@/lib/api/redirect-origin";

describe("redirectOrigin", () => {
  it("prefers APP_URL over the request origin", () => {
    expect(redirectOrigin("http://0.0.0.0:3000/auth/callback?code=x", "https://crowdcut.dialoger.ai")).toBe(
      "https://crowdcut.dialoger.ai",
    );
  });
  it("drops a path or trailing slash on APP_URL", () => {
    expect(redirectOrigin("http://0.0.0.0:3000/x", "https://crowdcut.dialoger.ai/")).toBe("https://crowdcut.dialoger.ai");
  });
  it("falls back to the request origin when unset or malformed", () => {
    expect(redirectOrigin("http://localhost:3000/x", undefined)).toBe("http://localhost:3000");
    expect(redirectOrigin("http://localhost:3000/x", "not a url")).toBe("http://localhost:3000");
  });
});

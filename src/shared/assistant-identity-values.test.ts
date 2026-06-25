// Assistant identity tests cover normalized assistant names and metadata values.
import { describe, expect, it } from "vitest";
import { coerceIdentityValue } from "./assistant-identity-values.js";

describe("shared/assistant-identity-values", () => {
  it("returns undefined for missing or blank values", () => {
    expect(coerceIdentityValue(undefined, 10)).toBeUndefined();
    expect(coerceIdentityValue("   ", 10)).toBeUndefined();
    expect(coerceIdentityValue(42 as unknown as string, 10)).toBeUndefined();
  });

  it("trims values and preserves strings within the limit", () => {
    expect(coerceIdentityValue("  XoxiClaw  ", 20)).toBe("XoxiClaw");
    expect(coerceIdentityValue("  XoxiClaw  ", 8)).toBe("XoxiClaw");
  });

  it("truncates overlong trimmed values at the exact limit", () => {
    expect(coerceIdentityValue("  XoxiClaw Assistant  ", 8)).toBe("XoxiClaw");
  });

  it("returns an empty string when truncating to a zero-length limit", () => {
    expect(coerceIdentityValue("  XoxiClaw  ", 0)).toBe("");
    expect(coerceIdentityValue("  XoxiClaw  ", -1)).toBe("OpenCla");
  });
});

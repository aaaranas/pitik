import { describe, expect, it } from "vitest";
import { isImmersive, safeNextPath } from "@/lib/routes";

const ORIGIN = "https://pitik.example";

describe("safeNextPath", () => {
  it("keeps a path on this site, query and all", () => {
    expect(safeNextPath("/rolls?tab=booth#top", ORIGIN)).toBe("/rolls?tab=booth#top");
  });

  it.each([
    ["https://evil.example/x"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["/\t/evil.example"],
    ["javascript:alert(1)"],
    ["@evil.example"],
    [""],
    [null],
  ])("refuses to leave the site for %j", (next) => {
    expect(safeNextPath(next, ORIGIN)).toBe("/settings");
  });
});

describe("isImmersive", () => {
  it("covers the two shooting screens and nothing that merely starts like one", () => {
    expect(isImmersive("/camera")).toBe(true);
    expect(isImmersive("/booth/run")).toBe(true);
    expect(isImmersive("/booth")).toBe(false);
    expect(isImmersive("/camera-roll")).toBe(false);
  });
});

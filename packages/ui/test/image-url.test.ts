// The URL-function test of AC-8.38. This is the only test file that may spell the placeholder
// host; every other test and spec builds it from parts (see the static check in the site tests).
import { afterEach, describe, expect, it, vi } from "vitest";
import { placeholderLabel, resizedImageUrl } from "../src/index.ts";

const CDN = "https://cdn.example.test/thumb/0123.webp";
const ID = "0123456789abcdef0123456789abcdef";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("resized image URL", () => {
  it("AC-8.38: with the placeholder setting on in development the URL is a placehold.co image of that size and label", () => {
    vi.stubEnv("DEV", true);
    expect(resizedImageUrl(CDN, { width: 480, height: 320, label: "Morning walk" }, true)).toBe("https://placehold.co/480x320?text=Morning%20walk");
    expect(resizedImageUrl(CDN, { width: 1200, height: 800, label: "台北 & 101?" }, true)).toBe(
      `https://placehold.co/1200x800?text=${encodeURIComponent("台北 & 101?")}`,
    );
  });

  it("AC-8.38: the label is the title, else the first 8 characters of the id", () => {
    expect(placeholderLabel({ id: ID, title: "Morning walk" })).toBe("Morning walk");
    expect(placeholderLabel({ id: ID, title: "" })).toBe("01234567");
    expect(placeholderLabel({ id: ID, title: "   " })).toBe("01234567");
  });

  it("AC-8.38: with the setting off (the default) the URL is the CDN URL", () => {
    vi.stubEnv("DEV", true);
    expect(resizedImageUrl(CDN, { width: 480, height: 320, label: "x" }, false)).toBe(CDN);
  });

  it("AC-8.38: outside development the setting is ignored", () => {
    vi.stubEnv("DEV", false);
    expect(resizedImageUrl(CDN, { width: 480, height: 320, label: "x" }, true)).toBe(CDN);
  });
});

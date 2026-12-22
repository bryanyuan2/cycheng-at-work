// AC-8.38: the local preview's placeholder images never reach tests, specs or production.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { imageUrl } from "../src/env.ts";
import { makePhoto, photoId } from "./fixtures.ts";

const repo = resolve(import.meta.dirname, "../../..");
/** Built from parts so this file is not itself a match of the check below. */
const HOST = ["placehold", "co"].join(".");
/** The one file allowed to spell the host: the URL-function test. */
const URL_FUNCTION_TEST = "packages/ui/test/image-url.test.ts";

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith(".") || name === "node_modules") return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

function testDirs(): string[] {
  const packages = join(repo, "packages");
  return readdirSync(packages).flatMap((pkg) => [join(packages, pkg, "test"), join(packages, pkg, "ui", "test")]);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("placeholder images", () => {
  it("AC-8.38: the site's image URL uses the placeholder only with the setting on, and the CDN URL by default", () => {
    const photo = makePhoto({ id: photoId("ph"), title: "" });
    const cdn = `https://cdn.example.test/thumb/${photo.id}.webp`;
    expect(imageUrl("thumb", photo)).toBe(cdn);
    vi.stubEnv("VITE_PLACEHOLDER_IMAGES", "1");
    expect(imageUrl("thumb", photo)).toBe(`https://${HOST}/480x320?text=${photo.id.slice(0, 8)}`);
    expect(imageUrl("large", { ...photo, title: "Sea view" })).toBe(`https://${HOST}/2048x1365?text=Sea%20view`);
    vi.stubEnv("DEV", false);
    expect(imageUrl("thumb", photo)).toBe(cdn);
  });

  it("AC-8.38: no test or spec mentions the placeholder host except the URL-function test", () => {
    const scanned = [...testDirs(), join(repo, "e2e")].flatMap(files);
    expect(scanned.map((f) => relative(repo, f))).toContain(URL_FUNCTION_TEST);
    const offenders = scanned
      .filter((f) => relative(repo, f) !== URL_FUNCTION_TEST)
      .filter((f) => readFileSync(f, "utf8").includes(HOST))
      .map((f) => relative(repo, f));
    expect(offenders).toEqual([]);
  });

  it("AC-8.38: every Playwright spec blocks placeholder requests and asserts none was attempted", () => {
    const specs = files(join(repo, "e2e")).filter((f) => f.endsWith(".spec.ts"));
    expect(specs.length).toBeGreaterThan(0);
    const missing = specs.filter((f) => !/\bguardPlaceholderImages\(test\)/.test(readFileSync(f, "utf8"))).map((f) => relative(repo, f));
    expect(missing).toEqual([]);
    const guard = readFileSync(join(repo, "e2e/site/placeholder-guard.ts"), "utf8");
    expect(guard).toMatch(/page\.route\(/);
    expect(guard).toMatch(/route\.abort\(/);
    expect(guard).toMatch(/expect\(attempted[^)]*\)\.toEqual\(\[\]\)/);
  });
});

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { normalizeBase, routerBasename } from "../src/base-path.ts";
import { notFoundHtml, redirectScript, restoreRedirect } from "../src/build/redirect.ts";
import { makePhoto, photoId } from "./fixtures.ts";
import { installIntersectionObserver, location, renderSite } from "./render.tsx";

/** Runs the 404.html script against a fake location and returns where it sends the browser. */
function runNotFound(base: string, href: string): string {
  const url = new URL(href);
  let target = "";
  const fakeWindow = {
    location: {
      protocol: url.protocol,
      host: url.host,
      pathname: url.pathname,
      search: url.search,
      hash: url.hash,
      replace: (to: string) => {
        target = to;
      },
    },
  };
  // Runs the generated inline script under test.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const run = new Function("window", redirectScript(base)) as (w: typeof fakeWindow) => void;
  run(fakeWindow);
  return target;
}

describe("GitHub Pages 404 redirect", () => {
  it("AC-8.9: reloading a photo page goes through 404.html and lands on the same page", async () => {
    const id = photoId("reload");
    for (const base of ["/", "/gallery/"]) {
      const original = `https://owner.github.io${base}photo/${id}?lang=en#top`;
      const target = new URL(runNotFound(base, original));
      expect(target.pathname).toBe(base);
      const restored = restoreRedirect({ search: target.search, hash: target.hash }, base);
      expect(restored).toBe(`${base}photo/${id}?lang=en#top`);
    }

    // The app then renders the photo page at the restored path (router basename = base path).
    installIntersectionObserver();
    const restored = restoreRedirect({ search: `?p=${encodeURIComponent(`/photo/${id}`)}`, hash: "" }, "/gallery/") ?? "";
    await renderSite([makePhoto({ id })], { basename: routerBasename("/gallery/"), url: restored.slice("/gallery".length) });
    expect(await screen.findByTestId("photo-details")).toBeInTheDocument();
    expect(location()).toBe(`/photo/${id}`);
  });

  it("AC-8.9: 404.html carries the configured base path and the app ignores unrelated queries", () => {
    expect(notFoundHtml("gallery")).toContain('var base = "/gallery/";');
    expect(normalizeBase(undefined)).toBe("/");
    expect(normalizeBase("/a/b")).toBe("/a/b/");
    expect(routerBasename("/")).toBe("/");
    expect(routerBasename("/gallery/")).toBe("/gallery");
    expect(restoreRedirect({ search: "?tag=cat", hash: "" }, "/")).toBeUndefined();
    expect(restoreRedirect({ search: `?p=${encodeURIComponent("//evil.example")}`, hash: "" }, "/")).toBeUndefined();
  });
});

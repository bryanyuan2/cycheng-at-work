// Every clickable control shows the hand cursor and a hover hint (background or border), in
// the site and the admin tool alike, since both draw their controls from this package.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button, Dropdown, TagChip, ThumbnailCard } from "../src/index.ts";

const root = join(import.meta.dirname, "..");

describe("hover affordance", () => {
  it("regression: tokens.css gives enabled controls a pointer and disabled ones not-allowed", () => {
    const css = readFileSync(join(root, "src/styles/tokens.css"), "utf8");
    const base = /@layer base\s*{([\s\S]*?)\n}/.exec(css)?.[1] ?? "";
    expect(base).toMatch(/button:not\(:disabled\)[\s\S]*?cursor: pointer/);
    expect(base).toMatch(/button:disabled[\s\S]*?cursor: not-allowed/);
  });

  it.each(["default", "outline", "ghost", "destructive"] as const)(
    "regression: a %s Button has a pointer cursor and a hover background",
    (variant) => {
      render(<Button variant={variant}>x</Button>);
      const cls = screen.getByRole("button").className;
      expect(cls).toContain("cursor-pointer");
      expect(cls).toContain("disabled:cursor-not-allowed");
      expect(cls).toMatch(/hover:bg-/);
    },
  );

  it("regression: an outline Button and a TagChip darken their border on hover", () => {
    render(
      <>
        <Button variant="outline">a</Button>
        <TagChip label="b" />
      </>,
    );
    for (const b of screen.getAllByRole("button")) {
      expect(b.className).toContain("cursor-pointer");
      expect(b.className).toContain("hover:border-foreground/50");
    }
  });

  it("regression: a selected TagChip still answers hover", () => {
    render(<TagChip label="b" selected />);
    expect(screen.getByRole("button").className).toContain("hover:bg-primary/85");
  });

  it("regression: the Dropdown trigger has a pointer and a hover background", () => {
    render(<Dropdown label="menu" aria-label="menu" options={[]} value="" onValueChange={() => undefined} />);
    const cls = screen.getByRole("button", { name: "menu" }).className;
    expect(cls).toContain("cursor-pointer");
    expect(cls).toContain("hover:bg-muted");
  });

  it("regression: a ThumbnailCard outlines itself on hover with the thumbnail hover token", () => {
    render(<ThumbnailCard alt="p" width={4} height={3} onClick={() => undefined} />);
    const cls = screen.getByRole("button").className;
    expect(cls).toContain("cursor-pointer");
    expect(cls).toContain("hover:ring-2");
    expect(cls).toContain("hover:ring-thumbnail-hover");
    expect(cls).not.toContain("hover:ring-primary");
  });

  it("AC-12.11: a ThumbnailCard's hover outline is grey in light and dark and neon green in EVA", () => {
    render(<ThumbnailCard alt="p" width={4} height={3} href="/p" />);
    const cls = screen.getByRole("link").className;
    expect(cls).toContain("hover:ring-thumbnail-hover");
    expect(cls).not.toContain("hover:ring-zinc-400");
    const css = readFileSync(join(root, "src/styles/tokens.css"), "utf8");
    const block = (selector: string): string => {
      const start = css.indexOf(`\n${selector} {`);
      expect(start).toBeGreaterThanOrEqual(0);
      return css.slice(start, css.indexOf("\n}", start));
    };
    expect(block(":root")).toMatch(/--thumbnail-hover: #a1a1aa;/);
    expect(block(".dark")).toMatch(/--thumbnail-hover: #a1a1aa;/);
    expect(block(".eva")).toMatch(/--thumbnail-hover: #8bf03c;/);
    expect(css).toMatch(/--color-thumbnail-hover: var\(--thumbnail-hover\);/);
  });
});

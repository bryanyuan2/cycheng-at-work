import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "@gallery/ui";
import { installIntersectionObserver, renderSite } from "./render.tsx";

const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = join(siteRoot, "src");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? sources(p) : /\.(tsx?|css)$/.test(name) ? [p] : [];
  });
}

const BASE_COMPONENTS = ["Button", "Input", "TagChip", "Dropdown", "Dialog", "Checkbox", "Toast", "ThumbnailCard", "SidePanel"];

describe("ui package usage", () => {
  it("AC-12.1: no file under packages/site/src defines its own base component", () => {
    const offenders: string[] = [];
    for (const file of sources(srcDir)) {
      const text = readFileSync(file, "utf8");
      const name = relative(siteRoot, file);
      if (/<(button|input|select|textarea|dialog)[\s>]/.test(text)) offenders.push(`${name}: raw form or dialog element`);
      if (/\srole=["'](dialog|menu|menuitem|checkbox|switch)["']|type=["']checkbox["']/.test(text)) offenders.push(`${name}: hand-made widget role`);
      if (/from ["']@radix-ui\//.test(text)) offenders.push(`${name}: imports Radix directly`);
      for (const c of BASE_COMPONENTS) {
        if (new RegExp(`(function|const|class)\\s+${c}\\b`).test(text)) offenders.push(`${name}: defines ${c}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("AC-12.1: a button rendered by the site has the same class list as the ui package's Button", async () => {
    render(<Button>{"x"}</Button>);
    const reference = screen.getByRole("button", { name: "x" }).className;
    document.body.innerHTML = "";
    installIntersectionObserver();
    await renderSite([], {});
    const clear = await screen.findByRole("button", { name: "清除篩選" });
    expect(clear.className.split(/\s+/).sort()).toEqual(reference.split(/\s+/).sort());
  });

  it("AC-12.2: the site imports the ui design tokens and uses no color literals of its own", () => {
    const css = readFileSync(join(srcDir, "styles.css"), "utf8");
    expect(css).toMatch(/@import\s+["']@gallery\/ui\/styles\/tokens\.css["']/);
    const palette = "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white";
    const literal = new RegExp(`#[0-9a-fA-F]{3,8}\\b|\\b(rgba?|hsla?|oklch|oklab)\\(|\\b(bg|text|border|ring|fill|stroke|from|to|via|outline|decoration|shadow)-(${palette})\\b`);
    const offenders = sources(srcDir)
      .filter((f) => literal.test(readFileSync(f, "utf8")))
      .map((f) => relative(siteRoot, f));
    expect(offenders).toEqual([]);
  });
});

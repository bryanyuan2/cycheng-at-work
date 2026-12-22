import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { LanguageProvider, ThemeProvider } from "@gallery/ui";
import en from "../../../locales/en.json";
import zh from "../../../locales/zh-TW.json";
import { Header } from "../src/layout/Header.tsx";

/** Committed rendering of the site header taken before it moved to @gallery/ui (AC-12.8). */
const HEADER_SNAPSHOT = join(import.meta.dirname, "../../ui/test/__snapshots__/header.site.html");

/** Radix generates ids per render; they carry no look, so they are normalized. */
function normalize(html: string): string {
  return html.replace(/radix-[^"\s]+/g, "radix-ID").replace(/><(?!\/)/g, ">\n<");
}

describe("site header", () => {
  it("AC-12.8: the site header renders the same DOM structure and class lists as before the move", async () => {
    window.localStorage.setItem("gallery.lang", "zh-TW");
    render(
      <MemoryRouter>
        <ThemeProvider>
          <LanguageProvider resources={{ "zh-TW": zh, en }}>
            <Header />
          </LanguageProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );
    const html = normalize((await screen.findByRole("banner")).outerHTML);
    expect(html).toBe(readFileSync(HEADER_SNAPSHOT, "utf8").trimEnd());
  });
});

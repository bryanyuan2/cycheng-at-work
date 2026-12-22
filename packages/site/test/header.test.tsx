import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { LanguageProvider, THEME_STORAGE_KEY, ThemeProvider } from "@gallery/ui";
import en from "../../../locales/en.json";
import zh from "../../../locales/zh-TW.json";
import { Header } from "../src/layout/Header.tsx";
import { makePhoto } from "./fixtures.ts";
import { renderSite } from "./render.tsx";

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

describe("site theme menu", () => {
  it("AC-12.7: the site header's theme menu applies dark at once and keeps it after a reload", async () => {
    const user = userEvent.setup();
    const first = await renderSite([makePhoto()], { lang: "en" });
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: "Toggle theme" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Dark" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    first.unmount();
    document.documentElement.className = "";
    await renderSite([makePhoto()], { lang: "en" });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, waitFor, within } from "@testing-library/react";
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
    // Off the wall: there the header also holds the sort menu (AC-8.14, 2026-12-25).
    render(
      <MemoryRouter initialEntries={["/photo/x"]}>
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

describe("site header and tab title (W4.2)", () => {
  it("AC-8.39: the app name links home and document.title equals it on the home and not-found pages, following a language switch", async () => {
    const user = userEvent.setup();
    expect(zh.app.name).toBe("cycheng-at-work 工作相片記錄");
    expect(en.app.name).toBe("cycheng-at-work");
    const home = await renderSite([makePhoto()], { url: "/" });
    const link = within(screen.getByRole("banner")).getByRole("link", { name: zh.app.name });
    expect(link).toHaveAttribute("href", "/");
    await waitFor(() => {
      expect(document.title).toBe(zh.app.name);
    });
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: zh.language.label }));
    await user.click(await screen.findByRole("menuitemradio", { name: "English" }));
    await waitFor(() => {
      expect(document.title).toBe(en.app.name);
    });
    expect(within(screen.getByRole("banner")).getByRole("link", { name: en.app.name })).toHaveAttribute("href", "/");
    home.unmount();
    // The switch wrote ?lang=en to the window URL, which would win over the next render's language.
    window.history.replaceState(null, "", "/");

    for (const lang of ["zh-TW", "en"] as const) {
      const bundle = lang === "en" ? en : zh;
      const r = await renderSite([makePhoto()], { url: "/no/such/page", lang });
      expect(await screen.findByRole("heading", { name: bundle.site.notFound.title })).toBeInTheDocument();
      expect(document.title).toBe(bundle.app.name);
      expect(within(screen.getByRole("banner")).getByRole("link", { name: bundle.app.name })).toHaveAttribute("href", "/");
      r.unmount();
    }
  });

  it("AC-8.40: the header renders no <nav> and no link other than the app name; the navigation keys are gone", async () => {
    for (const lang of ["zh-TW", "en"] as const) {
      const r = await renderSite([makePhoto()], { url: "/", lang });
      const banner = screen.getByRole("banner");
      expect(banner.querySelector("nav")).toBeNull();
      expect(within(banner).queryByRole("navigation")).toBeNull();
      const links = within(banner).getAllByRole("link");
      expect(links).toHaveLength(1);
      expect(links[0]).toHaveTextContent((lang === "en" ? en : zh).app.name);
      r.unmount();
    }
    for (const bundle of [zh, en] as Record<string, unknown>[]) {
      const nav = (bundle.nav ?? {}) as Record<string, unknown>;
      expect(nav.gallery).toBeUndefined();
      expect(nav.label).toBeUndefined();
      expect(nav.map).toBeUndefined();
    }
  });
});

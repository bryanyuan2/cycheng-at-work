import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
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
    const live = await screen.findByRole("banner");
    // The mascot draws its SVG in an effect; under load the banner can be found before it ran.
    await waitFor(() => {
      expect(live.querySelector("[data-testid='clawd-mascot'] svg")).not.toBeNull();
    });
    const banner = live.cloneNode(true) as HTMLElement;
    // The contact links joined the header after the move (AC-8.40, 2026-12-25); the rest is unchanged.
    banner.querySelector("[data-testid='contact-links']")?.remove();
    const html = normalize(banner.outerHTML);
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

describe("site header contact tooltips", () => {
  it("AC-8.40: only one contact tooltip shows at a time: hovering the second button hides the first one's", async () => {
    const user = userEvent.setup();
    await renderSite([makePhoto()], { url: "/", lang: "en" });
    const group = within(screen.getByRole("banner")).getByRole("group", { name: en.site.contact.label });
    const [linkedin, portfolio] = within(group).getAllByRole("link");
    const tips = within(group).getAllByTestId("contact-tip");
    const open = () => tips.map((tip) => tip.dataset.open);
    expect(open()).toEqual(["false", "false"]);
    if (!linkedin || !portfolio) throw new Error("missing links");
    await user.click(linkedin);
    await user.hover(linkedin);
    expect(open()).toEqual(["true", "false"]);
    await user.hover(portfolio);
    expect(open()).toEqual(["false", "true"]);
    await user.unhover(portfolio);
    expect(open()).toEqual(["false", "false"]);
    await user.keyboard("{Tab}");
    expect(open().filter((v) => v === "true").length).toBeLessThanOrEqual(1);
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

  it("AC-8.40: the header renders no <nav>; its links are the app name and the LinkedIn and portfolio contact links; the navigation keys are gone", async () => {
    const photo = makePhoto();
    for (const url of ["/", `/photo/${photo.id}`]) {
      for (const lang of ["zh-TW", "en"] as const) {
        const bundle = lang === "en" ? en : zh;
        const r = await renderSite([photo], { url, lang });
        const banner = screen.getByRole("banner");
        expect(banner.querySelector("nav")).toBeNull();
        expect(within(banner).queryByRole("navigation")).toBeNull();
        const links = within(banner).getAllByRole("link");
        expect(links).toHaveLength(3);
        expect(links[0]).toHaveTextContent(bundle.app.name);
        const group = within(banner).getByRole("group", { name: bundle.site.contact.label });
        const linkedin = within(group).getByRole("link", { name: bundle.site.contact.linkedin });
        const portfolio = within(group).getByRole("link", { name: bundle.site.contact.portfolio });
        expect(links.slice(1)).toEqual([linkedin, portfolio]);
        expect(linkedin).toHaveAttribute("href", "https://www.linkedin.com/in/bryanyuan2/");
        expect(portfolio).toHaveAttribute("href", "https://bryanyuan2.github.io/");
        for (const link of [linkedin, portfolio]) {
          expect(link).toHaveAttribute("target", "_blank");
          expect(link.getAttribute("rel")?.split(" ")).toEqual(expect.arrayContaining(["noopener", "noreferrer"]));
        }
        expect(group).toHaveTextContent(bundle.site.contact.lead);
        // Icons only (owner request, 2026-12-25): the names are for screen readers, not on screen.
        expect(linkedin).toHaveTextContent("");
        expect(portfolio).toHaveTextContent("");
        expect(linkedin.querySelector("svg")).not.toBeNull();
        expect(portfolio.querySelector("svg")).not.toBeNull();
        // Hover tooltips styled like the calendar's day tooltip (2026-12-25); no native title next to them.
        const tips = within(group).getAllByTestId("contact-tip");
        expect(tips.map((tip) => tip.textContent)).toEqual([bundle.site.contact.linkedinTip, bundle.site.contact.portfolioTip]);
        for (const [i, link] of [linkedin, portfolio].entries()) {
          expect(link).not.toHaveAttribute("title");
          expect(tips[i]).toHaveAttribute("aria-hidden", "true");
          expect(link.parentElement).toContainElement(tips[i] ?? null);
          expect(tips[i]?.style.background).toBe("var(--tooltip-background)");
          expect(tips[i]?.style.color).toBe("var(--tooltip-foreground)");
        }
        expect(group.closest("[data-testid='header-bottom-row']")).toBeNull();
        const language = within(banner).getByRole("button", { name: bundle.language.label });
        expect(group.compareDocumentPosition(language) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        r.unmount();
        window.history.replaceState(null, "", "/");
      }
    }
    // Below the lg width the group gets its own header row; it is still the header's only other links.
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
    try {
      const r = await renderSite([photo], { url: "/", lang: "en" });
      const banner = screen.getByRole("banner");
      const group = within(banner).getByRole("group", { name: en.site.contact.label });
      expect(within(banner).getByTestId("header-bottom-row")).toContainElement(group);
      expect(within(banner).getAllByRole("group", { name: en.site.contact.label })).toHaveLength(1);
      expect(within(banner).getAllByRole("link")).toHaveLength(3);
      r.unmount();
    } finally {
      vi.unstubAllGlobals();
    }
    for (const bundle of [zh, en] as Record<string, unknown>[]) {
      const nav = (bundle.nav ?? {}) as Record<string, unknown>;
      expect(nav.gallery).toBeUndefined();
      expect(nav.label).toBeUndefined();
      expect(nav.map).toBeUndefined();
    }
  });
});

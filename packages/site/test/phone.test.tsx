import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDate } from "@gallery/ui";
import { formatDay } from "../src/gallery/labels.ts";
import { layoutMasonry } from "../src/gallery/masonry.ts";
import { makePhoto, photoId } from "./fixtures.ts";
import { installIntersectionObserver, location, renderSite, wallIds } from "./render.tsx";

const LANGS = ["zh-TW", "en"] as const;
const width = window.innerWidth;

/** A 375 px wide phone: the media query, and the width the photo area measures in jsdom. */
function phoneViewport() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width"),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  window.innerWidth = 375;
  installIntersectionObserver();
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.innerWidth = width;
});

const party = makePhoto({ id: photoId("party"), takenAt: "2026-12-18T18:00:00+08:00", tags: ["party", "team"] });
const titled = makePhoto({ id: photoId("titled"), takenAt: "2026-12-17T18:00:00+08:00", title: "Opening night", tags: ["party"] });
const undated = makePhoto({ id: photoId("undated"), takenAt: "2026-01-01T18:00:00", dateSource: "file", tags: ["scan"] });
const photos = [party, titled, undated];

describe("phone header", () => {
  const TEXT = {
    "zh-TW": { menu: "選單", groups: ["排序方式", "語言", "切換主題", "誰是 cycheng?"], dark: "暗色" },
    en: { menu: "Menu", groups: ["Sort by", "Language", "Toggle theme", "Who is cycheng?"], dark: "Dark" },
  } as const;

  for (const lang of LANGS) {
    it(`AC-8.84: the app name and one menu with the sort, language, theme and contact links (${lang})`, async () => {
      phoneViewport();
      const user = userEvent.setup();
      await renderSite(photos, { lang });
      const t = TEXT[lang];
      const banner = screen.getByRole("banner");
      expect(within(banner).getAllByRole("link")).toHaveLength(1);
      expect(within(banner).getByRole("link")).toHaveAttribute("href", "/");
      expect(screen.queryByTestId("app-subtitle")).toBeNull();
      const button = within(banner).getByRole("button");
      expect(button).toHaveAccessibleName(t.menu);

      await user.click(button);
      const menu = await screen.findByRole("menu");
      expect(within(menu).getAllByRole("group").map((g) => g.getAttribute("aria-labelledby")).map((id) => document.getElementById(id ?? "")?.textContent)).toEqual(t.groups);
      expect(within(menu).getAllByRole("menuitemradio", { checked: true })).toHaveLength(3);
      const links = within(menu).getAllByRole("menuitem");
      expect(links.map((a) => a.getAttribute("href"))).toEqual(["https://www.linkedin.com/in/bryanyuan2/", "https://bryanyuan2.github.io/"]);
      for (const a of links) {
        expect(a).toHaveAttribute("target", "_blank");
        expect(a).toHaveAttribute("rel", "noopener noreferrer");
      }

      const sorts = within(menu).getAllByRole("menuitemradio").slice(0, 3);
      await user.click(sorts[2] as HTMLElement);
      await waitFor(() => {
        expect(location()).toBe("/?sort=oldest");
      });
      await user.click(button);
      await user.click(await screen.findByRole("menuitemradio", { name: t.dark }));
      expect(document.documentElement.classList.contains("dark")).toBe(true);
      await user.click(button);
      await user.click(await screen.findByRole("menuitemradio", { name: lang === "en" ? "繁體中文" : "English" }));
      expect(await within(banner).findByRole("button", { name: lang === "en" ? "選單" : "Menu" })).toBeInTheDocument();
      // The switch wrote ?lang= to the window URL, which would win over the next render's language.
      window.history.replaceState(null, "", "/");
      window.localStorage.clear();
      document.documentElement.className = "";
    });
  }

  it("AC-8.84 AC-8.86: off the wall the menu has no sort, and the photo page has it at the end of its toolbar", async () => {
    phoneViewport();
    const user = userEvent.setup();
    await renderSite(photos, { url: `/photo/${party.id}` });
    await screen.findByTestId("photo-details");
    const holder = document.querySelector<HTMLElement>("[data-phone-header]");
    expect(holder).not.toBeNull();
    if (!holder) return;
    const menuButton = within(holder).getByRole("button", { name: "選單" });
    expect(holder.lastElementChild).toBe(menuButton);
    await user.click(menuButton);
    expect(within(await screen.findByRole("menu")).getAllByRole("group")).toHaveLength(3);
  });
});

describe("captions under the photos", () => {
  const caption = (id: string) => within(document.querySelector<HTMLElement>(`[data-photo-id="${id}"]`) as HTMLElement).getByTestId("photo-caption");

  for (const lang of LANGS) {
    it(`AC-8.85: date at the left, title or tags at the right, and no band over the photo (${lang})`, async () => {
      phoneViewport();
      const r = await renderSite(photos, { lang, url: "/?year=2026" });
      await waitFor(() => {
        expect(wallIds()).toHaveLength(2);
      });
      const parts = (id: string) => [...caption(id).children].map((el) => el.textContent);
      // The language is applied just after the first render.
      await waitFor(() => {
        expect(parts(party.id)).toEqual([formatDay(party.takenAt, lang), lang === "en" ? "party, team" : "party，team"]);
      });
      expect(parts(titled.id)).toEqual([formatDay(titled.takenAt, lang), "Opening night"]);
      expect(document.querySelector(`[data-photo-id="${party.id}"] a`)).toHaveTextContent("");
      r.unmount();

      await renderSite(photos, { lang, url: "/?year=all" });
      await waitFor(() => {
        expect(wallIds()).toHaveLength(3);
      });
      expect(parts(party.id)[0]).toBe(formatDate(party.takenAt, lang));
      expect(parts(undated.id)).toEqual([lang === "en" ? "Unknown" : "未知", "scan"]);
    });
  }

  it("AC-8.85: touching the caption opens the photo", async () => {
    phoneViewport();
    const user = userEvent.setup();
    await renderSite(photos, { url: "/?year=2026" });
    await waitFor(() => {
      expect(wallIds()).toHaveLength(2);
    });
    await user.click(caption(party.id));
    await waitFor(() => {
      expect(location()).toBe(`/photo/${party.id}`);
    });
  });

  it("AC-8.85: with several columns the band stays and there is no caption line", async () => {
    installIntersectionObserver();
    await renderSite(photos, { url: "/?year=2026" });
    await waitFor(() => {
      expect(wallIds()).toHaveLength(2);
    });
    expect(screen.queryByTestId("photo-caption")).toBeNull();
    expect(document.querySelector(`[data-photo-id="${titled.id}"] a`)).toHaveTextContent("Opening night");
  });

  it("AC-8.85: the short date is the day as written, whatever the offset", () => {
    expect(formatDay("2026-12-18T23:30:00-11:00", "en")).toBe("Fri, Dec 18");
    expect(formatDay("2026-12-18T00:30:00+14:00", "zh-TW")).toMatch(/^12\/18.*週五/);
  });

  it("AC-8.85: the layout leaves the caption's room under each photo and keeps its ratio", () => {
    const { placements, height } = layoutMasonry([{ width: 4, height: 3 }, { width: 3, height: 4 }], 300, 1, 18, 26);
    expect(placements.map((p) => [p.top, p.height])).toEqual([[0, 225], [225 + 26 + 18, 400]]);
    expect(height).toBe(225 + 26 + 18 + 400 + 26);
  });
});

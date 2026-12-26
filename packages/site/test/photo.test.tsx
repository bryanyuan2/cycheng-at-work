import type { ReactElement } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { License, Photo } from "@gallery/shared";
import { ArrowLeftIcon, CloseIcon, exifSummary } from "@gallery/ui";
import { PHONE_QUERY } from "../src/gallery/phone-query.ts";
import { makePhoto, photoId } from "./fixtures.ts";
import { fakeSource, installIntersectionObserver, location, renderSite } from "./render.tsx";

const ID = photoId("main");

function photos(overrides: Partial<Photo> = {}): Photo[] {
  return [
    makePhoto({ id: photoId("a"), takenAt: "2024-08-01T09:00:00+08:00" }),
    makePhoto({ id: ID, takenAt: "2024-05-01T10:20:30+08:00", title: "Morning 早晨 <b>", description: "Line one\nline two", tags: ["cat", "台北"], ...overrides }),
    makePhoto({ id: photoId("b"), takenAt: "2024-02-01T09:00:00+08:00" }),
    makePhoto({ id: photoId("old"), takenAt: "2021-02-01T09:00:00+08:00" }),
    makePhoto({ id: photoId("hidden"), takenAt: "2024-03-01T09:00:00+08:00", hidden: true }),
  ];
}

async function openPhoto(list: Photo[] = photos(), options: Parameters<typeof renderSite>[1] = {}) {
  installIntersectionObserver();
  const r = await renderSite(list, { url: `/photo/${ID}`, ...options });
  await screen.findByTestId("photo-details");
  return r;
}

function jsonLd(): Record<string, unknown> {
  const el = document.querySelector('script[type="application/ld+json"]');
  return JSON.parse(el?.textContent ?? "{}") as Record<string, unknown>;
}

describe("EXIF summary", () => {
  it("AC-8.4: <date> · <camera> · <lens>, skipping missing fields with their separators (all 8 combinations)", () => {
    const date = { zh: "2024/5/1", en: "May 1, 2024" };
    const values = { takenAt: "2024-05-01T10:20:30+08:00", camera: "Fujifilm X-T5", lens: "XF35mmF1.4 R" };
    const absent = [undefined, null, "", "  "] as const;
    for (let mask = 0; mask < 8; mask++) {
      const has = { takenAt: (mask & 1) !== 0, camera: (mask & 2) !== 0, lens: (mask & 4) !== 0 };
      const missing = absent[mask % absent.length];
      const input = {
        takenAt: has.takenAt ? values.takenAt : missing,
        camera: has.camera ? values.camera : missing,
        lens: has.lens ? values.lens : missing,
      };
      for (const lang of ["zh-TW", "en"] as const) {
        const expected = [has.takenAt ? (lang === "en" ? date.en : date.zh) : null, has.camera ? values.camera : null, has.lens ? values.lens : null]
          .filter((x) => x !== null)
          .join(" · ");
        const out = exifSummary(input, lang);
        expect(out).toBe(expected);
        expect(out).not.toMatch(/undefined|null|·\s*·|^\s*·|·\s*$/);
      }
    }
  });
});

describe("single photo page", () => {
  it.each([
    { width: "phone", phone: true, size: "medium" },
    { width: "wider", phone: false, size: "large" },
  ])("AC-8.77: the main image is $size on a $width viewport, in the large image's box, and JSON-LD names the large one", async ({ phone, size }) => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: phone && query === PHONE_QUERY,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    try {
      await openPhoto();
      const img = screen.getByRole("img", { name: /Morning 早晨/ });
      expect(img).toHaveAttribute("src", `https://cdn.example.test/${size}/${ID}.webp`);
      expect(img).toHaveAttribute("width", "2048");
      expect(img).toHaveAttribute("height", "1365");
      expect(jsonLd().contentUrl).toBe(`https://cdn.example.test/large/${ID}.webp`);
    } finally {
      cleanup();
      vi.unstubAllGlobals();
    }
  });

  it("AC-8.8: a pasted link shows the photo, its EXIF summary and the button for the table, loading only index.json and that year", async () => {
    const { source } = await openPhoto();
    expect(screen.getByTestId("exif-summary")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "完整拍攝資訊" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Morning 早晨 <b>" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Morning 早晨/ })).toHaveAttribute("src", `https://cdn.example.test/large/${ID}.webp`);
    expect((source as ReturnType<typeof fakeSource>).calls).toEqual(["index.json", "photos-2024.json"]);
  });

  it("AC-8.34: after the date taken moves to another year, the old link still opens the same photo", async () => {
    const moved = photos({ takenAt: "2019-12-31T23:00:00+08:00" });
    const { source } = await openPhoto(moved);
    expect(screen.getByRole("heading", { name: "Morning 早晨 <b>" })).toBeInTheDocument();
    expect((source as ReturnType<typeof fakeSource>).calls).toEqual(["index.json", "photos-2019.json"]);
  });

  it("AC-8.10: an unknown id or a hidden photo shows a friendly not-found page with a link home", async () => {
    for (const id of [photoId("nope"), photoId("hidden"), "not-an-id"]) {
      installIntersectionObserver();
      const r = await renderSite(photos(), { url: `/photo/${id}` });
      expect(await screen.findByRole("heading", { name: "找不到這張相片" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "回到相片牆" })).toHaveAttribute("href", "/");
      r.unmount();
    }
    installIntersectionObserver();
    await renderSite(photos(), { url: "/map" });
    expect(await screen.findByRole("heading", { name: "找不到這個頁面" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "回到首頁" })).toHaveAttribute("href", "/");
  });

  it("the share page address with a trailing slash (/photo/<id>/ on GitHub Pages) renders the same photo page", async () => {
    await openPhoto(photos(), { url: `/photo/${ID}/` });
    expect(screen.getByRole("heading", { level: 1, name: "Morning 早晨 <b>" })).toBeInTheDocument();
    installIntersectionObserver();
    await renderSite(photos(), { url: `/photo/${photoId("hidden")}/` });
    expect(await screen.findByRole("heading", { name: "找不到這張相片" })).toBeInTheDocument();
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.11: the Share button copies the complete URL with the base path and shows the bottom-right toast (${lang})`, async () => {
      const user = userEvent.setup();
      const writeText = vi.fn(() => Promise.resolve());
      const share = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
      // Even where the Web Share API exists, the button copies (owner decision of 2026-12-25).
      Object.defineProperty(navigator, "share", { value: share, configurable: true });
      await openPhoto(photos(), { basename: "/gallery", lang });
      expect(screen.queryByRole("button", { name: lang === "en" ? "Copy link" : "複製連結" })).toBeNull();
      await user.click(screen.getByRole("button", { name: lang === "en" ? "Share" : "分享" }));
      expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/gallery/photo/${ID}`);
      expect(share).not.toHaveBeenCalled();
      const toast = await screen.findByText(lang === "en" ? "Shareable link copied" : "已複製可分享網址");
      // The toast viewport sits at the bottom right.
      const viewport = toast.closest("ol");
      expect(viewport?.className.split(/\s+/)).toEqual(expect.arrayContaining(["fixed", "bottom-4", "right-4"]));
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    });
  }

  it("AC-8.7: previous and next follow the order; the back button returns home for a pasted link", async () => {
    const user = userEvent.setup();
    await openPhoto();
    await user.click(screen.getByRole("button", { name: "下一張" }));
    await waitFor(() => {
      expect(location()).toBe(`/photo/${photoId("b")}`);
    });
    await user.click(screen.getByRole("button", { name: "上一張" }));
    await waitFor(() => {
      expect(location()).toBe(`/photo/${ID}`);
    });
    await user.click(screen.getByRole("button", { name: "上一張" }));
    await waitFor(() => {
      expect(location()).toBe(`/photo/${photoId("a")}`);
    });
    expect(screen.getByRole("button", { name: "上一張" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "回主頁" }));
    await waitFor(() => {
      expect(location()).toBe("/");
    });
  });

  it("AC-12.5: Left and Right go to the previous and next photo, Escape returns to the wall with its filters", async () => {
    const user = userEvent.setup();
    installIntersectionObserver();
    const first = await renderSite(photos(), { url: "/?tag=cat" });
    const link = await waitFor(() => {
      const a = document.querySelector<HTMLAnchorElement>(`[data-photo-id="${ID}"] a`);
      expect(a).not.toBeNull();
      return a as HTMLAnchorElement;
    });
    link.focus();
    await user.keyboard("{Enter}");
    await screen.findByTestId("photo-details");
    // Only one photo has "cat": the wall's filter limits previous and next.
    expect(screen.getByRole("button", { name: "下一張" })).toBeDisabled();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat");
    });
    first.unmount();

    installIntersectionObserver();
    const r = await renderSite(photos(), { url: "/" });
    await waitFor(() => {
      expect(document.querySelector(`[data-photo-id="${ID}"] a`)).not.toBeNull();
    });
    document.querySelectorAll<HTMLAnchorElement>(`[data-photo-id="${ID}"] a`).forEach((a) => {
      a.focus();
    });
    await user.keyboard("{Enter}");
    await screen.findByTestId("photo-details");
    await user.keyboard("{ArrowRight}");
    await waitFor(() => {
      expect(location()).toBe(`/photo/${photoId("b")}`);
    });
    await user.keyboard("{ArrowLeft}");
    await user.keyboard("{ArrowLeft}");
    await waitFor(() => {
      expect(location()).toBe(`/photo/${photoId("a")}`);
    });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(location()).toBe("/");
    });
    r.unmount();
  });

  it("AC-13.10: the owner's title, description and tags show as typed in both languages", async () => {
    for (const lang of ["zh-TW", "en"] as const) {
      const r = await openPhoto(photos(), { lang });
      expect(screen.getByRole("heading", { name: "Morning 早晨 <b>" })).toBeInTheDocument();
      expect(screen.getByText(/Line one/)).toHaveTextContent("Line one line two");
      const tags = screen.getByRole("region", { name: lang === "en" ? "Tags" : "標籤" });
      expect(within(tags).getByRole("button", { name: "台北" })).toBeInTheDocument();
      expect(within(tags).getByRole("button", { name: "cat" })).toBeInTheDocument();
      r.unmount();
    }
  });

  it("AC-8.49: an untitled photo shows its full id as heading, image alt text and JSON-LD name", async () => {
    for (const lang of ["zh-TW", "en"] as const) {
      const r = await openPhoto(photos({ title: "  " }), { lang });
      expect(ID).toHaveLength(32);
      expect(screen.getByRole("heading", { level: 1, name: ID })).toBeInTheDocument();
      expect(screen.getByRole("img", { name: new RegExp(`^${ID}\\b`) })).toBeInTheDocument();
      expect(jsonLd().name).toBe(ID);
      expect(screen.queryByText(/未命名|Untitled/)).toBeNull();
      r.unmount();
    }
  });

  it("guard: no URL in the rendered wall or photo page points to originals/", async () => {
    const r = await openPhoto();
    expect(document.documentElement.outerHTML).not.toMatch(/originals\//);
    r.unmount();
    installIntersectionObserver();
    await renderSite(photos());
    await screen.findAllByRole("link", { name: /拍攝於/ });
    expect(document.documentElement.outerHTML).not.toMatch(/originals\//);
  });
});

describe("license display", () => {
  const config = { creatorName: "Lin Mei", creatorUrl: "https://example.test/lin" };

  it("AC-14.5: short name, full name and author; the link goes to the deed in the site language", async () => {
    const zh = await openPhoto(photos(), { config });
    const area = screen.getByRole("region", { name: "授權" });
    const link = within(area).getByRole("link", { name: "CC BY-NC-SA 4.0" });
    expect(link).toHaveAttribute("href", "https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hant");
    expect(within(area).getByText("姓名標示-非商業性-相同方式分享 4.0 國際")).toBeInTheDocument();
    expect(within(area).getByRole("link", { name: "作者：Lin Mei" })).toHaveAttribute("href", config.creatorUrl);
    zh.unmount();
    await openPhoto(photos(), { config, lang: "en" });
    const en = screen.getByRole("region", { name: "License" });
    expect(within(en).getByRole("link", { name: "CC BY-NC-SA 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by-nc-sa/4.0/deed.en");
    expect(within(en).getByText("Attribution-NonCommercial-ShareAlike 4.0 International")).toBeInTheDocument();
    expect(within(en).getByText("By Lin Mei")).toBeInTheDocument();
  });

  it("AC-14.5: cc0 links to the public domain dedication", async () => {
    await openPhoto(photos({ license: "cc0" }), { config, lang: "en" });
    expect(screen.getByRole("link", { name: "CC0 1.0" })).toHaveAttribute("href", "https://creativecommons.org/publicdomain/zero/1.0/deed.en");
  });

  it("AC-14.6: the license link has rel=license and the JSON-LD license and creator match the page", async () => {
    await openPhoto(photos({ license: "by-sa" }), { config });
    const link = screen.getByRole("link", { name: "CC BY-SA 4.0" });
    expect(link).toHaveAttribute("rel", "license");
    const ld = jsonLd();
    expect(ld["@type"]).toBe("ImageObject");
    expect(ld.license).toBe(link.getAttribute("href"));
    expect(ld.creator).toEqual({ "@type": "Person", name: "Lin Mei", url: config.creatorUrl });
    expect(ld.creditText).toBe("Lin Mei");
    expect(screen.getByText("作者：Lin Mei")).toBeInTheDocument();
  });

  it("AC-14.7: an arr photo shows only All rights reserved, with no link", async () => {
    await openPhoto(photos({ license: "arr" }), { config });
    const area = screen.getByRole("region", { name: "授權" });
    expect(within(area).getByText("保留所有權利")).toBeInTheDocument();
    expect(within(area).queryAllByRole("link").filter((a) => a.getAttribute("rel") === "license")).toHaveLength(0);
    expect(document.querySelector('[rel="license"]')).toBeNull();
    expect(jsonLd().license).toBeUndefined();
  });

  it("AC-14.8: license names show in Chinese and English and short names are never translated", async () => {
    const all: License[] = ["by", "by-sa", "by-nc", "by-nc-sa", "by-nd", "by-nc-nd", "cc0"];
    const short = (l: License) => (l === "cc0" ? "CC0 1.0" : `CC ${l.toUpperCase()} 4.0`);
    for (const license of all) {
      for (const lang of ["zh-TW", "en"] as const) {
        const r = await openPhoto(photos({ license }), { config, lang });
        const area = screen.getByRole("region", { name: lang === "en" ? "License" : "授權" });
        expect(within(area).getByRole("link", { name: short(license) })).toBeInTheDocument();
        const text = area.textContent;
        expect(text).not.toMatch(/photo\.license\./);
        if (lang === "zh-TW") expect(text).toMatch(/[\u4e00-\u9fff]/);
        else expect(text).toMatch(/International|Public Domain/);
        r.unmount();
      }
    }
  });

  it("AC-14.9: without creatorName the author line is skipped, never blank or undefined", async () => {
    for (const cfg of [{}, { creatorName: "" }, { creatorName: "   ", creatorUrl: "https://example.test" }]) {
      const r = await openPhoto(photos(), { config: cfg });
      const area = screen.getByRole("region", { name: "授權" });
      expect(area.textContent).not.toMatch(/作者|undefined|null/);
      expect(within(area).getAllByRole("link")).toHaveLength(1);
      expect(jsonLd().creator).toBeUndefined();
      r.unmount();
    }
  });
});

/** Markup of an icon from @gallery/ui, to tell which icon a button shows. */
function iconMarkup(icon: ReactElement): string {
  const { container, unmount } = render(icon);
  const html = container.innerHTML;
  unmount();
  return html;
}

describe("return button (W4.2)", () => {
  it("AC-8.41: opened directly it reads 回主頁 / Back to gallery with the left arrow icon, not the close icon", async () => {
    const arrow = iconMarkup(<ArrowLeftIcon />);
    const close = iconMarkup(<CloseIcon />);
    for (const [lang, name] of [
      ["zh-TW", "回主頁"],
      ["en", "Back to gallery"],
    ] as const) {
      const r = await openPhoto(photos(), { lang });
      const button = screen.getByRole("button", { name });
      const svg = button.querySelector("svg");
      expect(svg?.outerHTML).toBe(arrow);
      expect(svg?.outerHTML).not.toBe(close);
      r.unmount();
    }
  });

  it("AC-8.41: opened from the wall it goes back in history to the filtered wall; opened directly it goes to /", async () => {
    const user = userEvent.setup();
    installIntersectionObserver();
    const wall = await renderSite(photos(), { url: "/?tag=cat&sort=oldest" });
    const link = await waitFor(() => {
      const a = document.querySelector<HTMLAnchorElement>(`[data-photo-id="${ID}"] a`);
      expect(a).not.toBeNull();
      return a as HTMLAnchorElement;
    });
    await user.click(link);
    await screen.findByTestId("photo-details");
    expect(location()).toBe(`/photo/${ID}`);
    await user.click(screen.getByRole("button", { name: "回到 2024 年相片" }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat&sort=oldest");
    });
    wall.unmount();

    await openPhoto();
    await user.click(screen.getByRole("button", { name: "回主頁" }));
    await waitFor(() => {
      expect(location()).toBe("/");
    });
  });
});

describe("default sort on the photo page (W4.2)", () => {
  /** One year; uploadedAt order (c, a, main, b) differs from date order (a, main, b, c). */
  function addedPhotos(): Photo[] {
    return [
      makePhoto({ id: photoId("a"), takenAt: "2024-08-01T09:00:00+08:00", uploadedAt: "2026-03-01T00:00:00.000Z", tags: ["cat"] }),
      makePhoto({ id: ID, takenAt: "2024-05-01T10:20:30+08:00", uploadedAt: "2026-02-01T00:00:00.000Z", tags: ["cat", "台北"] }),
      makePhoto({ id: photoId("b"), takenAt: "2024-02-01T09:00:00+08:00", uploadedAt: "2026-01-01T00:00:00.000Z", tags: ["cat"] }),
      makePhoto({ id: photoId("c"), takenAt: "2024-01-01T09:00:00+08:00", uploadedAt: "2026-04-01T00:00:00.000Z", tags: ["cat"] }),
    ];
  }

  async function openFromWall(url: string, lang: "zh-TW" | "en" = "zh-TW") {
    const user = userEvent.setup();
    installIntersectionObserver();
    const r = await renderSite(addedPhotos(), { url, lang });
    const link = await waitFor(() => {
      const a = document.querySelector<HTMLAnchorElement>(`[data-photo-id="${ID}"] a`);
      expect(a).not.toBeNull();
      return a as HTMLAnchorElement;
    });
    await user.click(link);
    await screen.findByTestId("photo-details");
    return { user, r };
  }

  it("AC-8.14: the photo page header has the language and theme menus but no sort menu", async () => {
    await openFromWall("/?sort=oldest");
    const header = screen.getByRole("banner");
    expect(within(header).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["語言", "切換主題"]);
  });

  it("AC-8.42: a tag clicked on the photo page returns to the wall with that tag and the wall's sort and year", async () => {
    for (const [wallUrl, expected] of [
      ["/?sort=oldest", "/?tag=cat&sort=oldest"],
      // Tags and the year are independent: the wall's year stays (AC-8.68, 2026-12-25).
      ["/?sort=added&year=all", "/?tag=cat&sort=added&year=all"],
      ["/?sort=added", "/?tag=cat&sort=added"],
      ["/", "/?tag=cat"],
    ] as const) {
      const { user, r } = await openFromWall(wallUrl);
      const tags = screen.getByRole("region", { name: "標籤" });
      await user.click(within(tags).getByRole("button", { name: "cat" }));
      await waitFor(() => {
        expect(location()).toBe(expected);
      });
      r.unmount();
    }
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.66: photo page tags are selected chips with the check icon, styled like the tag bar's selected chip (${lang})`, async () => {
      const { user } = await openFromWall("/", lang);
      const tags = screen.getByRole("region", { name: lang === "en" ? "Tags" : "標籤" });
      const chips = within(tags).getAllByRole("button");
      expect(chips.length).toBeGreaterThan(0);
      for (const chip of chips) {
        expect(chip).toHaveAttribute("aria-pressed", "true");
        expect(chip.querySelector("svg")).not.toBeNull();
      }
      const cat = within(tags).getByRole("button", { name: "cat" });
      const photoClass = cat.className;
      await user.click(cat);
      await waitFor(() => {
        expect(location()).toBe("/?tag=cat");
      });
      const bar = await screen.findByRole("toolbar", { name: lang === "en" ? "Filter by tag" : "依標籤篩選" });
      const selected = await within(bar).findByRole("button", { name: /^cat/, pressed: true });
      expect(photoClass).toBe(selected.className);
    });
  }

  it("AC-8.42: opened directly, a tag goes to the wall with the default sort and previous and next follow it", async () => {
    const user = userEvent.setup();
    let r = await openPhoto(addedPhotos());
    // Date taken, newest first (the default since 2026-12-25): a, main, b, c.
    await user.click(screen.getByRole("button", { name: "上一張" }));
    await waitFor(() => {
      expect(location()).toBe(`/photo/${photoId("a")}`);
    });
    expect(screen.getByRole("button", { name: "上一張" })).toBeDisabled();
    r.unmount();

    r = await openPhoto(addedPhotos());
    await user.click(screen.getByRole("button", { name: "下一張" }));
    await waitFor(() => {
      expect(location()).toBe(`/photo/${photoId("b")}`);
    });
    await user.click(screen.getByRole("button", { name: "下一張" }));
    await waitFor(() => {
      expect(location()).toBe(`/photo/${photoId("c")}`);
    });
    expect(screen.getByRole("button", { name: "下一張" })).toBeDisabled();
    r.unmount();

    await openPhoto(addedPhotos());
    const tags = screen.getByRole("region", { name: "標籤" });
    await user.click(within(tags).getByRole("button", { name: "台北" }));
    await waitFor(() => {
      expect(location()).toBe(`/?tag=${encodeURIComponent("台北")}`);
    });
  });
});

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Stats } from "@gallery/shared";
import en from "../../../locales/en.json";
import zh from "../../../locales/zh-TW.json";
import { axisValues, labelledDays } from "../src/stats/scale.ts";
import { makePhoto, photoId } from "./fixtures.ts";
import { installIntersectionObserver, location, renderSite } from "./render.tsx";

const [TITLED, DATED, UNDATED] = ["titled", "dated", "undated"].map(photoId) as [string, string, string];
const { sizes } = makePhoto();
const STATS: Stats = {
  through: "2027-01-10",
  daily: [
    { date: "2027-01-08", people: 12 },
    { date: "2027-01-09", people: 0 },
    { date: "2027-01-10", people: 1234 },
  ],
  ranks: {
    week: [{ id: DATED, people: 1234 }, { id: TITLED, people: 1 }],
    month: [{ id: TITLED, people: 7 }],
    all: [{ id: UNDATED, people: 5000 }, { id: TITLED, people: 8 }, { id: DATED, people: 2 }],
  },
  photos: {
    [TITLED]: { title: "Harbour", takenAt: "2024-05-01T10:00:00+08:00", dateSource: "exif", sizes },
    [DATED]: { title: "", takenAt: "2025-11-12T10:00:00+08:00", dateSource: "exif", sizes },
    [UNDATED]: { title: "", takenAt: "2026-01-01T10:00:00", dateSource: "file", sizes },
  },
};

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(Response.json(STATS)));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const phoneWidth = () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width"),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};
const entries = async () =>
  within(await screen.findByTestId("stats-photos"))
    .getAllByRole("link")
    .map((link) => [link.getAttribute("href"), link.textContent.replace(/\s+/g, " ").trim()]);

describe("statistics page", () => {
  it("AC-17.6: shows the last day covered and the photos with rank, name, count and link, in both languages", async () => {
    const first = await renderSite([], { url: "/stats" });
    expect(await screen.findByRole("heading", { level: 1, name: zh.stats.title })).toBeInTheDocument();
    expect(await entries()).toEqual([
      [`/photo/${DATED}`, "1 2025/11/12 1,234 人"],
      [`/photo/${TITLED}`, "2 Harbour 1 人"],
    ]);
    expect(screen.getByText("每天更新，資料到 2027/1/10")).toBeInTheDocument();
    first.unmount();
    await renderSite([], { url: "/stats", lang: "en" });
    expect(await entries()).toEqual([
      [`/photo/${DATED}`, "1 Nov 12, 2025 1,234 people"],
      [`/photo/${TITLED}`, "2 Harbour 1 person"],
    ]);
    expect(screen.getByText("Updated daily, through Jan 10, 2027")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/stats\.|\{\{/);
  });

  it("AC-17.6: the period buttons change the ranking and the URL, and the URL chooses the period", async () => {
    const user = userEvent.setup();
    const first = await renderSite([], { url: "/stats", lang: "en" });
    const group = await screen.findByRole("group", { name: en.stats.period.label });
    const pressed = () => within(group).getAllByRole("button").map((b) => b.getAttribute("aria-pressed"));
    expect(pressed()).toEqual(["true", "false", "false"]);
    await user.click(within(group).getByRole("button", { name: en.stats.period.all }));
    expect(pressed()).toEqual(["false", "false", "true"]);
    expect(location()).toBe("/stats?range=all");
    expect((await entries()).map(([, text]) => text)).toEqual(["1 Unknown 5,000 people", "2 Harbour 8 people", "3 Nov 12, 2025 2 people"]);
    await user.click(within(group).getByRole("button", { name: en.stats.period.week }));
    expect(location()).toBe("/stats");
    first.unmount();
    await renderSite([], { url: "/stats?range=30", lang: "en" });
    expect((await entries()).map(([, text]) => text)).toEqual(["1 Harbour 7 people"]);
  });

  it("AC-17.7: the trend is a line over every day with a table of the same values", async () => {
    await renderSite([], { url: "/stats", lang: "en" });
    const line = await screen.findByTestId("trend-line");
    const ys = (line.getAttribute("d") ?? "").slice(1).split("L").map((p) => Number(p.split(" ")[1]));
    expect(ys).toHaveLength(3);
    expect(ys[1]).toBeGreaterThan(ys[0] ?? Infinity); // 0 lies lowest
    expect(ys[0]).toBeGreaterThan(ys[2] ?? Infinity);
    const table = screen.getByRole("table", { name: en.stats.trend.title });
    expect(within(table).getAllByRole("row").map((r) => r.textContent)).toEqual(["Jan 8, 202712 views", "Jan 9, 20270 views", "Jan 10, 20271,234 views"]);
  });

  it("AC-17.7: pointing at a day or using the arrow keys shows its date and number", async () => {
    await renderSite([], { url: "/stats", lang: "en" });
    const chart = await screen.findByTestId("trend-chart");
    expect(screen.queryByTestId("trend-tip")).toBeNull();
    fireEvent.pointerMove(chart, { clientX: 0 });
    expect(screen.getByTestId("trend-tip")).toHaveTextContent("12 views Jan 8, 2027");
    fireEvent.pointerLeave(chart);
    expect(screen.queryByTestId("trend-tip")).toBeNull();
    act(() => {
      chart.focus();
    });
    fireEvent.keyDown(chart, { key: "Home" });
    fireEvent.keyDown(chart, { key: "ArrowRight" });
    expect(screen.getByTestId("trend-tip")).toHaveTextContent("0 views Jan 9, 2027");
    fireEvent.keyDown(chart, { key: "End" });
    fireEvent.keyDown(chart, { key: "ArrowRight" });
    expect(screen.getByTestId("trend-tip")).toHaveTextContent("1,234 views Jan 10, 2027");
  });

  it("AC-17.7: one single day is a point without a line", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ ...STATS, daily: STATS.daily.slice(0, 1) })));
    await renderSite([], { url: "/stats" });
    expect(await screen.findByTestId("trend-point")).toBeInTheDocument();
    expect(screen.queryByTestId("trend-line")).toBeNull();
  });

  it("AC-17.7: axis values are round, start at 0 and reach the maximum; date labels end with the last day", () => {
    expect(axisValues(0)).toEqual([0, 1]);
    expect(axisValues(3)).toEqual([0, 1, 2, 3]);
    expect(axisValues(245)).toEqual([0, 100, 200, 300]);
    expect(axisValues(1000)).toEqual([0, 500, 1000]);
    for (let max = 1; max < 3000; max += 7) {
      const values = axisValues(max);
      expect(values.at(-1), String(max)).toBeGreaterThanOrEqual(max);
      expect(values.length, String(max)).toBeLessThanOrEqual(5);
    }
    expect([...labelledDays(30, 290, 72)]).toEqual([29, 21, 13, 5]);
    expect([...labelledDays(1, 290, 72)]).toEqual([0]);
  });

  it("AC-17.7: phones get the photos without the trend, its heading and its table", async () => {
    phoneWidth();
    await renderSite([], { url: "/stats" });
    expect(await entries()).toHaveLength(2);
    expect(screen.queryByRole("heading", { name: zh.stats.trend.title })).toBeNull();
    expect(screen.queryByTestId("trend-chart")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("AC-17.8: without stats.json the page says so; with an empty period too", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 404 })));
    const first = await renderSite([], { url: "/stats" });
    expect(await screen.findByText(zh.stats.notReady)).toBeInTheDocument();
    expect(screen.getByRole("banner")).toBeInTheDocument();
    first.unmount();
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ ...STATS, ranks: { ...STATS.ranks, week: [] } })));
    await renderSite([], { url: "/stats" });
    expect(await screen.findByText(zh.stats.empty)).toBeInTheDocument();
  });

  it("AC-17.8: another failure or an invalid file shows the load error, and trying again loads the page", async () => {
    const user = userEvent.setup();
    for (const failure of [() => Promise.resolve(new Response(null, { status: 500 })), () => Promise.resolve(Response.json({ through: "x" })), () => Promise.reject(new Error("offline"))]) {
      fetchMock.mockImplementation(failure);
      const r = await renderSite([], { url: "/stats", lang: "en" });
      expect(await screen.findByRole("alert")).toHaveTextContent(en.site.loadFailed);
      expect(screen.getByRole("banner")).toBeInTheDocument();
      fetchMock.mockImplementation(() => Promise.resolve(Response.json(STATS)));
      await user.click(screen.getByRole("button", { name: en.common.retry }));
      expect(await entries()).toHaveLength(2);
      r.unmount();
    }
  });
});

describe("link to the statistics page", () => {
  it("AC-17.9: the header links to /stats on every page, between the contact links and the language menu", async () => {
    installIntersectionObserver();
    const photo = makePhoto();
    for (const url of ["/", `/photo/${photo.id}`, "/stats"]) {
      for (const lang of ["zh-TW", "en"] as const) {
        const bundle = lang === "en" ? en : zh;
        const r = await renderSite([photo], { url, lang });
        const banner = within(screen.getByRole("banner"));
        const link = banner.getByRole("link", { name: bundle.site.stats });
        expect(link).toHaveAttribute("href", "/stats");
        if (url === "/stats") expect(link).toHaveAttribute("aria-current", "page");
        else expect(link).not.toHaveAttribute("aria-current");
        expect(screen.getByTestId("contact-links").compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(link.compareDocumentPosition(banner.getByRole("button", { name: bundle.language.label })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        r.unmount();
        window.history.replaceState(null, "", "/");
      }
    }
  });

  it("AC-17.11: the wall and the photo page do not request stats.json; the statistics page does once", async () => {
    installIntersectionObserver();
    const photo = makePhoto();
    for (const url of ["/", `/photo/${photo.id}`]) {
      const r = await renderSite([photo], { url });
      expect(fetchMock.mock.calls.map(([u]) => u as string).filter((u) => u.includes("stats"))).toEqual([]);
      r.unmount();
    }
    await renderSite([photo], { url: "/stats" });
    await waitFor(() => {
      expect(fetchMock.mock.calls.map(([u]) => u as string)).toEqual(["/data/stats.json"]);
    });
  });
});

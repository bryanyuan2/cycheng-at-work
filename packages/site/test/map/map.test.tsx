import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { map as leafletMap } from "leaflet";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../locales/en.json";
import zh from "../../../../locales/zh-TW.json";
import { makePhoto, photoId } from "../fixtures.ts";
import { installIntersectionObserver, renderSite } from "../render.tsx";

const markers: [number, number][] = [];
const setView = vi.fn();

vi.mock("leaflet", () => {
  const layer = () => ({ addTo: vi.fn().mockReturnThis() });
  return {
    map: vi.fn(() => {
      const m = { setView: (...args: unknown[]) => { setView(...args); return m; }, remove: vi.fn(), addLayer: vi.fn() };
      return m;
    }),
    tileLayer: vi.fn(layer),
    circleMarker: vi.fn((latlng: [number, number]) => {
      markers.push(latlng);
      return layer();
    }),
  };
});

beforeEach(() => {
  markers.length = 0;
  setView.mockClear();
  vi.mocked(leafletMap).mockClear();
});

async function open(photo: ReturnType<typeof makePhoto>, url = `/photo/${photo.id}`, lang: "zh-TW" | "en" = "zh-TW") {
  installIntersectionObserver();
  return renderSite([photo], { url, lang });
}

describe("location map on the photo page", () => {
  it("AC-8.30: one marker at geoOverride when both are set, centered at zoom 13", async () => {
    await open(makePhoto({ id: photoId("a"), geo: { lat: 1, lng: 2 }, geoOverride: { lat: 35.68, lng: 139.69 } }));
    await screen.findByTestId("map");
    expect(markers).toEqual([[35.68, 139.69]]);
    expect(setView).toHaveBeenCalledWith([35.68, 139.69], 13);
    expect(vi.mocked(leafletMap).mock.calls[0]?.[1]).toMatchObject({ scrollWheelZoom: false });
  });

  it("AC-8.30: geo is used when there is no override", async () => {
    await open(makePhoto({ id: photoId("a"), geo: { lat: 25.033, lng: 121.565 } }));
    await screen.findByTestId("map");
    expect(markers).toEqual([[25.033, 121.565]]);
  });

  it("AC-8.30: a photo without a location shows no map", async () => {
    await open(makePhoto({ id: photoId("a") }));
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByTestId("map")).toBeNull();
    expect(markers).toHaveLength(0);
  });

  it("AC-8.30: the map is created once across a re-render (language switch)", async () => {
    const user = userEvent.setup();
    await open(makePhoto({ id: photoId("a"), geo: { lat: 25.033, lng: 121.565 } }));
    await screen.findByTestId("map");
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: zh.language.label }));
    await user.click(await screen.findByRole("menuitemradio", { name: "English" }));
    await screen.findByRole("heading", { name: "Location" });
    expect(leafletMap).toHaveBeenCalledTimes(1);
  });

  it("AC-8.30: there is no separate map page and no header map link", async () => {
    await open(makePhoto({ id: photoId("a"), geo: { lat: 1, lng: 2 } }), "/map", "en");
    expect(await screen.findByRole("heading", { name: en.site.notFound.title })).toBeInTheDocument();
    expect(screen.queryByTestId("map")).toBeNull();
    expect(screen.queryByRole("link", { name: en.nav.map })).toBeNull();
  });
});

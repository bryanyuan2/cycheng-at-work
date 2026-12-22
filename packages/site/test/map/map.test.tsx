import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { map as leafletMap } from "leaflet";
import { beforeEach, describe, expect, it, vi } from "vitest";
import zh from "../../../../locales/zh-TW.json";
import { makePhoto, photoId } from "../fixtures.ts";
import { location, renderSite } from "../render.tsx";

const markers: { latlng: [number, number]; handlers: Record<string, () => void> }[] = [];

vi.mock("leaflet", () => {
  const layer = () => ({ addTo: vi.fn().mockReturnThis() });
  return {
    map: vi.fn(() => ({ fitBounds: vi.fn(), setView: vi.fn(), remove: vi.fn() })),
    tileLayer: vi.fn(layer),
    latLngBounds: vi.fn((points: unknown) => points),
    circleMarker: vi.fn((latlng: [number, number]) => {
      const entry = { latlng, handlers: {} as Record<string, () => void> };
      markers.push(entry);
      const m = {
        on: (name: string, fn: () => void) => {
          entry.handlers[name] = fn;
          return m;
        },
        addTo: () => m,
      };
      return m;
    }),
  };
});

beforeEach(() => {
  markers.length = 0;
  vi.mocked(leafletMap).mockClear();
});

describe("map view", () => {
  it("AC-8.30: one marker per photo with a location (geoOverride first), none without; a click opens /photo/<id>", async () => {
    const photos = [
      makePhoto({ id: photoId("geo"), takenAt: "2024-08-01T09:00:00+08:00", geo: { lat: 25.033, lng: 121.565 } }),
      makePhoto({ id: photoId("over"), takenAt: "2023-05-01T09:00:00+08:00", geo: { lat: 1, lng: 2 }, geoOverride: { lat: 35.68, lng: 139.69 } }),
      makePhoto({ id: photoId("none"), takenAt: "2022-05-01T09:00:00+08:00" }),
      makePhoto({ id: photoId("hidden"), takenAt: "2024-03-01T09:00:00+08:00", hidden: true, geo: { lat: 9, lng: 9 } }),
    ];
    await renderSite(photos, { url: "/map" });
    await screen.findByTestId("map");
    expect(markers.map((m) => m.latlng)).toEqual([
      [25.033, 121.565],
      [35.68, 139.69],
    ]);
    markers[1]?.handlers.click?.();
    await waitFor(() => {
      expect(location()).toBe(`/photo/${photoId("over")}`);
    });
  });

  it("AC-8.30: with no located photo the empty text shows and no marker exists", async () => {
    await renderSite([makePhoto({ id: photoId("none") })], { url: "/map" });
    expect(await screen.findByText(zh.map.empty)).toBeInTheDocument();
    expect(markers).toHaveLength(0);
  });

  it("AC-8.30: the header has a map link", async () => {
    await renderSite([makePhoto()], { url: "/" });
    expect(screen.getByRole("link", { name: zh.nav.map })).toHaveAttribute("href", "/map");
  });

  it("AC-8.30: re-rendering the page (language switch) keeps the same Leaflet map", async () => {
    const user = userEvent.setup();
    await renderSite([makePhoto({ id: photoId("geo"), geo: { lat: 25.033, lng: 121.565 } })], { url: "/map" });
    await screen.findByTestId("map");
    expect(leafletMap).toHaveBeenCalledTimes(1);
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: zh.language.label }));
    await user.click(await screen.findByRole("menuitemradio", { name: "English" }));
    await screen.findByRole("heading", { name: "Photo map" });
    expect(leafletMap).toHaveBeenCalledTimes(1);
  });
});

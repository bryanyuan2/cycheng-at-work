import { useEffect, useRef } from "react";
import { circleMarker, latLngBounds, map as createMap, tileLayer } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng, Photo } from "@gallery/shared";

export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** Where a photo sits on the map: the manual override first, then the EXIF position. */
export function photoLocation(photo: Pick<Photo, "geo" | "geoOverride">): LatLng | undefined {
  return photo.geoOverride ?? photo.geo;
}

export interface MapViewProps {
  photos: readonly Photo[];
  label: string;
  onOpen: (id: string) => void;
}

/** Leaflet map with one marker per photo that has a location; clicking a marker opens the photo. */
export function MapView({ photos, label, onOpen }: MapViewProps) {
  const el = useRef<HTMLDivElement>(null);
  const open = useRef(onOpen);
  useEffect(() => {
    open.current = onOpen;
  });

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const map = createMap(node);
    tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    const points: [number, number][] = [];
    for (const photo of photos) {
      const at = photoLocation(photo);
      if (!at) continue;
      points.push([at.lat, at.lng]);
      circleMarker([at.lat, at.lng], { radius: 7, weight: 2, fillOpacity: 0.8 })
        .on("click", () => {
          open.current(photo.id);
        })
        .addTo(map);
    }
    if (points.length > 0) map.fitBounds(latLngBounds(points), { padding: [32, 32], maxZoom: 14 });
    else map.setView([0, 0], 2);
    return () => {
      map.remove();
    };
  }, [photos]);

  return <div ref={el} role="region" aria-label={label} data-testid="map" className="h-[70vh] w-full rounded-md border" />;
}

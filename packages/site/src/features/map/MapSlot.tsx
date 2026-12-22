import { useEffect, useRef } from "react";
import { circleMarker, map as createMap, tileLayer } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng, Photo } from "@gallery/shared";
import { useTranslation } from "@gallery/ui";

export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
export const MAP_ZOOM = 13;

/** Where a photo sits on the map: the manual override first, then the EXIF position. */
export function photoLocation(photo: Pick<Photo, "geo" | "geoOverride">): LatLng | undefined {
  return photo.geoOverride ?? photo.geo;
}

function LocationMap({ lat, lng, label }: LatLng & { label: string }) {
  const el = useRef<HTMLDivElement>(null);
  // Created once per location; a re-render with the same coordinates keeps the map.
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const map = createMap(node, { scrollWheelZoom: false }).setView([lat, lng], MAP_ZOOM);
    tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    circleMarker([lat, lng], { radius: 8, weight: 2, fillOpacity: 0.8 }).addTo(map);
    return () => {
      map.remove();
    };
  }, [lat, lng]);
  return <div ref={el} role="region" aria-label={label} data-testid="map" className="h-64 w-full rounded-md border" />;
}

/** Location map of the single photo page; renders nothing for a photo without a location. */
export function MapSlot({ photo }: { photo: Photo }) {
  const { t } = useTranslation();
  const at = photoLocation(photo);
  if (!at) return null;
  return (
    <section aria-label={t("map.location")} className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">{t("map.location")}</h2>
      <LocationMap lat={at.lat} lng={at.lng} label={t("map.location")} />
    </section>
  );
}

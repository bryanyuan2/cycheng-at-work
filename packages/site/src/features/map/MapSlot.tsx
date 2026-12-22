import { useEffect, useRef } from "react";
import { circleMarker, map as createMap, tileLayer } from "leaflet";
import "leaflet/dist/leaflet.css";
import "./map.css";
import type { LatLng, Photo } from "@gallery/shared";
import { useTranslation } from "@gallery/ui";

export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
export const MAP_ZOOM = 13;
/** Class of the map container; map.css styles it (and what is inside) in the dark theme only. */
export const MAP_CLASS = "site-map";
/** Class Leaflet puts on the marker's SVG path; map.css colors it with the map tokens in the dark theme. */
export const MARKER_CLASS = "site-map-marker";

/** Where a photo sits on the map: the manual override first, then the EXIF position. */
export function photoLocation(photo: Pick<Photo, "geo" | "geoOverride">): LatLng | undefined {
  return photo.geoOverride ?? photo.geo;
}

function LocationMap({ lat, lng, label }: LatLng & { label: string }) {
  const el = useRef<HTMLDivElement>(null);
  // Created once per location; a re-render with the same coordinates (a language or theme switch) keeps the map.
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const map = createMap(node, { scrollWheelZoom: false }).setView([lat, lng], MAP_ZOOM);
    tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    circleMarker([lat, lng], { radius: 8, weight: 2, fillOpacity: 0.8, className: MARKER_CLASS }).addTo(map);
    return () => {
      map.remove();
    };
  }, [lat, lng]);
  return <div ref={el} role="region" aria-label={label} data-testid="map" className={`${MAP_CLASS} h-64 w-full rounded-md border`} />;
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

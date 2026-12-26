// The Leaflet map itself. Imported only through React.lazy (MapSlot.tsx), so Leaflet and its CSS stay
// out of the main bundle (AC-8.76).
import { useEffect, useRef } from "react";
import { circleMarker, map as createMap, tileLayer } from "leaflet";
import "leaflet/dist/leaflet.css";
import "./map.css";
import type { LatLng } from "@gallery/shared";
import { MAP_BOX_CLASS, MAP_ZOOM, MARKER_CLASS, TILE_ATTRIBUTION, TILE_URL } from "./map-config.ts";

export function LocationMap({ lat, lng, label }: LatLng & { label: string }) {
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
  return <div ref={el} role="region" aria-label={label} data-testid="map" className={MAP_BOX_CLASS} />;
}

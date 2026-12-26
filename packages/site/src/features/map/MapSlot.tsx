import { lazy, Suspense } from "react";
import type { LatLng, Photo } from "@gallery/shared";
import { useTranslation } from "@gallery/ui";
import { MAP_BOX_CLASS } from "./map-config.ts";

/** Holds the map's place while Leaflet loads, and stays when it cannot be loaded. */
function MapPlaceholder() {
  return <div data-testid="map-placeholder" aria-hidden="true" className={MAP_BOX_CLASS} />;
}

// Leaflet is loaded only for a photo with a location. A chunk that is gone after a redeploy leaves
// the empty box instead of breaking the photo page.
const LocationMap = lazy(() =>
  import("./LocationMap.tsx").then(
    (m) => ({ default: m.LocationMap }),
    () => ({ default: MapPlaceholder }),
  ),
);

/** Where a photo sits on the map: the manual override first, then the EXIF position. */
export function photoLocation(photo: Pick<Photo, "geo" | "geoOverride">): LatLng | undefined {
  return photo.geoOverride ?? photo.geo;
}

/** Location map of the single photo page; renders nothing for a photo without a location. */
export function MapSlot({ photo }: { photo: Photo }) {
  const { t } = useTranslation();
  const at = photoLocation(photo);
  if (!at) return null;
  return (
    <section aria-label={t("map.location")} className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">{t("map.location")}</h2>
      <Suspense fallback={<MapPlaceholder />}>
        <LocationMap lat={at.lat} lng={at.lng} label={t("map.location")} />
      </Suspense>
    </section>
  );
}

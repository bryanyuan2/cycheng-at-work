import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "@gallery/ui";
import { useGallery } from "../../data/context.tsx";
import { Loading, LoadError } from "../../layout/status.tsx";
import { MapView, photoLocation } from "./MapView.tsx";

/** `/map`: loads every year, then shows the public photos that have a location. */
export function MapPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { store, snapshot } = useGallery();
  const { index } = snapshot;
  const years = useMemo(() => index?.years.map((y) => y.year) ?? [], [index]);

  useEffect(() => {
    if (years.length > 0) void store.ensureYears(years);
  }, [years, store]);

  const photos = useMemo(() => years.flatMap((y) => snapshot.years.get(y) ?? []), [years, snapshot.years]);

  // Stable between renders, so a re-render (for example a language switch) keeps the Leaflet map and its view.
  const located = useMemo(() => photos.filter((p) => !p.hidden && photoLocation(p)), [photos]);

  if (snapshot.indexStatus === "error") {
    return (
      <LoadError
        onRetry={() => {
          void store.loadIndex();
        }}
      />
    );
  }
  if (!index) return <Loading />;
  const pending = years.some((y) => !snapshot.years.has(y) && !snapshot.failed.has(y));
  if (pending) return <Loading />;
  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
      <h1 className="text-xl font-semibold">{t("map.title")}</h1>
      {snapshot.failed.size > 0 ? (
        <LoadError
          partial
          onRetry={() => {
            void store.ensureYears([...snapshot.failed]);
          }}
        />
      ) : null}
      {located.length === 0 ? (
        <p className="text-muted-foreground">{t("map.empty")}</p>
      ) : (
        <MapView
          photos={located}
          label={t("map.title")}
          onOpen={(id) => {
            void navigate(`/photo/${id}`);
          }}
        />
      )}
    </section>
  );
}

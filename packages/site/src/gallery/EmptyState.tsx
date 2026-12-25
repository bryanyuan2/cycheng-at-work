import { Button, useTranslation } from "@gallery/ui";
import { CameraSlot, FilterBox } from "../layout/NotFound.tsx";
import type { Filters } from "./filters.ts";

/**
 * Shown in the photo area when nothing matches (AC-8.21): since the owner decision of
 * 2026-12-25 it takes the not-found page's look: the pixel camera, the message, the current
 * filters as chips (choosing one removes that condition) and a "Clear filters" button.
 */
export function EmptyState({ filters, onChange, onClear }: { filters: Filters; onChange: (next: Filters) => void; onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 py-10 text-center sm:py-16">
      <CameraSlot />
      <h2 className="text-2xl font-semibold">{t("gallery.empty.title")}</h2>
      <p className="max-w-xl text-muted-foreground">{t("gallery.empty.description")}</p>
      <FilterBox filters={filters} onChange={onChange} />
      <Button onClick={onClear}>{t("gallery.empty.clear")}</Button>
    </div>
  );
}

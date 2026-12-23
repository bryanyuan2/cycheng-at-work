import { Button, useLanguage, useTranslation } from "@gallery/ui";
import { UNKNOWN_YEAR, type Filters } from "./filters.ts";
import { licenseLabel } from "./labels.ts";

const LIST_LOCALE = { "zh-TW": "zh-TW", en: "en-US" } as const;

/** Shown when nothing matches: the current conditions and a "Clear filters" button (AC-8.21). */
export function EmptyState({ filters, onClear }: { filters: Filters; onClear: () => void }) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const parts = [
    ...filters.tags,
    ...(filters.year === undefined ? [] : [filters.year === UNKNOWN_YEAR ? t("gallery.years.unknown") : String(filters.year)]),
    ...(filters.camera ? [filters.camera] : []),
    ...(filters.lens ? [filters.lens] : []),
    ...(filters.license ? [licenseLabel(t, filters.license)] : []),
  ];
  const conditions = new Intl.ListFormat(LIST_LOCALE[lang], { type: "conjunction" }).format(parts);
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-3 py-16 text-center">
      <p className="text-lg font-semibold">{t("gallery.empty.title")}</p>
      <p className="text-muted-foreground">{t("gallery.empty.description")}</p>
      {parts.length > 0 ? <p className="text-sm text-muted-foreground">{t("gallery.empty.conditions", { conditions })}</p> : null}
      <Button onClick={onClear}>{t("gallery.empty.clear")}</Button>
    </div>
  );
}

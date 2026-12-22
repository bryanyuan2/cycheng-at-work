import { Dropdown, useTranslation } from "@gallery/ui";
import { SortIcon } from "../layout/icons.tsx";
import { SORTS, type SortKey } from "./filters.ts";
import { sortLabel } from "./labels.ts";

function isSort(v: string): v is SortKey {
  return (SORTS as readonly string[]).includes(v);
}

/** Sort menu; on phones only its icon shows, so it never leaves the tag bar's row. */
export function SortMenu({ value, onChange }: { value: SortKey; onChange: (sort: SortKey) => void }) {
  const { t } = useTranslation();
  return (
    <Dropdown
      aria-label={t("gallery.sort.label")}
      label={
        <>
          <SortIcon />
          <span className="hidden md:inline">{sortLabel(t, value)}</span>
        </>
      }
      options={SORTS.map((s) => ({ value: s, label: sortLabel(t, s) }))}
      value={value}
      onValueChange={(v) => {
        if (isSort(v)) onChange(v);
      }}
    />
  );
}

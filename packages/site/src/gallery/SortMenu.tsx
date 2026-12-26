import { Dropdown, SortIcon, useTranslation } from "@gallery/ui";
import { SORTS, isSort, type SortKey } from "./filters.ts";
import { shortSortLabel, sortLabel } from "./labels.ts";

/** Sort menu of the wall: in the filter row; phones have it in their menu (AC-8.14, AC-8.84); below `lg` only its icon shows. */
export function SortMenu({ value, onChange, className }: { value: SortKey; onChange: (sort: SortKey) => void; className?: string }) {
  const { t } = useTranslation();
  return (
    <Dropdown
      {...(className === undefined ? {} : { className })}
      aria-label={t("gallery.sort.label")}
      label={
        <>
          <SortIcon />
          <span className="hidden whitespace-nowrap lg:inline">{shortSortLabel(t, value)}</span>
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

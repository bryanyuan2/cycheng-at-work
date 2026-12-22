// Filters (year, tag, no tags, hidden) and the selection controls of the current results.

import { Button, Checkbox, Dropdown, useTranslation } from "@gallery/ui";
import type { Filters } from "../filters.ts";

const ALL = "";

export interface FilterBarProps {
  filters: Filters;
  years: readonly number[];
  tags: readonly string[];
  resultCount: number;
  selectedCount: number;
  onChange: (filters: Filters) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
}

export function FilterBar({ filters, years, tags, resultCount, selectedCount, onChange, onSelectAll, onClearSelection }: FilterBarProps) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t("admin.filter.label")} className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Dropdown
        aria-label={t("admin.filter.year")}
        label={filters.year === null ? t("admin.filter.allYears") : String(filters.year)}
        options={[{ value: ALL, label: t("admin.filter.allYears") }, ...years.map((y) => ({ value: String(y), label: String(y) }))]}
        value={filters.year === null ? ALL : String(filters.year)}
        onValueChange={(v) => {
          onChange({ ...filters, year: v === ALL ? null : Number(v) });
        }}
      />
      <Dropdown
        aria-label={t("admin.filter.tag")}
        label={filters.tag ?? t("admin.filter.allTags")}
        options={[{ value: ALL, label: t("admin.filter.allTags") }, ...tags.map((tag) => ({ value: tag, label: tag }))]}
        value={filters.tag ?? ALL}
        onValueChange={(v) => {
          onChange({ ...filters, tag: v === ALL ? null : v });
        }}
        className="max-w-48 truncate"
      />
      <Checkbox
        checked={filters.untagged}
        onCheckedChange={(v) => {
          onChange({ ...filters, untagged: v });
        }}
        label={t("admin.filter.untagged")}
      />
      <Checkbox
        checked={filters.hidden}
        onCheckedChange={(v) => {
          onChange({ ...filters, hidden: v });
        }}
        label={t("admin.filter.hidden")}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={onSelectAll} disabled={resultCount === 0} className="h-auto min-h-8 whitespace-normal">
          {t("admin.selection.selectAllInFilter", { count: resultCount })}
        </Button>
        {selectedCount > 0 ? (
          <>
            <span className="text-sm" aria-live="polite">
              {t("admin.selection.count", { count: selectedCount })}
            </span>
            <Button size="sm" variant="ghost" onClick={onClearSelection}>
              {t("admin.selection.clear")}
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}

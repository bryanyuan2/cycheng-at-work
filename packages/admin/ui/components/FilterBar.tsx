// Filters, laid out like the site's (FR-7, FR-8.1): a tag bar of chips with counts and a "More"
// menu, a "Filter" button on its right opening a side panel with year, no tags and hidden, and
// the selection controls of the current results below.

import { useState } from "react";
import { Button, CheckIcon, Checkbox, Dropdown, FilterIcon, SidePanel, TagChip, useTranslation } from "@gallery/ui";
import { hasPanelFilters } from "../filters.ts";
import type { Filters } from "../filters.ts";

const ALL = "";

export interface TagCount {
  name: string;
  count: number;
}

export interface FilterBarProps {
  filters: Filters;
  years: readonly number[];
  /** Every tag with its photo count, most used first. */
  tagCounts: readonly TagCount[];
  /** Tags shown as chips; the rest go into "More". */
  featured: readonly string[];
  resultCount: number;
  selectedCount: number;
  onChange: (filters: Filters) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
}

interface TagBarProps {
  tagCounts: readonly TagCount[];
  featured: readonly string[];
  selected: readonly string[];
  onChange: (tags: string[]) => void;
}

/** "All", the featured tags with counts, selected tags that are not featured, and "More". */
function TagBar({ tagCounts, featured, selected, onChange }: TagBarProps) {
  const { t } = useTranslation();
  const counts = new Map(tagCounts.map((x) => [x.name, x.count]));
  const shown = [...featured, ...selected.filter((s) => !featured.includes(s))];
  const more = tagCounts.filter((x) => !shown.includes(x.name));
  const toggle = (tag: string) => {
    onChange(selected.includes(tag) ? selected.filter((s) => s !== tag) : [...selected, tag]);
  };
  return (
    <div
      role="toolbar"
      aria-label={t("admin.filter.tagBar")}
      className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1 [scrollbar-width:thin]"
    >
      <TagChip
        label={t("admin.filter.allTags")}
        selected={selected.length === 0}
        icon={<CheckIcon />}
        onClick={() => {
          onChange([]);
        }}
      />
      {shown.map((tag) => (
        <TagChip
          key={tag}
          label={tag}
          count={counts.get(tag) ?? 0}
          selected={selected.includes(tag)}
          icon={<CheckIcon />}
          onClick={() => {
            toggle(tag);
          }}
        />
      ))}
      {more.length > 0 ? (
        <Dropdown
          className="h-8 shrink-0 rounded-full"
          aria-label={t("admin.filter.more")}
          label={t("admin.filter.more")}
          options={more.map((x) => ({ value: x.name, label: `${x.name} (${x.count})` }))}
          value=""
          onValueChange={toggle}
        />
      ) : null}
    </div>
  );
}

export function FilterBar({ filters, years, tagCounts, featured, resultCount, selectedCount, onChange, onSelectAll, onClearSelection }: FilterBarProps) {
  const { t } = useTranslation();
  const [panelOpen, setPanelOpen] = useState(false);
  const panelActive = hasPanelFilters(filters);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <TagBar
          tagCounts={tagCounts}
          featured={featured}
          selected={filters.tags}
          onChange={(tags) => {
            onChange({ ...filters, tags });
          }}
        />
        <Button
          variant={panelActive ? "default" : "outline"}
          aria-label={t("admin.filter.open")}
          className="shrink-0"
          onClick={() => {
            setPanelOpen(true);
          }}
        >
          <FilterIcon />
          <span className="hidden md:inline">{t("admin.filter.open")}</span>
        </Button>
      </div>
      <div role="group" aria-label={t("admin.selection.label")} className="flex flex-wrap items-center gap-2">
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
      <SidePanel open={panelOpen} onOpenChange={setPanelOpen} title={t("admin.filter.title")}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t("admin.filter.year")}</span>
            <Dropdown
              aria-label={t("admin.filter.year")}
              className="w-full justify-between"
              label={filters.year === null ? t("admin.filter.allYears") : String(filters.year)}
              options={[{ value: ALL, label: t("admin.filter.allYears") }, ...years.map((y) => ({ value: String(y), label: String(y) }))]}
              value={filters.year === null ? ALL : String(filters.year)}
              onValueChange={(v) => {
                onChange({ ...filters, year: v === ALL ? null : Number(v) });
              }}
            />
          </div>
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
          <Button
            variant="outline"
            disabled={!panelActive}
            onClick={() => {
              onChange({ ...filters, year: null, untagged: false, hidden: false });
            }}
          >
            {t("admin.filter.clear")}
          </Button>
        </div>
      </SidePanel>
    </div>
  );
}

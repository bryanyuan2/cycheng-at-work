// Filters, laid out like the site's (FR-7, FR-8.1): a tag bar of chips with counts and a "More"
// menu. A second row lists the owner's common tags on the same tag filter, ending with the "Add
// common tag" control; a third is the year row (years, Unfiled, Filed, Hidden); the selection controls
// of the current results come last.

import { Button, CheckIcon, Dropdown, TagChip, useTranslation } from "@gallery/ui";
import type { FilingCounts, Filters, YearCounts } from "../filters.ts";
import { CommonTagAdd, CommonTagFilterChips } from "./CommonTags.tsx";
import type { CommonTagCount } from "./CommonTags.tsx";
import { YearRow } from "./YearRow.tsx";

export interface TagCount {
  name: string;
  count: number;
}

export interface FilterBarProps {
  filters: Filters;
  years: YearCounts;
  /** Filed and unfiled counts over all photos (W4.92). */
  filing: FilingCounts;
  /** Every tag with its photo count, most used first. */
  tagCounts: readonly TagCount[];
  /** Tags shown as chips; the rest go into "More". */
  featured: readonly string[];
  /** Common tags with their counts, in display order (0-photo tags last). */
  commonTags: readonly CommonTagCount[];
  /** Existing tags, offered when adding a common tag. */
  tagSuggestions: readonly string[];
  /** Adds a common tag (an undoable edit); false when it failed. */
  onAddCommonTag: (tag: string) => boolean;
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
      className="flex min-w-0 flex-1 items-center gap-2 overflow-x-scroll py-1 [scrollbar-width:thin]"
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

export function FilterBar({
  filters,
  years,
  filing,
  tagCounts,
  featured,
  commonTags,
  tagSuggestions,
  onAddCommonTag,
  resultCount,
  selectedCount,
  onChange,
  onSelectAll,
  onClearSelection,
}: FilterBarProps) {
  const { t } = useTranslation();
  const toggleTag = (tag: string) => {
    onChange({ ...filters, tags: filters.tags.includes(tag) ? filters.tags.filter((s) => s !== tag) : [...filters.tags, tag] });
  };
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
      </div>
      <div
        role="toolbar"
        aria-label={t("admin.commonTags.title")}
        className="flex min-w-0 items-center gap-2 overflow-x-scroll py-1 [scrollbar-width:thin]"
      >
        <span aria-hidden="true" className="shrink-0 whitespace-nowrap text-sm text-muted-foreground">
          {t("admin.commonTags.title")}
        </span>
        <CommonTagFilterChips items={commonTags} selected={filters.tags} onToggle={toggleTag} />
        <CommonTagAdd suggestions={tagSuggestions} onAdd={onAddCommonTag} />
      </div>
      <YearRow filters={filters} counts={years} filing={filing} onChange={onChange} />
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
    </div>
  );
}

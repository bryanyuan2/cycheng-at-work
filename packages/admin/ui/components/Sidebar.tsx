// The filter sidebar (W4.93, AC-7.21, AC-7.26): what is left to organize first, then photos, common
// tags with a search over every tag, and years. One label is on at a time; only the
// "To do" entries can be on together, with or without a label. Counts are over all photos and do not follow
// the filters. Below `lg` the sidebar is folded behind a button that names the current filter.

import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Button, Input, cn, useTranslation } from "@gallery/ui";
import { hasFilters, isLabel, NO_FILTERS, toggleLabel, toggleTodo } from "../filters.ts";
import type { FilingCounts, Filters, Label, Todo, YearCounts } from "../filters.ts";

/** Years listed before "Show all". */
export const RECENT_YEARS = 4;

export interface TagCount {
  name: string;
  count: number;
}

export interface SidebarProps {
  filters: Filters;
  /** All photos, hidden ones included. */
  total: number;
  hiddenCount: number;
  years: YearCounts;
  filing: FilingCounts;
  /** The tags listed without a search: the common tags, or the featured ones without any. */
  listedTags: readonly TagCount[];
  /** Every tag in use and every common tag, most used first. */
  allTags: readonly TagCount[];
  /** The current filter in words, for the folded sidebar's button. */
  current: string;
  onChange: (filters: Filters) => void;
  onManageTags: () => void;
}

interface EntryProps {
  label: string;
  count: number;
  selected: boolean;
  onClick: () => void;
}

function Entry({ label, count, selected, onClick }: EntryProps) {
  return (
    <li>
      <Button
        size="sm"
        variant={selected ? "default" : "ghost"}
        aria-pressed={selected}
        className={cn("h-9 w-full justify-between gap-3 text-left font-normal", selected && "font-semibold hover:shadow-none")}
        onClick={onClick}
      >
        <span className="min-w-0 truncate" title={label}>
          {label}
        </span>
        <span className={cn("shrink-0 tabular-nums", !selected && "text-muted-foreground")}>{count}</span>
      </Button>
    </li>
  );
}

function Group({ label, action, children }: { label: string; action?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-1">
      <div className="flex min-h-7 items-center justify-between gap-2 px-3">
        <h2 id={id} className="text-xs font-semibold text-muted-foreground">
          {label}
        </h2>
        {action}
      </div>
      {children}
    </div>
  );
}

const moreClass = "h-9 w-full justify-start text-left text-primary";

export function Sidebar(props: SidebarProps) {
  const { filters, total, hiddenCount, years, filing, listedTags, allTags, current, onChange, onManageTags } = props;
  const { t } = useTranslation();
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [everyTag, setEveryTag] = useState(false);
  const [everyYear, setEveryYear] = useState(false);

  const { label } = filters;
  const tag = label?.kind === "tag" ? label.tag : null;
  const pick = (value: Label) => {
    onChange(toggleLabel(filters, value));
  };
  const toggle = (value: Todo) => {
    onChange(toggleTodo(filters, value));
  };

  const term = search.trim().toLowerCase();
  const counts = new Map(allTags.map((x) => [x.name, x.count]));
  // A selected tag always stays in view, also when it is not a common tag.
  const extra = tag === null || listedTags.some((x) => x.name === tag) ? [] : [{ name: tag, count: counts.get(tag) ?? 0 }];
  const tags = term !== "" ? allTags.filter((x) => x.name.toLowerCase().includes(term)) : everyTag ? allTags : [...extra, ...listedTags];
  const shownYears = everyYear ? years.years : years.years.filter((y, i) => i < RECENT_YEARS || isLabel(filters, { kind: "year", year: y.year }));

  return (
    <nav
      aria-label={t("admin.sidebar.label")}
      className="shrink-0 border-b border-border lg:w-62 lg:overflow-y-auto lg:border-b-0 lg:border-r [scrollbar-width:thin]"
    >
      <div className="px-4 py-2 lg:hidden">
        <Button
          variant="outline"
          aria-expanded={open}
          aria-controls={bodyId}
          className="h-auto min-h-10 w-full justify-start whitespace-normal text-left"
          onClick={() => {
            setOpen(!open);
          }}
        >
          {t("admin.sidebar.toggle", { current })}
        </Button>
      </div>
      <div id={bodyId} data-sidebar-body="" className={cn("flex-col gap-4 px-2 py-3 lg:flex", open ? "flex" : "hidden")}>
        <Group label={t("admin.sidebar.todo")}>
          <ul>
            <Entry
              label={t("admin.filing.unfiled")}
              count={filing.unfiled}
              selected={filters.todo.includes("unfiled")}
              onClick={() => {
                toggle("unfiled");
              }}
            />
            {years.unknown > 0 ? (
              <Entry
                label={t("admin.years.unknown")}
                count={years.unknown}
                selected={filters.todo.includes("unknownYear")}
                onClick={() => {
                  toggle("unknownYear");
                }}
              />
            ) : null}
          </ul>
        </Group>

        <Group label={t("admin.sidebar.photos")}>
          <ul>
            <Entry
              label={t("admin.sidebar.all")}
              count={total}
              selected={!hasFilters(filters)}
              onClick={() => {
                onChange(NO_FILTERS);
              }}
            />
            <Entry
              label={t("admin.filing.filed")}
              count={filing.filed}
              selected={isLabel(filters, { kind: "filed" })}
              onClick={() => {
                pick({ kind: "filed" });
              }}
            />
            <Entry
              label={t("admin.filter.hidden")}
              count={hiddenCount}
              selected={isLabel(filters, { kind: "hidden" })}
              onClick={() => {
                pick({ kind: "hidden" });
              }}
            />
          </ul>
        </Group>

        <Group
          label={t("admin.commonTags.title")}
          action={
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-primary" onClick={onManageTags}>
              {t("admin.sidebar.manage")}
            </Button>
          }
        >
          <Input
            type="search"
            value={search}
            aria-label={t("admin.sidebar.searchTags", { count: allTags.length })}
            placeholder={t("admin.sidebar.searchTags", { count: allTags.length })}
            autoComplete="off"
            className="h-9"
            onChange={(e) => {
              setSearch(e.currentTarget.value);
            }}
          />
          <ul>
            {tags.map((x) => (
              <Entry
                key={x.name}
                label={x.name}
                count={x.count}
                selected={x.name === tag}
                onClick={() => {
                  pick({ kind: "tag", tag: x.name });
                }}
              />
            ))}
          </ul>
          {term !== "" && tags.length === 0 ? (
            <p role="status" className="px-3 py-1 text-sm text-muted-foreground">
              {t("admin.sidebar.noTagFound")}
            </p>
          ) : null}
          {term === "" && allTags.length > listedTags.length ? (
            <Button
              size="sm"
              variant="ghost"
              className={moreClass}
              onClick={() => {
                setEveryTag(!everyTag);
              }}
            >
              {everyTag ? t("admin.sidebar.fewerTags") : t("admin.sidebar.allTags", { count: allTags.length })}
            </Button>
          ) : null}
        </Group>

        <Group label={t("admin.years.label")}>
          <ul>
            {shownYears.map(({ year, count }) => (
              <Entry
                key={year}
                label={String(year)}
                count={count}
                selected={isLabel(filters, { kind: "year", year })}
                onClick={() => {
                  pick({ kind: "year", year });
                }}
              />
            ))}
          </ul>
          {years.years.length > RECENT_YEARS ? (
            <Button
              size="sm"
              variant="ghost"
              className={moreClass}
              onClick={() => {
                setEveryYear(!everyYear);
              }}
            >
              {everyYear ? t("admin.years.showFewer") : t("admin.years.showAll", { count: years.years.length })}
            </Button>
          ) : null}
        </Group>
      </div>
    </nav>
  );
}

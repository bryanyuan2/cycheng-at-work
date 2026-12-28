import { useMemo, useState } from "react";
import type { GalleryIndex } from "@gallery/shared";
import { ChevronRightIcon, Dropdown, useTranslation } from "@gallery/ui";
import { calendarYear, calendarYears } from "./calendar.ts";
import type { Filters } from "./filters.ts";
import { YearCalendar } from "./YearCalendar.tsx";

/** A chevron pointing down, turned up while open: the ui package's right chevron, rotated. */
export function CalendarChevron({ up = false }: { up?: boolean }) {
  return <ChevronRightIcon className={`shrink-0 transition-transform motion-reduce:transition-none ${up ? "-rotate-90" : "rotate-90"}`} />;
}

export interface PhotoCalendarProps {
  /** Id of the box, named by the toggle button's `aria-controls`. */
  id: string;
  open: boolean;
  index: Pick<GalleryIndex, "years"> & Partial<Pick<GalleryIndex, "undatedCount">>;
  filters: Pick<Filters, "year" | "date">;
  /** Called with the chosen day (`YYYY-MM-DD`); the page toggles the day filter. */
  onSelectDate: (date: string) => void;
}

/**
 * The photo calendar box (FR-8.1, AC-8.55 to 8.58), between the year row and the photo area.
 * While collapsed the box is `hidden` and empty, so it requests nothing. Below sm it never shows
 * (AC-8.73): phones get no calendar.
 */
export function PhotoCalendar({ id, open, index, filters, onSelectDate }: PhotoCalendarProps) {
  return (
    <div id={id} hidden={!open} data-testid="photo-calendar" className="mx-auto w-full max-w-screen-2xl px-4 pb-3 max-sm:hidden">
      {open ? <CalendarBody index={index} filters={filters} onSelectDate={onSelectDate} /> : null}
    </div>
  );
}

/** The wall's calendar: a bordered box with a year menu, following the filters (AC-8.57). */
function CalendarBody({ index, filters, onSelectDate }: Omit<PhotoCalendarProps, "id" | "open">) {
  const { t } = useTranslation();

  // A year chosen in the menu changes only the calendar; it is dropped as soon as the filters change.
  const filterKey = `${String(filters.year)}|${String(filters.date)}`;
  const [chosen, setChosen] = useState<number | undefined>(undefined);
  const [seenKey, setSeenKey] = useState(filterKey);
  if (seenKey !== filterKey) {
    setSeenKey(filterKey);
    setChosen(undefined);
  }
  const shown = chosen ?? calendarYear(filters, index);
  const menu = useMemo(() => calendarYears(index, shown), [index, shown]);
  if (shown === undefined) return null;

  return (
    <YearCalendar
      year={shown}
      count={menu.find((y) => y.year === shown)?.count ?? 0}
      selectedDate={filters.date ?? null}
      onSelectDate={onSelectDate}
      className="rounded-md border border-border px-4 pt-3 pb-2"
      actions={
        <Dropdown
          aria-label={t("gallery.calendar.year")}
          label={
            <>
              {String(shown)}
              <CalendarChevron />
            </>
          }
          options={menu.map((y) => ({ value: String(y.year), label: String(y.year) }))}
          value={String(shown)}
          onValueChange={(v) => {
            setChosen(Number(v));
          }}
        />
      }
    />
  );
}

import type { GalleryIndex } from "@gallery/shared";
import { CheckIcon, cn, Dropdown, formatDate, formatNumber, TagChip, useLanguage, useTranslation } from "@gallery/ui";
import { UNKNOWN_YEAR, type YearFilter } from "./filters.ts";
import { yearChoicesWith } from "./loading.ts";
import { CalendarChevron } from "./PhotoCalendar.tsx";
import { ALL_VALUE, usePhone } from "./use-phone.ts";

/**
 * The colors of a chosen year or day, kept apart from the blue tag chips (owner request): near
 * black with white text, inverted in the dark theme. Theme tokens only; passed through
 * className, which wins over the component's defaults (tailwind-merge).
 */
export const YEAR_CHIP_CLASS = "border-foreground bg-foreground text-background hover:bg-foreground";

export interface YearBarProps {
  index: Pick<GalleryIndex, "years"> & Partial<Pick<GalleryIndex, "undatedCount">>;
  selected: YearFilter | undefined;
  onChange: (year: YearFilter | undefined) => void;
  /** The day chosen in the photo calendar (W4.8). */
  date?: string | undefined;
  /** Photos on that day that match the filters, once known. */
  dateCount?: number | undefined;
  /** Removes the day filter, keeping the year. */
  onClearDate?: () => void;
}

/**
 * The year menu at the start of the filter row (AC-8.52, W4.94): "All years", every year with
 * dated public photos (newest first) and "Unknown year", each with its count from index.json. A
 * chosen year without dated photos is listed with count 0 until another is chosen. A chosen day
 * (AC-8.58) shows as a pressed chip after the menu; choosing it, or the checked year again,
 * removes the day and keeps the year. On phones the day shows on the button instead (AC-8.75).
 */
export function YearBar({ index, selected, onChange, date, dateCount, onClearDate }: YearBarProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const { years, unknown } = yearChoicesWith(index, selected);
  const phone = usePhone();

  const total = years.reduce((sum, y) => sum + y.count, 0) + unknown;
  const options = [
    { value: ALL_VALUE, text: t("gallery.years.all"), count: total },
    ...years.map(({ year, count }) => ({ value: String(year), text: String(year), count })),
    ...(unknown > 0 ? [{ value: UNKNOWN_YEAR, text: t("gallery.years.unknown"), count: unknown }] : []),
  ];
  const value = selected === undefined ? ALL_VALUE : String(selected);
  const chosen = options.find((o) => o.value === value);
  const dayOnButton = phone && date !== undefined;
  const current = dayOnButton ? formatDate(date, lang) : (chosen?.text ?? t("gallery.years.all"));
  return (
    <div role="toolbar" aria-label={t("gallery.years.label")} data-testid="year-bar" className="flex shrink-0 items-center gap-2 py-1">
      <Dropdown
        className={cn(
          "h-8 rounded-full",
          phone ? undefined : [YEAR_CHIP_CLASS, "gap-1.5 font-semibold hover:bg-foreground/85 data-[state=open]:bg-foreground/85"],
        )}
        aria-label={t("gallery.years.current", { year: current })}
        label={
          <>
            <span className="whitespace-nowrap">{current}</span>
            {!dayOnButton && chosen ? <span className="opacity-80">{formatNumber(chosen.count, lang)}</span> : null}
            {phone ? null : <CalendarChevron />}
          </>
        }
        options={options.map((o) => ({ value: o.value, label: `${o.text} (${formatNumber(o.count, lang)})` }))}
        value={value}
        onValueChange={(v) => {
          if (v === value) {
            // The checked item again: only a chosen day goes (AC-8.52, AC-8.75).
            if (date !== undefined) onClearDate?.();
            return;
          }
          onChange(v === ALL_VALUE ? undefined : v === UNKNOWN_YEAR ? UNKNOWN_YEAR : Number(v));
        }}
      />
      {date !== undefined && !phone ? (
        <TagChip
          label={formatDate(date, lang)}
          count={dateCount}
          title={t("gallery.calendar.date")}
          selected
          className={YEAR_CHIP_CLASS}
          icon={<CheckIcon />}
          onClick={onClearDate}
        />
      ) : null}
    </div>
  );
}

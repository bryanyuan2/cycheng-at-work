import { useId } from "react";
import { LICENSES, type GalleryIndex, type License } from "@gallery/shared";
import { Button, CheckIcon, Dropdown, SidePanel, TagChip, useTranslation } from "@gallery/ui";
import { commonTagEntries } from "./common-tags.ts";
import { UNKNOWN_YEAR, clearFilters, type Filters } from "./filters.ts";
import { yearChoicesWith } from "./loading.ts";
import { licenseLabel } from "./labels.ts";

const ANY = "__any__";

interface FieldProps {
  label: string;
  value: string | undefined;
  options: { value: string; label: string }[];
  onChange: (value: string | undefined) => void;
}

function Field({ label, value, options, onChange }: FieldProps) {
  const { t } = useTranslation();
  const all = [{ value: ANY, label: t("gallery.panel.any") }, ...options];
  const current = all.find((o) => o.value === (value ?? ANY))?.label ?? t("gallery.panel.any");
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium">
        {label}
      </span>
      <Dropdown
        aria-label={label}
        className="w-full justify-between"
        label={current}
        options={all}
        value={value ?? ANY}
        onValueChange={(v) => {
          onChange(v === ANY ? undefined : v);
        }}
      />
    </div>
  );
}

export interface FilterPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  index: Pick<GalleryIndex, "years" | "cameras" | "lenses" | "tags"> & Partial<Pick<GalleryIndex, "undatedYears">>;
  filters: Filters;
  onChange: (filters: Filters) => void;
  /** The owner's common tags (build-time config); the section is left out when none has a public photo. */
  commonTags?: readonly string[];
}

/**
 * The "Filter" panel: the owner's common tags, then year, camera, lens and license, combined
 * with the tag filters. A common tag toggles the same tag filter as the tag bar.
 */
export function FilterPanel({ open, onOpenChange, index, filters, onChange, commonTags = [] }: FilterPanelProps) {
  const { t } = useTranslation();
  const common = commonTagEntries(commonTags, index);
  const commonHeading = useId();
  const choices = yearChoicesWith(index, filters.year);
  // The same choices as the year row (AC-8.53): years with dated photos (and a chosen year without any), then "Unknown year".
  const yearOptions = [
    ...choices.years.map((y) => ({ value: String(y.year), label: String(y.year) })),
    ...(choices.unknown > 0 ? [{ value: UNKNOWN_YEAR, label: t("gallery.years.unknown") }] : []),
  ];
  const set = (patch: Partial<Filters>) => {
    const merged = { ...filters, ...patch };
    const next: Filters = { tags: merged.tags, sort: merged.sort };
    if (merged.year !== undefined) next.year = merged.year;
    if (merged.camera !== undefined) next.camera = merged.camera;
    if (merged.lens !== undefined) next.lens = merged.lens;
    if (merged.license !== undefined) next.license = merged.license;
    onChange(next);
  };
  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title={t("gallery.panel.title")}>
      <div className="flex flex-col gap-4">
        {common.length > 0 ? (
          <section aria-labelledby={commonHeading} className="flex flex-col gap-2">
            <h3 id={commonHeading} className="text-sm font-medium">
              {t("gallery.panel.commonTags")}
            </h3>
            <div className="flex flex-wrap gap-2">
              {common.map(({ name, count }) => {
                const selected = filters.tags.includes(name);
                return (
                  <TagChip
                    key={name}
                    label={name}
                    count={count}
                    selected={selected}
                    icon={<CheckIcon />}
                    onClick={() => {
                      set({ tags: selected ? filters.tags.filter((x) => x !== name) : [...filters.tags, name] });
                    }}
                  />
                );
              })}
            </div>
          </section>
        ) : null}
        <Field
          label={t("gallery.panel.year")}
          value={filters.year === undefined ? undefined : String(filters.year)}
          options={yearOptions}
          onChange={(v) => {
            set({ year: v === undefined ? undefined : v === UNKNOWN_YEAR ? UNKNOWN_YEAR : Number(v) });
          }}
        />
        <Field
          label={t("gallery.panel.camera")}
          value={filters.camera}
          options={index.cameras.map((c) => ({ value: c.name, label: c.name }))}
          onChange={(v) => {
            set({ camera: v });
          }}
        />
        <Field
          label={t("gallery.panel.lens")}
          value={filters.lens}
          options={index.lenses.map((c) => ({ value: c.name, label: c.name }))}
          onChange={(v) => {
            set({ lens: v });
          }}
        />
        <Field
          label={t("gallery.panel.license")}
          value={filters.license}
          options={LICENSES.map((l) => ({ value: l, label: licenseLabel(t, l) }))}
          onChange={(v) => {
            set({ license: v as License | undefined });
          }}
        />
        <Button
          variant="outline"
          onClick={() => {
            onChange(clearFilters(filters));
          }}
        >
          {t("gallery.filter.clear")}
        </Button>
      </div>
    </SidePanel>
  );
}

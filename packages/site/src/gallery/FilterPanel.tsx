import { LICENSES, type GalleryIndex, type License } from "@gallery/shared";
import { Button, Dropdown, SidePanel, useTranslation } from "@gallery/ui";
import { clearFilters, type Filters } from "./filters.ts";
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
  index: Pick<GalleryIndex, "years" | "cameras" | "lenses">;
  filters: Filters;
  onChange: (filters: Filters) => void;
}

/** The "Filter" panel: year, camera, lens and license, combined with the tag filters. */
export function FilterPanel({ open, onOpenChange, index, filters, onChange }: FilterPanelProps) {
  const { t } = useTranslation();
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
        <Field
          label={t("gallery.panel.year")}
          value={filters.year === undefined ? undefined : String(filters.year)}
          options={index.years.map((y) => ({ value: String(y.year), label: String(y.year) }))}
          onChange={(v) => {
            set({ year: v === undefined ? undefined : Number(v) });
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

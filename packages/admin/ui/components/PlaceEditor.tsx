// Place correction: latitude and longitude written to geoOverride; EXIF geo is never changed.

import { useId } from "react";
import { Button, Input, useTranslation } from "@gallery/ui";
import type { LatLng } from "@gallery/shared";

export interface PlaceEditorProps {
  /** Current correction, shown as the starting values. */
  value: LatLng | undefined;
  onApply: (geo: LatLng | null) => void;
}

export function PlaceEditor({ value, onApply }: PlaceEditorProps) {
  const { t } = useTranslation();
  const latId = useId();
  const lngId = useId();
  const resetKey = value ? `${value.lat},${value.lng}` : "none";
  const read = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value ?? "";
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm">
          {t("admin.edit.lat")}
          <Input key={`lat-${resetKey}`} id={latId} inputMode="decimal" defaultValue={value?.lat ?? ""} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm">
          {t("admin.edit.lng")}
          <Input key={`lng-${resetKey}`} id={lngId} inputMode="decimal" defaultValue={value?.lng ?? ""} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const lat = read(latId).trim();
            const lng = read(lngId).trim();
            onApply({ lat: lat === "" ? Number.NaN : Number(lat), lng: lng === "" ? Number.NaN : Number(lng) });
          }}
        >
          {t("admin.edit.applyPlace")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            onApply(null);
          }}
        >
          {t("admin.edit.clearPlace")}
        </Button>
      </div>
    </div>
  );
}

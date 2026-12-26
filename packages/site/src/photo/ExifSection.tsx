import { useState } from "react";
import type { Photo } from "@gallery/shared";
import { Button, ChevronDownIcon, apertureText, focalLengthText, isoText, shutterText, useTranslation } from "@gallery/ui";
import { ExifTable, useExifRows } from "./ExifTable.tsx";

const TABLE_ID = "photo-exif-table";

/** Camera, then focal length, aperture, shutter speed and ISO; a missing field leaves no separator. */
function ExifSummary({ photo }: { photo: Photo }) {
  const { t } = useTranslation();
  const { exif } = photo;
  const camera = exif.camera?.trim();
  const focal = focalLengthText(exif, t);
  // The number people compare is the 35 mm equivalent; the table shows both.
  const focalShown = focal !== undefined && exif.focalLength35 ? t("photo.exif.focal", { value: String(exif.focalLength35) }) : focal;
  const settings = [focalShown, apertureText(exif, t), shutterText(exif, t), isoText(exif, t)]
    .filter((v): v is string => v !== undefined)
    .join(t("photo.exif.separator"));
  if (!camera && settings === "") return null;
  return (
    <div data-testid="exif-summary" className="text-sm">
      {camera ? <p className="font-semibold break-words">{camera}</p> : null}
      {settings !== "" ? <p className="text-muted-foreground break-words">{settings}</p> : null}
    </div>
  );
}

/** The always visible EXIF summary and, under it, the full table folded behind a button (AC-8.80). */
export function ExifSection({ photo }: { photo: Photo }) {
  const { t } = useTranslation();
  const hasRows = useExifRows(photo).length > 0;
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <ExifSummary photo={photo} />
      {hasRows ? (
        <div>
          <Button
            variant="ghost"
            className="h-12 w-full justify-between rounded-none border-y border-border px-0"
            aria-expanded={open}
            aria-controls={open ? TABLE_ID : undefined}
            onClick={() => {
              setOpen(!open);
            }}
          >
            <span>{t("photo.exif.more")}</span>
            <ChevronDownIcon className={open ? "rotate-180" : ""} />
          </Button>
          {open ? (
            <div id={TABLE_ID} className="border-b border-border">
              <ExifTable photo={photo} />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

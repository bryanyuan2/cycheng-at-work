import type { Photo } from "@gallery/shared";
import { apertureText, biasText, focalLengthText, formatDate, formatNumber, formatTime, isoText, shutterText, useLanguage, useTranslation } from "@gallery/ui";

const OFFSET = /(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})$/;

/** `+08:00`, `-05:00`, or `+00:00` for `Z`; undefined when takenAt carries no offset. */
export function takenAtOffset(takenAt: string): string | undefined {
  const m = OFFSET.exec(takenAt);
  const raw = m?.[1];
  if (raw === undefined) return undefined;
  if (raw === "Z") return "+00:00";
  return raw.includes(":") ? raw : `${raw.slice(0, 3)}:${raw.slice(3)}`;
}

function text(v: string | undefined): string | undefined {
  const s = v?.trim();
  return s ? s : undefined;
}

/** The table's rows as [key, field name, value]; a field without a value has no row (AC-8.46, AC-8.47). */
export function useExifRows(photo: Photo): [string, string, string][] {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const { exif } = photo;

  let taken: string | undefined;
  // An undated photo's takenAt is only a file time: the row reads "Unknown" (AC-8.64).
  if (photo.dateSource === "file") taken = t("common.dateUnknown");
  else if (typeof photo.takenAt === "string" && photo.takenAt.trim() !== "") {
    const date = formatDate(photo.takenAt, lang);
    const time = formatTime(photo.takenAt, lang);
    const offset = takenAtOffset(photo.takenAt);
    taken = time === "" ? date : `${date} ${time}`;
    if (offset !== undefined && time !== "") taken += ` ${t("photo.exif.table.offset", { offset })}`;
  }
  const positiveInt = (n: number) => Number.isInteger(n) && n > 0;
  const dimensions =
    positiveInt(photo.width) && positiveInt(photo.height)
      ? t("photo.exif.table.size", { width: formatNumber(photo.width, lang), height: formatNumber(photo.height, lang), interpolation: { escapeValue: false } })
      : undefined;

  const rows: [string, string, string | undefined][] = [
    ["taken", t("photo.exif.table.taken"), taken],
    ["camera", t("photo.exif.table.camera"), text(exif.camera)],
    ["lens", t("photo.exif.table.lens"), text(exif.lens)],
    ["focal", t("photo.exif.table.focal"), focalLengthText(exif, t)],
    ["aperture", t("photo.exif.table.aperture"), apertureText(exif, t)],
    ["shutter", t("photo.exif.table.shutter"), shutterText(exif, t)],
    ["iso", t("photo.exif.table.iso"), isoText(exif, t)],
    ["bias", t("photo.exif.table.bias"), biasText(exif, t)],
    ["dimensions", t("photo.exif.table.dimensions"), dimensions],
  ];
  return rows.filter((r): r is [string, string, string] => r[2] !== undefined);
}

/** EXIF table of the single photo page; nothing without a row. */
export function ExifTable({ photo }: { photo: Photo }) {
  const { t } = useTranslation();
  const present = useExifRows(photo);
  if (present.length === 0) return null;

  return (
    <table aria-label={t("photo.exif.table.label")} data-testid="exif-table" className="w-full table-fixed border-collapse text-sm">
      <tbody>
        {present.map(([key, label, value]) => (
          <tr key={key} data-row={key} className="border-b border-border last:border-b-0">
            <th scope="row" className="w-2/5 py-1.5 pr-3 text-left align-top font-semibold text-muted-foreground break-words">
              {label}
            </th>
            <td className="py-1.5 align-top break-words">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

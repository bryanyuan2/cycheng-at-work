import { formatDate, type Language } from "@gallery/ui";

export interface ExifSummaryInput {
  takenAt?: string | null | undefined;
  camera?: string | null | undefined;
  lens?: string | null | undefined;
}

export const EXIF_SEPARATOR = " · ";

function present(v: string | null | undefined): v is string {
  return typeof v === "string" && v.trim() !== "";
}

/** `<date> · <camera> · <lens>`; a missing field is left out together with its separator. */
export function exifSummary({ takenAt, camera, lens }: ExifSummaryInput, lang: Language): string {
  const parts: string[] = [];
  if (present(takenAt)) parts.push(formatDate(takenAt, lang));
  if (present(camera)) parts.push(camera.trim());
  if (present(lens)) parts.push(lens.trim());
  return parts.join(EXIF_SEPARATOR);
}

import type { TFunction } from "i18next";
import type { Photo } from "@gallery/shared";
import { formatDate, type Language } from "@gallery/ui";

/** The title, or the full id of an untitled photo (AC-8.49). */
export function photoName(photo: Pick<Photo, "id" | "title">): string {
  return photo.title.trim() !== "" ? photo.title : photo.id;
}

/** Alt text of a photo; an undated photo's date is never shown as a day (AC-8.64). */
export function photoAlt(photo: Pick<Photo, "id" | "title" | "takenAt" | "dateSource">, t: TFunction, lang: Language): string {
  const date = photo.dateSource === "file" ? t("common.dateUnknown") : formatDate(photo.takenAt, lang);
  return t("gallery.photoAlt", { title: photoName(photo), date });
}

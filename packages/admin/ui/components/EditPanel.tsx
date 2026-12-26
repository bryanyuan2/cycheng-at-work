// Single photo edit panel (W4.93, AC-7.28): tags first, then title and date, then folded rows for the
// rest. EXIF and file facts are read-only.

import { useId } from "react";
import type { FocusEvent, KeyboardEvent } from "react";
import { Button, CloseIcon, Checkbox, Dropdown, Input, TagChip, exifSummary, formatNumber, shootingSummary, useTranslation } from "@gallery/ui";
import type { Language } from "@gallery/ui";
import { LICENSES } from "@gallery/shared";
import type { License, Photo } from "@gallery/shared";
import { addTags, clearTakenAt, removeTags, setDescription, setGeoOverride, setHidden, setLicense, setTakenAt, setTitle } from "../../core/index.ts";
import type { Edit } from "../../core/index.ts";
import { fullTime, joinTakenAt, splitTakenAt } from "../date-fields.ts";
import { hasExifGps } from "../gps.ts";
import { LICENSE_SHORT_NAMES, LicenseText, licenseLabel } from "../license.tsx";
import { FoldedRow } from "./FoldedRow.tsx";
import { PlaceEditor } from "./PlaceEditor.tsx";
import { SELECTION_TAG_INPUT_ID, TagInput } from "./TagInput.tsx";
import type { TagSuggestion } from "./TagInput.tsx";

export interface EditPanelProps {
  photo: Photo;
  lang: Language;
  /** Every tag, most-used first: the tag field's autocomplete. */
  tagSuggestions: readonly TagSuggestion[];
  /** The most-used tags (most photos first); those the photo lacks are suggested. */
  topTags: readonly string[];
  /** Applies one undoable edit; false when it failed (the error is shown by the caller). */
  apply: (edit: Edit) => boolean;
  /**
   * The photo's file time when still known (its takenAt as loaded, while it was undated): clearing
   * the date restores it (AC-7.23).
   */
  fileTime?: string | undefined;
  /** Download switch; the caller asks about GPS first. */
  onSetDownloadable: (ids: string[], on: boolean) => void;
  onDelete: (ids: string[]) => void;
}

const SEPARATOR = " · ";

const fieldClass = "flex min-w-0 flex-col gap-1 text-sm";
const textareaClass =
  "min-h-20 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

function blurOnEnter(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
}

export function EditPanel({ photo, lang, tagSuggestions, topTags, apply, fileTime, onSetDownloadable, onDelete }: EditPanelProps) {
  const { t } = useTranslation();
  // An undated photo (dateSource "file", W4.91) has no date to show: the field starts empty and
  // the summary reads "Unknown".
  const undated = photo.dateSource === "file";
  const stored = splitTakenAt(photo.takenAt);
  const shown = undated ? { date: "", time: "" } : { date: stored.date, time: stored.time };
  const exif = exifSummary(
    { takenAt: photo.takenAt, camera: photo.exif.camera, lens: photo.exif.lens, dateText: undated ? t("common.dateUnknown") : undefined },
    lang,
  );
  const shooting = shootingSummary(photo.exif, t);
  const ids = [photo.id];
  const tagsId = useId();
  const suggestedId = useId();
  const dateId = useId();
  const timeId = useId();
  const suggested = topTags.filter((tag) => !photo.tags.includes(tag));
  const commit = (current: string, make: (value: string) => Edit) => (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const value = e.currentTarget.value;
    if (value !== current && !apply(make(value))) e.currentTarget.value = current;
  };
  const licenseOptions = LICENSES.map((l) => ({ value: l, label: licenseLabel(l, t(`photo.license.${l}`)) }));

  /** Commits the date and time as one edit once the focus leaves both fields (or Enter is pressed). */
  const commitDate = (e: FocusEvent<HTMLDivElement>) => {
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
    const dateField = document.getElementById(dateId) as HTMLInputElement | null;
    const timeField = document.getElementById(timeId) as HTMLInputElement | null;
    if (!dateField || !timeField) return;
    const date = dateField.value;
    const time = fullTime(timeField.value);
    const reset = () => {
      dateField.value = shown.date;
      timeField.value = shown.time;
    };
    if (date === shown.date && time === shown.time) return;
    // A half-typed date reads as empty: put the stored one back instead of clearing it.
    if (dateField.validity.badInput || timeField.validity.badInput) reset();
    else if (date === "") {
      if (undated) reset();
      else apply(clearTakenAt(ids, fileTime === undefined ? {} : { [photo.id]: fileTime }));
    } else if (!apply(setTakenAt(ids, joinTakenAt({ date, time }, stored.offset)))) reset();
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby={tagsId} className="flex min-w-0 flex-col gap-2">
        <h3 id={tagsId} className="text-sm font-semibold">
          {t("admin.edit.tags")}
        </h3>
        {photo.tags.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {photo.tags.map((tag) => (
              <TagChip
                key={tag}
                label={tag}
                selected
                icon={<CloseIcon />}
                aria-label={t("admin.edit.removeTag", { tag })}
                title={t("admin.edit.removeTag", { tag })}
                className="max-w-full"
                onClick={() => {
                  apply(removeTags(ids, [tag]));
                }}
              />
            ))}
          </div>
        ) : null}
        <TagInput
          id={SELECTION_TAG_INPUT_ID}
          label={t("admin.edit.tags")}
          placeholder={t("admin.edit.tagsPlaceholder")}
          suggestions={tagSuggestions}
          onSubmit={(tag) => apply(addTags(ids, [tag]))}
        />
      </section>

      {suggested.length > 0 ? (
        <section aria-labelledby={suggestedId} className="flex min-w-0 flex-col gap-2">
          <h3 id={suggestedId} className="text-xs text-muted-foreground">
            {t("admin.tags.suggested")}
          </h3>
          <div className="flex flex-wrap gap-2">
            {suggested.map((tag) => (
              <TagChip
                key={tag}
                label={tag}
                className="max-w-full"
                onClick={() => {
                  apply(addTags(ids, [tag]));
                }}
              />
            ))}
          </div>
        </section>
      ) : null}

      <label className={fieldClass}>
        {t("admin.edit.title")}
        <Input
          key={`title-${photo.id}-${photo.title}`}
          defaultValue={photo.title}
          placeholder={t("admin.edit.titlePlaceholder")}
          onBlur={commit(photo.title, (v) => setTitle(ids, v))}
          onKeyDown={blurOnEnter}
        />
      </label>

      <div key={`taken-${photo.id}-${shown.date}-${shown.time}`} className="grid grid-cols-2 gap-2" onBlur={commitDate}>
        <label className={fieldClass}>
          {t("admin.edit.takenAt")}
          <Input id={dateId} type="date" min="0001-01-01" max="9999-12-31" defaultValue={shown.date} onKeyDown={blurOnEnter} />
        </label>
        <label className={fieldClass}>
          {t("admin.edit.time")}
          <Input id={timeId} type="time" step={1} defaultValue={shown.time} onKeyDown={blurOnEnter} />
        </label>
      </div>

      {/* A download keeps the GPS, so the warning stays in view while its row is folded. */}
      {photo.downloadable && hasExifGps(photo) ? (
        <p role="alert" className="rounded-md border border-destructive p-2 text-sm">
          {t("admin.download.gpsWarning")}
        </p>
      ) : null}

      <div>
        <FoldedRow label={t("admin.edit.description")} value={photo.description || t("admin.panel.notSet")}>
          <textarea
            key={`desc-${photo.id}-${photo.description}`}
            aria-label={t("admin.edit.description")}
            className={textareaClass}
            defaultValue={photo.description}
            onBlur={commit(photo.description, (v) => setDescription(ids, v))}
          />
        </FoldedRow>

        <FoldedRow
          label={t("admin.panel.publicAndDownload")}
          value={
            <>
              <span>{photo.hidden ? t("admin.panel.hidden") : t("admin.edit.public")}</span>
              <span aria-hidden="true">{SEPARATOR}</span>
              <span>{photo.downloadable ? t("admin.panel.downloadOn") : t("admin.panel.downloadOff")}</span>
            </>
          }
        >
          {/* Checked means public: the stored field is the opposite (hidden). */}
          <Checkbox
            checked={!photo.hidden}
            onCheckedChange={(v) => {
              apply(setHidden(ids, !v));
            }}
            label={t("admin.edit.public")}
          />
          <Checkbox
            checked={photo.downloadable}
            onCheckedChange={(v) => {
              onSetDownloadable(ids, v);
            }}
            label={t("admin.edit.download")}
          />
        </FoldedRow>

        <FoldedRow label={t("admin.edit.license")} value={LICENSE_SHORT_NAMES[photo.license] || t(`photo.license.${photo.license}`)}>
          <Dropdown
            aria-label={t("admin.edit.license")}
            label={<LicenseText license={photo.license} fullName={t(`photo.license.${photo.license}`)} />}
            options={licenseOptions}
            value={photo.license}
            onValueChange={(v) => {
              apply(setLicense(ids, v as License));
            }}
            className="h-auto min-h-10 w-full justify-start whitespace-normal py-2 text-left"
          />
        </FoldedRow>

        <FoldedRow
          label={t("admin.panel.place")}
          value={photo.geoOverride ? t("admin.panel.placeCorrected") : photo.geo ? t("admin.panel.placeExif") : t("admin.exif.none")}
        >
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-1 text-sm">{t("admin.edit.geoOverride")}</legend>
            <PlaceEditor
              value={photo.geoOverride}
              onApply={(geo) => {
                apply(setGeoOverride(ids, geo));
              }}
            />
          </fieldset>
        </FoldedRow>

        <FoldedRow label={t("admin.edit.readonlyExif")} value={photo.exif.camera ?? t("admin.exif.none")}>
          <section aria-label={t("admin.edit.readonlyExif")} className="flex flex-col gap-1 text-sm">
            {/* The same two lines as the site's photo page, from the same shared formatters (AC-7.13). */}
            {exif ? (
              <p data-testid="exif-summary" className="break-words text-muted-foreground">
                {exif}
              </p>
            ) : null}
            {shooting ? (
              <p data-testid="shooting-summary" aria-label={t("photo.exif.shootingLabel")} className="break-words text-muted-foreground">
                {shooting}
              </p>
            ) : null}
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
              <dt className="text-muted-foreground">{t("admin.exif.file")}</dt>
              <dd className="break-all">{photo.original.name}</dd>
              <dt className="text-muted-foreground">{t("admin.exif.size")}</dt>
              <dd>{t("admin.exif.dimensions", { width: formatNumber(photo.width, lang), height: formatNumber(photo.height, lang) })}</dd>
              <dt className="text-muted-foreground">{t("admin.exif.gps")}</dt>
              <dd>{photo.geo ? `${photo.geo.lat}, ${photo.geo.lng}` : t("admin.exif.none")}</dd>
            </dl>
          </section>
        </FoldedRow>
      </div>

      <Button
        variant="ghost"
        className="-ml-4 self-start text-destructive"
        onClick={() => {
          onDelete(ids);
        }}
      >
        {t("admin.photo.delete")}
      </Button>
    </div>
  );
}

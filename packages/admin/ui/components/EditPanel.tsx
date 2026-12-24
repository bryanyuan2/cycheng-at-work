// Single photo edit panel: title, description, date taken, tags, most-used tags, public, download, license, place.
// EXIF and file facts are read-only.

import { useId } from "react";
import type { FocusEvent, KeyboardEvent } from "react";
import { Button, CheckIcon, Checkbox, Dropdown, Input, TagChip, exifSummary, formatNumber, shootingSummary, useTranslation } from "@gallery/ui";
import type { Language } from "@gallery/ui";
import { LICENSES } from "@gallery/shared";
import type { License, Photo } from "@gallery/shared";
import { addTags, clearTakenAt, removeTags, setDescription, setGeoOverride, setHidden, setLicense, setTakenAt, setTitle, toggleBatchTag } from "../../core/index.ts";
import type { Edit } from "../../core/index.ts";
import { hasExifGps } from "../gps.ts";
import { LicenseText, licenseLabel } from "../license.tsx";
import { PlaceEditor } from "./PlaceEditor.tsx";
import { SELECTION_TAG_INPUT_ID, TagInput } from "./TagInput.tsx";
import type { TagSuggestion } from "./TagInput.tsx";

export interface EditPanelProps {
  photo: Photo;
  lang: Language;
  /** Every tag, most-used first: the tag field's autocomplete. */
  tagSuggestions: readonly TagSuggestion[];
  /** The most-used tags (most photos first); each chip toggles its tag on the photo. */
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
  const shownTakenAt = undated ? "" : photo.takenAt;
  const exif = exifSummary(
    { takenAt: photo.takenAt, camera: photo.exif.camera, lens: photo.exif.lens, dateText: undated ? t("common.dateUnknown") : undefined },
    lang,
  );
  const shooting = shootingSummary(photo.exif, t);
  const ids = [photo.id];
  const hintId = useId();
  const topId = useId();
  const commit = (current: string, make: (value: string) => Edit) => (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const value = e.currentTarget.value;
    if (value !== current && !apply(make(value))) e.currentTarget.value = current;
  };
  const licenseOptions = LICENSES.map((l) => ({ value: l, label: licenseLabel(l, t(`photo.license.${l}`)) }));

  return (
    <div className="flex flex-col gap-4">
      <label className={fieldClass}>
        {t("admin.edit.title")}
        <Input
          key={`title-${photo.id}-${photo.title}`}
          defaultValue={photo.title}
          onBlur={commit(photo.title, (v) => setTitle(ids, v))}
          onKeyDown={blurOnEnter}
        />
      </label>
      <label className={fieldClass}>
        {t("admin.edit.description")}
        <textarea
          key={`desc-${photo.id}-${photo.description}`}
          className={textareaClass}
          defaultValue={photo.description}
          onBlur={commit(photo.description, (v) => setDescription(ids, v))}
        />
      </label>
      <div className="flex min-w-0 flex-col gap-1">
        <label className={fieldClass}>
          {t("admin.edit.takenAt")}
          <Input
            key={`taken-${photo.id}-${shownTakenAt}`}
            defaultValue={shownTakenAt}
            aria-describedby={hintId}
            onBlur={commit(shownTakenAt, (v) =>
              v.trim() === "" ? clearTakenAt(ids, fileTime === undefined ? {} : { [photo.id]: fileTime }) : setTakenAt(ids, v.trim()),
            )}
            onKeyDown={blurOnEnter}
          />
        </label>
        <span id={hintId} className="text-xs text-muted-foreground">
          {t("admin.edit.takenAtHint")}
        </span>
      </div>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1 text-sm">{t("admin.edit.tags")}</legend>
        <div className="flex flex-wrap gap-2">
          {photo.tags.map((tag) => (
            <TagChip
              key={tag}
              label={tag}
              aria-label={t("admin.edit.removeTag", { tag })}
              onClick={() => {
                apply(removeTags(ids, [tag]));
              }}
            />
          ))}
        </div>
        <TagInput
          id={SELECTION_TAG_INPUT_ID}
          label={t("admin.edit.tags")}
          placeholder={t("admin.edit.tagsPlaceholder")}
          suggestions={tagSuggestions}
          onSubmit={(tag) => apply(addTags(ids, [tag]))}
        />
      </fieldset>

      {topTags.length > 0 ? (
        <section aria-labelledby={topId} className="flex min-w-0 flex-col gap-2">
          <h3 id={topId} className="text-sm">
            {t("admin.commonTags.title")}
          </h3>
          <div className="flex flex-wrap gap-2">
            {topTags.map((tag) => (
              <TagChip
                key={tag}
                label={tag}
                selected={photo.tags.includes(tag)}
                icon={<CheckIcon />}
                onClick={() => {
                  apply(toggleBatchTag(ids, tag));
                }}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Checked means public: the stored field is the opposite (hidden). */}
      <Checkbox
        checked={!photo.hidden}
        onCheckedChange={(v) => {
          apply(setHidden(ids, !v));
        }}
        label={t("admin.edit.public")}
      />
      <div className="flex flex-col gap-2">
        <Checkbox
          checked={photo.downloadable}
          onCheckedChange={(v) => {
            onSetDownloadable(ids, v);
          }}
          label={t("admin.edit.download")}
        />
        {photo.downloadable && hasExifGps(photo) ? (
          <p role="alert" className="rounded-md border border-destructive p-2 text-sm">
            {t("admin.download.gpsWarning")}
          </p>
        ) : null}
      </div>

      <div className={fieldClass}>
        <span>{t("admin.edit.license")}</span>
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
      </div>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1 text-sm">{t("admin.edit.geoOverride")}</legend>
        <PlaceEditor
          value={photo.geoOverride}
          onApply={(geo) => {
            apply(setGeoOverride(ids, geo));
          }}
        />
      </fieldset>

      <section className="flex flex-col gap-1 text-sm">
        <h3 className="font-semibold">{t("admin.edit.readonlyExif")}</h3>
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

      <Button
        variant="destructive"
        onClick={() => {
          onDelete(ids);
        }}
      >
        {t("admin.photo.delete")}
      </Button>
    </div>
  );
}

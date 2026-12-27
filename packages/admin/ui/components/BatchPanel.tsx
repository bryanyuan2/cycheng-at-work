// Batch edit panel (W4.93, AC-7.27): tag counts (12/30) that toggle on click, one field that adds tags,
// suggested tags, the date taken (AC-7.30), then folded rows with the current value for everything else.

import { useId, useState } from "react";
import { Button, CheckIcon, Dropdown, Input, TagChip, useTranslation } from "@gallery/ui";
import { LICENSES } from "@gallery/shared";
import type { License } from "@gallery/shared";
import {
  addTags,
  batchTagCounts,
  removeTags,
  replaceTags,
  setDateTaken,
  setGeoOverride,
  setHidden,
  setLicense,
  toggleBatchTag,
} from "../../core/index.ts";
import type { Edit, EditorData } from "../../core/index.ts";
import { LICENSE_SHORT_NAMES, LicenseText, licenseLabel } from "../license.tsx";
import { fullTime, splitTakenAt } from "../date-fields.ts";
import { FoldedRow } from "./FoldedRow.tsx";
import { PlaceEditor } from "./PlaceEditor.tsx";
import { SELECTION_TAG_INPUT_ID, TagInput } from "./TagInput.tsx";
import type { TagSuggestion } from "./TagInput.tsx";

export interface BatchPanelProps {
  data: EditorData;
  /** Selected ids in display order (two or more). */
  ids: string[];
  /** Every tag, most-used first: the tag field's autocomplete. */
  tagSuggestions: readonly TagSuggestion[];
  /** The most-used tags (most photos first); those no selected photo has are suggested. */
  topTags: readonly string[];
  apply: (edit: Edit) => boolean;
  onSetDownloadable: (ids: string[], on: boolean) => void;
  onDelete: (ids: string[]) => void;
}

const sectionClass = "flex min-w-0 flex-col gap-2";
const headingClass = "text-sm font-semibold";

/** Splits "a, b" into tags; the core normalizes and resolves aliases. */
const splitTags = (text: string) =>
  text
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter((s) => s !== "");

export function BatchPanel({ data, ids, tagSuggestions, topTags, apply, onSetDownloadable, onDelete }: BatchPanelProps) {
  const { t } = useTranslation();
  const tagsId = useId();
  const suggestedId = useId();
  const otherTagsId = useId();
  const otherHintId = useId();
  const dateHeadingId = useId();
  const dateHintId = useId();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const counts = batchTagCounts(data, ids);
  const present = new Set(counts.map((c) => c.tag));
  const suggested = topTags.filter((tag) => !present.has(tag));
  /** Runs a tag edit with the tags of a field, then clears it; only Replace accepts an empty field (clears the tags). */
  const runOnField = (fieldId: string, make: (tags: string[]) => Edit, allowEmpty = false) => () => {
    const field = document.getElementById(fieldId) as HTMLInputElement | null;
    const tags = field ? splitTags(field.value) : [];
    if (!field || (tags.length === 0 && !allowEmpty)) return;
    if (apply(make(tags))) field.value = "";
  };

  const photos = ids.map((id) => data.photos[id]).filter((p) => p !== undefined);
  const total = photos.length;
  const hidden = photos.filter((p) => p.hidden).length;
  const downloads = photos.filter((p) => p.downloadable).length;
  const licenses = new Set(photos.map((p) => p.license));
  const [onlyLicense] = licenses.size === 1 ? [...licenses] : [undefined];
  const places = new Set(photos.map((p) => (p.geoOverride ? `${p.geoOverride.lat}, ${p.geoOverride.lng}` : "")));
  const [onlyPlace] = places.size === 1 ? [...places] : [undefined];

  const days = photos
    .filter((p) => p.dateSource !== "file")
    .map((p) => splitTakenAt(p.takenAt).date)
    .sort();
  const firstDay = days[0];
  const lastDay = days.at(-1);
  const range = firstDay === lastDay ? firstDay : t("admin.batch.dateRange", { from: firstDay, to: lastDay });
  const undated = total - days.length;
  const dateValue =
    days.length === 0
      ? t("admin.batch.dateAllUnknown")
      : undated === 0
        ? range
        : t("admin.batch.dateSomeUnknown", { range, count: undated });

  const publicValue =
    hidden === 0
      ? t("admin.batch.allPublic")
      : hidden === total
        ? t("admin.batch.allHidden")
        : t("admin.batch.someHidden", { shown: total - hidden, hidden });
  const downloadValue =
    downloads === total
      ? t("admin.batch.allDownload")
      : downloads === 0
        ? t("admin.batch.noDownload")
        : t("admin.batch.someDownload", { on: downloads, total });
  const licenseValue =
    onlyLicense === undefined ? t("admin.batch.varies") : LICENSE_SHORT_NAMES[onlyLicense] || t(`photo.license.${onlyLicense}`);

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby={tagsId} className={sectionClass}>
        <h3 id={tagsId} className={headingClass}>
          {t("admin.edit.tags")}
        </h3>
        {counts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("admin.batch.noTags")}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {counts.map((c) => {
              const all = c.count === c.total;
              return (
                <li key={c.tag}>
                  <TagChip
                    label={t("admin.batch.tagCoverage", { tag: c.tag, have: c.count, total: c.total })}
                    selected={all}
                    icon={<CheckIcon />}
                    title={all ? t("admin.batch.removeFromAll") : `${t("admin.batch.mixed")} · ${t("admin.batch.addToAll")}`}
                    className="max-w-full whitespace-normal break-all text-left"
                    onClick={() => {
                      apply(toggleBatchTag(ids, c.tag));
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <TagInput
              id={SELECTION_TAG_INPUT_ID}
              label={t("admin.batch.tagInput")}
              placeholder={t("admin.batch.tagPlaceholder", { count: ids.length })}
              suggestions={tagSuggestions}
              multiple
              onSubmit={(text) => {
                const tags = splitTags(text);
                return tags.length > 0 && apply(addTags(ids, tags));
              }}
            />
          </div>
          {/* Choosing a suggestion only completes the text, so touch and mouse need a way to add it. */}
          <Button variant="outline" onClick={runOnField(SELECTION_TAG_INPUT_ID, (tags) => addTags(ids, tags))}>
            {t("admin.edit.addTag")}
          </Button>
        </div>
      </section>

      {suggested.length > 0 ? (
        <section aria-labelledby={suggestedId} className={sectionClass}>
          <h3 id={suggestedId} className="text-xs text-muted-foreground">
            {t("admin.tags.suggested")}
          </h3>
          <ul className="flex flex-wrap gap-2">
            {suggested.map((tag) => (
              <li key={tag} className="max-w-full">
                <TagChip
                  label={tag}
                  title={t("admin.batch.addToAll")}
                  className="max-w-full"
                  onClick={() => {
                    apply(addTags(ids, [tag]));
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* A form, so that the browser refuses a half-typed or out-of-range date or time. */}
      <form
        aria-labelledby={dateHeadingId}
        className={sectionClass}
        onSubmit={(e) => {
          e.preventDefault();
          if (date === "" || !apply(setDateTaken(ids, date, fullTime(time)))) return;
          setDate("");
          setTime("");
        }}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 id={dateHeadingId} className={headingClass}>
            {t("admin.edit.takenAt")}
          </h3>
          <span className="text-xs text-muted-foreground">{dateValue}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="date"
            min="0001-01-01"
            max="9999-12-31"
            aria-label={t("admin.edit.takenAt")}
            value={date}
            onChange={(e) => {
              setDate(e.currentTarget.value);
            }}
          />
          <Input
            type="time"
            step={1}
            aria-label={t("admin.edit.time")}
            aria-describedby={dateHintId}
            value={time}
            onChange={(e) => {
              setTime(e.currentTarget.value);
            }}
          />
        </div>
        <p id={dateHintId} className="text-xs text-muted-foreground">
          {t("admin.batch.dateHint")}
        </p>
        <Button type="submit" variant="outline" disabled={date === ""}>
          {t("admin.batch.applyDate", { count: total })}
        </Button>
      </form>

      <div>
        <FoldedRow label={t("admin.batch.otherTags")}>
          <Input
            id={otherTagsId}
            aria-label={t("admin.batch.otherTags")}
            aria-describedby={otherHintId}
            placeholder={t("admin.batch.tagInput")}
            autoComplete="off"
          />
          <p id={otherHintId} className="text-xs text-muted-foreground">
            {t("admin.batch.otherTagsHint")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={runOnField(otherTagsId, (tags) => removeTags(ids, tags))}>
              {t("admin.batch.removeTags")}
            </Button>
            <Button size="sm" variant="outline" onClick={runOnField(otherTagsId, (tags) => replaceTags(ids, tags), true)}>
              {t("admin.batch.replaceTag")}
            </Button>
          </div>
        </FoldedRow>

        <FoldedRow label={t("admin.edit.public")} value={publicValue}>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                apply(setHidden(ids, false));
              }}
            >
              {t("admin.batch.show")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                apply(setHidden(ids, true));
              }}
            >
              {t("admin.batch.hide")}
            </Button>
          </div>
        </FoldedRow>

        <FoldedRow label={t("admin.batch.setDownload")} value={downloadValue}>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onSetDownloadable(ids, true);
              }}
            >
              {t("admin.download.enable")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onSetDownloadable(ids, false);
              }}
            >
              {t("admin.download.disable")}
            </Button>
          </div>
        </FoldedRow>

        <FoldedRow label={t("admin.edit.license")} value={licenseValue}>
          <Dropdown
            aria-label={t("admin.batch.setLicense")}
            label={
              onlyLicense ? <LicenseText license={onlyLicense} fullName={t(`photo.license.${onlyLicense}`)} /> : t("admin.batch.setLicense")
            }
            options={LICENSES.map((l) => ({ value: l, label: licenseLabel(l, t(`photo.license.${l}`)) }))}
            value={onlyLicense ?? ""}
            onValueChange={(v) => {
              apply(setLicense(ids, v as License));
            }}
            className="h-auto min-h-10 w-full justify-start whitespace-normal py-2 text-left"
          />
        </FoldedRow>

        <FoldedRow
          label={t("admin.panel.place")}
          value={onlyPlace === undefined ? t("admin.batch.varies") : onlyPlace || t("admin.batch.noPlace")}
        >
          <PlaceEditor
            value={undefined}
            onApply={(geo) => {
              apply(setGeoOverride(ids, geo));
            }}
          />
        </FoldedRow>
      </div>

      <Button
        variant="destructive"
        className="w-full"
        onClick={() => {
          onDelete(ids);
        }}
      >
        {t("admin.batch.delete", { count: ids.length })}
      </Button>
    </div>
  );
}

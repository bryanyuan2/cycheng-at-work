// Batch edit panel: tag counts (12/30) that toggle on click, add, remove and replace tags,
// most-used tag chips (12/30), hide or show, download, license and place for the whole selection.

import { useId } from "react";
import { Button, CheckIcon, Dropdown, TagChip, useTranslation } from "@gallery/ui";
import { LICENSES } from "@gallery/shared";
import type { License } from "@gallery/shared";
import {
  addTags,
  batchTagCounts,
  countWithTag,
  removeTags,
  replaceTags,
  setGeoOverride,
  setHidden,
  setLicense,
  toggleBatchTag,
} from "../../core/index.ts";
import type { Edit, EditorData } from "../../core/index.ts";
import { LicenseText, licenseLabel } from "../license.tsx";
import { PlaceEditor } from "./PlaceEditor.tsx";
import { SELECTION_TAG_INPUT_ID, TagInput } from "./TagInput.tsx";
import type { TagSuggestion } from "./TagInput.tsx";

const CHECK_MARK = "\u2713";

export interface BatchPanelProps {
  data: EditorData;
  /** Selected ids in display order (two or more). */
  ids: string[];
  /** Every tag, most-used first: the tag field's autocomplete. */
  tagSuggestions: readonly TagSuggestion[];
  /** The most-used tags (most photos first); a chip adds its tag to all, or removes it from all when all have it. */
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
  const topId = useId();
  const counts = batchTagCounts(data, ids);
  const readTagField = () => (document.getElementById(SELECTION_TAG_INPUT_ID) as HTMLInputElement | null) ?? undefined;
  /** Runs a tag edit with the field's tags; only Replace accepts an empty field (clears the tags). */
  const runOnField = (make: (tags: string[]) => Edit, allowEmpty = false) => () => {
    const field = readTagField();
    const tags = field ? splitTags(field.value) : [];
    if (!field || (tags.length === 0 && !allowEmpty)) return;
    if (apply(make(tags))) field.value = "";
  };
  const licenses = new Set(ids.map((id) => data.photos[id]?.license));
  const [onlyLicense] = licenses.size === 1 ? [...licenses] : [undefined];

  return (
    <div className="flex flex-col gap-5">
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
                    icon={<span aria-hidden="true">{CHECK_MARK}</span>}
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
        <TagInput
          id={SELECTION_TAG_INPUT_ID}
          label={t("admin.batch.tagInput")}
          placeholder={t("admin.edit.tagsPlaceholder")}
          suggestions={tagSuggestions}
          multiple
          onSubmit={(text) => {
            const tags = splitTags(text);
            return tags.length > 0 && apply(addTags(ids, tags));
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={runOnField((tags) => addTags(ids, tags))}>
            {t("admin.batch.addTags")}
          </Button>
          <Button size="sm" variant="outline" onClick={runOnField((tags) => removeTags(ids, tags))}>
            {t("admin.batch.removeTags")}
          </Button>
          <Button size="sm" variant="outline" onClick={runOnField((tags) => replaceTags(ids, tags), true)}>
            {t("admin.batch.replaceTag")}
          </Button>
        </div>
      </section>

      {topTags.length > 0 ? (
        <section aria-labelledby={topId} className={sectionClass}>
          <h3 id={topId} className={headingClass}>
            {t("admin.commonTags.title")}
          </h3>
          <ul className="flex flex-wrap gap-2">
            {topTags.map((tag) => {
              const have = countWithTag(data, ids, tag);
              const all = have === ids.length;
              return (
                <li key={tag}>
                  <TagChip
                    label={t("admin.batch.tagCoverage", { tag, have, total: ids.length })}
                    selected={all}
                    icon={<CheckIcon />}
                    title={all ? t("admin.batch.removeFromAll") : t("admin.batch.addToAll")}
                    className="max-w-full whitespace-normal break-all text-left"
                    onClick={() => {
                      apply(toggleBatchTag(ids, tag));
                    }}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className={sectionClass}>
        <h3 className={headingClass}>{t("admin.batch.setVisibility")}</h3>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              apply(setHidden(ids, true));
            }}
          >
            {t("admin.batch.hide")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              apply(setHidden(ids, false));
            }}
          >
            {t("admin.batch.show")}
          </Button>
        </div>
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>{t("admin.batch.setDownload")}</h3>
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
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>{t("admin.batch.setLicense")}</h3>
        <Dropdown
          aria-label={t("admin.batch.setLicense")}
          label={onlyLicense ? <LicenseText license={onlyLicense} fullName={t(`photo.license.${onlyLicense}`)} /> : t("admin.batch.setLicense")}
          options={LICENSES.map((l) => ({ value: l, label: licenseLabel(l, t(`photo.license.${l}`)) }))}
          value={onlyLicense ?? ""}
          onValueChange={(v) => {
            apply(setLicense(ids, v as License));
          }}
          className="h-auto min-h-10 w-full justify-start whitespace-normal py-2 text-left"
        />
      </section>

      <section className={sectionClass}>
        <h3 className={headingClass}>{t("admin.batch.setLocation")}</h3>
        <PlaceEditor
          value={undefined}
          onApply={(geo) => {
            apply(setGeoOverride(ids, geo));
          }}
        />
      </section>

      <Button
        variant="destructive"
        onClick={() => {
          onDelete(ids);
        }}
      >
        {t("admin.batch.delete", { count: ids.length })}
      </Button>
    </div>
  );
}

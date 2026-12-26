// Tag management: global rename, merge, delete, the alias table, adding common tags and removing them
// (after a confirmation dialog). Data operations come from core.

import { useId, useState } from "react";
import { Button, CheckIcon, Dialog, Input, TagChip, useTranslation } from "@gallery/ui";
import { normalizeTag } from "@gallery/shared";
import { addAlias, addCommonTag, allTagCounts, deleteTag, mergeTags, removeAlias, removeCommonTag, renameTag } from "../../core/index.ts";
import type { Edit, EditorData } from "../../core/index.ts";
import { CommonTagAdd } from "./CommonTags.tsx";
import { ConfirmDialog } from "./ConfirmDialog.tsx";

export interface TagManagerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: EditorData;
  apply: (edit: Edit) => boolean;
}

export function TagManager({ open, onOpenChange, data, apply }: TagManagerProps) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removeCommon, setRemoveCommon] = useState<string | null>(null);
  const ids = useId();
  const tags = allTagCounts(data);
  const extra = [...new Set([...Object.keys(data.aliases), ...data.commonTags])].sort();
  // Canonical tags with aliases and common tags with no photos are still listed so they can be managed.
  const listed = [...tags, ...extra.filter((c) => !tags.some((x) => x.tag === c)).map((tag) => ({ tag, count: 0 }))];
  const selected = current !== null && listed.some((x) => x.tag === current) ? current : null;
  const count = listed.find((x) => x.tag === selected)?.count ?? 0;
  const value = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value ?? "";
  const run = (edit: Edit, next: string | null) => {
    if (apply(edit)) setCurrent(next);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setConfirmDelete(false);
        onOpenChange(o);
      }}
      title={t("admin.tags.manage")}
    >
      <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto text-sm">
        <section aria-labelledby={`${ids}-common`} className="flex flex-col gap-2">
          <h3 id={`${ids}-common`} className="font-semibold">
            {t("admin.commonTags.title")}
          </h3>
          {data.commonTags.length === 0 ? <p className="text-muted-foreground">{t("admin.commonTags.empty")}</p> : null}
          <ul className="flex flex-wrap gap-2">
            {data.commonTags.map((tag) => (
              <li key={tag}>
                <TagChip
                  label={tag}
                  aria-label={t("admin.commonTags.remove", { tag })}
                  title={t("admin.commonTags.remove", { tag })}
                  className="max-w-full whitespace-normal break-all"
                  onClick={() => {
                    setRemoveCommon(tag);
                  }}
                />
              </li>
            ))}
          </ul>
          <CommonTagAdd suggestions={tags.map((x) => x.tag)} onAdd={(tag) => apply(addCommonTag(tag))} />
        </section>

        {listed.length === 0 ? <p className="text-muted-foreground">{t("admin.tags.empty")}</p> : null}
        <ul className="flex flex-wrap gap-2">
          {listed.map((x) => (
            <li key={x.tag}>
              <TagChip
                label={x.tag}
                count={x.count}
                selected={x.tag === selected}
                icon={<CheckIcon />}
                title={t("admin.tags.usage", { count: x.count })}
                className="max-w-full whitespace-normal break-all"
                onClick={() => {
                  setConfirmDelete(false);
                  setCurrent(x.tag);
                }}
              />
            </li>
          ))}
        </ul>

        {selected !== null ? (
          <div key={selected} className="flex flex-col gap-4 border-t border-border pt-4">
            <p className="break-all font-semibold">
              {selected} <span className="font-normal text-muted-foreground">{t("admin.tags.usage", { count })}</span>
            </p>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${ids}-rename`}>{t("admin.tags.newName")}</label>
              <div className="flex gap-2">
                <Input id={`${ids}-rename`} className="min-w-0 flex-1" />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-10"
                  onClick={() => {
                    const to = value(`${ids}-rename`);
                    if (to.trim() !== "") run(renameTag(selected, to), normalizeTag(to));
                  }}
                >
                  {t("admin.tags.rename")}
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${ids}-merge`}>{t("admin.tags.mergeInto")}</label>
              <div className="flex gap-2">
                <Input id={`${ids}-merge`} list={`${ids}-all`} placeholder={t("admin.tags.target")} className="min-w-0 flex-1" />
                <datalist id={`${ids}-all`}>
                  {listed.map((x) => (
                    <option key={x.tag} value={x.tag} />
                  ))}
                </datalist>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-10"
                  onClick={() => {
                    const to = value(`${ids}-merge`);
                    if (to.trim() !== "") run(mergeTags([selected], to), normalizeTag(to));
                  }}
                >
                  {t("admin.tags.merge")}
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span>{t("admin.tags.aliases")}</span>
              <div className="flex flex-wrap gap-2">
                {(data.aliases[selected] ?? []).map((a) => (
                  <TagChip
                    key={a}
                    label={a}
                    aria-label={t("admin.tags.removeAlias", { alias: a })}
                    onClick={() => {
                      apply(removeAlias(a));
                    }}
                  />
                ))}
              </div>
              <div className="flex gap-2">
                <Input id={`${ids}-alias`} aria-label={t("admin.tags.aliasInput", { tag: selected })} className="min-w-0 flex-1" />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-10"
                  onClick={() => {
                    const a = value(`${ids}-alias`);
                    if (a.trim() === "") return;
                    if (apply(addAlias(a, selected))) {
                      const field = document.getElementById(`${ids}-alias`) as HTMLInputElement | null;
                      if (field) field.value = "";
                    }
                  }}
                >
                  {t("admin.tags.addAlias")}
                </Button>
              </div>
            </div>

            {confirmDelete ? (
              <div role="alert" className="flex flex-col gap-2 rounded-md border border-destructive p-3">
                <p>{t("admin.tags.confirmDelete", { tag: selected, count })}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setConfirmDelete(false);
                    }}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      setConfirmDelete(false);
                      run(deleteTag(selected), null);
                    }}
                  >
                    {t("common.confirm")}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  setConfirmDelete(true);
                }}
              >
                {t("admin.tags.delete")}
              </Button>
            )}
          </div>
        ) : null}
      </div>
      <ConfirmDialog
        open={removeCommon !== null}
        title={t("admin.commonTags.removeTitle")}
        description={t("admin.commonTags.removeConfirm", { tag: removeCommon ?? "" })}
        confirmLabel={t("admin.commonTags.removeAction")}
        destructive
        onConfirm={() => {
          if (removeCommon !== null) apply(removeCommonTag(removeCommon));
          setRemoveCommon(null);
        }}
        onCancel={() => {
          setRemoveCommon(null);
        }}
      />
    </Dialog>
  );
}

// Diff preview before saving: every changed file, photo field, alias, common tag and the derived index counts.
// The preview comes from POST /api/preview, computed from the same bytes the save writes.

import { Button, Dialog, useTranslation } from "@gallery/ui";
import type { FieldChange, SavePreview } from "../../core/index.ts";

/** Photo fields with a translated label; any other field is shown by its JSON name. */
const LABELLED_FIELDS = new Set([
  "title",
  "description",
  "takenAt",
  "year",
  "dateSource",
  "tags",
  "downloadable",
  "license",
  "geoOverride",
]);

export type SaveErrorKind = "conflict" | "invalid" | "network" | "other";

export interface SaveDialogProps {
  open: boolean;
  busy: boolean;
  preview: SavePreview | undefined;
  error: { kind: SaveErrorKind; detail: string } | undefined;
  onConfirm: () => void;
  onClose: () => void;
  onReload: () => void;
}

const json = (v: unknown) => JSON.stringify(v);

function Value({ present, value }: { present: boolean; value: unknown }) {
  const { t } = useTranslation();
  if (!present) return <span className="text-muted-foreground">{t("admin.diff.none")}</span>;
  return <code className="break-all rounded bg-muted px-1">{json(value)}</code>;
}

/** `hidden` is shown as the public state the edit panel's checkbox sets (公開：是 → 否 / Public: yes → no). */
function PublicValue({ present, hidden }: { present: boolean; hidden: unknown }) {
  const { t } = useTranslation();
  if (!present) return <span className="text-muted-foreground">{t("admin.diff.none")}</span>;
  return <span>{hidden === true ? t("admin.diff.no") : t("admin.diff.yes")}</span>;
}

function FieldRow({ change }: { change: FieldChange }) {
  const { t } = useTranslation();
  if (change.field === "hidden") {
    return (
      <li data-field={change.field} className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-medium">{t("admin.diff.field.public")}</span>
        <PublicValue present={"before" in change} hidden={change.before} />
        <span aria-hidden="true">{t("admin.diff.arrow")}</span>
        <PublicValue present={"after" in change} hidden={change.after} />
      </li>
    );
  }
  return (
    <li data-field={change.field} className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="font-medium">
        {LABELLED_FIELDS.has(change.field) ? t(`admin.diff.field.${change.field}`) : <code>{change.field}</code>}
      </span>
      <Value present={"before" in change} value={change.before} />
      <span aria-hidden="true">{t("admin.diff.arrow")}</span>
      <Value present={"after" in change} value={change.after} />
    </li>
  );
}

export function SaveDialog({ open, busy, preview, error, onConfirm, onClose, onReload }: SaveDialogProps) {
  const { t } = useTranslation();
  // photos-unknown.json holds undated photos (W4.91): named like the year row's chip.
  const yearName = (year: number | string | undefined) => (year === "unknown" ? t("admin.years.unknown") : String(year));
  const empty = preview !== undefined && preview.files.length === 0;
  const errorText =
    error === undefined
      ? undefined
      : error.kind === "conflict"
        ? t("admin.save.conflict")
        : error.kind === "invalid"
          ? t("admin.save.invalid")
          : error.kind === "network"
            ? t("error.network")
            : t("admin.save.failed", { reason: error.detail });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={t("admin.save.preview")}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button onClick={onConfirm} disabled={busy || preview === undefined || empty || error?.kind === "conflict"}>
            {t("admin.save.confirm")}
          </Button>
        </>
      }
    >
      <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto text-sm" aria-busy={busy}>
        {errorText ? (
          <div role="alert" className="flex flex-col gap-2 rounded-md border border-destructive p-3">
            <p>{errorText}</p>
            {error?.kind === "conflict" ? (
              <div className="flex flex-col gap-2">
                <p className="text-muted-foreground">{t("admin.save.reloadConfirm")}</p>
                <Button size="sm" variant="outline" onClick={onReload}>
                  {t("admin.save.reload")}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
        {busy && preview === undefined ? <p>{t("common.loading")}</p> : null}
        {empty ? <p>{t("admin.save.nothing")}</p> : null}
        {preview && !empty ? (
          <>
            <section>
              <h3 className="mb-1 font-semibold">{t("admin.diff.files")}</h3>
              <ul className="flex flex-col gap-1">
                {preview.files.map((f) => (
                  <li key={f.file} className="flex flex-wrap gap-2">
                    <code className="break-all">{f.file}</code>
                    <span>{t(`admin.diff.action.${f.action}`)}</span>
                  </li>
                ))}
              </ul>
            </section>
            {preview.photos.length > 0 ? (
              <section>
                <h3 className="mb-1 font-semibold">{t("admin.diff.photos")}</h3>
                <ul className="flex flex-col gap-3">
                  {preview.photos.map((p) => (
                    <li key={p.id} data-photo={p.id} className="flex min-w-0 flex-col gap-1 border-b border-border pb-2">
                      <code className="break-all text-xs">{p.id}</code>
                      {p.kind === "deleted" ? <span>{t("admin.diff.deleted")}</span> : null}
                      {p.toYear !== undefined && p.toYear !== p.fromYear ? (
                        <span>{t("admin.diff.moved", { from: yearName(p.fromYear), to: yearName(p.toYear) })}</span>
                      ) : null}
                      <ul className="flex flex-col gap-1">
                        {p.fields.map((f) => (
                          <FieldRow key={f.field} change={f} />
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {preview.aliases.length > 0 ? (
              <section>
                <h3 className="mb-1 font-semibold">{t("admin.diff.aliases")}</h3>
                <ul className="flex flex-col gap-1">
                  {preview.aliases.map((a) => (
                    <li key={a.tag} className="flex flex-wrap items-baseline gap-2">
                      <code>{a.tag}</code>
                      <Value present={a.before !== undefined} value={a.before} />
                      <span aria-hidden="true">{t("admin.diff.arrow")}</span>
                      <Value present={a.after !== undefined} value={a.after} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {preview.commonTags.length > 0 ? (
              <section>
                <h3 className="mb-1 font-semibold">{t("admin.commonTags.title")}</h3>
                <ul className="flex flex-col gap-1">
                  {preview.commonTags.map((c) => (
                    <li key={c.tag} data-common-tag={c.tag} className="break-all">
                      {c.action === "add" ? t("admin.diff.commonTagAdded", { tag: c.tag }) : t("admin.diff.commonTagRemoved", { tag: c.tag })}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {preview.index.length > 0 ? <p>{t("admin.diff.index")}</p> : null}
            {preview.ledger.length > 0 ? <p>{t("admin.diff.ledger", { count: preview.ledger.length })}</p> : null}
          </>
        ) : null}
      </div>
    </Dialog>
  );
}

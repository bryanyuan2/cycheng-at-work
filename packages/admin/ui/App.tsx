// The admin tool: filter, select, edit, preview and save. Edits go through the core's Undo/Redo store;
// nothing is written until the owner confirms the diff preview.

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { AppHeader, Button, ChevronLeftIcon, ChevronRightIcon, Toast, cn, formatDate, useLanguage, useTranslation } from "@gallery/ui";
import { effectiveFeaturedTags, DEFAULT_FEATURED_LIMIT } from "@gallery/shared";
import type { Config, Photo } from "@gallery/shared";
import {
  allTagCounts,
  commonTagCounts,
  createEditorStore,
  deletePhotos,
  EditError,
  editorDataFrom,
  photoList,
  setDownloadable,
  toSaveRequest,
  TOP_TAG_LIMIT,
} from "../core/index.ts";
import type { Edit, EditorData, SavePreview } from "../core/index.ts";
import { ApiError } from "./api.ts";
import type { AdminApi } from "./api.ts";
import type { UiConfig } from "./boot.ts";
import { groupByDay } from "./days.ts";
import { applyFilters, filingCountsOf, INITIAL_FILTERS, yearCountsOf } from "./filters.ts";
import type { Filters, Label } from "./filters.ts";
import { downloadGpsCount } from "./gps.ts";
import { addIds, clickSelect, EMPTY_SELECTION, orderedSelection, removeIds, selectAll, selectOnly, stepFrom } from "./selection.ts";
import type { Selection } from "./selection.ts";
import { fallbackThumbUrl, localThumbUrl } from "./thumbs.ts";
import { BatchPanel } from "./components/BatchPanel.tsx";
import { ConfirmDialog } from "./components/ConfirmDialog.tsx";
import { EditPanel } from "./components/EditPanel.tsx";
import { SaveDialog } from "./components/SaveDialog.tsx";
import type { SaveErrorKind } from "./components/SaveDialog.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { SELECTION_TAG_INPUT_ID } from "./components/TagInput.tsx";
import { TagManager } from "./components/TagManager.tsx";
import { ThumbWall } from "./components/ThumbWall.tsx";

export interface AppProps {
  api: AdminApi;
  config: UiConfig;
  /** VITE_CDN_BASE_URL: thumbnails fall back to the CDN when the local cache has none. */
  cdnBase?: string | undefined;
  /** The local preview's placeholder setting: thumbnails fall back to placeholders instead (development builds only). */
  placeholder?: boolean | undefined;
}

interface SaveState {
  open: boolean;
  busy: boolean;
  preview?: SavePreview;
  /** The data the preview was computed from; exactly this is saved. */
  sent?: EditorData;
  error?: { kind: SaveErrorKind; detail: string };
}

interface GpsConfirm {
  ids: string[];
  count: number;
  single: boolean;
}

/** The tag bar settings of data/config.json. */
type FeaturedConfig = Pick<Config, "featuredTags" | "featuredLimit">;

const FILTER_SEPARATOR = " · ";

const CLOSED_SAVE: SaveState = { open: false, busy: false };

/** Photos whose record differs from the saved state (edited or deleted). */
function unsavedCount(saved: EditorData | null, data: EditorData | null): number {
  if (!saved || !data || saved === data) return 0;
  const ids = new Set([...Object.keys(saved.photos), ...Object.keys(data.photos)]);
  let n = 0;
  for (const id of ids) if (saved.photos[id] !== data.photos[id]) n++;
  return n;
}

function saveErrorOf(err: unknown): { kind: SaveErrorKind; detail: string } {
  if (err instanceof ApiError) {
    if (err.status === 409) return { kind: "conflict", detail: err.message };
    if (err.status === 400) return { kind: "invalid", detail: err.message };
    if (err.status === 0) return { kind: "network", detail: err.message };
    return { kind: "other", detail: err.message };
  }
  return { kind: "other", detail: err instanceof Error ? err.message : String(err) };
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function App({ api, config, cdnBase, placeholder }: AppProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const [store] = useState(() => createEditorStore());
  const data = useStore(store, (s) => s.data);
  const saved = useStore(store, (s) => s.saved);
  const canUndo = useStore(store, (s) => s.past.length > 0);
  const canRedo = useStore(store, (s) => s.future.length > 0);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [featuredConfig, setFeaturedConfig] = useState<FeaturedConfig>({
    featuredTags: [],
    featuredLimit: DEFAULT_FEATURED_LIMIT,
  });
  const [filters, setFilters] = useState<Filters>(INITIAL_FILTERS);
  const [selection, setSelection] = useState<Selection>(EMPTY_SELECTION);
  const [current, setCurrent] = useState<string | null>(null);
  const [failedThumbs, setFailedThumbs] = useState<ReadonlySet<string>>(new Set());
  const [gpsConfirm, setGpsConfirm] = useState<GpsConfirm | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string[] | null>(null);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [save, setSave] = useState<SaveState>(CLOSED_SAVE);
  const [toast, setToast] = useState<{ title: string; destructive: boolean; seq: number } | null>(null);

  /** Loads the data into the store; resolves the load error (or null) and the tag bar settings of config.json. */
  const fetchData = useCallback(async (): Promise<{ error: string | null; featured?: FeaturedConfig }> => {
    try {
      const loaded = await api.load();
      store.getState().load(editorDataFrom(loaded.photos, loaded.aliases, loaded.commonTags), loaded.revision);
      return { error: null, featured: { featuredTags: loaded.config.featuredTags, featuredLimit: loaded.config.featuredLimit } };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }, [api, store]);
  const reload = async () => {
    const result = await fetchData();
    setLoadError(result.error);
    if (result.featured) setFeaturedConfig(result.featured);
  };
  useEffect(() => {
    let cancelled = false;
    void fetchData().then((result) => {
      if (cancelled) return;
      setLoadError(result.error);
      if (result.featured) setFeaturedConfig(result.featured);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchData]);

  const dirty = data !== saved;
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [dirty]);

  const all = useMemo(() => (data ? photoList(data) : []), [data]);
  const groups = useMemo(() => groupByDay(applyFilters(all, filters)), [all, filters]);
  /** Display order: every selection rule and Left and Right follow it. */
  const order = useMemo(() => groups.flatMap((g) => g.photos.map((p) => p.id)), [groups]);
  const years = useMemo(() => yearCountsOf(all), [all]);
  const filing = useMemo(() => filingCountsOf(all), [all]);
  const hiddenCount = useMemo(() => all.filter((p) => p.hidden).length, [all]);
  const tagCounts = useMemo(() => (data ? allTagCounts(data).map((x) => ({ name: x.tag, count: x.count })) : []), [data]);
  const tagNames = useMemo(() => tagCounts.map((x) => x.name), [tagCounts]);
  const commonCounts = useMemo(() => (data ? commonTagCounts(data).map((x) => ({ name: x.tag, count: x.count })) : []), [data]);
  // The edit panels offer the most-used tags; the tag field's autocomplete lists every tag in the same order.
  const topTagNames = useMemo(() => tagNames.slice(0, TOP_TAG_LIMIT), [tagNames]);
  // The sidebar lists the common tags, or the featured ones while there is no common tag.
  const listedTags = useMemo(() => {
    if (commonCounts.length > 0) return commonCounts;
    const featured = effectiveFeaturedTags({ ...featuredConfig, tags: tagCounts });
    return featured.map((name) => ({ name, count: tagCounts.find((x) => x.name === name)?.count ?? 0 }));
  }, [commonCounts, featuredConfig, tagCounts]);
  const everyTag = useMemo(
    () => [...tagCounts, ...commonCounts.filter((c) => !tagCounts.some((x) => x.name === c.name))],
    [tagCounts, commonCounts],
  );
  const selectedIds = useMemo(() => (data ? [...selection.ids].filter((id) => id in data.photos) : []), [data, selection]);
  const selectedInOrder = useMemo(() => {
    const shown = orderedSelection(selection, order);
    return shown.length === selectedIds.length ? shown : [...shown, ...selectedIds.filter((id) => !order.includes(id))];
  }, [selection, order, selectedIds]);

  const showToast = (title: string, destructive = false) => {
    setToast((prev) => ({ title, destructive, seq: (prev?.seq ?? 0) + 1 }));
  };

  /** Applies one undoable edit; edit errors become a message and leave the state unchanged. */
  const apply = (edit: Edit): boolean => {
    try {
      store.getState().apply(edit);
      return true;
    } catch (err) {
      if (err instanceof EditError) {
        showToast(t(`admin.error.${err.code}`), true);
        return false;
      }
      throw err;
    }
  };

  const requestDownloadable = (ids: string[], on: boolean) => {
    if (!data) return;
    if (on) {
      const count = downloadGpsCount(data, ids);
      if (count > 0) {
        setGpsConfirm({ ids, count, single: ids.length === 1 });
        return;
      }
    }
    apply(setDownloadable(ids, on));
  };

  const changeFilters = (next: Filters) => {
    setFilters(next);
    setSelection(EMPTY_SELECTION);
    setCurrent(null);
  };

  // Previous and next start from the photo the panel shows; the last clicked photo may no longer be selected.
  const stepBase = selectedIds.length === 1 ? (selectedIds[0] ?? null) : (current ?? selection.anchor);
  // The last display order that held that photo, so it keeps its place when an edit takes it off the wall.
  const [lastOrder, setLastOrder] = useState<readonly string[]>([]);
  if (stepBase !== null && order !== lastOrder && order.includes(stepBase)) setLastOrder(order);
  const neighbour = (delta: -1 | 1) => stepFrom(order, lastOrder, stepBase, delta);
  const move = (delta: -1 | 1) => {
    const next = neighbour(delta);
    if (next === undefined) return;
    setSelection(selectOnly(next));
    setCurrent(next);
  };

  // Set while a save request is in flight; see confirmSave.
  const savingRef = useRef(false);

  const openPreview = async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const state = store.getState();
    const sent = state.data;
    if (!sent) return;
    setSave({ open: true, busy: true });
    try {
      const preview = await api.preview(toSaveRequest(sent, state.revision));
      setSave({ open: true, busy: false, preview, sent });
    } catch (err) {
      setSave({ open: true, busy: false, error: saveErrorOf(err) });
    }
  };

  const confirmSave = async () => {
    const { sent, preview } = save;
    // The ref is synchronous: `save.busy` is stale until the next render, so two
    // confirms in one frame (Ctrl+S twice, or Ctrl+S plus a click) would both pass it.
    if (!sent || !preview || save.busy || savingRef.current) return;
    savingRef.current = true;
    setSave({ ...save, busy: true });
    try {
      const result = await api.save(toSaveRequest(sent, store.getState().revision));
      store.getState().markSaved(result.data.revision, sent);
      setSave(CLOSED_SAVE);
      showToast(t("admin.save.saved"));
    } catch (err) {
      setSave({ ...save, busy: false, error: saveErrorOf(err) });
    } finally {
      savingRef.current = false;
    }
  };

  const reloadAfterConflict = async () => {
    setSave(CLOSED_SAVE);
    setSelection(EMPTY_SELECTION);
    setCurrent(null);
    await reload();
  };

  const otherDialogOpen = gpsConfirm !== null || deleteConfirm !== null || tagManagerOpen;

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === "s") {
      e.preventDefault();
      if (otherDialogOpen) return;
      if (save.open) void confirmSave();
      else void openPreview();
      return;
    }
    if (otherDialogOpen || save.open || isTypingTarget(e.target)) return;
    if (mod && key === "z") {
      e.preventDefault();
      if (e.shiftKey) store.getState().redo();
      else store.getState().undo();
      return;
    }
    if (mod && key === "y") {
      e.preventDefault();
      store.getState().redo();
      return;
    }
    if (mod || e.altKey) return;
    if (key === "t" && selectedIds.length > 0) {
      const field = document.getElementById(SELECTION_TAG_INPUT_ID);
      if (field) {
        e.preventDefault();
        field.focus();
      }
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      move(e.key === "ArrowLeft" ? -1 : 1);
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      onKeyDown(e);
    };
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
    };
  }, []);

  const thumbSrc = (photo: Photo) =>
    failedThumbs.has(photo.id) ? (fallbackThumbUrl(photo, { cdnBase, placeholder }) ?? localThumbUrl(photo.id)) : localThumbUrl(photo.id);
  const onThumbError = (id: string) => {
    setFailedThumbs((prev) => (prev.has(id) ? prev : new Set([...prev, id])));
  };
  const pending = unsavedCount(saved, data);
  const labelName = (label: Label): string => {
    switch (label.kind) {
      case "filed":
        return t("admin.filing.filed");
      case "hidden":
        return t("admin.filter.hidden");
      case "tag":
        return label.tag;
      case "year":
        return String(label.year);
    }
  };
  const filterNames = [
    ...(filters.todo.includes("unfiled") ? [t("admin.filing.unfiled")] : []),
    ...(filters.todo.includes("unknownYear") ? [t("admin.years.unknown")] : []),
    ...(filters.label === null ? [] : [labelName(filters.label)]),
  ];
  const filterText = filterNames.length === 0 ? t("admin.sidebar.all") : filterNames.join(FILTER_SEPARATOR);
  const single = selectedIds.length === 1 && data ? data.photos[selectedIds[0] as string] : undefined;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground lg:h-screen">
      {/* The admin name is longer than the site's: it may shrink and wrap instead of pushing the controls out. */}
      <AppHeader
        title={t("admin.title")}
        renderTitle={({ className, children }) => <span className={cn(className, "min-w-0 shrink break-words")}>{children}</span>}
        actions={
          <div
            role="toolbar"
            aria-label={t("admin.toolbar.label")}
            className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 sm:max-w-md lg:max-w-none"
          >
            {data !== null ? (
              <div data-filing-progress="" className="mr-auto flex items-center gap-2 max-sm:w-full lg:mr-2">
                <div
                  role="progressbar"
                  aria-label={t("admin.filing.filed")}
                  aria-valuemin={0}
                  aria-valuemax={all.length}
                  aria-valuenow={filing.filed}
                  className="hidden h-2 w-24 overflow-hidden rounded-full bg-muted lg:block"
                >
                  <div className="h-full bg-primary" style={{ width: `${all.length === 0 ? 0 : (filing.filed / all.length) * 100}%` }} />
                </div>
                <span className="whitespace-nowrap text-sm">{t("admin.filing.progress", { filed: filing.filed, total: all.length })}</span>
              </div>
            ) : null}
            <Button size="sm" variant="outline" disabled={!canUndo} onClick={() => store.getState().undo()}>
              {t("admin.history.undo")}
            </Button>
            <Button size="sm" variant="outline" disabled={!canRedo} onClick={() => store.getState().redo()}>
              {t("admin.history.redo")}
            </Button>
            <Button size="sm" disabled={!data} onClick={() => void openPreview()}>
              {pending > 0 ? t("admin.save.saveCount", { count: pending }) : t("admin.save.save")}
            </Button>
          </div>
        }
      />

      {!config.creatorNameSet ? (
        <div role="status" className="border-b border-border bg-muted px-3 py-2 text-sm">
          <p>{t("admin.validation.creatorMissing")}</p>
          <p className="text-muted-foreground">{t("admin.creator.hint")}</p>
        </div>
      ) : null}

      {loadError !== null ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-destructive px-3 py-2 text-sm">
          <span>{t("admin.load.failed", { reason: loadError })}</span>
          <Button size="sm" variant="outline" onClick={() => void reload()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : null}

      {data === null && loadError === null ? <p className="p-4 text-sm">{t("common.loading")}</p> : null}

      {data !== null ? (
        <>
          <div className="mx-auto flex min-h-0 w-full max-w-screen-2xl flex-1 flex-col lg:flex-row">
            <Sidebar
              filters={filters}
              total={all.length}
              hiddenCount={hiddenCount}
              years={years}
              filing={filing}
              listedTags={listedTags}
              allTags={everyTag}
              current={filterText}
              onChange={changeFilters}
              onManageTags={() => setTagManagerOpen(true)}
            />
            <main className="flex h-[70vh] min-w-0 flex-col lg:h-auto lg:flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <h1 className="min-w-0 break-words text-xl font-semibold">{filterText}</h1>
                <span className="text-sm text-muted-foreground">{t("admin.wall.count", { count: order.length })}</span>
                <div role="group" aria-label={t("admin.selection.label")} className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
                  {order.length > 0 ? (
                    <Button size="sm" variant="outline" className="h-auto min-h-8 whitespace-normal" onClick={() => setSelection(selectAll(order))}>
                      {t("admin.selection.selectAllInFilter", { count: order.length })}
                    </Button>
                  ) : null}
                </div>
              </div>
              <div className="min-h-0 flex-1 px-2">
                <ThumbWall
                  groups={groups}
                  selected={selection.ids}
                  current={current}
                  lang={lang}
                  thumbSrc={thumbSrc}
                  onThumbError={onThumbError}
                  onClickThumb={(id, mods) => {
                    setSelection((sel) => clickSelect(sel, id, mods, order));
                    setCurrent(id);
                  }}
                  onSelectIds={(ids, on) => {
                    setSelection((sel) => (on ? addIds(sel, ids) : removeIds(sel, ids)));
                    setCurrent(null);
                  }}
                />
              </div>
            </main>
            <aside
              aria-label={t("admin.panel.label")}
              className="w-full min-w-0 border-t border-border p-4 lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:border-l lg:border-t-0 2xl:w-96"
            >
              {single ? (
                <>
                  <img
                    src={thumbSrc(single)}
                    alt=""
                    data-panel-preview=""
                    width={single.sizes.thumb.width}
                    height={single.sizes.thumb.height}
                    className="mb-3 h-auto max-h-64 w-full rounded-md bg-muted object-contain"
                    onError={() => onThumbError(single.id)}
                  />
                  <div className="mb-4 flex items-start gap-2">
                    <div className="mr-auto min-w-0">
                      <h2 className="break-words text-base font-semibold">
                        {single.title || (single.dateSource === "file" ? t("common.dateUnknown") : formatDate(single.takenAt, lang))}
                      </h2>
                      <p data-file-name="" className="break-all text-xs text-muted-foreground">
                        {single.original.name}
                      </p>
                    </div>
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-9 w-9 shrink-0 [&_svg]:size-4"
                      aria-label={t("admin.panel.previous")}
                      disabled={neighbour(-1) === undefined}
                      onClick={() => move(-1)}
                    >
                      <ChevronLeftIcon />
                    </Button>
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-9 w-9 shrink-0 [&_svg]:size-4"
                      aria-label={t("admin.panel.next")}
                      disabled={neighbour(1) === undefined}
                      onClick={() => move(1)}
                    >
                      <ChevronRightIcon />
                    </Button>
                  </div>
                  <EditPanel
                    photo={single}
                    lang={lang}
                    tagSuggestions={tagCounts}
                    topTags={topTagNames}
                    apply={apply}
                    fileTime={saved?.photos[single.id]?.dateSource === "file" ? saved.photos[single.id]?.takenAt : undefined}
                    onSetDownloadable={requestDownloadable}
                    onDelete={setDeleteConfirm}
                  />
                </>
              ) : selectedIds.length > 1 ? (
                <>
                  <div className="mb-4 flex items-center gap-2">
                    <h2 aria-live="polite" className="mr-auto text-lg font-semibold">
                      {t("admin.selection.count", { count: selectedIds.length })}
                    </h2>
                    <Button size="sm" variant="outline" onClick={() => setSelection(EMPTY_SELECTION)}>
                      {t("admin.selection.clear")}
                    </Button>
                  </div>
                  <BatchPanel
                    data={data}
                    ids={selectedInOrder}
                    tagSuggestions={tagCounts}
                    topTags={topTagNames}
                    apply={apply}
                    onSetDownloadable={requestDownloadable}
                    onDelete={setDeleteConfirm}
                  />
                </>
              ) : (
                <p className="text-sm text-muted-foreground">{t("admin.panel.empty")}</p>
              )}
            </aside>
          </div>

          <TagManager open={tagManagerOpen} onOpenChange={setTagManagerOpen} data={data} apply={apply} />
        </>
      ) : null}

      <SaveDialog
        open={save.open}
        busy={save.busy}
        preview={save.preview}
        error={save.error}
        onConfirm={() => void confirmSave()}
        onClose={() => setSave(CLOSED_SAVE)}
        onReload={() => void reloadAfterConflict()}
        photoOf={(id) => save.sent?.photos[id] ?? saved?.photos[id]}
        thumbSrc={thumbSrc}
        onThumbError={onThumbError}
      />

      <ConfirmDialog
        open={gpsConfirm !== null}
        title={t("admin.download.gpsTitle")}
        description={
          gpsConfirm?.single ? t("admin.download.gpsWarning") : t("admin.download.gpsConfirm", { count: gpsConfirm?.count ?? 0 })
        }
        confirmLabel={t("admin.download.enable")}
        onConfirm={() => {
          if (gpsConfirm) apply(setDownloadable(gpsConfirm.ids, true));
          setGpsConfirm(null);
        }}
        onCancel={() => setGpsConfirm(null)}
      />

      <ConfirmDialog
        open={deleteConfirm !== null}
        title={t("admin.photo.delete")}
        description={
          deleteConfirm !== null && deleteConfirm.length > 1
            ? t("admin.photo.confirmDeleteMany", { count: deleteConfirm.length })
            : t("admin.photo.confirmDelete")
        }
        confirmLabel={t("common.delete")}
        destructive
        onConfirm={() => {
          if (deleteConfirm) apply(deletePhotos(deleteConfirm));
          setDeleteConfirm(null);
        }}
        onCancel={() => setDeleteConfirm(null)}
      />

      {toast ? (
        <Toast
          key={toast.seq}
          open
          onOpenChange={(o) => {
            if (!o) setToast(null);
          }}
          title={toast.title}
          variant={toast.destructive ? "destructive" : "default"}
        />
      ) : null}
    </div>
  );
}


// Editing state with Undo and Redo stacks (Zustand vanilla store; the UI binds it with `useStore`).
// Browser-safe.

import { createStore } from "zustand/vanilla";
import type { StoreApi } from "zustand/vanilla";
import type { EditorData } from "./editor-data.ts";
import type { Edit } from "./ops.ts";

export interface EditorState {
  /** State as last loaded or saved; `data !== saved` means there are unsaved changes. */
  saved: EditorData | null;
  data: EditorData | null;
  /** Revision of the data files `saved` came from; sent back with the save request. */
  revision: string;
  past: EditorData[];
  future: EditorData[];
  /** Replaces everything (initial load or reload after save) and clears the history. */
  load: (data: EditorData, revision: string) => void;
  /** Applies one edit as one undoable step. Returns false when it changed nothing (no history entry). Throws EditError unchanged. */
  apply: (edit: Edit) => boolean;
  undo: () => void;
  redo: () => void;
  /**
   * After a successful save of `sent` (the data the request was built from): `sent` becomes the
   * saved baseline, so edits made while the request was in flight stay unsaved. History is kept
   * so edits can be undone and saved again, except when the save deleted photos: those are gone
   * from disk, so they leave the deleted list and no step before the save can bring them back.
   */
  markSaved: (revision: string, sent: EditorData) => void;
  isDirty: () => boolean;
}

export type EditorStore = StoreApi<EditorState>;

export interface EditorStoreOptions {
  /** Maximum number of undo steps kept; default 500. */
  historyLimit?: number;
}

export function createEditorStore(options: EditorStoreOptions = {}): EditorStore {
  const limit = options.historyLimit ?? 500;
  return createStore<EditorState>()((set, get) => ({
    saved: null,
    data: null,
    revision: "",
    past: [],
    future: [],
    load: (data, revision) => {
      set({ saved: data, data, revision, past: [], future: [] });
    },
    apply: (edit) => {
      const { data, past } = get();
      if (!data) return false;
      const next = edit(data);
      if (next === data) return false;
      set({ data: next, past: [...past, data].slice(-limit), future: [] });
      return true;
    },
    undo: () => {
      const { data, past, future } = get();
      const prev = past.at(-1);
      if (!data || !prev) return;
      set({ data: prev, past: past.slice(0, -1), future: [data, ...future] });
    },
    redo: () => {
      const { data, past, future } = get();
      const [next, ...rest] = future;
      if (!data || !next) return;
      set({ data: next, past: [...past, data], future: rest });
    },
    markSaved: (revision, sent) => {
      const { data } = get();
      if (sent.deleted.length === 0) {
        set({ saved: sent, revision });
        return;
      }
      const saved: EditorData = { ...sent, deleted: [] };
      const onDisk = new Set(sent.deleted);
      const current = !data || data === sent ? saved : { ...data, deleted: data.deleted.filter((id) => !onDisk.has(id)) };
      set({ saved, data: current, revision, past: [], future: [] });
    },
    isDirty: () => get().data !== get().saved,
  }));
}

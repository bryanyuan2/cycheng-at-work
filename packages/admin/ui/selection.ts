// Selection logic of the thumbnail wall: pure functions, so component tests only check the wiring.

export interface Selection {
  /** Selected photo ids. */
  readonly ids: ReadonlySet<string>;
  /** Last plainly clicked or toggled id; Shift-click selects the range from here. */
  readonly anchor: string | null;
}

export const EMPTY_SELECTION: Selection = { ids: new Set(), anchor: null };

export interface ClickModifiers {
  /** Ctrl on Windows and Linux, Cmd on macOS: add or remove one photo. */
  toggle: boolean;
  /** Shift: select the range from the anchor. */
  range: boolean;
}

/** Ids between `a` and `b` (inclusive) in display order; just `b` when `a` is not displayed. */
export function rangeBetween(order: readonly string[], a: string, b: string): string[] {
  const i = order.indexOf(a);
  const j = order.indexOf(b);
  if (j < 0) return [];
  if (i < 0) return [b];
  const [from, to] = i <= j ? [i, j] : [j, i];
  return order.slice(from, to + 1);
}

export function toggleId(sel: Selection, id: string): Selection {
  const ids = new Set(sel.ids);
  if (ids.has(id)) ids.delete(id);
  else ids.add(id);
  return { ids, anchor: id };
}

export function selectOnly(id: string): Selection {
  return { ids: new Set([id]), anchor: id };
}

/**
 * A click on a thumbnail. Plain click selects only that photo; toggle adds or removes it;
 * range selects from the anchor to it (added to the selection when toggle is held too).
 */
export function clickSelect(sel: Selection, id: string, mods: ClickModifiers, order: readonly string[]): Selection {
  if (mods.range && sel.anchor !== null) {
    const span = rangeBetween(order, sel.anchor, id);
    const ids = mods.toggle ? new Set([...sel.ids, ...span]) : new Set(span);
    return { ids, anchor: sel.anchor };
  }
  if (mods.toggle) return toggleId(sel, id);
  return selectOnly(id);
}

/** Adds every given id to the selection. */
export function addIds(sel: Selection, ids: readonly string[]): Selection {
  return { ids: new Set([...sel.ids, ...ids]), anchor: ids[0] ?? sel.anchor };
}

/** Takes every given id out of the selection. */
export function removeIds(sel: Selection, ids: readonly string[]): Selection {
  const out = new Set(ids);
  return { ids: new Set([...sel.ids].filter((id) => !out.has(id))), anchor: sel.anchor !== null && out.has(sel.anchor) ? null : sel.anchor };
}

/** Every photo in the current filter results. */
export function selectAll(order: readonly string[]): Selection {
  return { ids: new Set(order), anchor: order[0] ?? null };
}

/** Selected ids in display order, dropping ids that no longer exist. */
export function orderedSelection(sel: Selection, order: readonly string[]): string[] {
  return order.filter((id) => sel.ids.has(id));
}

// ---- Grid geometry ---------------------------------------------------------------

export interface GridLayout {
  columns: number;
  /** Edge of one square cell, in px. */
  cell: number;
  /** Space between cells, in px. */
  gap: number;
  /** Padding around the grid, in px. */
  padding: number;
}

/** Target thumbnail edge; the real edge stretches so the columns fill the width. */
export const TARGET_CELL = 160;
export const GRID_GAP = 8;
export const GRID_PADDING = 8;

/** Columns and cell size for a container width: as many ~160 px cells as fit, at least one. */
export function gridLayout(width: number, target = TARGET_CELL, gap = GRID_GAP, padding = GRID_PADDING): GridLayout {
  const inner = Math.max(0, width - 2 * padding);
  const columns = Math.max(1, Math.floor((inner + gap) / (target + gap)));
  const cell = Math.max(40, Math.floor((inner - gap * (columns - 1)) / columns));
  return { columns, cell, gap, padding };
}

/** Height of the headings above the cells of a row where day groups start, in px. */
export const HEADING_HEIGHT = 40;

/** Height of one virtual row: its headings, a cell and the gap below it. */
export const rowHeight = (layout: GridLayout, heading: boolean): number => (heading ? HEADING_HEIGHT : 0) + layout.cell + layout.gap;

/**
 * Left and Right: the photo before or after the current one in display order, or undefined at the end.
 * A current photo that an edit took off the wall (tagged while "Unfiled" is on, or given another year) keeps
 * its place in `lastOrder`, the last display order that held it, so the next photo is the one that followed it.
 */
export function stepFrom(
  order: readonly string[],
  lastOrder: readonly string[],
  current: string | null,
  delta: -1 | 1,
): string | undefined {
  if (current === null) return delta > 0 ? order[0] : order[order.length - 1];
  const i = order.indexOf(current);
  if (i >= 0) return order[i + delta];
  const at = lastOrder.indexOf(current);
  const shown = new Set(order);
  if (delta > 0) return lastOrder.slice(at + 1).find((id) => shown.has(id));
  return at < 0 ? order[order.length - 1] : lastOrder.slice(0, at).findLast((id) => shown.has(id));
}

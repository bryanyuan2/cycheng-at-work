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

/** Every photo in the current filter results. */
export function selectAll(order: readonly string[]): Selection {
  return { ids: new Set(order), anchor: order[0] ?? null };
}

/** Selected ids in display order, dropping ids that no longer exist. */
export function orderedSelection(sel: Selection, order: readonly string[]): string[] {
  return order.filter((id) => sel.ids.has(id));
}

// ---- Grid geometry and box selection ---------------------------------------------------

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

export const rowCount = (count: number, layout: GridLayout): number => Math.ceil(count / layout.columns);

/** Height of one virtual row: a cell plus the gap below it. */
export const rowHeight = (layout: GridLayout): number => layout.cell + layout.gap;

export interface Box {
  /** Corners in grid content coordinates (px from the top-left of the scrolled content). */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Indices (display order) of the cells a drag box touches. */
export function cellsInBox(box: Box, count: number, layout: GridLayout): number[] {
  const left = Math.min(box.x1, box.x2);
  const right = Math.max(box.x1, box.x2);
  const top = Math.min(box.y1, box.y2);
  const bottom = Math.max(box.y1, box.y2);
  const step = layout.cell + layout.gap;
  const out: number[] = [];
  const rows = rowCount(count, layout);
  const firstRow = Math.max(0, Math.floor((top - layout.padding) / step));
  const lastRow = Math.min(rows - 1, Math.floor((bottom - layout.padding) / step));
  for (let r = firstRow; r <= lastRow; r++) {
    const cellTop = layout.padding + r * step;
    if (cellTop > bottom || cellTop + layout.cell < top) continue;
    for (let c = 0; c < layout.columns; c++) {
      const index = r * layout.columns + c;
      if (index >= count) break;
      const cellLeft = layout.padding + c * step;
      if (cellLeft > right || cellLeft + layout.cell < left) continue;
      out.push(index);
    }
  }
  return out;
}

/** Selection after a drag box: replaces the selection, or adds to it when toggle is held. */
export function boxSelect(sel: Selection, idsInBox: readonly string[], additive: boolean): Selection {
  const ids = additive ? new Set([...sel.ids, ...idsInBox]) : new Set(idsInBox);
  return { ids, anchor: idsInBox[0] ?? sel.anchor };
}

/** Left and Right: the photo before or after the current one in display order. */
export function stepFrom(order: readonly string[], current: string | null, delta: -1 | 1): string | undefined {
  if (order.length === 0) return undefined;
  const i = current === null ? -1 : order.indexOf(current);
  if (i < 0) return delta > 0 ? order[0] : order[order.length - 1];
  const j = Math.min(order.length - 1, Math.max(0, i + delta));
  return order[j];
}

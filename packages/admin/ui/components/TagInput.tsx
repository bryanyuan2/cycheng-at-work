// Tag text field with an autocomplete list attached under it (an ARIA combobox with a listbox):
// every known tag, most-used first, filtered by what is typed. Enter submits the typed tag.

import { useId, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Input, cn } from "@gallery/ui";

/** Id of the tag field of the current selection (single or batch panel); T focuses it. */
export const SELECTION_TAG_INPUT_ID = "admin-selection-tag-input";

export interface TagSuggestion {
  name: string;
  /** Photos with the tag; shown beside it. */
  count: number;
}

export interface TagInputProps {
  label: string;
  placeholder?: string;
  /** Every known tag in display order (most photos first). */
  suggestions: readonly TagSuggestion[];
  /** Returns true when the tag was taken, which clears the field. */
  onSubmit: (tag: string) => boolean;
  /**
   * The field holds a comma-separated list (batch panel): suggestions follow the last item, and
   * choosing one completes that item instead of submitting.
   */
  multiple?: boolean;
  /** Element id; the T shortcut focuses the field with SELECTION_TAG_INPUT_ID. */
  id?: string;
}

const SEPARATOR = /[,，]/;

/** The part of the field the suggestions match: the last comma-separated item when `multiple`. */
function currentTerm(value: string, multiple: boolean): string {
  if (!multiple) return value.trim();
  const parts = value.split(SEPARATOR);
  return (parts[parts.length - 1] ?? "").trim();
}

/** Replaces the last comma-separated item with the chosen tag. */
function completeLast(value: string, tag: string): string {
  const cut = Math.max(value.lastIndexOf(","), value.lastIndexOf("，"));
  return cut < 0 ? tag : `${value.slice(0, cut + 1)} ${tag}`;
}

/** The tag with the matched part in bold. */
function highlight(name: string, term: string): ReactNode {
  const at = term === "" ? -1 : name.toLowerCase().indexOf(term);
  if (at < 0) return name;
  return (
    <>
      {name.slice(0, at)}
      <strong className="font-semibold">{name.slice(at, at + term.length)}</strong>
      {name.slice(at + term.length)}
    </>
  );
}

export function TagInput({ label, placeholder, suggestions, onSubmit, multiple = false, id }: TagInputProps) {
  const listId = useId();
  const autoId = useId();
  const fieldId = id ?? autoId;
  const field = () => document.getElementById(fieldId) as HTMLInputElement | null;
  // The field stays uncontrolled (the batch panel's buttons read and clear it in the DOM); this
  // copy only drives the list.
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const term = currentTerm(value, multiple).toLowerCase();
  const matches = term === "" ? suggestions : suggestions.filter((s) => s.name.toLowerCase().includes(term));
  const shown = open && matches.length > 0;
  const optionId = (i: number) => `${listId}-${String(i)}`;

  const close = () => {
    setOpen(false);
    setActive(-1);
  };

  const moveActive = (next: number) => {
    setActive(next);
    // Keep the active option in view inside the scrolling list.
    document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
  };

  const setField = (next: string) => {
    const el = field();
    if (el) el.value = next;
    setValue(next);
  };

  const submit = (text: string) => {
    setActive(-1);
    if (text.trim() === "") return;
    if (onSubmit(text)) setField("");
  };

  const choose = (tag: string) => {
    if (multiple) {
      setField(completeLast(field()?.value ?? value, tag));
      close();
    } else {
      submit(tag);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp": {
        e.preventDefault();
        const down = e.key === "ArrowDown";
        if (!shown) {
          setOpen(true);
          setActive(down ? 0 : matches.length - 1);
        } else if (down) moveActive((active + 1) % matches.length);
        else moveActive(active <= 0 ? matches.length - 1 : active - 1);
        return;
      }
      case "Enter": {
        e.preventDefault();
        const pick = shown && active >= 0 ? matches[active] : undefined;
        if (pick) choose(pick.name);
        else submit(e.currentTarget.value);
        return;
      }
      case "Escape":
        if (shown) {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
        return;
      default:
    }
  };

  return (
    <div className="relative min-w-0">
      <Input
        id={fieldId}
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={listId}
        aria-activedescendant={shown && active >= 0 ? optionId(active) : undefined}
        placeholder={placeholder}
        autoComplete="off"
        // Open: the field and the list read as one box. Both take the focus colour as their border
        // (the offset focus ring would cut them apart), and a hairline separates the field from the list.
        className={cn(shown && "rounded-b-none border-ring border-b-border focus-visible:ring-0 focus-visible:ring-offset-0")}
        onChange={(e) => {
          setValue(e.currentTarget.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={(e) => {
          setValue(e.currentTarget.value);
          setOpen(true);
        }}
        onClick={() => {
          setOpen(true);
        }}
        onBlur={close}
        onKeyDown={onKeyDown}
      />
      <ul
        id={listId}
        role="listbox"
        hidden={!shown}
        className="absolute inset-x-0 top-full z-30 max-h-64 overflow-y-auto rounded-b-md border border-t-0 border-ring bg-background py-1 shadow-lg"
      >
        {shown
          ? matches.map((s, i) => (
              <li
                key={s.name}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                className={cn(
                  "flex cursor-pointer items-baseline justify-between gap-3 px-3 py-1.5 text-sm text-foreground",
                  i === active && "bg-muted",
                )}
                // Keep focus in the field so the click does not blur and close the list first.
                onMouseDown={(e) => {
                  e.preventDefault();
                }}
                onMouseEnter={() => {
                  setActive(i);
                }}
                onClick={() => {
                  choose(s.name);
                }}
              >
                <span className="min-w-0 break-all">{highlight(s.name, term)}</span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{s.count}</span>
              </li>
            ))
          : null}
      </ul>
    </div>
  );
}

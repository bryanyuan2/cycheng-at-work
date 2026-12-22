// Tag text field with autocomplete (a datalist of known tags). Enter submits the typed tag.

import { useId } from "react";
import type { KeyboardEvent } from "react";
import { Input } from "@gallery/ui";

/** Id of the tag field of the current selection (single or batch panel); T focuses it. */
export const SELECTION_TAG_INPUT_ID = "admin-selection-tag-input";

export interface TagInputProps {
  label: string;
  placeholder?: string;
  suggestions: readonly string[];
  /** Returns true when the tag was taken, which clears the field. */
  onSubmit: (tag: string) => boolean;
  /** Element id; the T shortcut focuses the field with SELECTION_TAG_INPUT_ID. */
  id?: string;
}

export function TagInput({ label, placeholder, suggestions, onSubmit, id }: TagInputProps) {
  const listId = useId();
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const input = e.currentTarget;
    if (input.value.trim() === "") return;
    if (onSubmit(input.value)) input.value = "";
  };
  return (
    <>
      <Input id={id} aria-label={label} placeholder={placeholder} list={listId} autoComplete="off" onKeyDown={onKeyDown} />
      <datalist id={listId}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </>
  );
}

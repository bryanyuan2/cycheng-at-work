// Common tags (常用標籤 / Common tags, FR-7): the filter chips shared by the second row under the
// tag bar and the "Filter" side panel, and the "Add common tag" control at the end of the row.

import { useId } from "react";
import type { KeyboardEvent } from "react";
import { Button, CheckIcon, Input, TagChip, useTranslation } from "@gallery/ui";

export interface CommonTagCount {
  name: string;
  count: number;
}

export interface CommonTagFilterChipsProps {
  /** Common tags in display order (most photos first, ties by name, 0-photo tags last). */
  items: readonly CommonTagCount[];
  /** The tag filter shared with the tag bar. */
  selected: readonly string[];
  onToggle: (tag: string) => void;
}

/** One chip per common tag with its count; selected when the tag filter has the tag. */
export function CommonTagFilterChips({ items, selected, onToggle }: CommonTagFilterChipsProps) {
  return (
    <>
      {items.map((x) => (
        <TagChip
          key={x.name}
          label={x.name}
          count={x.count}
          selected={selected.includes(x.name)}
          icon={<CheckIcon />}
          onClick={() => {
            onToggle(x.name);
          }}
        />
      ))}
    </>
  );
}

export interface CommonTagAddProps {
  /** Existing tags offered as autocomplete. */
  suggestions: readonly string[];
  /** Returns true when the tag was taken, which clears the field. */
  onAdd: (tag: string) => boolean;
}

/** A tag field with autocomplete and an add button; the core normalizes the tag and resolves aliases. */
export function CommonTagAdd({ suggestions, onAdd }: CommonTagAddProps) {
  const { t } = useTranslation();
  const fieldId = useId();
  const listId = useId();
  const submit = (input: HTMLInputElement | null) => {
    if (!input || input.value.trim() === "") return;
    if (onAdd(input.value)) input.value = "";
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    submit(e.currentTarget);
  };
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Input
        id={fieldId}
        aria-label={t("admin.commonTags.add")}
        placeholder={t("admin.commonTags.add")}
        list={listId}
        autoComplete="off"
        className="h-8 w-40"
        onKeyDown={onKeyDown}
      />
      <datalist id={listId}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <Button
        size="sm"
        variant="outline"
        className="h-8 shrink-0"
        onClick={() => {
          submit(document.getElementById(fieldId) as HTMLInputElement | null);
        }}
      >
        {t("admin.edit.addTag")}
      </Button>
    </div>
  );
}

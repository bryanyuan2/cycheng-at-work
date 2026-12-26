// The "Add common tag" control (常用標籤 / Common tags, FR-7) of the tag management dialog.

import { useId } from "react";
import type { KeyboardEvent } from "react";
import { Button, Input, useTranslation } from "@gallery/ui";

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
    <div className="flex items-center gap-2">
      <Input
        id={fieldId}
        aria-label={t("admin.commonTags.add")}
        placeholder={t("admin.commonTags.add")}
        list={listId}
        autoComplete="off"
        className="min-w-0 flex-1"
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
        className="h-10 shrink-0"
        onClick={() => {
          submit(document.getElementById(fieldId) as HTMLInputElement | null);
        }}
      >
        {t("admin.edit.addTag")}
      </Button>
    </div>
  );
}

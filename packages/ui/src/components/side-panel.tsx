import * as D from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

export interface SidePanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children?: ReactNode;
}

/** A panel that slides in from the right edge; full width on phones. */
export function SidePanel({ open, onOpenChange, title, children }: SidePanelProps) {
  const { t } = useTranslation();
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <D.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 w-full max-w-sm overflow-y-auto border-l border-border bg-card p-6 text-card-foreground shadow-lg"
        >
          <D.Title className="text-lg font-semibold">{title}</D.Title>
          <div className="mt-4">{children}</div>
          <D.Close aria-label={t("common.close")} className="absolute right-3 top-3 cursor-pointer rounded p-1 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            {"×"}
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

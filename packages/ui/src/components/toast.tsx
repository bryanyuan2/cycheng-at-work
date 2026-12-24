import * as T from "@radix-ui/react-toast";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/utils.ts";

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <T.Provider>
      {children}
      <T.Viewport className="fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" />
    </T.Provider>
  );
}

export interface ToastProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  variant?: "default" | "destructive";
}

export function Toast({ open, onOpenChange, title, description, variant = "default" }: ToastProps) {
  const { t } = useTranslation();
  return (
    <T.Root
      open={open}
      onOpenChange={onOpenChange}
      className={cn(
        "relative rounded-md border p-4 pr-8 shadow-md",
        variant === "destructive"
          ? "border-destructive bg-destructive text-destructive-foreground"
          : "border-border bg-card text-card-foreground",
      )}
    >
      <T.Title className="text-sm font-semibold">{title}</T.Title>
      {description ? <T.Description className="mt-1 text-sm">{description}</T.Description> : null}
      <T.Close aria-label={t("common.close")} className="absolute right-2 top-2 cursor-pointer rounded p-1 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        {"×"}
      </T.Close>
    </T.Root>
  );
}

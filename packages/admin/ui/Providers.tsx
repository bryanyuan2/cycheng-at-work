// The providers every admin page runs in: theme, language (with the admin's tab title) and toasts.
// Used by main.tsx and by the UI tests, so both render the same setup.

import type { ComponentProps, ReactNode } from "react";
import { LanguageProvider, ThemeProvider, ToastProvider } from "@gallery/ui";

/** Locale key of the browser tab title: the same app name the header shows (FR-7, AC-7.15). */
export const ADMIN_TITLE_KEY = "admin.title";

export interface AdminProvidersProps {
  children: ReactNode;
  /** Test hook: replaces the locale files. */
  resources?: ComponentProps<typeof LanguageProvider>["resources"];
}

export function AdminProviders({ children, resources }: AdminProvidersProps) {
  return (
    <ThemeProvider>
      <LanguageProvider titleKey={ADMIN_TITLE_KEY} resources={resources}>
        <ToastProvider>{children}</ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

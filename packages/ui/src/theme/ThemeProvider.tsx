import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readStorage, writeStorage } from "../lib/storage.ts";

/**
 * "eva" is a high-contrast palette inspired by Evangelion Unit-01 (purple, neon green, orange).
 * It is a dark theme: it keeps the `dark` class (so the dark map style and dark Giscus apply)
 * and adds the `eva` class, whose tokens override the dark ones.
 */
export type ThemeChoice = "system" | "light" | "dark" | "eva";
/** Light or dark base of what is shown; "eva" resolves to "dark". */
export type ResolvedTheme = "light" | "dark";
export const THEME_STORAGE_KEY = "gallery.theme";
const QUERY = "(prefers-color-scheme: dark)";

interface ThemeValue {
  /** What the user picked; "system" by default. */
  theme: ThemeChoice;
  /** What is actually shown; W4 reads this to keep Giscus in sync. */
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemeChoice) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

function systemTheme(): ResolvedTheme {
  return window.matchMedia(QUERY).matches ? "dark" : "light";
}

function storedChoice(): ThemeChoice {
  const v = readStorage(THEME_STORAGE_KEY);
  return v === "light" || v === "dark" || v === "eva" ? v : "system";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>(storedChoice);
  const [system, setSystem] = useState<ResolvedTheme>(systemTheme);

  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const onChange = () => {
      setSystem(mq.matches ? "dark" : "light");
    };
    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
    };
  }, []);

  const resolvedTheme: ResolvedTheme = theme === "system" ? system : theme === "light" ? "light" : "dark";
  const eva = theme === "eva";

  useEffect(() => {
    const root = document.documentElement.classList;
    root.toggle("dark", resolvedTheme === "dark");
    root.toggle("eva", eva);
  }, [resolvedTheme, eva]);

  const setTheme = useCallback((next: ThemeChoice) => {
    setThemeState(next);
    writeStorage(THEME_STORAGE_KEY, next === "system" ? null : next);
  }, []);

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}

// Rendering helpers for admin UI tests.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { LanguageProvider, ThemeProvider, ToastProvider } from "@gallery/ui";
import type { Language } from "@gallery/ui";
import { configSchema } from "@gallery/shared";
import type { Aliases, Photo } from "@gallery/shared";
import { createServer } from "../../server/index.ts";
import type { AdminServer } from "../../server/index.ts";
import { App } from "../App.tsx";
import { createApi } from "../api.ts";
import type { AdminApi, LoadedData } from "../api.ts";
import type { UiConfig } from "../boot.ts";
import zh from "../../../../locales/zh-TW.json";
import en from "../../../../locales/en.json";

export const bundles = { "zh-TW": zh, en } as Record<Language, Record<string, unknown>>;

export interface RenderOptions {
  api: AdminApi;
  lang?: Language;
  config?: UiConfig;
  cdnBase?: string;
  placeholder?: boolean;
}

export async function renderApp({ api, lang = "zh-TW", config = { creatorNameSet: true }, cdnBase, placeholder }: RenderOptions) {
  window.history.replaceState(null, "", `/?lang=${lang}`);
  const user = userEvent.setup();
  const utils = render(
    <ThemeProvider>
      <LanguageProvider resources={bundles}>
        <ToastProvider>
          <App api={api} config={config} cdnBase={cdnBase} placeholder={placeholder} />
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>,
  );
  await screen.findByRole("toolbar", { name: tr(lang, "admin.toolbar.label") });
  return { user, ...utils };
}

/** An API that serves fixed data; preview and save are spies. */
export function fakeApi(photos: Photo[], aliases: Aliases = {}) {
  const data: LoadedData = { revision: "rev-1", photos, aliases, config: configSchema.parse({}) };
  const api = {
    load: vi.fn(() => Promise.resolve(data)),
    preview: vi.fn(() => Promise.resolve({ files: [], photos: [], aliases: [], index: [], ledger: [] })),
    save: vi.fn(() => Promise.reject(new Error("not used"))),
  };
  return api satisfies AdminApi;
}

/** A real admin server on a temp data dir, and an API client for it. */
export async function realApi(dataDir: string): Promise<{ server: AdminServer; api: AdminApi }> {
  const server = createServer({ dataDir, token: "test-token" });
  const url = await server.listen();
  return { server, api: createApi({ token: server.token, baseUrl: url }) };
}

/** Locale lookup for assertions, in the same language as the screen. */
export function tr(lang: Language, key: string, vars: Record<string, string | number> = {}): string {
  const bundle: Record<string, unknown> = bundles[lang];
  const count = vars.count;
  const plural = typeof count === "number" ? (lang === "en" && count === 1 ? "_one" : "_other") : "";
  const lookup = (k: string) =>
    k.split(".").reduce<unknown>((o, part) => (o !== null && typeof o === "object" ? (o as Record<string, unknown>)[part] : undefined), bundle);
  const raw = lookup(`${key}${plural}`) ?? lookup(key);
  if (typeof raw !== "string") throw new Error(`missing locale key ${key}`);
  return raw.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(vars[name] ?? ""));
}

/** The thumbnail cell of a photo. */
export function thumbOf(id: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-testid="thumb"][data-id="${id}"]`);
  if (!el) throw new Error(`thumb ${id} not rendered`);
  return el;
}

/** The clickable button inside a thumbnail cell. */
export function thumbButton(id: string): HTMLElement {
  const button = thumbOf(id).querySelector("button");
  if (!button) throw new Error(`thumb ${id} has no button`);
  return button;
}

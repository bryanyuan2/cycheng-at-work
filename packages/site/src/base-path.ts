// Base path helpers shared by the browser code and the build (vite.config.ts, 404.html).

/** Normalizes a base path to start and end with "/" ("" and undefined become "/"). */
export function normalizeBase(value: string | undefined): string {
  const trimmed = (value ?? "").trim();
  if (trimmed === "" || trimmed === "/") return "/";
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}/`;
}

/** React Router basename: the base path without its trailing slash ("/" stays "/"). */
export function routerBasename(base: string): string {
  const b = normalizeBase(base);
  return b === "/" ? "/" : b.slice(0, -1);
}

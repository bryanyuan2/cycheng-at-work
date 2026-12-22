// GitHub Pages serves 404.html for any unknown path. That page sends the visitor to the
// site root with the original path in ?p=, and the app puts the path back before routing
// (AC-8.9). Browser-safe: main.tsx imports restoreRedirect.
import { normalizeBase } from "../base-path.ts";

export const REDIRECT_PARAM = "p";

/** The inline script of 404.html: base + "?p=" + encoded (path after base + search) + hash. */
export function redirectScript(basePath: string): string {
  const base = normalizeBase(basePath);
  return [
    "(function () {",
    `  var base = ${JSON.stringify(base)};`,
    "  var l = window.location;",
    "  var path = l.pathname.indexOf(base) === 0 ? l.pathname.slice(base.length) : l.pathname.replace(/^\\/+/, '');",
    `  l.replace(l.protocol + '//' + l.host + base + '?${REDIRECT_PARAM}=' + encodeURIComponent('/' + path + l.search) + l.hash);`,
    "})();",
  ].join("\n");
}

/** The whole 404.html; it has no visible text, it only redirects. */
export function notFoundHtml(basePath: string): string {
  return `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="robots" content="noindex" />
    <script>
${redirectScript(basePath)}
    </script>
  </head>
  <body></body>
</html>
`;
}

/** The URL to restore when the page was opened through 404.html, or undefined. */
export function restoreRedirect(loc: { search: string; hash: string }, basePath: string): string | undefined {
  const value = new URLSearchParams(loc.search).get(REDIRECT_PARAM);
  if (value === null || !value.startsWith("/") || value.startsWith("//")) return undefined;
  return normalizeBase(basePath) + value.slice(1) + loc.hash;
}

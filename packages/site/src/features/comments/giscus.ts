// Giscus configuration. Everything comes from build-time env variables or the photo id; the
// site never calls the GitHub API and has no sign-in code (sign-in happens inside the iframe).
import type { ResolvedTheme } from "@gallery/ui";

export const GISCUS_ORIGIN = "https://giscus.app";
export const GISCUS_SCRIPT_SRC = `${GISCUS_ORIGIN}/client.js`;
/** The comment area is always Traditional Chinese, whatever the site language (AC-11.6, AC-13.8). */
export const GISCUS_LANG = "zh-TW";

export interface GiscusRepo {
  repo: string;
  repoId: string;
  category: string;
  categoryId: string;
}

/** The repo settings, or undefined when any is missing (the embed then stays off). */
export function giscusRepo(): GiscusRepo | undefined {
  const env = import.meta.env;
  const repo = env.VITE_GISCUS_REPO ?? "";
  const repoId = env.VITE_GISCUS_REPO_ID ?? "";
  const category = env.VITE_GISCUS_CATEGORY ?? "";
  const categoryId = env.VITE_GISCUS_CATEGORY_ID ?? "";
  if (!repo || !repoId || !category || !categoryId) return undefined;
  return { repo, repoId, category, categoryId };
}

/** The attributes of the Giscus script element for one photo. */
export function giscusAttributes(photoId: string, theme: ResolvedTheme, repo: GiscusRepo): Record<string, string> {
  return {
    "data-repo": repo.repo,
    "data-repo-id": repo.repoId,
    "data-category": repo.category,
    "data-category-id": repo.categoryId,
    "data-mapping": "specific",
    "data-term": photoId,
    "data-strict": "1",
    "data-reactions-enabled": "1",
    "data-emit-metadata": "0",
    "data-input-position": "top",
    "data-theme": theme,
    "data-lang": GISCUS_LANG,
    crossorigin: "anonymous",
  };
}

/** Tells an already loaded Giscus iframe to switch theme. Returns false when there is no iframe yet. */
export function sendGiscusTheme(container: ParentNode, theme: ResolvedTheme): boolean {
  const frame = container.querySelector<HTMLIFrameElement>("iframe.giscus-frame");
  if (!frame?.contentWindow) return false;
  frame.contentWindow.postMessage({ giscus: { setConfig: { theme } } }, GISCUS_ORIGIN);
  return true;
}

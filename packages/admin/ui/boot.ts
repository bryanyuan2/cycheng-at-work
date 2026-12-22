// What the start script injects into the served page: the per-start token and a few config facts.

/** Name of the `<meta>` tag that carries the API token. */
export const TOKEN_META = "admin-token";
/** Id of the `<script type="application/json">` element that carries the UI config. */
export const CONFIG_SCRIPT_ID = "admin-config";

/** Only what the UI needs from data/config.json. */
export interface UiConfig {
  /** Whether data/config.json sets a non-empty creatorName (AC-14.9 reminder). */
  creatorNameSet: boolean;
}

export function readToken(doc: Document): string {
  return doc.querySelector<HTMLMetaElement>(`meta[name="${TOKEN_META}"]`)?.content ?? "";
}

export function readUiConfig(doc: Document): UiConfig {
  const text = doc.getElementById(CONFIG_SCRIPT_ID)?.textContent ?? "";
  try {
    const parsed = JSON.parse(text) as Partial<UiConfig>;
    return { creatorNameSet: parsed.creatorNameSet === true };
  } catch {
    return { creatorNameSet: false };
  }
}

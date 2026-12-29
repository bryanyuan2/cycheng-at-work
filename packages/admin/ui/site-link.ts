/** The published site (owner request, 2026-12-29): the admin runs locally, so the address cannot come from its own location. */
export const LIVE_SITE_URL = "https://bryanyuan2.github.io/cycheng-at-work/";

/** The photo's page on the published site. The trailing slash avoids a redirect. */
export function livePhotoUrl(id: string): string {
  return new URL(`photo/${id}/`, LIVE_SITE_URL).toString();
}

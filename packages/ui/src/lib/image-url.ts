// Resized image URLs with the local-preview placeholder setting (FR-8, AC-8.38).
//
// The placeholder is honoured only when `import.meta.env.DEV` is true. Vite replaces that with
// `false` in a production build, so the placeholder branch and the host string are removed from
// the bundle even when the opt-in variable is set.

/** What a placeholder image needs: the resized image's size and a short label. */
export interface PlaceholderImage {
  width: number;
  height: number;
  label: string;
}

/** The placeholder label of a photo: its title, else the first 8 characters of its id. */
export function placeholderLabel(photo: { id: string; title: string }): string {
  const title = photo.title.trim();
  return title === "" ? photo.id.slice(0, 8) : title;
}

function placeholderUrl({ width, height, label }: PlaceholderImage): string {
  return `https://placehold.co/${width}x${height}?text=${encodeURIComponent(label)}`;
}

/**
 * URL of a resized image: `cdnUrl` (the CDN URL as always), or, in development with the
 * placeholder setting on, a placehold.co image of the same size labelled with `image.label`.
 */
export function resizedImageUrl(cdnUrl: string, image: PlaceholderImage, placeholder: boolean): string {
  if (import.meta.env.DEV && placeholder) return placeholderUrl(image);
  return cdnUrl;
}

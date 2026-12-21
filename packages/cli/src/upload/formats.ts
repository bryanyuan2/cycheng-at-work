import { extensionOf } from "@gallery/shared";

/** How a scanned file is handled (FR-2). */
export type FileKind = "image" | "heic" | "raw" | "video" | "gif" | "other";

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp", "tif", "tiff"]);
const HEIC_EXTS = new Set(["heic", "heif"]);
/** RAW formats are P2: listed so they get a specific warning, then skipped (AC-2.7). */
export const RAW_EXTS: readonly string[] = ["cr2", "cr3", "nef", "arw", "raf", "orf", "rw2", "dng"];
const VIDEO_EXTS = new Set(["mov", "mp4", "m4v", "avi", "mkv", "mts", "m2ts", "3gp", "wmv", "mpg", "mpeg", "webm"]);

const MIME: Readonly<Record<string, string>> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  tif: "image/tiff",
  tiff: "image/tiff",
  heic: "image/heic",
  heif: "image/heif",
};

export function classifyFile(fileName: string): FileKind {
  const ext = extensionOf(fileName);
  if (IMAGE_EXTS.has(ext)) return "image";
  if (HEIC_EXTS.has(ext)) return "heic";
  if (RAW_EXTS.includes(ext)) return "raw";
  if (ext === "gif") return "gif";
  if (VIDEO_EXTS.has(ext)) return "video";
  return "other";
}

export function isSupported(kind: FileKind): kind is "image" | "heic" {
  return kind === "image" || kind === "heic";
}

/** Whether `ext` is the extension of a supported original. */
export function hasMime(ext: string): boolean {
  return Object.hasOwn(MIME, ext);
}

/** Content-Type of a supported original, by extension. */
export function mimeOf(ext: string): string {
  const mime = MIME[ext];
  if (!mime) throw new Error(`unsupported extension: ${ext}`);
  return mime;
}

/** Human-readable reason a file is skipped as unsupported. */
export function unsupportedReason(kind: FileKind): string {
  switch (kind) {
    case "raw":
      return "RAW files are not supported yet";
    case "video":
      return "video is not supported";
    case "gif":
      return "GIF is not supported";
    default:
      return "unsupported file type";
  }
}

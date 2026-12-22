import type { ReactNode } from "react";
import type { Photo } from "@gallery/shared";

export interface DownloadSlotProps {
  photo: Photo;
}

/** Reserved for W4: the "download original" button of the single photo page. Renders nothing yet. */
export const DownloadSlot: (props: DownloadSlotProps) => ReactNode = () => null;

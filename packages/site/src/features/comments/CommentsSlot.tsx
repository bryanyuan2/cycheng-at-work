import type { ReactNode } from "react";
import type { Photo } from "@gallery/shared";

export interface CommentsSlotProps {
  photo: Photo;
}

/** Reserved for W4: the comment area (Giscus) of the single photo page. Renders nothing yet. */
export const CommentsSlot: (props: CommentsSlotProps) => ReactNode = () => null;

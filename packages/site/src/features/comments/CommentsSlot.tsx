import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Photo } from "@gallery/shared";
import { useTheme, useTranslation } from "@gallery/ui";
import { GISCUS_SCRIPT_SRC, giscusAttributes, giscusRepo, sendGiscusTheme } from "./giscus.ts";

export interface CommentsSlotProps {
  photo: Photo;
}

/** How far before the viewport the embed starts loading. */
const NEAR_VIEWPORT = "300px 0px";

function GiscusEmbed({ photoId }: { photoId: string }) {
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const theme = useRef(resolvedTheme);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const repo = giscusRepo();

  // Wait until the slot comes near the viewport; the wall never reaches this code.
  useEffect(() => {
    const el = box.current;
    if (!el || !repo || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: NEAR_VIEWPORT },
    );
    io.observe(el);
    return () => {
      io.disconnect();
    };
  }, [repo]);

  useEffect(() => {
    const el = box.current;
    const settings = giscusRepo();
    if (!near || !el || !settings) return;
    const script = document.createElement("script");
    script.src = GISCUS_SCRIPT_SRC;
    script.async = true;
    for (const [name, value] of Object.entries(giscusAttributes(photoId, theme.current, settings))) script.setAttribute(name, value);
    script.addEventListener("error", () => {
      setFailed(true);
    });
    el.append(script);
    return () => {
      el.replaceChildren();
    };
  }, [near, photoId]);

  // Theme changes after the embed loaded go to the iframe; before that the script uses the latest theme.
  useEffect(() => {
    theme.current = resolvedTheme;
    if (box.current) sendGiscusTheme(box.current, resolvedTheme);
  }, [resolvedTheme]);

  return (
    <>
      <div ref={box} data-testid="giscus-box" />
      {failed ? <p role="alert">{t("comments.loadError")}</p> : null}
    </>
  );
}

/** The comment area (Giscus) of the single photo page; loads only after it comes near the viewport. */
export function CommentsSlot({ photo }: CommentsSlotProps): ReactNode {
  const { t } = useTranslation();
  return (
    <section aria-label={t("photo.comments.title")} className="flex flex-col gap-2 py-8">
      <h2 className="text-lg font-semibold">{t("photo.comments.title")}</h2>
      <p className="text-sm text-muted-foreground">{t("photo.comments.loginHint")}</p>
      <GiscusEmbed key={photo.id} photoId={photo.id} />
    </section>
  );
}

import { useEffect, useState, type ReactNode } from "react";
import { EyeIcon, formatNumber, useLanguage, useTranslation } from "@gallery/ui";
import { counterUrl, countView } from "./counter.ts";

/** How long a photo must be shown in a visible tab before it counts. */
const SEEN_MS = 1000;

/** True once the tab has been visible for SEEN_MS in all since the component mounted. */
function useSeen(): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    let left = SEEN_MS;
    let since = 0;
    let timer: number | undefined;
    const stop = () => {
      if (timer === undefined) return;
      window.clearTimeout(timer);
      timer = undefined;
      left -= performance.now() - since;
    };
    const update = () => {
      stop();
      if (document.visibilityState !== "visible") return;
      since = performance.now();
      timer = window.setTimeout(() => {
        document.removeEventListener("visibilitychange", update);
        setSeen(true);
      }, Math.max(0, left));
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return seen;
}

function Counter({ photoId, imageSettled }: ViewCountProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const seen = useSeen();
  const [people, setPeople] = useState<number | null>(null);
  const start = seen && imageSettled;

  useEffect(() => {
    if (!start) return;
    let current = true;
    void countView(photoId).then((n) => {
      if (current) setPeople(n);
    });
    return () => {
      current = false;
    };
  }, [start, photoId]);

  // The line keeps its height while it is empty, so nothing moves when the number arrives.
  return (
    <p data-testid="view-count" className="flex h-5 items-center gap-1.5 text-sm whitespace-nowrap text-muted-foreground">
      {people === null ? null : (
        <>
          <EyeIcon className="size-4 shrink-0" />
          {t("photo.views", { count: people, people: formatNumber(people, lang) })}
        </>
      )}
    </p>
  );
}

export interface ViewCountProps {
  photoId: string;
  /** Whether the main image has loaded or failed; the count never competes with it. */
  imageSettled: boolean;
}

/** How many people have seen the photo; nothing when the site has no counter service. */
export function ViewCount(props: ViewCountProps): ReactNode {
  return counterUrl() === "" ? null : <Counter key={props.photoId} {...props} />;
}

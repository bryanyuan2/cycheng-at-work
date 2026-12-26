import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Stats } from "@gallery/shared";
import { TagChip, formatDate, formatNumber, useLanguage, useTranslation } from "@gallery/ui";
import { imageUrl } from "../env.ts";
import { usePhone } from "../gallery/use-phone.ts";
import { Loading, LoadError } from "../layout/status.tsx";
import { loadStats } from "./load.ts";
import { TrendChart } from "./TrendChart.tsx";

/** Periods of the ranking in button order; `param` is the value of `range` in the URL, none for the first. */
const PERIODS = [
  { key: "week", param: null },
  { key: "month", param: "30" },
  { key: "all", param: "all" },
] as const;

/** Column widths of the grid, so the browser takes the smallest image that is sharp enough. */
const IMAGE_SIZES = "(min-width: 1536px) 300px, (min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw";

type State = { status: "loading" | "failed" | "none" } | { status: "ready"; stats: Stats };

function Ranking({ stats }: { stats: Stats }) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const [params, setParams] = useSearchParams();
  const period = PERIODS.find((p) => p.param === params.get("range")) ?? PERIODS[0];
  const rank = stats.ranks[period.key];
  const choose = (param: string | null) => {
    const next = new URLSearchParams(params);
    if (param === null) next.delete("range");
    else next.set("range", param);
    setParams(next, { replace: true });
  };
  return (
    <section aria-labelledby="stats-photos">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="stats-photos" className="text-lg font-semibold">
          {t("stats.photos.title")}
        </h2>
        <div role="group" aria-label={t("stats.period.label")} className="flex gap-1.5">
          {PERIODS.map((p) => (
            <TagChip
              key={p.key}
              label={t(`stats.period.${p.key}`)}
              selected={p === period}
              onClick={() => {
                choose(p.param);
              }}
            />
          ))}
        </div>
      </div>
      {rank.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">{t("stats.empty")}</p>
      ) : (
        <ol data-testid="stats-photos" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {rank.map(({ id, people }, i) => {
            const photo = stats.photos[id];
            // The schema has checked that every ranked photo is there.
            if (!photo) return null;
            const image = { id, title: photo.title, sizes: photo.sizes };
            const { thumb, medium } = photo.sizes;
            const name = photo.title.trim() !== "" ? photo.title : photo.dateSource === "file" ? t("common.dateUnknown") : formatDate(photo.takenAt, lang);
            return (
              <li key={id} className="min-w-0">
                <Link to={`/photo/${id}`} className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                  <span className="relative block aspect-[4/3] overflow-hidden rounded-md bg-muted">
                    <img
                      src={imageUrl("thumb", image)}
                      srcSet={`${imageUrl("thumb", image)} ${String(thumb.width)}w, ${imageUrl("medium", image)} ${String(medium.width)}w`}
                      sizes={IMAGE_SIZES}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover transition-opacity group-hover:opacity-85"
                    />
                    <span
                      className="absolute top-2 left-2 rounded-md px-2 py-0.5 text-sm font-semibold"
                      style={{ background: "var(--tooltip-background)", color: "var(--tooltip-foreground)" }}
                    >
                      {formatNumber(i + 1, lang)}
                    </span>
                  </span>{" "}
                  <span className="mt-1.5 flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate">{name}</span>{" "}
                    <span className="shrink-0 font-semibold">{t("stats.photos.people", { count: people, people: formatNumber(people, lang) })}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** The statistics page (FR-17): the daily trend, then the most seen photos. Loaded on its own (AC-17.11). */
export function StatsPage() {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const phone = usePhone();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    loadStats().then(
      (stats) => {
        if (current) setState(stats ? { status: "ready", stats } : { status: "none" });
      },
      () => {
        if (current) setState({ status: "failed" });
      },
    );
    return () => {
      current = false;
    };
  }, [attempt]);
  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const stats = state.status === "ready" ? state.stats : undefined;
  return (
    <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-8 px-4 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-2xl font-semibold">{t("stats.title")}</h1>
        {stats ? <p className="text-sm text-muted-foreground">{t("stats.through", { date: formatDate(stats.through, lang) })}</p> : null}
      </div>
      {state.status === "loading" ? <Loading /> : null}
      {state.status === "failed" ? <LoadError onRetry={retry} /> : null}
      {state.status === "none" ? <p className="py-8 text-center text-muted-foreground">{t("stats.notReady")}</p> : null}
      {/* Phones show the photos only (owner decision, 2026-12-27). */}
      {stats && !phone ? (
        <section aria-labelledby="stats-trend">
          <h2 id="stats-trend" className="text-lg font-semibold">
            {t("stats.trend.title")}
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">{t("stats.trend.note")}</p>
          <TrendChart daily={stats.daily} />
        </section>
      ) : null}
      {stats ? <Ranking stats={stats} /> : null}
    </div>
  );
}

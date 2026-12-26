import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Stats } from "@gallery/shared";
import { formatDate, formatNumber, useLanguage, useTranslation, type Language } from "@gallery/ui";
import { axisValues, labelledDays } from "./scale.ts";

const HEIGHT = 210;
const TOP = 12;
const BOTTOM = 26;
/** Room right of the last point, for its marker. */
const RIGHT = 8;
/** Width used until the box has been measured. */
const FIRST_WIDTH = 960;
/** Least distance between two date labels. */
const DATE_GAP = 72;
/** Approximate width of a digit of the axis labels. */
const DIGIT = 7.5;

const LOCALE_TAG: Record<Language, string> = { "zh-TW": "zh-TW", en: "en-US" };

/** Day and month without the year: 1/30, Jan 30. */
function shortDate(day: string, lang: Language): string {
  const month = lang === "en" ? "short" : "numeric";
  return new Intl.DateTimeFormat(LOCALE_TAG[lang], { month, day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** The people gained per day as a line (AC-17.7). One series, so its heading is its legend. */
export function TrendChart({ daily }: { daily: Stats["daily"] }) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(FIRST_WIDTH);
  const [active, setActive] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  const values = axisValues(Math.max(0, ...daily.map((d) => d.people)));
  const top = values.at(-1) ?? 1;
  const last = daily.length - 1;
  const left = Math.ceil(formatNumber(top, lang).length * DIGIT) + 12;
  const plot = width - left - RIGHT;
  const x = (i: number) => (last === 0 ? left + plot / 2 : left + (plot * i) / last);
  const y = (people: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - people / top);
  const points = daily.map((d, i) => `${x(i).toFixed(1)} ${y(d.people).toFixed(1)}`);
  const line = `M${points.join("L")}`;
  const labelled = labelledDays(daily.length, plot, DATE_GAP);
  const shown = active === null ? undefined : daily[active];
  const valueText = (people: number) => t("stats.trend.value", { count: people, people: formatNumber(people, lang) });

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const at = e.clientX - e.currentTarget.getBoundingClientRect().left - left;
    setActive(Math.min(last, Math.max(0, Math.round((at / plot) * last))));
  };
  const move = (e: KeyboardEvent) => {
    const from = active ?? last;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setActive(Math.min(last, Math.max(0, to)));
  };

  return (
    <>
      <div
        ref={box}
        role="group"
        aria-label={t("stats.trend.title")}
        tabIndex={0}
        data-testid="trend-chart"
        className="relative rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={(e) => {
          // A lifted finger leaves too; the tapped day then stays until the next tap elsewhere.
          if (e.pointerType !== "touch") setActive(null);
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) setActive(last);
        }}
        onBlur={() => {
          setActive(null);
        }}
        onKeyDown={move}
      >
        <svg aria-hidden="true" width={width} height={HEIGHT} className="block max-w-full text-xs">
          {values.map((v) => (
            <g key={v}>
              <line x1={left} x2={width} y1={y(v)} y2={y(v)} className="stroke-border" strokeOpacity={v === 0 ? 1 : 0.5} />
              <text x={left - 8} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground tabular-nums">
                {formatNumber(v, lang)}
              </text>
            </g>
          ))}
          {daily.map((d, i) =>
            labelled.has(i) ? (
              <text key={d.date} x={i === last && last > 0 ? width : x(i)} y={HEIGHT - 6} textAnchor={i === last && last > 0 ? "end" : "middle"} className="fill-muted-foreground">
                {shortDate(d.date, lang)}
              </text>
            ) : null,
          )}
          {last > 0 ? (
            <>
              <path d={`${line}L${x(last).toFixed(1)} ${String(y(0))}L${x(0).toFixed(1)} ${String(y(0))}Z`} className="fill-primary" fillOpacity={0.1} />
              <path data-testid="trend-line" d={line} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            </>
          ) : null}
          {shown && active !== null ? <line x1={x(active)} x2={x(active)} y1={TOP} y2={y(0)} className="stroke-muted-foreground" /> : null}
          {/* The marker sits on the shown day, or on the last one. */}
          {daily.map((d, i) => (i === (active ?? last) ? <circle key={d.date} data-testid="trend-point" cx={x(i)} cy={y(d.people)} r={4.5} strokeWidth={2} className="fill-primary stroke-background" /> : null))}
        </svg>
        <div aria-live="polite">
          {shown && active !== null ? (
            <p
              data-testid="trend-tip"
              className="pointer-events-none absolute top-0 rounded-md border px-2 py-1 text-xs whitespace-nowrap shadow-md"
              style={{
                // Beside the line, on the side with more room.
                ...(x(active) < width / 2 ? { left: x(active) + 10 } : { right: width - x(active) + 10 }),
                background: "var(--tooltip-background)",
                color: "var(--tooltip-foreground)",
                borderColor: "var(--tooltip-border)",
              }}
            >
              <strong>{valueText(shown.people)}</strong> <span>{formatDate(shown.date, lang)}</span>
            </p>
          ) : null}
        </div>
      </div>
      <table className="sr-only">
        <caption>{t("stats.trend.title")}</caption>
        <tbody>
          {daily.map((d) => (
            <tr key={d.date}>
              <th scope="row">{formatDate(d.date, lang)}</th>
              <td>{valueText(d.people)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

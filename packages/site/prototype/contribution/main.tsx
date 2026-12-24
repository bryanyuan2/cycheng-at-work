import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ContributionGraph, type Lang } from "./ContributionGraph.tsx";
import "./prototype.css";

/** PROTOTYPE preview page: the calendar on its own, fed by the repo's real data/ files. */

interface YearCount {
  year: number;
  count: number;
}
interface PhotoRow {
  takenAt?: string;
  hidden?: boolean;
}

function Preview() {
  const [years, setYears] = useState<number[]>([]);
  const [year, setYear] = useState<number>();
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [lang, setLang] = useState<Lang>("zh-TW");
  const [dark, setDark] = useState(false);
  const [picked, setPicked] = useState<string>();

  useEffect(() => {
    void fetch("/data/index.json")
      .then((r) => r.json() as Promise<{ years: YearCount[] }>)
      .then((i) => {
        const ys = i.years.map((y) => y.year).sort((a, b) => b - a);
        setYears(ys);
        setYear(ys[0]);
      });
  }, []);

  useEffect(() => {
    if (year === undefined) return;
    void fetch(`/data/photos-${String(year)}.json`)
      .then((r) => r.json() as Promise<PhotoRow[]>)
      .then((rows) => {
        const m = new Map<string, number>();
        for (const p of rows) {
          if (p.hidden || !p.takenAt) continue;
          const d = p.takenAt.slice(0, 10);
          m.set(d, (m.get(d) ?? 0) + 1);
        }
        setCounts(m);
        setPicked(undefined);
      });
  }, [year]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="flex gap-2 border-b border-dashed border-border bg-muted/40 px-4 py-2 text-xs">
        <span className="font-semibold">Prototype controls</span>
        <button type="button" className="underline" onClick={() => { setLang(lang === "en" ? "zh-TW" : "en"); }}>
          {lang === "en" ? "→ 中文" : "→ English"}
        </button>
        <button type="button" className="underline" onClick={() => { setDark(!dark); }}>
          {dark ? "→ light" : "→ dark"}
        </button>
        {picked && <span>clicked: {picked}</span>}
      </div>
      <main className="mx-auto max-w-6xl px-4 py-4">
        {/* Stand-ins for what sits above and below in the site. */}
        <div className="mb-4 flex gap-2 opacity-50">
          {["site label", "tag row", "year row"].map((s) => (
            <span key={s} className="rounded-full bg-muted px-3 py-1 text-sm">{s}</span>
          ))}
        </div>
        {year !== undefined && (
          <ContributionGraph
            years={years}
            year={year}
            onYearChange={setYear}
            counts={counts}
            lang={lang}
            dark={dark}
            selectedDate={picked}
            onDayClick={setPicked}
          />
        )}
        <div className="mt-6 grid grid-cols-4 gap-2 opacity-40">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="aspect-[4/3] rounded bg-muted" />
          ))}
        </div>
      </main>
    </div>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<StrictMode><Preview /></StrictMode>);

import { useState } from "react";
import { formatDate, formatPaise } from "@/lib/format";

/** Simple accessible bar chart of daily net online revenue. */
export function EarningsChart({ series }: { series: { date: string; netPaise: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...series.map((s) => s.netPaise));
  const total = series.reduce((s, x) => s + x.netPaise, 0);
  const shown = hover !== null ? series[hover] : null;
  return (
    <figure>
      <figcaption className="mb-3 flex items-baseline justify-between text-sm">
        <span className="font-semibold text-slate-900">Daily online revenue (after refunds)</span>
        <span className="text-slate-500">{shown ? `${formatDate(`${shown.date}T12:00:00+05:30`, { day: "numeric", month: "short" })}: ${formatPaise(shown.netPaise)}` : `Total ${formatPaise(total)}`}</span>
      </figcaption>
      <div className="flex h-32 items-end gap-[2px]" role="img" aria-label={`Bar chart of daily revenue, total ${formatPaise(total)}`}>
        {series.map((s, i) => (
          <div
            key={s.date}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            className={`flex-1 rounded-t-sm transition ${s.netPaise > 0 ? (hover === i ? "bg-brand-800" : "bg-brand-500") : "bg-slate-100"}`}
            style={{ height: `${Math.max(3, (s.netPaise / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-slate-400">
        <span>{series[0] && formatDate(`${series[0].date}T12:00:00+05:30`, { day: "numeric", month: "short" })}</span>
        <span>Today</span>
      </div>
    </figure>
  );
}

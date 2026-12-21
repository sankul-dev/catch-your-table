import { STATUS_LABEL, type BookingView } from "@/lib/bookings";
import { formatDate, formatTime } from "@/lib/format";

export function StatusBadge({ status }: { status: BookingView["status"] }) {
  const s = STATUS_LABEL[status];
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>{s.label}</span>;
}

export function SlotList({ slots, compact = false }: { slots: BookingView["slots"]; compact?: boolean }) {
  return (
    <ul className={compact ? "space-y-0.5 text-sm text-slate-600" : "divide-y divide-slate-100"}>
      {slots.map((s) => (
        <li key={s.id} className={compact ? "" : "flex justify-between gap-3 py-2 text-sm"}>
          <span>
            <span className="font-medium text-slate-900">{formatDate(s.start, { weekday: "short", day: "numeric", month: "short" })}</span>, {formatTime(s.start)} – {formatTime(s.end)} · {s.courtName}
          </span>
        </li>
      ))}
    </ul>
  );
}

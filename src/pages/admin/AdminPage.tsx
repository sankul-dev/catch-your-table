import { useEffect, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { clsx } from "clsx";
import { Building2, ExternalLink, GraduationCap, Inbox, IndianRupee, Search, Users } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Pager } from "@/components/ListBits";
import { Alert, EmptyState, PageLoader, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatPaise, formatTime } from "@/lib/format";
import { VENUE_STATUS } from "@/lib/owner";
import { STATUS_LABEL } from "@/lib/bookings";
import { useTitle } from "@/lib/useTitle";
import type { VenueStatus } from "../../../shared/types";
import { StatTile } from "../owner/OwnerDashboard";

type Paged<K extends string, T> = { [k in K]: T[] } & { total: number; page: number; pages: number };

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "venues", label: "Venues" },
  { id: "coaches", label: "Coaches" },
  { id: "bookings", label: "Bookings" },
  { id: "users", label: "Users" },
  { id: "messages", label: "Messages" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function useAdmin<T>(path: string) {
  return useQuery({ queryKey: ["admin", path], queryFn: () => api.get<T>(`/admin${path}`), placeholderData: keepPreviousData });
}

function Badge({ className, children }: { className: string; children: ReactNode }) {
  return <span className={clsx("inline-flex rounded-full px-2 py-0.5 text-xs font-semibold", className)}>{children}</span>;
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [text, setText] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => text !== value && onChange(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text, value, onChange]);
  return (
    <div className="relative w-full max-w-sm">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input className="input pl-9" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

/** Runs an admin action, shows its error, and refreshes admin data. */
function useAction() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["admin"] });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }
  return { busy, error, run };
}

function ReasonForm({ label, action, busy, onSubmit, onCancel }: { label: string; action: string; busy: boolean; onSubmit: (reason: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <form
      className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(reason.trim());
      }}
    >
      <label className="label" htmlFor="admin-reason">
        {label}
      </label>
      <textarea id="admin-reason" className="input min-h-20" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      <p className="text-xs text-slate-500">The owner sees this message by email and on their dashboard. At least 10 characters.</p>
      <div className="flex gap-2">
        <button type="submit" className="btn-primary px-3 py-1.5 text-sm" disabled={busy || reason.trim().length < 10}>
          {busy && <Spinner className="h-4 w-4" />} {action}
        </button>
        <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// ---------- Overview ----------

interface Overview {
  users: Partial<Record<"PLAYER" | "OWNER" | "ADMIN", number>>;
  venues: Partial<Record<VenueStatus, number>>;
  pendingCoaches: number;
  unreadMessages: number;
  last30: { confirmedBookings: number; cancelledBookings: number; collectedPaise: number; refundedPaise: number; commissionPaise: number };
  commissionPct: number;
  paymentsLive: boolean;
}

function OverviewTab({ go }: { go: (t: Tab, extra?: Record<string, string>) => void }) {
  const q = useAdmin<Overview>("/overview");
  const [pct, setPct] = useState("");
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  useEffect(() => {
    if (q.data) setPct(String(q.data.commissionPct));
  }, [q.data]);

  if (q.isPending) return <PageLoader />;
  if (q.isError) return <Alert>{errorMessage(q.error)}</Alert>;
  const d = q.data;
  const totalUsers = (d.users.PLAYER ?? 0) + (d.users.OWNER ?? 0) + (d.users.ADMIN ?? 0);

  return (
    <div className="space-y-8">
      {!d.paymentsLive && <Alert kind="info">Online payments are in test mode. Add Razorpay keys in the hosting settings to take real payments.</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile Icon={IndianRupee} label="Collected (30 days)" value={formatPaise(d.last30.collectedPaise)} hint={`${formatPaise(d.last30.refundedPaise)} refunded`} />
        <StatTile Icon={IndianRupee} label="Commission (30 days)" value={formatPaise(d.last30.commissionPaise)} hint={`At ${d.commissionPct}% on confirmed bookings`} />
        <StatTile Icon={Building2} label="Bookings (30 days)" value={String(d.last30.confirmedBookings)} hint={`${d.last30.cancelledBookings} cancelled`} />
        <StatTile Icon={Users} label="Users" value={String(totalUsers)} hint={`${d.users.OWNER ?? 0} venue owners`} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { n: d.venues.PENDING_REVIEW ?? 0, label: "venues waiting for review", Icon: Building2, onClick: () => go("venues", { status: "PENDING_REVIEW" }) },
          { n: d.pendingCoaches, label: "coach profiles waiting for review", Icon: GraduationCap, onClick: () => go("coaches") },
          { n: d.unreadMessages, label: "unanswered contact messages", Icon: Inbox, onClick: () => go("messages") },
        ].map((x) => (
          <button key={x.label} type="button" onClick={x.onClick} className="card flex items-center gap-4 p-5 text-left transition hover:shadow-md">
            <span className={clsx("rounded-full p-3", x.n > 0 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500")}>
              <x.Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-2xl font-extrabold text-slate-900">{x.n}</span>
              <span className="text-sm text-slate-600">{x.label}</span>
            </span>
          </button>
        ))}
      </div>

      <form
        className="card max-w-xl space-y-3 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          void run("pct", async () => {
            await api.put("/admin/settings", { commissionPct: Number(pct) });
            setSaved(true);
          });
        }}
      >
        <h2 className="font-bold text-slate-900">Platform commission</h2>
        <p className="text-sm text-slate-600">Deducted from the venue's payout on each online booking. Players always pay the listed slot price. Changes apply to new bookings only.</p>
        {error && <Alert>{error}</Alert>}
        {saved && <Alert kind="success">Commission updated.</Alert>}
        <div className="flex items-end gap-3">
          <label className="block">
            <span className="label">Commission (%)</span>
            <input className="input w-32" type="number" min={0} max={30} step={0.5} value={pct} onChange={(e) => setPct(e.target.value)} />
          </label>
          <button type="submit" className="btn-primary" disabled={busy !== null || pct === "" || Number(pct) === d.commissionPct}>
            {busy && <Spinner className="h-4 w-4" />} Save
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------- Venues ----------

interface AdminVenue {
  id: string;
  slug: string;
  name: string;
  city: string;
  addressLine: string;
  status: VenueStatus;
  rejectionReason: string | null;
  owner: { name: string; email: string; phone: string | null };
  courts: number;
  photos: number;
  bookings: number;
  updatedAt: string;
}

function VenuesTab({ params, set }: { params: URLSearchParams; set: (k: string, v: string) => void }) {
  const status = params.get("status") ?? "PENDING_REVIEW";
  const search = params.get("q") ?? "";
  const page = params.get("page") ?? "1";
  const q = useAdmin<Paged<"venues", AdminVenue>>(`/venues?${new URLSearchParams({ ...(status !== "ALL" ? { status } : {}), ...(search ? { q: search } : {}), page })}`);
  const { busy, error, run } = useAction();
  const [reasonFor, setReasonFor] = useState<{ id: string; kind: "reject" | "suspend" } | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select className="input w-auto" value={status} onChange={(e) => set("status", e.target.value)} aria-label="Status">
          <option value="PENDING_REVIEW">Waiting for review</option>
          <option value="APPROVED">Live</option>
          <option value="REJECTED">Changes needed</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="DRAFT">Drafts</option>
          <option value="ALL">All venues</option>
        </select>
        <SearchBox value={search} onChange={(v) => set("q", v)} placeholder="Search name, city or owner email" />
      </div>
      {error && <Alert>{error}</Alert>}
      {q.isPending ? (
        <PageLoader />
      ) : q.isError ? (
        <Alert>{errorMessage(q.error)}</Alert>
      ) : q.data.venues.length === 0 ? (
        <EmptyState title="Nothing here">No venues match.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {q.data.venues.map((v) => (
            <li key={v.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-900">{v.name}</h3>
                    <Badge className={VENUE_STATUS[v.status].className}>{VENUE_STATUS[v.status].label}</Badge>
                  </div>
                  <p className="text-sm text-slate-600">
                    {v.addressLine}, {v.city}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Owner: {v.owner.name} · {v.owner.email}
                    {v.owner.phone && ` · ${v.owner.phone}`}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {v.courts} courts · {v.photos} photos · {v.bookings} bookings · updated {formatDate(v.updatedAt)}
                  </p>
                  {v.rejectionReason && <p className="mt-2 text-sm text-red-700">Note to owner: {v.rejectionReason}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/venues/${v.slug}`} target="_blank" className="btn-ghost px-3 py-1.5 text-sm">
                    Preview <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  {(v.status === "PENDING_REVIEW" || v.status === "REJECTED") && (
                    <button type="button" className="btn-primary px-3 py-1.5 text-sm" disabled={busy !== null} onClick={() => void run(v.id, () => api.post(`/admin/venues/${v.id}/approve`))}>
                      {busy === v.id && <Spinner className="h-4 w-4" />} Approve
                    </button>
                  )}
                  {v.status === "PENDING_REVIEW" && (
                    <button
                      type="button"
                      className="btn-secondary px-3 py-1.5 text-sm"
                      disabled={busy !== null}
                      onClick={() => setReasonFor({ id: v.id, kind: "reject" })}
                    >
                      Ask for changes
                    </button>
                  )}
                  {v.status === "APPROVED" && (
                    <button
                      type="button"
                      className="btn-danger px-3 py-1.5 text-sm"
                      disabled={busy !== null}
                      onClick={() => setReasonFor({ id: v.id, kind: "suspend" })}
                    >
                      Suspend
                    </button>
                  )}
                  {v.status === "SUSPENDED" && (
                    <button type="button" className="btn-secondary px-3 py-1.5 text-sm" disabled={busy !== null} onClick={() => void run(v.id, () => api.post(`/admin/venues/${v.id}/restore`))}>
                      Restore
                    </button>
                  )}
                </div>
              </div>
              {reasonFor?.id === v.id && (
                <ReasonForm
                  label={reasonFor.kind === "reject" ? "What does the owner need to change?" : "Why is this venue being suspended?"}
                  action={reasonFor.kind === "reject" ? "Send to owner" : "Suspend venue"}
                  busy={busy === v.id}
                  onCancel={() => setReasonFor(null)}
                  onSubmit={(reason) =>
                    void run(v.id, async () => {
                      await api.post(`/admin/venues/${v.id}/${reasonFor.kind}`, { reason });
                      setReasonFor(null);
                    })
                  }
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {q.data && <Pager page={q.data.page} pages={q.data.pages} onPage={(p) => set("page", String(p))} />}
    </div>
  );
}

// ---------- Coaches ----------

interface AdminCoach {
  id: string;
  slug: string;
  user: { name: string; email: string; phone: string | null };
  headline: string;
  bio: string;
  sports: string[];
  city: string;
  hourlyRatePaise: number;
  experienceYears: number;
  certifications: string[];
  approved: boolean;
  createdAt: string;
}

function CoachesTab({ params, set }: { params: URLSearchParams; set: (k: string, v: string) => void }) {
  const status = params.get("status") === "approved" ? "approved" : "pending";
  const page = params.get("page") ?? "1";
  const q = useAdmin<Paged<"coaches", AdminCoach>>(`/coaches?status=${status}&page=${page}`);
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-4">
      <select className="input w-auto" value={status} onChange={(e) => set("status", e.target.value)} aria-label="Status">
        <option value="pending">Waiting for review</option>
        <option value="approved">Live</option>
      </select>
      {error && <Alert>{error}</Alert>}
      {q.isPending ? (
        <PageLoader />
      ) : q.isError ? (
        <Alert>{errorMessage(q.error)}</Alert>
      ) : q.data.coaches.length === 0 ? (
        <EmptyState title="Nothing here">No coach profiles match.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {q.data.coaches.map((c) => (
            <li key={c.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="max-w-2xl">
                  <h3 className="font-bold text-slate-900">{c.user.name}</h3>
                  <p className="text-sm text-slate-600">{c.headline}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {c.user.email}
                    {c.user.phone && ` · ${c.user.phone}`} · {c.city} · {c.sports.join(", ")} · {c.experienceYears} yrs ·{" "}
                    {c.hourlyRatePaise > 0 ? `${formatPaise(c.hourlyRatePaise)}/hr` : "rate on request"}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{c.bio}</p>
                  {c.certifications.length > 0 && <p className="mt-1 text-xs text-slate-500">Certifications: {c.certifications.join("; ")}</p>}
                </div>
                <div className="flex gap-2">
                  <Link to={`/coaches/${c.slug}`} target="_blank" className="btn-ghost px-3 py-1.5 text-sm">
                    View <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  {c.approved ? (
                    <button type="button" className="btn-secondary px-3 py-1.5 text-sm" disabled={busy !== null} onClick={() => void run(c.id, () => api.post(`/admin/coaches/${c.id}/hide`))}>
                      Hide
                    </button>
                  ) : (
                    <button type="button" className="btn-primary px-3 py-1.5 text-sm" disabled={busy !== null} onClick={() => void run(c.id, () => api.post(`/admin/coaches/${c.id}/approve`))}>
                      {busy === c.id && <Spinner className="h-4 w-4" />} Approve
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {q.data && <Pager page={q.data.page} pages={q.data.pages} onPage={(p) => set("page", String(p))} />}
    </div>
  );
}

// ---------- Bookings ----------

interface AdminBooking {
  id: string;
  code: string;
  status: keyof typeof STATUS_LABEL;
  totalPaise: number;
  platformFeePaise: number;
  createdAt: string;
  startsAt: string | null;
  player: { name: string; email: string };
  venue: { name: string; slug: string };
  paidPaise: number;
  refundedPaise: number;
  refundFailed: boolean;
}

function BookingsTab({ params, set }: { params: URLSearchParams; set: (k: string, v: string) => void }) {
  const status = params.get("status") ?? "";
  const search = params.get("q") ?? "";
  const page = params.get("page") ?? "1";
  const q = useAdmin<Paged<"bookings", AdminBooking>>(`/bookings?${new URLSearchParams({ ...(status ? { status } : {}), ...(search ? { q: search } : {}), page })}`);
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select className="input w-auto" value={status} onChange={(e) => set("status", e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="PENDING_PAYMENT">Awaiting payment</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="EXPIRED">Expired</option>
        </select>
        <SearchBox value={search} onChange={(v) => set("q", v)} placeholder="Booking code, player email or venue" />
      </div>
      {error && <Alert>{error}</Alert>}
      {q.isPending ? (
        <PageLoader />
      ) : q.isError ? (
        <Alert>{errorMessage(q.error)}</Alert>
      ) : q.data.bookings.length === 0 ? (
        <EmptyState title="No bookings found" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Booking</th>
                <th className="px-4 py-3 font-semibold">Player</th>
                <th className="px-4 py-3 font-semibold">Starts</th>
                <th className="px-4 py-3 font-semibold">Paid / refunded</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {q.data.bookings.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3">
                    <Link to={`/bookings/${b.id}`} className="font-semibold text-brand-700 hover:underline">
                      {b.code}
                    </Link>
                    <div className="text-xs text-slate-500">{b.venue.name}</div>
                  </td>
                  <td className="px-4 py-3">
                    {b.player.name}
                    <div className="text-xs text-slate-500">{b.player.email}</div>
                  </td>
                  <td className="px-4 py-3">{b.startsAt ? `${formatDate(b.startsAt, { day: "numeric", month: "short" })}, ${formatTime(b.startsAt)}` : "–"}</td>
                  <td className="px-4 py-3">
                    {formatPaise(b.paidPaise)} / {formatPaise(b.refundedPaise)}
                    {b.refundFailed && <div className="text-xs font-semibold text-red-600">A refund failed. Check the Razorpay dashboard.</div>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge className={STATUS_LABEL[b.status].className}>{STATUS_LABEL[b.status].label}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {b.status === "CONFIRMED" && b.startsAt && new Date(b.startsAt).getTime() > Date.now() && (
                      <button
                        type="button"
                        className="btn-ghost px-2 py-1 text-xs text-red-600"
                        disabled={busy !== null}
                        onClick={() => {
                          if (!window.confirm(`Cancel ${b.code} and refund the player in full?`)) return;
                          void run(b.id, () => api.post(`/bookings/${b.id}/cancel`, { reason: "Cancelled by Catch Your Table support" }));
                        }}
                      >
                        {busy === b.id && <Spinner className="h-3.5 w-3.5" />} Cancel & refund
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {q.data && <Pager page={q.data.page} pages={q.data.pages} onPage={(p) => set("page", String(p))} />}
    </div>
  );
}

// ---------- Users ----------

interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "PLAYER" | "OWNER" | "ADMIN";
  disabled: boolean;
  bookings: number;
  venues: number;
  createdAt: string;
}

const ROLE_LABEL = { PLAYER: "Player", OWNER: "Venue owner", ADMIN: "Admin" } as const;

function UsersTab({ params, set }: { params: URLSearchParams; set: (k: string, v: string) => void }) {
  const { user: me } = useAuth();
  const role = params.get("role") ?? "";
  const search = params.get("q") ?? "";
  const page = params.get("page") ?? "1";
  const q = useAdmin<Paged<"users", AdminUser>>(`/users?${new URLSearchParams({ ...(role ? { role } : {}), ...(search ? { q: search } : {}), page })}`);
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select className="input w-auto" value={role} onChange={(e) => set("role", e.target.value)} aria-label="Role">
          <option value="">All roles</option>
          <option value="PLAYER">Players</option>
          <option value="OWNER">Venue owners</option>
          <option value="ADMIN">Admins</option>
        </select>
        <SearchBox value={search} onChange={(v) => set("q", v)} placeholder="Name, email or phone" />
      </div>
      {error && <Alert>{error}</Alert>}
      {q.isPending ? (
        <PageLoader />
      ) : q.isError ? (
        <Alert>{errorMessage(q.error)}</Alert>
      ) : q.data.users.length === 0 ? (
        <EmptyState title="No users found" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Joined</th>
                <th className="px-4 py-3 font-semibold">Activity</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {q.data.users.map((u) => {
                const self = u.id === me?.id;
                return (
                  <tr key={u.id} className={u.disabled ? "bg-slate-50 text-slate-500" : ""}>
                    <td className="px-4 py-3">
                      <span className="font-semibold">{u.name}</span> {u.disabled && <Badge className="bg-red-100 text-red-700">Disabled</Badge>}
                      <div className="text-xs text-slate-500">
                        {u.email}
                        {u.phone && ` · ${u.phone}`}
                      </div>
                    </td>
                    <td className="px-4 py-3">{formatDate(u.createdAt)}</td>
                    <td className="px-4 py-3 text-xs">
                      {u.bookings} bookings{u.venues > 0 && ` · ${u.venues} venues`}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        className="input w-auto py-1 text-sm"
                        aria-label={`Role for ${u.name}`}
                        value={u.role}
                        disabled={self || busy !== null}
                        onChange={(e) => {
                          const next = e.target.value as AdminUser["role"];
                          if (!window.confirm(`Change ${u.name} to ${ROLE_LABEL[next]}? They'll be signed out.`)) return;
                          void run(u.id, () => api.patch(`/admin/users/${u.id}`, { role: next }));
                        }}
                      >
                        {Object.entries(ROLE_LABEL).map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!self && (
                        <button
                          type="button"
                          className={clsx("btn-ghost px-2 py-1 text-xs", !u.disabled && "text-red-600")}
                          disabled={busy !== null}
                          onClick={() => {
                            if (!u.disabled && !window.confirm(`Disable ${u.name}? They'll be signed out and can't sign in.`)) return;
                            void run(u.id, () => api.patch(`/admin/users/${u.id}`, { disabled: !u.disabled }));
                          }}
                        >
                          {u.disabled ? "Enable" : "Disable"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {q.data && <Pager page={q.data.page} pages={q.data.pages} onPage={(p) => set("page", String(p))} />}
    </div>
  );
}

// ---------- Messages ----------

interface AdminMessage {
  id: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  handled: boolean;
  createdAt: string;
}

function MessagesTab({ params, set }: { params: URLSearchParams; set: (k: string, v: string) => void }) {
  const handled = params.get("handled") === "1" ? "1" : "0";
  const page = params.get("page") ?? "1";
  const q = useAdmin<Paged<"messages", AdminMessage>>(`/messages?handled=${handled}&page=${page}`);
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-4">
      <select className="input w-auto" value={handled} onChange={(e) => set("handled", e.target.value)} aria-label="Filter">
        <option value="0">Unanswered</option>
        <option value="1">Done</option>
      </select>
      {error && <Alert>{error}</Alert>}
      {q.isPending ? (
        <PageLoader />
      ) : q.isError ? (
        <Alert>{errorMessage(q.error)}</Alert>
      ) : q.data.messages.length === 0 ? (
        <EmptyState icon={<Inbox className="h-6 w-6" />} title={handled === "0" ? "All caught up" : "Nothing here yet"} />
      ) : (
        <ul className="space-y-3">
          {q.data.messages.map((m) => (
            <li key={m.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="max-w-3xl">
                  <p className="font-semibold text-slate-900">
                    {m.topic} <span className="font-normal text-slate-500">· {formatDate(m.createdAt)}, {formatTime(m.createdAt)}</span>
                  </p>
                  <p className="text-sm text-slate-600">
                    {m.name} ·{" "}
                    <a className="text-brand-700 hover:underline" href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.topic}`)}`}>
                      {m.email}
                    </a>
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{m.message}</p>
                </div>
                <button type="button" className="btn-secondary px-3 py-1.5 text-sm" disabled={busy !== null} onClick={() => void run(m.id, () => api.patch(`/admin/messages/${m.id}`, { handled: !m.handled }))}>
                  {m.handled ? "Mark as unanswered" : "Mark as done"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {q.data && <Pager page={q.data.page} pages={q.data.pages} onPage={(p) => set("page", String(p))} />}
    </div>
  );
}

export default function AdminPage() {
  useTitle("Admin");
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as Tab) : "overview";

  const go = (t: Tab, extra: Record<string, string> = {}) => setParams({ tab: t, ...extra }, { replace: true });
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { replace: true });
  };

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Admin</h1>
      <div className="mt-6 overflow-x-auto overflow-y-hidden border-b border-slate-200">
        <nav className="-mb-px flex min-w-max gap-1" aria-label="Admin sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => go(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={clsx("border-b-2 px-4 py-2.5 text-sm font-semibold transition", tab === t.id ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800")}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>
      <div className="mt-6">
        {tab === "overview" && <OverviewTab go={go} />}
        {tab === "venues" && <VenuesTab params={params} set={set} />}
        {tab === "coaches" && <CoachesTab params={params} set={set} />}
        {tab === "bookings" && <BookingsTab params={params} set={set} />}
        {tab === "users" && <UsersTab params={params} set={set} />}
        {tab === "messages" && <MessagesTab params={params} set={set} />}
      </div>
    </div>
  );
}

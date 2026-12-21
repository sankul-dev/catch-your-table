import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export interface BookingView {
  id: string;
  code: string;
  status: "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "EXPIRED";
  source: "ONLINE" | "WALK_IN" | "BLOCK";
  subtotalPaise: number;
  totalPaise: number;
  platformFeePaise: number;
  holdExpiresAt: string | null;
  createdAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  note: string | null;
  venue: {
    id: string;
    slug: string;
    name: string;
    addressLine: string;
    city: string;
    timezone: string;
    phone: string | null;
    latitude: number | null;
    longitude: number | null;
    photo: { url: string; alt: string } | null;
    freeCancellationHours: number;
    lateCancelRefundPct: number;
  };
  slots: { id: string; courtId: string; courtName: string; sport: { slug: string; name: string }; start: string; end: string; pricePaise: number }[];
  player: { name: string; email: string; phone: string | null };
  payment: { status: string; method: string | null; amountPaise: number; reference: string | null } | null;
  refunds: { amountPaise: number; status: string; createdAt: string }[];
  canCancel: boolean;
  cancelRefundPct: number | null;
  canReview: boolean;
  review: { id: string; rating: number } | null;
}

export function useBooking(id: string) {
  return useQuery({ queryKey: ["booking", id], queryFn: () => api.get<{ booking: BookingView }>(`/bookings/${id}`).then((r) => r.booking) });
}

export function useMyBookings(scope: "upcoming" | "past") {
  return useQuery({ queryKey: ["bookings", scope], queryFn: () => api.get<{ bookings: BookingView[] }>(`/bookings?scope=${scope}`).then((r) => r.bookings) });
}

export const STATUS_LABEL: Record<BookingView["status"], { label: string; className: string }> = {
  PENDING_PAYMENT: { label: "Awaiting payment", className: "bg-amber-100 text-amber-800" },
  CONFIRMED: { label: "Confirmed", className: "bg-emerald-100 text-emerald-800" },
  COMPLETED: { label: "Completed", className: "bg-slate-100 text-slate-700" },
  CANCELLED: { label: "Cancelled", className: "bg-red-100 text-red-700" },
  EXPIRED: { label: "Expired", className: "bg-slate-100 text-slate-500" },
};

import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";

interface ReviewsResponse {
  summary: { avg: number; count: number; distribution: { rating: number; count: number }[] };
  reviews: { id: string; rating: number; comment: string; createdAt: string; author: string }[];
  page: number;
  pages: number;
}

export function VenueReviews({ venueId }: { venueId: string }) {
  const [page, setPage] = useState(1);
  const { data } = useQuery({ queryKey: ["reviews", venueId, page], queryFn: () => api.get<ReviewsResponse>(`/reviews/venue/${venueId}?page=${page}`) });
  if (!data) return null;
  const { summary } = data;
  return (
    <section aria-labelledby="reviews-h">
      <h2 id="reviews-h" className="text-xl font-bold text-slate-900">
        Reviews
      </h2>
      {summary.count === 0 ? (
        <p className="mt-2 text-sm text-slate-600">No reviews yet. Reviews come only from players who have played here.</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-8">
            <div>
              <p className="text-4xl font-extrabold text-slate-900">{summary.avg.toFixed(1)}</p>
              <p className="text-sm text-slate-500">
                {summary.count} {summary.count === 1 ? "review" : "reviews"}
              </p>
            </div>
            <div className="min-w-48 flex-1 space-y-1">
              {summary.distribution.map((d) => (
                <div key={d.rating} className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="w-3">{d.rating}</span>
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-amber-400" style={{ width: `${(d.count / summary.count) * 100}%` }} />
                  </div>
                  <span className="w-6 text-right">{d.count}</span>
                </div>
              ))}
            </div>
          </div>
          <ul className="mt-6 space-y-4">
            {data.reviews.map((r) => (
              <li key={r.id} className="border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <span className="flex" aria-label={`${r.rating} out of 5`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className={`h-4 w-4 ${n <= r.rating ? "fill-amber-400 text-amber-400" : "text-slate-200"}`} aria-hidden="true" />
                    ))}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">{r.author}</span>
                  <span className="text-xs text-slate-500">{formatDate(r.createdAt)}</span>
                </div>
                {r.comment && <p className="mt-1.5 text-sm text-slate-700">{r.comment}</p>}
              </li>
            ))}
          </ul>
          {data.pages > 1 && (
            <div className="mt-4 flex gap-2">
              <button type="button" className="btn-secondary text-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Newer
              </button>
              <button type="button" className="btn-secondary text-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
                Older
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

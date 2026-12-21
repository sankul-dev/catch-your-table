import { useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { useState } from "react";
import { Alert, Spinner, TextArea } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";

export function ReviewForm({ bookingId, venueName }: { bookingId: string; venueName: string }) {
  const qc = useQueryClient();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  if (done) return <Alert kind="success">Thanks for reviewing {venueName}!</Alert>;

  return (
    <form
      className="card p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (rating < 1) return setError("Choose a star rating");
        setSaving(true);
        setError(null);
        try {
          await api.post("/reviews", { bookingId, rating, comment });
          setDone(true);
          void qc.invalidateQueries({ queryKey: ["booking", bookingId] });
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setSaving(false);
        }
      }}
    >
      <h2 className="font-bold text-slate-900">How was {venueName}?</h2>
      <div className="mt-3 flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(0)}
            onClick={() => setRating(n)}
            className="p-0.5"
          >
            <Star className={`h-8 w-8 ${n <= (hover || rating) ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
          </button>
        ))}
      </div>
      <TextArea label="Your review (optional)" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} className="mt-4" rows={3} />
      {error && (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      )}
      <button type="submit" className="btn-primary mt-4" disabled={saving}>
        {saving && <Spinner className="h-4 w-4" />} Post review
      </button>
    </form>
  );
}

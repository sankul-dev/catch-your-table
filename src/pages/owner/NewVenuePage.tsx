import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { OwnerVenue } from "@/lib/owner";
import { useTitle } from "@/lib/useTitle";
import { VenueDetailsForm } from "./VenueDetailsForm";

export default function NewVenuePage() {
  useTitle("Add a venue");
  const navigate = useNavigate();
  const qc = useQueryClient();

  return (
    <div className="container-page max-w-3xl py-10">
      <Link to="/owner" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Venue dashboard
      </Link>
      <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">Add a venue</h1>
      <p className="mt-2 text-slate-600">Start with the basics. Next you'll pin the location, set opening hours, add courts with prices, and upload photos.</p>
      <div className="card mt-8 p-6 sm:p-8">
        <VenueDetailsForm
          submitLabel="Create venue and continue"
          onSave={async (data) => {
            const { venue } = await api.post<{ venue: OwnerVenue }>("/owner/venues", data);
            qc.setQueryData(["owner", "venue", venue.id], venue);
            void qc.invalidateQueries({ queryKey: ["owner", "venues"] });
            navigate(`/owner/venues/${venue.id}?tab=location`, { replace: true });
          }}
        />
      </div>
    </div>
  );
}

import { BarChart3, CalendarRange, CheckCircle2, IndianRupee, Smartphone, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { InfoLayout } from "./InfoLayout";

const benefits = [
  { Icon: CalendarRange, title: "One live calendar", text: "Online bookings, walk-ins and maintenance blocks in one place. Double bookings are impossible." },
  { Icon: Wallet, title: "Get paid online", text: "Players pay upfront by UPI, card or netbanking. No more chasing payments or no-shows." },
  { Icon: IndianRupee, title: "Smart pricing", text: "Set different prices for peak hours, off-peak and weekends, per court." },
  { Icon: BarChart3, title: "Clear earnings", text: "See bookings, revenue, commission and payouts at a glance." },
  { Icon: Smartphone, title: "Works on your phone", text: "Manage everything from your phone at the front desk." },
  { Icon: CheckCircle2, title: "Free to list", text: "No setup or monthly fees. You only pay a small commission on online bookings we bring you." },
];

const steps = ["Create a free venue owner account", "Add your venue, courts, opening hours, prices and photos", "Submit for review; most venues go live within 2 working days", "Start receiving bookings and payments"];

export default function ListYourVenuePage() {
  const { user } = useAuth();
  const cta = user ? (user.role === "PLAYER" ? "/contact" : "/owner") : "/register?role=owner";
  const ctaLabel = user ? (user.role === "PLAYER" ? "Contact us to switch to an owner account" : "Go to your venue dashboard") : "List your venue free";
  return (
    <InfoLayout title="List your venue" intro="Fill more slots, get paid upfront and run your venue from one simple dashboard.">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {benefits.map(({ Icon, title, text }) => (
          <div key={title} className="card p-6">
            <Icon className="h-7 w-7 text-brand-700" aria-hidden="true" />
            <h2 className="mt-3 font-bold text-slate-900">{title}</h2>
            <p className="mt-1 text-sm text-slate-600">{text}</p>
          </div>
        ))}
      </div>
      <h2 className="mt-14 text-2xl font-extrabold text-slate-900">How to get started</h2>
      <ol className="mt-5 space-y-3">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-700 font-bold text-white">{i + 1}</span>
            <span className="text-slate-700">{s}</span>
          </li>
        ))}
      </ol>
      <Link to={cta} className="btn-primary mt-10 px-6 py-3 text-base">
        {ctaLabel}
      </Link>
    </InfoLayout>
  );
}

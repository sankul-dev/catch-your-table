import { CalendarCheck, CreditCard, MapPin, Search, ShieldCheck, Users, Zap } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SportArt } from "@/components/SportArt";
import { useSports } from "@/lib/sports";
import { useTitle } from "@/lib/useTitle";

export const CITIES = ["Pune", "Mumbai", "Bengaluru", "Hyderabad", "Delhi", "Chennai", "Ahmedabad", "Kolkata"];

function todayIST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function HeroSearch() {
  const navigate = useNavigate();
  const { data: sports } = useSports();
  const [city, setCity] = useState("Pune");
  const [sport, setSport] = useState("");
  const [date, setDate] = useState(todayIST());

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = new URLSearchParams();
    if (city) q.set("city", city);
    if (sport) q.set("sport", sport);
    if (date) q.set("date", date);
    navigate(`/venues?${q.toString()}`);
  };

  return (
    <form onSubmit={onSubmit} className="mt-8 grid gap-2 rounded-2xl bg-white p-2 shadow-xl shadow-brand-950/20 sm:grid-cols-[1fr_1fr_1fr_auto]" aria-label="Search venues">
      <label className="flex flex-col rounded-xl px-3 py-2 hover:bg-slate-50">
        <span className="text-xs font-semibold text-slate-500">City</span>
        <select value={city} onChange={(e) => setCity(e.target.value)} className="bg-transparent text-sm font-semibold text-slate-900 outline-none">
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col rounded-xl px-3 py-2 hover:bg-slate-50">
        <span className="text-xs font-semibold text-slate-500">Sport</span>
        <select value={sport} onChange={(e) => setSport(e.target.value)} className="bg-transparent text-sm font-semibold text-slate-900 outline-none">
          <option value="">Any sport</option>
          {sports?.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col rounded-xl px-3 py-2 hover:bg-slate-50">
        <span className="text-xs font-semibold text-slate-500">Date</span>
        <input type="date" value={date} min={todayIST()} onChange={(e) => setDate(e.target.value)} className="bg-transparent text-sm font-semibold text-slate-900 outline-none" />
      </label>
      <button type="submit" className="btn-primary px-6 py-3.5 text-base">
        <Search className="h-5 w-5" aria-hidden="true" /> Search
      </button>
    </form>
  );
}

const steps = [
  { Icon: Search, title: "Find your spot", text: "Search by city, sport and date. Compare prices, photos, amenities and real reviews." },
  { Icon: CalendarCheck, title: "Pick a live slot", text: "See exactly which slots are free right now. No calls, no waiting for a reply." },
  { Icon: CreditCard, title: "Pay and play", text: "Pay securely with UPI, card or netbanking. Your booking is confirmed instantly." },
];

const promises = [
  { Icon: ShieldCheck, title: "No double bookings", text: "Once a slot is yours, nobody else can take it. Our system guarantees it." },
  { Icon: Zap, title: "Instant confirmation", text: "Get a booking code and a confirmation email the moment payment succeeds." },
  { Icon: Users, title: "Find players", text: "Short of a few players? Post a game and let people nearby join in." },
];

export default function HomePage() {
  useTitle("");
  const { data: sports } = useSports();

  return (
    <>
      <section className="relative overflow-hidden bg-brand-950 text-white">
        <div className="absolute inset-0 opacity-20" aria-hidden="true">
          <div className="absolute -top-24 -right-24 h-96 w-96 rounded-full bg-brand-400 blur-3xl" />
          <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-amber-accent blur-3xl" />
        </div>
        <div className="container-page relative grid items-center gap-12 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-100">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Courts, turfs and nets near you
            </p>
            <h1 className="mt-5 text-4xl leading-tight font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
              Your next game is <span className="text-amber-soft">one tap</span> away.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-brand-100/90">
              Book badminton courts, football turfs, cricket nets and more with live availability, instant confirmation and secure payment.
            </p>
            <HeroSearch />
          </div>
          <div className="relative hidden lg:block" aria-hidden="true">
            <div className="grid grid-cols-2 gap-4">
              {["badminton", "football", "tennis", "cricket"].map((s, i) => (
                <SportArt key={s} slug={s} className={`aspect-[8/5] w-full rounded-2xl shadow-2xl ${i % 2 ? "translate-y-8" : ""}`} />
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-16" aria-labelledby="sports-h">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 id="sports-h" className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Pick your sport
            </h2>
            <p className="mt-1 text-slate-600">Book a live slot, or find real places to play near you.</p>
          </div>
          <Link to="/venues" className="hidden text-sm font-semibold text-brand-700 hover:underline sm:block">
            View all venues →
          </Link>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {(sports ?? []).map((s) => (
            <Link key={s.slug} to={`/venues?sport=${s.slug}`} className="group card overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md">
              <SportArt slug={s.slug} className="aspect-[8/5] w-full transition group-hover:scale-[1.02]" />
              <div className="px-4 py-3">
                <h3 className="font-bold text-slate-900">{s.name}</h3>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-white py-16" aria-labelledby="how-h">
        <div className="container-page">
          <h2 id="how-h" className="text-center text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Booking takes under a minute
          </h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map(({ Icon, title, text }, i) => (
              <li key={title} className="card p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-bold text-brand-700">Step {i + 1}</span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="container-page py-16" aria-labelledby="why-h">
        <h2 id="why-h" className="sr-only">
          Why Catch Your Table
        </h2>
        <div className="grid gap-6 md:grid-cols-3">
          {promises.map(({ Icon, title, text }) => (
            <div key={title} className="flex gap-4">
              <Icon className="h-7 w-7 shrink-0 text-brand-700" aria-hidden="true" />
              <div>
                <h3 className="font-bold text-slate-900">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page" aria-labelledby="owners-h">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-800 to-brand-950 p-8 text-white sm:p-12">
          <div className="max-w-2xl">
            <h2 id="owners-h" className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Own a sports venue? Fill every empty slot.
            </h2>
            <p className="mt-3 text-brand-100/90">
              List your courts for free, take online payments, manage walk-ins and see your earnings in one dashboard. You only pay a small commission on bookings we bring you.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/register?role=owner" className="btn bg-amber-accent text-brand-950 hover:bg-amber-soft">
                List your venue free
              </Link>
              <Link to="/list-your-venue" className="btn border border-white/30 text-white hover:bg-white/10">
                How it works
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

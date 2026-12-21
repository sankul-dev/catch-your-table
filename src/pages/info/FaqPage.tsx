import { Link } from "react-router-dom";
import { InfoLayout } from "./InfoLayout";

const faqs: { q: string; a: React.ReactNode }[] = [
  { q: "How do I book a venue?", a: "Search for a venue, open its page, pick a date, tap the free slots you want and pay. You'll get a booking code on screen and by email." },
  { q: "Which payment methods can I use?", a: "UPI, debit and credit cards, netbanking and popular wallets, processed securely by Razorpay. We never see or store your card details." },
  {
    q: "Can I cancel a booking?",
    a: (
      <>
        Yes, from <Link to="/bookings" className="text-brand-700 underline">My bookings</Link>. Each venue shows its cancellation window before you pay. Cancel inside that window for a full refund. See our{" "}
        <Link to="/refund-policy" className="text-brand-700 underline">cancellation and refund policy</Link>.
      </>
    ),
  },
  { q: "How long do refunds take?", a: "We start the refund immediately. Banks usually credit it within 5–7 working days; UPI refunds are often faster." },
  { q: "What if I don't finish paying?", a: "Slots are held for you for 10 minutes while you pay. If payment isn't completed, the slots are released for others." },
  { q: "Can two people book the same slot?", a: "No. Once a slot is held or booked, our system blocks anyone else from taking it, even if they try at the exact same moment." },
  { q: "How do I list my venue?", a: (<>Create a venue owner account, add your venue details, courts, prices and photos, and submit it for review. Most venues are approved within 2 working days. <Link to="/list-your-venue" className="text-brand-700 underline">Learn more</Link>.</>) },
  { q: "How much does it cost venue owners?", a: "Listing is free. We charge a small commission only on online bookings made through Catch Your Table. Walk-ins you record yourself are free." },
  { q: "How do I join a game?", a: "Open Join a game, pick a game that suits your level and tap Join. The host sees you on the player list." },
];

export default function FaqPage() {
  return (
    <InfoLayout title="Frequently asked questions" intro="Quick answers to the things people ask most.">
      <div className="space-y-3">
        {faqs.map((f) => (
          <details key={f.q} className="card group p-5 open:shadow-md">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900">
              {f.q}
              <span className="text-xl text-brand-700 transition group-open:rotate-45" aria-hidden="true">
                +
              </span>
            </summary>
            <div className="mt-3 text-sm text-slate-600">{f.a}</div>
          </details>
        ))}
      </div>
    </InfoLayout>
  );
}

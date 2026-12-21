import { Link } from "react-router-dom";
import { Logo } from "./Logo";

const groups = [
  {
    title: "Play",
    links: [
      { to: "/venues", label: "Book a venue" },
      { to: "/games", label: "Join a game" },
      { to: "/coaches", label: "Find a coach" },
    ],
  },
  {
    title: "Partners",
    links: [
      { to: "/list-your-venue", label: "List your venue" },
      { to: "/coaches/join", label: "Become a coach" },
      { to: "/owner", label: "Venue dashboard" },
    ],
  },
  {
    title: "Company",
    links: [
      { to: "/about", label: "About us" },
      { to: "/contact", label: "Contact" },
      { to: "/faq", label: "FAQs" },
    ],
  },
  {
    title: "Legal",
    links: [
      { to: "/terms", label: "Terms of service" },
      { to: "/privacy", label: "Privacy policy" },
      { to: "/refund-policy", label: "Cancellation & refunds" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="mt-20 bg-brand-950 text-brand-100">
      <div className="container-page grid gap-10 py-14 md:grid-cols-6">
        <div className="md:col-span-2">
          <Logo light />
          <p className="mt-4 max-w-xs text-sm text-brand-200/80">
            Find a court, turf or net near you, see live availability and book in seconds.
          </p>
        </div>
        {groups.map((g) => (
          <div key={g.title}>
            <h3 className="text-sm font-semibold text-white">{g.title}</h3>
            <ul className="mt-3 space-y-2">
              {g.links.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-sm text-brand-200/80 hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-brand-200/70 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Catch Your Table. All rights reserved.</p>
          <p>Made in India for players everywhere.</p>
        </div>
      </div>
    </footer>
  );
}

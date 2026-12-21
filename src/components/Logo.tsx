import { Link } from "react-router-dom";

export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0b5d55" />
      <rect x="12" y="16" width="40" height="32" rx="5" fill="none" stroke="#e8fbf3" strokeWidth="3" />
      <line x1="32" y1="16" x2="32" y2="48" stroke="#e8fbf3" strokeWidth="3" />
      <circle cx="32" cy="32" r="6" fill="none" stroke="#e8fbf3" strokeWidth="3" />
      <circle cx="45" cy="23" r="5.5" fill="#c6f432" />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Catch Your Table home">
      <LogoMark />
      <span className={`text-lg font-extrabold tracking-tight ${light ? "text-white" : "text-slate-900"}`}>
        Catch<span className={light ? "text-lime-accent" : "text-brand-700"}>Your</span>Table
      </span>
    </Link>
  );
}

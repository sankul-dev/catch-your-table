import { Link } from "react-router-dom";

export function LogoMark({ className = "h-12 w-12" }: { className?: string }) {
  return <img src="/logo-96.png" alt="" width={48} height={48} className={`${className} object-contain`} aria-hidden="true" />;
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Catch Your Table home">
      <LogoMark />
      <span className={`text-lg font-extrabold tracking-tight ${light ? "text-white" : "text-slate-900"}`}>
        Catch<span className={light ? "text-amber-soft" : "text-brand-700"}>Your</span>Table
      </span>
    </Link>
  );
}

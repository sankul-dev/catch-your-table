// Original top-down court illustrations, drawn in code (no third-party artwork).
import type { ReactNode } from "react";

const palettes: Record<string, { bg: string; surface: string; line: string; accent: string }> = {
  badminton: { bg: "#134b42", surface: "#22705f", line: "#f2ebdf", accent: "#eaa86f" },
  football: { bg: "#14532d", surface: "#16a34a", line: "#f0fdf4", accent: "#facc15" },
  cricket: { bg: "#3f6212", surface: "#65a30d", line: "#fefce8", accent: "#d6b98c" },
  tennis: { bg: "#1e3a8a", surface: "#2563eb", line: "#eff6ff", accent: "#d9f99d" },
  "table-tennis": { bg: "#172554", surface: "#1d4ed8", line: "#f8fafc", accent: "#fb923c" },
  basketball: { bg: "#7c2d12", surface: "#c2410c", line: "#fff7ed", accent: "#fed7aa" },
  pickleball: { bg: "#134e4a", surface: "#0d9488", line: "#f0fdfa", accent: "#fde047" },
  swimming: { bg: "#0c4a6e", surface: "#0284c7", line: "#e0f2fe", accent: "#f0f9ff" },
};

function Court({ slug, line, accent }: { slug: string; line: string; accent: string }): ReactNode {
  const s = { stroke: line, strokeWidth: 2.5, fill: "none" } as const;
  switch (slug) {
    case "badminton":
      return (
        <>
          <rect x="40" y="30" width="240" height="140" {...s} />
          <line x1="160" y1="30" x2="160" y2="170" stroke={accent} strokeWidth="4" />
          <line x1="40" y1="45" x2="280" y2="45" {...s} />
          <line x1="40" y1="155" x2="280" y2="155" {...s} />
          <line x1="125" y1="30" x2="125" y2="170" {...s} />
          <line x1="195" y1="30" x2="195" y2="170" {...s} />
          <line x1="40" y1="100" x2="125" y2="100" {...s} />
          <line x1="195" y1="100" x2="280" y2="100" {...s} />
        </>
      );
    case "football":
      return (
        <>
          <rect x="30" y="25" width="260" height="150" {...s} />
          <line x1="160" y1="25" x2="160" y2="175" {...s} />
          <circle cx="160" cy="100" r="26" {...s} />
          <rect x="30" y="60" width="40" height="80" {...s} />
          <rect x="250" y="60" width="40" height="80" {...s} />
          <circle cx="160" cy="100" r="5" fill={accent} />
        </>
      );
    case "cricket":
      return (
        <>
          <ellipse cx="160" cy="100" rx="130" ry="80" {...s} />
          <ellipse cx="160" cy="100" rx="70" ry="44" {...s} strokeDasharray="6 6" />
          <rect x="146" y="62" width="28" height="76" fill={accent} opacity="0.9" />
          <line x1="140" y1="72" x2="180" y2="72" {...s} />
          <line x1="140" y1="128" x2="180" y2="128" {...s} />
        </>
      );
    case "tennis":
      return (
        <>
          <rect x="35" y="30" width="250" height="140" {...s} />
          <line x1="35" y1="48" x2="285" y2="48" {...s} />
          <line x1="35" y1="152" x2="285" y2="152" {...s} />
          <line x1="160" y1="30" x2="160" y2="170" stroke={accent} strokeWidth="4" />
          <line x1="100" y1="48" x2="100" y2="152" {...s} />
          <line x1="220" y1="48" x2="220" y2="152" {...s} />
          <line x1="100" y1="100" x2="220" y2="100" {...s} />
        </>
      );
    case "table-tennis":
      return (
        <>
          <rect x="70" y="45" width="180" height="110" rx="4" {...s} />
          <line x1="160" y1="35" x2="160" y2="165" stroke={accent} strokeWidth="4" />
          <line x1="70" y1="100" x2="250" y2="100" stroke={line} strokeWidth="1.5" />
          <circle cx="215" cy="70" r="6" fill={accent} />
        </>
      );
    case "basketball":
      return (
        <>
          <rect x="30" y="25" width="260" height="150" {...s} />
          <line x1="160" y1="25" x2="160" y2="175" {...s} />
          <circle cx="160" cy="100" r="22" {...s} />
          <path d="M30 45 H70 A55 55 0 0 1 70 155 H30" {...s} />
          <path d="M290 45 H250 A55 55 0 0 0 250 155 H290" {...s} />
          <rect x="30" y="78" width="42" height="44" fill={accent} opacity="0.35" />
          <rect x="248" y="78" width="42" height="44" fill={accent} opacity="0.35" />
        </>
      );
    case "pickleball":
      return (
        <>
          <rect x="50" y="35" width="220" height="130" {...s} />
          <line x1="160" y1="35" x2="160" y2="165" stroke={accent} strokeWidth="4" />
          <rect x="130" y="35" width="60" height="130" fill={accent} opacity="0.2" />
          <line x1="130" y1="35" x2="130" y2="165" {...s} />
          <line x1="190" y1="35" x2="190" y2="165" {...s} />
          <line x1="50" y1="100" x2="130" y2="100" {...s} />
          <line x1="190" y1="100" x2="270" y2="100" {...s} />
        </>
      );
    case "swimming":
      return (
        <>
          <rect x="30" y="30" width="260" height="140" rx="6" {...s} />
          {[58, 86, 114, 142].map((y) => (
            <line key={y} x1="30" y1={y} x2="290" y2={y} stroke={accent} strokeWidth="2" strokeDasharray="4 8" />
          ))}
        </>
      );
    default:
      return <rect x="40" y="30" width="240" height="140" {...s} />;
  }
}

export function SportArt({ slug, className, label }: { slug: string; className?: string; label?: string }) {
  const p = palettes[slug] ?? palettes.badminton!;
  return (
    <svg viewBox="0 0 320 200" className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="xMidYMid slice">
      <rect width="320" height="200" fill={p.bg} />
      <rect x="15" y="12" width="290" height="176" rx="10" fill={p.surface} />
      <Court slug={slug} line={p.line} accent={p.accent} />
    </svg>
  );
}

export const SPORT_SLUGS = Object.keys(palettes);

import type { ReactNode } from "react";
import { useTitle } from "@/lib/useTitle";

export function InfoLayout({ title, intro, updated, children }: { title: string; intro?: ReactNode; updated?: string; children: ReactNode }) {
  useTitle(title);
  return (
    <div>
      <div className="bg-brand-950 text-white">
        <div className="container-page max-w-4xl py-14">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
          {intro && <p className="mt-3 max-w-2xl text-lg text-brand-100/90">{intro}</p>}
          {updated && <p className="mt-3 text-sm text-brand-200/70">Last updated {updated}</p>}
        </div>
      </div>
      <div className="container-page max-w-4xl py-12">{children}</div>
    </div>
  );
}

/** Long-form text styles for legal and info pages. */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4 text-slate-700 [&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-900 [&_h3]:mt-6 [&_h3]:font-semibold [&_h3]:text-slate-900 [&_li]:ml-5 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ul]:list-disc [&_ul]:space-y-1.5">
      {children}
    </div>
  );
}

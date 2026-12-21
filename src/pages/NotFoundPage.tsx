import { Link } from "react-router-dom";
import { useTitle } from "@/lib/useTitle";

export default function NotFoundPage() {
  useTitle("Page not found");
  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <p className="text-sm font-bold tracking-widest text-brand-700 uppercase">404</p>
      <h1 className="mt-2 text-3xl font-extrabold text-slate-900">This page is out of bounds</h1>
      <p className="mt-3 max-w-md text-slate-600">The link may be broken or the page may have moved.</p>
      <div className="mt-8 flex gap-3">
        <Link to="/" className="btn-primary">
          Go home
        </Link>
        <Link to="/venues" className="btn-secondary">
          Browse venues
        </Link>
      </div>
    </div>
  );
}

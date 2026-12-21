import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";

export function ErrorPage() {
  const err = useRouteError();
  const chunkFailed = err instanceof Error && /dynamically imported module|Loading chunk/i.test(err.message);
  const title = isRouteErrorResponse(err) && err.status === 404 ? "Page not found" : "Something went wrong";
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-extrabold text-slate-900">{title}</h1>
      <p className="mt-2 max-w-md text-slate-600">
        {chunkFailed ? "A new version of the site is available. Reload to continue." : "Please reload the page. If it keeps happening, contact us."}
      </p>
      <div className="mt-6 flex gap-3">
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
          Reload
        </button>
        <Link to="/" className="btn-secondary" reloadDocument>
          Go home
        </Link>
      </div>
    </div>
  );
}

import { useState, type ReactNode } from "react";
import { Building2 } from "lucide-react";
import { Navigate, useLocation } from "react-router-dom";
import type { Role } from "../../shared/types";
import { useAuth } from "@/lib/auth";
import { useOnline } from "@/lib/offline";
import { api, errorMessage } from "@/lib/api";
import type { PublicUser } from "../../shared/types";
import { Alert, EmptyState, PageLoader, Spinner } from "./ui";

function BecomeOwner() {
  const { setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setError(null);
    try {
      const { user } = await api.post<{ user: PublicUser }>("/auth/become-owner");
      setUser(user);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }
  return (
    <div className="container-page py-16">
      <EmptyState
        icon={<Building2 className="h-6 w-6" />}
        title="Manage a venue with this account"
        action={
          <button type="button" className="btn-primary" onClick={go} disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Switch to a venue owner account
          </button>
        }
      >
        Venue owner accounts can list venues and manage bookings. You can still book courts as a player, and your bookings stay as they are.
        {error && (
          <div className="mt-4 text-left">
            <Alert>{error}</Alert>
          </div>
        )}
      </EmptyState>
    </div>
  );
}

export function RequireAuth({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { user, loading } = useAuth();
  const online = useOnline();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!user && !online) {
    return (
      <div className="container-page py-16">
        <EmptyState title="You're offline">This page needs internet. It will open when you reconnect.</EmptyState>
      </div>
    );
  }
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (roles && !roles.includes(user.role)) {
    if (user.role === "PLAYER" && roles.includes("OWNER")) return <BecomeOwner />;
    return (
      <div className="container-page py-16">
        <EmptyState title="You don't have access to this page">This area is for {roles.join(" or ").toLowerCase()} accounts.</EmptyState>
      </div>
    );
  }
  return <>{children}</>;
}

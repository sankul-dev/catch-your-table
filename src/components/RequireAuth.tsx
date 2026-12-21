import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import type { Role } from "../../shared/types";
import { useAuth } from "@/lib/auth";
import { EmptyState, PageLoader } from "./ui";

export function RequireAuth({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="container-page py-16">
        <EmptyState title="You don't have access to this page">This area is for {roles.join(" or ").toLowerCase()} accounts.</EmptyState>
      </div>
    );
  }
  return <>{children}</>;
}

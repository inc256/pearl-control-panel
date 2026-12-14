import { Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/auth/useAuth";
import { getDefaultRoute } from "@/lib/rbac";
import type { AppRole } from "@/types/roles";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles?: AppRole[];
}

export default function ProtectedRoute({ children, requiredRoles }: ProtectedRouteProps) {
  const { user, status, canAccess, roles, error, refreshRoles, signOut } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm">Preparing your workspace…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace state={{ from: location }} />;
  }

  if (location.pathname !== "/" && !canAccess(location.pathname)) {
    const fallbackRoute = roles.length ? getDefaultRoute(roles) : "/contributionlist";
    if (!roles.length || fallbackRoute === location.pathname) {
      const noAssignedRoles = roles.length === 0;
      return (
        <div className="flex min-h-screen items-center justify-center bg-background px-4">
          <section
            aria-live="polite"
            className="w-full max-w-md rounded-xl border bg-card p-6 text-center shadow-sm"
          >
            <h1 className="text-lg font-semibold">
              {error
                ? "Access could not be verified"
                : noAssignedRoles
                  ? "No access role assigned"
                  : "No available destination"}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {error ??
                (noAssignedRoles
                  ? "Your account does not have an assigned role. Please contact an administrator."
                  : "No page is currently configured for your assigned roles. Please contact an administrator.")}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {error && (
                <button
                  className="rounded-md border px-4 py-2 text-sm font-medium hover:bg-muted"
                  onClick={() => void refreshRoles()}
                  type="button"
                >
                  Retry
                </button>
              )}
              <button
                className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
                onClick={() => void signOut()}
                type="button"
              >
                Sign out
              </button>
            </div>
          </section>
        </div>
      );
    }
    return <Navigate to={fallbackRoute} replace state={{ from: location }} />;
  }

  return <>{children}</>;
}

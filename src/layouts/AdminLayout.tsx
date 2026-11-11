import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { LogOut, Menu, X, Moon, Sun, Monitor, Home, Users, CreditCard, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/auth/useAuth";
import { cn } from "@/lib/utils";
import { filterSidebar, normalizeRoles } from "@/lib/rbac";
import { getHighestRole } from "@/auth/roles";
import type { AppRole, SidebarItem } from "@/types/roles";
import { useTheme } from "next-themes";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface AdminLayoutProps {
  children: React.ReactNode;
  title: string;
  description?: string;
}

export default function AdminLayout({ children, title, description }: AdminLayoutProps) {
  const [open, setOpen] = useState(false);
  const { user, signOut, roles } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const primaryRole = getHighestRole(normalizeRoles(roles));
  const visibleNav = filterSidebar(roles);
  const showMobileSidebar = primaryRole === "developer" || primaryRole === "secretary" || visibleNav.length > 5;
  const preferredRoutes: Partial<Record<AppRole, string[]>> = {
    developer: ["/business-summary", "/clients", "/payments", "/landing"],
    secretary: ["/business-summary", "/business-statscan", "/payments", "/contributions"],
  };
  const iconOverrides: Record<string, SidebarItem["icon"]> = {
    "/business-summary": Home,
    "/clients": Users,
    "/payments": CreditCard,
    "/landing": FileText,
  };
  const preferredBottomNav = primaryRole ? preferredRoutes[primaryRole] : undefined;
  const bottomNav = (preferredBottomNav
    ? preferredBottomNav
        .map((route) => visibleNav.find((item) => item.route === route))
        .filter((item): item is SidebarItem => item !== undefined)
    : visibleNav
  ).slice(0, visibleNav.length > 5 ? 4 : 5);

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth", { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center gap-2 border-b border-sidebar-border px-5">
        <div className="grid h-9 w-9 place-items-center rounded-md bg-primary text-primary-foreground">
          <img src="/pearl-admin-mark.png" alt="" className="h-8 w-8 object-contain" />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold">Pearl Admin</p>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Admin Panel</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.route}
              to={item.route}
              end={item.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
                )
              }
            >
              <Icon className="h-4 w-4" />
              {item.title}
            </NavLink>
          );
        })}
      </nav>
      <div className="space-y-2 border-t border-sidebar-border p-3">
        <div className="truncate px-2 text-xs text-muted-foreground">{user?.email}</div>
        <Button variant="outline" size="sm" className="w-full justify-start gap-2" onClick={handleSignOut}>
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* Sidebar - Fixed position, doesn't scroll */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border md:flex md:flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile overlay */}
      {showMobileSidebar && open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-foreground/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-xl">{sidebarContent}</aside>
        </div>
      )}

      {/* Main content - with padding to account for fixed sidebar */}
      <div className="flex min-h-screen w-full flex-1 flex-col md:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur md:px-8">
          {showMobileSidebar && (
            <button
              className="-ml-2 rounded-md p-2 hover:bg-muted md:hidden"
              onClick={() => setOpen((value) => !value)}
              aria-label="Menu"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold md:text-lg">{title}</h1>
            {description && <p className="hidden truncate text-xs text-muted-foreground sm:block">{description}</p>}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="ml-auto h-9 w-9 shrink-0 rounded-full"
                aria-label="Choose color theme"
                title="Choose color theme"
              >
                {theme === "system" ? (
                  <Monitor className="h-4 w-4" />
                ) : theme === "dark" ? (
                  <Moon className="h-4 w-4" />
                ) : (
                  <Sun className="h-4 w-4" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-36">
              <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
                <DropdownMenuRadioItem value="system">
                  <Monitor className="mr-2 h-4 w-4 text-muted-foreground" />
                  System
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="light">
                  <Sun className="mr-2 h-4 w-4 text-muted-foreground" />
                  Light
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark">
                  <Moon className="mr-2 h-4 w-4 text-muted-foreground" />
                  Dark
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="flex-1 p-4 pb-24 md:p-8">{children}</main>
      </div>
      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-background/95 px-1 pt-2 shadow-[0_-1px_8px_hsl(var(--foreground)/0.06)] backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Main navigation"
      >
        {bottomNav.map((item) => {
          const Icon = iconOverrides[item.route] ?? item.icon;
          const label = item.route === "/business-summary" ? "Summary" : item.title;
          return (
            <NavLink
              key={item.route}
              to={item.route}
              end={item.end}
              aria-label={item.title}
              className={({ isActive }) =>
                cn(
                  "flex min-w-0 flex-1 flex-col items-center gap-1 px-0.5 pb-2 text-[11px] font-medium leading-none transition-colors",
                  isActive ? "text-primary" : "text-muted-foreground"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      "flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                      isActive ? "bg-accent text-primary" : "text-muted-foreground"
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="max-w-full truncate">{label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
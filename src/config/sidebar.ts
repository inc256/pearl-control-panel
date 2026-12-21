import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  FileImage,
  FolderOpen,
  LayoutDashboard,
  NotebookPen,
  Palette,
  PieChart,
  UserCog,
  Users,
} from "lucide-react";
import type { AppRole, NavigationConfig, SidebarItem } from "@/types/roles";

export const SIDEBAR_ITEMS: SidebarItem[] = [
  { title: "Overview", route: "/business-summary", icon: PieChart, requiredRoles: ["developer", "admin", "business", "secretary", "media", "tech"] },
  { title: "Cash Flow", route: "/business-statscan", icon: BarChart3, requiredRoles: ["developer", "secretary"] },
  { title: "Bookings", route: "/bookings", icon: ClipboardList, requiredRoles: ["developer", "secretary"] },
  { title: "Clients", route: "/clients", icon: Users, requiredRoles: ["developer", "secretary", "admin"] },
  { title: "Payments", route: "/payments", icon: CreditCard, requiredRoles: ["developer", "secretary"] },
  { title: "Contributions", route: "/contributions", icon: LayoutDashboard, requiredRoles: ["developer", "secretary"] },
  { title: "Shareholders", route: "/contributionlist", icon: ClipboardList, requiredRoles: ["developer", "secretary", "admin", "business", "media", "tech"] },
  { title: "Roles", route: "/roles", icon: UserCog, requiredRoles: ["developer"] },
  { title: "Document Creator", route: "/document-processing", icon: NotebookPen, requiredRoles: ["developer", "admin", "secretary", "business"] },
  { title: "Planner", route: "/planner", icon: CalendarDays, requiredRoles: ["developer", "secretary", "admin", "business", "media", "tech"] },
  { title: "Legal Documents", route: "/legal-documents", icon: FolderOpen, requiredRoles: ["developer", "secretary", "admin", "business", "media", "tech"] },
  { title: "Brand", route: "/brand-identity", icon: Palette, requiredRoles: ["developer", "media", "tech"] },
  { title: "Graphics Templates", route: "/graphics-templates", icon: FileImage, requiredRoles: ["developer", "tech"] },
  { title: "Website", route: "/landing", icon: FileText, requiredRoles: ["developer", "media", "tech"] },
];

const ROLE_DEFINITIONS: Record<AppRole, { label: string; description: string; canManageRoles: boolean; allowedRoutes: string[]; defaultRoute: string }> = {
  developer: {
    label: "Developer",
    description: "Full access with role management",
    canManageRoles: true,
    allowedRoutes: ["/", "/business-summary", "/business-statscan", "/bookings", "/clients", "/payments", "/contributions", "/contributionlist", "/roles", "/document-processing", "/planner", "/legal-documents", "/brand-identity", "/graphics-templates", "/landing", "/landing/packages/new", "/landing/packages"],
    defaultRoute: "/business-summary",
  },
  secretary: {
    label: "Secretary",
    description: "Cash Flow, Bookings, Clients, Payments, Contributions, Shareholders",
    canManageRoles: false,
    allowedRoutes: ["/", "/business-summary", "/business-statscan", "/bookings", "/clients", "/payments", "/contributions", "/contributionlist", "/document-processing", "/planner", "/legal-documents"],
    defaultRoute: "/business-summary",
  },
  admin: {
    label: "Admin",
    description: "Business, Clients, Shareholders",
    canManageRoles: false,
    allowedRoutes: ["/", "/business-summary", "/clients", "/contributionlist", "/document-processing", "/planner", "/legal-documents"],
    defaultRoute: "/business-summary",
  },
  media: {
    label: "Media",
    description: "Business, Website and Shareholders",
    canManageRoles: false,
    allowedRoutes: ["/", "/business-summary", "/brand-identity", "/landing", "/landing/packages/new", "/landing/packages", "/contributionlist", "/planner", "/legal-documents"],
    defaultRoute: "/business-summary",
  },
  business: {
    label: "Business",
    description: "Business and Shareholders",
    canManageRoles: false,
    allowedRoutes: ["/", "/business-summary", "/contributionlist", "/document-processing", "/planner", "/legal-documents"],
    defaultRoute: "/business-summary",
  },
  tech: {
    label: "Tech",
    description: "Business, Shareholders and Website access",
    canManageRoles: false,
    allowedRoutes: ["/", "/business-summary", "/brand-identity", "/landing", "/landing/packages/new", "/landing/packages", "/contributionlist", "/planner", "/legal-documents", "/graphics-templates"],
    defaultRoute: "/business-summary",
  },
};

export const NAVIGATION_CONFIG: NavigationConfig = {
  roles: ROLE_DEFINITIONS,
  sidebarItems: SIDEBAR_ITEMS,
};
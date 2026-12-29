import { BellRing, Building2, House, IndianRupee, Plus, ReceiptText, Search, UserRound, UserSearch, Users, type LucideIcon } from "lucide-react";

export type BottomTab = { href: string; label: string; icon: LucideIcon; raised?: boolean };

const PROFILE: BottomTab = { href: "/account", label: "Profile", icon: UserRound };

const ACTIVITY: Record<string, string> = {
  BUYER: "/buyer/dashboard",
  OWNER: "/dashboard",
  SUBADMIN: "/dashboard",
  INVESTOR: "/investor/dashboard",
};

/** The bottom bar on phones, the same five places as in the app: Home is always first, Profile always last. */
export function tabsFor(role?: string | null): BottomTab[] {
  if (role === "AGENT") {
    return [
      { href: "/agent/dashboard", label: "Home", icon: House },
      { href: "/agent/listings", label: "Listings", icon: Building2 },
      { href: "/agent/owner-requests", label: "Requests", icon: BellRing, raised: true },
      { href: "/agent/buyer-leads", label: "Leads", icon: UserSearch },
      PROFILE,
    ];
  }
  if (role === "ADMIN") {
    return [
      { href: "/admin", label: "Home", icon: House },
      { href: "/admin/people", label: "People", icon: Users },
      { href: "/admin/properties/new", label: "Add", icon: Plus, raised: true },
      { href: "/admin/payment-tracker", label: "Payments", icon: IndianRupee },
      PROFILE,
    ];
  }
  return [
    { href: "/", label: "Home", icon: House },
    { href: "/properties", label: "Explore", icon: Search },
    { href: role === "SUBADMIN" ? "/dashboard/properties/new" : "/list-property/request", label: "List", icon: Plus, raised: true },
    { href: ACTIVITY[role ?? ""] ?? "/activity", label: "Activity", icon: ReceiptText },
    PROFILE,
  ];
}

/** Which of the five is lit on a page. Every page belongs to one, so the bar never looks lost. */
export function activeTab(path: string, role?: string | null): number {
  const under = (...roots: string[]) => roots.some((r) => path === r || path.startsWith(`${r}/`));

  if (role === "AGENT") {
    if (path === "/" || under("/agent/dashboard", "/agent/tasks")) return 0;
    if (under("/agent/listings", "/agent/self-listing", "/properties", "/listings")) return 1;
    if (under("/agent/owner-requests")) return 2;
    if (under("/agent/buyer-leads", "/agent/dispatch")) return 3;
    return 4;
  }
  if (role === "ADMIN") {
    if (path === "/" || path === "/admin") return 0;
    if (under("/admin/people")) return 1;
    if (under("/admin/properties/new")) return 2;
    if (under("/admin/payment-tracker", "/admin/payments")) return 3;
    return 4;
  }
  if (path === "/" || under("/leaderboard")) return 0;
  if (under("/list-property", "/list", "/dashboard/properties/new")) return 2;
  if (under("/buyer/login", "/buyer/verify", "/investor/login", "/investor/verify", "/investor/profile", "/dashboard/profile")) return 4;
  if (under("/activity", "/buyer", "/dashboard", "/investor", "/cart", "/dispatch", "/book", "/pay")) return 3;
  if (under("/properties", "/properties-in", "/listings", "/projects", "/developers", "/owners", "/shop", "/rate")) return 1;
  return 4;
}

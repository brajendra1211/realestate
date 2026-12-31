import {
  BedDouble,
  Bell,
  BellRing,
  BookOpenText,
  Briefcase,
  Building2,
  Calculator,
  CalendarClock,
  CircleHelp,
  CreditCard,
  FileLock2,
  FileText,
  Handshake,
  Home,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  MapPin,
  Megaphone,
  Newspaper,
  Plus,
  Radio,
  Receipt,
  Rocket,
  Search,
  ShieldCheck,
  ShoppingCart,
  Star,
  TrendingUp,
  Trophy,
  User,
  UserPlus,
  UserSearch,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { ADMIN_GROUPS, ADMIN_PINNED } from "@/components/admin/adminNav";

export type MenuItem = { href: string; label: string; icon: LucideIcon };
export type MenuGroup = { title: string; items: MenuItem[] };

// One clear list, grouped by task. Everything a partner needs is visible, nothing hidden behind a menu.
const PARTNER_MENU: MenuGroup[] = [
  {
    title: "Work",
    items: [
      { href: "/agent/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/agent/tasks", label: "Daily task", icon: CalendarClock },
      { href: "/agent/owner-requests", label: "Owner requests", icon: BellRing },
      { href: "/agent/buyer-leads", label: "Buyer leads", icon: UserSearch },
      { href: "/agent/find", label: "Search properties", icon: Search },
      { href: "/agent/listings", label: "My listings", icon: Building2 },
      { href: "/agent/self-listing", label: "List my own property", icon: Home },
      { href: "/agent/prospects", label: "Leads & invites", icon: Megaphone },
      { href: "/agent/bookings", label: "Bookings", icon: KeyRound },
      { href: "/agent/gold-feed", label: "Direct customer listings", icon: Star },
      { href: "/agent/appointments", label: "Scheduled visits", icon: CalendarClock },
      { href: "/agent/visits", label: "Site visits", icon: MapPin },
      { href: "/agent/broadcast", label: "B2B broadcast", icon: Radio },
      { href: "/agent/digest", label: "Daily digest", icon: Newspaper },
      { href: "/agent/requirements", label: "Customer requirements", icon: UserSearch },
      { href: "/agent/brochures", label: "Brochure maker", icon: FileText },
    ],
  },
  {
    title: "Money",
    items: [
      { href: "/agent/payments", label: "Earnings & payments", icon: Wallet },
      { href: "/agent/commissions", label: "Commissions", icon: Receipt },
    ],
  },
  {
    title: "My network",
    items: [
      { href: "/agent/investors", label: "Referral partners", icon: Users },
      { href: "/agent/investors/new", label: "Add a referral partner", icon: UserPlus },
    ],
  },
  {
    title: "Account",
    items: [
      { href: "/agent/profile", label: "Profile & KYC", icon: User },
      { href: "/agent/documents", label: "Documents", icon: FileLock2 },
      { href: "/support", label: "Support & disputes", icon: LifeBuoy },
    ],
  },
];

/** The menu of the signed-in person, shown in the portal's side panel and on the Profile page. */
export function menuFor(role: string): MenuGroup[] {
  switch (role) {
    case "AGENT":
      return PARTNER_MENU;
    case "ADMIN":
      return [{ title: "Every day", items: ADMIN_PINNED }, ...ADMIN_GROUPS];
    case "OWNER":
      return [
        {
          title: "My property",
          items: [
            { href: "/dashboard", label: "My listings", icon: Building2 },
            // Owners cannot add listings themselves: they request a channel partner.
            { href: "/list-property/request", label: "List a property", icon: Plus },
            { href: "/dashboard/enquiries", label: "Enquiries", icon: Mail },
            { href: "/notifications", label: "Notifications", icon: Bell },
            { href: "/dashboard/billing", label: "Payment history", icon: CreditCard },
            { href: "/dashboard/profile", label: "Edit profile", icon: User },
          ],
        },
      ];
    case "SUBADMIN":
      return [
        {
          title: "My property",
          items: [
            { href: "/dashboard", label: "My listings", icon: Building2 },
            { href: "/dashboard/properties/new", label: "Add property", icon: Plus },
            { href: "/notifications", label: "Notifications", icon: Bell },
            { href: "/dashboard/enquiries", label: "Enquiries", icon: Mail },
            { href: "/dashboard/profile", label: "Edit profile", icon: User },
          ],
        },
      ];
    case "INVESTOR":
      return [
        {
          title: "My referrals",
          items: [
            { href: "/investor/dashboard", label: "My earnings", icon: TrendingUp },
            { href: "/notifications", label: "Notifications", icon: Bell },
            { href: "/investor/documents", label: "Documents", icon: FileLock2 },
            { href: "/investor/profile", label: "Edit profile", icon: User },
          ],
        },
      ];
    default:
      return [
        {
          title: "My home search",
          items: [
            { href: "/buyer/dashboard", label: "My activity", icon: LayoutDashboard },
            { href: "/notifications", label: "Notifications", icon: Bell },
            { href: "/buyer/cart", label: "My cart", icon: ShoppingCart },
            { href: "/dispatch/new", label: "Post my requirement", icon: BellRing },
            { href: "/buyer/dashboard#profile", label: "Edit profile", icon: User },
          ],
        },
        { title: "Sell or rent out", items: [{ href: "/list-property/request", label: "List a property", icon: Plus }] },
      ];
  }
}

export const EXPLORE_MENU: MenuGroup = {
  title: "Explore",
  items: [
    { href: "/properties?listingType=SALE", label: "Buy", icon: Home },
    { href: "/properties?listingType=RENT", label: "Rent", icon: KeyRound },
    { href: "/properties?propertyType=COMMERCIAL", label: "Commercial", icon: Briefcase },
    { href: "/properties?propertyType=PG", label: "PG / Co-living", icon: BedDouble },
    { href: "/projects", label: "New projects", icon: Rocket },
    { href: "/#emi-calculator", label: "Calculators", icon: Calculator },
    { href: "/leaderboard", label: "Partner ranking", icon: Trophy },
  ],
};

export const HELP_MENU: MenuGroup = {
  title: "Help & company",
  items: [
    { href: "/support", label: "Help & support", icon: LifeBuoy },
    { href: "/faq", label: "FAQ", icon: CircleHelp },
    { href: "/about", label: "About us", icon: BookOpenText },
    { href: "/commission-policy", label: "Commission policy", icon: Handshake },
    { href: "/terms", label: "Terms", icon: FileText },
    { href: "/privacy-policy", label: "Privacy policy", icon: ShieldCheck },
  ],
};

import {
  LayoutDashboard, Activity, Trees, Image as ImageIcon, Users, Award, MapPin, Megaphone, Mail, Flag, LayoutGrid, AtSign,
} from "lucide-react";

// The admin sidebar's groups (v2.1 redesign, session 41). Shared by the sidebar
// and the ⌘K palette's "Go to" list.

export type AdminCountKey = "parks" | "posts" | "users" | "badges" | "collections" | "visits" | "reports";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  count?: AdminCountKey;
}

export const ADMIN_NAV: { heading: string | null; items: AdminNavItem[] }[] = [
  {
    heading: null,
    items: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { href: "/admin/activity", label: "Activity", icon: Activity },
    ],
  },
  {
    heading: "Content",
    items: [
      { href: "/admin/parks", label: "Parks", icon: Trees, count: "parks" },
      { href: "/admin/posts", label: "Posts", icon: ImageIcon, count: "posts" },
      { href: "/admin/users", label: "Users", icon: Users, count: "users" },
      { href: "/admin/badges", label: "Badges", icon: Award, count: "badges" },
      { href: "/admin/collections", label: "Collections", icon: LayoutGrid, count: "collections" },
      { href: "/admin/visits", label: "Visits", icon: MapPin, count: "visits" },
    ],
  },
  {
    heading: "Outreach and safety",
    items: [
      { href: "/admin/notifications", label: "Broadcast", icon: Megaphone },
      { href: "/admin/email-health", label: "Email", icon: Mail },
      { href: "/admin/reports", label: "Reports", icon: Flag, count: "reports" },
      { href: "/admin/usernames", label: "Usernames", icon: AtSign },
    ],
  },
];

/** Where "Exit admin" goes back to: the app page you opened admin from. */
export const ADMIN_RETURN_KEY = "pq_admin_return";

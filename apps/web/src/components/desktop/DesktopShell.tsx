"use client";

import { usePathname, useRouter } from "next/navigation";
import { useUser, useClerk } from "@clerk/nextjs";
import { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import {
  Compass, Map, Newspaper, Users, BookUser, NotebookPen, Award,
  Plus, LogOut, UserCircle, Pencil, Search, Menu, X, Settings,
  SunMoon, MessageCircle, FileText, Shield, Sparkles, ShieldCheck,
} from "lucide-react";
import { Wordmark } from "@/components/Wordmark";
import { SearchPalette } from "@/components/SearchPalette";
import { InterestsDialogHost } from "@/components/explore/InterestsDialog";
import { openInterestsDialog } from "@/lib/interests.client";
import { NotificationCenter } from "@/components/desktop/NotificationCenter";
import { PushPermissionPrompt } from "@/components/desktop/PushPermissionPrompt";
import { forgetWebPush, syncWebPush } from "@/lib/webPush.client";
import EditProfileDialog from "@/components/EditProfileDialog";
import { LogVisitModal, type VisitDraft } from "@/components/LogVisitModal";
import { hasNearBadge, rememberNearBadge } from "@/lib/nearBadge.client";
import { onOpenLogVisit, type LogVisitPrefill } from "@/lib/logVisit.client";
import { MomentsHost } from "@/components/moments/MomentsHost";
import { ADMIN_RETURN_KEY } from "@/components/admin/nav";
import { useTheme, type ThemeMode } from "@/components/ThemeProvider";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// The signed-in web shell (v2.1 redesign, session 32): a left sidebar with the
// logo, ⌘K search, the orange Log a visit, Explore · Map · Feed · Friends, a
// "You" group (Passport, Journal, Badges, with counts), and at the bottom your
// avatar, name and @handle beside the bell. The row opens the account menu
// upward. Below md, the same sidebar slides in as a drawer. The old mini
// National Parks ("Quest") card is gone: Explore leads with it now.

// ── Nav config ───────────────────────────────────────────────────────────────

type CountKey = "journal" | "badges";
interface NavItem {
  id: string;
  href: string;
  icon: typeof Compass;
  label: string;
  countKey?: CountKey;
  /** Other paths that light this item up. */
  also?: string[];
}

const PRIMARY: NavItem[] = [
  { id: "explore", href: "/parks",   icon: Compass,   label: "Explore", also: ["/collections"] },
  { id: "map",     href: "/map",     icon: Map,       label: "Map" },
  { id: "feed",    href: "/feed",    icon: Newspaper, label: "Feed", also: ["/p/"] },
  { id: "friends", href: "/friends", icon: Users,     label: "Friends" },
];

const YOU: NavItem[] = [
  { id: "passport", href: "/passport", icon: BookUser,    label: "Passport", also: ["/stats"] },
  { id: "journal",  href: "/journal",  icon: NotebookPen, label: "Journal", countKey: "journal" },
  { id: "badges",   href: "/badges",   icon: Award,       label: "Badges",  countKey: "badges" },
];

function isActive(item: NavItem, pathname: string) {
  const on = (h: string) => pathname === h || pathname.startsWith(h.endsWith("/") ? h : h + "/");
  return on(item.href) || (item.also ?? []).some(on);
}

export type ShellCounts = Partial<Record<CountKey, number>>;

// ── AccountMenu ───────────────────────────────────────────────────────────────

const MODES: { mode: ThemeMode; label: string }[] = [
  { mode: "light", label: "Light" },
  { mode: "dark", label: "Dark" },
  { mode: "system", label: "Automatic" },
];

/** Call on the way into /admin: Exit admin brings you back to this page. */
function rememberAdminReturn() {
  try { sessionStorage.setItem(ADMIN_RETURN_KEY, window.location.pathname + window.location.search); } catch {}
}

/**
 * Your avatar, name and @handle; a click opens the account menu above the row
 * (shadcn DropdownMenu). Appearance lives here, not in the chrome (design
 * doc: Light / Dark / Automatic only in settings, which on web is this menu).
 * Name and handle truncate with "…" and never wrap.
 */
export function AccountMenu({ onEditAccount }: { onEditAccount: () => void }) {
  const { user } = useUser();
  const { signOut } = useClerk();
  const router = useRouter();
  const pathname = usePathname();
  const { mode, setMode } = useTheme();
  const isAdmin = user?.publicMetadata?.role === "admin";
  const inAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  const name = user?.fullName || user?.username || "Explorer";
  const handle = user?.username ? `@${user.username}` : "";
  const avatarUrl = user?.imageUrl ?? "";

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          className="pq-account-row"
          aria-label={`Account: ${name}`}
          style={{
            width: "100%", minWidth: 0, background: "transparent", border: 0,
            borderRadius: 12, padding: "7px 8px", cursor: "pointer",
            display: "flex", alignItems: "center", gap: 10, textAlign: "left", fontFamily: "inherit",
          }}
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt="" style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
          ) : (
            <div style={{ width: 34, height: 34, borderRadius: "50%", background: "var(--primary)", color: "#FFFBF1", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 14 }}>
              {name[0]?.toUpperCase()}
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
            {handle && <div style={{ fontSize: 12.5, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{handle}</div>}
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-[232px]">
        {user?.username && (
          <DropdownMenuItem onSelect={() => router.push(`/u/${user.username}`)}>
            <UserCircle /> View profile
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={onEditAccount}>
          <Pencil /> Edit profile
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/settings")}>
          <Settings /> Settings
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => openInterestsDialog()}>
          <Sparkles /> Interests
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <SunMoon /> Appearance
            <span style={{ marginLeft: "auto", fontSize: 13, color: "var(--ink-mute)" }}>
              {MODES.find(m => m.mode === mode)?.label}
            </span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup value={mode} onValueChange={v => setMode(v as ThemeMode)}>
              {MODES.map(m => (
                <DropdownMenuRadioItem key={m.mode} value={m.mode}>{m.label}</DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/support")}>
          <MessageCircle /> Contact &amp; feedback
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/terms")}>
          <FileText /> Terms
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/privacy")}>
          <Shield /> Privacy
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {isAdmin && !inAdmin && (
          <DropdownMenuItem
            onSelect={() => { rememberAdminReturn(); router.push("/admin"); }}
          >
            <ShieldCheck /> Admin
          </DropdownMenuItem>
        )}
        <DropdownMenuItem variant="destructive" onSelect={async () => { await forgetWebPush(); await signOut(() => router.push("/")); }}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ── Sidebar contents (shared by the desktop sidebar and the mobile drawer) ────

function NavLink({ item, count, onNavigate }: { item: NavItem; count?: number; onNavigate?: () => void }) {
  const pathname = usePathname();
  const on = isActive(item, pathname);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={on ? "page" : undefined}
      className="pq-nav-link"
      data-on={on || undefined}
      style={{
        display: "flex", alignItems: "center", gap: 11,
        margin: "1px 10px", padding: "8px 10px", borderRadius: 10,
        background: on ? "color-mix(in srgb, var(--primary) 11%, transparent)" : "transparent",
        color: on ? "var(--primary)" : "var(--ink-soft)",
        fontWeight: on ? 700 : 500, fontSize: 14, textDecoration: "none",
      }}
    >
      <Icon style={{ width: 18, height: 18, flexShrink: 0 }} strokeWidth={on ? 2.2 : 1.8} />
      <span style={{ flex: 1 }}>{item.label}</span>
      {count != null && count > 0 && (
        <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-mute)", fontVariantNumeric: "tabular-nums" }}>{count}</span>
      )}
    </Link>
  );
}

// The app's Log a visit colors (PadSidebar, the iPhone +): a fixed orange,
// top to bottom, with a light inner top edge and a warm glow even all around
// (no offset; 14px blur fits inside the sidebar's 14px side padding).
const LOG_GRADIENT = "linear-gradient(180deg, #D97A47, #C2602F)";
const LOG_SHADOW = "inset 0 1px 0 rgba(255,255,255,0.35), 0 0 14px rgba(197,107,61,0.45)";

function SidebarBody({ counts, onLogVisit, onOpenSpotlight, onEditAccount, onNavigate }: {
  counts: ShellCounts;
  onLogVisit: () => void;
  onOpenSpotlight: () => void;
  onEditAccount: () => void;
  onNavigate?: () => void;
}) {
  return (
    <>
      <style>{`
        .pq-nav-link:not([data-on]):hover, .pq-account-row:hover, .pq-account-row[data-state="open"] {
          background: color-mix(in srgb, var(--primary) 6%, transparent) !important;
        }
        .pq-log-btn { transition: transform 120ms ease, filter 120ms ease; }
        .pq-log-btn:hover { filter: brightness(1.06); }
        .pq-log-btn:active { transform: scale(0.97); }
      `}</style>

      {/* Search: the same ⌘K palette as everywhere else. */}
      <div style={{ padding: "0 14px 10px" }}>
        <button
          onClick={() => { onNavigate?.(); onOpenSpotlight(); }}
          style={{
            width: "100%", background: "var(--surface)", border: "0.5px solid var(--hairline)",
            borderRadius: 10, padding: "8px 10px", cursor: "pointer",
            display: "flex", alignItems: "center", gap: 8, fontFamily: "inherit",
          }}
        >
          <Search style={{ width: 15, height: 15, color: "var(--ink-mute)", flexShrink: 0 }} strokeWidth={2.1} />
          <span style={{ flex: 1, minWidth: 0, textAlign: "left", fontSize: 14, color: "var(--ink-mute)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Search</span>
          <kbd className="pq-kbd-hint" style={{ fontFamily: "inherit", fontSize: 11.5, color: "var(--ink-mute)", padding: "1px 6px", background: "var(--surface-alt)", borderRadius: 5, fontWeight: 600 }}>⌘K</kbd>
        </button>
      </div>

      {/* Log a visit: the app's orange pill (iPad sidebar, iPhone +), the same
          fixed gradient in every palette and in dark mode. */}
      <div style={{ padding: "0 14px 16px" }}>
        <button
          onClick={() => { onNavigate?.(); onLogVisit(); }}
          className="pq-log-btn"
          style={{
            width: "100%", height: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            background: LOG_GRADIENT, color: "#FFFBF1", fontSize: 15, fontWeight: 700,
            padding: "0 14px", borderRadius: 999, border: "none", cursor: "pointer",
            boxShadow: LOG_SHADOW, fontFamily: "inherit",
          }}
        >
          <Plus style={{ width: 17, height: 17, flexShrink: 0 }} strokeWidth={2.5} />
          Log a visit
        </button>
      </div>

      <nav style={{ flex: 1 }}>
        {PRIMARY.map(item => <NavLink key={item.id} item={item} onNavigate={onNavigate} />)}
        <div style={{ padding: "18px 20px 6px", fontSize: 13, fontWeight: 600, color: "var(--ink-mute)" }}>You</div>
        {YOU.map(item => (
          <NavLink key={item.id} item={item} count={item.countKey ? counts[item.countKey] : undefined} onNavigate={onNavigate} />
        ))}
      </nav>

      <AdminLink onNavigate={onNavigate} />

      {/* You, and Settings beside you (as on the iPad sidebar; the bell is up by the logo). */}
      <div style={{ marginTop: "auto", padding: "8px 10px 0", borderTop: "0.5px solid var(--hairline)", display: "flex", alignItems: "center", gap: 4 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <AccountMenu onEditAccount={() => { onNavigate?.(); onEditAccount(); }} />
        </div>
        <SettingsButton onNavigate={onNavigate} />
      </div>
    </>
  );
}

/** Admins only: the admin dashboard, right above you. It's in the account menu too. */
function AdminLink({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useUser();
  if (user?.publicMetadata?.role !== "admin") return null;
  return (
    <Link
      href="/admin"
      onClick={() => { rememberAdminReturn(); onNavigate?.(); }}
      className="pq-nav-link"
      style={{
        display: "flex", alignItems: "center", gap: 11,
        margin: "12px 10px 8px", padding: "8px 10px", borderRadius: 10,
        color: "var(--ink-soft)", fontWeight: 500, fontSize: 14, textDecoration: "none",
      }}
    >
      <ShieldCheck style={{ width: 18, height: 18, flexShrink: 0 }} strokeWidth={1.8} />
      Admin
    </Link>
  );
}

/** The gear at the bottom of the sidebar: opens the Settings page. Same box as the bell. */
function SettingsButton({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const on = pathname === "/settings" || pathname.startsWith("/settings/");
  return (
    <Link
      href="/settings"
      onClick={onNavigate}
      aria-label="Settings"
      title="Settings"
      className="pq-settings-btn"
      data-on={on || undefined}
      style={{
        width: 36, height: 36, borderRadius: 10, flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        border: `0.5px solid ${on ? "var(--hairline)" : "var(--hairline-soft)"}`,
        background: on ? "color-mix(in srgb, var(--primary) 8%, transparent)" : "transparent",
        color: on ? "var(--primary)" : "var(--ink-soft)", transition: "background 120ms",
      }}
    >
      <Settings style={{ width: 16, height: 16 }} strokeWidth={2} />
      <style>{`.pq-settings-btn:not([data-on]):hover { background: color-mix(in srgb, var(--primary) 6%, transparent) !important }`}</style>
    </Link>
  );
}

// ── Sidebar ──────────────────────────────────────────────────────────────────

interface SidebarProps {
  counts: ShellCounts;
  onLogVisit: () => void;
  onEditAccount: () => void;
  onOpenSpotlight: () => void;
}

function DesktopSidebar(props: SidebarProps) {
  return (
    <aside
      className="hidden md:flex flex-col shrink-0 overflow-y-auto"
      style={{
        width: 244,
        background: "color-mix(in srgb, var(--bg) 50%, transparent)",
        borderRight: "0.5px solid var(--hairline)",
        backdropFilter: "blur(30px) saturate(160%)",
        WebkitBackdropFilter: "blur(30px) saturate(160%)",
        padding: "14px 0 10px",
      }}
    >
      {/* The logo and the bell beside it, as on the iPad sidebar. Notifications open to the right. */}
      <div style={{ height: 52, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "0 14px 0 20px", marginBottom: 6 }}>
        <Link href="/parks" style={{ textDecoration: "none" }} aria-label="ParkQuest, Explore">
          <Wordmark />
        </Link>
        <NotificationCenter side="right" align="start" />
      </div>
      <SidebarBody {...props} />
    </aside>
  );
}

// ── Mobile header ─────────────────────────────────────────────────────────────

function MobileHeader({
  onMenuOpen,
  onLogVisit,
  onOpenSpotlight,
}: {
  onMenuOpen: () => void;
  onLogVisit: () => void;
  onOpenSpotlight: () => void;
}) {
  return (
    <div
      className="md:hidden fixed top-0 left-0 right-0 z-30 flex items-center justify-between"
      style={{
        height: 54,
        padding: "0 12px",
        background: "color-mix(in srgb, var(--bg) 96%, transparent)",
        backdropFilter: "blur(20px) saturate(160%)",
        WebkitBackdropFilter: "blur(20px) saturate(160%)",
        borderBottom: "0.5px solid var(--hairline)",
      }}
    >
      <button
        onClick={onMenuOpen}
        aria-label="Menu"
        style={{
          background: "transparent", border: "none", cursor: "pointer",
          padding: "6px 8px", borderRadius: 8, color: "var(--ink)",
          display: "flex", alignItems: "center",
        }}
      >
        <Menu style={{ width: 22, height: 22 }} strokeWidth={2} />
      </button>
      <Link href="/parks" style={{ textDecoration: "none", display: "flex", alignItems: "center" }}>
        <Wordmark size="large" />
      </Link>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <NotificationCenter compact />
        <button
          onClick={onOpenSpotlight}
          aria-label="Search"
          style={{
            background: "transparent", border: "none", cursor: "pointer",
            padding: "6px 8px", borderRadius: 8, color: "var(--ink-soft)",
            display: "flex", alignItems: "center",
          }}
        >
          <Search style={{ width: 18, height: 18 }} strokeWidth={2} />
        </button>
        <button
          onClick={onLogVisit}
          aria-label="Log a visit"
          style={{
            background: LOG_GRADIENT, color: "#FFFBF1",
            border: "none", borderRadius: 999, boxShadow: LOG_SHADOW,
            padding: "7px 13px", cursor: "pointer",
            display: "flex", alignItems: "center", gap: 5,
            fontSize: 13.5, fontWeight: 700, fontFamily: "inherit",
          }}
        >
          <Plus style={{ width: 14, height: 14 }} strokeWidth={2.4} />
          Log
        </button>
      </div>
    </div>
  );
}

// ── Mobile drawer ─────────────────────────────────────────────────────────────

function MobileDrawer({ open, onClose, ...props }: SidebarProps & { open: boolean; onClose: () => void }) {
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  return (
    <>
      <div
        className="md:hidden fixed inset-0 z-40"
        style={{
          background: "rgba(0,0,0,0.45)",
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transition: "opacity 250ms ease",
        }}
        onClick={onClose}
      />
      <div
        className="md:hidden fixed top-0 left-0 bottom-0 z-50 flex flex-col overflow-y-auto"
        style={{
          width: 280,
          background: "color-mix(in srgb, var(--bg) 98%, transparent)",
          backdropFilter: "blur(30px) saturate(160%)",
          WebkitBackdropFilter: "blur(30px) saturate(160%)",
          borderRight: "0.5px solid var(--hairline)",
          transform: open ? "translateX(0)" : "translateX(-100%)",
          transition: "transform 280ms cubic-bezier(0.4, 0, 0.2, 1)",
          padding: "14px 0 12px",
          boxShadow: open ? "4px 0 32px rgba(0,0,0,0.18)" : "none",
        }}
      >
        <div style={{ padding: "6px 14px 14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Link href="/parks" style={{ textDecoration: "none" }} onClick={onClose}>
            <Wordmark />
          </Link>
          <button
            onClick={onClose}
            aria-label="Close menu"
            style={{
              background: "transparent", border: "none", cursor: "pointer",
              padding: 6, borderRadius: 8, color: "var(--ink-mute)",
              display: "flex", alignItems: "center",
            }}
          >
            <X style={{ width: 18, height: 18 }} strokeWidth={2} />
          </button>
        </div>
        <SidebarBody {...props} onNavigate={onClose} />
      </div>
    </>
  );
}

// ── Shell ────────────────────────────────────────────────────────────────────

interface DesktopShellProps {
  children: React.ReactNode;
  fullbleed?: boolean;
  rightRail?: React.ReactNode;
  /** The rule between the page and its rail. Explore's rail is cards on the page, with none (design, Web → Explore). */
  railBorder?: boolean;
  onLogVisit?: () => void;
  onOpenSpotlight?: () => void;
}

export function DesktopShell({
  children,
  fullbleed = false,
  rightRail,
  railBorder = true,
  onLogVisit,
  onOpenSpotlight: onOpenSpotlightOverride,
}: DesktopShellProps) {
  const { user } = useUser();
  const uid = user?.id ?? null;
  const uidRef = useRef(uid);
  uidRef.current = uid;
  // The sidebar's counts, kept for the session so pages don't wait for them,
  // per account (a second account in the same tab starts fresh). Read after
  // the first render: the server has no sessionStorage, and a different
  // first render breaks hydration.
  const [counts, setCounts] = useState<ShellCounts>({});
  useEffect(() => {
    if (!uid) { setCounts({}); return; }
    try {
      setCounts(JSON.parse(sessionStorage.getItem(`pq_shell_counts:${uid}`) ?? "{}") as ShellCounts);
    } catch { setCounts({}); }
  }, [uid]);
  const updateCounts = (patch: ShellCounts) => setCounts(prev => {
    const next = { ...prev, ...patch };
    const id = uidRef.current;
    if (id) try { sessionStorage.setItem(`pq_shell_counts:${id}`, JSON.stringify(next)); } catch {}
    return next;
  });
  const [editOpen, setEditOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [logVisitOpen, setLogVisitOpen] = useState(false);
  // A park picked for it (the post menu's "Log a visit here").
  const [logVisitPark, setLogVisitPark] = useState<string | null>(null);
  // And what's filled in already (a trip a friend tagged you on), with a
  // count so each one opens a fresh dialog.
  const [logVisitPrefill, setLogVisitPrefill] = useState<{ seq: number; data: LogVisitPrefill } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogVisit = onLogVisit ?? (() => { setLogVisitPark(null); setLogVisitPrefill(null); setLogVisitOpen(true); });

  useEffect(() => onOpenLogVisit((code, prefill) => {
    setLogVisitPark(code);
    setLogVisitPrefill(prev => (prefill ? { seq: (prev?.seq ?? 0) + 1, data: prefill } : null));
    setLogVisitOpen(true);
  }), []);
  const prefill = logVisitPrefill?.data;
  const prefillStart = prefill?.start ? new Date(prefill.start) : null;
  const logVisitDraft: Partial<VisitDraft> | undefined = logVisitPark ? {
    parkCode: logVisitPark,
    ...(prefill ? {
      ...(prefillStart && !isNaN(prefillStart.getTime()) ? {
        dates: { start: prefillStart, end: prefill.end ? new Date(prefill.end) : null },
        startExact: prefill.startExact !== false && !prefill.yearOnly,
        endExact: prefill.endExact !== false,
        yearOnly: !!prefill.yearOnly,
      } : {}),
      companions: prefill.companions ?? [],
    } : {}),
  } : undefined;

  const handleOpenSpotlight = onOpenSpotlightOverride ?? (() => setSpotlightOpen(true));

  useEffect(() => {
    const keyHandler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSpotlightOpen((s) => !s);
      }
    };
    const customHandler = () => setSpotlightOpen(true);
    window.addEventListener("keydown", keyHandler);
    window.addEventListener("pq:open-spotlight", customHandler);
    return () => {
      window.removeEventListener("keydown", keyHandler);
      window.removeEventListener("pq:open-spotlight", customHandler);
    };
  }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Web push follows whoever is signed in: on sign-in this browser's
  // subscription is (re)saved to the account; after any sign-out (the
  // buttons, a session ended elsewhere, a deleted account) the browser lets
  // it go, so the last account's pushes stop arriving here.
  const pushUid = useRef<string | null>(null);
  useEffect(() => {
    if (uid) void syncWebPush(uid);
    else if (pushUid.current) void forgetWebPush();
    pushUid.current = uid;
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    // Journal: every logged visit (the Journal page lists them all).
    fetch("/api/visits")
      .then((r) => (r.ok ? r.json() : []))
      .then((visits: Array<{ is_bucket_list: boolean; visited_date: string | null }>) => {
        updateCounts({ journal: visits.filter((v) => !v.is_bucket_list && v.visited_date).length });
      })
      .catch(() => {});
    // Badges: once a session per account. GET /api/badges also awards
    // anything newly earned, so it isn't something to run on every page. It
    // also leaves Explore the badge you're one park away from.
    const badgesKey = `pq_shell_badges_at:${uid}`;
    if (sessionStorage.getItem(badgesKey) && hasNearBadge(uid)) return;
    sessionStorage.setItem(badgesKey, String(Date.now()));
    fetch("/api/badges")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { badges?: Array<{ earned: boolean; name: string; progress_target?: number | null; progress_current?: number | null }> } | null) => {
        if (!d?.badges) return;
        updateCounts({ badges: d.badges.filter((b) => b.earned).length });
        if (uidRef.current === uid) rememberNearBadge(uid, d.badges);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  return (
    <div
      className="flex flex-col md:flex-row md:h-screen md:overflow-hidden"
      style={{ background: "var(--bg)", minHeight: "100dvh" }}
    >
      <PushPermissionPrompt signedIn={!!uid} />
      <EditProfileDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        onSaved={() => { void user?.reload(); }}
      />
      <SearchPalette open={spotlightOpen} onOpenChange={setSpotlightOpen} />
      <InterestsDialogHost />
      <MomentsHost />
      <LogVisitModal
        key={`${logVisitPark ?? "any"}-${logVisitPrefill?.seq ?? 0}`}
        open={logVisitOpen}
        onClose={() => setLogVisitOpen(false)}
        initialDraft={logVisitDraft}
      />

      {/* Mobile-only: fixed top header + slide-in drawer */}
      <MobileHeader
        onMenuOpen={() => setMobileMenuOpen(true)}
        onLogVisit={handleLogVisit}
        onOpenSpotlight={handleOpenSpotlight}
      />
      <Suspense>
        <MobileDrawer
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          counts={counts}
          onLogVisit={handleLogVisit}
          onEditAccount={() => setEditOpen(true)}
          onOpenSpotlight={handleOpenSpotlight}
        />
      </Suspense>

      {/* Desktop-only: left sidebar */}
      <Suspense>
        <DesktopSidebar
          counts={counts}
          onLogVisit={handleLogVisit}
          onEditAccount={() => setEditOpen(true)}
          onOpenSpotlight={handleOpenSpotlight}
        />
      </Suspense>

      {/* Main content — offset by header height on mobile */}
      <div className="flex flex-1 min-w-0 pt-[54px] md:pt-0 md:min-h-0" style={{ background: "var(--bg)" }}>
        {fullbleed ? (
          <div className="flex-1 min-w-0 overflow-hidden">{children}</div>
        ) : rightRail ? (
          // One scroller for the page, with the rail pinned inside it: once the
          // rail runs out, scrolling over it carries on to the page. The rail's
          // own scrollbar is hidden, since the page's sits right beside it.
          <div className="flex flex-1 min-w-0 overflow-y-auto">
            <div className="flex-1 min-w-0 overflow-x-clip">{children}</div>
            <div
              className="hidden md:block shrink-0 sticky top-0 self-start h-full overflow-y-auto"
              style={{
                width: 340,
                borderLeft: railBorder ? "0.5px solid var(--hairline-soft)" : "none",
                background: "var(--bg)",
                scrollbarWidth: "none",
              }}
            >
              {rightRail}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-w-0 overflow-y-auto">{children}</div>
        )}
      </div>
    </div>
  );
}

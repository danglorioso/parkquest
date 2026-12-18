"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Search, ShieldCheck, X, LogOut } from "lucide-react";
import { Wordmark } from "@/components/Wordmark";
import { AccountMenu } from "@/components/desktop/DesktopShell";
import { AdminSearch } from "@/components/admin/AdminSearch";
import { ADMIN_NAV, ADMIN_RETURN_KEY, type AdminCountKey, type AdminNavItem } from "@/components/admin/nav";

// The admin shell (v2.1 redesign, session 41). A 236px left sidebar grouped
// Dashboard · Activity / Content / Outreach and safety, with counts and ⌘K
// search, beside a sticky gold "Admin mode" bar whose Exit admin goes back to
// the app page you came from. Gold marks admin everywhere (the bar, the
// selected item) so it never reads as the normal app. Below md the sidebar is
// a drawer opened from the bar. It uses the app's light and dark tokens.

export type AdminCounts = Partial<Record<AdminCountKey, number>>;

const css = `
  .pq-admin { --admin-gold: #D89A3A; --admin-gold-ink: #8A5D1B; }
  .dark .pq-admin { --admin-gold: #D9A63E; --admin-gold-ink: #E0B454; }
  .pq-admin-link:not([data-on]):hover, .pq-admin .pq-account-row:hover, .pq-admin .pq-account-row[data-state="open"] {
    background: color-mix(in srgb, var(--ink) 5%, transparent) !important;
  }
  .pq-admin-tile { transition: border-color 120ms, transform 120ms; }
  .pq-admin-tile:hover { border-color: color-mix(in srgb, var(--ink) 24%, transparent) !important; }
  .pq-admin-row:hover { background: color-mix(in srgb, var(--ink) 3.5%, transparent); }
  .pq-admin-post-actions { opacity: 0; transition: opacity .15s; }
  .pq-admin-post:hover .pq-admin-post-actions, .pq-admin-post:focus-within .pq-admin-post-actions { opacity: 1; }
  @media (hover: none) { .pq-admin-post-actions { opacity: 1; } }
  .pq-admin-person:hover { text-decoration: underline !important; }
  .pq-admin-exit:hover { background: color-mix(in srgb, var(--admin-gold) 22%, transparent) !important; }
`;

function isOn(item: AdminNavItem, pathname: string) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");
}

function NavItem({ item, count, onNavigate }: { item: AdminNavItem; count?: number; onNavigate?: () => void }) {
  const pathname = usePathname();
  const on = isOn(item, pathname);
  const Icon = item.icon;
  const alert = item.count === "reports" && (count ?? 0) > 0;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={on ? "page" : undefined}
      className="pq-admin-link"
      data-on={on || undefined}
      style={{
        display: "flex", alignItems: "center", gap: 11,
        margin: "1px 10px", padding: "7px 10px", borderRadius: 10,
        background: on ? "color-mix(in srgb, var(--admin-gold) 17%, transparent)" : "transparent",
        color: on ? "var(--admin-gold-ink)" : "var(--ink-soft)",
        fontWeight: on ? 700 : 500, fontSize: 14, textDecoration: "none",
      }}
    >
      <Icon style={{ width: 17, height: 17, flexShrink: 0 }} strokeWidth={on ? 2.2 : 1.8} />
      <span style={{ flex: 1 }}>{item.label}</span>
      {count != null && (count > 0 || item.count !== "reports") && (
        alert ? (
          <span style={{
            fontSize: 12, fontWeight: 700, color: "#FFFBF1", background: "var(--destructive)",
            borderRadius: 999, padding: "1px 7px", fontVariantNumeric: "tabular-nums",
          }}>{count}</span>
        ) : (
          <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-mute)", fontVariantNumeric: "tabular-nums" }}>
            {count!.toLocaleString()}
          </span>
        )
      )}
    </Link>
  );
}

function SidebarBody({ counts, onSearch, onNavigate }: { counts: AdminCounts; onSearch: () => void; onNavigate?: () => void }) {
  const router = useRouter();
  return (
    <>
      <div style={{ padding: "0 14px 12px" }}>
        <button
          onClick={() => { onNavigate?.(); onSearch(); }}
          style={{
            width: "100%", background: "var(--surface)", border: "0.5px solid var(--hairline)",
            borderRadius: 10, padding: "8px 10px", cursor: "pointer",
            display: "flex", alignItems: "center", gap: 8, fontFamily: "inherit",
          }}
        >
          <Search style={{ width: 15, height: 15, color: "var(--ink-mute)", flexShrink: 0 }} strokeWidth={2.1} />
          <span style={{ flex: 1, textAlign: "left", fontSize: 14, color: "var(--ink-mute)" }}>Search</span>
          <kbd style={{ fontFamily: "inherit", fontSize: 11.5, color: "var(--ink-mute)", padding: "1px 6px", background: "var(--surface-alt)", borderRadius: 5, fontWeight: 600 }}>⌘K</kbd>
        </button>
      </div>

      <nav style={{ flex: 1 }}>
        {ADMIN_NAV.map((group, gi) => (
          <div key={gi}>
            {group.heading && (
              <div style={{ padding: "16px 20px 5px", fontSize: 13, fontWeight: 600, color: "var(--ink-mute)" }}>{group.heading}</div>
            )}
            {group.items.map(item => (
              <NavItem key={item.href} item={item} count={item.count ? counts[item.count] : undefined} onNavigate={onNavigate} />
            ))}
          </div>
        ))}
      </nav>

      <div style={{ marginTop: 16, padding: "8px 10px 0", borderTop: "0.5px solid var(--hairline)" }}>
        <AccountMenu onEditAccount={() => { onNavigate?.(); router.push("/settings?s=profile"); }} />
      </div>
    </>
  );
}

function SidebarHeader() {
  return (
    <Link href="/admin" style={{ display: "flex", alignItems: "baseline", gap: 8, textDecoration: "none" }} aria-label="Admin dashboard">
      <Wordmark />
      <span style={{ fontSize: 13.5, fontWeight: 700, color: "var(--admin-gold-ink)" }}>Admin</span>
    </Link>
  );
}

/** The sticky gold bar across the top of every admin page. */
function AdminModeBar({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const router = useRouter();
  const exit = () => {
    let to = "/parks";
    try {
      const saved = sessionStorage.getItem(ADMIN_RETURN_KEY);
      if (saved && saved.startsWith("/") && !saved.startsWith("//") && !saved.startsWith("/admin")) to = saved;
      sessionStorage.removeItem(ADMIN_RETURN_KEY);
    } catch { /* storage blocked */ }
    router.push(to);
  };
  return (
    <div
      style={{
        position: "sticky", top: 0, zIndex: 30, height: 46,
        display: "flex", alignItems: "center", gap: 10, padding: "0 12px 0 16px",
        background: "color-mix(in srgb, var(--admin-gold) 14%, var(--bg))",
        borderBottom: "0.5px solid color-mix(in srgb, var(--admin-gold) 45%, transparent)",
      }}
    >
      <button
        onClick={onMenu}
        aria-label="Admin menu"
        className="flex md:hidden"
        style={{ background: "transparent", border: "none", cursor: "pointer", padding: 6, marginLeft: -6, borderRadius: 8, color: "var(--ink)" }}
      >
        <Menu style={{ width: 20, height: 20 }} strokeWidth={2} />
      </button>
      <ShieldCheck style={{ width: 17, height: 17, color: "var(--admin-gold-ink)", flexShrink: 0 }} strokeWidth={2.2} />
      <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap" }}>Admin mode</span>
      <span className="hidden sm:inline" style={{ fontSize: 13.5, color: "var(--ink-mute)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
        You can see and change everyone’s data
      </span>
      <span style={{ flex: 1 }} />
      <button
        onClick={onSearch}
        aria-label="Search"
        className="flex md:hidden"
        style={{ background: "transparent", border: "none", cursor: "pointer", padding: 6, borderRadius: 8, color: "var(--ink-soft)" }}
      >
        <Search style={{ width: 18, height: 18 }} strokeWidth={2} />
      </button>
      <button
        onClick={exit}
        className="pq-admin-exit"
        style={{
          display: "flex", alignItems: "center", gap: 6, flexShrink: 0,
          background: "transparent", border: "1px solid color-mix(in srgb, var(--admin-gold) 60%, transparent)",
          color: "var(--admin-gold-ink)", fontFamily: "inherit", fontSize: 13.5, fontWeight: 700,
          padding: "5px 12px", borderRadius: 999, cursor: "pointer",
        }}
      >
        <LogOut style={{ width: 14, height: 14 }} strokeWidth={2.3} />
        Exit admin
      </button>
    </div>
  );
}

export function AdminShell({ counts, children }: { counts: AdminCounts; children: React.ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(s => !s);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Lock the page behind the drawer while it's open (links close it).
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [drawerOpen]);

  return (
    <div className="pq-admin" style={{ display: "flex", minHeight: "100dvh", background: "var(--bg)" }}>
      <style>{css}</style>
      <AdminSearch open={searchOpen} onOpenChange={setSearchOpen} />

      {/* Desktop sidebar */}
      <aside
        className="hidden md:flex"
        style={{
          width: 236, flexShrink: 0, flexDirection: "column",
          position: "sticky", top: 0, height: "100dvh", overflowY: "auto",
          borderRight: "0.5px solid var(--hairline)",
          background: "color-mix(in srgb, var(--surface-alt) 55%, var(--bg))",
          padding: "14px 0 10px",
        }}
      >
        <div style={{ height: 50, display: "flex", alignItems: "center", padding: "0 20px", marginBottom: 4 }}>
          <SidebarHeader />
        </div>
        <SidebarBody counts={counts} onSearch={() => setSearchOpen(true)} />
      </aside>

      {/* Mobile drawer */}
      <div
        className="md:hidden"
        onClick={() => setDrawerOpen(false)}
        style={{
          position: "fixed", inset: 0, zIndex: 40, background: "rgba(0,0,0,0.45)",
          opacity: drawerOpen ? 1 : 0, pointerEvents: drawerOpen ? "auto" : "none", transition: "opacity 250ms ease",
        }}
      />
      <div
        className="flex md:hidden"
        aria-hidden={!drawerOpen}
        style={{
          position: "fixed", top: 0, left: 0, bottom: 0, zIndex: 50, width: 280,
          flexDirection: "column", overflowY: "auto",
          background: "var(--bg)", borderRight: "0.5px solid var(--hairline)",
          transform: drawerOpen ? "translateX(0)" : "translateX(-100%)",
          transition: "transform 280ms cubic-bezier(0.4, 0, 0.2, 1)",
          boxShadow: drawerOpen ? "4px 0 32px rgba(0,0,0,0.18)" : "none",
          padding: "14px 0 12px",
          visibility: drawerOpen ? "visible" : "hidden",
        }}
      >
        <div style={{ padding: "6px 14px 12px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <SidebarHeader />
          <button
            onClick={() => setDrawerOpen(false)}
            aria-label="Close menu"
            style={{ background: "transparent", border: "none", cursor: "pointer", padding: 6, borderRadius: 8, color: "var(--ink-mute)", display: "flex" }}
          >
            <X style={{ width: 18, height: 18 }} strokeWidth={2} />
          </button>
        </div>
        <SidebarBody counts={counts} onSearch={() => setSearchOpen(true)} onNavigate={() => setDrawerOpen(false)} />
      </div>

      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <AdminModeBar onMenu={() => setDrawerOpen(true)} onSearch={() => setSearchOpen(true)} />
        <main style={{ width: "100%", maxWidth: 1240, margin: "0 auto", padding: "26px clamp(16px, 3vw, 32px) 72px" }}>
          {children}
        </main>
      </div>
    </div>
  );
}

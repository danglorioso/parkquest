"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { Menu, Search, X } from "lucide-react";
import Logo from "@/components/Logo";
import SignInModal from "@/components/SignInModal";
import SignUpModal from "@/components/SignUpModal";
import { APP_STORE_URL } from "@/components/AppStoreBadge";
import { SearchPalette } from "@/components/SearchPalette";
import { onOpenAuth } from "@/lib/authModal.client";

// Top bar for the signed-out pages (v2.1 redesign, session 39): the logo, the
// ⌘K search (the same palette as the signed-in sidebar, parks only), Parks ·
// Map · Get the app · Contact, a Sign in pill and an orange "Create free
// account". Signed-in visitors get DesktopShell instead.

export const PUBLIC_NAV_HEIGHT = 60;

interface PublicLink {
  id: string;
  label: string;
  href: string;
  /** Behind middleware auth — see publicHref. */
  gated?: boolean;
}

export const PUBLIC_NAV_LINKS: PublicLink[] = [
  { id: "parks",   label: "Parks",       href: "/parks" },
  // Public since the read-only map view (app/map/PublicMapView.tsx)
  { id: "map",     label: "Map",         href: "/map" },
  { id: "app",     label: "Get the app", href: APP_STORE_URL },
  { id: "support", label: "Contact",     href: "/support" },
];

/**
 * Middleware bounces signed-out requests for gated routes to the landing page
 * and drops the destination. Routing through /sign-in keeps it, so the visitor
 * lands where they meant to go once they're in.
 */
export function publicHref(link: { href: string; gated?: boolean }, isSignedIn: boolean | undefined): string {
  return link.gated && !isSignedIn ? `/sign-in?redirect=${encodeURIComponent(link.href)}` : link.href;
}

export function PublicNav({ active, redirectTo }: {
  /** id from PUBLIC_NAV_LINKS to mark as the current section. */
  active?: string;
  /** Where "Sign in" should return to — usually the current path. */
  redirectTo?: string;
}) {
  const { isLoaded, isSignedIn } = useUser();
  const [menuOpen, setMenuOpen] = useState(false);
  // Sign-in/up open in place as modals (the /sign-in route only bounces to the home page).
  const [authModal, setAuthModal] = useState<null | "signin" | "signup">(null);
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => onOpenAuth(setAuthModal), []);
  // ⌘K opens the same palette as the signed-in sidebar (it shows parks only signed out).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen(o => !o); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const signInHref = redirectTo ? `/sign-in?redirect=${encodeURIComponent(redirectTo)}` : "/sign-in";

  const outline: React.CSSProperties = {
    background: "var(--surface)", border: "0.5px solid var(--hairline)",
    borderRadius: 18, padding: "8px 16px", fontSize: 14, fontWeight: 700,
    color: "var(--ink)", textDecoration: "none", whiteSpace: "nowrap", textAlign: "center", cursor: "pointer", fontFamily: "inherit",
  };
  const filled: React.CSSProperties = {
    background: "var(--accent)", border: "none",
    borderRadius: 18, padding: "8px 16px", fontSize: 14, fontWeight: 700,
    color: "#FFFBF1", textDecoration: "none", whiteSpace: "nowrap", textAlign: "center", cursor: "pointer", fontFamily: "inherit",
  };
  // Held back until Clerk resolves so a signed-in visitor never sees "Sign in" flash
  const actions = !isLoaded ? null : isSignedIn ? (
    <Link href="/parks" style={{ ...filled, background: "var(--primary)" }}>Open ParkQuest</Link>
  ) : (
    <>
      <Link href={signInHref} onClick={(e) => { e.preventDefault(); setAuthModal("signin"); }} style={outline}>Sign in</Link>
      <Link href="/sign-up" onClick={(e) => { e.preventDefault(); setAuthModal("signup"); }} style={filled}>Create free account</Link>
    </>
  );
  return (
    <>
    <SearchPalette open={searchOpen} onOpenChange={setSearchOpen} />
    <SignInModal
      open={authModal === "signin"}
      onOpenChange={(open) => { if (!open) setAuthModal(null); }}
      switchToSignUp={() => setAuthModal("signup")}
    />
    <SignUpModal
      open={authModal === "signup"}
      onOpenChange={(open) => { if (!open) setAuthModal(null); }}
      switchToSignIn={() => setAuthModal("signin")}
    />
    <header style={{
      position: "sticky", top: 0, zIndex: 100,
      background: "color-mix(in srgb, var(--bg) 92%, transparent)",
      backdropFilter: "blur(20px) saturate(160%)",
      WebkitBackdropFilter: "blur(20px) saturate(160%)",
      borderBottom: "0.5px solid var(--hairline)",
    }}>
      <style>{`
        .pq-pubnav-search { flex: 0 1 300px; }
        .pq-pubnav-tabs { display: flex; align-items: center; gap: 2px; margin-left: auto; }
        .pq-pubnav-actions { display: flex; align-items: center; gap: 8px; }
        .pq-pubnav-menu-btn { display: none; }
        .pq-pubnav-tab {
          padding: 8px 11px; border-radius: 8px; text-decoration: none;
          font-size: 14px; font-weight: 600; color: var(--ink-soft); white-space: nowrap;
          transition: background 120ms, color 120ms;
        }
        .pq-pubnav-tab:hover { background: color-mix(in srgb, var(--primary) 8%, transparent); color: var(--ink); }
        .pq-pubnav-tab[aria-current="page"] { color: var(--primary); font-weight: 700; }
        .pq-pubnav-row:hover { background: color-mix(in srgb, var(--primary) 6%, transparent) !important; }
        .pq-pubnav-group { padding: 8px 14px 4px; font-size: 11.5px; font-weight: 600; color: var(--ink-mute); }
        @media (max-width: 940px) {
          .pq-pubnav-search { flex: 1 1 auto; }
          .pq-pubnav-tabs, .pq-pubnav-actions { display: none; }
          .pq-pubnav-menu-btn { display: flex; }
        }
      `}</style>

      <div style={{ height: PUBLIC_NAV_HEIGHT, padding: "0 24px", display: "flex", alignItems: "center", gap: 18 }}>
        <Logo />
        <button type="button" className="pq-pubnav-search" onClick={() => setSearchOpen(true)} style={{
          display: "flex", alignItems: "center", gap: 8, height: 36, padding: "0 12px", borderRadius: 18, cursor: "pointer", minWidth: 0,
          background: "var(--surface)", border: "0.5px solid var(--hairline)", color: "var(--ink-mute)", fontFamily: "inherit", fontSize: 14, textAlign: "left",
        }}>
          <Search size={15} strokeWidth={2} />
          {/* One line, cut short with an ellipsis if the header is narrow. */}
          <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Search parks</span>
          <kbd className="pq-kbd-hint" style={{ fontFamily: "inherit", fontSize: 11.5, fontWeight: 600, padding: "1px 6px", borderRadius: 5, background: "var(--surface-alt)", flexShrink: 0 }}>⌘K</kbd>
        </button>

        <nav className="pq-pubnav-tabs" aria-label="Main">
          {PUBLIC_NAV_LINKS.map((link) => (
            <Link
              key={link.id}
              href={publicHref(link, isSignedIn)}
              className="pq-pubnav-tab"
              aria-current={active === link.id ? "page" : undefined}
              {...(link.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="pq-pubnav-actions">{actions}</div>

        <button
          className="pq-pubnav-menu-btn"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          style={{
            background: "transparent", border: 0, cursor: "pointer", flexShrink: 0,
            padding: 6, borderRadius: 8, color: "var(--ink)", alignItems: "center",
          }}
        >
          {menuOpen ? <X style={{ width: 22, height: 22 }} strokeWidth={2} /> : <Menu style={{ width: 22, height: 22 }} strokeWidth={2} />}
        </button>
      </div>

      {menuOpen && (
        <div style={{
          position: "absolute", top: "100%", left: 0, right: 0,
          background: "var(--bg)", borderBottom: "0.5px solid var(--hairline)",
          boxShadow: "0 16px 32px rgba(0,0,0,0.12)", padding: "6px 16px 16px",
        }}>
          <nav aria-label="Main" style={{ display: "flex", flexDirection: "column" }}>
            {PUBLIC_NAV_LINKS.map((link) => (
              <Link
                key={link.id}
                href={publicHref(link, isSignedIn)}
                onClick={() => setMenuOpen(false)}
                className="pq-pubnav-tab"
                aria-current={active === link.id ? "page" : undefined}
                style={{ padding: "12px 8px", fontSize: 15 }}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>{actions}</div>
        </div>
      )}
    </header>
    </>
  );
}

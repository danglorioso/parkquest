"use client";

import { HOME_APP_LINK } from "@/components/AppStoreBadge";
import { AuthFlow, OneLastThing, type AuthStep } from "@/components/auth/AuthFlow";
import { onOpenAuth } from "@/lib/authModal.client";
import { LandingFooter, LandingSections } from "@/components/landing/LandingSections";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSignIn } from "@clerk/nextjs";
import { Map, Leaf, ArrowRight } from "lucide-react";
import { DuskScene } from "@/components/landing/DuskScene";

// ── Helpers ──────────────────────────────────────────────────────────────────

const ANIMATIONS = `
  @keyframes pqScrollHint     { 0%,100% { transform: translateX(-50%) translateY(0); opacity: 0.7 } 50% { transform: translateX(-50%) translateY(6px); opacity: 1 } }
  /* Meteors (v2.1 redesign): each flies at a constant speed (linear, one move
     from 0% to 10% of its cycle), its streak grows in behind the head, and it
     fades to nothing while still moving. The rest of the cycle is the wait. */
  @keyframes pqMeteorFly {
    0%   { transform: translateX(0); opacity: 0; }
    1.2% { opacity: 1; }
    6%   { opacity: 1; }
    10%  { transform: translateX(var(--travel)); opacity: 0; }
    100% { transform: translateX(var(--travel)); opacity: 0; }
  }
  @keyframes pqMeteorTail {
    0%   { transform: scaleX(0); }
    5%   { transform: scaleX(1); }
    100% { transform: scaleX(1); }
  }
  .pq-left-col::-webkit-scrollbar { display: none }
  .pq-hero-link {
    display: inline-flex; align-items: center; gap: 7px;
    color: #FFFBF1; font-weight: 600; text-decoration: none; line-height: 1;
    padding: 12px 17px; border-radius: 999px;
    border: 1px solid rgba(255,251,241,0.24);
    background: rgba(255,251,241,0.10);
    -webkit-backdrop-filter: blur(10px) saturate(140%);
    backdrop-filter: blur(10px) saturate(140%);
    transition: background 150ms, border-color 150ms;
  }
  .pq-hero-link--compact { padding: 9px 14px }
  .pq-hero-link svg { opacity: 0.8; transition: opacity 150ms }
  .pq-hero-link:hover { background: rgba(255,251,241,0.18); border-color: rgba(255,251,241,0.45) }
  .pq-hero-link:hover svg { opacity: 1 }
  .pq-hero-link:focus-visible { outline: 2px solid #FFFBF1; outline-offset: 2px }
  .pq-screens-row::-webkit-scrollbar { display: none }
  @media (prefers-reduced-motion: reduce) {
    .pq-meteor { display: none !important; }
    .pq-left-col *, .pq-left-col *::before, .pq-left-col *::after {
      animation: none !important;
      transition-duration: 0.01ms !important;
    }
  }
`;

// ── Static data ───────────────────────────────────────────────────────────────

// Six meteors, each its own (design doc, landing page): brightness, head size,
// speed, streak length and direction, shallow and steep, left-to-right and
// right-to-left. angle: degrees clockwise from pointing right (so 0–90 heads
// down and right, 90–180 down and left). cycle: seconds between starts; the
// flight itself is the first tenth of it, so the speed is travel / (cycle/10).
const METEORS: Array<{
  left: number; top: number; angle: number; travel: number; streak: number;
  head: number; brightness: number; cycle: number; delay: number;
}> = [
  { left: 6,  top: 12, angle: 17,  travel: 440, streak: 120, head: 2.5, brightness: 0.9,  cycle: 17, delay: 2 },
  { left: 80, top: 5,  angle: 128, travel: 300, streak: 80,  head: 2,   brightness: 0.7,  cycle: 23, delay: 9 },
  { left: 28, top: 3,  angle: 34,  travel: 380, streak: 160, head: 3,   brightness: 1,    cycle: 29, delay: 15 },
  { left: 90, top: 22, angle: 166, travel: 470, streak: 100, head: 2,   brightness: 0.6,  cycle: 21, delay: 5.5 },
  { left: 54, top: 2,  angle: 60,  travel: 260, streak: 60,  head: 1.5, brightness: 0.55, cycle: 26, delay: 19 },
  { left: 68, top: 10, angle: 146, travel: 390, streak: 175, head: 3.5, brightness: 0.95, cycle: 34, delay: 27 },
];

/** The meteors, for the landing hero and (smaller, fewer) the phone hero. */
function Meteors({ scale = 1, count = METEORS.length }: { scale?: number; count?: number }) {
  return (
    <>
      {METEORS.slice(0, count).map((m, i) => {
        const timing = `${m.cycle}s ${m.delay}s linear infinite backwards`;
        return (
          <div
            key={i}
            className="pq-meteor"
            aria-hidden
            style={{
              position: "absolute", left: `${m.left}%`, top: `${m.top}%`, width: 0, height: 0,
              transform: `rotate(${m.angle}deg)`, transformOrigin: "0 0",
              opacity: m.brightness, pointerEvents: "none",
            }}
          >
            <div
              style={{
                position: "absolute", left: 0, top: 0, opacity: 0,
                animation: `pqMeteorFly ${timing}`,
                "--travel": `${Math.round(m.travel * scale)}px`,
              } as React.CSSProperties}
            >
              {/* The streak, growing out behind the head. */}
              <div
                style={{
                  position: "absolute", right: 0, top: -(m.head * scale) / 4,
                  width: Math.round(m.streak * scale), height: Math.max(1, (m.head * scale) / 2),
                  borderRadius: 2, transformOrigin: "100% 50%",
                  background: "linear-gradient(90deg, rgba(255,251,241,0) 0%, rgba(255,251,241,0.35) 55%, rgba(255,251,241,0.95) 100%)",
                  animation: `pqMeteorTail ${timing}`,
                }}
              />
              {/* The head, with a little glow. */}
              <div
                style={{
                  position: "absolute", left: -(m.head * scale) / 2, top: -(m.head * scale) / 2,
                  width: m.head * scale, height: m.head * scale, borderRadius: "50%",
                  background: "#FFFBF1", boxShadow: `0 0 ${m.head * scale * 3}px rgba(255,251,241,0.85)`,
                }}
              />
            </div>
          </div>
        );
      })}
    </>
  );
}

// Browsing needs no account — the parks list, park pages, and the map all have
// signed-out views (see middleware.ts). Two links, top-right of the hero,
// opposite the wordmark: enough to find them without turning the landing page
// into a site nav.
const BROWSE_LINKS = [
  { label: "Browse parks", href: "/parks", Icon: Leaf },
  { label: "Map", href: "/map", Icon: Map },
];

// Frosted pills (styles: .pq-hero-link in ANIMATIONS) so they read as
// tappable over the hero art. Icons only on desktop — on a phone the two
// labels already fill the space beside the wordmark.
function HeroBrowseLinks({ top, right, fontSize, icons }: { top: number; right: number; fontSize: number; icons: boolean }) {
  return (
    <nav aria-label="Browse" style={{ position: "absolute", top, right, zIndex: 3, display: "flex", gap: 8 }}>
      {BROWSE_LINKS.map(({ label, href, Icon }) => (
        <Link key={href} href={href} className={icons ? "pq-hero-link" : "pq-hero-link pq-hero-link--compact"} style={{ fontSize }}>
          {icons && <Icon size={fontSize} strokeWidth={2.2} aria-hidden />}
          {label}
        </Link>
      ))}
    </nav>
  );
}

// ── Form components ──────────────────────────────────────────────────────────

export function ForgotPasswordForm({ initialEmail = "", onBack, redirectTo = "" }: {
  initialEmail?: string;
  onBack: () => void;
  redirectTo?: string;
}) {
  const { signIn, setActive, isLoaded } = useSignIn();
  const router = useRouter();
  const [step, setStep] = useState<"email" | "verify">("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const errStyle: React.CSSProperties = {
    background: "rgba(197,107,61,0.10)",
    border: "0.5px solid rgba(197,107,61,0.30)",
    borderRadius: 10,
    padding: "10px 14px",
    fontSize: 12.5,
    color: "var(--accent)",
    marginBottom: 12,
  };

  const primaryBtn = (disabled: boolean): React.CSSProperties => ({
    width: "100%",
    background: "var(--primary)",
    color: "#FFFBF1",
    border: "none",
    borderRadius: 12,
    padding: "14px 0",
    fontSize: 14,
    fontWeight: 700,
    cursor: disabled ? "wait" : "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    boxShadow: "0 8px 22px rgba(31,61,46,0.30)",
    opacity: disabled ? 0.7 : 1,
  });

  const secondaryBtn: React.CSSProperties = {
    width: "100%",
    background: "transparent",
    color: "var(--ink-mute)",
    border: "0.5px solid var(--hairline)",
    borderRadius: 12,
    padding: "12px 0",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
    marginTop: 8,
  };

  const handleSendCode = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!isLoaded) return;
    setError(null);
    setBusy(true);
    try {
      await signIn!.create({ strategy: "reset_password_email_code", identifier: email });
      setStep("verify");
    } catch (err: unknown) {
      const clerkErr = err as { errors?: Array<{ longMessage?: string; message?: string }> };
      setError(clerkErr?.errors?.[0]?.longMessage ?? clerkErr?.errors?.[0]?.message ?? "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!isLoaded) return;
    setError(null);
    setBusy(true);
    try {
      const result = await signIn!.attemptFirstFactor({
        strategy: "reset_password_email_code",
        code,
        password,
      });
      if (result.status === "complete") {
        await setActive!({ session: result.createdSessionId });
        router.push(redirectTo && redirectTo.startsWith("/") ? redirectTo : "/feed");
      }
    } catch (err: unknown) {
      const clerkErr = err as { errors?: Array<{ longMessage?: string; message?: string }> };
      setError(clerkErr?.errors?.[0]?.longMessage ?? clerkErr?.errors?.[0]?.message ?? "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  if (step === "email") {
    return (
      <form onSubmit={handleSendCode}>
        <DField label="Email" type="email" value={email} onChange={setEmail} />
        {error && <div style={errStyle}>{error}</div>}
        <button type="submit" disabled={busy || !email} style={primaryBtn(busy || !email)}>
          {busy ? "Sending…" : "Send Reset Code"} {!busy && <ArrowRight style={{ width: 16, height: 16 }} strokeWidth={2.4} />}
        </button>
        <button type="button" onClick={onBack} style={secondaryBtn}>Back to Sign In</button>
      </form>
    );
  }

  return (
    <form onSubmit={handleReset}>
      <div style={{ fontSize: 13, color: "var(--ink-mute)", marginBottom: 16, lineHeight: 1.5 }}>
        We sent a reset code to <span style={{ color: "var(--ink)", fontWeight: 700 }}>{email}</span>. Enter it below along with your new password.
      </div>
      <DField label="Reset Code" type="text" value={code} onChange={setCode} />
      <DField
        label="New Password"
        type={showPw ? "text" : "password"}
        value={password}
        onChange={setPassword}
        trailing={showPw ? "Hide" : "Show"}
        onTrailingClick={() => setShowPw((v) => !v)}
      />
      {error && <div style={errStyle}>{error}</div>}
      <button type="submit" disabled={busy || !code || !password} style={primaryBtn(busy || !code || !password)}>
        {busy ? "Resetting…" : "Reset Password"} {!busy && <ArrowRight style={{ width: 16, height: 16 }} strokeWidth={2.4} />}
      </button>
      <button type="button" onClick={() => { setStep("email"); setCode(""); setError(null); }} style={secondaryBtn}>Back</button>
    </form>
  );
}

function DField({
  label,
  type = "text",
  value,
  onChange,
  trailing,
  onTrailingClick,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  trailing?: string;
  onTrailingClick?: () => void;
}) {
  return (
    <div
      style={{
        background: "var(--surface)",
        border: "0.5px solid var(--hairline)",
        borderRadius: 12,
        padding: "10px 14px",
        marginBottom: 10,
        display: "flex",
        alignItems: "flex-end",
        gap: 10,
      }}
    >
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontSize: 12,
            color: "var(--ink-mute)",
            fontWeight: 600,
          }}
        >
          {label}
        </div>
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{
            border: 0,
            outline: "none",
            background: "transparent",
            fontFamily: "var(--font-sans)",
            fontWeight: 500,
            fontSize: 15,
            color: "var(--ink)",
            width: "100%",
            padding: "2px 0",
            marginTop: 2,
          }}
        />
      </div>
      {trailing && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onTrailingClick}
          style={{
            background: "transparent",
            border: 0,
            fontFamily: "var(--font-sans)",
            fontSize: 12,
            fontWeight: 600,
            color: "var(--ink-mute)",
            cursor: "pointer",
            padding: "4px 2px",
            flexShrink: 0,
          }}
        >
          {trailing}
        </button>
      )}
    </div>
  );
}

function AppleGlyph({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
    </svg>
  );
}

// The design's cream App Store pill (landing spec: "a cream Download on the
// App Store pill"), not Apple's black badge, which the footer has.
function AppStorePill({ compact = false }: { compact?: boolean }) {
  return (
    <a
      href={HOME_APP_LINK}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: compact ? 7 : 9,
        marginTop: compact ? 14 : 28,
        padding: compact ? "9px 15px" : "13px 22px 13px 19px",
        borderRadius: 999,
        background: "#FFFBF1",
        fontSize: compact ? 13.5 : 16,
        fontWeight: 700,
        lineHeight: 1,
        color: "#10201A",
        textDecoration: "none",
        boxShadow: "0 8px 24px rgba(0,0,0,0.28)",
      }}
    >
      <AppleGlyph size={compact ? 14 : 18} />
      Download on the App Store
    </a>
  );
}

/** The logo on the hero: the mountain mark with its gold sun, in cream. */
function HeroWordmark({ size, text }: { size: number; text: number }) {
  return (
    <>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: -3 }}>
        <path d="M3 20L9 9l3 5 3-7 6 13H3z" />
        <circle cx="20" cy="4" r="3.5" fill="#D89A3A" stroke="none" />
      </svg>
      <span style={{ fontWeight: 800, fontSize: text, letterSpacing: -0.4, lineHeight: 1 }}>
        Park<span style={{ fontWeight: 500 }}>Quest</span>
      </span>
    </>
  );
}

function MobileHeroSection() {
  return (
    <div
      className="flex flex-col justify-end md:hidden relative overflow-hidden"
      style={{ height: "40svh", minHeight: 260, background: "#0E1B24" }}
    >
      <DuskScene />
      <Meteors scale={0.65} count={4} />

      <div style={{ position: "absolute", top: 28, left: 24, color: "#FFFBF1", zIndex: 2, display: "inline-flex", alignItems: "center", gap: 6 }}>
        <HeroWordmark size={24} text={20} />
      </div>
      <HeroBrowseLinks top={22} right={14} fontSize={14} icons={false} />

      {/* Tagline anchored to bottom */}
      <div style={{ position: "relative", padding: "0 24px 30px", color: "#FFFBF1", zIndex: 2 }}>
        <div style={{ fontWeight: 800, fontSize: 36, letterSpacing: -1.2, lineHeight: 1 }}>
          Every park.<br />One journal.
        </div>
        <AppStorePill compact />
      </div>
    </div>
  );
}

function HeroSection({ onScroll }: { onScroll: () => void }) {
  return (
    <div
      style={{
        height: "100dvh",
        position: "relative",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        background: "#0E1B24",
      }}
    >
      <DuskScene />
      <Meteors />

      <div
        style={{
          position: "absolute",
          top: 40,
          left: 44,
          color: "#FFFBF1",
          zIndex: 2,
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <HeroWordmark size={27} text={23} />
      </div>
      <HeroBrowseLinks top={34} right={44} fontSize={15} icons />

      {/* Tagline */}
      <div style={{ position: "relative", padding: "0 44px 100px", color: "#FFFBF1", zIndex: 2 }}>
        <h1
          style={{
            margin: 0,
            fontWeight: 800,
            fontSize: "clamp(44px, 5.4vw, 72px)",
            letterSpacing: "-0.035em",
            lineHeight: 1,
          }}
        >
          Every park.<br />One journal.
        </h1>
        <div
          style={{
            fontSize: 17,
            color: "rgba(255,251,241,0.85)",
            maxWidth: 490,
            marginTop: 24,
            lineHeight: 1.6,
          }}
        >
          Log every U.S. national park you&apos;ve visited, plan the next one,
          collect stamps and badges, and bring your friends along.
        </div>
        <AppStorePill />
      </div>

      {/* Animated scroll-down indicator */}
      <button
        onClick={onScroll}
        style={{
          position: "absolute",
          bottom: 24,
          left: "50%",
          transform: "translateX(-50%)",
          background: "transparent",
          border: 0,
          cursor: "pointer",
          color: "#FFFBF1",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 8,
          zIndex: 3,
          animation: "pqScrollHint 2.2s ease-in-out infinite",
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.85 }}>Learn more</div>
        <svg width="28" height="28" viewBox="0 0 28 28">
          <circle cx="14" cy="14" r="13" fill="none" stroke="#FFFBF1" strokeWidth="1" opacity="0.4" />
          <path d="M10 12 L 14 16 L 18 12" stroke="#FFFBF1" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

interface AuthHeroLayoutProps {
  forcedMode?: "username";
}

export function AuthHeroLayout({ forcedMode }: AuthHeroLayoutProps) {
  // ?mode=signin (from /sign-in) and ?redirect= keep working.
  const [redirectTo] = useState<string>(() => {
    const raw = new URLSearchParams(window.location.search).get("redirect") ?? "";
    return raw.startsWith("/") && !raw.startsWith("//") ? raw : "";
  });
  // "Start your passport", further down: there's no header dialog here, so the
  // page scrolls back up to the sign-in column, on Create account.
  const columnRef = useRef<HTMLDivElement>(null);
  const [asked, setAsked] = useState<{ step: AuthStep; n: number } | null>(null);
  useEffect(() => onOpenAuth(kind => {
    setAsked(a => ({ step: kind === "signup" ? "create" : "welcome", n: (a?.n ?? 0) + 1 }));
    columnRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }), []);
  const scrollToAbout = () => {
    document.getElementById("about")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // The landing page (v2.1 redesign, session 40): above the fold, the night
  // scene on the left and the sign-in column on the right; below it, the
  // stat line, the features, "Been to parks before?" and the footer.
  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg)" }}>
      <style>{ANIMATIONS}</style>
      <div className="flex flex-col md:flex-row" style={{ minHeight: "100dvh" }}>
        {/* Mobile-only hero */}
        <MobileHeroSection />
        <div className="hidden md:block" style={{ flex: "1.2", minWidth: 0, background: "#0E1B24" }}>
          <HeroSection onScroll={scrollToAbout} />
        </div>
        <div
          ref={columnRef}
          className="w-full md:w-[460px] md:flex-shrink-0 flex flex-col justify-center px-6 py-10 md:px-[52px]"
          style={{ background: "var(--surface)", borderLeft: "0.5px solid var(--hairline)", borderBottom: "0.5px solid var(--hairline)" }}
        >
          {forcedMode === "username" ? (
            // Apple and Google sign-ups: the same step as email sign-ups after Verify.
            <OneLastThing />
          ) : (
            <AuthFlow key={asked?.n ?? 0} initial={asked?.step} redirectTo={redirectTo || undefined} />
          )}
        </div>
      </div>
      {forcedMode !== "username" && (
        <>
          <LandingSections />
          <LandingFooter />
        </>
      )}
    </div>
  );
}

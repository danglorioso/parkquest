"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSignIn, useSignUp, useUser } from "@clerk/nextjs";
import { Map, Mountain, Pencil, Award, Compass, ArrowRight, Heart, MessageCircle, Share2 } from "lucide-react";
import { AppStoreBadge } from "./AppStoreBadge";
import { useNationalParkCount } from "@/lib/useNationalParkCount";

// ── Helpers ──────────────────────────────────────────────────────────────────

// Seamless tile: each wave's period is the tile width (300) and the 50-unit line
// spacing divides the tile height, so edges match in both directions. Paths
// run a half-period past each side so strokes aren't clipped at the seam.
function topoPattern(color: string, opacity: number): string {
  const lines = [25, 75, 125, 175, 225, 275]
    .map((y) => `<path d='M-150 ${y} Q -75 ${y + 30} 0 ${y} T 150 ${y} T 300 ${y} T 450 ${y}'/>`)
    .join("");
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300' viewBox='0 0 300 300'><g fill='none' stroke='${color}' stroke-opacity='${opacity}' stroke-width='1'>${lines}</g></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

// Deterministic per-park fallback color — mirrors lib/parkColors.ts on mobile,
// used when a park has no NPS image_url on file.
const PARK_GRADIENTS: [string, string, string][] = [
  ["#1F3D2E", "#2F7A4A", "#C56B3D"],
  ["#2D4F66", "#1F3D2E", "#D89A3A"],
  ["#7B3A1F", "#C56B3D", "#1F3D2E"],
  ["#3A2E5C", "#6E97A3", "#D89A3A"],
  ["#2F7A4A", "#1F3D2E", "#2D4F66"],
];
function parkColor(code: string): string {
  const idx = code.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % PARK_GRADIENTS.length;
  return PARK_GRADIENTS[idx][0];
}
function relTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

const ANIMATIONS = `
  @keyframes pqStarTwinkle    { 0%,100% { opacity: var(--o,0.7) } 50% { opacity: calc(var(--o,0.7) * 0.35) } }
  @keyframes pqMountainDriftA { 0%,100% { transform: translateX(0) translateY(0) } 50% { transform: translateX(-1.2%) translateY(0.3%) } }
  @keyframes pqMountainDriftB { 0%,100% { transform: translateX(0) } 50% { transform: translateX(1%) } }
  @keyframes pqMountainDriftC { 0%,100% { transform: translateX(0) } 50% { transform: translateX(-0.5%) } }
  @keyframes pqSunGlow        { 0%,100% { opacity: 0.55; transform: scale(1) } 50% { opacity: 0.85; transform: scale(1.04) } }
  @keyframes pqTopoDrift      { 0% { background-position: 0 0 } 100% { background-position: calc(var(--topo-tile) * 2) var(--topo-tile) } }
  @keyframes pqScrollHint     { 0%,100% { transform: translateX(-50%) translateY(0); opacity: 0.7 } 50% { transform: translateX(-50%) translateY(6px); opacity: 1 } }
  @keyframes pqCloud          { 0% { transform: translateX(-110%) } 100% { transform: translateX(800%) } }
  /* Meteors (v3 redesign): each flies at a constant speed (linear, one move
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
    padding: 8px 13px; border-radius: 10px;
    border: 1px solid rgba(255,251,241,0.32);
    background: rgba(255,251,241,0.08);
    -webkit-backdrop-filter: blur(10px) saturate(140%);
    backdrop-filter: blur(10px) saturate(140%);
    transition: background 150ms, border-color 150ms;
  }
  .pq-hero-link svg { opacity: 0.8; transition: opacity 150ms }
  .pq-hero-link--icon { border-color: transparent }
  .pq-hero-link:hover { background: rgba(255,251,241,0.18); border-color: rgba(255,251,241,0.6) }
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

const STARS: [number, number, number, number][] = [
  [80,80,0.8,0],[160,60,0.7,0.5],[240,120,0.6,1.1],[320,80,0.85,1.8],[440,100,0.75,0.3],
  [520,140,0.6,2.2],[120,180,0.65,1.5],[280,180,0.7,0.8],[380,200,0.55,2.6],[480,180,0.7,1.3],
  [80,220,0.6,0.9],[200,260,0.65,2.1],[60,140,0.55,3.2],[600,90,0.7,1.0],[700,170,0.6,0.4],
];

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

const CLOUDS: Array<{ width: string; top: string; opacity: number; duration: number; delay: number; variant: number }> = [
  { width: "42%", top: "13%", opacity: 0.16, duration: 60,  delay: 0,  variant: 0 },
  { width: "24%", top: "22%", opacity: 0.10, duration: 95,  delay: 15, variant: 1 },
  { width: "54%", top: "7%",  opacity: 0.08, duration: 45,  delay: 30, variant: 2 },
  { width: "32%", top: "18%", opacity: 0.13, duration: 75,  delay: 6,  variant: 0 },
  { width: "16%", top: "29%", opacity: 0.11, duration: 110, delay: 42, variant: 1 },
  { width: "38%", top: "3%",  opacity: 0.07, duration: 68,  delay: 54, variant: 2 },
  { width: "28%", top: "25%", opacity: 0.12, duration: 88,  delay: 22, variant: 0 },
];

// Functions of the live National Park count (useNationalParkCount) — never
// hardcode it; a redesignation shouldn't need a deploy to fix the copy.
const features = (n: number) => [
  { icon: Map,     title: "Every visit, mapped",  desc: `Tap a park, mark it visited. Watch your passport fill in with stamps across all ${n} U.S. national parks.` },
  { icon: Pencil,  title: "Journal as you go",    desc: "Notes, photos, companions, ratings — plus GPX hike import for real distance, elevation, and route stats." },
  { icon: Award,   title: "Earn the patches",     desc: `32 badges across five tiers, from your First Steps to the Century Club to a legendary Park Legend crown for all ${n}.` },
  { icon: Compass, title: "Share the journey",    desc: "A real social feed — like, comment, add friends, and post your latest badge or trip for the community to see." },
];

const screens = (n: number) => [
  { title: "Explore the parks",  subtitle: `All ${n}, filterable by region, status, and activities`, image: "/screens/pq_web_allparks.jpg" },
  { title: "The Map",            subtitle: "Every park at a glance — visited, bucket list, or still to go", image: "/screens/pq_web_map.jpg" },
  { title: "Park profiles",      subtitle: "Activities, entrance fees, and your own visit history", image: "/screens/pq_web_map_popoversheet.jpg" },
  { title: "The Passport",       subtitle: "An official-feeling record of every stamp you've earned", image: "/screens/pq_web_passport.jpg" },
];

// Browsing needs no account — the parks list, park pages, and the map all have
// signed-out views (see middleware.ts). Two links, top-right of the hero,
// opposite the wordmark: enough to find them without turning the landing page
// into a site nav.
const BROWSE_LINKS = [
  { label: "Browse parks", href: "/parks", Icon: Mountain },
  { label: "Map", href: "/map", Icon: Map },
];

// Frosted buttons (styles: .pq-hero-link in ANIMATIONS) so they read as
// tappable over the hero art. Icons only on desktop — on a phone the two
// labels already fill the space beside the wordmark. With an icon the outline
// only appears on hover; without one it stays, since it's the only cue.
function HeroBrowseLinks({ top, right, fontSize, icons }: { top: number; right: number; fontSize: number; icons: boolean }) {
  return (
    <nav aria-label="Browse" style={{ position: "absolute", top, right, zIndex: 3, display: "flex", gap: 8 }}>
      {BROWSE_LINKS.map(({ label, href, Icon }) => (
        <Link key={href} href={href} className={icons ? "pq-hero-link pq-hero-link--icon" : "pq-hero-link"} style={{ fontSize }}>
          {icons && <Icon size={fontSize} strokeWidth={2.2} aria-hidden />}
          {label}
        </Link>
      ))}
    </nav>
  );
}

// ── Form components ──────────────────────────────────────────────────────────

function UsernameStep({ showNameFields }: { showNameFields: boolean }) {
  const router = useRouter();
  const { user, isLoaded: userLoaded } = useUser();
  const { signUp, setActive: signUpSetActive, isLoaded: signUpLoaded } = useSignUp();
  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isLoaded = userLoaded && signUpLoaded;
  const isSso = !showNameFields;

  const handleChange = (v: string) =>
    setUsername(v.toLowerCase().replace(/[^a-z0-9_]/g, ""));

  // GET /api/profile also creates the user_profiles row on first call — if it
  // fails silently (session-propagation race, transient DB error), the user
  // ends up fully signed in with no profile row and can still use the app.
  const ensureProfileCreated = async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch("/api/profile");
      if (res.ok) return;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 600));
    }
    throw new Error("Could not finish setting up your profile. Please try again.");
  };

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!isLoaded || username.length < 3) return;
    setError(null);
    setBusy(true);
    try {
      if (signUp?.status === "missing_requirements") {
        // SSO or email+password with required fields: complete sign-up with username
        const updates: { username: string; firstName?: string; lastName?: string } = { username };
        if (showNameFields && firstName.trim()) updates.firstName = firstName.trim();
        if (showNameFields && lastName.trim()) updates.lastName = lastName.trim();
        const result = await signUp.update(updates);
        if (result.status === "complete" && result.createdSessionId) {
          await signUpSetActive!({ session: result.createdSessionId });
          await ensureProfileCreated();
          localStorage.setItem("pq_returning", "1");
          router.push("/feed");
        } else {
          setError("Sign-up could not be completed. Please try again.");
        }
      } else if (user) {
        // Already authenticated (email+password, name not required): update username + optional name
        const updates: { username: string; firstName?: string; lastName?: string } = { username };
        if (firstName.trim()) updates.firstName = firstName.trim();
        if (lastName.trim()) updates.lastName = lastName.trim();
        await user.update(updates);
        await ensureProfileCreated();
        localStorage.setItem("pq_returning", "1");
        router.push("/feed");
      } else {
        router.replace("/");
      }
    } catch (err: unknown) {
      const clerkErr = err as { errors?: Array<{ longMessage?: string; message?: string }> };
      setError(
        clerkErr?.errors?.[0]?.longMessage ??
        clerkErr?.errors?.[0]?.message ??
        (err instanceof Error ? err.message : "Username taken or invalid. Try another.")
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {!isSso && (
        <>
          <div style={{ display: "flex", gap: 10 }}>
            <div style={{ flex: 1 }}>
              <DField label="First name (optional)" value={firstName} onChange={setFirstName} />
            </div>
            <div style={{ flex: 1 }}>
              <DField label="Last name (optional)" value={lastName} onChange={setLastName} />
            </div>
          </div>
        </>
      )}
      <DField label="Username" value={username} onChange={handleChange} />
      <div
        style={{
          fontSize: 12,
          color: "var(--ink-mute)",
          marginBottom: 14,
          marginTop: -4,
        }}
      >
        Lowercase letters, numbers, and underscores only · 3 chars min
      </div>

      {error && (
        <div
          style={{
            background: "rgba(197,107,61,0.10)",
            border: "0.5px solid rgba(197,107,61,0.30)",
            borderRadius: 10,
            padding: "10px 14px",
            fontSize: 12.5,
            color: "var(--accent)",
            marginBottom: 12,
          }}
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={busy || username.length < 3}
        style={{
          width: "100%",
          background: "var(--primary)",
          color: "#FFFBF1",
          border: "none",
          borderRadius: 12,
          padding: "14px 0",
          fontSize: 14,
          fontWeight: 700,
          cursor: busy || username.length < 3 ? "not-allowed" : "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          boxShadow: "0 8px 22px rgba(31,61,46,0.30)",
          opacity: busy || username.length < 3 ? 0.6 : 1,
        }}
      >
        Enter ParkQuest
        <ArrowRight style={{ width: 16, height: 16 }} strokeWidth={2.4} />
      </button>
    </form>
  );
}

function ForgotPasswordForm({ initialEmail = "", onBack, redirectTo = "" }: {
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

function AppStorePill({ compact = false }: { compact?: boolean }) {
  return (
    <a
      href="https://apps.apple.com/us/app/parkquest-national-park-log/id6778208311"
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        marginTop: compact ? 12 : 18,
        padding: compact ? "5px 10px" : "7px 13px",
        borderRadius: 999,
        background: "rgba(255,251,241,0.14)",
        border: "0.5px solid rgba(255,251,241,0.30)",
        fontSize: compact ? 12 : 13.5,
        fontWeight: 600,
        color: "#FFFBF1",
        textDecoration: "none",
      }}
    >
      <AppleGlyph size={compact ? 11 : 13} />
      Available now on iOS
    </a>
  );
}

function GoogleGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 256 262" fill="none">
      <path d="M255.878 133.451c0-10.734-.871-18.567-2.756-26.69H130.55v48.448h71.947c-1.45 12.04-9.283 30.172-26.69 42.356l-.244 1.622 38.755 30.023 2.685.268c24.659-22.774 38.875-56.282 38.875-96.027" fill="#4285F4" />
      <path d="M130.55 261.1c35.248 0 64.839-11.605 86.453-31.622l-41.196-31.913c-11.024 7.688-25.82 13.055-45.257 13.055-34.523 0-63.824-22.773-74.269-54.25l-1.531.13-40.298 31.187-.527 1.465C35.393 231.798 79.49 261.1 130.55 261.1" fill="#34A853" />
      <path d="M56.281 156.37c-2.756-8.123-4.351-16.827-4.351-25.82 0-8.994 1.595-17.697 4.206-25.82l-.073-1.73L15.26 71.312l-1.335.635C5.077 89.644 0 109.517 0 130.55s5.077 40.905 13.925 58.602l42.356-32.782" fill="#FBBC05" />
      <path d="M130.55 50.479c24.514 0 41.05 10.589 50.479 19.438l36.844-35.974C195.245 12.91 165.798 0 130.55 0 79.49 0 35.393 29.301 13.925 71.947l42.211 32.783c10.59-31.477 39.891-54.251 74.414-54.251" fill="#EB4335" />
    </svg>
  );
}

function AuthForm({
  mode,
  onSignUpComplete,
  onSwitchToSignIn,
  onForgotPassword,
  initialSignInEmail = "",
  signInMessage = null,
  redirectTo = "",
}: {
  mode: "signin" | "signup";
  onSignUpComplete: () => void;
  onSwitchToSignIn?: (email: string) => void;
  onForgotPassword?: (email: string) => void;
  initialSignInEmail?: string;
  signInMessage?: string | null;
  redirectTo?: string;
}) {
  const router = useRouter();
  const { signIn, setActive: setSIActive, isLoaded: siLoaded } = useSignIn();
  const { signUp, setActive: setSUActive, isLoaded: suLoaded } = useSignUp();

  // Sign-in state
  const [siStep, setSiStep] = useState<"credentials" | "trust_challenge">("credentials");
  const [siEmail, setSiEmail] = useState(initialSignInEmail);
  const [siPassword, setSiPassword] = useState("");
  const [siShowPw, setSiShowPw] = useState(false);
  const [siCode, setSiCode] = useState("");

  // Sign-up multi-step state
  const [suStep, setSuStep] = useState<"email" | "password" | "verify">("email");
  const [suEmail, setSuEmail] = useState("");
  const [suPassword, setSuPassword] = useState("");
  const [suShowPw, setSuShowPw] = useState(false);
  const [suCode, setSuCode] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "apple" | null>(null);

  const socialBtnStyle: React.CSSProperties = {
    flex: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    background: "var(--surface)",
    border: "0.5px solid var(--hairline)",
    borderRadius: 12,
    padding: "14px 0",
    fontWeight: 600,
    fontSize: 13,
    color: "var(--ink)",
    cursor: "pointer",
  };

  const dividerStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  };

  const errorBoxStyle: React.CSSProperties = {
    background: "rgba(197,107,61,0.10)",
    border: "0.5px solid rgba(197,107,61,0.30)",
    borderRadius: 10,
    padding: "10px 14px",
    fontSize: 12.5,
    color: "var(--accent)",
    marginBottom: 12,
  };

  const primaryBtnStyle = (disabled: boolean): React.CSSProperties => ({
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

  const secondaryBtnStyle: React.CSSProperties = {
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

  const handleOAuth = async (strategy: "oauth_apple" | "oauth_google") => {
    const loader = mode === "signin" ? siLoaded : suLoaded;
    if (!loader) return;
    setOauthLoading(strategy === "oauth_google" ? "google" : "apple");
    try {
      if (mode === "signin") {
        if (redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")) {
          sessionStorage.setItem("pq_auth_redirect", redirectTo);
        }
        await signIn!.authenticateWithRedirect({
          strategy,
          redirectUrl: "/sso-callback",
          redirectUrlComplete: "/feed",
        });
      } else {
        await signUp!.authenticateWithRedirect({
          strategy,
          redirectUrl: "/sso-callback",
          redirectUrlComplete: "/onboarding/username",
        });
      }
    } catch {
      setOauthLoading(null);
      setError("OAuth sign-in failed. Please try again.");
    }
  };

  // ── Sign-in submit ────────────────────────────────────────────────────────────
  const handleSignIn = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!siLoaded) return;
    setError(null);
    setBusy(true);
    try {
      const result = await signIn!.create({ identifier: siEmail, password: siPassword });
      if (result.status === "complete") {
        await setSIActive!({ session: result.createdSessionId });
        localStorage.setItem("pq_returning", "1");
        router.push(redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//") ? redirectTo : "/feed");
      } else if ((result.status as string) === "needs_client_trust") {
        const emailFactor = result.supportedFirstFactors?.find(
          (f) => f.strategy === "email_code"
        );
        if (emailFactor && "emailAddressId" in emailFactor) {
          await signIn!.prepareFirstFactor({
            strategy: "email_code",
            emailAddressId: emailFactor.emailAddressId,
          });
        }
        setSiStep("trust_challenge");
      } else {
        setError("Sign-in could not be completed. Please try again.");
      }
    } catch (err: unknown) {
      const clerkErr = err as { errors?: Array<{ longMessage?: string; message?: string }> };
      setError(clerkErr?.errors?.[0]?.longMessage ?? clerkErr?.errors?.[0]?.message ?? "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  // ── Sign-in: trust challenge verify ──────────────────────────────────────────
  const handleTrustVerify = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!siLoaded) return;
    setError(null);
    setBusy(true);
    try {
      const result = await signIn!.attemptFirstFactor({ strategy: "email_code", code: siCode });
      if (result.status === "complete") {
        await setSIActive!({ session: result.createdSessionId });
        localStorage.setItem("pq_returning", "1");
        router.push(redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//") ? redirectTo : "/feed");
      }
    } catch (err: unknown) {
      const clerkErr = err as { errors?: Array<{ longMessage?: string; message?: string }> };
      setError(clerkErr?.errors?.[0]?.longMessage ?? clerkErr?.errors?.[0]?.message ?? "Incorrect code.");
    } finally {
      setBusy(false);
    }
  };

  // ── Sign-up: step 1 → step 2 (no API call — CAPTCHA not in DOM yet) ──────────
  const handleEmailContinue = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!suEmail) return;
    setError(null);
    setSuStep("password");
  };

  // ── Sign-up: step 2 → step 3 (clerk-captcha IS in DOM here) ─────────────────
  const handleCreateAccount = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!suLoaded) return;
    setError(null);
    setBusy(true);
    try {
      await signUp!.create({ emailAddress: suEmail, password: suPassword });
      await signUp!.prepareEmailAddressVerification({ strategy: "email_code" });
      setSuStep("verify");
    } catch (err: unknown) {
      const clerkErr = err as { errors?: Array<{ code?: string; longMessage?: string; message?: string }> };
      const firstErr = clerkErr?.errors?.[0];
      if (firstErr?.code === "form_identifier_exists") {
        onSwitchToSignIn?.(suEmail);
      } else {
        setError(firstErr?.longMessage ?? firstErr?.message ?? "Something went wrong.");
      }
    } finally {
      setBusy(false);
    }
  };

  // ── Sign-up: step 3 — verify email ───────────────────────────────────────────
  const handleVerify = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!suLoaded) return;
    setError(null);
    setBusy(true);
    try {
      const result = await signUp!.attemptEmailAddressVerification({ code: suCode });
      if (result.status === "complete") {
        await setSUActive!({ session: result.createdSessionId });
        onSignUpComplete();
      } else if (result.status === "missing_requirements") {
        onSignUpComplete();
      } else {
        setError("Verification incomplete. Please try again.");
      }
    } catch (err: unknown) {
      const clerkErr = err as { errors?: Array<{ longMessage?: string; message?: string }> };
      setError(clerkErr?.errors?.[0]?.longMessage ?? clerkErr?.errors?.[0]?.message ?? "Incorrect code.");
    } finally {
      setBusy(false);
    }
  };

  const spinner = (
    <svg width="17" height="17" viewBox="0 0 24 24" style={{ animation: "spin 0.8s linear infinite" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" opacity="0.25" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );

  const oauthButtonsJSX = (
    <>
      <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <button
          type="button"
          onClick={() => handleOAuth("oauth_apple")}
          disabled={oauthLoading !== null}
          style={{ ...socialBtnStyle, opacity: oauthLoading !== null ? 0.6 : 1, cursor: oauthLoading !== null ? "wait" : "pointer" }}
        >
          {oauthLoading === "apple" ? spinner : <AppleGlyph />}
          Apple
        </button>
        <button
          type="button"
          onClick={() => handleOAuth("oauth_google")}
          disabled={oauthLoading !== null}
          style={{ ...socialBtnStyle, opacity: oauthLoading !== null ? 0.6 : 1, cursor: oauthLoading !== null ? "wait" : "pointer" }}
        >
          {oauthLoading === "google" ? spinner : <GoogleGlyph />}
          Google
        </button>
      </div>
      <div style={dividerStyle}>
        <div style={{ flex: 1, height: "0.5px", background: "var(--hairline)" }} />
        <span style={{ fontSize: 12.5, color: "var(--ink-mute)" }}>or</span>
        <div style={{ flex: 1, height: "0.5px", background: "var(--hairline)" }} />
      </div>
    </>
  );

  // ── Sign-in: trust challenge step ────────────────────────────────────────────
  if (mode === "signin" && siStep === "trust_challenge") {
    return (
      <form onSubmit={handleTrustVerify}>
        <div style={{ fontSize: 13, color: "var(--ink-mute)", marginBottom: 16, lineHeight: 1.5 }}>
          We sent a verification code to your email to confirm it&apos;s you signing in from a new device.
        </div>
        <DField label="Verification Code" type="text" value={siCode} onChange={setSiCode} />
        {error && <div style={errorBoxStyle}>{error}</div>}
        <button type="submit" disabled={busy || !siCode} style={primaryBtnStyle(busy || !siCode)}>
          {busy ? "Verifying…" : "Verify"} {!busy && <ArrowRight style={{ width: 16, height: 16 }} strokeWidth={2.4} />}
        </button>
        <button type="button" onClick={() => { setSiStep("credentials"); setSiCode(""); setError(null); }} style={secondaryBtnStyle}>
          Back
        </button>
      </form>
    );
  }

  // ── Sign-in: credentials step ─────────────────────────────────────────────────
  if (mode === "signin") {
    return (
      <form onSubmit={handleSignIn}>
        {oauthButtonsJSX}
        {signInMessage && (
          <div style={{
            background: "rgba(31,61,46,0.08)",
            border: "0.5px solid rgba(31,61,46,0.25)",
            borderRadius: 10,
            padding: "10px 14px",
            fontSize: 12.5,
            color: "var(--primary)",
            marginBottom: 12,
          }}>
            {signInMessage}
          </div>
        )}
        <DField label="Email or Username" type="text" value={siEmail} onChange={setSiEmail} />
        <DField label="Password" type={siShowPw ? "text" : "password"} value={siPassword} onChange={setSiPassword} trailing={siShowPw ? "Hide" : "Show"} onTrailingClick={() => setSiShowPw((v) => !v)} />
        <div style={{ textAlign: "right", marginBottom: 14 }}>
          <button
            type="button"
            onClick={() => onForgotPassword?.(siEmail)}
            style={{ background: "none", border: "none", padding: 0, fontSize: 12, color: "var(--ink-mute)", fontWeight: 600, cursor: "pointer" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "var(--primary)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "var(--ink-mute)"; }}
          >
            Forgot password?
          </button>
        </div>
        {error && <div style={errorBoxStyle}>{error}</div>}
        <button type="submit" disabled={busy} style={primaryBtnStyle(busy)}>
          Sign In <ArrowRight style={{ width: 16, height: 16 }} strokeWidth={2.4} />
        </button>
      </form>
    );
  }

  // ── Sign-up step 1: email ─────────────────────────────────────────────────────
  if (suStep === "email") {
    return (
      <form onSubmit={handleEmailContinue}>
        {oauthButtonsJSX}
        <DField label="Email" type="email" value={suEmail} onChange={setSuEmail} />
        {error && <div style={errorBoxStyle}>{error}</div>}
        <button type="submit" disabled={busy || !suEmail} style={primaryBtnStyle(busy || !suEmail)}>
          {busy ? "Checking…" : "Continue"} {!busy && <ArrowRight style={{ width: 16, height: 16 }} strokeWidth={2.4} />}
        </button>
      </form>
    );
  }

  // ── Sign-up step 2: password (clerk-captcha must be here when create() fires) ─
  if (suStep === "password") {
    return (
      <form onSubmit={handleCreateAccount}>
        <div style={{ fontSize: 13, color: "var(--ink-mute)", marginBottom: 16, textAlign: "center" }}>
          Creating account for <span style={{ color: "var(--ink)", fontWeight: 700 }}>{suEmail}</span>
        </div>
        <DField label="Password" type={suShowPw ? "text" : "password"} value={suPassword} onChange={setSuPassword} trailing={suShowPw ? "Hide" : "Show"} onTrailingClick={() => setSuShowPw((v) => !v)} />
        <div id="clerk-captcha" />
        {error && <div style={errorBoxStyle}>{error}</div>}
        <button type="submit" disabled={busy || !suPassword} style={primaryBtnStyle(busy || !suPassword)}>
          {busy ? "Creating account…" : "Create Account"} {!busy && <ArrowRight style={{ width: 16, height: 16 }} strokeWidth={2.4} />}
        </button>
        <button type="button" onClick={() => { setSuStep("email"); setError(null); setSuPassword(""); }} style={secondaryBtnStyle}>
          Back
        </button>
      </form>
    );
  }

  // ── Sign-up step 3: verify email ──────────────────────────────────────────────
  return (
    <form onSubmit={handleVerify}>
      <div style={{ fontSize: 13, color: "var(--ink-mute)", marginBottom: 16, lineHeight: 1.5 }}>
        We sent a verification code to <span style={{ color: "var(--ink)", fontWeight: 700 }}>{suEmail}</span>. Enter it below to confirm your account.
      </div>
      <DField label="Verification Code" type="text" value={suCode} onChange={setSuCode} />
      {error && <div style={errorBoxStyle}>{error}</div>}
      <button type="submit" disabled={busy || !suCode} style={primaryBtnStyle(busy || !suCode)}>
        {busy ? "Verifying…" : "Verify Email"} {!busy && <ArrowRight style={{ width: 16, height: 16 }} strokeWidth={2.4} />}
      </button>
      <button type="button" onClick={() => { setSuStep("password"); setError(null); setSuCode(""); }} style={secondaryBtnStyle}>
        Back
      </button>
    </form>
  );
}

// ── Sections ──────────────────────────────────────────────────────────────────

function CloudShape({ variant }: { variant: number }) {
  if (variant === 1) return <>
    <ellipse cx="30" cy="25" rx="22" ry="6" fill="#FFFBF1" />
    <ellipse cx="75" cy="23" rx="45" ry="9" fill="#FFFBF1" />
    <ellipse cx="140" cy="24" rx="48" ry="8" fill="#FFFBF1" />
    <ellipse cx="183" cy="26" rx="18" ry="5" fill="#FFFBF1" />
  </>;
  if (variant === 2) return <>
    <ellipse cx="28" cy="27" rx="20" ry="10" fill="#FFFBF1" />
    <ellipse cx="62" cy="21" rx="28" ry="16" fill="#FFFBF1" />
    <ellipse cx="102" cy="19" rx="32" ry="17" fill="#FFFBF1" />
    <ellipse cx="143" cy="22" rx="28" ry="13" fill="#FFFBF1" />
    <ellipse cx="170" cy="26" rx="18" ry="9" fill="#FFFBF1" />
  </>;
  return <>
    <ellipse cx="40" cy="24" rx="32" ry="12" fill="#FFFBF1" />
    <ellipse cx="82" cy="22" rx="38" ry="13" fill="#FFFBF1" />
    <ellipse cx="128" cy="25" rx="28" ry="10" fill="#FFFBF1" />
  </>;
}

function MobileHeroSection() {
  return (
    <div
      className="flex flex-col justify-end md:hidden relative overflow-hidden"
      style={{
        height: "40svh",
        minHeight: 240,
        background: "linear-gradient(180deg, var(--primary-deep) 0%, var(--primary) 100%)",
      }}
    >
      {/* Animated topo overlay */}
      <div style={{
        position: "absolute", inset: 0, pointerEvents: "none",
        backgroundImage: topoPattern("#FFFBF1", 0.14),
        backgroundSize: "214px 214px",
        ["--topo-tile" as string]: "214px",
        animation: "pqTopoDrift 90s linear infinite",
      }} />

      {/* Sun glow */}
      <div style={{
        position: "absolute",
        right: "10%",
        top: "16%",
        width: 160,
        height: 160,
        borderRadius: "50%",
        background: "radial-gradient(circle, var(--accent-2) 0%, rgba(216,154,58,0.53) 30%, transparent 70%)",
        filter: "blur(8px)",
        animation: "pqSunGlow 8s ease-in-out infinite",
      }} />

      {/* Drifting clouds */}
      <div style={{
        position: "absolute", inset: 0, pointerEvents: "none",
        maskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)",
      }}>
        {CLOUDS.slice(0, 5).map((c, i) => (
          <div key={`mcloud-${i}`} style={{
            position: "absolute", top: c.top, left: 0, right: 0, opacity: c.opacity,
          }}>
            <svg viewBox="0 0 200 44" style={{
              display: "block", width: c.width, height: "auto",
              animation: `pqCloud ${c.duration}s ${c.delay}s linear infinite`,
              animationFillMode: "backwards",
            }}>
              <CloudShape variant={c.variant} />
            </svg>
          </div>
        ))}
      </div>

      {/* Mountains */}
      <svg
        viewBox="0 0 600 800"
        preserveAspectRatio="xMidYMax slice"
        style={{ position: "absolute", top: 0, bottom: 0, left: "-5%", width: "110%", height: "100%", animation: "pqMountainDriftC 24s ease-in-out infinite" }}
      >
        <g style={{ animation: "pqMountainDriftA 18s ease-in-out infinite", transformOrigin: "center" }}>
          <path d="M0 800 L0 540 L80 430 L160 500 L240 340 L320 440 L400 300 L480 420 L560 360 L600 390 L600 800 Z" fill="rgba(0,0,0,0.20)" />
        </g>
        <g style={{ animation: "pqMountainDriftB 22s ease-in-out infinite", transformOrigin: "center" }}>
          <path d="M0 800 L0 620 L100 540 L200 580 L280 500 L380 560 L460 500 L560 560 L600 540 L600 800 Z" fill="rgba(0,0,0,0.34)" />
        </g>
        <path d="M0 800 L0 700 L120 660 L240 680 L360 650 L480 680 L600 660 L600 800 Z" fill="rgba(0,0,0,0.48)" />
      </svg>

      {/* Stars */}
      {STARS.map(([x, y, o, delay], i) => (
        <div
          key={`ms-${i}`}
          style={{
            position: "absolute",
            top: `${(y / 420) * 90}%`,
            left: `${(x / 750) * 100}%`,
            width: 2 + (i % 3),
            height: 2 + (i % 3),
            borderRadius: "50%",
            background: "#FFFBF1",
            opacity: o,
            animation: `pqStarTwinkle ${3 + (i % 5)}s ${delay}s ease-in-out infinite`,
            "--o": o,
          } as React.CSSProperties}
        />
      ))}

      {/* Meteors */}
      <Meteors scale={0.65} count={4} />

      {/* Wordmark */}
      <div style={{ position: "absolute", top: 28, left: 24, color: "#FFFBF1", zIndex: 2, display: "inline-flex", alignItems: "center", gap: 6 }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: -2 }}>
          <path d="M3 20L9 9l3 5 3-7 6 13H3z" />
          <circle cx="20" cy="4" r="3.5" fill="#FFFBF1" stroke="none" />
        </svg>
        <span style={{ fontWeight: 800, fontSize: 20, letterSpacing: -0.4 }}>
          Park<span style={{ fontWeight: 500 }}>Quest</span>
        </span>
      </div>
      <HeroBrowseLinks top={24} right={14} fontSize={14} icons={false} />

      {/* Tagline anchored to bottom */}
      <div style={{ position: "relative", padding: "0 24px 32px", color: "#FFFBF1", zIndex: 2 }}>
        <div style={{ fontWeight: 800, fontSize: 34, letterSpacing: -1, lineHeight: 1.05 }}>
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
        height: "100vh",
        position: "relative",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
      }}
    >
      {/* Animated topo overlay */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: topoPattern("#FFFBF1", 0.16),
          backgroundSize: "300px 300px",
          ["--topo-tile" as string]: "300px",
          animation: "pqTopoDrift 128s linear infinite",
        }}
      />

      {/* Sun glow */}
      <div
        style={{
          position: "absolute",
          right: "14%",
          top: "22%",
          width: 220,
          height: 220,
          borderRadius: "50%",
          background: "radial-gradient(circle, var(--accent-2) 0%, rgba(216,154,58,0.53) 30%, transparent 70%)",
          filter: "blur(8px)",
          animation: "pqSunGlow 8s ease-in-out infinite",
        }}
      />

      {/* Drifting clouds — mask fades edges so clouds never pop in/out */}
      <div style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        maskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)",
      }}>
        {CLOUDS.map((c, i) => (
          <div
            key={`cloud-${i}`}
            style={{
              position: "absolute",
              top: c.top,
              left: 0,
              right: 0,
              opacity: c.opacity,
            }}
          >
            {/* Scales with its width (no preserveAspectRatio="none"), so wide
                desktop clouds keep their shape instead of stretching flat. */}
            <svg
              viewBox="0 0 200 44"
              style={{
                display: "block",
                width: c.width,
                height: "auto",
                animation: `pqCloud ${c.duration}s ${c.delay}s linear infinite`,
                animationFillMode: "backwards",
              }}
            >
              <CloudShape variant={c.variant} />
            </svg>
          </div>
        ))}
      </div>

      {/* Mountains — 3 parallax layers */}
      <svg
        viewBox="0 0 600 800"
        preserveAspectRatio="xMidYMax slice"
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: "-5%",
          width: "110%",
          height: "100%",
          animation: "pqMountainDriftC 24s ease-in-out infinite",
        }}
      >
        <g
          style={{
            animation: "pqMountainDriftA 18s ease-in-out infinite",
            transformOrigin: "center",
          }}
        >
          <path
            d="M0 800 L0 540 L80 430 L160 500 L240 340 L320 440 L400 300 L480 420 L560 360 L600 390 L600 800 Z"
            fill="rgba(0,0,0,0.20)"
          />
        </g>
        <g
          style={{
            animation: "pqMountainDriftB 22s ease-in-out infinite",
            transformOrigin: "center",
          }}
        >
          <path
            d="M0 800 L0 620 L100 540 L200 580 L280 500 L380 560 L460 500 L560 560 L600 540 L600 800 Z"
            fill="rgba(0,0,0,0.34)"
          />
        </g>
        <path
          d="M0 800 L0 700 L120 660 L240 680 L360 650 L480 680 L600 660 L600 800 Z"
          fill="rgba(0,0,0,0.48)"
        />
      </svg>

      {/* 15 stars */}
      {STARS.map(([x, y, o, delay], i) => (
        <div
          key={i}
          style={
            {
              position: "absolute",
              top: y,
              left: x,
              width: 2 + (i % 3),
              height: 2 + (i % 3),
              borderRadius: "50%",
              background: "#FFFBF1",
              opacity: o,
              animation: `pqStarTwinkle ${3 + (i % 5)}s ${delay}s ease-in-out infinite`,
              "--o": o,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Meteors */}
      <Meteors />

      {/* Wordmark */}
      <div
        style={{
          position: "absolute",
          top: 36,
          left: 40,
          color: "#FFFBF1",
          zIndex: 2,
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ marginTop: -3 }}
        >
          <path d="M3 20L9 9l3 5 3-7 6 13H3z" />
          <circle cx="20" cy="4" r="3.5" fill="#FFFBF1" stroke="none" />
        </svg>
        <div style={{ fontWeight: 800, fontSize: 22, letterSpacing: -0.4 }}>
          Park<span style={{ fontWeight: 500 }}>Quest</span>
        </div>
      </div>
      <HeroBrowseLinks top={32} right={30} fontSize={15} icons />

      {/* Tagline */}
      <div style={{ position: "relative", padding: "0 40px 100px", color: "#FFFBF1", zIndex: 2 }}>
        <div
          style={{
            fontWeight: 800,
            fontSize: 64,
            letterSpacing: -1.6,
            lineHeight: 1,
          }}
        >
          Every park.<br />One journal.<br />
        </div>
        <div
          style={{
            fontSize: 16,
            color: "rgba(255,251,241,0.85)",
            maxWidth: 480,
            marginTop: 18,
            lineHeight: 1.5,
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
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            opacity: 0.85,
          }}
        >
          Learn more
        </div>
        <svg width="22" height="22" viewBox="0 0 22 22">
          <circle cx="11" cy="11" r="10" fill="none" stroke="#FFFBF1" strokeWidth="1" opacity="0.4" />
          <path
            d="M7 9 L 11 14 L 15 9"
            stroke="#FFFBF1"
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}

function AboutSection() {
  const parkCount = useNationalParkCount();
  return (
    <div
      id="about"
      className="px-6 py-16 md:px-[60px] md:py-[80px]"
      style={{
        background: "rgba(255,251,241,0.04)",
        borderTop: "0.5px solid rgba(255,251,241,0.10)",
      }}
    >
      <div style={{ maxWidth: 540 }}>
        <div
          style={{
            fontWeight: 800,
            fontSize: 38,
            color: "#FFFBF1",
            letterSpacing: -1,
            lineHeight: 1.05,
          }}
        >
          Why I built<br />ParkQuest.
        </div>
        <div
          style={{
            fontSize: 16,
            color: "rgba(255,251,241,0.78)",
            lineHeight: 1.65,
            marginTop: 22,
          }}
        >
          <p style={{ margin: 0, marginBottom: 14 }}>
            I grew up taking family vacations roadtripping around the country to different
            national parks every summer. Through these trips, I gained a deep appreciation for
            the natural beauty and massive diversity within our national parks.
          </p>
          <p style={{ margin: 0, marginBottom: 14 }}>
            Over the years, I&apos;ve really enjoyed hiking and exploring more national parks.
            Each park really has its own unique charm and fascinating story, and I love how
            the national parks have allowed me to discover natural beauties that lie within the US.
          </p>
          <p style={{ margin: 0, marginBottom: 14 }}>
            That&apos;s why I created this app — to keep track of where you&apos;ve been and
            to help other adventurers who, like me, enjoy experiencing new regions of the country.
            Whether you&apos;re planning an upcoming park visit or working toward checking all {parkCount}
            national parks off your list, I&apos;ve designed this app to help you document your
            journeys and share your experiences with others.
          </p>
          <p style={{ margin: 0 }}>
            I hope this app motivates you to visit even more of these incredible places.
            Happy exploring!
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 30 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: "var(--visited)",
              border: "2px solid var(--primary-deep)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 16,
              color: "#FFFBF1",
              flexShrink: 0,
            }}
          >
            D
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14, color: "#FFFBF1" }}>
              <a
                href="https://danglorioso.com"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "inherit", textDecoration: "none" }}
              >
                Dan Glorioso
              </a>
            </div>
            <div
              style={{
                fontSize: 13,
                color: "rgba(255,251,241,0.65)",
                marginTop: 1,
              }}
            >
              Founder
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeaturesSection() {
  const parkCount = useNationalParkCount();
  return (
    <div
      className="px-6 py-16 md:px-[60px] md:py-[80px]"
      style={{
        background: "rgba(0,0,0,0.18)",
        borderTop: "0.5px solid rgba(255,251,241,0.10)",
      }}
    >
      <div
        style={{
          fontWeight: 800,
          fontSize: 38,
          color: "#FFFBF1",
          letterSpacing: -1,
          lineHeight: 1.05,
          maxWidth: 480,
        }}
      >
        Made for however you explore.
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-8">
        {features(parkCount).map((f, i) => (
          <div
            key={i}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLDivElement).style.background = "rgba(255,251,241,0.10)";
              (e.currentTarget as HTMLDivElement).style.transform = "translateY(-3px)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLDivElement).style.background = "rgba(255,251,241,0.06)";
              (e.currentTarget as HTMLDivElement).style.transform = "translateY(0)";
            }}
            style={{
              background: "rgba(255,251,241,0.06)",
              border: "0.5px solid rgba(255,251,241,0.14)",
              borderRadius: 14,
              padding: "22px 22px 24px",
              transition: "transform 220ms cubic-bezier(.2,.7,.3,1), background 220ms",
              cursor: "default",
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: "var(--accent-2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 12px rgba(216,154,58,0.40)",
              }}
            >
              <f.icon size={22} strokeWidth={1.8} color="#FFFBF1" />
            </div>
            <div
              style={{
                fontWeight: 800,
                fontSize: 18,
                color: "#FFFBF1",
                marginTop: 14,
                letterSpacing: -0.2,
              }}
            >
              {f.title}
            </div>
            <div
              style={{
                fontSize: 13.5,
                color: "rgba(255,251,241,0.72)",
                marginTop: 6,
                lineHeight: 1.5,
              }}
            >
              {f.desc}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScreenshotCard({
  title,
  subtitle,
  image,
}: {
  title: string;
  subtitle: string;
  image: string;
}) {
  return (
    <div
      className="flex-shrink-0 w-[85vw] sm:w-[520px] md:w-[560px]"
      style={{ scrollSnapAlign: "start", transition: "transform 220ms cubic-bezier(.2,.7,.3,1)", transformOrigin: "top center" }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.transform = "scale(1.015)"; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.transform = "scale(1)"; }}
    >
      <div
        style={{
          position: "relative",
          borderRadius: 16,
          padding: 12,
          background: "#FFFBF1",
          border: "1.5px solid rgba(31,61,46,0.55)",
          boxShadow: "0 18px 40px rgba(58,42,18,0.28), 0 2px 0 rgba(31,61,46,0.08) inset",
          transition: "transform 220ms cubic-bezier(.2,.7,.3,1)",
        }}
      >
        {/* Trail-map texture on the matte border */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: 16,
            backgroundImage: topoPattern("#1F3D2E", 0.10),
            backgroundSize: "114px 114px",
            pointerEvents: "none",
          }}
        />
        {/* Compass-glyph corner mark */}
        <div
          style={{
            position: "absolute",
            top: 10,
            left: 12,
            zIndex: 2,
            display: "flex",
            alignItems: "center",
            gap: 4,
            color: "var(--accent-2)",
          }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 20L9 9l3 5 3-7 6 13H3z" />
            <circle cx="20" cy="4" r="3.5" fill="currentColor" stroke="none" />
          </svg>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: -0.2, color: "#7B5A2E" }}>
            Park<span style={{ fontWeight: 500 }}>Quest</span>
          </span>
        </div>
        <div
          style={{
            position: "relative",
            zIndex: 1,
            marginTop: 22,
            borderRadius: 8,
            overflow: "hidden",
            border: "0.5px solid rgba(58,46,28,0.18)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image}
            alt={`${title} — real ParkQuest screenshot`}
            style={{ display: "block", width: "100%", height: "auto" }}
          />
        </div>
      </div>
      <div style={{ padding: "14px 4px 0" }}>
        <div style={{ fontWeight: 800, fontSize: 18, letterSpacing: -0.3, color: "#2B2418" }}>
          {title}
        </div>
        <div style={{ fontSize: 13, opacity: 0.65, marginTop: 2, color: "#2B2418", lineHeight: 1.4 }}>{subtitle}</div>
      </div>
    </div>
  );
}

function ScreenshotsSection() {
  return (
    <div
      className="py-16 md:py-[80px]"
      style={{
        background: "#FAF3E0",
        position: "relative",
        overflow: "hidden",
        borderTop: "0.5px solid rgba(255,251,241,0.10)",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: topoPattern("#3A2E1C", 0.06),
          backgroundSize: "186px 186px",
          pointerEvents: "none",
        }}
      />
      <div style={{ position: "relative" }}>
        <div className="px-6 md:px-[60px]">
          <div
            style={{
              fontWeight: 800,
              fontSize: 38,
              color: "#3A2E1C",
              letterSpacing: -1,
              lineHeight: 1.05,
              maxWidth: 480,
            }}
          >
            Fast to use.<br />Built for real trips.
          </div>
          <div style={{ fontSize: 15, color: "rgba(58,46,28,0.62)", marginTop: 12, maxWidth: 480, lineHeight: 1.5 }}>
            Available on iOS from the App Store, or right here in the browser at parkquest.me.
          </div>
        </div>
        <ScreensCarousel />
      </div>
    </div>
  );
}

function ScreensCarousel() {
  const parkCount = useNationalParkCount();
  const rowRef = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const updateEdges = () => {
    const el = rowRef.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 4);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  };

  useEffect(() => {
    updateEdges();
    window.addEventListener("resize", updateEdges);
    return () => window.removeEventListener("resize", updateEdges);
  }, []);

  const scrollByCard = (dir: 1 | -1) => {
    rowRef.current?.scrollBy({ left: dir * rowRef.current.clientWidth * 0.9, behavior: "smooth" });
  };

  const arrowBtn = (side: "left" | "right"): React.CSSProperties => ({
    position: "absolute",
    top: "38%",
    [side]: 12,
    transform: "translateY(-50%)",
    width: 44,
    height: 44,
    borderRadius: "50%",
    background: "rgba(255,251,241,0.92)",
    border: "1px solid rgba(58,46,28,0.18)",
    boxShadow: "0 8px 20px rgba(58,42,18,0.28)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    zIndex: 3,
  } as React.CSSProperties);

  return (
    <div style={{ position: "relative" }}>
      <div
        ref={rowRef}
        onScroll={updateEdges}
        className="pq-screens-row flex gap-6 mt-9 pl-8 md:pl-[72px] pr-12 md:pr-[84px] pb-2 scroll-pl-8 md:scroll-pl-[72px] scroll-pr-12 md:scroll-pr-[84px]"
        style={{ overflowX: "auto", scrollSnapType: "x mandatory", scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {screens(parkCount).map((s, i) => (
          <ScreenshotCard key={i} {...s} />
        ))}
      </div>

      {!atStart && (
        <button
          type="button"
          aria-label="Previous screenshot"
          onClick={() => scrollByCard(-1)}
          style={arrowBtn("left")}
        >
          <ArrowRight size={18} color="#3A2E1C" strokeWidth={2.4} style={{ transform: "rotate(180deg)" }} />
        </button>
      )}
      {!atEnd && (
        <button
          type="button"
          aria-label="Next screenshot"
          onClick={() => scrollByCard(1)}
          style={arrowBtn("right")}
        >
          <ArrowRight size={18} color="#3A2E1C" strokeWidth={2.4} />
        </button>
      )}
    </div>
  );
}

interface ShowcasePost {
  id: number;
  caption: string | null;
  highlight: string | null;
  badge_id: string | null;
  park_code: string | null;
  park_name: string | null;
  park_image_url: string | null;
  states: string | null;
  username: string;
  display_name: string | null;
  rating: number | null;
  created_at: string;
  like_count: number;
  comment_count: number;
}

const AVATAR_COLORS = ["#2F7A4A", "#D89A3A", "#2D4F66", "#8B5DBF", "#C56B3D", "#3F7A6E"];

// A non-interactive stand-in for the real feed's PostCard — same anatomy
// (avatar/header, park hero banner, like/comment/share row) but nothing here
// is clickable. Real uploaded photos never leave the app: every card shows
// the park's own banner image instead, exactly like the app's own fallback
// for photo-less posts.
function CommunityPostCard({ post, avatarColor }: { post: ShowcasePost; avatarColor: string }) {
  const name = post.display_name || post.username;
  const initial = name.charAt(0).toUpperCase();
  const text = post.caption || post.highlight || "";
  const isBadge = !!post.badge_id;

  return (
    <div
      style={{
        background: "var(--surface)",
        borderRadius: 16,
        border: "0.5px solid var(--hairline)",
        overflow: "hidden",
        boxShadow: "0 14px 34px rgba(0,0,0,0.28)",
        cursor: "default",
      }}
    >
      {isBadge && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "9px 18px",
            background: "var(--surface-alt)",
            borderBottom: "1px solid var(--hairline)",
          }}
        >
          <Award size={13} color="var(--primary)" strokeWidth={2.2} />
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--primary)" }}>
            Earned a badge
          </span>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 18px 10px" }}>
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            flexShrink: 0,
            background: avatarColor,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 800,
            fontSize: 13,
            color: "#FFFBF1",
          }}
        >
          {initial}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: "var(--ink)" }}>{name}</div>
          <div style={{ fontSize: 12, color: "var(--ink-mute)", marginTop: 1 }}>
            @{post.username} · {relTime(post.created_at)}
          </div>
        </div>
      </div>

      {text && (
        <div style={{ padding: "0 18px 12px", fontSize: 14.5, color: "var(--ink)", lineHeight: 1.5 }}>
          {text.length > 160 ? `${text.slice(0, 160).trim()}…` : text}
        </div>
      )}

      {!isBadge && post.park_name && (
        <div style={{ position: "relative", height: 168 }}>
          {post.park_image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.park_image_url}
              alt={post.park_name}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <div style={{ position: "absolute", inset: 0, background: parkColor(post.park_code ?? "zz") }} />
          )}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "linear-gradient(180deg, transparent 25%, rgba(0,0,0,0.55) 60%, rgba(0,0,0,0.82) 100%)",
            }}
          />
          <div style={{ position: "absolute", left: 16, right: 16, bottom: 12, color: "#FFFBF1" }}>
            <div style={{ fontWeight: 800, fontSize: 16, letterSpacing: -0.2 }}>{post.park_name}</div>
            {post.rating != null && (
              <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>
                {"★".repeat(post.rating)} {post.rating}/5
              </div>
            )}
          </div>
        </div>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 22,
          padding: "10px 18px",
          borderTop: "0.5px solid var(--hairline)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <Heart size={18} color="var(--ink-mute)" strokeWidth={1.8} />
          {post.like_count > 0 && (
            <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-mute)" }}>{post.like_count}</span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <MessageCircle size={17} color="var(--ink-mute)" strokeWidth={1.8} />
          {post.comment_count > 0 && (
            <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-mute)" }}>{post.comment_count}</span>
          )}
        </div>
        <Share2 size={16} color="var(--ink-mute)" strokeWidth={1.8} />
      </div>
    </div>
  );
}

function CommunitySection() {
  const [posts, setPosts] = useState<ShowcasePost[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/public/showcase")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: ShowcasePost[]) => { if (!cancelled) setPosts(data); })
      .catch(() => { if (!cancelled) setPosts([]); });
    return () => { cancelled = true; };
  }, []);

  if (posts && posts.length === 0) return null;

  return (
    <div
      className="px-6 py-16 md:px-[60px] md:py-[80px]"
      style={{
        background: "rgba(0,0,0,0.30)",
        borderTop: "0.5px solid rgba(255,251,241,0.10)",
      }}
    >
      <div
        style={{
          fontWeight: 800,
          fontSize: 38,
          color: "#FFFBF1",
          letterSpacing: -1,
          lineHeight: 1.05,
          maxWidth: 480,
        }}
      >
        Real trips, real people.
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-9">
        {(posts ?? []).slice(0, 3).map((post, i) => (
          <CommunityPostCard key={post.id} post={post} avatarColor={AVATAR_COLORS[i % AVATAR_COLORS.length]} />
        ))}
      </div>
    </div>
  );
}

function FinalCTASection({ onAbout }: { onAbout: () => void }) {
  const parkCount = useNationalParkCount();
  return (
    <div
      className="px-6 pt-16 pb-20 md:px-[60px] md:pt-[80px] md:pb-[100px]"
      style={{
        background: "linear-gradient(180deg, var(--primary) 0%, var(--primary-deep) 100%)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: topoPattern("#FFFBF1", 0.10),
          backgroundSize: "214px 214px",
          ["--topo-tile" as string]: "214px",
          animation: "pqTopoDrift 60s linear infinite",
        }}
      />
      <div
        style={{
          position: "relative",
          textAlign: "center",
          maxWidth: 480,
          margin: "0 auto",
        }}
      >
        <div
          style={{
            fontWeight: 800,
            fontSize: 44,
            color: "#FFFBF1",
            letterSpacing: -1.2,
            lineHeight: 1.0,
          }}
        >
          {parkCount} parks.<br />One quest.<br />
        </div>
        <div
          style={{
            fontSize: 15,
            color: "rgba(255,251,241,0.78)",
            lineHeight: 1.55,
            marginTop: 18,
          }}
        >
          The ParkQuest app is available now on iOS. Scroll up to sign in or create an account.
        </div>

        <div style={{ display: "flex", justifyContent: "center", marginTop: 26 }}>
          <AppStoreBadge />
        </div>

        {/* Mini link row */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            alignItems: "center",
            columnGap: 18,
            rowGap: 10,
            marginTop: 50,
            fontSize: 13,
            color: "rgba(255,251,241,0.6)",
            fontWeight: 500,
          }}
        >
          <button
            onClick={onAbout}
            style={{
              background: "transparent",
              border: 0,
              color: "inherit",
              fontFamily: "inherit",
              fontSize: "inherit",
              letterSpacing: "inherit",
              fontWeight: "inherit",
              cursor: "pointer",
              padding: 0,
              transition: "color 120ms",
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "rgba(255,251,241,0.85)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.color = ""; }}
          >
            About
          </button>
          {(["Parks", "Map", "Privacy", "Terms", "Contact", "Changelog"] as const).map((l) => {
            const href = l === "Parks" ? "/parks" : l === "Map" ? "/map" : l === "Contact" ? "/support" : l === "Privacy" ? "/privacy" : l === "Terms" ? "/terms" : l === "Changelog" ? "https://github.com/danglorioso/parkquest" :null;
            return href ? (
              <a
                key={l}
                href={href}
                style={{ cursor: "pointer", transition: "color 120ms", color: "inherit", textDecoration: "none" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.color = "rgba(255,251,241,0.85)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.color = "inherit"; }}
              >
                {l}
              </a>
            ) : (
              <span
                key={l}
                style={{ cursor: "pointer", transition: "color 120ms" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLSpanElement).style.color = "rgba(255,251,241,0.85)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLSpanElement).style.color = ""; }}
              >
                {l}
              </span>
            );
          })}
        </div>

        {/* Credit block */}
        <div
          style={{
            marginTop: 32,
            paddingTop: 24,
            borderTop: "0.5px solid rgba(255,251,241,0.12)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 0,
          }}
        >
          {/* Mountain glyph */}
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="rgba(255,251,241,0.5)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ marginBottom: 8 }}
          >
            <path d="M3 20L9 9l3 5 3-7 6 13H3z" />
            <circle cx="17" cy="6" r="1.5" fill="rgba(255,251,241,0.5)" stroke="none" />
          </svg>

          {/* Signature line */}
          <div style={{ fontSize: 13, color: "rgba(255,251,241,0.55)", fontWeight: 400 }}>
            Designed &amp; built by{" "}
            <a
              href="https://danglorioso.com"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: "#FFFBF1",
                fontWeight: 700,
                textDecoration: "none",
                borderBottom: "1px dotted rgba(255,251,241,0.45)",
                paddingBottom: 1,
                transition: "text-shadow 200ms",
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.textShadow = "0 0 12px rgba(255,251,241,0.3)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.textShadow = "none"; }}
            >
              Dan Glorioso
            </a>
          </div>

          {/* Copyright */}
          <div
            style={{
              marginTop: 10,
              fontSize: 12,
              color: "rgba(255,251,241,0.4)",
            }}
          >
            © {new Date().getFullYear()} ParkQuest
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Layout ────────────────────────────────────────────────────────────────────

interface AuthHeroLayoutProps {
  forcedMode?: "username";
}

export function AuthHeroLayout({ forcedMode }: AuthHeroLayoutProps) {
  const leftRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"signin" | "signup" | "username" | "forgot_password">(() => {
    if (forcedMode) return forcedMode;
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "signin") return "signin";
    return localStorage.getItem("pq_returning") ? "signin" : "signup";
  });
  const [redirectTo] = useState<string>(() => {
    const raw = new URLSearchParams(window.location.search).get("redirect") ?? "";
    return raw.startsWith("/") && !raw.startsWith("//") ? raw : "";
  });
  const [prefilledEmail, setPrefilledEmail] = useState("");
  const [signInMessage, setSignInMessage] = useState<string | null>(null);
  const [forgotEmail, setForgotEmail] = useState("");

  const scrollToAbout = () => {
    document.getElementById("about")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div
      className="flex flex-col md:flex-row md:h-screen md:overflow-hidden"
      style={{ minHeight: "100dvh" }}
    >
      <style>{ANIMATIONS}</style>

      {/* Mobile-only full hero with art */}
      <MobileHeroSection />

      {/* Left — scrollable marketing column (desktop only) */}
      <div
        ref={leftRef}
        className="pq-left-col hidden md:block"
        style={{
          flex: "1.2",
          overflowY: "auto",
          overflowX: "hidden",
          scrollbarWidth: "none",
          background: "linear-gradient(180deg, var(--primary-deep) 0%, var(--primary) 50%, var(--primary-deep) 100%)",
        }}
      >
        <HeroSection onScroll={scrollToAbout} />
        <AboutSection />
        <FeaturesSection />
        <ScreenshotsSection />
        <CommunitySection />
        <FinalCTASection onAbout={scrollToAbout} />
      </div>

      {/* Right — form panel (full-width on mobile, fixed 480px on desktop) */}
      <div
        className="w-full md:w-[480px] md:flex-shrink-0 flex flex-col justify-center px-6 py-10 md:px-[60px] md:py-[60px] overflow-y-auto"
        style={{
          background: "var(--bg)",
          borderLeft: "0.5px solid var(--hairline)",
        }}
      >
        {/* Headline + sub */}
        <div
          style={{
            fontWeight: 800,
            fontSize: 32,
            color: "var(--ink)",
            letterSpacing: -0.8,
            lineHeight: 1.05,
          }}
        >
          {mode === "signin" ? "Welcome back." : mode === "signup" ? "Start your quest." : mode === "forgot_password" ? "Reset password." : "One last thing."}
        </div>
        <div style={{ fontSize: 14, color: "var(--ink-mute)", marginTop: 6 }}>
          {mode === "signin"
            ? "Pick up where you left off."
            : mode === "signup"
            ? "Free, ad-free, your data stays yours."
            : mode === "forgot_password"
            ? "We'll send a reset code to your email."
            : "Choose a username for your explorer profile."}
        </div>

        {/* Tab switcher — hidden during username and forgot_password steps */}
        {mode !== "username" && mode !== "forgot_password" && (
          <div
            style={{
              display: "flex",
              background: "var(--surface-alt)",
              borderRadius: 12,
              padding: 4,
              marginTop: 24,
              gap: 4,
            }}
          >
            {(["signin", "signup"] as const).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  onClick={() => { setMode(m); setSignInMessage(null); }}
                  style={{
                    flex: 1,
                    padding: "6px 0",
                    borderRadius: 9,
                    border: "none",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: active ? "var(--surface)" : "transparent",
                    boxShadow: active ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                    color: active ? "var(--ink)" : "var(--ink-mute)",
                    fontWeight: 700,
                    fontSize: 13,
                    transition: "background 150ms, color 150ms",
                  }}
                >
                  {m === "signin" ? "Sign In" : "Create Account"}
                </button>
              );
            })}
          </div>
        )}

        {/* Form area */}
        <div style={{ marginTop: 18 }}>
          {mode === "username" ? (
            <UsernameStep showNameFields={!forcedMode} />
          ) : mode === "forgot_password" ? (
            <ForgotPasswordForm
              initialEmail={forgotEmail}
              onBack={() => { setForgotEmail(""); setMode("signin"); }}
              redirectTo={redirectTo}
            />
          ) : (
            <AuthForm
              mode={mode}
              onSignUpComplete={() => setMode("username")}
              onSwitchToSignIn={(email) => { setPrefilledEmail(email); setSignInMessage("An account with this email already exists."); setMode("signin"); }}
              onForgotPassword={(email) => { setForgotEmail(email); setMode("forgot_password"); }}
              initialSignInEmail={mode === "signin" ? prefilledEmail : ""}
              signInMessage={mode === "signin" ? signInMessage : null}
              redirectTo={redirectTo}
            />
          )}
        </div>

        {/* Terms footer — hidden during username and forgot_password steps */}
        {mode !== "username" && mode !== "forgot_password" && (
          <div
            style={{
              marginTop: 28,
              fontSize: 11.5,
              color: "var(--ink-mute)",
              textAlign: "center",
              lineHeight: 1.5,
            }}
          >
            By continuing you agree to the{" "}
            <a href="/terms" style={{ color: "var(--primary)", textDecoration: "none", fontWeight: 600 }}>
              Terms
            </a>{" "}
            and{" "}
            <a href="/privacy" style={{ color: "var(--primary)", textDecoration: "none", fontWeight: 600 }}>
              Privacy Policy
            </a>
            .
          </div>
        )}
      </div>

      {/* Mobile-only: marketing sections below the form */}
      <div
        className="md:hidden"
        style={{
          background: "linear-gradient(180deg, var(--primary-deep) 0%, var(--primary) 50%, var(--primary-deep) 100%)",
        }}
      >
        <AboutSection />
        <FeaturesSection />
        <ScreenshotsSection />
        <CommunitySection />
        <FinalCTASection onAbout={scrollToAbout} />
      </div>
    </div>
  );
}

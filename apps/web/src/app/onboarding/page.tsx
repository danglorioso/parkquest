"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { Check, ChevronLeft } from "lucide-react";
import { INTERESTS, type InterestId } from "@parkquest/types";
import { useNationalParkCount } from "@/lib/useNationalParkCount";
import { PassportCard, passportMicroprint, passportMrz } from "@/components/passport/PassportCard";
import { ParkStamp } from "@/components/desktop/ParkStamp";
import { LineIcon } from "@/components/LineIcon";
import { saveInterests } from "@/lib/interests.client";
import { getDefaultVisibility } from "@/lib/settings";
import { npsSized, shortPark } from "@/components/explore/format";
import { badgeOutcome, queueMoment } from "@/lib/moments.client";
import { ONBOARDING_KEY } from "@/components/auth/AuthFlow";

// Onboarding on the web (v2.1 redesign, session 40), the app's four screens,
// once per new account (the sign-up sets a flag; anyone else is sent to
// Explore): Welcome (your empty passport), "What are you into?" (the
// interests, at least one), "Been anywhere already?" (twelve popular
// National Parks to tick, then a rough year for each), and the passport
// again with the new stamps. Back and Skip, a 4-part progress bar.

const POPULAR = ["yose", "zion", "grca", "acad", "yell", "arch", "glac", "grte", "olym", "romo", "jotr", "grsm"];

interface Park { park_code: string; name: string; states: string; image_url: string | null; is_national_park?: boolean }
type Step = "welcome" | "interests" | "parks" | "when" | "reveal";
const SEGMENT: Record<Step, number> = { welcome: 0, interests: 1, parks: 2, when: 2, reveal: 3 };

export default function OnboardingPage() {
  const router = useRouter();
  const { user, isLoaded } = useUser();
  const [allowed, setAllowed] = useState(false);
  const [step, setStep] = useState<Step>("welcome");
  const [interests, setInterests] = useState<Set<InterestId>>(new Set());
  const [parks, setParks] = useState<Park[]>([]);
  const [npIndex, setNpIndex] = useState<Map<string, number>>(new Map());
  const [picked, setPicked] = useState<string[]>([]);
  const [years, setYears] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [stamped, setStamped] = useState<string[]>([]);

  // Only right after a sign-up.
  useEffect(() => {
    let pending = false;
    try { pending = sessionStorage.getItem(ONBOARDING_KEY) === "1"; } catch { /* blocked */ }
    if (!pending) router.replace("/parks");
    else setAllowed(true);
  }, [router]);

  useEffect(() => {
    if (!allowed) return;
    fetch("/api/parks").then(r => (r.ok ? r.json() : [])).then((all: Park[]) => {
      setParks(POPULAR.map(c => all.find(p => p.park_code === c)).filter((p): p is Park => !!p));
      setNpIndex(new Map(all.filter(p => p.is_national_park).map((p, i) => [p.park_code, i])));
    }).catch(() => {});
  }, [allowed]);

  const finish = () => {
    try { sessionStorage.removeItem(ONBOARDING_KEY); } catch { /* blocked */ }
    router.replace("/parks");
  };

  const saveAndNext = async () => {
    await saveInterests({ interests: INTERESTS.map(i => i.id).filter(id => interests.has(id)) });
    setStep("parks");
  };

  const stamp = async () => {
    setSaving(true);
    const visibility = getDefaultVisibility();
    const done: string[] = [];
    for (const code of picked) {
      const y = years[code];
      try {
        const res = await fetch("/api/visits", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ park_code: code, visibility, visited_date: new Date(y, 0, 1, 12).toISOString(), visited_date_exact: false, visited_date_precision: "year" }),
        });
        if (res.ok) done.push(code);
      } catch { /* left out */ }
    }
    // Badges the stamps earned play on Explore, after the reveal.
    const outcome = await badgeOutcome();
    if (outcome.badges.length) queueMoment({ kind: "badge", badges: outcome.badges });
    setStamped(done);
    setSaving(false);
    setStep("reveal");
  };

  if (!isLoaded || !allowed) return <div style={{ minHeight: "100vh", background: "var(--bg)" }} />;

  const name = user?.fullName || user?.username || "Explorer";
  const thisYear = new Date().getFullYear();
  const yearChoices = Array.from({ length: thisYear - 1969 }, (_, i) => thisYear - i);
  const allDated = picked.every(c => years[c]);
  const count = stamped.length;

  const back = { interests: "welcome", parks: "interests", when: "parks" } as Partial<Record<Step, Step>>;
  const skip = step === "interests" ? () => setStep("parks") : step === "parks" || step === "when" ? () => setStep("reveal") : null;

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", display: "flex", flexDirection: "column", alignItems: "center", padding: "28px 24px 40px" }}>
      <div style={{ width: "100%", maxWidth: 760 }}>
        {/* Back · progress · Skip */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, height: 40 }}>
          <div style={{ width: 80 }}>
            {back[step] && (
              <button type="button" onClick={() => setStep(back[step]!)} style={textBtn}><ChevronLeft size={17} /> Back</button>
            )}
          </div>
          <div style={{ flex: 1, display: "flex", gap: 6 }}>
            {[0, 1, 2, 3].map(i => <span key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= SEGMENT[step] ? "var(--primary)" : "var(--hairline)" }} />)}
          </div>
          <div style={{ width: 80, textAlign: "right" }}>
            {skip && <button type="button" onClick={skip} style={{ ...textBtn, color: "var(--ink-mute)" }}>Skip</button>}
          </div>
        </div>

        {step === "welcome" && (
          <Screen title="Here's your passport." sub="It's empty for now. Three quick steps and it's yours.">
            <div className="pq-ob-tilt" style={{ maxWidth: 560, margin: "0 auto" }}>
              <Passport name={name} username={user?.username ?? null} avatarUrl={user?.imageUrl ?? null} userId={user?.id} stamped={0} />
            </div>
            <Primary onClick={() => setStep("interests")}>Let&apos;s go</Primary>
          </Screen>
        )}

        {step === "interests" && (
          <Screen title="What are you into?" sub="Step 1 of 3 · Pick as many as you like. They shape Picked for you on Explore.">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10 }}>
              {INTERESTS.map(i => {
                const on = interests.has(i.id);
                return (
                  <button key={i.id} type="button" role="checkbox" aria-checked={on} onClick={() => setInterests(s => { const n = new Set(s); if (on) n.delete(i.id); else n.add(i.id); return n; })} style={{
                    textAlign: "left", cursor: "pointer", fontFamily: "inherit", borderRadius: 18, padding: 14, display: "flex", flexDirection: "column", gap: 10,
                    background: on ? "color-mix(in srgb, var(--visited) 10%, var(--surface))" : "var(--surface)", border: on ? "1.5px solid var(--visited)" : "0.5px solid var(--hairline)",
                  }}>
                    <span style={{ width: 40, height: 40, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", background: on ? "var(--visited)" : "var(--surface-alt)" }}>
                      <LineIcon name={i.icon} size={20} color={on ? "#FFFBF1" : "var(--ink-soft)"} />
                    </span>
                    <span>
                      <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>{i.label}</span>
                      <span style={{ display: "block", fontSize: 13, color: "var(--ink-mute)", marginTop: 2 }}>{i.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <Primary disabled={interests.size === 0} onClick={saveAndNext}>{interests.size ? "Continue" : "Pick at least one"}</Primary>
          </Screen>
        )}

        {step === "parks" && (
          <Screen title="Been anywhere already?" sub="Step 2 of 3 · Tick the parks you've visited. You can add the rest later from Log a visit.">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 10 }}>
              {parks.map(p => {
                const on = picked.includes(p.park_code);
                const img = npsSized(p.image_url, 500);
                return (
                  <button key={p.park_code} type="button" role="checkbox" aria-checked={on} onClick={() => setPicked(s => (on ? s.filter(c => c !== p.park_code) : [...s, p.park_code]))} style={{
                    position: "relative", aspectRatio: "1 / 1.05", borderRadius: 16, overflow: "hidden", border: 0, padding: 0, cursor: "pointer", background: "var(--surface-alt)", fontFamily: "inherit", textAlign: "left",
                  }}>
                    {img && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
                    )}
                    <span style={{ position: "absolute", inset: 0, background: "linear-gradient(transparent 40%, rgba(0,0,0,0.62))" }} />
                    {on && <span style={{ position: "absolute", inset: 0, borderRadius: 16, border: "3px solid var(--visited)" }} />}
                    <span style={{ position: "absolute", top: 8, right: 8, width: 24, height: 24, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", border: `1.5px solid ${on ? "var(--visited)" : "rgba(255,251,241,0.85)"}`, background: on ? "var(--visited)" : "rgba(0,0,0,0.15)" }}>
                      {on && <Check size={14} strokeWidth={3} color="#FFFBF1" />}
                    </span>
                    <span style={{ position: "absolute", left: 11, right: 11, bottom: 10, fontSize: 14, fontWeight: 800, color: "#FFFBF1" }}>{shortPark(p.name)}</span>
                  </button>
                );
              })}
            </div>
            <div style={{ textAlign: "center", fontSize: 14, color: "var(--ink-mute)", marginTop: 14 }}>{picked.length ? `${picked.length} ${picked.length === 1 ? "park" : "parks"} selected` : "None yet"}</div>
            {picked.length
              ? <Primary onClick={() => setStep("when")}>Next · {picked.length} {picked.length === 1 ? "park" : "parks"}</Primary>
              : <Primary onClick={() => setStep("reveal")}>Skip for now</Primary>}
          </Screen>
        )}

        {step === "when" && (
          <Screen title="Roughly when?" sub="Step 3 of 3 · A rough year is fine. Add dates, photos and notes later.">
            <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 560, margin: "0 auto" }}>
              {picked.map(code => {
                const p = parks.find(x => x.park_code === code);
                if (!p) return null;
                return (
                  <div key={code} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 16, background: "var(--surface)", border: "0.5px solid var(--hairline)" }}>
                    <span style={{ flex: 1, fontSize: 15.5, fontWeight: 700, color: "var(--ink)" }}>{shortPark(p.name)}</span>
                    <select value={years[code] ?? ""} onChange={e => setYears(y => ({ ...y, [code]: Number(e.target.value) }))} aria-label={`Year you visited ${p.name}`} style={{ height: 38, borderRadius: 12, padding: "0 10px", fontSize: 15, fontFamily: "inherit", color: "var(--ink)", background: "var(--bg)", border: "0.5px solid var(--hairline)" }}>
                      <option value="" disabled>Year</option>
                      {yearChoices.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                );
              })}
            </div>
            <Primary disabled={!allDated || saving} onClick={stamp}>{saving ? "Stamping…" : allDated ? `Stamp ${picked.length} ${picked.length === 1 ? "park" : "parks"}` : "Pick a year for each park"}</Primary>
          </Screen>
        )}

        {step === "reveal" && (
          <Screen title={count ? `Your passport has ${count} ${count === 1 ? "stamp" : "stamps"}` : "Your passport is ready"} sub="Add dates, photos and notes later from Passport.">
            <div style={{ position: "relative", maxWidth: 560, margin: "0 auto" }}>
              <Passport name={name} username={user?.username ?? null} avatarUrl={user?.imageUrl ?? null} userId={user?.id} stamped={stamped.filter(c => npIndex.has(c)).length} />
              <div style={{ position: "absolute", left: 0, right: 0, bottom: -34, display: "flex", justifyContent: "center", gap: 6 }}>
                {stamped.slice(0, 3).map((code, i) => {
                  const p = parks.find(x => x.park_code === code);
                  return p ? (
                    <span key={code} className="pq-ob-slam" style={{ animationDelay: `${300 + i * 220}ms`, ["--rot" as string]: `${[-8, 5, -3][i]}deg` } as React.CSSProperties}>
                      <ParkStamp parkCode={code} name={p.name} states={p.states} colorIdx={npIndex.get(code) ?? 0} size={92} rotated={false} idSuffix="-ob" />
                    </span>
                  ) : null;
                })}
              </div>
            </div>
            <div style={{ height: 30 }} />
            <Primary onClick={finish}>Start exploring</Primary>
          </Screen>
        )}
      </div>
      <style>{`
        @keyframes pqObTilt { from { transform: perspective(900px) rotateX(28deg) translateY(30px); opacity: 0 } to { transform: none; opacity: 1 } }
        .pq-ob-tilt { animation: pqObTilt 700ms cubic-bezier(.2,.8,.3,1) both }
        @keyframes pqObSlam { 0% { opacity: 0; transform: scale(1.9) rotate(calc(var(--rot) - 10deg)) } 60% { opacity: 1; transform: scale(0.94) rotate(var(--rot)) } 100% { opacity: 1; transform: scale(1) rotate(var(--rot)) } }
        .pq-ob-slam { display: inline-block; animation: pqObSlam 480ms cubic-bezier(.4,0,.6,1) both }
        @media (prefers-reduced-motion: reduce) { .pq-ob-tilt, .pq-ob-slam { animation: none } }
      `}</style>
    </div>
  );
}

function Screen({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div style={{ marginTop: 36 }}>
      <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: -1, color: "var(--ink)", textAlign: "center", margin: 0 }}>{title}</h1>
      <p style={{ fontSize: 16, color: "var(--ink-soft)", textAlign: "center", margin: "8px 0 28px" }}>{sub}</p>
      {children}
    </div>
  );
}

function Primary({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "center", marginTop: 28 }}>
      <button type="button" disabled={disabled} onClick={onClick} style={{
        minWidth: 280, height: 52, padding: "0 28px", borderRadius: 26, border: "none", cursor: disabled ? "default" : "pointer", fontFamily: "inherit",
        fontSize: 16, fontWeight: 800, background: disabled ? "var(--surface-alt)" : "var(--primary)", color: disabled ? "var(--ink-mute)" : "#FFFBF1",
      }}>{children}</button>
    </div>
  );
}

function Passport({ name, username, avatarUrl, userId, stamped }: { name: string; username: string | null; avatarUrl: string | null; userId?: string; stamped: number }) {
  const nationalParks = useNationalParkCount();
  const joined = useMemo(() => new Date().toISOString(), []);
  const [mrz1, mrz2] = passportMrz({ name, userId, joinedAt: joined, username, stamped });
  return (
    <PassportCard
      avatarUrl={avatarUrl}
      name={name}
      username={username}
      microprint={passportMicroprint({ name, firstVisit: null, joinedAt: joined, stamped, total: nationalParks })}
      stats={[{ label: "National Parks", value: String(stamped), of: String(nationalParks) }, { label: "Park Areas", value: String(stamped) }, { label: "Badges", value: "0" }]}
      ticksFilled={stamped}
      ticksTotal={nationalParks}
      mrzLine1={mrz1}
      mrzLine2={mrz2}
    />
  );
}

const textBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 2, background: "none", border: 0, padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 600, color: "var(--ink)" };

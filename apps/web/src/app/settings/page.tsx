"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useClerk, useUser } from "@clerk/nextjs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Bell, ChevronRight, FileText, Globe, Heart, LifeBuoy, Lock, Map as MapIcon, Palette as PaletteIcon, Ruler, Share, Shield,
  ShieldCheck, Sparkles, UserRound, Users,
} from "lucide-react";
import {
  DEFAULT_NOTIFICATION_PREFERENCES, DEFAULT_PRIVACY_PREFERENCES,
  type MapShow, type MapView, type NotificationPreferences, type PrivacyPreferences, type UserPreferences,
} from "@parkquest/types";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { Avatar } from "@/components/PostCard";
import { useToast } from "@/components/ToastProvider";
import { useTheme, type Palette, type ThemeMode } from "@/components/ThemeProvider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import EditProfileDialog from "@/components/EditProfileDialog";
import { Group, Pill, RadioRow, Row, SwitchRow, settingsCss } from "@/components/settings/kit";
import { SignInSecurity } from "@/components/settings/SignInSecurity";
import { PARK_TYPES, DEFAULT_PARK_TYPES, WEB_DEFAULT_MAP_VIEW } from "@/components/desktop/MapParkTypesControl";
import { getDefaultVisibility, setDefaultVisibility, type DefaultVisibility } from "@/lib/settings";
import { setTemperatureUnit, useTemperatureUnit } from "@/lib/temperature.client";
import { setDistanceUnit, useDistanceUnit } from "@/lib/distance.client";
import { DISTANCE_UNIT_LABEL, TEMP_UNIT_LABEL, type DistanceUnit, type TempUnit } from "@parkquest/types";
import { interestList, loadInterests, openInterestsDialog, type InterestsState } from "@/lib/interests.client";
import { browserPushState, enableWebPush, forgetWebPush, type BrowserPush } from "@/lib/webPush.client";

// Settings on the web (v2.1 redesign, session 38): the app's Settings sheet as
// a full page. The app's hub groups are the left column (Appearance; Profile
// and Sign-in & security; Privacy & moderation and Notifications;
// Interests and Default map view; Help), and the chosen page is on the
// right (?s=…). Privacy, Notifications and Default map view save to
// /api/preferences, the same settings the app uses, so they follow you
// between the phone and the web.

type Section = "appearance" | "profile" | "security" | "privacy" | "notifications" | "map" | "units" | "help";

const NAV: { group: string; items: { s: Section | "interests"; label: string; Icon: typeof Bell }[] }[] = [
  { group: "", items: [{ s: "appearance", label: "Appearance", Icon: PaletteIcon }] },
  { group: "Account", items: [{ s: "profile", label: "Profile", Icon: UserRound }, { s: "security", label: "Sign-in & security", Icon: ShieldCheck }] },
  { group: "Privacy", items: [{ s: "privacy", label: "Privacy & moderation", Icon: Shield }, { s: "notifications", label: "Notifications", Icon: Bell }] },
  { group: "Preferences", items: [{ s: "interests", label: "Interests", Icon: Sparkles }, { s: "map", label: "Default map view", Icon: MapIcon }, { s: "units", label: "Units", Icon: Ruler }] },
  { group: "Help", items: [{ s: "help", label: "Help & feedback", Icon: LifeBuoy }] },
];
const TITLES: Record<Section, string> = {
  appearance: "Appearance", profile: "Profile", security: "Sign-in & security", privacy: "Privacy & moderation",
  notifications: "Notifications", map: "Default map view", units: "Units", help: "Help & feedback",
};

const PALETTES: { id: Palette; label: string; color: string }[] = [
  { id: "forest", label: "Forest", color: "#1F3D2E" },
  { id: "canyon", label: "Canyon", color: "#7B3A1F" },
  { id: "glacier", label: "Glacier", color: "#2D4F66" },
  { id: "dusk", label: "Dusk", color: "#3A2E5C" },
];
const MODES: { mode: ThemeMode; label: string }[] = [
  { mode: "light", label: "Light" }, { mode: "dark", label: "Dark" }, { mode: "system", label: "Automatic" },
];

const INVITE_URL = "https://parkquest.me/download";

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsContent />
    </Suspense>
  );
}

function SettingsContent() {
  const { isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("s") as Section | null;
  const section: Section = raw && raw in TITLES ? raw : "appearance";
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);

  useEffect(() => {
    if (isLoaded && !isSignedIn) router.replace("/sign-in?redirect=/settings");
  }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    if (!isSignedIn) return;
    fetch("/api/preferences").then(r => (r.ok ? r.json() : null)).then(p => {
      setPrefs(p ?? { notifications: DEFAULT_NOTIFICATION_PREFERENCES, map_view: null, privacy: DEFAULT_PRIVACY_PREFERENCES });
    }).catch(() => {});
  }, [isSignedIn]);

  const go = (s: Section) => router.replace(`${pathname}?s=${s}`, { scroll: false });

  return (
    <DesktopShell>
      <style>{settingsCss}</style>
      <div style={{ padding: "28px 32px 64px", maxWidth: 1000, margin: "0 auto" }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>Your account</div>
        <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.9, color: "var(--ink)", margin: "2px 0 24px" }}>Settings</h1>
        <div style={{ display: "flex", gap: 32, alignItems: "flex-start", flexWrap: "wrap" }}>
          <nav aria-label="Settings" style={{ flex: "0 0 230px", position: "sticky", top: 20 }}>
            {NAV.map(g => (
              <div key={g.group || "top"} style={{ marginBottom: 14 }}>
                {g.group && <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-mute)", margin: "0 10px 4px" }}>{g.group}</div>}
                {g.items.map(it => {
                  const on = it.s === section;
                  return (
                    <button
                      key={it.s}
                      type="button"
                      aria-current={on ? "page" : undefined}
                      onClick={() => (it.s === "interests" ? openInterestsDialog() : go(it.s))}
                      className="pq-set-nav"
                      style={{
                        display: "flex", alignItems: "center", gap: 10, width: "100%", height: 38, padding: "0 10px", borderRadius: 10, border: 0, cursor: "pointer",
                        fontFamily: "inherit", fontSize: 14.5, fontWeight: on ? 700 : 500, textAlign: "left",
                        background: on ? "color-mix(in srgb, var(--primary) 11%, transparent)" : "transparent", color: on ? "var(--ink)" : "var(--ink-soft)",
                      }}
                    >
                      <it.Icon size={17} strokeWidth={2} />
                      {it.label}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <main style={{ flex: "1 1 420px", minWidth: 0, maxWidth: 600 }}>
            <h2 style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5, color: "var(--ink)", margin: "0 0 18px" }}>{TITLES[section]}</h2>
            {section === "appearance" && <AppearanceSection />}
            {section === "profile" && <ProfileSection />}
            {section === "security" && <SignInSecurity />}
            {section === "privacy" && <PrivacySection prefs={prefs} setPrefs={setPrefs} />}
            {section === "notifications" && <NotificationsSection prefs={prefs} setPrefs={setPrefs} />}
            {section === "map" && <MapViewSection prefs={prefs} setPrefs={setPrefs} />}
            {section === "units" && <UnitsSection />}
            {section === "help" && <HelpSection />}
          </main>
        </div>
      </div>
      <style>{`.pq-set-nav:hover { background: color-mix(in srgb, var(--primary) 6%, transparent) }`}</style>
    </DesktopShell>
  );
}

// ── Saving preferences ───────────────────────────────────────────────────────

type PrefsProps = { prefs: UserPreferences | null; setPrefs: React.Dispatch<React.SetStateAction<UserPreferences | null>> };

function useSavePrefs(setPrefs: PrefsProps["setPrefs"]) {
  const { toast } = useToast();
  return useCallback(async (update: { privacy?: Partial<PrivacyPreferences>; notifications?: Partial<NotificationPreferences>; map_view?: MapView }) => {
    let before: UserPreferences | null = null;
    setPrefs(p => {
      before = p;
      if (!p) return p;
      return {
        ...p,
        privacy: { ...p.privacy, ...update.privacy },
        notifications: { ...p.notifications, ...update.notifications },
        map_view: update.map_view ?? p.map_view,
      };
    });
    try {
      const res = await fetch("/api/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(update) });
      if (!res.ok) throw new Error();
    } catch {
      setPrefs(before);
      toast("Could not save that. Try again.", "error");
    }
  }, [setPrefs, toast]);
}

// ── Appearance ───────────────────────────────────────────────────────────────

function AppearanceSection() {
  const { mode, setMode, palette, setPalette } = useTheme();
  return (
    <>
      <Group title="Mode">
        {MODES.map(m => <RadioRow key={m.mode} label={m.label} sub={m.mode === "system" ? "Matches your device" : undefined} checked={mode === m.mode} onClick={() => setMode(m.mode)} />)}
      </Group>
      <Group title="Theme">
        {PALETTES.map(p => (
          <RadioRow key={p.id} label={p.label} checked={palette === p.id} onClick={() => setPalette(p.id)}
            icon={<span style={{ width: 22, height: 22, borderRadius: 11, background: p.color, border: "1px solid rgba(255,255,255,0.4)" }} />} />
        ))}
      </Group>
    </>
  );
}

// ── Units ────────────────────────────────────────────────────────────────────

// Temperature and distance, on their own page as in the app (Dan, Dec 26).
function UnitsSection() {
  const tempUnit = useTemperatureUnit();
  const distanceUnit = useDistanceUnit();
  return (
    <>
      {/* °F or °C for forecasts and Great in {month}, as in the app. Kept in this browser. */}
      <Group title="Temperature">
        {(["F", "C"] as TempUnit[]).map(u => (
          <RadioRow key={u} label={TEMP_UNIT_LABEL[u]} checked={tempUnit === u} onClick={() => setTemperatureUnit(u)} />
        ))}
      </Group>
      {/* Miles and feet, or kilometers and meters, for how far a park is and hike stats, as in the app. Kept in this browser. */}
      <Group title="Distance">
        {(["mi", "km"] as DistanceUnit[]).map(u => (
          <RadioRow key={u} label={DISTANCE_UNIT_LABEL[u]} checked={distanceUnit === u} onClick={() => setDistanceUnit(u)} />
        ))}
      </Group>
    </>
  );
}

// ── Profile ──────────────────────────────────────────────────────────────────

function ProfileSection() {
  const { user } = useUser();
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [bio, setBio] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/profile").then(r => (r.ok ? r.json() : null)).then(d => setBio(d?.bio ?? "")).catch(() => setBio(""));
  }, [editOpen]);
  const name = user?.fullName || user?.username || "Explorer";
  return (
    <>
      <Group>
        <div style={{ display: "flex", alignItems: "center", gap: 14, padding: 16 }}>
          <Avatar url={user?.imageUrl} name={name} size={60} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
            <div style={{ fontSize: 14, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{user?.username}</div>
            {bio && <div style={{ fontSize: 14, lineHeight: "19px", color: "var(--ink-soft)", marginTop: 4 }}>{bio}</div>}
          </div>
          <Pill onClick={() => setEditOpen(true)}>Edit profile</Pill>
        </div>
        {user?.username && <Row label="View your profile" sub="How other people see you" onClick={() => router.push(`/u/${user.username}`)} />}
      </Group>
      <Group title="Email" note="Sign-in codes and account email go here.">
        <Row label={user?.primaryEmailAddress?.emailAddress ?? "No email"} sub={user?.primaryEmailAddress?.verification?.status === "verified" ? "Verified" : undefined} value={<Pill onClick={() => setEditOpen(true)}>Change</Pill>} />
      </Group>
      <EditProfileDialog open={editOpen} onOpenChange={setEditOpen} onSaved={() => { void user?.reload(); }} />
    </>
  );
}

// ── Privacy & moderation ─────────────────────────────────────────────────────

interface Report { id: number; target_type: string; reason: string; status: string; created_at: string | null }
interface BlockedUser { clerk_user_id: string; username: string | null; display_name: string | null; avatar_url: string | null }
const REASONS: Record<string, string> = {
  spam: "Spam", harassment: "Harassment", inappropriate: "Inappropriate content", impersonation: "Impersonation",
  misleading: "Misleading or fake account", blocked: "Blocked", other: "Other",
};
const STATUSES: Record<string, string> = { open: "Pending review", actioned: "Actioned", dismissed: "Dismissed" };

function PrivacySection({ prefs, setPrefs }: PrefsProps) {
  const { toast } = useToast();
  const save = useSavePrefs(setPrefs);
  const [vis, setVis] = useState<DefaultVisibility | null>(null);
  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [askPrivate, setAskPrivate] = useState(false);
  const [withdraw, setWithdraw] = useState<Report | null>(null);

  useEffect(() => {
    setVis(getDefaultVisibility());
    fetch("/api/blocks").then(r => (r.ok ? r.json() : [])).then(setBlocked).catch(() => setBlocked([]));
    fetch("/api/reports").then(r => (r.ok ? r.json() : [])).then(setReports).catch(() => setReports([]));
  }, []);

  const p = prefs?.privacy;
  const isPrivate = p?.private_profile === true;
  const visOptions: { v: DefaultVisibility; label: string; sub: string; Icon: typeof Globe }[] = [
    { v: "public", label: "Public", Icon: Globe, sub: isPrivate ? "Only your friends while your profile is private" : "Anyone on ParkQuest, and public park pages" },
    { v: "friends", label: "Friends", Icon: Users, sub: "Your friends' feeds" },
    { v: "private", label: "Private", Icon: Lock, sub: "Only you. Never posted to the feed" },
  ];

  const unblock = async (u: BlockedUser) => {
    const res = await fetch(`/api/blocks?userId=${encodeURIComponent(u.clerk_user_id)}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) { toast("Could not unblock. Try again.", "error"); return; }
    setBlocked(prev => prev?.filter(b => b.clerk_user_id !== u.clerk_user_id) ?? prev);
    toast(`Unblocked ${u.display_name ?? `@${u.username}`}`);
  };

  const withdrawReport = async (r: Report) => {
    const res = await fetch(`/api/reports?id=${r.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) { toast("Could not withdraw it. Try again.", "error"); return; }
    setReports(prev => prev?.filter(x => x.id !== r.id) ?? prev);
  };

  return (
    <>
      <Group title="Who sees new visits" note="The default for new visits. You can change it on any visit.">
        {visOptions.map(o => (
          <RadioRow key={o.v} label={o.label} sub={o.sub} icon={<o.Icon size={17} strokeWidth={2} />} checked={vis === o.v} onClick={() => { setVis(o.v); setDefaultVisibility(o.v); }} />
        ))}
      </Group>

      <Group title="Profile">
        {!p ? <Row label="Loading…" /> : [
          <SwitchRow key="private" label="Private profile"
            sub="Only friends see your stamps, journal, badges and posts, Public ones included. Everyone else sees your passport card."
            checked={p.private_profile} onChange={v => (v ? setAskPrivate(true) : save({ privacy: { private_profile: false } }))} />,
          <SwitchRow key="suggest" label="Suggest me to others" sub="Show up in People you may know."
            checked={p.suggest_me} onChange={v => save({ privacy: { suggest_me: v } })} />,
          <SwitchRow key="activity" label="Show friends my activity" sub={"“In Zion now” and your latest visit on your friends' lists."}
            checked={p.show_activity} onChange={v => save({ privacy: { show_activity: v } })} />,
        ]}
      </Group>

      <Group title="Blocked">
        {blocked === null ? <Row label="Loading…" /> : blocked.length === 0 ? (
          <Row label="No one" sub="Block someone from their profile or a post's ··· menu." />
        ) : blocked.map(u => {
          const name = u.display_name ?? u.username ?? "Explorer";
          return (
            <Row key={u.clerk_user_id} icon={<Avatar url={u.avatar_url} name={name} size={36} />} label={name} sub={u.username ? `@${u.username}` : undefined}
              value={<Pill onClick={() => unblock(u)}>Unblock</Pill>} />
          );
        })}
      </Group>

      <Group title="Your reports">
        {reports === null ? <Row label="Loading…" /> : reports.length === 0 ? (
          <Row label="You haven't reported anything." />
        ) : reports.map(r => (
          <Row key={r.id}
            label={`${r.target_type === "post" ? "A post" : r.target_type === "comment" ? "A comment" : "A person"} · ${REASONS[r.reason] ?? r.reason}`}
            sub={[STATUSES[r.status] ?? r.status, r.created_at ? new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null].filter(Boolean).join(" · ")}
            value={r.status === "open" ? <Pill onClick={() => setWithdraw(r)}>Withdraw</Pill> : undefined} />
        ))}
      </Group>

      <ConfirmDialog
        open={askPrivate}
        onOpenChange={setAskPrivate}
        title="Make your profile private?"
        body="Only friends will see your stamps, journal, badges and posts, including ones set to Public. Everyone else sees your passport card."
        confirmLabel="Make private"
        onConfirm={() => save({ privacy: { private_profile: true } })}
      />
      <ConfirmDialog
        open={!!withdraw}
        onOpenChange={o => { if (!o) setWithdraw(null); }}
        title="Withdraw this report?"
        body={withdraw?.target_type === "post" ? "The post can show in your feed again." : undefined}
        confirmLabel="Withdraw"
        destructive
        onConfirm={() => { if (withdraw) withdrawReport(withdraw); }}
      />
    </>
  );
}

// ── Notifications ────────────────────────────────────────────────────────────

const NOTIF_GROUPS: { title: string; rows: { key: keyof NotificationPreferences; label: string; sub?: string }[] }[] = [
  { title: "Friends", rows: [{ key: "friend_requests", label: "Friend requests", sub: "When someone wants to connect" }] },
  { title: "Your posts", rows: [{ key: "likes", label: "Likes" }, { key: "comments", label: "Comments" }] },
  { title: "Achievements", rows: [{ key: "badges", label: "Badges", sub: "New badges as you earn them" }] },
];

function NotificationsSection({ prefs, setPrefs }: PrefsProps) {
  const save = useSavePrefs(setPrefs);
  const [browser, setBrowser] = useState<BrowserPush>("unsupported");
  useEffect(() => { setBrowser(browserPushState()); }, []);
  const n = prefs?.notifications;
  const browserLine = browser === "granted" ? "Allowed in this browser"
    : browser === "denied" ? "Blocked in this browser's settings"
    : browser === "default" ? "Not turned on in this browser yet"
    : "This browser can't show notifications";

  return (
    <>
      <Group note="These follow your account, so they apply to the ParkQuest app on your phone too.">
        {!n ? <Row label="Loading…" /> : (
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px" }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>Push notifications</span>
              <span style={{ display: "block", fontSize: 13, color: browser === "denied" ? "#E5484D" : "var(--ink-mute)", marginTop: 1 }}>{browserLine}</span>
            </span>
            {browser === "default" && n.push && <Pill tone="primary" onClick={async () => setBrowser(await enableWebPush())}>Turn on here</Pill>}
            <SwitchToggle checked={n.push} onChange={v => save({ notifications: { push: v } })} />
          </div>
        )}
      </Group>
      {n && NOTIF_GROUPS.map(g => (
        <Group key={g.title} title={g.title}>
          {g.rows.map(r => (
            <SwitchRow key={r.key} label={r.label} sub={r.sub} checked={n[r.key]} disabled={!n.push} onChange={v => save({ notifications: { [r.key]: v } })} />
          ))}
        </Group>
      ))}
    </>
  );
}

function SwitchToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label="Push notifications" onClick={() => onChange(!checked)}
      style={{ width: 51, height: 31, borderRadius: 16, border: 0, padding: 2, cursor: "pointer", flexShrink: 0, background: checked ? "var(--primary)" : "var(--hairline)", transition: "background 160ms" }}>
      <span style={{ display: "block", width: 27, height: 27, borderRadius: 14, background: "#FFFFFF", boxShadow: "0 1px 3px rgba(0,0,0,0.25)", transform: `translateX(${checked ? 20 : 0}px)`, transition: "transform 160ms ease" }} />
    </button>
  );
}

// ── Default map view ─────────────────────────────────────────────────────────

const SHOWS: { show: MapShow; label: string; sub: string }[] = [
  { show: "all", label: "All", sub: "Every park on the map" },
  { show: "visited", label: "Visited", sub: "Parks you've been to" },
  { show: "bucket_list", label: "Bucket list", sub: "Parks you want to see" },
  { show: "to_go", label: "To go", sub: "Parks you haven't been to" },
];

function mapViewLine(types: string[]) {
  if (types.length === PARK_TYPES.length) return "All Park Areas";
  if (types.length === 1) return PARK_TYPES.find(t => t.key === types[0])?.label ?? "1 park type";
  return `${types.length} park types`;
}

function MapViewSection({ prefs, setPrefs }: PrefsProps) {
  const save = useSavePrefs(setPrefs);
  const [parks, setParks] = useState<{ is_national_park: boolean; designation?: string | null }[]>([]);
  useEffect(() => { fetch("/api/parks").then(r => (r.ok ? r.json() : [])).then(setParks).catch(() => {}); }, []);
  const counts = useMemo(() => Object.fromEntries(PARK_TYPES.map(t => [t.key, parks.filter(t.match).length])), [parks]);
  const total = PARK_TYPES.reduce((n, t) => n + (counts[t.key] ?? 0), 0);
  if (!prefs) return <Group><Row label="Loading…" /></Group>;
  // Never saved: what the web map opens on (every park type).
  const view = prefs.map_view ?? WEB_DEFAULT_MAP_VIEW;
  const all = view.park_types.length === PARK_TYPES.length;
  const setTypes = (types: string[]) => save({ map_view: { show: view.show, park_types: types } });
  const toggle = (key: string) => {
    const on = view.park_types.includes(key);
    if (on && view.park_types.length === 1) return; // at least one stays on
    setTypes(on ? view.park_types.filter(k => k !== key) : PARK_TYPES.map(t => t.key).filter(k => k === key || view.park_types.includes(k)));
  };
  return (
    <>
      <p style={{ fontSize: 14.5, lineHeight: "20px", color: "var(--ink-soft)", margin: "-6px 4px 18px" }}>
        The map opens like this. You can still change it on the map anytime.
      </p>
      <Group title="Show">
        {SHOWS.map(s => <RadioRow key={s.show} label={s.label} sub={s.sub} checked={view.show === s.show} onClick={() => save({ map_view: { show: s.show, park_types: view.park_types } })} />)}
      </Group>
      <Group title="Park types" right={<span style={{ fontSize: 13.5, color: "var(--ink-mute)" }}>{mapViewLine(view.park_types)}</span>} note="At least one type stays on.">
        <Row label="All Park Areas" value={total ? String(total) : undefined} chevron={false}
          icon={<CheckBox on={all} />}
          onClick={() => setTypes(all ? [...DEFAULT_PARK_TYPES] : PARK_TYPES.map(t => t.key))} />
        {PARK_TYPES.map(t => (
          <Row key={t.key} label={t.label} value={counts[t.key] != null ? String(counts[t.key]) : undefined} chevron={false}
            icon={<CheckBox on={view.park_types.includes(t.key)} />} onClick={() => toggle(t.key)} />
        ))}
      </Group>
    </>
  );
}

function CheckBox({ on }: { on: boolean }) {
  return (
    <span aria-hidden style={{ width: 22, height: 22, borderRadius: 7, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", border: `1.5px solid ${on ? "var(--visited)" : "var(--hairline)"}`, background: on ? "var(--visited)" : "transparent", color: "#FFFFFF" }}>
      {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}
    </span>
  );
}

// ── Help ─────────────────────────────────────────────────────────────────────

function HelpSection() {
  const router = useRouter();
  const { toast } = useToast();
  const { signOut } = useClerk();
  const [interests, setInterests] = useState<InterestsState | null>(null);
  useEffect(() => { loadInterests().then(setInterests).catch(() => {}); }, []);
  const invite = async () => {
    const text = `I've been using ParkQuest to log my national park trips. Come join me: ${INVITE_URL}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast("Invite link copied"); }
    } catch { /* dismissed */ }
  };
  return (
    <>
      <Group>
        <Row icon={<LifeBuoy size={18} color="var(--ink-soft)" />} label="Contact & feedback" sub="Report a problem or suggest something" onClick={() => router.push("/support")} />
        <Row icon={<Share size={18} color="var(--ink-soft)" />} label="Invite a friend" sub="Share a link to ParkQuest" onClick={invite} chevron={false} />
        <Row icon={<Sparkles size={18} color="var(--ink-soft)" />} label="Interests" sub={interests?.saved?.length ? interestList(interests.saved) : "Pick what you're into"} onClick={() => openInterestsDialog()} />
      </Group>
      <Group>
        <Row icon={<FileText size={18} color="var(--ink-soft)" />} label="Terms" onClick={() => router.push("/terms")} />
        <Row icon={<Heart size={18} color="var(--ink-soft)" />} label="Privacy" onClick={() => router.push("/privacy")} />
      </Group>
      <p style={{ fontSize: 13.5, color: "var(--ink-mute)", margin: "0 4px" }}>
        ParkQuest on the web · <button type="button" onClick={async () => { await forgetWebPush(); await signOut({ redirectUrl: "/" }); }} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, fontWeight: 700, color: "var(--primary)" }}>Sign out</button>
      </p>
      <p style={{ fontSize: 13.5, color: "var(--ink-mute)", margin: "10px 4px 0" }}>
        Get the iPhone app: <Link href="/download" style={{ color: "var(--primary)", fontWeight: 600 }}>parkquest.me/download</Link> <ChevronRight size={12} style={{ verticalAlign: "middle" }} />
      </p>
    </>
  );
}

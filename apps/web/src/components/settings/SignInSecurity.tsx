"use client";

import { useCallback, useEffect, useState } from "react";
import { useClerk, useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { Check, KeyRound, Laptop, Smartphone } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Group, Pill, Row, RowText } from "@/components/settings/kit";
import { pauseDraftSync } from "@/lib/drafts.client";
import { forgetWebPush } from "@/lib/webPush.client";

// Settings › Sign-in & security on the web (v2.1 redesign, session 38), the
// app's app/settings/security.tsx: Ways to sign in (Apple, Google, Password:
// connect, disconnect, set or change), Where you're signed in (Clerk's
// sessions, "This device", Sign out of other devices) and Account (Sign out,
// Delete account…). Disconnecting your only way in first asks for a password.

type Provider = "google" | "apple";
const NAME: Record<Provider, string> = { google: "Google", apple: "Apple" };

type Session = Awaited<ReturnType<NonNullable<ReturnType<typeof useUser>["user"]>["getSessions"]>>[number];

function deviceLabel(s: Session) {
  const a = s.latestActivity;
  if (a?.isMobile && a.deviceType) return a.deviceType;
  if (a?.browserName) return `${a.browserName}${a.deviceType ? ` on ${a.deviceType}` : ""}`;
  return a?.deviceType || "Unknown device";
}

const clerkMsg = (e: unknown) =>
  (e as { errors?: { longMessage?: string; message?: string }[] })?.errors?.[0]?.longMessage
  ?? (e instanceof Error ? e.message : "Something went wrong. Try again.");

export function SignInSecurity() {
  const { user } = useUser();
  const { signOut, session: current } = useClerk();
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState<Provider | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [thenDisconnect, setThenDisconnect] = useState<Provider | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [confirmOthers, setConfirmOthers] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteInput, setDeleteInput] = useState("");
  const [deleting, setDeleting] = useState(false);

  const hasPassword = user?.passwordEnabled === true;
  const account = (p: Provider) => user?.verifiedExternalAccounts.find(a => a.provider === p) ?? null;
  const ways = [account("apple"), account("google"), hasPassword].filter(Boolean).length;

  const loadSessions = useCallback(() => {
    user?.getSessions()
      .then(list => setSessions([...list].filter(s => s.status === "active")
        .sort((a, b) => (a.id === current?.id ? -1 : b.id === current?.id ? 1 : +b.lastActiveAt - +a.lastActiveAt))))
      .catch(() => setSessions([]));
  }, [user, current?.id]);
  useEffect(() => { loadSessions(); }, [loadSessions]);

  const disconnect = async (p: Provider) => {
    const acct = account(p);
    if (!acct) return;
    setBusy(p);
    try {
      await acct.destroy();
      await user?.reload();
      toast(`${NAME[p]} disconnected`);
    } catch (e) {
      toast(clerkMsg(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const onDisconnect = (p: Provider) => {
    // The only way in: set a password first.
    if (ways <= 1) { setThenDisconnect(p); setPwOpen(true); return; }
    setConfirmDisconnect(p);
  };

  const connect = async (p: Provider) => {
    if (!user) return;
    setBusy(p);
    try {
      sessionStorage.setItem("pq_link_return", "/settings?s=security");
      const acct = await user.createExternalAccount({
        strategy: p === "google" ? "oauth_google" : "oauth_apple",
        redirectUrl: `${window.location.origin}/account/link-callback`,
      });
      const url = acct.verification?.externalVerificationRedirectURL;
      if (!url) throw new Error("Could not start sign-in");
      window.location.href = url.href;
    } catch (e) {
      setBusy(null);
      toast(clerkMsg(e), "error");
    }
  };

  const closePw = () => { setPwOpen(false); setThenDisconnect(null); setPw(""); setPw2(""); setPwError(""); };

  const savePassword = async () => {
    if (!user) return;
    if (pw.length < 8) { setPwError("Use at least 8 characters."); return; }
    if (pw !== pw2) { setPwError("The passwords don't match."); return; }
    setPwBusy(true);
    try {
      await user.updatePassword({ newPassword: pw });
      const p = thenDisconnect;
      closePw();
      toast(hasPassword ? "Password changed" : "Password set");
      if (p) await disconnect(p);
    } catch (e) {
      setPwError(clerkMsg(e));
    } finally {
      setPwBusy(false);
    }
  };

  const signOutOthers = async () => {
    const others = (sessions ?? []).filter(s => s.id !== current?.id);
    try {
      await Promise.all(others.map(s => s.revoke()));
      toast(others.length === 1 ? "Signed out of 1 other device" : `Signed out of ${others.length} other devices`);
    } catch {
      toast("Could not sign out everywhere. Try again.", "error");
    }
    loadSessions();
  };

  const deleteAccount = async () => {
    if (!user || deleteInput !== user.username) return;
    setDeleting(true);
    // No draft may reach the server once the account is gone.
    const resumeDrafts = pauseDraftSync();
    try {
      const res = await fetch("/api/account", { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not delete your account");
      await signOut();
      router.replace("/");
    } catch (e) {
      resumeDrafts();
      toast(clerkMsg(e), "error");
      setDeleting(false);
    }
  };

  const email = user?.primaryEmailAddress?.emailAddress;
  const others = (sessions ?? []).filter(s => s.id !== current?.id);

  const provider = (p: Provider) => {
    const acct = account(p);
    return (
      <Row
        key={p}
        icon={<span style={tile}>{p === "google" ? <GoogleMark /> : <AppleMark />}</span>}
        label={NAME[p]}
        sub={acct ? <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Check size={13} strokeWidth={2.8} color="var(--visited)" /> {acct.emailAddress || "Connected"}</span> : "Not connected"}
        value={acct
          ? <Pill tone="danger" disabled={busy === p} onClick={() => onDisconnect(p)}>{busy === p ? "…" : "Disconnect"}</Pill>
          : <Pill disabled={busy === p} onClick={() => connect(p)}>{busy === p ? "…" : "Connect"}</Pill>}
      />
    );
  };

  return (
    <>
      <Group title="Ways to sign in" note={<>Keep at least one way to sign in.{email ? <> Your email for sign-in codes is {email}.</> : null}</>}>
        {provider("apple")}
        {provider("google")}
        <Row
          icon={<span style={tile}><KeyRound size={17} strokeWidth={2.1} /></span>}
          label="Password"
          sub={hasPassword ? <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Check size={13} strokeWidth={2.8} color="var(--visited)" /> Set</span> : "Not set. Add one to sign in with your email."}
          value={<Pill onClick={() => setPwOpen(true)}>{hasPassword ? "Change" : "Set password"}</Pill>}
        />
      </Group>

      <Group title="Where you're signed in">
        {sessions === null ? (
          <Row label="Loading…" />
        ) : sessions.map(s => {
          const place = [s.latestActivity?.city, s.latestActivity?.country].filter(Boolean).join(", ");
          const mobile = !!s.latestActivity?.isMobile;
          return (
            <Row
              key={s.id}
              icon={<span style={tile}>{mobile ? <Smartphone size={17} strokeWidth={2.1} /> : <Laptop size={17} strokeWidth={2.1} />}</span>}
              label={<>{deviceLabel(s)}{s.id === current?.id && <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 700, color: "var(--visited)" }}>This device</span>}</>}
              sub={[place, s.id === current?.id ? "Active now" : `Last active ${new Date(s.lastActiveAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`].filter(Boolean).join(" · ")}
            />
          );
        })}
        {others.length > 0 && <Row label="Sign out of other devices" tone="danger" chevron={false} onClick={() => setConfirmOthers(true)} />}
      </Group>

      <Group title="Account" note="Deleting your account removes your profile, visits, photos, posts, comments, friends and badges. It can't be undone.">
        <Row label="Sign out" chevron={false} onClick={async () => { await forgetWebPush(); await signOut({ redirectUrl: "/" }); }} />
        <Row label="Delete account…" tone="danger" chevron={false} onClick={() => setDeleteOpen(true)} />
      </Group>

      <ConfirmDialog
        open={confirmDisconnect !== null}
        onOpenChange={o => { if (!o) setConfirmDisconnect(null); }}
        title={`Disconnect ${confirmDisconnect ? NAME[confirmDisconnect] : ""}?`}
        body={`Sign in with ${confirmDisconnect ? NAME[confirmDisconnect] : ""} will stop working for this account.`}
        confirmLabel="Disconnect"
        destructive
        onConfirm={() => { if (confirmDisconnect) disconnect(confirmDisconnect); }}
      />
      <ConfirmDialog
        open={confirmOthers}
        onOpenChange={setConfirmOthers}
        title="Sign out of other devices?"
        body={`You'll stay signed in here. ${others.length === 1 ? "One other device" : `${others.length} other devices`} will need to sign in again.`}
        confirmLabel="Sign out"
        destructive
        onConfirm={signOutOthers}
      />

      <Dialog open={pwOpen} onOpenChange={o => { if (!o) closePw(); }}>
        <DialogContent showCloseButton={false} className="rounded-[22px] border-[var(--hairline)] bg-[var(--surface)] p-[22px] sm:max-w-[400px]">
          <DialogTitle style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", margin: 0 }}>{hasPassword ? "Change password" : "Set a password"}</DialogTitle>
          <DialogDescription style={{ fontSize: 14, color: "var(--ink-soft)", margin: 0 }}>
            {thenDisconnect ? `${NAME[thenDisconnect]} is your only way in. Set a password first, then it's disconnected.` : "At least 8 characters."}
          </DialogDescription>
          <input type="password" autoComplete="new-password" placeholder="New password" value={pw} onChange={e => { setPw(e.target.value); setPwError(""); }} style={input} />
          <input type="password" autoComplete="new-password" placeholder="Confirm password" value={pw2} onChange={e => { setPw2(e.target.value); setPwError(""); }} onKeyDown={e => { if (e.key === "Enter") savePassword(); }} style={input} />
          {pwError && <div style={{ fontSize: 13, color: "#E5484D" }}>{pwError}</div>}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={closePw} style={btn(false)}>Cancel</button>
            <button type="button" disabled={pwBusy || !pw || !pw2} onClick={savePassword} style={{ ...btn(true), opacity: pwBusy || !pw || !pw2 ? 0.5 : 1 }}>{pwBusy ? "Saving…" : "Save"}</button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={o => { if (!o && !deleting) { setDeleteOpen(false); setDeleteInput(""); } }}>
        <DialogContent showCloseButton={false} className="rounded-[22px] border-[var(--hairline)] bg-[var(--surface)] p-[22px] sm:max-w-[400px]">
          <DialogTitle style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", margin: 0 }}>Delete your account?</DialogTitle>
          <DialogDescription style={{ fontSize: 14, lineHeight: 1.5, color: "var(--ink-soft)", margin: 0 }}>
            Your profile, visits, photos, posts, comments, friends and badges are deleted for good. Type your username, <b>{user?.username}</b>, to confirm.
          </DialogDescription>
          <input value={deleteInput} onChange={e => setDeleteInput(e.target.value)} placeholder={user?.username ?? "username"} autoComplete="off" style={input} />
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" disabled={deleting} onClick={() => { setDeleteOpen(false); setDeleteInput(""); }} style={btn(false)}>Cancel</button>
            <button type="button" disabled={deleting || deleteInput !== user?.username} onClick={deleteAccount} style={{ ...btn(true, true), opacity: deleting || deleteInput !== user?.username ? 0.5 : 1 }}>{deleting ? "Deleting…" : "Delete account"}</button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

const tile: React.CSSProperties = { width: 34, height: 34, borderRadius: 10, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--surface-alt)", color: "var(--ink-soft)" };
const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", height: 44, borderRadius: 12, padding: "0 13px", fontSize: 15, fontFamily: "inherit", color: "var(--ink)", background: "var(--bg)", border: "0.5px solid var(--hairline)", outline: "none" };
const btn = (primary: boolean, danger = false): React.CSSProperties => ({
  flex: 1, height: 42, borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 14.5, fontWeight: 700,
  border: primary ? "none" : "0.5px solid var(--hairline)", background: primary ? (danger ? "#E5484D" : "var(--primary)") : "var(--bg)", color: primary ? "#FFFBF1" : "var(--ink)",
});

function GoogleMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.77.42 3.45 1.18 4.94l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M16.37 12.6c-.02-2.3 1.88-3.4 1.97-3.46-1.07-1.57-2.74-1.78-3.33-1.8-1.42-.14-2.77.83-3.49.83-.72 0-1.83-.81-3.01-.79a4.46 4.46 0 0 0-3.77 2.29c-1.61 2.79-.41 6.92 1.16 9.18.77 1.1 1.68 2.35 2.88 2.3 1.16-.05 1.6-.75 3-.75 1.4 0 1.79.75 3.01.72 1.25-.02 2.04-1.12 2.8-2.23a9.9 9.9 0 0 0 1.27-2.6c-.03-.01-2.44-.94-2.46-3.7zM14.07 5.85c.64-.78 1.07-1.85.95-2.93-.92.04-2.04.61-2.7 1.38-.59.68-1.11 1.78-.97 2.83 1.03.08 2.08-.52 2.72-1.28z" />
    </svg>
  );
}

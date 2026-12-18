"use client";

import { useRef, useState, useEffect } from "react";
import { useUser } from "@clerk/nextjs";
import { X, Camera, Loader2, Mail } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { UsernameField, useUsernameCheck } from "@/components/auth/UsernameField";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}

const INPUT: React.CSSProperties = {
  width: "100%",
  background: "var(--surface)",
  border: "0.5px solid var(--hairline)",
  borderRadius: 8,
  padding: "9px 12px",
  fontSize: 13.5,
  color: "var(--ink)",
  outline: "none",
  fontFamily: "inherit",
  boxSizing: "border-box",
};

function Field({ label, children, error }: { label: string; children: React.ReactNode; error?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <label style={{ fontWeight: 600, fontSize: 12, color: "var(--ink)" }}>{label}</label>
      {children}
      {error && <span style={{ fontSize: 11, color: "#C04040" }}>{error}</span>}
    </div>
  );
}

export default function EditProfileDialog({ open, onOpenChange, onSaved }: Props) {
  const { user } = useUser();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName,  setLastName]  = useState("");
  const [username,  setUsername]  = useState("");
  const [bio,       setBio]       = useState("");
  const [email,     setEmail]     = useState("");
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile,    setAvatarFile]    = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  // Your username as saved (the profile is the source of truth): it counts as available.
  const [savedUsername, setSavedUsername] = useState("");
  const check = useUsernameCheck(username, { first: firstName, last: lastName, current: savedUsername });
  const usernameChanged = username !== savedUsername;

  // Escape key to close
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onOpenChange(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, saving, onOpenChange]);

  // Load current values whenever dialog opens
  useEffect(() => {
    if (!open || !user) return;
    setFirstName(user.firstName ?? "");
    setLastName(user.lastName ?? "");
    setUsername(user.username ?? "");
    setSavedUsername(user.username ?? "");
    setEmail(user.primaryEmailAddress?.emailAddress ?? "");
    setAvatarPreview(null);
    setAvatarFile(null);
    setError("");
    setUsernameError("");
    setEmailSent(false);
    fetch("/api/profile")
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (!data) return;
        setBio(data.bio ?? "");
        if (data.username) { setUsername(data.username); setSavedUsername(data.username); }
      })
      .catch(() => {});
  }, [open, user]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const validateUsername = (val: string) => {
    if (val.length < 3) return "Username must be at least 3 characters";
    return "";
  };

  const handleSave = async () => {
    if (!user) return;
    const uErr = validateUsername(username.trim());
    if (uErr) { setUsernameError(uErr); return; }
    // The field already says why.
    if (usernameChanged && (check.state === "taken" || check.state === "reserved")) return;

    setError("");
    setUsernameError("");
    setSaving(true);
    try {
      if (avatarFile) {
        try { await user.setProfileImage({ file: avatarFile }); } catch { /* ignore */ }
      }
      try {
        await user.update({ firstName: firstName.trim(), lastName: lastName.trim() });
      } catch { /* ignore */ }

      // Handle email change — Clerk sends a verification link to the new address
      const currentEmail = user.primaryEmailAddress?.emailAddress ?? "";
      const newEmail = email.trim();
      if (newEmail && newEmail !== currentEmail) {
        try {
          const addr = await user.createEmailAddress({ email: newEmail });
          await addr.prepareVerification({ strategy: "email_link", redirectUrl: window.location.origin });
          setEmailSent(true);
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : "Failed to initiate email change");
          setSaving(false);
          return;
        }
      }

      // DB save
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          display_name: [firstName.trim(), lastName.trim()].filter(Boolean).join(" ") || null,
          bio: bio.trim() || null,
        }),
      });

      if (!res.ok) {
        const data: { error?: string; reason?: string; suggestions?: string[] } = await res.json().catch(() => ({}));
        // Someone took it since the check: Taken, with suggestions.
        if (data.reason === "taken") { check.markTaken(data.suggestions ?? []); return; }
        if (data.reason === "reserved") { check.retry(); return; }
        const msg: string = data.error ?? "Failed to save";
        if (msg.toLowerCase().includes("username")) {
          setUsernameError(msg);
        } else {
          setError(msg);
        }
        return;
      }

      onSaved?.();
      toast(emailSent ? "Profile saved — check your email to verify the new address" : "Profile saved");
      if (!emailSent) onOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const displayAvatar = avatarPreview ?? user?.imageUrl ?? null;
  const initials = ([firstName[0], lastName[0]].filter(Boolean).join("").toUpperCase() || user?.username?.[0]?.toUpperCase()) ?? "?";

  return (
    <div
      onClick={() => !saving && onOpenChange(false)}
      style={{
        position: "fixed", inset: 0, zIndex: 200,
        background: "rgba(0,0,0,0.48)",
        display: "flex", alignItems: "center", justifyContent: "center",
        backdropFilter: "blur(4px)",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%", maxWidth: 440,
          maxHeight: "90vh",
          background: "var(--bg)",
          border: "0.5px solid var(--hairline)",
          borderRadius: 16,
          boxShadow: "0 24px 60px rgba(0,0,0,0.22)",
          overflow: "hidden",
          display: "flex", flexDirection: "column",
          animation: "pqEditProfile 200ms cubic-bezier(.2,.7,.3,1)",
        }}
      >
        <style>{`@keyframes pqEditProfile { from { opacity:0; transform:translateY(8px) scale(0.98) } to { opacity:1; transform:translateY(0) scale(1) } }`}</style>

        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 20px 14px", borderBottom: "0.5px solid var(--hairline-soft)" }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 18, color: "var(--ink)" }}>Edit profile</div>
          </div>
          <button
            onClick={() => !saving && onOpenChange(false)}
            style={{ width: 28, height: 28, borderRadius: "50%", background: "var(--surface-alt)", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-soft)" }}
          >
            <X style={{ width: 14, height: 14 }} strokeWidth={2.2} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: 18, overflowY: "auto", flex: 1 }}>

          {/* Avatar */}
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ position: "relative", flexShrink: 0 }}>
              {displayAvatar ? (
                <img src={displayAvatar} alt="avatar" style={{ width: 64, height: 64, borderRadius: "50%", objectFit: "cover", border: "2px solid var(--hairline)" }} />
              ) : (
                <div style={{ width: 64, height: 64, borderRadius: "50%", background: "var(--surface-alt)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 22, color: "var(--ink-mute)", border: "2px solid var(--hairline)" }}>
                  {initials}
                </div>
              )}
              <button
                onClick={() => fileRef.current?.click()}
                style={{ position: "absolute", bottom: 0, right: 0, width: 22, height: 22, borderRadius: "50%", background: "var(--primary)", border: "2px solid var(--bg)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                <Camera style={{ width: 11, height: 11, color: "#FFFBF1" }} strokeWidth={2.2} />
              </button>
              <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleAvatarChange} />
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, color: "var(--ink)" }}>Profile photo</div>
              <div style={{ fontSize: 11.5, color: "var(--ink-mute)", marginTop: 2 }}>Click the camera to upload a new photo</div>
            </div>
          </div>

          {/* Name row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="First name">
              <input
                style={INPUT}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                maxLength={50}
                placeholder="First"
                onFocus={(e) => { e.currentTarget.style.borderColor = "var(--primary)"; e.currentTarget.style.boxShadow = "0 0 0 2px rgba(47,122,74,0.12)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = ""; e.currentTarget.style.boxShadow = ""; }}
              />
            </Field>
            <Field label="Last name">
              <input
                style={INPUT}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                maxLength={50}
                placeholder="Last"
                onFocus={(e) => { e.currentTarget.style.borderColor = "var(--primary)"; e.currentTarget.style.boxShadow = "0 0 0 2px rgba(47,122,74,0.12)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = ""; e.currentTarget.style.boxShadow = ""; }}
              />
            </Field>
          </div>

          {/* Username */}
          {/* The same field and live check as One last thing; quiet while it's your current name. */}
          <div>
            <UsernameField
              compact
              value={username}
              onChange={(v) => { setUsername(v); setUsernameError(""); }}
              check={check}
              quiet={!usernameChanged}
            />
            {usernameError && <span style={{ display: "block", fontSize: 11, color: "#C04040", marginTop: 5 }}>{usernameError}</span>}
          </div>

          {/* Bio */}
          <Field label="Bio">
            <div style={{ position: "relative" }}>
              <textarea
                style={{ ...INPUT, resize: "none", lineHeight: 1.5, paddingBottom: 22 } as React.CSSProperties}
                rows={3}
                maxLength={200}
                placeholder="A short description about yourself…"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                onFocus={(e) => { e.currentTarget.style.borderColor = "var(--primary)"; e.currentTarget.style.boxShadow = "0 0 0 2px rgba(47,122,74,0.12)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = ""; e.currentTarget.style.boxShadow = ""; }}
              />
              <span style={{ position: "absolute", bottom: 8, right: 10, fontSize: 10, color: "var(--ink-mute)", fontFamily: "var(--font-mono)" }}>{bio.length}/200</span>
            </div>
          </Field>

          {/* Email */}
          {emailSent ? (
            <div style={{ display: "flex", gap: 10, padding: "12px 14px", background: "rgba(47,122,74,0.07)", border: "0.5px solid rgba(47,122,74,0.25)", borderRadius: 10, alignItems: "flex-start" }}>
              <Mail style={{ width: 15, height: 15, color: "var(--primary)", flexShrink: 0, marginTop: 1 }} strokeWidth={2} />
              <div style={{ fontSize: 12.5, color: "var(--ink)", lineHeight: 1.5 }}>
                A verification link was sent to <strong>{email}</strong>. Click it to confirm the change — your current email stays active until then.
              </div>
            </div>
          ) : (
            <Field label="Email">
              <input
                style={INPUT}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                onFocus={(e) => { e.currentTarget.style.borderColor = "var(--primary)"; e.currentTarget.style.boxShadow = "0 0 0 2px rgba(47,122,74,0.12)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = ""; e.currentTarget.style.boxShadow = ""; }}
              />
            </Field>
          )}

          {/* Sign-in methods, password and deleting the account moved to Settings (v2.1 redesign, session 38). */}
          <a href="/settings?s=security" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "12px 14px", borderRadius: 12, background: "var(--surface-alt)", textDecoration: "none" }}>
            <span>
              <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>Sign-in &amp; security</span>
              <span style={{ display: "block", fontSize: 12.5, color: "var(--ink-mute)", marginTop: 1 }}>Apple, Google, password, devices and deleting your account</span>
            </span>
            <span style={{ fontSize: 13, fontWeight: 700, color: "var(--primary)" }}>Settings</span>
          </a>
          {error && <div style={{ fontSize: 13, color: "#E5484D" }}>{error}</div>}
        </div>

        {/* Footer */}
        <div style={{ padding: "14px 20px", borderTop: "0.5px solid var(--hairline-soft)", display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button
            onClick={() => onOpenChange(false)}
            disabled={saving}
            style={{ padding: "9px 18px", borderRadius: 9, border: "0.5px solid var(--hairline)", background: "var(--surface-alt)", color: "var(--ink)", fontWeight: 600, fontSize: 13, cursor: "pointer" }}
          >
            {emailSent ? "Done" : "Cancel"}
          </button>
          {!emailSent && (
            <button
              onClick={handleSave}
              disabled={saving || username.trim().length < 3}
              style={{ padding: "9px 20px", borderRadius: 9, border: "none", background: "var(--primary)", color: "#FFFBF1", fontWeight: 700, fontSize: 13, cursor: saving ? "wait" : "pointer", display: "flex", alignItems: "center", gap: 7, opacity: (saving || username.trim().length < 3) ? 0.6 : 1 }}
            >
              {saving && <Loader2 style={{ width: 13, height: 13 }} className="animate-spin" />}
              {saving ? "Saving…" : "Save changes"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

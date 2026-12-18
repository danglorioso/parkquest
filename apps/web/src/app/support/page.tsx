"use client";

import { useState } from "react";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { useForm, ValidationError } from "@formspree/react";
import { CheckCircle, Flag, Smartphone } from "lucide-react";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { PublicNav } from "@/components/public/PublicNav";
import { PublicFooter } from "@/components/public/PublicFooter";
import { APP_STORE_URL } from "@/components/AppStoreBadge";

// Contact (v2.1 redesign, session 39): the same Formspree form and fields as
// before (first and last name, email, optional phone and company, the
// inquiry type as pills, subject, message, and how you heard about us), with
// a side rail of quick answers, a Report/Block note and the app. A success
// state replaces the form. Signed in it sits in the app's shell ("Contact &
// feedback" in the account menu); signed out, under the public header.

const INQUIRY_OPTIONS = [
  { value: "general", label: "General question" },
  { value: "bug", label: "Bug report" },
  { value: "feature", label: "Feature request" },
  { value: "partnership", label: "Partnership or business" },
  { value: "press", label: "Press or media" },
  { value: "other", label: "Other" },
];

const REFERRAL_OPTIONS = [
  { value: "friend", label: "A friend" },
  { value: "app-store", label: "App Store" },
  { value: "social", label: "Social media" },
  { value: "search", label: "Search engine" },
  { value: "blog", label: "Blog or article" },
  { value: "other", label: "Other" },
];

const FAQ = [
  { q: "Is ParkQuest free?", a: "Yes. No ads, and your data stays yours." },
  { q: "Can I log parks I went to years ago?", a: "Yes. Log a visit › Add past trips takes just a year if that's all you remember." },
  { q: "Is there an Android app?", a: "Not yet. ParkQuest is on iPhone and iPad, and here on the web." },
  { q: "How do I delete my account?", a: "Settings › Sign-in & security › Delete account. It removes everything for good." },
];

export default function SupportPage() {
  const { isLoaded, isSignedIn } = useUser();
  if (!isLoaded) return <div style={{ minHeight: "100vh", background: "var(--bg)" }} />;
  const body = <ContactBody signedIn={!!isSignedIn} />;
  return isSignedIn ? (
    <DesktopShell>{body}</DesktopShell>
  ) : (
    <div style={{ minHeight: "100vh", background: "var(--bg)" }}>
      <PublicNav active="support" redirectTo="/support" />
      {body}
      <PublicFooter />
    </div>
  );
}

function ContactBody({ signedIn }: { signedIn: boolean }) {
  const [state, handleSubmit] = useForm("mjgdrrla");
  const [inquiry, setInquiry] = useState("general");

  return (
    <div style={{ maxWidth: 1060, padding: "32px 32px 64px", margin: signedIn ? undefined : "0 auto" }}>
      <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>We read every message</div>
      <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.9, color: "var(--ink)", margin: "2px 0 24px" }}>Contact &amp; feedback</h1>

      <div style={{ display: "flex", gap: 28, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 460px", minWidth: 0, maxWidth: 640, background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 22, padding: 24 }}>
          {state.succeeded ? (
            <div style={{ textAlign: "center", padding: "40px 10px" }}>
              <CheckCircle size={44} strokeWidth={1.8} color="var(--visited)" />
              <h2 style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5, color: "var(--ink)", margin: "12px 0 6px" }}>Message sent</h2>
              <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--ink-soft)", margin: "0 auto 18px", maxWidth: 340 }}>
                Thanks for reaching out. We&apos;ll get back to you within 1–2 business days.
              </p>
              <Link href={signedIn ? "/parks" : "/"} style={{ display: "inline-block", padding: "11px 20px", borderRadius: 22, background: "var(--primary)", color: "#FFFBF1", fontSize: 14.5, fontWeight: 700, textDecoration: "none" }}>
                Back to ParkQuest
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div style={grid2}>
                <Field label="First name" name="firstName" required errors={state.errors} />
                <Field label="Last name" name="lastName" required errors={state.errors} />
              </div>
              <div style={grid2}>
                <Field label="Email" name="email" type="email" required errors={state.errors} />
                <Field label="Phone" name="phone" type="tel" optional errors={state.errors} />
              </div>
              <Field label="Company" name="company" optional errors={state.errors} />

              <div style={{ marginBottom: 16 }}>
                <div style={labelStyle}>What&apos;s it about?</div>
                <input type="hidden" name="inquiryType" value={inquiry} />
                <div role="radiogroup" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {INQUIRY_OPTIONS.map(o => {
                    const on = inquiry === o.value;
                    return (
                      <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => setInquiry(o.value)} style={{
                        height: 34, padding: "0 14px", borderRadius: 17, cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 600,
                        border: `0.5px solid ${on ? "var(--primary)" : "var(--hairline)"}`, background: on ? "var(--primary)" : "var(--bg)", color: on ? "#FFFBF1" : "var(--ink-soft)",
                      }}>{o.label}</button>
                    );
                  })}
                </div>
              </div>

              <Field label="Subject" name="subject" required errors={state.errors} />
              <div style={{ marginBottom: 16 }}>
                <label htmlFor="message" style={labelStyle}>Message</label>
                <textarea id="message" name="message" required rows={6} placeholder="Tell us what's on your mind…" style={{ ...inputStyle, height: "auto", padding: "11px 13px", resize: "vertical", lineHeight: 1.5 }} />
                <ValidationError field="message" errors={state.errors} style={errStyle} />
              </div>
              <div style={{ marginBottom: 18 }}>
                <label htmlFor="referral" style={labelStyle}>How did you hear about ParkQuest? <span style={optStyle}>Optional</span></label>
                <select id="referral" name="referral" defaultValue="" style={inputStyle}>
                  <option value="">Choose one</option>
                  {REFERRAL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>

              <ValidationError errors={state.errors} style={{ ...errStyle, display: "block", marginBottom: 12 }} />
              <button type="submit" disabled={state.submitting} style={{
                width: "100%", height: 48, borderRadius: 24, border: "none", cursor: state.submitting ? "default" : "pointer", fontFamily: "inherit",
                fontSize: 15.5, fontWeight: 800, background: "var(--primary)", color: "#FFFBF1", opacity: state.submitting ? 0.6 : 1,
              }}>
                {state.submitting ? "Sending…" : "Send message"}
              </button>
            </form>
          )}
        </div>

        <aside style={{ flex: "0 1 320px", minWidth: 260, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={card}>
            <h2 style={h2}>Quick answers</h2>
            {FAQ.map(f => (
              <div key={f.q} style={{ marginTop: 12 }}>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: "var(--ink)" }}>{f.q}</div>
                <div style={{ fontSize: 14, lineHeight: "20px", color: "var(--ink-soft)", marginTop: 2 }}>{f.a}</div>
              </div>
            ))}
          </div>
          <div style={card}>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <Flag size={18} color="#E5484D" style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <h2 style={h2}>Problem with a post or person?</h2>
                <p style={{ fontSize: 14, lineHeight: "20px", color: "var(--ink-soft)", margin: "4px 0 0" }}>
                  Use Report or Block in the post&apos;s or profile&apos;s ··· menu. Reports come straight to us.
                </p>
              </div>
            </div>
          </div>
          <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" style={{ ...card, display: "flex", gap: 12, alignItems: "center", textDecoration: "none" }}>
            <Smartphone size={20} color="var(--primary)" />
            <span>
              <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>Get the app</span>
              <span style={{ display: "block", fontSize: 13.5, color: "var(--ink-mute)" }}>ParkQuest for iPhone and iPad</span>
            </span>
          </a>
        </aside>
      </div>
    </div>
  );
}

function Field({ label, name, type = "text", required, optional, errors }: {
  label: string; name: string; type?: string; required?: boolean; optional?: boolean;
  errors: ReturnType<typeof useForm>[0]["errors"];
}) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label htmlFor={name} style={labelStyle}>{label}{optional && <span style={optStyle}> Optional</span>}</label>
      <input id={name} name={name} type={type} required={required} style={inputStyle} />
      <ValidationError field={name} errors={errors} style={errStyle} />
    </div>
  );
}

const grid2: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", columnGap: 12 };
const labelStyle: React.CSSProperties = { display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)", marginBottom: 6 };
const optStyle: React.CSSProperties = { fontSize: 12.5, fontWeight: 600, color: "var(--ink-mute)" };
const inputStyle: React.CSSProperties = {
  width: "100%", boxSizing: "border-box", height: 44, borderRadius: 12, padding: "0 13px", fontSize: 15, fontFamily: "inherit",
  color: "var(--ink)", background: "var(--bg)", border: "0.5px solid var(--hairline)", outline: "none",
};
const errStyle: React.CSSProperties = { fontSize: 13, color: "#E5484D", marginTop: 4 };
const card: React.CSSProperties = { background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, padding: 16 };
const h2: React.CSSProperties = { fontSize: 16, fontWeight: 800, color: "var(--ink)", margin: 0 };

"use client";

import { openAuth } from "@/lib/authModal.client";

// The green sign-up banner at the bottom of the public pages (v2.1 redesign,
// session 39). It sits in the page flow, so it never covers content. Not on
// sign-in, contact or the legal pages. The buttons open the header's dialogs.

export function SignUpBanner({ title, sub }: { title: string; sub: string }) {
  return (
    <div style={{
      background: "var(--primary)", padding: "18px 28px", display: "flex", alignItems: "center",
      justifyContent: "space-between", gap: 16, flexWrap: "wrap",
    }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15.5, fontWeight: 800, color: "#FFFBF1" }}>{title}</div>
        <div style={{ fontSize: 13.5, color: "rgba(255,251,241,0.78)", marginTop: 2 }}>{sub}</div>
      </div>
      <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
        <button type="button" onClick={() => openAuth("signin")} style={{
          height: 38, padding: "0 18px", borderRadius: 19, cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 700,
          background: "rgba(255,251,241,0.14)", border: "1px solid rgba(255,251,241,0.35)", color: "#FFFBF1",
        }}>Sign in</button>
        <button type="button" onClick={() => openAuth("signup")} style={{
          height: 38, padding: "0 18px", borderRadius: 19, cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 800,
          background: "#FFFBF1", border: "none", color: "var(--primary)",
        }}>Create free account</button>
      </div>
    </div>
  );
}

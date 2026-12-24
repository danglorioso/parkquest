"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PublicNav } from "@/components/public/PublicNav";

// Terms and Privacy (v2.1 redesign, session 39): the public header, the title
// and effective date, a sticky "On this page" list beside the text, and a
// footer with Terms · Privacy · Contact. Two separate pages, no switcher; the
// legal text itself is unchanged.

export const slug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function LegalLayout({ title, effective, sections, children }: {
  title: string;
  effective: string;
  /** Section titles in order; each <Section> gets its id from slug(title). */
  sections: string[];
  children: React.ReactNode;
}) {
  const [current, setCurrent] = useState(slug(sections[0] ?? ""));

  // The section nearest the top of the window is the current one.
  useEffect(() => {
    const els = sections.map(t => document.getElementById(slug(t))).filter((e): e is HTMLElement => !!e);
    const obs = new IntersectionObserver(entries => {
      const visible = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setCurrent(visible[0].target.id);
    }, { rootMargin: "-80px 0px -65% 0px" });
    els.forEach(e => obs.observe(e));
    return () => obs.disconnect();
  }, [sections]);

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg)", display: "flex", flexDirection: "column" }}>
      <PublicNav redirectTo="/" />
      <div style={{ flex: 1, width: "100%", maxWidth: 1060, margin: "0 auto", padding: "40px 32px 72px", boxSizing: "border-box" }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>Effective {effective}</div>
        <h1 style={{ fontSize: 40, fontWeight: 800, letterSpacing: -1.1, color: "var(--ink)", margin: "4px 0 32px" }}>{title}</h1>
        <div style={{ display: "flex", gap: 48, alignItems: "flex-start" }}>
          <nav aria-label="On this page" className="pq-legal-toc" style={{ flex: "0 0 220px", position: "sticky", top: 84 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--ink-mute)", marginBottom: 8 }}>On this page</div>
            {sections.map(t => {
              const id = slug(t);
              const on = id === current;
              return (
                <a key={id} href={`#${id}`} style={{
                  display: "block", padding: "6px 10px", marginLeft: -10, borderRadius: 8, fontSize: 14, lineHeight: "19px", textDecoration: "none",
                  fontWeight: on ? 700 : 500, color: on ? "var(--ink)" : "var(--ink-soft)",
                  background: on ? "color-mix(in srgb, var(--primary) 9%, transparent)" : "transparent",
                }}>{t}</a>
              );
            })}
          </nav>
          <div style={{ flex: 1, minWidth: 0, maxWidth: 720 }}>{children}</div>
        </div>
      </div>
      <footer style={{ borderTop: "0.5px solid var(--hairline)", padding: "20px 32px", display: "flex", justifyContent: "center", gap: 22, fontSize: 14 }}>
        <Link href="/terms" style={footLink}>Terms</Link>
        <Link href="/privacy" style={footLink}>Privacy</Link>
        <Link href="/support" style={footLink}>Contact</Link>
      </footer>
      <style>{`
        @media (max-width: 860px) { .pq-legal-toc { display: none } }
        html { scroll-behavior: smooth } @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto } }
      `}</style>
    </div>
  );
}

const footLink: React.CSSProperties = { color: "var(--ink-soft)", textDecoration: "none", fontWeight: 600 };

/** One section: a sentence-case title (no numbers) and the text. */
export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section id={slug(title)} style={{ marginBottom: 44, scrollMarginTop: 84 }}>
      <h2 style={{ fontWeight: 800, fontSize: 22, color: "var(--ink)", letterSpacing: -0.4, margin: "0 0 12px" }}>{title}</h2>
      <div style={{ fontSize: 15.5, color: "var(--ink-soft)", lineHeight: 1.7 }}>{children}</div>
    </section>
  );
}

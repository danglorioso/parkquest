"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { CirclePlay, Video } from "lucide-react";
import { webcamLine, type ParkWebcam } from "@parkquest/types";
import { LightboxModal } from "@/components/LightboxModal";

// A park's webcams, the app's strip (apps/mobile/components/WebcamStrip.tsx):
// each camera's latest picture, which opens larger with a link to its page on
// nps.gov. Cameras with live video, or no recent picture, show an icon in its
// place and go straight to that page.

const CARD: React.CSSProperties = {
  flex: "0 0 232px", scrollSnapAlign: "start", display: "flex", flexDirection: "column", padding: 0, overflow: "hidden", textAlign: "left", font: "inherit", cursor: "pointer",
  background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 14, textDecoration: "none",
};

function Cam({ cam, failed, onFail, onOpen }: { cam: ParkWebcam; failed: boolean; onFail: () => void; onOpen: () => void }) {
  const picture = !failed && cam.image;
  const Icon = cam.streaming ? CirclePlay : Video;
  const inside = (
    <>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", aspectRatio: "16 / 9", background: "var(--surface-alt)", color: "var(--ink-mute)" }}>
        {picture ? (
          // Straight from NPS: the picture changes every few minutes, so the
          // image resizer would make (and bill) a new copy each time.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={picture.url}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={onFail}
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        ) : <Icon size={30} strokeWidth={1.6} aria-hidden />}
      </span>
      <span style={{ display: "block", padding: "10px 12px 12px" }}>
        <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: 14, fontWeight: 700, lineHeight: 1.3, color: "var(--ink)" }}>{cam.title}</span>
        <span style={{ display: "block", marginTop: 3, fontSize: 12.5, color: "var(--ink-mute)" }}>{webcamLine(failed ? { ...cam, image: null } : cam)}</span>
      </span>
    </>
  );
  return picture
    ? <button type="button" onClick={onOpen} aria-haspopup="dialog" style={CARD}>{inside}</button>
    : <a href={cam.url} target="_blank" rel="noopener noreferrer" style={CARD}>{inside}</a>;
}

/** In the strip's place when signed out: how many there are, and a way to sign up. */
export function WebcamSignUp({ count, onSignUp }: { count: number; onSignUp: () => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px 14px", padding: "16px 18px", background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 14 }}>
      <Video size={24} strokeWidth={1.7} aria-hidden style={{ color: "var(--ink-mute)", flexShrink: 0 }} />
      <div style={{ flex: "1 1 180px", fontSize: 15, fontWeight: 700, lineHeight: 1.35, color: "var(--ink)" }}>
        Sign up to see {count} live {count === 1 ? "webcam" : "webcams"}
      </div>
      <button type="button" onClick={onSignUp} style={{ padding: "10px 16px", border: "none", borderRadius: 10, background: "var(--primary)", color: "#FFFBF1", font: "inherit", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
        Create free account
      </button>
    </div>
  );
}

export function WebcamStrip({ webcams }: { webcams: readonly ParkWebcam[] }) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const pictured = webcams.filter((c) => c.image && !failed.has(c.id));
  const start = pictured.findIndex((c) => c.id === openId);
  return (
    <div style={{ display: "flex", gap: 10, overflowX: "auto", scrollSnapType: "x mandatory", paddingBottom: 4 }}>
      {webcams.map((cam) => (
        <Cam key={cam.id} cam={cam} failed={failed.has(cam.id)} onFail={() => setFailed((f) => new Set(f).add(cam.id))} onOpen={() => setOpenId(cam.id)} />
      ))}
      {/* On the body: the page's column would otherwise hold it in. */}
      {start >= 0 && createPortal(
        <LightboxModal
          images={pictured.map((c) => ({ url: c.image!.url, caption: c.title, credit: webcamLine(c), link: { label: "View on nps.gov", url: c.url } }))}
          startIndex={start}
          onClose={() => setOpenId(null)}
        />,
        document.body,
      )}
    </div>
  );
}

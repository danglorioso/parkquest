"use client";

import { useState } from "react";
import { CirclePlay, Video } from "lucide-react";
import { webcamLine, type ParkWebcam } from "@parkquest/types";

// A park's webcams, the app's strip (apps/mobile/components/WebcamStrip.tsx):
// each camera's latest picture, which opens its page on nps.gov. Cameras with
// live video, or no recent picture, show an icon in its place.

function Cam({ cam }: { cam: ParkWebcam }) {
  const [failed, setFailed] = useState(false);
  const picture = !failed && cam.image;
  const Icon = cam.streaming ? CirclePlay : Video;
  return (
    <a
      href={cam.url}
      target="_blank"
      rel="noopener noreferrer"
      style={{ flex: "0 0 232px", scrollSnapAlign: "start", display: "block", overflow: "hidden", background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 14, textDecoration: "none" }}
    >
      <span style={{ display: "flex", alignItems: "center", justifyContent: "center", aspectRatio: "16 / 9", background: "var(--surface-alt)", color: "var(--ink-mute)" }}>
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
            onError={() => setFailed(true)}
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        ) : <Icon size={30} strokeWidth={1.6} aria-hidden />}
      </span>
      <span style={{ display: "block", padding: "10px 12px 12px" }}>
        <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: 14, fontWeight: 700, lineHeight: 1.3, color: "var(--ink)" }}>{cam.title}</span>
        <span style={{ display: "block", marginTop: 3, fontSize: 12.5, color: "var(--ink-mute)" }}>{webcamLine(failed ? { ...cam, image: null } : cam)}</span>
      </span>
    </a>
  );
}

export function WebcamStrip({ webcams }: { webcams: readonly ParkWebcam[] }) {
  return (
    <div style={{ display: "flex", gap: 10, overflowX: "auto", scrollSnapType: "x mandatory", paddingBottom: 4 }}>
      {webcams.map(cam => <Cam key={cam.id} cam={cam} />)}
    </div>
  );
}

// What's happening at a park now, from NPS: alerts and webcams, for the park
// pages in the app and on the web.

export type AlertKind = 'danger' | 'closure' | 'caution' | 'info';

export interface ParkAlert {
  id: string;
  kind: AlertKind;
  title: string;
  description: string;
  /** NPS's page about it, when there is one. */
  url: string | null;
}

export interface ParkWebcam {
  id: string;
  title: string;
  /** The webcam's own page on nps.gov. */
  url: string;
  /** Live video, which plays on the NPS page. */
  streaming: boolean;
  /** The camera's latest picture. Null when there's none, or it's over a day old. */
  image: { url: string; takenAt: string } | null;
}

/**
 * The word under an alert's title. NPS files anything about a road, building,
 * or trail closing under "Park Closure", and sometimes that it's open again,
 * so this never says the park itself is closed.
 */
export const ALERT_LABELS: Record<AlertKind, string> = {
  danger: 'Danger', closure: 'Closure', caution: 'Caution', info: 'Information',
};

const ALERT_ORDER: AlertKind[] = ['danger', 'closure', 'caution', 'info'];

/** Dangers and closures go in the banner at the top of the page, the rest in a section lower down. */
export function splitAlerts(alerts: readonly ParkAlert[]): { banner: ParkAlert[]; rest: ParkAlert[] } {
  const sorted = [...alerts].sort((a, b) => ALERT_ORDER.indexOf(a.kind) - ALERT_ORDER.indexOf(b.kind));
  const inBanner = (a: ParkAlert) => a.kind === 'danger' || a.kind === 'closure';
  return { banner: sorted.filter(inBanner), rest: sorted.filter(a => !inBanner(a)) };
}

/** How many alerts show before "Show more". */
export const ALERTS_SHOWN = 2;

/** The line under a webcam's name: "Live video", "5 min ago", or "View on nps.gov". */
export function webcamLine(cam: ParkWebcam, now = Date.now()): string {
  if (cam.streaming) return 'Live video';
  if (!cam.image) return 'View on nps.gov';
  const mins = Math.floor((now - Date.parse(cam.image.takenAt)) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
}

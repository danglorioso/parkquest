// Web push in this browser: what it allows, and subscribing it (Settings ›
// Notifications, v3 redesign session 38). The service worker is /sw.js.

export type BrowserPush = "unsupported" | "default" | "granted" | "denied";

export function browserPushState(): BrowserPush {
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) return "unsupported";
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return new Uint8Array([...raw].map(c => c.charCodeAt(0)));
}

/** Asks the browser, then registers this browser for push. Returns the new permission. */
export async function enableWebPush(): Promise<BrowserPush> {
  if (browserPushState() === "unsupported") return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
    });
    await fetch("/api/push-subscriptions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
    localStorage.setItem("pq_push_asked", "1");
  } catch { /* the browser said yes, but subscribing failed; it can be tried again */ }
  return permission;
}

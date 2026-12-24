// Web push in this browser: what it allows, subscribing it (Settings ›
// Notifications and the shell's prompt, v2.1 redesign session 38), keeping the
// subscription tied to whoever is signed in, and letting it go at sign-out.
// The service worker is /sw.js.

export type BrowserPush = "unsupported" | "default" | "granted" | "denied";

// Unset where the VAPID keys aren't configured (Vercel only has them for
// Production): push is then "unsupported" rather than a subscribe that fails.
const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const ASKED_KEY = "pq_push_asked";

export function browserPushState(): BrowserPush {
  if (
    typeof window === "undefined" || !PUBLIC_KEY ||
    !("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)
  ) return "unsupported";
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return new Uint8Array([...raw].map(c => c.charCodeAt(0)));
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array) {
  if (!a || a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a);
  return x.every((v, i) => v === b[i]);
}

/**
 * This browser's subscription, made if it's missing, saved to the signed-in
 * account. One made with a different key (the keys changed, or it came from
 * another environment) can't receive ours, so it's replaced.
 */
async function subscribeHere(): Promise<boolean> {
  const key = urlBase64ToUint8Array(PUBLIC_KEY!);
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options.applicationServerKey, key)) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const res = await fetch("/api/push-subscriptions", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()),
  });
  return res.ok;
}

/** Asks the browser, then registers this browser for push. Returns the new permission. */
export async function enableWebPush(): Promise<BrowserPush> {
  if (browserPushState() === "unsupported") return "unsupported";
  localStorage.setItem(ASKED_KEY, "1");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission;
  await subscribeHere().catch(() => { /* the browser said yes, but subscribing failed; syncWebPush tries again */ });
  return permission;
}

/** Whether the shell's "Stay in the loop" prompt should offer push here. */
export function shouldAskForWebPush() {
  return browserPushState() === "default" && !localStorage.getItem(ASKED_KEY);
}

let syncedFor: string | null = null;

/**
 * Signed in, in a browser that already allows push: makes sure this browser
 * is subscribed and the subscription belongs to this account. Browsers drop
 * and replace subscriptions on their own, and another account may have used
 * this browser last. Once per account per page load.
 */
export async function syncWebPush(userId: string) {
  if (syncedFor === userId || browserPushState() !== "granted") return;
  syncedFor = userId;
  const ok = await subscribeHere().catch(() => false);
  if (!ok) syncedFor = null;
}

/**
 * At sign-out: this browser stops getting the account's pushes. Removes the
 * saved subscription while still signed in (a sign-out button calls this
 * first), then unsubscribes the browser, so a later send gets "gone" and
 * drops any row that's left. Gives up after `timeoutMs` so signing out never
 * waits on it.
 */
export async function forgetWebPush(timeoutMs = 1500) {
  syncedFor = null;
  if (browserPushState() === "unsupported") return;
  const work = (async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await fetch("/api/push-subscriptions", {
      method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {});
    await sub.unsubscribe();
  })().catch(() => {});
  await Promise.race([work, new Promise(r => setTimeout(r, timeoutMs))]);
}

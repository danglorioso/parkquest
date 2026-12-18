// Opens the public header's sign-in or create-account dialog from anywhere on
// a signed-out page (v2.1 redesign, session 39): the sign-up banner, the park
// page's "Free account needed" buttons, the map legend. PublicNav listens.

const EVENT = "pq:open-auth";
export type AuthKind = "signin" | "signup";

export function openAuth(kind: AuthKind) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: kind }));
}

export function onOpenAuth(cb: (kind: AuthKind) => void) {
  const h = (e: Event) => cb((e as CustomEvent<AuthKind>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}

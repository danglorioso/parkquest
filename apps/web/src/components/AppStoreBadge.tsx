export const APP_STORE_URL ="https://apps.apple.com/us/app/parkquest-national-park-log/id6778208311";

/** Our own links to the listing, counted and tagged by where they are (lib/installLinks.ts). */
export const HOME_APP_LINK = "/from-home";
export const FOOTER_APP_LINK = "/from-footer";

export function AppStoreBadge({ className, href = APP_STORE_URL }: { className?: string; href?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-block ${className ?? ""}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/app-store-badge.svg" alt="Download on the App Store" width={135} height={40} />
    </a>
  );
}

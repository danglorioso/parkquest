import type { Metadata } from "next";

// Coming soon (Dan, Dec 12): the page stays, but nothing in the app or site
// links to it, and search engines leave it out.
export const metadata: Metadata = { title: "Trip Planner", robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

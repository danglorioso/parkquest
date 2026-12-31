import type { Metadata } from "next";

export const metadata: Metadata = { title: "Favorite parks" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

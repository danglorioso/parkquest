import type { Metadata } from "next";
import { profileMetadata } from "@/lib/profileMetadata";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  return profileMetadata(username);
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

"use client";

import { useEffect } from "react";
import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { AuthHeroLayout } from "@/components/AuthHeroLayout";

// Signed out: the landing page (v2.1 redesign, session 40). Signed in: Explore.
export default function Home() {
  const { isSignedIn, isLoaded } = useUser();
  const router = useRouter();

  // Signing in here also flips isSignedIn, so this must go where AuthFlow
  // goes: the ?redirect= page the middleware sent you from, else Explore.
  useEffect(() => {
    if (isLoaded && isSignedIn) {
      const wanted = new URLSearchParams(window.location.search).get("redirect") ?? "";
      router.replace(wanted.startsWith("/") && !wanted.startsWith("//") ? wanted : "/parks");
    }
  }, [isLoaded, isSignedIn, router]);

  if (!isLoaded || isSignedIn) return null;

  return <AuthHeroLayout />;
}

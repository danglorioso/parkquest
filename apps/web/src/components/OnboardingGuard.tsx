"use client";

import { useUser } from "@clerk/nextjs";
import { useRouter, usePathname } from "next/navigation";
import { useEffect } from "react";
import { trackSignup } from "@/lib/signupSteps.client";

const EXEMPT_PATHS = ['/onboarding', '/sign-in', '/sign-up', '/sso-callback', '/'];

export default function OnboardingGuard() {
  const { user, isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const pathname = usePathname();

  // Ends the sign-up being counted, if there is one (lib/signupSteps.client.ts).
  // Clerk sets both times on a new account, moments apart; anyone else had an
  // account already and was only signing in.
  const finished = isLoaded && isSignedIn && !!user?.username;
  const created = user?.createdAt?.getTime() ?? 0;
  const lastSignIn = user?.lastSignInAt?.getTime() ?? created;
  useEffect(() => {
    if (finished) trackSignup({ outcome: lastSignIn - created < 5_000 ? "joined" : "signed_in" });
  }, [finished, created, lastSignIn]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    if (EXEMPT_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))) return;
    if (!user?.username) {
      router.replace('/onboarding/username');
    }
  }, [isLoaded, isSignedIn, user, pathname, router]);

  return null;
}

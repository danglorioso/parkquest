"use client";

import { useEffect } from "react";
import { useUser } from "@clerk/nextjs";
import { endDraftsSession, startDraftsSession, syncDrafts } from "@/lib/drafts.client";
import { isLastAccount, rememberAccount } from "@/lib/lastAccount";

/**
 * Log drafts are the signed-in account's own (lib/drafts.client.ts, design
 * v2.1.1 §2.1.1.2). Starts their session on sign-in and forgets them on this
 * browser when signed out. Also remembers the account for the sign-in screen,
 * after the drafts have checked who was remembered before.
 */
export default function DraftsSession() {
  const { isLoaded, user } = useUser();

  useEffect(() => {
    if (!isLoaded) return;
    if (!user) { endDraftsSession(); return; }
    startDraftsSession(user.id, isLastAccount(user));
    rememberAccount(user);
  }, [isLoaded, user]);

  // Picks up drafts saved on another device when this tab comes back.
  useEffect(() => {
    if (!user) return;
    const onVisible = () => { if (document.visibilityState === "visible") syncDrafts(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [user]);

  return null;
}

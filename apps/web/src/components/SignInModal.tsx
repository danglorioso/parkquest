"use client";

import { AuthDialog } from "@/components/AuthDialog";

// The header's "Sign in" (v2.1 redesign, session 40): Welcome, or Returning
// when this browser has signed in before. Kept as its own export for the
// pages that already use it.
export default function SignInModal({ open, onOpenChange }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Unused: the flow links to Create account itself. */
  switchToSignUp?: () => void;
}) {
  return <AuthDialog open={open} onOpenChange={onOpenChange} />;
}

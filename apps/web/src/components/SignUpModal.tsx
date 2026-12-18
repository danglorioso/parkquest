"use client";

import { AuthDialog } from "@/components/AuthDialog";

// "Create free account" (v2.1 redesign, session 40): starts at Create account.
export default function SignUpModal({ open, onOpenChange }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Unused: the flow links to Sign in itself. */
  switchToSignIn?: () => void;
}) {
  return <AuthDialog open={open} onOpenChange={onOpenChange} initial="create" />;
}

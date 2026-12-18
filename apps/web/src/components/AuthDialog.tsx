"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AuthFlow, type AuthStep } from "@/components/auth/AuthFlow";

// Sign in and create account as a Dialog over any public page (v2.1 redesign,
// session 40): the same steps as the landing page's column (AuthFlow).

export function AuthDialog({ open, onOpenChange, initial, redirectTo }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: AuthStep;
  redirectTo?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] border-[var(--hairline)] bg-[var(--bg)] p-[28px] sm:max-w-[440px]">
        <DialogTitle className="sr-only">{initial === "create" ? "Create an account" : "Sign in"}</DialogTitle>
        <DialogDescription className="sr-only">Sign in to ParkQuest or create a free account.</DialogDescription>
        {/* Remounts on each open, so it starts at the right step. */}
        {open && <AuthFlow initial={initial} redirectTo={redirectTo ?? (typeof window !== "undefined" ? window.location.pathname + window.location.search : undefined)} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

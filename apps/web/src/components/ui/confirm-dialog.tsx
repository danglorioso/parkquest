"use client";

import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";

// A small confirm in the v2.1 redesign's style, for the web's versions of the
// app's destructive Alerts (Block user, Unfriend, Cancel request): title, one
// line of what happens, Cancel and the action (red when destructive). Esc
// and Cancel close it; the backdrop doesn't, as with any AlertDialog.

export function ConfirmDialog({
  open, onOpenChange, title, body, confirmLabel, cancelLabel = "Cancel", destructive = false, onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <AlertDialogPrimitive.Content
          className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-32px)] max-w-[380px] -translate-x-1/2 -translate-y-1/2 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
          style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 22, padding: "22px 22px 18px", boxShadow: "0 24px 60px rgba(0,0,0,0.25)" }}
        >
          <AlertDialogPrimitive.Title style={{ fontSize: 18, fontWeight: 800, letterSpacing: -0.3, color: "var(--ink)", margin: 0 }}>
            {title}
          </AlertDialogPrimitive.Title>
          {body ? (
            <AlertDialogPrimitive.Description style={{ fontSize: 14.5, lineHeight: 1.5, color: "var(--ink-soft)", margin: "6px 0 0" }}>
              {body}
            </AlertDialogPrimitive.Description>
          ) : null}
          <div style={{ display: "flex", gap: 8, marginTop: 18 }}>
            <AlertDialogPrimitive.Cancel style={button(false, false)}>{cancelLabel}</AlertDialogPrimitive.Cancel>
            <AlertDialogPrimitive.Action onClick={onConfirm} style={button(true, destructive)}>{confirmLabel}</AlertDialogPrimitive.Action>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}

const button = (primary: boolean, destructive: boolean): React.CSSProperties => ({
  flex: 1, height: 42, borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 14.5, fontWeight: 700,
  border: primary ? "none" : "0.5px solid var(--hairline)",
  background: primary ? (destructive ? "#E5484D" : "var(--primary)") : "var(--bg)",
  color: primary ? "#FFFBF1" : "var(--ink)",
});

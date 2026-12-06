"use client";

// The map's park types (its "Showing: … ▾" menu is MapControls.tsx's
// MapShowingMenu since the v3 redesign).
import { PARK_TYPE_DEFS, matchesParkType } from "@parkquest/types";

// One entry per park designation the app tracks — a park matches exactly one.
// The list itself lives in @parkquest/types (PARK_TYPE_DEFS), shared with the
// mobile filters and the admin park editor; nothing else about this control
// needs to change to scale to a dozen of these.
export interface ParkTypeOption {
  key: string;
  label: string;
  match: (p: { is_national_park: boolean; designation?: string | null }) => boolean;
}
export const PARK_TYPES: ParkTypeOption[] = PARK_TYPE_DEFS.map((d) => ({
  key: d.key,
  label: d.label,
  match: (p) => matchesParkType(d, p),
}));
export const DEFAULT_PARK_TYPES = new Set(["national_park"]);

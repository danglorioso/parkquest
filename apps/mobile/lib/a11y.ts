import { useEffect, useState, type RefObject } from 'react';
import { AccessibilityInfo, type AccessibilityActionEvent } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// VoiceOver support (Dan, Dec 25, 2026).
//
// Icon-font icons are a Text holding one private-use character, and Text is a
// VoiceOver element by default on iOS, so every icon outside a button was a
// stop that read nothing. Icons are decoration by default: the button or row
// around one carries its label. An icon that means something on its own
// passes `accessible` and an `accessibilityLabel`.
for (const Icon of [Ionicons, MaterialCommunityIcons] as { defaultProps?: object }[]) {
  Icon.defaultProps = { ...Icon.defaultProps, accessible: false };
}

/** Says something to VoiceOver without moving its focus, after what it's reading now. */
export function announce(message: string) {
  AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
}

/** Whether VoiceOver is on, kept current. */
export function useScreenReader() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then(v => { if (live) setOn(v); });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => { live = false; sub.remove(); };
  }, []);
  return on;
}

/** A star rating as words: "4 stars", "3 and a half stars". */
/** "National Parks, 12 of 64" for a stat cell, "loading" while its value is
    the "–" placeholder. */
export function statLabel(label: string, value: string | number | null | undefined, of?: string | number) {
  const v = value == null || value === '–' || value === '' ? 'loading' : String(value);
  return `${label}, ${v}${of != null && v !== 'loading' ? ` of ${of}` : ''}`;
}

export function starsLabel(rating: number) {
  const whole = Math.floor(rating);
  const half = rating % 1 ? ' and a half' : '';
  return whole === 1 && !half ? '1 star' : `${whole}${half} stars`;
}

type FocusTarget = Parameters<typeof AccessibilityInfo.sendAccessibilityEvent>[0];

/** Moves VoiceOver to `ref`'s element `delay` ms after mount, and again when
    `key` changes: an overlay's title, so VoiceOver starts reading there
    instead of on whatever was under it. Give it time to fade in first. */
export function useFocusOnMount(ref: RefObject<unknown>, delay = 0, key?: unknown) {
  useEffect(() => {
    const t = setTimeout(() => {
      const node = ref.current as FocusTarget | null;
      if (node) AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
    }, delay);
    return () => clearTimeout(t);
  }, [ref, delay, key]);
}

export type RowAction = { name: string; label: string; run: () => void };

/** A row's own buttons, offered to VoiceOver as actions on the row (swipe up
    or down to pick one). A tappable row reads as one element, so buttons
    inside it can't be reached on their own. Falsy entries are skipped. */
export function rowActions(actions: (RowAction | false | null | undefined)[]) {
  const list = actions.filter((a): a is RowAction => !!a);
  if (!list.length) return {};
  return {
    accessibilityActions: list.map(({ name, label }) => ({ name, label })),
    onAccessibilityAction: (e: AccessibilityActionEvent) => list.find(a => a.name === e.nativeEvent.actionName)?.run(),
  };
}

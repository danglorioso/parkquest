import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import type { Badge } from '@parkquest/types';
import { StampedMoment } from '@/components/StampedMoment';
import { BadgeMoment } from '@/components/BadgeMoment';
import { BadgeShareSheet, type ShareableBadge } from '@/components/BadgeShareSheet';
import { onMoment, type Moment, type StampedMoment as StampedData } from '@/lib/moments';

// Shows the logging moments (lib/moments.ts) over the whole app: the Stamped
// moment, then, from its "New badge" row, each Badge earned moment in turn.
// A Badge moment can also come on its own. Mounted once at the root, next to
// the toasts.

// Long enough for the Log a visit sheet to finish closing first.
const SHOW_DELAY = 450;

export function MomentsHost() {
  const router = useRouter();
  const [stamped, setStamped] = useState<StampedData | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [badgeIdx, setBadgeIdx] = useState<number | null>(null);
  const [sharing, setSharing] = useState<ShareableBadge | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    const off = onMoment((m: Moment) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (m.kind === 'stamped') {
          setStamped(m);
          setBadges(m.badges);
          setBadgeIdx(null);
        } else if (m.badges.length) {
          setStamped(null);
          setBadges(m.badges);
          setBadgeIdx(0);
        }
      }, SHOW_DELAY);
    });
    return () => { off(); sub.remove(); if (timer.current) clearTimeout(timer.current); };
  }, []);

  const closeAll = () => {
    setStamped(null);
    setBadges([]);
    setBadgeIdx(null);
  };

  const badge = badgeIdx != null ? badges[badgeIdx] : null;
  if (!stamped && !badge && !sharing) return null;

  return (
    // VoiceOver stays inside the moment; escape (two-finger Z) closes it
    // (the share sheet, when open, handles its own).
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      accessibilityViewIsModal
      onAccessibilityEscape={sharing ? undefined : closeAll}
    >
      {/* Both moments are dark, in light mode too. */}
      <StatusBar style="light" />
      {stamped && !badge && (
        <StampedMoment
          data={stamped}
          reduceMotion={reduceMotion}
          onDone={closeAll}
          onBadge={() => setBadgeIdx(0)}
          onRank={code => { closeAll(); router.push({ pathname: '/favorites', params: { place: code } } as never); }}
        />
      )}
      {badge && (
        <BadgeMoment
          key={badge.id}
          badge={badge}
          more={badges.length - 1 - (badgeIdx ?? 0)}
          reduceMotion={reduceMotion}
          onShare={() => setSharing(badge)}
          onDone={() => {
            if (badgeIdx != null && badgeIdx < badges.length - 1) setBadgeIdx(badgeIdx + 1);
            else closeAll();
          }}
        />
      )}
      {sharing && <BadgeShareSheet badge={sharing} onClose={() => setSharing(null)} />}
    </View>
  );
}

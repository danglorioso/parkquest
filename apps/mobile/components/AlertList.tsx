import { useState } from 'react';
import { StyleSheet, TouchableOpacity, View, type ColorValue } from 'react-native';
import { openPage } from '@/lib/openPage';
import { Ionicons } from '@expo/vector-icons';
import { ALERT_LABELS, ALERTS_SHOWN, type AlertKind, type ParkAlert } from '@parkquest/types';
import { Text } from '@/components/Text';
import { STATIC as C, useColors } from '@/lib/palette';

// A park's NPS alerts: each shows its title, and opens to the details. Used
// for the banner near the top of the park page (dangers and closures) and its
// Park alerts section (the rest). On the web: components/park/AlertList.tsx.

const LOOK: Record<AlertKind, { icon: 'warning-outline' | 'remove-circle-outline' | 'information-circle-outline'; color: ColorValue }> = {
  danger: { icon: 'warning-outline', color: '#C0453A' },
  closure: { icon: 'remove-circle-outline', color: '#C0453A' },
  caution: { icon: 'warning-outline', color: C.bucket },
  info: { icon: 'information-circle-outline', color: C.inkMute },
};

export function AlertList({ alerts }: { alerts: readonly ParkAlert[] }) {
  const T = useColors();
  const [all, setAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  // One more than the limit shows as is: "Show 1 more" would take its place.
  const limit = alerts.length <= ALERTS_SHOWN + 1 ? alerts.length : ALERTS_SHOWN;
  const shown = all ? alerts : alerts.slice(0, limit);

  return (
    <View>
      {shown.map((a, i) => {
        const open = openId === a.id;
        const hasMore = !!(a.description || a.url);
        return (
          <View key={a.id} style={i > 0 && styles.ruled}>
            <TouchableOpacity
              onPress={() => setOpenId(open ? null : a.id)}
              disabled={!hasMore}
              activeOpacity={0.6}
              style={styles.row}
              accessibilityRole={hasMore ? 'button' : 'text'}
              accessibilityLabel={`${ALERT_LABELS[a.kind]}. ${a.title}`}
              accessibilityState={hasMore ? { expanded: open } : undefined}
            >
              <Ionicons name={LOOK[a.kind].icon} size={20} color={LOOK[a.kind].color} />
              <View style={styles.words}>
                <Text style={styles.title}>{a.title}</Text>
                <Text style={styles.kind}>{ALERT_LABELS[a.kind]}</Text>
              </View>
              {hasMore && <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={C.inkMute} style={styles.chevron} />}
            </TouchableOpacity>
            {open && (
              <View style={styles.details}>
                {!!a.description && <Text style={styles.body}>{a.description}</Text>}
                {a.url && (
                  <TouchableOpacity accessibilityRole="link" hitSlop={8} onPress={() => openPage(a.url!)}>
                    <Text style={[styles.link, { color: T.primary }]}>More from NPS</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        );
      })}
      {alerts.length > limit && (
        <TouchableOpacity accessibilityRole="button" activeOpacity={0.6} onPress={() => setAll(v => !v)} style={[styles.more, styles.ruled]}>
          <Text style={[styles.link, { color: T.primary }]}>{all ? 'Show less' : `Show ${alerts.length - limit} more`}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ruled: { borderTopWidth: 0.5, borderTopColor: C.hairline },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingVertical: 12 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: C.ink },
  kind: { fontSize: 13, color: C.inkMute },
  chevron: { marginTop: 2 },
  // Lines up with the title: the icon and its gap.
  details: { paddingLeft: 31, paddingBottom: 14, gap: 10 },
  body: { fontSize: 14, lineHeight: 20, color: C.inkSoft },
  link: { fontSize: 14, fontWeight: '700' },
  more: { minHeight: 44, justifyContent: 'center' },
});

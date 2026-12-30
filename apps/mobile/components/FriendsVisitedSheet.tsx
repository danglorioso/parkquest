import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '@/components/Avatar';
import { TeamStar } from '@/components/AdminStar';
import { PopupCard, type DismissPopup } from '@/components/PopupCard';
import { STATIC as C } from '@/lib/palette';
import type { ParkVisitorsSummary } from '@/lib/api';

// Who's been to a park, from the park page's "Maya & Jon and 3 others have
// visited" row. A centered popup (PopupCard; Dan, Dec 5: the old slide-up
// sheet looked dated): friends first, then everyone else with a public post
// from the park. Tapping someone opens their page. A profile's
// "Friends with Maya R. and 7 others" opens it too, for friends in common.
export function FriendsVisitedSheet({
  friends, others = [], onClose, title = 'Who’s been here', inCommon = false,
}: {
  friends: ParkVisitorsSummary['friends'];
  others?: ParkVisitorsSummary['friends'];
  onClose: () => void;
  title?: string;
  /** Friends you share with someone: one list, so no headings, and a count of friends. */
  inCommon?: boolean;
}) {
  const router = useRouter();
  const total = friends.length + others.length;

  const renderRow = (dismiss: DismissPopup) => (f: ParkVisitorsSummary['friends'][number]) => {
    const name = f.display_name ?? f.username ?? 'Explorer';
    return (
      <TouchableOpacity accessibilityRole="button"
        key={f.clerk_user_id}
        style={styles.row}
        activeOpacity={0.7}
        onPress={() => dismiss(() => router.push(`/user/${f.clerk_user_id}` as never))}
      >
        <Avatar url={f.avatar_url} name={name} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={[styles.name, { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
            <TeamStar id={f.clerk_user_id} username={f.username} size={14} />
          </View>
          {f.username ? <Text style={styles.sub} numberOfLines={1}>@{f.username}</Text> : null}
        </View>
        <Ionicons name="chevron-forward" size={16} color={C.inkMute} />
      </TouchableOpacity>
    );
  };

  const countLine = inCommon ? `${total} ${total === 1 ? 'friend' : 'friends'}` : [
    `${total} ${total === 1 ? 'person' : 'people'}`,
    friends.length ? `${friends.length} ${friends.length === 1 ? 'friend' : 'friends'}` : null,
  ].filter(Boolean).join(' · ');

  return (
    <PopupCard title={title} count={total > 0 ? countLine : undefined} onClose={onClose}>
      {dismiss => total === 0 ? (
        <Text style={styles.empty}>No one has visited yet.</Text>
      ) : (
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 10 }}>
          {friends.length > 0 && (
            <>
              {!inCommon && <Text accessibilityRole="header" style={styles.sectionLabel}>Friends</Text>}
              {friends.map(renderRow(dismiss))}
            </>
          )}
          {others.length > 0 && (
            <>
              <Text accessibilityRole="header" style={styles.sectionLabel}>From the community</Text>
              {others.map(renderRow(dismiss))}
            </>
          )}
        </ScrollView>
      )}
    </PopupCard>
  );
}

const styles = StyleSheet.create({
  empty: { fontSize: 15, color: C.inkMute, paddingHorizontal: 20, paddingVertical: 24 },
  sectionLabel: {
    fontSize: 13, fontWeight: '700', color: C.inkMute,
    paddingHorizontal: 20, paddingTop: 14, paddingBottom: 4,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingVertical: 9,
  },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  sub: { fontSize: 14, color: C.inkMute, marginTop: 1 },
});

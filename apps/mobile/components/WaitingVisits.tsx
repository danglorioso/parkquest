import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';

import { saveDraft } from '@/lib/drafts';
import { fmtDate } from '@/lib/dates';
import { getOutbox, isSending, onOutboxChanged, removeFromOutbox, type OutboxItem } from '@/lib/outbox';
import { STATIC as C, useColors } from '@/lib/palette';

// Visits stamped with no signal, waiting in the outbox (lib/outbox.ts) to
// post themselves. Shown above the Journal and your own feed, so a visit
// never seems to vanish between Stamp and posting. Renders nothing when the
// outbox is empty.

export function useOutbox(): OutboxItem[] {
  const [list, setList] = useState<OutboxItem[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => getOutbox().then(l => { if (live) setList([...l]); });
    load();
    const off = onOutboxChanged(load);
    return () => { live = false; off(); };
  }, []);
  return list;
}

export function WaitingVisits({ style }: { style?: object }) {
  const list = useOutbox();
  if (!list.length) return null;
  return (
    <View style={[{ gap: 10 }, style]}>
      {list.map(item => <WaitingCard key={item.id} item={item} />)}
    </View>
  );
}

function WaitingCard({ item }: { item: OutboxItem }) {
  const T = useColors();
  const router = useRouter();
  const sending = isSending(item.id);
  const photo = item.photos[0];
  const when = fmtDate(item.date.iso, item.date.precision);
  const status = sending ? 'Posting now' : item.tries > 0 ? 'Waiting for signal. It tries again on its own.' : 'Waiting for signal';

  const busy = () => Alert.alert('Posting now', 'This visit is being posted. Give it a moment.');

  const cancel = () => {
    if (isSending(item.id)) return busy();
    Alert.alert(
      'Cancel this visit?',
      `Your ${item.park.name} visit won't be posted, and its photos are deleted from your phone.`,
      [
        { text: 'Keep it', style: 'cancel' },
        { text: 'Cancel visit', style: 'destructive', onPress: () => { removeFromOutbox(item.id).then(r => { if (!r) busy(); }); } },
      ],
    );
  };

  // Back into the form as a draft; Stamp queues it again if there's still no signal.
  const edit = async () => {
    const taken = await removeFromOutbox(item.id, { keepPhotos: true });
    if (!taken) return busy();
    await saveDraft({
      id: taken.draft_id, kind: 'visit', park_name: taken.park.name,
      edit_visit_id: null, edit_post_id: null,
      draft: { ...taken.draft, photos: taken.photos },
    });
    router.push({ pathname: '/(modals)/log-visit', params: { draftId: taken.draft_id } } as never);
  };

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`${item.park.name}, ${when}. ${status}.`}
      accessibilityActions={[{ name: 'edit', label: 'Edit' }, { name: 'cancel', label: 'Cancel visit' }]}
      onAccessibilityAction={e => (e.nativeEvent.actionName === 'edit' ? edit() : cancel())}
    >
      {photo ? <Image source={{ uri: photo }} style={styles.thumb} contentFit="cover" /> : null}
      <View style={styles.body}>
        <Text style={styles.park} numberOfLines={1}>{item.park.name}</Text>
        <Text style={styles.meta} numberOfLines={1}>{when}</Text>
        <View style={styles.statusRow}>
          {sending ? <ActivityIndicator size="small" color={T.primary} /> : null}
          <Text style={[styles.status, { color: T.primary }]} numberOfLines={2}>{status}</Text>
        </View>
        {!sending && (
          <View style={styles.actions}>
            <TouchableOpacity accessibilityRole="button" onPress={edit} hitSlop={8}>
              <Text style={[styles.action, { color: T.primary }]}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={cancel} hitSlop={8}>
              <Text style={styles.actionMute}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', backgroundColor: C.surface,
    borderRadius: 14, borderWidth: 0.5, borderColor: C.hairline, overflow: 'hidden',
  },
  thumb: { width: 84, alignSelf: 'stretch' },
  body: { flex: 1, minWidth: 0, padding: 12, paddingLeft: 13, gap: 3 },
  park: { fontSize: 15, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
  meta: { fontSize: 13, color: C.inkMute },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  status: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 18, marginTop: 6 },
  action: { fontSize: 14, fontWeight: '700' },
  actionMute: { fontSize: 14, fontWeight: '600', color: C.inkSoft },
});

import {
  ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View,
} from 'react-native';
import { Text } from '@/components/Text';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { useContentWidth, useTabBarSpace } from '@/lib/tabBar';
import { STATIC as C, useColors } from '@/lib/palette';
import { BadgesPanel, type BadgeCellData } from '@/components/BadgeCell';
import { BadgeLightbox } from '@/components/BadgeLightbox';
import { BadgeShareSheet } from '@/components/BadgeShareSheet';
import { EmptyState } from '@/components/EmptyState';

// Every badge, as on the You page's Badges tab (v2.1 redesign): "N of M
// earned", Next up, then the patch grid. Opened from the passport's Badges
// stat and from badge notifications (badgeId opens that badge).

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const H_PAD = 16;

export default function BadgesScreen() {
  const { getToken } = useAuth();
  const { badgeId } = useLocalSearchParams<{ badgeId?: string }>();
  const tabBarSpace = useTabBarSpace();
  const T = useColors();
  const width = useContentWidth();
  const [badges,   setBadges]   = useState<BadgeCellData[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState(false);
  const [selected, setSelected] = useState<BadgeCellData | null>(null);
  const [sharing,  setSharing]  = useState<BadgeCellData | null>(null);

  // getToken is unstable across renders — dep arrays containing it loop forever
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const loadBadges = useCallback(async () => {
    const tok = await getTokenRef.current();
    if (!tok) { setLoading(false); return; }
    setError(false);
    try {
      const res = await fetch(`${BASE}/api/badges`, { headers: { Authorization: `Bearer ${tok}` } });
      if (res.ok) {
        const { badges: data } = await res.json();
        setBadges(data ?? []);
      } else {
        setError(true);
      }
    } catch (e) {
      console.error('Badges load error:', e);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadBadges(); }, [loadBadges]);

  // Deep link from a badge_earned notification: open that badge once loaded.
  useEffect(() => {
    if (!badgeId || badges.length === 0) return;
    const match = badges.find(b => b.id === badgeId);
    if (match) setSelected(match);
  }, [badgeId, badges]);

  if (loading) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={T.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <View style={[styles.centered, { gap: 12 }]}>
          <Ionicons name="cloud-offline-outline" size={36} color={C.inkMute} />
          <Text style={{ color: C.inkMute, fontSize: 15, fontWeight: '600' }}>Failed to load</Text>
          <TouchableOpacity accessibilityRole="button"
            onPress={() => { setLoading(true); loadBadges(); }}
            style={{ paddingHorizontal: 20, paddingVertical: 10, backgroundColor: T.primary, borderRadius: 12 }}
          >
            <Text style={{ color: C.onPrimary, fontWeight: '700', fontSize: 14 }}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={[]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: H_PAD, paddingTop: 12, paddingBottom: tabBarSpace + 16 }}
      >
        {badges.length === 0 ? (
          <EmptyState icon="ribbon-outline" title="No badges yet" subtitle="Explore parks to earn your first badge." />
        ) : (
          <BadgesPanel badges={badges} width={width - H_PAD * 2} onOpen={setSelected} />
        )}
      </ScrollView>

      {selected && (
        <BadgeLightbox
          badge={selected}
          onClose={() => setSelected(null)}
          onShare={() => { setSharing(selected); setSelected(null); }}
        />
      )}
      {sharing && (
        <BadgeShareSheet badge={sharing} onClose={() => setSharing(null)} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

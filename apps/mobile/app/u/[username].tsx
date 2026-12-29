import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { EmptyState } from '@/components/EmptyState';
import { LoadFailed } from '@/components/LoadFailed';
import { STATIC, useColors } from '@/lib/palette';

// Universal Link entry point: https://parkquest.me/u/<username> opens here
// when the app is installed. Resolves the username to a Clerk user id and
// forwards to the regular profile screen.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

export default function UserShareLink() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const router = useRouter();
  const T = useColors();
  // missing: no such username. failed: it couldn't be looked up, for example
  // with no signal.
  const [problem, setProblem] = useState<'missing' | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!username) { setProblem('missing'); return; }
    setProblem(null);
    let cancelled = false;
    fetch(`${BASE}/api/users/${encodeURIComponent(username)}`)
      .then(r => {
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(data => {
        if (cancelled) return;
        if (data?.clerk_user_id) {
          router.replace(`/user/${data.clerk_user_id}` as never);
        } else {
          setProblem('missing');
        }
      })
      .catch(() => { if (!cancelled) setProblem('failed'); });
    return () => { cancelled = true; };
  }, [username, router, attempt]);

  return (
    <View style={styles.screen}>
      {problem === 'failed' ? (
        <LoadFailed what="this profile" onRetry={() => setAttempt(a => a + 1)} />
      ) : problem === 'missing' ? (
        <EmptyState
          icon="person-outline"
          title="Profile not found"
          subtitle={`@${username ?? 'unknown'} doesn't seem to exist.`}
          action={{ label: 'Go to feed', onPress: () => router.replace('/(tabs)/feed' as never) }}
        />
      ) : (
        <ActivityIndicator color={T.primary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: STATIC.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Text } from '@/components/Text';
import { useAuth } from '@clerk/clerk-expo';
import { useFocusEffect } from 'expo-router';
import { STATIC as C } from '@/lib/palette';
import { GOOD, fmt } from '@/components/admin/AdminKit';
import { getAdminActiveNow } from '@/lib/adminPages';

const EVERY_MS = 30_000;

/**
 * Members active in the last 15 minutes, for a Tile's value. Checks again every
 * 30 seconds while the dashboard is showing, and on return to the app.
 */
export function ActiveNow({ initial }: { initial: number }) {
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [now, setNow] = useState(initial);
  useEffect(() => setNow(initial), [initial]);

  useFocusEffect(useCallback(() => {
    let live = true;
    const check = async () => {
      if (AppState.currentState !== 'active') return;
      try {
        const tok = await getTokenRef.current();
        if (!tok || !live) return;
        const n = await getAdminActiveNow(tok);
        if (live) setNow(n);
      } catch { /* Keep the last count until the next check. */ }
    };
    const id = setInterval(check, EVERY_MS);
    const sub = AppState.addEventListener('change', s => { if (s === 'active') check(); });
    return () => { live = false; clearInterval(id); sub.remove(); };
  }, []));

  return (
    <>
      {fmt(now)}
      <Text style={{ fontSize: 13, fontWeight: '600', letterSpacing: 0, color: now > 0 ? GOOD : C.inkMute }}>  ● now</Text>
    </>
  );
}

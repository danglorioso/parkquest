import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@clerk/clerk-expo';
import { useSectionFocus } from '@/components/admin/AdminNav';
import { fmt } from '@/components/admin/AdminKit';
import { getAdminActiveNow } from '@/lib/adminPages';

const EVERY_MS = 30_000;

/**
 * Members active in the last 15 minutes, for a line of text. Checks again every
 * 30 seconds while the dashboard is showing, and on return to the app.
 */
export function ActiveNow({ initial }: { initial: number }) {
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [now, setNow] = useState(initial);
  useEffect(() => setNow(initial), [initial]);

  useSectionFocus(useCallback(() => {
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

  return <>{fmt(now)}</>;
}

import { useEffect, useRef } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { useIsOnline } from '@/lib/network';

/** Something that couldn't be loaded, as opposed to a page that doesn't exist
 * (only the server's 404 means that) or a list that's really empty. Without
 * a signal it says so, and it tries again by itself once the connection is
 * back.
 * `what` completes "Couldn't load …": "this profile", "your friends". */
export function LoadFailed({ what, onRetry, compact }: {
  what: string;
  onRetry: () => void;
  /** Without the icon, where there's little room. */
  compact?: boolean;
}) {
  const online = useIsOnline();
  const wasOffline = useRef(false);
  const retryRef = useRef(onRetry);
  retryRef.current = onRetry;
  useEffect(() => {
    if (!online) { wasOffline.current = true; return; }
    if (wasOffline.current) { wasOffline.current = false; retryRef.current(); }
  }, [online]);

  return (
    <EmptyState
      icon={compact ? undefined : 'cloud-offline-outline'}
      title={online ? `Couldn’t load ${what}` : 'No signal'}
      subtitle={online ? 'Something went wrong. Please try again.' : `You’ll see ${what} once you’re back online.`}
      action={{ label: 'Try again', onPress: onRetry }}
    />
  );
}

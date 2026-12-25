import { useEffect } from 'react';

import { getDrafts, onDraftsChanged } from '@/lib/drafts';
import { showMoment } from '@/lib/moments';
import { onOutboxResult, sweepOfflinePhotos } from '@/lib/outbox';
import { showToast } from '@/lib/toast';

// Says what happened to visits that waited in the outbox (lib/outbox.ts):
// posted (with any badges they earned), or turned back into a draft. Also
// clears out offline photos nothing uses any more.
export function OutboxHost() {
  useEffect(() => onOutboxResult(r => {
    const park = r.item.park.name || 'Your visit';
    if (r.kind === 'posted') {
      showToast(`${park} is posted`);
      if (r.badges.length) showMoment({ kind: 'badge', badges: r.badges });
    } else {
      showToast(`${park} couldn't post, so it's back in Saved drafts`, 'error');
    }
  }), []);

  useEffect(() => {
    const sweep = async () => {
      const drafts = await getDrafts().catch(() => []);
      sweepOfflinePhotos(drafts.flatMap(d => {
        const photos = (d.draft as { photos?: unknown }).photos;
        return Array.isArray(photos) ? photos.filter((p): p is string => typeof p === 'string') : [];
      }));
    };
    sweep();
    return onDraftsChanged(sweep);
  }, []);

  return null;
}

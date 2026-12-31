import { handleCallback } from '@vercel/queue';
import type { ScheduleQueueMessage } from '@vercel/schedules';
import { sendScheduledBroadcast, type BroadcastPayload } from '@/lib/scheduledBroadcasts';

// A scheduled broadcast is due. vercel.json connects this to the `broadcasts`
// queue, which also takes it off the public internet: only Vercel can call it.
// An error here means nothing was sent yet, so the queue tries again.
export const POST = handleCallback(async (message: ScheduleQueueMessage<BroadcastPayload>) => {
  const id = message.payload?.id;
  if (typeof id !== 'number') return;
  console.log(`Scheduled broadcast ${id}: ${await sendScheduledBroadcast(id)}`);
});

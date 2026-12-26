import { redirect } from 'next/navigation';
import { RESERVED_USERNAMES } from '@parkquest/types';
import { requireAdmin } from '@/lib/admin';
import { getAdminReservedUsernames } from '@/lib/reservedUsernames';
import { AdminPageHeader, Panel, fmt } from '@/components/admin/kit';
import { ReservedUsernamesEditor } from './ReservedUsernamesEditor';

// Admin › Usernames: names nobody new can take. Admins add and remove their
// own here; the built-in ones (ParkQuest's own names and page paths) live in
// packages/types/src/username.ts and only change in code.

export const dynamic = 'force-dynamic';

export default async function AdminUsernamesPage() {
  if (!(await requireAdmin())) redirect('/');
  const reserved = await getAdminReservedUsernames();
  const builtIn = [...RESERVED_USERNAMES].sort();

  return (
    <>
      <AdminPageHeader title="Usernames" subtitle="Names nobody new can take" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel
          title="Reserved by admins"
          sub="Anyone who tries one sees it as taken. Someone who already has one of these keeps it. To give a name to someone, remove it here first."
        >
          <ReservedUsernamesEditor rows={reserved} />
        </Panel>

        <Panel title="Always reserved" sub={`${fmt(builtIn.length)} names: ParkQuest’s own and the page paths. These change only in code.`}>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.7, color: 'var(--ink-soft)', overflowWrap: 'anywhere' }}>
            {builtIn.map(n => `@${n}`).join('  ·  ')}
          </p>
        </Panel>
      </div>
    </>
  );
}

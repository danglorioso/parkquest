import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { RESERVED_USERNAMES, sanitizeUsername } from '@parkquest/types';
import { Text } from '@/components/Text';
import { AdminScreen, Panel, Pill, Row, fmt, st, useAdminData } from '@/components/admin/AdminKit';
import { Btn, CODE_INPUT, Field, Input, Note, confirm, useAdminAction } from '@/components/admin/AdminForm';
import { freeUsername, getReservedUsernames, reserveUsername } from '@/lib/adminEdit';

// Admin › Usernames, like the web's: the names nobody new can take. The ones
// admins reserve change here; ParkQuest's own and the page paths only in code.

const etDate = (iso: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso));

export default function Usernames() {
  const router = useRouter();
  const res = useAdminData(getReservedUsernames, []);
  const { run, busy, error, setError } = useAdminAction();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const rows = res.data?.reserved;

  const reserve = async () => {
    setDone(null);
    const r = await run('add', tok => reserveUsername(tok, name, note.trim()));
    if (!r) return;
    setDone(`Reserved @${r.value.reserved}.`);
    setName('');
    setNote('');
    res.reload();
  };
  const remove = (username: string) => confirm(`Free up @${username}?`, 'Anyone will be able to take it.', 'Remove', async () => {
    setDone(null);
    const r = await run(username, tok => freeUsername(tok, username));
    if (!r) return;
    setDone(`@${r.value.freed} can be taken again.`);
    res.reload();
  });

  return (
    <AdminScreen refreshing={res.refreshing} onRefresh={res.refresh} loading={res.loading} error={res.error}>
      <Panel title="Reserve a username" sub="Anyone who tries it sees it as taken.">
        <View style={{ gap: 12 }}>
          <Field label="Username">
            <Input {...CODE_INPUT} label="Username" value={name} onChangeText={s => { setName(sanitizeUsername(s)); setError(null); }} placeholder="username" />
          </Field>
          <Field label="Note">
            <Input label="Note" value={note} maxLength={200} onChangeText={setNote} placeholder="Why (optional)" />
          </Field>
          <Btn label={busy === 'add' ? 'Reserving…' : 'Reserve'} tone="primary" disabled={!name || !!busy} onPress={reserve} />
          {error && <Note tone="bad">{error.message}</Note>}
          {done && <Note tone="good">{done}</Note>}
        </View>
      </Panel>

      {rows && (
        <Panel title="Reserved by admins" sub="Someone who already has one of these keeps it. To give a name to someone, remove it here first.">
          {rows.length === 0 && <Text style={st.empty}>None yet.</Text>}
          {rows.map((r, i) => (
            <Row key={r.username} first={i === 0}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={st.rowTitle}>@{r.username}</Text>
                {r.held_by && (
                  <Pressable accessibilityRole="link" onPress={() => router.push(`/admin/person?username=${encodeURIComponent(r.held_by!.username)}` as never)} hitSlop={6}>
                    <Pill tone="warn">In use by {r.held_by.display_name ?? `@${r.held_by.username}`}</Pill>
                  </Pressable>
                )}
                <Text style={st.rowMeta}>
                  {r.note ? `${r.note} · ` : ''}{etDate(r.created_at)} by {r.reserved_by === 'an admin' ? r.reserved_by : `@${r.reserved_by}`}
                </Text>
              </View>
              <Btn label="Remove" busy={busy === r.username} disabled={!!busy} onPress={() => remove(r.username)} />
            </Row>
          ))}
        </Panel>
      )}

      <Panel title="Always reserved" sub={`${fmt(RESERVED_USERNAMES.size)} names: ParkQuest’s own and the page paths. These change only in code.`}>
        <Text style={[st.rowText, { fontSize: 13.5, lineHeight: 22 }]}>{[...RESERVED_USERNAMES].sort().map(n => `@${n}`).join('  ·  ')}</Text>
      </Panel>
    </AdminScreen>
  );
}

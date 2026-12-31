import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@clerk/clerk-expo';
import { Image } from 'expo-image';
import { Text } from '@/components/Text';
import { Avatar } from '@/components/Avatar';
import { STATIC as C } from '@/lib/palette';
import { npsImage } from '@/lib/npsImage';
import { Panel, Row, dayLabel, st } from '@/components/admin/AdminKit';
import { SECTIONS, type AdminSection } from '@/components/admin/AdminNav';
import { EditorSheet, Input, Note } from '@/components/admin/AdminForm';
import { searchAdmin, type AdminSearchResults } from '@/lib/adminEdit';

// The web admin's ⌘K search: jump to a section, or find a person, park or post.

export function AdminSearch({ onClose, onSection, onOpen }: { onClose: () => void; onSection: (s: AdminSection) => void; onOpen: (href: string) => void }) {
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; r: AdminSearchResults } | null>(null);
  const [failed, setFailed] = useState(false);
  const term = q.trim();

  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    setFailed(false);
    const t = setTimeout(async () => {
      try {
        const tok = await getTokenRef.current();
        if (!tok) return;
        const r = await searchAdmin(tok, term);
        if (live) setFound({ q: term, r });
      } catch { if (live) setFailed(true); }
    }, 200);
    return () => { live = false; clearTimeout(t); };
  }, [term]);

  const sections = SECTIONS.filter(s => s.label.toLowerCase().includes(term.toLowerCase()));
  const r = term.length >= 2 ? found?.r : undefined;
  const nothing = found?.q === term && !sections.length && !r?.people.length && !r?.parks.length && !r?.posts.length;

  return (
    <EditorSheet title="Search admin" onClose={onClose}>
      <Input label="Search" autoFocus value={q} onChangeText={setQ} placeholder="People, parks or posts" autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing" />
      {failed && <Note tone="bad">Couldn’t search. Try again.</Note>}
      {nothing && <Note>Nothing matches “{term}”.</Note>}
      {!!r?.people.length && (
        <Panel flush title="People">
          {r.people.map((u, i) => (
            <Row key={u.username} first={i === 0} onPress={() => onOpen(`/admin/person?username=${encodeURIComponent(u.username)}`)}>
              <Avatar url={u.avatar_url} name={u.display_name || u.username} size={34} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.rowTitle} numberOfLines={1}>{u.display_name || `@${u.username}`}</Text>
                <Text style={st.rowMeta}>@{u.username} · joined {dayLabel(u.joined, true)}</Text>
              </View>
            </Row>
          ))}
        </Panel>
      )}
      {!!r?.parks.length && (
        <Panel flush title="Parks">
          {r.parks.map((p, i) => (
            <Row key={p.park_code} first={i === 0} onPress={() => onOpen(`/park/${p.park_code}`)}>
              <Image source={p.image_url ? { uri: npsImage(p.image_url) } : undefined} style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: C.surfaceAlt }} contentFit="cover" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.rowTitle} numberOfLines={1}>{p.name}</Text>
                <Text style={st.rowMeta} numberOfLines={1}>{[p.designation, p.states].filter(Boolean).join(' · ')}</Text>
              </View>
            </Row>
          ))}
        </Panel>
      )}
      {!!r?.posts.length && (
        <Panel flush title="Posts">
          {r.posts.map((p, i) => (
            <Row key={p.id} first={i === 0} onPress={() => onOpen(`/p/${p.id}`)}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.rowTitle} numberOfLines={1}>{p.caption || p.park_name || 'Post'}</Text>
                <Text style={st.rowMeta} numberOfLines={1}>{[p.username && `@${p.username}`, p.park_name, dayLabel(p.created, true)].filter(Boolean).join(' · ')}</Text>
              </View>
            </Row>
          ))}
        </Panel>
      )}
      {sections.length > 0 && (
        <Panel flush title="Go to">
          {sections.map((s, i) => <Row key={s.key} first={i === 0} onPress={() => onSection(s.key)}><Text style={st.rowText}>{s.label}</Text></Row>)}
        </Panel>
      )}
    </EditorSheet>
  );
}
